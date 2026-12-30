import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { Sky } from '../lib/sky';
import { frameSize } from '../lib/upscale';
import { NOISE } from '../lib/glsl';
import {
  RAD,
  bodyRotation,
  daysSinceJ2000,
  equatorFrame,
  fromEquatorial,
  galacticFrame,
  turn,
} from '../lib/astro';
import { Observer, magnitude, moonFromEarth } from '../lib/ephem';
import { MOONS, PLANETS } from '../data/bodies';
import { DEEP } from '../data/deepsky';
import { Telescope, teleDir } from '../lib/telescope';

const { clamp, lerp, smoothstep: smooth } = THREE.MathUtils,
  V = () => new THREE.Vector3();
export interface Star {
  name: string;
  dir: THREE.Vector3;
  mag: number;
  ly: number;
  type: string;
  con: string;
  lum: number;
}
export interface Con {
  name: string;
  en: string;
  dir: THREE.Vector3;
  from: number;
  to: number;
}
export type Kind = 'tele' | 'planet' | 'moon' | 'sun' | 'star' | 'deep' | 'con' | 'jmoon' | 'shower';
export interface Target {
  kind: Kind;
  id: string;
  name: string;
}
/** Yearly showers: name, month, day of the peak, right ascension, declination, meteors an hour under a dark sky, parent. */
export const SHOWERS: [string, number, number, number, number, number, string][] = [
  ['Quadrantids', 1, 4, 230, 49, 110, 'asteroid 2003 EH1'],
  ['Lyrids', 4, 22, 272, 34, 18, 'comet Thatcher'],
  ['Eta Aquariids', 5, 6, 338, -1, 50, 'Halley’s Comet'],
  ['Delta Aquariids', 7, 30, 340, -16, 25, 'comet Machholz, probably'],
  ['Perseids', 8, 12, 48, 58, 100, 'comet Swift–Tuttle'],
  ['Orionids', 10, 21, 95, 16, 20, 'Halley’s Comet'],
  ['Leonids', 11, 17, 152, 22, 15, 'comet Tempel–Tuttle'],
  ['Geminids', 12, 14, 112, 33, 150, 'asteroid Phaethon'],
  ['Ursids', 12, 22, 217, 76, 10, 'comet Tuttle'],
];
const J4 = ['io', 'europa', 'ganymede', 'callisto', 'titan'];

