import type { Src } from '../lib/surround';
import * as THREE from 'three';
import { Rain } from '../surface/rain';
import { mirrorCamera, sheet, WATER } from '../lib/water';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { groundStack, inView, seeds, type Sown } from '../lib/wildkit';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { Stage } from '../lib/pipeline';
import { FAST_NOISE as NOISE } from '../lib/glsl';
import { CloudSky, CLOUD_SHAPE } from '../surface/clouds';
import { noiseVolume } from '../lib/noisevolume';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Sky } from '../lib/sky';
import { bodyRotation, planetPosition, RAD } from '../lib/astro';
import { PLANETS } from '../data/bodies';
import { WORLDS, type RGB, type Weather, type World } from '../data/worlds';
import { Astronaut, Helmet } from '../lib/astronaut';
import { type Panel } from '../lib/cockpit';
import { cabin } from '../lib/cabin';
import { LANDED, landedShip } from '../lib/pilotship';
import { dress, model, rig, skin } from '../lib/hardware';
import { Life } from '../surface/life';
import { Scans } from '../surface/scans';
import { Shadow, eclipseAt } from '../surface/eclipse';
import { Woods } from '../surface/woods';
import { Rover } from '../surface/rover';
import { dress as furnish } from '../surface/dress';
import { SITES as BUILD, PAD, rocket, type Site } from '../surface/monuments';
import {
  Ground,
  LIMIT,
  N,
  SIZE,
  TILE_N,
  TILE_SIZE,
  type TerrainData,
  type TileData,
} from '../surface/shared';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const spark = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!,
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.12, 'rgba(255,250,235,.7)');
  r.addColorStop(1, 'rgba(255,250,235,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = 'rgba(255,255,255,.8)';
  g.fillRect(31, 4, 2, 56);
  g.fillRect(4, 31, 56, 2);
  return new THREE.CanvasTexture(c);
};
const LEAN = new THREE.Vector3(0, 0.12, -0.24);
const EYE = 1.72,
  BLACK = (() => {
    const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    t.needsUpdate = true;
    return t;
  })();
/** Pole (RA, Dec) and prime meridian of each walkable body, and the planet that carries it. */
const SPIN: Record<string, { pole: [number, number]; w: [number, number]; host: string }> = {
  phobos: { pole: [317.68, 52.9], w: [35.06, 1128.844585], host: 'mars' },
  ganymede: { pole: [268.2, 64.57], w: [44.064, 50.3176081], host: 'jupiter' },
  callisto: { pole: [268.72, 64.83], w: [259.51, 21.5710715], host: 'jupiter' },
  mimas: { pole: [40.66, 83.52], w: [333.46, 381.994555], host: 'saturn' },
  iapetus: { pole: [318.16, 75.03], w: [355.2, 4.5379572], host: 'saturn' },
  miranda: { pole: [257.43, -15.08], w: [30.7, -254.6906892], host: 'uranus' },
  triton: { pole: [299.36, 41.17], w: [296.53, -61.2572637], host: 'neptune' },
  charon: { pole: [132.993, -6.163], w: [122.695, 56.3625225], host: 'pluto' },
  ceres: { pole: [291.418, 66.764], w: [170.65, 952.1532], host: 'mars' }, // Ceres stands almost upright, so another planet's Sun angle will do
  mars: { pole: [317.68143, 52.8865], w: [176.63, 350.89198226], host: 'mars' },
  venus: { pole: [272.76, 67.16], w: [160.2, -1.4813688], host: 'venus' },
  moon: { pole: [269.9949, 66.5392], w: [38.3213, 13.17635815], host: 'earth' },
  titan: { pole: [39.4827, 83.4279], w: [186.5855, 22.5769768], host: 'saturn' },
  mercury: { pole: [281.0103, 61.4155], w: [329.5988, 6.1385108], host: 'mercury' },
  pluto: { pole: [132.993, -6.163], w: [302.695, 56.3625225], host: 'pluto' },
  tethys: { pole: [40.66, 83.52], w: [8.95, 190.6979085], host: 'saturn' },
  dione: { pole: [40.66, 83.52], w: [357.6, 131.5349316], host: 'saturn' },
  ariel: { pole: [257.43, -15.1], w: [156.22, -142.8356681], host: 'uranus' },
  earth: { pole: [0, 90], w: [190.147, 360.9856235], host: 'earth' },
  io: { pole: [268.05, 64.5], w: [200.39, 203.4889538], host: 'jupiter' },
  europa: { pole: [268.08, 64.51], w: [36.022, 101.3747235], host: 'jupiter' },
  enceladus: { pole: [40.66, 83.52], w: [6.32, 262.7318996], host: 'saturn' },
};
const planet = (id: string) => PLANETS.find((p) => p.id === id)!;
const V3 = (c: RGB) => new THREE.Vector3(...c);

const ATMOS = /* glsl */ `
uniform vec3 uSun,uZn,uHz,uZnL,uHzL,uGlow,uCovC; uniform float uDim,uLowR,uStorm,uTime,uAirOn,uGlowK,uMist,uMistY,uFlash,uRise,uSunK,uAer,uEc,uEcT; uniform vec3 uSunC,uEcD; uniform vec4 uFogP;
#ifndef NZ_VOLUME
#define NZ_VOLUME
uniform highp sampler3D tNz;
#endif
vec3 skyColor(vec3 d){
  if(uAirOn<.5) return vec3(0.);
  float e=uSun.y, day=smoothstep(-.16,.14,e), low=1.-smoothstep(.02,uLowR,e), y=max(d.y,0.), mu=max(dot(d,uSun),0.);
  vec3 hz=mix(uHz,uHzL,low), zn=mix(uZn,uZnL,low);
  vec3 c=mix(hz,zn,1.-exp(-y*mix(2.6,4.5,low)));
  // Fine dust scatters blue light forward, so the Martian sky around a low Sun turns blue.
  c=mix(c,uGlow,clamp(uGlowK*low*(pow(mu,7.)*.72+pow(mu,40.)*.3)*(1.-y*.6),0.,.92));
  c+=mix(vec3(.95,.93,.9),uSunC,step(uSunK,.9))*(pow(mu,28.)*.16+pow(mu,420.)*.9*min(1.,uSunK*5.))*(1.-uStorm);
  // Haze near the horizon, paler than the sky above it and brighter toward the Sun.
  if(uAer>.001){ float l=dot(c,vec3(.25,.55,.2)); vec3 hc=mix(vec3(l)*vec3(.93,1.,1.10),c,.42)*1.05+uSunC*pow(mu,9.)*.12*(1.-.5*low); c=mix(c,hc,min(uAer*.62*exp(-y*9.),.85)*(1.-uStorm)); }
  if(uDim>.001) c=mix(c,vec3(dot(c,vec3(.25,.55,.2)))*vec3(.94,1.,1.07),uDim*.72)*(1.-.60*uDim); // under a closed layer of cloud
  c=c*day+vec3(.004,.0034,.0042);
  // Under the shadow of the Moon: the sky goes dark from one side, and a ring of sunset lies all around the horizon
  if(uEc<.999){ float w=dot(normalize(d.xz+1e-4),uEcD.xy)*.5+.5; c*=uEc*(1.-uEcD.z*.72*w*w*(1.-uEcT)); float q=1.-smoothstep(.0,.5,uEc); c+=(vec3(.98,.46,.18)*exp(-y*13.)*.34+vec3(.30,.24,.34)*exp(-y*4.5)*.16+vec3(.012,.022,.055))*q*(.75+.25*w)*day; }
  vec3 st=uCovC*1.17*(.12+.88*day)*(.62+.5*pow(mu*.5+.5,3.))*(.8+.3*y);
  c=mix(c,st,uStorm*.96); c+=vec3(.55,.62,.9)*uFlash*(.35+.65*uStorm);
  // Climbing out of the air: the sky darkens from the top down.
  return c*mix(1.,exp(-uRise*(3.2+y*9.))+.55*exp(-pow((d.y+.02+uRise*.18)/(.05+.10*(1.-uRise)),2.))*step(.001,uRise)*(1.-uRise*.4),smoothstep(0.,.05,uRise));
}
vec3 air(vec3 col,vec3 wp,vec3 cp){
  if(uAirOn<.5) return col;
  vec3 v=wp-cp; float L=length(v); float cy=cp.y-uMistY; vec3 d=v/max(L,1e-3);
  float gust=1.; if(uStorm>.01&&uFogP.z>.01) gust+=uStorm*.9*sin(dot(wp.xz,vec2(.021,.013))-uTime*1.3+sin(wp.z*.03+uTime*.4)*2.)*exp(-L*.004);
  float b=1.3*mix(uFogP.x,uFogP.z,uStorm*uStorm)*gust, hgt=mix(uFogP.y,uFogP.w,uStorm), k=d.y/hgt;
  float od=b*exp(-max(cp.y,0.)/hgt)*(abs(k*L)<1e-3?L:(1.-exp(-clamp(k*L,-30.,30.)))/k);
  vec3 fc=skyColor(normalize(vec3(d.x,max(d.y,.015),d.z)));
  if(uMist>.001){ float km=d.y/70., swirl=1.+.35*sin(dot(wp.xz,vec2(.004,.0027))+uTime*.06)+.2*sin(wp.x*.011-uTime*.09);
    float om=uMist*.0021*swirl*exp(-max(cy,-40.)/70.)*(abs(km*L)<1e-3?L:(1.-exp(-clamp(km*L,-30.,30.)))/km); om=max(om,0.);
    float mk=1.-exp(-om); fc=mix(fc,mix(fc,vec3(.86,.80,.76)*(.15+.85*smoothstep(-.1,.35,uSun.y)),.72),mk); od+=om; }
  // Distance haze: nothing close by, soft layers farther away. Under it lies a thin bank of mist that drifts along the ground.
  if(uAer>.001){ float La=max(L-70.,0.), ka=d.y/520.; float oa=uAer*.00036*exp(-max(cp.y,0.)/520.)*(abs(ka*La)<1e-3?La:(1.-exp(-clamp(ka*La,-1.1,30.)))/ka); oa=2.3*(1.-exp(-oa/2.3));
    float n=textureLod(tNz,vec3(wp.xz/2600.+vec2(uTime*.0009,uTime*.0004),.37+uTime*.0002),0.).r+.55*textureLod(tNz,vec3(wp.xz/930.-vec2(uTime*.0011,0.),.11+wp.y*.0006),0.).r;
    float bank=smoothstep(-.22,.42,n)*exp(-max(wp.y-uMistY,0.)/34.)*(1.-exp(-max(L-130.,0.)*.0016)); oa+=-log(1.-min(.62,.5*uAer)*bank); od+=max(oa,0.)*(1.-uStorm); }
  return mix(fc,col,exp(-max(od,0.)));
}
${CLOUD_SHAPE}`;

/** The Sun has two shadow maps: a sharp one around the walker, and a wide one so that far buildings and trees stand in their own shade. The second light gives no light; only its map is used. */
const CASCADE = (extra = '') =>
  THREE.ShaderChunk.lights_fragment_begin
    .replace(
      /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap[^;]*;/,
      `
    #if UNROLLED_LOOP_INDEX == 0
      if(receiveShadow){ vec4 c0=vDirectionalShadowCoord[0]; float sh=getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,c0);
        #if NUM_DIR_LIGHT_SHADOWS > 1
          vec2 cq=abs(c0.xy/c0.w-.5)*2.; float ck=smoothstep(.80,.96,max(cq.x,cq.y)); if(ck>0.) sh=mix(sh,getShadow(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowIntensity,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,vDirectionalShadowCoord[1]),ck);
        #endif
        directLight.color*=sh; }
    #endif`,
    )
    .replace(
      /getDirectionalLightInfo\( directionalLight, directLight \);([\s\S]*?)RE_Direct\(/,
      `getDirectionalLightInfo( directionalLight, directLight );${extra}$1if(UNROLLED_LOOP_INDEX==0) RE_Direct(`,
    );

const fogPatch = (s: { fragmentShader: string; vertexShader: string }) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
    .replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      { vec4 w=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        w=instanceMatrix*w;
      #endif
      vWorld=(modelMatrix*w).xyz; }`,
    );
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${ATMOS}`)
    .replace(
      '#include <opaque_fragment>',
      '#include <opaque_fragment>\n{ float hi=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)); if(hi>.95) gl_FragColor.rgb*=(.95+(hi-.95)*.35)/hi; }\ngl_FragColor.rgb=air(gl_FragColor.rgb,vWorld,cameraPosition);',
    )
    .replace('#include <lights_fragment_begin>', CASCADE())
    .replace(
      '#include <lights_fragment_end>',
      '#include <lights_fragment_end>\nreflectedLight.directDiffuse*=cloudShade(vWorld.xz);',
    );
};

type Mix = Required<
  Pick<Weather, 'cover' | 'wind' | 'high' | 'frost' | 'mist' | 'rate' | 'cum' | 'aurora' | 'wet' | 'bolt'>
>;
const mixOf = (w: Weather, base: number): Mix => ({
  cover: Math.max(base, w.cover ?? 0),
  wind: w.wind ?? 0,
  high: w.high ?? 0,
  frost: w.frost ?? 0,
  mist: w.mist ?? 0,
  rate: w.rate ?? 0,
  cum: w.cum ?? 0,
  aurora: w.aurora ?? 0,
  wet: w.wet ?? 0,
  bolt: w.bolt ?? 0,
});

/** Any solid world: terrain, rocks, sky, weather and the person walking on it. */
export class Surface implements Stage {
  readonly steady = true;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(66, 1, 0.08, 16000);
  exposure = 1;
  bloom = 0.32;
  ready = false;
  ms = Date.now();
  rate = 60;
  /** How fast the day goes by: 0 stands still, 1 is an hour a minute. */ flow = 1;
  private skyT = 0;
  world: World = WORLDS[0];
  weather: Weather = WORLDS[0].weather[0];
  now: Mix = mixOf(WORLDS[0].weather[0], 0);
  ground!: Ground;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  pos = new THREE.Vector3(0, 0, 4);
  yaw = -0.42;
  pitch = -0.02;
  walked = 0;
  hop = 0;
  lamp = false;
  active = false;
  onStep: (hard: number) => void = () => {};
  sunDir = new THREE.Vector3(0.5, 0.5, 0);
  private u = {
    uSun: { value: this.sunDir },
    uStorm: { value: 0 },
    uTime: { value: 0 },
    uAirOn: { value: 1 },
    uGlowK: { value: 1 },
    uMist: { value: 0 },
    uAer: { value: 0 },
    uFogP: { value: new THREE.Vector4() },
    uZn: { value: new THREE.Vector3() },
    uHz: { value: new THREE.Vector3() },
    uZnL: { value: new THREE.Vector3() },
    uHzL: { value: new THREE.Vector3() },
    uGlow: { value: new THREE.Vector3() },
    uCovC: { value: new THREE.Vector3() },
    uEc: { value: 1 },
    uEcT: { value: 0 },
    uEcD: { value: new THREE.Vector3(-1, 0, 0) },
    uMoonD: { value: new THREE.Vector4(0, -1, 0, 0) },
    uGls: { value: 0 },
    uHigh: { value: 0 },
    uFrost: { value: 0 },
    uSlab: { value: 0 },
    uPave: { value: new THREE.Vector4() },
    uSunR: { value: 0.0045 },
    uSunK: { value: 1 },
    uSunC: { value: new THREE.Vector3(1, 1, 1) },
    uHot: { value: 0 },
    uIce: { value: 0 },
    uMistY: { value: 0 },
    uLowR: { value: 0.42 },
    uFlash: { value: 0 },
    uBoltP: { value: new THREE.Vector3(0, 0, -1500) },
    uRise: { value: 0 },
    uCum: { value: 0 },
    uDim: { value: 0 },
    uAlt: { value: 0 },
    uAurora: { value: 0 },
    uWet: { value: 0 },
    uGreen: { value: 0 },
    uLitter: { value: 0 },
    uCalm: { value: 0 },
    uEarth: { value: 0 },
    uSea: { value: new THREE.Vector4() },
    uSeaY: { value: 0 },
    uSnowY: { value: 1e9 },
    uRows: { value: 0 },
    tNz: { value: null as THREE.Texture | null },
    tShade: { value: null as THREE.Texture | null },
  };
  private pal = Object.fromEntries(
    ['dust', 'soil', 'dark', 'strataA', 'strataB', 'duneA', 'duneB', 'rock'].map((k) => [
      `c_${k}`,
      { value: new THREE.Vector3() },
    ]),
  );
  private uRover = { value: new THREE.Vector4(1e6, 1e6, 1, 0) };
  private vel = new THREE.Vector3();
  private grounded = true;
  private stride = 0;
  private dip = 0;
  private bob = 0;
  private camY = 0;
  private cine = -1;
  private cineFrom = new THREE.Vector3();
  private levels: THREE.Mesh[] = [];
  private rocks: THREE.InstancedMesh[] = [];
  private pebbles!: THREE.InstancedMesh;
  private solid: [number, number, number][] = [];
  private rockAt = new THREE.Vector2(1e9, 0);
  private pebbleAt = new THREE.Vector2(1e9, 0);
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private wide = new THREE.DirectionalLight(0xffffff, 0);
  private wideKey = '';
  /** How much mist lies in the distance: 0 none, 1 natural, 2 rich. */
  aerial = 1;
  private fill = new THREE.HemisphereLight(0xffffff, 0x80402a, 1);
  private torch = new THREE.SpotLight(0xfff0dc, 0, 70, 0.55, 0.6, 1.4);
  private sky = new Sky();
  private planets!: THREE.Points;
  private motesMesh!: THREE.Points;
  private puffMesh!: THREE.Mesh;
  private prints!: THREE.InstancedMesh;
  private printN = 0;
  private motes!: THREE.ShaderMaterial;
  private puffs!: THREE.ShaderMaterial;
  private devils: THREE.Mesh[] = [];
  private envSun = 9;
  private pmrem: THREE.PMREMGenerator;
  private envScene = new THREE.Scene();
  private props = new Map<string, THREE.Object3D>();
  private prop: World['prop'];
  private tex!: Record<'tH' | 'tGeo' | 'tMask', THREE.DataTexture>;
  private falls!: THREE.Points;
  private lake!: THREE.Mesh;
  private earth!: THREE.Mesh;
  private ring!: THREE.Mesh;
  private plumes: THREE.Mesh[] = [];
  private sites = new Map<string, Site>();
  private site: Site | null = null;
  private grass!: THREE.InstancedMesh;
  private bolt!: THREE.Mesh;
  /** Lightning was seen; the sound follows after this many seconds. */
  onThunder: (d: number) => void = () => {};
  private boltAt = 4;
  private maps = new Map<string, THREE.Texture>();
  rockScale = 1;

