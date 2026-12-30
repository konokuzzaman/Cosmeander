import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { MILKYWAY, NOISE } from '../lib/glsl';
import { fromEquatorial, galacticFrame } from '../lib/astro';
import { type Panel } from '../lib/cockpit';
import { cabin } from '../lib/cabin';
import { PilotShip } from '../lib/pilotship';
import { rig } from '../lib/hardware';
import { plume, realShip } from '../lib/nearspace';
import { SYSTEMS, heat, systemById, type SystemDef } from '../data/systems';

/** One g, in light years per year squared. A light year is 63,241 AU. */
const G = 1.0323,
  AU = 1 / 63241;
export interface Mark {
  at: number;
  name: string;
  note: string;
}
export interface Leg {
  x: number;
  tau: number;
  t: number;
  beta: number;
  gamma: number;
}

/** The way at one g to the middle, then turned round and braking at one g, by the exact rules of relativity. */
export class Course {
  T: number;
  earth: number;
  top: number;
  private h: number;
  constructor(readonly d: number) {
    this.h = d / 2;
    this.T = (2 / G) * Math.acosh(1 + G * this.h);
    this.earth = (2 / G) * Math.sinh((G * this.T) / 2);
    this.top = Math.tanh((G * this.T) / 2);
  }
  at(tau: number): Leg {
    const T = this.T,
      back = tau > T / 2,
      s = back ? T - tau : tau,
      x = (Math.cosh(G * s) - 1) / G,
      t = Math.sinh(G * s) / G;
    return {
      tau,
      x: back ? this.d - x : x,
      t: back ? this.earth - t : t,
      beta: Math.tanh(G * s),
      gamma: Math.cosh(G * s),
    };
  }
  /** Ship time at a distance from the Sun. */
  when(x: number) {
    const s = (y: number) => Math.acosh(1 + G * y) / G;
    return x <= this.h ? s(x) : this.T - s(this.d - x);
  }
}
let map: Promise<{ v: Float32Array; names: [number, string][] }> | null = null;
export const starMap = () =>
  (map ??= Promise.all([
    fetch('./data/starmap.bin').then((r) => r.arrayBuffer()),
    fetch('./data/starnames.json').then((r) => r.json() as Promise<[number, string][]>),
  ]).then(([b, names]) => ({ v: new Float32Array(b), names })));

/** Marks along the way. All of them are real things at their real distances. */
export function marksFor(def: SystemDef, near: { name: string; at: number; off: number }[]): Mark[] {
  const y = new Date().getUTCFullYear(),
    L: Mark[] = [
      {
        at: 30 * AU,
        name: 'Orbit of Neptune',
        note: 'Light from the Sun needs four hours to get here. You have been under way for eleven days.',
      },
      {
        at: 121 * AU,
        name: 'The heliopause',
        note: 'The wind of the Sun ends here, against the thin gas between the stars. Voyager 1 crossed this line in 2012.',
      },
      {
        at: 172 * AU,
        name: 'As far as Voyager 1',
        note: 'The farthest thing that people have ever sent out. It needed almost 50 years.',
      },
      {
        at: 550 * AU,
        name: 'The Sun as a lens',
        note: 'From here on, the gravity of the Sun bends light into a focus. A telescope here could map the continents of other Earths.',
      },
      {
        at: 2000 * AU,
        name: 'Inner edge of the Oort Cloud',
        note: 'Billions of frozen comets are thought to drift here, so far apart that you see none.',
      },
      { at: 0.5, name: 'Half a light year', note: 'The Sun is now only the brightest star behind you.' },
      {
        at: 1.6,
        name: 'Outer edge of the Oort Cloud',
        note: 'This is about where the pull of the Sun ends and the pull of the other stars takes over.',
      },
    ];
  for (const n of near)
    L.push({
      at: n.at,
      name: `Passing ${n.name}`,
      note: `${n.off < 0.95 ? `Only ${n.off.toFixed(1)}` : n.off.toFixed(1)} light years to the side. A real neighbour of the Sun, at its true place.`,
    });
  if (def.ly > 12)
    L.push({
      at: 10,
      name: 'Old news from Earth',
      note: `Radio and TV from Earth that reaches you here was sent ten years before. You are running away from it, so you hear it slowed down.`,
    });
  if (def.ly > 70)
    L.push({
      at: 56,
      name: 'The Sun disappears',
      note: 'From this distance our Sun is too faint for the naked eye.',
    });
  if (def.ly > 135)
    L.push({
      at: y - 1906,
      name: 'Beyond the first broadcast',
      note: 'In 1906 someone played music on the radio for the first time. That signal has only come this far. Beyond here nobody can have heard of us.',
    });
  if (def.ly > 400)
    L.push({
      at: 300,
      name: 'Wall of the Local Bubble',
      note: 'The Sun drifts through a cave in the gas of the galaxy, about 1,000 light years wide. Old exploding stars blew it clear, and new stars now form along its wall.',
    });
  if (def.ly > 1500)
    L.push({
      at: 1000,
      name: 'A thousand light years',
      note: 'Someone here with a perfect telescope would see Earth in the Middle Ages.',
    });
  return L.filter((m) => m.at < def.ly * 0.97).sort((a, b) => a.at - b.at);
}

