import { pace } from '../lib/pace';
import { Structures } from '../lib/structures';
import { craftShape } from '../lib/craftshapes';
import { Swarm } from '../lib/swarm';
import type { Orbit } from '../lib/live';
import { Globe } from '../lib/globe';
import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { NOISE } from '../lib/glsl';
import { Toys } from './toys';
import { Sky } from '../lib/sky';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  bodyRotation,
  conic,
  DAY,
  daysSinceJ2000,
  equatorFrame,
  fromElements,
  galacticFrame,
  planetPosition,
  RAD,
  turn,
} from '../lib/astro';
import { PULL } from '../lib/moving';
import { MOONS, PLANETS, SUN_FACTS, type Facts, type MoonDef, type PlanetDef } from '../data/bodies';
import {
  awayAu,
  awayDir,
  CRAFTS,
  SATELLITES,
  SMALLS,
  type CraftDef,
  type SatDef,
  type SmallDef,
} from '../data/objects';
import { NearSpace, type Sight } from '../lib/nearspace';
import { deepField, DeepSkyBox } from '../lib/deepfield';
import { noiseVolume } from '../lib/noisevolume';
import { type Panel } from '../lib/cockpit';
import { cabin } from '../lib/cabin';
import { INTERIORS } from '../data/interiors';
import { gentle } from '../lib/gentle';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const KM_PER_AU = 149597870.7;
const REAL_AU = 100; // scene units per AU at real scale
const SHOW_AU = 38; // same, at the enlarged scale (distances compressed)
const SHOW_POW = 0.6;
const realR = (km: number) => (km / KM_PER_AU) * REAL_AU;
const showR = (km: number) => Math.sqrt(km / 6371);

export interface Body {
  id: string;
  name: string;
  facts: Facts;
  color: string;
  km: number;
  planet?: PlanetDef;
  moon?: MoonDef;
  parent?: Body;
  sat?: SatDef;
  small?: SmallDef;
  craft?: CraftDef;
  mesh: THREE.Object3D;
  mat: THREE.ShaderMaterial;
  shell?: THREE.Mesh;
  rings?: THREE.Mesh;
  orbit?: THREE.Line;
  pos: THREE.Vector3; // scene units, Sun at the origin
  au: THREE.Vector3;
  r: number;
  clock: number;
  far: number;
  screen: THREE.Vector3;
}

