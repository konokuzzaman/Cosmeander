import { pace } from '../lib/pace';
import * as THREE from 'three';
import { h, pushes, type Act, type Play, type PlayUi } from '../lib/playui';
import { fromEquatorial, galacticFrame } from '../lib/astro';
import { cabin } from '../lib/cabin';
import { NOISE } from '../lib/glsl';
import { DEEP } from '../data/deepsky';
import { SYSTEMS, heat } from '../data/systems';
import type { Src } from '../lib/surround';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  RSUN = 7.35e-8; // the radius of the Sun in light years
export interface Goal {
  id: string;
  name: string;
  kind: 'star' | 'system' | 'deep' | 'centre';
  p: THREE.Vector3;
  r: number;
  t: number;
  line: string;
  link?: string;
  lum?: number;
}
interface Trip {
  from: THREE.Vector3;
  to: Goal;
  t: number;
  secs: number;
  a: number;
  b: number;
  end: THREE.Vector3;
  q0: THREE.Quaternion;
  ly: number;
}
const VERT = `attribute vec4 k; uniform vec3 uCam; uniform float uPx,uGain,uHide,uWarp; uniform vec3 uDir; varying vec3 vC; varying float vA;
void main(){ vec3 p=position-uCam; float d=length(p); float M=k.a*28.-10.; float m=M+5.*log2(max(d,1e-6)/32.616)/3.321928; float I=uGain*pow(10.,-.2*(m-4.6)); vC=k.rgb; float s=1.15+min(pow(I,.55)*1.25,9.); vA=min(I,3.2)*smoothstep(uHide,uHide*2.,d); if(s<1.9) vA*=.62; gl_Position=projectionMatrix*viewMatrix*vec4(p/max(d,1e-9)*900.,1.); gl_PointSize=s*uPx; if(vA<.0035) gl_Position=vec4(2.,2.,2.,1.); }`;
const FRAG = `varying vec3 vC; varying float vA; void main(){ vec2 q=gl_PointCoord-.5; float r=dot(q,q)*4.; if(r>1.) discard; float g=exp(-r*4.5)*1.05; vec3 c=mix(vC,vec3(1.),smoothstep(1.4,3.,vA)*exp(-r*14.)*.75); gl_FragColor=vec4(c*g*vA*1.25,1.); }`;
/** Every star here is a real one: 720,000 of them at the place where the Gaia spacecraft measured them. */
export class StarWay implements Play {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 4000);
  exposure = 1;
  bloom = 0.42;
  tone = 0.1;
  overlay: Play['overlay'] = null;
  near = null;
  free = true;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  pos = V();
  q = new THREE.Quaternion();
  private vel = 0;
  private yawV = 0;
  private pitchV = 0;
  private rollV = 0;
  throttle = 0;
  private ui: PlayUi | null = null;
  goals: Goal[] = [];
  at: Goal | null = null;
  trip: Trip | null = null;
  private pts: THREE.Points | null = null;
  private P: Float32Array | null = null;
  private u = {
    uCam: { value: V() },
    uPx: { value: 1 },
    uGain: { value: 1 },
    uHide: { value: 0 },
    uWarp: { value: 0 },
    uDir: { value: V(0, 0, -1) },
    uT: { value: 0 },
    uFar: { value: 0 },
  };
  private made = false;
  private nearD = 4;
  private scan = 0;
  private ball!: THREE.Mesh;
  private glow!: THREE.Mesh;
  private clouds: { m: THREE.Mesh; g: Goal; w: number }[] = [];
  private gal!: THREE.Points;
  private haze!: THREE.InstancedMesh;
  private streaks!: THREE.LineSegments;
  private tags: HTMLElement[] = [];
  private tagBox = h('div', '', { className: 'starTags' });
  private seat = false;
  private rows = 0;
  private log = new Set<string>();
  private kick = 0;
  private wide = false;
  private say = 0;
  private idle = 0;
  private M = galacticFrame();
  power = 0;
  onVisit: (g: Goal) => void = () => {};
  /** Where you were before you went to see something, to take up the flight again. */
  back: { pos: THREE.Vector3; q: THREE.Quaternion; at: Goal | null } | null = null;
  constructor(private r: THREE.WebGLRenderer) {}
  set px(v: number) {
    this.u.uPx.value = v;
  }
  /** Galactic longitude and latitude in degrees, and light years, to a place around the Sun. */
  private gal2(l: number, b: number, d: number) {
    const L = l * THREE.MathUtils.DEG2RAD,
      B = b * THREE.MathUtils.DEG2RAD;
    return V(Math.cos(B) * Math.cos(L) * d, Math.sin(B) * d, -Math.cos(B) * Math.sin(L) * d).applyMatrix4(
      this.M,
    );
  }
  async warm() {
    if (this.made) return;
    const [buf, names] = await Promise.all([
      fetch('./data/gaia.bin').then((r) => {
        if (!r.ok) throw new Error('no stars');
        return r.arrayBuffer();
      }),
      fetch('./data/gaianames.json').then((r) => r.json() as Promise<[string, string, number][]>),
    ]);
    if (this.made) return;
    this.made = true;
    const D = new DataView(buf),
      n = buf.byteLength / 8,
      P = new Float32Array(n * 3),
      K = new Uint8Array(n * 4),
      v = V(),
      tints: [number, number, number][] = [],
      temps: number[] = [];
    for (let c = 0; c < 256; c++) {
      const bv = c / 100 - 0.4,
        T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
      temps.push(clamp(T, 2300, 32000));
      const e = heat(clamp(T, 2600, 14000));
      const mx = Math.max(...e);
      tints.push(e.map((x) => 255 * (x / mx) ** 1.25) as [number, number, number]);
    }
    const co = Math.cos(0.4090928),
      so = Math.sin(0.4090928);
    let t0 = performance.now();
    for (let i = 0; i < n; i++) {
      const o = i * 8;
      let x = (D.getUint16(o, true) / 65535) * 2 - 1,
        y = (D.getUint16(o + 2, true) / 65535) * 2 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) {
        const a = x;
        x = (1 - Math.abs(y)) * (a >= 0 ? 1 : -1);
        y = (1 - Math.abs(a)) * (y >= 0 ? 1 : -1);
      }
      const l = 1 / Math.hypot(x, y, z),
        d = 4 * Math.exp((D.getUint16(o + 4, true) / 65535) * Math.log(16500));
      const X = x * l * d,
        Y = y * l * d,
        Z = z * l * d;
      P[i * 3] = X;
      P[i * 3 + 1] = -Y * so + Z * co;
      P[i * 3 + 2] = -(Y * co + Z * so);
      const c = tints[D.getUint8(o + 7)];
      K[i * 4] = c[0];
      K[i * 4 + 1] = c[1];
      K[i * 4 + 2] = c[2];
      K[i * 4 + 3] = D.getUint8(o + 6);
      if ((i & 65535) === 65535 && performance.now() - t0 > 12) {
        await new Promise((r) => setTimeout(r));
        t0 = performance.now();
      }
    }
    this.P = P;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('k', new THREE.BufferAttribute(K, 4, true));
    const M = (vs: string, fs: string, o = {}) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: vs,
        fragmentShader: fs,
        ...o,
      });
    this.pts = new THREE.Points(g, M(VERT, FRAG));
    this.pts.frustumCulled = false;
    this.pts.renderOrder = 3;
    this.scene.add(this.pts);
    // Places to go: stars with a name, stars with planets, nebulae and clusters
    names.forEach(([name, sp, mag], i) => {
      const M0 = (D.getUint8(i * 8 + 6) / 255) * 28 - 10,
        T = temps[D.getUint8(i * 8 + 7)],
        BC = T < 4000 ? -1.1 - (4000 - T) / 900 : T > 9000 ? -0.3 - (T - 9000) / 7500 : -0.08,
        L = 10 ** (0.4 * (4.74 - M0 - BC)),
        R = Math.sqrt(L) * (5772 / T) ** 2,
        p = v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).clone();
      this.goals.push({
        id: `s${i}`,
        name,
        kind: 'star',
        p,
        r: Math.max(R, 0.01) * RSUN,
        t: T,
        lum: L,
        line: `${T < 3900 ? 'A red' : T < 5300 ? 'An orange' : T < 6100 ? 'A yellow' : T < 7600 ? 'A yellow-white' : T < 11000 ? 'A white' : 'A blue-white'} ${R > 60 ? 'supergiant' : R > 9 ? 'giant star' : R < 0.03 ? 'dwarf, the core of a dead star' : 'star'}${sp ? `, type ${sp.replace(/\.+$/, '')}` : ''}. About ${this.many(R)} as wide as the Sun and ${this.many(L)} as bright.${mag < 6 ? '' : ' Too faint to see without a telescope.'}`,
      });
    });
    const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, ''),
      SAME: Record<string, string> = { alphacentauri: 'rigilkentaurus', proximacentauri: 'proximacentauri' };
    for (const s of SYSTEMS) {
      if (s.id === 'sun' || s.ly > 60000) continue;
      const k = SAME[norm(s.name)] ?? norm(s.name),
        own = this.goals.find((g2) => norm(g2.name) === k);
      if (own) {
        own.link = s.id;
        own.kind = 'system';
        own.line += ` ${s.planets.length === 1 ? 'One planet is' : `${s.planets.length} planets are`} known here.`;
        continue;
      }
      const sun = s.suns[0];
      this.goals.push({
        id: `p${s.id}`,
        name: s.name,
        kind: 'system',
        p: fromEquatorial(s.ra, s.dec).multiplyScalar(s.ly),
        r: Math.max(sun.r, 0.01) * RSUN,
        t: clamp(sun.t, 2300, 30000),
        lum: sun.r ** 2 * (sun.t / 5772) ** 4,
        line: `${s.kind}. ${s.planets.length === 1 ? 'One planet is' : `${s.planets.length} planets are`} known here.`,
        link: s.id,
      });
    }
    this.goals.push({
      id: 'sun',
      name: 'The Sun',
      kind: 'star',
      p: V(),
      r: RSUN,
      t: 5772,
      lum: 1,
      line: 'Home. From here on out, it is one star among hundreds of thousands of millions.',
    });
    for (const d of DEEP) {
      if (d.ly < 100 || d.ly > 60000 || !/nebula|cluster|remnant|born|protostar|spiral around/i.test(d.kind))
        continue;
      this.goals.push({
        id: `d${d.id}`,
        name: d.name,
        kind: 'deep',
        p: this.gal2(d.l, d.b, d.ly),
        r: /planetary|x$/i.test(d.kind)
          ? 1.2
          : /remnant/i.test(d.kind)
            ? 9
            : /globular/i.test(d.kind)
              ? 60
              : 14,
        t: 0,
        line: d.line,
        link: d.id,
      });
    }
    this.goals.push({
      id: 'centre',
      name: 'Centre of the Milky Way',
      kind: 'centre',
      p: this.gal2(0, 0, 26700),
      r: 40,
      t: 0,
      line: 'Here sits Sagittarius A*, a black hole as heavy as four million Suns. Whole stars race around it within a few years.',
      link: 'sgra',
    });
    this.build(M);
    this.pos.copy(V(0.25, 0.1, 0.62).multiplyScalar(0.000004));
    await this.r.compileAsync(this.scene, this.camera).catch(() => {});
  }
  private many(x: number) {
    return x < 0.095
      ? `1/${Math.round(1 / x)}`
      : x < 10
        ? `${x < 1.95 ? x.toFixed(1) : Math.round(x)} times`
        : `${Number(x.toPrecision(2)).toLocaleString('en')} times`;
  }
  private build(M: (v: string, f: string, o?: object) => THREE.ShaderMaterial) {
    // The rest of the galaxy, which no list holds: drawn after the shape that astronomers worked out
    const rnd = (() => {
        let a = 7;
        return () => (a = (a * 16807) % 2147483647) / 2147483647;
      })(),
      gs = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd()),
      N = 210000,
      P = new Float32Array(N * 3),
      K = new Uint8Array(N * 4),
      mid = this.gal2(0, 0, 26700),
      v = V(),
      X = V(),
      H: { p: THREE.Vector3; s: number; c: number[] }[] = [];
    const arm = (r: number, i: number) => i * 1.5708 + Math.log(r / 10500) / Math.tan(0.215) + 0.55;
    for (let i = 0; i < N; i++) {
      const kind = rnd();
      let x: number, y: number, z: number, c: number[];
      if (kind < 0.2) {
        const r = 5200 * Math.pow(rnd(), 0.9),
          a = rnd() * 6.2832,
          b = 0.47;
        let X0 = Math.cos(a) * r * 1.75,
          Z0 = Math.sin(a) * r * 0.62;
        X0 += gs() * 500;
        Z0 += gs() * 500;
        x = X0 * Math.cos(b) - Z0 * Math.sin(b);
        z = X0 * Math.sin(b) + Z0 * Math.cos(b);
        y = gs() * 1500 * Math.exp(-r / 5200);
        c = [255, 214, 165];
      } else {
        const r = clamp(-9500 * Math.log(1 - rnd() * 0.985) + 1500, 1500, 52000),
          inArm = rnd() < 0.68,
          a = inArm ? arm(r, Math.floor(rnd() * 4)) + (gs() * 1500 * (0.6 + r / 26000)) / r : rnd() * 6.2832;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
        y = gs() * (inArm ? 260 : 620) * (1 + Math.max(0, r - 30000) / 20000);
        const blue = inArm && rnd() < 0.45;
        c = blue ? [170, 196, 255] : [255, 228, 200];
        if (inArm && rnd() < 0.012) c = [255, 110, 130];
      }
      v.set(x, y, z).applyMatrix4(this.M).add(mid);
      P.set([v.x, v.y, v.z], i * 3);
      K.set([c[0], c[1], c[2], Math.round(((-3.3 - rnd() * 1.6 + 10) / 28) * 255)], i * 4);
      if (i % 140 === 0)
        H.push({
          p: v.clone(),
          s: kind < 0.2 ? 2600 : 3100 + 900 * rnd(),
          c: kind < 0.2 ? [1, 0.8, 0.55] : c[2] > 240 ? [0.55, 0.68, 1] : [0.95, 0.78, 0.66],
        });
    }
    void X;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('k', new THREE.BufferAttribute(K, 4, true));
    this.gal = new THREE.Points(
      g,
      M(
        VERT.replace('uGain*pow', 'uGain*.55*pow').replace(
          'smoothstep(uHide,uHide*2.,d)',
          'smoothstep(1800.,5200.,distance(position,vec3(0.)))*smoothstep(20.,900.,d)',
        ),
        FRAG,
      ),
    );
    this.gal.frustumCulled = false;
    this.gal.renderOrder = 2;
    this.scene.add(this.gal);
    const hz = new THREE.PlaneGeometry(2, 2),
      A = new Float32Array(H.length * 4),
      C = new Float32Array(H.length * 3);
    H.forEach((q, i) => {
      A.set([q.p.x, q.p.y, q.p.z, q.s], i * 4);
      C.set(q.c, i * 3);
    });
    hz.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
    hz.setAttribute('c', new THREE.InstancedBufferAttribute(C, 3));
    this.haze = new THREE.InstancedMesh(
      hz,
      M(
        'attribute vec4 a; attribute vec3 c; uniform vec3 uCam; varying vec2 q; varying vec3 vC; varying float vK; void main(){ q=position.xy; vC=c; vec3 p=a.xyz-uCam; float d=length(p); vec3 n=p/d; vec3 r=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])), u=normalize(vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1])); float s=min(a.w/d,1.1); vK=smoothstep(.25,1.4,d/a.w)*min(1.,pow(d/26000.,-.25)); gl_Position=projectionMatrix*viewMatrix*vec4((n+(r*q.x+u*q.y)*s)*900.,1.); }',
        'varying vec2 q; varying vec3 vC; varying float vK; uniform float uFar; void main(){ float r=dot(q,q); if(r>1.) discard; float e=exp(-r*3.5)-.03; gl_FragColor=vec4(vC*e*vK*uFar,1.); }',
      ),
      H.length,
    );
    this.haze.frustumCulled = false;
    this.haze.renderOrder = 1;
    this.scene.add(this.haze);
    // One star near by: a real ball of fire
    this.ball = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 64),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { uT: this.u.uT, uC: { value: V(1, 1, 1) }, uS: { value: 1 } },
        vertexShader:
          'varying vec3 o,n,w; void main(){ o=position; n=normalize(mat3(modelMatrix)*normal); vec4 p=modelMatrix*vec4(position,1.); w=p.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `varying vec3 o,n,w; uniform float uT,uS; uniform vec3 uC; ${NOISE} void main(){ float m=max(dot(normalize(n),-normalize(w)),0.); vec3 q=normalize(o); float a=fbm(vec3(q*9./uS+vec3(0.,uT*.02,0.)),4), b=fbm(vec3(q*34./uS+a*1.5+vec3(uT*.05,0.,0.)),4), sp=smoothstep(.30,.48,fbm(vec3(q*2.6+4.),3)); float l=.34+.66*pow(m,.55); vec3 c=mix(uC*uC*uC,mix(uC,vec3(1.),.35),clamp(l-.18+(a*.7+b*1.3)*.75,0.,1.)); c*=l*(1.+.8*(a*.6+b))*(1.-.65*sp*m); c+=uC*pow(1.-m,4.)*.55; gl_FragColor=vec4(c*.92,1.); }`,
      }),
    );
    this.ball.renderOrder = 6;
    this.ball.visible = false;
    this.scene.add(this.ball);
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: this.u.uT, uC: { value: V(1, 1, 1) }, uR: { value: 0.2 } },
        vertexShader:
          'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 q; uniform float uT,uR; uniform vec3 uC; ${NOISE} void main(){ float r=length(q); float a=atan(q.y,q.x); float e=max(r-uR,0.)/uR; float ray=.75+.5*fbm(vec3(cos(a)*3.,sin(a)*3.,uT*.05+e*.4),3); float g=(exp(-e*4.)*.75+.026/(e*e*6.+.12)*ray)*smoothstep(1.,.35,r)*smoothstep(uR*.94,uR*1.01,r); gl_FragColor=vec4(uC*g,1.); }`,
      }),
    );
    this.glow.renderOrder = 5;
    this.glow.visible = false;
    this.scene.add(this.glow);
    // Nebulae: glowing clouds at their true places
    const pal: [RegExp, number[], number[]][] = [
      [/planetary|x$/i, [0.25, 0.9, 0.85], [1, 0.35, 0.25]],
      [/remnant/i, [0.45, 0.65, 1], [1, 0.4, 0.3]],
      [/globular/i, [1, 0.85, 0.62], [0.65, 0.78, 1]],
      [/star cluster/i, [0.12, 0.22, 0.5], [0.25, 0.42, 0.9]],
      [/./, [1, 0.32, 0.38], [0.35, 0.55, 1]],
    ];
    for (const G of this.goals) {
      if (G.kind !== 'deep' && G.kind !== 'centre') continue;
      const kd = DEEP.find((d) => d.id === G.link)?.kind ?? 'globular',
        p = pal.find(([r2]) => r2.test(kd))!;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uA: { value: V(...(p[1] as [number, number, number])) },
            uB: { value: V(...(p[2] as [number, number, number])) },
            uS: { value: G.p.x % 17 },
            uK: { value: 0 },
            uG: { value: /globular/i.test(kd) || G.kind === 'centre' ? 1 : /planetary/i.test(kd) ? 2 : 0 },
          },
          vertexShader:
            'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: `varying vec2 q; uniform vec3 uA,uB; uniform float uS,uK,uG; ${NOISE} void main(){ float r=length(q); if(r>1.) discard; vec3 c; if(uG>.5&&uG<1.5){ c=uA*(exp(-r*r*9.)*.9+.05/(r*r*20.+.1))*smoothstep(1.,.4,r); } else { vec3 p=vec3(q*1.8,uS); float w=fbm(p*1.3,4); float n=fbm(p*1.7+w*1.6,5); float d=smoothstep(-.18,.42,n+.30-r*.62)*smoothstep(1.,.55,r+w*.3); if(uG>1.5) d*=smoothstep(.16,.42,r+n*.12)*1.5; float k=smoothstep(.02,.3,fbm(p*2.6+7.,4)); c=mix(uA,uB,clamp(.5+w*1.9,0.,1.))*d*(1.-.65*k); c+=vec3(1.,.9,.8)*exp(-r*r*26.)*.25; } gl_FragColor=vec4(c*uK,1.); }`,
        }),
      );
      m.renderOrder = 4;
      m.frustumCulled = false;
      this.scene.add(m);
      this.clouds.push({ m, g: G, w: G.r });
    }
    const n = 520,
      S = new Float32Array(n * 6),
      E = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.2832,
        r = 0.12 + rnd() * 1.4,
        z = rnd();
      S.set([Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z], i * 6);
      E[i * 2 + 1] = 1;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(S, 3));
    sg.setAttribute('e', new THREE.BufferAttribute(E, 1));
    this.streaks = new THREE.LineSegments(
      sg,
      M(
        'attribute float e; uniform float uT,uWarp; varying float vA; void main(){ float z=fract(position.z-uT*(.25+uWarp*1.1)); vec3 p=vec3(position.xy*1.6,-(.4+z*9.)+e*uWarp*2.2*(.3+z)); vA=uWarp*(1.-e*.85)*smoothstep(1.,.75,z)*smoothstep(0.,.2,z); gl_Position=projectionMatrix*vec4(p,1.); }',
        'varying float vA; void main(){ gl_FragColor=vec4(vec3(.62,.76,1.)*vA*.55,1.); }',
      ),
    );
    this.streaks.frustumCulled = false;
    this.streaks.renderOrder = 7;
    this.scene.add(this.streaks);
  }
  /** Turns the ship and flies there by itself. */
  fly(g: Goal) {
    if (this.trip && this.trip.to === g) return;
    const dir = g.p.clone().sub(this.pos),
      d = dir.length(),
      b = g.kind === 'deep' || g.kind === 'centre' ? g.r * 2.6 : g.r * 4.6;
    if (d < b * 1.6) {
      this.at = g;
      this.panel();
      return;
    }
    dir.normalize();
    const sideways = V(0, 1, 0)
        .cross(dir)
        .normalize()
        .multiplyScalar(b * 0.22),
      end = g.p.clone().addScaledVector(dir, -b).add(sideways);
    this.trip = {
      from: this.pos.clone(),
      to: g,
      t: 0,
      secs: clamp(9 + Math.log10(Math.max(d, 1)) * 1.8, 9, 18),
      a: Math.min(Math.max(this.nearD * 0.25, 2e-7), d * 0.2),
      b: Math.max(b * 0.7, 1e-7),
      end,
      q0: this.q.clone(),
      ly: d,
    };
    this.at = null;
    this.throttle = 0;
    this.ui?.api.sound('gate');
    this.ui?.note(
      d > 0.01
        ? `${g.name}, ${this.lyText(d)} away. Light needs ${this.years(d)} for this trip, and Voyager 1 would need ${this.years(d * 17560)}. You get a few seconds.`
        : g.name,
      10,
    );
    this.panel();
  }
  private lyText(d: number) {
    return d < 0.0001
      ? `${Number((d * 9.4607e12).toPrecision(2)).toLocaleString('en')} km`
      : d < 0.1
        ? `${Number((d * 63241).toPrecision(3)).toLocaleString('en')} times the distance of the Sun`
        : `${d < 100 ? d.toFixed(1) : (Math.round(d / 10) * 10).toLocaleString('en')} light years`;
  }
  private years(y: number) {
    return y < 1
      ? `${Math.max(1, Math.round(y * 365))} days`
      : y < 1e6
        ? `${Number(y.toPrecision(y < 100 ? 2 : 3)).toLocaleString('en')} years`
        : `${Number((y / 1e6).toPrecision(2)).toLocaleString('en')} million years`;
  }
  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.0011;
    this.pitchV -= dy * 0.0011;
    this.idle = 0;
  }
  wheel(d: number) {
    this.throttle = clamp(this.throttle - d * 0.0012, -1, 1);
  }
  tap(x: number, y: number) {
    let best: Goal | null = null,
      bd = 34;
    for (const g of this.goals) {
      const s = this.spot(g.p);
      if (!s) continue;
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < bd) {
        bd = d;
        best = g;
      }
    }
    if (best) this.fly(best);
  }
  private spot(p: THREE.Vector3) {
    const v = p.clone().sub(this.pos).normalize().multiplyScalar(900).project(this.camera);
    return v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1
      ? null
      : { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
  }
  update(dt: number, time: number) {
    if (!this.P) return;
    const m = pushes(this),
      u = this.u;
    u.uT.value = time;
    this.idle += dt;
    const K = this.keys,
      T = this.trip;
    let speed = 0;
    if ((this.scan -= dt) < 0) {
      this.scan = 0.3;
      const P = this.P,
        { x, y, z } = this.pos;
      let b = 1e30;
      for (let i = 0; i < P.length; i += 3) {
        const a = P[i] - x,
          c = P[i + 1] - y,
          e = P[i + 2] - z,
          q = a * a + c * c + e * e;
        if (q < b) b = q;
      }
      const s = Math.hypot(x, y, z);
      this.nearD = Math.min(Math.sqrt(b), s);
      for (const g of this.goals)
        if (g.kind === 'system') this.nearD = Math.min(this.nearD, g.p.distanceTo(this.pos));
    }
    if (T) {
      T.t += dt;
      const turn = smoothstep(T.t, 0, 2.6),
        k = clamp((T.t - 2.2) / T.secs, 0, 1),
        aim = new THREE.Quaternion().setFromRotationMatrix(
          new THREE.Matrix4().lookAt(this.pos, T.to.p, V(0, 1, 0).applyQuaternion(this.q)),
        );
      this.q.slerp(aim, k > 0 ? 1 - Math.exp(-dt * 5) : 1 - Math.exp(-dt * 2.4 * turn));
      const D = T.from.distanceTo(T.end),
        was = this.pos.clone(),
        f = k * k * (3 - 2 * k),
        half = D / 2;
      let s: number;
      if (f < 0.5) {
        const a = T.a;
        s = a * (Math.exp(Math.log(half / a + 1) * f * 2) - 1);
      } else {
        const b = T.b;
        s = D - b * (Math.exp(Math.log(half / b + 1) * (1 - f) * 2) - 1);
      }
      this.pos.copy(T.from).lerp(T.end, clamp(s / D, 0, 1));
      if (k >= 1) this.pos.copy(T.end);
      speed = this.pos.distanceTo(was) / Math.max(dt, 1e-3);
      this.kick = smoothstep(k, 0.02, 0.2) * (1 - smoothstep(k, 0.74, 0.94));
      if (k >= 1) {
        this.at = T.to;
        this.trip = null;
        this.vel = 0;
        if (!this.log.has(T.to.id)) {
          this.log.add(T.to.id);
          this.ui?.api.seen(`starway:${T.to.id}`);
          if (T.to.kind === 'centre') this.ui?.api.seen('done:centre');
          if (this.log.size >= 5) this.ui?.api.seen('done:starway');
        }
        this.ui?.api.sound('gift');
        if (T.to.id === 'above') this.ui?.note(T.to.line, 16);
        else this.ui?.note('', 0);
        if (T.to.id === 'above') this.at = null;
        this.panel();
      }
      if (Math.abs(m.f) + Math.abs(m.s) > 0.5 && T.t > 1) {
        this.trip = null;
        this.ui?.note('Autopilot off. You are flying.', 4);
        this.panel();
      }
    } else {
      if (m.f) this.throttle = clamp(this.throttle + m.f * dt * 1.3, -1, 1);
      else if (!K.has('KeyW')) this.throttle *= Math.exp(-dt * (Math.abs(this.throttle) < 0.08 ? 3 : 0.25));
      this.yawV -= m.s * dt * 0.5;
      const top = clamp(this.nearD * 0.85, 1e-7, 2600) * (m.run ? 3 : 1);
      this.vel += (this.throttle * Math.abs(this.throttle) * top - this.vel) * (1 - Math.exp(-dt * 2.2));
      this.pos.addScaledVector(V(0, 0, -1).applyQuaternion(this.q), this.vel * dt);
      speed = Math.abs(this.vel);
      this.kick +=
        (smoothstep(speed / Math.max(this.nearD, 1e-9), 0.25, 1.5) * 0.7 - this.kick) *
        (1 - Math.exp(-dt * 2));
      if (this.at && this.pos.distanceTo(this.at.p) > Math.max(this.at.r * 30, 1e-6)) {
        this.at = null;
        this.panel();
      }
      const R = this.pos.length();
      if (R > 95000) this.pos.multiplyScalar(95000 / R);
    }
    const damp = Math.exp(-dt * 4.5);
    this.rollV = lerp(this.rollV, -this.yawV * 6, 1 - Math.exp(-dt * 3));
    this.q.multiply(
      new THREE.Quaternion().setFromEuler(
        new THREE.Euler(
          this.pitchV * dt * 22,
          this.yawV * dt * 22,
          K.has('KeyQ') ? dt : K.has('KeyE') ? -dt : 0,
          'YXZ',
        ),
      ),
    );
    this.yawV *= damp;
    this.pitchV *= damp;
    const cam = this.camera;
    cam.position.set(0, 0, 0);
    cam.quaternion.copy(this.q);
    const fov = 62 + this.kick * 22;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
    u.uCam.value.copy(this.pos);
    u.uWarp.value = this.kick;
    this.power = this.kick;
    const out = this.pos.length();
    u.uGain.value = lerp(1, 9, smoothstep(Math.log10(out + 1), 2.9, 4.4));
    u.uFar.value = lerp(0.0055, 0.013, smoothstep(Math.log10(out + 1), 3.2, 4.5));
    // The star next to you, and the clouds
    const S = this.trip?.to ?? this.at,
      near = S && S.t ? S : null;
    u.uHide.value = 0;
    this.ball.visible = this.glow.visible = false;
    if (near) {
      const p = near.p.clone().sub(this.pos),
        d = p.length(),
        a = near.r / d;
      if (a > 4e-5) {
        const R = 100,
          c = heat(clamp(near.t, 2600, 14000)),
          mx = Math.max(...c),
          col = V(...(c.map((x) => (x / mx) ** 1.3) as [number, number, number]));
        const show = smoothstep(a, 0.0012, 0.006);
        this.ball.visible = show > 0;
        this.ball.position.copy(p).multiplyScalar(R / d);
        this.ball.scale.setScalar(R * a);
        this.ball.rotation.y = time * 0.01;
        const bu = (this.ball.material as THREE.ShaderMaterial).uniforms;
        bu.uC.value.copy(col);
        bu.uS.value = clamp(Math.log10(near.r / RSUN + 1) * 1.6, 0.6, 3);
        this.glow.visible = true;
        const w = Math.max(a * 5, 0.05);
        this.glow.position.copy(this.ball.position);
        this.glow.quaternion.copy(cam.quaternion);
        this.glow.scale.setScalar(R * w);
        const gu = (this.glow.material as THREE.ShaderMaterial).uniforms;
        gu.uC.value.copy(col);
        gu.uR.value = a / w;
        u.uHide.value = d * 1.5;
      }
    }
    for (const c of this.clouds) {
      const p = c.g.p.clone().sub(this.pos),
        d = p.length(),
        a = Math.min(c.w / d, 0.9),
        k = smoothstep(a, 0.0016, 0.012) * (1 - 0.6 * smoothstep(c.w / d, 0.5, 1.6));
      c.m.visible = k > 0.01;
      if (!c.m.visible) continue;
      c.m.position.copy(p).multiplyScalar(500 / d);
      c.m.quaternion.copy(cam.quaternion);
      c.m.scale.setScalar(500 * a * 1.9);
      (c.m.material as THREE.ShaderMaterial).uniforms.uK.value = k * 0.85;
    }
    this.overlay = null;
    if (this.seat) {
      const go = pace(speed * 3.15576e7),
        cab = cabin(),
        inv = this.q.clone().invert(),
        sun = (near ?? { p: V() }).p.clone().sub(this.pos).normalize().applyQuaternion(inv),
        close = near && this.ball.visible ? 1 : 0.04;
      cab.update(
        dt,
        time,
        {
          sun,
          power: 4 * close,
          ambient: 0.06 + 0.25 * this.kick,
          exposure: 1,
          steer: new THREE.Vector2(clamp(this.pitchV * 30, -1, 1), clamp(-this.yawV * 30, -1, 1)),
          throttle: Math.max(Math.abs(this.throttle), this.kick),
          shake: this.kick * 0.35,
          seat: V(0, 0.1, -0.34),
          head: new THREE.Vector2(0, 0),
          g: 0,
          aspect: cam.aspect,
        },
        {
          mode: 'space',
          speed: go.speed,
          unit: go.unit,
          alt: this.trip ? this.lyText(this.pos.distanceTo(this.trip.to.p)) : this.lyText(out),
          altName: this.trip ? 'To go' : 'From the Sun',
          throttle: this.kick,
          q: this.q,
          target: this.trip ? `To ${this.trip.to.name}` : 'You are flying',
          near: this.at?.name ?? (go.short || 'Between the stars'),
          blips: [],
          note: this.trip ? 'On course' : 'All systems good',
          g: 0,
        },
      );
      this.overlay = cab;
    }
    this.names(dt);
    this.rows = speed;
  }
  /** Names next to the stars that matter from here. */
  private names(dt: number) {
    if ((this.say -= dt) > 0 && this.tags.length) {
      for (const n of this.tags) this.put(n);
      return;
    }
    this.say = 0.6;
    const L: { g: Goal; q: number }[] = [];
    for (const g of this.goals) {
      const d = g.p.distanceTo(this.pos),
        s = this.spot(g.p);
      if (
        !s ||
        (s.y < 170 && s.x < innerWidth * 0.42) ||
        (g !== this.at && this.covered(g.p)) ||
        (this.seat &&
          (Math.abs(s.x / innerWidth - 0.5) > 0.27 || s.y < innerHeight * 0.17 || s.y > innerHeight * 0.68))
      )
        continue;
      const b =
        g.kind === 'star'
          ? 4.74 - 2.5 * Math.log10(g.lum ?? 1) + 5 * Math.log10(Math.max(d, 1e-6) / 32.6)
          : g.kind === 'system'
            ? 2.4 + 1.6 * Math.log10(d + 1)
            : g.kind === 'centre'
              ? 0.5
              : 1.4 + 0.8 * Math.log10(d / g.r);
      L.push({ g, q: g === this.trip?.to || g === this.at ? -99 : b });
    }
    L.sort((a, b) => a.q - b.q);
    const used: { x: number; y: number }[] = [],
      pick: Goal[] = [];
    for (const { g } of L) {
      const s = this.spot(g.p)!;
      if (used.some((o) => Math.abs(o.x - s.x) < 120 && Math.abs(o.y - s.y) < 24)) continue;
      used.push(s);
      pick.push(g);
      if (pick.length >= (innerWidth < 760 ? 9 : 18)) break;
    }
    while (this.tags.length < pick.length) {
      const n = h('button', '', {
        onclick: (e: Event) => {
          const g = this.goals.find((x) => x.id === (e.currentTarget as HTMLElement).dataset.g);
          if (g) this.fly(g);
        },
      });
      this.tagBox.append(n);
      this.tags.push(n);
    }
    this.tags.forEach((n, i) => {
      const g = pick[i];
      n.hidden = !g;
      if (g) {
        if (n.dataset.g !== g.id) {
          n.dataset.g = g.id;
          n.textContent = g.name;
        }
        n.dataset.k = g.kind;
        this.put(n);
      }
    });
  }
  private covered(p: THREE.Vector3) {
    return (
      this.ball?.visible &&
      p.clone().sub(this.pos).normalize().dot(this.ball.position.clone().normalize()) >
        Math.cos((this.ball.scale.x / 100) * 1.25)
    );
  }
  private put(n: HTMLElement) {
    if (n.hidden) return;
    const g = this.goals.find((x) => x.id === n.dataset.g),
      s = g && this.spot(g.p);
    n.style.opacity = s && this.kick < 0.5 && !(g === this.at && this.ball.visible) ? '1' : '0';
    if (s) n.style.transform = `translate(${s.x + 9}px, ${s.y - 11}px)`;
  }
  private panel() {
    const ui = this.ui;
    if (!ui) return;
    const g = this.at;
    if (g) {
      const act: Act[] = [];
      if (g.kind === 'system')
        act.push({ text: 'Visit its planets', run: () => this.onVisit(g), main: true });
      if (g.kind === 'deep') act.push({ text: 'See it close up', run: () => this.onVisit(g), main: true });
      if (g.kind === 'centre')
        act.push({ text: 'To the black hole', run: () => this.onVisit(g), main: true });
      if (g.id === 'sun') act.push({ text: 'To the solar system', run: () => this.onVisit(g), main: true });
      ui.title(
        {
          star: 'Star',
          system: 'Star with planets',
          deep: 'Nebula or cluster',
          centre: 'The middle of everything here',
        }[g.kind],
        g.name,
        g.line,
      );
      ui.panel(
        h('p', `${this.lyText(Math.max(g.p.length(), 0))}${g.id === 'sun' ? '' : ' from the Sun'}`, {
          className: 'cap',
        }),
        ...(g.t ? [h('p', `Surface: about ${(Math.round(g.t / 100) * 100).toLocaleString('en')} °C`)] : []),
        ...act.map((a) => h('button', a.text, { onclick: a.run, className: a.main ? 'primary' : '' })),
        h('button', 'Fly on', {
          onclick: () => {
            this.at = null;
            this.panel();
          },
        }),
      );
      return;
    }
    ui.title(
      'Real stars, real distances',
      this.trip ? `On the way to ${this.trip.to.name}` : 'Between the stars',
      '720,000 stars, placed where the Gaia spacecraft measured them',
    );
    if (!this.wide) {
      ui.panel();
      return;
    }
    const inp = h('input', '', {
        type: 'search',
        placeholder: 'Sirius, Betelgeuse, Orion…',
        ariaLabel: 'Find a star or nebula',
      }),
      out = h('div', '', { className: 'steps' }),
      fill = () => {
        const t = inp.value.trim().toLowerCase(),
          near = [...this.goals].filter((x) => !t || x.name.toLowerCase().includes(t));
        if (!t) {
          const best = [
            'Sirius',
            'Betelgeuse',
            'Pleiades',
            'Orion Nebula',
            'Polaris',
            'TRAPPIST-1',
            'Vega',
            'Crab Nebula',
            'Omega Centauri',
            'Centre of the Milky Way',
            'The Sun',
          ];
          near.sort((a, b) => ((best.indexOf(a.name) + 99) % 99) - ((best.indexOf(b.name) + 99) % 99));
          near.length = Math.min(near.length, 11);
        }
        out.replaceChildren(
          ...near.slice(0, 11).map((x) =>
            h('button', `${x.name}, ${this.lyText(x.p.distanceTo(this.pos))}`, {
              onclick: () => {
                this.wide = innerWidth > 760 && innerHeight > 520;
                this.fly(x);
              },
            }),
          ),
        );
        if (!near.length) out.replaceChildren(h('p', 'Nothing with that name is on this map.'));
      };
    inp.oninput = fill;
    inp.onkeydown = (e: KeyboardEvent) => e.stopPropagation();
    fill();
    ui.panel(h('p', 'Where to', { className: 'cap' }), inp, out);
  }
  /** Far out, above the disc, so that the whole galaxy can be seen. */
  above() {
    this.trip = null;
    const g: Goal = {
      id: 'above',
      name: 'High above the galaxy',
      kind: 'star',
      p: V(),
      r: 1,
      t: 0,
      line: 'The small bright cloud is everything that has been measured well enough to be on this map. All the rest of the galaxy is drawn after the shape that astronomers worked out. Nobody has ever seen it from here.',
    };
    const up = this.gal2(0, 0, 9000).add(
      V(0, 1, 0).applyMatrix4(new THREE.Matrix4().extractRotation(this.M)).multiplyScalar(52000),
    );
    g.p.copy(this.gal2(0, 0, 13000));
    const d = up.distanceTo(this.pos);
    this.trip = {
      from: this.pos.clone(),
      to: g,
      t: 0,
      secs: 15,
      a: Math.min(Math.max(this.nearD * 0.25, 2e-7), d * 0.2),
      b: 5000,
      end: up,
      q0: this.q.clone(),
      ly: d,
    };
    this.at = null;
    this.panel();
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.wide = innerWidth > 760 && innerHeight > 520;
    this.q.setFromUnitVectors(
      V(0, 0, -1),
      this.goals
        .find((g) => g.name === 'Betelgeuse')
        ?.p.clone()
        .normalize() ?? V(1, 0, 0),
    );
    this.pos.copy(V(0.25, 0.1, 0.62).multiplyScalar(0.02));
    this.trip = this.at = null;
    const b = this.back;
    this.back = null;
    if (b) {
      this.pos.copy(b.pos);
      this.q.copy(b.q);
      this.at = b.at;
    }
    this.throttle = this.vel = 0;
    this.scan = 0;
    ui.mid.append(this.tagBox);
    ui.dock([
      {
        text: 'Where to',
        icon: 'search',
        main: true,
        run: () => {
          this.wide = !this.wide;
          this.at = null;
          this.panel();
        },
      },
      {
        text: 'From the cockpit',
        icon: 'seat',
        run: () => {
          this.seat = !this.seat;
        },
        on: () => this.seat,
      },
      { text: 'Above the galaxy', icon: 'galaxy', run: () => this.above() },
      { text: 'Home', icon: 'orbit', run: () => this.fly(this.goals.find((g) => g.id === 'sun')!) },
    ]);
    this.panel();
    ui.note(
      b
        ? 'Back between the stars, right where you were.'
        : 'Click a star, and the ship takes you there. Or fly yourself: W and S for speed, drag to steer.',
      10,
    );
  }
  hud(ui: PlayUi) {
    const o = this.pos.length(),
      go = pace(this.rows * 3.15576e7);
    ui.data([
      ['From the Sun', this.lyText(o)],
      ['Speed', go.text],
      ...(go.short ? [['Time', go.short] as [string, string]] : []),
      ...(this.trip ? [['To go', this.lyText(this.pos.distanceTo(this.trip.to.p))] as [string, string]] : []),
    ]);
  }
  sources(): Src[] {
    return this.kick > 0.05
      ? [
          {
            key: 'deep',
            file: 'hum',
            p: V(0, -1, 1),
            vol: 0.35 * this.kick,
            ref: 1.5,
            rate: 0.8 + this.kick * 0.5,
          },
        ]
      : [];
  }
}