const SHIFT = /* glsl */ `uniform vec3 uN; uniform float uB,uG;
/** Light from the side seems to come from ahead when you move fast, and its colour shifts. */
vec3 ahead(vec3 d,out float D){ float c=dot(d,uN), k=(c+uB)/(1.+uB*c); D=uG*(1.+uB*c); vec3 s=d-uN*c; float l=length(s); return uN*k+(l>1e-5?s/l:vec3(0.))*sqrt(max(1.-k*k,0.)); }`;

export class Voyage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.02, 200);
  exposure = 1;
  bloom = 0.62;
  tone = 0.7;
  overlay: Stage['overlay'] = null;
  def: SystemDef = SYSTEMS[0];
  course = new Course(4.25);
  marks: Mark[] = [];
  now: Leg = this.course.at(0);
  p = 0;
  pace = 1;
  inside = true;
  onEnd: () => void = () => {};
  onTurn: () => void = () => {};
  private turned = false;
  private done = false;
  private u = {
    uN: { value: new THREE.Vector3(0, 0, -1) },
    uB: { value: 0 },
    uG: { value: 1 },
    uPos: { value: new THREE.Vector3() },
    uPx: { value: 1 },
    uGal: { value: new THREE.Matrix3().setFromMatrix4(galacticFrame()).transpose() },
    uTime: { value: 0 },
    uGain: { value: 1 },
  };
  private fine: THREE.Group | null = null;
  private asked = false;
  private fire = plume({ value: 0 });
  private ship = new PilotShip();
  private head = new THREE.Vector2();
  private headG = new THREE.Vector2();
  private yaw = 0.42;
  private pitch = 0.2;
  private zoom = 1;
  private goal!: THREE.Mesh;
  private wisps!: THREE.Points;
  private q = new THREE.Quaternion();
  private cab = cabin();
  private light = new THREE.DirectionalLight(0xffffff, 2.2);
  private travelled = 0;
  neighbours: { name: string; at: number; off: number }[] = [];
  seenNow: { name: string; dir: THREE.Vector3; ly: number }[] = [];
  private data: { v: Float32Array; names: [number, string][] } | null = null;
  constructor() {
    const band = new THREE.Mesh(
      new THREE.SphereGeometry(50, 64, 40),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        uniforms: this.u,
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+position,1.); }`,
        fragmentShader: `varying vec3 vD; uniform mat3 uGal; ${SHIFT} ${NOISE}${MILKYWAY} void main(){ vec3 d=normalize(vD); float c=dot(d,uN), k=(c-uB)/(1.-uB*c), D=1./(uG*(1.-uB*c)); vec3 s=d-uN*c; float l=length(s); vec3 o=uN*k+(l>1e-5?s/l:vec3(0.))*sqrt(max(1.-k*k,0.)); vec3 m=milkyway(normalize(uGal*o)); float f=clamp(pow(D,1.5),.02,3.2); vec3 t=mix(vec3(1.),D>1.?vec3(.78,.92,1.28):vec3(1.3,.72,.42),clamp(abs(log(D))*.7,0.,.85)); gl_FragColor=vec4(m*f*t*2.3,1.); }`,
      }),
    );
    band.renderOrder = -20;
    band.frustumCulled = false;
    this.scene.add(band);
    void starMap().then((d) => {
      this.data = d;
      const n = d.v.length / 5,
        P = new Float32Array(n * 3),
        A = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        P.set([d.v[i * 5], d.v[i * 5 + 1], d.v[i * 5 + 2]], i * 3);
        A[i * 2] = d.v[i * 5 + 3];
        const ci = d.v[i * 5 + 4];
        A[i * 2 + 1] = 4600 * (1 / (0.92 * ci + 1.7) + 1 / (0.92 * ci + 0.62));
      }
      // The Sun is one of the stars as well.
      const P2 = new Float32Array(n * 3 + 3),
        A2 = new Float32Array(n * 2 + 2);
      P2.set(P, 3);
      A2.set(A, 2);
      P2.set([0, 0, 0]);
      A2.set([4.83, 5778]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P2, 3));
      g.setAttribute('prop', new THREE.BufferAttribute(A2, 2));
      const pts = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          uniforms: this.u,
          vertexShader: `attribute vec2 prop; uniform vec3 uPos; uniform float uPx; varying vec3 vC; varying float vS; ${SHIFT}
        vec3 warm(float t){ t=clamp(t/100.,10.,400.); vec3 c; c.r=t<=66.?1.:1.293*pow(t-60.,-.1332); c.g=t<=66.?.39*log(t)-.632:1.13*pow(t-60.,-.0755); c.b=t>=66.?1.:t<=19.?0.:.543*log(t-10.)-1.196; return pow(clamp(c,0.,1.),vec3(1.6)); }
        void main(){ vec3 r=position-uPos; float l=max(length(r),2e-5), D; vec3 d=ahead(r/l,D); float m=prop.x+5.*log(l/32.616)/2.302585; float T=prop.y; float bb=(exp(26160./T)-1.)/(exp(min(26160./(T*D),60.))-1.)/(D*D); float flux=min(pow(10.,-.4*(m-1.2))*bb,4e5); float s=clamp(1.2+1.55*pow(flux,.33),1.3,9.+5.*log(1.+flux*.02)); vec3 c=warm(T*D); vC=c*min(pow(flux,.62)*4.6+.05,9.); vS=clamp(flux*.004,0.,1.); gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+d*40.,1.); gl_PointSize=s*uPx; if(flux<.0012) gl_Position=vec4(2.,2.,2.,1.); }`,
          fragmentShader: `varying vec3 vC; varying float vS; void main(){ float r=length(gl_PointCoord-.5)*2.; float g=exp(-r*r*4.5)+vS*.5*exp(-r*r*30.); gl_FragColor=vec4(vC*g*step(r,1.),1.); }`,
        }),
      );
      pts.frustumCulled = false;
      pts.renderOrder = -19;
      this.scene.add(pts);
      if (this.p === 0) this.plot();
    });
    // Grains of dust between the stars, which only show how fast you go
    {
      const n = 700,
        g = new THREE.BufferGeometry(),
        P = new Float32Array(n * 6),
        E = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283,
          r = 1.2 + Math.random() ** 0.7 * 15,
          z = Math.random();
        P.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z], i * 6);
        E[i * 2 + 1] = 1;
      }
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('e', new THREE.BufferAttribute(E, 1));
      const w = new THREE.LineSegments(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { ...this.u, uGo: { value: 0 } },
          vertexShader: `attribute float e; uniform float uGo,uB; uniform vec3 uN; varying float vA; void main(){ float z=fract(position.z+uGo); vec3 r=normalize(cross(vec3(.02,1.,.01),uN)), u=cross(uN,r); vec3 p=r*position.x+u*position.y+uN*(26.-52.*z+e*(.02+uB*uB*3.4)); vA=(1.-e*.9)*smoothstep(0.,.25,z)*smoothstep(1.,.75,z)*(.05+uB*.22); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
          fragmentShader: `varying float vA; void main(){ gl_FragColor=vec4(vec3(.62,.74,1.)*vA,1.); }`,
        }),
      );
      w.frustumCulled = false;
      this.wisps = w as unknown as THREE.Points;
      this.scene.add(w);
    }
    this.goal = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...this.u, uC: { value: new THREE.Vector3(1, 1, 1) }, uS: { value: 0 } },
        vertexShader: `uniform vec3 uN; uniform float uS; varying vec2 vQ; void main(){ vQ=position.xy*14.; vec4 c=viewMatrix*vec4(cameraPosition+uN*30.,1.); c.xy+=position.xy*uS*14.; gl_Position=projectionMatrix*c; }`,
        fragmentShader: `varying vec2 vQ; uniform vec3 uC; uniform float uS; void main(){ float r=length(vQ), g=max(r-1.,0.); vec3 c=uC*(1.-smoothstep(.9,1.05,r))*3.+uC*(.6*exp(-g*1.5)+.12/(1.+g*g*.5))*(1.-smoothstep(8.,14.,r)); gl_FragColor=vec4(c*smoothstep(0.,.03,uS),1.); }`,
      }),
    );
    this.goal.frustumCulled = false;
    this.goal.renderOrder = -18;
    this.scene.add(this.goal);
    this.scene.add(
      this.ship.group,
      this.light,
      this.light.target,
      new THREE.HemisphereLight(0x8fa6d8, 0x20222c, 0.6),
    );
    this.ship.group.visible = false;
    this.camera.rotation.order = 'YXZ';
  }
  /** Brings the realistic rocket, if that is the one the pilot has chosen. */
  async dress(env: THREE.Texture | null) {
    if (env) {
      this.scene.environment = env;
      this.scene.environmentIntensity = 0.9;
    }
    if (!rig.real || this.asked) return;
    this.asked = true;
    try {
      const q = await realShip(),
        G = new THREE.Group(),
        f = new THREE.CylinderGeometry(1, 1, 1, 40, 30, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
      G.add(q);
      for (let i = 0; i < 3; i++) {
        const a = Math.PI / 2 + (i * Math.PI * 2) / 3,
          m = new THREE.Mesh(f, this.fire);
        m.position.set(0.6 * Math.cos(a), 0.6 * Math.sin(a), 6.5);
        m.frustumCulled = false;
        G.add(m);
      }
      G.scale.setScalar(1 / 5.6);
      G.visible = false;
      this.scene.add(G);
      this.fine = G;
    } catch (e) {
      this.asked = false;
      console.warn('realistic rocket', e);
    }
  }
  set px(v: number) {
    this.u.uPx.value = v;
  }
  open(id: string) {
    this.def = systemById(id);
    this.course = new Course(this.def.ly);
    this.p = 0;
    this.done = this.turned = false;
    this.inside = true;
    this.yaw = 0.42;
    this.pitch = 0.2;
    this.headG.set(0, 0);
    this.head.set(0, 0);
    this.pace = 1;
    fromEquatorial(this.def.ra, this.def.dec, this.u.uN.value);
    const h = heat(this.def.suns[0].t);
    ((this.goal.material as THREE.ShaderMaterial).uniforms.uC.value as THREE.Vector3).set(...h);
    this.now = this.course.at(0);
    this.plot();
  }
  /** Finds the real stars that lie close to the way. */
  private plot() {
    this.neighbours = [];
    const N = this.u.uN.value;
    if (this.data) {
      const { v, names } = this.data,
        P = new THREE.Vector3();
      for (const [i, name] of names) {
        P.set(v[i * 5], v[i * 5 + 1], v[i * 5 + 2]);
        const at = P.dot(N),
          off = Math.sqrt(Math.max(P.lengthSq() - at * at, 0));
        if (at > 1.8 && at < this.def.ly - 0.8 && off < 1.5 + at * 0.05)
          this.neighbours.push({ name, at, off });
      }
      this.neighbours.sort((a, b) => a.off / (1 + a.at * 0.04) - b.off / (1 + b.at * 0.04));
      const keep: typeof this.neighbours = [];
      for (const n of this.neighbours)
        if (keep.length < 5 && keep.every((k) => Math.abs(k.at - n.at) > this.def.ly * 0.045)) keep.push(n);
      this.neighbours = keep;
    }
    this.marks = marksFor(this.def, this.neighbours);
  }
  /** 0..1 on screen to ship time: slow at both ends, where the most happens. */
  private tau(p: number) {
    const T = this.course.T,
      k = p < 0.5 ? 0.5 * Math.pow(2 * p, 2.3) : 1 - 0.5 * Math.pow(2 * (1 - p), 2.3);
    return k * T;
  }
  private unTau(tau: number) {
    const k = tau / this.course.T;
    return k < 0.5 ? 0.5 * Math.pow(2 * k, 1 / 2.3) : 1 - 0.5 * Math.pow(2 * (1 - k), 1 / 2.3);
  }
  markAt(m: Mark) {
    return this.unTau(this.course.when(m.at));
  }
  /** The mark being passed now, if any. */
  get mark(): Mark | null {
    let b: Mark | null = null;
    for (const m of this.marks) {
      const q = this.markAt(m);
      if (this.p >= q - 0.002 && this.p < q + 0.055) b = m;
    }
    return b;
  }
  get braking() {
    return this.p > 0.5;
  }
  get length() {
    return 84;
  }
  skip() {
    if (this.p < 0.965) this.p = 0.965;
  }
  update(dt: number, time: number) {
    this.p = Math.min(1, this.p + (dt / this.length) * this.pace);
    if (this.p >= 1 && !this.done) {
      this.done = true;
      this.onEnd();
    }
    const L = (this.now = this.course.at(this.tau(this.p))),
      u = this.u,
      N = u.uN.value;
    const B = Math.min(L.beta, 0.93);
    u.uB.value = B;
    u.uG.value = 1 / Math.sqrt(1 - B * B);
    u.uTime.value = time;
    u.uPos.value.copy(N).multiplyScalar(L.x);
    this.travelled += dt * (0.02 + B * B * 1.5) * this.pace;
    ((this.wisps as unknown as THREE.LineSegments).material as THREE.ShaderMaterial).uniforms.uGo.value =
      this.travelled % 1;
    const left = Math.max(this.def.ly - L.x, 0) / AU,
      rs = Math.max(this.def.suns[0].r, 0.12) * 0.00465;
    (this.goal.material as THREE.ShaderMaterial).uniforms.uS.value =
      left < 4000 ? Math.min(1.5, (30 * rs) / Math.max(left, 0.12) + 0.045 * Math.exp(-left / 260)) : 0;
    if (this.p > 0.474 && !this.turned) {
      this.turned = true;
      this.onTurn();
    }
    // The ship turns round half way, engine first, to brake.
    const fl = THREE.MathUtils.smoothstep(this.p, 0.478, 0.522);
    const e = 1 - Math.exp(-dt * 7);
    this.head.lerp(this.headG, e);
    const right = new THREE.Vector3(0, 1, 0).cross(N).normalize().negate(),
      up = right.clone().cross(N).normalize(),
      m = new THREE.Matrix4().makeBasis(right, up, N.clone().negate());
    const course = new THREE.Quaternion().setFromRotationMatrix(m);
    this.q
      .copy(course)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), fl * Math.PI));
    const cam = this.camera,
      thrust = (1 - Math.exp(-(((this.p - 0.5) / 0.03) ** 2))) * 0.8,
      sh = 0.0006 * thrust;
    this.overlay = null;
    const real = rig.real && !!this.fine;
    this.ship.group.visible = !this.inside && !real;
    if (this.fine) {
      this.fine.visible = !this.inside && real;
      this.fine.quaternion.copy(this.q);
      this.fire.uniforms.uK.value = thrust * 1.1;
      this.fire.uniforms.uTime.value = time;
    }
    if (this.inside) {
      cam.fov = 66;
      cam.position.set(0, 0, 0);
      cam.quaternion
        .copy(this.q)
        .multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              this.head.y + Math.sin(time * 41) * sh,
              this.head.x + Math.sin(time * 33) * sh,
              0,
              'YXZ',
            ),
          ),
        );
      const inv = this.q.clone().invert(),
        sunDir = N.clone()
          .multiplyScalar(this.p > 0.5 ? 1 : -1)
          .applyQuaternion(inv),
        yr = L.t < 2 ? `${Math.round(L.t * 365.25)} days` : `${L.t.toFixed(1)} years`;
      const P: Panel = {
        mode: 'space',
        speed:
          L.beta < 0.1
            ? Math.round(L.beta * 299792).toLocaleString('en')
            : `${(L.beta * 100).toFixed(L.beta > 0.99 ? 3 : 1)}%`,
        unit: L.beta < 0.1 ? 'km/s' : 'of light speed',
        alt:
          L.x < 0.05
            ? `${Math.round(L.x / AU).toLocaleString('en')} AU`
            : `${L.x.toFixed(L.x < 100 ? 2 : 0)} ly`,
        altName: 'From the Sun',
        throttle: thrust,
        q: this.q,
        target: this.def.name,
        near: '',
        blips: this.neighbours.slice(0, 5).map((n, i) => ({
          x: Math.sin(i * 2.4) * Math.min(0.9, n.off / 6),
          y: THREE.MathUtils.clamp((L.x - n.at) / Math.max(3, this.def.ly * 0.2), -0.92, 0.92),
          c: '#ffd9a0',
          r: 5,
        })),
        note: fl > 0.02 && fl < 0.98 ? 'Turning round to brake' : `On Earth: ${yr} gone`,
        g: fl > 0.02 && fl < 0.98 ? 0 : 1,
      };
      this.cab.update(
        dt,
        time,
        {
          sun: sunDir,
          power: 0.5 + 1.5 * Math.exp(-Math.min(L.x, this.def.ly - L.x) / (60 * AU)),
          ambient: 0.22,
          exposure: 1,
          steer: new THREE.Vector2(0, 0),
          throttle: thrust,
          shake: thrust * 0.5,
          head: this.head,
          g: P.g,
          aspect: cam.aspect,
        },
        P,
      );
      this.overlay = this.cab;
    } else {
      cam.fov = 46;
      const g = this.ship.group;
      g.quaternion.copy(this.q);
      g.scale.setScalar(1);
      this.ship.set(thrust * 0.75, time, 60, 0);
      const d = 4.6 * this.zoom,
        off = new THREE.Vector3(
          Math.sin(this.yaw) * Math.cos(this.pitch),
          Math.sin(this.pitch),
          Math.cos(this.yaw) * Math.cos(this.pitch),
        )
          .applyQuaternion(course)
          .multiplyScalar(d);
      cam.position.copy(off);
      cam.up.copy(up);
      cam.lookAt(N.x * 3.4, N.y * 3.4, N.z * 3.4);
      this.light.position
        .copy(N)
        .multiplyScalar(this.p > 0.5 ? 5 : -5)
        .addScaledVector(up, 3)
        .addScaledVector(right, 2);
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // Names of neighbours that can be seen now
    this.seenNow = this.neighbours
      .filter((n) => Math.abs(n.at - L.x) < 3 + n.off * 2.5 && n.at > L.x - 1)
      .map((n) => ({ name: n.name, ly: Math.hypot(n.at - L.x, n.off), dir: this.lookFor(n.name) }));
  }
  /** Where a named star appears now, with the squeeze of high speed. */
  private lookFor(name: string) {
    const d = this.data!,
      i = d.names.find((q) => q[1] === name)![0],
      v = new THREE.Vector3(d.v[i * 5], d.v[i * 5 + 1], d.v[i * 5 + 2]).sub(this.u.uPos.value).normalize(),
      N = this.u.uN.value,
      c = v.dot(N),
      b = this.u.uB.value,
      k = (c + b) / (1 + b * c);
    return v
      .addScaledVector(N, -c)
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, 1 - k * k)))
      .addScaledVector(N, k);
  }
  sees(dir: THREE.Vector3) {
    return !this.inside || this.cab.open(dir.clone().applyQuaternion(this.q.clone().invert()));
  }
  drag(dx: number, dy: number) {
    if (this.inside) {
      this.headG.x = THREE.MathUtils.clamp(this.headG.x + dx * 0.0035, -2.9, 2.9);
      this.headG.y = THREE.MathUtils.clamp(this.headG.y + dy * 0.0035, -1.3, 1.3);
    } else {
      this.yaw -= dx * 0.005;
      this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.005, -1.4, 1.4);
    }
  }
  wheel(d: number) {
    this.zoom = THREE.MathUtils.clamp(this.zoom * Math.exp(d * 0.001), 0.5, 5);
  }
}
