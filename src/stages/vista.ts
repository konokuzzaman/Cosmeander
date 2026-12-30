import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { QuadStage, QUAD_VERT } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';
import { FAST_NOISE } from '../lib/glsl';

const { clamp, degToRad: rad } = THREE.MathUtils;
type C3 = [number, number, number];
/** Everything about one view from the ground. Any two looks can be blended. Angles are in degrees; azimuth 0 is straight ahead. */
export interface Look {
  sunAz: number;
  sunAlt: number;
  sunR: number;
  sunC: C3;
  sunL: number;
  skyA: C3;
  skyB: C3;
  stars: number;
  cloud: number;
  cloudC: C3;
  fog: number;
  g1: C3;
  g2: C3;
  rock: C3;
  relief: number;
  snow: number;
  lava: number;
  green: number;
  water: number;
  waterC: C3;
  ice: number;
  moonAz: number;
  moonAlt: number;
  moonR: number;
  moonL: number;
  meteors: number;
  ash: number;
  gal: number;
  glow: C3;
}
export const DAYLIGHT: Look = {
  sunAz: 112,
  sunAlt: 30,
  sunR: 0.27,
  sunC: [1, 0.93, 0.82],
  sunL: 1,
  skyA: [0.1, 0.26, 0.62],
  skyB: [0.5, 0.66, 0.86],
  stars: 0,
  cloud: 0.42,
  cloudC: [1, 1, 1],
  fog: 0.00011,
  g1: [0.13, 0.17, 0.055],
  g2: [0.24, 0.22, 0.1],
  rock: [0.27, 0.25, 0.23],
  relief: 1,
  snow: 0.35,
  lava: 0,
  green: 0.5,
  water: 0,
  waterC: [0.015, 0.06, 0.09],
  ice: 0,
  moonAz: -30,
  moonAlt: 32,
  moonR: 0.26,
  moonL: 0.25,
  meteors: 0,
  ash: 0,
  gal: 0,
  glow: [0, 0, 0],
};
export const look = (o: Partial<Look>, base = DAYLIGHT): Look => ({ ...base, ...o });
export function blend(a: Look, b: Look, k: number): Look {
  const o = {} as Record<string, unknown>;
  for (const n of Object.keys(a) as (keyof Look)[]) {
    const x = a[n],
      y = b[n];
    o[n] =
      typeof x === 'number'
        ? n === 'sunR' || n === 'moonR'
          ? Math.exp(Math.log(x) + (Math.log(y as number) - Math.log(x)) * k)
          : x + ((y as number) - x) * k
        : (x as C3).map((v, i) => v + ((y as C3)[i] - v) * k);
  }
  return o as unknown as Look;
}

