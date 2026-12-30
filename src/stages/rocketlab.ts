import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Play, PlayUi } from '../lib/playui';
import { choose, h, slider } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { RAD } from '../lib/astro';
import {
  BOOSTERS,
  ENGINES,
  G0,
  MOON,
  PRESETS,
  RE,
  WM,
  begin,
  build,
  dvLeft,
  engine,
  fly,
  orbit,
  plan,
  toMars,
  toMoon,
  type Built,
  type Design,
  type Goal,
  type Sim,
  type Trip,
} from '../lib/rocketry';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const NAMES: Record<Goal, string> = { orbit: 'Orbit', moon: 'Moon', mars: 'Mars' },
  NEED: Record<Goal, number> = { orbit: 9300, moon: 12500, mars: 13000 };
interface Loose {
  o: THREE.Object3D;
  v: THREE.Vector3;
  w: THREE.Vector3;
  age: number;
  at: THREE.Vector3;
}

/** Build a rocket from real engines, then let real physics decide where it goes. */
export class RocketLab extends QuadStage implements Play {
  onInside: (id: string) => void = () => {};
  design: Design = structuredClone(PRESETS[2]);
  made!: Built;
  sim: Sim | null = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  overlay = null;
  tone = 0.1;
  fast = 0;
  trip: Trip | null = null;
  private ui: PlayUi | null = null;
  private body = new THREE.Group();
  private pad = new THREE.Group();
  private parts: { g: THREE.Group; y: number; high: number }[] = [];
  private boosts = new THREE.Group();
  private shell: THREE.Object3D[] = [];
  private loose: Loose[] = [];
  private flames: { m: THREE.Mesh; stage: number; boost: boolean; wide: number }[] = [];
  private smoke!: THREE.Points;
  private puffs: { p: THREE.Vector3; v: THREE.Vector3; a: number; s: number; hot: number }[] = [];
  private yaw = 0.7;
  private pitch2 = 0.1;
  private dist = 120;
  private distT = 120;
  private sun = new THREE.DirectionalLight(0xfff2de, 3.6);
  private skyL = new THREE.HemisphereLight(0xbcd4ff, 0x6a6250, 1.3);
  private fire = new THREE.PointLight(0xffa050, 0, 900, 1.2);
  private kick = 0.05;
  private late = 0;
  private wait = 0;
  private last = 0;
  private path: [number, number][] = [];
  private map!: HTMLCanvasElement;
  private tripT = 0;
  private paint!: THREE.MeshStandardMaterial;
  private dark!: THREE.MeshStandardMaterial;
  private bell!: THREE.MeshStandardMaterial;
  private open = false;
  private shakeK = 0;
  private sunL = V();
  private dirty = 0;
  private built = '';
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.u.tSky.value = sky;
    this.resolution = 0.6;
    this.bloom = 0.5;
    this.blend = 0.55;
    this.camera.near = 0.4;
    this.camera.far = 60000;
    this.camera.fov = 48;
    Object.assign(this.u, {
      tNz: { value: null },
      tDay: { value: null },
      tAux: { value: null },
      uH: { value: 0.05 },
      uSun: { value: V(0.5, 0.5, 0.7) },
      uMap: { value: new THREE.Matrix3() },
      uDown: { value: 0 },
      uFire: { value: 0 },
    });
    this.scene.children[0].renderOrder = -100;
    this.scene.add(this.body, this.pad, this.sun, this.sun.target, this.skyL, this.fire);
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.bias = -0.0005;
    s.normalBias = 0.2;
    s.camera.near = 1;
    s.camera.far = 900;
  }
  set px(v: number) {
    if (this.smoke) (this.smoke.material as THREE.ShaderMaterial).uniforms.uPx.value = v;
    this.pxl = v;
  }
  private pxl = 1;
  async warm() {
    if (this.open) return;
    this.open = true;
    const L = new THREE.TextureLoader(),
      [a, b] = await Promise.all([
        L.loadAsync('./textures/earth.jpg'),
        L.loadAsync('./textures/earth_aux.jpg'),
      ]);
    a.colorSpace = THREE.SRGBColorSpace;
    for (const t of [a, b]) {
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
    }
    this.u.tDay.value = a;
    this.u.tAux.value = b;
    this.u.tNz.value = this.u.tN.value = noiseVolume(this.r);
    this.quad.material = this.material(SKY);
    const room = new THREE.Scene();
    room.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(5, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader:
            'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader:
            'varying vec3 v; void main(){ vec3 d=normalize(v); vec3 c=d.y>0.?mix(vec3(.75,.85,1.),vec3(.16,.34,.75),pow(d.y,.5)):mix(vec3(.55,.52,.45),vec3(.25,.24,.2),-d.y); c+=vec3(9.,8.,6.5)*pow(max(dot(d,normalize(vec3(.5,.55,.6))),0.),160.); gl_FragColor=vec4(c,1.); }',
        }),
      ),
    );
    this.scene.environment = new THREE.PMREMGenerator(this.r).fromScene(room, 0, 0.1, 20).texture;
    this.scene.environmentIntensity = 0.55;
    const M = (color: number, roughness: number, metalness: number, map?: THREE.Texture) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness, map: map ?? null });
    this.paint = M(0xd9d9d6, 0.42, 0.05, skinT());
    this.dark = M(0x17181b, 0.55, 0.2);
    this.bell = M(0x5a5048, 0.38, 0.9);
    this.bell.side = THREE.DoubleSide;
    this.site();
    this.steam();
    this.make();
  }
  private site() {
    const P = this.pad,
      M = (c: number, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r }),
      add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(g, m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        P.add(o);
        return o;
      },
      conc = M(0x9c978c),
      gm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true });
    gm.onBeforeCompile = (s) => {
      s.uniforms.tNz = { value: this.u.tNz.value };
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vQ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vQ; ${FAST_NOISE}`)
        .replace(
          '#include <map_fragment>',
          '#include <map_fragment>\n float a=fbm(vec3(vQ.xz*.011,1.),5), b=fbm(vec3(vQ.xz*.16,2.),4), c1=fbm(vec3(vQ.xz*1.3,3.),3); vec3 gr=mix(vec3(.105,.135,.048),vec3(.24,.215,.115),smoothstep(-.25,.3,a+b*.5))*(1.+b*.7+c1*.5); float wt=smoothstep(.20,.24,fbm(vec3(vQ.xz*.0042+3.,4.),4)-.05*smoothstep(500.,100.,length(vQ.xz))); gr=mix(gr,vec3(.035,.06,.075),wt); float road=smoothstep(9.,7.5,abs(vQ.z+14.*sin(vQ.x*.004)))*step(vQ.x,-20.); gr=mix(gr,vec3(.22,.215,.20)*(1.+c1*.2),road); diffuseColor.rgb=gr; diffuseColor.a=smoothstep(4200.,1700.,length(vQ.xz));',
        );
    };
    const g = add(new THREE.CircleGeometry(4300, 96).rotateX(-Math.PI / 2), gm, 0, -0.5, 0);
    g.castShadow = false;
    g.renderOrder = -50;
    add(new THREE.CylinderGeometry(52, 62, 5, 8), conc, 0, -2.6, 0);
    add(new THREE.CylinderGeometry(150, 156, 0.6, 48), conc, 0, -0.3, 0);
    const tower = new THREE.Group();
    P.add(tower);
    this.tower = tower;
    for (const [x, z] of [
      [1100, 700],
      [1500, -900],
      [900, -1500],
    ]) {
      const t = add(new THREE.CylinderGeometry(16, 16, 26, 32), M(0xe8e6e0, 0.6), x, 13, z);
      t.castShadow = false;
    }
    add(new THREE.BoxGeometry(130, 120, 160), M(0xd8d6cf, 0.8), -1700, 60, -500);
    this.conc = conc;
  }
  private tower!: THREE.Group;
  private conc!: THREE.Material;
  private mast(high: number, wide: number) {
    this.tower.clear();
    const W = Math.max(5, high * 0.1),
      H = high * 1.14,
      x0 = -(wide / 2 + W * 0.5 + Math.max(3, high * 0.06)),
      bar: THREE.BufferGeometry[] = [],
      red = new THREE.MeshStandardMaterial({ color: 0x5d6166, roughness: 0.6, metalness: 0.5 }),
      t = W * 0.05,
      beam = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
        const g = new THREE.BoxGeometry(r, a.distanceTo(b), r);
        g.applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize()),
        );
        g.translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
        bar.push(g);
      },
      c = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, z]) => V((x * W) / 2, 0, (z * W) / 2));
    for (const p of c) beam(p, p.clone().setY(H), t * 1.7);
    const n = Math.max(5, Math.round(H / W));
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 4; k++) {
        const a = c[k].clone().setY((i / n) * H),
          b = c[(k + 1) % 4].clone().setY(((i + 1) / n) * H);
        beam(a, b, t * 0.8);
        beam(c[k].clone().setY(((i + 1) / n) * H), b, t);
      }
    for (const y of [0.55, 0.86]) {
      const q = V(W / 2, y * high, 0),
        e = V(-x0 - wide / 2 - 0.5, y * high, 0);
      beam(q, e, t * 2.6);
      beam(q.clone().add(V(0, -W * 0.5, 0)), e, t * 1.4);
    }
    beam(V(0, H, 0), V(0, H * 1.12, 0), t);
    const m = new THREE.Mesh(mergeGeometries(bar)!, red);
    m.position.x = x0;
    m.castShadow = m.receiveShadow = true;
    this.tower.add(m);
    for (const [x, z] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(wide * 0.05, wide * 0.08, 4, 12), this.conc);
      f.position.set((x * wide) / 2.4, 1.6, (z * wide) / 2.4);
      this.tower.add(f);
    }
  }
  private steam() {
    const N = 420,
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.smoke = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uPx: { value: this.pxl }, uH: { value: 1 }, uSun: { value: V() }, uDay: { value: 1 } },
        vertexShader: `attribute vec3 k; uniform float uPx,uH; varying vec3 vK; varying float vR; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=min(k.x*uH*uPx/max(-q.z,1.),900.); vK=k; vR=k.x; }`,
        fragmentShader: `varying vec3 vK; varying float vR; uniform vec3 uSun; uniform float uDay; ${FAST_NOISE} void main(){ vec2 q=(gl_PointCoord-.5)*2.; float r=length(q); if(r>1.) discard; float n=fbm(vec3(q*.9+vR*.031,vR*.05),4); float a=smoothstep(1.,.15,r+n*.55)*vK.y; float z=sqrt(max(0.,1.-r*r)); vec3 N=normalize(vec3(q.x,-q.y,z)+n*.9); float l=clamp(dot(N,normalize((viewMatrix*vec4(uSun,0.)).xyz))*.5+.55,0.,1.); vec3 c=mix(vec3(.24,.26,.31),vec3(.82,.79,.74),l*l)*uDay+vec3(1.,.42,.10)*vK.z*(1.3+n*2.); gl_FragColor=vec4(c,a); }`,
      }),
    );
    (this.smoke.material as THREE.ShaderMaterial).uniforms.tNz = { value: this.u.tNz.value };
    this.smoke.frustumCulled = false;
    this.smoke.renderOrder = 5;
    this.scene.add(this.smoke);
  }
  /** Builds the shape of the rocket from its numbers. */
  make() {
    const d = this.design,
      b = (this.made = build(d));
    if (!this.paint) return;
    const key = JSON.stringify([d.stages, d.booster, d.pair, d.payload]);
    if (key === this.built && !this.dirty) return;
    this.built = key;
    this.dirty = 0;
    this.body.clear();
    this.boosts = new THREE.Group();
    this.parts = [];
    this.flames = [];
    this.shell = [];
    for (const l of this.loose) this.scene.remove(l.o);
    this.loose = [];
    const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, y = 0, x = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
    const bells = (
      to: THREE.Group,
      n: number,
      w: number,
      wide: number,
      y: number,
      stage: number,
      boost = false,
    ) => {
      const prof = [
          [0.16, 0.42],
          [0.13, 0.3],
          [0.12, 0.24],
          [0.24, 0.1],
          [0.37, -0.15],
          [0.45, -0.45],
          [0.5, -0.85],
        ].map(([r, q]) => new THREE.Vector2(r * w, q * w)),
        g = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(18), 28),
        spots: [number, number][] = [];
      if (n === 1) spots.push([0, 0]);
      else {
        let rest = n,
          r = 0;
        const mid = n > 4 && n !== 6 && n !== 8;
        if (mid) {
          const c = n > 20 ? 3 : 1;
          if (c === 1) spots.push([0, 0]);
          else
            for (let i = 0; i < 3; i++)
              spots.push([Math.cos(i * 2.094) * w * 0.62, Math.sin(i * 2.094) * w * 0.62]);
          rest -= c;
          r = c === 1 ? 0 : w * 0.75;
        }
        while (rest > 0) {
          r += r ? w * 1.12 : Math.max(w * 0.62, (w * 0.56) / Math.sin(Math.PI / rest));
          {
            const fit = Math.min(rest, Math.max(1, Math.floor((2 * Math.PI * r) / (w * 1.06)))),
              k = rest - fit < 4 ? Math.min(rest, fit) : fit;
            for (let i = 0; i < k; i++) {
              const a = (i / k) * 6.2832;
              spots.push([Math.cos(a) * r, Math.sin(a) * r]);
            }
            rest -= k;
          }
        }
      }
      const far = Math.max(...spots.map(([x, z]) => Math.hypot(x, z))) + w / 2,
        sq = Math.min(1, (wide * 0.56) / far);
      for (const [x, z] of spots) {
        const o = add(g, this.bell, to, y, x * sq, z * sq);
        o.scale.setScalar(Math.min(1, sq * 1.1));
      }
      const fl = new THREE.Mesh(FLAME, flame());
      fl.position.y = y - w * 0.8;
      fl.frustumCulled = false;
      fl.visible = false;
      fl.renderOrder = 6;
      to.add(fl);
      this.flames.push({ m: fl, stage, boost, wide: Math.min(wide * 0.95, far * 2 * sq) });
    };
    let y = 5;
    b.parts.forEach((p, i) => {
      const g = new THREE.Group(),
        e = p.e!,
        skirt = e.wide * 0.8,
        up = b.parts[i + 1],
        base = y;
      g.position.y = base;
      this.body.add(g);
      const R = p.wide / 2;
      add(
        new THREE.CylinderGeometry(R, R, p.tank, 64, 1, true).translate(0, p.tank / 2 + skirt, 0),
        this.paint,
        g,
      );
      add(
        new THREE.CylinderGeometry(
          R * 1.004,
          R * 1.004,
          Math.min(p.tank * 0.1, p.wide * 0.5),
          64,
          1,
          true,
        ).translate(0, skirt + p.tank * 0.04, 0),
        this.dark,
        g,
      );
      add(new THREE.CircleGeometry(R, 48).rotateX(Math.PI / 2).translate(0, skirt + 0.02, 0), this.dark, g);
      for (const [a, w] of [
        [0.6, 0.05],
        [2.4, 0.035],
      ])
        add(
          new THREE.BoxGeometry(p.wide * w, p.tank * 0.92, p.wide * w).translate(
            Math.cos(a) * R,
            skirt + p.tank * 0.5,
            Math.sin(a) * R,
          ),
          this.paint,
          g,
        );
      if (e.fuel === 'hydrogen' && i === 0)
        add(
          new THREE.CylinderGeometry(R * 1.002, R * 1.002, p.tank * 0.62, 64, 1, true).translate(
            0,
            skirt + p.tank * 0.42,
            0,
          ),
          new THREE.MeshStandardMaterial({ color: 0xb5622a, roughness: 0.85 }),
          g,
        );
      bells(g, p.count, e.wide, p.wide, skirt, i);
      if (i === 0)
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * 6.283 + 0.785,
            f = new THREE.BufferGeometry(),
            s = p.wide * 0.42;
          f.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([0, 0, 0, s * 0.9, -s * 0.2, 0, 0, s * 1.5, 0], 3),
          );
          f.computeVertexNormals();
          const o = add(f.rotateY(-a).translate(Math.cos(a) * R, skirt + 0.3, Math.sin(a) * R), this.dark, g);
          o.material = this.dark.clone();
          (o.material as THREE.Material).side = THREE.DoubleSide;
        }
      const top = p.tank + skirt;
      if (up) {
        const g2 = Math.max(0.4, up.e!.wide * 1.0);
        add(
          new THREE.CylinderGeometry(up.wide / 2, R, g2, 64, 1, true).translate(0, top + g2 / 2, 0),
          i ? this.paint : this.dark,
          g,
        );
        y = base + top + g2 - up.e!.wide * 0.8 * 0.95;
      } else y = base + top;
      this.parts.push({ g, y: base, high: top });
    });
    // Nose cone in two halves around the payload
    {
      const g = new THREE.Group(),
        top = this.parts.length - 1,
        R0 = b.parts[top].wide / 2,
        R1 = b.shell.wide / 2,
        H = b.shell.high,
        pr = [
          [R0, 0],
          [R1, H * 0.12],
          [R1, H * 0.52],
          [R1 * 0.93, H * 0.66],
          [R1 * 0.7, H * 0.82],
          [R1 * 0.36, H * 0.94],
          [0.001, H],
        ].map(([x, q]) => new THREE.Vector2(x, q));
      g.position.y = this.parts[top].high;
      this.parts[top].g.add(g);
      for (const a of [0, Math.PI]) {
        const m = this.paint.clone();
        m.side = THREE.DoubleSide;
        const o = add(
          new THREE.LatheGeometry(
            [pr[0], ...new THREE.SplineCurve(pr.slice(1)).getPoints(28)],
            36,
            a,
            Math.PI,
          ),
          m,
          g,
        );
        this.shell.push(o);
      }
      const s = R1 * 0.95;
      add(
        new THREE.CylinderGeometry(s * 0.62, s * 0.62, H * 0.42, 6).translate(0, H * 0.27, 0),
        new THREE.MeshStandardMaterial({ color: 0xc79a3c, roughness: 0.35, metalness: 0.8 }),
        g,
      );
      for (const q of [-1, 1])
        add(
          new THREE.BoxGeometry(s * 0.1, H * 0.34, s * 1.0).translate(q * s * 0.68, H * 0.28, 0),
          new THREE.MeshStandardMaterial({ color: 0x141d3c, roughness: 0.3, metalness: 0.4 }),
          g,
        );
    }
    if (b.nb) {
      const q = b.b,
        R = b.parts[0].wide / 2 + q.wide / 2 + 0.15;
      for (let i = 0; i < b.nb; i++) {
        const a = (i / b.nb) * 6.2832,
          g = new THREE.Group();
        g.position.set(Math.cos(a) * R, 0.4, Math.sin(a) * R);
        add(
          new THREE.CylinderGeometry(q.wide / 2, q.wide / 2, q.high * 0.88, 40, 1, true).translate(
            0,
            q.high * 0.44 + 1,
            0,
          ),
          this.paint,
          g,
        );
        add(
          new THREE.ConeGeometry(q.wide / 2, q.high * 0.12, 40).translate(0, q.high * 0.94 + 1, 0),
          this.paint,
          g,
        );
        for (const k of [0.25, 0.5, 0.75])
          add(
            new THREE.CylinderGeometry(q.wide * 0.506, q.wide * 0.506, 0.35, 40, 1, true).translate(
              0,
              q.high * 0.88 * k + 1,
              0,
            ),
            this.dark,
            g,
          );
        bells(g, 1, q.wide * 0.85, q.wide, 1, 0, true);
        this.boosts.add(g);
      }
      this.boosts.position.y = 5;
      this.body.add(this.boosts);
    }
    this.tall = y + b.shell.high;
    this.mast(this.tall, b.wide);
    if (!this.sim) this.distT = this.tall * 1.75 + 14;
    const c = this.sun.shadow.camera,
      w = this.tall * 0.85 + 10;
    c.left = c.bottom = -w;
    c.right = c.top = w;
    c.updateProjectionMatrix();
  }
  private tall = 60;
  private pivot = 32;
  drag(dx: number, dy: number) {
    this.yaw -= dx * 0.005;
    this.pitch2 = clamp(this.pitch2 + dy * 0.004, -1.2, 1.35);
  }
  wheel(d: number) {
    this.distT = clamp(this.distT * Math.exp(d * 0.001), this.tall * 0.45, this.tall * 14);
  }
  launch() {
    if (this.sim) return;
    this.make();
    const P = plan(this.made, this.design.payload * 1000);
    this.kick = P.kick;
    this.sim = begin(this.made);
    this.trip = null;
    this.path = [];
    this.wait = 3.2;
    this.last = 0;
    this.fast = 0;
    this.distT = this.tall * 2.3;
    this.yaw = 0.55;
    this.pitch2 = 0.02;
    this.ui?.panel();
    this.ui?.end(null);
    this.ui?.title('Rocket builder', 'Three … two … one', '');
    this.dock();
    this.ui?.api.seen('done:built');
  }
  /** Back to the workshop. */
  reset() {
    this.sim = null;
    this.trip = null;
    this.path = [];
    this.puffs = [];
    this.dirty = 1;
    this.make();
    this.distT = this.tall * 1.75 + 14;
    this.pitch2 = 0.1;
    this.ui?.end(null);
    this.ui?.note('');
    if (this.ui) this.mount(this.ui);
  }
  private rate() {
    const s = this.sim!;
    if (this.fast === 1) return 1;
    const auto = s.phase === 'orbit' ? 20 : s.t < 10 ? 1 : lerp(1, 7, smoothstep(s.t, 10, 45));
    return this.fast === 2 ? auto * 3 : auto;
  }
  update(dt: number, time: number) {
    const s = this.sim,
      c = this.camera,
      b = this.made;
    let firing = 0;
    if (s) {
      if (this.wait > 0) {
        this.wait -= dt;
        if (this.wait < 1.6) {
          firing = 1 - this.wait / 1.6;
          this.puff(dt, firing);
        }
        if (this.wait <= 0) this.ui?.api.sound('boom');
      } else if (s.phase !== 'end' && !this.trip) {
        this.late += dt * this.rate();
        const H = 0.05;
        let n = 0;
        while (this.late > H && n++ < 160) {
          const stage = s.s,
            boost = s.boost,
            shell = s.shell;
          fly(b, s, H, this.kick, this.design.payload * 1000);
          this.late -= H;
          if (boost && !s.boost) this.drop(this.boosts, V(0, -3, 0), true);
          if (s.s !== stage) this.drop(this.parts[stage].g, V(0, -9, 0));
          if (shell && !s.shell) this.drops();
          if ((s as Sim).phase === ('end' as Sim['phase'])) break;
          if (Math.floor(s.t / 4) !== Math.floor((s.t - H) / 4)) this.path.push([s.x, s.y]);
        }
        while (this.last < s.log.length) {
          const l = s.log[this.last++];
          this.ui?.note(
            `${l.text}. ${Math.round(l.h / 1000)} km up, ${Math.round(l.v * 3.6).toLocaleString('en')} km/h.`,
            6,
          );
          if (l.text.startsWith('Stage') || l.text.startsWith('Booster')) this.ui?.api.sound('hit');
          if (l.text.startsWith('Engine off')) this.arrived();
        }
        firing = s.thrust > 0 ? Math.max(0.5, s.throttle) : 0;
        if ((s as Sim).phase === ('end' as Sim['phase'])) this.finish();
        if (s.h < 900) this.puff(dt, firing);
      }
    }
    // The rocket stays at the middle of the scene. The Earth moves away under it.
    const hgt = s ? s.h : 0,
      up = s ? s.pitch : Math.PI / 2,
      lean = s && s.phase !== 'pad' ? Math.PI / 2 - up : 0,
      mid = this.tall * 0.5,
      low = this.parts[s ? s.s : 0]?.y ?? 0,
      piv = (this.pivot +=
        ((low + (s && !s.shell ? this.tall - this.made.shell.high * 0.5 : this.tall)) / 2 - this.pivot) *
        (1 - Math.exp(-dt * 1.4))),
      k = Math.min(1, hgt / 200);
    this.body.position.set(0, mid * k, 0);
    this.body.rotation.z = -lean;
    if (k > 0)
      this.body.position.add(
        V(0, -piv, 0)
          .applyAxisAngle(V(0, 0, 1), -lean)
          .multiplyScalar(k),
      );
    this.pad.position.set(-(s ? s.down * RE : 0), -hgt + 0, 0);
    this.pad.visible = hgt < 9000;
    this.tower.visible = hgt < 4000;
    this.dist +=
      (this.distT *
        (s ? Math.max(0.35, (this.tall - low) / this.tall) : 1) *
        (s ? 1 - 0.35 * smoothstep(hgt, 60000, 200000) : 1) -
        this.dist) *
      (1 - Math.exp(-dt * 1.8));
    this.shakeK +=
      ((s && firing ? firing * (1 - smoothstep(hgt, 0, 60000)) : 0) - this.shakeK) * (1 - Math.exp(-dt * 4));
    const look = V(0, mid, 0),
      q = this.shakeK * this.dist * 0.0009;
    c.position
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch2),
        Math.sin(this.pitch2),
        Math.cos(this.yaw) * Math.cos(this.pitch2),
      )
      .multiplyScalar(this.dist)
      .add(look);
    if (hgt < 300) c.position.y = Math.max(c.position.y, 2.2 - hgt);
    c.position.x += Math.sin(time * 43) * q;
    c.position.y += Math.sin(time * 51) * q;
    const panel = !s && innerWidth > 900 ? this.dist * 0.18 : 0;
    look.x += Math.cos(this.yaw) * panel;
    look.z -= Math.sin(this.yaw) * panel;
    c.lookAt(look);
    c.updateProjectionMatrix();
    const down = s ? s.down : 0,
      a = down,
      u = this.u,
      S = this.sunL
        .set(0.42, 0.4, 0.72)
        .normalize()
        .applyAxisAngle(V(0, 0, 1), a);
    u.uSun.value.copy(S);
    u.uH.value = Math.max(0.0012, (hgt + c.position.y) / 1000);
    u.uDown.value = (a * RE) / 1000;
    const U0 = dirOf(LAT, LON),
      E0 = V(-Math.sin(LON), 0, -Math.cos(LON)),
      S0 = E0.clone().cross(U0);
    const U = U0.clone().multiplyScalar(Math.cos(a)).addScaledVector(E0, Math.sin(a)),
      Ed = E0.clone().multiplyScalar(Math.cos(a)).addScaledVector(U0, -Math.sin(a));
    u.uMap.value.set(Ed.x, U.x, S0.x, Ed.y, U.y, S0.y, Ed.z, U.z, S0.z);
    this.aim(dt, time);
    const vis = smoothstep(S.y, -0.3 - 0.1 * smoothstep(hgt, 0, 2e5), 0.08),
      space = smoothstep(hgt, 8000, 70000);
    this.sun.position
      .copy(S)
      .multiplyScalar(420)
      .add(V(0, mid, 0));
    this.sun.target.position.set(0, mid, 0);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = 2.5 * vis;
    this.skyL.intensity = lerp(0.62, 0.22, space) * (0.1 + 0.9 * vis);
    this.scene.environmentIntensity = lerp(0.34, 0.2, space) * (0.12 + 0.88 * vis);
    for (const f of this.flames) {
      const on =
        firing > 0 &&
        (f.boost
          ? !!s && (s.boost || this.wait > 0)
          : f.stage === (s?.s ?? 0) && !(f.stage === 0 && !this.made.parts[0].sl));
      f.m.visible = on;
      if (!on) continue;
      const p = Math.exp(-hgt / 7600),
        fu = f.boost ? 'solid' : this.made.parts[f.stage].e!.fuel,
        w = f.wide * (1 + 2.6 * (1 - p) ** 2),
        L = f.wide * (fu === 'hydrogen' ? 6 : 8.5) * (0.6 + 0.4 * firing) * (1 + 0.9 * (1 - p)) + 6;
      f.m.scale.set(w, L, w);
      const m = (f.m.material as THREE.ShaderMaterial).uniforms;
      m.uT.value = time;
      m.uThin.value = 1 - p;
      m.uC.value.copy(FIRE[fu]);
      m.uK.value = firing;
    }
    this.fire.intensity = firing * 9000 * (1 - 0.92 * space) * Math.min(3, b.lift / 6e6 + 0.2);
    this.fire.position
      .set(0, 0, 0)
      .applyMatrix4(this.body.matrixWorld)
      .add(V(0, -6, 0).applyAxisAngle(V(0, 0, 1), -lean));
    u.uFire.value = 0;
    for (const l of this.loose) {
      l.age += dt;
      l.at.addScaledVector(l.v, dt);
      l.v.y -= dt * 2.2 * Math.min(1, l.age);
      l.o.position.copy(l.at);
      l.o.rotation.x += l.w.x * dt;
      l.o.rotation.y += l.w.y * dt;
      l.o.rotation.z += l.w.z * dt;
    }
    this.loose = this.loose.filter((l) => {
      if (l.age < 16) return true;
      this.scene.remove(l.o);
      return false;
    });
    this.steamOn(dt, hgt, vis);
    if (this.trip) {
      this.tripT = Math.min(1, this.tripT + dt / 16);
      if (this.tripT >= 1 && this.ui && !this.ui.ended) this.done();
    }
  }
  private puff(dt: number, k: number) {
    const n = Math.min(6, Math.random() < 0.5 ? 2 : 4),
      h0 = this.sim!.h;
    if (h0 > 700) return;
    const pw = Math.sqrt(this.made.lift / 8e6);
    for (let i = 0; i < n && this.puffs.length < 420; i++) {
      const a = Math.random() * 6.283,
        sp = (18 + Math.random() * 34) * (0.5 + 0.6 * pw) * (1 - 0.7 * Math.min(1, h0 / 500));
      this.puffs.push({
        p: V(Math.cos(a) * 3 - this.sim!.down * RE, 1 + Math.random() * 3, Math.sin(a) * 3),
        v: V(Math.cos(a) * sp, 1.5 + Math.random() * 6, Math.sin(a) * sp),
        a: 0,
        s: (4 + Math.random() * 7) * (0.6 + 0.7 * pw),
        hot: k,
      });
    }
    void dt;
  }
  private steamOn(dt: number, hgt: number, day: number) {
    const g = this.smoke.geometry,
      p = g.attributes.position as THREE.BufferAttribute,
      k = g.attributes.k as THREE.BufferAttribute;
    this.puffs = this.puffs.filter((q) => (q.a += dt / 13) < 1 && hgt < 9000);
    const cam = this.camera.position,
      X = this.pad.position.x,
      L = this.puffs
        .map((q) => {
          q.v.multiplyScalar(Math.exp(-dt * 0.75));
          q.v.y += dt * 0.7;
          q.p.addScaledVector(q.v, dt);
          q.s += dt * (3.2 * Math.exp(-q.a * 2) + 0.9) * 1.6;
          const x = q.p.x + X,
            y = q.p.y - hgt,
            z = q.p.z;
          return { q, x, y, z, d: (x - cam.x) ** 2 + (y - cam.y) ** 2 + (z - cam.z) ** 2 };
        })
        .sort((a, b) => b.d - a.d);
    L.forEach((l, i) => {
      p.setXYZ(i, l.x, l.y + l.q.s * 0.3, l.z);
      k.setXYZ(
        i,
        l.q.s * 2,
        0.42 * smoothstep(l.q.a, 0, 0.03) * (1 - l.q.a) ** 1.5,
        l.q.hot * Math.exp(-l.q.a * 26),
      );
    });
    g.setDrawRange(0, L.length);
    p.needsUpdate = k.needsUpdate = true;
    const m = (this.smoke.material as THREE.ShaderMaterial).uniforms;
    m.uH.value = innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    m.uSun.value.copy(this.sunL);
    m.uDay.value = 0.1 + 0.9 * day;
  }
  /** A used part falls behind. */
  private drop(o: THREE.Object3D, v: THREE.Vector3, split = false) {
    const L = split ? [...o.children] : [o];
    for (const q of L) {
      q.updateWorldMatrix(true, false);
      const w = V(),
        r = new THREE.Quaternion(),
        z = V();
      q.matrixWorld.decompose(w, r, z);
      const side = split
        ? V(q.position.x, 0, q.position.z).normalize().multiplyScalar(5).applyQuaternion(this.body.quaternion)
        : V();
      this.scene.add(q);
      q.position.copy(w);
      q.quaternion.copy(r);
      q.traverse((c) => {
        if (this.flames.some((f) => f.m === c)) c.visible = false;
      });
      this.loose.push({
        o: q,
        v: v.clone().applyQuaternion(this.body.quaternion).add(side),
        w: V((Math.random() - 0.5) * 0.12, 0, (Math.random() - 0.5) * 0.16),
        age: 0,
        at: w,
      });
    }
    if (!split) this.flames = this.flames.filter((f) => !within(o, f.m));
    else this.flames = this.flames.filter((f) => !f.boost);
  }
  private drops() {
    this.shell.forEach((o, i) => {
      o.updateWorldMatrix(true, false);
      const w = V(),
        r = new THREE.Quaternion(),
        z = V();
      o.matrixWorld.decompose(w, r, z);
      this.scene.add(o);
      o.position.copy(w);
      o.quaternion.copy(r);
      const s = i ? -1 : 1;
      this.loose.push({
        o,
        v: V(s * 5, -2, 0).applyQuaternion(this.body.quaternion),
        w: V(0, 0, -s * 0.35),
        age: 0,
        at: w,
      });
    });
  }
  private arrived() {
    const g = this.design.goal,
      ui = this.ui!;
    ui.api.seen('done:ownorbit');
    ui.api.sound('win');
    const s = this.sim!,
      o = orbit(s.x, s.y, s.vx, s.vy),
      n = (v: number) => Math.round(v / 1000).toLocaleString('en'),
      left = dvLeft(this.made, s, this.design.payload * 1000);
    if (g === 'orbit') {
      ui.end(
        'You are in orbit',
        `Your ${this.weight()} now circle${this.design.payload === 1 ? 's' : ''} the Earth at ${n(o.peri - RE)} to ${n(o.apo - RE)} km, once in ${Math.round((2 * Math.PI * Math.sqrt(o.a ** 3 / 3.986e14)) / 60)} minutes.\nThere is still ${Math.round(left).toLocaleString('en')} m/s in the tanks. ${left > 3150 ? 'That is enough for the Moon.' : left > 700 ? 'You could carry more.' : 'That was close.'}`,
        [
          { text: 'Back to the workshop', main: true, icon: 'tools', run: () => this.reset() },
          ...(left > 500
            ? [
                {
                  text: 'Burn on to the Moon',
                  run: () => {
                    this.design.goal = 'moon';
                    ui.end(null);
                    this.go();
                  },
                },
              ]
            : []),
          { text: 'Stay and look', run: () => ui.end(null) },
        ],
        true,
      );
    } else setTimeout(() => this.sim === s && this.go(), 2600);
  }
  private weight() {
    const p = this.design.payload;
    return p < 1 ? `${Math.round(p * 1000)} kg` : `${p} tonnes`;
  }
  /** Leaves the Earth. The rest of the flight is shown on the map. */
  private go() {
    const s = this.sim!,
      pay = this.design.payload * 1000;
    this.trip = (this.design.goal === 'mars' ? toMars : toMoon)(this.made, s, pay);
    this.tripT = 0;
    s.thrust = 0;
    this.ui?.title(
      'Rocket builder',
      `On the way to ${this.design.goal === 'mars' ? 'Mars' : 'the Moon'}`,
      'The engine fires once more. After that you fall the whole way, and only gravity steers.',
    );
    this.ui?.mid.classList.add('big');
  }
  private done() {
    const t = this.trip!,
      ok = t.ok === 'land' || t.ok === 'orbit' || t.ok === 'swing',
      ui = this.ui!;
    if (ok) ui.api.seen(this.design.goal === 'mars' ? 'done:ownmars' : 'done:ownmoon');
    ui.api.sound(ok ? 'win' : 'warn');
    ui.end(
      t.title,
      t.text,
      [{ text: 'Back to the workshop', main: true, icon: 'tools', run: () => this.reset() }],
      ok,
    );
  }
  private finish() {
    const s = this.sim!,
      d = this.design,
      ui = this.ui!,
      T: Record<string, [string, string]> = {
        heavy: [
          'It does not lift off',
          `Your rocket weighs ${Math.round(this.made.mass / 1000).toLocaleString('en')} tonnes and pushes with ${Math.round(this.made.lift / G0 / 1000).toLocaleString('en')}. The push must be larger than the weight. ${this.made.parts[0].sl ? 'Add engines or boosters, or take less fuel.' : `The ${engine(d.stages[0].engine).name} only works in space. Choose another engine for the first stage.`}`,
        ],
        air: [
          'The air tears it apart',
          `It flew ${Math.round(s.speed * 3.6).toLocaleString('en')} km/h only ${Math.round(s.h / 1000)} km up, where the air is still thick. Use fewer engines in the first stage.`,
        ],
        fall: [
          'It falls back',
          `It came up to ${Math.round(Math.max(...this.path.map(([x, y]) => Math.hypot(x, y) - RE), s.h) / 1000)} km, but not fast enough sideways. Going up is easy. To stay up you need 28,000 km/h. You had ${Math.round(this.made.dv).toLocaleString('en')} m/s and an orbit takes about 9,300.`,
        ],
      };
    const [a, b] = T[s.end] ?? T.fall;
    ui.api.sound(s.end === 'heavy' ? 'warn' : 'boom');
    ui.api.seen('done:ownfall');
    ui.end(a, b, [{ text: 'Back to the workshop', main: true, icon: 'tools', run: () => this.reset() }]);
  }
  key(e: KeyboardEvent) {
    if (e.repeat) return false;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (!this.sim) this.launch();
      return true;
    }
    return false;
  }
  private dock() {
    this.ui!.dock(
      this.sim
        ? [
            {
              text: 'Real time',
              icon: 'clock',
              run: () => {
                this.fast = this.fast === 1 ? 0 : 1;
              },
              on: () => this.fast === 1,
            },
            {
              text: 'Faster',
              icon: 'speed',
              run: () => {
                this.fast = this.fast === 2 ? 0 : 2;
              },
              on: () => this.fast === 2,
            },
            {
              text: 'Map',
              icon: 'orbit',
              run: () => {
                this.ui!.mid.classList.toggle('big');
              },
              on: () => this.ui!.mid.classList.contains('big'),
            },
            { text: 'Back to the workshop', icon: 'tools', run: () => this.reset() },
          ]
        : [
            { text: 'Any rocket', icon: 'compass', run: () => this.dice() },
            { text: 'Launch', icon: 'rocket', main: true, run: () => this.launch() },
          ],
    );
  }
  private dice() {
    const R = (n: number) => Math.floor(Math.random() * n),
      low = ENGINES.filter((e) => e.sl),
      up = ENGINES.filter((e) => !e.sl && e.id !== 'nerva'),
      e = low[R(low.length)],
      n = [1, 3, 5, 7, 9][R(5)],
      th = (e.sl * n) / G0 / 1000,
      f = Math.round((th / (1.25 + Math.random() * 0.4)) * 0.72);
    const st = [{ engine: e.id, count: n, fuel: f }],
      u2 =
        up
          .filter((q) => q.vac / 1000 < th * 6)
          .sort((a, b) => Math.abs(a.vac / G0 / 1000 - th * 0.13) - Math.abs(b.vac / G0 / 1000 - th * 0.13))[
          R(2)
        ] ?? up[0];
    st.push({
      engine: u2.id,
      count: Math.max(1, Math.min(6, Math.round((th * 0.13) / (u2.vac / G0 / 1000)))),
      fuel: Math.max(1, Math.round(f * 0.24)),
    });
    this.design = {
      name: 'Any rocket',
      stages: st,
      booster: 'none',
      pair: 0,
      payload: Math.max(0.1, Math.round(th * 0.018 * 10) / 10),
      goal: 'orbit',
    };
    this.make();
    this.panel();
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    const c = (this.map = h('canvas', '', { width: 640, height: 640, className: 'rmap' }));
    c.onclick = () => ui.mid.classList.toggle('big');
    ui.mid.classList.remove('big');
    ui.mid.replaceChildren(c);
    ui.title(
      'Rocket builder',
      this.sim ? 'In flight' : 'Your workshop',
      this.sim ? '' : 'Real engines, real numbers. Choose, then launch from Florida and see how far it gets.',
    );
    if (!this.sim) this.panel();
    this.dock();
  }
  /** The workshop panel. */
  private panel() {
    const ui = this.ui;
    if (!ui) return;
    const d = this.design,
      again = () => {
        this.make();
        this.panel();
      },
      soft = () => {
        this.make();
      },
      kids: (Node | string)[] = [
        h('p', 'Start from', { className: 'cap' }),
        h(
          'div',
          '',
          { className: 'chips' },
          ...PRESETS.map((p) => {
            const b = h('button', p.name, {
              onclick: () => {
                this.design = structuredClone(p);
                again();
              },
            });
            b.setAttribute('aria-pressed', String(p.name === d.name));
            return b;
          }),
        ),
        h('p', 'Where to?', { className: 'cap' }),
        choose(
          (Object.keys(NAMES) as Goal[]).map((g) => [g, NAMES[g]] as [Goal, string]),
          d.goal,
          (g) => {
            d.goal = g;
          },
        ).box,
        slider(
          'Cargo',
          -1,
          2.3,
          0.01,
          Math.log10(d.payload),
          () =>
            d.payload < 1
              ? `${Math.round(d.payload * 1000)} kg`
              : `${d.payload.toFixed(d.payload < 10 ? 1 : 0)} tonnes`,
          (v) => {
            const x = 10 ** v;
            d.payload =
              x < 1 ? Math.round(x * 50) / 50 || 0.05 : x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
            soft();
          },
        ).box,
      ];
    d.stages.forEach((s, i) => {
      const e = engine(s.engine),
        sel = h('select', '');
      sel.setAttribute('aria-label', `Engine of stage ${i + 1}`);
      for (const q of ENGINES) {
        const o = h('option', `${q.name}${q.sl ? '' : ' (space only)'}`, { value: q.id });
        sel.append(o);
      }
      sel.value = s.engine;
      sel.onchange = () => {
        s.engine = sel.value;
        const n = engine(s.engine);
        s.count = Math.max(1, Math.min(s.count, n.wide > 2 ? 9 : 33));
        again();
      };
      const cut =
        d.stages.length > 1
          ? h('button', 'Remove', {
              className: 'mini',
              onclick: () => {
                d.stages.splice(i, 1);
                again();
              },
            })
          : '';
      kids.push(
        h(
          'div',
          '',
          { className: 'stagecard' },
          h('div', '', { className: 'row' }, h('b', `Stage ${i + 1}`), cut),
          sel,
          h('p', `From ${e.from}. ${e.note}`, { className: 'soft' }),
          h('button', 'Look inside this engine', { className: 'mini', onclick: () => this.onInside(e.id) }),
          slider(
            'Engines',
            1,
            e.wide > 2 ? 9 : 33,
            1,
            s.count,
            (v) => String(v),
            (v) => {
              s.count = v;
              soft();
            },
          ).box,
          slider(
            'Fuel',
            0,
            3.6,
            0.01,
            Math.log10(s.fuel),
            () => `${s.fuel < 10 ? s.fuel.toFixed(1) : Math.round(s.fuel).toLocaleString('en')} t`,
            (v) => {
              const x = 10 ** v;
              s.fuel = x < 10 ? Math.round(x * 10) / 10 : Math.round(x);
              soft();
            },
          ).box,
        ),
      );
    });
    if (d.stages.length < 3)
      kids.push(
        h('button', 'Add a stage', {
          className: 'wide',
          onclick: () => {
            const t = d.stages[d.stages.length - 1];
            d.stages.push({
              engine: t.fuel > 300 ? 'j2' : t.fuel > 30 ? 'rl10' : 'rutherfordv',
              count: 1,
              fuel: Math.max(1, Math.round(t.fuel * 0.22)),
            });
            again();
          },
        }),
      );
    kids.push(
      h('p', 'Side boosters', { className: 'cap' }),
      choose(
        BOOSTERS.map((b) => [b.id, b.name] as [string, string]),
        d.booster,
        (v) => {
          d.booster = v;
          if (v !== 'none' && !d.pair) d.pair = 1;
          again();
        },
      ).box,
    );
    if (d.booster !== 'none')
      kids.push(
        slider(
          'Pairs',
          1,
          3,
          1,
          d.pair,
          (v) => String(v),
          (v) => {
            d.pair = v;
            soft();
          },
        ).box,
      );
    const y = ui.side.scrollTop;
    ui.panel(...kids);
    ui.side.scrollTop = y;
  }
  hud(ui: PlayUi) {
    const s = this.sim,
      b = this.made;
    if (!b) return;
    if (!s) {
      const n = NEED[this.design.goal];
      ui.data([
        [
          'Can change speed by',
          `${Math.round(b.dv).toLocaleString('en')} m/s`,
          b.dv > n * 1.04 ? 'ok' : b.dv > n * 0.95 ? 'so' : 'bad',
        ],
        ['Needed, about', `${n.toLocaleString('en')} m/s`],
        [
          'Push against weight',
          `${b.twr.toFixed(2)}`,
          b.twr > 1.12 && b.twr < 2.6 ? 'ok' : b.twr > 1 ? 'so' : 'bad',
        ],
        [
          'Weight',
          `${b.mass < 1e5 ? (b.mass / 1000).toFixed(1) : Math.round(b.mass / 1000).toLocaleString('en')} t`,
        ],
        ['Height', `${Math.round(b.high)} m`],
      ]);
      return;
    }
    if (this.wait > 0) {
      ui.data([]);
      return;
    }
    const o = orbit(s.x, s.y, s.vx, s.vy),
      T = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
    if (!this.trip) {
      ui.title(
        'Rocket builder',
        s.phase === 'pad'
          ? 'Full power'
          : s.phase === 'orbit'
            ? 'In orbit'
            : s.phase === 'coast'
              ? 'Falling free'
              : s.boost
                ? 'Boosters and stage 1'
                : `Stage ${s.s + 1}`,
        s.phase === 'climb'
          ? s.h < 12000
            ? 'Straight up first, to get out of the thick air.'
            : s.h < 70000
              ? 'It leans over more and more. Sideways speed is what counts.'
              : 'Almost all of the push now goes sideways.'
          : '',
      );
      ui.data([
        ['Time', T(s.t)],
        [
          'Height',
          `${s.h < 10000 ? (s.h / 1000).toFixed(1) : Math.round(s.h / 1000).toLocaleString('en')} km`,
        ],
        ['Speed', `${Math.round(s.speed * 3.6).toLocaleString('en')} km/h`],
        ['You feel', `${(s.acc / G0).toFixed(1)} g`, s.acc > 38 ? 'so' : ''],
        ['Wind pressure', `${Math.round(s.q / 1000)} kPa`, s.q > 60000 ? 'bad' : s.q > 40000 ? 'so' : ''],
        ['Fuel in this stage', `${Math.round((s.prop[s.s] / b.parts[s.s].prop) * 100)}%`],
        [
          'Highest point ahead',
          o.en < 0 ? `${Math.round((o.apo - RE) / 1000).toLocaleString('en')} km` : 'leaves the Earth',
        ],
      ]);
    } else {
      const t = this.trip,
        m = this.design.goal === 'mars',
        d = t.days * this.tripT;
      ui.data([
        ['Day', m ? String(Math.round(d)) : d.toFixed(1)],
        [
          m ? 'From the Sun' : 'From the Earth',
          m
            ? `${Math.hypot(...this.where()).toFixed(2)} × Earth`
            : `${Math.round(Math.hypot(...this.where()) / 1000).toLocaleString('en')} km`,
        ],
        ['Engine burn', `${Math.round(t.burn).toLocaleString('en')} m/s`],
      ]);
    }
    this.draw();
  }
  private where(): [number, number] {
    const p = this.trip!.path;
    if (!p.length) return [0, 0];
    const f = this.tripT * (p.length - 1),
      i = Math.min(p.length - 2, Math.floor(f)),
      k = f - i;
    return i < 0 ? p[0] : [lerp(p[i][0], p[i + 1][0], k), lerp(p[i][1], p[i + 1][1], k)];
  }
  /** Draws the flight as seen from above. */
  private draw() {
    const c = this.map,
      x = c.getContext('2d')!,
      W = c.width,
      s = this.sim;
    x.clearRect(0, 0, W, W);
    if (!s) return;
    const t = this.trip;
    x.lineWidth = 2.5;
    x.lineCap = 'round';
    x.font = '600 21px system-ui, sans-serif';
    const dot = (X: number, Y: number, r: number, f: string) => {
      x.fillStyle = f;
      x.beginPath();
      x.arc(X, Y, r, 0, 7);
      x.fill();
    };
    if (t && this.design.goal === 'mars' && t.path.length) {
      const k = W * 0.27,
        C = W / 2,
        P = ([a, b]: [number, number]): [number, number] => [C + a * k, C - b * k];
      for (const [r, q] of [
        [1, 'rgba(120,180,255,.45)'],
        [1.524, 'rgba(255,140,90,.5)'],
      ] as const) {
        x.strokeStyle = q;
        x.beginPath();
        x.arc(C, C, r * k, 0, 7);
        x.stroke();
      }
      dot(C, C, 13, '#ffd28a');
      const T = t.days * this.tripT,
        ea = (T / 365.25) * 6.2832,
        ma0 = Math.PI - (t.days / 687) * 6.2832,
        ma = ma0 + (T / 687) * 6.2832;
      const e = P([Math.cos(ea), Math.sin(ea)]),
        m = P([Math.cos(ma) * 1.524, Math.sin(ma) * 1.524]);
      dot(...e, 8, '#6fb2ff');
      dot(...m, 7, '#ff8a5a');
      x.fillStyle = '#dfe8f5';
      x.fillText('Earth', e[0] + 13, e[1] + 7);
      x.fillText('Mars', m[0] + 13, m[1] + 7);
      x.strokeStyle = '#ffb27a';
      x.beginPath();
      t.path.forEach((p, i) => {
        if (i / t.path.length > this.tripT) return;
        const q = P(p);
        if (i) x.lineTo(...q);
        else x.moveTo(...q);
      });
      x.stroke();
      dot(...P(this.where()), 6, '#fff');
      return;
    }
    if (t && t.path.length) {
      const far = Math.max(t.ok === 'short' ? t.far * 1.08 : MOON * 1.13, RE * 3),
        k = (W * 0.47) / far,
        C = W / 2,
        P = (a: number, b: number): [number, number] => [C + a * k, C - b * k];
      if (far > MOON) {
        x.strokeStyle = 'rgba(255,255,255,.18)';
        x.beginPath();
        x.arc(C, C, MOON * k, 0, 7);
        x.stroke();
      }
      const g = x.createRadialGradient(C - 2, C - 3, 1, C, C, Math.max(RE * k, 6));
      g.addColorStop(0, '#9fd0ff');
      g.addColorStop(1, '#1f4f96');
      dot(C, C, Math.max(RE * k, 6), '#2f6fc0');
      x.fillStyle = g;
      x.fill();
      const f = this.tripT * (t.path.length - 1),
        now = t.times[Math.min(t.times.length - 1, Math.round(f))] ?? 0,
        a = t.moon0 - WM * now;
      if (far > MOON) {
        const m = P(Math.cos(a) * MOON, Math.sin(a) * MOON);
        dot(...m, Math.max(1737e3 * k, 6), '#cfcac0');
        x.fillStyle = '#dfe8f5';
        x.fillText('Moon', m[0] + 12, m[1] + 6);
      }
      x.strokeStyle = '#ffb27a';
      x.beginPath();
      t.path.forEach(([p, q], i) => {
        if (i > f) return;
        const z = P(p, q);
        if (i) x.lineTo(...z);
        else x.moveTo(...z);
      });
      x.stroke();
      dot(...P(...this.where()), 5, '#fff');
      x.fillStyle = '#dfe8f5';
      x.fillText('Earth', C + 14, C + 26);
      return;
    }
    // Near the Earth: the curve of the ground, the way so far, and the way ahead
    const o = orbit(s.x, s.y, s.vx, s.vy),
      R = Math.hypot(s.x, s.y),
      full = s.phase === 'orbit' || o.peri > RE * 0.6,
      k = full
        ? (W * 0.44) / Math.max(o.apo, RE * 1.05)
        : (W * 0.8) / Math.max(400e3, Math.abs(Math.atan2(s.x, s.y)) * RE * 1.7, (R - RE) * 3),
      cx = full ? 0 : s.x / 2,
      cy = full ? 0 : RE + 90e3 + (R - RE) * 0.3,
      P = (a: number, b: number): [number, number] => [W / 2 + (a - cx) * k, W / 2 - (b - cy) * k],
      E = P(0, 0);
    x.fillStyle = '#173f78';
    x.beginPath();
    x.arc(E[0], E[1], RE * k, 0, 7);
    x.fill();
    x.strokeStyle = 'rgba(130,190,255,.8)';
    x.stroke();
    x.strokeStyle = 'rgba(130,190,255,.22)';
    x.beginPath();
    x.arc(E[0], E[1], (RE + 100e3) * k, 0, 7);
    x.stroke();
    if (o.en < 0 && s.phase !== 'pad') {
      x.strokeStyle = 'rgba(255,255,255,.55)';
      x.setLineDash([7, 8]);
      x.beginPath();
      const ex =
          ((s.vx * s.vx + s.vy * s.vy) / 3.986e14 - 1 / R) * s.x -
          ((s.x * s.vx + s.y * s.vy) / 3.986e14) * s.vx,
        ey =
          ((s.vx * s.vx + s.vy * s.vy) / 3.986e14 - 1 / R) * s.y -
          ((s.x * s.vx + s.y * s.vy) / 3.986e14) * s.vy,
        w = Math.atan2(ey, ex),
        p = o.a * (1 - o.e * o.e);
      let on = false;
      for (let i = 0; i <= 200; i++) {
        const f = (i / 200) * 6.2832,
          r = p / (1 + o.e * Math.cos(f));
        if (r < RE * 0.999) {
          on = false;
          continue;
        }
        const q = P(Math.cos(f + w) * r, Math.sin(f + w) * r);
        if (on) x.lineTo(...q);
        else x.moveTo(...q);
        on = true;
      }
      x.stroke();
      x.setLineDash([]);
    }
    x.strokeStyle = '#ffb27a';
    x.lineWidth = 3.5;
    x.beginPath();
    this.path.forEach(([a, b], i) => {
      const q = P(a, b);
      if (i) x.lineTo(...q);
      else x.moveTo(...q);
    });
    x.stroke();
    dot(...P(s.x, s.y), 7, '#fff');
  }
}
const LAT = 28.57 * RAD,
  LON = -80.65 * RAD,
  dirOf = (la: number, lo: number) =>
    V(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)),
  within = (a: THREE.Object3D, b: THREE.Object3D | null): boolean => !!b && (a === b || within(a, b.parent));
const FIRE: Record<string, THREE.Vector3> = {
  kerosene: V(1, 0.5, 0.16),
  hydrogen: V(0.42, 0.6, 1),
  methane: V(0.62, 0.45, 1),
  solid: V(1, 0.62, 0.3),
  nuclear: V(0.8, 0.5, 0.6),
};
const FLAME = new THREE.CylinderGeometry(0.5, 0.5, 1, 32, 40, true).translate(0, -0.5, 0);
const flame = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uThin: { value: 0 }, uK: { value: 1 }, uC: { value: V() } },
    vertexShader: `uniform float uT,uThin; varying float vY; varying vec3 vN,vV; varying vec2 vU; void main(){ vU=uv; vY=-position.y; vec3 p=position; float w=mix(mix(.92,.62,vY)*(1.+.10*sin(vY*46.)*exp(-vY*3.5)),mix(.5,2.1,sqrt(vY)),uThin); p.xz*=w*(1.+.05*sin(uT*41.+vY*24.)+.03*sin(uT*67.+vY*51.+uv.x*12.)); vec4 q=modelViewMatrix*vec4(p,1.); vN=normalize(normalMatrix*normal); vV=normalize(-q.xyz); gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform vec3 uC; uniform float uT,uThin,uK; varying float vY; varying vec3 vN,vV; varying vec2 vU; float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); } void main(){ float e=abs(dot(normalize(vN),vV)); float body=pow(e,mix(1.6,2.2,uThin)); float nz=n(vec2(vU.x*14.,vY*16.-uT*22.))*.6+n(vec2(vU.x*34.,vY*40.-uT*40.))*.4; float dia=pow(max(0.,cos(vY*44.)),6.)*exp(-vY*5.)*(1.-uThin); float a=body*(1.-smoothstep(.35,1.,vY+nz*.3))*mix(1.,.20*exp(-vY*2.2)+.05,uThin); vec3 c=mix(uC,vec3(1.,.93,.78),exp(-vY*mix(6.,14.,uThin))*.9); gl_FragColor=vec4(c*a*(1.1+nz*.9+dia*2.2+3.2*exp(-vY*9.))*uK*1.25,1.); }`,
  });
/** White paint with panel lines, a few letters and some dirt. */
function skinT() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f1f0ec';
  x.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = `rgba(${90 + Math.random() * 60},${85 + Math.random() * 50},80,${Math.random() * 0.035})`;
    x.fillRect(Math.random() * 2048, Math.random() * 1024, 2 + Math.random() * 7, 30 + Math.random() * 260);
  }
  x.strokeStyle = 'rgba(70,70,75,.22)';
  x.lineWidth = 1.5;
  for (let i = 1; i < 12; i++) {
    x.beginPath();
    x.moveTo(0, i * 85);
    x.lineTo(2048, i * 85);
    x.stroke();
  }
  for (let i = 0; i < 16; i++) {
    x.beginPath();
    x.moveTo(i * 128 + 20, 0);
    x.lineTo(i * 128 + 20, 1024);
    x.stroke();
  }
  x.fillStyle = '#20232a';
  x.font = '700 104px system-ui, sans-serif';
  x.textAlign = 'center';
  for (const q of [430, 1454]) {
    x.save();
    x.translate(q, 512);
    x.rotate(-Math.PI / 2);
    x.scale(1, 1.15);
    x.fillText('COSMEANDER', 0, 36);
    x.restore();
  }
  x.fillStyle = '#e0703a';
  x.fillRect(0, 944, 2048, 26);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const SKY = /* glsl */ `
