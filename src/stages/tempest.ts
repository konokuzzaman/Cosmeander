import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { choose, h, pushes, slider, type Play, type PlayUi } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';
import { billows } from '../surface/clouds';
import { ready } from '../lib/wildkit';
import { Rain } from '../surface/rain';
import type { Src } from '../lib/surround';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export type StormId = 'tornado' | 'hurricane' | 'dust';
type Key = [
  at: number,
  name: string,
  text: string,
  v: {
    cover: number;
    rain: number;
    hail: number;
    wind: number;
    fun: number;
    bolt: number;
    light: number;
    dust: number;
  },
];
interface Def {
  name: string;
  where: string;
  line: string;
  secs: number;
  ground: string;
  keys: Key[];
  end: string;
}
const K = (
  cover: number,
  rain: number,
  hail: number,
  wind: number,
  fun: number,
  bolt: number,
  light: number,
  dust = 0,
) => ({ cover, rain, hail, wind, fun, bolt, light, dust });
/** Each storm lives through its phases. The wind is in metres a second. */
export const STORMS: Record<StormId, Def> = {
  tornado: {
    name: 'Tornado on the Great Plains',
    where: 'Kansas, in May',
    line: 'A thunderstorm that turns. Watch it grow, strike and leave.',
    secs: 210,
    ground: 'grass',
    end: 'It is over. Most tornadoes last less than ten minutes. Walk around, or let the storm begin again.',
    keys: [
      [
        0,
        'Before the storm',
        'It is warm and damp, and strangely still. Far away stands a cloud that turns slowly.',
        K(0.35, 0, 0, 3, 0, 0.2, 1),
      ],
      [
        24,
        'The shelf cloud',
        'Cold air rushes out of the storm and lifts the warm air ahead of it. The wind turns around and is suddenly cold.',
        K(0.9, 0, 0, 14, 0, 0.6, 0.62),
      ],
      [48, 'Rain', 'A big thunderstorm holds as much water as a small lake.', K(1, 1, 0, 18, 0, 1, 0.42)],
      [
        70,
        'Hail',
        'Strong winds carry drops up again and again, and each time a layer of ice freezes on. The largest hailstone ever found was 20 cm wide.',
        K(1, 0.6, 1, 17, 0, 1, 0.4),
      ],
      [
        92,
        'A wall cloud, and silence',
        'The rain stops. Part of the cloud sinks and turns. Now a tornado may form. In real life you would go to a cellar right now.',
        K(1, 0, 0, 6, 0.16, 0.8, 0.46),
      ],
      [
        108,
        'The tornado',
        'It roars like a train. The strongest winds ever measured near the ground blew in one of these, at more than 480 km/h.',
        K(1, 0, 0, 34, 1, 0.8, 0.5),
      ],
      [
        162,
        'It ropes out',
        'Cold air cuts off its warm supply. The tornado gets thin, bends and dies.',
        K(0.9, 0.05, 0, 14, 0.25, 0.5, 0.6),
      ],
      [
        178,
        'Sunlight',
        'The storm moves on. Behind it the air is washed clean.',
        K(0.42, 0.22, 0, 5, 0, 0.15, 1.05),
      ],
    ],
  },
  hurricane: {
    name: 'Into the eye of a hurricane',
    where: 'A beach in the Caribbean',
    line: 'First the wall, then the calm in the middle, and then the wall once more, with the wind from the other side.',
    secs: 200,
    ground: 'sand',
    end: 'The hurricane has moved inland. There it loses the warm sea that feeds it, and dies within a day or two.',
    keys: [
      [
        0,
        'The first bands',
        'Long arms of rain come and go. The sea has been restless for two days already.',
        K(0.8, 0.35, 0, 16, 0, 0.1, 0.62),
      ],
      [
        28,
        'It gets louder',
        'A hurricane runs on warm water. The sea must be at least 26 °C.',
        K(1, 0.8, 0, 32, 0, 0.1, 0.4),
      ],
      [
        55,
        'The eyewall',
        'The worst part. The wind is strongest here, more than 200 km/h, and the sea can rise by several metres.',
        K(1, 1, 0, 58, 0, 0.35, 0.26),
      ],
      [
        92,
        'The eye',
        'Suddenly there is no wind. Air sinks here, warms up and clears the sky. Clouds stand around you like the seats of a stadium, 12 km high.',
        K(0, 0, 0, 2, 1, 0, 1.05),
      ],
      [
        138,
        'The other wall',
        'Many people have died because they thought it was over. Now the wind comes from the opposite side.',
        K(1, 1, 0, -56, 0, 0.35, 0.26),
      ],
      [
        172,
        'It moves on',
        'The rain gets weaker. It can still fall for days, and floods are often worse than the wind.',
        K(0.9, 0.4, 0, -18, 0, 0.05, 0.6),
      ],
    ],
  },
  dust: {
    name: 'Wall of dust',
    where: 'The desert of Sudan',
    line: 'In Arabic it is called haboob. It is a kilometre high and comes at the speed of a car.',
    secs: 130,
    ground: 'desert',
    end: 'The dust sinks for hours. Some of it can travel across an ocean: dust from the Sahara feeds the Amazon.',
    keys: [
      [
        0,
        'On the horizon',
        'Cold air falls out of a thunderstorm, hits the ground and spreads. It picks up everything that is loose.',
        K(0.1, 0, 0, 3, 0, 0, 1),
      ],
      [
        40,
        'It is close',
        'Birds fly ahead of it. The front bulges and rolls like a slow wave.',
        K(0.1, 0, 0, 10, 0, 0, 0.95),
      ],
      [
        66,
        'Inside',
        'Day turns to orange, then to brown, then almost to night. You cannot see your own feet.',
        K(0.1, 0, 0, 26, 0, 0.25, 0.42, 1),
      ],
      [
        100,
        'A few drops of rain',
        'Sometimes the storm behind it brings rain, and then it rains mud.',
        K(0.2, 0.18, 0, 12, 0, 0.1, 0.6, 0.55),
      ],
      [116, 'It clears', 'Everything is covered with fine dust.', K(0.1, 0, 0, 4, 0, 0, 0.85, 0.2)],
    ],
  },
};
/** Stand inside a storm while it lives through its hours. */
export class Tempest extends QuadStage implements Play {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  near: Play['near'];
  overlay = null;
  rain = 0;
  readonly rainOut = true;
  private wet = new Rain();
  /** 'real', 'simple' or 'off', and how bright lightning is. */ taste = { rain: 'real', flash: 1 };
  id: StormId = 'tornado';
  t = 0;
  speed = 1;
  private pos = V(0, 1.7, 0);
  private yaw = 0;
  private pitch = 0.05;
  private yawT = 0;
  private pitchT = 0.05;
  private now = K(0.3, 0, 0, 3, 0, 0, 1);
  private phase = -1;
  private ui: PlayUi | null = null;
  private open = false;
  private made = false;
  private wind = V(0, 0, 0);
  private fun = V(900, 0, -1500);
  private flash = 0;
  private flashAt = 5;
  private taken = -1;
  private spin = 0;
  private set: ((v: number) => void) | null = null;
  private stride = 0;
  private roofGone = false;
  private ended = false;
  private grass!: THREE.Mesh;
  private drops!: THREE.LineSegments;
  private stones!: THREE.InstancedMesh;
  private leaves!: THREE.InstancedMesh;
  private mill!: THREE.Group;
  private rotor!: THREE.Group;
  private barn!: THREE.Group;
  private panels: {
    m: THREE.Mesh;
    p: THREE.Vector3;
    q: THREE.Euler;
    v: THREE.Vector3;
    w: THREE.Vector3;
    free: boolean;
  }[] = [];
  private palms!: THREE.Group;
  private huts = new THREE.Group();
  private farm!: THREE.Group;
  private sun = new THREE.DirectionalLight(0xffffff, 2);
  private fill = new THREE.HemisphereLight(0xffffff, 0x445533, 1);
  private nu = {
    uT: { value: 0 },
    uWd: { value: V() },
    uFog: { value: V(0.5, 0.5, 0.5) },
    uFk: { value: 0.002 },
    uAmb: { value: V(1, 1, 1) },
    uPx: { value: 1 },
    uAmt: { value: 0 },
    uDry: { value: 0 },
    uCamP: { value: V() },
  };
  onStep: () => void = () => {};
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.camera.fov = 70;
    this.bloom = 0.3;
    this.u.tSky.value = sky;
    Object.assign(this.u, {
      tCl: { value: null },
      tG: { value: null },
      uW: { value: new THREE.Vector4() },
      uX: { value: new THREE.Vector4() },
      uF: { value: new THREE.Vector4() },
      uFl: { value: new THREE.Vector4() },
      uSun: { value: V(0.75, 0.32, 0.55).normalize() },
      uWd: { value: V() },
      uMode: { value: 0 },
      uFr: { value: 0 },
    });
    this.near = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(70, 1, 0.08, 3000) };
  }
  get def() {
    return STORMS[this.id];
  }
  set px(v: number) {
    this.nu.uPx.value = v;
  }
  protected get focus() {
    return 400;
  }
  async warm() {
    if (!this.made) {
      this.made = true;
      this.u.tN.value = noiseVolume(this.r);
      this.u.tCl.value = billows(this.r);
      this.quad.material = this.material(FRAG);
      this.build();
      const s = new THREE.Scene(),
        q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quad.material as THREE.Material);
      q.frustumCulled = false;
      s.add(q);
      await this.r.compileAsync(s, this.camera).catch(() => {});
    }
    this.u.tG.value = await ready(`ground/${this.def.ground}.webp`, true);
    await this.r.compileAsync(this.near!.scene, this.near!.camera).catch(() => {});
  }
  private paint(o: THREE.MeshStandardMaterialParameters) {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.9, ...o });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uFog: this.nu.uFog, uFk: this.nu.uFk });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vW9;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvW9=(modelMatrix*vec4(transformed,1.)).xyz;',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nvarying vec3 vW9; uniform vec3 uFog; uniform float uFk;',
        )
        .replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.rgb=mix(uFog,gl_FragColor.rgb,exp(-distance(vW9,cameraPosition)*uFk));',
        );
    };
    return m;
  }
  private wetL = V();
  private build() {
    const s = this.near!.scene,
      nu = this.nu;
    s.add(this.wet.group);
    s.add(this.sun, this.fill, this.sun.target);
    {
      // Grass around you, which lies down in the wind
      const N = 34000,
        R = 15,
        P: number[] = [],
        I: number[] = [];
      for (let k = 0; k <= 4; k++) for (const e of [-1, 1]) P.push(e * 0.5 * (1 - (k / 4) ** 1.7), k / 4, 0);
      for (let k = 0; k < 4; k++) {
        const a = k * 2;
        I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
      const g = new THREE.InstancedBufferGeometry(),
        A = new Float32Array(N * 4);
      for (let i = 0; i < N; i++)
        A.set([Math.random() * R * 2, Math.random() * R * 2, Math.random(), Math.random()], i * 4);
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setIndex(I);
      g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
      g.instanceCount = N;
      this.grass = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: nu,
          side: THREE.DoubleSide,
          vertexShader: `attribute vec4 a; uniform float uT; uniform float uDry; uniform vec3 uWd,uCamP; varying float vY,vK; varying vec3 vW; void main(){ float R=${R.toFixed(1)}; vec2 o=uCamP.xz+mod(a.xy-uCamP.xz,2.*R)-R; float d=distance(o,uCamP.xz); float road=smoothstep(2.6,3.3,abs(o.x-6.)); float dry=step(.42,fract(sin(dot(floor(o*.55),vec2(12.99,78.2)))*43758.5)); float h=(.28+.42*a.z)*smoothstep(R,R*.25,d)*mix(road,(1.-dry)*smoothstep(1.2,.5,length(fract(o*.55)-.5)*2.4),uDry), ang=a.w*6.28; vec3 p=vec3(cos(ang),0.,sin(ang))*position.x*(.013+.012*a.z); float v=length(uWd.xz); vec2 w=uWd.xz/max(v,.1); float gust=.55+.45*sin(uT*(1.6+v*.05)-dot(o,w)*.45+a.z*2.)+.18*sin(uT*9.+a.w*30.)*min(v/18.,1.); float bend=min(1.35,v*.040*gust+.12); float t=position.y; p.y=h*sin(max(1.5708-bend*t,.12))*t; vec2 lean=w*h*t*sin(bend*t)+vec2(cos(ang*3.),sin(ang*3.))*h*t*t*.18; p.xz+=lean; p.xz+=o; vY=t; vK=a.z; vW=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
          fragmentShader: `varying float vY,vK; varying vec3 vW; uniform vec3 uFog,uAmb; uniform float uFk,uDry; void main(){ float y=clamp(vY,0.,1.), k=clamp(vK,0.,1.); vec3 c=mix(vec3(.035,.060,.014),mix(vec3(.13,.21,.040),vec3(.32,.29,.09),smoothstep(.55,1.,k)),y); c=mix(c,mix(vec3(.20,.14,.07),vec3(.52,.42,.24),y),uDry); c*=uAmb*1.5; c=mix(uFog,c,clamp(exp(-distance(vW,cameraPosition)*uFk),0.,1.)); gl_FragColor=vec4(clamp(c,0.,1.2),1.); }`,
        }),
      );
      this.grass.frustumCulled = false;
      s.add(this.grass);
    }
    {
      const N = 2600,
        P = new Float32Array(N * 6),
        E = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) {
        const x = Math.random() * 26,
          y = Math.random() * 16,
          z = Math.random() * 26;
        P.set([x, y, z, x, y, z], i * 6);
        E.set([0, 1], i * 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('e', new THREE.BufferAttribute(E, 1));
      this.drops = new THREE.LineSegments(
        g,
        new THREE.ShaderMaterial({
          uniforms: nu,
          transparent: true,
          depthWrite: false,
          vertexShader:
            'attribute float e; uniform float uT,uAmt; uniform vec3 uWd,uCamP; varying float vA; void main(){ vec3 v=vec3(uWd.x*.85,-9.5,uWd.z*.85); vec3 q=position+v*uT; vec3 B=vec3(26.,16.,26.); vec3 p=uCamP+mod(q-uCamP,B)-B*.5; p+=v*e*.028; float r=fract(position.x*7.13); vA=step(r,uAmt)*smoothstep(13.,5.,length(p-uCamP))*(1.-e*.6); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
          fragmentShader:
            'varying float vA; uniform vec3 uAmb; void main(){ if(vA<.01) discard; gl_FragColor=vec4(uAmb*vec3(.62,.68,.74)+.03,clamp(vA,0.,1.)*.42); }',
        }),
      );
      this.drops.frustumCulled = false;
      s.add(this.drops);
    }
    {
      const N = 520,
        g = new THREE.IcosahedronGeometry(1, 1),
        A = new Float32Array(N * 4);
      for (let i = 0; i < N * 4; i++) A[i] = Math.random();
      g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
      this.stones = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...nu, uHail: { value: 0 } },
          vertexShader:
            'attribute vec4 a; uniform float uT,uHail; uniform vec3 uCamP,uWd; varying vec3 vN; varying float vD; void main(){ float R=13.; vec2 o=uCamP.xz+mod(a.xy*2.*R-uCamP.xz+uWd.xz*.0,2.*R)-R; float T=2.6, c=fract(uT/T+a.z); float t=c*T, fall=.55; float y; vec2 drift=vec2(0.); if(t<fall){ y=(1.-t/fall)*13.; drift=uWd.xz*.5*(t-fall); } else { float u=t-fall; float b=1.25+a.w; y=max(b*2.4*u-4.9*u*u,0.); if(y<=0.){ float u2=u-b*.49; y=max(b*1.0*u2-4.9*u2*u2,0.); } drift=vec2(cos(a.w*40.),sin(a.w*40.))*min(u,.7)*.7; } float s=(.010+.022*a.w*a.w)*step(a.w*.999,uHail)*smoothstep(1.,.93,c); vec3 p=vec3(o.x+drift.x,y+s,o.y+drift.y)+position*s*vec3(1.,.86,1.); vN=normal; vD=distance(p,uCamP); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
          fragmentShader:
            'varying vec3 vN; varying float vD; uniform vec3 uAmb,uFog; uniform float uFk; void main(){ vec3 c=vec3(.86,.92,.96)*uAmb*(.75+.6*vN.y); gl_FragColor=vec4(mix(uFog,c,exp(-vD*uFk)),1.); }',
        }),
        N,
      );
      this.stones.frustumCulled = false;
      s.add(this.stones);
    }
    {
      const N = 420,
        g = new THREE.PlaneGeometry(1, 0.5, 2, 1),
        A = new Float32Array(N * 4);
      for (let i = 0; i < N * 4; i++) A[i] = Math.random();
      g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
      this.leaves = new THREE.InstancedMesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...nu, uBlow: { value: 0 } },
          side: THREE.DoubleSide,
          vertexShader:
            'attribute vec4 a; uniform float uT,uBlow; uniform vec3 uCamP,uWd; varying float vD,vK; mat2 R(float x){ return mat2(cos(x),-sin(x),sin(x),cos(x)); } void main(){ vec3 B=vec3(44.,11.,44.); vec3 q=a.xyz*B+vec3(uWd.x,0.,uWd.z)*uT*(.6+.35*a.w)+vec3(sin(uT*1.7+a.x*40.)*1.4,sin(uT*2.3+a.y*50.)*1.2,cos(uT*1.9+a.z*30.)*1.4); vec3 p=uCamP+mod(q-uCamP,B)-B*.5; p.y=mod(q.y,B.y); float s=(.03+.10*a.w*a.w)*step(a.x,uBlow); vec3 v=position*s; v.xy=R(uT*(4.+9.*a.y)+a.x*9.)*v.xy; v.yz=R(uT*(5.+8.*a.z))*v.yz; p+=v; vD=distance(p,uCamP); vK=a.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
          fragmentShader:
            'varying float vD,vK; uniform vec3 uAmb,uFog; uniform float uFk; void main(){ vec3 c=mix(vec3(.15,.19,.06),vec3(.30,.22,.12),vK)*uAmb*1.3; gl_FragColor=vec4(mix(uFog,c,exp(-vD*uFk)),1.); }',
        }),
        N,
      );
      this.leaves.frustumCulled = false;
      s.add(this.leaves);
    }
    const box = (
        w: number,
        t: number,
        d: number,
        x: number,
        y: number,
        z: number,
        rx = 0,
        ry = 0,
        rz = 0,
      ) => {
        const g = new THREE.BoxGeometry(w, t, d);
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')));
        g.translate(x, y, z);
        return g;
      },
      bar = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
        const d = b.clone().sub(a),
          g = new THREE.CylinderGeometry(r, r, d.length(), 6);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
        g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
        return g;
      },
      j = (l: THREE.BufferGeometry[]) =>
        mergeGeometries(
          l.map((g) => {
            const q = g.index ? g.toNonIndexed() : g;
            return q;
          }),
        )!;
    {
      const F = (this.farm = new THREE.Group()),
        red = this.paint({ color: 0x7c2015 }),
        white = this.paint({ color: 0xd8d4c8 }),
        wood = this.paint({ color: 0x6b5a48 }),
        tin = this.paint({ color: 0x8d939a, metalness: 0.5, roughness: 0.55, side: THREE.DoubleSide }),
        dark = this.paint({ color: 0x15110e });
      this.barn = new THREE.Group();
      this.barn.position.set(-26, 0, -34);
      this.barn.rotation.y = 0.45;
      const W = 11,
        L = 16,
        Hh = 5.4,
        gable = new THREE.Shape(
          [
            [-W / 2, 0],
            [W / 2, 0],
            [W / 2, Hh],
            [W * 0.32, Hh + 3],
            [0, Hh + 4.6],
            [-W * 0.32, Hh + 3],
            [-W / 2, Hh],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
        );
      const ends = [-1, 1].map((q) => {
          const g = new THREE.ExtrudeGeometry(gable, { depth: 0.16, bevelEnabled: false });
          g.translate(0, 0, (q * L) / 2 - 0.08);
          g.deleteAttribute('uv');
          return g;
        }),
        sides = [-1, 1].map((q) => {
          const g = box(0.16, Hh, L, (q * W) / 2, Hh / 2, 0);
          g.deleteAttribute('uv');
          return g;
        }),
        batt = Array.from({ length: 34 }, (_, i) => [
          box(0.05, Hh, 0.07, W / 2 + 0.1, Hh / 2, -L / 2 + (i / 33) * L),
          box(0.05, Hh, 0.07, -W / 2 - 0.1, Hh / 2, -L / 2 + (i / 33) * L),
        ])
          .flat()
          .map((g) => {
            g.deleteAttribute('uv');
            return g;
          });
      this.barn.add(
        new THREE.Mesh(j([...ends, ...sides, ...batt]), red),
        new THREE.Mesh(
          j([
            box(0.24, Hh, 0.24, W / 2, Hh / 2, L / 2),
            box(0.24, Hh, 0.24, -W / 2, Hh / 2, L / 2),
            box(4.4, 0.22, 0.1, 0, 4.1, L / 2 + 0.14),
            box(0.22, 4, 0.1, -2.1, 2, L / 2 + 0.14),
            box(0.22, 4, 0.1, 2.1, 2, L / 2 + 0.14),
            box(0.18, 5.6, 0.08, 0, 2, L / 2 + 0.16, 0, 0, 0.8),
            box(0.18, 5.6, 0.08, 0, 2, L / 2 + 0.16, 0, 0, -0.8),
            box(1.5, 0.16, 0.1, 0, 7.2, L / 2 + 0.14),
            box(1.5, 0.16, 0.1, 0, 5.9, L / 2 + 0.14),
          ]),
          white,
        ),
        new THREE.Mesh(j([box(1.3, 1.2, 0.06, 0, 6.55, L / 2 + 0.12)]), dark),
      );
      for (let i = 0; i < 9; i++)
        for (const q of [-1, 1])
          for (const up of [0, 1]) {
            const a = up ? [W * 0.32, Hh + 3, 0, Hh + 4.6] : [W / 2 + 0.4, Hh - 0.4, W * 0.32, Hh + 3],
              l = Math.hypot(a[0] - a[2], a[1] - a[3]),
              g = box(l + 0.05, 0.05, L / 9 + 0.12, 0, 0, 0),
              m = new THREE.Mesh(g, tin),
              p = V((q * (a[0] + a[2])) / 2, (a[1] + a[3]) / 2 + 0.06, -L / 2 + (i + 0.5) * (L / 9)),
              e = new THREE.Euler(0, 0, -q * Math.atan2(a[3] - a[1], a[0] - a[2]));
            m.position.copy(p);
            m.rotation.copy(e);
            this.barn.add(m);
            this.panels.push({ m, p, q: e, v: V(), w: V(), free: false });
          }
      F.add(this.barn);
      this.mill = new THREE.Group();
      this.mill.position.set(-11, 0, -27);
      const T = 11,
        legs: THREE.BufferGeometry[] = [];
      for (const [x, z] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ])
        legs.push(bar(V(x * 1.4, 0, z * 1.4), V(x * 0.18, T, z * 0.18), 0.05));
      for (let k = 0; k < 6; k++) {
        const y = (k / 6) * T,
          y2 = ((k + 1) / 6) * T,
          w = (u: number) => 1.4 + (0.18 - 1.4) * (u / T);
        for (let q = 0; q < 4; q++) {
          const c = [
              [1, 1],
              [1, -1],
              [-1, -1],
              [-1, 1],
            ],
            a = c[q],
            b = c[(q + 1) % 4];
          legs.push(
            bar(V(a[0] * w(y), y, a[1] * w(y)), V(b[0] * w(y2), y2, b[1] * w(y2)), 0.022),
            bar(V(a[0] * w(y2), y2, a[1] * w(y2)), V(b[0] * w(y2), y2, b[1] * w(y2)), 0.022),
          );
        }
      }
      this.mill.add(new THREE.Mesh(j(legs), wood));
      const head = new THREE.Group();
      head.position.y = T + 0.2;
      this.rotor = new THREE.Group();
      this.rotor.position.z = 0.5;
      const bl: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 18; i++) {
        const g = box(0.34, 1.35, 0.02, 0, 1.15, 0, 0, 0.5, 0);
        g.rotateZ((i / 18) * 6.2832);
        bl.push(g);
      }
      const ringG = new THREE.TorusGeometry(1.1, 0.02, 5, 40);
      this.rotor.add(new THREE.Mesh(j([...bl, ringG]), tin));
      head.add(
        this.rotor,
        new THREE.Mesh(j([box(0.05, 0.1, 2.4, 0, 0, -0.9), box(0.03, 0.9, 1.1, 0, 0, -2.4)]), tin),
      );
      head.name = 'head';
      this.mill.add(head);
      F.add(this.mill);
      const fen: THREE.BufferGeometry[] = [],
        pol: THREE.BufferGeometry[] = [];
      for (let i = -22; i < 14; i++) {
        fen.push(new THREE.CylinderGeometry(0.055, 0.065, 1.25, 6).translate(10.8, 0.6, i * 4));
        for (const y of [0.45, 0.8, 1.12]) fen.push(bar(V(10.8, y, i * 4), V(10.8, y, i * 4 + 4), 0.006));
      }
      for (let i = -5; i < 4; i++) {
        pol.push(
          new THREE.CylinderGeometry(0.11, 0.15, 9, 8).translate(1.6, 4.5, i * 38),
          box(2.2, 0.12, 0.12, 1.6, 8.4, i * 38),
        );
        for (const x of [-0.95, 0.95]) {
          const c = new THREE.QuadraticBezierCurve3(
            V(1.6 + x, 8.5, i * 38),
            V(1.6 + x, 7.2, i * 38 + 19),
            V(1.6 + x, 8.5, i * 38 + 38),
          );
          pol.push(new THREE.TubeGeometry(c, 14, 0.012, 4));
        }
      }
      F.add(new THREE.Mesh(j(fen), wood), new THREE.Mesh(j(pol), wood));
      s.add(F);
    }
    {
      const mud = this.paint({ color: 0x9a6f45 }),
        hole = this.paint({ color: 0x1b120b }),
        W: THREE.BufferGeometry[] = [],
        H: THREE.BufferGeometry[] = [];
      for (const [x, z, w, t, d, a] of [
        [-13, -24, 7, 3.1, 5, 0.3],
        [-21, -21, 5, 2.7, 5, 0.1],
        [12, -31, 8, 3.2, 5, -0.25],
        [21, -27, 4.5, 2.6, 4, -0.5],
        [-9, -44, 9, 3.4, 6, 0.1],
      ]) {
        const add = (l: THREE.BufferGeometry[], g: THREE.BufferGeometry) =>
          l.push(g.rotateY(a).translate(x, 0, z));
        add(W, box(w, t, d, 0, t / 2, 0));
        for (const q of [-1, 1]) {
          add(W, box(w + 0.1, 0.4, 0.25, 0, t + 0.15, q * (d / 2 - 0.1)));
          add(W, box(0.25, 0.4, d + 0.1, q * (w / 2 - 0.1), t + 0.15, 0));
        }
        add(H, box(0.95, 1.95, 0.06, w * 0.12, 0.97, d / 2 + 0.01));
        add(H, box(0.6, 0.5, 0.06, -w * 0.27, 1.7, d / 2 + 0.01));
        for (let k = 0; k < 6; k++)
          add(
            W,
            new THREE.CylinderGeometry(0.06, 0.06, 0.5, 6)
              .rotateX(Math.PI / 2)
              .translate(-w / 2 + ((k + 0.5) / 6) * w, t - 0.3, d / 2 + 0.2),
          );
      }
      this.huts.add(new THREE.Mesh(j(W), mud), new THREE.Mesh(j(H), hole));
      s.add(this.huts);
    }
    {
      this.palms = new THREE.Group();
      const lf = new THREE.ShaderMaterial({
          uniforms: nu,
          side: THREE.DoubleSide,
          vertexShader:
            'attribute vec2 b; uniform float uT; uniform vec3 uWd; varying vec3 vW; varying vec2 vB; void main(){ vec4 w=modelMatrix*vec4(position,1.); float v=length(uWd.xz); vec2 d=uWd.xz/max(v,.1); float k=min(v*.035,1.5)*b.x; float q=sin(uT*(3.+v*.12)+w.x*2.+b.x*5.)*(.06+.004*v)*b.x; w.xz+=d*(k*1.7+q*3.); w.y+=q*2.-k*.5*max(0.,1.)*b.x; vW=w.xyz; vB=b; gl_Position=projectionMatrix*viewMatrix*w; }',
          fragmentShader:
            'varying vec3 vW; varying vec2 vB; uniform vec3 uAmb,uFog; uniform float uFk; void main(){ float cut=abs(vB.y-.5)*2.; if(cut>.1&&fract(vB.x*24.+cut*.9)<.30*cut+.10) discard; vec3 c=mix(vec3(.05,.10,.02),vec3(.17,.24,.05),vB.x)*uAmb*1.6; gl_FragColor=vec4(mix(uFog,c,exp(-distance(vW,cameraPosition)*uFk)),1.); }',
        }),
        tr: THREE.BufferGeometry[] = [],
        P: number[] = [],
        B: number[] = [],
        I: number[] = [];
      let a0 = 3;
      const r = () => {
        a0 = (a0 * 16807) % 2147483647;
        return a0 / 2147483647;
      };
      for (let i = 0; i < 17; i++) {
        const x = i < 7 ? (i % 2 ? 1 : -1) * (7 + r() * 26) : (r() - 0.5) * 80,
          z = i < 7 ? -9 + r() * 9 : 8 + r() * 34,
          t = 7 + r() * 5,
          a = -1.57 + (r() - 0.5),
          le = 0.25 + r() * 0.2,
          at = (k: number) =>
            V(x + Math.cos(a) * le * t * k * k, t * k - 0.3, z + Math.sin(a) * le * t * k * k);
        tr.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.33, 0.66, 1].map(at)), 12, 0.16, 7));
        const top = at(1);
        for (let q = 0; q < 14; q++) {
          const b = (q / 14) * 6.28 + r(),
            len = 3 + r(),
            up = 0.75 - (q % 3) * 0.4;
          for (let k = 0; k <= 9; k++) {
            const f = k / 9,
              w = 0.42 * Math.sin(Math.PI * Math.min(1, f * 0.93 + 0.07)) + 0.02,
              d = len * f,
              y = up * d * 0.85 - 0.19 * d * d,
              cx = top.x + Math.cos(b) * d,
              cz = top.z + Math.sin(b) * d,
              o = P.length / 3;
            P.push(
              cx - Math.sin(b) * w,
              top.y + y - w * 0.5,
              cz + Math.cos(b) * w,
              cx,
              top.y + y,
              cz,
              cx + Math.sin(b) * w,
              top.y + y - w * 0.5,
              cz - Math.cos(b) * w,
            );
            B.push(f, 0, f, 0.5, f, 1);
            if (k) I.push(o - 3, o, o - 2, o - 2, o, o + 1, o - 2, o + 1, o - 1, o - 1, o + 1, o + 2);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('b', new THREE.Float32BufferAttribute(B, 2));
      g.setIndex(I);
      const m = new THREE.Mesh(g, lf);
      m.frustumCulled = false;
      this.palms.add(m, new THREE.Mesh(j(tr), this.paint({ color: 0x6d5a46 })));
      s.add(this.palms);
    }
  }
  go(id: StormId) {
    this.id = id;
    this.t = 0;
    this.phase = -1;
    this.ended = false;
    this.taken = -1;
    this.roofGone = false;
    this.now = { ...this.def.keys[0][3] };
    this.pos.set(0, 1.7, 0);
    this.yaw = this.yawT = id === 'tornado' ? -0.35 : id === 'hurricane' ? 0.1 : 0;
    this.pitch = this.pitchT = 0.1;
    this.fresh = true;
    this.u.uMode.value = { tornado: 0, hurricane: 1, dust: 2 }[id];
    (this.u.uSun.value as THREE.Vector3)
      .set(
        ...((id === 'tornado'
          ? [0.82, 0.26, 0.5]
          : id === 'hurricane'
            ? [-0.35, 0.62, 0.4]
            : [0.6, 0.42, 0.45]) as [number, number, number]),
      )
      .normalize();
    for (const p of this.panels) {
      p.free = false;
      p.m.position.copy(p.p);
      p.m.rotation.copy(p.q);
      p.m.visible = true;
    }
    this.farm.visible = id === 'tornado';
    this.grass.visible = id !== 'hurricane';
    this.nu.uDry.value = id === 'dust' ? 1 : 0;
    this.huts.visible = id === 'dust';
    this.palms.visible = id === 'hurricane';
    this.ui?.title(this.def.where, this.def.name, this.def.line);
    this.ui?.api.seen(`storm:${id}`);
    this.ui?.end(null);
  }
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.0036;
    this.pitchT = clamp(this.pitchT - dy * 0.0036, -1.2, 1.4);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0006), 28, 80);
  }
  /** Goes to a moment of the storm. */
  seek(t: number) {
    this.t = t;
    this.ended = false;
    this.taken = -1;
    let i = 0;
    while (i < this.def.keys.length - 1 && t >= this.def.keys[i + 1][0]) i++;
    this.now = { ...this.def.keys[i][3] };
    this.phase = i - 1;
    if (t < 108) {
      this.roofGone = false;
      for (const p of this.panels) {
        p.free = false;
        p.m.position.copy(p.p);
        p.m.rotation.copy(p.q);
        p.m.visible = true;
      }
    }
  }
  update(dt: number, time: number) {
    const D = this.def,
      u = this.u,
      n = this.now,
      m = pushes(this);
    this.t = Math.min(D.secs, this.t + dt * this.speed);
    let i = 0;
    while (i < D.keys.length - 1 && this.t >= D.keys[i + 1][0]) i++;
    if (i > this.phase) {
      this.phase = i;
      const k = D.keys[i];
      this.ui?.title(D.where, k[1], D.name);
      this.ui?.note(k[2], 12);
    }
    const g = D.keys[i][3],
      e = 1 - Math.exp(-dt * 0.42 * Math.max(1, this.speed));
    for (const k of Object.keys(g) as (keyof typeof g)[]) n[k] += (g[k] - n[k]) * e;
    if (this.t >= D.secs && !this.ended) {
      this.ended = true;
      this.ui?.note(D.end, 14);
      this.ui?.api.seen('done:storm');
    }
    // The tornado wanders past, close to the farm
    const F = this.fun,
      q = (this.t - 100) / 62,
      away = V();
    if (this.id === 'tornado') {
      F.set(
        lerp(-620, 430, q) + Math.sin(this.t * 0.31) * 26,
        0,
        lerp(-560, 40, smoothstep(q, -0.1, 0.62)) -
          95 +
          Math.cos(this.t * 0.23) * 20 -
          smoothstep(q, 0.62, 1.3) * 420,
      );
      if (q < -0.2) F.set(-900, 0, -900);
    }
    const T = this.id === 'tornado' ? n.fun : 0;
    away.set(this.pos.x - F.x, 0, this.pos.z - F.z);
    const fd = away.length();
    u.uF.value.set(F.x, F.z, T, 26 + 14 * Math.sin(this.t * 0.17));
    const gust = 0.72 + 0.28 * Math.sin(time * 0.9) * Math.sin(time * 0.37 + 1) + 0.12 * Math.sin(time * 3.1),
      dir = this.id === 'tornado' ? 2.3 : this.id === 'hurricane' ? 1.7 : 1.45;
    this.wind.set(Math.cos(dir) * n.wind * gust, 0, Math.sin(dir) * n.wind * gust);
    if (T > 0.3) {
      const s = Math.min(75, 5200 / Math.max(fd, 30)) * T,
        a = away.clone().normalize();
      this.wind.add(V(-a.z, 0, a.x).multiplyScalar(s * 0.7)).addScaledVector(a, -s * 0.35);
    }
    this.nu.uWd.value.copy(this.wind);
    (u.uWd.value as THREE.Vector3).addScaledVector(V(this.wind.x, 0, this.wind.z), dt);
    const W = this.wind.length();
    this.spin += dt;
    // Walking against the wind
    const k = 1 - Math.exp(-dt * 9);
    this.yaw += (this.yawT - this.yaw) * k;
    this.pitch += (this.pitchT - this.pitch) * k;
    const c = Math.cos(this.yaw),
      s = Math.sin(this.yaw),
      v = m.run ? 5.2 : 2;
    if (this.taken < 0) {
      const mx = (-s * m.f + c * m.s) * v,
        mz = (-c * m.f - s * m.s) * v,
        push = Math.max(0, W - 16) * 0.045;
      this.pos.x += (mx + (this.wind.x / Math.max(W, 1)) * push) * dt;
      this.pos.z += (mz + (this.wind.z / Math.max(W, 1)) * push) * dt;
      this.pos.x = clamp(this.pos.x, -160, 160);
      this.pos.z = clamp(this.pos.z, this.id === 'hurricane' ? -14 : -160, 160);
      const sp = Math.hypot(mx, mz) * dt * 0.62,
        o = Math.floor(this.stride);
      this.stride += sp;
      if (Math.floor(this.stride) !== o) this.onStep();
      this.pos.y = 1.7 - Math.abs(Math.sin(this.stride * Math.PI)) * 0.03;
      for (const [x, z, R] of [
        [-26, -34, 11],
        [-11, -27, 2.2],
      ])
        if (this.id === 'tornado') {
          const dx = this.pos.x - x,
            dz = this.pos.z - z,
            d = Math.hypot(dx, dz);
          if (d < R) {
            this.pos.x = x + (dx / d) * R;
            this.pos.z = z + (dz / d) * R;
          }
        }
      if (T > 0.6 && fd < 44) {
        this.taken = 0;
        this.ui?.api.seen('done:taken');
        this.ui?.api.sound('boom');
        this.ui?.note('It has you. Never do this in real life.', 7);
      }
    } else {
      this.taken += dt;
      const a = Math.atan2(this.pos.z - F.z, this.pos.x - F.x) + dt * (2.6 - this.taken * 0.12),
        R = 24 + this.taken * 5;
      this.pos.set(F.x + Math.cos(a) * R, 1.7 + this.taken ** 1.7 * 5.2, F.z + Math.sin(a) * R);
      this.yawT -= dt * 1.7;
      if (this.taken > 8.5) {
        this.taken = -1;
        this.pos.set(0, 1.7, 30);
        this.ui?.note(
          'Some people have been carried along and lived. Most of the danger comes from what flies through the air.',
          11,
        );
      }
    }
    const shake = clamp((W - 14) / 60, 0, 1) * 0.011 + (this.taken >= 0 ? 0.03 : 0),
      cam = this.camera;
    cam.position.copy(this.pos);
    cam.rotation.set(
      this.pitch + (Math.sin(time * 11.3) + Math.sin(time * 17.9)) * shake * 0.5,
      this.yaw + Math.sin(time * 9.1) * shake * 0.5,
      Math.sin(time * 7.3) * shake,
      'YXZ',
    );
    // Lightning
    this.flash *= Math.exp(-dt * 7);
    if (this.flash > 0.06 && this.taste.flash > 0.5 && Math.random() < dt * 9)
      this.flash = Math.min(1.5, this.flash * 1.8);
    if (n.bolt > 0.08 && (this.flashAt -= dt * n.bolt) < 0) {
      this.flashAt = 2 + Math.random() * 6;
      this.flash = 1.5 * this.taste.flash;
      const a = this.yaw + (Math.random() - 0.5) * 1.6,
        d = 500 + Math.random() * 3200;
      u.uFl.value.set(this.pos.x - Math.sin(a) * d, Math.random() * 90, this.pos.z - Math.cos(a) * d, 0);
      this.ui?.api.thunder(d / 343);
    }
    u.uFl.value.w = this.flash;
    if (this.id === 'dust' && this.t < 80)
      n.dust = Math.max(n.dust, smoothstep(-(2700 - this.t * 40.9), -260, 20));
    u.uW.value.set(n.cover, n.rain, n.light, n.dust);
    u.uX.value.set(n.fun, this.t, W, this.id === 'hurricane' ? smoothstep(n.fun, 0.05, 0.7) : 0);
    u.uFr.value =
      this.id === 'dust'
        ? lerp(2700, 0, clamp(this.t / 66, 0, 1)) - Math.max(0, this.t - 66) * 40
        : lerp(3600, -1500, clamp(this.t / 52, 0, 1));
    this.aim(dt, time);
    // What stands near you
    const nc = this.near!.camera as THREE.PerspectiveCamera;
    nc.fov = cam.fov;
    nc.aspect = cam.aspect;
    nc.position.copy(cam.position);
    nc.quaternion.copy(cam.quaternion);
    nc.updateProjectionMatrix();
    nc.updateMatrixWorld();
    const nu = this.nu;
    nu.uT.value = time;
    nu.uCamP.value.copy(cam.position);
    const lit = n.light * (1 - 0.35 * n.cover) + this.flash * 0.5,
      warm = this.id === 'dust' ? n.dust : 0;
    nu.uAmb.value.set(lit * lerp(1, 1.0, warm), lit * lerp(1, 0.62, warm), lit * lerp(1, 0.32, warm));
    nu.uAmt.value = clamp(n.rain * 1.1, 0, 1);
    (this.stones.material as THREE.ShaderMaterial).uniforms.uHail.value = n.hail;
    (this.leaves.material as THREE.ShaderMaterial).uniforms.uBlow.value =
      clamp((W - 9) / 38, 0, 1) * (this.id === 'dust' ? 0.35 : 1);
    this.stones.visible = n.hail > 0.02;
    this.drops.visible = n.rain > 0.02 && this.taste.rain === 'simple';
    {
      const g = 0.42 * lit;
      this.wet.update(dt, cam.position, {
        amount: this.taste.rain === 'real' ? n.rain : 0,
        wind: this.wind,
        light: this.wetL.set(0.82 * g, 0.9 * g, 0.98 * g),
        px: (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(200, innerHeight * nu.uPx.value),
      });
    }
    const grey =
      this.id === 'dust'
        ? [0.72, 0.42, 0.18]
        : this.id === 'hurricane'
          ? [0.44, 0.5, 0.53]
          : [0.42, 0.5, 0.48];
    nu.uFog.value.set(grey[0] * lit, grey[1] * lit, grey[2] * lit).multiplyScalar(0.9);
    nu.uFk.value = 0.0004 + n.rain * 0.012 + n.dust * 0.17;
    this.sun.position
      .copy(u.uSun.value as THREE.Vector3)
      .multiplyScalar(100)
      .add(cam.position);
    this.sun.target.position.copy(cam.position);
    this.sun.target.updateMatrixWorld();
    this.sun.intensity = 3 * smoothstep(n.light, 0.6, 1);
    this.fill.intensity = 2.5 * lit;
    this.exposure = lerp(1.45, 1, smoothstep(n.light, 0.25, 0.9));
    this.rain = this.taste.rain === 'off' ? 0 : n.rain * 0.8;
    const head = this.mill.getObjectByName('head')!;
    head.rotation.y +=
      (Math.atan2(this.wind.x, this.wind.z) + Math.PI - head.rotation.y) * (1 - Math.exp(-dt * 0.8));
    this.rotor.rotation.z += dt * Math.min(22, W * 0.42);
    // The roof of the barn goes, sheet by sheet
    if (this.id === 'tornado' && T > 0.6) {
      const b = this.barn.position,
        bd = Math.hypot(F.x - b.x, F.z - b.z);
      if (bd < 190 && !this.roofGone) {
        this.roofGone = true;
        this.ui?.api.sound('hit');
      }
    }
    if (this.roofGone) {
      const inv = this.barn.matrixWorld.clone().invert(),
        Fl = F.clone().applyMatrix4(inv);
      this.panels.forEach((p, k2) => {
        if (!p.free && Math.random() < dt * 0.9 && k2 % 5) {
          p.free = true;
          p.v.set((Math.random() - 0.5) * 4, 9 + Math.random() * 8, (Math.random() - 0.5) * 4);
          p.w.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        }
        if (p.free && p.m.visible) {
          const d = p.m.position.clone().sub(Fl);
          d.y = 0;
          const R = Math.max(12, d.length());
          d.normalize();
          p.v.addScaledVector(V(-d.z, 0, d.x), (dt * 1100) / R).addScaledVector(d, (-dt * 900) / R);
          p.v.y += dt * (T > 0.4 ? 5 - p.m.position.y * 0.04 : -9);
          p.v.multiplyScalar(1 - dt * 0.35);
          p.m.position.addScaledVector(p.v, dt);
          p.m.rotation.x += p.w.x * dt;
          p.m.rotation.y += p.w.y * dt;
          p.m.rotation.z += p.w.z * dt;
          if (p.m.position.y < 0.1) {
            p.m.position.y = 0.1;
            p.v.set(0, 0, 0);
            p.w.set(0, 0, 0);
          }
          if (p.m.position.length() > 900) p.m.visible = false;
        }
      });
    }
  }
  sources(): Src[] {
    const n = this.now,
      W = this.wind.length(),
      p = this.pos,
      up = p.clone().sub(V(this.wind.x, -2, this.wind.z).normalize().multiplyScalar(9)),
      l: Src[] = [
        {
          key: 'wind',
          file: 'wind',
          p: up,
          vol: clamp(0.12 + W * 0.028, 0, 1.5),
          ref: 9,
          rate: clamp(0.8 + W * 0.009, 0.8, 1.4),
        },
      ];
    if (n.rain > 0.03) l.push({ key: 'rain', file: 'rain', p: up, vol: n.rain * 1.1, ref: 9 });
    if (n.hail > 0.05)
      l.push({ key: 'hail', file: 'hail', p: V(p.x + 2, 0.2, p.z - 2), vol: n.hail * 0.7, ref: 3 });
    if (this.id === 'tornado') {
      if (n.fun > 0.2)
        l.push({ key: 'roar', file: 'roar', p: this.fun.clone().setY(20), vol: 2.4 * n.fun, ref: 45 });
      l.push({
        key: 'mill',
        file: 'windmill',
        p: V(-11, 11, -27),
        vol: 0.5,
        ref: 6,
        rate: clamp(W * 0.06, 0.4, 2.4),
      });
    }
    if (this.id === 'hurricane')
      l.push({ key: 'sea', file: 'waves', p: V(p.x, 0, -40), vol: 0.5 + W * 0.02, ref: 16 });
    return l;
  }
  onJump: (k: StormId) => void = (k) => this.go(k);
  private panel() {
    const ui = this.ui!;
    if (!this.open) {
      ui.panel();
      return;
    }
    const D = this.def,
      c = choose<StormId>(
        (Object.keys(STORMS) as StormId[]).map((k) => [k, STORMS[k].name]),
        this.id,
        (k) => this.onJump(k),
      );
    c.box.classList.add('one');
    const s = slider(
      'Time in the storm',
      0,
      D.secs,
      0.5,
      this.t,
      (v) => {
        let i = 0;
        while (i < D.keys.length - 1 && v >= D.keys[i + 1][0]) i++;
        return D.keys[i][1];
      },
      (v) => this.seek(v),
    );
    this.set = s.set;
    const w = choose<number>(
      [
        [0, 'Hold this moment'],
        [1, 'Normal'],
        [2.5, 'Fast'],
      ],
      this.speed,
      (v) => {
        this.speed = v;
      },
    );
    ui.panel(h('p', 'Which storm', { className: 'cap' }), c.box, s.box, w.box);
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.go(this.id);
    ui.dock([
      {
        text: 'Storm and time',
        icon: 'cloud',
        run: () => {
          this.open = !this.open;
          this.panel();
        },
        on: () => this.open,
      },
      {
        text: 'Look at it',
        icon: 'search',
        run: () => {
          const f =
            this.id === 'tornado' && this.now.fun > 0.1
              ? Math.atan2(-(this.fun.x - this.pos.x), -(this.fun.z - this.pos.z))
              : this.id === 'tornado'
                ? 0.7
                : 0;
          this.yawT = f;
          this.pitchT = 0.16;
        },
      },
      {
        text: 'Start again',
        run: () => {
          this.go(this.id);
          if (this.open) this.panel();
        },
      },
    ]);
    this.panel();
  }
  hud(ui: PlayUi) {
    const W = this.wind.length(),
      b = W < 5 ? 'calm' : W < 14 ? 'windy' : W < 25 ? 'storm' : W < 33 ? 'violent storm' : 'hurricane force';
    ui.data([
      ['Wind', `${Math.round((W * 3.6) / 5) * 5} km/h, ${b}`],
      ...(this.id === 'tornado' && this.now.fun > 0.3
        ? [
            [
              'Tornado',
              `${Math.round(Math.hypot(this.pos.x - this.fun.x, this.pos.z - this.fun.z) / 10) * 10} m away`,
            ] as [string, string],
          ]
        : []),
    ]);
    if (this.open && document.activeElement?.getAttribute('type') !== 'range') this.set?.(this.t);
    if (this.open) {
      const on = document.querySelector<HTMLElement>('#pSide .seg [aria-pressed=true]');
      if (on && on.dataset.v !== this.id) this.panel();
    }
  }
}
const FRAG = /* glsl */ `
uniform sampler3D tCl; uniform sampler2D tG; uniform vec4 uW,uX,uF,uFl; uniform vec3 uSun,uWd; uniform float uMode,uFr;
float gz(vec3 p){ return N3(p/12.).r; }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n3(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gz(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float swell(vec2 p,float a){ float w=n3(vec3(p*vec2(.0045,.012)+vec2(0.,uTime*.045),uTime*.02),2); float s=p.y*.105+uTime*.95+w*9.; float c=pow(.5+.5*sin(s),2.6), c2=pow(.5+.5*sin(p.y*.23+p.x*.06+uTime*1.5+w*13.),2.); float sh=1.-smoothstep(-17.,1.,p.y+16.); return (c*(1.+w*1.6)*3.3+c2*.7)*(.08+1.25*a)*sh+gz(vec3(p*.35+vec2(0.,uTime*.8),uTime*.4))*.16*(.3+a)*sh; }
float low; // how much light there is
vec3 clear(vec3 d){ float y=max(d.y,0.), mu=max(dot(d,uSun),0.); vec3 hz=uMode<.5?mix(vec3(.80,.80,.74),vec3(1.05,.78,.46),pow(dot(normalize(d.xz+1e-4),normalize(uSun.xz))*.5+.5,2.)):uMode<1.5?vec3(.70,.86,.96):vec3(.92,.84,.70); vec3 zn=uMode<1.5?vec3(.17,.36,.68):vec3(.26,.44,.70); vec3 c=mix(hz,zn,1.-exp(-y*3.2)); c+=vec3(1.,.86,.62)*(pow(mu,8.)*.16+pow(mu,120.)*.6); c+=vec3(1.,.93,.8)*smoothstep(.99985,.99993,dot(d,uSun))*30.; return c; }
/** The underside of the storm cloud: where it is, and its light. */
vec4 ceil0(vec3 o,vec3 d){ vec3 hz=(uMode<.5?mix(vec3(.62,.66,.58),vec3(1.05,.80,.46),.5+.5*dot(normalize(d.xz),normalize(uSun.xz))):vec3(.50,.57,.60))*uW.z*.85; d.y=max(d.y,.006); float B=uMode<.5?760.:620.; vec2 c0=vec2(uF.x,uF.y); float t=(B-o.y)/d.y; vec2 q=o.xz+d.xz*t; vec2 w=q-c0; float R=length(w), sw=uMode<.5?exp(-R/900.):0., T0=uX.y*.055, f1=fract(T0), f2=fract(T0+.5), mx=abs(f1*2.-1.); float a=sw*(.7+(f1-.5)*1.5)+uX.y*.006, a2=sw*(.7+(f2-.5)*1.5)+uX.y*.006; vec2 W2=mat2(cos(a2),-sin(a2),sin(a2),cos(a2))*w; if(uMode<.5) w=mat2(cos(a),-sin(a),sin(a),cos(a))*w; else { mx=0.; } vec3 k=vec3(w/1100.+uWd.xz*.00012*(uMode<.5?.4:1.),uTime*.012), kb=vec3(W2/1100.+uWd.xz*.00005,uTime*.012+4.); float n=n3(k*1.6,5); if(mx>.01) n=mix(n,n3(kb*1.6,5),mx); float n2=textureLod(tCl,vec3(w/2600.+uWd.xz*.00006,.3+uTime*.0015),0.).r; float edge=0.; if(uMode<.5){ float fr=dot(q,normalize(vec2(-.72,-.69)))-uFr; edge=smoothstep(-300.,500.,fr+n*900.); } float cov=uMode<.5?max(edge*uW.x*1.15,smoothstep(.45,1.,uW.x)):smoothstep(.02,.35,uW.x-uX.w*1.2); float dn=smoothstep(.50,.10,1.-cov+(.35-n2)*.7-n*.25); float g=n3(k*1.6+vec3(.05,.04,0.),4); if(mx>.01) g=mix(g,n3(kb*1.6+vec3(.05,.04,0.),4),mx); g-=n; float bel=.5+n*1.5+g*2.8+(n2-.5)*1.1-(uMode<.5?.35*exp(-R/260.)*smoothstep(.05,.2,uF.z):0.); float far=1.-exp(-pow(t/9500.,1.4)); vec3 c=mix(vec3(.052,.066,.072),vec3(.30,.335,.33),clamp(bel,0.,1.))*(.34+1.0*uW.z); if(uMode<.5) c=mix(c,c*vec3(.72,1.12,.92),.55); float shelf=uMode<.5?exp(-pow((dot(q,normalize(vec2(-.72,-.69)))-uFr-300.+n*300.)/520.,2.)):0.; c*=1.-.45*shelf*(1.-smoothstep(.95,1.,uW.x)*.6); c+=vec3(.55,.62,.95)*uFl.w*exp(-distance(q,uFl.xz)/1500.)*(.35+bel)*.9; c=mix(c,hz,far*.96); return vec4(c,dn); }
/** Density of the funnel, and of the dust it lifts. */
vec2 fun(vec3 p){ float T=uF.z; float y=clamp(p.y/760.,0.,1.); vec2 ax=uF.xy+vec2(sin(y*2.6+uX.y*.22),cos(y*2.1+uX.y*.17))*95.*y*y*(1.6-T)+vec2(-140.,-60.)*(1.-T)*y; float tip=mix(740.,-30.,smoothstep(.12,.75,T)); vec2 q=p.xz-ax; float r=length(q), R=uF.w*(.30+.70*T)*(.50+pow(y,2.1)*5.5+.25*exp(-y*30.)); float a=atan(q.y,q.x)-uTime*(.62-.25*y)-r*.004; vec3 k=vec3(cos(a)*2.6,p.y*.013-a*.35-uTime*.10,sin(a)*2.6); float n=n3(k*1.6+vec3(0.,r*.02,0.),4), m=n3(vec3(cos(a)*1.1,p.y*.0045+uTime*.10,sin(a)*1.1)*2.2,3); float d=smoothstep(1.04,.86,r/R+n*.62+m*.35)*smoothstep(tip-20.,tip+70.,p.y+n*60.); float dR=uF.w*(1.5+1.5*T), du=smoothstep(1.2,.2,length(vec2(r/dR,p.y/(42.+34.*T)))+n*1.15+m*.5)*smoothstep(.45,.85,T); return vec2(d,du); }
float bolt(vec3 o,vec3 d){ vec2 b=uFl.xz-o.xz; float t=dot(b,normalize(d.xz)); if(t<=0.) return 0.; float y=o.y+d.y/length(d.xz)*t; if(y<0.||y>800.) return 0.; vec2 s=normalize(vec2(-d.z,d.x)); float x=dot(b,s); float zig=(gz(vec3(y*.022,uFl.y,1.))*120.+gz(vec3(y*.085,uFl.y,2.))*42.+gz(vec3(y*.3,uFl.y,3.))*14.)*smoothstep(0.,90.,800.-y); float w=abs(x-zig); float br=1e3; if(y>250.&&y<620.) br=abs(x-zig-(620.-y)*.42-gz(vec3(y*.07,uFl.y,5.))*50.); return exp(-w*w/(5.+t*t*2.2e-6))*2.6+exp(-w/(16.+t*.008))*.20+exp(-br*br/(3.+t*t*1.2e-6))*.8; }
vec3 rot3(vec3 c,float k){ return mix(vec3(dot(c,vec3(.3,.55,.15))),c,k); }
void main(){ vec3 d=ray(), o=uCam; low=uW.z; float eye=uX.w; vec3 c; float dep=0.;
  vec3 sky0=clear(d)*mix(.55,1.,smoothstep(.45,1.,low)); vec4 cl=ceil0(o,d); c=mix(sky0,cl.rgb,cl.a);
  vec3 hzc=(uMode<.5?mix(vec3(.60,.64,.58),vec3(1.02,.80,.48),.5+.5*dot(normalize(d.xz+1e-4),normalize(uSun.xz))):uMode<1.5?mix(vec3(.50,.57,.60),vec3(.74,.87,.95),eye):vec3(.90,.80,.64))*mix(low*.85,1.,uMode>.5?eye:0.);
  // Fair-weather clouds and the far tower of the storm
  if(uMode<.5&&d.y>0.&&uW.x<.95){ float k=1.-smoothstep(.5,.95,uW.x); vec2 dir=normalize(vec2(-.72,-.69)); float az=dot(normalize(d.xz),dir); float side=dir.x*d.z-dir.y*d.x; float x=side*3.2, y=d.y*4.4; float n=n3(vec3(x*1.7,y*1.7-uTime*.01,uTime*.012),6); float tw=smoothstep(.10,-.12,abs(x)-.62-.22*sin(y*2.5)+n*.75)*smoothstep(1.32,1.10,y+n*.3); float an=smoothstep(.12,-.1,abs(y-1.22)-.12-.05*abs(x)+n*.2)*smoothstep(2.6,1.6,abs(x)); float m=max(tw,an)*step(0.,az)*k; float lit=clamp(.55+(n3(vec3(x*1.7+.12,y*1.7+.10,1.),5)-n)*2.8,.12,1.25); vec3 cc=mix(vec3(.36,.42,.52),vec3(1.12,.94,.74),lit); cc=mix(hzc*1.05,cc,smoothstep(0.,.9,y)); cc+=vec3(.7,.75,1.)*uFl.w*.35*smoothstep(.3,-.2,abs(x)-.4+n); c=mix(c,cc,m); }
  // The clouds that stand around the eye
  if(uMode>.5&&uMode<1.5&&eye>.01){ vec3 e=clear(d); vec2 dd=normalize(d.xz+1e-5); float az=atan(d.x,-d.z), el=d.y/max(length(d.xz),1e-3); float tt=0.; vec3 S=vec3(0.); float Tr=1.; for(int i=0;i<30;i++){ float f=(float(i)+ign())/30.; float R=6500.+f*9000.; vec3 p=vec3(dd.x*R,el*R,dd.y*R); float top=2300.+f*9800.; float n=n3(p/2600.+vec3(uTime*.004,0.,uTime*.003),5); float b=textureLod(tCl,p/7200.+vec3(0.,uTime*.0008,0.),0.).r; float m=smoothstep(top+260.,top-260.,p.y+n*3400.+(.5-b)*3000.)*smoothstep(0.,.10,f+.06); float a=1.-exp(-m*.55); vec3 nl=normalize(vec3(-dd.x,.75,-dd.y)); float ns=n3((p+uSun*420.)/2600.+vec3(uTime*.004,0.,uTime*.003),4); float l=clamp(.40+.58*dot(nl,uSun)+(b-.5)*1.2+(ns-n)*2.6,.08,1.4); vec3 cc=mix(vec3(.30,.40,.55),vec3(1.10,1.05,.98),l)*(.70+.30*smoothstep(0.,5000.,p.y)); S+=Tr*a*cc; Tr*=1.-a; if(Tr<.02) break; } e=e*Tr+S; e=mix(hzc,e,smoothstep(-.01,.10,el)); c=mix(c,e,eye); }
  if(uFl.w>.02&&uMode<1.5) c+=vec3(.80,.85,1.)*bolt(o,d)*uFl.w*1.6;
  // The ground
  float wa=min(1.,uX.z/48.); bool wet0=false; float tw0=1e6; if(uMode>.5&&uMode<1.5&&d.z<-.05&&d.y<.12){ float H=.5+6.*wa; float ta=max(d.y<0.?(H-o.y)/d.y:0.,(-17.-o.z)/d.z); ta=max(ta,0.); float tb=d.y<-.0005?-o.y/d.y:260.; tb=min(tb,320.); float t=ta,pt=ta; if(ta<tb) for(int i=0;i<44;i++){ vec3 p=o+d*t; float g=p.y-swell(p.xz,wa); if(g<0.){ float a=pt,b=t; for(int k=0;k<5;k++){ float m=.5*(a+b); vec3 q=o+d*m; if(q.y<swell(q.xz,wa)) b=m; else a=m; } tw0=b; wet0=true; break; } pt=t; t+=max(g*.8,.05+t*.012); if(t>tb) break; } }
  if(d.y<0.||wet0){ float t=wet0?tw0:-o.y/d.y; dep=min(t,3000.); vec3 p=o+d*t; vec3 g; float am=low*(1.-.30*uW.x)+uFl.w*.35; vec3 lc=vec3(1.); float sun1=smoothstep(.6,1.,low);
    if(uMode<.5){ float a=n3(vec3(p.xz*.02,1.),4), b=n3(vec3(p.xz*.3,2.),3); vec3 tx=texture2D(tG,p.xz*.35).rgb*1.4; g=1.45*mix(vec3(.075,.125,.028),vec3(.22,.225,.070),smoothstep(-.35,.4,a+b*.3)); g=mix(g*(tx*2.2+.25),g,smoothstep(14.,70.,t)); vec2 f=p.xz/420.; vec2 ci=floor(f); float fd=smoothstep(130.,240.,t); vec3 fc=mix(vec3(.16,.21,.05),mix(vec3(.42,.34,.13),vec3(.19,.12,.07),step(.55,hash(ci+3.))),step(.35,hash(ci))); g=mix(g,fc,fd*.8); float r=abs(p.x-6.); float rd=1.-smoothstep(2.55,2.75+t*.004,r); vec3 rc=vec3(.075,.075,.078)*(1.+.5*n3(vec3(p.xz*9.,3.),2)*exp(-t*.1)); float ln=(1.-smoothstep(.055,.075+t*.0012,r))*step(.45,fract(p.z/7.)); rc=mix(rc,vec3(.62,.46,.10),ln*.8); g=mix(g,rc,rd); float wet=smoothstep(.25,.9,uW.y)+.0; float pud=rd*smoothstep(.05,.3,n3(vec3(p.xz*.5,7.),3)+wet*.25)*max(uW.y,.0); g*=1.-.35*uW.y; g=g*(am*1.25+vec3(1.,.82,.56)*sun1*.75*max(uSun.y*1.6,.2)); vec3 rf=reflect(d,vec3(0.,1.,0.)); vec4 rs=ceil0(p,rf); g=mix(g,mix(clear(rf),rs.rgb,rs.a),pud*(.10+.75*pow(max(1.-max(-d.y,0.),0.),5.))); }
    else if(uMode<1.5){ float sh=p.z+16.+3.*sin(p.x*.05)+2.4*sin(uTime*.45+p.x*.03)*(1.+uX.z*.02); vec3 tx=texture2D(tG,p.xz*.3).rgb; g=mix(vec3(.52,.44,.31),vec3(.72,.62,.45),smoothstep(-.3,.4,n3(vec3(p.xz*.1,1.),3)))*(tx*1.1+.42); g*=mix(.50,1.,smoothstep(0.,7.,sh)); g*=am*1.25+vec3(1.,.94,.82)*eye*.8; if(sh<0.){ float a=min(1.,uX.z/45.); vec2 q=p.xz*vec2(.035,.075)+vec2(0.,uTime*(.28+.2*a)); float w=n3(vec3(q,uTime*.10),4), cr=0., w2=n3(vec3(p.xz*.5+vec2(0.,uTime*1.5),uTime*.5),3); float e=.12+t*.006, h0=swell(p.xz,wa), hx=swell(p.xz+vec2(e,0.),wa), hz2=swell(p.xz+vec2(0.,e),wa); cr=h0; vec3 N=normalize(vec3((h0-hx)/e+w2*.22,1.,(h0-hz2)/e+w2*.2)); float F=.02+.98*pow(max(1.-max(dot(N,-d),0.),0.),5.); vec3 rf=reflect(d,N); rf.y=abs(rf.y); vec4 rs=ceil0(p,rf); vec3 sk=mix(mix(clear(rf),rs.rgb,rs.a),clear(rf),eye); vec3 bd=mix(vec3(.055,.085,.080),vec3(.02,.20,.24),eye)*(am+.2*eye); g=mix(bd,sk,F*.8); bd*=1.+cr*.35; float fo=smoothstep(.55,1.15,cr/(.35+4.2*wa)+w2*.75+w*.5-.15+.12*a)+.55*a*smoothstep(.05,.4,w+w2*.5)+smoothstep(-2.2,-.1,sh)*(.6+w2); g=mix(g,vec3(.80,.85,.86)*(am*.95+.5*eye),clamp(fo,0.,1.)*.92); } else { float ed=smoothstep(2.6,.0,sh); g=mix(g,vec3(.8,.83,.84)*(am+.4*eye),ed*smoothstep(.1,.4,n3(vec3(p.xz*1.3,uTime*.2),3)+ed*.3)*.8); } }
    else { float ds=n3(vec3(p.xz*.012,1.),4); vec3 tx=texture2D(tG,p.xz*.22).rgb; float rp=.5+.5*sin(p.x*5.+n3(vec3(p.xz*.6,2.),3)*8.); g=mix(vec3(.58,.36,.18),vec3(.76,.54,.32),smoothstep(-.35,.4,ds))*(tx*.9+.5)*(1.-.10*rp*exp(-t*.06)); g*=am*.8+vec3(1.,.90,.74)*sun1*.9; }
    float sd=uW.y*.0011+.00016; c=mix(hzc,g,exp(-t*sd)); if(uFl.w>.02) c+=g*vec3(.6,.7,1.)*uFl.w*.5*exp(-distance(p.xz,uFl.xz)/600.); }
  else dep=0.;
  // The tornado
  if(uMode<.5&&uF.z>.02){ vec2 b=uF.xy-o.xz; vec2 h2=normalize(d.xz); float len=length(d.xz), tc=dot(b,h2)/len, miss=abs(b.x*h2.y-b.y*h2.x); float yc=clamp((o.y+d.y*max(tc,0.))/760.,0.,1.); float w=uF.w*(1.2+pow(yc,1.9)*8.5)+55.*exp(-yc*9.)+120.*yc*yc+20.; if(tc>-w&&miss<w*1.2){ float t0=max(tc-w/len,0.), t1=tc+w/len; if(d.y<0.) t1=min(t1,-o.y/d.y); if(d.y>1e-3) t1=min(t1,(780.-o.y)/d.y); if(t1>t0){ const int M=56; float ds=(t1-t0)/float(M), t=t0+ds*ign(), Tr=1., dsu=0., ws=0.; vec3 S=vec3(0.); vec3 lf=normalize(vec3(uSun.x,.15,uSun.z)); for(int i=0;i<M;i++){ vec3 p=o+d*t; vec2 f=fun(p); float m=f.x*.085+f.y*.024; if(m>1e-4){ float a=1.-exp(-m*ds); vec2 q=normalize(p.xz-uF.xy+1e-3); float l=.5+.5*dot(q,lf.xz); vec2 f2=fun(p+lf*14.); float sh=exp(-(f2.x*1.5+f2.y*.8)); vec3 fc=mix(vec3(.030,.036,.038),vec3(.46,.42,.35),l*l*sh+.10*l)*(.24+low*.8); vec3 dc=mix(vec3(.075,.052,.034),vec3(.36,.25,.15),l*.6+.4*sh)*(.30+low*.95); vec3 cc=mix(fc,dc,f.y/(f.x+f.y+1e-4)); cc+=vec3(.6,.7,1.)*uFl.w*.25; cc=mix(hzc,cc,exp(-t*.00012)); S+=Tr*a*cc; dsu+=Tr*a*t; ws+=Tr*a; Tr*=1.-a; if(Tr<.02) break; } t+=ds; } c=c*Tr+S; if(ws>.3) dep=dsu/ws; } } }
  // The wall of dust
  if(uMode>1.5){ float in1=uW.w; float F0=uFr; if(d.z<-.02||F0<0.||in1>.02){ vec3 S=vec3(0.); float Tr=1.; float t0=F0>0.?max((F0-160.)/max(-d.z,.02),0.):0.; if(d.z<0.&&F0>0.){ float ds=F0*.02+16.; float t=t0+ds*ign(); for(int i=0;i<40;i++){ vec3 p=o+d*t; if(p.y<0.) break; float dz=-p.z-F0; float hgt=1050.*(1.-.35*exp(-max(dz,0.)/500.)); float n=n3(vec3(p.x/330.,p.y/300.-uTime*.05,dz/330.+uTime*.05),5); float b=textureLod(tCl,vec3(p.x,p.y-uTime*14.,dz)/1500.,0.).r; float m=smoothstep(0.,130.,dz+(b-.55)*520.+n*330.-p.y*.16)*smoothstep(hgt+190.,hgt-190.,p.y+n*330.+(.5-b)*260.); float a=1.-exp(-m*ds*.016); if(a>.001){ float l=clamp(.42+(b-.5)*2.+n*.9+p.y/2100.,.08,1.25); vec3 cc=mix(vec3(.20,.085,.028),vec3(.92,.55,.26),l); S+=Tr*a*cc; Tr*=1.-a; if(Tr<.02) break; } t+=ds; } c=c*Tr+S; if(Tr<.5) dep=t0; } }
    if(in1>.01){ float n=n3(vec3(d.xy*2.2+vec2(uTime*.7,uTime*.1),uTime*.4),4); vec3 dc=mix(vec3(.30,.125,.035),vec3(.86,.46,.17),clamp(.45+d.y*.6+n*.6+.25*pow(max(dot(d,uSun),0.),3.),0.,1.))*(.22+low*.85); float t=d.y<0.?-o.y/d.y:400.; c=mix(c,dc,in1*(1.-exp(-t*.16))); } }
  // Rain between here and there
  if(uW.y>.02){ float sl=dot(normalize(vec2(-d.z,d.x)+1e-5),clamp(uWd.xz,vec2(-.2),vec2(.2))); float a=atan(d.x,-d.z); float n=gz(vec3(a*22.+d.y*4.*sl,d.y*1.1+uTime*1.1,uTime*.4))+.6*gz(vec3(a*60.,d.y*2.+uTime*2.2,uTime*.7)); float t=d.y<0.?min(-o.y/d.y,900.):900.; float k=uW.y*(1.-exp(-t*.0052))*(.80+.45*n)*smoothstep(.95,.15,d.y); c=mix(c,hzc*vec3(.66,.72,.74)*(.72+.3*n),clamp(k,0.,.95)); if(low>.85){ float an=acos(clamp(-dot(d,uSun),-1.,1.))/.01745; c+=vec3(exp(-pow((an-42.2)/.62,2.)),exp(-pow((an-41.5)/.62,2.)),exp(-pow((an-40.8)/.62,2.)))*.34*smoothstep(.85,1.,low)*step(0.,d.y)+vec3(.05)*step(an,41.)*step(0.,d.y); } }
  gl_FragColor=vec4(max(c,0.),dep); }`;
