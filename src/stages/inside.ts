import * as THREE from 'three';
import { QuadStage } from '../lib/quadstage';
import { INTERIORS } from '../data/interiors';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Kind of stuff in each layer: 0 crust, 1 slow hot rock, 2 liquid metal, 3 solid metal, 4 gas, 5 metallic hydrogen, 6 fuzzy core, 7 hot dense fluid, 8 boiling gas of the Sun, 9 light leaking out, 10 fusion */
type Way = {
  stuff: number[];
  tex?: string;
  air: [number, number, number];
  field: number;
  tilt: number;
  quake?: boolean;
  name: string;
  at: [depth: number, celsius: number, gpa: number][];
};
/** Depth as a share of the way down, with temperature and pressure. Rounded from published models; the deeper, the less certain. */
export const WAYS: Record<string, Way> = {
  sun: {
    name: 'The Sun',
    stuff: [8, 9, 10],
    tex: 'sun',
    air: [1, 0.45, 0.12],
    field: 0.7,
    tilt: 7,
    at: [
      [0, 5500, 1e-5],
      [0.05, 3e5, 4],
      [0.287, 2e6, 5600],
      [0.5, 3.9e6, 6e5],
      [0.75, 7.5e6, 5e6],
      [1, 1.57e7, 2.5e7],
    ],
  },
  mercury: {
    name: 'Mercury',
    stuff: [1, 2, 3],
    tex: 'mercury',
    air: [0, 0, 0],
    field: 0.25,
    tilt: 0,
    at: [
      [0, 167, 0],
      [0.17, 1650, 5.5],
      [0.59, 2000, 28],
      [1, 2200, 40],
    ],
  },
  venus: {
    name: 'Venus',
    stuff: [0, 1, 2],
    air: [0.9, 0.62, 0.25],
    field: 0,
    tilt: 0,
    at: [
      [0, 464, 0.0093],
      [0.006, 1000, 1],
      [0.1, 1650, 20],
      [0.47, 3600, 115],
      [1, 5000, 280],
    ],
  },
  earth: {
    name: 'Earth',
    stuff: [0, 1, 1, 2, 3],
    tex: 'earth',
    air: [0.25, 0.5, 1],
    field: 1,
    tilt: 10,
    quake: true,
    at: [
      [0, 15, 0.0001],
      [0.0055, 600, 1],
      [0.1036, 1600, 24],
      [0.44, 2700, 125],
      [0.454, 3800, 136],
      [0.808, 5200, 329],
      [1, 5400, 364],
    ],
  },
  mars: {
    name: 'Mars',
    stuff: [0, 1, 2, 2, 3],
    tex: 'mars',
    air: [0.55, 0.3, 0.18],
    field: 0,
    tilt: 0,
    quake: true,
    at: [
      [0, -63, 0.000001],
      [0.015, 500, 0.6],
      [0.45, 1700, 18],
      [0.51, 1900, 20],
      [1, 2200, 40],
    ],
  },
  jupiter: {
    name: 'Jupiter',
    stuff: [4, 5, 6],
    tex: 'jupiter',
    air: [0.7, 0.55, 0.4],
    field: 1.6,
    tilt: 10,
    at: [
      [0, -108, 0.0001],
      [0.01, 700, 0.6],
      [0.2, 5500, 200],
      [0.53, 13000, 1700],
      [1, 20000, 4000],
    ],
  },
  saturn: {
    name: 'Saturn',
    stuff: [4, 5, 6],
    tex: 'saturn',
    air: [0.7, 0.6, 0.35],
    field: 1.2,
    tilt: 0,
    at: [
      [0, -139, 0.0001],
      [0.02, 700, 0.5],
      [0.38, 5300, 200],
      [0.43, 6000, 280],
      [1, 11000, 1200],
    ],
  },
  uranus: {
    name: 'Uranus',
    stuff: [4, 7, 1],
    tex: 'uranus',
    air: [0.4, 0.75, 0.8],
    field: 1,
    tilt: 59,
    at: [
      [0, -197, 0.0001],
      [0.2, 2200, 20],
      [0.8, 4700, 450],
      [1, 5500, 800],
    ],
  },
  neptune: {
    name: 'Neptune',
    stuff: [4, 7, 1],
    tex: 'neptune',
    air: [0.25, 0.42, 1],
    field: 1,
    tilt: 47,
    at: [
      [0, -201, 0.0001],
      [0.19, 2300, 20],
      [0.72, 4600, 420],
      [1, 5100, 750],
    ],
  },
};
const T = new THREE.Vector3(),
  F = new THREE.Vector3(),
  G = new THREE.Vector3(),
  EL = 0.36;