  /** Clouds with depth, on Earth. */
  clouds: CloudSky;
  cloudy = true;
  private cloudSun = new THREE.Vector3();
  private cloudCum = 0;
  constructor(renderer: THREE.WebGLRenderer) {
    this.u.tNz.value = noiseVolume(renderer);
    this.clouds = new CloudSky(renderer, { ...this.u, uCumV: this.u.uCum }, ATMOS);
    Object.assign(this.u, this.clouds.out, { uCumV: this.u.uCum });
    this.u.tShade.value = this.shadeRT.texture;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.autoUpdate = false; // redrawn only when something moved
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.glow); // always in the scene, because changing the number of lights rebuilds every shader
    {
      const s = this.wide.shadow;
      this.wide.castShadow = true;
      s.autoUpdate = false;
      s.mapSize.set(2048, 2048);
      s.bias = -0.0009;
      s.normalBias = 0.35;
    }
    this.scene.add(
      this.sun,
      this.sun.target,
      this.wide,
      this.wide.target,
      this.fill,
      this.torch,
      this.torch.target,
      this.sky,
    );
    this.buildSky();
    this.scans.free = (x, z) => !this.walled(x, z) && !this.paved(x, z);
    this.scene.add(this.scans.group);
    this.woods = new Woods((m) => {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.u);
        fogPatch(s);
      };
    }, renderer);
    this.woods.free = this.scans.free;
    this.scene.add(this.woods.group, this.wetness.group);
    this.wetness.floor = (x, z) => this.stand(x, z, 1e9);
  }

  private worker?: Worker;
  private tiles?: TileData;
  private want = '';
  private ask<T>(msg: string): Promise<T> {
    this.worker ??= new Worker(new URL('../surface/terrain.worker.ts', import.meta.url), { type: 'module' });
    const w = this.worker;
    return new Promise((done, fail) => {
      const hear = (e: MessageEvent<{ tiles?: TileData; land?: TerrainData }>) => {
        const r = msg === 'tiles' ? e.data.tiles : e.data.land?.kind === msg ? e.data.land : undefined;
        if (r) {
          w.removeEventListener('message', hear);
          done(r as T);
        }
      };
      w.addEventListener('message', hear);
      w.addEventListener('error', fail, { once: true });
    });
  }
  private post(msg: string) {
    const p = this.ask(msg);
    this.worker!.postMessage(`${msg}|${document.baseURI}`);
    return p;
  }

  /** Builds one world in the background and swaps it in. Safe to call early. */
  private opening: { id: string; done: Promise<boolean> } | null = null;
  /** Asking twice for the same world does the work once. Resolves to false if another world was asked for meanwhile. */
  open(world: World): Promise<boolean> {
    if (this.opening?.id === world.id && this.want === world.id) return this.opening.done;
    const done = this.build(world).finally(() => {
      if (this.opening?.done === done) this.opening = null;
    });
    this.opening = { id: world.id, done };
    return done;
  }
  private async build(world: World): Promise<boolean> {
    this.want = world.id;
    if (!this.tiles) this.tiles = (await this.post('tiles')) as TileData;
    if (this.want !== world.id) return false;
    if (this.world === world && this.ready) {
      this.reset();
      return true;
    }
    const d = (await this.post(world.kind)) as TerrainData;
    if (this.want !== world.id) return false;
    if (!this.levels.length) {
      this.buildTerrain(this.tiles);
      this.buildRocks();
      this.buildDust();
      this.buildPrints();
      this.buildFalls();
      this.buildLake();
      this.buildGrass();
      this.buildBolt();
      this.buildShip();
      this.life = new Life(
        (m) => {
          m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.u);
            fogPatch(s);
          };
        },
        this.u,
        { tH: { value: this.tex.tH }, tMask: { value: this.tex.tMask } },
      );
      this.life.amount = this.lush;
      this.scene.add(this.life.group);
    }
    this.world = world;
    this.ground = new Ground(d, this.tiles);
    for (const [k, v] of [
      ['tH', d.h],
      ['tGeo', d.geo],
      ['tMask', d.mask],
    ] as const) {
      this.tex[k].image.data = v as never;
      this.tex[k].needsUpdate = true;
    }
    const a = world.air,
      u = this.u;
    u.uAirOn.value = a ? 1 : 0;
    if (a) {
      u.uZn.value.copy(V3(a.zenith));
      u.uHz.value.copy(V3(a.horizon));
      u.uZnL.value.copy(V3(a.zenithLow));
      u.uHzL.value.copy(V3(a.horizonLow));
      u.uGlow.value.copy(V3(a.glow));
      u.uGlowK.value = a.glowK;
      u.uCovC.value.copy(V3(a.coverCol));
      u.uFogP.value.set(a.fog, a.fogH, a.coverFog, a.coverH);
    }
    u.uSlab.value = world.slabs ?? 0;
    {
      const p = world.pave;
      u.uPave.value.set(p?.[0] ?? 0, p?.[1] ?? 1, p?.[2] ?? 0, p?.[3] ?? 0);
    }
    u.uSunR.value = world.sun.radius;
    u.uSunK.value = !world.system
      ? 1
      : world.sun.radius > 0.1
        ? 0.022
        : world.sun.radius > 0.006
          ? 0.09
          : 0.7;
    u.uSunC.value.copy(V3(world.sun.color));
    for (const [k, c] of Object.entries(world.pal)) this.pal[`c_${k}`].value.copy(V3(c));
    u.uLowR.value = world.body === 'earth' ? 0.17 : 0.42;
    this.ms = this.dateOf(world.day);
    u.uSnowY.value = world.snow ?? 1e9;
    u.uRows.value = world.id === 'lavender' ? 1 : 0;
    u.uGreen.value = world.green ?? 0;
    u.uLitter.value = world.id === 'amazon' ? 1 : 0;
    u.uCalm.value = world.calm ?? 0;
    u.uMistY.value = world.mistY ?? 0;
    u.uRise.value = 0;
    if (world.sea) u.uSea.value.set(...world.sea, 1);
    else u.uSea.value.w = 0;
    for (const q of this.sites.values()) q.group.visible = false;
    this.site = null;
    if (world.build) {
      let q = this.sites.get(world.build);
      if (!q) {
        q = BUILD[world.build](
          (x, z) => this.ground.macro(x, z),
          (m) => {
            m.onBeforeCompile = (s) => {
              Object.assign(s.uniforms, this.u);
              fogPatch(s);
            };
          },
        );
        furnish(
          world.build,
          q,
          (x, z) => this.ground.macro(x, z),
          (m) => {
            m.onBeforeCompile = (s) => {
              Object.assign(s.uniforms, this.u);
              fogPatch(s);
            };
          },
        );
        this.sites.set(world.build, q);
        this.scene.add(q.group);
      }
      q.group.visible = true;
      this.site = q;
    }
    this.spot = null;
    this.hand = null;
    this.gem = null;
    if (this.gemMesh) this.gemMesh.visible = false;
    this.size = this.sized = 1;
    this.parkShip(world);
    const [nx, nz] = world.start ?? [0, 4];
    this.site?.clear?.(this.craft.x, this.craft.z);
    this.site?.near?.(nx, nz, true);
    this.prop = world.prop;
    this.uRover.value.set(1e6, 1e6, 1, 0);
    if (world.prop?.tracks)
      this.uRover.value.set(world.prop.x, world.prop.z, Math.cos(world.prop.yaw), Math.sin(world.prop.yaw));
    for (const [f, o] of this.props) o.visible = f === world.prop?.file;
    if (world.prop) this.loadProp(world.prop);
    this.lake.visible = world.liquid !== undefined;
    if (world.liquid !== undefined) {
      this.lake.position.y = world.liquid;
      u.uSeaY.value = world.liquid;
      this.beach = -1;
    }
    const look = this.scanned(world);
    this.scans.ground = this.ground;
    this.scans.water = world.liquid ?? -1e9;
    this.scans.amount = this.sharpGround && this.lush > 0.4 ? this.lush : 0;
    const sc = Promise.all([look, this.scans.open(world.body === 'earth' ? world.id : '')]);
    this.woods.ground = this.ground;
    this.woods.water = world.liquid ?? -1e9;
    this.woods.amount = Math.max(0.35, Math.min(1, this.lush));
    this.woods.scans = this.scans.amount;
    this.greens = Promise.all([
      sc,
      this.woods.open(world.body === 'earth' ? world.id : '', this.site?.group ?? null),
    ]).catch(() => {});
    u.uHot.value = world.hot ? 1 : 0;
    u.uIce.value = ['io', 'europa', 'enceladus', 'miranda', 'callisto', 'iapetus', 'ceres'].includes(
      world.body,
    )
      ? 1
      : 0;
    const gi = world.giant;
    (this.earth.material as THREE.ShaderMaterial).blending =
      world.body === 'earth' ? THREE.AdditiveBlending : THREE.NoBlending;
    this.earth.visible = !!gi;
    this.ring.visible = gi?.body === 'saturn';
    if (gi) {
      const m = (this.earth.material as THREE.ShaderMaterial).uniforms,
        own = gi.body === 'earth';
      m.uOwn.value = own ? 1 : 0;
      m.tA.value = this.map(gi.body);
      m.uDim.value = 1 / (world.expo ?? 1);
      this.earth.scale.setScalar(Math.sin((gi.deg / 2) * RAD) * 9);
    }
    this.plumes.forEach((m, i) => {
      const p = world.plumes?.[i];
      m.visible = !!p;
      if (!p) return;
      m.position.set(p.x, this.ground.macro(p.x, p.z) - 6, p.z);
      m.scale.set(p.w, p.h, 1);
      const q = (m.material as THREE.ShaderMaterial).uniforms;
      q.uC.value.copy(V3(p.color));
      q.uUmb.value = p.umbrella ? 1 : 0;
    });
    this.u.uEarth.value =
      world.body !== 'earth' ? 0 : world.id === 'everest' || world.id === 'antarctica' ? 0.7 : 1;
    this.life!.open(world.body === 'earth' ? world.id : '', world.liquid);
    this.apronOn = false;
    if (world.id === 'apollo15') await this.farLand();
    if (this.want !== world.id) return false;
    this.shadeSun.set(9, 9, 9);
    this.reset();
    this.inside = true;
    this.ready = true;
    this.update(0.001, 0);
    return true;
  }
  private reset() {
    const w = this.world;
    if (this.ecl) {
      this.ecl = null;
      this.glasses = false;
    }
    this.rate = 60;
    this.driving = false;
    this.rover?.hide();
    this.rockJob = this.pebbleJob = null;
    this.rockAt.set(1e9, 0);
    this.pebbleAt.set(1e9, 0);
    this.envSun = 9;
    const [sx, sz] = w.start ?? [0, 4];
    this.pos.set(sx, this.stand(sx, sz, 1e9), sz);
    this.camY = this.pos.y;
    this.vel.set(0, 0, 0);
    this.yaw = w.yaw;
    this.pitch = w.pitch ?? -0.03;
    this.lookYaw = w.yaw;
    this.lookPitch = this.pitch;
    this.printN = 0;
    this.prints.count = 0;
    this.walked = 0;
    this.grounded = true;
    this.camera.fov = 66;
    this.camera.updateProjectionMatrix();
    this.setWeather(w.weather[0], true);
    this.setHour(w.hour);
    this.clouds.reset();
    this.rush = true;
  }
  /** This year's date, or the given month and day, at the present time of day. */
  private dateOf(d?: [number, number]) {
    const n = new Date();
    return d
      ? Date.UTC(this.world.year ?? n.getUTCFullYear(), d[0] - 1, d[1], n.getUTCHours(), n.getUTCMinutes())
      : Date.now();
  }
  setWeather(w: Weather, at = false) {
    this.weather = w;
    if (this.world.day && this.ready) {
      const h = this.hour;
      this.ms = this.dateOf(w.day ?? this.world.day);
      this.setHour(h);
    }
    if (w.at !== undefined) this.setHour(w.at);
    else if (this.world.body === 'earth' && w.noon === undefined && this.ready && this.sunDir.y < -0.02)
      this.setHour(this.world.hour);
    if (w.noon !== undefined) {
      // move to the season in which this weather happens
      const h = this.hour,
        from = this.ms;
      let best = 1e9,
        pick = from;
      for (let d = 0; d < 687; d += 3) {
        this.ms = from + d * 1.02749 * 86400000;
        this.setHour(12);
        const e = Math.abs(this.sunDir.y - w.noon);
        if (e < best) {
          best = e;
          pick = this.ms;
        }
        if (e < 0.012) break;
      }
      this.ms = pick;
      this.setHour(h);
    }
    if (at) this.now = mixOf(w, this.world.air?.base ?? 0);
  }
  /** 0..1 loudness of wind and blowing sand. */
  get gale() {
    return this.world.air ? clamp(this.now.wind / 25, 0, 1) : 0;
  }

  set px(v: number) {
    this.sky.uniforms.uPx.value = v;
    if (this.motes) this.motes.uniforms.uPx.value = v;
    this.pxv = v;
  }
  private pxv = 1;
  private life: Life | null = null;
  private lushV = 1;
  /** 0..1, how many plants are drawn around the walker. */
  get lush() {
    return this.lushV;
  }
  set lush(v: number) {
    this.lushV = v;
    if (this.life) this.life.amount = v;
  }

  setShadow(size: number) {
    this.sun.castShadow = this.wide.castShadow = size > 0;
    this.wideKey = '';
    {
      const w = Math.max(1024, size),
        s = this.wide.shadow;
      if (size > 0 && s.mapSize.x !== w) {
        s.mapSize.set(w, w);
        s.map?.dispose();
        s.map = null;
      }
    }
    if (size > 0 && this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
  }

  // --- time -----------------------------------------------------------------
  private frame = new THREE.Matrix4();
  private sunLon = 0;
  private get dir() {
    return this.world.retro ? -1 : 1;
  }
  get hour() {
    return (((12 + (this.world.lon * RAD - this.sunLon) / (15 * RAD)) % 24) + 24) % 24;
  }
  setHour(h: number) {
    // The Sun drifts a little against the stars, so this settles in a few steps.
    for (let i = 0; i < 4; i++) {
      this.solve();
      let d = h - this.hour;
      if (d > 12) d -= 24;
      if (d < -12) d += 24;
      this.ms += (d * this.dir * this.world.solarDay * 86400000) / 24;
    }
    this.solve();
  }

  /** Sun and star directions for the current moment, seen from this site. */
  private solve() {
    if (!SPIN[this.world.body]) {
      // a world of another star: its sun stands still, or crosses the sky at a slant
      const f = this.world.fixed,
        day = this.world.solarDay * 86400000,
        H = ((((this.ms / day) % 1) + 1) % 1) * 2 * Math.PI;
      this.sunLon = f
        ? this.world.lon * RAD - ((this.world.hour - 12) * Math.PI) / 12
        : this.world.lon * RAD - H + Math.PI;
      if (f) {
        const a = f[0] * RAD,
          e = f[1] * RAD;
        this.sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
      } else {
        const h0 = H - Math.PI,
          t = this.world.lat * RAD;
        this.sunDir.set(-Math.sin(h0), Math.cos(h0) * Math.cos(t), Math.cos(h0) * Math.sin(t)).normalize();
      }
      this.frame.makeRotationFromEuler(new THREE.Euler(0.7, f ? 0 : H * 0.98, 0.4));
      this.sky.quaternion.setFromRotationMatrix(this.frame);
      return;
    }
    const sp = SPIN[this.world.body],
      host = planet(sp.host),
      lat = this.world.lat * RAD,
      lon = this.world.lon * RAD;
    const M = bodyRotation(sp.pole, sp.w, this.ms, M1);
    const s = planetPosition(host.el, host.rate, this.ms, T1).negate().normalize();
    T2.copy(s).applyMatrix4(M2.copy(M).transpose());
    this.sunLon = Math.atan2(-T2.z, T2.x);
    const up = T3.set(Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon));
    const east = T4.set(0, 1, 0).cross(up).normalize(),
      south = T5.copy(east).cross(up);
    this.frame.makeBasis(east.applyMatrix4(M), up.applyMatrix4(M), south.applyMatrix4(M)).transpose();
    this.sunDir.copy(s).applyMatrix4(this.frame).normalize();
    if (this.ecl) this.sunDir.copy(this.ecl.at(this.ms).sun);
    this.sky.quaternion.setFromRotationMatrix(this.frame);
    if (this.world.body === 'earth') this.moonAt(this.earthDir).applyMatrix4(this.frame).normalize();
    else if (this.world.giant) this.earthDir.setFromMatrixColumn(M, 0).applyMatrix4(this.frame); // these moons always turn the same side to their planet
  }
  /** The total eclipse that is going on, if any. */
  ecl: Shadow | null = null;
  glasses = false;
  eclNear = false;
  private keepRate = 60;
  /** Goes to the day when the shadow of the Moon really crosses this place, twelve minutes before. */
  eclipse(on = true) {
    const d = eclipseAt(this.world.id);
    if (on && d) {
      if (!this.ecl) this.keepRate = this.rate;
      this.setWeather(this.world.weather.find((w) => w.id === 'clear') ?? this.world.weather[0], true);
      this.ecl = new Shadow(d, this.world.lat, this.world.lon);
      this.ms = this.ecl.from - 660000;
    } else if (this.ecl) {
      this.ecl = null;
      this.glasses = false;
      this.rate = this.keepRate;
      const h = this.hour;
      this.ms = this.dateOf(this.world.day!);
      this.setHour(h);
      this.fov = 66;
    }
  }
  /** Turns to the Sun; near brings it closer, as binoculars would. */
  faceSun(near = false) {
    this.lookYaw = Math.atan2(-this.sunDir.x, -this.sunDir.z);
    this.lookPitch = Math.asin(clamp(this.sunDir.y, -1, 1));
    this.fov = near ? 9 : 66;
  }
  private darken() {
    const u = this.u,
      e = this.ecl;
    if (!e) {
      if (u.uEc.value !== 1 || u.uMoonD.value.w) {
        u.uEc.value = 1;
        u.uEcT.value = 0;
        u.uMoonD.value.w = 0;
        u.uGls.value = 0;
        this.bloom = 0.32;
        u.uSunR.value = this.world.sun.radius;
      }
      return;
    }
    this.rate = e.pace(this.ms);
    {
      const k = lerp(1, 2.1, smoothstep(this.camera.fov, 14, 50));
      u.uSunR.value = e.sunR * k;
      T1.copy(e.moon).sub(e.sun).multiplyScalar(k).add(e.sun).normalize();
      u.uMoonD.value.set(T1.x, T1.y, T1.z, e.moonR * k);
    }
    u.uEc.value = 0.045 + 0.955 * Math.pow(e.light, 0.36);
    u.uEcT.value = e.total;
    this.bloom = 0.32 * (1 - 0.72 * e.total);
    const s = (this.ms - e.max) / 1000,
      side = s < 0 ? -1 : 1;
    u.uEcD.value.set(side, 0.15 * side, 1 - smoothstep(Math.abs(s), 60, 420));
    u.uGls.value = this.glasses ? 1 : 0;
  }
  /** Direction of the Moon from Earth, from the largest terms of its motion (good to about a degree). */
  private moonAt(out: THREE.Vector3) {
    const d = (this.ms - Date.UTC(2000, 0, 1, 12)) / 86400000,
      s = (a: number) => Math.sin(a * RAD),
      M = 134.963 + 13.064993 * d,
      F = 93.272 + 13.22935 * d,
      D = 297.85 + 12.190749 * d,
      S = 357.529 + 0.98560028 * d;
    const l =
        (218.316 +
          13.176396 * d +
          6.289 * s(M) +
          1.274 * s(2 * D - M) +
          0.658 * s(2 * D) +
          0.214 * s(2 * M) -
          0.186 * s(S) -
          0.114 * s(2 * F)) *
        RAD,
      b = (5.128 * s(F) + 0.281 * s(M + F)) * RAD;
    return out.set(Math.cos(l) * Math.cos(b), Math.sin(b), -Math.sin(l) * Math.cos(b));
  }
  /** Screen rain, drawn by the final pass. */
  /** What the graphics menu asks for: real drops, the waves of the sea, how much cloud, how bright lightning is, and stronger sunlight. */
  taste = { rain: 'real', sea: 1.15, cloud: 1, flash: 1, sun: true };
  private wetness = new Rain();
  private wetLight = new THREE.Vector3();
  private windV = new THREE.Vector3();
  private cloudOnly = false;
  get rainOut() {
    return this.taste.rain !== 'simple';
  }
  get rain() {
    return this.taste.rain !== 'off' &&
      this.world.body === 'earth' &&
      this.weather.fall === 'rain' &&
      this.ready
      ? this.now.rate * (1 - this.u.uRise.value)
      : 0;
  }
  get temperature() {
    return this.world.temp(this.hour) - (this.ecl ? 5 * (1 - this.ecl.light) ** 2 : 0);
  }

  private map(id: string) {
    let t = this.maps.get(id);
    if (!t) {
      t = new THREE.TextureLoader().load(`./textures/${id}.jpg`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.maps.set(id, t);
    }
    return t;
  }

  // --- building -------------------------------------------------------------
  private buildSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...this.u, uDisc: { value: 1 } },
      vertexShader: `varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,
      fragmentShader: `varying vec3 vD; uniform float uDisc,uHigh,uSunR,uCum,uAurora,uAlt,uGls; uniform vec4 uMoonD; uniform sampler2D tSkyC; uniform vec2 uRes; ${ATMOS} ${NOISE} void main(){ vec3 d=normalize(vD); vec3 c=skyColor(d);
        float a=acos(clamp(dot(d,uSun),-1.,1.)), veil=0.;
        if(uHigh>.01&&d.y>.01){ vec2 q=d.xz/(d.y+.12); q=mat2(.92,-.39,.39,.92)*q; vec2 w=vec2(fbm(vec3(q*.7,uTime*.004),3),fbm(vec3(q*.7+9.,uTime*.004),3))*1.1;
          float f=fbm(vec3((q+w)*vec2(.65,2.6)+uTime*vec2(.006,.002),3.),5)*1.3+fbm(vec3((q+w*.5)*vec2(3.,9.),7.),4)*.35;
          veil=smoothstep(-.06,.62,f)*uHigh*smoothstep(.01,.16,d.y); float day=smoothstep(-.14,.2,uSun.y), mu=max(dot(d,uSun),0.);
          vec3 cc=mix(vec3(1.,.72,.55),vec3(.98,.95,.95),smoothstep(.03,.4,uSun.y))*(.55+.9*pow(mu,6.)+.25*f)*day*uEc*uEc; c=mix(c,cc,veil*.7); }
        float under=-d.y-.012-uRise*.18;
        if(uAlt>.01&&under>-.02){ // Earth from above: sea, land and fields of cloud, lost in haze towards the horizon
          float dn=max(-d.y,.01); vec2 q=d.xz/dn*(uAlt+.6)+vec2(uTime*.02,0.); float day=smoothstep(-.1,.22,uSun.y); float w=fbm(vec3(q*.035,2.),4); float land=smoothstep(-.02,.05,w+fbm(vec3(q*.21,5.),4)*.35-.05);
          vec3 g=mix(vec3(.016,.060,.135),mix(vec3(.085,.115,.050),vec3(.26,.21,.13),smoothstep(-.2,.3,fbm(vec3(q*.12,8.),4))),land); vec2 w2=vec2(fbm(vec3(q*.09,1.),3),fbm(vec3(q*.09,6.),3))*2.2; float n=fbm(vec3(q*.16+w2,3.),6)+.3*fbm(vec3(q*1.1,4.),4), n2=fbm(vec3(q*.16+w2+uSun.xz*.10,3.),6)+.3*fbm(vec3(q*1.1+uSun.xz*.3,4.),4); float k=smoothstep(-.10,.24,n);
          g*=1.-.45*smoothstep(-.10,.24,n2)*(1.-k); vec3 cl=vec3(.90,.92,.95)*clamp(.80+(n-n2)*1.6,.35,1.15); vec3 e=mix(g*1.5,cl,k)*day; float hz=exp(-max(under,0.)*mix(7.,11.,uRise)); vec3 hc=mix(uHz,vec3(.50,.68,.95),.45)*day; c=mix(c,mix(e,hc,hz*.92),smoothstep(-.004,.012,under)); }
        if(uCum>.01&&d.y>.012&&uVolK<.99){ vec2 q=d.xz/(d.y+.10)*1.15+vec2(uTime*.006,uTime*.002); float n=fbm(vec3(q,uTime*.012),6)+.35*fbm(vec3(q*3.1,uTime*.02+4.),4), th=mix(.42,-.75,uCum); float k=smoothstep(th,th+.30,n); if(k>.001){ vec2 sd=uSun.xz/max(length(uSun.xz),.2)*.16; float n2=fbm(vec3(q+sd,uTime*.012),5), day=smoothstep(-.12,.2,uSun.y), mu=max(dot(d,uSun),0.); float lit=clamp(.62+(n-n2)*1.5-uCum*uCum*.42-(n-th)*.22,.06,1.15); vec3 warm=mix(vec3(1.,.56,.32),vec3(1.,.98,.95),smoothstep(.02,.34,uSun.y))*(1.-uStorm*.62); vec3 cc=(warm*lit*1.12+vec3(.10,.13,.18)*(1.-uStorm*.5))*(day*.98+.010)+warm*pow(mu,9.)*(1.-k*.8)*day*.9+vec3(.5,.58,.9)*uFlash*(.3+n*.6); cc*=uEc*uEc; k*=smoothstep(.012,.10,d.y)*.97*(1.-uVolK); c=mix(c,cc,k); veil=max(veil,k*1.6); } }
        if(uAurora>.01&&d.y>.03){ vec2 q=d.xz/(d.y+.22); float sum=0.,top=0.; for(int i=0;i<14;i++){ float hh=float(i)/14.; vec2 p=q*(1.+hh*.55); float w=gnoise(vec3(p*vec2(.55,1.1),uTime*.035))+.5*gnoise(vec3(p*1.7+4.,uTime*.05)); float band=exp(-pow(w/.055,2.)); float r=.45+.9*max(gnoise(vec3(p.x*9.+w*4.,p.y*2.,uTime*.25)),0.); sum+=band*r*exp(-hh*2.6); top+=band*r*hh*exp(-hh*1.6); } float dk=smoothstep(.02,-.14,uSun.y); c+=(vec3(.10,1.,.42)*sum*.15+vec3(.62,.12,.60)*top*.16)*uAurora*dk*smoothstep(.03,.25,d.y)*(1.-uStorm); }
        if(uMoonD.w>0.){ // The Sun at its true size, the Moon in front of it, and the corona that only shows when the last bead of light is gone
          float sa=length(d-uSun), ma=length(d-uMoonD.xyz), px=max(fwidth(sa),1e-5), out1=smoothstep(uMoonD.w-px,uMoonD.w+px,ma), disc=1.-smoothstep(uSunR-px,uSunR+px,sa);
          vec3 rt=normalize(cross(vec3(0.,1.,0.),uSun)), up2=cross(uSun,rt); vec2 q=vec2(dot(d-uSun,rt),dot(d-uSun,up2))/uSunR; float x=max(length(q),1.), th=atan(q.y,q.x)+.5;
          float cv=(1.-smoothstep(.0,.03,uEc-.045))*uDisc; vec3 co=vec3(0.); if(x<14.){ float ray=.55+.6*fbm(vec3(cos(th)*2.6,sin(th)*2.6,x*.10+2.),4)+.45*pow(abs(cos(th)),6.)+.35*gnoise(vec3(cos(th)*9.,sin(th)*9.,x*.25)); co=vec3(1.,.97,.94)*(.85*exp(-(x-1.)*3.2)+.34*exp(-(x-1.)*1.05)*ray+.10*ray*ray/(x*x))*smoothstep(14.,7.,x); float pr=smoothstep(.16,.42,fbm(vec3(cos(th)*5.,sin(th)*5.,7.),3))*exp(-(x-1.)*26.); co+=vec3(1.,.22,.34)*pr*2.6; }
          c=mix(c,vec3(.010,.013,.022),(1.-out1)*cv*uAirOn); c+=co*cv*out1*max(1.-veil,0.);
          float lim=.55+.45*sqrt(max(1.-sa*sa/(uSunR*uSunR),0.)); c+=mix(uSunC,vec3(1.,.42,.08),uGls)*disc*out1*lim*mix(46.,60.,uGls)*max(1.-veil*.62,0.)*uDisc;
          float gl=smoothstep(.045,.30,uEc); c+=uSunC*uDisc*(1.-uGls)*(.9*exp(-sa*60.)*gl+(1.-gl)*smoothstep(.0455,.06,uEc)*(3.2*exp(-length(d-uSun-normalize(uSun-uMoonD.xyz+1e-7)*uSunR)*150.)+.5*exp(-sa*22.)));
        } else c+=uSunC*(1.-smoothstep(uSunR*.84,uSunR*1.15,a))*uDisc*uSunK*(uSunR>.006?.45+.75*sqrt(max(1.-a*a/(uSunR*uSunR*1.2),0.))+.25*fbm(d*(3./uSunR),4):1.)*mix(60.,34.,uAirOn)*(1.-smoothstep(.2,.75,uStorm))*max(1.-veil*.62,0.);
        if(uAirOn<.5) c+=uSunC*uDisc*(.35*exp(-a*26.)+.05*exp(-a*7.));
        if(uVolK>.001){ vec4 cl=vec4(0.); { vec2 cq=gl_FragCoord.xy/uRes, cp=1.35/vec2(textureSize(tSkyC,0)); float cw=0.; for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ float w=exp(-float(x*x+y*y)*.32); cl+=texture2D(tSkyC,cq+vec2(x,y)*cp)*w; cw+=w; } cl/=cw; } c=mix(c,c*cl.a+cl.rgb,uVolK); }
        gl_FragColor=vec4(c,1.); }`,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat);
    dome.renderOrder = -30;
    dome.frustumCulled = false;
    this.scene.add(dome);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...this.u, uDisc: { value: 0 }, uVolK: { value: 0 } },
      vertexShader: mat.vertexShader,
      fragmentShader: mat.fragmentShader,
    });
    this.envScene.add(new THREE.Mesh(dome.geometry, envMat));

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    g.setAttribute(
      'c',
      new THREE.BufferAttribute(new Float32Array([0.55, 0.75, 1, 1, 0.95, 0.85, 1, 0.9, 0.75]), 3),
    );
    this.planets = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.sky.uniforms,
        vertexShader: `attribute vec3 c; varying vec3 vC; uniform float uGain,uPx; void main(){ vC=c*uGain*5.; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_PointSize=7.*uPx; }`,
        fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-r*r*5.),1.); }`,
      }),
    );
    this.planets.renderOrder = -18;
    this.planets.frustumCulled = false;
    this.scene.add(this.planets);

    // Earth, as it hangs in the lunar sky, lit from the true direction of the Sun.
    const day = this.map('earth'),
      aux = new THREE.TextureLoader().load('./textures/earth_aux.jpg');
    this.earth = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 40),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          ...this.u,
          tA: { value: day },
          tB: { value: aux },
          uOwn: { value: 1 },
          uDim: { value: 1 },
        },
        vertexShader: `varying vec2 vU; varying vec3 vN,vV; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=normalize(w.xyz); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*w.xyz,1.); }`,
        fragmentShader: `varying vec2 vU; varying vec3 vN,vV; uniform sampler2D tA,tB; uniform vec3 uSun; uniform float uOwn,uDim; void main(){ vec3 n=normalize(vN); if(uOwn<.5){ float g=smoothstep(-.04,.9,dot(n,uSun)), mu=max(dot(n,-vV),0.); gl_FragColor=vec4(texture2D(tA,vU).rgb*(.35+.65*pow(mu,.5))*g*1.25*uDim+.0015,1.); return; } float l=smoothstep(-.08,.25,dot(n,uSun)); vec3 c=mix(texture2D(tA,vU).rgb,vec3(1.),smoothstep(.1,.9,texture2D(tB,vU).b)*.9);
        float rim=pow(max(1.-max(dot(n,-vV),0.),0.),2.5); gl_FragColor=vec4((c+vec3(.25,.5,1.)*rim*.9)*l*1.5*uDim+.002,1.); }`,
      }),
    );
    this.earth.renderOrder = -17;
    this.earth.frustumCulled = false;
    this.earth.visible = false;
    this.scene.add(this.earth);
    // Seen from Enceladus, Saturn's rings are edge-on: a bright line.
    this.ring = new THREE.Mesh(
      new THREE.CylinderGeometry(2.27, 2.27, 0.012, 96, 1),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: `void main(){ vec4 w=modelMatrix*vec4(position,1.); gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*w.xyz,1.); }`,
        fragmentShader: `void main(){ gl_FragColor=vec4(.78,.70,.55,1.); }`,
      }),
    );
    this.ring.renderOrder = -16;
    this.ring.frustumCulled = false;
    this.ring.visible = false;
    this.scene.add(this.ring);
    for (let i = 0; i < 4; i++) {
      const g = new THREE.PlaneGeometry(2, 1);
      g.translate(0, 0.5, 0);
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            ...this.u,
            uC: { value: new THREE.Vector3(1, 1, 1) },
            uUmb: { value: 0 },
            uSeed: { value: i * 3.7 },
          },
          vertexShader: `varying vec2 vP; varying vec3 vW; void main(){ vP=vec2(position.x,position.y); vec3 c=modelMatrix[3].xyz, f=cameraPosition-c; vec3 r=normalize(vec3(f.z,0.,-f.x)); vec3 w=c+r*position.x*length(modelMatrix[0].xyz)+vec3(0.,position.y*length(modelMatrix[1].xyz),0.); vW=w; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
          fragmentShader: `varying vec2 vP; varying vec3 vW; uniform vec3 uC,uSun; uniform float uUmb,uSeed,uTime; ${NOISE} void main(){ float x=vP.x,y=vP.y,a;
          if(uUmb>.5){ float r=length(vec2(x,(y-.02)*1.02)); float th=atan(x,max(y,1e-3)); float rim=exp(-pow((r-.93)/.05,2.))*1.3+exp(-pow((r-.72)/.2,2.))*.42; float n=.7+.6*fbm(vec3(th*5.,r*3.-uTime*.12,uSeed),4); a=rim*n*smoothstep(1.62,.7,abs(th)); a+=exp(-pow(x/(.03+.10*y),2.))*exp(-y*2.4)*1.1; a*=smoothstep(1.,.985,abs(x)); }
          else { float w=.045+.62*pow(y,1.25); float q=x/w; float n=fbm(vec3(q*1.6,y*5.-uTime*.55,uSeed+uTime*.03),5); a=exp(-q*q*1.7)*(.55+1.1*n)*pow(1.-y,1.4)*1.5; a+=exp(-pow(x/(.018+.09*y),2.))*exp(-y*3.2)*1.6*(.8+.5*n); a*=1.-smoothstep(.8,1.,abs(x)); }
          vec3 V=normalize(vW-cameraPosition); float fw=.35+1.5*pow(max(dot(V,uSun),0.),5.); gl_FragColor=vec4(uC*max(a,0.)*fw*smoothstep(-.12,.03,uSun.y)*.75,1.); }`,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = 6;
      m.visible = false;
      this.plumes.push(m);
      this.scene.add(m);
    }
  }

  private buildTerrain(d: TileData) {
    const tex = (
      data: BufferSource,
      w: number,
      f: THREE.PixelFormat,
      type: THREE.TextureDataType,
      repeat = false,
    ) => {
      const t = new THREE.DataTexture(data as never, w, w, f, type);
      if (repeat) {
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.anisotropy = 16;
      }
      if (type !== THREE.FloatType) {
        t.magFilter = THREE.LinearFilter;
        if (!repeat) t.minFilter = THREE.LinearFilter;
      }
      t.needsUpdate = true;
      return t;
    };
    const f = new Float32Array(N * N),
      half4 = new Uint16Array(N * N * 4),
      byte4 = new Uint8Array(N * N * 4);
    this.tex = {
      tH: tex(f, N, THREE.RedFormat, THREE.FloatType),
      tGeo: tex(half4, N, THREE.RGBAFormat, THREE.HalfFloatType),
      tMask: tex(byte4, N, THREE.RGBAFormat, THREE.UnsignedByteType),
    };
    const U = {
      ...this.u,
      ...this.pal,
      ...this.photo,
      uRover: this.uRover,
      tH: { value: this.tex.tH },
      tGeo: { value: this.tex.tGeo },
      tMask: { value: this.tex.tMask },
      tBump: { value: tex(d.bumps, TILE_N, THREE.RGBAFormat, THREE.HalfFloatType, true) },
      tMicro: { value: tex(d.micro, TILE_N, THREE.RGBAFormat, THREE.HalfFloatType, true) },
    };

    const G = 128,
      H = G / 2;
    const grid = (hole: number) => {
      const p: number[] = [],
        idx: number[] = [],
        at = new Map<number, number>();
      const v = (i: number, j: number) => {
        const k = j * 1000 + i;
        let n = at.get(k);
        if (n === undefined) {
          n = p.length / 3;
          p.push(i - H, 0, j - H);
          at.set(k, n);
        }
        return n;
      };
      for (let j = 0; j < G; j++)
        for (let i = 0; i < G; i++) {
          if (Math.abs(i + 0.5 - H) < hole && Math.abs(j + 0.5 - H) < hole) continue;
          const a = v(i, j),
            b = v(i + 1, j),
            c = v(i, j + 1),
            e = v(i + 1, j + 1);
          if ((i + j) & 1) idx.push(a, c, b, b, c, e);
          else idx.push(a, c, e, a, e, b);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(
          new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
          3,
        ),
      );
      g.setIndex(idx);
      return g;
    };
    const blank = (v: number[]) => {
      const t = new THREE.DataArrayTexture(new Uint8Array(Array(4).fill(v).flat()), 1, 1, 4);
      t.needsUpdate = true;
      return t;
    };
    this.scan.tSc.value ??= blank([128, 128, 128, 255]);
    this.scan.tSn.value ??= blank([128, 128, 255, 255]);
    Object.assign(U, this.scan);
    const full = grid(-1),
      ring = grid(H / 2 - 2);
    for (let l = 0; l < 9; l++) {
      const cell = 0.25 * 2 ** l,
        own = { uCell: { value: cell }, uCenter: { value: new THREE.Vector2() } };
      const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0 });
      mat.customProgramCacheKey = () => 'terrain';
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, U, own);
        s.vertexShader = s.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
          uniform sampler2D tH,tBump,tMask; uniform float uCell; uniform vec2 uCenter; varying vec3 vWorld;
          vec4 bs(float t){ float a=1.-t,t2=t*t,t3=t2*t; return vec4(a*a*a,3.*t3-6.*t2+4.,-3.*t3+3.*t2+3.*t+1.,t3)/6.; }
          float macroH(vec2 p){ vec2 g=(p/${SIZE}.+.5)*${N}.-.5; ivec2 b=ivec2(floor(g)); vec2 f=fract(g); vec4 X=bs(f.x),Y=bs(f.y); float s=0.;
            for(int j=0;j<4;j++) for(int i=0;i<4;i++) s+=texelFetch(tH,clamp(b+ivec2(i-1,j-1),ivec2(0),ivec2(${N - 1})),0).r*X[i]*Y[j]; return s; }`,
          )
          .replace(
            '#include <begin_vertex>',
            `
            float edge=max(abs(position.x),abs(position.z))/${H}., mo=smoothstep(.72,.94,edge);
            vec2 g2=position.xz-mod(position.xz,2.)*mo, wp=uCenter+g2*uCell; float dc=distance(wp,cameraPosition.xz);
            float hh=macroH(wp), fade=1.-smoothstep(40.,120.,dc);
            if(fade>0.){ float dk=textureLod(tMask,wp/${SIZE}.+.5,0.).g; vec2 bp=textureLod(tBump,wp/${TILE_SIZE}.,0.).rg; hh+=fade*(bp.r*.1*(1.-dk*.85)+bp.g*.075*(.15+.85*dk)); }
            vec3 transformed=vec3(wp.x,hh,wp.y); vWorld=transformed;`,
          );
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
          uniform vec4 uSea; uniform float uSeaY; varying vec3 vWorld; uniform sampler2D tReal; uniform vec3 uReal; uniform sampler2D tGeo,tMask,tBump,tMicro,tShade; uniform vec4 uRover,uPave; uniform vec3 c_dust,c_soil,c_dark,c_strataA,c_strataB,c_duneA,c_duneB; uniform float uFrost,uSlab,uHot,uIce,uGreen,uWet,uLitter,uEarth,uSnowY,uRows,uScan; uniform highp sampler2DArray tSc,tSn; uniform vec3 uSm[4]; uniform vec4 uSt; vec3 gLava; vec3 gN; float gShade; float gTrack; ${ATMOS} ${NOISE}
          /** One scanned photo of ground, shifted from patch to patch so that it never visibly repeats. Colours come out as a factor around 1. */
          void scan(vec2 uv,int l,float dc,out vec3 c,out vec2 n){ vec2 dx=dFdx(uv)*1.35,dy=dFdy(uv)*1.35; float k=textureLod(tBump,uv*.031,0.).r*9.+8., ia=floor(k), f=k-ia; vec2 a=sin(vec2(3.,7.)*ia)*.5,b=sin(vec2(3.,7.)*(ia+1.))*.5; vec3 ca=textureGrad(tSc,vec3(uv+a,l),dx,dy).rgb, cb=textureGrad(tSc,vec3(uv+b,l),dx,dy).rgb; float m=smoothstep(.2,.8,f-.3*dot(ca-cb,vec3(1.))); c=mix(ca,cb,m)/uSm[l]; n=mix(textureGrad(tSn,vec3(uv+a,l),dx,dy).rg,textureGrad(tSn,vec3(uv+b,l),dx,dy).rg,m)*2.-1.; n.y=-n.y;
            float fr=smoothstep(14.,120.,dc); if(fr>.01){ vec2 u2=uv*.137+.3; vec3 c2=textureGrad(tSc,vec3(u2,l),dx*.137,dy*.137).rgb/uSm[l]; vec2 n2=textureGrad(tSn,vec3(u2,l),dx*.137,dy*.137).rg*2.-1.; c=mix(c,c2,fr*.65); n=mix(n,vec2(n2.x,-n2.y),fr*.7); } c=mix(vec3(1.),c,.66); n*=.72; /* a little less contrast, so that sand looks like sand and not like noise */ }
          mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
          /** Gullies and ribs that water has cut straight down a slope: how high, and how steep across. */
          vec3 gully(vec2 p,vec2 dir){ vec2 ip=floor(p), fp=p-ip; float va=0.; vec3 r=vec3(0.); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=vec2(i,j), h=vec2(hash12(ip+o+3.),hash12(ip+o+41.)); vec2 q=fp-o-h*.95; float w=exp(-dot(q,q)*2.2), m=dot(q,dir)*6.2832; va+=w; r+=vec3(cos(m),-sin(m)*dir)*w; } return r/va; }`,
          )
          .replace(
            '#include <map_fragment>',
            `
            vec2 wp=vWorld.xz, muv=wp/${SIZE}.+.5; vec4 geo=texture2D(tGeo,muv), mk=texture2D(tMask,muv);
            float dc=distance(vWorld,cameraPosition), n1=1.-smoothstep(20.,70.,dc), n2=1.-smoothstep(90.,420.,dc), dune=mk.g, rock=mk.b;
            const mat2 A=mat2(.8,-.6,.6,.8), B2=mat2(.28,-.96,.96,.28);
            vec2 dX=dFdx(wp), dY=dFdy(wp); vec4 m0=texture2D(tMicro,wp/${TILE_SIZE}.), m1=vec4(0.), m2=texture2D(tMicro,B2*wp/83.);
            // Fine layers have faded out with distance, so they are read only near the walker.
            vec4 b1=vec4(0.); if(n1>0.){ m1=textureGrad(tMicro,A*wp/3.1,A*dX/3.1,A*dY/3.1); b1=textureGrad(tBump,A*wp/3.1,A*dX/3.1,A*dY/3.1)*min(1.,n1*4.); }
            vec4 b2=texture2D(tBump,B2*wp/83.), b3=texture2D(tBump,wp/511.), b0=texture2D(tBump,wp/${TILE_SIZE}.);
            vec2 slope=geo.xy; float steep=length(geo.xy);
            float cliff=smoothstep(.30,.62,steep+b2.r*.12)*(.35+.65*rock);
            vec2 det=m0.xy*.1*(1.-dune*.85)+m0.zw*.075*(.15+.85*dune)*(1.-uIce*.9)*(1.-.85*smoothstep(120.,520.,dc));
            float n0=1.-smoothstep(5.,24.,dc); vec4 m3=vec4(0.),b4=vec4(0.); if(n0>0.){ m3=textureGrad(tMicro,B2*wp/.61,B2*dX/.61,B2*dY/.61); b4=textureGrad(tBump,B2*wp/.61,B2*dX/.61,B2*dY/.61); } det+=(m1.xy*A)*.21*n1*(1.-dune*.7)+(m3.xy*B2)*.22*n0*(1.-dune*.4)+(m2.xy*B2)*mix(.36,.55,uEarth)*n2*(1.-dune*.8);
            float n3=1.-smoothstep(260.,1300.,dc); float yy=vWorld.y+b2.r*2.2+b3.r*7.; vec2 al=vec2(wp.x+wp.y*.7,wp.y-wp.x*.6);
            // Beds of rock, thick and thin, none like another; and the streaks that rain has washed down them
            float l1=texture2D(tBump,vec2(yy/620.,.13)).r, l2=texture2D(tBump,vec2(yy/150.,.41)).r, l3=texture2D(tBump,vec2(yy/39.,.73+al.x/2600.)).r, wash=cliff>.01?texture2D(tBump,vec2(al.x/46.,yy/420.)).r+.6*texture2D(tBump,vec2(al.y/19.,yy/150.)).r:0.;
            float layer=.5+l1*1.0+l2*.85+l3*.5*mix(.35,1.,n3); float bb=b2.r*mix(.3,1.,n3);
            det+=normalize(geo.xy+1e-4)*(l3*.9+l2*.5+wash*.35)*cliff*.62*mix(.55,1.,n2);
            float crack=0., plate=.5;
            if(uSlab>.01&&n2>0.){ vec2 q=wp*.42+b0.r*.35+b1.r*.10, ci=floor(q); float d1=9.,d2=9.; vec2 id=vec2(0.); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=ci+vec2(i,j); vec2 r=o+.15+.7*vec2(hash12(o),hash12(o+71.))-q; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; id=o; } else if(d<d2) d2=d; }
              float e=sqrt(d2)-sqrt(d1); crack=(1.-smoothstep(.008,.06,e))*uSlab*n2; plate=hash12(id+9.); det=mix(det,det*.4+(vec2(hash12(id+3.),hash12(id+5.))-.5)*.16,uSlab*n2)+crack*vec2(.3,-.2); }
            det*=mix(1.,.5+.5*cliff,uEarth*(1.-smoothstep(.1,.4,rock)));
            // Paving: 1 small cubes of basalt, 2 large flags, 3 rolled gravel. It lies flat, so the ground loses its lumps.
            float pv=0., pj=0., pt=.5; if(uPave.x>.5){ pv=(1.-smoothstep(uPave.y*.8,uPave.y,length(wp-vec2(uPave.z,uPave.w))+b3.r*14.))*(1.-cliff)*(1.-smoothstep(.45,.62,mk.a)); det*=1.-pv*.86; slope*=1.-pv*.6;
              if(uPave.x<2.5&&n2>0.){ vec2 sz=uPave.x<1.5?vec2(.21,.19):vec2(1.5,.95), q=(wp+b1.r*.05)/sz; q.x+=.5*mod(floor(q.y),2.)+.12*b0.r; vec2 ci=floor(q), f=abs(fract(q)-.5)*sz; float near=uPave.x<1.5?1.-smoothstep(9.,34.,dc):1.-smoothstep(50.,170.,dc); float ed=min(sz.x*.5-f.x,sz.y*.5-f.y); pj=(1.-smoothstep(.004,uPave.x<1.5?.032:.028,ed))*near; pt=mix(.5,hash12(ci+3.),near); det+=pv*near*(vec2(hash12(ci+7.),hash12(ci+13.))-.5)*(uPave.x<1.5?.24:.05); } }
            // Mountains: ribs and gullies in three sizes, so that far slopes are not smooth
            float rib=0.; if(uEarth>.5&&steep>.10&&dc>35.){ float gk=smoothstep(.12,.6,steep)*smoothstep(35.,220.,dc)*(1.-dune), px=max(length(dX),length(dY)); vec2 gd=vec2(-geo.y,geo.x)/max(steep,.05); vec2 gp=wp+b3.rg*26.; vec3 g1=gully(gp/150.,gd*1.05), g2=gully(gp/57.+9.,normalize(gd+g1.yz*.25)); vec3 g3=px<16.?gully(gp/21.+5.,normalize(gd+g2.yz*.3))*(1.-smoothstep(6.,16.,px)):vec3(0.); slope+=(g1.yz*.34+g2.yz*.30+g3.yz*.24)*gk; rib=(g1.x*.5+g2.x*.36+g3.x*.28)*gk; }
            slope+=det*(1.-uScan*.35);
            gN=normalize(vec3(-slope.x,1.,-slope.y));
            float big=b3.r*.9+b2.r*.35+mk.a-.45, fine=b1.r*.5+b0.r*.6;
            vec3 dust=c_dust, soil=c_soil, dark=c_dark;
            vec3 c=mix(soil,dust,smoothstep(-.2,.75,big+b0.r*.25));
            c=mix(c,dark,smoothstep(.25,.95,rock*.75+bb*.45-mk.a*.35)*.6*mix(.35,1.,n3)*(1.-dune));
            c*=1.+fine*.26*(.4+.6*n1)+b4.r*.85*n0; c=mix(c,dark*1.25,smoothstep(.42,.9,b1.r*.8+b4.r*.5*n0+b2.r*.2)*.30*n1*(1.-dune));
            c=mix(c,mix(c_duneA,c_duneB,mix(b0.g*.8+.1,clamp(.5+b2.r*.9+b1.r*.3,0.,1.),uIce)),dune*.8);
            vec3 strata=mix(c_strataA,c_strataB,clamp(layer,0.,1.))*(1.+b1.r*.3*n1+b2.r*.22+wash*.30)*mix(.78,1.12,smoothstep(-.5,.5,l2-l3*.6));
            c=mix(c,strata,cliff); c*=1.+rib*.34;
            if(uEarth>.5) c=mix(c,mix(dust,soil,.35)*(1.+.22*(b2.r+b1.r*.5*n1)),.45*(1.-rock)*(1.-cliff));
            c=mix(c,dust*1.05,(1.-smoothstep(.0,.35,steep))*smoothstep(.1,.6,bb)*.35*(1.-dune));
            c*=mix(1.,(.66+.7*plate)*(1.-crack*.62),uSlab*n2);
            if(pv>.01){ vec3 pc=uPave.x<1.5?mix(vec3(.175,.155,.135),vec3(.30,.268,.23),pt):uPave.x<2.5?mix(c_dust*.86,c_dust*1.12,pt):vec3(.46,.42,.345)*(.93+.14*m1.r*n1); pc*=(1.+.22*b1.r+.16*b2.r)*(1.-.62*pj); c=mix(c,pc,pv); }
            if(uGreen>.01){ float g=smoothstep(.55,.80,mk.a+b2.r*.16+b0.r*.10-rib*.35)*(1.-cliff*smoothstep(-.35,.15,rib+.1))*(1.-dune*.8)*uGreen; vec3 gc=mix(vec3(.052,.088,.020),vec3(.155,.175,.052),clamp(.5+b2.r*.55+b1.r*.35*n1+b3.r*.4,0.,1.)); c=mix(c,gc,g); }
            if(uLitter>.01&&dc<60.){ float lk=uLitter*(1.-dune)*(1.-smoothstep(30.,60.,dc)); for(int i=0;i<3;i++){ vec2 q=(i==0?wp:i==1?A*wp:B2*wp)*(5.2-float(i)*.7)+float(i)*3.7, ci=floor(q); float a=hash12(ci+float(i)*17.), r1=hash12(ci+71.); vec2 f=rot(a*6.28)*(q-ci-.5-.22*(vec2(a,r1)-.5)); float w=.17+.09*r1, e=1.-smoothstep(.0,.05+dc*.01,abs(f.y)-w*(1.-pow(min(abs(f.x)/.46,1.),1.6))); if(abs(f.x)>.46) e=0.; vec3 lc=mix(mix(vec3(.16,.085,.035),vec3(.30,.17,.065),r1),vec3(.33,.27,.07),step(.88,a)); lc=mix(lc,vec3(.07,.10,.025),step(.95,r1)); lc*=.75+.5*step(abs(f.y),.02)+.35*f.y; c=mix(c,lc,e*lk*(.55+.45*r1)); slope+=e*lk*(vec2(a,r1)-.5)*.5; } }
            if(uHot<.5&&uIce<.5&&dc<22.){ float kn=1.-smoothstep(9.,22.,dc); float gz=smoothstep(.50,.72,mk.a+b2.r*.16+b0.r*.10)*uGreen*(1.-cliff);
              if(gz<.98){ float px=max(length(dX),length(dY)); for(int s=0;s<2;s++){ float sc=s==0?7.:19.; float ks=(1.-gz)*(1.-dune*.8)*kn*(1.-smoothstep(.25,.6,px*sc)); if(ks<.02) continue; vec2 q=(s==0?wp:A*wp)*sc, ci=floor(q); float bd=9.; vec2 br=vec2(0.),bi=ci; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=ci+vec2(i,j); vec2 r=o+.5+.8*(vec2(hash12(o),hash12(o+71.))-.5)-q; float d=dot(r,r)/(.05+.16*hash12(o+29.)); if(d<bd){ bd=d; br=r; bi=o; } }
                float id=hash12(bi+13.), st=(1.-.95*uScan)*(1.-smoothstep(.72,1.,bd))*step(s==0?.90:.72,id)*ks; vec3 sc3=c*mix(.62,1.32,hash12(bi+3.)); c=mix(c,sc3,st*.85); slope+=-br*st*(s==0?1.5:1.1); } float gr=textureGrad(tMicro,B2*wp*2.7,dX*2.7,dY*2.7).x+textureGrad(tMicro,A*wp*7.3,dX*7.3,dY*7.3).y; c*=1.+clamp(gr,-1.,1.)*.30*(1.-gz)*kn*(1.-.85*uScan); }
              if(gz>.02){ float f1=textureGrad(tMicro,vec2(wp.x*2.2+wp.y*.4,wp.y*.55),dX*2.2,dY*1.).x, f2=textureGrad(tMicro,B2*wp*3.1,dX*3.1,dY*3.1).y; float bl=clamp(.5+(f1+f2)*1.1,0.,1.), sf=1.-.92*uScan; c=mix(c,c*mix(1.-.62*sf,1.+.75*sf,bl)+vec3(.018,.016,0.)*bl*sf,gz*kn*.85); slope+=vec2(f1,f2)*.5*gz*kn*sf; } }
            // Scans of real ground lie over the colours of the place: light, shadow, grains, blades and cracks come from photos.
            if(uScan>.01){ float w1=smoothstep(.25,.7,dune), w2=cliff, w3=smoothstep(.55,.80,mk.a+b2.r*.16+b0.r*.10)*uGreen, w0=1.; vec4 W=vec4((1.-w1)*(1.-w2)*(1.-w3),w1*(1.-w2),w2,(1.-w1)*(1.-w2)*w3); W*=1.-pv; vec3 sc=vec3(0.); vec2 sn=vec2(0.); float sw=pv; sc+=pv;
              for(int i=0;i<4;i++){ if(W[i]<.01) continue; vec3 k; vec2 n; vec2 uv=wp/uSt[i]; if(i==2) uv=(abs(geo.x)>abs(geo.y)?vWorld.zy:vWorld.xy)/uSt[i]; scan(uv,i,dc,k,n); if(i==2) n=normalize(geo.xy+1e-4)*n.y*1.2+vec2(-geo.y,geo.x)/max(steep,.01)*n.x*.6; sc+=k*W[i]; sn+=n*W[i]; sw+=W[i]; }
              sc/=sw; float l=dot(sc,vec3(.3,.55,.15)); vec3 kk=mix(vec3(l),sc,.55); kk=mix(vec3(1.),pow(max(kk,.03),vec3(1.10)),uScan*mix(1.,.38,smoothstep(12.,220.,dc)*(1.-.45*cliff))); c*=clamp(kk,.22,2.4); slope-=sn/sw*uScan*.72*mix(1.,.25,smoothstep(8.,160.,dc))*(1.-smoothstep(300.,1200.,dc)); }
            // The real picture from orbit: strong while the ship is high, and later only on the far land.
            if(uReal.x>.01){ vec2 ru=vec2(wp.x,wp.y)/${SIZE}.+.5; float e=max(abs(wp.x),abs(wp.y))/${SIZE / 2}.; float rk=uReal.x*max(uReal.y,uReal.z*smoothstep(260.,1500.,dc)*(1.-smoothstep(.86,1.,e))); if(rk>.01){ vec3 rc=texture2D(tReal,ru,mix(1.6,0.,uReal.y)).rgb*1.12; c=mix(c,rc*mix(vec3(1.),clamp(c/max(vec3(.02),mix(soil,dust,.5)),.6,1.5),.45*(1.-uReal.y)),rk); } }
            c*=1.-uWet*.42;
            // The sea keeps the lowest strip of the beach wet and dark.
            if(dc<.9){ float k9=1.-smoothstep(.12,.9,dc); vec2 q9=wp+.004*vec2(gnoise(vec3(wp*90.,3.)),gnoise(vec3(wp*90.,8.))); float g9=gnoise(vec3(q9*130.,1.)), f9=gnoise(vec3(q9*420.,2.)); c*=1.+k9*(g9*.75+f9*.6*(1.-smoothstep(.05,.4,dc))); }
            if(uSea.w>.5) c*=mix(1.,.60,(1.-smoothstep(.06,.30,vWorld.y-uSeaY+b2.r*.08))*smoothstep(1500.,300.,dc));
            // Wheel tracks behind the rover.
            vec2 rq=wp-uRover.xy; rq=vec2(rq.x*uRover.z-rq.y*uRover.w,rq.x*uRover.w+rq.y*uRover.z); float back=-rq.x-.6; gTrack=0.;
            if(back>0.&&back<150.){ float la=abs(abs(rq.y+sin(back*.055)*back*.06)-1.12), t=(1.-smoothstep(.2,.27,la))*(1.-smoothstep(60.,150.,back)); gTrack=t;
              c*=1.-t*(.22+.09*step(.5,fract(back*6.5))*n1); }
            if(uRows>.5){ float rw=abs(fract(wp.x/1.75)-.5)*2., fr2=smoothstep(26.,40.,dc); rw=mix(1.-smoothstep(.55,.85,1.-rw),.62,smoothstep(60.,240.,dc)); c=mix(c,vec3(.185,.115,.33)*(.85+.4*b2.r),fr2*rw*smoothstep(.4,.6,dune)); }
            if(uSnowY<1e8){ float sy=vWorld.y+b0.r*60.+b2.r*26.-length(geo.xy)*90.; float sn=smoothstep(uSnowY-60.,uSnowY+60.,sy)*(1.-smoothstep(1.15,1.9,length(geo.xy)+b2.r*.35)); c=mix(c,vec3(.80,.85,.93)*(.94+.1*b2.r),sn); }
            // Frost settles on flat ground and in shade first.
            if(uFrost>.01){ float fl=1.-smoothstep(.12,.5,length(geo.xy)), fr=uFrost*smoothstep(.12,.62,.38+b2.r*.45+b0.r*.22+b1.r*.16*n1+fl*.32-.18*max(dot(gN,uSun),0.)); c=mix(c,vec3(.78,.83,.92),fr*.8); }
            // In a storm, sheets of sand race along the ground.
            if(uStorm>.05&&uFogP.z>.01){ vec2 sp=wp*vec2(.05,.26)*rot(.36)+vec2(-uTime*1.7,uTime*.12); float st=smoothstep(.05,.55,gnoise(vec3(sp,uTime*.35))+.45*gnoise(vec3(sp*3.1,uTime*.6))); c=mix(c,dust*1.25,st*uStorm*.6); }
            gLava=vec3(0.);
            if(uHot>.5&&dune>.02){ vec2 q=wp*.055+vec2(uTime*.0025,uTime*.0012)+b2.rg*.3, ci=floor(q); float d1=9.,d2=9.,idv=0.; for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=ci+vec2(i,j); vec2 r=o+.5+.42*sin(uTime*.04+6.28*vec2(hash12(o),hash12(o+37.)))-q; float d=dot(r,r); if(d<d1){ d2=d1; d1=d; idv=hash12(o+5.); } else if(d<d2) d2=d; }
              float e=sqrt(d2)-sqrt(d1)+b0.r*.05+b1.r*.03*n1, cr=1.-smoothstep(.0,.05+fwidth(e),e), halo=exp(-max(e,0.)*13.), shore=smoothstep(.99,.86,dune), fresh=smoothstep(.86,.97,idv)*(.6+.8*smoothstep(-.3,.5,b2.r+b1.r*.5));
              float hotv=cr*1.5+halo*.28+shore*.5+fresh*.55; gLava=mix(vec3(1.,.13,.01),vec3(1.,.62,.18),smoothstep(.3,1.7,hotv))*hotv*.62*smoothstep(.6,.95,dune)*(.8+.3*sin(uTime*.7+idv*40.)); }
            if(uScan>.01) gN=normalize(vec3(-slope.x,1.,-slope.y));
            diffuseColor.rgb=max(c,0.)*mk.r;
            // Long shadows from hills and the rim, traced through the height map.
            gShade=texture2D(tShade,muv).r;`,
          )
          .replace(
            '#include <aomap_fragment>',
            'reflectedLight.directSpecular=vec3(0.); reflectedLight.indirectSpecular=vec3(0.);',
          )
          .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
          .replace(
            '#include <lights_fragment_begin>',
            CASCADE('directLight.color*=gShade*cloudShade(vWorld.xz);'),
          )
          .replace(
            '#include <opaque_fragment>',
            '#include <opaque_fragment>\ngl_FragColor.rgb=air(gl_FragColor.rgb+gLava,vWorld,cameraPosition);',
          );
      };
      const m = new THREE.Mesh(l ? ring : full, mat);
      m.frustumCulled = false;
      m.receiveShadow = true;
      m.userData = { cell, c: own.uCenter.value };
      this.levels.push(m);
      this.scene.add(m);
    }
  }

  private scan = {
    tSc: { value: null as THREE.DataArrayTexture | null },
    tSn: { value: null as THREE.DataArrayTexture | null },
    uScan: { value: 0 },
    uSm: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1, 1, 1)) },
    uSt: { value: new THREE.Vector4(2.4, 2.6, 7, 2.2) },
  };
  sharpGround = true;
  /** Photos of real ground that suit this place: open ground, sand, rock face, grass. */
  rescan() {
    if (this.world) void this.scanned(this.world);
  }
  private async scanned(w: World) {
    const s = this.scan;
    if (!this.sharpGround) {
      s.uScan.value = 0;
      return;
    }
    const id = w.id,
      b = w.body,
      icy =
        [
          'europa',
          'enceladus',
          'miranda',
          'ariel',
          'dione',
          'mimas',
          'pluto',
          'triton',
          'charon',
          'ganymede',
          'ceres',
          'iapetus',
          'callisto',
        ].includes(b) || id === 'pole';
    const set =
      id === 'amazon'
        ? ['leaves', 'mud', 'crag', 'moss']
        : id === 'sundarbans'
          ? ['mud', 'mud', 'crag', 'moss']
          : id === 'everest' || id === 'antarctica'
            ? ['snow', 'snow', 'slate', 'snow']
            : ['giza', 'sahara', 'canyon'].includes(id)
              ? ['desert', 'ripple', 'cliff', 'soil']
              : ['iceland', 'kilauea', 'fuji'].includes(id) || w.hot
                ? ['pebble', 'dark', 'slab', 'moss']
                : w.sea && !['paris', 'taj', 'canyon', 'cape'].includes(id)
                  ? ['sand', 'ripple', 'crag', 'turf']
                  : b === 'earth'
                    ? ['soil', 'ripple', 'crag', 'turf']
                    : b === 'mars'
                      ? ['grit', 'ripple', 'cliff', 'grit']
                      : b === 'venus'
                        ? ['slab', 'dark', 'slab', 'slab']
                        : b === 'titan'
                          ? ['pebble', 'ripple', 'slate', 'mud']
                          : icy
                            ? ['snow', 'snow', 'slate', 'snow']
                            : ['sand', 'sand', 'slate', 'sand'];
    s.uScan.value = 0;
    try {
      const [c, n] = await groundStack(set, 1024);
      if (this.world !== w) return;
      s.tSc.value = c;
      s.tSn.value = n;
      (c.userData.mean as number[][]).forEach((m, i) => s.uSm.value[i].set(m[0], m[1], m[2]));
      s.uScan.value = icy ? 0.75 : 1;
    } catch (e) {
      console.warn('scan', e);
    }
    if (!this.stony) {
      this.stony = true;
      void this.stones();
    }
  }
  /** Scanned plants, stones and trees around the walker. */
  private woods!: Woods;
  /** Settles when plants, stones and trees stand. */ greens: Promise<unknown> = Promise.resolve();
  private scans = new Scans((m) => {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      fogPatch(s);
    };
  });
  /** The real picture of this land from orbit. */
  private photo = { tReal: { value: BLACK as THREE.Texture }, uReal: { value: new THREE.Vector3() } };
  private photoC: HTMLCanvasElement | null = null;
  private photoFor = '';
  /** Lays the picture over the land. `take` paints it on a canvas and says whether it was there. */
  wear(take: (c: HTMLCanvasElement, la: number, lo: number, m: number) => boolean) {
    const w = this.world,
      P = this.photo;
    this.photoFor = '';
    P.uReal.value.set(0, 0, 0);
    if (w.system || w.body === 'venus' || w.body === 'titan') return;
    const c = (this.photoC ??= Object.assign(document.createElement('canvas'), {
      width: 1024,
      height: 1024,
    }));
    if (!take(c, w.lat * RAD, w.lon * RAD, SIZE)) return;
    if (P.tReal.value === BLACK) {
      const t = new THREE.CanvasTexture(c);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      P.tReal.value = t;
    }
    P.tReal.value.needsUpdate = true;
    this.photoFor = w.id;
    P.uReal.value.set(1, 0, w.body === 'earth' && !w.wild && !w.sea ? 0.55 : 0);
  }
  /** The Apennine mountains around the road of Apollo 15, from the same measured heights. */
  private async farLand() {
    try {
      const b = new Uint16Array(await (await fetch('./wild/dem/hadley.bin')).arrayBuffer()),
        D = 640,
        at = (x: number, z: number) => {
          const u = clamp(0.52 + x / 55998, 0, 1) * (D - 1.01),
            v = clamp(0.48 + (z + 2300) / 55998, 0, 1) * (D - 1.01),
            i = Math.floor(u),
            j = Math.floor(v),
            s = u - i,
            t = v - j,
            g = (a: number, c: number) => (b[(j + c) * D + i + a] / 65535) * 4684;
          return (g(0, 0) * (1 - s) + g(1, 0) * s) * (1 - t) + (g(0, 1) * (1 - s) + g(1, 1) * s) * t;
        },
        h0 = at(0, 0),
        la = this.world.lat * RAD,
        lo = this.world.lon * RAD,
        km = 1737.4;
      this.surround(
        (a, o) => (at((o - lo) * km * 1000 * Math.cos(la), (la - a) * km * 1000) - h0) / 1000,
        km,
        () => false,
        27000,
      );
      this.apronOn = true;
    } catch {
      /* the near land is enough */
    }
  }
  private apronOn = false;
  private apron: THREE.Mesh | null = null;
  private apronC: HTMLCanvasElement | null = null;
  /** The land around the land you can walk on: its real shape and picture, seen only from the ship. */
  surround(
    heightAt: ((la: number, lo: number) => number) | null,
    km: number,
    take: (c: HTMLCanvasElement, la: number, lo: number, m: number) => boolean,
    far = 62000,
  ) {
    const w = this.world,
      A = 96,
      K = 60,
      H0 = 3800,
      G = this.ground;
    if (w.system) {
      if (this.apron) this.apron.visible = false;
      return;
    }
    if (!this.apron) {
      const g = new THREE.BufferGeometry(),
        I: number[] = [],
        n = A * 4;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * (K + 1) * 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * (K + 1) * 2), 2));
      for (let k = 0; k < K; k++)
        for (let i = 0; i < n; i++) {
          const a = k * n + i,
            b = k * n + ((i + 1) % n);
          I.push(a, b, a + n, b, b + n, a + n);
        }
      g.setIndex(I);
      const m = new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0, side: THREE.DoubleSide });
      m.onBeforeCompile = (q) => {
        Object.assign(q.uniforms, this.u);
        fogPatch(q);
      };
      m.customProgramCacheKey = () => 'apron';
      this.apron = new THREE.Mesh(g, m);
      this.apron.frustumCulled = false;
      this.scene.add(this.apron);
    }
    const g = this.apron.geometry,
      P = g.attributes.position as THREE.BufferAttribute,
      U = g.attributes.uv as THREE.BufferAttribute,
      n = A * 4,
      mid = G.macro(0, 0),
      la = w.lat * RAD,
      lo = w.lon * RAD,
      m = this.apron.material as THREE.MeshStandardMaterial;
    for (let k = 0; k <= K; k++) {
      const r = H0 * Math.pow(far / H0, k / K),
        t = smoothstep(r, SIZE / 2, H0 * 2.6);
      for (let i = 0; i < n; i++) {
        const s = (i / A) | 0,
          f = ((i % A) / A) * 2 - 1,
          x = [f, 1, -f, -1][s] * r,
          z = [-1, f, 1, -f][s] * r;
        const edge = G.macro(clamp(x, -4060, 4060), clamp(z, -4060, 4060)),
          real = heightAt
            ? mid + heightAt(la - z / 1000 / km, lo + x / 1000 / km / Math.max(0.05, Math.cos(la))) * 1000
            : mid;
        let y =
          lerp(edge, w.liquid !== undefined && !heightAt ? w.liquid - 30 : real, t) -
          (this.world.drive ? 34 : 18) * (1 - smoothstep(r, 4000, 4900));
        y -= ((x * x + z * z) / (2 * km * 1000)) * t;
        P.setXYZ(k * n + i, x, y, z);
        U.setXY(k * n + i, x / (far * 1.02) / 2 + 0.5, z / (far * 1.02) / 2 + 0.5);
      }
    }
    P.needsUpdate = U.needsUpdate = true;
    g.computeVertexNormals();
    const c = (this.apronC ??= Object.assign(document.createElement('canvas'), {
        width: 1024,
        height: 1024,
      })),
      ok = w.body !== 'venus' && w.body !== 'titan' && take(c, la, lo, far * 2 * 1.02),
      had = !!m.map;
    if (ok) {
      if (!m.map) {
        const t = new THREE.CanvasTexture(c);
        t.flipY = false;
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        m.map = t;
      }
      m.map.needsUpdate = true;
      m.color.setScalar(1.12);
    } else {
      m.map = null;
      const p = w.pal,
        k = (w.green ?? 0) * 0.62,
        dim = w.air ? 1 : 0.7;
      m.color.setRGB(
        ...([0, 1, 2].map(
          (i) => ((p.dust[i] * 0.55 + p.soil[i] * 0.45) * (1 - k) + [0.1, 0.14, 0.045][i] * k) * dim,
        ) as [number, number, number]),
      );
    }
    if (had !== !!m.map) m.needsUpdate = true;
  }
  /** The car on the Moon and on Mars. */
  rover: Rover | null = null;
  driving = false;
  inSeat = false;
  private boom = 5.6;
  get canDrive() {
    return (this.world.body === 'moon' || this.world.body === 'mars') && !this.world.system && this.ready;
  }
  private get trip() {
    return {
      height: (x: number, z: number) => this.ground.height(x, z),
      blocked: (x: number, z: number) =>
        this.walled(x, z) ||
        (!!this.prop && Math.hypot(x - this.prop.x, z - this.prop.z) < this.prop.r + 1.2),
      rocks: this.solid,
      g: this.world.gravity,
      limit: LIMIT,
    };
  }
  /** Puts the car a few steps from the walker, on open ground. */
  callRover() {
    if (!this.canDrive) return;
    this.rover ??= new Rover((m) => {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.u);
        fogPatch(s);
      };
    }, this.scene);
    let x = this.pos.x,
      z = this.pos.z;
    for (const [d, a] of [
      [5, -0.7],
      [5, 0.7],
      [6, 0],
      [7, 1.5],
      [7, -1.5],
      [8, 3],
      [12, 0.5],
      [16, 0],
    ]) {
      x = this.pos.x - Math.sin(this.yaw + a) * d;
      z = this.pos.z - Math.cos(this.yaw + a) * d;
      if (
        !this.trip.blocked(x, z) &&
        !this.solid.some((q) => Math.hypot(x - q[0], z - q[1]) < q[2] + 1.6) &&
        this.ground.normal(x, z, 1.4)[1] > 0.93
      )
        break;
    }
    let yaw = this.yaw;
    for (const a of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, 3.1])
      if (
        [4, 8, 12, 17, 23].every(
          (d) => !this.trip.blocked(x - Math.sin(this.yaw + a) * d, z - Math.cos(this.yaw + a) * d),
        )
      ) {
        yaw = this.yaw + a;
        break;
      }
    this.rover.place(
      this.world.body as 'moon' | 'mars',
      x,
      z,
      yaw,
      this.trip,
      this.world.pal.dust as [number, number, number],
      this.world.sun.power,
    );
    this.sun.shadow.needsUpdate = true;
  }
  /** Gets in or out. */
  drive(on = !this.driving) {
    if (on === this.driving) return;
    if (on) {
      if (!this.canDrive || !this.active) return;
      if (
        !this.rover?.group.visible ||
        Math.hypot(this.rover.pos.x - this.pos.x, this.rover.pos.z - this.pos.z) > 60
      )
        this.callRover();
      this.driving = true;
      this.lookYaw = this.yaw = this.rover!.yaw;
      this.lookPitch = this.pitch = -0.08;
      this.look0 = 0;
    } else {
      this.driving = false;
      const r = this.rover!;
      r.v = 0;
      let ok = false;
      for (const e of [-1, 1]) {
        const x = r.pos.x + e * 1.9 * Math.cos(r.yaw),
          z = r.pos.z - e * 1.9 * Math.sin(r.yaw);
        if (this.trip.blocked(x, z)) continue;
        this.pos.set(x, this.ground.height(x, z), z);
        ok = true;
        break;
      }
      if (!ok) this.pos.set(r.pos.x + 3, this.ground.height(r.pos.x + 3, r.pos.z), r.pos.z);
      this.camY = this.pos.y;
      this.vel.set(0, 0, 0);
      this.lookYaw = this.yaw = r.yaw;
    }
  }
  private look0 = 0;
  private roll(dt: number) {
    const k = this.keys,
      r = this.rover!,
      f =
        (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) -
        (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) -
        this.stick.y,
      s =
        (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
        (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) +
        this.stick.x,
      was = r.yaw;
    const n = Math.max(1, Math.ceil(dt / 0.02));
    let went = 0;
    for (let i = 0; i < n; i++)
      went += r.step(
        dt / n,
        clamp(f, -1, 1),
        clamp(s, -1, 1),
        k.has('ShiftLeft') || k.has('ShiftRight'),
        this.trip,
      );
    this.pos.copy(r.pos);
    const d = r.yaw - was;
    this.lookYaw += d;
    this.yaw += d;
    if (went > 0.001 || this.sun.shadow.needsUpdate) this.sun.shadow.needsUpdate = true;
    // The view swings back behind the car when it drives
    if (Math.abs(r.v) > 0.6) {
      let e = r.yaw - this.lookYaw;
      e -= Math.round(e / 6.28319) * 6.28319;
      this.look0 = Math.min(1, this.look0 + dt * 0.4);
      if (Math.abs(e) < 2.4) this.lookYaw += e * (1 - Math.exp(-dt * 0.55 * this.look0));
    }
    this.grounded = true;
    this.vel.set(0, 0, 0);
  }
  private ride(cam: THREE.PerspectiveCamera, time: number, dt: number) {
    const r = this.rover!,
      sh = r.shake * 0.012 + Math.min(1, r.kmh / 20) * 0.0022,
      jx = Math.sin(time * 47) * sh,
      jy = Math.sin(time * 39 + 1) * sh;
    if (this.inSeat) {
      r.eye(cam.position);
      const q = r.roll();
      cam.rotation.set(this.pitch + q.pitch * 0.75 + jy, this.yaw + jx, q.roll * 0.75, 'YXZ');
      return;
    }
    this.boom +=
      ((this.world.body === 'moon' ? 5.8 : 6) + Math.min(2.2, r.kmh * 0.12) - this.boom) *
      (1 - Math.exp(-dt * 2));
    const p = Math.max(-0.75, this.pitch - 0.16),
      c = Math.cos(p);
    T1.set(Math.sin(this.yaw) * c, -Math.sin(p), Math.cos(this.yaw) * c);
    let R = this.boom;
    cam.position.copy(r.pos).addScaledVector(T1, R);
    cam.position.y += 1.35;
    const low = this.ground.height(cam.position.x, cam.position.z) + 0.5;
    if (cam.position.y < low) cam.position.y = low;
    R = 0;
    T2.copy(r.pos);
    T2.y += 1.35;
    cam.lookAt(T2);
    cam.rotateX(jy + 0.05);
    cam.rotateY(jx);
  }
  private stony = false;
  /** Stones farther away are drawn with fewer triangles. The switch comes where nobody can see it: when the difference is smaller than a dot. */
  private twins: {
    m: THREE.InstancedMesh;
    set: { visible: boolean; userData: { sown: Sown }; children: THREE.InstancedMesh[] };
  }[] = [];
  private thinAt = new THREE.Vector3(1e9, 0, 0);
  private thinFov = 0;
  private lighter(m: THREE.InstancedMesh, g: THREE.BufferGeometry, src: THREE.BufferGeometry, k: number) {
    const thin = src.userData.thin as { geo: THREE.BufferGeometry; err: number }[] | undefined;
    if (!thin?.length) return;
    const n = m.instanceMatrix.count,
      kids = [m];
    m.userData.lod = 0;
    thin.forEach((t, i) => {
      const q = new THREE.BufferGeometry();
      for (const [a, v] of Object.entries(g.attributes)) q.setAttribute(a, v);
      q.setIndex(t.geo.index);
      const o = new THREE.InstancedMesh(q, m.material, n);
      o.userData.lod = i + 1;
      o.frustumCulled = false;
      o.castShadow = m.castShadow;
      o.receiveShadow = true;
      o.count = 0;
      this.scene.add(o);
      kids.push(o);
    });
    const b = this.back.get(m),
      all = new Float32Array(n * 16);
    if (b) all.set(b.a);
    this.twins.push({
      m,
      set: {
        visible: true,
        children: kids,
        userData: {
          sown: {
            n: b ? m.count : 0,
            all,
            cols: null,
            r: 1.2,
            near: 1e9,
            order: new Uint32Array(n),
            dist: new Float32Array(n),
            was: -1,
            errs: thin.map((t) => t.err * k * 1.25),
            part: new Uint8Array(n),
          },
        },
      },
    });
    this.thinAt.x = 1e9;
  }
  private thinOut(cam: THREE.PerspectiveCamera) {
    if (
      !this.twins.length ||
      this.hidden ||
      (cam.position.distanceToSquared(this.thinAt) < 1 && Math.abs(cam.fov - this.thinFov) < 1)
    )
      return;
    this.thinAt.copy(cam.position);
    this.thinFov = cam.fov;
    for (const t of this.twins) inView(t.set as unknown as THREE.Object3D, cam);
  }
  /** Scanned stones take the place of the simple ones. */
  private async stones() {
    const L = [
      ...(await seeds('rock_07')),
      ...(await seeds('stone_01')),
      ...(await seeds('namaqualand_boulder_02')),
      ...(await seeds('moon_rock_01')),
    ];
    this.rocks.forEach((m, i) => {
      const q = L[(i < 3 ? [2, 0, 3][i] : i) % L.length];
      if (!q) return;
      const g = q.parts[0].geo.clone();
      g.computeBoundingBox();
      const c = g.boundingBox!.getCenter(new THREE.Vector3()),
        z = g.boundingBox!.getSize(new THREE.Vector3()),
        k = 1.7 / Math.max(z.x, z.y, z.z);
      g.translate(-c.x, -c.y, -c.z).scale(k, k, k);
      m.geometry = g;
      this.lighter(m, g, q.parts[0].geo, k);
    });
    this.sun.shadow.needsUpdate = true;
  }
  private buildRocks() {
    const v = new THREE.Vector3(),
      rnd = mulberry(5);
    const shape = (detail: number, seed: number) => {
      const g = new THREE.IcosahedronGeometry(1, detail),
        p = g.getAttribute('position');
      const cuts = Array.from({ length: 9 }, () => {
        const d = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
        return { d, h: 0.52 + rnd() * 0.36 };
      });
      const sx = 0.8 + rnd() * 0.6,
        sy = 0.5 + rnd() * 0.4,
        sz = 0.75 + rnd() * 0.5;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        let r = 1;
        for (const c of cuts) {
          const k = v.dot(c.d);
          if (k > 0.05) r = Math.min(r, c.h / k);
        }
        const n = Math.sin(v.x * 5 + seed) * Math.sin(v.y * 6 + seed * 2) * Math.sin(v.z * 5.5 + seed * 3);
        r = r * (1 + n * 0.07);
        v.multiplyScalar(r);
        p.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
      }
      g.computeVertexNormals();
      return g;
    };
    const make = (g: THREE.BufferGeometry, count: number, shadow: boolean) => {
      const far = { uFar: { value: shadow ? 122 : 16.5 } };
      const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0, flatShading: false });
      mat.customProgramCacheKey = () => 'rock';
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.u, this.pal, far);
        fogPatch(s);
        s.vertexShader = s.vertexShader
          .replace(
            'varying vec3 vWorld;',
            'varying vec3 vWorld; varying vec3 vO; varying float vS; varying vec3 vUpN; uniform float uFar;',
          )
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ntransformed*=1.-smoothstep(uFar*.84,uFar,distance(instanceMatrix[3].xz,cameraPosition.xz)); vO=position; vS=length(instanceMatrix[0].xyz); vUpN=normalize(mat3(instanceMatrix)*normal); vO+=instanceMatrix[3].xyz*.37/max(vS,.05);',
          );
        s.fragmentShader = s.fragmentShader
          .replace(
            'varying vec3 vWorld;',
            `varying vec3 vWorld; varying vec3 vO; varying float vS; varying vec3 vUpN; uniform vec3 c_rock,c_dust; uniform float uFrost; uniform sampler2D tShade; ${NOISE}`,
          )
          .replace(
            '#include <lights_fragment_begin>',
            THREE.ShaderChunk.lights_fragment_begin.replace(
              'getDirectionalLightInfo( directionalLight, directLight );',
              `getDirectionalLightInfo( directionalLight, directLight ); directLight.color*=textureLod(tShade,vWorld.xz/${SIZE}.+.5,0.).r;`,
            ),
          )
          .replace(
            '#include <aomap_fragment>',
            'reflectedLight.directSpecular=vec3(0.); reflectedLight.indirectSpecular=vec3(0.);',
          )
          .replace(
            '#include <normal_fragment_maps>',
            `{ vec3 q=vO*vS*7.; float dcam=distance(vWorld,cameraPosition), k=1.-smoothstep(5.,38.,dcam);
              if(k>0.){ float e=.05; float a=fbm(q,4)+.4*fbm(q*4.1,3); vec3 gr=vec3(fbm(q+vec3(e,0,0),4)+.4*fbm((q+vec3(e,0,0))*4.1,3)-a,fbm(q+vec3(0,e,0),4)+.4*fbm((q+vec3(0,e,0))*4.1,3)-a,fbm(q+vec3(0,0,e),4)+.4*fbm((q+vec3(0,0,e))*4.1,3)-a)/e;
                normal=normalize(normal-(viewMatrix*vec4(gr,0.)).xyz*.17*k); } }`,
          )
          .replace(
            '#include <map_fragment>',
            `{ vec3 q=vO*vS*7.; float a=fbm(q*.6,4), id=fract(vS*37.7); vec3 c=c_rock*mix(.68,1.32,id)*(1.+a*.9);
              c=mix(c,c_dust,smoothstep(.35,.95,vUpN.y+a*.5)*.7); c=mix(c,vec3(.78,.83,.92),uFrost*smoothstep(.45,.95,vUpN.y+a*.4)*.8); diffuseColor.rgb=c; }`,
          );
      };
      const m = new THREE.InstancedMesh(g, mat, count);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.receiveShadow = true;
      m.count = 0;
      this.scene.add(m);
      return m;
    };
    // The first shapes are finer and used for boulders, the rest for small rocks.
    for (let i = 0; i < 3; i++) this.rocks.push(make(shape(7, i * 3.1 + 1), 420, true));
    for (let i = 0; i < 4; i++) this.rocks.push(make(shape(2, i * 2.3 + 4), 1700, true));
    this.pebbles = make(shape(1, 11), 3600, false);
  }

  private rockJob: Generator | null = null;
  private pebbleJob: Generator | null = null;
  /** Places rocks around the walker, a little each frame so that motion never stalls. */
  private rush = false;
  private scatter() {
    const p = this.pos;
    if (!this.rockJob && Math.hypot(p.x - this.rockAt.x, p.z - this.rockAt.y) > 9) {
      this.rockAt.set(p.x, p.z);
      this.rockJob = this.placeRocks(p.x, p.z);
    }
    if (!this.pebbleJob && Math.hypot(p.x - this.pebbleAt.x, p.z - this.pebbleAt.y) > 2.2) {
      this.pebbleAt.set(p.x, p.z);
      this.pebbleJob = this.placePebbles(p.x, p.z);
    }
    const t = performance.now(),
      budget = this.rush ? 7 : 1.6;
    while (this.pebbleJob && performance.now() - t < budget)
      if (this.pebbleJob.next().done) this.pebbleJob = null;
    while (this.rockJob && performance.now() - t < budget)
      if (this.rockJob.next().done) {
        this.rockJob = null;
        this.rush = false;
      }
  }
  private back = new Map<THREE.InstancedMesh, { a: Float32Array; n: number }>();
  private put(m: THREE.InstancedMesh, x: number, z: number, s: number, h: () => number, sink: number) {
    let b = this.back.get(m);
    if (!b) this.back.set(m, (b = { a: new Float32Array(m.instanceMatrix.array.length), n: 0 }));
    if (b.n >= m.instanceMatrix.count) return;
    const n = this.ground.normal(x, z, Math.max(0.3, s));
    Q1.setFromUnitVectors(UP, T1.set(n[0], n[1], n[2])).multiply(
      Q2.setFromEuler(E1.set((h() - 0.5) * 0.7, h() * 6.28, (h() - 0.5) * 0.7)),
    );
    M1.compose(
      T2.set(x, this.ground.height(x, z) - s * sink, z),
      Q1,
      T3.set(s * (0.8 + h() * 0.4), s * (0.75 + h() * 0.5), s * (0.8 + h() * 0.4)),
    ).toArray(b.a, b.n++ * 16);
  }
  private swap(ms: THREE.InstancedMesh[]) {
    for (const m of ms) {
      const b = this.back.get(m);
      if (!b) {
        m.count = 0;
        continue;
      }
      const tw = this.twins.find((t) => t.m === m);
      if (tw) {
        const w = tw.set.userData.sown;
        w.all.set(b.a);
        w.n = b.n;
        w.was = -1;
        this.thinAt.x = 1e9;
        continue;
      }
      (m.instanceMatrix.array as Float32Array).set(b.a);
      m.count = b.n;
      m.instanceMatrix.needsUpdate = true;
    }
    this.sun.shadow.needsUpdate = true;
  }
  /** Inside a building or monument? */
  private walled(x: number, z: number) {
    if (!this.cape && Math.hypot(x - this.craft.x, z - this.craft.z) < 4.6) return true;
    for (const [wx, wz, hw, hd, a] of this.site?.walls ?? []) {
      const dx = x - wx,
        dz = z - wz,
        c = Math.cos(a),
        s = Math.sin(a);
      if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < hd) return true;
    }
    return false;
  }
  /** On a paved floor? */
  private paved(x: number, z: number) {
    const p = this.world.pave;
    return !!p && p[0] > 0 && Math.hypot(x - p[2], z - p[3]) < p[1] && this.ground.mask(x, z, 3) < 0.6;
  }
  private *placeRocks(px: number, pz: number) {
    for (const m of this.rocks) {
      const b = this.back.get(m);
      if (b) b.n = 0;
    }
    const solid: [number, number, number][] = [],
      cell = 5,
      R = Math.round(26 * this.rockScale),
      cx = Math.floor(px / cell),
      cz = Math.floor(pz / cell),
      lvl = this.world.liquid ?? -1e9;
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        const d2 = i * i + j * j;
        if (d2 > R * R) continue;
        const gx = cx + i,
          gz = cz + j,
          h = mulberry((gx * 73856093) ^ (gz * 19349663)),
          x0 = gx * cell,
          z0 = gz * cell,
          rock = this.ground.mask(x0, z0, 2),
          dune = this.ground.mask(x0, z0, 1);
        const dens = (0.75 + rock * 2.6) * (1 - dune) * 1.3 * this.world.rocks;
        for (let k = 0; k < 4; k++) {
          const roll = h(),
            x = x0 + h() * cell,
            z = z0 + h() * cell,
            q = h(),
            pick = h();
          if (roll > dens - k * 0.55) continue;
          const s = 0.045 + 0.15 * Math.pow(q, 1.8) + (0.5 + rock * 1.1) * Math.pow(q, 13);
          if (
            (s < 0.09 && d2 > 160) ||
            Math.hypot(x, z - 4) < 3 ||
            (this.prop && Math.hypot(x - this.prop.x, z - this.prop.z) < this.prop.r + 1.5)
          )
            continue;
          if (this.ground.macro(x, z) < lvl + 0.1 || this.walled(x, z)) continue;
          this.put(
            s > 0.34 ? this.rocks[(pick * 3) | 0] : this.rocks[3 + ((pick * 4) | 0)],
            x,
            z,
            s,
            h,
            0.32,
          );
          if (s > 0.3 && d2 < 40) solid.push([x, z, s * 0.95]);
        }
      }
      yield;
    }
    this.swap(this.rocks);
    this.solid = solid;
  }
  private *placePebbles(px: number, pz: number) {
    const b = this.back.get(this.pebbles),
      gb = this.back.get(this.grass);
    if (b) b.n = 0;
    if (gb) gb.n = 0;
    const lush = this.world.green ?? 0;
    const R = 17,
      cx = Math.floor(px),
      cz = Math.floor(pz),
      lvl = this.world.liquid ?? -1e9;
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        if (i * i + j * j > R * R) continue;
        const h = mulberry(((cx + i) * 83492791) ^ ((cz + j) * 29873461)),
          c = this.ground.mask(cx + i, cz + j, 1);
        if (lush > 0.5 && this.ground.mask(cx + i, cz + j, 3) > 0.62)
          for (let k = 0; k < 6; k++) {
            const x = cx + i + h(),
              z = cz + j + h();
            if (!this.walled(x, z)) this.put(this.grass, x, z, 0.7 + h() * 0.8, h, 0);
          }
        for (let k = 0; k < 4; k++) {
          const x = cx + i + h(),
            z = cz + j + h(),
            q = h();
          if (h() > (1 - c) * 0.95 * Math.min(1, this.world.rocks) || this.ground.macro(x, z) < lvl + 0.05)
            continue;
          this.put(this.pebbles, x, z, 0.013 + 0.075 * q * q * q, h, 0.1);
        }
      }
      yield;
    }
    this.swap([this.pebbles, this.grass]);
  }

  private buildFalls() {
    const n = 5200,
      g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array(n * 3).map(() => Math.random()),
        3,
      ),
    );
    const m = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...this.u,
          uShift: { value: new THREE.Vector3() },
          uCam: { value: new THREE.Vector3() },
          uPx: { value: 1 },
          uRate: { value: 0 },
          uDrop: { value: 0 },
        },
        vertexShader: `uniform vec3 uShift,uCam; uniform float uPx,uRate,uDrop,uTime; varying float vA; void main(){ const vec3 B=vec3(26.,14.,26.); float r=fract(position.x*71.3);
        vec3 p=position*B+uShift*(.85+.3*r); p.x+=sin(uTime*(.8+r)+position.z*40.)*(1.-uDrop)*.35; p=mod(p-uCam+B*.5,B)-B*.5+uCam; vec4 q=viewMatrix*vec4(p,1.); float d=max(-q.z,.01); gl_Position=projectionMatrix*q;
        gl_PointSize=clamp(mix(9.,17.,uDrop)*(.6+r)/d,1.2,34.)*uPx; vA=step(fract(position.y*53.7),uRate)*smoothstep(.25,1.,d)*(1.-smoothstep(8.,13.,d)); }`,
        fragmentShader: `varying float vA; uniform float uDrop; ${ATMOS} void main(){ if(vA<.01) discard; vec2 p=gl_PointCoord*2.-1.; float r=length(p); if(r>1.) discard; vec3 s=skyColor(vec3(0.,.4,.9));
        float drop=.25+.75*smoothstep(.55,.95,r)+1.2*smoothstep(.35,0.,length(p-vec2(-.3,-.35))); vec3 c=mix(vec3(.95,.97,1.)*(.12+.88*smoothstep(-.15,.25,uSun.y)),s*1.5*drop,uDrop);
        gl_FragColor=vec4(c,vA*mix((1.-r*r)*.75,(.3+.4*smoothstep(.5,1.,r))*(1.-smoothstep(.9,1.,r)),uDrop)); }`,
      }),
    );
    m.frustumCulled = false;
    m.renderOrder = 10;
    m.visible = false;
    this.falls = m;
    this.scene.add(m);
  }

  private beach = -1;
  /** How steep the shore is: the middle one of all slopes measured just below the waterline. */
  private measureBeach() {
    const y = this.lake.position.y,
      S: number[] = [],
      M = (x: number, z: number) => this.ground.macro(x, z);
    for (let i = -28; i <= 28; i++)
      for (let j = -28; j <= 28; j++) {
        const x = this.pos.x + i * 13,
          z = this.pos.z + j * 13,
          h = M(x, z) - y;
        if (h > -1.5 && h < 0) S.push(Math.hypot(M(x + 2, z) - M(x - 2, z), M(x, z + 2) - M(x, z - 2)) / 4);
      }
    S.sort((a, b) => a - b);
    return clamp(S[S.length >> 1] ?? 0.05, 0.02, 0.4);
  }
  private mirrorRT: THREE.WebGLRenderTarget | null = null;
  private mirrorCam = new THREE.PerspectiveCamera();
  /** How sharp the mirror in the water is, 0 = no mirror. */
  mirror = 0.5;
  private buildLake() {
    const COAST = `float coast(vec2 p,float y){ vec2 uv=p/${SIZE}.+.5; if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) return 30.; return y-textureLod(tGeo,uv,0.).z; }`;
    // Rows of waves that roll towards the beach: x the steep front, y the broken water behind it
    const SURF = `vec3 surf(vec2 p,float depth,float t,float slope,float sea){ float out1=depth/slope, ph=out1/15.+t*.135+wN(p*.021)*1.7+wN(p*.09)*.30, f=fract(ph), id=floor(ph), back=f*15., big1=wN(vec2(id*3.7,dot(p,vec2(.7,-.7))*.03)), band=smoothstep(2.3,1.2,depth)*smoothstep(1.,5.,out1)*sea*smoothstep(.12,.55,big1); return vec3(band*smoothstep(0.,.25,back)*exp(-back*back/(1.1+1.6*big1)),band*smoothstep(0.,.3,back)*exp(-back/(2.6+3.*big1)),big1); }`;
    const m = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        ...this.u,
        uRate: { value: 0 },
        tGeo: { value: this.tex.tGeo },
        tR: { value: null },
        uM: { value: new THREE.Matrix4() },
        uMir: { value: 0 },
        uSwell: { value: new THREE.Vector2(26, 1) },
        uMove: { value: 1 },
        uSlope: { value: 0.05 },
      },
      vertexShader: `varying vec3 vW; varying float vLift; varying vec2 vQ; uniform float uTime,uSlope,uMove; uniform vec4 uSea; uniform vec2 uSwell; uniform sampler2D tGeo; ${COAST} ${WATER} ${SURF}
        void main(){ vec4 w=modelMatrix*vec4(position,1.); float D=distance(w.xyz,cameraPosition), y0=w.y; vLift=0.; vQ=w.xz; vec2 q0=w.xz; if(D<900.&&uSwell.x>6.){ float d=coast(w.xz,y0), k=smoothstep(-.2,3.,d); float fr=1.-smoothstep(500.,900.,D); vec4 sw=waves(q0,uTime,uSwell.x,uSwell.y*(.25+.75*k),D*.035,7); vLift=sw.x*fr*k*k; w.xz-=sw.yz*uSwell.x*.075*fr*k*k; if(D<260.){ vec3 b=surf(q0,max(d,0.),uTime,uSlope,smoothstep(6.,16.,uSwell.x)); vLift+=(b.x*.34+b.y*.16)*min(uSwell.y*uMove,2.4)*(1.-smoothstep(150.,260.,D))*smoothstep(.03,.35,d); } vLift+=(1.-k)*uMove*uSwell.y*(.075*sin(uTime*.62+wN(q0*.03)*4.)+.045*sin(uTime*.41+wN(q0*.05+9.)*5.)); w.y+=vLift; } vW=w.xyz; vec4 q=viewMatrix*w; gl_Position=projectionMatrix*q; float near1=uSea.w>.5?1.-smoothstep(.4,1.2,coast(w.xz,y0)):0.; if(near1>.01&&D<400.){ vec4 z=projectionMatrix*vec4(q.xyz*(1.-min(near1*(1.+D*.05)/max(D,1.),.5)),1.); if(z.w>.01) gl_Position.z=z.z/z.w*gl_Position.w; } }`,
      fragmentShader: `varying vec3 vW; varying float vLift; varying vec2 vQ; uniform float uRate,uCum,uMir,uSlope,uMove; uniform vec4 uSea; uniform vec2 uSwell; uniform sampler2D tGeo,tR; uniform mat4 uM; ${ATMOS} ${WATER} ${COAST} ${SURF}
      void main(){ vec3 V=vW-cameraPosition; float D=length(V); V/=D; vec2 p=vQ; float px=max(length(dFdx(p)),length(dFdy(p))), y0=vW.y-vLift, depth=uSea.w>.5?max(coast(p,y0),0.):9., day=smoothstep(-.12,.25,uSun.y), calm=smoothstep(-.1,2.2,depth);
        float K=uSwell.y*(1.+1.1*uStorm); vec4 w=waves(p,uTime,uSwell.x,K*(.35+.65*calm),px,16); vec2 g=w.yz; float lost=w.w;
        if(uRate>.01&&D<30.) for(int i=0;i<3;i++){ vec2 q=p*(.8+.3*float(i))+float(i)*7.3, c=floor(q); float t=fract(uTime*.35+wH(c)); vec2 o=q-c-.25-.5*vec2(wH(c+3.),wH(c+9.)); float d=length(o); g+=uRate*normalize(o+1e-4)*sin((d-t*.5)*46.)*exp(-pow((d-t*.5)*11.,2.))*(1.-t)*.35; }
        // Waves that reach the beach stand up, break, and run out in foam.
        float foam=0., sea=uSea.w>.5?smoothstep(6.,16.,uSwell.x):0.;
        if(uSea.w>.5&&D<1500.){ float far=1.-smoothstep(500.,1500.,D); float out1=depth/uSlope; /* metres from the shore */ vec3 b3=surf(p,depth,uTime,uSlope,sea); float front=b3.x, brk=b3.y; float edge=exp(-out1/mix(.25,1.5,sea))*(.25+.75*sea);
          float cap=smoothstep(.55,1.15,w.x*3.2/max(uSwell.x*.07*K,.02)*.5+wN(p*.05+uTime*.05)*.8-.35+uStorm*.7)*sea*smoothstep(.55,1.3,K); float much=clamp(max(brk*.80,edge*.62)+cap*.24,0.,1.); if(much>.01) foam=lace(p,uTime,much,px)*smoothstep(0.,.2,much)*far; foam=max(foam,smoothstep(.15,.8,front*(.55+.75*wN(p*2.6)*(.6+.8*wN(p*11.))))*.95*far); }
        vec3 N=normalize(vec3(-g.x,1.,-g.y)); float sl=sqrt(lost), cs=max(dot(-V,N),0.)+sl*.42; float F=.02+.98*pow(1.-min(cs,1.),5.); vec3 R=reflect(V,N); R.y=abs(R.y)+sl*.30; R=normalize(R);
        vec3 rf=skyColor(R); if(uMir>.5){ vec4 q=uM*vec4(vW.x,y0,vW.z,1.); vec2 uv=q.xy/q.w+vec2(-g.x*.7,-abs(g.y)*.9-sl*.10)*vec2(1.,-1.)*(.10+.10*clamp(D/60.,0.,1.)); vec4 r=texture2D(tR,clamp(uv,.003,.997)); float soft=clamp(sl*3.,0.,.6); rf=mix(rf,r.rgb/max(r.a,.01),clamp(r.a,0.,1.)*(1.-soft*.5)); }
        // Red light dies first in water, so shallow sand looks green and deep water blue. What floats in it throws light back.
        vec3 light=(vec3(1.05,.98,.88)*max(uSun.y,0.)+vec3(.30,.36,.42))*day*(1.-uStorm*.45)*mix(vec3(1.),vec3(.50,.51,.53),smoothstep(.45,.95,uCum)); vec3 body=vec3(.012,.008,.004), T=vec3(0.);
        if(uSea.w>.5){ float path=depth*(1.+1./max(.35-V.y,.35)); vec3 top=uSea.rgb/max(max(uSea.r,uSea.g),uSea.b); float mud=smoothstep(.55,1.,uSea.r/max(uSea.b,.001)*.8); vec3 ab=mix(vec3(.52,.10,.075),vec3(.9,1.,1.3),mud)+(1.-top)*.22; T=exp(-ab*path); float ca=px<.35&&depth<4.?caustic(p+V.xz*depth*.7,uTime)*exp(-depth*.5)*smoothstep(0.,.3,depth)*max(uSun.y,0.)*(1.-uStorm):0.; vec3 bed=mix(vec3(.34,.29,.20),uSea.rgb*2.6,.35+.4*mud)*(.8+.55*ca*(1.-mud)); body=bed*T+uSea.rgb*mix(1.55,1.15,mud)*(1.-T); body*=light; float up=clamp(w.x/max(uSwell.x*.05*K,.02),0.,1.); body+=uSea.rgb*vec3(.9,1.5,1.2)*up*pow(max(dot(V,uSun)*.5+.5,0.),3.)*day*.55*sea*(1.-uStorm); }
        { float ov=smoothstep(.45,.95,uCum); body=mix(body,vec3(dot(body,vec3(.25,.55,.2)))*vec3(.92,1.02,1.0),ov*.55); }
        vec3 c=mix(body,rf*1.03,F); float gl=min(glitter(N,V,normalize(uSun+vec3(0.,.004,0.)),.0011+lost*2.),26.); c+=uSunC*mix(1.,uSunK,step(uSunK,.9))*gl*.16*(1.-uStorm)*smoothstep(-.02,.05,uSun.y)*max(1.-uCum,0.)*step(.5,uAirOn)*step(.5,uSea.w);
        c=mix(c,vec3(.90,.93,.95)*(light*.72+.02),clamp(foam,0.,.94)); gl_FragColor=vec4(air(c,vW,cameraPosition),uSea.w>.5?smoothstep(.015,.085,coast(p,y0)+vLift*.8):1.); }`,
    });
    this.lake = new THREE.Mesh(sheet(9000), m);
    this.lake.frustumCulled = false;
    this.lake.renderOrder = 1;
    this.lake.visible = false;
    this.scene.add(this.lake);
  }
  /** Draws the shore, cliffs, houses and ships upside down for the water to show. The sky is worked out in the water itself. */
  private drawMirror(r: THREE.WebGLRenderer) {
    const L = this.lake.material as THREE.ShaderMaterial,
      u = L.uniforms,
      w = this.world,
      on =
        this.mirror > 0 &&
        this.lake.visible &&
        !!w?.sea &&
        !this.hidden &&
        this.camera.position.y - this.lake.position.y < 260;
    u.uMir.value = on ? 1 : 0;
    if (!on) return;
    const sz = r.getDrawingBufferSize(new THREE.Vector2()),
      W = Math.max(64, Math.round(sz.x * this.mirror)),
      H = Math.max(64, Math.round(sz.y * this.mirror));
    this.mirrorRT ??= new THREE.WebGLRenderTarget(W, H, {
      type: THREE.HalfFloatType,
      generateMipmaps: false,
    });
    if (this.mirrorRT.width !== W || this.mirrorRT.height !== H) this.mirrorRT.setSize(W, H);
    u.tR.value = this.mirrorRT.texture;
    mirrorCamera(this.camera, this.mirrorCam, this.lake.position.y, u.uM.value as THREE.Matrix4);
    const keep = new Set<THREE.Object3D>([
        ...this.levels,
        ...(this.site ? [this.site.group] : []),
        this.ship,
      ]),
      was = this.scene.children.map((o) => o.visible);
    this.scene.children.forEach((o) => {
      if (!keep.has(o) && !(o as THREE.Light).isLight) o.visible = false;
    });
    const scan = this.scan.uScan.value,
      su = r.shadowMap.autoUpdate,
      ca = r.getClearAlpha(),
      cc = r.getClearColor(new THREE.Color());
    this.scan.uScan.value = 0;
    r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.mirrorRT);
    r.clear();
    r.render(this.scene, this.mirrorCam);
    r.setRenderTarget(null);
    r.setClearColor(cc, ca);
    r.shadowMap.autoUpdate = su;
    this.scan.uScan.value = scan;
    this.scene.children.forEach((o, i) => {
      o.visible = was[i];
    });
  }

  /** Tufts of grass near the walker. */
  private buildGrass() {
    const P: number[] = [],
      C: number[] = [],
      I: number[] = [],
      r = mulberry(8);
    for (let b = 0; b < 20; b++) {
      const a = r() * 6.28,
        x = (r() - 0.5) * 0.46,
        z = (r() - 0.5) * 0.46,
        t = 0.09 + r() * 0.17,
        l = 0.03 + r() * 0.12,
        w = 0.0075,
        dx = Math.cos(a),
        dz = Math.sin(a),
        o = P.length / 3;
      for (let k = 0; k < 3; k++) {
        const f = k / 3,
          q = l * f * f;
        P.push(
          x + dx * q - dz * w * (1 - f),
          t * f,
          z + dz * q + dx * w * (1 - f),
          x + dx * q + dz * w * (1 - f),
          t * f,
          z + dz * q - dx * w * (1 - f),
        );
        C.push(f, f);
        if (k) I.push(o + k * 2 - 2, o + k * 2 - 1, o + k * 2, o + k * 2 - 1, o + k * 2 + 1, o + k * 2);
      }
      P.push(x + dx * l, t, z + dz * l);
      C.push(1);
      I.push(o + 4, o + 5, o + 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(C, 1));
    g.setAttribute(
      'normal',
      new THREE.Float32BufferAttribute(
        new Float32Array(P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
        3,
      ),
    );
    g.setIndex(I);
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0 });
    m.customProgramCacheKey = () => 'grass';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      fogPatch(s);
      s.vertexShader = s.vertexShader
        .replace(
          'varying vec3 vWorld;',
          'attribute float tip; varying float vT,vH; uniform float uTime; varying vec3 vWorld;',
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvT=tip; vec3 ip=instanceMatrix[3].xyz; vH=fract(ip.x*7.3+ip.z*3.1); transformed*=1.-smoothstep(12.,16.5,distance(ip.xz,cameraPosition.xz)); transformed.x+=tip*tip*(.05*sin(uTime*2.1+ip.x*.6+ip.z*.4)+.02*sin(uTime*5.+ip.z*3.));',
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          'varying vec3 vWorld;',
          'varying float vT,vH; varying vec3 vWorld; uniform float uWet,uFrost;',
        )
        .replace(
          '#include <map_fragment>',
          'diffuseColor.rgb=mix(vec3(.022,.044,.009),mix(vec3(.115,.185,.034),vec3(.26,.25,.085),step(.86,vH)),vT)*(.75+.5*vH)*(1.-uWet*.25); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.78,.84),uFrost*(.35+.5*vT));',
        );
    };
    this.grass = new THREE.InstancedMesh(g, m, 5200);
    this.grass.frustumCulled = false;
    this.grass.receiveShadow = true;
    this.grass.count = 0;
    this.scene.add(this.grass);
  }

  private buildBolt() {
    const g = new THREE.PlaneGeometry(1, 1);
    g.translate(0, 0.5, 0);
    this.bolt = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { ...this.u, uSeed: { value: 0 } },
        vertexShader: `varying vec2 vU; void main(){ vU=uv; vec3 c=modelMatrix[3].xyz, f=cameraPosition-c; vec3 r=normalize(vec3(f.z,0.,-f.x)); vec3 w=c+r*position.x*900.+vec3(0.,position.y*1900.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
        fragmentShader: `varying vec2 vU; uniform float uSeed,uFlash; ${NOISE} float path(float y,float s){ return .5+.16*gnoise(vec3(y*2.2,s,0.))*2.*(1.-y*.4)+.05*gnoise(vec3(y*9.,s,3.))+.018*gnoise(vec3(y*31.,s,6.)); } void main(){ float y=vU.y; float d=abs(vU.x-path(y,uSeed)), a=.0012/(d*d*30.+.0006)*.55; for(int i=0;i<3;i++){ float b=.35+.2*float(i), k=b-y; if(k>0.&&k<.30){ float q=path(b,uSeed)+(float(i)-1.)*k*.75+.05*gnoise(vec3(y*14.,uSeed,9.+float(i))); float e=abs(vU.x-q); a+=.0005/(e*e*40.+.0006)*(1.-k/.30)*.6; } } gl_FragColor=vec4(vec3(.72,.78,1.)*a*uFlash*7.*smoothstep(1.,.8,y),1.); }`,
      }),
    );
    this.bolt.frustumCulled = false;
    this.bolt.visible = false;
    this.bolt.renderOrder = 8;
    this.scene.add(this.bolt);
  }

  private buildDust() {
    const n = 2400,
      a = new Float32Array(n * 3).map(() => Math.random()),
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    const wind = {
      uShift: { value: new THREE.Vector3() },
      uCam: { value: new THREE.Vector3() },
      uPx: { value: this.pxv },
    };
    this.motes = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...this.u, ...wind },
      vertexShader: `uniform vec3 uShift,uCam; uniform float uStorm,uPx,uTime; varying float vA; void main(){ const vec3 B=vec3(26.,11.,26.);
        vec3 p=position*B+uShift*(.7+.6*fract(position.x*17.))+vec3(0.,sin(uTime*.7+position.x*60.)*.4,0.); p=mod(p-uCam+B*.5,B)-B*.5+uCam;
        vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; float d=-q.z; gl_PointSize=clamp((9.+46.*uStorm*fract(position.z*31.))/d,1.,26.)*uPx;
        vA=smoothstep(.3,1.6,d)*(1.-smoothstep(7.,13.,d))*mix(.16,.5,uStorm); }`,
      fragmentShader: `varying float vA; ${ATMOS} void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(skyColor(vec3(0.,.1,1.))*1.25,vA*exp(-r*r*3.)*step(r,1.)); }`,
    });
    const pts = new THREE.Points(g, this.motes);
    pts.frustumCulled = false;
    pts.renderOrder = 8;
    this.scene.add(pts);
    this.motesMesh = pts;

    const q = new THREE.InstancedBufferGeometry(),
      pl = new THREE.PlaneGeometry(2, 2),
      m = 110;
    q.index = pl.index;
    q.setAttribute('position', pl.getAttribute('position'));
    q.setAttribute(
      's',
      new THREE.InstancedBufferAttribute(
        new Float32Array(m * 4).map(() => Math.random()),
        4,
      ),
    );
    q.instanceCount = m;
    this.puffs = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { ...this.u, ...wind },
      vertexShader: `attribute vec4 s; uniform vec3 uShift,uCam; uniform float uStorm,uTime; varying vec2 vP; varying float vA,vS; void main(){ const vec3 B=vec3(110.,1.,110.);
        vec3 p=vec3(s.x,0.,s.z)*B+uShift*(1.1+.5*s.y); p=mod(p-uCam+B*.5,B)-B*.5+uCam; p.y=uCam.y-1.4+s.y*s.y*9.; vP=position.xy; vS=s.w*80.;
        vec4 q=viewMatrix*vec4(p,1.); float d=-q.z; vA=uStorm*smoothstep(3.,16.,d)*(1.-smoothstep(35.,55.,d))*.6; q.xy+=position.xy*vec2(9.,4.5)*(.6+s.w)*step(.01,uStorm); gl_Position=projectionMatrix*q; }`,
      fragmentShader: `varying vec2 vP; varying float vA,vS; ${ATMOS} ${NOISE} void main(){ if(vA<.004) discard; float r=length(vP), n=fbm(vec3(vP*1.7,vS+uTime*.5),4); float a=vA*(1.-smoothstep(.15,1.,r-n*.55)); gl_FragColor=vec4(skyColor(vec3(0.,.2,1.))*(1.2+n*.5),max(a,0.)); }`,
    });
    const pf = new THREE.Mesh(q, this.puffs);
    pf.frustumCulled = false;
    pf.renderOrder = 9;
    this.scene.add(pf);
    this.puffMesh = pf;

    const cone = new THREE.CylinderGeometry(1, 0.22, 1, 48, 24, true);
    cone.translate(0, 0.5, 0);
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Mesh(
        cone,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { ...this.u, uSeed: { value: i * 7.3 } },
          vertexShader: `uniform float uTime,uSeed; varying vec3 vL,vW,vN; void main(){ vL=position; vec3 p=position; float y=p.y; p.xz*=1.+.12*sin(y*9.-uTime*2.+uSeed); p.x+=sin(y*3.4+uTime*.5+uSeed)*.5*y; p.z+=cos(y*2.7+uTime*.4+uSeed)*.4*y;
          vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(vec3(position.x,0.,position.z)); gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying vec3 vL,vW,vN; uniform float uSeed; ${ATMOS} ${NOISE} void main(){ float th=atan(vL.z,vL.x); vec3 V=normalize(cameraPosition-vW);
          vec2 c=vec2(cos(th+uTime*2.4+vL.y*5.),sin(th+uTime*2.4+vL.y*5.)); float n=fbm(vec3(c*2.2,vL.y*7.-uTime*.6+uSeed),5);
          float f=pow(abs(dot(vN,normalize(vec3(V.x,0.,V.z)))),1.4); float a=f*(.42+n*1.1)*smoothstep(0.,.03,vL.y)*(1.-smoothstep(.25,1.,vL.y))*.5*(1.-uStorm);
          vec3 col=vec3(.62,.34,.18)*(.35+1.1*smoothstep(-.05,.35,uSun.y))*(1.+n*.5); gl_FragColor=vec4(air(col,vW,cameraPosition),clamp(a,0.,1.)); }`,
        }),
      );
      d.renderOrder = 7;
      d.frustumCulled = false;
      d.userData = { k: i };
      d.scale.set([13, 8, 20][i], [190, 110, 330][i], [13, 8, 20][i]);
      this.devils.push(d);
      this.scene.add(d);
    }
  }

  private buildPrints() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 160;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.beginPath();
    x.ellipse(32, 48, 26, 46, 0, 0, 7);
    x.ellipse(32, 124, 21, 32, 0, 0, 7);
    x.rect(13, 60, 38, 60);
    x.fill();
    x.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 160; i += 13) {
      x.fillStyle = 'rgba(110,110,110,1)';
      x.fillRect(4, i, 56, 5);
    }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    const g = new THREE.PlaneGeometry(0.15, 0.36);
    g.rotateX(-Math.PI / 2);
    this.prints = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: true,
        uniforms: { t: { value: t } },
        vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv=uv; vec4 p=viewMatrix*instanceMatrix*vec4(position,1.); vD=-p.z; gl_Position=projectionMatrix*p; }`,
        fragmentShader: `varying vec2 vUv; varying float vD; uniform sampler2D t; void main(){ vec4 c=texture2D(t,vUv); float a=c.a*(1.-smoothstep(25.,60.,vD)); gl_FragColor=vec4(mix(vec3(1.),mix(vec3(.52,.5,.49),vec3(.74,.72,.7),step(.7,c.r)),a),1.); }`,
      }),
      400,
    );
    this.prints.count = 0;
    this.prints.frustumCulled = false;
    this.prints.renderOrder = 1;
    this.scene.add(this.prints);
  }

  private print(side: number) {
    const o = new THREE.Object3D(),
      s = Math.sin(this.heading),
      c = Math.cos(this.heading);
    const x = this.pos.x + c * 0.13 * side,
      z = this.pos.z - s * 0.13 * side;
    o.position.set(x, this.ground.height(x, z) + 0.018, z);
    o.quaternion
      .setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3().fromArray(this.ground.normal(x, z, 0.12)),
      )
      .multiply(
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.heading + side * -0.09),
      );
    o.updateMatrix();
    this.prints.setMatrixAt(this.printN % 400, o.matrix);
    this.prints.count = Math.min(400, ++this.printN);
    this.prints.instanceMatrix.needsUpdate = true;
  }
  private heading = 0;

  private loadProp(p: NonNullable<World['prop']>) {
    if (this.props.has(p.file)) {
      this.seat(p);
      return;
    }
    const h = new THREE.Group();
    this.props.set(p.file, h);
    this.scene.add(h);
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(
      `./models/${p.file}.glb`,
      ({ scene: r }) => {
        const patched = new Set<THREE.Material>();
        r.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          o.castShadow = o.receiveShadow = true;
          const m = o.material as THREE.MeshPhysicalMaterial;
          if (patched.has(m)) return;
          patched.add(m);
          if (m.transmission) {
            m.transmission = 0;
            m.transparent = true;
            m.opacity = 0.35;
          }
          m.clearcoat = 0;
          m.envMapIntensity = 0.7;
          if (m.color.r > 0.6) m.color.multiplyScalar(0.66);
          m.onBeforeCompile = (s) => {
            Object.assign(s.uniforms, this.u);
            fogPatch(s);
          };
        });
        const box = new THREE.Box3().setFromObject(r),
          size = box.getSize(new THREE.Vector3());
        if (p.size) r.scale.multiplyScalar(p.size / Math.max(size.x, size.z));
        box.setFromObject(r);
        const c = box.getCenter(new THREE.Vector3());
        r.position.x -= c.x;
        r.position.z -= c.z;
        r.position.y -= box.min.y;
        h.add(r);
        this.seat(p);
        this.envSun = 9;
      },
      undefined,
      () => console.warn(`The model ${p.file} could not be loaded.`),
    );
  }
  private seat(p: NonNullable<World['prop']>) {
    const h = this.props.get(p.file)!;
    h.visible = this.world.prop?.file === p.file;
    h.position.set(p.x, this.ground.macro(p.x, p.z) + 0.02, p.z);
    h.quaternion
      .setFromUnitVectors(UP, new THREE.Vector3().fromArray(this.ground.normal(p.x, p.z, 1.4)))
      .multiply(new THREE.Quaternion().setFromAxisAngle(UP, p.yaw));
  }

  // --- control --------------------------------------------------------------
  /** Start the descent from high above the crater. */
  private cineSide = 99;
  /** Height in metres, and the tilt of the view, at which the fall hands over. */
  private from = 820;
  private tilt = -0.5;
  land(from = 820, tilt = -0.5) {
    this.from = from;
    this.tilt = tilt;
    this.cine = 0;
    this.cineSide = 99;
    this.active = false;
    this.reset();
    this.landed = this.told = false;
    this.inside = true;
    this.headX = this.headY = 0;
  }
  /** The rocket is down. Whoever shows the picture may fade out before calling `stepOut`. */
  onTouchdown: () => void = () => this.stepOut();
  stepOut() {
    this.cine = -1;
    this.hand = null;
    this.active = true;
    if (this.spot) {
      const c = this.spot,
        a = c.look + 0.5;
      this.pos.set(c.x - Math.sin(a) * 9, 0, c.z - Math.cos(a) * 9);
      this.pos.y = this.stand(this.pos.x, this.pos.z, 1e9);
      this.yaw = this.lookYaw = c.look;
      this.pitch = this.lookPitch = 0.02;
    }
    if (this.world.drive) this.callRover();
    this.dip = 0.3;
    this.parkShip(this.world);
    this.camY = this.pos.y;
    this.onStep(1);
    this.print(1);
    this.print(-1);
  }
  get landing() {
    return this.cine >= 0;
  }
  /** Takes back a landing that was only a rehearsal. */
  reset2() {
    this.cine = -1;
    this.active = false;
    this.reset();
    this.parkShip(this.world);
  }
  skipLanding() {
    if (this.hand) {
      if (!this.hand.done) this.hand.auto = true;
      return;
    }
    if (this.cine >= 0 && !this.told) this.cine = this.cape ? 0.9999 : Math.max(this.cine, 0.92);
  }
  /** Height of whatever is underfoot: the ground, or a deck or wall that you are on. */
  private stand(x: number, z: number, y: number) {
    const g = this.ground.height(x, z),
      f = this.site?.floor?.(x, z);
    return f !== undefined && y > f - 1.3 ? Math.max(f, g) : g;
  }
  travel(x: number, z: number, low = false) {
    this.rush = true;
    this.site?.near?.(x, z, true);
    this.pos.set(x, low ? this.ground.height(x, z) : this.stand(x, z, 1e9), z);
    this.camY = this.pos.y;
    this.vel.set(0, 0, 0);
  }

  drag(dx: number, dy: number) {
    this.look(-dx * 0.0032, -dy * 0.0032);
  }
  lookYaw = 0;
  lookPitch = 0;
  look(y: number, p: number) {
    if (this.cine >= 0 || this.flight >= 0) {
      this.headX = clamp(this.headX + y, -1.25, 1.25);
      this.headY = clamp(this.headY + p, -0.7, 0.6);
      return;
    }
    this.lookYaw += y;
    this.lookPitch = clamp(this.lookPitch + p, -1.45, 1.45);
  }
  private fov = 66;
  wheel(d: number) {
    this.fov = clamp(this.fov * Math.exp(d * 0.0008), this.ecl ? 3 : 12, 75);
  }
  jump() {
    if (this.grounded && this.active) {
      this.vel.y = Math.min(3.1, 2.95 * Math.pow(this.world.gravity / 3.71, 0.12));
      this.grounded = false;
    }
  }

  /** The way the pilot looks on the way down. */
  get approach() {
    return this.cape ? this.world.yaw : this.craft.look + 0.4;
  }
  update(dt: number, time: number) {
    if (!this.ready) return;
    this.skyT += dt * (this.flow === 0 ? 0.6 : this.flow > 1 ? 9 : 2.6);
    this.ms +=
      this.dir * this.rate * (this.ecl ? 1 : this.flow) * (this.world.solarDay / 1.02749) * dt * 1000; // one local hour a minute, everywhere
    this.solve();
    this.darken();
    const goal = mixOf(this.weather, this.world.air?.base ?? 0),
      ease = 1 - Math.exp(-dt * 0.55);
    for (const k of Object.keys(goal) as (keyof Mix)[]) this.now[k] += (goal[k] - this.now[k]) * ease;
    const N0 = this.now;
    this.u.uStorm.value = N0.cover;
    this.u.uCum.value =
      clamp(
        N0.cum *
          (this.world.body === 'earth' ? lerp(this.taste.cloud, 1, smoothstep(N0.cum, 0.6, 0.95)) : 1) +
          (N0.cum > 0.05 && N0.cum < 0.9 && !this.ecl
            ? 0.1 * Math.sin(this.skyT * 0.017) + 0.05 * Math.sin(this.skyT * 0.041 + 1)
            : 0),
        0,
        1,
      ) *
      (1 - smoothstep(this.u.uRise.value, 0.02, 0.3));
    this.u.uDim.value = this.world.body === 'earth' ? smoothstep(this.u.uCum.value, 0.5, 0.95) : 0;
    this.u.uAurora.value = N0.aurora;
    this.u.uWet.value = N0.wet;
    {
      const a = this.world.air;
      if (a) {
        const c = this.weather.col ?? a.coverCol,
          k = 1 - Math.exp(-dt * 0.8);
        this.u.uCovC.value.lerp(T1.set(...c), k);
        const f = this.u.uFogP.value;
        f.z += ((this.weather.fog ?? a.coverFog) - f.z) * k;
        f.w += ((this.weather.fogH ?? a.coverH) - f.w) * k;
      }
    }
    this.storm(dt, time);
    this.site?.tick?.(time, N0.wind, 1 - smoothstep(this.sunDir.y, -0.16, 0.0));
    if (this.cine < 0 && this.flight < 0) this.site?.near?.(this.pos.x, this.pos.z);
    this.u.uTime.value = time;
    this.u.uHigh.value = N0.high;
    this.u.uMist.value =
      N0.mist * (this.cine >= 0 && !this.cape ? 1 - 0.8 * smoothstep(this.down, 40, 500) : 1);
    {
      const wd = this.world,
        k =
          (wd.haze2 ?? (wd.body === 'earth' ? 1 : wd.body === 'mars' ? 0.5 : wd.system ? 0.55 : 0)) *
          this.aerial *
          (this.cine >= 0 && !this.cape ? 1 - 0.8 * smoothstep(this.down, 60, 600) : 1);
      this.u.uAer.value += (k - this.u.uAer.value) * (1 - Math.exp(-dt * 1.6));
    }
    this.u.uFrost.value = N0.frost;
    // Mouse movement is eased over a few frames, which hides uneven input.
    const turn = 1 - Math.exp(-dt * 28);
    this.yaw += (this.lookYaw - this.yaw) * turn;
    this.pitch += (this.lookPitch - this.pitch) * turn;
    if (Math.abs(this.fov - this.camera.fov) > 0.02) {
      this.camera.fov += (this.fov - this.camera.fov) * (1 - Math.exp(-dt * 9));
      this.camera.updateProjectionMatrix();
    }

    this.walk(dt);
    const cam = this.camera;
    if (this.cine >= 0) {
      this.cine += dt / (this.cape ? 9.5 : 12.5);
      if (this.hand) this.cine -= dt / 12.5;
      const k = clamp(this.cine, 0, 1),
        e = 1 - Math.pow(1 - k, 3.4),
        hx = Math.sin(this.yaw),
        hz = Math.cos(this.yaw);
      if (this.hand) this.fly3(dt, time);
      else if (this.cape) {
        this.cineFrom.set(hx * 1500 + hz * 500, 1500, hz * 1500 - hx * 500);
        cam.position.lerpVectors(this.cineFrom, T1.set(this.pos.x, this.pos.y + EYE, this.pos.z), e);
        cam.position.y = Math.max(cam.position.y, this.ground.macro(cam.position.x, cam.position.z) + EYE);
        cam.rotation.set(
          lerp(-0.62, this.pitch, smoothstep(k, 0.25, 1)),
          this.yaw + (1 - e) * 0.55,
          0,
          'YXZ',
        );
        if (this.cine >= 1) this.stepOut();
      } else {
        // Down in the rocket: fast at first, then ever slower, on a pillar of fire.
        const m = clamp(this.cine / 0.93, 0, 1),
          c = this.craft,
          h = this.from * Math.pow(1 - m, 2.4) + 14 * smoothstep(1 - m, 0, 0.22),
          off = 620 * Math.pow(1 - m, 2.2),
          bx = Math.sin(c.look),
          bz = Math.cos(c.look);
        this.down = h;
        this.ship.position.set(c.x + bx * off, c.y + h, c.z + bz * off);
        this.ship.rotation.set(0, c.yaw, 0);
        const jolt = this.cine > 0.93 ? Math.exp(-(this.cine - 0.93) * 90) : 0;
        if (jolt && !this.landed) {
          this.landed = true;
          this.onStep(1);
        }
        cam.position.copy(this.ship.position);
        cam.position.y += LANDED.eye - jolt * 0.35;
        cam.position.y = Math.max(cam.position.y, this.ground.macro(cam.position.x, cam.position.z) + 3);
        const sh = (0.0016 + 0.002 * smoothstep(m, 0.5, 0.9)) * (m < 1 ? 1 : 0);
        cam.rotation.set(
          lerp(this.tilt, -0.07, smoothstep(m, 0.15, 0.95)) + Math.sin(time * 41) * sh + this.headY,
          c.look + (1 - smoothstep(m, 0, 0.8)) * 0.4 + Math.sin(time * 33) * sh + this.headX,
          Math.sin(time * 0.7) * 0.03 * (1 - m),
          'YXZ',
        );
        if (!this.inside) {
          // from outside: behind and above the rocket, sinking with it
          if (this.cineSide > 9) {
            this.cineSide =
              [0.42, -0.42, 0.1, 0.9, -0.9, 1.4, -1.4, 2, -2].find((a) =>
                [8, 14, 20, 27, 34].every((R) => {
                  const x = c.x + Math.sin(c.look + a) * R,
                    z = c.z + Math.cos(c.look + a) * R;
                  return !this.walled(x, z) && this.ground.macro(x, z) < c.y + 5;
                }),
              ) ?? 0.42;
          }
          const a = c.look + this.cineSide + this.headX * 1.5 + (1 - smoothstep(m, 0, 0.9)) * 0.35,
            R = lerp(44, 25, smoothstep(m, 0.3, 1)),
            p = this.ship.position;
          cam.position.set(
            p.x + Math.sin(a) * R,
            p.y + lerp(17, 5.5, smoothstep(m, 0.2, 1)) - this.headY * 16,
            p.z + Math.cos(a) * R,
          );
          cam.position.y = Math.max(cam.position.y, this.ground.macro(cam.position.x, cam.position.z) + 1.8);
          cam.position.x += Math.sin(time * 47) * jolt * 0.15;
          T2.copy(p);
          T2.y += lerp(-4, 7.5, smoothstep(m, 0.2, 0.95));
          cam.lookAt(T2);
        }
        if (this.cine >= 1) {
          this.cine = 1;
          if (!this.told) {
            this.told = true;
            this.onTouchdown();
          }
        }
      }
    } else {
      this.dip *= Math.exp(-dt * 6);
      this.bob +=
        ((this.grounded ? Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 2.3) : 0) - this.bob) *
        (1 - Math.exp(-dt * 7));
      const bob = -Math.abs(Math.sin(this.stride * Math.PI * 2)) * this.bob;
      this.camY += (this.pos.y - this.camY) * (1 - Math.exp(-dt * (this.grounded ? 11 : 60)));
      if (Math.abs(this.camY - this.pos.y) > 3) this.camY = this.pos.y;
      cam.position.set(this.pos.x, this.camY + (EYE - this.dip * 0.5 + bob * 0.035) * this.sized, this.pos.z);
      cam.rotation.set(this.pitch, this.yaw, Math.sin(this.stride * Math.PI * 2) * 0.004 * this.bob, 'YXZ');
    }
    {
      const P = this.photo.uReal.value;
      if (this.photoFor !== this.world.id) P.x = 0;
      P.y = this.cine >= 0 && !this.cape ? smoothstep(this.down, 90, 620) : P.y * Math.exp(-dt * 1.5);
    }
    if (this.driving && this.cine < 0) this.ride(cam, time, dt);
    if (this.apron) {
      const hi = this.cine >= 0 && !this.cape && this.down > 25,
        on = hi || (this.apronOn && this.flight < 0),
        near = hi ? 0.6 : (on ? 0.2 : 0.08) * clamp(this.sized, 0.03, 8);
      if (on !== this.apron.visible || cam.near !== near) {
        this.apron.visible = on;
        cam.near = near;
        cam.far = on ? 120000 : 16000;
        cam.updateProjectionMatrix();
      }
      if (hi && !this.apronOn) this.apron.position.y = -260 * (1 - smoothstep(this.down, 30, 260));
    }
    if (!this.apron) {
      const n = 0.08 * clamp(this.sized, 0.03, 8);
      if (Math.abs(cam.near - n) > n * 0.02) {
        cam.near = n;
        cam.updateProjectionMatrix();
      }
    }
    this.person(dt, time);
    this.gemTick(dt, time);
    cam.updateMatrixWorld();
    this.lift(dt, time);
    this.seat2(dt, time);

    for (const m of this.levels) {
      const s = m.userData.cell * 2;
      (m.userData.c as THREE.Vector2).set(
        Math.round(cam.position.x / s) * s,
        Math.round(cam.position.z / s) * s,
      );
    }
    this.scatter();
    this.thinOut(cam);
    this.scans.group.visible = this.camera.position.y - this.pos.y < 400 && this.now.frost < 0.6;
    this.scans.update(cam.position, cam);
    this.woods.group.visible = this.now.frost < 0.6;
    this.woods.update(cam.position, cam, this.u.uSun.value as THREE.Vector3);
    if (this.scans.moved || this.woods.moved) {
      this.scans.moved = this.woods.moved = false;
      this.sun.shadow.needsUpdate = true;
      this.wideKey = '';
    }

    // Light
    const e = this.sunDir.y,
      st = this.u.uStorm.value,
      day = smoothstep(e, -0.16, 0.14),
      up = smoothstep(e, -0.015, 0.2),
      fl = this.u.uFlash.value;
    const w = this.world,
      sc0 = w.sun.color,
      airy = w.air ? 1 : 0;
    this.sun.intensity =
      w.sun.power * (airy ? up : smoothstep(e, -0.004, 0.02)) * (1 - st * 0.95) * (1 - N0.high * 0.25);
    if (w.body === 'earth') {
      const g = smoothstep(e, 0.02, 0.55);
      this.sun.color.setRGB(sc0[0] * lerp(1.08, 1, g), sc0[1] * lerp(0.8, 1, g), sc0[2] * lerp(0.5, 1, g));
    } else
      this.sun.color.setRGB(
        sc0[0],
        sc0[1] * lerp(airy ? 0.95 : 1, 1, up),
        sc0[2] * lerp(airy ? 0.94 : 1, 1, up),
      );
    if (w.air) {
      const m = Math.max(...w.air.horizon),
        s0 = Math.max(...w.air.coverCol),
        h0 = w.air.horizon,
        cc = w.air.coverCol,
        mixc = (i: number) => lerp(lerp([0.66, 0.6, 0.66][i], h0[i] / m, up), cc[i] / s0, st * 0.8);
      this.fill.color.setRGB(mixc(0), lerp(mixc(1), 0.92, 0.2), lerp(mixc(2), 0.9, 0.18));
      this.fill.groundColor.setRGB(w.pal.soil[0] * 1.4, w.pal.soil[1] * 1.3, w.pal.soil[2] * 1.2);
      this.fill.intensity = 0.1 + day * lerp(0.42, 1.0, up) * lerp(1, 1.25, st) * w.fill;
    } else {
      this.fill.color.setRGB(0.7, 0.8, 1);
      this.fill.groundColor.setRGB(0.5, 0.5, 0.5);
      this.fill.intensity = w.fill * lerp(1.4, 1, up) + 0.06;
    } // earthshine and light off the ground
    if (w.wild) {
      this.fill.intensity += 0.55 * smoothstep(-e, -0.02, 0.16);
      this.site?.light?.(this.sunDir, up * (1 - st) * (1 - N0.cum * 0.7) * smoothstep(e, 0.1, 0.4));
    }
    this.exposure =
      (w.expo ?? 1) *
      (airy
        ? lerp(2.4, 1.08, day) *
          lerp(1, 1.18, st) *
          (w.id === 'antarctica'
            ? 0.66
            : w.id === 'everest'
              ? 0.72
              : w.body === 'titan'
                ? 1.5
                : w.body === 'venus'
                  ? 1.12
                  : w.body === 'pluto'
                    ? 1.25
                    : w.wild
                      ? 1.22
                      : w.body === 'earth'
                        ? 1.13
                        : 1)
        : lerp(2.6, 1.25, smoothstep(e, -0.02, 0.06)) *
          (w.body === 'enceladus' ? 1.15 : w.body === 'europa' ? 0.95 : w.body === 'io' ? 1.05 : 1));
    if (w.body === 'earth') {
      const real = this.taste.sun ? 1 : 0;
      this.fill.intensity *=
        (w.id === 'iceland' || w.id === 'amazon' ? 1 : 0.8) *
        (1 - 0.1 * real) *
        (1 + 1.15 * smoothstep(N0.cum, 0.45, 0.95) * up);
      this.sun.intensity *= 1.1 + 0.22 * real;
      this.sun.intensity *= 1 - 0.8 * smoothstep(N0.cum, 0.45, 0.9);
      this.fill.intensity += fl * 2.2 + 0.05 * smoothstep(-e, 0, 0.2) * Math.max(0, this.earthDir.y);
    }
    if (this.ecl) {
      const L = this.ecl.light,
        k = this.u.uEc.value as number;
      this.sun.intensity *= Math.pow(L, 0.5);
      this.fill.intensity *= lerp(0.1, 1, clamp((k - 0.045) / 0.955, 0, 1));
      this.exposure *= this.glasses ? 0.016 : 1 + 0.45 * this.ecl.total;
    }
    const dir = this.sunDir.clone();
    dir.y = Math.max(dir.y, 0.06);
    dir.normalize();
    const R = this.cine >= 0 ? 60 : 34,
      sc = this.sun.shadow.camera,
      step = ((2 * R) / this.sun.shadow.mapSize.x) * 8;
    this.sun.target.position.set(
      Math.round(cam.position.x / step) * step,
      this.pos.y,
      Math.round(cam.position.z / step) * step,
    );
    this.sun.position.copy(this.sun.target.position).addScaledVector(dir, 220);
    this.sun.target.updateMatrixWorld();
    this.sun.updateMatrixWorld();
    const sk = `${this.sun.target.position.x},${this.sun.target.position.z},${Math.round(dir.x * 700)},${Math.round(dir.y * 700)},${R}`;
    if (sk !== this.shadowKey || this.restless || this.flight >= 0 || --this.shadowAge < 0) {
      this.shadowKey = sk;
      this.shadowAge = 40;
      this.sun.shadow.needsUpdate = true;
    }
    // The wide map moves in long steps, so it is redrawn only now and then.
    if (this.wide.castShadow) {
      const RW = this.site?.reach ?? 300,
        sw = this.wide.shadow.camera,
        g = RW * 0.12,
        tx = Math.round(cam.position.x / g) * g,
        tz = Math.round(cam.position.z / g) * g,
        wk = `${w.id},${tx},${tz},${Math.round(dir.x * 260)},${Math.round(dir.y * 260)},${this.solid.length},${this.site?.group.children.length ?? 0}`;
      if (wk !== this.wideKey || --this.wideAge < 0) {
        this.wideKey = wk;
        this.wideAge = 240;
        this.wide.target.position.set(tx, this.pos.y, tz);
        this.wide.position.copy(this.wide.target.position).addScaledVector(dir, 1200);
        this.wide.target.updateMatrixWorld();
        this.wide.updateMatrixWorld();
        if (sw.right !== RW) {
          sw.left = sw.bottom = -RW;
          sw.right = sw.top = RW;
          sw.near = 100;
          sw.far = 2600;
          sw.updateProjectionMatrix();
        }
        this.wide.shadow.needsUpdate = true;
      }
    }
    if (sc.right !== R) {
      sc.left = sc.bottom = -R;
      sc.right = sc.top = R;
      sc.near = 10;
      sc.far = 480;
      sc.updateProjectionMatrix();
    }
    this.torch.intensity = this.lamp && this.cine < 0 ? 60 : 0;
    this.torch.position.copy(cam.position).y -= 0.12;
    cam.getWorldDirection(this.torch.target.position).multiplyScalar(10).add(cam.position);
    this.torch.target.updateMatrixWorld();
    if (Math.abs(e - this.envSun) > 0.05 || Math.abs(st - this.envStorm) > 0.2) {
      this.envSun = e;
      this.envStorm = st;
      this.envRT?.dispose();
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 50);
      this.scene.environment = this.envRT.texture;
    }

    // Stars, planets, dust
    this.sky.position.copy(cam.position);
    this.sky.scale.setScalar(5);
    this.sky.uniforms.uGain.value =
      this.u.uRise.value > 0.3
        ? this.u.uRise.value * 1.2
        : w.dark
          ? 1.5
          : airy
            ? Math.max(Math.pow(1 - smoothstep(e, -0.2, 0.0), 2) * 1.7, (this.u.uEcT.value as number) * 0.5) *
              (1 - st)
            : 1.5 * (1 - smoothstep(e, -0.03, 0.02));
    this.sky.uniforms.uTime.value = time;
    this.sky.uniforms.uTwinkle.value = airy * 0.15;
    this.showSky(time);
    if (SPIN[w.body]) {
      const here = planetPosition(planet(SPIN[w.body].host).el, planet(SPIN[w.body].host).rate, this.ms, T1),
        attr = this.planets.geometry.getAttribute('position') as THREE.BufferAttribute;
      [w.body === 'earth' ? 3 : 2, 4, 1].forEach((i, k) => {
        planetPosition(PLANETS[i].el, PLANETS[i].rate, this.ms, T2)
          .sub(here)
          .normalize()
          .applyMatrix4(this.frame);
        if (k === 0 && w.body === 'mars') this.earthDir.copy(T2);
        attr.setXYZ(k, T2.x * 5, T2.y * 5, T2.z * 5);
      });
      attr.needsUpdate = true;
    }
    this.planets.visible = w.body === 'mars' || w.body === 'earth';
    if (w.giant) {
      this.earth.position.copy(this.earthDir).multiplyScalar(9);
      if (w.body === 'earth') {
        this.earth.lookAt(cam.position.clone().sub(this.earthDir).applyMatrix4(M1.identity()));
        this.earth.visible = !this.ecl && this.earthDir.y > -0.02 && this.u.uRise.value < 0.9;
      }
      const g = planet(w.body === 'earth' ? 'earth' : w.giant!.body);
      if (w.body !== 'earth')
        this.earth.quaternion.setFromRotationMatrix(
          M2.copy(this.frame).multiply(bodyRotation(g.pole, g.w, this.ms, M1)),
        );
      if (this.ring.visible) {
        this.ring.position.copy(this.earth.position);
        this.ring.quaternion.copy(this.earth.quaternion);
        this.ring.scale.copy(this.earth.scale);
      }
    }
    const mu = this.motes.uniforms,
      speed = 0.4 + N0.wind * 0.6;
    mu.uShift.value.x += speed * dt;
    mu.uShift.value.z += speed * 0.36 * dt;
    mu.uCam.value.copy(cam.position);
    this.motesMesh.visible = airy > 0 && (w.body === 'mars' || (w.id === 'giza' && st > 0.2));
    this.puffMesh.visible = this.motesMesh.visible && N0.wind > 9;
    const fu = (this.falls.material as THREE.ShaderMaterial).uniforms,
      drop = w.body === 'titan';
    this.falls.visible = N0.rate > 0.01 && this.weather.fall !== 'rain';
    if (this.falls.visible) {
      fu.uShift.value.x += speed * 0.7 * dt;
      fu.uShift.value.y -= (drop ? 1.6 : w.body === 'earth' ? 1.7 : 0.55) * dt;
      fu.uCam.value.copy(cam.position);
      fu.uRate.value = N0.rate;
      fu.uDrop.value = drop ? 1 : 0;
      fu.uPx.value = this.pxv;
    }
    this.life?.update(
      cam.position,
      1 - day,
      this.pxv,
      this.weather.fall === 'snow' ? N0.rate : 0,
      this.pos.y,
      N0.rate > 0.5 || N0.wind > 16,
    );
    if (this.lake.visible) {
      const q = (this.lake.material as THREE.ShaderMaterial).uniforms,
        c = w.calm ?? 0;
      if (this.beach < 0) q.uSlope.value = this.beach = this.measureBeach();
      q.uRate.value = N0.rate;
      this.lake.position.x = cam.position.x;
      this.lake.position.z = cam.position.z;
      if (w.sea)
        q.uSwell.value.set(
          lerp(30, 1.6, Math.min(1, c * 1.15)),
          lerp(1, 0.32, c) * (0.75 + 0.5 * Math.min(1, N0.wind / 14)),
        );
      else q.uSwell.value.set(0.8, 0.16);
      q.uSwell.value.y *= w.sea
        ? this.taste.sea * (1 + 0.55 * smoothstep(N0.wind, 9, 24))
        : Math.min(1.4, this.taste.sea);
      q.uMove.value = Math.min(1.7, this.taste.sea);
    }
    {
      const wet = this.taste.rain === 'real' && !this.white?.visible ? this.rain : 0,
        a = 0.35;
      this.windV.set(Math.sin(a) * N0.wind * -1, 0, Math.cos(a) * N0.wind * 0.6);
      const g = 0.03 + 0.4 * day * (1 - 0.35 * st) + fl * 0.4;
      this.wetLight.set(0.8 * g, 0.88 * g, 0.96 * g);
      this.wetness.share = clamp(this.lush, 0.25, 1);
      this.wetness.update(dt, cam.position, {
        amount: wet,
        wind: this.windV,
        light: this.wetLight,
        px: (2 * Math.tan((cam.fov * RAD) / 2)) / Math.max(200, innerHeight * this.pxv),
      });
    }
    for (const d of this.devils) {
      const k = d.userData.k as number,
        a = time * [0.012, 0.02, 0.006][k] + k * 2.1,
        r = [520, 300, 1500][k];
      const x = -240 + Math.cos(a) * r,
        z = -260 + Math.sin(a * 1.3) * r;
      d.position.set(x, this.ground.macro(x, z) - 1, z);
      d.visible = !!this.weather.devils && st < 0.6 && day > 0.4 && this.hour > 10 && this.hour < 17.8;
    }
  }
  /** Sister planets, second suns and a pulsar, for worlds of other stars. */
  private orbs: THREE.Mesh[] = [];
  private showSky(time: number) {
    const list = this.world.sky ?? [];
    while (this.orbs.length < list.length) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          uniforms: {
            ...this.u,
            uDir: { value: new THREE.Vector3() },
            uR: { value: 0.01 },
            uCol: { value: new THREE.Vector3() },
            uK: { value: new THREE.Vector4() },
          },
          vertexShader: `uniform vec3 uDir; uniform float uR; uniform vec4 uK; varying vec2 vP; void main(){ vec3 r=normalize(cross(vec3(0.,1.,0.),uDir)), u=cross(uDir,r); float S=uR*(uK.x>.01?9.:2.6)+(uK.w>.01?1.4:0.); vP=position.xy*S/uR; vec3 d=uDir+(r*position.x+u*position.y)*S; gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*d*5.,1.); gl_Position.z=gl_Position.w*.9999; }`,
          fragmentShader: `uniform vec3 uDir,uCol; uniform vec4 uK; uniform float uR; varying vec2 vP; ${ATMOS} ${NOISE} void main(){ float r=length(vP), aa=max(fwidth(r),.001); vec3 rt=normalize(cross(vec3(0.,1.,0.),uDir)), up=cross(uDir,rt); float in1=1.-smoothstep(1.-aa,1.+aa,r); vec3 c=vec3(0.); float al=0.; vec3 sk=skyColor(uDir);
        if(uK.x>.01){ float lm=.55+.45*sqrt(max(1.-r*r,0.)); c=uCol*uK.x*lm*in1*3.; float g=max(r-1.,0.); c+=uCol*uK.x*(.55*exp(-g*1.6)+.16/(1.+g*g*1.8))*(1.-in1)*(1.-smoothstep(5.,8.8,r)); al=0.; if(uK.w>.01){ float a=uTime*1.9; float tw=pow(.5+.5*sin(uTime*uK.w),24.); vec2 q=mat2(cos(.5),-sin(.5),sin(.5),cos(.5))*vP*uR; float w=.012+.055*abs(q.x), bm=exp(-pow(q.y/w,2.))*exp(-abs(q.x)*2.2)*(1.-smoothstep(1.,1.38,abs(q.x))); c+=uCol*bm*(.20+.5*tw)+uCol*tw*.35*exp(-r*.35); } }
        else { float z=sqrt(max(1.-r*r,0.)); vec3 n=normalize(rt*vP.x+up*vP.y-uDir*z); float l=smoothstep(-.06,.75,dot(n,uSun)); float b=.5+.5*sin(vP.y*uK.y*3.1+.7*gnoise(vec3(vP*2.2,1.3))+vP.x*.3); vec3 s=uCol*(uK.y>.1?mix(.62,1.12,b):.78+.42*fbm(vec3(n*2.4+uCol*9.),5)); s*=l*(.55+.45*z)*1.25; float haze=clamp(.35+.5*(1.-uDir.y),0.,.85)*uAirOn; c=mix(s,vec3(0.),0.)*in1; al=in1*(1.-haze*.0); c=c*(1.-haze*.25)+sk*in1*.5; if(uK.z>.5){ vec2 q=mat2(cos(.4),-sin(.4),sin(.4),cos(.4))*vP; float e=length(vec2(q.x,q.y*3.6)); float rg=smoothstep(1.35,1.42,e)*(1.-smoothstep(2.2,2.3,e))*(.55+.45*sin(e*34.)); if(q.y<0.||r>1.){ c=mix(c,uCol*1.1*.9+sk,rg*.75); al=max(al,rg*.75); } } }
        c*=1.-uStorm*.92; al*=1.-uStorm*.92; gl_FragColor=vec4(c,al); }`,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = -17;
      this.scene.add(m);
      this.orbs.push(m);
    }
    void time;
    this.orbs.forEach((m, i) => {
      const o = list[i];
      m.visible = !!o;
      if (!o) return;
      const q = (m.material as THREE.ShaderMaterial).uniforms,
        a = o.near ? Math.atan2(this.sunDir.x, -this.sunDir.z) + o.near[0] * RAD : o.az * RAD,
        e = o.near ? Math.asin(this.sunDir.y) + o.near[1] * RAD : o.el * RAD;
      q.uDir.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
      q.uR.value = Math.tan((o.deg / 2) * RAD);
      q.uCol.value.copy(V3(o.color));
      q.uK.value.set(o.glow ?? 0, o.bands ?? 0, o.ring ? 1 : 0, o.pulse ?? 0);
    });
  }
  private storm(dt: number, time: number) {
    const f = this.u.uFlash;
    f.value = f.value < 0.01 ? 0 : f.value * Math.exp(-dt * 7);
    if (f.value > 0 && this.taste.flash > 0.5 && Math.random() < dt * 9) f.value = Math.min(1, f.value * 1.8);
    this.bolt.visible = f.value > 0.05 && this.now.bolt > 0.3 && !this.cloudOnly;
    if (this.now.bolt < 0.3 || time < this.boltAt) return;
    this.cloudOnly = Math.random() < 0.55;
    this.boltAt = time + (this.cloudOnly ? 1.2 + Math.random() * 4 : 3 + Math.random() * 8);
    if (this.taste.flash < 0.02) return;
    f.value = (this.cloudOnly ? 0.75 : 1) * this.taste.flash;
    const a = Math.random() < 0.7 ? this.yaw + (Math.random() - 0.5) * 1.1 : Math.random() * 6.28,
      d = 900 + Math.random() * 2600,
      x = this.pos.x - Math.sin(a) * d,
      z = this.pos.z - Math.cos(a) * d;
    this.u.uBoltP.value.set(x, 0, z);
    this.bolt.position.set(x, this.ground.macro(x, z) - 5, z);
    (this.bolt.material as THREE.ShaderMaterial).uniforms.uSeed.value = Math.random() * 90;
    this.onThunder(d / 343);
  }

  // --- rocket launch ---------------------------------------------------------
  private ship = new THREE.Group();
  private flame!: THREE.Mesh;
  private smoke!: THREE.InstancedMesh;
  private glow = new THREE.PointLight(0xffa860, 0, 900, 1.2);
  /** Seconds since the countdown began; −1 when nothing is flying. */
  flight = -1;
  onOrbit: () => void = () => {};
  static readonly COUNT = 6;
  private shipCam = new THREE.Vector3();
  /** Height of the rocket above the pad, m. */
  climb = 0;
  private buildShip() {
    const patch = (m: THREE.Material) => {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, this.u);
        fogPatch(s);
        s.fragmentShader = s.fragmentShader.replace(
          'gl_FragColor.rgb=air(',
          'gl_FragColor.rgb*=.76; { float mx=max(gl_FragColor.r,max(gl_FragColor.g,gl_FragColor.b)); if(mx>.8) gl_FragColor.rgb*=(.8+(1.-exp(-(mx-.8)*1.2))*.45)/mx; } gl_FragColor.rgb=air(',
        );
      };
    };
    this.white = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: { ...this.u, uK: { value: 0 } },
        vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `varying vec2 vP; uniform float uK; ${ATMOS} ${NOISE} void main(){ float n=fbm(vec3(vP*1.3+vec2(0.,uTime*2.2),uTime*.8),4); vec3 c=vec3(.66,.71,.77)*(.10+.95*smoothstep(-.1,.3,uSun.y))*(1.+n*.35); gl_FragColor=vec4(c,clamp(uK*(1.15+n*.8),0.,1.)*step(.001,uK)); }`,
      }),
    );
    this.white.frustumCulled = false;
    this.white.renderOrder = 99;
    this.white.visible = false;
    this.scene.add(this.white);
    this.big = rocket(patch);
    this.small = landedShip(patch);
    this.ship.add(this.big, this.small);
    this.patchShip = patch;
    this.me = new Astronaut(patch);
    this.me.group.visible = false;
    this.scene.add(this.me.group);
    const g = new THREE.CylinderGeometry(1, 1, 1, 32, 40, true);
    g.translate(0, -0.5, 0);
    this.flame = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: this.u.uTime, tNz: this.u.tNz, uK: { value: 0 }, uWide: { value: 1 } },
        vertexShader: `uniform float uWide; varying float vY; varying vec3 vN,vP,vL; void main(){ vY=-position.y; vec3 p=position; float r=(1.7+vY*1.1+vY*vY*7.*uWide); p.xz*=r; p.y*=46.*(.8+.5*uWide); vL=position; vN=normalMatrix*vec3(position.x,0.,position.z); vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
        fragmentShader: `varying float vY; varying vec3 vN,vP,vL; uniform float uTime,uK; ${NOISE} void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.5); float a=atan(vL.z,vL.x); float n=.6+.7*fbm(vec3(cos(a)*2.,sin(a)*2.,vY*7.-uTime*11.),4); float dia=1.+.9*exp(-vY*7.)*sin(vY*60.); vec3 c=mix(vec3(1.,.92,.75),mix(vec3(1.,.50,.14),vec3(1.,.22,.06),smoothstep(.35,.9,vY)),smoothstep(.02,.35,vY)); gl_FragColor=vec4(c*f*n*dia*exp(-vY*3.)*uK*6.5,1.); }`,
      }),
    );
    this.flame.position.y = 1;
    this.flame.frustumCulled = false;
    this.ship.add(this.flame);
    const n = 260,
      q = new THREE.PlaneGeometry(2, 2),
      im = new THREE.InstancedMesh(
        q,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { ...this.u, uDust: { value: new THREE.Vector3(1, 1, 1) } },
          vertexShader: `attribute vec4 s; varying vec2 vP; varying vec4 vS; varying vec3 vW; void main(){ vP=position.xy; vS=s; vec3 c=instanceMatrix[3].xyz; float r=instanceMatrix[0].x; vW=c; vec4 v=viewMatrix*vec4(c,1.); v.xy+=mat2(cos(s.x*6.),-sin(s.x*6.),sin(s.x*6.),cos(s.x*6.))*position.xy*r; gl_Position=projectionMatrix*v; }`,
          fragmentShader: `varying vec2 vP; varying vec4 vS; varying vec3 vW; uniform vec3 uDust; ${ATMOS} ${NOISE} void main(){ float r=length(vP); if(r>1.||vS.y<=0.) discard; float n=fbm(vec3(vP*1.6,vS.x*40.+uTime*.08),4); float a=smoothstep(1.,.25,r-n*.55)*vS.y; vec3 c=uDust*mix(vec3(.62,.62,.64),vec3(1.,.98,.95),clamp(.55+n*.5+vP.y*.3,0.,1.))*(.10+1.05*smoothstep(-.1,.3,uSun.y)); c+=vec3(1.,.42,.12)*vS.z*(1.1-r)*2.4; gl_FragColor=vec4(air(c,vW,cameraPosition),a); }`,
        }),
        n,
      );
    q.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
    im.frustumCulled = false;
    im.renderOrder = 7;
    im.count = 0;
    this.smoke = im;
    this.scene.add(im);
    this.ship.visible = false;
    this.scene.add(this.ship);
  }
  private patchShip!: (m: THREE.Material) => void;
  private fine: { pad: THREE.Group; ship: THREE.Group } | null = null;
  private fineAsked = false;
  /** Shows the rocket of choice. The realistic one is loaded when it is first needed. */
  dressShip() {
    if (!this.big) return;
    const w = this.world,
      pad = w?.build === 'cape',
      f = rig.real ? this.fine : null;
    this.big.visible = pad && !f;
    this.small.visible = !pad && !f;
    if (this.fine) {
      this.fine.pad.visible = pad && !!f;
      this.fine.ship.visible = !!f;
      this.fine.ship.position.y = pad ? 50.1 : 0;
    }
    this.restless = true;
    if (!rig.real || this.fineAsked) return;
    this.fineAsked = true;
    void Promise.all([model('ship/ship'), model('ship/booster'), skin('ship/Ship'), skin('ship/Booster')])
      .then(([a, b, s, t]) => {
        for (const m of [s.paint, s.metal, t.paint, t.metal]) {
          m.envMapIntensity = 1;
          if (m.metalness) m.metalness = 0.6;
          this.patchShip(m);
        }
        a.rotation.y = b.rotation.y = Math.PI;
        dress(a, (n) => (n.endsWith('metal') ? s.metal : s.paint));
        dress(b, (n) => (n.endsWith('metal') ? t.metal : t.paint));
        this.fine = { ship: a as THREE.Group, pad: b as THREE.Group };
        this.ship.add(a, b);
        this.dressShip();
      })
      .catch((e) => {
        console.warn('realistic rocket', e);
      });
  }
  private puff = Array.from({ length: 260 }, () => ({
    p: new THREE.Vector3(),
    v: new THREE.Vector3(),
    t: 1e9,
    life: 1,
    r: 1,
    s: Math.random(),
  }));
  private puffN = 0;
  private puffOwe = 0;
  launch() {
    if (this.flight >= 0 || !this.ready || this.cine >= 0) return;
    this.flight = this.cape ? 0 : Surface.COUNT - 3.2;
    this.climb = 0;
    this.headX = this.headY = 0;
    for (const p of this.puff) p.t = 1e9;
  }
  /** White cloud around the rocket, 0..1. */
  get cloud() {
    return this.flight >= 0 && this.world.body === 'earth'
      ? smoothstep(this.climb, 820, 1350) * (1 - smoothstep(this.climb, 1900, 3100))
      : 0;
  }
  private gone = false;
  /** Puts the rocket back on the ground, once nobody is looking. */
  settle() {
    if (this.ready && this.flight >= 0) this.parkShip(this.world);
  }
  private hidden = false;
  private white!: THREE.Mesh;
  /** Above the clouds the small patch of land is no longer drawn. */
  private leaveGround(on: boolean) {
    if (this.hidden === on) return;
    this.hidden = on;
    for (const o of [
      ...this.levels,
      ...this.rocks,
      ...this.twins.flatMap((t) => t.set.children.slice(1)),
      this.pebbles,
      this.grass,
      ...(this.site ? [this.site.group] : []),
    ])
      o.visible = !on;
    this.lake.visible = !on && this.world.liquid !== undefined;
    for (const [f, o] of this.props) o.visible = !on && f === this.world.prop?.file;
  }
  /** Jumps ahead to the edge of space. */
  skipClimb() {
    if (this.flight < 0) return;
    const T = this.cape || this.world.body === 'earth' ? 37 : 23;
    if (this.flight - Surface.COUNT < T) this.flight = Surface.COUNT + T;
  }
  get aloft() {
    return this.flight >= 0;
  }
  /** The world asked for last. */
  get wanted() {
    return this.want;
  }

  // --- your rocket, and you --------------------------------------------------
  private big!: THREE.Group;
  private small!: THREE.Group;
  me!: Astronaut;
  private helmet = new Helmet();
  private cabin = cabin();
  /** Where the rocket stands, and which way its pilot looks. */
  craft = { x: 0, z: 0, y: 0, yaw: 0, look: 0 };
  private feet: [number, number, number][] = [];
  /** In flight: seen from the pilot's seat. */
  inside = true;
  /** On foot: seen from behind. */
  headX = 0;
  headY = 0;
  down = 0;
  private landed = false;
  private told = false;
  private facing = 0;
  get cape() {
    return this.world.build === 'cape';
  }
  /** The space suit is a choice on Earth, and a must anywhere else. */
  suit = false;
  get suited() {
    return this.suit || this.world.body !== 'earth';
  }
  /** Metres to the rocket. */
  get toShip() {
    return Math.hypot(this.pos.x - this.craft.x, this.pos.z - this.craft.z);
  }
  overlay: Stage['overlay'] = null;
  /** Richer contrast and colour, on Earth. */
  get tone() {
    return this.world?.body === 'earth' ? 1 : 0.35;
  }
  get fx() {
    if (this.ecl && (this.ecl.light < 0.02 || this.glasses)) return null;
    return {
      sun: this.sunDir,
      clear: (1 - this.now.cover) * (1 - smoothstep(this.now.cum, 0.55, 0.95)),
      con:
        smoothstep(this.sunDir.y, 0, 0.1) *
        (1 - this.now.cover) *
        (1 - smoothstep(this.now.cum, 0.5, 0.9)) *
        (this.cine >= 0 || this.flight >= 0 ? 0 : 1),
      air: this.world?.air ? (this.world.wild ? 0.42 : 0.2) : 0,
      haze:
        this.world?.body === 'venus'
          ? 0.8
          : this.world?.haze
            ? this.world.haze * smoothstep(this.sunDir.y, 0.1, 0.5) * (1 - this.now.rate)
            : 0,
    };
  }
  /** Finds level ground near the landing point, a short walk away and in view. */
  private parkShip(w: World) {
    if (this.white) this.white.visible = false;
    this.leaveGround(false);
    this.u.uAlt.value = 0;
    this.camera.near = 0.08;
    this.camera.far = 16000;
    this.camera.updateProjectionMatrix();
    this.flight = -1;
    this.climb = 0;
    this.gone = false;
    for (const p of this.puff) p.t = p.life + 1;
    if (this.smoke) this.smoke.visible = false;
    this.glow.intensity = 0;
    this.ship.visible = true;
    this.ship.rotation.set(0, 0, 0);
    this.dressShip();
    const H = (x: number, z: number) => this.ground.macro(x, z);
    if (w.build === 'cape') {
      this.ship.position.set(PAD.x, H(PAD.x, PAD.z) + PAD.y, PAD.z);
      this.craft = { x: PAD.x, z: PAD.z, y: this.ship.position.y, yaw: 0, look: 0.35 };
      return;
    }
    const [sx, sz] = w.start ?? [0, 4],
      walls = this.site?.walls ?? [];
    let best = 1e9;
    const own = this.spot;
    if (own) this.craft = { x: own.x, z: own.z, y: H(own.x, own.z) - 0.05, yaw: own.yaw, look: own.look };
    if (!own)
      for (const R of [20, 27, 36])
        for (let i = 0; i < 24; i++) {
          const side = (i % 2 ? 1 : -1) * (0.55 + Math.floor(i / 2) * 0.22),
            a = w.yaw + side,
            x = sx - Math.sin(a) * R,
            z = sz - Math.cos(a) * R,
            h = H(x, z);
          let rough = 0;
          for (let k = 0; k < 8; k++)
            rough = Math.max(
              rough,
              Math.abs(H(x + Math.cos(k * 0.785) * 4, z + Math.sin(k * 0.785) * 4) - h),
            );
          if (w.liquid !== undefined && h < w.liquid + 0.5) rough += 50;
          if (w.hot && this.ground.mask(x, z, 1) > 0.3) rough += 50;
          if (w.prop && Math.hypot(x - w.prop.x, z - w.prop.z) < w.prop.r + 9) rough += 50;
          for (const [wx, wz, hw, hd] of walls)
            if (Math.abs(x - wx) < hw + 7 && Math.abs(z - wz) < hd + 7) rough += 50;
          const cost = rough * 5 + Math.abs(side) * 0.8 + R * 0.02;
          if (cost < best) {
            best = cost;
            this.craft = { x, z, y: h - 0.05, yaw: a + 0.6, look: w.yaw };
          }
        }
    const c = this.craft;
    this.ship.position.set(c.x, c.y, c.z);
    this.ship.rotation.set(0, c.yaw, 0);
    this.ship.updateMatrixWorld(true);
    this.feet = [0, 1, 2].map((i) => {
      const a = (i / 3) * Math.PI * 2 + Math.PI / 2,
        v = T1.set(Math.cos(a) * 3.7, 0, -Math.sin(a) * 3.7).applyMatrix4(this.ship.matrixWorld);
      return [v.x, v.z, 0.45];
    });
  }
  /** Draws the walker's own body, seen from inside the suit or from behind. */
  private person(dt: number, time: number) {
    const m = this.me,
      sp = Math.hypot(this.vel.x, this.vel.z),
      on = this.flight < 0 && this.cine < 0 && this.suited && !this.driving;
    m.group.visible = on;
    if (!on) {
      this.restless = false;
      return;
    }
    this.facing = this.yaw;
    m.inside(true);
    m.pose(dt, time, {
      phase: this.stride,
      speed: this.grounded ? sp : 0,
      hop: this.grounded ? 0 : this.pos.y - this.ground.height(this.pos.x, this.pos.z),
      g: this.world.gravity,
      look: this.pitch * 0.6,
    });
    m.group.position.set(this.pos.x, this.camY - 0.01, this.pos.z);
    m.group.rotation.y = this.facing;
    m.group.position.x += Math.sin(this.yaw) * 0.07;
    m.group.position.z += Math.cos(this.yaw) * 0.07;
    this.restless = sp > 0.05 || !this.grounded;
  }
  /** What surrounds the eye: the cabin in flight, the helmet on other worlds. */
  private seat2(dt: number, time: number) {
    const cam = this.camera,
      up = this.flight >= 0,
      flying = up || (this.cine >= 0 && !this.cape);
    this.overlay = null;
    T4.copy(this.sunDir).applyQuaternion(Q1.copy(cam.quaternion).invert());
    if (flying && this.inside) {
      const T = this.flight - Surface.COUNT,
        h = up ? this.climb : this.down,
        v = up ? (T > 0 ? 6.4 * T + 0.31 * T ** 2.4 : 0) : this.hand ? this.hand.v.length() : h * 0.28,
        fire = up
          ? smoothstep(T, -2.4, -0.4)
          : this.cine < 0.93
            ? 0.35 + 0.5 * smoothstep(this.cine, 0.4, 0.9)
            : 0,
        g = this.world.gravity / 9.81,
        load = up
          ? T > -0.5
            ? g + 0.6 + 1.6 * smoothstep(T, 0, 9)
            : g
          : this.cine < 0.93
            ? g * 1.3 + 0.2
            : g;
      Q2.setFromEuler(
        E1.set(
          up ? lerp(1.45, 0.3, smoothstep(h, 600, 26000)) : 1.2 + 0.25 * smoothstep(this.cine, 0, 0.8),
          cam.rotation.y,
          0,
          'YXZ',
        ),
      );
      this.cabin.update(
        dt,
        time,
        {
          sun: T4,
          power: this.sun.intensity,
          ambient: this.fill.intensity * 0.35,
          exposure: this.exposure,
          steer: S2.set(Math.sin(time * 0.9) * 0.15, Math.sin(time * 0.6) * 0.2),
          throttle: fire,
          shake: fire * (up ? 1.6 * Math.exp(-h / 9000) + 0.2 : 0.7),
          seat: this.hand ? LEAN : undefined,
          head: S3.set(this.headX, this.headY),
          g: load,
          aspect: cam.aspect,
        },
        {
          mode: up ? 'launch' : 'land',
          speed: Math.round(v * 3.6).toLocaleString('en'),
          unit: 'km/h',
          alt: h < 1000 ? `${Math.round(h)} m` : `${(h / 1000).toFixed(1)} km`,
          altName: 'Height',
          throttle: fire,
          q: Q2,
          target: up ? 'Next: space' : 'Landing',
          near: this.world.site,
          blips: this.blips(),
          note:
            this.hand && !this.hand.done
              ? `Fuel ${Math.round(this.hand.fuel)} percent`
              : up
                ? T < -0.4
                  ? `Launch in ${Math.max(1, Math.ceil(-T))}`
                  : h < 6000
                    ? 'Lift-off'
                    : 'Engine at full power'
                : this.cine > 0.93
                  ? 'Touchdown. Engine off'
                  : h < 60
                    ? 'Dust ahead'
                    : 'Slowing down',
          g: load,
        },
      );
      this.overlay = this.cabin;
    } else if (!flying && this.suited) {
      T4.z = -T4.z;
      this.helmet.update(
        time,
        cam.aspect,
        T4,
        (clamp(this.sun.intensity * 0.35, 0.05, 1.3) / this.exposure) * 1.1,
        this.temperature < -60 ? 0.9 : 0,
        clamp(-this.pitch, 0, 1),
      );
      this.overlay = this.helmet;
    }
  }
  private blips() {
    const a = this.craft.look,
      c = Math.cos(a),
      s = Math.sin(a),
      out: Panel['blips'] = [];
    for (const p of this.world.places) {
      if (p.to) continue;
      const dx = p.x - this.craft.x,
        dz = p.z - this.craft.z,
        d = Math.hypot(dx, dz),
        k = Math.min(0.94, Math.sqrt(d / 1600)) / Math.max(d, 1);
      out.push({ x: (dx * c - dz * s) * k, y: (dx * s + dz * c) * k, c: '#7fc4dc', r: 7 });
    }
    return out;
  }

  private lift(dt: number, time: number) {
    const on = this.flight >= 0,
      coming = this.cine >= 0 && !this.cape,
      cape = this.cape,
      T = on ? (this.flight += this.gone ? 0 : dt) - Surface.COUNT : -9,
      c = this.craft,
      end = this.world.body === 'earth' ? 46000 : 9500;
    const fire = on ? smoothstep(T, -2.4, -0.4) : coming ? (this.cine < 0.93 ? 0.75 : 0) : 0,
      size = cape ? 1 : 0.42,
      y = on ? (T > 0 ? 3.2 * T * T + 0.09 * T ** 3.4 : 0) : coming ? this.down : 0; // slow at first, then faster and faster; time in the climb is shortened
    if (on) {
      this.climb = y;
      const lean = smoothstep(y, 900, end * 0.57),
        sx = Math.sin(c.look),
        sz = Math.cos(c.look);
      this.ship.position.set(c.x - sx * lean * y * 0.5, c.y + y, c.z - sz * lean * y * 0.5);
      this.ship.quaternion
        .setFromAxisAngle(T1.set(-sz, 0, sx), lean * 0.9)
        .multiply(Q1.setFromAxisAngle(UP, c.yaw));
      if (T > 0 && T < 3) this.ship.position.x += Math.sin(time * 50) * 0.03;
    }
    this.flame.visible = fire > 0.01;
    this.flame.scale.setScalar(size);
    this.flame.position.y = cape ? 1 : 1.6;
    const fu = (this.flame.material as THREE.ShaderMaterial).uniforms;
    fu.uK.value = fire * (0.9 + 0.1 * Math.sin(time * 60));
    fu.uWide.value = 0.35 + (on ? 5 * smoothstep(y, 6000, 30000) : 0);
    this.glow.intensity = fire * (coming ? 2600 : 9000) * size * (1 - smoothstep(y, 200, 1500));
    this.glow.position.copy(this.ship.position);
    this.glow.position.y -= cape ? 6 : -1;
    const above = on && this.world.body === 'earth' && y > 1550;
    this.leaveGround(above);
    this.white.visible = this.cloud > 0.002;
    (this.white.material as THREE.ShaderMaterial).uniforms.uK.value = this.cloud;
    this.u.uAlt.value = above ? y / 1000 : 0;
    this.glow.color.set(cape ? 0xffa860 : 0xffd2a8);
    this.u.uRise.value = on ? smoothstep(y, 2500, end * 0.92) : 0;
    this.ship.visible = !((on || coming) && this.inside);
    // Smoke or dust: rolls out over the ground, then trails behind.
    const s = this.smoke.geometry.getAttribute('s') as THREE.InstancedBufferAttribute;
    this.smoke.visible = on || coming || this.puff.some((p) => p.t < p.life);
    if (!this.smoke.visible) return;
    const pd = this.world.pal.dust,
      tint = (this.smoke.material as THREE.ShaderMaterial).uniforms.uDust.value as THREE.Vector3;
    if (this.world.body === 'earth' && (cape || on)) tint.set(1, 1, 1);
    else {
      const m = Math.max(...pd);
      tint.set(pd[0] / m, pd[1] / m, pd[2] / m).multiplyScalar(clamp(m * 1.5, 0.35, 0.95));
    }
    const low = y < (cape ? 130 : 70),
      base = c.y,
      small = cape ? 1 : 0.5;
    this.puffOwe += dt * (fire > 0.05 && (low || (this.world.air && on && y < 9000)) ? 52 : 0);
    while (this.puffOwe > 1) {
      this.puffOwe--;
      const p = this.puff[this.puffN++ % 260],
        a = Math.random() * 6.28,
        out = 22 + Math.random() * 26,
        r0 = cape ? 0 : 5;
      p.t = 0;
      p.life = low ? (cape ? 13 : 7) : 6;
      p.s = Math.random();
      p.p.set(
        this.ship.position.x + (Math.random() - 0.5) * 5 * small + Math.cos(a) * r0,
        low
          ? base - (cape ? 3 : -0.4) + Math.random() * 3 * small
          : this.ship.position.y - (30 + Math.random() * 25) * small,
        this.ship.position.z + (Math.random() - 0.5) * 5 * small + Math.sin(a) * r0,
      );
      if (low)
        p.v.set(
          Math.cos(a) * out * small * 1.2,
          (2 + Math.random() * 7) * small * 0.7,
          Math.sin(a) * out * small * 1.2,
        );
      else p.v.set((Math.random() - 0.5) * 8, -25, (Math.random() - 0.5) * 8);
      p.r = low ? 7 * small : 4 + y * 0.004;
    }
    let k = 0;
    const eye = this.camera.position;
    this.puff.sort((a, b) => b.p.distanceToSquared(eye) - a.p.distanceToSquared(eye));
    for (const p of this.puff) {
      if (p.t > p.life) continue;
      p.t += dt;
      p.v.multiplyScalar(Math.exp(-dt * 0.75));
      p.p.addScaledVector(p.v, dt);
      p.p.y += dt * (this.world.air ? 1.4 : -0.2);
      const f = p.t / p.life,
        r = p.r * (1 + f * 4.5),
        near = this.inside && (on || coming) ? smoothstep(p.p.distanceTo(eye), r * 0.35, r * 1.3) : 1;
      M1.makeScale(r, r, r).setPosition(p.p);
      this.smoke.setMatrixAt(k, M1);
      s.setXYZW(
        k++,
        p.s,
        Math.min(1, p.t * 3) * (1 - f) * (cape ? 0.72 : coming ? 0.26 : 0.5) * near,
        Math.max(0, 1 - p.t * 1.3) * fire * (coming ? 0.35 : 1),
        0,
      );
    }
    this.smoke.count = k;
    this.smoke.instanceMatrix.needsUpdate = s.needsUpdate = true;
    if (!on) return;
    const cam = this.camera;
    if (this.inside) {
      const sh = fire * (0.0014 + 0.005 * Math.exp(-y / 1500));
      cam.position.copy(this.ship.position);
      cam.position.y += cape ? 63 : LANDED.eye;
      cam.rotation.set(
        lerp(lerp(0.1, -0.36, smoothstep(y, 25, 700)), -0.24, smoothstep(y, end * 0.3, end)) +
          this.headY +
          Math.sin(time * 43) * sh,
        c.look + this.headX + Math.sin(time * 37) * sh,
        Math.sin(time * 29) * sh * 0.6,
        'YXZ',
      );
    } else {
      // watch from the ground, then follow beside the rocket
      const up = smoothstep(T, 7, 13),
        a = 0.9 + time * 0.03,
        tall = cape ? 1 : 0.24,
        R = (62 + 40 * smoothstep(y, 1000, 20000)) * (cape ? 1 : 0.42),
        lean = smoothstep(y, 900, end * 0.57),
        wx = cape ? 70 : c.x + Math.sin(c.look) * 26 + 8,
        wz = cape ? 30 : c.z + Math.cos(c.look) * 26;
      T1.set(
        this.ship.position.x - Math.sin(a) * R,
        this.ship.position.y + (10 + 30 * lean) * (cape ? 1 : 0.5),
        this.ship.position.z + Math.cos(a) * R,
      );
      this.shipCam.set(wx, this.ground.macro(wx, wz) + 2.2, wz).lerp(T1, up * up * (3 - 2 * up));
      cam.position.copy(this.shipCam);
      const sh = fire * (0.05 + 0.4 * Math.exp(-y / 500)) * (1 - up * 0.7) * (cape ? 1 : 0.4);
      cam.position.x += Math.sin(time * 47) * sh * 0.25;
      cam.position.y += Math.sin(time * 61) * sh * 0.25;
      T2.copy(this.ship.position);
      T2.y += lerp(34, 18, up) * tall;
      cam.lookAt(T2);
    }
    cam.near = this.inside ? clamp(y * 0.02, 0.08, 6) : 0.08;
    cam.far = y > 6000 ? 60000 : 16000;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (y > end && !this.gone) {
      this.gone = true;
      this.onOrbit();
    } // hold this view while the picture fades
  }
  earthDir = new THREE.Vector3();
  // Hill shadows are traced through the height map once, into a map of their own, and again only when the Sun has moved.
  private shadeRT = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, format: THREE.RedFormat });
  private shadeSun = new THREE.Vector3(9, 9, 9);
  private shadeQuad?: FullScreenQuad;
  prepare(r: THREE.WebGLRenderer) {
    if (this.ready) {
      this.clouds.on = this.cloudy && this.world.body === 'earth' && this.now.cum > 0.01;
      {
        const c = this.now.cum,
          s = this.sunDir;
        if (s.distanceToSquared(this.cloudSun) > 4e-4 || Math.abs(c - this.cloudCum) > 0.04)
          this.clouds.reset();
        this.cloudSun.copy(s);
        this.cloudCum = c;
      }
      this.clouds.render(r, this.camera, this.skyT, this.now.wind, 1, this.craft.y);
    }
    if (this.ready) this.drawMirror(r);
    if (!this.ready || this.sunDir.distanceToSquared(this.shadeSun) < 9e-6) return;
    this.shadeSun.copy(this.sunDir);
    this.shadeQuad ??= new FullScreenQuad(
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { tGeo: { value: this.tex.tGeo }, uSun: this.u.uSun },
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `varying vec2 vUv; uniform sampler2D tGeo; uniform vec3 uSun; void main(){ vec2 wp=(vUv-.5)*${SIZE}., sd=uSun.xz; float hl=max(length(sd),1e-3), tn=uSun.y/hl, s=1.; sd/=hl; float t=7.,y0=textureLod(tGeo,vUv,0.).z+.4;
        for(int i=0;i<22;i++){ float hh=textureLod(tGeo,(wp+sd*t)/${SIZE}.+.5,0.).z-(y0+tn*t); s=min(s,1.-smoothstep(-.012,.028,hh/t)); t*=1.32; if(t>3600.) break; } gl_FragColor=vec4(s); }`,
      }),
    );
    r.setRenderTarget(this.shadeRT);
    this.shadeQuad.render(r);
    r.setRenderTarget(null);
  }
  /** Something that throws a shadow is moving. */
  restless = false;
  private shadowKey = '';
  private shadowAge = 0;
  private wideAge = 0;
  private envStorm = 0;
  private envRT?: THREE.WebGLRenderTarget;

  /** How big you are: 1 is a person. The real size follows softly. */
  size = 1;
  sized = 1;
  private pool: { t: number; l: Src[] } = { t: 0, l: [] };
  /** What can be heard here, and from where: water, birds, insects, lava. */
  sources(): Src[] {
    const w = this.world,
      q = this.pool;
    if (!w || !this.active || this.aloft || this.cine >= 0 || !w.air) return [];
    if (performance.now() < q.t) return q.l;
    q.t = performance.now() + 900;
    const l: Src[] = [],
      x = this.pos.x,
      z = this.pos.z,
      day = smoothstep(this.sunDir.y, -0.08, 0.06) * ((this.u.uEcT.value as number) > 0.5 ? 0 : 1),
      storm = this.gale,
      p = (a: number, r: number, up: number) =>
        new THREE.Vector3(x + Math.cos(a) * r, 0, z + Math.sin(a) * r).setY(
          this.ground.macro(x + Math.cos(a) * r, z + Math.sin(a) * r) + up,
        );
    if (w.liquid !== undefined && w.body !== 'titan') {
      let k = 0;
      for (const r of [3, 6, 12, 24, 48, 90, 150]) {
        const m = new THREE.Vector3();
        let n = 0;
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * 6.2832;
          if (this.ground.macro(x + Math.cos(a) * r, z + Math.sin(a) * r) < w.liquid - 0.1) {
            m.x += Math.cos(a);
            m.z += Math.sin(a);
            n++;
          }
        }
        if (n) {
          m.normalize().multiplyScalar(r);
          const at = new THREE.Vector3(x + m.x, w.liquid + 0.3, z + m.z);
          if (w.sea) {
            const s = new THREE.Vector3(-m.z, 0, m.x).multiplyScalar(0.8);
            l.push(
              { key: 'seaL', file: 'waves', p: at.clone().add(s), vol: 0.55, ref: 9 },
              { key: 'seaR', file: 'waves', p: at.clone().sub(s), vol: 0.55, ref: 9, rate: 0.94 },
            );
          } else l.push({ key: 'lake', file: 'water', p: at, vol: 0.4, ref: 4 });
          break;
        }
        if (++k > 7) break;
      }
    }
    if ((w.body === 'earth' && (w.green ?? 0) > 0.12) || w.wild) {
      const c = 46,
        ix = Math.floor(x / c),
        iz = Math.floor(z / c);
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const h = Math.abs(Math.sin((ix + a) * 127.1 + (iz + b) * 311.7) * 43758.5) % 1;
          if (h > 0.45) continue;
          const bx = (ix + a + 0.2 + h) * c,
            bz = (iz + b + 0.9 - h) * c,
            at = new THREE.Vector3(bx, this.ground.macro(bx, bz) + 7, bz),
            k = `${ix + a}.${iz + b}`;
          if (day > 0.1 && storm < 0.6)
            l.push({ key: `bird${k}`, file: 'birds', p: at, vol: 0.5 * day, ref: 7, rate: 0.9 + h * 0.5 });
          if (day < 0.6 && (w.snow ?? 1e9) > 5000)
            l.push({
              key: `cricket${k}`,
              file: 'crickets',
              p: at.clone().setY(at.y - 6.8),
              vol: 0.32 * (1 - day),
              ref: 5,
              rate: 0.92 + h * 0.4,
            });
          else if (w.wild) l.push({ key: `cicada${k}`, file: 'cicadas', p: at, vol: 0.28, ref: 6 });
        }
    }
    if (w.hot) {
      let best = 0;
      for (const r of [4, 10, 22, 45]) {
        for (let i = 0; i < 12 && !best; i++) {
          const a = (i / 12) * 6.2832;
          if (this.ground.mask(x + Math.cos(a) * r, z + Math.sin(a) * r, 1) > 0.4) {
            best = 1;
            l.push(
              { key: 'lava', file: 'crackle', p: p(a, r, 0), vol: 0.5, ref: 5 },
              { key: 'deep', file: 'rumble', p: p(a, r + 4, 0), vol: 0.5, ref: 12, rate: 0.7 },
            );
          }
        }
        if (best) break;
      }
    }
    if (storm > 0.05)
      l.push({
        key: 'gust',
        file: 'wind',
        p: new THREE.Vector3(x - 9, this.pos.y + 3, z - 4),
        vol: Math.min(0.8, storm * 0.7),
        ref: 8,
      });
    q.l = l;
    return l;
  }
  // --- landing by hand --------------------------------------------------------
  /** A place where the rocket stands because somebody put it there. */
  spot: { x: number; z: number; yaw: number; look: number } | null = null;
  hand: {
    v: THREE.Vector3;
    goal: THREE.Vector2;
    h: number;
    sink: number;
    fuel: number;
    auto: boolean;
    tilt: THREE.Vector2;
    msg: string;
    aim: THREE.Vector2;
    done: string;
  } | null = null;
  /** The most level ground near a place. */
  level(x: number, z: number, R: number): [number, number] {
    let best = 1e9,
      at: [number, number] = [x, z];
    for (let i = 0; i < 160; i++) {
      const r = R * Math.sqrt(i / 160),
        a = i * 2.39996,
        px = x + Math.cos(a) * r,
        pz = z + Math.sin(a) * r,
        h = this.ground.macro(px, pz);
      let q = r * 0.004;
      for (let k = 0; k < 10; k++)
        for (const d of [5, 12])
          q = Math.max(
            q,
            (Math.abs(this.ground.macro(px + Math.cos(k * 0.628) * d, pz + Math.sin(k * 0.628) * d) - h) /
              d) *
              10,
          );
      if (q < best) {
        best = q;
        at = [px, pz];
      }
    }
    return at;
  }
  /** Comes down towards a place, and leaves the last kilometre to the pilot. */
  byHand(x: number, z: number, look: number) {
    this.land(900, -0.3);
    const bx = Math.sin(look),
      bz = Math.cos(look);
    this.cine = 0.5;
    this.craft = { x, z, y: this.ground.macro(x, z), yaw: look + 0.6, look };
    this.ship.position.set(
      x + bx * 1150,
      this.ground.macro(x + bx * 1150, z + bz * 1150) + 620,
      z + bz * 1150,
    );
    this.hand = {
      v: new THREE.Vector3(-bx * 36, -9, -bz * 36),
      goal: new THREE.Vector2(x, z),
      h: 620,
      sink: 12,
      fuel: 100,
      auto: false,
      tilt: new THREE.Vector2(),
      msg: '',
      aim: new THREE.Vector2(),
      done: '',
    };
    this.pos.set(this.ship.position.x, this.craft.y, this.ship.position.z);
  }
  private fly3(dt: number, time: number) {
    const o = this.hand!,
      k = this.keys,
      p = this.ship.position,
      c = this.craft,
      L = c.look,
      G = (x: number, z: number) => this.ground.macro(x, z),
      gy = G(p.x, p.z);
    let f =
        (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) -
        (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) -
        this.stick.y,
      s =
        (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
        (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) +
        this.stick.x;
    o.h = p.y - gy;
    const h = o.h,
      sn = Math.sin(L),
      cs = Math.cos(L);
    if (o.done) {
      this.down = Math.max(0, h);
      this.cine = Math.min(1, this.cine + dt / 3);
    } else {
      o.fuel = Math.max(0, o.fuel - dt * (0.62 + 0.3 * Math.hypot(f, s)));
      if (o.fuel < 12 && !o.auto) {
        o.auto = true;
        o.msg = 'Little fuel left. The computer lands.';
      }
      let sink = clamp(h * 0.042 + 0.7, 0.8, 15);
      if (!o.auto) {
        if (k.has('Space')) sink = -3;
        else if (k.has('ShiftLeft') || k.has('ShiftRight')) sink = Math.min(sink * 1.9 + 1, 24);
      }
      if (o.auto) {
        const dx = o.goal.x - p.x,
          dz = o.goal.y - p.z,
          d = Math.hypot(dx, dz),
          v = Math.min(34, d * 0.13);
        const wx = (dx / Math.max(d, 1)) * v - o.v.x,
          wz = (dz / Math.max(d, 1)) * v - o.v.z;
        s = clamp((wx * cs - wz * sn) * 0.4, -1, 1);
        f = clamp((-wx * sn - wz * cs) * 0.4, -1, 1);
        if (d > 14 && h < 40) sink = 0;
      }
      const hold = !o.auto && Math.abs(f) + Math.abs(s) < 0.1;
      if (hold) {
        const vf = -(o.v.x * sn + o.v.z * cs),
          vs = o.v.x * cs - o.v.z * sn;
        f = clamp(-vf * 0.1, -0.5, 0.5) * smoothstep(420 - h, 0, 260);
        s = clamp(-vs * 0.1, -0.5, 0.5);
      }
      const e = 1 - Math.exp(-dt * 2.6);
      o.tilt.x += (f - o.tilt.x) * e;
      o.tilt.y += (s - o.tilt.y) * e;
      const a = 4.6;
      o.v.x += (-sn * o.tilt.x + cs * o.tilt.y) * a * dt;
      o.v.z += (-cs * o.tilt.x - sn * o.tilt.y) * a * dt;
      const steep = h < 7 && this.ground.normal(p.x, p.z, 3)[1] < 0.955,
        blocked = h < 9 && !!this.prop && Math.hypot(p.x - this.prop.x, p.z - this.prop.z) < this.prop.r + 9;
      if ((steep || blocked) && h < 6) {
        sink = Math.min(sink, h < 4 ? -1 : 0);
        o.msg = steep ? 'Too steep here. Fly a little farther.' : 'Something is in the way.';
      } else if (o.msg.startsWith('Too') || o.msg.startsWith('Some')) o.msg = '';
      o.sink += (sink - o.sink) * (1 - Math.exp(-dt * 1.5));
      o.v.y = -o.sink;
      p.x += o.v.x * dt;
      p.z += o.v.z * dt;
      p.y += o.v.y * dt;
      const R = LIMIT * 0.94,
        d = Math.hypot(p.x, p.z);
      if (d > R) {
        p.x *= R / d;
        p.z *= R / d;
      }
      const g2 = G(p.x, p.z);
      if (p.y < g2 + 0.02) {
        const vh = Math.hypot(o.v.x, o.v.z);
        p.y = g2;
        o.done =
          vh > 3.2
            ? `You slid across the dust at ${vh.toFixed(1)} metres a second. The legs held, just.`
            : vh > 1.2
              ? 'A little sideways, but down.'
              : 'A soft landing, right on your feet.';
        this.spot = { x: p.x, z: p.z, yaw: c.yaw, look: L };
        c.x = p.x;
        c.z = p.z;
        c.y = g2;
        this.landed = true;
        this.onStep(1);
        this.jolt = 1;
        this.cine = 0.94;
      }
      this.down = Math.max(0.01, p.y - g2);
    }
    this.jolt *= Math.exp(-dt * 6);
    this.pos.set(p.x, G(p.x, p.z), p.z);
    c.y = G(p.x, p.z);
    this.ship.rotation.set(0, c.yaw, 0);
    this.ship.rotateOnWorldAxis(T1.set(-cs, 0, sn), 0);
    this.ship.quaternion
      .premultiply(Q1.setFromAxisAngle(T1.set(cs, 0, -sn), -o.tilt.x * 0.22))
      .premultiply(Q1.setFromAxisAngle(T1.set(sn, 0, cs), -o.tilt.y * 0.22));
    const cam = this.camera,
      sh = o.done ? 0 : 0.0016;
    if (this.inside) {
      cam.position.copy(p);
      cam.position.y += LANDED.eye - this.jolt * 0.3;
      cam.rotation.set(
        lerp(-0.31, -0.1, smoothstep(140 - this.down, 0, 130)) -
          o.tilt.x * 0.1 +
          Math.sin(time * 41) * sh +
          this.headY,
        L + Math.sin(time * 33) * sh + this.headX,
        -o.tilt.y * 0.12,
        'YXZ',
      );
    } else {
      const a = L + 0.32 + this.headX * 1.5,
        R = lerp(46, 27, smoothstep(160 - this.down, 0, 150));
      cam.position.set(
        p.x + Math.sin(a) * R,
        p.y + lerp(20, 8, smoothstep(160 - this.down, 0, 150)) - this.headY * 26,
        p.z + Math.cos(a) * R,
      );
      cam.position.y = Math.max(cam.position.y, G(cam.position.x, cam.position.z) + 1.8);
      T2.copy(p);
      T2.y += lerp(-3, 6, smoothstep(160 - this.down, 0, 150));
      cam.lookAt(T2);
    }
    if (this.cine >= 1 && !this.told) {
      this.told = true;
      this.onTouchdown();
    }
  }
  private jolt = 0;
  // --- a stone worth finding --------------------------------------------------
  private gemMesh: THREE.Group | null = null;
  gem: { x: number; z: number; got: boolean; t: number } | null = null;
  onGem: () => void = () => {};
  /** The Genesis Rock lies on a clod of dust near Spur Crater, about as large as a fist. */
  layGem(x: number, z: number) {
    if (!this.gemMesh) {
      const G = (this.gemMesh = new THREE.Group()),
        lump = (r: number, c: number, seed: number, rough: number, sq: number) => {
          const g = new THREE.IcosahedronGeometry(r, 5),
            a = g.attributes.position as THREE.BufferAttribute,
            v = new THREE.Vector3();
          for (let i = 0; i < a.count; i++) {
            v.fromBufferAttribute(a, i);
            const n = v.clone().normalize();
            let q = 0;
            for (let k = 0; k < 9; k++) {
              const d = new THREE.Vector3(
                  Math.sin(k * 7.3 + seed),
                  Math.cos(k * 4.1 + seed * 2),
                  Math.sin(k * 2.7 + seed * 5),
                ).normalize(),
                e = n.dot(d);
              q -= Math.max(0, e - 0.62) * 0.75;
            }
            q += 0.045 * Math.sin(n.x * 19 + seed) * Math.sin(n.y * 23) * Math.sin(n.z * 17);
            v.multiplyScalar(1 + q);
            a.setXYZ(i, v.x, v.y * sq, v.z);
          }
          g.computeVertexNormals();
          const m = new THREE.MeshStandardMaterial({ color: c, roughness: rough });
          this.patchShip(m);
          const o = new THREE.Mesh(g, m);
          o.castShadow = o.receiveShadow = true;
          return o;
        };
      const base = lump(0.17, 0x55524d, 3, 1, 0.62);
      base.position.y = 0.05;
      const rock = lump(0.062, 0xf2efe8, 1, 0.55, 0.8);
      rock.name = 'gem';
      rock.position.y = 0.185;
      const gl = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: spark(),
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      );
      gl.name = 'glint';
      gl.position.y = 0.23;
      G.add(base, rock, gl);
      this.scene.add(G);
    }
    this.gemMesh.visible = true;
    this.gemMesh.position.set(x, this.ground.height(x, z), z);
    const rock = this.gemMesh.getObjectByName('gem')!;
    rock.position.set(0, 0.185, 0);
    rock.scale.setScalar(1);
    this.gem = { x, z, got: false, t: 0 };
  }
  get toGem() {
    return this.gem && !this.gem.got ? Math.hypot(this.pos.x - this.gem.x, this.pos.z - this.gem.z) : 1e9;
  }
  takeGem() {
    if (this.toGem > 3 || this.driving) return false;
    this.gem!.got = true;
    this.gem!.t = 0;
    this.onGem();
    return true;
  }
  private gemTick(dt: number, time: number) {
    const g = this.gem,
      G = this.gemMesh;
    if (!G || !g) return;
    const gl = G.getObjectByName('glint')! as THREE.Sprite,
      rock = G.getObjectByName('gem')!,
      d = this.toGem;
    gl.visible = !g.got && d < 120;
    const tw = Math.max(0, Math.sin(time * 1.7)) ** 24 + 0.25 * Math.max(0, Math.sin(time * 2.9 + 1)) ** 30;
    gl.scale.setScalar((0.1 + d * 0.028) * tw + 0.0001);
    if (g.got && g.t < 9) {
      g.t += dt;
      const e = smoothstep(g.t, 0, 1.2) * (1 - smoothstep(g.t, 8, 9)),
        cam = this.camera,
        a = T1.set(0, 0.185, 0).add(G.position),
        b = T2.set(0.03, -0.05, -0.36).applyQuaternion(cam.quaternion).add(cam.position);
      if (g.t > 8.2) b.copy(cam.position).y -= 0.5;
      rock.position
        .copy(a)
        .lerp(b, e || (g.t > 5 ? 1 : 0))
        .sub(G.position);
      rock.rotation.set(g.t * 0.4, g.t * 0.7, 0);
      if (g.t >= 8.8) rock.scale.setScalar(0.001);
    }
  }
  private walk(dt: number) {
    {
      const G = Math.log(this.driving ? 1 : this.size) - Math.log(this.sized);
      this.sized =
        Math.abs(G) < 0.002
          ? this.driving
            ? 1
            : this.size
          : this.sized * Math.exp(G * (1 - Math.exp(-dt * 2.4)));
    }
    if (this.driving) {
      this.roll(dt);
      return;
    }
    const k = this.keys,
      on = this.active;
    let fx = 0,
      fz = 0;
    if (on) {
      fz =
        (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) -
        (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) -
        this.stick.y;
      fx =
        (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) -
        (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) +
        this.stick.x;
    }
    const len = Math.hypot(fx, fz);
    if (len > 1) {
      fx /= len;
      fz /= len;
    }
    const run = k.has('ShiftLeft') || k.has('ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.95,
      sp = (run ? 7 : 2.3) * (this.sized < 1 ? this.sized ** 0.72 : this.sized ** 0.62);
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      tx = (c * fx - s * fz) * sp,
      tz = (-s * fx - c * fz) * sp;
    // Less weight means less grip, so starting and stopping take longer than on Earth.
    const grip = 1 - Math.exp(-dt * (this.grounded ? 6 : 0.7));
    this.vel.x += (tx - this.vel.x) * grip;
    this.vel.z += (tz - this.vel.z) * grip;
    let x = this.pos.x + this.vel.x * dt,
      z = this.pos.z + this.vel.z * dt;
    const up0 = this.site?.floor?.(this.pos.x, this.pos.z),
      high = up0 !== undefined && this.pos.y > up0 - 1.3;
    const g0 = this.ground.macro(this.pos.x, this.pos.z),
      dist = Math.hypot(x - this.pos.x, z - this.pos.z);
    if (high) {
      const f = this.site!.floor!(x, z);
      if (f === undefined && this.ground.height(x, z) < this.pos.y - 1.2) {
        // a railing stops you at the edge, but lets you slide along it
        const fx1 = this.site!.floor!(x, this.pos.z),
          fz1 = this.site!.floor!(this.pos.x, z);
        if (fx1 !== undefined) z = this.pos.z;
        else if (fz1 !== undefined) x = this.pos.x;
        else {
          x = this.pos.x;
          z = this.pos.z;
        }
      }
    } else if (this.grounded && dist > 1e-5) {
      const rise =
        this.ground.macro(this.pos.x + (x - this.pos.x) / dist, this.pos.z + (z - this.pos.z) / dist) - g0;
      const slow = 1 - smoothstep(rise, 0.55, 1.15);
      x = this.pos.x + (x - this.pos.x) * slow;
      z = this.pos.z + (z - this.pos.z) * slow;
    }
    const feet = this.pos.y;
    if (!high)
      for (const [rx, rz, r] of [
        ...this.solid,
        ...(this.site?.solids ?? []),
        ...(this.prop ? [[this.prop.x, this.prop.z, this.prop.r] as const] : []),
        ...(this.cape ? [] : this.feet),
      ]) {
        const dx = x - rx,
          dz = z - rz,
          d = Math.hypot(dx, dz),
          m = r + 0.3;
        if (d < m && d > 1e-4 && feet < this.ground.macro(rx, rz) + r * 0.9) {
          x = rx + (dx / d) * m;
          z = rz + (dz / d) * m;
        }
      }
    for (const [wx, wz, hw, hd, a] of high ? [] : (this.site?.walls ?? [])) {
      const dx = x - wx,
        dz = z - wz,
        c = Math.cos(a),
        s = Math.sin(a);
      let u = dx * c - dz * s,
        v = dx * s + dz * c;
      const pu = hw + 0.35 - Math.abs(u),
        pv = hd + 0.35 - Math.abs(v);
      if (pu > 0 && pv > 0) {
        if (pu < pv) u += Math.sign(u) * pu;
        else v += Math.sign(v) * pv;
        x = wx + u * c + v * s;
        z = wz - u * s + v * c;
      }
    }
    const far = Math.hypot(x, z);
    if (far > LIMIT) {
      x *= LIMIT / far;
      z *= LIMIT / far;
    }
    const stop =
        !high && this.world.liquid !== undefined && this.ground.macro(x, z) < this.world.liquid - 0.35,
      burn =
        this.world.hot &&
        this.ground.mask(x, z, 1) > 0.35 &&
        this.ground.mask(this.pos.x, this.pos.z, 1) <= this.ground.mask(x, z, 1);
    if (stop || burn) {
      x = this.pos.x;
      z = this.pos.z;
    } // no wading deeper, and no walking on lava
    const moved = Math.hypot(x - this.pos.x, z - this.pos.z);
    this.pos.x = x;
    this.pos.z = z;
    const gy = this.stand(x, z, this.pos.y);
    if (this.grounded) {
      this.pos.y += (gy - this.pos.y) * (1 - Math.exp(-dt * 16));
      if (gy < this.pos.y - 0.5) this.grounded = false;
    } else {
      this.vel.y -= Math.max(this.world.gravity, 0.045) * dt;
      this.pos.y += this.vel.y * dt;
      this.hop = Math.max(0, this.pos.y - gy);
      if (this.pos.y <= gy) {
        this.pos.y = gy;
        this.grounded = true;
        this.dip = Math.min(0.4, -this.vel.y * 0.09);
        this.vel.y = 0;
        this.hop = 0;
        if (on) {
          this.onStep(1);
          this.heading = this.yaw;
          this.print(1);
          this.print(-1);
        }
      }
    }
    if (this.grounded && moved > 0.0005) {
      this.walked += moved;
      const before = Math.floor(this.stride * 2);
      this.stride += moved / (run ? 3.1 : 1.55) / this.sized ** 0.85;
      if (Math.floor(this.stride * 2) !== before && on) {
        this.heading = Math.atan2(-this.vel.x, -this.vel.z);
        this.print(Math.floor(this.stride * 2) % 2 ? 1 : -1);
        this.onStep((run ? 0.8 : 0.45) * clamp(this.sized ** 0.3, 0.12, 2));
      }
    }
  }

  /** Places worth walking to, with distance from the walker. */
  places() {
    return this.world.places
      .filter((p) => !p.to)
      .map((p) => ({ ...p, d: Math.hypot(p.x - this.pos.x, p.z - this.pos.z) }));
  }
}
const UP = new THREE.Vector3(0, 1, 0),
  T1 = new THREE.Vector3(),
  T2 = new THREE.Vector3(),
  T3 = new THREE.Vector3(),
  T4 = new THREE.Vector3(),
  T5 = new THREE.Vector3();
const S2 = new THREE.Vector2(),
  S3 = new THREE.Vector2();
const M1 = new THREE.Matrix4(),
  M2 = new THREE.Matrix4(),
  Q1 = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E1 = new THREE.Euler();

function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