/** Standing on the ground: mountains, water, sky and weather, for any age or world. */
export class Vista extends QuadStage {
  look: Look = DAYLIGHT;
  yaw = 0;
  pitch = 0.02;
  private yawT = 0;
  private pitchT = 0.02;
  private fovT = 62;
  sunDir = new THREE.Vector3();
  eye = 3.4;
  private map!: THREE.WebGLRenderTarget;
  shake = 0;
  still = 0;
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.camera.fov = 62;
    this.exposure = 1;
    this.bloom = 0.4;
    this.blend = 0.5;
    this.u.tSky.value = sky;
    const v3 = () => ({ value: new THREE.Vector3() }),
      f = (v = 0) => ({ value: v });
    Object.assign(this.u, {
      tH: { value: null },
      tNz: { value: null },
      uSun: v3(),
      uSunC: v3(),
      uSkyA: v3(),
      uSkyB: v3(),
      uCloudC: v3(),
      uG1: v3(),
      uG2: v3(),
      uRock: v3(),
      uWaterC: v3(),
      uGlow: v3(),
      uMoon: v3(),
      uSunR: f(),
      uSunL: f(1),
      uStars: f(),
      uCloud: f(),
      uFog: f(),
      uRelief: f(1),
      uSnow: f(),
      uLava: f(),
      uGreen: f(),
      uWater: f(),
      uIce: f(),
      uMoonR: f(0.005),
      uMoonL: f(),
      uMet: f(),
      uAsh: f(),
      uGal: f(),
      uNv: v3(),
      uNvC: v3(),
      uNvR: f(0),
      uNvB: f(0),
      uNvG: f(0),
      uNvL: f(0),
      uSh: f(0),
      uShA: f(0),
      uShC: v3(),
      uBurn: f(0),
    });
  }
  private ready() {
    if (this.map) return;
    const nz = noiseVolume(this.r);
    this.u.tNz.value = this.u.tN.value = nz;
    this.map = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
    const t = this.map.texture;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    const m = new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        vertexShader: QUAD_VERT,
        fragmentShader: `varying vec2 vUv; float h2(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*.1031+.07); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } vec2 g2(vec2 p,float n){ float a=h2(p,n)*6.28318; return vec2(cos(a),sin(a)); }
      float pn(vec2 p,float n){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(dot(g2(i,n),f),dot(g2(i+vec2(1,0),n),f-vec2(1,0)),u.x),mix(dot(g2(i+vec2(0,1),n),f-vec2(0,1)),dot(g2(i+1.,n),f-1.),u.x),u.y)*1.5; }
      float H(vec2 p){ float a=.5,s=0.,w=1.,f=4.; for(int i=0;i<8;i++){ float r=1.-abs(pn(p*f+float(i)*3.7*0.,f)); r*=r; s+=r*a*w; w=clamp(r*1.6,0.,1.); a*=.5; f*=2.; } return s; }
      float F(vec2 p){ float a=.5,s=0.,f=4.; for(int i=0;i<8;i++){ s+=a*pn(p*f,f); a*=.5; f*=2.; } return s*.5+.5; }
      void main(){ gl_FragColor=vec4(H(vUv),F(vUv),F(vUv+vec2(.37,.61)),1.); }`,
      }),
      q = new FullScreenQuad(m);
    this.r.setRenderTarget(this.map);
    q.render(this.r);
    this.r.setRenderTarget(null);
    m.dispose();
    this.u.tH.value = t;
    this.quad.material = this.material(SHADER);
  }
  async warm() {
    this.ready();
    const s = new THREE.Scene(),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quad.material as THREE.Material);
    q.frustumCulled = false;
    s.add(q);
    this.r.setRenderTarget(this.weave.target);
    const p = this.r.compileAsync(s, this.camera);
    this.r.setRenderTarget(null);
    await p.catch(() => {});
  }
  face(yaw: number, pitch: number, now = false) {
    this.yawT = yaw;
    this.pitchT = pitch;
    if (now) {
      this.yaw = yaw;
      this.pitch = pitch;
      this.fresh = true;
    }
  }
  drag(dx: number, dy: number) {
    const k = (this.camera.fov / innerHeight) * 0.0175;
    this.yawT += dx * k;
    this.pitchT = clamp(this.pitchT + dy * k, -1.1, 1.5);
    this.still = 0;
  }
  wheel(d: number) {
    this.fovT = clamp(this.fovT * Math.exp(d * 0.0009), 12, 82);
  }
  dir(az: number, alt: number, out = new THREE.Vector3()) {
    const a = rad(az),
      h = rad(alt);
    return out.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
  }
  update(dt: number, time: number) {
    this.ready();
    const L = this.look,
      u = this.u,
      e = 1 - Math.exp(-dt * 7),
      c = this.camera;
    this.yaw += (this.yawT - this.yaw) * e;
    this.pitch += (this.pitchT - this.pitch) * e;
    c.fov += (this.fovT - c.fov) * e;
    c.updateProjectionMatrix();
    this.still += dt;
    this.shake *= Math.exp(-dt * 1.2);
    c.position.set(0, 3 + this.eye, 0);
    c.rotation.set(
      this.pitch + Math.sin(time * 47) * this.shake * 0.004,
      this.yaw + Math.sin(time * 39) * this.shake * 0.004,
      Math.sin(time * 31) * this.shake * 0.003,
      'YXZ',
    );
    this.dir(L.sunAz, L.sunAlt, this.sunDir);
    u.uSun.value.copy(this.sunDir);
    this.dir(L.moonAz, L.moonAlt, u.uMoon.value);
    const s = (n: string, v: C3) => (u[n].value as THREE.Vector3).set(...v);
    s('uSunC', L.sunC);
    s('uSkyA', L.skyA);
    s('uSkyB', L.skyB);
    s('uCloudC', L.cloudC);
    s('uG1', L.g1);
    s('uG2', L.g2);
    s('uRock', L.rock);
    s('uWaterC', L.waterC);
    s('uGlow', L.glow);
    u.uSunR.value = rad(L.sunR);
    u.uSunL.value = L.sunL;
    u.uStars.value = L.stars;
    u.uCloud.value = L.cloud;
    u.uFog.value = L.fog;
    u.uRelief.value = L.relief;
    u.uSnow.value = L.snow;
    u.uLava.value = L.lava;
    u.uGreen.value = L.green;
    u.uWater.value = L.water;
    u.uIce.value = L.ice;
    u.uMoonR.value = rad(L.moonR);
    u.uMoonL.value = L.moonL;
    u.uMet.value = L.meteors;
    u.uAsh.value = L.ash;
    u.uGal.value = L.gal;
    this.aim(dt, time);
  }
}
const SHADER = /* glsl */ `
${FAST_NOISE.replace('#ifndef NZ_VOLUME\n#define NZ_VOLUME\nuniform highp sampler3D tNz;\n#endif', 'uniform highp sampler3D tNz;')}
uniform sampler2D tH; uniform vec3 uSun,uSunC,uSkyA,uSkyB,uCloudC,uG1,uG2,uRock,uWaterC,uGlow,uMoon,uNv,uNvC,uShC; uniform float uSunR,uSunL,uStars,uCloud,uFog,uRelief,uSnow,uLava,uGreen,uWater,uIce,uMoonR,uMoonL,uMet,uAsh,uGal,uNvR,uNvB,uNvG,uNvL,uSh,uShA,uBurn;
vec3 T2(vec2 p,float l){ return textureLod(tH,p,l).rgb; }
/** The same, turned, so that the grid of the noise never lines up with the view. */
vec3 T3(vec2 p,float l){ return textureLod(tH,mat2(.77,.638,-.638,.77)*p,l).rgb; }
/** Height of the ground. A flat meadow around us, a lake ahead, then hills and mountains. */
float land(vec2 p,float lod){ float d=length(p); vec3 a=T2(p/9200.+vec2(.13,.42),max(lod-3.4,0.)), b=T2(p/1500.+.3,max(lod-2.6,0.)); float far=smoothstep(420.,2600.,d), mid=smoothstep(40.,700.,d);
  float h=3.+pow(a.r,1.7)*1500.*uRelief*far+(b.r-.34)*95.*mid*(.35+.65*uRelief)+(b.g-.5)*9.*smoothstep(12.,120.,d); vec2 q=(p-vec2(-60.,-560.))/vec2(780.,430.); h-=30.*exp(-dot(q,q)*1.4)*smoothstep(18.,190.,d); return h; }
float fine(vec2 p,float t){ vec3 a=T3(p/118.,0.), b=T3(p/19.+.37,0.); float k=exp(-t*.012), m=exp(-t*.0016), tr=T2(p/310.+.17,0.).b; float c=T3(p/3.3+.61,0.).r; return ((a.r-.4)*2.4*m+(b.r-.4)*.62*k+(c-.4)*.12*exp(-t*.05)+uGreen*smoothstep(.40,.62,tr)*(T2(p/46.,0.).r*17.)*m*smoothstep(90.,420.,length(p)))*(.25+.75*smoothstep(6.,90.,length(p))); }
float hgt(vec2 p,float t){ return land(p,log2(1.+t*.004))+fine(p,t); }
vec3 nrm(vec2 p,float t){ float e=max(.03,t*.0016); return normalize(vec3(hgt(p-vec2(e,0.),t)-hgt(p+vec2(e,0.),t),2.*e,hgt(p-vec2(0.,e),t)-hgt(p+vec2(0.,e),t))); }
float hit(vec3 o,vec3 d,int n,float t){ float top=1560.*uRelief+90., was=t; for(int i=0;i<n;i++){ vec3 p=o+d*t; if(p.y>top&&d.y>0.) return -1.; float g=p.y-hgt(p.xz,t); if(g<.0012*t+.004){ float a=was,b=t; for(int k=0;k<6;k++){ float m=(a+b)*.5; vec3 q=o+d*m; if(q.y-hgt(q.xz,m)<.0008*m) b=m; else a=m; } return b; } was=t; t+=max(g*.42,.012+t*(n<60?.10:t<700.?.034:.0095)); if(t>16000.) return -1.; } return d.y<0.?t:-1.; }
vec3 disc(vec3 d,vec3 c,float r,out float in1){ float a=acos(clamp(dot(d,c),-1.,1.)); in1=1.-smoothstep(r-.0012,r+.0006,a); return vec3(a/r); }
vec3 sky2(vec3 d){
  float y=max(d.y,0.), mu=max(dot(d,uSun),0.), up=pow(y,.42); vec3 c=mix(uSkyB,uSkyA,up); float low=exp(-max(uSun.y,0.)*5.)*smoothstep(-.35,-.02,uSun.y);
  c+=uSunC*uSunL*(pow(mu,8.)*.16+pow(mu,120.)*.35)*(.4+.6*exp(-y*2.))*step(uSunR,.2); c+=vec3(1.,.38,.10)*low*exp(-y*6.)*pow(mu*.5+.5,3.)*.75*uSunL; c+=uGlow*exp(-y*5.);
  // Stars, and the light of a new one
  float dark=uStars; if(dark>.001) c+=sky(d)*dark*smoothstep(0.,.12,d.y)*3.;
  if(uGal>.001){ vec3 g=normalize(vec3(-.16,.40,-.90)), e1=normalize(cross(g,vec3(.35,1.,.1))), e2=cross(g,e1); vec2 q=vec2(dot(d,e1),dot(d,e2)*2.7); float r=length(q)/.42, a=atan(q.y,q.x); if(dot(d,g)>0.&&r<2.2){ float arm=.5+.5*cos(a*2.-log(r+.05)*5.2), n=gnoise(vec3(q*30.,1.))+.6*gnoise(vec3(q*84.,3.)); vec3 k=vec3(1.,.82,.58)*exp(-r*r*26.)*1.5+vec3(1.,.86,.70)*exp(-r*4.2)*.55+mix(vec3(.85,.80,.78),vec3(.55,.70,1.),smoothstep(.2,.9,r))*exp(-r*2.4)*(.25+.9*arm*arm)*(.75+n)*.55; k*=1.-.65*smoothstep(.1,.5,n+arm*.3-.25)*smoothstep(.08,.3,r); c+=k*uGal*(1.+.0*r)*smoothstep(0.,.1,d.y); } }
  float in1; vec3 s;
  // The Moon, lit by the Sun
  if(uMoonL>.001){ s=disc(d,uMoon,uMoonR,in1); if(in1>0.){ vec3 e1=normalize(cross(vec3(0.,1.,0.),uMoon)), e2=cross(uMoon,e1); vec2 q=vec2(dot(d,e1),dot(d,e2))/sin(uMoonR); float z=sqrt(max(1.-dot(q,q),0.)); vec3 n=normalize(e1*q.x+e2*q.y-uMoon*z); float l=max(dot(n,normalize(uSun+vec3(0.,.12,0.))),0.); float ma=smoothstep(-.12,.22,fbm(vec3(q*1.7,4.),4)), cr=gnoise(vec3(q*9.,2.))+.5*gnoise(vec3(q*22.,7.)); vec3 k=mix(vec3(.30),vec3(.62,.60,.57),ma)*(1.+cr*.28)*(pow(l,.7)+.012); c=mix(c,c*.86+k*uMoonL*3.2,in1); } }
  // The Sun
  s=disc(d,uSun,uSunR,in1); if(in1>0.){ float m=sqrt(max(1.-s.x*s.x,0.)); float gr=uSunR>.06?.55+1.1*fbm(d*7.+uTime*.006,5)+.35*gnoise(d*46.+uTime*.02):0.; vec3 k=uSunR>.06?uSunC*(.32+.75*m)*(.7+gr*1.1)*mix(1.5,.62,smoothstep(.3,.8,uSunR)):uSunC*26.*(.45+.55*m)*step(.02,uSunL); c=mix(c,k+c*.2,in1*smoothstep(-.02,.012,d.y+uSunR*2.)); } if(uSunR>.06) c+=uSunC*.55*exp(-max(s.x-1.,0.)*5.)*(1.-in1);
  // The exploding star: disc, glare, and the cloud it leaves
  if(uNvB>0.||uNvG>0.){ float a=acos(clamp(dot(d,uNv),-1.,1.)); if(uNvR>0.){ float x=a/uNvR, m=sqrt(max(1.-x*x,0.)), e=smoothstep(uNvR+.0006,uNvR-.0006,a); float g=.75+.9*fbm(d/uNvR*.9+uTime*.01,4); c=mix(c,uNvC*uNvB*(.3+.8*m)*g,e); } vec2 q=vec2(dot(d,normalize(cross(uNv,vec3(0.,1.,0.)))),dot(d,normalize(cross(uNv,cross(uNv,vec3(0.,1.,0.)))))); float ray=pow(max(abs(q.x)*0.+exp(-abs(q.y)*220.)*exp(-abs(q.x)*9.)+exp(-abs(q.x)*220.)*exp(-abs(q.y)*9.),0.),1.); c+=uNvC*uNvG*(.000035/(a*a+.000009)+.010/(a+.02)*.55+ray*.7)*(.35+.65*step(0.,d.y)); }
  if(uShA>.001){ float a=acos(clamp(dot(d,uNv),-1.,1.))/uSh; if(a<1.25){ vec3 w=d*(9./max(uSh,.02)); float n=fbm(w,5); float fil=exp(-pow(gnoise(w*1.4+n*.8)/.026,2.))+.8*exp(-pow(gnoise(w*3.1-n)/.030,2.)); float sh=smoothstep(1.12,.86,a+n*.22)*(.3+.9*smoothstep(.35,.95,a)); float hue=gnoise(w*.7+9.); c+=mix(mix(uShC,vec3(.25,.75,1.),smoothstep(-.1,.28,hue)),vec3(1.,.30,.18),smoothstep(.05,.35,-hue))*(fil*.9+.12)*sh*uShA; } }
  // Falling stones
  if(uMet>0.) for(int i=0;i<7;i++){ float fi=float(i), sp=1.6+h1(fi*7.7)*2.2, k=uTime/sp+fi*.37, id=floor(k), f=fract(k); if(h1(id*3.1+fi*17.)>uMet) continue; vec3 r=h3(vec3(id,fi,3.)); vec3 A0=normalize(vec3(r.x*2.4-1.2,.55+r.y*.5,-1.+r.z*.9)), Di=normalize(vec3(-.55+r.z*.3,-.75,.10)); vec3 h=normalize(A0+Di*f*.75), w=d-h; float al=-dot(w,Di); vec3 pr=w+Di*al; float wd=length(pr); float tail=step(0.,al)*exp(-al*(9.-4.*uMet))*exp(-wd*wd/(2e-6+al*al*.0006)); float fd=smoothstep(0.,.1,f)*smoothstep(1.,.75,f)*step(0.,d.y); c+=(vec3(1.,.62,.28)*tail*1.6+vec3(1.,.93,.8)*exp(-dot(w,w)*60000.)*6.)*fd; }
  // Clouds
  if(uCloud>.01&&d.y>.004){ vec2 q=d.xz/(d.y+.10)*1.25+vec2(uTime*.0035,0.); float n=fbm(vec3(q,1.3),5)+.10*fbm(vec3(q*5.,uTime*.01),3); float den=smoothstep(.34-uCloud*.62,.62-uCloud*.42,n+.10); float th=fbm(vec3(q+uSun.xz*.09/(max(uSun.y,.1)+.2),1.3),4); float li=clamp(.85-(th-n)*-1.4-den*.35,.25,1.3); vec3 k=uCloudC*(uSkyA*.45+uSkyB*.35+uSunC*uSunL*li*(.55+.9*pow(mu,6.))*step(-.1,uSun.y))+uNvC*uNvL*.12*li+uGlow*(.5+.5*exp(-d.y*3.)); c=mix(c,k,den*.92*smoothstep(.004,.09,d.y)); }
  if(uAsh>0.){ float n=fbm(d*2.2+vec3(uTime*.012,0.,0.),4); c=mix(c,vec3(.10,.065,.045)*(.6+n)+uGlow*.6,uAsh*(.75+.25*n)); }
  return c; }
float shade(vec3 p,vec3 L){ if(L.y<-.02) return 0.; float t=2.,s=1.; for(int i=0;i<14;i++){ vec3 q=p+L*t; float g=q.y-land(q.xz,3.); s=min(s,.5+.5*g/(t*.035)); if(s<0.) return 0.; t*=1.62; } return smoothstep(0.,1.,clamp(s,0.,1.)); }
vec3 ground(vec3 p,vec3 d,float t){
  vec3 n=nrm(p.xz,t), m=T2(p.xz/210.+.11,log2(1.+t*.01)), m2=T3(p.xz/11.,log2(1.+t*.09)), m3=T3(p.xz/1.9+.2,log2(1.+t*.6)); float up=n.y, h=p.y; vec3 c=mix(uG1,uG2,clamp((m.b-.5)*3.2+.45+(m2.g-.5)*1.1,0.,1.))*(.22+.95*m2.r+1.05*m3.r);
  float rk=smoothstep(.86,.62,up+(m2.r-.4)*.18); c=mix(c,uRock*(.45+1.1*m2.r*m.r+.35*m3.r),max(rk,smoothstep(420.,760.,h+(m.r-.4)*260.)*step(uLava,.5))); float tr=T2(p.xz/310.+.17,0.).b; c=mix(c,vec3(.030,.055,.018)*(.6+.9*m2.r),uGreen*smoothstep(.42,.58,tr)*smoothstep(90.,320.,length(p.xz))*(1.-smoothstep(300.,520.,h))*.9);
  float sho=smoothstep(uWater+2.4,uWater+.1,h)*step(uIce,.6)*step(uLava,.3); c=mix(c,mix(vec3(.30,.24,.16),uRock,.4)*(.6+.6*m2.r),sho*.8);
  float sn=max(smoothstep(mix(1300.,240.,uSnow),mix(1500.,420.,uSnow),h+(m.r-.4)*300.)*step(.01,uSnow),uIce*smoothstep(.15,.6,uIce*1.2+(m.b-.5)*.8))*smoothstep(.55,.80,up+.08*m2.r); c=mix(c,vec3(.80,.86,.93)*(.82+.25*m2.r),sn);
  float sh=shade(p+n*.4,uSun), l=max(dot(n,uSun),0.); float big=smoothstep(.05,.6,uSunR); l=mix(l,.35+.65*max(up*.5+dot(n,uSun)*.5,0.),big); sh=mix(sh,1.,big*.8); vec3 amb=mix(uSkyB,uSkyA,.5+.5*n.y)*(.55+.45*up); vec3 e=uSunC*uSunL*l*sh*1.55+amb*.62+uMoonL*.012*vec3(.6,.7,1.)*max(dot(n,uMoon),0.)*step(uSun.y,0.);
  if(uNvL>.0001) e+=uNvC*uNvL*(max(dot(n,uNv),0.)*shade(p+n*.4,uNv)+.10); if(uGlow.r+uGlow.g>.001) e+=uGlow*.6; vec3 o=c*e+sn*uSunC*uSunL*sh*.05*pow(m3.r,6.)*3.;
  if(uLava>0.||uBurn>0.){ float k=max(uLava,uBurn); float f=T2(p.xz/260.+uTime*.00004,log2(1.+t*.008)).g, g=T2(p.xz/38.+vec2(uTime*.0002,0.),log2(1.+t*.05)).b; float cr=exp(-pow((f-.5)/(.008+.012*k),2.))+.7*exp(-pow((g-.5)/(.007+.011*k),2.))*exp(-t*.0012); float pool=smoothstep(12.+k*6.,2.6,h)*k*smoothstep(30.,140.,length(p.xz)); float a=clamp(cr*k*1.2+pool*smoothstep(.47,.60,g+.5*(f-.5))*.7,0.,1.6)*(1.-smoothstep(160.,700.,h)*.85); o+=mix(vec3(.9,.06,.004),vec3(1.,.55,.14),smoothstep(.45,1.3,a))*a*1.25; }
  return o; }
void main(){
  vec3 d=ray(), o=uCam; float t=hit(o,d,330,.6*(1.+ign()*.04)), tw=-1.; bool wet=uLava<.6&&uWater>-8.; if(wet&&d.y<0.) tw=(uWater-o.y)/d.y; vec3 c, hz=mix(uSkyB,uSkyA,.12)+uGlow*.8+uNvC*uNvL*.05; float dist=t;
  if(tw>0.&&(t<0.||tw<t)&&tw<15000.){ vec3 p=o+d*tw; dist=tw; float k=exp(-tw*.004); vec2 w=(T2(p.xz/31.+uTime*.0042,log2(1.+tw*.05)).gb-.5)*.20+(T2(p.xz/7.3-uTime*.011,log2(1.+tw*.2)).gb-.5)*.16*k; w*=(1.-uIce)*(.25+.75*k); vec3 n=normalize(vec3(w.x,1.,w.y)); vec3 r=reflect(d,n); r.y=max(abs(r.y),.004); float F=.025+.975*pow(max(1.-max(dot(n,-d),0.),0.),5.); float rt=hit(p+vec3(0.,.3,0.),r,56,8.); vec3 R=sky2(r); if(rt>0.){ vec3 q=p+r*rt; vec3 g=ground(q,r,rt+tw); R=mix(hz,g,exp(-(rt+tw)*uFog*1.2)); }
    float dep=uWater-land(p.xz,0.); vec3 body=uWaterC*(uSunC*uSunL*max(uSun.y,.05)*1.8+uSkyA*.8+uNvC*uNvL*.5+.01); body=mix(ground(vec3(p.x,uWater-dep*.2,p.z),d,tw)*.7,body,clamp(dep*.28,0.,1.)); c=mix(body,R,F); vec3 H=normalize(uSun-d); c+=uSunC*uSunL*pow(max(dot(n,H),0.),420.)*3.*step(0.,uSun.y)*step(uSunR,.05); if(uNvL>0.) c+=uNvC*uNvL*pow(max(dot(n,normalize(uNv-d)),0.),260.)*2.5;
    if(uIce>.02){ vec3 a=T2(p.xz/88.,log2(1.+tw*.02)), b=T2(p.xz/13.+.4,log2(1.+tw*.12)); float cr=exp(-pow((a.g-.5)/.010,2.))*.8+exp(-pow((b.g-.5)/.012,2.))*.4*k; vec3 i=mix(vec3(.62,.78,.88),vec3(.88,.93,.97),smoothstep(.3,.6,a.b+b.r*.3))*(1.-cr*.45); i*=uSunC*uSunL*max(uSun.y,.1)*1.5+uSkyA*.5+uSkyB*.35+uNvC*uNvL*.8; c=mix(c,i*.95+R*F*.3,smoothstep(.0,.5,uIce+(a.b-.5)*.6)); } }
  else if(t>0.) c=ground(o+d*t,d,t); else { c=sky2(d); dist=-1.; }
  if(dist>0.){ float f=1.-exp(-dist*uFog*(1.+uAsh*3.)*exp(-max(o.y+d.y*dist,0.)*.0011)); vec3 fc=mix(hz,sky2(normalize(vec3(d.x,max(d.y,.02),d.z)))*.9,.5*step(uSunR,.2)); fc+=uSunC*uSunL*pow(max(dot(d,uSun),0.),6.)*.22*step(uSunR,.2); c=mix(c,fc,clamp(f,0.,1.)); }
  if(uAsh>.0) c*=1.-uAsh*.35;
  gl_FragColor=vec4(clamp(c,0.,60.),uAlpha); }`;