/** One world cut open, and a slow trip along the cut, from the surface to the centre. */
export class Inside extends QuadStage {
  id = '';
  depth = 0;
  goal = 0;
  falling = false;
  field = false;
  onChange: () => void = () => {};
  private yaw = 0.72;
  private pitch = 0.3;
  private yawT = 0.72;
  private pitchT = 0.3;
  private zoom = 1;
  private zoomT = 1;
  private k = 0;
  private f = 0;
  private quakeAt = -1;
  private maps = new Map<string, THREE.Texture>();
  private white: THREE.DataTexture;
  private clock = 0;
  constructor(noise: THREE.Data3DTexture, sky: THREE.CubeTexture) {
    super();
    this.white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.white.needsUpdate = true;
    this.camera.near = 0.01;
    this.bloom = 0.5;
    this.resolution = 0.9;
    this.blend = 0.55;
    Object.assign(this.u, {
      tMap: { value: this.white },
      uR: { value: new Float32Array(5) },
      uK: { value: new Int32Array(5) },
      uC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) },
      uN: { value: 3 },
      uAir: { value: new THREE.Vector3() },
      uStar: { value: 0 },
      uHasMap: { value: 1 },
      uOpen: { value: 0 },
      uField: { value: 0 },
      uTilt: { value: 0 },
      uWave: { value: -1 },
      uMark: { value: new THREE.Vector3() },
      uMarkK: { value: 0 },
      uLiquid: { value: 0 },
      uSun: { value: new THREE.Vector3(0.62, 0.42, 0.66).normalize() },
    });
    this.u.tN.value = noise;
    this.u.tSky.value = sky;
    this.quad.material = this.material(FRAG);
    this.camera.fov = 40;
  }
  get way() {
    return WAYS[this.id];
  }
  get layers() {
    return INTERIORS[this.id].layers;
  }
  get R() {
    return this.layers[0][1];
  }
  open(id: string) {
    this.id = id;
    this.depth = this.goal = 0;
    this.k = 0;
    this.falling = false;
    this.zoom = this.zoomT = 1;
    this.quakeAt = -1;
    this.yaw = this.yawT = 0.72;
    this.pitch = this.pitchT = 0.3;
    const u = this.u,
      w = this.way,
      L = this.layers,
      c = new THREE.Color();
    this.fresh = true;
    L.forEach(([, km, col], i) => {
      (u.uR.value as Float32Array)[i] = km / this.R;
      (u.uK.value as Int32Array)[i] = w.stuff[i];
      c.set(col);
      (u.uC.value as THREE.Vector3[])[i].set(c.r, c.g, c.b);
    });
    u.uN.value = L.length;
    u.uAir.value.set(...w.air);
    u.uStar.value = id === 'sun' ? 1 : 0;
    u.uTilt.value = (w.tilt * Math.PI) / 180;
    const lq = w.stuff.indexOf(2);
    u.uLiquid.value = lq >= 0 ? L[lq][1] / this.R : 0;
    u.uHasMap.value = w.tex ? 1 : 0;
    if (w.tex) {
      let t = this.maps.get(w.tex);
      if (!t) {
        t = new THREE.TextureLoader().load(`./textures/${w.tex}.jpg`);
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
        this.maps.set(w.tex, t);
      }
      u.tMap.value = t;
    } else u.tMap.value = this.white;
    if (!w.field) this.field = false;
    this.onChange();
  }
  /** Which layer we are in, how deep, how hot and under what pressure. */
  get here() {
    const d = this.depth,
      L = this.layers,
      r = (1 - d) * this.R;
    let i = 0;
    for (let k = 0; k < L.length; k++) if (r <= L[k][1] + 1e-6) i = k;
    const A = this.way.at;
    let j = 0;
    while (j < A.length - 2 && A[j + 1][0] < d) j++;
    const [d0, t0, p0] = A[j],
      [d1, t1, p1] = A[j + 1],
      f = clamp((d - d0) / (d1 - d0), 0, 1);
    return {
      layer: i,
      km: d * this.R,
      c: this.id === 'sun' ? Math.exp(lerp(Math.log(t0), Math.log(t1), f)) : lerp(t0, t1, f),
      gpa: Math.exp(lerp(Math.log(Math.max(p0, 1e-7)), Math.log(p1), Math.pow(f, 0.6))),
    };
  }
  quake() {
    this.quakeAt = this.clock;
  }
  drag(dx: number, dy: number) {
    this.yawT = clamp(this.yawT - dx * 0.006, 0.12, 1.45);
    this.pitchT = clamp(this.pitchT + dy * 0.005, -0.9, 1.1);
  }
  wheel(d: number) {
    this.zoomT = clamp(this.zoomT * Math.exp(d * 0.0011), 0.3, 1.5);
  }
  private at(r: number, out: THREE.Vector3) {
    return out.set(Math.cos(EL) * r, Math.sin(EL) * r, 0);
  }
  update(dt: number, time: number) {
    if (!this.id) return;
    this.clock += dt;
    if (this.falling) {
      this.goal = Math.min(1, this.goal + dt / 42);
      if (this.goal >= 1) this.falling = false;
      this.onChange();
    }
    this.depth += (this.goal - this.depth) * (1 - Math.exp(-dt * 3.5));
    if (Math.abs(this.goal - this.depth) < 1e-5) this.depth = this.goal;
    const e = 1 - Math.exp(-dt * 6);
    this.yaw += (this.yawT - this.yaw) * e;
    this.pitch += (this.pitchT - this.pitch) * e;
    this.zoom += (this.zoomT - this.zoom) * e;
    this.k += ((this.goal > 0.0005 ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 1.5));
    const k = smoothstep(this.k, 0, 1),
      u = this.u;
    this.f += ((this.field ? 1 : 0) - this.f) * (1 - Math.exp(-dt * 2));
    const r = 1 - this.depth,
      wide = this.camera.aspect < 0.9 ? 1.7 : 1,
      far = 3.9 * this.zoom * wide * (1 + 0.55 * this.f * (1 - k)),
      close = lerp(0.62, 0.85, smoothstep(this.depth, 0.6, 1)) * this.zoom * wide,
      dist = Math.exp(lerp(Math.log(far), Math.log(close), k)),
      yaw = lerp(this.yaw, (this.yaw - 0.72) * 0.7 + 0.22, k),
      pitch = lerp(this.pitch, (this.pitch - 0.3) * 0.7 + 0.12, k);
    this.at(r, T).multiplyScalar(k);
    F.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.camera.position.copy(T).addScaledVector(F, dist);
    this.camera.up.set(-Math.sin(EL) * 0.35 * k * 0, 1, 0);
    this.camera.lookAt(T);
    const last = this.layers[this.layers.length - 1][1] / this.R;
    u.uOpen.value = smoothstep(this.depth, 1 - last - 0.06, 1 - last + 0.04) * k;
    u.uField.value = this.f * (this.way.field || 0);
    u.uWave.value = this.quakeAt < 0 ? -1 : (this.clock - this.quakeAt) * 0.17;
    if (u.uWave.value > 3.4) this.quakeAt = -1;
    u.uMark.value.copy(this.at(r, G)).setZ(0.004);
    u.uMarkK.value = k;
    this.aim(dt, time);
  }
  /** Where to write the names of the layers, in shares of the window. */
  labels() {
    const L = this.layers,
      k = 1 - smoothstep(this.k, 0.02, 0.4),
      out: { t: string; x: number; y: number; o: number }[] = [];
    if (k <= 0) return out;
    L.forEach(([n, km], i) => {
      const lo = L[i + 1]?.[1] ?? 0,
        last = i === L.length - 1,
        m = last ? 0.0 : (km + Math.max(lo, 0)) / 2 / this.R,
        a = 0.08 + i * 0.36;
      T.set(Math.cos(a) * m, Math.sin(a) * m, last ? lo : 0.01);
      if (last)
        T.set(0.35, 0.1, 0.5)
          .normalize()
          .multiplyScalar(km / this.R);
      T.project(this.camera);
      out.push({ t: n, x: (T.x - this.shift * 2) * 0.5 + 0.5, y: 0.5 - T.y * 0.5, o: k });
    });
    return out;
  }
}