const SURFACE_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vN,vP,vL;
void main(){ vUv=uv; vL=position; vN=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }`;

const SURFACE_FRAG = /* glsl */ `
varying vec2 vUv; varying vec3 vN,vP,vL;
uniform sampler2D tMap,tAux; uniform vec3 uSun,uTint,uAir; uniform float uRough,uAirK,uTime,uDetail,uSeed; uniform vec4 uRing; uniform sampler2D tDay; uniform float uDay,uFill;
${NOISE}
uniform float uCut; uniform vec3 uCR,uCF;
#if LOOK==4||LOOK==0
float bowls(vec3 p){ vec3 i=floor(p); float s=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 c=i+vec3(x,y,z); float h=hash12(c.xy+c.z*17.3+uSeed), k=hash12(c.yz+c.x*9.1+uSeed); float r=.18+.42*h*h, d=length(p-c-.5-.35*(vec3(h,k,fract(h*7.+k))-.5))/r; if(d<1.6) s+=r*(d<1.?(d*d-1.)*.5+.16*smoothstep(.6,1.,d):.16*exp(-(d-1.)*5.)); } return s; }
float relief(vec3 p){ return bowls(p*2.6)*.15+bowls(p*6.3+3.)*.07+bowls(p*14.+9.)*.034+fbm(p*5.+uSeed,5)*.03; }
float pits(vec3 p){ return bowls(p*13.+4.)*.034+bowls(p*31.+2.)*.015; }
#endif
void main(){
  if(uCut>0.){ vec3 Nc=normalize(vN); if(abs(atan(dot(Nc,uCR),dot(Nc,uCF)))<uCut) discard; }
  vec3 N=normalize(vN), V=normalize(-vP), S=normalize(uSun), P=normalize(vL); vec2 uv=vUv; vec3 col; float spec=0., cloud=0.;
#if LOOK==0
  col=texture2D(tMap,uv).rgb*uTint;
  // The maps run out of pixels close up; seeded relief takes over there.
  vec3 q=P*26.+uSeed; float n1=fbm(q,4), n2=uDetail>.01?fbm(P*150.+uSeed,4):0.;
  col*=1.+uDetail*(n1*.45+n2*.8);
  vec3 T=normalize(cross(vec3(0.,1.,0.),P)+vec3(1e-5,0.,0.)), B=cross(P,T); vec2 px=1.5/vec2(textureSize(tMap,0)); float cl=max(length(P.xz),.12);
  vec3 lum=vec3(.33); vec2 g=vec2(dot(texture2D(tMap,uv+vec2(px.x,0.)).rgb-texture2D(tMap,uv-vec2(px.x,0.)).rgb,lum)/(px.x*12.566*cl),dot(texture2D(tMap,uv+vec2(0.,px.y)).rgb-texture2D(tMap,uv-vec2(0.,px.y)).rgb,lum)/(px.y*6.283))*.014;
  if(uDetail>.01){ float e=.003; g+=uDetail*.085*vec2(fbm((P+T*e)*70.+uSeed,5)-fbm((P-T*e)*70.+uSeed,5),fbm((P+B*e)*70.+uSeed,5)-fbm((P-B*e)*70.+uSeed,5))/(2.*e)*.07; }
  // Small craters that the probes' pictures were too coarse to show
  if(uRough>.01&&uDetail>.01){ float e=.0016, h0=pits(P), ga=(pits(P+T*e)-h0)/e, gb=(pits(P+B*e)-h0)/e; g+=clamp(vec2(ga,gb),-1.2,1.2)*uRough*uDetail; col*=1.+clamp(h0*9.,-.22,.25)*uRough*uDetail; }
  col=mix(col,.62+(col-.62)*.35,step(.62,col));
  g=clamp(g,-.45,.45)*smoothstep(.12,.55,length(P.xz)); N=normalize(uNM*(P-T*g.x-B*g.y));
#elif LOOK==1
  col=pow(texture2D(tMap,uv).rgb,vec3(.92))*1.12; vec3 aux=texture2D(tAux,uv).rgb;
  float drift=uTime*.0006; cloud=smoothstep(.08,.95,texture2D(tAux,uv+vec2(drift,0.)).b);
  cloud=clamp(cloud+fbm(P*40.+uTime*.01,4)*.5*smoothstep(.02,.4,cloud),0.,1.);
  float sh=smoothstep(.1,.9,texture2D(tAux,uv+vec2(drift+.0025,.001)).b);
  col*=1.-.45*sh*(1.-cloud); spec=aux.g*(1.-cloud); col=mix(col,vec3(.96),cloud*.93);
  if(uDay>.002){ vec3 dy=texture2D(tDay,uv).rgb; float ok=uDay*smoothstep(.015,.05,max(dy.r,max(dy.g,dy.b))); dy=pow(dy,vec3(.95))*1.1; col=mix(col,dy,ok); cloud=mix(cloud,smoothstep(.35,.8,dot(dy,vec3(.33))),ok); spec*=1.-ok*cloud; }
#elif LOOK==2
  vec3 q=P; float w=fbm(vec3(q.x*2.,q.y*5.,q.z*2.)+uTime*.004,4); float b=fbm(vec3(q.x*1.6+w*1.4,q.y*7.-abs(q.y)*3.+w*2.,q.z*1.6-w),5);
  col=mix(vec3(.86,.66,.38),vec3(1.,.93,.76),smoothstep(-.35,.4,b));
#elif LOOK==3
  float lat=(uv.y-.5); vec3 q=vec3(P.x*7.,P.y*26.,P.z*7.)+uSeed; float f=fbm(q+uTime*.01,4);
  float jet=sin(lat*70.)*.004; uv.x+=jet*sin(uTime*.02)+f*.0035; uv.y+=f*.003+uDetail*fbm(P*vec3(60.,110.,60.)+uTime*.02,3)*.002;
  col=texture2D(tMap,uv).rgb*(1.+uDetail*.22*fbm(P*vec3(40.,120.,40.)+f*3.,4));
#else
  col=uTint*(1.+.4*fbm(P*4.+uSeed,5)+uDetail*.4*fbm(P*30.+uSeed,4));
  if(uRough>.01){ float e=.006, h0=relief(P); vec3 g=vec3(relief(P+vec3(e,0.,0.))-h0,relief(P+vec3(0.,e,0.))-h0,relief(P+vec3(0.,0.,e))-h0)/e; g-=P*dot(P,g); N=normalize(N-uNM*g*uRough); col*=1.+clamp(h0*3.,-.3,.35)*uRough; }
#endif
  float mu=dot(N,S), nv=max(dot(N,V),0.), soft=uAirK*.13;
  float day=smoothstep(-soft-.02,.12+soft,mu)*(.12+.88*clamp(mu,0.,1.));
  if(uRing.x>0.){ // shadow cast by Saturn's rings
    vec3 ln=normalize(uSunL); float t=-vL.y/ln.y; vec3 hit=vL+ln*t; float rr=length(hit.xz);
    if(t>0.) day*=1.-.75*texture2D(tAux,vec2(clamp((rr-uRing.x)/(uRing.y-uRing.x),0.,1.),.5)).a*step(uRing.x,rr)*step(rr,uRing.y);
  }
  vec3 lit=col*day*(LOOK==3?1.02:1.32);
#if LOOK==1
  vec3 H=normalize(S+V); lit+=vec3(1.,.86,.66)*pow(max(dot(normalize(vN),H),0.),420.)*spec*.14*day; lit+=vec3(1.,.8,.6)*pow(max(dot(normalize(vN),H),0.),24.)*spec*.07*day;
  float night=1.-smoothstep(-.16,.06,mu); lit+=vec3(1.,.72,.38)*pow(texture2D(tAux,vUv).r,1.6)*night*1.5*(1.-cloud*.8);
  lit+=col*vec3(1.,.42,.2)*exp(-pow((mu-.02)/.07,2.))*.12;
#endif
  float rim=pow(1.-nv,3.2); lit+=uAir*rim*uAirK*smoothstep(-.25,.5,mu)*.95;
  // A faint lamp beside the camera, so that a night side is dark but never a black hole in the picture
  lit+=col*uFill*pow(max(dot(N,V),0.),.7)*(1.-smoothstep(-.1,.25,mu));
  gl_FragColor=vec4(lit,1.);
}`;

/** How many small craters a mapped moon has. Io and Europa renew their skin and have next to none. */
const PITS: Record<string, number> = {
  ariel: 0.6,
  umbriel: 0.9,
  titania: 0.75,
  oberon: 0.9,
  miranda: 0.55,
  charon: 0.6,
  dione: 0.7,
  rhea: 0.85,
  tethys: 0.8,
  mimas: 0.9,
  iapetus: 0.75,
  enceladus: 0.15,
  callisto: 0.8,
  ganymede: 0.45,
  pluto: 0.12,
  mercury: 0.35,
  phobos: 0.4,
  deimos: 0.3,
};
const TRAIL = 1600;
/** Direction in which the Sun travels around the galaxy (galactic longitude 90°). */
const HEADING = new THREE.Vector3().setFromMatrixColumn(galacticFrame(), 2).negate();

const FINE = new Set(['earth', 'mars', 'moon', 'mercury', 'jupiter', 'saturn']);
export class Solar implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(42, 1, 0.01, 40000);
  exposure = 1;
  bloom = 0.5;
  sky = new Sky();
  root = new THREE.Group();
  bodies: Body[] = [];
  byId = new Map<string, Body>();
  focus!: Body;
  ms = Date.now();
  rate = 1.5 * 86400; // simulated seconds per second
  real = 0;
  realTarget = 0;
  dist = 900;
  distTarget = 900;
  onLeave: () => void = () => {};
  onPick: (b: Body) => void = () => {};
  /** 1 while showing the whole system moving through the galaxy. */
  motion = 0;
  motionGoal = 0;
  private gapK = 0;
  /** The planet whose path is lit up, `*` for all of them alike. */ marked = '';
  /** The Sun turns, or circles around the common centre of mass. */ sunTurns = false;
  wobble = false;
  private wob: { group: THREE.Group; line: THREE.Line } | null = null;
  /** Point on the focused body that the camera follows, in degrees. */
  site: { lat: number; lon: number } | null = null;
  private turn = 0; // ms of rotation still to run, to bring a site into daylight
  /** 0 = off; runs to 1 while falling towards the site. */
  diving = 0;
  private diveFrom = 0;
  private trails: { b: Body; line: THREE.Line }[] = [];
  private stream!: THREE.ShaderMaterial;
  /** Moves the subject left of centre, to leave room for text. Fraction of the width. */
  shiftTarget = 0;
  /** The same upwards, for a card below the world. */ liftTarget = 0;
  private lift = 0;
  fov = 42;
  private shift = 0;
  private yaw = 0.9;
  private pitch = 0.42;
  private yawV = 0;
  private pitchV = 0;
  private from: Body | null = null;
  private blend = 1;
  private fromDist = 0;
  private blendDur = 2;
  private center = new THREE.Vector3();
  /** The rocket, while someone is flying it. Position is in scene units, with the Sun at the origin. */
  pilot: {
    pos: THREE.Vector3;
    q: THREE.Quaternion;
    vel: number;
    throttle: number;
    boost: boolean;
    auto: Body | null;
    near: Body;
    cockpit: boolean;
    turn: THREE.Vector3;
    look: THREE.Vector2;
    aim: THREE.Vector2;
    reach: number;
    warp: number;
    /** Looking and moving around, apart from steering. */ free: boolean;
    peek: boolean;
    gaze: THREE.Vector2;
    lean: THREE.Vector3;
    leanGoal: THREE.Vector3;
    zoom: number;
    zoomGoal: number;
    drift: THREE.Vector3;
    surge: number;
  } | null = null;
  /** The rocket and all that is near it. */
  near3 = new NearSpace();
  near: Stage['near'] = null;
  onSight: (s: Sight) => void = () => {};
  private deepBox = new DeepSkyBox();
  private cruise = 0;
  private trip: { to: string; from: number; seen: number; stops: number[] } | null = null;
  private nextSight = 0;
  private glints!: THREE.Points;
  private flare!: THREE.Mesh;
  /** Distance left, and time left at this speed, for the pilot. In scene units and seconds. */
  left = 0;
  eta = 0;
  /** How strong the engine is, chosen by the pilot: 0 to 3. */
  gear = 1;
  /** Part of the trip that is done, 0 to 1. */
  get gone() {
    return this.trip && this.pilot?.auto ? clamp(1 - this.left / this.trip.from, 0, 1) : 0;
  }
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  onReach: (b: Body) => void = () => {};
  private pilotWas = new THREE.Vector3();
  private camQ = new THREE.Quaternion();
  private shipQ = new THREE.Quaternion();
  /** Puts the rocket beside a body, facing along the horizon. */
  board(b: Body) {
    this.setCut(false);
    this.motionGoal = 0;
    this.motion = 0;
    this.site = null;
    this.turn = 0;
    this.from = null;
    this.blend = 1;
    this.focus = b;
    this.realTarget = this.real = 1;
    this.rebuildOrbits();
    this.placeAll();
    const out = T1.copy(b.pos).negate();
    if (b.id === 'sun' || out.lengthSq() < 1e-9) out.set(1, 0.2, 0.6);
    out.normalize();
    const side = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), out).normalize(),
      at = out.clone().multiplyScalar(0.8).addScaledVector(side, 0.6).normalize();
    const pos = b.pos
        .clone()
        .addScaledVector(at, b.r * (b.id === 'sun' ? 4 : b.id === 'saturn' ? 2.7 : 1.75)),
      fwd = side.clone().multiplyScalar(-0.75).addScaledVector(at, -0.35).normalize(),
      m = new THREE.Matrix4().lookAt(new THREE.Vector3(), fwd, new THREE.Vector3(0, 1, 0));
    this.pilotWas.copy(b.pos);
    this.near3.clear();
    this.trip = null;
    this.nextSight = 0;
    this.cruise = 0;
    this.pilot = {
      pos,
      q: new THREE.Quaternion().setFromRotationMatrix(m),
      vel: 0,
      throttle: 0.12,
      boost: false,
      auto: null,
      near: b,
      cockpit: true,
      turn: new THREE.Vector3(),
      look: new THREE.Vector2(),
      aim: new THREE.Vector2(),
      reach: 0,
      warp: 0,
      free: false,
      peek: false,
      gaze: new THREE.Vector2(),
      lean: new THREE.Vector3(),
      leanGoal: new THREE.Vector3(),
      zoom: 1,
      zoomGoal: 1,
      drift: fwd.clone(),
      surge: 0,
    };
    this.camQ.copy(this.pilot.q);
    this.shipQ.copy(this.pilot.q);
  }
  /** Takes up a flight again where it was left. */
  resume(off: THREE.Vector3, q: THREE.Quaternion) {
    const p = this.pilot;
    if (!p) return;
    p.pos.copy(p.near.pos).add(off);
    p.q.copy(q);
    this.camQ.copy(q);
    this.shipQ.copy(q);
    p.drift.set(0, 0, -1).applyQuaternion(q);
    p.vel = 0;
  }
  /** Planets far away are points of light, never smaller than the eye can see. */
  private buildGlints() {
    const list = this.bodies.filter((b) => b.planet || (b.moon && !b.moon.small)),
      n = list.length,
      g = new THREE.BufferGeometry(),
      col = new Float32Array(n * 3),
      C = new THREE.Color();
    list.forEach((b, i) => {
      C.set(b.color)
        .lerp(new THREE.Color(1, 1, 1), 0.35)
        .toArray(col, i * 3);
    });
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(n), 1));
    g.userData.list = list;
    this.glints = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uPx: this.sky.uniforms.uPx },
        vertexShader: `attribute float k; attribute vec3 color; uniform float uPx; varying vec3 vC; void main(){ vC=color*k; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=k<=0.?0.:(5.+7.*min(k,1.6))*uPx; }`,
        fragmentShader: `varying vec3 vC; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; if(r>1.) discard; gl_FragColor=vec4(vC*(exp(-r*r*26.)*3.2+exp(-r*5.)*.30*(1.-r)),1.); }`,
      }),
    );
    this.glints.frustumCulled = false;
    this.glints.renderOrder = 3;
    this.glints.visible = false;
    this.scene.add(this.glints);
    // The Sun's glare, as an eye sees it
    this.flare = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uS: { value: new THREE.Vector3() }, uK: { value: 0 } },
        vertexShader: `uniform vec3 uS; varying vec2 vP; void main(){ vP=position.xy; vec4 c=viewMatrix*vec4(uS,0.); vec4 p=projectionMatrix*vec4(c.xyz/max(-c.z,1e-4),1.); if(c.z>-.02) p=vec4(9.,9.,9.,1.); float asp=projectionMatrix[1][1]/projectionMatrix[0][0]; gl_Position=vec4(p.xy/p.w+position.xy*vec2(1./asp,1.)*.9,0.,1.); }`,
        fragmentShader: `varying vec2 vP; uniform float uK; void main(){ float r=length(vP), a=atan(vP.y,vP.x); if(r>1.) discard; float ray=pow(abs(cos(a*3.+.35)),42.)+.45*pow(abs(cos(a*4.+1.2)),90.)+.25*pow(abs(sin(a*7.)),30.); float g=.0035/(r*r+.0022)+.030*exp(-r*5.)+ray*.017/(r+.05)*exp(-r*3.2); gl_FragColor=vec4(vec3(1.,.95,.86)*g*uK*(1.-r),1.); }`,
      }),
    );
    this.flare.frustumCulled = false;
    this.flare.renderOrder = 5;
    this.flare.visible = false;
    this.scene.add(this.flare);
  }
  /** Loads what a flight needs. */
  readyFlight(r: THREE.WebGLRenderer) {
    this.near3.prepare(noiseVolume(r), r);
    void deepField(r, r.capabilities.maxTextureSize >= 16384 ? 1536 : 1024).then((t) => {
      this.deepBox.material.uniforms.t.value = t;
    });
  }
  /** Rocket, rocks, glare and the bright sky around the pilot. */
  private around(dt: number, time: number) {
    const p = this.pilot,
      box = this.deepBox;
    this.glints.visible = this.flare.visible = !!p;
    box.visible = !!p && !!box.material.uniforms.t.value;
    this.sky.children[0].visible = !box.visible;
    this.sky.uniforms.uGain.value = p ? 2.1 : 1.15;
    if (!p) {
      this.near = null;
      return;
    }
    const cam = this.camera,
      a = this.glints.geometry.getAttribute('position') as THREE.BufferAttribute,
      k = this.glints.geometry.getAttribute('k') as THREE.BufferAttribute,
      list = this.glints.geometry.userData.list as Body[],
      half = (innerHeight * 0.5) / Math.tan((cam.fov * RAD) / 2);
    const hidden = (at: THREE.Vector3, by: Body) => {
      const c = T3.subVectors(by.pos, p.pos),
        w = T4.subVectors(at, p.pos),
        l = w.length(),
        t = c.dot(w) / l;
      return t > 0 && t < l && c.addScaledVector(w, -t / l).length() < by.r;
    };
    list.forEach((b, i) => {
      const v = T2.subVectors(b.pos, p.pos),
        d = v.length(),
        px = (b.r / d) * half;
      v.multiplyScalar((cam.near * 30) / d);
      a.setXYZ(i, v.x, v.y, v.z);
      const host = b.parent,
        back = b !== p.near && hidden(b.pos, p.near);
      k.setX(
        i,
        back || px > 3 || (host && host !== (p.near.parent ?? p.near))
          ? 0
          : (host ? 0.35 : clamp(0.55 + Math.log10((b.km * 400) / d) * 0.28, 0.4, 1.7)) *
              (1 - smoothstep(px, 1.2, 3)),
      );
    });
    a.needsUpdate = k.needsUpdate = true;
    const toSun = T2.copy(p.pos).negate(),
      ds = toSun.length();
    toSun.divideScalar(ds);
    let open = 1;
    for (const b of this.bodies) {
      if (!(b.planet || b === p.near) || b.id === 'sun') continue;
      const c = T3.subVectors(b.pos, p.pos),
        t = c.dot(toSun);
      if (t < 0 || t > ds) continue;
      const miss = c.addScaledVector(toSun, -t).length();
      open = Math.min(open, smoothstep(miss, b.r * 0.985, b.r * 1.012));
    }
    const au = ds / REAL_AU,
      f = (this.flare.material as THREE.ShaderMaterial).uniforms;
    f.uS.value.copy(toSun);
    f.uK.value +=
      (open * clamp(1.15 / Math.pow(Math.max(au, 0.2), 0.42), 0.16, 1.6) - f.uK.value) *
      (1 - Math.exp(-dt * 12));
    const looking = Math.max(0, T3.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(toSun)),
      lit = p.near.id !== 'sun' ? smoothstep(p.near.r * 7 - p.reach, 0, p.near.r * 6) : 0,
      u = box.material.uniforms;
    u.uK.value +=
      ((0.95 - 0.45 * open * looking ** 6) * (1 - 0.62 * lit) - u.uK.value) * (1 - Math.exp(-dt * 1.5));
    u.uSun.value.copy(toSun);
    u.uZ.value = 0.7 / (0.5 + au);
    const fwd = T3.set(0, 0, -1).applyQuaternion(p.q).clone(),
      dirP = T1.subVectors(p.near.pos, p.pos).normalize(),
      day = 0.5 - 0.5 * dirP.dot(toSun);
    this.near3.update(dt, time, {
      cam,
      q: p.q,
      turn: p.turn,
      outside: !p.cockpit,
      zoom: p.zoom,
      toSun: toSun.clone().multiplyScalar(1),
      fwd,
      throttle: p.throttle,
      boost: p.boost,
      warp: p.warp,
      speed: this.cruise,
      au,
      shine: SHINE.set(p.near.color),
      shineK: p.near.id === 'sun' ? 0 : lit * 1.3 * day,
      shineDir: dirP.clone(),
    });
    this.near = this.near3;
  }
  overlay: Stage['overlay'] = null;
  private cabin = cabin();
  /** The pilot's seat: windows, instruments and controls around the view. */
  private seat(dt: number, time: number) {
    const p = this.pilot;
    this.overlay = null;
    if (!p?.cockpit) return;
    const cam = this.camera,
      inv = p.q.clone().invert(),
      go = pace(p.vel / LIGHT),
      km = (p.reach / p.near.r) * p.near.km,
      blips: Panel['blips'] = [];
    for (const b of this.bodies) {
      if (!(
        b.planet ||
        b.id === 'sun' ||
        (b.moon && !b.moon.small && b.parent === (p.near.parent ?? p.near))
      ))
        continue;
      const v = b.pos.clone().sub(p.pos).applyQuaternion(inv),
        d = v.length(),
        k =
          (Math.min(0.94, Math.log10(1 + d * 200) / 5.8) / Math.max(Math.hypot(v.x, v.z), 1e-6)) *
          Math.min(1, Math.hypot(v.x, v.z) / Math.max(d, 1e-6) + 0.1);
      blips.push({
        x: v.x * k,
        y: v.z * k,
        c: b === p.auto ? '#f0a068' : b.color,
        r: b.id === 'sun' ? 13 : b.planet ? 7 : 4,
      });
    }
    const name = (b: Body) => (b.id === 'moon' || b.id === 'sun' ? `the ${b.name}` : b.name),
      light = p.pos.clone().negate().normalize().applyQuaternion(inv);
    this.cabin.update(
      dt,
      time,
      {
        sun: light,
        power: 4.4,
        ambient: 0.05 + 0.4 * smoothstep(p.near.r * 5 - p.reach, 0, p.near.r * 5),
        exposure: this.exposure,
        steer: new THREE.Vector2(p.turn.x, -p.turn.y),
        throttle: p.throttle,
        shake: (p.boost ? 0.8 : p.warp * 0.5 + p.throttle * 0.08) + Math.abs(p.surge) * 0.9,
        head: p.look,
        seat: p.lean,
        g: Math.max(0, p.throttle * (p.boost ? 2 : 0.6) - 0.05),
        aspect: cam.aspect,
      },
      {
        mode: 'space',
        speed: go.speed,
        unit: go.unit,
        alt: p.auto
          ? far(this.left)
          : km < 1e6
            ? `${Number(km.toPrecision(3)).toLocaleString('en')} km`
            : far(p.reach),
        altName: p.auto ? 'To go' : 'Distance',
        throttle: p.throttle,
        q: p.q,
        target: p.auto ? `Autopilot to ${name(p.auto)}` : 'You are flying',
        near: p.reach < p.near.r * 30 ? `Near ${name(p.near)}` : go.short || 'Between worlds',
        blips,
        note: p.boost ? 'Boost' : p.warp > 0.5 ? 'Cruising' : p.auto ? 'On course' : 'All systems good',
        g: Math.max(0, p.throttle * (p.boost ? 2 : 0.6) - 0.05),
      },
    );
    this.overlay = this.cabin;
  }
  /** Is this place in front of a window, or hidden by the cabin wall? */
  sees(at: THREE.Vector3) {
    const p = this.pilot;
    if (p) {
      const b = p.near,
        c = T3.subVectors(b.pos, p.pos),
        w = T4.subVectors(at, p.pos),
        l = w.length(),
        t = c.dot(w) / l;
      if (t > 0 && t < l - b.r * 1.5 && c.addScaledVector(w, -t / l).length() < b.r) return false;
    }
    return (
      !p?.cockpit ||
      this.cabin.open(T4.copy(at).sub(p.pos).normalize().applyQuaternion(Q1.copy(this.shipQ).invert()))
    );
  }
  /** Leaves the rocket and goes back to orbiting. */
  leave(b = this.pilot?.near ?? this.focus) {
    if (!this.pilot) return;
    this.pilot = null;
    this.near = null;
    this.near3.clear();
    this.realTarget = this.real = 0;
    this.rebuildOrbits();
    this.placeAll();
    this.focus = b;
    this.from = null;
    this.blend = 1;
    this.dist = this.viewDist(b) * 0.9;
    this.distTarget = this.viewDist(b);
  }
  private fly(dt: number, time: number) {
    const p = this.pilot!,
      k = this.keys,
      has = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0);
    // Which world is closest? The rocket moves along with it.
    let best = this.byId.get('sun')!,
      bd = 1e9;
    for (const b of this.bodies) {
      if (b.sat || b.craft || (b.moon && b.parent !== (p.near.parent ?? p.near))) continue;
      const far = p.pos.distanceTo(b.pos) - b.r;
      if (b.moon && far > b.r * 45) continue;
      const d = Math.max(far, 0) / (b.small ? 0.02 : b.moon ? 0.6 : 1);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    if (best !== p.near) {
      p.near = best;
      this.pilotWas.copy(best.pos);
    }
    const gap = p.pos.distanceTo(best.pos) - best.r;
    if (gap < best.r * 14) p.pos.add(T1.subVectors(best.pos, this.pilotWas));
    this.pilotWas.copy(best.pos);
    if (this.focus !== best) {
      this.focus = best;
      this.from = null;
      this.blend = 1;
    }
    // Steering
    const hands = p.free ? 0 : 1,
      pitch = hands * (has('ArrowUp') * -1 + has('ArrowDown')) + this.stick.y * 0.9 + p.aim.y,
      yaw = hands * (has('ArrowLeft', 'KeyA') - has('ArrowRight', 'KeyD')) - this.stick.x * 0.9 + p.aim.x,
      roll = hands * (has('KeyQ') - has('KeyE'));
    p.aim.multiplyScalar(Math.exp(-dt * 5));
    // Out of the harness: the head goes where the keys say, the ship flies on by itself.
    if (p.free) {
      const g = p.leanGoal,
        s = dt * 0.42,
        a = p.look.x,
        fx = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft'),
        fz = has('KeyS', 'ArrowDown') - has('KeyW', 'ArrowUp');
      if (p.cockpit) {
        g.x = clamp(g.x + (fx * Math.cos(a) + fz * Math.sin(a)) * s, -0.36, 0.36);
        g.z = clamp(g.z + (fz * Math.cos(a) - fx * Math.sin(a)) * s, -0.3, 0.42);
        g.y = clamp(g.y + (has('KeyE') - has('KeyQ')) * s, -0.24, 0.2);
      } else {
        p.gaze.x -= fx * dt * 0.9;
        p.zoomGoal = clamp(p.zoomGoal * Math.exp(fz * dt), 0.55, 9);
      }
    } else {
      p.leanGoal.set(0, 0, 0);
      p.zoomGoal = 1;
      if (!p.peek) {
        p.gaze.x -= Math.round(p.gaze.x / (2 * Math.PI)) * 2 * Math.PI;
        p.gaze.multiplyScalar(Math.exp(-dt * 5));
      }
    }
    p.gaze.y = clamp(p.gaze.y, -1.35, 1.35);
    if (p.cockpit) p.gaze.x = clamp(p.gaze.x, -2.9, 2.9);
    p.look.lerp(p.gaze, 1 - Math.exp(-dt * 11));
    p.lean.lerp(p.leanGoal, 1 - Math.exp(-dt * 7));
    p.zoom += (p.zoomGoal - p.zoom) * (1 - Math.exp(-dt * 5));
    if (pitch || yaw || roll) {
      if (Math.abs(pitch) + Math.abs(yaw) > 0.25) p.auto = null;
    }
    // Jets push the nose round: it starts gently, carries on for a moment, and banks into the turn.
    const e = 1 - Math.exp(-dt * 3.2),
      soft = 1 - Math.exp(-dt * (pitch || yaw ? 2.3 : 1.7));
    p.turn.x += (pitch * 1.0 - p.turn.x) * soft;
    p.turn.y += (yaw * 0.95 - p.turn.y) * soft;
    p.turn.z += (roll * 1.5 - p.turn.z) * soft;
    p.throttle = clamp(p.throttle + hands * (has('KeyW') - has('KeyS')) * dt * 0.55, 0, 1);
    if (has('KeyX')) {
      p.throttle = 0;
      p.auto = null;
    }
    p.boost = !!has('ShiftLeft', 'ShiftRight', 'Space') && p.throttle > 0;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(p.q);
    let want: number;
    if (p.auto) {
      const b = p.auto;
      let day = true;
      // The last part swings round to the lit side, so that nobody arrives in front of a black disc.
      if (b.id !== 'sun' && !b.sat && !b.craft) {
        const off = p.pos.clone().sub(b.pos),
          l = off.length(),
          sun = b.pos.clone().negate().normalize();
        if (l < b.r * 60) {
          const a = off.angleTo(sun) - 1.05;
          day = a < 0.08;
          if (a > 0) {
            const ax = off.clone().cross(sun);
            if (ax.lengthSq() < 1e-12 * l * l) ax.set(0, 1, 0);
            p.pos
              .copy(b.pos)
              .add(
                off.applyAxisAngle(
                  ax.normalize(),
                  Math.min(a, dt * Math.min(0.55, 0.12 + a) * (1 - smoothstep(l, b.r * 22, b.r * 60))),
                ),
              );
          }
        }
      }
      const to = T1.subVectors(b.pos, p.pos),
        d = to.length(),
        stop = b.r * (b.id === 'sun' ? 3 : b.id === 'saturn' ? 2.9 : 1.62) + (b.sat || b.craft ? b.r * 2 : 0);
      to.normalize();
      // Go around anything in the way.
      for (const o of this.bodies) {
        if (o === b || !(o.planet || o.id === 'sun' || (o.moon && !o.moon.small))) continue;
        const c = new THREE.Vector3().subVectors(o.pos, p.pos),
          t = c.dot(to),
          clear = o.r * (o.id === 'sun' ? 2.4 : 1.7);
        if (t > 0 && t < d) {
          const off = c.addScaledVector(to, -t);
          const l = off.length();
          if (l < clear)
            to.addScaledVector(off.normalize(), -((clear - l) / Math.max(t, o.r)) * 1.6).normalize();
        }
      }
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q),
        m = new THREE.Matrix4().lookAt(
          new THREE.Vector3(),
          to,
          up.lerp(new THREE.Vector3(0, 1, 0), 0.04).normalize(),
        );
      p.q.slerp(Q1.setFromRotationMatrix(m), 1 - Math.exp(-dt * 1.7));
      const aligned = Math.max(0, fwd.dot(to));
      // Out of the harbour slowly, a long cruise, and slowly in again. The farther the goal, the longer it takes.
      if (this.trip?.to !== b.id)
        this.trip = {
          to: b.id,
          from: d,
          seen: 0,
          stops: d > 8 ? (d > 700 ? [0.2, 0.5, 0.8] : d > 60 ? [0.3, 0.68] : [0.5]) : [],
        };
      const tr = this.trip,
        done = 1 - d / tr.from;
      this.left = d - stop;
      if (tr.seen < tr.stops.length && done > tr.stops[tr.seen]) {
        tr.seen++;
        this.near3.meet(p.pos.length() / REAL_AU, fwd);
      }
      const G = GEARS[this.gear],
        cruise = (tr.from / clamp(10 + 5.5 * Math.log10(tr.from / 0.25), 8, 36)) * G.trip;
      want =
        Math.min((d - stop) * 0.4 * G.near, gap * (p.near === b ? 0.4 : 1.15) * G.near + b.r * 0.02, cruise) *
        aligned ** 6 *
        lerp(0.0004, 1, this.near3.ease) *
        (p.boost ? 2.5 : 1);
      if (day && aligned > 0.97 && d - stop < b.r * 0.06 + 1e-7) {
        p.auto = null;
        p.vel = Math.min(p.vel, b.r * 0.04);
        p.throttle = 0;
        want = 0;
        this.onReach(b);
      } else p.throttle = clamp(0.35 + 0.65 * (want / cruise), 0, 1);
    } else {
      this.trip = null;
      const G = GEARS[this.gear],
        room = clamp(gap * G.free, p.near.r * 0.02, G.top);
      want = room * p.throttle ** 1.7 * (p.boost ? 2.6 : 1) * lerp(0.0004, 1, this.near3.ease);
      if (p.vel > 1 && gap > 2 && (this.nextSight += dt) > (p.pos.length() > 12 * REAL_AU ? 42 : 26)) {
        this.nextSight = 0;
        this.near3.meet(p.pos.length() / REAL_AU, fwd);
      }
    }
    {
      const was = p.vel;
      p.vel +=
        (want - p.vel) *
        (1 -
          Math.exp(-dt * (p.auto ? (want > p.vel ? 1.3 : 2.4) : p.boost ? 1.9 : want > p.vel ? 0.75 : 0.95)));
      const push = clamp(((p.vel - was) / Math.max(dt, 1e-3) / Math.max(p.vel, want, 1e-6)) * 0.9, -1, 1);
      p.surge += (push - p.surge) * (1 - Math.exp(-dt * 3.5));
    }
    p.q
      .multiply(
        Q1.setFromEuler(
          new THREE.Euler(p.turn.x * dt, p.turn.y * dt, p.turn.z * dt - p.turn.y * dt * 0.25, 'YXZ'),
        ),
      )
      .normalize();
    fwd.set(0, 0, -1).applyQuaternion(p.q);
    p.drift.lerp(fwd, 1 - Math.exp(-dt * (p.auto || gap < p.near.r * 0.4 ? 9 : 1.9))).normalize();
    p.pos.addScaledVector(p.drift, p.vel * dt); // it slides a little before it follows its nose
    for (const b of this.bodies) {
      if (!(b === p.near || b.planet || b.id === 'sun')) continue;
      const d = p.pos.distanceTo(b.pos),
        min = b.r * (b.id === 'sun' ? 1.5 : 1.03);
      if (d < min)
        p.pos
          .sub(b.pos)
          .multiplyScalar(min / d)
          .add(b.pos);
    }
    if (p.pos.length() > 14000) p.pos.setLength(14000);
    this.eta = p.vel > 0 ? this.left / p.vel : 0;
    p.warp += (smoothstep(p.vel, 0.4, 9) * this.near3.ease - p.warp) * e;
    this.cruise += (clamp(Math.log10(1 + (p.vel / LIGHT) * 30) / 3.2, 0, 1) - this.cruise) * e;
    // Chase camera lags a little behind, so that turns can be felt.
    this.center.copy(p.pos);
    this.dist = 1e-7;
    this.shipQ.slerp(p.q, 1 - Math.exp(-dt * (p.cockpit ? 14 : 3.4)));
    this.camQ.copy(this.shipQ);
    if (p.cockpit) {
      const s = p.boost ? 0.0011 : 0.00025 * p.throttle;
      this.camQ.multiply(
        Q1.setFromEuler(
          new THREE.Euler(
            Math.sin(time * 37) * s + p.surge * 0.012,
            Math.sin(time * 31) * s,
            p.turn.y * 0.1,
            'YXZ',
          ),
        ),
      );
    }
    this.camQ.multiply(Q1.setFromEuler(new THREE.Euler(p.look.y, p.look.x, 0, 'YXZ')));
    p.reach = gap;
  }
  /** 0..1, how far the focused body is cut open. */
  cut = 0;
  cutGoal = 0;
  private cutU = cutUniforms();
  private cutBasis = new THREE.Matrix4();
  private section = new THREE.Group();
  private sectionMat!: THREE.ShaderMaterial;
  private coreMat!: THREE.ShaderMaterial;
  private cutBody: Body | null = null;
  /** Show satellites around Earth. */
  showSats = false;
  /** Puts today’s orbits under the named satellites. */
  refresh(list: Orbit[]) {
    const by = new Map(list.map((o) => [o.id, o]));
    this.bodies
      .filter((b) => b.sat)
      .forEach((b, i) => {
        const o = by.get(b.sat!.norad);
        if (!o) return;
        const e = b.sat!.el,
          a = Math.cbrt(398600.44 / ((o.n * 2 * Math.PI) / 86400) ** 2);
        Object.assign(e, { a, e: o.e, i: o.i, node: o.node, peri: o.peri, M: o.M, ep: o.ep, days: 1 / o.n });
        const p = (this.satLines.children[i] as THREE.Line).geometry.getAttribute(
            'position',
          ) as THREE.BufferAttribute,
          v = new THREE.Vector3();
        for (let k = 0; k <= 160; k++) {
          const E = (k / 160) * 2 * Math.PI;
          turn(
            (a / 6371) * (Math.cos(E) - e.e),
            (a / 6371) * Math.sqrt(1 - e.e * e.e) * Math.sin(E),
            e.i,
            e.node,
            e.peri,
            v,
          );
          p.setXYZ(k, v.x, v.y, v.z);
        }
        p.needsUpdate = true;
      });
  }
  /** Belts, zones, streams and magnetic fields. */
  toys = new Toys();
  private toysIn = false;
  /** Throws a rock at the world in view, through a point of the screen. */
  throwAt(x: number, y: number) {
    const f = this.focus;
    if (!this.toysIn) {
      this.toysIn = true;
      this.root.add(this.toys.group);
    }
    const d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
      .unproject(this.camera)
      .sub(this.camera.position)
      .normalize();
    return this.toys.aim(f, this.center3, d);
  }
  toyBox() {
    if (!this.toysIn) {
      this.toysIn = true;
      this.root.add(this.toys.group);
    }
    return this.toys;
  }
  shapes = new Structures();
  tiltTo(p: number) {
    this.pitchGoal = p;
  }
  swarm = new Swarm();
  globe = new Globe();
  /** The view drifts slowly round by itself when nobody touches it. */
  drift = true;
  private rest = 0;
  private driftNow = 0;
  /** Shows the axis, the equator and the direction in which a world turns. */
  axis = new THREE.Group();
  axisOn = false;
  private axisK = 0;
  private axisMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uK: { value: 0 },
      uTime: { value: 0 },
      uDir: { value: 1 },
      uC: { value: new THREE.Color('#ffd9a8') },
    },
    vertexShader: `varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 vU; uniform float uK,uTime,uDir; uniform vec3 uC; void main(){ float a=fract(vU.x*6.*uDir-uTime*.35); float head=smoothstep(.0,.02,a)*(1.-smoothstep(.55,1.,a)); float w=abs(vU.y-.5)*2.; float arrow=step(w,1.-smoothstep(.42,.60,a))*step(a,.60)*step(.42,a); float line=step(w,.32)*step(a,.44); float v=max(line*smoothstep(0.,.44,a),arrow); gl_FragColor=vec4(uC*1.3,v*uK*.95+.10*uK*step(w,.2)*head*0.); }`,
  });
  private axisLine!: THREE.Mesh;
  private axisBand!: THREE.Mesh;
  private drawAxis(dt: number, time: number) {
    const f = this.focus,
      want =
        this.axisOn && (!!f.planet || (this.sunTurns && f.id === 'sun')) && !this.pilot && !this.diving
          ? 1
          : 0;
    this.axisK += (want - this.axisK) * (1 - Math.exp(-dt * 4));
    if (!this.axisLine) {
      if (!want) return;
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.25, 0.85), transparent: true });
      this.axisLine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 2.9, 10), m);
      this.axisBand = new THREE.Mesh(
        new THREE.CylinderGeometry(1.16, 1.16, 0.085, 160, 1, true),
        this.axisMat,
      );
      this.axis.add(this.axisLine, this.axisBand);
      this.root.add(this.axis);
    }
    this.axis.visible = this.axisK > 0.01;
    if (!this.axis.visible) return;
    this.axis.position.copy(f.pos);
    this.axis.scale.setScalar(f.r * (0.9 + 0.1 * this.axisK));
    this.axis.quaternion.copy(f.mesh.quaternion);
    this.axisBand.rotation.y = 0;
    const u = this.axisMat.uniforms;
    u.uK.value = this.axisK;
    u.uTime.value = time;
    u.uDir.value = f.planet && f.planet.w[1] < 0 ? -1 : 1;
    (this.axisLine.material as THREE.MeshBasicMaterial).opacity = this.axisK;
    this.axisBand.quaternion.setFromAxisAngle(T1.set(0, 1, 0), -this.spinAngle(f));
  }
  private spinAngle(b: Body) {
    return b.id === 'sun'
      ? this.sunAngle
      : b.planet
        ? ((((b.planet.w[0] + (b.planet.w[1] * (b.clock - Date.UTC(2000, 0, 1, 12))) / DAY) % 360) + 360) %
            360) *
          RAD
        : 0;
  }
  /** Turns the view to the lit side. */
  daySide() {
    const s = this.focus.pos,
      want = Math.atan2(-s.x, -s.z) + 0.85;
    this.yawGoal = this.yaw + Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
    this.pitchGoal = 0.3;
  }
  /** Turns the view so that a place on the world in focus faces us. */
  face(lat: number, lon: number) {
    const b = this.focus;
    b.mesh.updateMatrixWorld();
    const n = this.siteNormal(lat, lon, T1);
    this.yawGoal =
      this.yaw +
      Math.atan2(Math.sin(Math.atan2(n.x, n.z) - this.yaw), Math.cos(Math.atan2(n.x, n.z) - this.yaw));
    this.pitchGoal = clamp(Math.asin(clamp(n.y, -1, 1)), -1.45, 1.45);
  }
  private satLines!: THREE.Group;
  private satDots!: THREE.Points;
  private satDotMat!: THREE.ShaderMaterial;
  private tails: { b: Body; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  private guide!: THREE.Line;
  private sunLight = new THREE.DirectionalLight(0xfff4e6, 5.5);
  private softLight = new THREE.AmbientLight(0xa9b2c6, 1.8);
  private frames = new Map<string, THREE.Matrix4>();
  private gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  private models = new Map<string, Promise<THREE.Object3D>>();
  private beltMat!: THREE.ShaderMaterial;
  private sunMat!: THREE.ShaderMaterial;
  private corona!: THREE.Mesh;
  private coronaMat!: THREE.ShaderMaterial;
  private builtReal = -1;
  private loader = new THREE.TextureLoader();

  constructor(private maxAniso: number) {
    this.scene.add(this.sky, this.root);
    this.sky.uniforms.uGain.value = 1.15;
    this.buildSun();
    for (const p of PLANETS) this.buildPlanet(p);
    for (const m of MOONS) this.buildMoon(m);
    this.buildBelts();
    this.buildMotion();
    this.buildSmalls();
    this.buildSats();
    this.buildSection();
    this.buildGlints();
    this.sky.add(this.deepBox);
    this.scene.add(this.sunLight, this.sunLight.target, this.softLight);
    this.focus = this.byId.get('sun')!;
  }

  /** Camera position in the frame used by the body meshes. */
  get center3() {
    return this.center.clone().add(this.camera.position);
  }
  set px(v: number) {
    this.sky.uniforms.uPx.value = v;
    this.beltMat.uniforms.uPx.value = v;
    this.stream.uniforms.uPx.value = v;
    this.satDotMat.uniforms.uPx.value = v;
    this.swarm.mat.uniforms.uPx.value = v;
    this.globe.px = v;
  }
  /** Side view of the corkscrew. */
  showMotion(on: boolean) {
    this.motionGoal = on ? 1 : 0;
    if (on) {
      this.go(this.byId.get('sun')!, 2.4, lerp(330, 900, this.real));
      this.motionGoal = 1;
      this.yawGoal =
        this.yaw +
        Math.atan2(
          Math.sin(Math.atan2(HEADING.x, HEADING.z) + 1.9 - this.yaw),
          Math.cos(Math.atan2(HEADING.x, HEADING.z) + 1.9 - this.yaw),
        );
      this.pitchGoal = 0.3;
    }
  }

  private tex(name: string, srgb = true, ext = 'jpg') {
    const t = this.loader.load(`./textures/${name}.${ext}`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = this.maxAniso;
    return t;
  }

  /** Draw the world in view with a map of up to 8192 points across. */
  detailed = false;
  private fineFor: Body | null = null;
  private fineOld: THREE.Texture[] = [];
  private fineAt = 0;
  private fineBusy = false;
  private fineMaps(time: number) {
    const b = this.focus,
      near =
        this.detailed && FINE.has(b.id) && !!b.mat && this.dist < b.r * 14 && this.blend >= 1 && !this.pilot;
    if (this.fineFor && (this.fineFor !== b || !this.detailed)) {
      const u = (this.fineFor.mat as THREE.ShaderMaterial).uniforms,
        now = [u.tMap.value, u.tAux.value] as THREE.Texture[];
      u.tMap.value = this.fineOld[0];
      if (this.fineFor.id === 'earth') {
        u.tAux.value = this.fineOld[1];
        now[1].dispose();
      }
      now[0].dispose();
      this.fineFor = null;
    }
    if (!near) {
      this.fineAt = time + 0.8;
      return;
    }
    if (this.fineFor === b || this.fineBusy || time < this.fineAt) return;
    this.fineBusy = true;
    const get = (n: string, srgb: boolean) =>
      this.loader.loadAsync(`./textures/hd/${n}.webp`).then(async (t) => {
        await (t.image as HTMLImageElement).decode?.().catch(() => {});
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = this.maxAniso;
        if (this.focus === b) await gentle.send(t);
        return t;
      });
    void Promise.all([get(b.id, true), ...(b.id === 'earth' ? [get('earth_aux', false)] : [])]).then(
      (t) => {
        this.fineBusy = false;
        if (this.focus !== b || !this.detailed) {
          for (const q of t) q.dispose();
          return;
        }
        const u = (b.mat as THREE.ShaderMaterial).uniforms;
        this.fineOld = [u.tMap.value, u.tAux.value];
        u.tMap.value = t[0];
        if (t[1]) u.tAux.value = t[1];
        this.fineFor = b;
      },
      () => {
        this.fineBusy = false;
        this.fineAt = time + 1e6;
      },
    );
  }

  private add(b: Body) {
    this.bodies.push(b);
    this.byId.set(b.id, b);
    this.root.add(b.mesh);
  }

  private buildSun() {
    this.sunMat = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.tex('sun') }, uTime: { value: 0 }, uDim: { value: 1 }, ...this.cutU },
      vertexShader: SURFACE_VERT,
      fragmentShader: `varying vec2 vUv; varying vec3 vN,vP,vL; uniform sampler2D tMap; uniform float uTime,uCut,uDim; uniform vec3 uCR,uCF; ${NOISE}
        void main(){ if(uCut>0.){ vec3 Nc=normalize(vN); if(abs(atan(dot(Nc,uCR),dot(Nc,uCF)))<uCut) discard; } vec3 P=normalize(vL); float mu=max(dot(normalize(vN),normalize(-vP)),0.);
          float a=fbm(P*7.+vec3(0.,uTime*.02,0.),4), g=fbm(P*34.+a*3.+uTime*.05,4), e=1.-abs(gnoise(P*15.+a*2.-uTime*.03));
          vec3 m=texture2D(tMap,vUv).rgb; float l=.55+.9*dot(m,vec3(.3,.5,.2))+g*1.1+a*.8+pow(e,5.)*.3;
          vec3 c=mix(vec3(1.,.27,.05),vec3(1.,.72,.34),clamp(l,0.,1.2)); c*=l*mix(.42,1.,pow(mu,.6));
          gl_FragColor=vec4(max(c,0.)*3.1*uDim,1.); }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), this.sunMat);
    this.coronaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uK: { value: 1 }, uMin: { value: 0 } },
      vertexShader: `varying vec2 vP; uniform float uMin; void main(){ vP=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); float s=length(modelMatrix[0].xyz);
        gl_Position=projectionMatrix*(c+vec4(position.xy*s,0.,0.)); }`,
      fragmentShader: `varying vec2 vP; uniform float uTime,uK; ${NOISE} void main(){ float r=length(vP)*8.; if(r>8.) discard; vec2 d=vP/max(length(vP),1e-4);
          float ray=.7+.75*fbm(vec3(d*2.6,uTime*.03+r*.05),4)+.3*gnoise(vec3(d*9.,uTime*.05));
          float g=exp(-(r-1.)*2.3)*1.3+exp(-(r-1.)*.62)*.26*ray+.03/(r*r*.12+.12); g*=1.-smoothstep(3.5,8.,r); if(r<1.) g=.3;
          gl_FragColor=vec4(mix(vec3(1.,.42,.12),vec3(1.,.82,.55),exp(-(r-1.)*1.2))*max(g,0.)*uK,1.); }`,
    });
    this.corona = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.coronaMat);
    this.corona.renderOrder = 4;
    this.corona.frustumCulled = false;
    this.root.add(this.corona);
    this.add({
      id: 'sun',
      name: 'Sun',
      facts: SUN_FACTS,
      color: '#ffcf8a',
      km: 695700,
      mesh,
      mat: this.sunMat,
      pos: new THREE.Vector3(),
      au: new THREE.Vector3(),
      r: 5,
      clock: this.ms,
      far: 0,
      screen: new THREE.Vector3(),
    });
  }

  private surface(
    look: number,
    o: { tex?: string; aux?: THREE.Texture; tint?: number[]; air?: number[]; seed: number; rough?: number },
  ) {
    return new THREE.ShaderMaterial({
      defines: { LOOK: look },
      uniforms: {
        tMap: { value: o.tex ? this.tex(o.tex) : null },
        tAux: { value: o.aux ?? null },
        uFill: { value: 0 },
        uSun: { value: new THREE.Vector3(1, 0, 0) },
        uSunL: { value: new THREE.Vector3(1, 0, 0) },
        uTint: { value: new THREE.Vector3(...(o.tint ?? [1, 1, 1])) },
        uAir: { value: new THREE.Vector3(...(o.air ?? [0, 0, 0])) },
        uAirK: { value: o.air?.[3] ?? 0 },
        uTime: { value: 0 },
        uDetail: { value: 0 },
        uSeed: { value: o.seed },
        uRing: { value: new THREE.Vector4() },
        tDay: { value: null },
        uDay: { value: 0 },
        uNM: { value: new THREE.Matrix3() },
        ...cutUniforms(),
        uRough: { value: o.rough ?? PITS[o.tex ?? ''] ?? 0 },
      },
      vertexShader: SURFACE_VERT,
      fragmentShader: SURFACE_FRAG.replace(
        'uniform vec4 uRing;',
        'uniform vec4 uRing; uniform vec3 uSunL; uniform mat3 uNM;',
      ),
    });
  }

  private buildPlanet(p: PlanetDef) {
    const look = { rock: 0, earth: 1, venus: 2, gas: 3, ice: 3 }[p.look];
    const aux =
      p.id === 'earth'
        ? this.tex('earth_aux', false)
        : p.id === 'saturn'
          ? this.tex('saturn_ring', true, 'png')
          : undefined;
    const mat = this.surface(look, { tex: p.tex, aux, air: p.air, seed: p.km % 97 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 80), mat);
    const b: Body = {
      id: p.id,
      name: p.name,
      facts: p.facts,
      color: p.color,
      km: p.km,
      planet: p,
      mesh,
      mat,
      pos: new THREE.Vector3(),
      au: new THREE.Vector3(),
      r: 1,
      clock: this.ms,
      far: 0,
      screen: new THREE.Vector3(),
    };
    if (p.air) {
      const thick = { rock: 0.03, earth: 0.019, venus: 0.026, gas: 0.018, ice: 0.024 }[p.look];
      b.shell = new THREE.Mesh(
        new THREE.SphereGeometry(1.2, 64, 48),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uSun: mat.uniforms.uSun,
            uC: { value: new THREE.Vector3() },
            uR: { value: 1 },
            uH: { value: thick },
            uAir: { value: new THREE.Vector4(...p.air) },
          },
          vertexShader: `varying vec3 vP; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }`,
          fragmentShader: `varying vec3 vP; uniform vec3 uSun,uC; uniform float uR,uH; uniform vec4 uAir;
          void main(){ vec3 d=normalize(vP); vec3 q=d*dot(uC,d)-uC; float b=length(q)/uR; float h=max(b-1.,0.);
            float mu=dot(q/max(length(q),1e-5),normalize(uSun)); float day=smoothstep(-.35,.45,mu);
            float back=pow(max(dot(d,normalize(uSun)),0.),12.);
            vec3 c=mix(uAir.rgb,vec3(1.,.5,.25),(1.-smoothstep(-.1,.35,mu))*.55);
            gl_FragColor=vec4(c*exp(-h/uH)*(day+back*1.5)*uAir.a*1.15*(1.-smoothstep(.12,.19,h)),1.); }`,
        }),
      );
      b.shell.renderOrder = 3;
      mesh.add(b.shell);
    }
    if (p.id === 'saturn') {
      const inner = 1.24,
        outer = 2.27;
      mat.uniforms.uRing.value.set(inner, outer, 0, 0);
      const g = new THREE.RingGeometry(inner, outer, 256, 1);
      g.rotateX(-Math.PI / 2);
      b.rings = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          transparent: true,
          depthWrite: false,
          uniforms: {
            tRing: { value: aux },
            uSunL: mat.uniforms.uSunL,
            uCamL: { value: new THREE.Vector3() },
            uIO: { value: new THREE.Vector2(inner, outer) },
          },
          vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec3 vL; uniform sampler2D tRing; uniform vec3 uSunL,uCamL; uniform vec2 uIO; ${NOISE}
          void main(){ float r=length(vL.xz), u=(r-uIO.x)/(uIO.y-uIO.x); vec4 t=texture2D(tRing,vec2(u,.5));
            float fine=.86+.28*hash11(floor(r*900.))*smoothstep(0.,1.,1.-fwidth(r)*300.);
            vec3 L=normalize(uSunL); float b=dot(vL,L); float d=length(vL-L*b); float sh=b<0.?smoothstep(.985,1.02,d):1.;
            float same=step(0.,uSunL.y*uCamL.y); float lit=mix(.32*(1.-t.a*.6),1.,same);
            vec3 c=mix(vec3(dot(t.rgb,vec3(.33))),t.rgb,.8)*vec3(1.05,.98,.88);
            gl_FragColor=vec4(c*fine*(sh*lit*1.5+.015),t.a*.95); }`,
        }),
      );
      b.rings.renderOrder = 2;
      mesh.add(b.rings);
    }
    const seg = 512,
      g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((seg + 1) * 3), 3));
    g.setAttribute(
      'u',
      new THREE.BufferAttribute(
        new Float32Array(seg + 1).map((_, i) => i / seg),
        1,
      ),
    );
    b.orbit = new THREE.Line(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uC: { value: new THREE.Color(p.color) }, uK: { value: 0.4 }, uHead: { value: 0 } },
        vertexShader: `attribute float u; varying float vU; void main(){ vU=u; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying float vU; uniform vec3 uC; uniform float uK,uHead; void main(){ float a=fract(uHead-vU); gl_FragColor=vec4(uC*uK*(.16+.84*pow(1.-a,2.2)),1.); }`,
      }),
    );
    b.orbit.frustumCulled = false;
    this.root.add(b.orbit);
    this.add(b);
  }

  private buildMoon(m: MoonDef) {
    const parent = this.byId.get(m.parent)!;
    const titan = m.id === 'titan';
    const mat = this.surface(m.tex ? 0 : 4, {
      tex: m.tex,
      tint: m.tint,
      seed: (m.km * 7.3 + m.name.length) % 89,
      air: titan ? [1, 0.66, 0.3, 0.8] : undefined,
      rough: titan ? 0 : m.id === 'triton' ? 0.07 : 0.42,
    });
    const g = m.small
      ? lump(m.km)
      : m.km < 20
        ? new THREE.SphereGeometry(1, 48, 32).scale(1.2, 0.86, 0.96)
        : new THREE.SphereGeometry(1, 64, 40);
    const b: Body = {
      id: m.id,
      name: m.name,
      facts: m.facts,
      color: '#cfc8bd',
      km: m.km,
      moon: m,
      parent,
      mesh: new THREE.Mesh(g, mat),
      mat,
      pos: new THREE.Vector3(),
      au: new THREE.Vector3(),
      r: 0.1,
      clock: this.ms,
      far: 0,
      screen: new THREE.Vector3(),
    };
    this.add(b);
  }

  private blank(
    o: Partial<Body> & Pick<Body, 'id' | 'name' | 'facts' | 'km' | 'mesh' | 'mat' | 'color'>,
  ): Body {
    return {
      pos: new THREE.Vector3(),
      au: new THREE.Vector3(),
      r: 0.1,
      clock: this.ms,
      far: 0,
      screen: new THREE.Vector3(),
      ...o,
    };
  }

  /** Dwarf planets, asteroids and comets, on their real orbits. */
  private buildSmalls() {
    for (const d of SMALLS) {
      const craft = d.kind === 'Spacecraft',
        mat = this.surface(4, {
          rough: ['Eris', 'Makemake', 'Haumea'].includes(d.name) ? 0.16 : 0.42,
          tint: d.tint,
          seed: (d.km * 3.7 + d.name.length * 5) % 89,
        });
      const g = d.kind.startsWith('Dwarf') ? new THREE.SphereGeometry(1, 64, 40) : lump(d.km);
      if (d.id === 'haumea') g.scale(1.45, 0.72, 1.05);
      const b = this.blank({
        id: d.id,
        name: d.name,
        facts: d.facts,
        km: d.km,
        color: d.kind.startsWith('Dwarf') ? '#d8c3a5' : d.kind.includes('omet') ? '#9fd6e8' : '#b7aa98',
        mesh: craft ? probe() : new THREE.Mesh(g, mat),
        mat,
        small: d,
      });
      this.add(b);
      if (d.kind.includes('omet')) {
        const tm = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uAway: { value: new THREE.Vector3(1, 0, 0) },
            uLen: { value: 1 },
            uK: { value: 0 },
            uTime: { value: 0 },
            uHead: { value: 0.1 },
          },
          vertexShader: `uniform vec3 uAway; uniform float uLen,uHead; varying vec2 vP; void main(){ vec3 a=normalize(mat3(viewMatrix)*uAway); vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); vec3 s=normalize(cross(a,normalize(c.xyz))+vec3(1e-5)); float x=position.x*.5+.5; vP=vec2(x,position.y);
            vec3 p=c.xyz+a*(x*uLen-uHead*1.6*(1.-x))+s*position.y*(uHead*2.2+uLen*.16*x); gl_Position=projectionMatrix*vec4(p,1.); }`,
          fragmentShader: `varying vec2 vP; uniform float uK,uTime,uLen,uHead; ${NOISE} void main(){ float x=vP.x, w=abs(vP.y); float X=x*uLen-uHead*1.6*(1.-x), Y=vP.y*(uHead*2.2+uLen*.16*x), r=length(vec2(X,Y))/uHead;
            float n=.75+.5*fbm(vec3(x*7.-uTime*.35,vP.y*3.,uTime*.05),4), dust=exp(-w*w*3.2)*pow(1.-x,1.7)*n*smoothstep(-.02,.05,x), ion=exp(-pow((vP.y+.25)*7.,2.))*pow(1.-x,1.1)*(.7+.6*gnoise(vec3(x*20.-uTime*1.4,vP.y*4.,1.)))*smoothstep(0.,.05,x);
            vec3 c=vec3(1.,.9,.74)*dust*.5+vec3(.35,.62,1.)*ion*.55+vec3(.5,1.,.8)*exp(-r*r*.9)*1.1+vec3(1.)*exp(-r*5.)*2.; gl_FragColor=vec4(max(c,0.)*uK*(1.-smoothstep(.85,1.,w)),1.); }`,
        });
        const t = new THREE.Mesh(new THREE.PlaneGeometry(2, 2, 24, 1), tm);
        t.frustumCulled = false;
        t.renderOrder = 5;
        this.root.add(t);
        this.tails.push({ b, mesh: t, mat: tm });
      }
    }
    for (const c of CRAFTS) {
      const mat = this.surface(4, { seed: 1 });
      this.add(
        this.blank({
          id: c.id,
          name: c.name,
          facts: c.facts,
          km: 0.01,
          color: '#cfe3ff',
          mesh: probe(),
          mat,
          craft: c,
          parent: c.host === 'sun' ? undefined : this.byId.get(c.host),
        }),
      );
    }
    // One reusable orbit line, for whatever small thing is in focus.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(721 * 3), 3));
    this.guide = new THREE.Line(
      g,
      new THREE.LineBasicMaterial({
        color: 0x9fd6e8,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.guide.frustumCulled = false;
    this.guide.visible = false;
    this.root.add(this.guide);
  }

  private buildSats() {
    const earth = this.byId.get('earth')!;
    this.satLines = new THREE.Group();
    this.root.add(this.satLines);
    const pos = new Float32Array(SATELLITES.length * 3),
      col = new Float32Array(SATELLITES.length * 3),
      c = new THREE.Color(),
      v = new THREE.Vector3();
    const tone: Record<string, string> = {
      'Space station': '#ffd27a',
      Telescope: '#c9a8ff',
      Navigation: '#7ee0a8',
      Weather: '#7cc4ff',
      'Earth watch': '#8fe0e0',
      Communications: '#ffa27d',
      Science: '#f2f2f2',
      'Space debris': '#ff7272',
    };
    SATELLITES.forEach((d, i) => {
      const colour = tone[d.cat] ?? '#ffffff';
      c.set(colour).toArray(col, i * 3);
      const el = d.el,
        pts: number[] = [];
      for (let k = 0; k <= 160; k++) {
        const E = (k / 160) * 2 * Math.PI;
        turn(
          (el.a / 6371) * (Math.cos(E) - el.e),
          (el.a / 6371) * Math.sqrt(1 - el.e * el.e) * Math.sin(E),
          el.i,
          el.node,
          el.peri,
          v,
        );
        pts.push(v.x, v.y, v.z);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      this.satLines.add(
        new THREE.Line(
          g,
          new THREE.LineBasicMaterial({
            color: colour,
            transparent: true,
            opacity: 0.2,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
        ),
      );
      this.add(
        this.blank({
          id: d.id,
          name: d.name,
          facts: d.facts,
          km: 0.02,
          color: colour,
          mesh: probe(),
          mat: this.surface(4, { seed: 1 }),
          sat: d,
          parent: earth,
        }),
      );
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.satDotMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: 1 }, uK: { value: 0 } },
      vertexShader: `attribute vec3 color; uniform float uPx; varying vec3 vC; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=7.*uPx; }`,
      fragmentShader: `varying vec3 vC; uniform float uK; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4((vC*exp(-r*r*4.)*1.6+vec3(1.)*exp(-r*r*18.)*2.)*uK*step(r,1.),1.); }`,
    });
    this.satDots = new THREE.Points(g, this.satDotMat);
    this.satDots.frustumCulled = false;
    this.root.add(this.satDots, this.swarm.points);
    earth.mesh.add(this.globe.group);
  }

  /** Two flat faces and a glowing core, shown when a body is cut open. */
  private buildSection() {
    const half = new THREE.CircleGeometry(1, 96, -Math.PI / 2, Math.PI);
    this.sectionMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uR: { value: new Float32Array(5) },
        uC: { value: [0, 1, 2, 3, 4].map(() => new THREE.Color()) },
        uN: { value: 3 },
        uTime: { value: 0 },
        uStar: { value: 0 },
      },
      vertexShader: `varying vec2 vQ; void main(){ vQ=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vQ; uniform float uR[5]; uniform vec3 uC[5]; uniform int uN; uniform float uTime,uStar; ${NOISE}
        void main(){ float r=length(vQ), a=atan(vQ.y,vQ.x); int k=0; for(int i=0;i<5;i++) if(i<uN&&r<=uR[i]) k=i; vec3 c=uC[k]; float lo=k+1<uN?uR[k+1]:0., hi=uR[k], t=(hi-r)/max(hi-lo,1e-3);
          float f=float(k), flow=fbm(vec3(vQ*(5.+f*2.)+vec2(uTime*.02,-uTime*.015)*(f+1.),f*3.+uTime*.03),5), cell=fbm(vec3(a*6.,r*9.-uTime*.08,f),4);
          c*=1.+flow*.75+cell*.35; c*=mix(1.12,.78,t); float w=fwidth(r)*1.6, edge=0.; for(int i=0;i<5;i++) if(i<uN) edge=max(edge,1.-smoothstep(0.,w+.003,abs(r-uR[i]))); c=mix(c,c*.35,edge*.8);
          float heat=1.-r; c*=mix(.72+heat*.55,.55+heat*.75,uStar); gl_FragColor=vec4(max(c,0.),1.); }`,
    });
    for (let i = 0; i < 2; i++) {
      const m = new THREE.Mesh(half, this.sectionMat);
      m.frustumCulled = false;
      this.section.add(m);
    }
    this.coreMat = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color() }, uTime: { value: 0 }, uStar: { value: 0 } },
      vertexShader: SURFACE_VERT,
      fragmentShader: `varying vec2 vUv; varying vec3 vN,vP,vL; uniform vec3 uC; uniform float uTime,uStar; ${NOISE} void main(){ float mu=max(dot(normalize(vN),normalize(-vP)),0.), n=fbm(normalize(vL)*4.+uTime*.05,5); gl_FragColor=vec4(uC*(.75+.6*mu+n*.7)*mix(1.,1.5,uStar),1.); }`,
    });
    this.section.add(new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), this.coreMat));
    this.section.visible = false;
    this.root.add(this.section);
  }
  canCut(b = this.focus) {
    return !!INTERIORS[b.id];
  }
  /** Opens or closes the focused body, with the cut facing the camera. */
  setCut(on: boolean) {
    this.cutGoal = on && this.canCut() ? 1 : 0;
    if (!this.cutGoal) return;
    const f = new THREE.Vector3(Math.sin(this.yaw + 0.5), 0, Math.cos(this.yaw + 0.5)),
      u = new THREE.Vector3(0, 1, 0),
      r = new THREE.Vector3().crossVectors(u, f);
    this.cutBasis.makeBasis(r, u, f);
    this.cutBody = this.focus;
    this.site = null;
    const L = INTERIORS[this.focus.id].layers,
      un = this.sectionMat.uniforms,
      top = L[0][1];
    L.forEach(([, km, c], i) => {
      (un.uR.value as Float32Array)[i] = km / top;
      un.uC.value[i].set(c);
    });
    un.uN.value = L.length;
    un.uStar.value = this.coreMat.uniforms.uStar.value = this.focus.id === 'sun' ? 1 : 0;
    this.coreMat.uniforms.uC.value.set(L[L.length - 1][2]);
    this.section.children[2].scale.setScalar((L[L.length - 1][1] / top) * 0.999);
    this.pitchGoal = 0.16;
  }
  /** Points on the right-hand face, one in the middle of each layer, for labels. */
  cutLabels(): { name: string; at: THREE.Vector3 }[] {
    const b = this.cutBody;
    if (!b || this.cut < 0.6) return [];
    const L = INTERIORS[b.id].layers,
      top = L[0][1],
      az = CUT_ANGLE * this.cut;
    return L.map(([name, km], i) => {
      const lo = (L[i + 1]?.[1] ?? 0) / top,
        hi = km / top,
        r = lo + (hi - lo) * 0.55,
        want = 0.72 - i * (1.1 / Math.max(1, L.length - 1)),
        th = Math.asin(clamp(want / Math.max(r, 0.05), -0.96, 0.96));
      return {
        name,
        at: new THREE.Vector3(
          Math.sin(az) * Math.cos(th) * r,
          Math.sin(th) * r,
          Math.cos(az) * Math.cos(th) * r,
        )
          .applyMatrix4(this.cutBasis)
          .multiplyScalar(b.r)
          .add(b.pos)
          .sub(this.center),
      };
    });
  }

  /** Loads the NASA model of a spacecraft when it is first looked at. */
  private dress(b: Body) {
    const f = b.sat?.model ?? b.craft?.model;
    if (b.sat && !f && !b.mesh.userData.done) {
      b.mesh.userData.done = true;
      b.mesh.clear();
      b.mesh.add(craftShape(b.sat));
      return;
    }
    if (!f || b.mesh.userData.done) return;
    b.mesh.userData.done = true;
    let p = this.models.get(f);
    if (!p) {
      p = this.gltf.loadAsync(`./models/${f}.glb`).then(({ scene }) => {
        const box = new THREE.Box3().setFromObject(scene),
          c = box.getCenter(new THREE.Vector3()),
          s = box.getSize(new THREE.Vector3()),
          g = new THREE.Group();
        scene.position.sub(c);
        g.add(scene);
        g.scale.setScalar(2 / Math.max(s.x, s.y, s.z));
        g.traverse((o) => {
          if (o instanceof THREE.Mesh) {
            const m = o.material as THREE.MeshPhysicalMaterial;
            if (m.transmission) {
              m.transmission = 0;
              m.transparent = true;
              m.opacity = 0.5;
            }
            m.metalness = Math.min(m.metalness ?? 0, 0.35);
          }
        });
        return g;
      });
      this.models.set(f, p);
    }
    void p
      .then((g) => {
        b.mesh.clear();
        b.mesh.add(g.clone());
      })
      .catch(() => {});
  }

  /** Jumps to just before a comet or asteroid is next closest to the Sun. */
  toPerihelion(b: Body) {
    const e = b.small!.el,
      now = daysSinceJ2000(this.ms),
      P = e.years * 365.25636;
    let t = e.tp;
    if (Number.isFinite(P)) while (t < now) t += P;
    this.ms = Date.UTC(2000, 0, 1, 12) + (t - Math.min(70, e.q * 60 + 25)) * DAY;
    return new Date(Date.UTC(2000, 0, 1, 12) + t * DAY);
  }

  private frameOf(p: Body) {
    let m = this.frames.get(p.id);
    if (!m) this.frames.set(p.id, (m = equatorFrame(p.planet!.pole, new THREE.Matrix4())));
    return m;
  }

  private buildBelts() {
    const N = 15000,
      a = new Float32Array(N * 4),
      b = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      const main = i < 10500,
        u = Math.random();
      let au = main ? 2.1 + 1.2 * (u + (Math.random() - 0.5) * 0.3) : 39 + 9 * Math.pow(u, 1.2);
      // Kirkwood gaps, swept clear by Jupiter's gravity.
      if (main) for (const gap of [2.5, 2.82, 2.95]) if (Math.abs(au - gap) < 0.025) au += 0.05;
      const e = Math.random() * (main ? 0.17 : 0.2);
      a.set([au, e, Math.random() * 6.2832, Math.random() * 6.2832], i * 4);
      b.set(
        [
          Math.abs(Math.random() + Math.random() - 1) * (main ? 0.3 : 0.35),
          Math.random() * 6.2832,
          Math.pow(Math.random(), 5),
          main ? 0 : 1,
        ],
        i * 4,
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    g.setAttribute('a', new THREE.BufferAttribute(a, 4));
    g.setAttribute('b', new THREE.BufferAttribute(b, 4));
    this.beltMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uDays: { value: 0 }, uReal: { value: 0 }, uPx: { value: 1 }, uFade: { value: 1 } },
      vertexShader: `attribute vec4 a,b; uniform float uDays,uReal,uPx; varying vec3 vC;
        void main(){ float M=a.z+6.28318*uDays/(365.25*pow(a.x,1.5)), v=M+2.*a.y*sin(M), r=a.x*(1.-a.y*a.y)/(1.+a.y*cos(v)), th=v+a.w;
          float R=mix(${SHOW_AU.toFixed(1)}*pow(r,${SHOW_POW}),${REAL_AU.toFixed(1)}*r,uReal); vec3 p=vec3(cos(th),sin(th-b.y)*sin(b.x),-sin(th))*R; p.y*=.55;
          vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; float s=(60.+240.*b.z)*mix(1.,2.4,uReal)/-q.z; gl_PointSize=clamp(s,1.,4.)*uPx;
          vC=mix(vec3(.72,.6,.48),vec3(.5,.62,.78),b.w)*clamp(s,.05,1.)*(.35+b.z); }`,
      fragmentShader: `varying vec3 vC; uniform float uFade; void main(){ float q=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(1.-smoothstep(.4,1.,q))*uFade,1.); }`,
    });
    const pts = new THREE.Points(g, this.beltMat);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  private buildMotion() {
    const g0 = new THREE.BufferGeometry();
    g0.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array(TRAIL * 3).map((_, i) => (i % 3 ? 0 : Math.floor(i / 3) / (TRAIL - 1))),
        3,
      ),
    );
    for (const b of this.bodies.filter((x) => !x.parent)) {
      // Kepler's equation is solved in the shader, once per point of the trail.
      const e = b.planet?.el ?? [0, 0, 0, 0, 0, 0],
        P = new THREE.Vector3(1, 0, 0),
        Q = new THREE.Vector3(0, 0, -1);
      if (b.planet) {
        fromElements(e[0], e[1], e[2], e[4], e[5], 0, P);
        P.normalize();
        fromElements(e[0], e[1], e[2], e[4], e[5], Math.PI / 2 - e[1], Q);
        Q.addScaledVector(P, e[0] * e[1]).normalize();
      }
      const line = new THREE.Line(
        g0,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uC: { value: new THREE.Color(b.color) },
            uK: { value: 0 },
            uA: { value: e[0] },
            uE: { value: e[1] },
            uM: { value: 0 },
            uN: { value: b.planet ? (b.planet.rate[3] / 100) * RAD : 0 },
            uP: { value: P },
            uQ: { value: Q },
            uReal: { value: 0 },
            uSpan: { value: 5 },
            uV: { value: HEADING.clone() },
          },
          vertexShader: `uniform float uA,uE,uM,uN,uReal,uSpan; uniform vec3 uP,uQ,uV; varying float vU; void main(){ vU=position.x; float yr=vU*uSpan, M=mod(uM-uN*yr,6.2831853), E=M+uE*sin(M); for(int i=0;i<5;i++) E-=(E-uE*sin(E)-M)/(1.-uE*cos(E));
          vec3 p=vec3(0.); if(uA>0.){ p=uA*((cos(E)-uE)*uP+sqrt(1.-uE*uE)*sin(E)*uQ); float d=length(p); p*=mix(${SHOW_AU.toFixed(1)}*pow(d,${SHOW_POW}),${REAL_AU.toFixed(1)}*d,uReal)/d; }
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p-uV*yr,1.); }`,
          fragmentShader: `varying float vU; uniform vec3 uC; uniform float uK; void main(){ gl_FragColor=vec4(uC*uK*pow(1.-vU,1.3)*1.7,1.); }`,
        }),
      );
      line.frustumCulled = false;
      line.visible = false;
      this.root.add(line);
      this.trails.push({ b, line });
    }
    const n = 2600,
      g = new THREE.BufferGeometry();
    g.setAttribute(
      'position',
      new THREE.BufferAttribute(
        new Float32Array(n * 3).map(() => Math.random()),
        3,
      ),
    );
    this.stream = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uShift: { value: new THREE.Vector3() },
        uDir: { value: HEADING },
        uK: { value: 0 },
        uPx: { value: 1 },
      },
      vertexShader: `uniform vec3 uShift; uniform float uK,uPx; varying vec3 vC; void main(){ const float B=1100.; vec3 p=mod(position*B-uShift,B)-B*.5; float e=1.-smoothstep(.35,.5,max(abs(p.x),max(abs(p.y),abs(p.z)))/B); vec4 q=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*q; gl_PointSize=clamp(420./-q.z,1.,3.)*uPx; vC=mix(vec3(.7,.8,1.),vec3(1.,.85,.7),fract(position.x*91.))*e*uK*.5*(.3+fract(position.y*57.)); }`,
      fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(1.-smoothstep(.3,1.,r)),1.); }`,
    });
    const pts = new THREE.Points(g, this.stream);
    pts.frustumCulled = false;
    this.root.add(pts);
  }

  /** Redraws where each body has been, as seen from outside: a corkscrew, because the Sun moves on. */
  private get sunAngle() {
    return ((this.ms / DAY / 25.38) % 1) * 2 * Math.PI;
  }
  /** From the common centre of mass to the Sun, in radii of the Sun. */
  private sway(ms: number, out: THREE.Vector3) {
    out.set(0, 0, 0);
    for (const [id, m] of PULL) {
      const p = this.byId.get(id)!.planet!;
      out.addScaledVector(planetPosition(p.el, p.rate, ms, T2), -m * 215.03);
    }
    return out;
  }
  /** The Sun on its small path around the centre of mass, with the path of 60 years. */
  private drawWobble() {
    const s = this.byId.get('sun')!,
      dim = this.sunMat.uniforms.uDim;
    dim.value += ((this.wobble ? 0.16 : this.sunTurns ? 0.3 : 1) - dim.value) * 0.05;
    if (dim.value < 0.98) this.coronaMat.uniforms.uK.value *= Math.max(0.05, dim.value ** 1.5);
    if (this.sunTurns) s.mesh.rotation.y = this.sunAngle;
    else if (s.mesh.rotation.y) s.mesh.rotation.y = 0;
    if (!this.wobble) {
      if (this.wob) this.wob.group.visible = false;
      return;
    }
    if (!this.wob) {
      const g = new THREE.Group(),
        N = 900,
        p = new Float32Array(N * 3),
        k = new Float32Array(N * 3),
        v = new THREE.Vector3();
      for (let i = 0; i < N; i++) {
        this.sway(this.ms + ((i / N) * 2 - 1) * 30 * 365.25 * DAY, v);
        v.toArray(p, i * 3);
        const q = i / N;
        k.set([1.5 * q + 0.2, 0.9 * q + 0.2, 0.35 * q + 0.35], i * 3);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(k, 3));
      const line = new THREE.Line(
          geo,
          new THREE.LineBasicMaterial({
            vertexColors: true,
            depthTest: false,
            transparent: true,
            opacity: 0.95,
          }),
        ),
        c = new THREE.BufferGeometry();
      c.setAttribute(
        'position',
        new THREE.Float32BufferAttribute(
          [-0.3, 0, 0, 0.3, 0, 0, 0, 0, -0.3, 0, 0, 0.3, 0, -0.3, 0, 0, 0.3, 0],
          3,
        ),
      );
      const cross = new THREE.LineSegments(
        c,
        new THREE.LineBasicMaterial({
          color: new THREE.Color(0.4, 2, 2.4),
          depthTest: false,
          transparent: true,
        }),
      );
      line.renderOrder = 40;
      cross.renderOrder = 41;
      line.frustumCulled = cross.frustumCulled = false;
      g.add(line, cross);
      this.root.add(g);
      this.wob = { group: g, line };
    }
    this.wob.group.visible = true;
    this.wob.group.position.copy(s.pos);
    this.wob.group.scale.setScalar(s.r);
    this.sway(this.ms, s.mesh.position).multiplyScalar(s.r).add(s.pos);
    s.mesh.updateMatrixWorld();
  }
  private drawTrails() {
    const on = this.motion > 0.004,
      perYear = lerp(46, 48.5 * REAL_AU, this.real),
      T = (this.ms - Date.UTC(2000, 0, 1, 12)) / DAY / 36525;
    for (const { b, line } of this.trails) {
      line.visible = on;
      if (!on) continue;
      const u = (line.material as THREE.ShaderMaterial).uniforms,
        p = b.planet;
      u.uK.value = this.motion * (b.id === 'sun' ? 1.3 : 0.9);
      u.uReal.value = this.real;
      u.uSpan.value = lerp(5, 1.6, this.real);
      u.uV.value.copy(HEADING).multiplyScalar(perYear);
      if (p) u.uM.value = ((((p.el[3] + p.rate[3] * T - p.el[4]) % 360) + 360) % 360) * RAD;
    }
  }

  /** Turns the globe so that a place faces the camera in daylight, and follows it. */
  /** At a world at once, without the flight from the Sun. For arriving from other places: such a flight would cross a second of nothing but black. */
  settle(b: Body) {
    this.go(b);
    this.from = null;
    this.blend = 1;
    if (this.yawGoal !== null) this.yaw = this.yawGoal - 0.5;
    this.pitch = this.pitchGoal ?? 0.3;
    this.dist = this.distTarget * 1.8;
    this.placeAll();
  }
  /** Everything stands still while another view takes over. */
  hold = false;
  /** The camera and the light, in km and in the frame that turns with a world. */
  closePose(b: Body, km: number) {
    const inv = b.mesh.quaternion.clone().invert();
    return {
      pos: this.center3
        .sub(b.pos)
        .multiplyScalar(km / b.r)
        .applyQuaternion(inv),
      q: inv.clone().multiply(this.camera.quaternion),
      fov: this.camera.fov,
      shift: this.shift,
      sun: b.pos.clone().negate().normalize().applyQuaternion(inv),
      turn: b.mesh.quaternion.clone(),
      au: Math.max(0.3, (b.parent ?? b).au.length()),
    };
  }
  /** Puts the camera straight above a place at once, some radii away. */
  over(b: Body, lat: number, lon: number, radii: number) {
    this.focus = b;
    this.from = null;
    this.blend = 1;
    this.site = { lat, lon };
    this.turn = 0;
    this.diving = 0;
    this.hold = false;
    this.placeAll();
    b.mesh.position.copy(b.pos);
    if (b.planet)
      b.mesh.quaternion.setFromRotationMatrix(
        bodyRotation(b.planet.pole, b.planet.w, b.clock, new THREE.Matrix4()),
      );
    const n = this.siteNormal(lat, lon, T1, b);
    this.yaw = Math.atan2(n.x, n.z) + 0.1;
    this.pitch = clamp(Math.asin(clamp(n.y, -1, 1)) * 0.96, -1.45, 1.45);
    this.yawV = this.pitchV = 0;
    this.yawGoal = this.pitchGoal = null;
    this.shift = 0;
    this.dist = b.r * radii;
    this.distTarget = this.dist;
  }
  get lean() {
    return this.shift;
  }
  /** Turns the world so that it is this time of day at a place. */
  setHour(lat: number, lon: number, at: number) {
    const was = this.site;
    this.visit(lat, lon, at);
    this.focus.clock += this.turn;
    this.turn = 0;
    this.site = was;
  }
  visit(lat: number, lon: number, at = 10.4) {
    const b = this.focus;
    this.site = { lat, lon };
    this.diving = 0;
    if (!b.planet && !b.moon) {
      this.turn = 0;
      return;
    }
    if (b.moon) {
      this.turn = this.moonTurn(b, lat, lon, at);
      return;
    }
    const s = T1.copy(b.pos).negate().normalize().applyQuaternion(Q1.copy(b.mesh.quaternion).invert());
    const hour = 12 + (lon * RAD - Math.atan2(-s.z, s.x)) / (15 * RAD);
    let d = (at - hour) % 24;
    if (d > 12) d -= 24;
    if (d < -12) d += 24;
    this.turn =
      ((d * 15) /
        (b.planet ? b.planet.w[1] : (360 / Math.abs(b.moon!.days)) * ((b.moon!.el?.i ?? 0) > 90 ? -1 : 1))) *
      DAY;
  }
  /** Where a moon stands around its planet at some moment, as a direction with its distance in it. */
  private moonDir(b: Body, clock: number, out: THREE.Vector3) {
    const el = b.moon!.el,
      t = daysSinceJ2000(clock);
    if (!el) return out.set(1, 0, 0);
    const M = ((((el.M / 360 + (t - el.ep) / Math.abs(b.moon!.days)) % 1) + 1) % 1) * 2 * Math.PI;
    let E = M + el.e * Math.sin(M);
    for (let k = 0; k < 5; k++) E -= (E - el.e * Math.sin(E) - M) / (1 - el.e * Math.cos(E));
    turn(Math.cos(E) - el.e, Math.sqrt(1 - el.e * el.e) * Math.sin(E), el.i, el.node, el.peri, out);
    if (el.frame === 'q') out.applyMatrix4(this.frameOf(b.parent!));
    return out;
  }
  /** How far a moon has to go on along its orbit until the Sun stands right over a place. Moons far from the view are not kept up to date, so this never asks where it was drawn last. */
  private moonTurn(b: Body, lat: number, lon: number, at: number) {
    const N = 360,
      span = Math.abs(b.moon!.days) * DAY,
      d = new THREE.Vector3(),
      s = new THREE.Vector3(),
      c = Math.cos(lat * RAD),
      goal = clamp(c * Math.cos((at - 12) * 15 * RAD), 0.25, 0.8);
    let best = 1e9,
      off = 0;
    s.copy(b.parent!.pos).negate().normalize();
    for (let i = -N / 2; i < N / 2; i++) {
      this.moonDir(b, b.clock + (i / N) * span, d);
      const y = Math.atan2(d.z, -d.x),
        x0 = c * Math.cos(lon * RAD),
        z0 = -c * Math.sin(lon * RAD),
        mu =
          (x0 * Math.cos(y) + z0 * Math.sin(y)) * s.x +
          Math.sin(lat * RAD) * s.y +
          (-x0 * Math.sin(y) + z0 * Math.cos(y)) * s.z,
        v = Math.abs(mu - goal) + Math.abs(i / N) * 0.02;
      if (v < best) {
        best = v;
        off = (i / N) * span;
      }
    }
    return off;
  }
  siteNormal(lat: number, lon: number, out: THREE.Vector3, b = this.focus) {
    const c = Math.cos(lat * RAD);
    return out
      .set(c * Math.cos(lon * RAD), Math.sin(lat * RAD), -c * Math.sin(lon * RAD))
      .applyQuaternion(b.mesh.quaternion);
  }
  dive() {
    this.diving = 1e-4;
    this.diveFrom = this.dist;
  }

  /** AU position to scene position, blending the enlarged and the real scale. */
  private place(au: THREE.Vector3, out: THREE.Vector3) {
    const d = au.length();
    if (!d) return out.set(0, 0, 0);
    return out.copy(au).multiplyScalar(lerp(SHOW_AU * Math.pow(d, SHOW_POW), REAL_AU * d, this.real) / d);
  }

  private radius(b: Body, real: number) {
    const rr = realR(b.km);
    let show = b.id === 'sun' ? 5 : showR(b.km);
    if (b.sat || b.craft) {
      const host = b.parent ?? null;
      return Math.exp(
        lerp(
          Math.log(host ? showR(host.km) * (b.craft ? 0.02 : 0.012) : 0.12),
          Math.log(host ? realR(host.km) * 0.012 : 0.004),
          real,
        ),
      );
    } // models are drawn far larger than life
    if (b.small)
      return Math.exp(lerp(Math.log(clamp(showR(b.km), 0.05, 1)), Math.log(Math.max(rr, 1e-5)), real));
    if (b.parent)
      show = showR(b.parent.km) * Math.max(Math.pow(b.km / b.parent.km, 0.85), b.moon?.small ? 0.009 : 0.022);
    return Math.exp(lerp(Math.log(show), Math.log(rr), real));
  }

  private rebuildOrbits() {
    const v = new THREE.Vector3();
    for (const b of this.bodies) {
      if (!b.orbit) continue;
      const p = b.planet!,
        el = p.el,
        attr = b.orbit.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < attr.count; i++) {
        fromElements(el[0], el[1], el[2], el[4], el[5], (i / (attr.count - 1)) * 2 * Math.PI, v);
        this.place(v, v);
        attr.setXYZ(i, v.x, v.y, v.z);
      }
      attr.needsUpdate = true;
    }
    this.builtReal = this.real;
  }

  /** Comfortable viewing distance for a body. */
  viewDist(b: Body) {
    if (b.id === 'sun') return lerp(150, 520, this.realTarget);
    const r = this.radius(b, this.realTarget);
    return r * (b.id === 'saturn' ? 8.8 : b.sat || b.craft || b.small?.kind === 'Spacecraft' ? 5.2 : 4.6);
  }

  go(b: Body, dur = 2.8, dist = this.viewDist(b)) {
    this.site = null;
    this.turn = 0;
    this.diving = 0;
    this.cutGoal = 0;
    if (b.id !== 'sun') this.motionGoal = 0;
    if (b.sat) {
      this.showSats = true;
      // Low satellites are met on the day side: run their own clock on by part of a lap.
      const sun = T1.copy(b.parent!.pos).negate().normalize(),
        P = b.sat.el.days,
        e = b.sat.el,
        v = new THREE.Vector3();
      let best = -2,
        at = 0;
      if (P < 0.1) {
        for (let i = 0; i < 48; i++) {
          const M = ((e.M / 360 + (daysSinceJ2000(b.clock) - e.ep) / P + i / 48) % 1) * 2 * Math.PI,
            d = turn(Math.cos(M), Math.sin(M), e.i, e.node, e.peri, v)
              .applyMatrix4(this.frameOf(b.parent!))
              .dot(sun);
          if (d > best) {
            best = d;
            at = i;
          }
        }
        b.clock += (at / 48) * P * DAY;
      }
    }
    this.from = this.focus;
    this.fromDist = this.dist;
    this.focus = b;
    this.blend = b === this.from ? 1 : 0;
    this.blendDur = dur;
    this.distTarget = dist;
    // Arrive on the sunlit side, a little off-axis so that the terminator shows.
    if (b.id !== 'sun') {
      const s = b.sat || b.moon ? b.parent!.pos : b.pos,
        want = Math.atan2(-s.x, -s.z) + 0.85;
      this.yawGoal = this.yaw + Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.pitchGoal = b.id === 'saturn' ? 0.34 : 0.2;
    } else {
      this.yawGoal = null;
      this.pitchGoal = 0.42;
    }
  }
  yawGoal: number | null = null;
  pitchGoal: number | null = null;

  arrive() {
    this.focus = this.byId.get('sun')!;
    this.from = null;
    this.blend = 1;
    this.dist = 1500;
    this.distTarget = this.viewDist(this.focus);
    this.pitch = 0.2;
    this.yawGoal = null;
    this.pitchGoal = 0.42;
  }

  now() {
    this.ms = Date.now();
    for (const b of this.bodies) b.clock = this.ms;
  }

  /** Turns the pilot's head. */
  gaze(dx: number, dy: number) {
    const p = this.pilot;
    if (p) {
      p.gaze.x += dx;
      p.gaze.y += dy;
    }
  }
  drag(dx: number, dy: number) {
    if (this.pilot?.free || this.pilot?.peek) {
      this.gaze(dx * 0.0042, dy * 0.0042);
      return;
    }
    if (this.pilot) {
      this.pilot.aim.x -= dx * 0.022;
      this.pilot.aim.y -= dy * 0.022;
      this.pilot.aim.clampLength(0, 2.2);
      return;
    }
    if (this.diving) return;
    this.site = null;
    this.yawGoal = this.pitchGoal = null;
    this.yawV -= dx * 0.013;
    this.pitchV += dy * 0.01;
  }

  wheel(d: number) {
    if (this.pilot?.free) {
      const p = this.pilot;
      if (p.cockpit) p.leanGoal.z = clamp(p.leanGoal.z + d * 0.0004, -0.3, 0.42);
      else p.zoomGoal = clamp(p.zoomGoal * Math.exp(d * 0.0012), 0.55, 9);
      return;
    }
    if (this.pilot) {
      this.pilot.throttle = clamp(this.pilot.throttle - d * 0.0012, 0, 1);
      return;
    }
    const min = this.radius(this.focus, this.realTarget) * (this.focus.id === 'sun' ? 1.6 : 1.22);
    this.distTarget = clamp(this.distTarget * Math.exp(d * 0.0011), min, 9000);
    if (this.distTarget > lerp(1500, 7000, this.realTarget) && d > 0) {
      this.distTarget = lerp(1300, 6500, this.realTarget);
      this.onLeave();
    }
  }

  tap(x: number, y: number) {
    if (this.toys.armed && !this.pilot && this.throwAt(x, y)) return;
    let best: Body | null = null,
      bd = 1e9;
    const h = innerHeight / 2,
      f = h / Math.tan((this.camera.fov * RAD) / 2);
    for (const b of this.bodies) {
      if (b.screen.z > 1 || !this.selectable(b)) continue;
      const sx = (b.screen.x * 0.5 + 0.5) * innerWidth,
        sy = (0.5 - b.screen.y * 0.5) * innerHeight;
      const px = (b.r * f) / Math.max(b.mesh.position.distanceTo(this.center3), 1e-6);
      const d = Math.hypot(sx - x, sy - y);
      if (d < Math.max(px * 1.05, 16) && d - px * 0.5 < bd) {
        bd = d - px * 0.5;
        best = b;
      }
    }
    if (best) this.onPick(best);
  }

  /** True when a moon, satellite or craft belongs to the planet in view. */
  private kin(b: Body) {
    const f = this.focus,
      h = f.parent ?? f;
    if (b.sat) return b === f || (this.showSats && h.id === 'earth') || b === this.from;
    return (
      b.parent === h ||
      b === f ||
      b.parent === this.from ||
      (!!this.from?.parent && b.parent === this.from.parent)
    );
  }

  private drawExtras(dt: number, time: number) {
    const f = this.focus,
      earth = this.byId.get('earth')!;
    // Cutaway
    if (this.cutBody && this.cutBody !== f) this.cutGoal = 0;
    this.cut += (this.cutGoal - this.cut) * (1 - Math.exp(-dt * (this.cutGoal ? 2 : 6)));
    if (this.cut < 0.004 && !this.cutGoal) {
      this.cut = 0;
      if (this.cutBody) this.setCutUniforms(this.cutBody, 0);
      this.cutBody = null;
    }
    this.section.visible = this.cut > 0;
    if (this.cutBody) {
      const az = CUT_ANGLE * this.cut,
        b = this.cutBody;
      this.setCutUniforms(b, az);
      this.section.position.copy(b.pos);
      this.section.scale.setScalar(b.r);
      this.section.quaternion.setFromRotationMatrix(this.cutBasis);
      this.section.children[0].rotation.y = az - Math.PI / 2;
      this.section.children[1].rotation.y = -az - Math.PI / 2;
      this.sectionMat.uniforms.uTime.value = this.coreMat.uniforms.uTime.value = time;
    }
    if (this.shapes.shield && this.shapes.shield !== f.id) this.shapes.shield = null;
    if (this.shapes.on && f.id !== 'sun') this.shapes.on = null;
    {
      const J = this.byId.get('jupiter')!;
      if (!this.shapes.group.parent) this.root.add(this.shapes.group);
      this.shapes.update(dt, time, {
        real: this.real,
        px: this.beltMat.uniforms.uPx.value as number,
        jupiter: Math.atan2(-J.pos.z, J.pos.x),
        show: f.id === 'sun' && !this.pilot && this.motion < 0.05,
        at: (id) => {
          const b = this.byId.get(id);
          return b && !this.pilot ? { pos: b.pos, r: b.r, q: b.mesh.quaternion } : null;
        },
      });
    }
    this.coronaMat.uniforms.uK.value = 1 - (this.cutBody?.id === 'sun' ? this.cut * 0.96 : 0);
    // Satellites
    const on = (this.showSats && (f.parent ?? f).id === 'earth') || !!f.sat,
      k = this.satDotMat.uniforms.uK;
    k.value += ((on ? 1 : 0) - k.value) * (1 - Math.exp(-dt * 3));
    {
      const near = (f.parent ?? f).id === 'earth' && !this.pilot;
      if (!near && this.swarm.on) this.swarm.set(false);
      this.swarm.points.position.copy(earth.pos);
      this.swarm.points.scale.setScalar(earth.r);
      this.swarm.points.quaternion.setFromRotationMatrix(this.frameOf(earth));
      this.swarm.update(
        dt,
        daysSinceJ2000(earth.clock),
        earth.r * 6,
        T1.copy(earth.pos)
          .negate()
          .normalize()
          .applyQuaternion(Q1.copy(this.swarm.points.quaternion).invert()),
      );
      this.globe.update(
        dt,
        time,
        near,
        T1.copy(earth.pos).negate().normalize().applyQuaternion(Q1.copy(earth.mesh.quaternion).invert()),
        (earth.mat as THREE.ShaderMaterial).uniforms,
      );
    }
    this.satDots.visible = this.satLines.visible = k.value > 0.01;
    if (this.satDots.visible) {
      const a = this.satDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      let i = 0;
      for (const b of this.bodies)
        if (b.sat) {
          const own = b === f;
          a.setXYZ(i, b.pos.x, b.pos.y, own ? 1e7 : b.pos.z);
          ((this.satLines.children[i] as THREE.Line).material as THREE.LineBasicMaterial).opacity =
            k.value * (own ? 0.85 : f.sat ? 0.05 : 0.17);
          i++;
        }
      a.needsUpdate = true;
      this.satLines.position.copy(earth.pos);
      this.satLines.scale.setScalar(earth.r);
      this.satLines.quaternion.setFromRotationMatrix(this.frameOf(earth));
    }
    // Comet tails point away from the Sun, and grow as it gets closer.
    for (const t of this.tails) {
      const d = t.b.au.length(),
        heat = smoothstep(4.2 - d, 0, 3.4),
        show = t.b.id === f.id || !f.parent;
      t.mesh.visible = heat > 0.005 && show;
      if (!t.mesh.visible) continue;
      const u = t.mat.uniforms;
      t.mesh.position.copy(t.b.pos);
      u.uAway.value.copy(t.b.pos).normalize();
      u.uLen.value = lerp(18, 34, this.real) * heat;
      u.uHead.value = Math.max(t.b.r * 2.4, lerp(0.35, 0.2, this.real));
      u.uK.value = heat * 1.1;
      u.uTime.value = time;
    }
    // Orbit of the small body in focus
    const o = f.small ?? (f.craft?.sun ? f : null);
    this.guide.visible = (!!o || !!f.moon) && !this.pilot;
    if (this.guide.visible) {
      const a = this.guide.geometry.getAttribute('position') as THREE.BufferAttribute,
        key = `${f.id}|${this.real.toFixed(3)}`;
      if (f.moon) {
        this.guide.position.copy(f.parent!.pos);
      } else this.guide.position.set(0, 0, 0);
      if (this.guideKey !== key) {
        this.guideKey = key;
        const v = new THREE.Vector3();
        if (f.moon) {
          const el = f.moon.el,
            p = f.parent!,
            fr = this.frameOf(p);
          for (let i = 0; i < 721; i++) {
            const E = (i / 720) * 2 * Math.PI;
            if (el) {
              turn(Math.cos(E) - el.e, Math.sqrt(1 - el.e * el.e) * Math.sin(E), el.i, el.node, el.peri, v);
              if (el.frame === 'q') v.applyMatrix4(fr);
            }
            const rr = v.length() || 1,
              s =
                showR(p.km) *
                ((p.id === 'saturn' ? 2.1 : p.id === 'earth' ? 5.2 : 1.55) +
                  0.35 * Math.sqrt((f.moon.a * rr) / p.km));
            v.multiplyScalar(Math.exp(lerp(Math.log(s), Math.log(realR(f.moon.a * rr)), this.real)) / rr);
            a.setXYZ(i, v.x, v.y, v.z);
          }
        } else {
          const e = f.small ? f.small.el : { ...f.craft!.sun!, q: f.craft!.sun!.a * (1 - f.craft!.sun!.e) },
            ap = Math.abs(e.q / (1 - e.e));
          for (let i = 0; i < 721; i++) {
            const E = (i / 720 - 0.5) * 2 * Math.PI;
            if (e.e < 1)
              turn(
                ap * (Math.cos(E) - e.e),
                ap * Math.sqrt(1 - e.e * e.e) * Math.sin(E),
                e.i,
                e.node,
                e.peri,
                v,
              );
            else {
              const H = (E / Math.PI) * 4;
              turn(
                ap * (e.e - Math.cosh(H)),
                ap * Math.sqrt(e.e * e.e - 1) * Math.sinh(H),
                e.i,
                e.node,
                e.peri,
                v,
              );
            }
            this.place(v, v);
            a.setXYZ(i, v.x, v.y, v.z);
          }
        }
        a.needsUpdate = true;
      }
    }
    this.sunLight.position.copy(f.pos).negate().normalize().multiplyScalar(50);
    this.sunLight.target.position.set(0, 0, 0);
    this.sunLight.updateMatrixWorld();
    this.sunLight.target.updateMatrixWorld();
  }
  private guideKey = '';
  private setCutUniforms(b: Body, az: number) {
    const u = b.mat.uniforms;
    if (!u.uCut) return;
    u.uCut.value = az;
    u.uCR.value.setFromMatrixColumn(this.cutBasis, 0).transformDirection(this.camera.matrixWorldInverse);
    u.uCF.value.setFromMatrixColumn(this.cutBasis, 2).transformDirection(this.camera.matrixWorldInverse);
  }

  selectable(b: Body) {
    const f = this.focus;
    if (b.sat) return this.showSats || b === f;
    return !b.parent || b === f || b.parent === f || b.parent === f.parent;
  }

  /** True when a body's name may be shown in the current view. */
  shows(b: Body) {
    const f = this.focus,
      h = f.parent ?? f;
    if (b === f) return true;
    if (this.cut > 0.05) return false;
    if (b.sat)
      return (
        this.showSats &&
        h.id === 'earth' &&
        (f.id === 'earth' ? b.pos.distanceTo(h.pos) > this.dist * 0.05 : !!f.sat === false)
      );
    if (b.moon)
      return (
        b.parent === h &&
        (!b.moon.small || this.dist < h.r * 60) &&
        !(this.showSats && h.id === 'earth' && f.sat)
      );
    if (b.craft) return b.parent ? b.parent === h : f.id === 'sun' || f === b;
    if (b.small) return f.id === 'sun' || !!f.small;
    return true;
  }

  /** log10 of the width of the view, in metres. */
  get scale() {
    let m: number;
    if (this.focus.id === 'sun') {
      const au = Math.exp(
        lerp(Math.log(Math.pow(this.dist / SHOW_AU, 1 / SHOW_POW)), Math.log(this.dist / REAL_AU), this.real),
      );
      m = au * KM_PER_AU * 1000;
    } else m = (this.dist / this.focus.r) * this.focus.km * 1000;
    return Math.log10(m * 0.9);
  }

  /** Works out where everything is. */
  placeAll(dt = 0) {
    const host = this.focus.parent ?? this.focus;
    const dir = new THREE.Vector3();
    for (const b of this.bodies) {
      // Spins and moon orbits are capped, or they would strobe at high time rates.
      const period = b.planet
        ? Math.abs(360 / b.planet.w[1])
        : b.moon
          ? Math.abs(b.moon.days)
          : b.sat
            ? b.sat.el.days * 0.6
            : b.craft?.orbit
              ? b.craft.orbit.days
              : 25;
      b.clock += Math.sign(this.rate) * Math.min(Math.abs(this.rate), (period * 86400) / 24) * dt * 1000;
      b.r = this.radius(b, this.real);
      // Up close, the other planets shrink towards the points of light they really are.
      if (
        b.parent &&
        b.parent !== host &&
        b.parent !== this.from &&
        b.parent !== this.from?.parent &&
        !b.planet
      ) {
        b.mesh.visible = false;
        continue;
      } // far from here: nothing to draw
      const kin = b === host || b.parent === host;
      b.far +=
        ((kin || host.id === 'sun' || b.id === 'sun' || b.small || b.craft ? 0 : 1) - b.far) *
        (1 - Math.exp(-dt * 2.5));
      b.r *= lerp(1, 0.16, b.far * (1 - this.real));
      if (b.planet) {
        planetPosition(b.planet.el, b.planet.rate, this.ms, b.au);
        this.place(b.au, b.pos);
      } else if (b.moon) {
        const p = b.parent!;
        this.moonDir(b, b.clock, dir);
        const rr = dir.length(),
          ratio = (b.moon.a * rr) / p.km,
          show =
            showR(p.km) *
            ((p.id === 'saturn' ? 2.1 : p.id === 'earth' ? 5.2 : 1.55) + 0.35 * Math.sqrt(ratio));
        const d = Math.exp(lerp(Math.log(show), Math.log(realR(b.moon.a * rr)), this.real));
        b.pos.copy(p.pos).addScaledVector(dir, d / rr);
        b.au.copy(p.au);
      } else if (b.sat) {
        const p = b.parent!,
          el = b.sat.el,
          M = ((((el.M / 360 + (daysSinceJ2000(b.clock) - el.ep) / el.days) % 1) + 1) % 1) * 2 * Math.PI;
        let E = M + el.e * Math.sin(M);
        for (let k = 0; k < 5; k++) E -= (E - el.e * Math.sin(E) - M) / (1 - el.e * Math.cos(E));
        turn(
          Math.cos(E) - el.e,
          Math.sqrt(1 - el.e * el.e) * Math.sin(E),
          el.i,
          el.node,
          el.peri,
          dir,
        ).applyMatrix4(this.frameOf(p));
        b.pos.copy(p.pos).addScaledVector(dir, (el.a / p.km) * p.r);
        b.au.copy(p.au);
      } else if (b.small) {
        const e = b.small.el;
        conic(e.q, e.e, e.i, e.node, e.peri, e.tp, daysSinceJ2000(this.ms), b.au);
        this.place(b.au, b.pos);
      } else if (b.craft) {
        const c = b.craft,
          t = daysSinceJ2000(this.ms);
        if (c.away) {
          b.au.copy((b.mesh.userData.dir ??= awayDir(c)) as THREE.Vector3).multiplyScalar(awayAu(c, t));
          this.place(b.au, b.pos);
        } else if (c.sun) {
          const e = c.sun;
          conic(e.a * (1 - e.e), e.e, e.i, e.node, e.peri, e.tp, t, b.au);
          this.place(b.au, b.pos);
        } else if (c.l2) {
          const p = b.parent!;
          dir.copy(p.pos).normalize();
          b.pos.copy(p.pos).addScaledVector(dir, lerp(showR(p.km) * 13, realR(1.5e6), this.real));
          b.au.copy(p.au);
        } else if (c.orbit) {
          const p = b.parent!,
            o = c.orbit,
            M = ((((daysSinceJ2000(b.clock) / o.days) % 1) + 1) % 1) * 2 * Math.PI;
          let E = M + o.e * Math.sin(M);
          for (let k = 0; k < 12; k++) E -= (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E));
          turn(Math.cos(E) - o.e, Math.sqrt(1 - o.e * o.e) * Math.sin(E), o.i, 40, 200, dir).applyMatrix4(
            this.frameOf(p),
          );
          const q = dir.length() * o.a;
          b.pos
            .copy(p.pos)
            .addScaledVector(
              dir.normalize(),
              Math.exp(
                lerp(
                  Math.log(
                    showR(p.km) * (q / p.km < 1.2 ? (q / p.km) * 1.08 : 0.85 + 0.35 * Math.sqrt(q / p.km)),
                  ),
                  Math.log(realR(q)),
                  this.real,
                ),
              ),
            );
          b.au.copy(p.au);
        }
      }
    }
  }

  update(dt: number, time: number) {
    this.fineMaps(time);
    this.real += (this.realTarget - this.real) * (1 - Math.exp(-dt * 2.2));
    if (Math.abs(this.real - this.realTarget) < 0.0008) this.real = this.realTarget;
    if (this.real !== this.builtReal) this.rebuildOrbits();
    if (this.hold) dt = 0;
    this.ms += this.rate * dt * 1000;
    this.motion += (this.motionGoal - this.motion) * (1 - Math.exp(-dt * 1.6));
    if (this.turn && this.site) {
      const q = this.turn * (1 - Math.exp(-dt * 2.4));
      this.turn -= q;
      this.focus.clock += q;
    }

    const host = this.focus.parent ?? this.focus,
      M = new THREE.Matrix4(),
      dir = new THREE.Vector3();
    this.placeAll(dt);

    // Camera
    if (this.site) {
      this.focus.mesh.updateMatrixWorld();
      const n = this.siteNormal(this.site.lat, this.site.lon, T1),
        side = this.diving ? 0.1 * (1 - this.diving) : 0.1;
      const want = Math.atan2(n.x, n.z) + side;
      this.yawGoal = this.yaw + Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw));
      this.pitchGoal = clamp(Math.asin(clamp(n.y, -1, 1)) * 0.96, -1.45, 1.45);
    }
    if (this.yawGoal !== null)
      this.yaw += (this.yawGoal - this.yaw) * (1 - Math.exp(-dt * (this.diving ? 5 : 1.9)));
    if (this.pitchGoal !== null)
      this.pitch += (this.pitchGoal - this.pitch) * (1 - Math.exp(-dt * (this.diving ? 5 : 1.9)));
    // At rest the camera circles slowly, so that a picture is never quite still.
    this.rest =
      this.drift &&
      !this.pilot &&
      !this.diving &&
      !this.site &&
      this.blend >= 1 &&
      Math.abs(this.yawV) + Math.abs(this.pitchV) < 1e-4
        ? this.rest + dt
        : 0;
    this.driftNow += ((this.rest > 2.5 ? 1 : 0) - this.driftNow) * (1 - Math.exp(-dt * 0.9));
    if (this.driftNow > 0.001) {
      const w = (this.focus.id === 'sun' ? 0.03 : 0.018) * this.driftNow * dt;
      this.yaw += w;
      if (this.yawGoal !== null) this.yawGoal += w;
    }
    this.yaw += this.yawV * dt * 6;
    this.pitch = clamp(this.pitch + this.pitchV * dt * 6, -1.5, 1.5);
    this.yawV *= Math.exp(-dt * 6);
    this.pitchV *= Math.exp(-dt * 6);
    if (this.blend < 1 && this.from) {
      this.blend = Math.min(1, this.blend + dt / this.blendDur);
      const k = this.blend * this.blend * (3 - 2 * this.blend);
      const gap = this.from.pos.distanceTo(this.focus.pos);
      this.center.lerpVectors(this.from.pos, this.focus.pos, smoothstep(this.blend, 0.08, 0.72));
      this.dist = Math.exp(
        lerp(Math.log(this.fromDist), Math.log(this.distTarget), k) +
          Math.sin(k * Math.PI) *
            Math.max(0, Math.log((gap * 0.55) / Math.max(this.fromDist, this.distTarget))),
      );
    } else if (this.diving) {
      this.center.copy(this.focus.pos);
      this.diving = Math.min(1, this.diving + dt / 4.2);
      // Fall by a constant factor of height per second, easing in.
      const r = this.focus.r,
        k = this.diving * this.diving * (1.6 - 0.6 * this.diving);
      this.dist = r + Math.exp(lerp(Math.log(this.diveFrom - r), Math.log(r * 0.012), k));
      this.distTarget = this.dist;
    } else {
      this.center.copy(this.focus.pos);
      this.dist = Math.exp(
        lerp(Math.log(this.dist), Math.log(this.distTarget), 1 - Math.exp(-dt * (this.dist > 700 ? 1.1 : 4))),
      );
    }
    if (this.pilot) this.fly(dt, time);
    const cam = this.camera;
    cam.fov = lerp(this.fov, this.fov * 1.35, smoothstep(this.diving, 0.2, 1));
    // The focus sits at the origin, so close-ups keep full precision at real scale.
    this.root.position.copy(this.center).negate();
    cam.position
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .multiplyScalar(this.dist);
    cam.lookAt(0, 0, 0);
    if (this.pilot) {
      cam.quaternion.copy(this.camQ);
      cam.position.set(0, 0, 0);
      cam.fov =
        this.fov * (1.4 + 0.12 * this.pilot.warp + 0.1 * this.pilot.surge + (this.pilot.boost ? 0.05 : 0));
      cam.up.set(0, 1, 0);
    }
    let near = Infinity;
    for (const b of this.bodies)
      if (b.mesh.visible || b.planet || b.id === 'sun')
        near = Math.min(near, b.pos.distanceTo(this.center.clone().add(cam.position)) - b.r);
    cam.near = this.pilot ? clamp(near * 0.35, 1e-7, 0.05) : clamp(near * 0.35, 1e-6, 5);
    cam.far = Math.max(12000, this.dist * 3);
    this.shift +=
      ((this.diving || this.pilot ? 0 : this.shiftTarget) - this.shift) * (1 - Math.exp(-dt * 2.5));
    this.lift += ((this.diving || this.pilot ? 0 : this.liftTarget) - this.lift) * (1 - Math.exp(-dt * 2.5));
    cam.setViewOffset(
      innerWidth,
      innerHeight,
      this.shift * innerWidth,
      this.lift * innerHeight,
      innerWidth,
      innerHeight,
    );
    cam.updateMatrixWorld();
    // Between two far worlds there is nothing near to look at. The stars and the paths shine brighter there, so that the flight is never a black picture
    this.gapK =
      this.blend < 1 && this.from && this.from !== this.focus && !this.pilot
        ? Math.sin(Math.PI * this.blend)
        : 0;
    this.sky.uniforms.uGain.value = 1.15 + 2.6 * this.gapK;
    this.sky.position.copy(cam.position);
    this.sky.scale.setScalar(cam.near * 4);
    this.sky.updateMatrixWorld();
    this.around(dt, time);
    this.seat(dt, time);

    const view = cam.matrixWorldInverse,
      f = this.focus;
    this.root.updateMatrixWorld();
    this.drawExtras(dt, time);
    this.drawAxis(dt, time);
    if (this.toysIn) {
      const e = cam.matrixWorld.elements;
      this.toys.update(dt, f, new THREE.Vector3(e[0], e[1], e[2]), new THREE.Vector3(e[4], e[5], e[6]));
    }
    for (const b of this.bodies) {
      if (b.parent && !this.kin(b)) {
        b.mesh.visible = false;
        b.screen.set(0, 0, 9);
        continue;
      }
      b.mesh.position.copy(b.pos);
      b.mesh.scale.setScalar(b.r);
      if (b.planet)
        b.mesh.quaternion.setFromRotationMatrix(bodyRotation(b.planet.pole, b.planet.w, b.clock, M));
      else if (b.small) b.mesh.rotation.set(0.3, time * 0.05 + b.km, 0);
      else if (b.moon)
        b.mesh.rotation.y = Math.atan2(-(b.parent!.pos.z - b.pos.z), b.parent!.pos.x - b.pos.x);
      b.mesh.updateMatrixWorld();
      b.screen.setFromMatrixPosition(b.mesh.matrixWorld);
      const cd = b.screen.distanceTo(cam.position) / b.r;
      b.screen.project(cam);
      if (b.id !== 'sun' && !b.sat && !b.craft) {
        const u = b.mat.uniforms;
        dir.copy(b.pos).negate().normalize();
        u.uSun.value.copy(dir).transformDirection(view);
        u.uSunL.value.copy(dir).applyQuaternion(b.mesh.quaternion.clone().invert());
        u.uTime.value = time;
        if (b === f || b === f.parent) {
          const dark =
            b === f && this.site && !this.pilot
              ? 1 - smoothstep(dir.dot(this.siteNormal(this.site.lat, this.site.lon, T1, b)), -0.02, 0.22)
              : 0;
          u.uFill.value +=
            ((b === f && !this.pilot ? 0.05 + 0.33 * dark : 0.015) - u.uFill.value) * (1 - Math.exp(-dt * 3));
        }
        (u.uNM.value as THREE.Matrix3).getNormalMatrix(
          new THREE.Matrix4().multiplyMatrices(view, b.mesh.matrixWorld),
        );
        u.uDetail.value = 1 - smoothstep(cd, 2.2, 6);
        if (b.shell) {
          const s = (b.shell.material as THREE.ShaderMaterial).uniforms;
          s.uC.value.setFromMatrixPosition(b.mesh.matrixWorld).applyMatrix4(view);
          s.uR.value = b.r;
          s.uAir.value.w = b.planet!.air![3] * (1 - (b === this.cutBody ? this.cut : 0));
        }
        if (b.rings)
          (b.rings.material as THREE.ShaderMaterial).uniforms.uCamL.value.copy(
            b.mesh.worldToLocal(cam.position.clone()),
          );
      }
      if (b.moon) b.mesh.visible = true;
      if (b.sat) b.mesh.visible = b === f;
      else if (b.craft || b.small) b.mesh.visible = true;
      if ((b.sat || b.craft || (b.small && b.small.kind === 'Spacecraft')) && b === f) {
        this.dress(b);
        b.mesh.rotation.set(0.35, time * 0.12, 0.1);
      }
      if (b.orbit) {
        const u = (b.orbit.material as THREE.ShaderMaterial).uniforms,
          p = b.planet!,
          T = (this.ms - Date.UTC(2000, 0, 1, 12)) / DAY / 36525;
        u.uHead.value = ((((p.el[3] + p.rate[3] * T - p.el[4]) / 360) % 1) + 1) % 1;
        u.uK.value =
          (this.pilot ? 0 : 0.55) *
          (b === host ? smoothstep(this.dist / host.r, 5, 40) : 1) *
          (host.id === 'sun' ? 1 : 0.45) *
          (1 - this.motion * 0.75) *
          (this.marked && this.marked !== '*' ? (b.id === this.marked ? 2.6 : 0.4) : this.marked ? 1.6 : 1) *
          (1 + 1.6 * this.gapK);
      }
    }
    this.drawTrails();
    this.drawWobble();
    const st = this.stream.uniforms;
    st.uK.value = this.motion;
    if (this.motion > 0.004)
      st.uShift.value
        .addScaledVector(HEADING, (this.rate / 31557600) * dt * 46)
        .set(st.uShift.value.x % 1100, st.uShift.value.y % 1100, st.uShift.value.z % 1100);
    const sun = this.byId.get('sun')!;
    const sd = sun.pos.distanceTo(this.center.clone().add(cam.position));
    this.sunMat.uniforms.uTime.value = this.coronaMat.uniforms.uTime.value = time;
    // Far from the Sun its glow keeps a minimum size on screen, as it does to the eye.
    const min = sd * 0.0032,
      k = Math.max(sun.r, min);
    sun.mesh.scale.setScalar(k);
    this.corona.position.copy(sun.mesh.position);
    this.corona.scale.setScalar(k * 8);
    this.beltMat.uniforms.uDays.value = this.ms / DAY - 10957;
    this.beltMat.uniforms.uReal.value = this.real;
    this.beltMat.uniforms.uFade.value +=
      ((this.pilot ? 0.02 : f.id === 'sun' ? 1 : 0.22) - this.beltMat.uniforms.uFade.value) *
      (1 - Math.exp(-dt * 3));
  }
}

