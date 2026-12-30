import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { type Panel } from '../lib/cockpit';
import { cabin } from '../lib/cabin';
import { dress, model, rig, skin } from '../lib/hardware';
import { PilotShip } from '../lib/pilotship';
import { PLACES, type GamePlace } from '../data/gameplaces';
import { Backdrop } from '../game/backdrop';
import { boulder, junk, skinFor } from '../game/rocks';

export type Level = 'easy' | 'normal' | 'hard';
export const LEVEL: Record<
  Level,
  { name: string; speed: number; count: number; shield: number; score: number }
> = {
  easy: { name: 'Easy', speed: 0.78, count: 0.62, shield: 4, score: 0.7 },
  normal: { name: 'Normal', speed: 1, count: 1, shield: 3, score: 1 },
  hard: { name: 'Hard', speed: 1.24, count: 1.4, shield: 2, score: 1.6 },
};
/** What the rocks do, one after another. */
type Act = 'calm' | 'field' | 'stream' | 'wall' | 'giants' | 'cross' | 'shower';
const ACTS: Act[][] = [
  ['field', 'calm', 'stream', 'calm', 'wall'],
  ['cross', 'calm', 'giants', 'calm', 'shower'],
  ['wall', 'stream', 'calm', 'giants', 'shower'],
];
const SAY: Record<Act, [string, string]> = {
  calm: ['', ''],
  field: ['Scattered rocks', 'Find a way through'],
  stream: ['Rock stream', 'They all come from one side'],
  wall: ['Wall ahead', 'Look for the gap'],
  giants: ['Giants', 'You cannot break these. Go round'],
  cross: ['Crossfire', 'Watch the sides'],
  shower: ['Meteoroid shower', 'Small, fast and many'],
};
interface Rock {
  on: boolean;
  p: THREE.Vector3;
  v: THREE.Vector3;
  r: number;
  ax: THREE.Vector3;
  a: number;
  w: number;
  k: number;
  hp: number;
  hurt: number;
  near: boolean;
  big: boolean;
}
interface Gift {
  on: boolean;
  kind: 'gate' | 'shield' | 'slow' | 'charge';
  p: THREE.Vector3;
  o: THREE.Object3D;
  t: number;
}
export interface Tally {
  score: number;
  far: number;
  near: number;
  shot: number;
  gates: number;
  best: number;
  stage: number;
  time: number;
}
const W = 58,
  H = 32,
  FAR = 2700,
  RN = 360,
  LONG = 78,
  KINDS = 4,
  clamp = THREE.MathUtils.clamp,
  smooth = THREE.MathUtils.smoothstep,
  rnd = (a: number, b: number) => a + Math.random() * (b - a);
const M = new THREE.Matrix4(),
  Q = new THREE.Quaternion(),
  S = new THREE.Vector3(),
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  E = new THREE.Euler();