/** The sky over a place on Earth, at any moment, through your eyes or a telescope. */
export class SkyView implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 1, 0.02, 12);
  exposure = 1;
  bloom = 0.35;
  tone = 0.15;
  overlay = null;
  obs = new Observer();
  ms = Date.now();
  rate = 1;
  alt = 28;
  az = 180;
  fov = 70;
  private g = { alt: 28, az: 180, fov: 70 };
  track: Target | null = null;
  px = 1;
  city = 0.25;
  lines = true;
  ground = true;
  day = 0;
  eclipsed = 0;
  shade = 0;
  stars: Star[] = [];
  cons: Con[] = [];
  picked: Con | null = null;
  onLeave: () => void = () => {};
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  private sky = new Sky();
  private lineU: {
    uK: { value: number };
    uOn: { value: number };
    uGrow: { value: number };
    uF: { value: THREE.Vector3 };
    uPx: { value: number };
    uWide: { value: number };
  } | null = null;
  private grow = 1;
  private grew: Con | null = null;
  private brightM: THREE.ShaderMaterial | null = null;
  private dome: THREE.Mesh;
  private land: THREE.Mesh;
  private sunQ: THREE.Mesh;
  private moonM: THREE.Mesh;
  private mask: THREE.Mesh;
  private balls = new Map<string, { mesh: THREE.Mesh; ring?: THREE.Mesh; mask: THREE.Mesh }>();
  private dots: THREE.Points;
  private streaks: THREE.Mesh;
  private falls: { t: number; len: number; a: THREE.Vector3; b: THREE.Vector3; k: number }[] = [];
  private deepDir = new Map<string, THREE.Vector3>();
  private tex = new THREE.TextureLoader();
  private started = false;
  shower: { name: string; rate: number; dir: THREE.Vector3 } | null = null;
  private u = {
    uUp: { value: V() },
    uN: { value: V() },
    uE: { value: V() },
    uSun: { value: V() },
    uDay: { value: 0 },
    uDim: { value: 1 },
    uCity: { value: 0.2 },
    uMoon: { value: V() },
    uMoonL: { value: 0 },
    uFl: { value: 0 },
    uTime: { value: 0 },
  };
  tele: Telescope;
  constructor() {
    this.tele = new Telescope(this);
    this.scene.add(this.tele.group);
    const s = this.scene,
      dir = `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      flat = { depthTest: false, depthWrite: false };
    s.add(this.sky);
    this.sky.uniforms.uTwinkle.value = 1;
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(5, 64, 48),
      new THREE.ShaderMaterial({
        ...flat,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        uniforms: this.u,
        vertexShader: dir,
        fragmentShader: `varying vec3 vD; uniform vec3 uUp,uSun,uMoon; uniform float uDay,uDim,uCity,uMoonL,uFl; void main(){ vec3 d=normalize(vD); float y=max(dot(d,uUp),0.), h=dot(uSun,uUp), mu=dot(d,uSun);
      float dy=smoothstep(-.10,.18,h), tw=smoothstep(-.32,-.02,h)*(1.-smoothstep(.0,.30,h)); vec3 c=mix(vec3(.40,.60,.92),vec3(.07,.20,.62),pow(y,.55))*dy*.85; c+=vec3(1.,.95,.85)*pow(max(mu,0.),6.)*.10*dy+vec3(1.,.9,.7)*pow(max(mu,0.),90.)*.35*dy;
      float side=.5+.5*dot(normalize(d-uUp*dot(d,uUp)+1e-4),normalize(uSun-uUp*h+1e-4)); c+=(vec3(1.,.34,.08)*exp(-y*7.5)*(.18+.9*side*side*side)+vec3(.42,.20,.44)*exp(-y*3.2)*.22*(1.-side*.4)+vec3(.05,.10,.30)*.5)*tw*.75; c*=uDim; c+=vec3(1.,.42,.12)*exp(-y*10.)*(1.-uDim)*dy*.34;
      c+=vec3(.9,.62,.36)*uCity*uCity*(.035+.20*exp(-y*4.5))*(1.-dy); c+=vec3(.30,.42,.75)*uMoonL*(.012+.05*exp(-y*3.)+.10*pow(max(dot(d,uMoon),0.),30.))*(1.-dy); c*=1.-uFl*.99; gl_FragColor=vec4(c,clamp(dy*uDim+tw*.55*exp(-y*2.),0.,.999)); }`,
      }),
    );
    this.dome.renderOrder = -16;
    s.add(this.dome);
    this.land = new THREE.Mesh(
      new THREE.SphereGeometry(5, 96, 64),
      new THREE.ShaderMaterial({
        ...flat,
        side: THREE.BackSide,
        transparent: true,
        uniforms: this.u,
        vertexShader: dir,
        fragmentShader: `varying vec3 vD; uniform vec3 uUp,uN,uE,uSun; uniform float uDim,uCity,uMoonL; ${NOISE} void main(){ vec3 d=normalize(vD); float y=dot(d,uUp); vec2 a=normalize(vec2(dot(d,uN),dot(d,uE))+1e-5); float f=.016+.020*gnoise(vec3(a*2.1,3.))+.009*gnoise(vec3(a*6.,1.))+.0035*gnoise(vec3(a*21.,5.)), t=.006+.006*gnoise(vec3(a*30.,9.))+.006*max(gnoise(vec3(a*160.,2.)),0.); float w=fwidth(y)+1e-6, far=smoothstep(f+w,f-w,y), near=smoothstep(t+w,t-w,y); if(far<.003) discard; float h=dot(uSun,uUp), dy=(smoothstep(-.14,.25,h)*.93+.012)*uDim+.006*uMoonL+.004; vec3 c=mix(mix(vec3(.30,.38,.44),vec3(.45,.55,.66),.4),vec3(.10,.13,.07)+vec3(.05,.05,.02)*gnoise(vec3(a*40.,y*90.)),near)*dy; float below=smoothstep(0.,-.35,y); c*=mix(1.,.45,below);
      vec2 g=vec2(atan(a.y,a.x)*70.,(y-t)*520.); vec2 id=floor(g); float r=hash11(id.x*7.13+id.y*31.7); float L=step(.93,r)*step(-9.,id.y)*step(id.y,-1.)*smoothstep(.42,.1,length(fract(g)-.5))*near; c+=vec3(1.,.62,.28)*L*uCity*1.5*(1.-smoothstep(-.12,.02,h)); gl_FragColor=vec4(c,far); }`,
      }),
    );
    this.land.renderOrder = -5;
    s.add(this.land);
    this.sunQ = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        ...flat,
        side: THREE.DoubleSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOff: { value: new THREE.Vector2(9, 9) },
          uM: { value: 1 },
          uTot: { value: 0 },
          uV: { value: new THREE.Vector3(9, 9, 0) },
          uLow: { value: 0 },
          uFil: { value: 0 },
          uTime: this.u.uTime,
        },
        vertexShader: `varying vec2 vP; void main(){ vP=position.xy*9.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec2 vP; uniform vec2 uOff; uniform vec3 uV; uniform float uM,uTot,uLow,uFil,uTime; ${NOISE} void main(){ float r=length(vP), m=length(vP-uOff), w=fwidth(r)+1e-4; float open=smoothstep(uM-w,uM+w,m)*(uV.z>0.?smoothstep(uV.z-w,uV.z+w,length(vP-uV.xy)):1.); float disc=smoothstep(1.+w,1.-w,r)*open; float mu=sqrt(max(1.-r*r,0.)); vec3 c=mix(vec3(1.,.95,.86),vec3(1.,.45,.14),uLow)*disc*(.35+.65*mu)*9.; float a=atan(vP.y,vP.x); float ray=.45+.75*fbm(vec3(cos(a)*2.2,sin(a)*2.2,1.+r*.12),4)+.35*pow(abs(cos(a)),3.); float cor=exp(-(r-1.)*1.15)*1.2+exp(-(r-1.)*5.)*2.2; c+=vec3(.88,.93,1.)*cor*ray*uTot*open*step(.96,r)*.55*smoothstep(9.,5.,r); c+=vec3(1.,.22,.24)*exp(-abs(r-1.02)*60.)*uTot*open*smoothstep(.35,.7,gnoise(vec3(a*4.,2.,2.)))*2.5; float gl=(1.-uTot)*(exp(-r*.55)*.26+.10/(1.+r*r)); c+=mix(vec3(1.,.92,.78),vec3(1.,.5,.2),uLow)*gl*smoothstep(9.,4.,r); if(uFil>.0){ float gr=.86+.22*gnoise(vec3(vP*26.,uTime*.05)); float sp=1.; for(int i=0;i<5;i++){ float f=float(i); vec2 q=vP-vec2(-.55+.27*f+.08*sin(f*7.),.26*sin(f*2.4+1.)); float w0=.018+.014*fract(f*.61); float d0=length(q*vec2(1.,1.3))+.006*gnoise(vec3(q*60.,f)); sp*=1.-.62*smoothstep(w0*2.,w0*1.6,d0)-.30*smoothstep(w0,w0*.75,d0); } vec3 k=vec3(1.,.60,.20)*disc*(.30+.70*mu)*gr*max(sp,.05)*1.15; c=mix(c,k,uFil*(1.-uTot)); } gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.sunQ.renderOrder = -12;
    s.add(this.sunQ);
    const ball = new THREE.SphereGeometry(1, 96, 64),
      lit = `varying vec2 vU; varying vec3 vN,vW; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      dark = new THREE.MeshBasicMaterial({ color: 0, ...flat, transparent: true });
    this.mask = new THREE.Mesh(ball, dark);
    this.mask.renderOrder = -18;
    s.add(this.mask);
    this.moonM = new THREE.Mesh(
      ball,
      new THREE.ShaderMaterial({
        ...flat,
        transparent: true,
        blending: THREE.AdditiveBlending,
        uniforms: {
          t: { value: null },
          uL: { value: V() },
          uC: { value: V() },
          uR: { value: 1 },
          uA: { value: V() },
          uK: { value: 1 },
        },
        vertexShader: lit,
        fragmentShader: `varying vec2 vU; varying vec3 vN,vW; uniform sampler2D t; uniform vec3 uL,uC,uA; uniform float uR,uK; void main(){ vec3 n=normalize(vN); float l=max(dot(n,uL),0.); vec3 m=texture2D(t,vU).rgb; vec3 v=(vW-uC)/uR; vec3 q=v-uA; q-=uL*dot(q,uL); float s=length(q); float um=smoothstep(2.55,2.72,s), pe=smoothstep(2.70,4.65,s); vec3 sh=um*vec3(.22+.78*pe)+(1.-um)*vec3(.17,.034,.012)*(.35+.65*smoothstep(0.,2.6,s)); gl_FragColor=vec4(m*(pow(l,.6)*1.9*sh+.012)*uK,1.); }`,
      }),
    );
    this.moonM.renderOrder = -9;
    s.add(this.moonM);
    this.moonM.frustumCulled = this.mask.frustumCulled = false;
    for (const id of ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', ...J4]) {
      const mesh = new THREE.Mesh(
          ball,
          new THREE.ShaderMaterial({
            ...flat,
            transparent: true,
            blending: THREE.AdditiveBlending,
            uniforms: { t: { value: null }, uL: { value: V() }, uV: { value: id === 'venus' ? 1 : 0 } },
            vertexShader: lit,
            fragmentShader: `varying vec2 vU; varying vec3 vN; uniform sampler2D t; uniform vec3 uL; uniform float uV; void main(){ float l=max(dot(normalize(vN),uL),0.); vec3 c=uV>.5?vec3(1.,.95,.82):texture2D(t,vU).rgb; gl_FragColor=vec4(c*pow(l,.7)*1.5,1.); }`,
          }),
        ),
        m = new THREE.Mesh(ball, dark);
      mesh.renderOrder = -10;
      m.renderOrder = -18;
      mesh.visible = m.visible = false;
      mesh.frustumCulled = m.frustumCulled = false;
      s.add(mesh, m);
      let ring: THREE.Mesh | undefined;
      if (id === 'saturn') {
        const g = new THREE.RingGeometry(1.24, 2.27, 160, 1);
        g.rotateX(-Math.PI / 2);
        ring = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            ...flat,
            transparent: true,
            side: THREE.DoubleSide,
            uniforms: { t: { value: null }, uD: { value: V() }, uL: { value: V() } },
            vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
            fragmentShader: `varying vec3 vL; uniform sampler2D t; uniform vec3 uD,uL; void main(){ float r=length(vL.xz); vec4 c=texture2D(t,vec2((r-1.24)/1.03,.5)); float b=dot(vL,uD), q=length(vL-uD*b); if(b>0.&&q<1.) discard; float e=dot(vL,uL); if(e<0.&&length(vL-uL*e)<1.) c.rgb*=.04; gl_FragColor=vec4(c.rgb*1.35,c.a); }`,
          }),
        );
        ring.renderOrder = -8;
        ring.frustumCulled = false;
        ring.visible = false;
        s.add(ring);
      }
      this.balls.set(id, { mesh, mask: m, ring });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
    g.setAttribute('c', new THREE.BufferAttribute(new Float32Array(48), 4));
    this.dots = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        ...flat,
        transparent: true,
        blending: THREE.AdditiveBlending,
        uniforms: { uPx: { value: 1 } },
        vertexShader: `attribute vec4 c; varying vec4 vC; uniform float uPx; void main(){ vC=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=c.a*uPx; }`,
        fragmentShader: `varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC.rgb*(exp(-r*r*14.)*2.4+exp(-r*4.)*.35)*step(r,1.),1.); }`,
      }),
    );
    this.dots.renderOrder = -11;
    this.dots.frustumCulled = false;
    s.add(this.dots);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(8 * 18), 3));
    sg.setAttribute('k', new THREE.BufferAttribute(new Float32Array(8 * 6), 1));
    this.streaks = new THREE.Mesh(
      sg,
      new THREE.ShaderMaterial({
        ...flat,
        transparent: true,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float k; varying float vK; void main(){ vK=k; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying float vK; void main(){ gl_FragColor=vec4(mix(vec3(.3,.9,.6),vec3(1.,.97,.9),vK)*vK*vK*2.2,1.); }`,
      }),
    );
    this.streaks.renderOrder = -10;
    this.streaks.frustumCulled = false;
    s.add(this.streaks);
    const G = galacticFrame();
    for (const d of DEEP)
      if (d.ly) {
        const c = Math.cos(d.b * RAD);
        this.deepDir.set(
          d.id,
          new THREE.Vector3(
            c * Math.cos(d.l * RAD),
            Math.sin(d.b * RAD),
            -c * Math.sin(d.l * RAD),
          ).applyMatrix4(G),
        );
      }
  }
  /** Loads names, figures and pictures the first time. */
  async start() {
    if (this.started) return;
    this.started = true;
    const load = (n: string) => {
      const t = this.tex.load(`./textures/${n}`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    };
    (this.moonM.material as THREE.ShaderMaterial).uniforms.t.value = load('moon.jpg');
    for (const [id, b] of this.balls)
      if (id !== 'venus' && id !== 'titan')
        (b.mesh.material as THREE.ShaderMaterial).uniforms.t.value = load(`${id}.jpg`);
    (this.balls.get('titan')!.mesh.material as THREE.ShaderMaterial).uniforms.uV.value = 1;
    (this.balls.get('saturn')!.ring!.material as THREE.ShaderMaterial).uniforms.t.value =
      load('saturn_ring.png');
    const d = (await (await fetch('./data/sky.json')).json()) as {
      con: [string, string, number, number, number[][]][];
      stars: [string, number, number, number, number, string, string, number][];
    };
    this.stars = d.stars.map(([name, ra, de, mag, ly, type, con, lum]) => ({
      name,
      dir: fromEquatorial(ra, de),
      mag,
      ly,
      type,
      con,
      lum,
    }));
    {
      const B = this.stars.filter((q) => q.mag < 4.7),
        n = B.length,
        p = new Float32Array(n * 3),
        c = new Float32Array(n * 4),
        T: Record<string, [number, number, number]> = {
          O: [0.62, 0.74, 1],
          B: [0.68, 0.79, 1],
          A: [0.82, 0.89, 1],
          F: [1, 0.97, 0.92],
          G: [1, 0.92, 0.76],
          K: [1, 0.78, 0.52],
          M: [1, 0.58, 0.36],
        };
      B.forEach((q, i) => {
        p.set([q.dir.x, q.dir.y, q.dir.z], i * 3);
        const t = T[q.type[0]] ?? [1, 1, 1],
          f = 10 ** (-0.18 * (q.mag - 1));
        c.set([t[0] * f, t[1] * f, t[2] * f, Math.min(40, 8 + 13 * f)], i * 4);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('c', new THREE.BufferAttribute(c, 4));
      this.brightM = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        transparent: true,
        blending: THREE.AdditiveBlending,
        uniforms: { uPx: { value: 1 }, uK: { value: 1 }, uT: this.u.uTime, uTw: { value: 1 } },
        vertexShader: `attribute vec4 c; varying vec3 vC; uniform float uPx,uK,uT,uTw; void main(){ float s=dot(position,vec3(91.7,41.3,67.1)); float tw=1.+uTw*.22*sin(uT*(5.+fract(s)*5.)+s*40.)*sin(uT*3.1+s*9.); vC=c.rgb*uK*tw; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=c.a*uPx; }`,
        fragmentShader: `varying vec3 vC; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float sp=exp(-abs(q.x)*46.)*exp(-abs(q.y)*9.)+exp(-abs(q.y)*46.)*exp(-abs(q.x)*9.); gl_FragColor=vec4((vC*(exp(-r*r*26.)*2.6+exp(-r*5.)*.30+sp*.16)+vec3(1.)*exp(-r*r*70.)*1.2*dot(vC,vec3(.33)))*smoothstep(1.,.7,r),1.); }`,
      });
      const pts = new THREE.Points(g, this.brightM);
      pts.frustumCulled = false;
      pts.renderOrder = -18.5;
      this.scene.add(pts);
    }
    // The figures: ribbons of light that thin out towards the stars, brightest where you look
    const A: number[] = [],
      B: number[] = [],
      C: number[] = [],
      N: number[] = [],
      dots: number[] = [],
      dotC: number[] = [],
      dotN: number[] = [],
      a = V(),
      b = V();
    this.cons = d.con.map(([name, en, ra, de, ls], i) => {
      const from = N.length / 3,
        dir = fromEquatorial(ra, de),
        segs: number[] = [];
      let sum = 0;
      const met = new Set<string>(),
        spot = (x: number, y: number) => {
          const k = `${x},${y}`;
          if (met.has(k)) return;
          met.add(k);
          fromEquatorial(x / 50, y / 50, a);
          dots.push(a.x, a.y, a.z);
          dotC.push(dir.x, dir.y, dir.z);
          dotN.push(i);
        };
      for (const l of ls)
        for (let k = 0; k + 3 < l.length; k += 2) {
          fromEquatorial(l[k] / 50, l[k + 1] / 50, a);
          fromEquatorial(l[k + 2] / 50, l[k + 3] / 50, b);
          const w = a.distanceTo(b);
          A.push(a.x, a.y, a.z);
          B.push(b.x, b.y, b.z);
          C.push(dir.x, dir.y, dir.z);
          segs.push(sum, sum + w);
          sum += w;
          spot(l[k], l[k + 1]);
          spot(l[k + 2], l[k + 3]);
        }
      for (let k = 0; k < segs.length; k += 2) N.push(i, segs[k] / sum, segs[k + 1] / sum);
      return { name, en, dir, from, to: N.length / 3 };
    });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = N.length / 3;
    for (const [n, l] of [
      ['a', A],
      ['b', B],
      ['c', C],
      ['n', N],
    ] as const)
      g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(l), 3));
    const flat = { depthTest: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending },
      U = {
        uK: { value: 0 },
        uOn: { value: -1 },
        uGrow: { value: 1 },
        uT: this.u.uTime,
        uF: { value: V() },
        uR: { value: frameSize },
        uPx: { value: 1 },
        uWide: { value: 1 },
      };
    this.lineU = U;
    // How much a figure stands out: all of it when chosen, else by how near it is to the middle of the view
    const FOCUS = `uniform vec3 uF; uniform float uOn; float shine(vec3 c,float n){ return abs(n-uOn)<.5?2.:mix(.42,1.,smoothstep(.78,.985,dot(c,uF))); }`;
    const lines = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        ...flat,
        side: THREE.DoubleSide,
        uniforms: U,
        vertexShader: `attribute vec3 a,b,c,n; uniform vec2 uR; uniform float uPx,uWide; varying float vX,vL,vT,vS,vP,vH; ${FOCUS}
      void main(){ vec4 A=projectionMatrix*modelViewMatrix*vec4(a,1.), B=projectionMatrix*modelViewMatrix*vec4(b,1.); if(A.w<.05||B.w<.05){ gl_Position=vec4(2.,2.,2.,1.); return; } vec2 p=A.xy/A.w*uR*.5, q=B.xy/B.w*uR*.5; float L=max(length(q-p),1e-3); vec2 t=(q-p)/L, m=vec2(-t.y,t.x); vS=shine(c,n.x); vH=(vS>1.5?13.:8.)*uPx*uWide; vec2 o=mix(p,q,position.x)+m*position.y*vH; vX=position.y*vH; vL=L; vT=position.x; vP=mix(n.y,n.z,position.x); gl_Position=vec4(o/(uR*.5),0.,1.); }`,
        fragmentShader: `varying float vX,vL,vT,vS,vP,vH; uniform float uK,uT,uPx,uGrow; void main(){ float d=abs(vX)/uPx, e=min(vT,1.-vT)*vL/uPx, on=step(1.5,vS); float gap=smoothstep(4.,13.,e), mid=.55+.45*smoothstep(0.,.5,min(vT,1.-vT)); float core=smoothstep(1.25,.25,d)*mid, glow=exp(-d*d/mix(9.,26.,on))*mix(.16,.17,on);
        vec3 c=mix(vec3(.36,.52,.95),vec3(1.,.72,.42),on); vec3 o=c*glow+mix(c,vec3(1.,.97,.92),.45)*core*mix(.55,.62,on); float run=fract(uT*.16); o+=on*vec3(1.,.93,.80)*exp(-pow((vP-run)*22.,2.))*(core*1.3+glow*2.); float drawn=mix(1.,smoothstep(vP-.015,vP+.015,uGrow*1.03),on); gl_FragColor=vec4(o*gap*uK*min(vS,1.35)*drawn*smoothstep(vH/uPx,vH/uPx*.55,d),1.); }`,
      }),
    );
    lines.renderOrder = -17;
    lines.frustumCulled = false;
    this.scene.add(lines);
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(dots, 3));
    dg.setAttribute('c', new THREE.Float32BufferAttribute(dotC, 3));
    dg.setAttribute('n', new THREE.Float32BufferAttribute(dotN, 1));
    const rings = new THREE.Points(
      dg,
      new THREE.ShaderMaterial({
        ...flat,
        uniforms: U,
        vertexShader: `attribute vec3 c; attribute float n; uniform float uPx,uWide; varying float vS,vZ; ${FOCUS} void main(){ vS=shine(c,n); vZ=(vS>1.5?26.:17.)*uWide; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=vZ*uPx; }`,
        fragmentShader: `varying float vS,vZ; uniform float uK,uGrow; void main(){ float r=length(gl_PointCoord-.5)*vZ, on=step(1.5,vS), R=mix(5.2,7.2,on); vec3 c=mix(vec3(.46,.62,1.),vec3(1.,.76,.48),on); float ring=smoothstep(1.1,.2,abs(r-R))*on, halo=exp(-r*r/(R*R)*.9); gl_FragColor=vec4((c*(ring*.6+halo*mix(.42,.22,on))+vec3(.93,.96,1.)*exp(-r*r/3.2)*.95)*uK*min(vS,1.35)*mix(1.,uGrow,on)*smoothstep(vZ*.5,vZ*.4,r),1.); }`,
      }),
    );
    rings.renderOrder = -16.9;
    rings.frustumCulled = false;
    this.scene.add(rings);
  }
  deepAt(id: string) {
    return this.deepDir.get(id);
  }
  /** Direction of anything that can be looked at. */
  dirOf(t: Target, o = this.obs): THREE.Vector3 | null {
    if (t.kind === 'planet' || t.kind === 'moon' || t.kind === 'sun') return o.see(t.id).dir;
    if (t.kind === 'star') return this.stars.find((s) => s.name === t.id)?.dir ?? null;
    if (t.kind === 'deep') return this.deepDir.get(t.id) ?? null;
    if (t.kind === 'tele') return teleDir(t.id);
    if (t.kind === 'con') return this.cons.find((c) => c.name === t.id)?.dir ?? null;
    if (t.kind === 'jmoon') return this.moonOf(t.id, o).dir;
    const s = SHOWERS.find((q) => q[0] === t.id);
    return s ? fromEquatorial(s[3], s[4]) : null;
  }
  private moonOf(id: string, o = this.obs) {
    const m = MOONS.find((q) => q.id === id)!,
      p = PLANETS.find((q) => q.id === m.parent)!,
      see = o.see(p.id),
      el = m.el!,
      t = daysSinceJ2000(o.ms) - see.km / 299792.458 / 86400,
      M = ((((el.M / 360 + (t - el.ep) / Math.abs(m.days)) % 1) + 1) % 1) * 2 * Math.PI;
    let E = M;
    for (let k = 0; k < 5; k++) E = M + el.e * Math.sin(E);
    const v = turn(Math.cos(E) - el.e, Math.sqrt(1 - el.e * el.e) * Math.sin(E), el.i, el.node, el.peri, V());
    if (el.frame === 'q') v.applyMatrix4(equatorFrame(p.pole, new THREE.Matrix4()));
    const w = see.dir.clone().multiplyScalar(see.km).addScaledVector(v, m.a),
      km = w.length();
    return { dir: w.divideScalar(km), km, sun: see.sun };
  }
  look(t: Target | null, fov?: number) {
    this.track = t;
    this.picked = t?.kind === 'con' ? (this.cons.find((c) => c.name === t.id) ?? null) : null;
    if (fov) this.g.fov = fov;
  }
  /** A fitting zoom: planets fill the view, clusters and figures keep their surroundings. */
  zoomFor(t: Target) {
    if (t.kind === 'planet') {
      const s = this.obs.see(t.id),
        r = PLANETS.find((p) => p.id === t.id)!.km;
      return clamp((r / s.km / RAD) * (t.id === 'saturn' ? 9 : t.id === 'jupiter' ? 16 : 6), 0.004, 3);
    }
    if (t.kind === 'moon' || t.kind === 'sun') return 1.5;
    if (t.kind === 'con') return 45;
    if (t.kind === 'shower') return 80;
    return 14;
  }
  get forward() {
    return this.fwd;
  }
  drag(dx: number, dy: number) {
    this.track = null;
    if (this.tele.on) {
      this.tele.hold = null;
      if (this.tele.scope.flip && this.tele.flip) {
        dx = -dx;
        dy = -dy;
      }
    }
    const k = this.camera.fov / innerHeight;
    this.g.az -= (dx * k) / Math.max(0.2, Math.cos(this.g.alt * RAD));
    this.g.alt = clamp(this.g.alt + dy * k, -12, 89.5);
  }
  wheel(d: number) {
    if (this.tele.on) {
      this.onZoom(d);
      return;
    }
    this.g.fov = clamp(this.g.fov * Math.exp(d * 0.0013), 0.004, 100);
  }
  /** Place on the screen, or null when it is behind or under the ground. */
  spot(d: THREE.Vector3, under = false) {
    if (!under && this.ground && d.dot(this.obs.up) < -0.004) return null;
    const v = d.clone().project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02 || d.dot(this.fwd) <= 0) return null;
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
  }
  onZoom: (d: number) => void = () => {};
  private fwd = V();
  /** Turns the view at once. */
  face(alt: number, az: number, fov: number) {
    this.track = null;
    this.alt = this.g.alt = alt;
    this.az = this.g.az = az;
    this.g.fov = fov;
  }
  /** Half the width of a body on the screen, in pixels. */
  sizeOf(t: Target) {
    const km = t.id === 'sun' ? 695700 : t.id === 'moon' ? 1737.4 : PLANETS.find((p) => p.id === t.id)?.km;
    return km && t.kind !== 'jmoon'
      ? (km / this.obs.see(t.id).km / (this.camera.fov * RAD)) * innerHeight
      : 0;
  }
  get scope() {
    return this.camera.fov;
  }
  update(dt: number, time: number) {
    this.ms += dt * 1000 * this.rate;
    const o = this.obs.at(this.ms),
      g = this.g,
      u = this.u,
      has = (...c: string[]) => (c.some((x) => this.keys.has(x)) ? 1 : 0),
      mx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x,
      my = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - this.stick.y;
    if (mx || my) {
      this.track = null;
      g.az += mx * dt * this.fov * 0.8;
      g.alt = clamp(g.alt + my * dt * this.fov * 0.8, -12, 89.5);
    }
    const T = this.tele;
    if (T.on) {
      g.fov = Math.min(100, T.wide / 0.94);
      if (mx || my) T.hold = null;
      if (!T.motor) T.hold = null;
      else if (!this.track) {
        T.hold ??= this.fwd.clone();
        if (Math.abs(this.az - g.az) + Math.abs(this.alt - g.alt) > this.fov * 0.004) T.hold = null;
        else {
          const w = o.where(T.hold),
            a = Math.asin(clamp(T.hold.dot(o.up), -1, 1)) / RAD;
          g.az = this.az = w.az;
          g.alt = this.alt = a;
        }
      }
    }
    const ease = 1 - Math.exp(-dt * 7);
    if (this.track) {
      const d = this.dirOf(this.track);
      if (d) {
        const w = o.where(d),
          a = Math.asin(clamp(d.dot(o.up), -1, 1)) / RAD;
        g.alt = clamp(a, -89, 89.6);
        g.az = w.az;
      }
    }
    const turn = ((((g.az - this.az + 540) % 360) + 360) % 360) - 180,
      far = Math.hypot(turn * Math.cos(this.alt * RAD), g.alt - this.alt),
      glue = this.track && far < 0.3 ? 1 : 1 - Math.exp(-dt * (this.track ? 3.2 : 9));
    this.az = (this.az + turn * glue + 360) % 360;
    this.alt += (g.alt - this.alt) * glue;
    {
      const near = this.track ? clamp(1 - far / Math.max(6, this.fov), 0.05, 1) : 1;
      const want = Math.log(g.fov),
        is = Math.log(this.fov);
      this.fov = Math.exp(is + (want - is) * (want < is ? ease * 0.45 * near : ease * 0.6));
    }
    const c = this.camera;
    c.fov = clamp(this.fov, 0.004, 100);
    this.fwd.copy(o.dir(this.alt, this.az));
    c.up.copy(
      this.alt > 80
        ? o
            .dir(this.alt + 5, this.az, V())
            .sub(this.fwd)
            .normalize()
        : o.up,
    );
    c.position.set(0, 0, 0);
    c.lookAt(this.fwd);
    if (T.on && T.flip && T.scope.flip) c.rotateZ(Math.PI);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    // Light of the sky
    const sun = o.see('sun'),
      moon = o.see('moon'),
      sr = 695700 / sun.km,
      mr = 1737.4 / moon.km,
      sep = sun.dir.angleTo(moon.dir),
      h = sun.dir.dot(o.up),
      d = clamp((sr + mr - sep) / (2 * sr), 0, 1),
      cov =
        sep < mr - sr
          ? 1
          : sep > sr + mr
            ? 0
            : clamp(d < 0.5 ? 1.4 * d * d + 0.55 * d * d : 1 - 1.55 * (1 - d) ** 1.4, 0, mr < sr ? 0.93 : 1);
    this.eclipsed = h > -0.01 ? cov : 0;
    const tot = smooth(cov, 0.985, 1) * (sep < mr - sr + sr * 0.02 ? 1 : 0);
    u.uUp.value.copy(o.up);
    u.uN.value.copy(o.north);
    u.uE.value.copy(o.east);
    u.uSun.value.copy(sun.dir);
    u.uDim.value = Math.max(1 - cov, 0.0) ** 0.8 * 0.985 + 0.015;
    u.uCity.value = this.city;
    u.uMoon.value.copy(moon.dir);
    const lit = (1 - moon.dir.dot(sun.dir)) / 2;
    u.uMoonL.value =
      moon.dir.dot(o.up) > 0 ? lit ** 2 * (1 - 0.97 * this.shade) * smooth(moon.dir.dot(o.up), 0, 0.25) : 0;
    u.uTime.value = time;
    this.day = smooth(h, -0.22, -0.02) * (1 - tot * 0.86);
    const zoomed = smooth(Math.log(this.fov), Math.log(30), Math.log(4));
    this.sky.uniforms.uGain.value =
      (1 - this.day) *
      lerp(2.6, 0.7, Math.sqrt(this.city)) *
      (1 - 0.35 * u.uMoonL.value) *
      lerp(1, 0.8, zoomed);
    this.sky.uniforms.uPx.value = this.px * 1.25;
    this.sky.uniforms.uTime.value = time;
    this.sky.uniforms.uTwinkle.value = this.fov > 3 ? 0.8 : 0;
    this.land.visible = this.ground;
    if (this.brightM) {
      const bu = this.brightM.uniforms;
      bu.uPx.value = this.px * (this.tele.on && this.tele.scope.id !== 'eye' ? 1.9 : 1);
      bu.uK.value = (1 - this.day) * lerp(1.15, 0.8, this.city) * (1 - 0.15 * u.uMoonL.value);
      bu.uTw.value = this.fov > 3 ? 1 : 0.2;
    }
    if (this.lineU) {
      const q = this.lineU;
      if (this.grew !== this.picked) {
        this.grew = this.picked;
        this.grow = 0;
      }
      this.grow = Math.min(1, this.grow + dt / 1.5);
      q.uGrow.value = this.grow * this.grow * (3 - 2 * this.grow);
      q.uK.value =
        (this.lines ? 1 : 0) * (1 - this.day) * smooth(this.fov, 3, 16) +
        (this.picked && !this.lines ? 1 - this.day : 0);
      q.uOn.value = this.picked ? this.cons.indexOf(this.picked) : -1;
      q.uF.value.copy(this.fwd);
      q.uPx.value = this.px;
      q.uWide.value = clamp(60 / this.fov, 0.85, 1.35);
    }
    // Sun, with the Moon in front of it
    {
      const m = this.sunQ,
        su = (m.material as THREE.ShaderMaterial).uniforms,
        r = V().crossVectors(sun.dir, o.up).normalize(),
        up = V().crossVectors(r, sun.dir),
        q = moon.dir.clone().sub(sun.dir.clone().multiplyScalar(moon.dir.dot(sun.dir)));
      m.position.copy(sun.dir);
      m.matrixAutoUpdate = true;
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, up, sun.dir.clone().negate()));
      m.scale.setScalar(sr * 9);
      su.uOff.value.set(q.dot(r) / sr, q.dot(up) / sr);
      if (moon.dir.dot(sun.dir) < 0) su.uOff.value.set(99, 99);
      su.uM.value = mr / sr;
      {
        const f =
          (1 - smooth(this.fov, 1.6, 2.6)) * smooth(this.fwd.dot(sun.dir), 0.9994, 0.9998) * (1 - tot);
        su.uFil.value = f;
        u.uFl.value = f;
      }
      {
        const e = o.see('venus'),
          f = e.dir.clone().addScaledVector(sun.dir, -e.dir.dot(sun.dir));
        su.uV.value.set(
          f.dot(r) / sr,
          f.dot(up) / sr,
          e.km < sun.km && e.dir.dot(sun.dir) > 0.9999 ? 6051.8 / e.km / sr : 0,
        );
      }
      su.uTot.value = tot;
      su.uLow.value = 1 - smooth(h, 0.02, 0.3);
    }
    // Moon: its near side always looks at us; the shadow of the Earth lies on the far side from the Sun
    {
      const m = this.moonM,
        mu = (m.material as THREE.ShaderMaterial).uniforms,
        x = moon.dir.clone().negate(),
        y = new THREE.Vector3(0, 1, 0).addScaledVector(x, -x.y).normalize(),
        z = V().crossVectors(x, y);
      m.position.copy(moon.dir);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      m.scale.setScalar(mr);
      this.mask.position.copy(moon.dir);
      this.mask.scale.setScalar(mr);
      const L = sun.sun.clone().sub(moon.sun).normalize();
      mu.uL.value.copy(L);
      mu.uC.value.copy(moon.dir);
      mu.uR.value = mr;
      const geo = moonFromEarth(this.ms, V());
      mu.uA.value.copy(geo).multiplyScalar(-1 / 1737.4);
      mu.uK.value = lerp(1.35, 0.8, this.day) * (moon.dir.dot(sun.dir) > 0.9999 ? 0.05 : 1);
      const e = geo.clone().addScaledVector(L, -geo.dot(L)).length();
      this.shade = geo.dot(L) < 0 ? clamp((4650 + 1737 - e) / 3474, 0, 1) : 0;
    }
    // Planets: points of light that open into discs
    const pos = this.dots.geometry.attributes.position as THREE.BufferAttribute,
      col = this.dots.geometry.attributes.c as THREE.BufferAttribute,
      pxOf = (r: number) => (r / (c.fov * RAD)) * innerHeight;
    let k = 0;
    const TINT: Record<string, [number, number, number]> = {
      mercury: [1, 0.9, 0.8],
      venus: [1, 0.97, 0.88],
      mars: [1, 0.56, 0.32],
      jupiter: [1, 0.93, 0.8],
      saturn: [1, 0.88, 0.64],
      uranus: [0.6, 0.92, 1],
      neptune: [0.45, 0.6, 1],
    };
    for (const [id, b] of this.balls) {
      const jm = J4.includes(id),
        s = jm ? this.moonOf(id) : o.see(id),
        km = jm ? MOONS.find((q) => q.id === id)!.km : PLANETS.find((q) => q.id === id)!.km,
        r = km / s.km,
        size = pxOf(r),
        on = size > 1.1;
      b.mesh.visible = b.mask.visible = on;
      if (b.ring) b.ring.visible = on;
      if (on) {
        const mu = (b.mesh.material as THREE.ShaderMaterial).uniforms,
          p = PLANETS.find((q) => q.id === id);
        mu.uL.value.copy(s.sun).negate().normalize();
        b.mesh.position.copy(s.dir);
        b.mesh.scale.setScalar(r);
        if (p)
          b.mesh.quaternion.setFromRotationMatrix(
            bodyRotation(p.pole, p.w, this.ms - s.km / 299.792458, new THREE.Matrix4()),
          );
        b.mask.position.copy(s.dir);
        b.mask.scale.setScalar(r);
        if (b.ring) {
          b.ring.position.copy(s.dir);
          b.ring.scale.setScalar(r);
          b.ring.quaternion.copy(b.mesh.quaternion);
          const inv = b.mesh.quaternion.clone().invert(),
            ru = (b.ring.material as THREE.ShaderMaterial).uniforms;
          ru.uD.value.copy(s.dir).applyQuaternion(inv);
          ru.uL.value.copy(s.sun).negate().normalize().applyQuaternion(inv);
        }
      }
      const mag = jm ? (id === 'titan' ? 8.4 : 5.3) : magnitude(id, s, o.earth),
        f = jm
          ? smooth(Math.log(this.fov), Math.log(6), Math.log(1.2)) * (on ? 0 : 0.8)
          : (1 - smooth(size, 1, 6)) * (1 - this.day * (id === 'venus' ? 0.93 : 1)),
        flux = clamp(10 ** (-0.16 * (mag - 1)), 0.12, 2.6),
        t = TINT[id] ?? [1, 0.95, 0.85];
      pos.setXYZ(k, s.dir.x, s.dir.y, s.dir.z);
      col.setXYZW(k, t[0] * f * flux, t[1] * f * flux, t[2] * f * flux, clamp(7 + flux * 7, 6, 26));
      k++;
    }
    pos.needsUpdate = col.needsUpdate = true;
    (this.dots.material as THREE.ShaderMaterial).uniforms.uPx.value = this.px;
    this.meteors(dt);
    T.update(dt, this.px);
  }
  private meteors(dt: number) {
    const D = new Date(this.ms),
      y = D.getUTCFullYear();
    this.shower = null;
    let rate = 6,
      rad: THREE.Vector3 | null = null;
    for (const s of SHOWERS) {
      const off = Math.abs(this.ms - Date.UTC(y, s[1] - 1, s[2], 12)) / 864e5;
      if (off < 3) {
        rate += s[5] * Math.exp(-off * off * 0.7);
        rad = fromEquatorial(s[3], s[4]);
        this.shower = { name: s[0], rate: s[5], dir: rad };
      }
    }
    const o = this.obs,
      h = rad ? Math.max(0, rad.dot(o.up)) : 0;
    rate = 6 + (rate - 6) * h;
    if (
      this.day < 0.3 &&
      this.fov > 20 &&
      this.rate <= 60 &&
      Math.random() < (rate / 3600) * dt * 9 &&
      this.falls.length < 7
    ) {
      const a = o.dir(20 + Math.random() * 55, this.az + (Math.random() - 0.5) * 90),
        way =
          rad && Math.random() < 0.85
            ? a.clone().sub(rad)
            : new THREE.Vector3(Math.random() - 0.5, -0.4, Math.random() - 0.5),
        b = a
          .clone()
          .addScaledVector(way.addScaledVector(a, -way.dot(a)).normalize(), 0.12 + Math.random() * 0.28);
      this.falls.push({ t: 0, len: 0.35 + Math.random() * 0.5, a, b, k: 0.4 + Math.random() ** 3 * 1.6 });
    }
    const p = this.streaks.geometry.attributes.position as THREE.BufferAttribute,
      q = this.streaks.geometry.attributes.k as THREE.BufferAttribute;
    for (let i = 0; i < 48; i++) q.setX(i, 0);
    this.falls = this.falls.filter((f) => (f.t += dt / f.len) < 1.25);
    this.falls.forEach((f, i) => {
      const head = f.a.clone().lerp(f.b, Math.min(1, f.t)),
        tail = f.a.clone().lerp(f.b, clamp(f.t - 0.45, 0, 1)),
        w = V()
          .crossVectors(head, tail)
          .normalize()
          .multiplyScalar(0.0011 + 0.0008 * f.k),
        k = f.k * Math.sin(Math.min(1, f.t / 1.25) * Math.PI);
      const v = [
        head.clone().add(w),
        head.clone().sub(w),
        tail,
        head.clone().add(w),
        head.clone().sub(w),
        head.clone().multiplyScalar(1.0005),
      ];
      v.forEach((e, j) => {
        p.setXYZ(i * 6 + j, e.x, e.y, e.z);
        q.setX(i * 6 + j, j === 2 ? 0 : k);
      });
    });
    p.needsUpdate = q.needsUpdate = true;
    this.streaks.visible = this.falls.length > 0;
  }
}
