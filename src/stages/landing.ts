import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { model } from '../lib/hardware';
import type { Ambience, Teller } from '../lib/ambience';
import type { Wild } from './wild';
import { hear } from './realworld';

const { clamp, lerp, smoothstep: SS } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  ease = (k: number) => k * k * (3 - 2 * k);
export type LandId = 'apollo' | 'rover' | 'heli' | 'huygens';
type Id = LandId;
interface Cue {
  t: number;
  say?: string;
  line?: string;
}
interface Shot {
  t: number;
  cam: (L: Landing, t: number, k: number) => [THREE.Vector3, THREE.Vector3, number];
  focus?: number;
}
export const LANDINGS: Record<
  Id,
  {
    name: string;
    kind: string;
    place: string;
    at: [number, number];
    end: number;
    touch: number;
    note: string;
    done: string;
    cues: Cue[];
  }
> = {
  apollo: {
    name: 'Land on the Moon',
    kind: 'Apollo 15, 30 July 1971',
    place: 'moon',
    at: [7, 46],
    end: 96,
    touch: 64,
    note: 'The last part of the flight, about twice as fast as in life. The mountains have their real shape.',
    done: 'David Scott and James Irwin stayed for almost three days, and were the first to drive a car on the Moon. Alfred Worden waited for them in orbit.',
    cues: [
      { t: 1.5, say: 'lm1' },
      { t: 26, line: 'Tilting upright to slow down.' },
      { t: 44, line: 'Dust. From here on the crew could hardly see the ground.' },
      { t: 64, line: 'Contact. Engine off.' },
      { t: 68, say: 'lm2' },
    ],
  },
  rover: {
    name: 'Land a rover on Mars',
    kind: 'Perseverance, 18 February 2021',
    place: 'jezero',
    at: [-4, -44],
    end: 104,
    touch: 66,
    note: 'The last two minutes of the fall, a little shortened. The order and the machines are real; the landscape is built after Jezero crater.',
    done: 'Perseverance has driven tens of kilometres since, collected samples of rock, and carried the first helicopter to fly on another world.',
    cues: [
      { t: 1, say: 'pv1' },
      { t: 17.5, line: 'The capsule lets go. Eight engines start.' },
      { t: 34, say: 'pv2' },
      { t: 66, line: 'Touchdown. The cables are cut.' },
      { t: 73, say: 'pv3' },
    ],
  },
  heli: {
    name: 'First flight on Mars',
    kind: 'Ingenuity, 19 April 2021',
    place: 'jezero',
    at: [-4, -44],
    end: 66,
    touch: 52,
    note: 'The whole flight in real time: 39 seconds. The air is a hundred times thinner than ours, so the blades must turn 40 times a second.',
    done: 'Ingenuity was built for five test flights. It made 72, over almost three years, until it damaged its blades in January 2024.',
    cues: [
      { t: 0.8, say: 'he1' },
      { t: 12.8, line: 'It is flying.' },
      { t: 25, line: 'It hovers three metres up and turns towards the rover.' },
      { t: 53, say: 'he2' },
    ],
  },
  huygens: {
    name: 'Land on Titan',
    kind: 'Huygens, 14 January 2005',
    place: 'titan',
    at: [1.5, -9],
    end: 74,
    touch: 44,
    note: 'The last 300 metres of a fall that took two and a half hours. No landing has ever been made farther from Earth.',
    done: 'Huygens sent data from the ground for 72 minutes, until its mother ship Cassini sank below the horizon. It is still there.',
    cues: [
      { t: 0.8, say: 'hy1' },
      { t: 26, line: 'The ground comes into sight only now. The haze is thick.' },
      { t: 44, line: 'Touchdown, at 16 km/h.' },
      { t: 49, say: 'hy2' },
    ],
  },
};
/** A famous landing, flown by the clock, with cameras standing where no camera ever stood. */
export class Landing implements Play {
  id: Id = 'apollo';
  overlay = null;
  near = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  t = 0;
  rate = 1;
  private g = new THREE.Group();
  craft = V();
  site = V();
  private tiltX = 0;
  private parts: Record<string, THREE.Object3D> = {};
  private dust!: THREE.Points;
  private flames: THREE.Mesh[] = [];
  private made: Id | null = null;
  private ui: PlayUi | null = null;
  private free = false;
  private yaw = 0.6;
  private pit = 0.22;
  private far = 24;
  private cueAt = 0;
  private over = false;
  sharp: { d: number; k: number } | null = null;
  private speed = V();
  private last = V();
  private shake = 0;
  private power = 0;
  private cable: THREE.LineSegments | null = null;
  constructor(
    private r: THREE.WebGLRenderer,
    private w: Wild,
    private am: Ambience,
    private tell: Teller,
  ) {}
  get scene() {
    return this.w.scene;
  }
  get camera() {
    return this.w.camera;
  }
  get exposure() {
    return this.w.exposure;
  }
  get bloom() {
    return this.w.bloom;
  }
  get tone() {
    return this.w.tone;
  }
  get fx() {
    return this.w.fx;
  }
  get sharpAt() {
    return this.sharp;
  }
  prepare(r: THREE.WebGLRenderer) {
    this.w.prepare(r);
  }
  get def() {
    return LANDINGS[this.id];
  }
  private busy = false;
  async open(id: Id) {
    this.busy = true;
    try {
      await this.make(id);
    } finally {
      this.busy = false;
    }
  }
  private async make(id: Id) {
    this.id = id;
    const d = this.def;
    await this.w.load(d.place);
    this.w.owner = 'land';
    this.w.enter(d.place);
    await this.build();
    this.w.scene.add(this.g);
    this.site.set(d.at[0], this.w.ground(d.at[0], d.at[1]), d.at[1]);
    this.far = id === 'heli' ? 3.4 : id === 'huygens' ? 6 : 24;
    this.restart();
    await this.r.compileAsync(this.w.scene, this.w.camera).catch(() => {});
  }
  get on() {
    return !!this.g.parent;
  }
  leave() {
    this.g.removeFromParent();
    this.am.engine(0);
  }
  restart() {
    this.t = 0;
    this.cueAt = 0;
    this.over = false;
    this.free = false;
    this.ui?.end(null);
    this.last.set(0, 1e9, 0);
  }
  private async build() {
    if (this.made === this.id) return;
    this.made = this.id;
    this.g.clear();
    this.parts = {};
    this.flames = [];
    const G = this.g,
      M = (c: number, r = 0.5, m = 0.2, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
        new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }),
      put = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
        const o = new THREE.Mesh(geo, m);
        o.position.set(x, y, z);
        o.castShadow = o.receiveShadow = true;
        p.add(o);
        return o;
      };
    const fit = (o: THREE.Object3D, size: number) => {
      const g = new THREE.Group(),
        b = new THREE.Box3().setFromObject(o),
        s = b.getSize(V()),
        c = b.getCenter(V()),
        k = size / Math.max(s.x, s.z);
      o.position.set(-c.x, -b.min.y, -c.z).multiplyScalar(1);
      const q = new THREE.Group();
      q.add(o);
      q.scale.setScalar(k);
      g.add(q);
      g.traverse((x) => {
        if ((x as THREE.Mesh).isMesh) {
          x.castShadow = x.receiveShadow = true;
          const m = (x as THREE.Mesh).material as THREE.MeshStandardMaterial;
          if (!m.userData.dim) {
            m.userData.dim = 1;
            m.color.multiplyScalar(this.id === 'apollo' ? 0.36 : 0.44);
            if (/gold|foil/i.test(m.name)) m.metalness = 0.8;
          }
        }
      });
      return g;
    };
    if (this.id === 'apollo') {
      const lm = fit(await model('apollo_lm'), 9.4);
      G.add((this.parts.craft = lm));
      this.flames.push(this.flame(lm, V(0, 0.9, 0), 0.75, 7, 0.16));
    } else if (this.id === 'heli') {
      // the little helicopter: a box the size of a tissue box, two pairs of blades, four thin legs
      const h = new THREE.Group();
      G.add((this.parts.craft = h));
      const foil = M(0xb9b4a8, 0.35, 0.7),
        carbon = M(0x191a1c, 0.5, 0.25),
        dark = M(0x101820, 0.25, 0.4),
        gold = M(0xb98a3c, 0.35, 0.85);
      const box = put(h, new THREE.BoxGeometry(0.137, 0.137, 0.195), foil, 0, 0.215, 0);
      void box;
      put(h, new THREE.BoxGeometry(0.142, 0.02, 0.2), gold, 0, 0.15, 0);
      put(h, new THREE.CylinderGeometry(0.018, 0.018, 0.02, 16), dark, 0.03, 0.2, 0.105).rotation.x =
        Math.PI / 2;
      put(h, new THREE.CylinderGeometry(0.014, 0.014, 0.26, 12), carbon, 0, 0.4, 0);
      put(h, new THREE.BoxGeometry(0.165, 0.006, 0.425), M(0x14233f, 0.25, 0.5), 0, 0.535, 0);
      put(h, new THREE.CylinderGeometry(0.004, 0.004, 0.12, 6), carbon, 0, 0.59, 0.12);
      for (const [x, z] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const a = V(x * 0.06, 0.28, z * 0.07),
          b = V(x * 0.27, 0.012, z * 0.27),
          leg = put(h, new THREE.CylinderGeometry(0.006, 0.004, a.distanceTo(b), 8), carbon);
        leg.position.copy(a).add(b).multiplyScalar(0.5);
        leg.quaternion.setFromUnitVectors(V(0, 1, 0), a.clone().sub(b).normalize());
        put(h, new THREE.CylinderGeometry(0.018, 0.022, 0.012, 14), foil, b.x, 0.008, b.z);
      }
      for (const [n, y] of [
        ['up', 0.47],
        ['low', 0.37],
      ] as const) {
        const r = new THREE.Group();
        r.position.y = y;
        h.add(r);
        this.parts[n] = r;
        put(r, new THREE.CylinderGeometry(0.026, 0.026, 0.03, 16), foil);
        for (const s of [1, -1]) {
          const sh = new THREE.Shape();
          sh.moveTo(0.03, -0.012);
          sh.quadraticCurveTo(0.16, -0.055, 0.34, -0.042);
          sh.lineTo(0.595, -0.018);
          sh.quadraticCurveTo(0.61, 0, 0.595, 0.012);
          sh.lineTo(0.3, 0.03);
          sh.quadraticCurveTo(0.12, 0.03, 0.03, 0.012);
          const bl = put(
            r,
            new THREE.ExtrudeGeometry(sh, { depth: 0.005, bevelEnabled: false }).rotateX(-Math.PI / 2 + 0.12),
            carbon,
          );
          if (s < 0) bl.rotation.y = Math.PI;
        }
        const d = new THREE.Mesh(
          new THREE.RingGeometry(0.03, 0.605, 64, 6).rotateX(-Math.PI / 2),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: { uK: { value: 0 }, uT: { value: 0 } },
            vertexShader:
              'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
            fragmentShader:
              'varying vec2 p; uniform float uK,uT; void main(){ float r=length(p)/.605, a=atan(p.y,p.x); float s=.6+.4*cos(a*2.+uT*7.); gl_FragColor=vec4(vec3(.06,.055,.05),uK*s*mix(.42,.16,r)*smoothstep(1.,.985,r)); }',
          }),
        );
        d.position.y = y;
        d.renderOrder = 9;
        h.add(d);
        this.parts[`${n}D`] = d;
      }
      const rover = fit(await model('perseverance'), 3);
      G.add((this.parts.rover = rover));
    } else if (this.id === 'huygens') {
      const p = new THREE.Group();
      G.add((this.parts.craft = p));
      const gold = M(0xb08a48, 0.45, 0.75),
        grey = M(0x8c8a84, 0.5, 0.6),
        dark = M(0x2c2a28, 0.6, 0.4);
      const prof = [
        [0, 0],
        [0.38, 0.015],
        [0.58, 0.1],
        [0.65, 0.22],
        [0.65, 0.3],
        [0.6, 0.34],
        [0.56, 0.44],
        [0.3, 0.47],
        [0, 0.47],
      ].map(([x, y]) => new THREE.Vector2(x, y));
      put(p, new THREE.LatheGeometry(prof, 72), gold);
      put(p, new THREE.TorusGeometry(0.655, 0.018, 10, 72).rotateX(Math.PI / 2), grey, 0, 0.26, 0);
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * 6.2832,
          v = put(
            p,
            new THREE.BoxGeometry(0.05, 0.07, 0.006),
            grey,
            Math.cos(a) * 0.675,
            0.19,
            Math.sin(a) * 0.675,
          );
        v.rotation.y = -a + 0.9;
      }
      for (let i = 0; i < 12; i++) {
        const a = i * 2.4,
          r = 0.12 + 0.36 * ((i * 0.618) % 1);
        put(
          p,
          i % 3 ? new THREE.BoxGeometry(0.1, 0.07, 0.08) : new THREE.CylinderGeometry(0.045, 0.045, 0.09, 16),
          i % 2 ? grey : dark,
          Math.cos(a) * r,
          0.5,
          Math.sin(a) * r,
        );
      }
      for (const s of [1, -1])
        put(p, new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), grey, s * 0.42, 0.62, 0.1);
      const lamp = put(
        p,
        new THREE.CylinderGeometry(0.045, 0.05, 0.03, 20),
        M(0xffffff, 0.3, 0, { emissive: 0xffe9c0, emissiveIntensity: 5 }),
        0.4,
        0.015,
        0.12,
      );
      lamp.castShadow = false;
      const sp = new THREE.SpotLight(0xffe2b4, 60, 40, 0.42, 0.6, 1.6);
      sp.position.set(0.4, 0, 0.12);
      sp.target.position.set(1.2, -4, 0.8);
      p.add(sp, sp.target);
      const ch = new THREE.Group();
      G.add((this.parts.chute = ch));
      const silk = new THREE.MeshStandardMaterial({
        color: 0xe8dcc4,
        side: THREE.DoubleSide,
        roughness: 0.85,
        emissive: 0xb07a3a,
        emissiveIntensity: 0.12,
      });
      put(ch, new THREE.SphereGeometry(1.55, 48, 14, 0, 6.2832, 0.1, 1.35), silk, 0, 8.3, 0);
      const L: number[] = [];
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.2832;
        L.push(0, 1.6, 0, Math.cos(a) * 1.51, 8.64, Math.sin(a) * 1.51);
      }
      for (let i = 0; i < 3; i++)
        L.push(0, 1.6, 0, Math.cos(i * 2.094) * 0.42, 0.45, Math.sin(i * 2.094) * 0.42);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
      ch.add(
        new THREE.LineSegments(
          lg,
          new THREE.LineBasicMaterial({ color: 0xbfae90, transparent: true, opacity: 0.7 }),
        ),
      );
    } else {
      const rover = fit(await model('perseverance'), 3);
      G.add((this.parts.rover = rover));
      const st = new THREE.Group();
      G.add((this.parts.stage = st));
      const foil = M(0xc99a4a, 0.35, 0.85),
        dark = M(0x2a2b2e, 0.6, 0.5),
        white = M(0xe3e0d8, 0.55, 0.05),
        steel = M(0x8d9198, 0.35, 0.8);
      put(st, new THREE.CylinderGeometry(0.95, 1.1, 0.34, 8), white, 0, 0, 0);
      put(st, new THREE.CylinderGeometry(0.5, 0.75, 0.3, 8), dark, 0, 0.3, 0);
      for (let i = 0; i < 3; i++)
        put(
          st,
          new THREE.SphereGeometry(0.42, 24, 16),
          i ? foil : steel,
          Math.cos(i * 2.094) * 0.72,
          0.36,
          Math.sin(i * 2.094) * 0.72,
        );
      put(st, new THREE.CylinderGeometry(0.26, 0.26, 0.16, 20), steel, 0.2, 0.62, 0);
      for (const [sx, sz] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ]) {
        const arm = put(st, new THREE.CylinderGeometry(0.05, 0.05, 1.5, 8), steel, sx * 0.95, 0.0, sz * 0.7);
        arm.rotation.z = sx * 1.35;
        arm.rotation.y = -sz * sx * 0.55;
        for (const o of [0, 0.34]) {
          const n = put(
            st,
            new THREE.CylinderGeometry(0.06, 0.15, 0.36, 14, 1, true),
            M(0x4a4640, 0.45, 0.7, { side: THREE.DoubleSide }),
            sx * (1.45 - o * 0.4),
            -0.16,
            sz * (0.85 + o * 0.5),
          );
          n.rotation.z = sx * 0.3;
          this.flames.push(
            this.flame(st, n.position.clone().add(V(sx * 0.05, -0.16, 0)), 0.15, 4.2, 0.35, sx * 0.3),
          );
        }
      }
      const cap = new THREE.Group();
      G.add((this.parts.capsule = cap));
      put(
        cap,
        new THREE.CylinderGeometry(0.75, 2.25, 1.75, 48, 1, true),
        M(0xd8cfbc, 0.75, 0, { side: THREE.DoubleSide }),
        0,
        1.1,
        0,
      );
      put(cap, new THREE.CylinderGeometry(0.75, 0.75, 0.4, 32), M(0xb9b2a2, 0.7), 0, 2.15, 0);
      // the parachute: a disc, a gap and a band, with the red and white pattern
      const c = document.createElement('canvas');
      c.width = 1280;
      c.height = 128;
      const q = c.getContext('2d')!,
        bits =
          '0000000100000100100000101111111111111000010110100001110000111000010100011110100000001010001000011111111000011010'.split(
            '',
          );
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 80; x++) {
          q.fillStyle = bits[(x * 3 + y * 29) % bits.length] === '1' ? '#c8432a' : '#efe9dc';
          q.fillRect(x * 16, y * 32, 16, 32);
        }
      const tx = new THREE.CanvasTexture(c);
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.wrapS = THREE.RepeatWrapping;
      const silk = new THREE.MeshStandardMaterial({
        map: tx,
        side: THREE.DoubleSide,
        roughness: 0.8,
        emissive: 0xffffff,
        emissiveMap: tx,
        emissiveIntensity: 0.12,
      });
      const pc = new THREE.Group();
      G.add((this.parts.chute = pc));
      put(pc, new THREE.SphereGeometry(10.8, 80, 18, 0, 6.2832, 0.06, 0.95), silk, 0, 36, 0);
      put(pc, new THREE.CylinderGeometry(10.5, 10.6, 3.2, 80, 1, true), silk, 0, 38.6, 0);
      const L: number[] = [];
      for (let i = 0; i < 80; i++) {
        const a = (i / 80) * 6.2832;
        L.push(0, 2.4, 0, Math.cos(a) * 10.6, 37, Math.sin(a) * 10.6);
      }
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
      pc.add(
        new THREE.LineSegments(
          lg,
          new THREE.LineBasicMaterial({ color: 0xcfc6b4, transparent: true, opacity: 0.5 }),
        ),
      );
      const cb = new THREE.BufferGeometry();
      cb.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(18), 3));
      this.cable = new THREE.LineSegments(cb, new THREE.LineBasicMaterial({ color: 0xd8d2c6 }));
      this.cable.frustumCulled = false;
      G.add(this.cable);
    }
    this.dust = this.sheet(this.id === 'apollo');
    G.add(this.dust);
  }
  private flame(p: THREE.Object3D, at: THREE.Vector3, r: number, len: number, a: number, tilt = 0) {
    const g = new THREE.CylinderGeometry(r, r * 2.6, len, 24, 12, true).translate(0, -len / 2, 0),
      m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uK: { value: 0 }, uT: { value: 0 }, uA: { value: a } },
          vertexShader:
            'varying vec2 u; varying vec3 n,v; void main(){ u=uv; vec4 q=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(q.xyz); gl_Position=projectionMatrix*q; }',
          fragmentShader:
            'varying vec2 u; varying vec3 n,v; uniform float uK,uT,uA; void main(){ float d=1.-u.y, f=pow(abs(dot(n,v))+1e-3,1.5); float w=.8+.2*sin(uT*60.+d*30.)*sin(uT*37.); vec3 c=mix(vec3(1.,.86,.62),vec3(.55,.68,1.),smoothstep(0.,.4,d)); gl_FragColor=vec4(c*f*w*uK*uA*pow(max(1.-d,0.),2.2)*1.7,1.); }',
        }),
      );
    m.position.copy(at);
    m.rotation.z = tilt;
    m.frustumCulled = false;
    m.renderOrder = 9;
    p.add(m);
    return m;
  }
  /** Dust that the engines blow away: flat fast rays on the airless Moon, rolling clouds on Mars. */
  private sheet(vac: boolean) {
    const n = vac ? 5200 : 2600,
      P = new Float32Array(n * 3).map(() => Math.random()),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uT: { value: 0 },
          uK: { value: 0 },
          uO: { value: V() },
          uH: { value: 800 },
          uV: { value: vac ? 1 : 0 },
          uC: { value: vac ? V(0.62, 0.61, 0.58) : V(0.8, 0.5, 0.3) },
          uAge: { value: 0 },
        },
        vertexShader: `uniform float uT,uK,uH,uV,uAge; uniform vec3 uO; varying float vA,vR; void main(){ float r=position.y, life=mix(5.5,1.1,uV)*(.6+.8*r), a=fract(uT/life+position.z), th=position.x*6.2832; float sp=mix(9.,46.,uV)*(.5+r), d=mix(1.5,1.2,uV)+sp*life*(uV>.5?a:1.-exp(-a*2.2)*(1.-a*.2)); float y=mix(.4+a*7.*(.3+position.z)*(.4+r)+sin(a*9.+th*3.)*.6*a,.06+sin(3.1416*a)*(.35+1.5*r*r),uV); vec3 p=uO+vec3(cos(th)*d,y,sin(th)*d); p.xz+=vec2(sin(th*7.+a*3.),cos(th*5.+a*4.))*a*mix(3.,.4,uV); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; vR=r; float born=step(uT-a*life,uAge); vA=uK*smoothstep(0.,.08,a)*pow(1.-a,1.4)*step(.5,1.); gl_PointSize=clamp(mix(2.2+a*9.,.10+a*.9,uV)*uH/-q.z,1.,260.); vA*=smoothstep(.3,3.,-q.z); }`,
        fragmentShader: `varying float vA,vR; uniform vec3 uC; uniform float uV; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; gl_FragColor=vec4(uC*(.75+.4*vR)*(.8+.3*(1.-gl_PointCoord.y)),vA*(1.-d)*(1.-d)*mix(.16,.34,uV)); }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 8;
    return m;
  }
  drag(dx: number, dy: number) {
    this.free = true;
    this.yaw -= dx * 0.005;
    this.pit = clamp(this.pit + dy * 0.004, 0.02, 1.35);
  }
  wheel(d: number) {
    this.free = true;
    this.far = clamp(
      this.far * Math.exp(d * 0.0011),
      this.id === 'heli' || this.id === 'huygens' ? 1.2 : 6,
      260,
    );
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyR' && !e.repeat) {
      this.restart();
      return true;
    }
    if (e.code === 'KeyC' && !e.repeat) {
      this.free = !this.free;
      return true;
    }
    return false;
  }
  /** Where everything is at time t. */
  private stand(t: number, dt: number) {
    const d = this.def,
      S = this.site,
      T = d.touch;
    if (this.id === 'apollo') {
      const u = clamp(t / T, 0, 1),
        q = 1 - u,
        h = 330 * q ** 2.1 + 3.2 * q * (1 - q) * 2,
        x = 1050 * q ** 2.45;
      this.craft.set(S.x - x * 0.35, S.y + h, S.z - x * 0.94);
      const L = this.parts.craft;
      L.position.copy(this.craft);
      this.tiltX = 0.62 * q ** 0.8 * SS(q, 0, 0.35) + Math.sin(t * 0.9) * 0.012 * SS(q, 0, 0.1);
      L.rotation.set(-this.tiltX * 0.94, 0.5, this.tiltX * 0.35, 'YXZ');
      this.power = t < T ? 0.55 + 0.35 * Math.abs(Math.sin(t * 0.33)) : 0;
      if (t >= T) L.position.y = S.y - 0.02 + Math.exp(-(t - T) * 5) * 0.12 * Math.cos((t - T) * 14);
    } else if (this.id === 'heli') {
      const P = this.parts,
        up = SS(t, 12.2, 17.5) * (1 - SS(t, 45.5, 51.4)),
        h = 3 * up,
        w = 0.02 * up,
        spin = SS(t, 2, 11) * (1 - SS(t, 53, 60));
      this.craft.set(S.x + Math.sin(t * 0.9) * w * 3, S.y + h, S.z + Math.sin(t * 0.7 + 1) * w * 3);
      P.craft.position.copy(this.craft);
      P.craft.rotation.set(Math.sin(t * 1.7) * w, 0.4 + 1.676 * SS(t, 26, 31), Math.sin(t * 1.3) * w);
      const a = t < 11 ? 40 * (t - 2) ** 2 * 0.12 : t * 37;
      P.up.rotation.y = spin < 0.02 ? 0.5 : a;
      P.low.rotation.y = spin < 0.02 ? 1.2 : -a * 1.003;
      for (const n of ['upD', 'lowD']) {
        const u = ((P[n] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
        u.uK.value = SS(spin, 0.25, 0.9);
        u.uT.value = t;
      }
      P.up.visible = P.low.visible = true;
      P.up.children.forEach((c, i) => {
        if (i) c.visible = spin < 0.75;
      });
      P.low.children.forEach((c, i) => {
        if (i) c.visible = spin < 0.75;
      });
      const rx = S.x - 30,
        rz = S.z - 46;
      P.rover.position.set(rx, this.w.ground(rx, rz), rz);
      P.rover.rotation.set(0, 0.8, 0);
      this.power = spin * 0.3 * (1 - up * 0.75);
    } else if (this.id === 'huygens') {
      const P = this.parts,
        q = Math.max(0, T - t),
        h = q < 1 ? 5 * q : 5 * q + (q - 1) ** 1.35 * 0.55,
        dx = q ** 1.25 * 0.28;
      this.craft.set(S.x - dx, S.y + h, S.z - dx * 0.6);
      const sway = Math.sin(t * 0.8) * 0.06 * SS(q, 0, 3);
      P.craft.position.copy(this.craft);
      P.craft.position.y -= t >= T ? 0.05 : 0;
      P.craft.rotation.set(
        sway + (t >= T ? 0.07 : 0),
        0.5 + 0.25 * Math.min(t, T),
        sway * 0.6 - (t >= T ? 0.05 : 0),
      );
      const f = Math.max(0, t - T);
      P.chute.position.set(
        this.craft.x + f * f * 0.12 * SS(f, 0, 6),
        this.craft.y - Math.min(f * 1.7, 9.0),
        this.craft.z + f * 0.35,
      );
      P.chute.rotation.set(sway * 1.3, 0.1 * t, sway * 0.8 - Math.min(1.45, f * 0.22));
      P.chute.visible = f < 9;
      this.power = t > T - 0.1 && t < T + 0.7 ? 1 : 0;
    } else {
      const P = this.parts,
        sep = 17.5,
        hang = 50,
        c = this.craft; // under the parachute, then on engines, then on cables
      const hp = (s: number) =>
          s < sep
            ? 640 - 16 * s
            : s < hang
              ? lerp(640 - 16 * sep, 20, 1 - (1 - (s - sep) / (hang - sep)) ** 2.0)
              : s < T
                ? lerp(20, 7.4, ease((s - hang) / (T - hang)))
                : 7.4 + 1.2 * (s - T) ** 2 * 1.4,
        side = (s: number) => (s < sep ? 0 : 36 * ease(clamp((s - sep) / 14, 0, 1)));
      const h = hp(t);
      c.set(
        S.x + side(t) - 36 + (t > T ? (t - T) ** 2.2 * 1.6 : 0),
        S.y + h,
        S.z - (t < sep ? (sep - t) * 3 : 0),
      );
      const st = P.stage,
        ro = P.rover,
        cp = P.capsule,
        ch = P.chute;
      st.position.copy(c);
      st.rotation.set(
        0,
        0.3,
        t < sep
          ? 0
          : t < hang
            ? -0.3 * Math.sin(clamp((t - sep) / 14, 0, 1) * 6.283)
            : t > T
              ? -Math.min(0.7, (t - T) * 0.28)
              : 0,
      );
      const drop = t < hang ? 0.9 : lerp(0.9, 7.3, ease(clamp((t - hang) / 8, 0, 1)));
      ro.visible = true;
      if (t < T) {
        ro.position.set(c.x + Math.sin(t * 1.1) * 0.05 * drop, c.y - drop - 1.55, c.z);
        ro.rotation.set(0, 0.3 + Math.sin(t * 0.7) * 0.03, st.rotation.z * 0.6);
      } else {
        ro.position.set(S.x, S.y, S.z);
        ro.rotation.set(0, 0.3, 0);
      }
      if (t >= T - 0.02) ro.position.y = this.w.ground(ro.position.x, ro.position.z);
      const cs = t < sep ? 0 : t - sep;
      cp.visible = ch.visible = cs < 40;
      const up = V(c.x - side(t), S.y + 640 - 16 * t + cs * 9, S.z - (t < sep ? (sep - t) * 3 : 0) - cs * 5);
      cp.position.copy(up).y -= t < sep ? 1.6 : 1.6;
      const sway = Math.sin(t * 1.3) * 0.045;
      cp.rotation.set(sway, 0, sway * 0.7);
      ch.position.copy(cp.position);
      ch.rotation.set(sway * 1.4, t * 0.05, sway);
      st.visible = true;
      this.power = t < sep ? 0 : t < T ? 0.8 : t < T + 9 ? 1 : 0;
      st.visible = t < T + 9;
      if (t < sep) {
        ro.visible = st.visible = false;
      }
      const A = this.cable!.geometry.attributes.position as THREE.BufferAttribute;
      this.cable!.visible = t > hang - 1 && t < T;
      if (this.cable!.visible)
        for (let i = 0; i < 3; i++) {
          const a = i * 2.094 + 0.3;
          A.setXYZ(i * 2, c.x + Math.cos(a) * 0.6, c.y - 0.15, c.z + Math.sin(a) * 0.6);
          A.setXYZ(
            i * 2 + 1,
            ro.position.x + Math.cos(a) * 0.45,
            ro.position.y + 1.1,
            ro.position.z + Math.sin(a) * 0.45,
          );
        }
      A.needsUpdate = true;
    }
    if (this.last.y < 1e8 && dt > 0)
      this.speed.lerp(V().copy(this.craft).sub(this.last).divideScalar(dt), 0.2);
    this.last.copy(this.craft);
    const hh = this.craft.y - S.y,
      k =
        this.power *
        SS(-hh, -(this.id === 'apollo' ? 30 : this.id === 'heli' ? 2.6 : 34), this.id === 'heli' ? -0.1 : -4),
      D = (this.dust.material as THREE.ShaderMaterial).uniforms;
    D.uK.value +=
      (k - D.uK.value) * Math.min(1, dt * (k > D.uK.value ? 1.4 : this.id === 'apollo' ? 2.4 : 0.45));
    D.uT.value = t + 40;
    const gx = this.craft.x,
      gz = this.craft.z;
    if (t < T + 1 || this.id === 'apollo') D.uO.value.set(gx, this.w.ground(gx, gz), gz);
    D.uH.value = innerHeight / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    for (const f of this.flames) {
      const q = (f.material as THREE.ShaderMaterial).uniforms;
      q.uK.value = this.power;
      q.uT.value = t;
    }
    this.shake = k;
  }
  private shots(): Shot[] {
    const S = this.site,
      H = (x: number, z: number, y: number) => V(x, this.w.ground(x, z) + y, z);
    if (this.id === 'heli')
      return [
        {
          t: 0,
          cam: (L, _t, k) => [
            H(S.x + 1.9, S.z + 1.5, lerp(0.35, 0.5, k)),
            V(S.x, S.y + 0.3, S.z),
            lerp(40, 34, k),
          ],
        },
        {
          t: 7,
          cam: (L, _t, k) => [H(S.x + lerp(1.3, 1.6, k), S.z - 1.4, 0.16), V(S.x, S.y + 0.36, S.z), 44],
        },
        {
          t: 11.6,
          cam: (L, t) => [
            H(S.x + 4.6, S.z + 5.2, 0.9),
            V(S.x, S.y + 0.5, S.z).lerp(
              V()
                .copy(L.craft)
                .add(V(0, 0.3, 0)),
              0.75 + 0 * t,
            ),
            46,
          ],
        },
        {
          t: 20,
          cam: (L, t) => {
            const a = 0.4 + (t - 20) * 0.1;
            return [
              V()
                .copy(L.craft)
                .add(V(Math.sin(a) * 2.3, 0.55, Math.cos(a) * 2.3)),
              V()
                .copy(L.craft)
                .add(V(0, 0.32, 0)),
              44,
            ];
          },
        },
        {
          t: 33,
          cam: (L) => [
            V()
              .copy(L.craft)
              .add(V(0.02, 0.08, 0.02)),
            V(S.x - 0.4, S.y, S.z - 0.5),
            78,
          ],
        },
        {
          t: 38,
          cam: (L, _t, k) => [
            H(S.x - 25, S.z - 40, 2.1),
            V()
              .copy(L.craft)
              .add(V(0, 0.2, 0)),
            lerp(16, 11, k),
          ],
        },
        { t: 45, cam: (L) => [H(S.x + 2.4, S.z + 2.6, 0.42), V(S.x, S.y + 0.3, S.z).lerp(L.craft, 0.7), 50] },
        {
          t: 55,
          cam: (_L, t) => {
            const a = 0.8 + (t - 55) * 0.03;
            return [H(S.x + Math.sin(a) * 2.6, S.z + Math.cos(a) * 2.6, 0.6), V(S.x, S.y + 0.32, S.z), 42];
          },
        },
      ];
    if (this.id === 'huygens')
      return [
        {
          t: 0,
          cam: (L, t, k) => [
            V()
              .copy(L.craft)
              .add(V(7, lerp(1, 5, k), 9)),
            V()
              .copy(L.craft)
              .add(V(0, 4.2, 0)),
            56,
          ],
        },
        {
          t: 12,
          cam: (L, _t, k) => [
            V()
              .copy(L.craft)
              .add(V(lerp(2.3, 1.7, k), 1.1, lerp(1.6, 2.2, k))),
            V()
              .copy(L.craft)
              .add(V(0, 0.25, 0)),
            46,
          ],
        },
        {
          t: 22,
          cam: (L, t) => [
            V()
              .copy(L.craft)
              .add(V(0.9, 0.7, 0.4)),
            V()
              .copy(L.craft)
              .add(V(-1.4, -4, -2.2)),
            64,
          ],
        },
        {
          t: 33,
          cam: (L, _t, k) => [
            H(S.x + 9, S.z + 10, lerp(0.7, 1.0, k)),
            V()
              .copy(L.craft)
              .add(V(0, 3.5, 0)),
            lerp(20, 46, k),
          ],
        },
        { t: 41, cam: () => [H(S.x + 3.0, S.z + 2.6, 0.35), V(S.x, S.y + 0.7, S.z), 50] },
        {
          t: 53,
          cam: (_L, t) => {
            const a = 0.85 + (t - 53) * 0.03;
            return [H(S.x + Math.sin(a) * 4.4, S.z + Math.cos(a) * 4.4, 0.75), V(S.x, S.y + 0.35, S.z), 44];
          },
        },
      ];
    return this.id === 'apollo'
      ? [
          {
            t: 0,
            cam: (L, t, k) => [
              V()
                .copy(L.craft)
                .add(V(lerp(16, 11, k), lerp(3, -2, k), lerp(20, 17, k))),
              V()
                .copy(L.craft)
                .add(V(0, 3, 0)),
              42,
            ],
          },
          {
            t: 16,
            cam: (L, _t, k) => [
              V()
                .copy(L.craft)
                .add(V(lerp(13, 17, k), lerp(9, 13, k), lerp(17, 12, k))),
              V()
                .copy(L.craft)
                .add(V(-3, -1.5, -4)),
              48,
            ],
          },
          {
            t: 33,
            cam: (L, t) => [
              V()
                .copy(L.craft)
                .add(V(-1.2, 6.2, 1.4)),
              V(S.x, S.y - 4, S.z + 12).lerp(V(S.x - 2, S.y - 30, S.z + 26), clamp((t - 33) / 14, 0, 1)),
              62,
            ],
          },
          {
            t: 46,
            cam: (L, _t, k) => [
              H(S.x + 21, S.z + 11, lerp(0.7, 1.1, k)),
              V()
                .copy(L.craft)
                .add(V(0, 2.4, 0)),
              44,
            ],
          },
          {
            t: 59,
            cam: (_L, _t, k) => [
              H(S.x + 9, S.z - 12, lerp(0.5, 0.9, k)),
              V(S.x, S.y + 1.9, S.z),
              lerp(46, 52, k),
            ],
          },
          {
            t: 72,
            cam: (_L, t) => {
              const a = 2.2 + (t - 72) * 0.022;
              return [
                H(S.x + Math.sin(a) * 19, S.z + Math.cos(a) * -19, 2.6 + (t - 72) * 0.1),
                V(S.x, S.y + 3.4, S.z),
                48,
              ];
            },
          },
        ]
      : [
          {
            t: 0,
            cam: (L, t) => [
              V()
                .copy(L.parts.capsule.position)
                .add(V(30, lerp(-8, 4, t / 9), 34)),
              V()
                .copy(L.parts.capsule.position)
                .add(V(0, 17, 0)),
              58,
            ],
          },
          {
            t: 9,
            cam: (L, _t, k) => [
              V()
                .copy(L.parts.capsule.position)
                .add(V(9, lerp(-6, -9, k), 9)),
              V()
                .copy(L.parts.capsule.position)
                .add(V(0, 1, 0)),
              48,
            ],
          },
          {
            t: 19,
            cam: (L, _t, k) => [
              V()
                .copy(L.craft)
                .add(V(lerp(7, 10, k), 1.6, lerp(8, 6, k))),
              V()
                .copy(L.craft)
                .add(V(0, -0.8, 0)),
              46,
            ],
          },
          {
            t: 34,
            cam: (L, _t, k) => [
              H(S.x + 30, S.z + 26, lerp(1.6, 3, k)),
              V()
                .copy(L.craft)
                .add(V(0, -2, 0)),
              lerp(30, 40, k),
            ],
          },
          {
            t: 49,
            cam: (L, _t, k) => [
              V()
                .copy(L.craft)
                .add(V(lerp(9, 6, k), lerp(1, -3, k), 10)),
              V()
                .copy(L.craft)
                .add(V(0, -4.2, 0)),
              52,
            ],
          },
          {
            t: 60,
            cam: (L, t) => [
              H(S.x + 8.5, S.z + 8, 1.0),
              V(
                S.x,
                S.y +
                  (t < 67
                    ? 3.2
                    : lerp(3.2, 1.2, clamp((t - 67) / 5, 0, 1)) +
                      clamp(L.craft.y - S.y - 8, 0, 12) * 0.35 * (t < 70 ? 1 : Math.exp(-(t - 70)))),
                S.z,
              ),
              54,
            ],
          },
          {
            t: 80,
            cam: (_L, t) => {
              const a = 0.9 + (t - 80) * 0.035;
              return [H(S.x + Math.sin(a) * 6.4, S.z + Math.cos(a) * 6.4, 1.5), V(S.x, S.y + 1.1, S.z), 46];
            },
          },
        ];
  }
  update(dt0: number, time: number) {
    if (this.busy) return;
    if (!this.g.parent) this.w.scene.add(this.g); // a walk that was still ending took it away
    const d = this.def,
      dt = dt0 * this.rate,
      w = this.w;
    w.still(dt0, time);
    this.t = Math.min(this.t + dt, d.end + 1e9);
    const t = this.t;
    this.stand(t, dt);
    while (this.cueAt < d.cues.length && d.cues[this.cueAt].t <= t) {
      const c = d.cues[this.cueAt++];
      if (c.say) this.tell.say(c.say);
      else if (c.line) this.ui?.note(c.line, 5);
    }
    const c = this.camera,
      S = this.shots();
    let i = 0;
    while (i < S.length - 1 && S[i + 1].t <= t) i++;
    let p: THREE.Vector3,
      a: THREE.Vector3,
      f = 48;
    if (this.free) {
      a = V()
        .copy(
          this.id === 'rover' && t > d.touch
            ? this.parts.rover.position
            : this.id === 'rover' && t < 17.5
              ? this.parts.capsule.position
              : this.craft,
        )
        .add(V(0, this.id === 'apollo' ? 3 : 0.3, 0));
      p = V(
        Math.sin(this.yaw) * Math.cos(this.pit),
        Math.sin(this.pit),
        Math.cos(this.yaw) * Math.cos(this.pit),
      )
        .multiplyScalar(this.far)
        .add(a);
      p.y = Math.max(p.y, w.ground(p.x, p.z) + 0.5);
    } else [p, a, f] = S[i].cam(this, t, clamp((t - S[i].t) / ((S[i + 1]?.t ?? d.end) - S[i].t), 0, 1));
    const sh = this.shake * Math.min(1, 26 / p.distanceTo(this.craft));
    c.position.copy(p);
    c.fov = f;
    c.up.set(0, 1, 0);
    c.lookAt(a);
    c.rotateX((Math.sin(time * 43) + Math.sin(time * 71)) * 0.0022 * sh);
    c.rotateZ(Math.sin(time * 57) * 0.002 * sh);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.sharp = this.free ? null : { d: p.distanceTo(a), k: 0.55 };
    hear(this.am, w, 0);
    this.am.engine(
      this.id === 'huygens'
        ? 0
        : this.power *
            (this.id === 'apollo' ? 0.75 : clamp(40 / p.distanceTo(this.craft), 0.15, 1)) *
            (this.rate > 0 ? 1 : 0),
    );
    if (t > d.end && !this.over) {
      this.over = true;
      this.ui?.end(
        this.id === 'heli' ? 'The first flight on another planet' : 'Safely down',
        d.done,
        [
          { text: 'Watch again', main: true, run: () => this.restart() },
          {
            text: 'Look around',
            run: () => {
              this.ui?.end(null);
              this.free = true;
            },
          },
        ],
        true,
      );
    }
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    const d = this.def;
    ui.title(d.kind, d.name, d.note);
    ui.dock([
      { text: 'Start again', icon: 'motion', run: () => this.restart(), main: true },
      {
        text: 'My camera',
        icon: 'camera',
        run: () => {
          this.free = !this.free;
        },
        on: () => this.free,
      },
      {
        text: 'Half speed',
        run: () => {
          this.rate = this.rate === 0.5 ? 1 : 0.5;
        },
        on: () => this.rate === 0.5,
      },
      {
        text: 'Skip to the end',
        run: () => {
          this.t = Math.max(this.t, d.touch - 6);
          this.last.set(0, 1e9, 0);
          this.cueAt = d.cues.filter((c) => c.t < this.t).length;
        },
        hide: () => this.t > d.touch - 6,
      },
    ]);
    ui.note('Drag to take the camera yourself, press C to give it back.', 6);
  }
  hud(ui: PlayUi) {
    const t = this.t,
      down = t >= this.def.touch,
      rv = this.id === 'rover',
      h0 = this.craft.y - this.site.y,
      big = rv && h0 > 20 ? 2080 / 340 : 1,
      h = rv ? (t < 17.5 ? 3590 - 85 * t : h0 > 20 ? 20 + (h0 - 20) * big : h0) : h0,
      half = rv ? big : this.id === 'apollo' ? 0.5 : 1;
    /* the film is shortened, the numbers are those of the real flight */ if (this.id === 'heli') {
      ui.data([
        ['Height', `${Math.max(0, h0).toFixed(1)} m`, h0 > 0.05 ? 'ok' : undefined] as [string, string, 'ok'],
        ['Blades', `${Math.round(2537 * SS(t, 2, 11) * (1 - SS(t, 53, 60)))} turns a minute`],
        ['In the air', `${clamp(t - 12.6, 0, 39.1).toFixed(1)} s`],
      ]);
      return;
    }
    ui.data(
      down
        ? [
            ['Height', '0 m', 'ok'],
            ['Speed', '0 m/s', 'ok'],
          ]
        : [
            ['Height', `${Math.max(0, h).toFixed(h < 20 ? 1 : 0)} m`],
            ['Down', `${Math.abs(rv && t < 17.5 ? 85 : this.speed.y * half).toFixed(1)} m/s`],
            [
              'Forward',
              `${(Math.hypot(this.speed.x, this.speed.z) * (this.id === 'apollo' ? 0.5 : 1)).toFixed(1)} m/s`,
            ],
            ...(this.id === 'apollo'
              ? [['Fuel left', `${Math.max(6, 14 - t * 0.12).toFixed(0)} %`] as [string, string]]
              : []),
          ],
    );
  }
}