${FAST_NOISE} uniform sampler2D tDay,tAux; uniform vec3 uSun; uniform mat3 uMap; uniform float uH,uDown,uFire;
const float R=6371.; const float AT=6471.; const vec3 BR=vec3(.0058,.0135,.0331); const float BM=.0032;
vec2 hitS(float b,float c){ float q=b*b-c; if(q<0.) return vec2(1.,-1.); q=sqrt(q); return vec2(-b-q,-b+q); }
float odM(float h){ return exp(-h/1.2); } float odR(float h){ return exp(-h/8.); }
/** Light that comes through the air, scattered blue and white on its way. */
vec3 air(vec3 o,float ho,vec3 d,float t0,float t1,out vec3 tr){ float mu=dot(d,uSun); vec3 s=vec3(0.),m=vec3(0.); float r=0.,q=0.; const int N=14; float L=t1-t0,pt=0.; for(int i=0;i<N;i++){ float a=(float(i)+ign())/float(N); a=a*a; float t=t0+L*a, dt=max(t-t0-pt,0.); pt=t-t0; vec3 p=o+d*t; float h=max(length(p)-R,0.); if(t<60.&&ho<20.) h=max(ho+d.y*t,0.); float dr=odR(h)*dt,dm=odM(h)*dt; r+=dr; q+=dm; float b=dot(p,uSun), c=dot(p,p); float sh=b<0.&&c-b*b<R*R*.999?0.:1.; float cz=b/sqrt(c); float ch=1./(max(cz,0.)+.15*pow(max(93.885-degrees(acos(clamp(cz,-1.,1.))),.6),-1.253)); float lr=odR(h)*8.*ch, lm=odM(h)*1.2*ch; if(sh>0.){ vec3 T=exp(-(BR*(r+lr)+BM*1.1*(q+lm))); s+=T*dr; m+=T*dm; } } tr=exp(-(BR*r+BM*1.1*q)); float pr=.0597*(1.+mu*mu), g=.78, pm=.0796*(1.-g*g)*(1.+mu*mu)/((2.+g*g)*pow(1.+g*g-2.*g*mu,1.5)); return 15.*(s*BR*pr+m*BM*pm*1.4); }
float clouds(vec3 n,float b,float k){ vec3 w=vec3(fbm(n*24.,3),fbm(n*24.+5.,3),fbm(n*24.+9.,3))*.05; vec3 q=n+w; float big=fbm(q*11.,4)*.9+b*1.1-.18; float c=fbm(q*150.,k>.5?5:3)*.95+(k>.01?fbm(q*900.,3)*.5*k:0.); return smoothstep(.05,.6,big+c*.75); }
void main(){ vec3 d=ray(); float y=R+uH; vec3 o=vec3(0.,y,0.); float b=y*d.y, cg=uH*(2.*R+uH), ca=y*y-AT*AT; vec2 g=hitS(b,cg), a=hitS(b,ca); vec3 col=vec3(0.), T=vec3(1.); bool land=g.x>0.&&g.y>g.x; float t1=land?g.x:a.y; vec3 S=vec3(0.); if(a.y>0.&&a.y>a.x) S=air(o,uH,d,max(a.x,0.),t1,T);
  if(land){ vec3 p=o+d*g.x; vec3 n=normalize(p), e=uMap*n; vec2 uv=vec2(atan(-e.z,e.x)/6.2831853+.5,asin(clamp(e.y,-1.,1.))/3.14159265+.5); float lod=log2(1.+g.x*.0009/max(-d.y,.08)); float f1=fbm(e*260.,4),f2=fbm(e*1700.,3)*smoothstep(1300.,200.,g.x),f3=fbm(e*9000.,3)*smoothstep(400.,40.,g.x); vec2 j=vec2(f1,fbm(e*260.+7.,3))*.0007; vec3 k=textureLod(tDay,uv+j,lod).rgb, x=textureLod(tAux,uv+j,lod).rgb; float sea=smoothstep(.42,.58,x.g); vec2 q=vec2(uDown+d.x*g.x,d.z*g.x); float near=smoothstep(60.,14.,length(q)); float coast=q.x-1.9-fbm(vec3(q*.22,1.),4)*2.6; float lag=smoothstep(.02,.10,fbm(vec3(q*.30+4.,2.),4)-.04-.3*smoothstep(3.5,1.4,length(q))); sea=mix(sea,max(smoothstep(.0,.05,coast),lag),near); vec3 loc=mix(vec3(.12,.15,.055),vec3(.25,.22,.12),smoothstep(-.2,.3,fbm(vec3(q*2.2,3.),4)+f3)); loc=mix(loc,vec3(.62,.54,.40),smoothstep(-.09,-.03,coast)*(1.-smoothstep(-.01,.02,coast))); k=mix(k,loc,near); k*=1.+f1*.4+f2*.55+f3*.5; vec3 wt=mix(vec3(.010,.042,.075),vec3(.03,.13,.15),smoothstep(1.4,.0,coast)*near); k=mix(k,wt,sea);
    float l=max(dot(n,uSun),0.), day=smoothstep(-.12,.16,dot(n,uSun)); vec3 sc=mix(vec3(1.,.45,.18),vec3(1.,.96,.90),smoothstep(0.,.3,l)); vec3 H=normalize(uSun-d); float sp=pow(max(dot(n,H),0.),260.)*sea; float fk=smoothstep(1500.,250.,g.x), cl=clouds(e,x.b,fk), cs=0.; vec3 toe=uMap*normalize(uSun-n*dot(n,uSun)+1e-4)*.0006; cs=clouds(e+toe,x.b,fk); vec3 L=k*(sc*l*2.2*(1.-cs*.55)+vec3(.10,.16,.28)*day)+sc*sp*1.6; float hi=smoothstep(3.5,6.,uH); L=mix(L,sc*(l*1.9+.15*day)*(1.-.35*cs*(1.-cl))*vec3(.92),cl*.93*hi*smoothstep(0.,14.,g.x)); float tw=x.r*x.r*(1.-sea*.7); L+=vec3(1.,.62,.27)*tw*smoothstep(.1,.5,f2+tw)*smoothstep(.06,-.1,dot(n,uSun))*5.*(1.-cl*.7); col=L*T; }
  else { float m=dot(d,uSun); col+=sky(d)*T*smoothstep(12.,70.,uH)*1.1; col+=T*vec3(1.,.95,.86)*(smoothstep(.99995,.99999,m)*40.+pow(max(m,0.),1400.)*2.2+pow(max(m,0.),160.)*.10);
    if(uH<9.&&d.y>.01){ float t=(7.-uH)/d.y; if(t>0.){ vec2 q=(vec2(uDown,0.)+d.xz*t)*.055; float n1=fbm(vec3(q*vec2(1.,2.4),1.),5), c=smoothstep(.02,.42,n1+.10)*exp(-t*.030)*.5; S=mix(S,vec3(.92,.94,.98)*(.35+1.1*max(uSun.y,0.)),c*(1.-smoothstep(5.,7.,uH))); } } }
  gl_FragColor=vec4(max(col+S,0.),uAlpha); }`;
