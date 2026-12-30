import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { Sky } from '../lib/sky';
import { fromEquatorial, galacticFrame } from '../lib/astro';
import { catalogue, classOf, known, type Class, type Row } from '../lib/exo';
import { heat } from '../data/systems';

const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils,
  V = () => new THREE.Vector3();
export type Filter = 'all' | 'warm' | 'small' | 'hot' | 'many' | 'visit';
export interface Dot {
  r: Row;
  p: THREE.Vector3;
  best: Class;
  warm: boolean;
  year: number;
  hand: boolean;
}

/** Every star that is known to have planets, at its true place around the Sun. One unit is a light year. */
export class Atlas implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.01, 1e5);
  exposure = 1;
  bloom = 0.45;
  tone = 0.15;
  overlay = null;
  px = 1;
  dots: Dot[] = [];
  filter: Filter = 'all';
  year = 2026.99;
  playing = false;
  chosen: Dot | null = null;
  hover: Dot | null = null;
  shown = 0;
  planets = 0;
  ready = false;
  failed = false;
  onPick: (d: Dot | null) => void = () => {};
  onLeave: () => void = () => {};
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  shiftGoal = 0;
  private shift = 0;
  private sky = new Sky();
  private pts: THREE.Points | null = null;
  private mat: THREE.ShaderMaterial;
  private rings: { m: THREE.LineLoop; r: number }[] = [];
  private yaw = 0.7;
  private pitch = 0.45;
  private yawV = 0;
  private pitchV = 0;
  private dist = 9000;
  dG = 60;
  private at = V();
  private goal = V();
  private stem: THREE.Line;
  private sun: THREE.Points;
  private idle = 0;
  private cam = V();
  private gal: THREE.Mesh;
  private wake: Float32Array | null = null;
  constructor() {
    this.sky.uniforms.uGain.value = 0.42;
    this.scene.add(this.sky);
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCam: { value: this.cam },
        uPx: { value: 1 },
        uD: { value: 60 },
        uY: { value: 2027 },
        uT: { value: 0 },
        uFar: { value: 0 },
        uF: { value: 0 },
        uSel: { value: -1 },
        uH: { value: 600 },
      },
      vertexShader: `attribute vec3 c; attribute vec4 k; attribute float n; uniform vec3 uCam; uniform float uPx,uD,uY,uT,uF,uSel,uFar; varying vec3 vC; varying float vR,vN; void main(){ vec3 q=position-uCam; vec4 v=viewMatrix*vec4(q,1.); gl_Position=projectionMatrix*v; float d=length(q), on=step(k.x,uY)*(uF<.5?1.:step(.5,mod(floor(k.y/exp2(uF-1.)),2.))); float near=clamp(uD/d,.0,3.); float sel=1.-step(.5,abs(n-uSel)); float born=exp(-max(uY-k.x,0.)*3.)*step(uY,2026.9); float s=(5.5+7.*pow(near,.7)+k.z*1.5)*mix(1.,2.4,born)*mix(1.,1.7,sel); s*=mix(1.,.42,uFar*(1.-sel)); gl_PointSize=max(min(s,40.),2.2)*uPx*on; vC=c*(.30+.95*min(near,1.2))*on*(1.+born*3.*(1.-.5*uFar))*mix(1.,1.6,sel)*mix(1.,.30,uFar*(1.-sel)); vR=k.w; vN=sel; if(on<.5) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec3 vC; varying float vR,vN; void main(){ float r=length(gl_PointCoord-.5)*2.; float core=exp(-r*r*22.)*2.2+exp(-r*4.5)*.30; float ring=vR*exp(-pow((r-.62)*13.,2.))*.55; gl_FragColor=vec4((vC*core+vec3(.35,1.,.6)*ring*max(vC.r,vC.g))*smoothstep(1.,.8,r),1.); }`,
    });
    for (const r of [10, 100, 1000, 10000]) {
      const n = 240,
        P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++)
        P.set([Math.cos((i / n) * 6.28318) * r, 0, Math.sin((i / n) * 6.28318) * r], i * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      const m = new THREE.LineLoop(
        g,
        new THREE.LineBasicMaterial({
          color: 0x8fa8dc,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          depthTest: false,
        }),
      );
      m.frustumCulled = false;
      this.scene.add(m);
      this.rings.push({ m, r });
    }
    const one = new THREE.BufferGeometry();
    one.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    this.sun = new THREE.Points(
      one,
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uPx: { value: 1 } },
        vertexShader: `uniform float uPx; void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=54.*uPx; }`,
        fragmentShader: `void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float s=exp(-abs(q.x)*60.)*exp(-abs(q.y)*7.)+exp(-abs(q.y)*60.)*exp(-abs(q.x)*7.); gl_FragColor=vec4(vec3(1.,.84,.5)*(exp(-r*r*50.)*4.+exp(-r*6.)*.5+s*.5)*smoothstep(1.,.7,r),1.); }`,
      }),
    );
    this.sun.frustumCulled = false;
    this.sun.renderOrder = 4;
    this.scene.add(this.sun);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.stem = new THREE.Line(
      lg,
      new THREE.LineBasicMaterial({ color: 0xffb46a, transparent: true, opacity: 0.6, depthTest: false }),
    );
    this.stem.frustumCulled = false;
    this.scene.add(this.stem);
    // The disc of our galaxy, only seen from far out: 26,000 light years to its middle
    const G = galacticFrame();
    this.gal = new THREE.Mesh(
      new THREE.PlaneGeometry(110000, 110000),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader: `varying vec2 v; void main(){ v=position.xy/50000.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec2 v; uniform float uK; void main(){ float r=length(v), a=atan(v.y,v.x); float arm=pow(.5+.5*cos(2.*(a-log(max(r,.02))*4.2)+1.2),2.)*.8+pow(.5+.5*cos(2.*(a-log(max(r,.02))*4.2)+2.9),3.)*.4; float bar=exp(-pow(length(vec2(v.x*.55+v.y*.25,v.y*1.3-v.x*.4))/.10,2.)); vec3 c=vec3(.42,.52,.85)*arm*exp(-r*2.7)*smoothstep(.04,.22,r)*.6+vec3(1.,.78,.5)*(exp(-r*9.)*.6+bar*.7); gl_FragColor=vec4(c*uK*smoothstep(1.05,.7,r),1.); }`,
      }),
    );
    this.gal.frustumCulled = false;
    this.gal.renderOrder = -5;
    this.gal.matrixAutoUpdate = false;
    this.galM = new THREE.Matrix4().multiplyMatrices(G, new THREE.Matrix4().makeRotationX(-Math.PI / 2));
    this.scene.add(this.gal);
  }
  private galM: THREE.Matrix4;
  async start() {
    if (this.ready) return;
    this.failed = false;
    let L: Row[];
    try {
      L = await catalogue();
    } catch {
      this.failed = true;
      return;
    }
    if (this.ready) return;
    this.dots = L.map((r) => {
      const cs = r[7].map((p) => classOf(r, p)),
        warm = cs.includes('warm'),
        order: Class[] = ['warm', 'lava', 'hotjup', 'puff', 'giant', 'neptune', 'super', 'rocky', 'cold'];
      return {
        r,
        p: fromEquatorial(r[1], r[2]).multiplyScalar(r[3]),
        best: order.find((c) => cs.includes(c))!,
        warm,
        year: Math.min(...r[7].map((p) => p[6] || 2020)) + Math.abs(Math.sin(r[1] * 91.7)) * 0.98,
        hand: !!known(r),
      };
    });
    const n = this.dots.length,
      P = new Float32Array(n * 3),
      C = new Float32Array(n * 3),
      K = new Float32Array(n * 4),
      I = new Float32Array(n);
    this.dots.forEach((d, i) => {
      P.set([d.p.x, d.p.y, d.p.z], i * 3);
      const h = heat(clamp(d.r[4], 2400, 12000));
      C.set(h, i * 3);
      const cs = d.r[7].map((p) => classOf(d.r, p));
      K.set(
        [
          d.year,
          (d.warm ? 1 : 0) +
            (d.r[7].some((p) => p[3] < 1.7) ? 2 : 0) +
            (cs.includes('hotjup') || cs.includes('lava') ? 4 : 0) +
            (d.r[7].length > 3 ? 8 : 0) +
            (d.hand ? 16 : 0),
          Math.min(6, d.r[7].length),
          d.warm ? 1 : 0,
        ],
        i * 4,
      );
      I[i] = i;
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('c', new THREE.BufferAttribute(C, 3));
    g.setAttribute('k', new THREE.BufferAttribute(K, 4));
    g.setAttribute('n', new THREE.BufferAttribute(I, 1));
    this.wake = K;
    this.pts = new THREE.Points(g, this.mat);
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 2;
    this.scene.add(this.pts);
    this.ready = true;
    this.count();
  }
  open() {
    this.chosen = null;
    this.goal.set(0, 0, 0);
    this.at.set(0, 0, 0);
    this.dist = 14000;
    this.dG = 75;
    this.pitch = 0.5;
    this.year = 2026.99;
    this.playing = false;
    this.idle = 0;
    void this.start();
  }
  visible(d: Dot) {
    const i = ['all', 'warm', 'small', 'hot', 'many', 'visit'].indexOf(this.filter);
    return (
      d.year <= this.year &&
      (i === 0 || (Math.floor(this.wake![this.dots.indexOf(d) * 4 + 1] / 2 ** (i - 1)) & 1) === 1)
    );
  }
  private count() {
    if (!this.wake) return;
    const i = ['all', 'warm', 'small', 'hot', 'many', 'visit'].indexOf(this.filter);
    let a = 0,
      b = 0;
    this.dots.forEach((d, k) => {
      if (d.year <= this.year && (i === 0 || Math.floor(this.wake![k * 4 + 1] / 2 ** (i - 1)) & 1)) {
        a++;
        b += d.r[7].length;
      }
    });
    this.shown = a;
    this.planets = b;
  }
  setFilter(f: Filter) {
    this.filter = f;
    this.count();
    if (this.chosen && !this.visible(this.chosen)) this.pick(null);
  }
  setYear(y: number) {
    this.year = y;
    this.count();
  }
  pick(d: Dot | null, move = true) {
    this.chosen = d;
    if (move) {
      this.goal.copy(d ? d.p : V());
      if (d) this.dG = clamp(Math.min(this.dG, d.r[3] * 0.9 + 6), 6, 4000);
    }
    this.idle = 0;
    this.onPick(d);
  }
  home() {
    this.pick(null);
    this.dG = 75;
  }
  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.0011;
    this.pitchV += dy * 0.0009;
    this.idle = 0;
  }
  wheel(d: number) {
    this.dG = clamp(this.dG * Math.exp(d * 0.0012), 3, 90000);
    this.idle = 0;
    if (this.dG >= 89999 && d > 0) {
      this.dG = 80000;
      this.onLeave();
    }
  }
  spot(p: THREE.Vector3) {
    const v = p.clone().sub(this.cam).project(this.camera);
    return v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05
      ? null
      : { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
  }
  find(x: number, y: number, max = 24): Dot | null {
    let best: Dot | null = null,
      bd = max;
    for (const d of this.dots) {
      const s = this.spot(d.p);
      if (!s) continue;
      const q =
        Math.hypot(s.x - x, s.y - y) * (0.6 + 0.4 * clamp(d.p.distanceTo(this.cam) / this.dist, 0.3, 3));
      if (q < bd && this.visible(d)) {
        bd = q;
        best = d;
      }
    }
    return best;
  }
  tap(x: number, y: number) {
    const s = this.spot(V());
    const d = this.find(x, y);
    if (!d && s && Math.hypot(s.x - x, s.y - y) < 26) {
      this.home();
      return;
    }
    this.pick(d, !!d);
  }
  /** The stars closest to the middle of the view, for their names. */
  names(n: number) {
    const out: { d: Dot; q: number }[] = [];
    for (const d of this.dots) {
      const l = d.p.distanceTo(this.at);
      if (l < this.dist * 0.62 && (l > this.dist * 0.05 || d === this.chosen))
        out.push({ d, q: l * (d.hand ? 0.55 : 1) });
    }
    out.sort((a, b) => a.q - b.q);
    const list: Dot[] = [];
    for (const o of out) {
      if (this.visible(o.d)) list.push(o.d);
      if (list.length >= n) break;
    }
    return list;
  }
  core = V().set(26700, 0, 0).applyMatrix4(galacticFrame());
  get middle() {
    return this.at;
  }
  get span() {
    return this.dist;
  }
  update(dt: number, time: number) {
    const has = (c: string) => (this.keys.has(c) ? 1 : 0);
    this.yawV +=
      (has('KeyA') + has('ArrowLeft') - has('KeyD') - has('ArrowRight') - this.stick.x) * dt * 0.05;
    this.pitchV += (has('ArrowUp') - has('ArrowDown') - this.stick.y) * dt * 0.04;
    const go = has('KeyS') - has('KeyW');
    if (go) this.wheel(go * dt * 900);
    this.idle += dt;
    this.yaw += this.yawV * dt * 60 + (this.idle > 4 ? dt * 0.03 : 0);
    this.pitch = clamp(this.pitch + this.pitchV * dt * 60, -1.5, 1.5);
    const f = Math.exp(-dt * 5);
    this.yawV *= f;
    this.pitchV *= f;
    if (this.playing) {
      const y = this.year + dt * (this.year < 2008 ? 1.3 : 0.75);
      this.year = Math.min(2026.99, y);
      this.count();
      if (this.year >= 2026.99) this.playing = false;
    }
    this.dist = Math.exp(lerp(Math.log(this.dist), Math.log(this.dG), 1 - Math.exp(-dt * 1.9)));
    this.at.lerp(this.goal, 1 - Math.exp(-dt * 2.6));
    this.cam
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .multiplyScalar(this.dist)
      .add(this.at);
    const c = this.camera;
    this.shift += (this.shiftGoal - this.shift) * (1 - Math.exp(-dt * 3));
    c.position.set(0, 0, 0);
    c.lookAt(this.at.clone().sub(this.cam));
    c.near = this.dist * 0.002;
    c.far = Math.max(this.dist * 30, 3e5);
    const w = 1000 * c.aspect;
    c.setViewOffset(w, 1000, w * this.shift, c.aspect < 0.9 && this.chosen ? 190 : 0, w, 1000);
    c.updateMatrixWorld();
    this.sky.scale.setScalar(this.dist * 5);
    this.sky.uniforms.uPx.value = this.px;
    this.sky.uniforms.uGain.value = 0.42 * (1 - smooth(Math.log10(this.dist), 3.2, 4.2));
    const u = this.mat.uniforms;
    u.uPx.value = this.px;
    u.uD.value = this.dist;
    u.uY.value = this.year;
    u.uT.value = time;
    u.uFar.value = smooth(Math.log10(this.dist), 2.3, 4.6);
    u.uF.value = ['all', 'warm', 'small', 'hot', 'many', 'visit'].indexOf(this.filter);
    u.uSel.value = this.chosen ? this.dots.indexOf(this.chosen) : -1;
    for (const r of this.rings) {
      r.m.position.copy(this.cam).negate();
      (r.m.material as THREE.LineBasicMaterial).opacity =
        0.34 * smooth(r.r / this.dist, 0.08, 0.3) * (1 - smooth(r.r / this.dist, 1.6, 5));
    }
    this.sun.position.copy(this.cam).negate();
    (this.sun.material as THREE.ShaderMaterial).uniforms.uPx.value = this.px;
    const s = this.stem.geometry.attributes.position as THREE.BufferAttribute;
    this.stem.visible = !!this.chosen;
    if (this.chosen) {
      const p = this.chosen.p;
      s.setXYZ(0, -this.cam.x, -this.cam.y, -this.cam.z);
      s.setXYZ(1, p.x - this.cam.x, p.y - this.cam.y, p.z - this.cam.z);
      s.needsUpdate = true;
    }
    const k = smooth(Math.log10(this.dist), 3.3, 4.5);
    this.gal.visible = k > 0.01;
    (this.gal.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.7;
    if (this.gal.visible) {
      const mid = V().set(26700, 0, 0).applyMatrix4(galacticFrame());
      this.gal.matrix.copy(this.galM);
      this.gal.matrix.setPosition(mid.sub(this.cam));
      this.gal.matrixWorldNeedsUpdate = true;
    }
  }
}
