import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { Sky } from '../lib/sky';
import { noiseVolume } from '../lib/noisevolume';
import { FAST_NOISE as NOISE } from '../lib/glsl';
import { fromEquatorial } from '../lib/astro';
import { SYSTEMS, heat, systemById, type Exo, type SystemDef } from '../data/systems';

const KIND: Record<string, number> = {
  rock: 0,
  dead: 1,
  lava: 2,
  ocean: 3,
  eye: 4,
  ice: 5,
  gas: 6,
  neptune: 7,
  cloud: 8,
  hot: 9,
  puff: 10,
  iron: 11,
  mirror: 12,
  steam: 13,
  sand: 14,
  metal: 15,
  sulfur: 16,
  ember: 17,
  dive: 18,
};
/** How far the air shows above the edge, and how strongly: 0 for bare worlds. */
const AIR: Record<string, [number, number]> = {
  rock: [0.03, 0.25],
  dead: [0, 0],
  lava: [0.04, 0.45],
  ocean: [0.045, 1],
  eye: [0.045, 0.9],
  ice: [0.03, 0.35],
  gas: [0.03, 0.55],
  neptune: [0.05, 0.9],
  cloud: [0.055, 0.9],
  hot: [0.07, 0.9],
  puff: [0.2, 1],
  iron: [0.1, 1.1],
  mirror: [0.04, 0.8],
  steam: [0.1, 0.9],
  sand: [0.1, 0.9],
  metal: [0, 0],
  sulfur: [0.05, 0.6],
  ember: [0.05, 0.9],
  dive: [0.05, 0.8],
};
const NZ: { value: THREE.Texture | null } = { value: null };
const lin = (c: string) => {
  const q = new THREE.Color(c);
  return new THREE.Vector3(q.r, q.g, q.b);
};
const ease = (k: number) => k * k * (3 - 2 * k);
export interface Item {
  id: string;
  name: string;
  def?: Exo;
  sun?: number;
  group: THREE.Group;
  r: number;
  orbit: number;
  speed: number;
  phase: number;
  mat: THREE.ShaderMaterial;
  spin: number;
  e?: number;
  lap?: number;
  pulse?: number;
}