/** Run from the rocks: a game in many places of space. */
export class Game implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, 1, 0.5, 9000);
  exposure = 1;
  bloom = 0.62;
  tone = 0.75;
  overlay: Stage['overlay'] = null;
  place: GamePlace = PLACES[0];
  level: Level = 'normal';
  state: 'menu' | 'play' | 'pause' | 'over' | 'won' = 'menu';
  inside = false;
  px = 1;
  shield = 3;
  full = 3;
  heat = 0;
  charge = 0.6;
  tally: Tally = { score: 0, far: 0, near: 0, shot: 0, gates: 0, best: 0, stage: 1, time: 0 };
  combo = 1;
  private comboT = 0;
  endless = false;
  on: {
    say: (a: string, b: string, bad?: boolean) => void;
    hit: (left: number) => void;
    end: (won: boolean) => void;
    sound: (n: 'hit' | 'boom' | 'shot' | 'near' | 'gate' | 'gift' | 'dash' | 'warn' | 'slow' | 'win') => void;
    points: (n: number, text: string) => void;
  } = { say: () => {}, hit: () => {}, end: () => {}, sound: () => {}, points: () => {} };
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  aim = new THREE.Vector2();
  private useAim = false;
  fire = false;
  boost = false;
  back: Backdrop;
  private rocks: Rock[] = [];
  private hi: THREE.InstancedMesh[] = [];
  private lo: THREE.InstancedMesh[] = [];
  private geo = new Map<string, THREE.BufferGeometry[]>();
  private u = {
    tNz: { value: null as THREE.Texture | null },
    uRa: { value: new THREE.Vector3() },
    uRb: { value: new THREE.Vector3() },
    uGl: { value: new THREE.Vector3() },
    uTime: { value: 0 },
  };
  private pos = new THREE.Vector3();
  private goal = new THREE.Vector2();
  private vel = new THREE.Vector2();
  private roll = 0;
  private rollGo = 0;
  private dash = 0;
  dashWait = 0;
  private safe = 0;
  private shake = 0;
  private slow = 0;
  private slowK = 1;
  private act: Act = 'calm';
  private actT = 4;
  private actN = 0;
  private bag = 0;
  private flowDir = new THREE.Vector2();
  private wallAt = 0;
  private giftT = 6;
  private demo = true;
  private wreck = 0;
  private v = 150;
  private gun = 0;
  private camP = new THREE.Vector3(0, 7, 34);
  private fov = 60;
  private look = new THREE.Vector2();
  private ship = new THREE.Group();
  private fine: THREE.Group | null = null;
  private old = new PilotShip();
  private plume: THREE.ShaderMaterial;
  private asked = false;
  private sun = new THREE.DirectionalLight(0xffffff, 4);
  private rim = new THREE.DirectionalLight(0xffffff, 1);
  private fill = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
  private flash = new THREE.PointLight(0xff9a50, 0, 420, 1.4);
  private bolts: { o: THREE.Mesh; on: boolean; p: THREE.Vector3; to: Rock | null }[] = [];
  private gifts: Gift[] = [];
  private bits!: THREE.Points;
  private bitN = 0;
  private bitV = new Float32Array(1600 * 3);
  private bitL = new Float32Array(1600);
  private streaks: THREE.LineSegments;
  private puffs: THREE.InstancedMesh;
  private puffP: THREE.Vector4[] = [];
  private waves: { o: THREE.Mesh; t: number }[] = [];
  private bubble: THREE.Mesh;
  private snow: THREE.Points;
  private run = 0;
  constructor(private renderer: THREE.WebGLRenderer) {
    this.back = new Backdrop(renderer);
    this.u.tNz.value = noiseVolume(renderer);
    this.scene.add(
      this.back.group,
      this.sun,
      this.sun.target,
      this.rim,
      this.rim.target,
      this.fill,
      this.flash,
      this.ship,
      this.old.group,
    );
    this.old.group.scale.setScalar(5.6);
    for (let i = 0; i < RN; i++)
      this.rocks.push({
        on: false,
        p: new THREE.Vector3(),
        v: new THREE.Vector3(),
        r: 1,
        ax: new THREE.Vector3().randomDirection(),
        a: 0,
        w: 0,
        k: i % KINDS,
        hp: 1,
        hurt: 0,
        near: false,
        big: false,
      });
    const f = new THREE.CylinderGeometry(1, 1, 1, 36, 26, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.plume = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0.6 }, uTime: this.u.uTime },
      vertexShader: `uniform float uK; varying float vZ; varying vec3 vN,vP; void main(){ vZ=position.z; vec3 p=position; float r=.42+2.2*pow(vZ,.72)*(.5+.5*uK); p.xy*=r; p.z*=9.+18.*uK; vN=normalMatrix*vec3(normalize(position.xy+1e-4),-.12); vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
      fragmentShader: `uniform float uK,uTime; varying float vZ; varying vec3 vN,vP; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.7); float d=1.+.9*exp(-vZ*9.)*cos(vZ*95.); vec3 c=mix(vec3(.80,.88,1.),vec3(.30,.42,1.),smoothstep(0.,.35,vZ)); c=mix(c,vec3(1.,.70,.42),exp(-vZ*26.)); gl_FragColor=vec4(c*f*d*exp(-vZ*5.2)*(1.-vZ)*uK*2.4*(.94+.06*sin(uTime*70.)),1.); }`,
    });
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3,
        m = new THREE.Mesh(f, this.plume);
      m.position.set(0.6 * Math.cos(a), 0.6 * Math.sin(a), 6.5);
      m.frustumCulled = false;
      this.ship.add(m);
    }
    // Bolts of light
    {
      const g = new THREE.CapsuleGeometry(0.32, 11, 4, 10).rotateX(Math.PI / 2),
        m = new THREE.MeshBasicMaterial({
          color: new THREE.Color(1.4, 5.2, 8),
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
        });
      for (let i = 0; i < 26; i++) {
        const o = new THREE.Mesh(g, m);
        o.visible = false;
        o.frustumCulled = false;
        this.scene.add(o);
        this.bolts.push({ o, on: false, p: new THREE.Vector3(), to: null });
      }
    }
    // Sparks and splinters
    {
      const n = 1600,
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1e6), 3));
      g.setAttribute('c', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      this.bits = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uPx: { value: 1 } },
          vertexShader: `attribute vec4 c; uniform float uPx; varying vec4 vC; void main(){ vC=c; vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(1500.*uPx/-q.z*min(c.a,1.),1.,30.*uPx); if(c.a<=0.) gl_Position=vec4(9.); }`,
          fragmentShader: `varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb*vC.a*exp(-r*r*4.)*step(r,1.),1.); }`,
        }),
      );
      this.bits.frustumCulled = false;
      this.scene.add(this.bits);
    }
    // Dust that shows the speed
    {
      const n = 900,
        P = new Float32Array(n * 6),
        e = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const x = Math.random(),
          y = Math.random(),
          z = Math.random();
        P.set([x, y, z, x, y, z], i * 6);
        e[i * 2 + 1] = 1;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('e', new THREE.BufferAttribute(e, 1));
      this.streaks = new THREE.LineSegments(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uZ: { value: 0 },
            uV: { value: 1 },
            uC: { value: new THREE.Vector3(1, 1, 1) },
            uO: { value: new THREE.Vector2() },
          },
          vertexShader: `attribute float e; uniform float uZ,uV; uniform vec2 uO; varying float vA; void main(){ vec3 p; p.xy=(position.xy-.5)*vec2(420.,300.)+uO*.5; float z=fract(position.z+uZ); p.z=60.-900.*(1.-z); p.z-=e*uV; float l=length(p.xy-uO); vA=(1.-e*.85)*smoothstep(0.,.2,z)*smoothstep(5.,26.,l); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
          fragmentShader: `uniform vec3 uC; varying float vA; void main(){ gl_FragColor=vec4(uC*vA*.34,1.); }`,
        }),
      );
      this.streaks.frustumCulled = false;
      this.scene.add(this.streaks);
    }
    // Fine ice or dust that fills rings and comet tails
    {
      const n = 5200,
        P = new Float32Array(n * 3).map(() => Math.random()),
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      this.snow = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            uZ: { value: 0 },
            uPx: { value: 1 },
            uFlat: { value: 1 },
            uC: { value: new THREE.Vector3(1, 1, 1) },
          },
          vertexShader: `uniform float uZ,uPx,uFlat; varying float vA; void main(){ float z=fract(position.z+uZ); vec3 p; p.x=(position.x-.5)*1500.; float y=position.y-.5; p.y=mix(y*700.,sign(y)*pow(abs(y)*2.,2.6)*160.-86.,uFlat); p.z=40.-1500.*(1.-z); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; float s=fract(position.x*91.7+position.y*37.); vA=smoothstep(0.,.25,z)*(.35+.65*s)*smoothstep(8.,40.,-q.z); gl_PointSize=clamp((60.+240.*s*s*s)*uPx/-q.z,1.,7.*uPx); }`,
          fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(uC*(1.1-.6*r),vA*(1.-r*r)*.85); }`,
        }),
      );
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
    }
    // Thin clouds that sweep past
    {
      const n = 22,
        g = new THREE.PlaneGeometry(2, 2);
      this.puffs = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            ...this.u,
            uC: { value: new THREE.Vector3() },
            uD: { value: new THREE.Vector3() },
            uK: { value: 0 },
          },
          vertexShader: `varying vec2 q; varying float vS,vD; void main(){ q=position.xy; vS=instanceMatrix[0].x; vec4 c=viewMatrix*vec4(instanceMatrix[3].xyz,1.); vD=-c.z; c.xy+=position.xy*vS; gl_Position=projectionMatrix*c; }`,
          fragmentShader: `varying vec2 q; varying float vS,vD; uniform vec3 uC,uD; uniform float uK; ${FAST_NOISE} void main(){ float r=length(q); if(r>1.) discard; float n=fbm(vec3(q*1.7,vS*.13),5); float a=smoothstep(-.12,.55,n+.25-r*.55)*pow(1.-r,1.2); a*=smoothstep(60.,420.,vD)*smoothstep(2600.,1300.,vD); gl_FragColor=vec4(mix(uC,uD,clamp(.5+gnoise(vec3(q*2.,vS))*1.6,0.,1.))*a*uK,1.); }`,
        }),
        n,
      );
      this.puffs.frustumCulled = false;
      this.scene.add(this.puffs);
      for (let i = 0; i < n; i++)
        this.puffP.push(new THREE.Vector4(rnd(-700, 700), rnd(-420, 420), -rnd(100, 2600), rnd(220, 520)));
    }
    for (let i = 0; i < 4; i++) {
      const o = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uT: { value: 1 }, uC: { value: new THREE.Vector3(1, 0.5, 0.2) } },
          vertexShader: `varying vec2 q; void main(){ q=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*modelMatrix[0][0]; gl_Position=projectionMatrix*c; }`,
          fragmentShader: `varying vec2 q; uniform float uT; uniform vec3 uC; void main(){ float r=length(q); float f=pow(1.-uT,2.); float ring=exp(-pow((r-uT*.95)/.05,2.))*f; float core=exp(-r*r*(7.+uT*30.))*pow(1.-uT,5.)*2.2; gl_FragColor=vec4(uC*(ring*.9+core)+vec3(1.,.9,.7)*core*.6,1.); }`,
        }),
      );
      o.visible = false;
      o.frustumCulled = false;
      this.scene.add(o);
      this.waves.push({ o, t: 1 });
    }
    this.bubble = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uK: { value: 0 }, ...this.u },
        vertexShader: `varying vec3 vN,vP,vO; void main(){ vO=position; vN=normalMatrix*normal; vec4 q=modelViewMatrix*vec4(position,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
        fragmentShader: `varying vec3 vN,vP,vO; uniform float uK,uTime; ${FAST_NOISE} void main(){ float f=pow(max(1.-abs(dot(normalize(vN),normalize(vP))),0.),2.2); float h=.6+.8*gnoise(vO*5.+uTime*2.); gl_FragColor=vec4(vec3(.25,.75,1.4)*(f+.06)*h*uK,1.); }`,
      }),
    );
    this.bubble.scale.set(6.5, 6.5, 11.5);
    this.bubble.frustumCulled = false;
    this.scene.add(this.bubble);
    this.camera.position.set(0, 7, 34);
  }
  private wake() {
    if (this.asked) return;
    this.asked = true;
    void Promise.all([model('ship/ship'), skin('ship/Ship')])
      .then(([g, s]) => {
        dress(g, (n) => (n.endsWith('metal') ? s.metal : s.paint));
        const q = new THREE.Group();
        g.position.y = -7.6;
        g.rotation.y = Math.PI;
        q.add(g);
        q.rotation.order = 'YXZ';
        q.rotation.set(-Math.PI / 2, 0, 0);
        this.ship.add(q);
        this.fine = q;
      })
      .catch((e) => console.warn('realistic rocket', e));
    const sky = new THREE.Scene();
    sky.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(5, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec3 v; void main(){ vec3 d=normalize(v); float b=exp(-pow(dot(d,normalize(vec3(.3,.8,.4)))/.16,2.)); gl_FragColor=vec4(vec3(.035,.045,.07)+vec3(.30,.27,.25)*b+vec3(.8,.75,.65)*smoothstep(.86,.97,dot(d,normalize(vec3(-.6,.3,.5)))),1.); }`,
        }),
      ),
    );
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(sky, 0.02, 0.1, 20).texture;
    pm.dispose();
  }
  /** Fewer triangles on weak machines. */
  detail = 1;
  private dressRocks() {
    for (const m of [...this.hi, ...this.lo]) {
      this.scene.remove(m);
      m.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.hi = [];
    this.lo = [];
    const k = this.place.rock,
      mat = skinFor(k, this.u);
    const get = (key: string, make: () => THREE.BufferGeometry[]) => {
      let g = this.geo.get(key);
      if (!g) this.geo.set(key, (g = make()));
      return g;
    };
    const G =
        k === 'junk'
          ? get('junk', () => [junk(0), junk(1), junk(2), junk(0)])
          : get(`hi${this.detail}`, () =>
              [1, 2, 3, 4].map((i) => boulder(i, Math.round(9 + 9 * this.detail))),
            ),
      L = k === 'junk' ? G : get('lo', () => [1, 2, 3, 4].map((i) => boulder(i, 4)));
    for (let i = 0; i < KINDS; i++)
      for (const [g, to] of [
        [G[i], this.hi],
        [L[i], this.lo],
      ] as const) {
        const q = g.clone();
        q.setAttribute('hurt', new THREE.InstancedBufferAttribute(new Float32Array(RN / KINDS), 1));
        const m = new THREE.InstancedMesh(q, mat, RN / KINDS);
        m.count = 0;
        m.frustumCulled = false;
        this.scene.add(m);
        to.push(m);
      }
  }
  /** Shows a place, with the rocket flying by itself. */
  open(id: string) {
    this.wake();
    this.demo = true;
    const p = PLACES.find((q) => q.id === id) ?? PLACES[0],
      same = p === this.place && this.hi.length;
    this.place = p;
    this.back.open(p);
    if (!same) this.dressRocks();
    this.u.uRa.value.set(...p.ra);
    this.u.uRb.value.set(...p.rb);
    this.u.uGl.value.set(...(p.glow ?? [0, 0, 0]));
    this.sun.color.setRGB(...p.sunC);
    this.sun.intensity = p.power;
    const s = this.back.sunDir;
    this.sun.position.copy(s).multiplyScalar(100);
    if (s.z < -0.5) this.sun.position.addScaledVector(new THREE.Vector3(s.x > 0 ? 1 : -1, 0.9, 0.8), 70);
    this.rim.color.setRGB(...p.rim);
    this.rim.intensity = 2.4;
    this.rim.position.set(-this.sun.position.x, -40, -60);
    this.fill.color.setRGB(...p.amb);
    this.fill.groundColor.setRGB(p.rim[0] * 0.5, p.rim[1] * 0.5, p.rim[2] * 0.5);
    this.fill.intensity = 2.2;
    this.scene.environmentIntensity = 0.75;
    (this.streaks.material as THREE.ShaderMaterial).uniforms.uC.value.set(...p.dust);
    const pu = (this.puffs.material as THREE.ShaderMaterial).uniforms;
    pu.uC.value.set(...p.c[0]);
    pu.uD.value.set(...p.c[1]);
    pu.uK.value = p.puffs * 0.16;
    this.puffs.visible = p.puffs > 0;
    const sn = (this.snow.material as THREE.ShaderMaterial).uniforms;
    this.snow.visible = !!p.ringDust || p.id === 'comet';
    sn.uFlat.value = p.ringDust ? 1 : 0;
    sn.uC.value.set(...p.dust).multiplyScalar(p.id === 'mars' ? 0.5 : 0.8);
    this.reset();
    this.state = 'menu';
    this.demo = true;
    this.camP.set(-8, 8, 34);
    this.look.set(0, 2);
  }
  private reset() {
    for (const r of this.rocks) r.on = false;
    for (const g of this.gifts) {
      g.on = false;
      g.o.visible = false;
    }
    for (const b of this.bolts) {
      b.on = false;
      b.o.visible = false;
    }
    this.pos.set(0, 0, 0);
    this.goal.set(0, 0);
    this.vel.set(0, 0);
    this.aim.set(0, 0);
    this.act = 'field';
    this.actT = 9;
    this.actN = 0;
    this.bag = 0;
    this.slow = 0;
    this.slowK = 1;
    this.wreck = 0;
    this.safe = 2.5;
    this.shake = 0;
    this.heat = 0;
    this.giftT = 8;
    this.wallAt = 0;
    for (let i = 0; i < 110; i++) this.spawn({ z: -rnd(this.state === 'menu' || this.demo ? 60 : 700, FAR) });
    if (this.demo)
      for (let i = 0; i < 9; i++) {
        const a = rnd(0, 6.28);
        this.spawn({
          z: -rnd(60, 420),
          x: Math.cos(a) * rnd(40, 90),
          y: Math.sin(a) * rnd(28, 60),
          r: rnd(6, 17),
        });
      }
  }
  start(level = this.level) {
    this.level = level;
    this.demo = false;
    this.state = 'play';
    this.reset();
    this.full = this.shield = LEVEL[level].shield;
    this.charge = 0.7;
    this.combo = 1;
    this.endless = false;
    this.tally = { score: 0, far: 0, near: 0, shot: 0, gates: 0, best: 1, stage: 1, time: 0 };
    this.state = 'play';
    this.demo = false;
    this.act = 'calm';
    this.actT = 3;
    this.useAim = false;
    this.on.say('Stage 1 of 3', 'Stay alive until the jump point');
  }
  pause(on: boolean) {
    if (this.state === 'play' && on) this.state = 'pause';
    else if (this.state === 'pause' && !on) this.state = 'play';
  }
  goOn() {
    this.endless = true;
    this.state = 'play';
    this.safe = 3;
    this.act = 'calm';
    this.actT = 3;
  }
  get speed() {
    return this.v;
  }
  get slowed() {
    return this.slow;
  }
  get dashing() {
    return this.dash > 0;
  }
  get left() {
    return Math.max(0, LONG * 3 - this.tally.time);
  }
  private spawn(
    o: { z?: number; x?: number; y?: number; r?: number; v?: THREE.Vector3; big?: boolean } = {},
  ) {
    const r = this.rocks.find((q) => !q.on);
    if (!r) return null;
    const hunt = Math.random() < 0.34;
    r.on = true;
    r.near = false;
    r.hurt = 0;
    r.big = !!o.big;
    r.r = o.r ?? (Math.random() < 0.1 ? rnd(12, 22) : rnd(3, 11));
    const z = o.z ?? -FAR;
    r.p.set(
      o.x ?? (hunt ? this.pos.x + rnd(-10, 10) : rnd(-W * 2.3, W * 2.3)),
      o.y ?? (hunt ? this.pos.y + rnd(-7, 7) : rnd(-H * 2.4, H * 2.4)),
      z,
    );
    r.v.copy(o.v ?? A.set(rnd(-3, 3), rnd(-2, 2), 0));
    r.ax.randomDirection();
    r.a = rnd(0, 6.28);
    r.w = rnd(-1, 1) * (9 / (r.r + 6));
    r.hp = r.big ? 1e9 : r.r > 13 ? 4 : r.r > 7.5 ? 2 : 1;
    return r;
  }
  /** Sends the next rocks, by what the present act asks for. */
  private direct(dt: number) {
    const L = LEVEL[this.level],
      den = this.place.hard * (this.demo ? 0.75 : L.count) * (0.82 + 0.18 * (this.tally.stage - 1));
    this.actT -= dt;
    this.bag += dt;
    if (this.actT <= 0) {
      const T = ACTS[(this.tally.stage - 1) % 3];
      this.act = this.demo ? 'field' : T[this.actN++ % T.length];
      this.actT = this.act === 'calm' ? 5 : this.act === 'wall' ? 17 : 14.5;
      this.bag = 0;
      this.wallAt = 0;
      const a = Math.random() * 6.28;
      this.flowDir.set(Math.cos(a), Math.sin(a) * 0.6);
      if (!this.demo && this.act !== 'calm') {
        this.on.say(...SAY[this.act]);
        if (this.act === 'wall' || this.act === 'giants') this.on.sound('warn');
      }
    }
    const every =
      { calm: 0.5, field: 0.105, stream: 0.085, wall: 0.2, giants: 0.16, cross: 0.14, shower: 0.055 }[
        this.act
      ] / den;
    let guard = 0;
    while (this.bag > every && guard++ < 8) {
      this.bag -= every;
      if (this.act === 'stream') {
        const d = this.flowDir,
          k = rnd(34, 60),
          t = FAR / Math.max(this.v, 80);
        this.spawn({
          v: B.set(d.x * k, d.y * k, 0),
          x: this.pos.x * 0.6 - d.x * k * t + rnd(-75, 75),
          y: this.pos.y * 0.6 - d.y * k * t + rnd(-48, 48),
          r: rnd(3, 10),
        });
      } else if (this.act === 'giants') {
        const b = Math.random() < 0.17;
        this.spawn(
          b
            ? { big: true, r: rnd(42, 78), x: rnd(-W * 1.5, W * 1.5), y: rnd(-H * 1.4, H * 1.4) }
            : { r: rnd(2.5, 7) },
        );
      } else if (this.act === 'cross') {
        const s = Math.random() < 0.5 ? -1 : 1,
          k = rnd(70, 125),
          t = FAR / Math.max(this.v, 80);
        this.spawn({
          v: B.set(-s * k, rnd(-8, 8), 0),
          x: s * k * t + this.pos.x + rnd(-50, 50),
          y: this.pos.y + rnd(-26, 26),
          r: rnd(4, 12),
        });
      } else if (this.act === 'shower')
        this.spawn({ r: rnd(2, 5), v: B.set(rnd(-12, 12), rnd(-8, 8), rnd(60, 210)) });
      else this.spawn();
    }
    if (this.act === 'wall' && (this.wallAt -= dt) <= 0 && this.actT > 4) {
      this.wallAt = 4.6 / Math.sqrt(den);
      const gx = rnd(-W * 0.72, W * 0.72),
        gy = rnd(-H * 0.66, H * 0.66),
        R = 19;
      for (let i = -4; i <= 4; i++)
        for (let j = -2; j <= 2; j++) {
          const x = i * 21 + rnd(-3, 3) + (j % 2) * 9,
            y = j * 20 + rnd(-3, 3);
          if (Math.hypot(x - gx, y - gy) < R + 11) continue;
          this.spawn({ x, y, z: -FAR + rnd(-22, 22), r: rnd(9.5, 13.5), v: B.set(0, 0, 0) });
        }
      this.gift('gate', gx, gy, -FAR);
    }
    if ((this.giftT -= dt) < 0) {
      this.giftT = rnd(6, 10);
      if (!this.demo) {
        const h = Math.random();
        this.gift(
          this.shield < this.full && h < 0.42 ? 'shield' : h < 0.6 ? 'charge' : h < 0.78 ? 'slow' : 'gate',
          rnd(-W * 0.75, W * 0.75),
          rnd(-H * 0.7, H * 0.7),
          -FAR,
        );
      }
    }
  }
  private gift(kind: Gift['kind'], x: number, y: number, z: number) {
    let g = this.gifts.find((q) => !q.on && q.kind === kind);
    if (!g) {
      const o = new THREE.Group(),
        glow = (r: number, gg: number, b: number) =>
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(r, gg, b),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        c = {
          gate: [3.2, 1.7, 0.45],
          shield: [0.35, 1.5, 3.4],
          slow: [2.1, 0.7, 3.2],
          charge: [0.7, 3, 0.9],
        }[kind] as [number, number, number];
      if (kind === 'gate') {
        o.add(
          new THREE.Mesh(new THREE.TorusGeometry(13, 0.42, 10, 80), glow(...c)),
          new THREE.Mesh(
            new THREE.TorusGeometry(14.6, 0.12, 6, 80),
            glow(c[0] * 0.5, c[1] * 0.5, c[2] * 0.5),
          ),
        );
        for (let i = 0; i < 8; i++) {
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.4, 0.5), glow(...c)),
            a = (i / 8) * 6.283;
          m.position.set(Math.cos(a) * 14.6, Math.sin(a) * 14.6, 0);
          m.rotation.z = a - Math.PI / 2;
          o.add(m);
        }
      } else {
        o.add(
          new THREE.Mesh(
            kind === 'shield'
              ? new THREE.IcosahedronGeometry(2.1, 2)
              : kind === 'slow'
                ? new THREE.TorusKnotGeometry(1.5, 0.42, 90, 12)
                : new THREE.OctahedronGeometry(2.4),
            glow(...c),
          ),
        );
        for (let i = 0; i < 2; i++) {
          const m = new THREE.Mesh(
            new THREE.TorusGeometry(4.2 + i * 0.8, 0.13, 8, 60),
            glow(c[0] * 0.6, c[1] * 0.6, c[2] * 0.6),
          );
          m.rotation.x = 1.2 + i;
          o.add(m);
        }
      }
      this.scene.add(o);
      this.gifts.push((g = { on: false, kind, p: new THREE.Vector3(), o, t: 0 }));
    }
    g.on = true;
    g.p.set(x, y, z);
    g.o.visible = true;
    g.t = 0;
  }
  private spark(p: THREE.Vector3, n: number, v: number, c: [number, number, number], life = 1) {
    const P = this.bits.geometry.getAttribute('position') as THREE.BufferAttribute,
      C = this.bits.geometry.getAttribute('c') as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const k = (this.bitN = (this.bitN + 1) % 1600);
      A.randomDirection().multiplyScalar(v * Math.random() ** 0.6);
      this.bitV.set([A.x, A.y, A.z + v * 0.4], k * 3);
      this.bitL[k] = life * rnd(0.4, 1.2);
      P.setXYZ(k, p.x, p.y, p.z);
      const w = rnd(0.5, 1.3);
      C.setXYZW(k, c[0] * w, c[1] * w, c[2] * w, 1);
    }
    P.needsUpdate = C.needsUpdate = true;
  }
  private boom(p: THREE.Vector3, r: number, c: [number, number, number] = [1, 0.52, 0.2]) {
    const w = this.waves.reduce((a, b) => (b.t > a.t ? b : a));
    w.t = 0;
    w.o.position.copy(p);
    w.o.scale.setScalar(Math.min(r, 14) * 3.4 + 8);
    (w.o.material as THREE.ShaderMaterial).uniforms.uC.value.set(...c);
    w.o.visible = true;
    this.flash.position.copy(p);
    this.flash.color.setRGB(...c);
    this.flash.intensity = 2600 * Math.min(2, r / 8);
    this.spark(p, Math.min(90, 24 + r * 4), 30 + r * 3, c);
    this.spark(p, 22, 22 + r, this.place.ra.map((q) => q * 1.4) as [number, number, number], 1.7);
  }
  private crack(r: Rock) {
    r.on = false;
    this.boom(r.p, r.r);
    this.on.sound('boom');
    if (r.r > 7) {
      const n = r.r > 13 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const q = this.spawn({
          x: r.p.x + rnd(-1, 1) * r.r * 0.5,
          y: r.p.y + rnd(-1, 1) * r.r * 0.5,
          z: r.p.z - rnd(0, r.r),
          r: r.r * rnd(0.28, 0.42),
          v: B.set(rnd(-1, 1) * 34, rnd(-1, 1) * 28, -14),
        });
        if (q) {
          q.hurt = 1;
          q.hp = 1;
        }
      }
    }
  }
  private score(n: number, text: string) {
    const k = Math.round(n * this.combo * LEVEL[this.level].score);
    this.tally.score += k;
    this.on.points(k, text);
  }
  shoot() {
    if (this.state !== 'play' || this.gun > 0 || this.heat > 0.96 || this.wreck > 0) return;
    const b = this.bolts.filter((q) => !q.on).slice(0, 2);
    if (b.length < 2) return;
    this.gun = 0.17;
    this.heat = Math.min(1, this.heat + 0.085);
    this.on.sound('shot');
    let best: Rock | null = null,
      bs = 0.13;
    for (const r of this.rocks)
      if (r.on && r.p.z < -40 && r.p.z > -1500) {
        const d =
            Math.hypot(r.p.x - this.pos.x - this.vel.x * 0.1, r.p.y - this.pos.y) / -r.p.z -
            (r.r / -r.p.z) * 0.8,
          s = d + -r.p.z * 0.00003;
        if (s < bs) {
          bs = s;
          best = r;
        }
      }
    b.forEach((q, i) => {
      q.on = true;
      q.to = best;
      q.p.set(this.pos.x + (i ? 3.4 : -3.4), this.pos.y - 0.6, -6);
      q.o.visible = true;
    });
  }
  dodge(s: number) {
    if (this.state !== 'play' || this.dashWait > 0 || this.wreck > 0) return;
    this.dash = 0.42 * s;
    this.dashWait = 1.9;
    this.safe = Math.max(this.safe, 0.55);
    this.rollGo += s * Math.PI * 2;
    this.on.sound('dash');
  }
  private hurt(r: Rock) {
    if (this.safe > 0 || this.demo || this.state !== 'play') return;
    if (r.big) {
      this.pos.x += Math.sign(this.pos.x - r.p.x || 1) * 6;
    } else this.crack(r);
    this.shield--;
    this.safe = 1.9;
    this.shake = 1.4;
    this.combo = 1;
    this.on.sound('hit');
    this.on.hit(this.shield);
    if (this.shield < 0) {
      this.wreck = 0.001;
      this.boom(this.pos, 26, [1, 0.6, 0.3]);
      this.spark(this.pos, 220, 90, [1, 0.62, 0.3], 2.2);
      this.on.sound('boom');
    }
  }
  /** The rocket finds its own way, for the view behind the menu. */
  private pilot() {
    let fx = -this.pos.x * 0.02,
      fy = -this.pos.y * 0.03;
    for (const r of this.rocks)
      if (r.on && r.p.z > -520 && r.p.z < 6) {
        const t = -r.p.z / this.v,
          dx = this.pos.x - r.p.x - r.v.x * t,
          dy = this.pos.y - r.p.y - r.v.y * t,
          d = Math.hypot(dx, dy) + 0.1,
          R = r.r + 13;
        if (d < R * 1.8) {
          const k = (1.8 - d / R) * (1.4 + 160 / (90 - r.p.z));
          fx += (dx / d) * k;
          fy += (dy / d) * k;
        }
      }
    this.goal.set(clamp(this.pos.x + fx * 26, -W, W), clamp(this.pos.y + fy * 26, -H, H));
  }
  update(dt0: number, time: number) {
    const hold = this.state === 'pause',
      dt = hold ? 0 : Math.min(dt0, 0.05),
      L = LEVEL[this.level],
      play = this.state === 'play';
    this.u.uTime.value = time;
    this.slow = Math.max(0, this.slow - dt);
    this.slowK += ((this.slow > 0 ? 0.42 : 1) - this.slowK) * (1 - Math.exp(-dt * 6));
    const wd = dt * this.slowK,
      T = this.tally;
    if (play && !this.wreck) {
      T.time += wd;
      T.far += this.v * wd;
      T.score += this.v * wd * 0.04 * L.score * this.combo;
      const st = Math.floor(T.time / LONG) + 1;
      if (st > T.stage) {
        T.stage = st;
        if (st > 3 && !this.endless) {
          this.state = 'won';
          this.on.sound('win');
          this.on.end(true);
        } else {
          this.on.say(st > 3 ? `Stage ${st}` : `Stage ${st} of 3`, 'Faster now');
          this.actN = 0;
        }
      }
    }
    // Speed
    const boosting =
        play &&
        (this.boost || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) &&
        this.charge > 0.01,
      base = 215 * L.speed * (1 + 0.14 * (Math.min(T.stage, 8) - 1));
    if (boosting) this.charge = Math.max(0, this.charge - dt * 0.24);
    else this.charge = Math.min(1, this.charge + dt * 0.035);
    const want = this.wreck
      ? 40
      : this.state === 'won'
        ? 900
        : this.demo
          ? 190
          : base * (boosting ? 1.75 : 1);
    this.v += (want - this.v) * (1 - Math.exp(-dt * 1.8));
    // Steering: the pointer says where to go; keys and the stick push
    const k = this.keys;
    let kx =
        (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
        (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) +
        this.stick.x,
      ky =
        (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) -
        (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) -
        this.stick.y;
    if (kx || ky) this.useAim = false;
    if (this.demo || this.state === 'won') this.pilot();
    else if (this.useAim) this.goal.set(this.aim.x * W * 1.08, this.aim.y * H * 1.12);
    else this.goal.set(this.pos.x + kx * 46, this.pos.y + ky * 40);
    this.goal.x = clamp(this.goal.x, -W, W);
    this.goal.y = clamp(this.goal.y, -H, H);
    const gx = clamp((this.goal.x - this.pos.x) * 3.4, -96, 96),
      gy = clamp((this.goal.y - this.pos.y) * 3.4, -78, 78),
      e = 1 - Math.exp(-dt * 7.5);
    if (!this.wreck) {
      this.vel.x += (gx - this.vel.x) * e;
      this.vel.y += (gy - this.vel.y) * e;
      if (this.dash) {
        const s = Math.sign(this.dash);
        this.pos.x += s * 78 * dt;
        this.dash = Math.abs(this.dash) <= dt ? 0 : this.dash - s * dt;
      }
      this.pos.x = clamp(this.pos.x + this.vel.x * dt, -W, W);
      this.pos.y = clamp(this.pos.y + this.vel.y * dt, -H, H);
    }
    this.dashWait = Math.max(0, this.dashWait - dt);
    this.safe = Math.max(0, this.safe - dt);
    this.gun = Math.max(0, this.gun - dt);
    this.heat = Math.max(0, this.heat - dt * 0.34);
    this.shake *= Math.exp(-dt * 2.6);
    this.roll += (this.rollGo - this.roll) * (1 - Math.exp(-dt * 7));
    if (this.comboT > 0 && (this.comboT -= dt) <= 0) this.combo = 1;
    if ((this.fire || k.has('Space')) && play) this.shoot();
    if (this.state !== 'over' && !hold) this.direct(wd);
    if (this.wreck) {
      this.wreck += dt;
      if (this.wreck > 1.7 && play) {
        this.state = 'over';
        this.on.end(false);
      }
    }
    // Rocks
    const step = this.v * wd,
      cH = [0, 0, 0, 0],
      cL = [0, 0, 0, 0],
      sx = this.pos.x,
      sy = this.pos.y;
    let warn: { x: number; y: number }[] | null = null;
    void warn;
    for (const r of this.rocks) {
      if (!r.on) continue;
      const z0 = r.p.z;
      r.p.z += step + r.v.z * wd;
      r.p.x += r.v.x * wd;
      r.p.y += r.v.y * wd;
      r.a += r.w * wd;
      r.hurt = Math.max(0, r.hurt - wd * 1.6);
      if (r.p.z > 90 + r.r) {
        r.on = false;
        continue;
      }
      if (z0 - r.r < 6 && r.p.z + r.r > -7 && !this.wreck) {
        const d = Math.hypot(r.p.x - sx, r.p.y - sy),
          reach = r.big
            ? Math.sqrt(Math.max(0, (r.r * 0.86) ** 2 - Math.min(Math.abs(r.p.z), Math.abs(z0)) ** 2)) + 2.6
            : r.r * 0.86 + 2.4;
        if (d < reach && Math.min(Math.abs(r.p.z), Math.abs(z0), z0 * r.p.z < 0 ? 0 : 1e9) < r.r * 0.8 + 6) {
          this.hurt(r);
          if (!r.on) continue;
        } else if (!r.near && r.p.z > -2 && d < reach + 6.5 && play) {
          r.near = true;
          T.near++;
          this.combo = Math.min(9, this.combo + 1);
          T.best = Math.max(T.best, this.combo);
          this.comboT = 4.5;
          this.score(50, 'Close');
          this.on.sound('near');
          this.charge = Math.min(1, this.charge + 0.05);
          this.shake = Math.max(this.shake, 0.22);
        }
      }
      const near = r.p.z > -230 - r.r * 7,
        list = near ? this.hi : this.lo,
        c = near ? cH : cL,
        m = list[r.k];
      if (!m || c[r.k] >= RN / KINDS) continue;
      M.compose(r.p, Q.setFromAxisAngle(r.ax, r.a), S.setScalar(r.r * smooth(r.p.z, -FAR - 30, -FAR + 260)));
      m.setMatrixAt(c[r.k], M);
      (m.geometry.getAttribute('hurt') as THREE.BufferAttribute).setX(c[r.k]++, r.hurt * r.hurt);
    }
    this.hi.forEach((m, i) => {
      m.count = cH[i];
      m.instanceMatrix.needsUpdate = true;
      m.geometry.getAttribute('hurt').needsUpdate = true;
    });
    this.lo.forEach((m, i) => {
      m.count = cL[i];
      m.instanceMatrix.needsUpdate = true;
      m.geometry.getAttribute('hurt').needsUpdate = true;
    });
    // Shots
    for (const b of this.bolts) {
      if (!b.on) continue;
      const t = b.to?.on ? b.to : null,
        sp = 1500 * dt;
      let hit: Rock | null = null;
      if (t) {
        A.copy(t.p).sub(b.p);
        const d = A.length();
        if (d < sp + t.r + step) hit = t;
        A.divideScalar(d);
        b.o.quaternion.setFromUnitVectors(B.set(0, 0, -1), A);
        b.p.addScaledVector(A, sp);
      } else {
        b.o.quaternion.identity();
        b.p.z -= sp;
        for (const r of this.rocks)
          if (
            r.on &&
            Math.abs(r.p.z - b.p.z) < sp + r.r &&
            Math.hypot(r.p.x - b.p.x, r.p.y - b.p.y) < r.r + 1
          ) {
            hit = r;
            break;
          }
      }
      b.o.position.copy(b.p);
      if (hit) {
        b.on = b.o.visible = false;
        hit.hurt = 1;
        this.spark(b.p, 12, 40, [0.5, 1.4, 2], 0.5);
        if (--hit.hp <= 0) {
          T.shot++;
          this.score(hit.r > 13 ? 120 : hit.r > 7 ? 50 : 25, '');
          this.crack(hit);
        }
      } else if (b.p.z < -1900) b.on = b.o.visible = false;
    }
    // Gates and gifts
    for (const g of this.gifts) {
      if (!g.on) continue;
      const z0 = g.p.z;
      g.p.z += step;
      g.t += dt;
      g.o.position.copy(g.p);
      if (g.kind === 'gate') g.o.rotation.z = g.t * 0.5;
      else g.o.rotation.set(g.t * 0.9, g.t * 1.3, 0);
      g.o.scale.setScalar(smooth(g.p.z, -FAR, -FAR + 500));
      if (z0 <= 0 && g.p.z > 0) {
        const d = Math.hypot(g.p.x - sx, g.p.y - sy);
        if (play && !this.wreck && d < (g.kind === 'gate' ? 13.5 : 8.5)) {
          g.on = g.o.visible = false;
          if (g.kind === 'gate') {
            T.gates++;
            this.combo = Math.min(9, this.combo + 1);
            T.best = Math.max(T.best, this.combo);
            this.comboT = 6;
            this.score(200, 'Gate');
            this.charge = Math.min(1, this.charge + 0.22);
            this.on.sound('gate');
            this.spark(this.pos, 40, 46, [1.6, 0.9, 0.3], 0.8);
          } else {
            this.on.sound(g.kind === 'slow' ? 'slow' : 'gift');
            if (g.kind === 'shield') {
              this.shield = Math.min(this.full, this.shield + 1);
              this.on.hit(this.shield);
              this.on.points(0, 'Shield repaired');
            } else if (g.kind === 'slow') {
              this.slow = 5;
              this.on.points(0, 'Slow time');
            } else {
              this.charge = 1;
              this.heat = 0;
              this.on.points(0, 'Full power');
            }
            this.spark(this.pos, 40, 40, [0.4, 1.2, 1.8], 0.8);
          }
        }
      }
      if (g.p.z > 60) g.on = g.o.visible = false;
    }
    // Sparks
    {
      const P = this.bits.geometry.getAttribute('position') as THREE.BufferAttribute,
        C = this.bits.geometry.getAttribute('c') as THREE.BufferAttribute,
        p = P.array as Float32Array,
        c = C.array as Float32Array;
      for (let i = 0; i < 1600; i++) {
        if (this.bitL[i] <= 0) continue;
        this.bitL[i] -= wd;
        const q = i * 3;
        p[q] += this.bitV[q] * wd;
        p[q + 1] += this.bitV[q + 1] * wd;
        p[q + 2] += (this.bitV[q + 2] + this.v * 0.55) * wd;
        c[i * 4 + 3] = Math.max(0, Math.min(1, this.bitL[i] * 1.6));
      }
      P.needsUpdate = C.needsUpdate = true;
      (this.bits.material as THREE.ShaderMaterial).uniforms.uPx.value = this.px;
    }
    for (const w of this.waves)
      if (w.t < 1) {
        w.t = Math.min(1, w.t + wd * 1.25);
        w.o.position.z += step * 0.6;
        (w.o.material as THREE.ShaderMaterial).uniforms.uT.value = w.t;
        w.o.visible = w.t < 1;
      }
    this.flash.intensity *= Math.exp(-dt * 7);
    // The rocket
    const real = rig.real && !!this.fine,
      dead = this.wreck > 0.05,
      show =
        !dead &&
        !(this.inside && !this.demo) &&
        !(
          this.safe > 0 &&
          !this.dash &&
          play &&
          this.safe < 1.9 &&
          T.time > 3 &&
          Math.floor(time * 14) % 2 === 0
        );
    this.ship.visible = show && real;
    this.old.group.visible = show && !real;
    E.set(this.vel.y * 0.0042, -this.vel.x * 0.0036, -this.vel.x * 0.0072 - this.roll, 'YXZ');
    this.ship.position.copy(this.pos);
    this.ship.rotation.copy(E);
    this.old.group.position.copy(this.pos);
    this.old.group.rotation.copy(E);
    const power = dead ? 0 : boosting || this.state === 'won' ? 1.25 : 0.62;
    this.plume.uniforms.uK.value += (power - this.plume.uniforms.uK.value) * (1 - Math.exp(-dt * 8));
    this.old.set(power, time, 60, 0);
    this.bubble.position.copy(this.pos);
    this.bubble.rotation.copy(E);
    const bu = (this.bubble.material as THREE.ShaderMaterial).uniforms.uK;
    bu.value = dead || this.demo ? 0 : clamp(this.safe * 0.9, 0, 1) * 1.1 + 0.02 * Math.max(0, this.shield);
    this.bubble.visible = bu.value > 0.01 && !this.inside;
    // Dust, clouds, scenery
    this.run += step;
    const su = (this.streaks.material as THREE.ShaderMaterial).uniforms;
    su.uZ.value = (this.run / 900) % 1;
    su.uV.value = 2 + this.v * this.slowK * (this.state === 'won' ? 0.5 : 0.055);
    su.uO.value.set(sx, sy);
    const sn = (this.snow.material as THREE.ShaderMaterial).uniforms;
    sn.uZ.value = (this.run / 1500) % 1;
    sn.uPx.value = this.px;
    if (this.puffs.visible) {
      this.puffP.forEach((q, i) => {
        q.z += step * 0.55;
        if (q.z > 200) {
          q.set(rnd(-800, 800), rnd(-460, 460), -2600, rnd(220, 560));
        }
        M.makeScale(q.w, 1, 1).setPosition(q.x, q.y, q.z);
        this.puffs.setMatrixAt(i, M);
      });
      this.puffs.instanceMatrix.needsUpdate = true;
    }
    // Camera
    const cam = this.camera,
      e2 = 1 - Math.exp(-dt0 * (hold ? 0 : 5)),
      sh = this.shake * 0.9 + (boosting ? 0.12 : 0),
      jx = Math.sin(time * 57) * sh,
      jy = Math.sin(time * 71 + 1) * sh,
      tall = cam.aspect < 0.8;
    this.overlay = null;
    const seat = this.inside && !this.demo && !dead;
    if (seat) {
      cam.position.set(sx + jx * 0.3, sy + 1.2 + jy * 0.3, -2);
      E.set(this.vel.y * 0.0026, -this.vel.x * 0.0026, -this.vel.x * 0.003 - this.roll, 'YXZ');
      cam.rotation.copy(E);
      this.fov += (72 + (boosting ? 9 : 0) - this.fov) * e2;
    } else {
      const menu = this.state === 'menu',
        t = time * 0.12,
        d = tall ? 50 : 33;
      if (menu) A.set(sx + Math.sin(t) * 26 - 8, sy + 7 + Math.sin(t * 0.7) * 6, 27 + Math.cos(t) * 8);
      else A.set(sx * 0.8, sy * 0.76 + 7.2, d + (boosting ? 7 : 0));
      this.camP.lerp(A, hold ? 0 : dead ? 0.01 : menu ? 1 - Math.exp(-dt0 * 1.5) : 1 - Math.exp(-dt0 * 9));
      cam.position.set(this.camP.x + jx, this.camP.y + jy, this.camP.z);
      this.look.lerp(S.set(sx * 0.9, sy * 0.86 + 2.2, 0) as unknown as THREE.Vector2, e2);
      cam.up.set(this.vel.x * 0.0011, 1, 0);
      cam.lookAt(this.look.x + jx * 0.4, this.look.y + jy * 0.4, -70);
      this.fov += ((menu ? 58 : 60) + (boosting ? 12 : 0) + (this.state === 'won' ? 26 : 0) - this.fov) * e2;
    }
    cam.fov = this.fov * (tall ? 1.15 : 1);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.back.update(dt, time, cam.position, this.px);
    if (seat) {
      const inv = cam.quaternion.clone().invert(),
        blips = this.rocks
          .filter((r) => r.on && r.p.z > -900 && r.p.z < 30 && Math.abs(r.p.x - sx) < 130)
          .slice(0, 26)
          .map((r) => ({
            x: clamp((r.p.x - sx) / 130, -0.95, 0.95),
            y: clamp(0.9 + r.p.z / 480, -0.95, 0.95),
            c: r.r > 13 ? '#ff7a4a' : '#ffd9a0',
            r: 2 + Math.min(5, r.r * 0.3),
          }));
      const P: Panel = {
        mode: 'space',
        speed: Math.round(this.v * 3.6 * this.slowK).toLocaleString('en'),
        unit: 'km/h',
        alt: `${Math.floor(T.score).toLocaleString('en')}`,
        altName: 'Points',
        throttle: boosting ? 1 : 0.6,
        q: cam.quaternion,
        target: this.place.name,
        near: '',
        blips,
        note: this.shield > 0 ? `Shield ${this.shield} of ${this.full}` : 'NO SHIELD',
        g: 1,
      };
      cabin().update(
        dt,
        time,
        {
          sun: this.back.sunDir.clone().applyQuaternion(inv),
          power: 1.6,
          ambient: 0.3,
          exposure: 1,
          steer: new THREE.Vector2(this.vel.y / 78, -this.vel.x / 96),
          throttle: P.throttle,
          shake: sh * 3 + 0.3,
          head: new THREE.Vector2(0, 0),
          g: 1,
          aspect: cam.aspect,
        },
        P,
      );
      this.overlay = cabin();
    }
  }
  prepare(r: THREE.WebGLRenderer) {
    this.back.prepare(r);
  }
  /** Pointer position, −1..1 on both axes. */
  point(x: number, y: number) {
    this.aim.set(clamp(x * 1.25, -1, 1), clamp(y * 1.25, -1, 1));
    this.useAim = true;
  }
  drag(dx: number, dy: number) {
    void dx;
    void dy;
  }
  wheel(d: number) {
    void d;
  }
}