const T1 = new THREE.Vector3(),
  T2 = new THREE.Vector3(),
  T3 = new THREE.Vector3(),
  T4 = new THREE.Vector3(),
  SHINE = new THREE.Color(),
  Q1 = new THREE.Quaternion();
/** Four engine settings. Close to a world every one of them slows down, so that its true size can be felt. */
export const GEARS = [
  { name: 'Slow', free: 0.1, top: 3, trip: 0.5, near: 0.6 },
  { name: 'Fast', free: 0.32, top: 60, trip: 1, near: 1 },
  { name: 'Very fast', free: 0.65, top: 260, trip: 2, near: 1.6 },
  { name: 'Extreme', free: 1.3, top: 1400, trip: 4, near: 2.3 },
];
/** Speed of light, in scene units per second at real scale. */
export const LIGHT = (299792.458 / KM_PER_AU) * REAL_AU;
/** A distance in words that fit it. */
export const far = (units: number) => {
  const km = (units / REAL_AU) * KM_PER_AU;
  return km < 1e4
    ? `${Math.round(km).toLocaleString('en')} km`
    : km < 1e6
      ? `${Number(km.toPrecision(3)).toLocaleString('en')} km`
      : km < 1e9
        ? `${(km / 1e6).toFixed(km < 1e8 ? 1 : 0)} M km`
        : `${(km / 1e9).toFixed(2)} bn km`;
};
const CUT_ANGLE = 0.86;
const cutUniforms = () => ({
  uCut: { value: 0 },
  uCR: { value: new THREE.Vector3(1, 0, 0) },
  uCF: { value: new THREE.Vector3(0, 0, 1) },
});