const PV = `varying vec3 vN,vP,vW; void main(){ vN=normalize(mat3(modelMatrix)*normal); vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const PF = /* glsl */ `varying vec3 vN,vP,vW; uniform vec3 uA,uB,uC,uL,uL2,uLC,uLC2; uniform float uK,uSeed,uTime,uNight,uWarm; ${NOISE}
float ff(vec3 p){ return clamp(fbm(p,6)*1.15+.5,0.,1.); }
void main(){ vec3 n=normalize(vN), p=normalize(vP), V=normalize(cameraPosition-vW), L=normalize(uL-vW), L2=normalize(uL2-vW); vec3 s=p*2.1+uSeed*7.3; float ndl=dot(n,L), noon=dot(normalize(vP),vec3(0.,0.,1.)); vec3 c=uA, glow=vec3(0.); float spec=0., airK=0.; vec3 airC=vec3(.4,.6,1.); vec3 bump=vec3(0.);
  if(uK<1.5){ float a=ff(s*1.3+fbm(s*2.6,4)*.5), b=ff(s*6.), k=ff(s*15.); c=mix(uC,uA,smoothstep(.28,.52,a)); c=mix(c,uB,smoothstep(.48,.72,a*.7+b*.3)); c*=.72+.56*k;
    vec3 cr=vec3(0.); for(int i=0;i<4;i++){ float sc=3.5*pow(1.9,float(i)); vec3 q=p*sc+uSeed*3., ip=floor(q); float md=9.; vec3 mr=vec3(0.); for(int j=0;j<8;j++){ vec3 o=vec3(j&1,(j>>1)&1,(j>>2)&1); vec3 h=fract(sin(vec3(dot(ip+o,vec3(127.1,311.7,74.7)),dot(ip+o,vec3(269.5,183.3,246.1)),dot(ip+o,vec3(113.5,271.9,124.6))))*43758.5); vec3 r=q-(ip+o)-(h-.5)*.6; float d=length(r)/(.16+.30*h.x*h.y); if(d<md){ md=d; mr=r; } } float w=(1.-smoothstep(.75,1.05,md)); bump+=normalize(mr+1e-4)*w*smoothstep(.2,.95,md)*.55*(uK>.5?1.:.6); c*=1.+.28*smoothstep(.85,1.,md)*(1.-smoothstep(1.,1.25,md))-.16*w; } if(uK<.5) airK=.22; airC=vec3(.8,.55,.4); }
  else if(uK<2.5){ float a=ff(s*2.4+fbm(s*3.,5)*.7), cr=1.-abs(fbm(s*3.4+fbm(s*2.,4),5))*2.; float day=smoothstep(-.45,.65,noon); float m=smoothstep(.60-.42*day,.80-.36*day,a), vein=smoothstep(.80,1.,cr); c=mix(uA,uB,a)*(1.-m*.8); vec3 hotc=mix(vec3(1.,.13,.015),vec3(1.,.62,.16),smoothstep(.2,1.,m*(.55+.7*ff(s*9.+uTime*.02)))); glow=hotc*(m*.62*(.35+.65*day)+vein*(.35+.6*day)); airK=.55; airC=vec3(1.,.42,.12); }
  else if(uK<4.5){ float a=ff(s*1.05+fbm(s*1.8,5)*.55), land=smoothstep(.515,.535,a); vec3 lc=mix(uA*.75,uA*1.35,ff(s*7.)); vec3 sea=uB*(.55+.35*ff(s*3.)); float ice; if(uK>3.5){ float e=noon+.13*fbm(s*3.,5); ice=1.-smoothstep(.42,.52,e); float cr=smoothstep(.0,.05,abs(fbm(s*5.,5))); ice*=mix(cr,1.,smoothstep(.45,.2,e)); } else ice=smoothstep(.74,.84,abs(p.y)+.12*fbm(s*3.,4)); c=mix(sea,lc,land); c=mix(c,uC*(.82+.2*ff(s*6.)),ice); spec=(1.-land)*(1.-ice); float cl=ff(s*1.7+vec3(uTime*.006,0.,0.)+fbm(s*3.4+uTime*.004,5)*.55); cl=smoothstep(.50,.74,cl)*(uK>3.5?smoothstep(-.35,.5,noon)*.85+.15:1.); c=mix(c,vec3(.93,.95,.97),cl*.88); spec*=1.-cl; airK=1.; }
  else if(uK<5.5){ float a=ff(s*1.6+fbm(s*2.6,5)*.4), l=1.-smoothstep(0.,.045,abs(fbm(s*2.6+1.7,5))), l2=1.-smoothstep(0.,.03,abs(fbm(s*5.2+4.7,4))); c=mix(uA,uB,smoothstep(.3,.62,a)); c=mix(c,uC,max(l*.6,l2*.4)); c*=.85+.3*ff(s*14.); airK=.35; spec=.12; }
  else if(uK<8.5){ float y=p.y, w=fbm(vec3(p.x*1.6,y*3.,p.z*1.6)+uSeed+vec3(uTime*.004,0.,0.),5), k=uK>7.5?0.:uK>6.5?.35:1.; float t=y*(uK>6.5?5.:11.)+w*(.55+.5*k); float b=.5+.5*sin(t+1.3*sin(t*.53+uSeed*4.)); c=mix(uA,uB,b*(.45+.55*k)); c=mix(c,uC,smoothstep(.62,.95,.5+.5*sin(t*1.7+2.1))*.55*k); float tw=fbm(vec3(p.x*5.,y*22.,p.z*5.)+w*2.4+uSeed*3.,5); c*=1.+tw*.32*k; if(k>.9){ vec3 sp=normalize(vec3(.55,-.36,.76)); vec3 q=p-sp; float d=length(vec2(length(q.xz)*.6,q.y*1.7)); c=mix(c,uC*1.15,(1.-smoothstep(.12,.19,d+w*.03))*.75); } if(uK>7.5){ float cl=ff(s*1.4+w*.9+vec3(uTime*.005,0.,0.)); c=mix(uA*.9,uB,smoothstep(.34,.66,cl)*.9); } airK=.7; airC=mix(vec3(1.),uB*1.3,.7); }
  else if(uK>9.5&&uK<10.5){ float w=fbm(vec3(p.x*1.1,p.y*2.6,p.z*1.1)+uSeed+vec3(uTime*.003,0.,0.),5); float b=.5+.5*sin(p.y*6.+w*2.2+uSeed); c=mix(uA,uB,.35+.45*b+.25*w); c=mix(c,uB*1.08,smoothstep(.5,.8,ff(s*.8+w*.5))*.45); airK=1.1; airC=mix(uB,vec3(1.),.25); }
  else if(uK>10.5&&uK<11.5){ float y=p.y, w=fbm(vec3(p.x*1.6,y*3.6,p.z*1.6)+uSeed-vec3(uTime*.025,0.,0.),5); float eve=dot(p,vec3(1.,0.,0.)); float hs=dot(p,normalize(vec3(.34,0.,.94))), h=smoothstep(-.18,.85,hs+.14*w); float st=ff(vec3(p.x*2.2,y*13.,p.z*2.2)+w*2.4+uSeed); c=mix(uA*.8,uB,st*.7); float cl=smoothstep(.46,.72,ff(vec3(p.x*2.,y*6.,p.z*2.)+w*2.+uSeed*2.))*smoothstep(.25,-.25,hs); c=mix(c,vec3(.55,.60,.72),cl*.55); glow=mix(uB,uC,h)*pow(h,1.7)*(.25+1.05*st)*(uC.b>.6?.62:.95); float edge=exp(-pow((hs-.02)/.20,2.))*smoothstep(.0,.55,eve); float rain=smoothstep(.55,.95,ff(vec3(p.x*16.,y*3.4+uTime*.10,p.z*16.)))*edge; glow+=vec3(1.,.34,.10)*(rain*1.3+edge*.20); glow+=uC*.03; airK=1.; airC=uC; }
  else if(uK>11.5&&uK<12.5){ float w=fbm(s*1.1+vec3(uTime*.004,0.,0.),5), f=ff(vec3(p.x*1.6,p.y*5.,p.z*1.6)+w*1.6+uSeed); c=mix(uC,uB,smoothstep(.2,.62,f)); c*=.92+.16*ff(s*9.); spec=.55*smoothstep(.35,.7,f); glow=vec3(1.,.30,.10)*(1.-smoothstep(.25,.45,f))*.35*smoothstep(-.1,.8,noon); airK=.9; airC=vec3(.86,.92,1.); }
  else if(uK>12.5&&uK<13.5){ float w=fbm(vec3(p.x*1.3,p.y*3.4,p.z*1.3)+uSeed+vec3(uTime*.006,0.,0.),5), f=ff(vec3(p.x*2.,p.y*7.,p.z*2.)+w*2.2); c=mix(uC,uA,smoothstep(.15,.5,f)); c=mix(c,uB,smoothstep(.42,.78,f+.2*w)); vec3 cc=normalize(vec3(.5,.42,.75)); float d=length((p-cc)*vec3(1.,1.5,1.)); float sw=sin(d*34.-atan(p.y-cc.y,p.x-cc.x)*2.-uTime*.1); c=mix(c,uB,smoothstep(.34,.10,d)*(.35+.35*sw)); airK=1.; airC=mix(uB,vec3(.8,.9,1.),.5); }
  else if(uK>13.5&&uK<14.5){ float w=fbm(vec3(p.x*1.5,p.y*4.2,p.z*1.5)+uSeed+vec3(uTime*.008,0.,0.),5), f=ff(vec3(p.x*3.,p.y*15.,p.z*3.)+w*3.), g=ff(s*11.); c=mix(uC,uA,smoothstep(.18,.55,f)); c=mix(c,uB,smoothstep(.5,.82,f+.15*w)); c*=.86+.28*g; float rn=smoothstep(.62,.9,ff(vec3(p.x*9.,p.y*2.6+uTime*.05,p.z*9.)))*smoothstep(.4,.0,f); glow=vec3(1.,.52,.18)*rn*.30; airK=1.; airC=uB; }
  else if(uK>14.5&&uK<15.5){ float a=ff(s*1.5+fbm(s*2.4,5)*.5), k=ff(s*13.); c=mix(uA,uB,smoothstep(.3,.75,a)); c*=.6+.7*k; float cr=smoothstep(.0,.05,abs(fbm(s*3.3+2.,5))); c*=.55+.45*cr; spec=.9*(.35+.65*smoothstep(.45,.7,a)); float h=smoothstep(.15,1.,noon); glow=uC*pow(h,2.4)*(.35+.9*(1.-cr))*.9; bump=vec3(fbm(s*7.,4),fbm(s*7.+9.,4),fbm(s*7.+17.,4))*.55; }
  else if(uK>15.5&&uK<16.5){ float a=ff(s*1.2+fbm(s*2.1,5)*.6), b=ff(s*5.); c=mix(uC,uA,smoothstep(.25,.5,a)); c=mix(c,uB,smoothstep(.5,.75,a+.2*b)); c=mix(c,vec3(.72,.27,.10),smoothstep(.60,.80,ff(s*2.6+5.))*.7); vec3 q=p*4.2+uSeed, ip=floor(q); float md=9.; for(int j=0;j<8;j++){ vec3 o=vec3(j&1,(j>>1)&1,(j>>2)&1); vec3 h=fract(sin(vec3(dot(ip+o,vec3(127.1,311.7,74.7)),dot(ip+o,vec3(269.5,183.3,246.1)),dot(ip+o,vec3(113.5,271.9,124.6))))*43758.5); if(h.z>.55) md=min(md,length(q-(ip+o)-(h-.5)*.6)/(.10+.16*h.x)); } c*=1.-.75*(1.-smoothstep(.5,1.,md)); c=mix(c,vec3(.95,.88,.55),exp(-pow((md-1.7)/.5,2.))*.45); glow=vec3(1.,.36,.06)*(1.-smoothstep(.15,.5,md))*1.5; airK=.6; airC=vec3(.95,.85,.45); }
  else if(uK>16.5&&uK<17.5){ float y=p.y, w=fbm(vec3(p.x*1.5,y*3.,p.z*1.5)+uSeed+vec3(uTime*.012,0.,0.),5), t=y*10.+w*2.6; float b=.5+.5*sin(t+1.1*sin(t*.47)); float f=ff(vec3(p.x*3.,y*9.,p.z*3.)+w*2.8+uSeed*2.); float cl=smoothstep(.42,.68,f*.65+b*.4); c=uA*.35; glow=mix(uB*1.25+uC*.25,uA*.5,cl)*(.55+.45*max(dot(n,V),0.))*.95; vec3 q=p-normalize(vec3(.6,.3,.7)); float d=length(q*vec3(.8,1.7,.8)); glow=mix(glow,uC*1.1,(1.-smoothstep(.10,.2,d+w*.04))*.7); airK=.35; airC=uC; }
  else if(uK>17.5){ float y=p.y, w=fbm(vec3(p.x*1.9,y*3.4,p.z*1.9)+uSeed-vec3(uTime*.03,0.,0.)*(.2+uWarm),5), t=y*7.+w*1.6; float b=.5+.5*sin(t), f=ff(vec3(p.x*3.,y*9.,p.z*3.)+w*3.); c=mix(uA,uB,clamp(b*.7+.6*w,0.,1.))*(.7+.6*f); float h=smoothstep(-.2,.9,dot(p,vec3(.3,0.,.95))+.2*w); glow=mix(vec3(1.,.22,.06),uC,uWarm)*uWarm*(pow(h,1.6)*1.7+.25*f); airK=.8; airC=mix(uB,uC,uWarm); }
  else { float y=p.y, w=fbm(vec3(p.x*1.9,y*3.4,p.z*1.9)+uSeed-vec3(uTime*.02,0.,0.),5), t=y*7.+w*1.4; float b=.5+.5*sin(t); c=mix(uA,uB,clamp(b*.8+.9*w,0.,1.)); c*=1.+.7*fbm(vec3(p.x*4.,y*16.,p.z*4.)+w*3.+uSeed,5); float hs=dot(p,normalize(vec3(.42,0.,.9))); float h=smoothstep(-.1,1.,hs+.18*w); glow=uC*(pow(h,2.2)*1.25+.05)*(uC.b>uC.r?.35:1.); airK=.9; airC=uC; }
  n=normalize(n-bump*.6); ndl=dot(n,L); float ndl2=dot(n,L2), day=smoothstep(-.03,.95,ndl)*1.05, day2=max(ndl2,0.); float gasy=step(5.5,uK)*(1.-step(14.5,uK)*step(uK,16.5)); vec3 li=uLC*(mix(max(ndl,0.),smoothstep(-.12,1.,ndl),gasy))+uLC2*day2*.35; vec3 o=c*li*1.55+c*uNight; float rim=pow(max(1.-max(dot(normalize(vN),V),0.),0.),2.6); o+=airC*uLC*rim*airK*smoothstep(-.35,.5,dot(normalize(vN),L))*.85; vec3 H=normalize(L+V); o+=uLC*spec*pow(max(dot(normalize(vN),H),0.),140.)*.55*step(0.,ndl); o*=mix(1.,.62+.38*max(dot(normalize(vN),V),0.),.8); gl_FragColor=vec4(o+glow,1.); }`;

/** One real system around another star, squeezed so that all of it can be seen, with every planet to visit. */
export class StarSystem implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.02, 3000);
  exposure = 1;
  bloom = 0.62;
  tone = 0.6;
  def: SystemDef = SYSTEMS[0];
  items: Item[] = [];
  focus: Item | null = null;
  onPick: (i: Item) => void = () => {};
  shift = 0;
  shiftGoal = 0;
  rate = 1;
  /** Where our own Sun stands in this sky. */
  home = new THREE.Vector3();
  homeMag = 0;
  private sky = new Sky();
  private root = new THREE.Group();
  private time = 0;
  private yaw = 0.6;
  private pitch = 0.42;
  private dist = 90;
  private yG = 0.6;
  private pG = 0.42;
  private dG = 90;
  private at = new THREE.Vector3();
  private from = new THREE.Vector3();
  private move = 1;
  private from2 = 0;
  private zone: THREE.Mesh | null = null;
  private lines: THREE.Object3D[] = [];
  private tick: ((t: number) => void)[] = [];
  /** Called each time a planet has gone round once. */
  onLap: (i: Item) => void = () => {};
  singing = false;
  private flash = new Map<string, number>();
  mate: THREE.Group | null = null;
  private mateR = 1;
  private mateFor = '';
  /** Our own Earth or Sun next to what is in view, at true relative size. */
  setMate(on: boolean, earth?: THREE.Texture) {
    if (this.mate) {
      this.scene.remove(this.mate);
      this.mate.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
      this.mate = null;
    }
    const f = this.focus;
    if (!on || !f) {
      if (f) this.dG = f.r * (f.def?.ring ? 7.4 : 4.7);
      return;
    }
    const g = new THREE.Group(),
      sun = f.sun !== undefined;
    this.mateR = sun ? f.r / this.def.suns[f.sun!].r : f.r / f.def!.r;
    this.mateFor = f.id;
    const mat = sun
      ? new THREE.ShaderMaterial({
          uniforms: { tNz: NZ, uTime: { value: 0 } },
          vertexShader: PV,
          fragmentShader: `varying vec3 vN,vP,vW; uniform float uTime; ${NOISE} void main(){ vec3 p=normalize(vP); float mu=max(dot(normalize(vN),normalize(cameraPosition-vW)),0.); gl_FragColor=vec4(vec3(1.,.86,.62)*(.4+.6*sqrt(mu))*(1.+.35*fbm(p*9.+uTime*.03,5))*2.4,1.); }`,
        })
      : new THREE.ShaderMaterial({
          uniforms: { t: { value: earth ?? null }, uL: f.mat.uniforms.uL },
          vertexShader: `varying vec2 vU; varying vec3 vN,vW; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying vec2 vU; varying vec3 vN,vW; uniform sampler2D t; uniform vec3 uL; void main(){ float l=dot(normalize(vN),normalize(uL-vW)); gl_FragColor=vec4(texture2D(t,vU).rgb*(smoothstep(-.08,.9,l)*1.9+.03),1.); }`,
        });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat));
    this.mate = g;
    this.scene.add(g);
    this.dG = (f.r + this.mateR) * 5.2 * (this.camera.aspect < 1 ? 1.6 : 1);
    this.idle = -20;
  }
  private mateAt(time: number) {
    const f = this.focus;
    if (!f || f.id !== this.mateFor) {
      this.setMate(false);
      return;
    }
    const e = this.camera.matrixWorld.elements,
      d = f.r * (f.def?.ring ? 2.4 : 1.12) + this.mateR;
    this.mate!.position.copy(f.group.position).add(V.set(e[0], e[1], e[2]).multiplyScalar(d));
    this.mate!.scale.setScalar(this.mateR);
    this.mate!.children[0].rotation.y = time * 0.15;
    const u = ((this.mate!.children[0] as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
    if (u.uTime) u.uTime.value = time;
  }
  detail = 1;
  private idle = 0;
  private dim = { value: 1 };
  constructor(renderer: THREE.WebGLRenderer) {
    NZ.value = noiseVolume(renderer);
    this.scene.add(this.sky, this.root);
    this.sky.uniforms.uGain.value = 2.6;
  }
  set px(v: number) {
    this.sky.uniforms.uPx.value = v;
  }
  /** AU to scene units: small systems and wide ones are squeezed to the same width. */
  private k = 1;
  private amax = 1;
  private far(a: number) {
    return 62 * Math.pow(a / this.amax, this.k);
  }
  open(id: string) {
    const d = (this.def = systemById(id));
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose?.();
    });
    this.root.clear();
    this.items = [];
    this.lines = [];
    this.tick = [];
    this.zone = null;
    this.focus = null;
    this.time = 200;
    const A = [
        ...d.planets.map((p) => p.a),
        ...(d.belts ?? []).map((b) => b.out),
        ...(d.id === 'alphacen' ? [d.suns[0].a! * 1.0] : []),
        ...d.planets.filter((p) => (p.e ?? 0) > 0.4).map((p) => p.a * (1 + p.e!)),
      ],
      lo = Math.min(...d.planets.map((p) => p.a));
    this.amax = Math.max(...A);
    if (A.length === 1) this.amax = A[0] * 2.1;
    const inner = d.planets.length < 3 && d.id !== 'wasp12' ? 21 : 11;
    this.k = Math.min(1, Math.log(inner / 62) / Math.log(Math.min(lo / this.amax, 0.999)));
    if (!isFinite(this.k) || this.k <= 0) this.k = 1;
    fromEquatorial(d.ra, d.dec, this.home).negate();
    this.homeMag = 4.83 + 5 * Math.log10(d.ly / 32.616);
    d.suns.forEach((s, i) => this.addSun(d, i));
    d.planets.forEach((p, i) => this.addPlanet(p, i));
    if (d.hz && d.id !== 'alphacen' && d.hz[0] < this.amax * 1.25) this.addZone(d.hz);
    for (const b of d.belts ?? []) this.addBelt(b);
    if (d.stream) this.addStream();
    this.setMate(false);
    this.singing = false;
    for (const i of this.items) this.put(i, this.time, i.group.position);
    this.yaw = this.yG = 0.7;
    this.pitch = 0.95;
    this.pG = this.low ? 0.16 : 0.46;
    this.dist = 900;
    this.dG = this.wide;
    this.at.set(0, 0, 0);
    this.move = 1;
    this.idle = 0;
  }
  private get low() {
    return this.def.id === 'betapic' || !!this.def.flat;
  }
  /** Place on the path at a moment: the longest part of an oval path is spent far out. */
  private put(i: Item, t: number, out: THREE.Vector3) {
    const a = i.phase + t * i.speed;
    if (!i.e || !i.def) return out.set(Math.cos(a) * i.orbit, 0, -Math.sin(a) * i.orbit);
    const e = i.e,
      M = (t * i.speed) % (2 * Math.PI);
    let E = M + e * Math.sin(M);
    for (let k = 0; k < 12; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const r = this.far(i.def.a * (1 - e * Math.cos(E))),
      v = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)) + i.phase;
    i.pulse = 1 - e * Math.cos(E);
    return out.set(Math.cos(v) * Math.max(r, 5.6), 0, -Math.sin(v) * Math.max(r, 5.6));
  }
  get wide() {
    return 128 * (this.camera.aspect < 1 ? 1.7 : 1);
  }
  private addSun(d: SystemDef, i: number) {
    const s = d.suns[i],
      g = new THREE.Group(),
      r = s.pulsar ? 0.5 : Math.min(6.2, 3.7 * Math.pow(s.r, 0.42)),
      c = heat(s.t),
      C = new THREE.Vector3(...c),
      cool = THREE.MathUtils.clamp((6200 - s.t) / 3600, 0, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tNz: NZ,
        uC: { value: C },
        uTime: { value: 0 },
        uCool: { value: cool },
        uP: { value: s.pulsar ? 1 : 0 },
      },
      vertexShader: PV,
      fragmentShader: `varying vec3 vN,vP,vW; uniform vec3 uC; uniform float uTime,uCool,uP; ${NOISE} void main(){ vec3 p=normalize(vP), V=normalize(cameraPosition-vW); float mu=max(dot(normalize(vN),V),0.); float g=fbm(p*9.+vec3(0.,uTime*.03,0.),5), g2=fbm(p*30.+uTime*.05,3), sp=smoothstep(.20,.42,fbm(p*2.6+7.,5)+uCool*.12)*smoothstep(.9,.3,abs(p.y)); vec3 c=uC*(.62+.38*pow(mu,.6)); c*=1.+.30*g+.18*g2; c*=1.-sp*(.45+.35*uCool); float f=smoothstep(.55,.8,fbm(p*4.+uTime*.012,5)+.35*pow(1.-mu,2.)); c+=uC*f*.8; if(uP>.5) c=vec3(.7,.82,1.)*2.; gl_FragColor=vec4(c*3.1,1.); }`,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 72, 48), mat);
    g.add(m);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          tNz: NZ,
          uC: { value: C },
          uR: { value: r },
          uTime: mat.uniforms.uTime,
          uP: mat.uniforms.uP,
          uDim: this.dim,
          uG: { value: 0.5 + 0.5 * cool },
        },
        vertexShader: `uniform float uR; varying vec2 vQ; void main(){ vQ=position.xy*7.; vec4 c=viewMatrix*modelMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*uR*7.; gl_Position=projectionMatrix*c; }`,
        fragmentShader: `varying vec2 vQ; uniform vec3 uC; uniform float uTime,uP,uDim,uG; ${NOISE} void main(){ float r=length(vQ); vec2 d=vQ/max(r,.001); float ray=fbm(vec3(d*2.6,uTime*.03+r*.12),5); float g=max(r-1.,0.), k=(.62*exp(-g*2.1)+.13/(1.+g*g*.9))*(1.+.7*ray)*smoothstep(.86,1.,r)*(1.-smoothstep(3.,7.,r)); gl_FragColor=vec4(uC*k*1.5*uDim*uG,1.); }`,
      }),
    );
    g.add(glow);
    if (s.pulsar) {
      const beam = new THREE.Group(),
        geo = new THREE.CylinderGeometry(6.5, 0.12, 92, 40, 1, true).translate(0, 46, 0),
        bm = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uTime: mat.uniforms.uTime },
          vertexShader: `varying vec3 vP,vN,vV; void main(){ vP=position; vN=normalMatrix*normalize(vec3(position.x,0.,position.z)); vec4 q=modelViewMatrix*vec4(position,1.); vV=-q.xyz; gl_Position=projectionMatrix*q; }`,
          fragmentShader: `varying vec3 vP,vN,vV; uniform float uTime; void main(){ float e=abs(dot(normalize(vN),normalize(vV))), y=vP.y/92.; float w=.75+.25*sin(vP.y*1.6-uTime*24.); gl_FragColor=vec4(vec3(.36,.56,1.)*pow(e,1.8)*exp(-y*4.2)*w*1.5,1.); }`,
        });
      for (const q of [0, Math.PI]) {
        const b = new THREE.Mesh(geo, bm);
        b.rotation.x = q;
        beam.add(b);
      }
      const tilt = new THREE.Group();
      beam.rotation.z = 0.62;
      tilt.add(beam);
      g.add(tilt);
      this.tick.push((t) => {
        tilt.rotation.y = t * 2.4;
      });
    }
    this.root.add(g);
    const orbit =
      d.apart && i ? 74 : s.a ? (d.id === 'alphacen' ? (i ? this.far(s.a) * 1.0 : 0) : i ? 6.6 : 1.9) : 0;
    this.items.push({
      id: `sun${i}`,
      name: s.name,
      sun: i,
      group: g,
      r,
      orbit,
      speed: s.p ? (d.apart ? 0.004 : d.id === 'alphacen' ? 0.012 : 0.25) : 0,
      phase: d.apart ? 2.2 + i * 0.13 : i * Math.PI + 0.6,
      mat,
      spin: 0.02,
    });
    if (d.id === 'alphacen' && i) this.ringLine(orbit, 0xffc890);
  }
  private ringLine(r: number, c: number) {
    const n = 256,
      P = new Float32Array((n + 1) * 3);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      P[i * 3] = Math.cos(a) * r;
      P[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.root.add(l);
    this.lines.push(l);
  }
  private addPlanet(p: Exo, i: number) {
    const g = new THREE.Group(),
      r = 1.28 * Math.pow(p.r, 0.44),
      dmin = Math.min(...this.def.planets.map((q) => q.p));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        tNz: NZ,
        uA: { value: lin(p.c[0]) },
        uB: { value: lin(p.c[1]) },
        uC: { value: lin(p.c[2]) },
        uL: { value: new THREE.Vector3() },
        uL2: { value: new THREE.Vector3() },
        uLC: { value: new THREE.Vector3(1, 1, 1) },
        uLC2: { value: new THREE.Vector3() },
        uK: { value: KIND[p.skin] },
        uSeed: { value: 0.37 + i * 0.71 + this.def.ly * 0.013 },
        uTime: { value: 0 },
        uNight: { value: 0.045 },
        uWarm: { value: 0 },
      },
      vertexShader: PV,
      fragmentShader: PF,
    });
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 128, 80), mat);
    if (p.egg) m.scale.set(1, 1, p.egg);
    g.add(m);
    this.addAir(g, p, r, mat);
    const c = heat(this.def.suns[0].t),
      w = 0.45;
    mat.uniforms.uLC.value.set(...(c.map((v) => v * (1 - w) + w) as [number, number, number]));
    if (this.def.suns[1]) mat.uniforms.uLC2.value.set(...heat(this.def.suns[1].t));
    if (p.ring) {
      const q = new THREE.Mesh(
        new THREE.RingGeometry(r * 1.35, r * 2.35, 160, 1),
        new THREE.ShaderMaterial({
          transparent: true,
          side: THREE.DoubleSide,
          depthWrite: false,
          uniforms: {
            uR: { value: r },
            uB: {
              value: lin(p.skin === 'ocean' || p.skin === 'eye' || p.skin === 'cloud' ? '#cdbfa8' : p.c[1]),
            },
            uL: mat.uniforms.uL,
          },
          vertexShader: `varying vec3 vP,vW; varying vec3 vC; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vC=modelMatrix[3].xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying vec3 vP,vW,vC; uniform float uR; uniform vec3 uB,uL; float h(float x){ return fract(sin(x*91.7)*4375.5); } void main(){ float r=length(vP.xy)/uR, x=r*46., i=floor(x), a=mix(h(i),h(i+1.),smoothstep(0.,1.,fract(x))); a=.25+.75*a; a*=smoothstep(1.35,1.42,r)*(1.-smoothstep(2.2,2.35,r))*(1.-.85*smoothstep(.02,.0,abs(r-1.95)-.03)); vec3 L=normalize(uL-vW), o=vW-vC; float b=dot(o,L), d2=dot(o,o)-b*b; float sh=b<0.?smoothstep(uR*uR*.9,uR*uR*1.05,d2):1.; gl_FragColor=vec4(uB*(.12+.95*sh),a*.8); }`,
        }),
      );
      q.rotation.x = -Math.PI / 2 + 0.42;
      g.add(q);
    }
    if (p.tail) {
      const n = 5200,
        P = new Float32Array(n * 4);
      for (let k = 0; k < n * 4; k++) P[k] = Math.random();
      const q = new THREE.BufferGeometry();
      q.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      q.setAttribute('s', new THREE.BufferAttribute(P, 4));
      const t = new THREE.Points(
        q,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uR: { value: r }, uTime: mat.uniforms.uTime, uC: mat.uniforms.uC },
          vertexShader: `attribute vec4 s; uniform float uR,uTime; varying float vA; void main(){ float k=fract(s.x+uTime*.05); float a=s.y*6.28; vec3 p=vec3(cos(a)*(1.+k*2.4)*sqrt(s.z)*uR*.95,sin(a)*(1.+k*1.6)*sqrt(s.z)*uR*.95,-uR*(.4+k*9.)); p.x-=k*k*uR*5.; vA=(1.-k)*(1.-k)*.5; vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(uR*300./-q.z,1.,90.); }`,
          fragmentShader: `varying float vA; uniform vec3 uC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*vA*exp(-r*r*3.)*.026,1.); }`,
        }),
      );
      t.frustumCulled = false;
      m.add(t);
    }
    this.root.add(g);
    const orbit = this.far(p.a);
    this.items.push({
      id: p.id,
      name: p.name,
      def: p,
      group: g,
      r,
      orbit,
      speed: 0.42 * (dmin / p.p),
      phase:
        Math.atan2(Math.cos(0.7), -Math.sin(0.7)) +
        (i % 2 ? 1 : -1) * (0.45 + ((i * 0.37) % 1) * 1.15) -
        200 * 0.42 * (dmin / p.p),
      mat,
      spin: 0,
      e: p.e && p.e > 0.05 ? p.e : undefined,
    });
    const it = this.items[this.items.length - 1];
    if (it.e) this.ovalLine(it, p.maybe ? 0x8a8f9c : 0xaab4c8);
    else this.ringLine(orbit, p.maybe ? 0x8a8f9c : 0xaab4c8);
  }
  private ovalLine(i: Item, c: number) {
    const n = 720,
      P = new Float32Array((n + 1) * 3),
      T = (2 * Math.PI) / i.speed;
    for (let k = 0; k <= n; k++) {
      this.put(i, (k / n + 0.055 * Math.sin((k / n) * 2 * Math.PI) * -1 * (i.e ?? 0)) * T, V);
      P.set([V.x, 0, V.z], k * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const l = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    this.root.add(l);
    this.lines.push(l);
  }
  /** A thin glowing shell of air round the edge. */
  private addAir(g: THREE.Group, p: Exo, r: number, mat: THREE.ShaderMaterial) {
    const [h, k] = AIR[p.skin];
    if (!k) return;
    const warm = p.skin === 'hot' || p.skin === 'iron' || p.skin === 'ember',
      c =
        p.skin === 'ocean' || p.skin === 'eye'
          ? new THREE.Vector3(0.35, 0.6, 1)
          : p.skin === 'lava'
            ? new THREE.Vector3(1, 0.42, 0.14)
            : lin(warm ? p.c[2] : p.c[1]).lerp(new THREE.Vector3(0.7, 0.85, 1), warm ? 0 : 0.35);
    const a = new THREE.Mesh(
      new THREE.SphereGeometry(r * (1 + h * 2.2), 96, 64),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uC: { value: c },
          uL: mat.uniforms.uL,
          uR: { value: r },
          uH: { value: r * h },
          uK: { value: k },
          uLC: mat.uniforms.uLC,
          uG: { value: p.skin === 'ember' ? 0.8 : warm ? 0.12 : 0 },
        },
        vertexShader: `varying vec3 vW,vC; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vC=modelMatrix[3].xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `varying vec3 vW,vC; uniform vec3 uC,uL,uLC; uniform float uR,uH,uK,uG; void main(){ vec3 d=normalize(vW-cameraPosition), o=vC-cameraPosition; float b=dot(o,d); vec3 q=cameraPosition+d*b-vC; float y=length(q)-uR; if(y<-uH*.4) discard; float day=smoothstep(-.45,.55,dot(normalize(q),normalize(uL-vC))); float e=exp(-max(y,0.)/uH*2.1)*smoothstep(2.2,1.3,y/uH); gl_FragColor=vec4(uC*mix(uLC,vec3(1.),.3)*e*uK*(day*(1.-uG)+uG)*.62,1.); }`,
      }),
    );
    if (p.egg) a.scale.setScalar(p.egg);
    g.add(a);
  }
  private addZone([a, b]: [number, number]) {
    const r0 = this.far(a),
      r1 = this.far(b);
    this.zone = new THREE.Mesh(
      new THREE.RingGeometry(r0, r1, 180, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { a: { value: r0 }, b: { value: r1 }, uV: { value: 1 } },
        vertexShader: `varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec2 v; uniform float a,b,uV; void main(){ float k=(length(v)-a)/(b-a); gl_FragColor=vec4(vec3(.12,.62,.36)*.035*uV*smoothstep(0.,.18,k)*(1.-smoothstep(.82,1.,k)),1.); }`,
      }),
    );
    this.zone.rotation.x = -Math.PI / 2;
    this.root.add(this.zone);
  }
  private addBelt(b: { in: number; out: number; c: string; k: number; thick?: number }) {
    const r0 = this.far(b.in),
      r1 = this.far(b.out),
      n = Math.round(26000 * this.detail * b.k),
      S = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) S[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('s', new THREE.BufferAttribute(S, 4));
    const u = {
      tNz: NZ,
      uTime: { value: 0 },
      a: { value: r0 },
      b: { value: r1 },
      uC: { value: lin(b.c) },
      uH: { value: b.thick ? 2.6 : 0.8 },
    };
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `attribute vec4 s; uniform float uTime,a,b,uH; varying float vA; void main(){ float r=mix(a,b,pow(s.x,1.15)), t=s.y*6.283+uTime*.9*pow(10./r,1.5); float y=(s.z+fract(s.z*17.3)+fract(s.z*41.7)-1.5)*uH*(r/50.+.25); vec3 p=vec3(cos(t)*r,y,sin(t)*r); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; float big=step(.992,s.w); gl_PointSize=clamp(mix(90.,46.,big)*(.4+s.w)/-q.z,1.,26.); vA=(big>.5?.9:.055)*smoothstep(a-.1,a+(b-a)*.12,r)*(1.-smoothstep(b-(b-a)*.3,b,r))*(.4+9./(r*.35+6.)); }`,
        fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*vA*exp(-r*r*3.2),1.); }`,
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
    this.tick.push((t) => {
      u.uTime.value = t;
    });
    const disc = new THREE.Mesh(
      new THREE.RingGeometry(r0, r1, 200, 1),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `varying vec2 v; void main(){ v=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec2 v; uniform float a,b,uTime; uniform vec3 uC; ${NOISE} void main(){ float r=length(v), k=(r-a)/(b-a), t=atan(v.y,v.x)+uTime*.9*pow(10./r,1.5); float n=fbm(vec3(cos(t)*3.,sin(t)*3.,r*.55),5), g=.5+.5*sin(r*2.4+n*2.); gl_FragColor=vec4(uC*(.05+.07*n+.03*g)*smoothstep(0.,.1,k)*pow(1.-clamp(k,0.,1.),.8)*${(b.k * 1.5).toFixed(2)},1.); }`,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    this.root.add(disc);
  }
  /** Gas pulled off the planet, winding into its star. */
  private addStream() {
    const it = this.items.find((q) => q.def)!,
      n = 7000,
      S = new Float32Array(n * 4);
    for (let i = 0; i < n * 4; i++) S[i] = Math.random();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('s', new THREE.BufferAttribute(S, 4));
    const u = { uTime: { value: 0 }, uO: { value: it.orbit }, uPh: { value: 0 }, uR: { value: it.r } };
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `attribute vec4 s; uniform float uTime,uO,uPh,uR; varying float vA,vK; void main(){ float k=fract(s.x+uTime*.035); vK=k; float r=mix(uO-uR*1.25,5.2,pow(k,.62)), t=uPh-k*7.4; float w=(.2+k*1.1); vec3 p=vec3(cos(t)*r,(s.y+s.z-1.)*w*.8,sin(t)*r); p.x+=(s.w-.5)*w*1.6; p.z+=(s.z-.5)*w*1.6; vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(150./-q.z*(.4+s.w)*(.5+k),1.,50.); vA=smoothstep(0.,.05,k)*(1.-smoothstep(.75,1.,k)); }`,
        fragmentShader: `varying float vA,vK; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(mix(vec3(1.,.36,.12),vec3(1.,.8,.55),vK)*vA*exp(-r*r*3.)*.13,1.); }`,
      }),
    );
    m.frustumCulled = false;
    this.root.add(m);
    this.tick.push((t) => {
      u.uTime.value = t;
      u.uPh.value = -(it.phase + t * it.speed);
    });
  }
  /** Opens the same place again after a change, without any travelling. */
  redo(id: string) {
    const y = this.focus ? this.yaw - this.yG : 0,
      p = this.focus ? this.pitch : 0.16,
      t = this.time;
    this.open(this.def.id);
    this.time = t;
    this.go(id);
    this.yaw = this.yG += y;
    this.pitch = this.pG = p;
    this.dist = this.dG;
    this.move = 1;
    for (const i of this.items) this.put(i, t, i.group.position);
  }
  go(id: string | null) {
    const i = id ? (this.items.find((q) => q.id === id) ?? null) : null;
    this.from.copy(this.at);
    this.from2 = this.dist;
    this.focus = i;
    this.move = 0;
    this.dG = i ? i.r * (i.def?.ring ? 7.4 : 4.7) * (this.camera.aspect < 1 ? 1.6 : 1) : this.wide;
    this.pG = i ? 0.16 : this.low ? 0.16 : 0.46;
    this.idle = 0;
    if (i) {
      i.group.getWorldPosition(V);
      this.yG = Math.atan2(-V.x, -V.z) + (i.sun !== undefined ? 0 : 0.95);
      while (this.yG - this.yaw > Math.PI) this.yG -= 2 * Math.PI;
      while (this.yG - this.yaw < -Math.PI) this.yG += 2 * Math.PI;
    }
  }
  update(dt: number, time: number) {
    const slow = this.focus ? 0.05 : 1;
    this.time += dt * this.rate * slow;
    const t = this.time;
    this.sky.uniforms.uTime.value = time;
    const suns = this.items.filter((i) => i.sun !== undefined);
    for (const i of this.items) {
      this.put(i, t, i.group.position);
      i.mat.uniforms.uTime.value = time;
      if (i.def) {
        if (i.e)
          i.mat.uniforms.uWarm.value = THREE.MathUtils.clamp(
            (0.3 / Math.max(i.pulse ?? 1, 0.05)) ** 1.6,
            0,
            1,
          );
        const lap = Math.floor((t * i.speed) / (2 * Math.PI));
        if (i.lap !== undefined && lap !== i.lap) {
          this.flash.set(i.id, 1);
          this.onLap(i);
        }
        i.lap = lap;
        const f = this.flash.get(i.id) ?? 0;
        if (f > 0.01) {
          this.flash.set(i.id, f * Math.exp(-dt * 3));
          i.group.scale.setScalar(1 + (this.singing ? 0.9 : 0) * f);
        } else i.group.scale.setScalar(1);
      }
    }
    if (this.mate) this.mateAt(time);
    for (const i of this.items)
      if (i.def) {
        i.mat.uniforms.uL.value.copy(suns[0].group.position);
        i.mat.uniforms.uL2.value.copy((suns[1] ?? suns[0]).group.position);
        const m = i.group.children[0] as THREE.Mesh,
          locked = i.def.p < 60 || i.def.skin === 'hot';
        if (locked) m.lookAt(suns[0].group.position);
        else m.rotation.set(0.3, time * (i.def.skin === 'gas' ? 0.09 : 0.05), 0);
      } else (i.group.children[0] as THREE.Mesh).rotation.y = time * 0.03;
    for (const f of this.tick) f(this.def.suns[0].pulsar ? time : t);
    // Camera
    this.idle += dt;
    if (this.idle > 6) this.yG += dt * (this.focus ? 0.035 : 0.02);
    this.move = Math.min(1, this.move + dt / 2.4);
    const k = ease(this.move),
      e = 1 - Math.exp(-dt * 4.2);
    this.yaw += (this.yG - this.yaw) * e;
    this.pitch += (this.pG - this.pitch) * e;
    this.dist =
      this.move < 1
        ? Math.exp(Math.log(this.from2) * (1 - k) + Math.log(this.dG) * k)
        : this.dist + (this.dG - this.dist) * (1 - Math.exp(-dt * 3));
    if (this.focus) this.focus.group.getWorldPosition(V);
    else V.set(0, 0, 0);
    this.at.copy(this.from).lerp(V, this.move < 1 ? k : 1);
    if (this.move >= 1) this.at.copy(V);
    const c = this.camera,
      cp = Math.cos(this.pitch);
    c.position.set(
      this.at.x + Math.sin(this.yaw) * cp * this.dist,
      this.at.y + Math.sin(this.pitch) * this.dist,
      this.at.z + Math.cos(this.yaw) * cp * this.dist,
    );
    c.lookAt(this.at);
    this.shift += (this.shiftGoal - this.shift) * (1 - Math.exp(-dt * 2));
    const w = 1000 * c.aspect;
    c.setViewOffset(w, 1000, w * this.shift, c.aspect < 0.9 ? 170 : 0, w, 1000);
    c.updateMatrixWorld();
    c.near = Math.max(0.01, this.dist * 0.01);
    c.updateProjectionMatrix();
    this.sky.position.copy(c.position);
    this.sky.scale.setScalar(20);
    const near = this.focus?.def ? 0.45 : 1;
    for (const l of this.lines)
      ((l as THREE.Line).material as THREE.LineBasicMaterial).opacity +=
        (0.32 * near * near - ((l as THREE.Line).material as THREE.LineBasicMaterial).opacity) * e;
    if (this.zone)
      (this.zone.material as THREE.ShaderMaterial).uniforms.uV.value +=
        ((this.focus ? 0 : 1) - (this.zone.material as THREE.ShaderMaterial).uniforms.uV.value) * e;
    // A neighbour that swings between us and the world in view would hide it
    for (const i of this.items) {
      let show = true;
      if (this.focus && i !== this.focus && i.def) {
        const d = i.group.position.distanceTo(c.position);
        show = d > this.dist - this.focus.r || i.r / d < 0.09;
      }
      i.group.visible = show;
    }
    this.dim.value += ((this.focus?.def ? 0.3 : 1) - this.dim.value) * e;
    this.exposure += ((this.focus?.sun !== undefined ? 0.5 : 1) - this.exposure) * e;
  }
  drag(dx: number, dy: number) {
    this.yG -= dx * 0.005;
    this.pG = THREE.MathUtils.clamp(this.pG + dy * 0.004, -1.4, 1.5);
    this.idle = 0;
  }
  wheel(d: number) {
    const r = this.focus?.r ?? 3;
    this.dG = THREE.MathUtils.clamp(this.dG * Math.exp(d * 0.0011), this.focus ? r * 1.6 : 24, 420);
    this.idle = 0;
    if (this.move < 1) this.move = 1;
  }
  tap(x: number, y: number) {
    let best: Item | null = null,
      bd = 30;
    for (const i of this.items) {
      const s = this.screen(i.group.position);
      if (!s) continue;
      const R = Math.max(18, (i.r / s.d) * innerHeight * 1.3),
        d = Math.hypot(s.x - x, s.y - y);
      if (d < Math.max(bd, R) && d < (best ? bd : 1e9)) {
        best = i;
        bd = d;
      }
    }
    if (best) this.onPick(best);
  }
  /** Where a point is on the page, or null when it is behind. */
  screen(p: THREE.Vector3) {
    V.copy(p).applyMatrix4(this.camera.matrixWorldInverse);
    const d = -V.z;
    if (d <= 0) return null;
    V.applyMatrix4(this.camera.projectionMatrix);
    return { x: (V.x * 0.5 + 0.5) * innerWidth, y: (0.5 - V.y * 0.5) * innerHeight, d };
  }
}
const V = new THREE.Vector3();
