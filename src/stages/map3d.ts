import * as THREE from 'three';
import { earthPhoto, empty, isLand, landAt, nearAt, PHOTO_TOP, sameLook, worldPhoto } from '../lib/earthpics';
import { sharper } from '../lib/finer';
import type { Stage } from '../lib/pipeline';
import { Sky } from '../lib/sky';
import type { MapWorld } from '../data/mapplaces';
import { City } from './city';
import { Forest } from './forest';
import { gentle } from '../lib/gentle';
import { CUBIC } from '../lib/cubic';
import { Dive, guestMesh, type Guest, type Hit } from './mapfun';

const RAD = Math.PI / 180,
  PI = Math.PI,
  clamp = THREE.MathUtils.clamp,
  lerp = THREE.MathUtils.lerp,
  smooth = THREE.MathUtils.smoothstep,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
type V = [number, number, number];
export type Skin = 'photo' | 'today' | 'relief';
interface Def {
  name: string;
  km: number;
  /** Mercator squares, or squares of degrees. */ merc: boolean;
  img: (z: number, x: number, y: number, skin: Skin) => string;
  top: number;
  topToday?: number;
  dem: (z: number, x: number, y: number) => string;
  demTop: number;
  /** Turns a pixel into metres. */ metres: (r: number, g: number, b: number) => number;
  soft?: boolean;
  low: number;
  high: number;
  air?: V;
  haze?: V;
  /** Texts and their links by turns. The first pair is the map, the others are the pictures. */ credit: string[];
  base: string;
  tone: number;
  tint?: V;
  /** The closest useful view, in km. */ near: number;
}
const trek = (b: string, l: string, z: number, y: number, x: number, e: string) =>
  `https://trek.nasa.gov/tiles/${b}/EQ/${l}/1.0.0/default/default028mm/${z}/${y}/${x}.${e}`;