/** A lumpy little world. */
const lumps = new Map<number, THREE.BufferGeometry>();
function lump(seed: number) {
  const k = Math.round(seed * 10) % 7;
  let g = lumps.get(k);
  if (g) return g;
  const raw = new THREE.IcosahedronGeometry(1, 14);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  g = mergeVertices(raw);
  const p = g.getAttribute('position'),
    v = new THREE.Vector3(),
    uv: number[] = [];
  const f = (x: number, y: number, z: number) =>
    Math.sin(x * 2.1 + k) * Math.sin(y * 2.7 + k * 1.7) * Math.sin(z * 2.3 + k * 0.6);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    uv.push(Math.atan2(-v.z, v.x) / 6.2832 + 0.5, Math.asin(v.y) / Math.PI + 0.5);
    let r = 1 + f(v.x, v.y, v.z) * 0.26 + f(v.y * 2.6, v.z * 2.6, v.x * 2.6) * 0.1;
    for (let c = 0; c < 9; c++) {
      const a = c * 2.4 + k,
        y = 1 - ((c + 0.5) / 9) * 2,
        q = Math.sqrt(1 - y * y),
        d = v.x * Math.cos(a) * q + v.y * y + v.z * Math.sin(a) * q,
        w = 0.9 + (c % 4) * 0.022;
      if (d > w) r -= ((d - w) / (1 - w)) * 0.1;
    }
    p.setXYZ(i, v.x * r * 1.18, v.y * r * 0.84, v.z * r * 0.96);
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  lumps.set(k, g);
  return g;
}
/** A plain satellite shape: a body, two solar wings and a dish. */
function probe() {
  const g = new THREE.Group(),
    gold = new THREE.MeshStandardMaterial({ color: 0xc9a04e, roughness: 0.45, metalness: 0.4 }),
    blue = new THREE.MeshStandardMaterial({
      color: 0x24407a,
      roughness: 0.35,
      metalness: 0.3,
      side: THREE.DoubleSide,
    }),
    white = new THREE.MeshStandardMaterial({ color: 0xe8e8ea, roughness: 0.6, side: THREE.DoubleSide });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.42), gold));
  for (const s of [-1, 1]) {
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.02), blue);
    w.position.x = s * 0.62;
    g.add(w);
  }
  const d = new THREE.Mesh(new THREE.SphereGeometry(0.26, 24, 10, 0, 6.2832, 0, 0.9), white);
  d.rotation.x = -Math.PI / 2;
  d.position.set(0, 0.05, 0.02);
  g.add(d);
  return g;
}