const FRAG = /* glsl */ `
uniform sampler2D tMap; uniform float uR[5]; uniform int uK[5]; uniform vec3 uC[5],uAir,uSun,uMark; uniform int uN; uniform float uStar,uHasMap,uOpen,uField,uTilt,uWave,uMarkK,uLiquid;
float n4(vec3 p,float px){ float s=0.,a=.5,w=0.; for(int i=0;i<6;i++){ float k=1.-smoothstep(.25,.9,px); if(k<=0.) break; s+=a*k*(N3(p).r-.5); w+=a; p=p*2.17+.37; px*=2.17; a*=.62; } return s*2.; }
vec3 cel(vec3 p,float t){ vec3 i=floor(p); float a=9.,b=9.,id=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 c=i+vec3(x,y,z), h=h3(c), o=c+.5+.36*sin(t+6.283*h)-p; float d=dot(o,o); if(d<a){ b=a; a=d; id=h.x; } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
/** What a layer looks like at a point inside. px is the width of a pixel there. */
vec3 stuff(int kind,vec3 c,vec3 p,float r,float lo,float hi,float px,out float glow){
  vec3 d=p/max(r,1e-4); float t=clamp((hi-r)/max(hi-lo,1e-4),0.,1.), T=uTime; glow=0.;
  if(kind==0){ float bed=n4(vec3(d*9.+n4(d*30.,px*4.)*.3),px*4.); float s=sin((r*900.+bed*26.)); float g=n4(p*160.,px*160.*.03); return c*(.75+.25*s*smoothstep(.004,.0005,px)+bed*.9+g*.7)*mix(vec3(1.),vec3(1.5,.75,.45),t*t); }
  if(kind==1){ // slow convection: plumes rise, slabs sink
    vec3 w=vec3(N3(d*1.7+3.).r,N3(d*1.7+7.).r,N3(d*1.7+11.).r)-.5; float up=n4(d*4.2+w*1.3+vec3(0.,0.,r*.7),px*.6), pl=smoothstep(.10,.42,up)*smoothstep(-.05,.35,1.-t+up*.6)+smoothstep(.05,.0,abs(up-.05))*0.; float sl=smoothstep(.12,.40,-up)*smoothstep(1.05,.45,t);
    float f=n4(p*11.+w*2.+d*T*-.012,px*11.*.1), g=n4(p*70.+d*T*-.03,px*70.*.05); float crack=pow(1.-min(1.,abs(n4(p*17.+w*4.+d*T*-.008,px*17.*.1))*5.),5.); glow=(pl*.55+crack*.30*(.3+t))*(.4+t*.9);
    return c*(.62+.35*t)*(1.+f*1.1+g*.55)*(1.-sl*.55)+vec3(1.,.36,.07)*glow*.9; }
  if(kind==2){ vec3 q=p*3.2; vec3 w=vec3(N3(q*.7+T*.012).r,N3(q*.7+5.-T*.010).r,N3(q*.7+9.+T*.008).r)-.5; float f=n4(q+w*2.4+vec3(T*.02,0.,0.),px*3.2*.15), v=n4(q*3.1+w*5.-vec3(0.,T*.05,0.),px*10.*.15); float fil=pow(1.-min(1.,abs(f*1.3+v*.35)*2.6),4.); glow=.35+fil*.95; return c*(.55+f*.9+v*.6+fil*1.25+t*.2); }
  if(kind==3){ vec3 k=cel(p*13.+n4(p*5.,px*2.)*.6,0.); float edge=smoothstep(.0,.10,k.y-k.x), g=n4(p*60.,px*60.*.05), grain=sin(dot(p,normalize(h3(vec3(k.z*91.))-.5))*170.)*smoothstep(.008,.001,px); glow=.55; return c*vec3(1.05,.72,.46)*(.50+.40*k.z+.07*grain+g*.3)*mix(1.6,1.,edge)*(.8+.35*t); }
  if(kind==4){ float band=n4(vec3(d.x*1.5,p.y*9.,d.z*1.5)+vec3(T*.006,0.,0.),px*2.), f=n4(p*vec3(9.,24.,9.)+vec3(T*.02,0.,0.),px*20.*.1); vec3 lo2=mix(c,vec3(dot(c,vec3(.33)))*vec3(.62,.60,.62),t*.8); return lo2*(.42+.55*(1.-t)+band*.9+f*.45)*(1.-.25*t); }
  if(kind==5){ vec3 q=p*4.; float w=n4(q*.6+T*.01,px), f=n4(q*vec3(1.,2.4,1.)+w*2.5+vec3(T*.03,0.,0.),px*4.*.15), v=n4(q*6.+f*3.-T*.03,px*24.*.1); float sheen=pow(1.-min(1.,abs(f+v*.25)*2.2),6.), arc=pow(1.-min(1.,abs(n4(q*2.3+vec3(0.,T*.09,T*.05),px*9.*.1))*7.),9.)*step(.62,N3(vec3(floor(T*5.)*.13,q.xy*.4)).r); glow=sheen*.4+arc; return c*(.42+.5*f+.35*v+.2*t)+vec3(.62,.80,1.)*sheen*.55+vec3(.72,.82,1.)*arc*1.6; }
  if(kind==6){ float f=n4(p*5.+T*.006,px*5.*.12), g=n4(p*26.+f*3.,px*26.*.08); float mixr=smoothstep(.0,.75,t+f*.8); glow=.15+.55*t; return mix(vec3(.33,.38,.44),c*1.25,mixr)*(.55+.55*t+f*.55+g*.5)+vec3(1.,.45,.15)*t*t*.35; }
  if(kind==7){ vec3 q=p*5.; float w=n4(q*.8+T*.012,px*4.*.2), f=n4(q*1.7+w*3.-vec3(0.,T*.03,0.),px*8.*.12); vec3 k=cel(p*46.+vec3(0.,0.,0.)-d*T*-.20,T*.0); float gem=smoothstep(.16,.05,k.x)*step(.80,k.z)*smoothstep(.25,.55,t)*smoothstep(.02,.004,px); float ca=pow(1.-min(1.,abs(f)*3.),5.); glow=ca*.25+gem+t*.2; return c*(.55+.6*f+.4*w+ca*.7)*mix(1.25,.85,t)+vec3(.85,.95,1.)*gem*1.6+vec3(.9,.45,.2)*t*t*.18; }
  if(kind==8){ // boiling gas: cells grow with depth
    float s=mix(46.,9.,pow(t,.45)); vec3 k=cel(d*mix(20.,7.,t)+vec3(0.,0.,r*9.)-d*0.+vec3(0.,T*.02,0.),T*.35); float up=smoothstep(.02,.5,k.y-k.x), f=n4(p*s*.6-d*T*.10*(up-.4),px*s*.1); glow=.5+up*.4; return mix(vec3(.75,.13,.02),vec3(1.,.60,.16),clamp(up*.75+f*1.1+t*.25,0.,1.))*(.62+up*.55+f*.7)*1.15; }
  if(kind==9){ float ry=n4(vec3(d*30.),px*10.)*.5+n4(d*90.,px*40.)*.3, f=n4(p*9.-d*T*.02,px*2.); vec3 q=p*34.; vec3 i=floor(q), h=h3(i+floor(T*1.7+h3(i).x)*.37); float ph=length(q-i-.15-.7*h); float dot2=exp(-ph*ph*70.)*step(.55,h.y)*smoothstep(.03,.006,px); glow=.45+dot2; return mix(vec3(.92,.36,.05),vec3(1.,.62,.20),t)*(.40+.26*t+ry*.55+f*.5)+vec3(1.,.92,.7)*dot2*1.3; }
  float f=n4(p*12.+T*.03,px*3.); vec3 q=p*60.; vec3 i=floor(q), h=h3(i); float ph=fract(T*(.35+.5*h.x)+h.y), sp=length(q-i-.2-.6*h.yzx); float fl=exp(-sp*sp*26.)*smoothstep(0.,.05,ph)*exp(-ph*9.)*step(.35,h.z); glow=1.+fl; return mix(vec3(1.,.64,.22),vec3(1.,.82,.46),t)*(.85+.4*t+f*.9)+vec3(.8,.9,1.)*fl*3.6;
}
vec3 inner(vec3 p,float px,out float glow){ float r=length(p); int k=0; for(int i=0;i<5;i++) if(i<uN&&r<=uR[i]) k=i; float lo=0., hi=1.; vec3 c=vec3(1.); int kind=0; for(int i=0;i<5;i++) if(i==k){ hi=uR[i]; c=uC[i]; kind=uK[i]; } for(int i=1;i<5;i++) if(i==k+1&&i<uN) lo=uR[i];
  bool soft=kind==6||(kind==5&&uN==3); vec3 col=stuff(kind,c,p,r,lo,hi,px,glow);
  for(int i=1;i<5;i++) if(i<uN){ float e=abs(r-uR[i]); bool fz=uK[i]==6; float w=fz?.05:max(px*1.4,.0016); float ln=exp(-pow(e/w,2.)); if(!fz){ col=mix(col,uC[i]*1.7+.08,ln*.55); col+=uC[i]*exp(-e*34.)*step(uR[i],r)*.35*(uK[i]==2||uK[i]==3?1.:.35); } }
  if(uWave>=0.&&uStar<.5){ vec3 s=normalize(vec3(.72,.69,.02)); float d1=length(p-s); float a1=exp(-pow((d1-uWave)/.013,2.))+.5*exp(-pow((d1-uWave+.05)/.018,2.)); float rc=uLiquid; vec3 v=normalize(p-s); float b=-dot(s,v), m=length(s+v*b); float blocked=(r<rc||(m<rc&&d1>b))?0.:1.; float dw=uWave*.56, a2=(exp(-pow((d1-dw)/.013,2.))+.5*exp(-pow((d1-dw+.045)/.018,2.)))*blocked; float fade=exp(-uWave*.45); col+=(vec3(.55,.85,1.)*a1+vec3(1.,.85,.35)*a2)*1.6*fade; }
  return col; }
void main(){
  vec3 o=uCam,d=ray(),col=sky(d)*.55; float tan1=uTan.y*.0016; vec2 s=sph(o,d,1.); float th=1e9, glow=0.; float rl=0.; for(int i=0;i<5;i++) if(i==uN-1) rl=uR[i]; vec3 hot=vec3(1.); for(int i=0;i<5;i++) if(i==uN-1) hot=uC[i];
  if(s.x<1e8&&s.y>0.){ float t0=max(s.x,0.); vec3 p=o+d*t0; bool wedge=p.x>0.&&p.z>0.;
    if(!wedge){ vec3 n=normalize(p); th=t0; vec2 uv=vec2(atan(-n.z,n.x)/(2.*PI)+.5+uTime*.0,asin(clamp(n.y,-1.,1.))/PI+.5); vec3 c=uHasMap>.5?textureGrad(tMap,uv,dFdx(n.xy)*.2,dFdy(n.xy)*.2).rgb:mix(vec3(.80,.60,.33),vec3(.98,.90,.72),smoothstep(.3,.7,fb(n*vec3(1.,3.,1.)+uTime*.003))); float mu=dot(n,uSun), nv=max(-dot(n,d),0.); if(uStar>.5){ c=c*(1.5*pow(nv,.5)+.25); glow=1.; } else { c=c*(max(mu,0.)*1.5+.035)*vec3(1.,.97,.93); c+=uAir*pow(1.-nv,3.)*smoothstep(-.2,.5,mu)*.8; } col=c; }
    else { // inside the open quarter: two flat faces and what is left whole
      float best=1e9; int face=0; if(d.x<0.){ float t=-o.x/d.x; vec3 q=o+d*t; if(t>t0-1e-4&&q.z>0.&&dot(q,q)<1.) { best=t; face=1; } } if(d.z<0.){ float t=-o.z/d.z; vec3 q=o+d*t; if(t>t0-1e-4&&q.x>0.&&dot(q,q)<1.&&t<best){ best=t; face=2; } }
      vec2 b=sph(o,d,rl*sqrt(1.-uOpen)*step(uOpen,.985)); if(b.x>0.&&b.x<best&&b.x<1e8){ best=b.x; face=3; }
      if(best<1e8){ th=best; vec3 q=o+d*best; float px=best*tan1*2.; col=inner(face==3?normalize(q)*min(length(q),rl*.9995):q,px,glow); float r=length(q); if(face==3){ float nv=max(-dot(normalize(q),d),0.); col*=.45+.65*nv; col+=hot*pow(1.-nv,3.)*.22; } else { float ao=face==1?q.z:q.x; col*=mix(.62,1.,smoothstep(0.,.22,ao)); float bl=exp(-max(r-rl,0.)*2.6)*(1.-uOpen*.6); col+=hot*vec3(1.,.75,.45)*bl*.09*(uK[uN>2?2:0]==4?0.4:1.); if(uStar<.5) col*=.92+.25*max(dot(face==1?vec3(1.,0.,0.):vec3(0.,0.,1.),uSun),0.); } }
      else { vec2 z=vec2(s.y); vec3 q=o+d*s.y; if(!(q.x>0.&&q.z>0.)){ th=s.y; } } }
  }
  float bb=length(o-d*dot(o,d)), tc=-dot(o,d); // light of the centre, scattered in the opening
  if(th>1e8||(o+d*th).x>-.001) col+=hot*vec3(1.,.72,.42)*(.06*exp(-bb*bb*9.)+.03*exp(-bb*3.))*(uStar>.5?1.3:.6)*(1.-uMarkK*.75);
  if(th>1e8){ float h=max(bb-1.,0.); if(uStar>.5) col+=vec3(1.,.45,.13)*(.5*exp(-h*14.)+.09*exp(-h*2.6))*(.55+.9*fb(normalize(o+d*tc)*2.+h-uTime*.01)); else { vec3 n=normalize(o+d*tc); col+=uAir*exp(-h*42.)*.75*smoothstep(-.35,.5,dot(n,uSun)); } }
  if(uField>.003){ // magnetic field lines of a tilted bar magnet
    vec2 v=sph(o,d,3.1); float a=max(v.x,0.), e=min(v.y,th); if(e>a){ int n=uSteps+20; float ds=(e-a)/float(n), t=a+ds*ign(); vec3 ax=vec3(sin(uTilt)*.7,cos(uTilt),sin(uTilt)*-.7); vec3 e1=normalize(cross(ax,vec3(.3,.1,1.))), e2=cross(ax,e1), sum=vec3(0.); for(int i=0;i<n;i++){ vec3 p=o+d*t; float r=length(p); if(r>.36){ float c=dot(p,ax)/r, s2=max(1.-c*c,1e-4), L=r/s2, ph=atan(dot(p,e2),dot(p,e1)); float ll=log(L)*4.2, k=abs(fract(ll)-.5), la=floor(ll); float w=ds*1.1+.012; float dl=k*r/4.2, dp=abs(fract(ph*12./(2.*PI)+la*.5)-.5)*r*sqrt(s2)*2.*PI/12.; float g=exp(-pow(dl/w,2.)-pow(dp/w,2.)); float run=.45+.9*pow(.5+.5*sin(asin(clamp(c,-1.,1.))*7.-uTime*1.6+la),3.); sum+=mix(vec3(.30,.62,1.),vec3(.55,1.,.85),run*.6)*g*run*smoothstep(3.05,2.2,r)*smoothstep(4.6,2.,L)*ds/w; } t+=ds; } col+=sum*uField*.075; } }
  if(uMarkK>.01){ vec3 v=uMark-o; float t=dot(v,d); vec3 q=o+d*t-uMark; float r=length(q)/max(t,.01); col+=uMarkK*(vec3(.7,.92,1.)*exp(-pow(r/.0045,2.))*2.6+vec3(.35,.65,1.)*exp(-pow((r-.022-.006*sin(uTime*2.))/.0018,2.))*.9); }
  gl_FragColor=vec4(max(col,0.),uAlpha);
}`;