const day = () => new Date(Date.now() - 1.3 * 864e5).toISOString().slice(0, 10);
export const MAPS: Record<MapWorld, Def> = {
  earth: {
    name: 'Earth',
    km: 6371,
    merc: true,
    img: (z, x, y, s) =>
      s === 'today' && z <= 9
        ? `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${day()}/GoogleMapsCompatible_Level9/${z}/${y}/${x}.jpg`
        : earthPhoto(z, x, y),
    top: PHOTO_TOP,
    dem: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
    demTop: 13,
    metres: (r, g, b) => r * 256 + g + b / 256 - 32768,
    low: 0,
    high: 6000,
    air: [0.3, 0.55, 1],
    haze: [0.62, 0.74, 0.92],
    credit: [
      '© OpenStreetMap, OpenFreeMap, OpenMapTiles; Mapzen',
      'https://www.openstreetmap.org/copyright',
      'EOxCloudless',
      'https://cloudless.eox.at',
      ' by ',
      '',
      'EOX IT Services GmbH',
      'https://eox.at',
      ' (Contains modified Copernicus Sentinel data 2024)',
      '',
    ],
    base: 'earth',
    tone: 1.06,
    near: 0.35,
  },
  moon: {
    name: 'The Moon',
    km: 1737.4,
    merc: false,
    img: (z, x, y) => trek('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', z, y, x, 'jpg'),
    top: 8,
    dem: (z, x, y) => trek('Moon', 'LRO_LOLA_DEM_Global_128ppd_v04', z, y, x, 'png'),
    demTop: 5,
    metres: (r) => -9130 + r * 78.1,
    soft: true,
    low: -7000,
    high: 8000,
    credit: ['NASA Moon Trek: LRO camera and laser heights', 'https://trek.nasa.gov/moon/'],
    base: 'moon',
    tone: 1.5,
    near: 1.2,
  },
  mars: {
    name: 'Mars',
    km: 3389.5,
    merc: false,
    img: (z, x, y) => trek('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', z, y, x, 'jpg'),
    top: 7,
    dem: (z, x, y) => trek('Mars', 'Mars_MGS_MOLA_DEM_mosaic_global_463m_8', z, y, x, 'png'),
    demTop: 5,
    metres: (r) => -8200 + r * 115.3,
    soft: true,
    low: -7000,
    high: 14000,
    air: [0.62, 0.42, 0.28],
    haze: [0.8, 0.62, 0.46],
    credit: ['NASA Mars Trek: Viking pictures, MOLA laser heights', 'https://trek.nasa.gov/mars/'],
    base: 'mars',
    tone: 1.15,
    near: 2,
  },
  mercury: {
    name: 'Mercury',
    km: 2439.7,
    merc: false,
    img: (z, x, y) =>
      trek('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', z, y, x, 'jpg'),
    top: 7,
    dem: (z, x, y) => trek('Mercury', 'Mercury_Messenger_USGS_DEM_Global_665m_v2', z, y, x, 'png'),
    demTop: 5,
    metres: (r) => -5380 + r * 38.7,
    soft: true,
    low: -4500,
    high: 3500,
    credit: ['NASA Mercury Trek: MESSENGER pictures and heights', 'https://trek.nasa.gov/mercury/'],
    base: 'mercury',
    tone: 1.35,
    near: 2,
  },
  venus: {
    name: 'Venus',
    km: 6051.8,
    merc: false,
    img: (z, x, y) => trek('Venus', 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', z, y, x, 'png'),
    top: 4,
    dem: () => '',
    demTop: 0,
    metres: () => 0,
    low: 0,
    high: 1,
    air: [0.95, 0.62, 0.25],
    haze: [0.93, 0.68, 0.38],
    credit: [
      'NASA Venus Trek: Magellan radar, coloured like the pictures of the Venera landers',
      'https://trek.nasa.gov/venus/',
    ],
    base: 'callisto',
    tone: 1.05,
    near: 160,
  },
  europa: {
    name: 'Europa',
    km: 1560.8,
    merc: false,
    img: (z, x, y) => trek('Europa', 'Europa_Voyager_GalileoSSI_global_mosaic_500m', z, y, x, 'png'),
    top: 5,
    dem: () => '',
    demTop: 0,
    metres: () => 0,
    low: 0,
    high: 1,
    credit: ['NASA Europa Trek: Voyager and Galileo pictures', 'https://trek.nasa.gov/europa/'],
    base: 'europa',
    tone: 1.15,
    tint: [1.04, 0.97, 0.86],
    near: 40,
  },
  ganymede: {
    name: 'Ganymede',
    km: 2634.1,
    merc: false,
    img: (z, x, y) => trek('Ganymede', 'Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m', z, y, x, 'png'),
    top: 4,
    dem: () => '',
    demTop: 0,
    metres: () => 0,
    low: 0,
    high: 1,
    credit: ['NASA Trek: Voyager and Galileo pictures', 'https://trek.nasa.gov/'],
    base: 'ganymede',
    tone: 1.25,
    near: 90,
  },
  callisto: {
    name: 'Callisto',
    km: 2410.3,
    merc: false,
    img: (z, x, y) => trek('Callisto', 'Callisto_Voyager_GalileoSSI_global_mosaic_1km', z, y, x, 'png'),
    top: 5,
    dem: () => '',
    demTop: 0,
    metres: () => 0,
    low: 0,
    high: 1,
    credit: ['NASA Trek: Voyager and Galileo pictures', 'https://trek.nasa.gov/'],
    base: 'callisto',
    tone: 1.7,
    tint: [1, 0.94, 0.86],
    near: 70,
  },
  ceres: {
    name: 'Ceres',
    km: 469.7,
    merc: false,
    img: (z, x, y) => trek('Ceres', 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', z, y, x, 'jpg'),
    top: 5,
    dem: () => '',
    demTop: 0,
    metres: () => 0,
    low: 0,
    high: 1,
    credit: ['NASA Ceres Trek: Dawn pictures (DLR)', 'https://trek.nasa.gov/ceres/'],
    base: 'callisto',
    tone: 1.25,
    near: 9,
  },
  vesta: {
    name: 'Vesta',
    km: 262.7,
    merc: false,
    img: (z, x, y) => trek('Vesta', 'Vesta_Dawn_FC_HAMO_Mosaic_Global_74ppd', z, y, x, 'jpg'),
    top: 6,
    dem: (z, x, y) => trek('Vesta', 'Vesta_Dawn_HAMO_DTM_DLR_Global_48ppd', z, y, x, 'png'),
    demTop: 5,
    metres: (r) => -22300 + r * 162,
    soft: true,
    low: -22000,
    high: 19000,
    credit: ['NASA Vesta Trek: Dawn pictures and heights (DLR)', 'https://trek.nasa.gov/vesta/'],
    base: 'callisto',
    tone: 2.3,
    tint: [1, 0.96, 0.9],
    near: 2,
  },
};
export const latOf = (d: Def, z: number, v: number) =>
    d.merc ? Math.atan(Math.sinh(PI * (1 - (2 * v) / 2 ** z))) : PI / 2 - (v * PI) / 2 ** z,
  lonOf = (d: Def, z: number, u: number) => (d.merc ? (u / 2 ** z) * 2 * PI - PI : (u * PI) / 2 ** z - PI);
export const rowOf = (d: Def, z: number, la: number) =>
    d.merc
      ? ((1 - Math.asinh(Math.tan(clamp(la, -1.484, 1.484))) / PI) / 2) * 2 ** z
      : ((PI / 2 - la) * 2 ** z) / PI,
  colOf = (d: Def, z: number, lo: number) =>
    d.merc ? ((lo + PI) / (2 * PI)) * 2 ** z : ((lo + PI) * 2 ** z) / PI;
const at = (la: number, lo: number, r = 1): V => {
  const c = Math.cos(la);
  return [c * Math.sin(lo) * r, Math.sin(la) * r, c * Math.cos(lo) * r];
};

const N = 32;
interface Tile {
  z: number;
  x: number;
  y: number;
  key: string;
  c: V;
  r: number;
  size: number;
  kids: Tile[] | null;
  up: Tile | null;
  state: 0 | 1 | 2 | 3;
  mesh: THREE.Mesh | null;
  tex: THREE.Texture | null;
  age: number;
  seen: number;
  first: number;
  lo: number;
  hi: number;
  flat?: boolean;
  tries?: number;
}

const SHADE = /* glsl */ `${CUBIC}
uniform sampler2D tM,tP; uniform vec4 uPq; uniform vec3 uSun,uAir,uHaze; uniform float uAge,uSea,uSeaOn,uFloor,uRelief,uLow,uHigh,uTone,uKm,uAlt,uLines,uTime,uAirOn,uShade,uGrid,uFine; uniform vec3 uTint,uHit; uniform vec4 uHitR; varying vec2 vUv; varying float vH; varying vec3 vN,vUp,vV;
vec3 ramp(float t){ vec3 c=mix(vec3(.10,.30,.16),vec3(.36,.52,.24),smoothstep(0.,.12,t)); c=mix(c,vec3(.78,.70,.42),smoothstep(.10,.32,t)); c=mix(c,vec3(.58,.36,.22),smoothstep(.30,.58,t)); c=mix(c,vec3(.52,.46,.44),smoothstep(.55,.78,t)); return mix(c,vec3(.96,.97,1.),smoothstep(.76,.98,t)); }
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
float grain(vec3 p){ return vn(p)*.5+vn(p*2.7+5.)*.3+vn(p*7.3+1.)*.2; }
/* Where a picture has fewer dots than the screen, it is enlarged along smooth curves and made crisp again */
vec3 big(sampler2D t,vec2 uv,vec2 dx,vec2 dy,out float px){ float s=float(textureSize(t,0).x); px=max(length(dx),length(dy))*s; vec3 a=textureGrad(t,uv,dx,dy).rgb; if(px>1.15) return a; return mix(crisp(t,uv,1.15).rgb,a,smoothstep(.95,1.15,px)); }
void main(){ vec3 n=normalize(vN), up=normalize(vUp); vec2 dU=dFdx(vUv), dW=dFdy(vUv); float px=1., p2; vec3 c=big(tM,vUv,dU,dW,px); if(uAge<1.) c=mix(big(tP,vUv*uPq.xy+uPq.zw,dU*uPq.xy,dW*uPq.xy,p2),c,uAge); if(uAge<.5) px=p2;
  if(uFine<.5&&px<.75){ float k=smoothstep(.75,.2,px), g=vn(vec3(vUv*256.,3.))*.5+vn(vec3(vUv*640.,7.))*.5-.5; float soft1=smoothstep(.02,.10,max(c.g-c.b,c.r-c.b)); c*=1.+g*k*mix(.10,.42,soft1); }
  c*=uTone*uTint; { float g=dot(c,vec3(.3,.6,.1)); c=max(mix(vec3(g),c,1.12),0.); } float d=length(vV);
  float mu=dot(up,uSun), day=smoothstep(-.10,.14,mu); float sh=max(dot(n,uSun),0.), flat1=max(mu,.0);
  if(uRelief>.5){ c=uAirOn>.5&&uAir.b>.8&&vH<1.?mix(vec3(.05,.13,.27),vec3(.16,.36,.52),smoothstep(-6000.,0.,vH)):ramp(clamp((vH-uLow)/(uHigh-uLow),0.,1.)); }
  else if(uFloor>.5&&vH<-1.){ vec3 s=mix(vec3(.02,.05,.16),vec3(.10,.42,.55),smoothstep(-8000.,-60.,vH)); c=mix(s,c,smoothstep(-120.,0.,vH)); }
  else if(uSeaOn>.5&&vH<0.&&vH>uSea) c=mix(vec3(.46,.42,.28),vec3(.62,.56,.40),smoothstep(-120.,0.,vH));
  // Where the pictures from the probes run out of points, seeded grain takes over
  if(uFine>.01){ float px=max(d*.0011,2e-6); for(int k=0;k<5;k++){ float f=k==0?900.:k==1?5200.:k==2?26000.:k==3?130000.:520000.; float w=uFine*smoothstep(.55,.12,px*f*2.7)*(k==0?.35:k==1?.42:.48); if(w<.01) continue; vec3 q=vUp*f; float e=.35, a=grain(q); vec3 gr=vec3(grain(q+vec3(e,0.,0.))-a,grain(q+vec3(0.,e,0.))-a,grain(q+vec3(0.,0.,e))-a)/e; gr-=up*dot(up,gr); n=normalize(n-gr*w*1.5); c*=1.+(a-.5)*w*1.1; } sh=max(dot(n,uSun),0.); }
  if(uHitR.x>0.||uHitR.y>0.||uHitR.w>0.){ float q=length(vUp-uHit), w=fwidth(q)*1.4; vec3 dirc=normalize(vUp-uHit+1e-9); if(q<uHitR.x*1.5){ float z=q/uHitR.x; n=normalize(n+dirc*(z<1.?-.55*z:.4*exp(-(z-1.)*5.))); sh=max(dot(n,uSun),0.); c=mix(c,vec3(.13,.10,.085),smoothstep(1.5,.85,z)); c+=vec3(1.,.28,.05)*smoothstep(.45,.0,z)*.5; } else { c=mix(c,vec3(.20,.09,.05),.62*smoothstep(uHitR.y,uHitR.y*.6,q)); c=mix(c,vec3(.55,.22,.10),.30*step(q,uHitR.z)); c=mix(c,vec3(.75,.62,.30),.12*step(q,uHitR.w)); } for(int k=0;k<4;k++){ float r=k==0?uHitR.x:k==1?uHitR.y:k==2?uHitR.z:uHitR.w; if(r>0.) c=mix(c,k==3?vec3(1.,.9,.55):k==2?vec3(1.,.55,.25):vec3(1.,.25,.12),.85*(1.-smoothstep(w,w*2.,abs(q-r)))); } }
  bool wet=uSeaOn>.5&&vH<uSea; float lit=mix(1.,(.30+.95*sh)/(.30+.95*max(flat1,.25)),uShade); if(wet){ float dp=clamp((uSea-vH)/70.,0.,1.); c=mix(vec3(.12,.40,.48),vec3(.03,.14,.28),dp)*(.96+.04*sin(uTime*1.7+vUv.x*900.)*sin(uTime*1.3+vUv.y*700.)); if(vH>0.) c=mix(c,vec3(.20,.48,.62),.35); lit=1.; }
  c*=lit*mix(vec3(.030,.038,.060)*1.6,vec3(1.),day)*(uAirOn>.5?1.:(.35+.75*max(mu,0.)));
  if(uLines>.5&&!wet){ float st=uAlt>400.?1000.:uAlt>60.?500.:uAlt>12.?100.:20.; float f=vH/st, w=fwidth(f); float l=1.-smoothstep(0.,1.4,abs(fract(f-.5)-.5)/max(w,1e-5)); float m=1.-smoothstep(0.,1.6,abs(fract(f/5.-.5)-.5)/max(w/5.,1e-5)); if(w<.4) c=mix(c,vec3(1.,.93,.78),clamp(l*.35+m*.45,0.,.75)); }
  if(uAirOn>.5){ float km=d*uKm; float low=exp(-uAlt/28.); float hz=1.-exp(-pow(km/(55.+uAlt*7.),1.25)); vec3 V=normalize(-vV); float rim=pow(max(1.-max(dot(up,V),0.),0.),3.); c=mix(c,uHaze*(.06+.94*day)*vec3(.86,.93,1.),clamp(hz*low*.92,0.,.95)); c=mix(c,uAir*(.12+.95*day),clamp(rim*.55*(1.-low),0.,1.)); }
  gl_FragColor=vec4(c,1.); }`;
const VERT = /* glsl */ `attribute vec3 up; attribute vec2 slope; attribute float h; uniform float uEx,uR1,uSea,uSeaOn,uFloor,uHitD; uniform vec3 uHit; uniform vec4 uHitR; varying vec2 vUv; varying float vH; varying vec3 vN,vUp,vV; void main(){ vUv=uv; vH=h; vUp=up; float hh=uFloor>.5||uR1<0.?h:max(h,0.); if(uSeaOn>.5) hh=max(h,uSea); if(uHitR.x>0.){ float z=length(up-uHit)/uHitR.x; if(z<2.4) hh+=uHitD*(z<1.?z*z*1.2-1.:.2*exp(-(z-1.)*4.)); } vec3 p=position+up*(hh*uEx/abs(uR1)); vec3 e=normalize(cross(vec3(0.,1.,0.),up)+vec3(1e-6,0.,0.)), n=cross(up,e); float k=(uSeaOn>.5&&h<uSea)||(uFloor<.5&&uR1>0.&&h<0.)?0.:uEx; vN=normalize(up-(e*slope.x+n*slope.y)*k); vec4 w=modelMatrix*vec4(p,1.); vV=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;

/** The round world from space down to its mountains, drawn from public pictures and measured heights. */
export class Map3D implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.01, 40);
  exposure = 1;
  bloom = 0.12;
  tone = 0.25;
  overlay = null;
  world: MapWorld = 'earth';
  def = MAPS.earth;
  skin: Skin = 'photo';
  lat = 0.4;
  lon = 1.57;
  dist = 2.6;
  head = 0;
  tilt = 0;
  private goal = { lat: 0.4, lon: 1.57, dist: 2.6, head: 0, tilt: 0 };
  private flight: {
    t: number;
    dur: number;
    a: { lat: number; lon: number; dist: number; head: number; tilt: number };
    b: { lat: number; lon: number; dist: number; head: number; tilt: number };
    up: number;
  } | null = null;
  private hands = false;
  detail = 1;
  px = 1;
  split = 260;
  /** How much taller than life the mountains are. */ tall = 1.5;
  city: City;
  forest: Forest;
  private res = 1000;
  glide = false;
  orbit = false;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  mouse = { x: 0, y: 0 };
  onLeave: () => void = () => {};
  busy = 0;
  failed = 0;
  private asked = 0;
  hour = 10;
  private sunV: V = [1, 0, 0];
  private ground = 0;
  private roots: Tile[] = [];
  private live: Tile[] = [];
  private dems = new Map<
    string,
    { p: Promise<Float32Array | null>; d: Float32Array | null | undefined; t: number }
  >();
  private frame = 0;
  private queue: Tile[] = [];
  private running = 0;
  private cam: V = [0, 0, 3];
  private idx: THREE.BufferAttribute;
  private uvs: THREE.BufferAttribute;
  private sky = new Sky();
  private dome: THREE.Mesh;
  private rim: THREE.Mesh;
  private ball: THREE.Mesh;
  private balls = new Map<string, THREE.Texture>();
  private anis: number;
  private blank = (() => {
    const t = new THREE.DataTexture(new Uint8Array([40, 44, 50, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  })();
  u = {
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uAir: { value: new THREE.Vector3() },
    uHaze: { value: new THREE.Vector3() },
    uSea: { value: 0 },
    uSeaOn: { value: 0 },
    uFloor: { value: 0 },
    uRelief: { value: 0 },
    uLow: { value: 0 },
    uHigh: { value: 6000 },
    uTone: { value: 1 },
    uKm: { value: 6371 },
    uAlt: { value: 1000 },
    uLines: { value: 0 },
    uTime: { value: 0 },
    uAirOn: { value: 1 },
    uShade: { value: 0.75 },
    uGrid: { value: 0 },
    uEx: { value: 1 },
    uR1: { value: 6371000 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uFine: { value: 0 },
    uHit: { value: new THREE.Vector3(0, 1, 0) },
    uHitR: { value: new THREE.Vector4() },
    uHitD: { value: 0 },
  };
  constructor(renderer: THREE.WebGLRenderer) {
    this.city = new City(renderer, this.u, (z, x, y) => this.dem(z, x, y).p, pick);
    this.scene.add(this.city.group);
    this.forest = new Forest(
      this.u,
      (u) => grab(u, true),
      (z, x, y) =>
        MAPS.earth
          .img(z, x, y, 'photo')
          .split(' ')
          .filter((u) => !u.startsWith('sharper:'))
          .join(' '),
      (z, x, y) => this.dem(z, x, y).p,
      pick,
    );
    this.scene.add(this.forest.group);
    this.anis = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    const M = N + 1,
      I: number[] = [],
      uv = new Float32Array((M * M + 4 * M) * 2);
    for (let j = 0; j < M; j++)
      for (let i = 0; i < M; i++) {
        uv.set([i / N, j / N], (j * M + i) * 2);
        if (i < N && j < N) {
          const a = j * M + i;
          I.push(a, a + M, a + 1, a + 1, a + M, a + M + 1);
        }
      }
    const edge = (k: number, i: number) => (k === 0 ? i : k === 1 ? N * M + i : k === 2 ? i * M : i * M + N);
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < M; i++) {
        const o = M * M + k * M + i,
          e = edge(k, i);
        uv.set([uv[e * 2], uv[e * 2 + 1]], o * 2);
        if (i < N) {
          const a = e,
            b = edge(k, i + 1);
          I.push(a, b, o, b, o + 1, o, a, o, b, b, o, o + 1);
        }
      }
    this.idx = new THREE.BufferAttribute(new Uint16Array(I), 1);
    this.uvs = new THREE.BufferAttribute(uv, 2);
    this.scene.add(this.sky);
    this.sky.scale.setScalar(20);
    this.sky.uniforms.uGain.value = 0.8;
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(15, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...this.u,
          uUp: { value: new THREE.Vector3(0, 1, 0) },
          uK: { value: 0 },
          uDip: { value: 0 },
        },
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vD; uniform vec3 uUp,uSun,uAir,uHaze; uniform float uK,uDip; void main(){ vec3 d=normalize(vD); float y=max(dot(d,uUp)+uDip,0.), mu=max(dot(d,uSun),0.), day=smoothstep(-.12,.2,dot(uUp,uSun)); vec3 c=mix(uHaze*vec3(.86,.93,1.),uAir*.62,1.-exp(-y*3.4)); c+=vec3(1.,.9,.72)*(pow(mu,40.)*.35+pow(mu,900.)*4.); gl_FragColor=vec4(c*(.03+.97*day),uK*(.55+.45*exp(-y*2.))); }`,
      }),
    );
    this.dome.renderOrder = -15;
    this.dome.frustumCulled = false;
    this.scene.add(this.dome);
    this.rim = new THREE.Mesh(
      new THREE.SphereGeometry(1.018, 160, 100),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { ...this.u, uC: { value: new THREE.Vector3() }, uK: { value: 1 } },
        vertexShader: `varying vec3 vP; void main(){ vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `varying vec3 vP; uniform vec3 uC,uSun,uAir; uniform float uK; void main(){ vec3 d=normalize(vP); float b=dot(uC,d); vec3 q=d*b-uC; float h=(length(q)-1.)/.018; if(b<0.) discard; float day=smoothstep(-.3,.15,dot(normalize(q),uSun)); gl_FragColor=vec4(uAir*exp(-max(h,0.)*3.6)*smoothstep(1.,.7,h)*day*uK*1.25,1.); }`,
      }),
    );
    this.rim.frustumCulled = false;
    this.scene.add(this.rim);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.9965, 128, 80), new THREE.MeshBasicMaterial());
    this.ball.rotation.y = -PI / 2;
    this.ball.frustumCulled = false;
    this.ball.renderOrder = -5;
    this.scene.add(this.ball);
  }
  // --- worlds ----------------------------------------------------------------
  open(w: MapWorld, o: { lat?: number; lon?: number; dist?: number } = {}) {
    if (w !== this.world || !this.roots.length) {
      this.clear();
      this.city.clear();
      this.forest.clear();
      this.world = w;
      this.def = MAPS[w];
      if (w !== 'earth') this.skin = this.skin === 'today' ? 'photo' : this.skin;
      const d = this.def,
        u = this.u;
      u.uAirOn.value = d.air ? 1 : 0;
      u.uAir.value.set(...(d.air ?? [0, 0, 0]));
      u.uHaze.value.set(...(d.haze ?? [0, 0, 0]));
      u.uLow.value = d.low;
      u.uHigh.value = d.high;
      u.uTone.value = d.tone;
      u.uTint.value.set(...(d.tint ?? [1, 1, 1]));
      u.uFine.value = w === 'earth' ? 0 : 1;
      if (!d.demTop && this.skin === 'relief') this.skin = 'photo';
      this.clearFun();
      u.uKm.value = d.km;
      u.uR1.value = d.km * 1000 * (w === 'earth' ? 1 : -1);
      u.uSeaOn.value = 0;
      u.uFloor.value = 0;
      u.uRelief.value = this.skin === 'relief' ? 1 : 0;
      let t = this.balls.get(d.base);
      if (!t) {
        t = new THREE.TextureLoader().load(`./textures/${d.base}.jpg`);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        this.balls.set(d.base, t);
      }
      (this.ball.material as THREE.MeshBasicMaterial).map = t;
      (this.ball.material as THREE.MeshBasicMaterial).needsUpdate = true;
      this.plant();
    }
    if (o.lat !== undefined) {
      this.lat = this.goal.lat = o.lat * RAD;
      this.lon = this.goal.lon = o.lon! * RAD;
      this.dist = this.goal.dist = o.dist ?? 2.6;
      this.head = this.goal.head = 0;
      this.tilt = this.goal.tilt = 0;
      this.hands = false;
      this.flight = null;
    }
    this.glide = this.orbit = false;
  }
  private plant() {
    const d = this.def,
      z = d.merc ? 2 : 1,
      nx = d.merc ? 4 : 4,
      ny = d.merc ? 4 : 2;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) this.roots.push(this.tile(z, x, y, null));
  }
  clear() {
    const kill = (t: Tile) => {
      t.kids?.forEach(kill);
      this.drop(t);
    };
    this.roots.forEach(kill);
    this.roots = [];
    this.queue = [];
    this.dems.clear();
    this.failed = 0;
    this.asked = 0;
  }
  setSkin(s: Skin) {
    if (s === this.skin) return;
    const re = (s === 'today') !== (this.skin === 'today');
    this.skin = s;
    this.u.uRelief.value = s === 'relief' ? 1 : 0;
    if (re) {
      const kill = (t: Tile) => {
        t.kids?.forEach(kill);
        this.drop(t);
      };
      this.roots.forEach(kill);
      this.roots = [];
      this.queue = [];
      this.plant();
    }
  }
  private tile(z: number, x: number, y: number, up: Tile | null): Tile {
    const d = this.def,
      n = latOf(d, z, y),
      s = latOf(d, z, y + 1),
      w = lonOf(d, z, x),
      e = lonOf(d, z, x + 1),
      c = at((n + s) / 2, (w + e) / 2);
    let r = 0;
    for (const [a, b] of [
      [n, w],
      [n, e],
      [s, w],
      [s, e],
      [(n + s) / 2, w],
    ]) {
      const p = at(a, b);
      r = Math.max(r, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
    }
    return {
      z,
      x,
      y,
      key: `${z}/${x}/${y}`,
      c,
      r: r * 1.05 + 0.002 / 2 ** z,
      size: n - s,
      kids: null,
      up,
      state: 0,
      mesh: null,
      tex: null,
      age: 0,
      seen: 0,
      first: 0,
      lo: up?.lo ?? 0,
      hi: up?.hi ?? 0,
    };
  }
  private drop(t: Tile) {
    if (t.mesh) {
      this.scene.remove(t.mesh);
      const g = t.mesh.geometry;
      for (const k of ['position', 'up', 'slope', 'h']) g.deleteAttribute(k);
      g.dispose();
      (t.mesh.material as THREE.Material).dispose();
      t.mesh = null;
    }
    t.tex?.dispose();
    t.tex = null;
    t.state = t.state === 1 ? 3 : 0;
  }
  // --- heights ---------------------------------------------------------------
  private dem(z: number, x: number, y: number) {
    const k = `${z}/${x}/${y}`;
    let e = this.dems.get(k);
    if (e) {
      e.t = this.frame;
      return e;
    }
    const d = this.def;
    e = { t: this.frame, d: undefined, p: Promise.resolve(null) };
    const own = e;
    e.p = (async () => {
      const at = d.dem(z, x, y),
        b = at ? await grab(at) : null;
      if (!b) {
        own.d = null;
        return null;
      }
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(b, 0, 0, 256, 256);
      b.close();
      const q = g.getImageData(0, 0, 256, 256).data;
      let o = new Float32Array(65536);
      for (let i = 0; i < 65536; i++)
        o[i] =
          q[i * 4 + 3] < 128 && d.soft ? d.metres(0, 0, 0) : d.metres(q[i * 4], q[i * 4 + 1], q[i * 4 + 2]);
      if (d.soft) for (let n = 0; n < 2; n++) o = blur(o);
      else if (z >= 12) o = calm(o);
      own.d = o;
      return o;
    })();
    this.dems.set(k, e);
    if (this.dems.size > 160) {
      let old = '',
        t = 1e15;
      for (const [q, v] of this.dems)
        if (v.t < t && v.d !== undefined) {
          t = v.t;
          old = q;
        }
      this.dems.delete(old);
    }
    return e;
  }
  /** Height of the ground in metres, from the finest map that is loaded. */
  heightAt(la: number, lo: number) {
    const d = this.def;
    for (let z = d.demTop; z >= 0; z--) {
      const X = colOf(d, z, lo),
        Y = rowOf(d, z, la),
        e = this.dems.get(`${z}/${Math.floor(X)}/${Math.floor(Y)}`);
      if (e?.d) return pick(e.d, (X % 1) * 256, (Y % 1) * 256);
    }
    return 0;
  }
  private async build(t: Tile) {
    t.state = 1;
    this.running++;
    const d = this.def,
      back = d.merc ? 2 : 2,
      hz = clamp(t.z - back, 0, d.demTop),
      k = 2 ** (t.z - hz),
      hx = Math.floor(t.x / k),
      hy = Math.floor(t.y / k);
    if (!t.tries) this.asked++;
    const at0 = d.img(t.z, t.x, t.y, this.skin),
      n0 = t.tries ?? 0,
      [b, H] = await Promise.all([grab(at0, false, n0 > 2).catch(() => null), this.dem(hz, hx, hy).p]);
    this.running--;
    if ((t.state as number) !== 1 || this.def !== d) {
      b?.close();
      return;
    }
    if (!b && (n0 < 3 || t.z < 10) && at0.split(' ').some((u) => late.has(u))) {
      if (!n0) this.failed++;
      t.tries = n0 + 1;
      setTimeout(
        () => {
          if (t.state === 1) t.state = 0;
        },
        Math.min(5000, 900 * (n0 + 1)),
      );
      return;
    }
    /* the coarser piece stays until all four finer ones are here */ if (n0) {
      this.failed = Math.max(0, this.failed - 1);
      t.tries = 0;
    }
    const none = !b && !!t.up && t.z > 9;
    if (!b && !none) {
      t.state = 3;
      this.failed++;
      return;
    }
    const M = N + 1,
      S = M * M + 4 * M,
      P = new Float32Array(S * 3),
      U = new Float32Array(S * 3),
      L = new Float32Array(S * 2),
      A = new Float32Array(S),
      n2 = 256 / k,
      ox = (t.x - hx * k) * n2,
      oy = (t.y - hy * k) * n2,
      G = new Float32Array((M + 2) * (M + 2));
    let lo = 1e9,
      hi = -1e9;
    if (H)
      for (let j = -1; j <= M; j++)
        for (let i = -1; i <= M; i++)
          G[(j + 1) * (M + 2) + i + 1] = (k >= 4 ? soft : pick)(H, ox + (i / N) * n2, oy + (j / N) * n2);
    for (let j = 0; j < M; j++) {
      let la = latOf(d, t.z, t.y + j / N);
      if (d.merc && ((t.y === 0 && j === 0) || (t.y === 2 ** t.z - 1 && j === N)))
        la = (Math.sign(la) * PI) / 2;
      const mx =
          (d.km * 1000 * (lonOf(d, t.z, t.x + 1) - lonOf(d, t.z, t.x)) * Math.max(Math.cos(la), 0.02)) / N,
        my =
          d.km * 1000 * Math.abs(latOf(d, t.z, t.y + (j + 0.5) / N) - latOf(d, t.z, t.y + (j - 0.5) / N)) ||
          1;
      for (let i = 0; i < M; i++) {
        const o = j * M + i,
          p = at(la, lonOf(d, t.z, t.x + i / N)),
          g = (j + 1) * (M + 2) + i + 1,
          h = G[g];
        P.set([p[0] - t.c[0], p[1] - t.c[1], p[2] - t.c[2]], o * 3);
        U.set(p, o * 3);
        A[o] = h;
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        L[o * 2] = (G[g + 1] - G[g - 1]) / (2 * mx);
        L[o * 2 + 1] = (G[g - M - 2] - G[g + M + 2]) / (2 * my);
      }
    }
    // A skirt hides the seams between pieces of different sharpness.
    const drop = t.size * 0.03;
    for (let q = 0; q < 4; q++)
      for (let i = 0; i < M; i++) {
        const e = q === 0 ? i : q === 1 ? N * M + i : q === 2 ? i * M : i * M + N,
          o = M * M + q * M + i;
        for (let c = 0; c < 3; c++) {
          P[o * 3 + c] = P[e * 3 + c] - U[e * 3 + c] * drop;
          U[o * 3 + c] = U[e * 3 + c];
        }
        A[o] = A[e];
        L[o * 2] = L[e * 2];
        L[o * 2 + 1] = L[e * 2 + 1];
      }
    const g = new THREE.BufferGeometry();
    g.setIndex(this.idx);
    g.setAttribute('uv', this.uvs);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('up', new THREE.BufferAttribute(U, 3));
    g.setAttribute('slope', new THREE.BufferAttribute(L, 2));
    g.setAttribute('h', new THREE.BufferAttribute(A, 1));
    const tx = none ? this.blank : new THREE.Texture(b as unknown as HTMLImageElement);
    if (!none) tx.flipY = false;
    if (!none) {
      tx.colorSpace = THREE.SRGBColorSpace;
      tx.anisotropy = this.anis;
      tx.needsUpdate = true;
      await gentle.send(tx);
      if ((t.state as number) !== 1 || this.def !== d) {
        tx.dispose();
        g.dispose();
        return;
      }
      t.tex = tx;
    }
    t.flat = none;
    let p = t.up;
    while (p && !p.tex) p = p.up;
    const f = p ? 2 ** (t.z - p.z) : 1,
      pq = p ? new THREE.Vector4(1 / f, 1 / f, t.x / f - p.x, t.y / f - p.y) : new THREE.Vector4(1, 1, 0, 0);
    const m = new THREE.ShaderMaterial({
      uniforms: {
        ...this.u,
        tM: { value: tx },
        tP: { value: p?.tex ?? this.blank },
        uPq: { value: pq },
        uAge: { value: p ? 0 : 1 },
      },
      vertexShader: VERT,
      fragmentShader: SHADE,
      side: THREE.DoubleSide,
    });
    t.mesh = new THREE.Mesh(g, m);
    t.mesh.frustumCulled = false;
    t.mesh.visible = false;
    this.scene.add(t.mesh);
    t.lo = lo;
    t.hi = hi;
    t.age = p ? 0 : 1;
    t.first = this.frame;
    t.state = 2; /* no finer picture here: the coarser one, on finer ground */
  }
  /** A piece of ground is only swapped for finer ones when all of these can really be drawn: picture on the card, shader ready. Otherwise square holes would open while zooming in. */
  private warm = false;
  private planes: V[] = [];
  private inView(t: Tile) {
    const x = t.c[0] - this.cam[0],
      y = t.c[1] - this.cam[1],
      z = t.c[2] - this.cam[2],
      r = t.r + (Math.abs(t.hi) * this.u.uEx.value) / (this.def.km * 1000);
    for (const p of this.planes) if (x * p[0] + y * p[1] + z * p[2] < -r) return false;
    const cl = Math.hypot(...this.cam),
      hor = Math.sqrt(Math.max(0, cl * cl - 0.995)) + 0.055,
      dist = Math.hypot(x, y, z);
    return dist - r < hor;
  }
  private visit(t: Tile): void {
    t.seen = this.frame;
    if (t.state === 0) this.want(t);
    if (t.state !== 2) return;
    const h = (Math.max(0, (t.lo + t.hi) / 2) * this.u.uEx.value) / (this.def.km * 1000),
      dx = t.c[0] * (1 + h) - this.cam[0],
      dy = t.c[1] * (1 + h) - this.cam[1],
      dz = t.c[2] * (1 + h) - this.cam[2],
      d = Math.max(Math.hypot(dx, dy, dz) - t.r * 0.8, 1e-7),
      top = this.skin === 'today' ? (this.def.topToday ?? this.def.top) : this.def.top;
    if (this.warm && t.z < top && !(t.flat && t.up?.flat) && (t.size / d) * this.res > this.split) {
      t.kids ??= [0, 1, 2, 3].map((k) => this.tile(t.z + 1, t.x * 2 + (k & 1), t.y * 2 + (k >> 1), t));
      const see = t.kids.filter((k) => this.inView(k));
      let all = true;
      for (const k of see) {
        k.seen = this.frame;
        if (k.state === 0) this.want(k);
        if (k.state !== 2) all = false;
      }
      if (all) {
        for (const k of see) this.visit(k);
        return;
      }
    }
    this.live.push(t);
  }
  private want(t: Tile) {
    if (!this.queue.includes(t)) this.queue.push(t);
  }
  // --- camera ----------------------------------------------------------------
  private set(g: { lat: number; lon: number; dist: number; head: number; tilt: number }) {
    Object.assign(this, g);
    Object.assign(this.goal, g);
  }
  /** Flies in an arc to a place. */
  /** Puts the camera over a place at once. */
  place(lat: number, lon: number, km: number, head: number, tilt: number) {
    this.flight = null;
    this.hands = true;
    this.set({
      lat: lat * RAD,
      lon: lon * RAD,
      dist: Math.max(km / this.def.km, this.nearAt(lat * RAD, lon * RAD)),
      head: head * RAD,
      tilt: tilt * RAD,
    });
  }
  fly(lat: number, lon: number, km: number, head: number, tilt: number, dur?: number) {
    const b = {
        lat: lat * RAD,
        lon: lon * RAD,
        dist: Math.max(km / this.def.km, this.nearAt(lat * RAD, lon * RAD)),
        head: head * RAD,
        tilt: tilt * RAD,
      },
      a = { lat: this.lat, lon: this.lon, dist: this.dist, head: this.head, tilt: this.tilt },
      far = Math.acos(
        clamp(
          at(a.lat, a.lon).reduce((s, v, i) => s + v * at(b.lat, b.lon)[i], 0),
          -1,
          1,
        ),
      );
    b.lon = a.lon + wrap(b.lon - a.lon);
    b.head = a.head + wrap(b.head - a.head);
    this.glide = this.orbit = false;
    this.hands = true;
    this.flight = {
      t: 0,
      dur: dur ?? clamp(2.6 + far * 2.2 + Math.abs(Math.log(a.dist / b.dist)) * 0.28, 2.6, 7),
      a,
      b,
      up: Math.max(0, Math.log(Math.min(2.4, far * 1.5 + 1e-6) / Math.max(a.dist, b.dist))),
    };
  }
  /** The closest useful view at a place, in turns of the world's radius. Over Earth it hangs on how sharp the free photos are there. */
  nearAt(la: number, lo: number) {
    return (this.world === 'earth' ? nearAt(la / RAD, lo / RAD) : this.def.near) / this.def.km;
  }
  onNear: () => void = () => {};
  /** Texts and links by turns, with the country whose photos are on the screen. */
  get credit() {
    const c = this.def.credit,
      l = this.world === 'earth' && this.km < 200 ? landAt(this.lat / RAD, this.lon / RAD) : undefined;
    return l ? [...c, '; ', '', l.name, l.link] : c;
  }
  get aim() {
    return this.goal;
  }
  get calmNow() {
    return !this.flight;
  }
  /** Stops a flight where it is. */
  flight0() {
    this.flight = null;
  }
  nudge(d: number) {
    this.goal.dist = d;
    if (!this.hands) this.goal.tilt = this.natural(d);
  }
  turnTo(t: number) {
    this.hands = true;
    this.goal.tilt = t;
  }
  get km() {
    return this.dist * this.def.km;
  }
  get altitude() {
    return (Math.hypot(...this.cam) - 1) * this.def.km;
  }
  private natural(d: number) {
    return clamp(1.14 - (Math.log10(d * this.def.km) - 1) * 0.36, 0, 1.16);
  }
  touched = false;
  drag(dx: number, dy: number, turn = false) {
    if (this.dive) {
      this.dive.head += dx * 0.004;
      return;
    }
    this.touched = true;
    this.flight = null;
    this.orbit = false;
    const g = this.goal;
    if (turn || this.glide) {
      g.head += dx * 0.005;
      if (!this.glide) {
        g.tilt = clamp(g.tilt - dy * 0.005, 0, 1.42);
        this.hands = true;
      }
      return;
    }
    const k = ((this.dist * 2 * Math.tan((this.camera.fov * RAD) / 2)) / innerHeight) * 1.0,
      c = Math.cos(g.head),
      s = Math.sin(g.head),
      e = -dx * k,
      n = (dy * k) / Math.max(0.35, Math.cos(this.tilt));
    g.lat = clamp(g.lat + n * c - e * s, -1.55, 1.55);
    g.lon += (e * c + n * s) / Math.max(0.12, Math.cos(g.lat));
  }
  wheel(d: number) {
    if (this.dive) return;
    this.touched = true;
    const g = this.goal;
    this.flight = null;
    const was = g.dist,
      min = this.nearAt(g.lat, g.lon);
    if (d < 0 && was <= min * 1.02) this.onNear();
    if (g.dist > 2.9 && d > 0) {
      this.onLeave();
      return;
    }
    g.dist = clamp(g.dist * Math.exp(d * 0.0012), min, 3);
    if (d < 0 && !this.glide) {
      const u = this.under(this.mouse.x, this.mouse.y);
      if (u) {
        const k = 1 - g.dist / was;
        g.lat += (u.lat - g.lat) * k * 0.9;
        g.lon += wrap(u.lon - g.lon) * k * 0.9;
      }
    }
    if (!this.hands) g.tilt = this.natural(g.dist);
  }
  under(x: number, y: number) {
    const d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
        .unproject(this.camera)
        .normalize(),
      o = this.cam,
      b = o[0] * d.x + o[1] * d.y + o[2] * d.z,
      R = 1 + this.ground,
      q = b * b - (o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - R * R);
    if (q < 0) return null;
    const t = -b - Math.sqrt(q);
    if (t < 0) return null;
    const p = [o[0] + d.x * t, o[1] + d.y * t, o[2] + d.z * t];
    return { lat: Math.asin(clamp(p[1] / R, -1, 1)), lon: Math.atan2(p[0], p[2]) };
  }
  /** Where a place is on the screen; heights count too. */
  spot(lat: number, lon: number, lift = 0) {
    const la = lat * RAD,
      lo = lon * RAD,
      h =
        1 +
        ((Math.max(this.def.merc ? 0 : -1e5, this.heightAt(la, lo)) + lift) * this.u.uEx.value) /
          (this.def.km * 1000),
      p = at(la, lo, h),
      v = new THREE.Vector3(p[0] - this.cam[0], p[1] - this.cam[1], p[2] - this.cam[2]),
      l = v.length(),
      cl = Math.hypot(...this.cam),
      see = l < Math.sqrt(Math.max(0, cl * cl - 1)) + 0.03;
    v.project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * innerWidth,
      y: (0.5 - v.y * 0.5) * innerHeight,
      on: see && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1,
      far: l * this.def.km,
    };
  }
  /** Heights along a straight way over the ground. */
  async profile(a: { lat: number; lon: number }, b: { lat: number; lon: number }, n = 160) {
    const A = at(a.lat, a.lon),
      B = at(b.lat, b.lon),
      w = Math.acos(clamp(A[0] * B[0] + A[1] * B[1] + A[2] * B[2], -1, 1)),
      km = w * this.def.km,
      z = clamp(
        Math.round(Math.log2(((this.def.merc ? 2 : 1) * PI * this.def.km) / Math.max(km, 1)) + 1.5),
        0,
        this.def.demTop,
      ),
      out: number[] = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n,
        s = Math.sin(w) || 1,
        p = [0, 1, 2].map((k) => (Math.sin((1 - t) * w) * A[k] + Math.sin(t * w) * B[k]) / s),
        la = Math.asin(clamp(p[1], -1, 1)),
        lo = Math.atan2(p[0], p[2]),
        X = colOf(this.def, z, lo),
        Y = rowOf(this.def, z, la),
        H = await this.dem(z, Math.floor(X), Math.floor(Y)).p;
      out.push(H ? pick(H, (X % 1) * 256, (Y % 1) * 256) : 0);
    }
    return { km, h: out };
  }
  // --- things to do ----------------------------------------------------------
  dive: Dive | null = null;
  onDive: (landed: boolean) => void = () => {};
  guest: { g: Guest; m: THREE.Mesh; lat: number; lon: number } | null = null;
  hit: { h: Hit; lat: number; lon: number; t: number; rock: THREE.Mesh; went: boolean } | null = null;
  onHit: () => void = () => {};
  /** Jumps from very high above the place in the middle of the view. */
  jump() {
    this.clearFun();
    this.flight = null;
    this.glide = this.orbit = false;
    this.dive = new Dive(this.world, this.lat, wrap(this.lon), this.head);
    this.camera.fov = 64;
  }
  /** Back over a place, before another jump. */
  jumpAt([la, lo]: [number, number]) {
    this.set({ lat: la * RAD, lon: lo * RAD, dist: this.dist, head: this.head, tilt: 0.3 });
  }
  endDive() {
    if (!this.dive) return;
    const d = this.dive,
      la = this.lat;
    this.dive = null;
    this.camera.fov = 46;
    void d;
    this.set({
      lat: la,
      lon: this.lon,
      dist: Math.max(this.dist, this.def.near / this.def.km, 0.22 / this.def.km),
      head: this.head,
      tilt: Math.max(this.tilt, 0.6),
    });
    this.hands = true;
  }
  clearFun() {
    if (this.dive) this.endDive();
    this.putGuest(null);
    if (this.hit) {
      this.scene.remove(this.hit.rock);
      this.hit = null;
    }
    this.u.uHitR.value.set(0, 0, 0, 0);
    this.u.uHitD.value = 0;
    this.exposure = 1;
  }
  putGuest(g: Guest | null) {
    if (this.guest) {
      this.scene.remove(this.guest.m);
      this.guest.m.geometry.dispose();
      (this.guest.m.material as THREE.Material).dispose();
      this.guest = null;
    }
    if (!g) return;
    const m = guestMesh(g, this.u.uSun);
    this.scene.add(m);
    this.guest = { g, m, lat: this.lat, lon: wrap(this.lon) };
    this.hands = true;
    this.fly(
      this.lat * 57.29578,
      wrap(this.lon) * 57.29578,
      Math.max(this.def.near, g.km * 4.4),
      this.head * 57.29578,
      68,
      2.6,
    );
  }
  /** An asteroid falls on the place in the middle of the view. */
  strike(h: Hit) {
    this.clearFun();
    const rock = guestMesh(
      { id: 'x', name: '', km: h.size / 1000, note: '', shape: [1, 0.86, 0.94], look: 'rock' },
      this.u.uSun,
    );
    this.scene.add(rock);
    this.hit = { h, lat: this.lat, lon: wrap(this.lon), t: -2.2, rock, went: false };
    const see = Math.max(h.heavy * 3.2, h.crater * 4, h.fire * 3, 6);
    this.fly(
      this.lat * 57.29578,
      wrap(this.lon) * 57.29578,
      Math.min(see, 9000),
      this.head * 57.29578,
      see > 2500 ? 30 : 58,
      2,
    );
  }
  private diving(dt: number) {
    const v = this.dive!,
      k = this.keys,
      has = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0),
      R = this.def.km * 1000,
      x = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x,
      y = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - this.stick.y,
      la = v.lat + v.north / R,
      lo = v.lon + v.east / (R * Math.cos(v.lat)),
      gr = Math.max(this.def.merc ? 0 : -1e5, this.heightAt(la, lo));
    v.burning = !!has('Space');
    if (v.burning) v.pull();
    v.head += (has('KeyE') - has('KeyQ')) * dt;
    const was = v.h - gr;
    v.step(dt, x, y, was, !!has('ShiftLeft', 'ShiftRight'));
    const agl = v.h - gr;
    if (agl < 2.2 && !v.landed) {
      v.landed = true;
      v.h = gr + 2.2;
      this.onDive(true);
    }
    const s = v.shake(),
      p = clamp(v.landed ? 1.35 : v.pitch + s.a, 0.02, 1.4),
      h = Math.max(v.h - gr, 2.2) / R,
      D = h / Math.cos(p),
      f = h * Math.tan(p),
      hd = v.head + s.b,
      n = Math.cos(hd) * f,
      e = Math.sin(hd) * f;
    this.set({ lat: clamp(la + n, -1.5, 1.5), lon: lo + e / Math.cos(la), dist: D, head: hd, tilt: p });
  }
  private fun(dt: number, C: V) {
    const R1 = this.def.km * 1000,
      put = (m: THREE.Mesh, la: number, lo: number, up: number, r: number) => {
        const p = at(la, lo, 1 + up);
        m.position.set(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
        m.scale.setScalar(r);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...at(la, lo)));
      };
    if (this.guest) {
      const g = this.guest,
        r = (g.g.km * 500) / R1,
        gr = Math.max(0, this.heightAt(g.lat, g.lon)) / R1;
      put(g.m, g.lat, g.lon, gr + r * 1.22 + 60 / R1, r);
      (g.m.material as THREE.ShaderMaterial).uniforms.uTime.value += dt;
    }
    const q = this.hit;
    if (q) {
      if (this.flight && q.t < -1.9) return;
      q.t += dt;
      const r = (q.h.size * 500 * 0.001) / R1,
        gr = Math.max(0, this.heightAt(q.lat, q.lon)) / R1,
        stop = q.h.burst / this.def.km;
      q.rock.visible = q.t < 0;
      if (q.t < 0) {
        const u = -q.t / 1.9,
          far = Math.max(this.dist * 0.9, r * 6);
        put(
          q.rock,
          q.lat + u * far * 0.5,
          q.lon + u * far * 0.6,
          gr + stop + r * 0.5 + u * far,
          Math.max(r, this.dist * 0.004),
        );
      } else if (!q.went) {
        q.went = true;
        this.u.uHit.value.set(...at(q.lat, q.lon));
        this.onHit();
      }
      if (q.t >= 0) {
        const e = (s: number) => 1 - Math.exp(-q.t / s),
          a = (km: number) => km / this.def.km;
        this.exposure = 1 + 9 * Math.exp(-q.t * 2.4);
        this.u.uHitR.value.set(
          a(q.h.crater / 2) * e(0.35),
          a(q.h.fire) * e(0.5),
          a(q.h.heavy) * e(0.9),
          a(q.h.glass) * e(1.6),
        );
        this.u.uHitD.value = Math.min(q.h.crater * 1000 * 0.16, 9000) * e(0.4);
      }
    }
  }
  update(dt: number, time: number) {
    if (this.dive) this.diving(dt);
    {
      const want = this.dive || this.guest || this.hit ? 1 : this.tall;
      this.u.uEx.value += (want - this.u.uEx.value) * (1 - Math.exp(-dt * 5));
    }
    this.frame++;
    const g = this.goal,
      k = this.keys,
      d = this.def;
    this.u.uTime.value = time;
    if (this.dive) {
      /* the fall decides */
    } else if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2,
        e2 = smooth(f.t, 0.15, 0.85),
        hump = Math.sin(PI * e);
      this.set({
        lat: lerp(f.a.lat, f.b.lat, e2),
        lon: lerp(f.a.lon, f.b.lon, e2),
        dist: Math.exp(lerp(Math.log(f.a.dist), Math.log(f.b.dist), e) + f.up * hump),
        head: lerp(f.a.head, f.b.head, e),
        tilt: lerp(f.a.tilt, f.b.tilt, e) * (1 - 0.6 * hump * Math.min(1, f.up)),
      });
      if (f.t >= 1) this.flight = null;
    } else {
      const has = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0),
        fx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x,
        fy = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - this.stick.y,
        fast = has('ShiftLeft', 'ShiftRight') ? 2.5 : 1;
      let n = 0,
        e = 0;
      if (this.glide) {
        g.head += fx * dt * 0.7;
        n = Math.cos(g.head);
        e = Math.sin(g.head);
        const v = (this.dist * 0.16 + 0.05 / d.km) * fast * dt;
        n *= v;
        e *= v;
        g.dist = clamp(g.dist * Math.exp(fy * dt * 0.8), 1.2 / d.km, 0.2);
      } else if (fx || fy) {
        const v = this.dist * 0.7 * fast * dt,
          c = Math.cos(g.head),
          s = Math.sin(g.head);
        n = (fy * c - fx * s) * v;
        e = (fy * s + fx * c) * v;
      }
      if (n || e) {
        g.lat = clamp(g.lat + n, -1.55, 1.55);
        g.lon += e / Math.max(0.05, Math.cos(g.lat));
      }
      const q = has('KeyQ') - has('KeyE');
      if (q) g.head += q * dt * 0.9;
      if (this.orbit) g.head += dt * 0.12;
      {
        const m = this.nearAt(g.lat, g.lon);
        if (g.dist < m) g.dist = Math.min(m, g.dist * Math.exp(dt * 1.6));
      }
      const s = 1 - Math.exp(-dt * 8);
      this.lat += (g.lat - this.lat) * s;
      this.lon += (g.lon - this.lon) * s;
      this.dist *= Math.exp(Math.log(g.dist / this.dist) * (1 - Math.exp(-dt * 6)));
      this.head += (g.head - this.head) * s;
      this.tilt += (g.tilt - this.tilt) * (1 - Math.exp(-dt * 4));
      if (Math.abs(this.lon) > 4 * PI) {
        const w = Math.round(this.lon / (2 * PI)) * 2 * PI;
        this.lon -= w;
        g.lon -= w;
      }
    }
    // The point we look at, and the camera behind and above it
    const ex = this.u.uEx.value,
      R1 = d.km * 1000,
      gh =
        (Math.max(d.merc && !this.u.uFloor.value ? 0 : -1e5, this.heightAt(this.lat, wrap(this.lon))) * ex) /
        R1;
    this.ground += (gh - this.ground) * (this.dive ? 1 : 1 - Math.exp(-dt * 3));
    const U = at(this.lat, this.lon),
      T = at(this.lat, this.lon, 1 + this.ground),
      E: V = [Math.cos(this.lon), 0, -Math.sin(this.lon)],
      Nn: V = [U[1] * E[2] - U[2] * E[1], U[2] * E[0] - U[0] * E[2], U[0] * E[1] - U[1] * E[0]],
      c = Math.cos(this.head),
      s = Math.sin(this.head),
      F = [0, 1, 2].map((i) => Nn[i] * c + E[i] * s),
      ct = Math.cos(this.tilt),
      st = Math.sin(this.tilt),
      off = [0, 1, 2].map((i) => U[i] * ct - F[i] * st),
      C = [0, 1, 2].map((i) => T[i] + off[i] * this.dist) as V;
    {
      const l = Math.hypot(...C),
        la = Math.asin(C[1] / l),
        lo = Math.atan2(C[0], C[2]),
        floor =
          1 +
          (Math.max(0, this.heightAt(la, lo)) * ex) / R1 +
          (this.dive
            ? 0.0018 / d.km
            : Math.max(this.dist * 0.04, (this.world === 'earth' ? 0.015 : 0.12) / d.km));
      if (l < floor) for (let i = 0; i < 3; i++) C[i] *= floor / l;
    }
    this.cam = C;
    const look = new THREE.Vector3(T[0] - C[0], T[1] - C[1], T[2] - C[2]).normalize(),
      up = new THREE.Vector3(...([0, 1, 2].map((i) => F[i] * ct + U[i] * st) as V)),
      cam = this.camera;
    const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), look, up);
    cam.position.set(0, 0, 0);
    cam.quaternion.setFromRotationMatrix(m);
    const alt = Math.max(Math.hypot(...C) - 1 - this.ground, 0.004 / d.km);
    cam.near = clamp(alt * 0.1, 3e-7, 0.4);
    const hor = Math.sqrt(Math.max(0, (1 + alt) ** 2 - 1));
    cam.far = hor * 2.2 + 0.3 + (this.dist > 1 ? 4 : 0);
    this.sky.scale.setScalar(cam.far * 0.9);
    this.dome.scale.setScalar((cam.far * 0.8) / 15);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // Light: the hour of the day at the place we look at
    {
      const ha = ((this.hour - 12) * PI) / 12,
        lo = this.lon - ha,
        dec = Math.sign(this.lat || 1) * 0.12;
      const t = at(dec, lo);
      this.sunV = t;
      this.u.uSun.value.set(...t);
    }
    this.u.uAlt.value = alt * d.km;
    this.res = (innerHeight * this.px * this.detail) / (2 * Math.tan((cam.fov * RAD) / 2));
    this.u.uShade.value =
      this.world === 'earth' && this.skin !== 'relief'
        ? lerp(0.34, 0.8, smooth(Math.log10(Math.max(alt * d.km, 0.1)), 0.3, 1.8))
        : 0.8;
    // Which pieces to draw
    {
      const h = Math.tan((cam.fov * RAD) / 2),
        w = h * cam.aspect,
        ax = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion),
        ay = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion),
        az = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion),
        pl = (a: THREE.Vector3, k: number, q: number): V => {
          const v = az.clone().multiplyScalar(k).addScaledVector(a, q).normalize();
          return [v.x, v.y, v.z];
        };
      this.planes = [pl(ax, w, 1), pl(ax, w, -1), pl(ay, h, 1), pl(ay, h, -1)];
    }
    for (const t of this.live) if (t.mesh) t.mesh.visible = false;
    this.live = [];
    for (const t of this.roots) if (t.state !== 2 || this.inView(t)) this.visit(t);
    for (const t of this.live) {
      const o = t.mesh!;
      o.visible = true;
      o.position.set(t.c[0] - C[0], t.c[1] - C[1], t.c[2] - C[2]);
      if (t.age < 1 && !t.flat) {
        t.age = Math.min(1, t.age + dt * 2.6);
        (o.material as THREE.ShaderMaterial).uniforms.uAge.value = t.age;
      }
    }
    const near = (t: Tile) => Math.hypot(t.c[0] - T[0], t.c[1] - T[1], t.c[2] - T[2]) / t.size + t.z * 0.02;
    this.queue = this.queue.filter((t) => t.state === 0 && this.frame - t.seen < 3);
    if (this.running < 18 && this.queue.length) {
      this.queue.sort((a, b) => near(a) - near(b));
      while (this.running < 18 && this.queue.length) void this.build(this.queue.shift()!);
    }
    this.busy = this.running + this.queue.length;
    if (this.frame % 45 === 0) {
      const trim = (t: Tile) => {
        if (!t.kids) return;
        if (t.kids.every((q) => this.frame - q.seen > 260)) {
          const kill = (q: Tile) => {
            q.kids?.forEach(kill);
            this.drop(q);
          };
          t.kids.forEach(kill);
          t.kids = null;
        } else t.kids.forEach(trim);
      };
      this.roots.forEach(trim);
    }
    this.fun(dt, C);
    if (this.world === 'earth')
      this.forest.update(
        dt,
        colOf(d, 0, wrap(this.lon)),
        rowOf(d, 0, this.lat),
        C,
        this.skin === 'relief' ? 99 : this.km,
        (c, r) => {
          const x = c[0] - C[0],
            y = c[1] - C[1],
            z = c[2] - C[2];
          return this.planes.every((p) => x * p[0] + y * p[1] + z * p[2] > -r);
        },
      );
    if (this.world === 'earth')
      this.city.update(
        dt,
        colOf(d, 0, wrap(this.lon)),
        rowOf(d, 0, this.lat),
        this.lat,
        C,
        this.skin !== 'relief' ? this.km : 99,
        this.tilt,
        () => this.flats(),
        (c, r) => {
          const x = c[0] - C[0],
            y = c[1] - C[1],
            z = c[2] - C[2];
          return this.planes.every((p) => x * p[0] + y * p[1] + z * p[2] > -r);
        },
      );
    if (
      !this.warm &&
      this.live.length &&
      this.live.every((t) => t.age > 0.5 && t.mesh!.layers.mask !== 0 && this.frame - t.first > 3)
    )
      this.warm = true;
    if (this.warm) for (const t of this.live) t.mesh!.userData.now = true;
    const ready = this.roots.every((t) => t.state === 2) && this.warm;
    this.ball.visible = !ready;
    this.ball.position.set(-C[0], -C[1], -C[2]);
    this.rim.position.copy(this.ball.position);
    const low = d.air ? Math.exp(-(alt * d.km) / (this.world === 'mars' ? 22 : 34)) : 0;
    const ru = (this.rim.material as THREE.ShaderMaterial).uniforms;
    ru.uC.value.set(-C[0], -C[1], -C[2]);
    ru.uK.value = d.air ? (1 - low) * (this.world === 'mars' ? 0.5 : 1) : 0;
    this.rim.visible = ru.uK.value > 0.01;
    const du = (this.dome.material as THREE.ShaderMaterial).uniforms;
    du.uUp.value.set(...U);
    du.uK.value = low;
    du.uDip.value = Math.acos(clamp(1 / (1 + alt), -1, 1));
    this.dome.visible = low > 0.01;
    this.sky.uniforms.uPx.value = this.px;
    this.sky.uniforms.uGain.value =
      0.8 * (1 - low * smooth(U[0] * this.sunV[0] + U[1] * this.sunV[1] + U[2] * this.sunV[2], -0.2, 0.05));
  }
  /** The picture lying on the ground, piece by piece, for the roofs. */
  private flats() {
    const all = new Set<Tile>();
    for (const t of this.live) for (let q: Tile | null = t; q && q.z > 9; q = q.up) all.add(q);
    return [...all].map((t) => ({ z: t.z, x: t.x, y: t.y, tex: t.tex, far: 0 }));
  }
  /** What the sources gave: nothing at all means no connection. */
  get dead() {
    return this.asked > 7 && this.failed >= this.asked - this.running && !this.live.length;
  }
}
const pick = (H: Float32Array, x: number, y: number) => {
  x = clamp(x - 0.5, 0, 255);
  y = clamp(y - 0.5, 0, 255);
  const i = Math.min(254, Math.floor(x)),
    j = Math.min(254, Math.floor(y)),
    f = x - i,
    g = y - j,
    o = j * 256 + i;
  return (H[o] * (1 - f) + H[o + 1] * f) * (1 - g) + (H[o + 256] * (1 - f) + H[o + 257] * f) * g;
};
/** Rounder than straight lines between the points: no corners when a few heights are stretched over a wide piece. */
const soft = (H: Float32Array, x: number, y: number) => {
  x = clamp(x - 0.5, 0.5, 254.5);
  y = clamp(y - 0.5, 0.5, 254.5);
  const i = Math.round(x),
    j = Math.round(y),
    f = x - i,
    g = y - j,
    wx = [0.5 * (0.5 - f) ** 2, 0.75 - f * f, 0.5 * (0.5 + f) ** 2],
    wy = [0.5 * (0.5 - g) ** 2, 0.75 - g * g, 0.5 * (0.5 + g) ** 2];
  let s = 0;
  for (let q = 0; q < 3; q++)
    for (let p = 0; p < 3; p++)
      s += H[clamp(j + q - 1, 0, 255) * 256 + clamp(i + p - 1, 0, 255)] * wx[p] * wy[q];
  return s;
};
/** Radar sees roofs and treetops too. Flat land is smoothed, so that streets do not look like dunes; mountains stay as they are. */
function calm(a: Float32Array): Float32Array<ArrayBuffer> {
  let b = blur(a);
  for (let i = 0; i < 5; i++) b = blur(b);
  let v: Float32Array = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) v[i] = Math.abs(a[i] - b[i]);
  for (let i = 0; i < 3; i++) v = blur(v);
  const o = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) o[i] = lerp(b[i], a[i], smooth(v[i], 2.5, 9));
  return o;
}
function blur(a: Float32Array): Float32Array<ArrayBuffer> {
  const t = new Float32Array(65536),
    o = new Float32Array(65536),
    K = [0.25, 0.5, 0.25];
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let s = 0;
      for (let k = -1; k < 2; k++) s += a[y * 256 + clamp(x + k, 0, 255)] * K[k + 1];
      t[y * 256 + x] = s;
    }
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let s = 0;
      for (let k = -1; k < 2; k++) s += t[clamp(y + k, 0, 255) * 256 + x] * K[k + 1];
      o[y * 256 + x] = s;
    }
  return o;
}
/** Addresses that did not answer in time. Unlike squares that do not exist, these are worth another try. */
const late = new Set<string>();
/** The first picture that can be had. `raw`: colours as they come. `last`: take the second best, if the best does not answer. */
export async function grab(urls: string, raw = false, last = true): Promise<ImageBitmap | null> {
  for (const url of urls.split(' '))
    if (url) {
      let b: ImageBitmap | null;
      if (url.startsWith('sharper:')) {
        const [z, x, y] = url.slice(8).split('/').map(Number);
        b = await sharper(z, x, y, (c, i, j) => grab(worldPhoto(c, i, j), true));
      } else b = await fetchPicture(url);
      if (!b) {
        if (!last && late.has(url)) return null;
        continue;
      }
      if (isLand(url) && empty(b)) {
        b.close();
        continue;
      }
      return raw ? b : sameLook(b, url);
    }
  return null;
}
async function fetchPicture(url: string): Promise<ImageBitmap | null> {
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((r) => setTimeout(r, 350 * i + Math.random() * 400));
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), 15000);
    try {
      const r = await fetch(url, { signal: stop.signal });
      if (r.ok) {
        const b = await createImageBitmap(await r.blob());
        late.delete(url);
        return b;
      }
      if (r.status >= 400 && r.status < 500 && r.status !== 429 && r.status !== 408) return null;
    } catch {
      /* once more */
    } finally {
      clearTimeout(timer);
    }
  }
  late.add(url);
  return null;
}
