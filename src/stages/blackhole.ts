import * as THREE from 'three';
import { Interleave } from '../lib/interleave';
import { frameSize } from '../lib/upscale';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Stage } from '../lib/pipeline';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { Sky } from '../lib/sky';
import { galacticFrame } from '../lib/astro';
import { HOLES, type HoleDef } from '../data/blackholes';

const { clamp, smoothstep } = THREE.MathUtils;
const VERT = `varying vec2 vUv; uniform vec2 uJit; void main(){ vUv=uv+uJit; gl_Position=vec4(position.xy,1.,1.); }`;

type Path = HoleDef['path'] | 'fall';
/** Light is traced backwards from the eye. All lengths are in units of the hole's Schwarzschild radius. */
const FRAG = (path: Path) => /* glsl */ `
precision highp float; precision highp int;
varying vec2 vUv; uniform samplerCube tSky; uniform vec3 uCam; uniform mat3 uInv; uniform vec2 uTan; uniform float uTime,uShift,uJet,uSpiral,uHot,uTorus,uBubble,uCrowd,uDim,uSkyK; uniform mat3 uTurn; uniform vec4 uDisc,uStar; uniform vec3 uStarC; uniform int uSteps; ${FAST_NOISE}
#define SPIN .49
vec3 heat(float x){ return mix(mix(vec3(1.,.16,.02),vec3(1.,.56,.2),smoothstep(0.,.5,x)),mix(vec3(1.,.86,.66),vec3(.70,.84,1.),smoothstep(1.,1.8,x)),smoothstep(.4,1.05,x)); }
/** Hot gas in the plane y=0. g = how much motion and gravity shift its light. */
vec4 gas(vec3 p,float g,float r0,float r1,float gain){ float r=length(p.xz); if(r<r0||r>r1) return vec4(0.);
  float w=1./pow(r,1.5), a=atan(p.z,p.x), n=0.;
  // Two noise layers fade in and out, so that the shear never winds up.
  for(int i=0;i<2;i++){ float ph=fract(uTime*.05+float(i)*.5), k=1.-abs(ph*2.-1.), th=a-w*(ph*20.)*2.6; vec2 c=vec2(cos(th),sin(th)); n+=k*(fbm(vec3(c*r*.75,r*1.9+float(i)*9.),5)*1.3+.5*gnoise(vec3(c*2.,r*7.))); }
  float e=smoothstep(r0,r0*1.28,r)*(1.-smoothstep(r1*.5,r1,r)), I=pow(r0*1.18/r,2.1)*max(.55+n*1.15,.03)*e;
  if(uSpiral>.01){ float s=.5+.5*cos(2.*a*step(uSpiral,1.)+a*step(1.,uSpiral)+log(r)*4.2-uTime*.35); I*=mix(1.,.25+1.9*pow(s,5.),min(uSpiral*.6,.85)*smoothstep(r0*1.2,r1*.5,r)); I+=max(uSpiral-1.,0.)*pow(s,16.)*(.55+n*.5)*smoothstep(r0*1.6,r1*.4,r)*(1.-smoothstep(r1*.8,r1,r))*.42; }
  return vec4(heat(pow(r0*1.22/r,.75)*g*g*uDisc.w*.98)*I*g*g*g*3.4*gain,clamp(I*1.6,0.,.94)); }
float shiftG(vec3 p,vec3 d){ float r=length(p.xz), b=sqrt(.5/max(r-1.,.6)); vec3 v=normalize(vec3(-p.z,0.,p.x)); return sqrt(max(1.-1.5/r,.02))/(1.+b*dot(d,v)); }
/** Light given off along a short step from p to q: jets, dust, glow. */
vec4 haze(vec3 p,vec3 d,float s){ vec3 c=vec3(0.); float a=0., r=length(p), y=abs(p.y);
  if(uDisc.z>0.) c+=vec3(1.,.5,.2)*exp(-y*1.6)*.0022/(1.+r*r*.05)*uDisc.z;
  if(uJet>.01&&y>.8){ float w=.22+.085*y, x=length(p.xz)/w; if(x<3.){ float n=.55+.9*gnoise(vec3(p.xz/w*1.3,y*.45-uTime*1.4))+.5*gnoise(vec3(p.xz/w*2.7,y*1.3-uTime*3.)); float side=p.y>0.?1.:.35; c+=vec3(.42,.62,1.)*(exp(-x*x*2.2)+.7*exp(-pow((x-.85)/.28,2.)))*max(n,.05)*exp(-y*.055)*smoothstep(.8,2.2,y)*uJet*side*.17/(.6+w*.6); } }
  if(uTorus>.5){ float R=length(p.xz); float q=length(vec2((R-25.)*.75,p.y*.8)); if(q<9.5){ float n=fbm(vec3(p*.16+vec3(0.,uTime*.01,0.)),4); float de=smoothstep(8.,3.,q-n*7.); a+=de*.22; c+=(vec3(1.,.40,.12)*.9/(1.+pow(max(R-15.,0.)*.22,2.))+vec3(.05,.02,.012))*de*.17*(.6+n); } }
  if(uHot>.5){ float n=.7+.7*gnoise(p/r*3.5+vec3(0.,r*1.4-uTime*2.4,0.)); float ray=pow(max(gnoise(p/r*7.+uTime*.25)*1.9+.25,0.),2.); c+=mix(vec3(.55,.75,1.),vec3(.75,.45,1.),smoothstep(1.5,6.,r))*(.55*n/(r*r*r*.6+.15)+ray*.11/(r*r*.35+.6))*smoothstep(1.,1.5,r)*(.85+.25*sin(uTime*7.)); }
  if(uBubble>.5){ vec3 u=p/r; float n=fbm(u*2.4+vec3(0.,r*.55-uTime*.55,0.),4); float ray=pow(max(gnoise(u*5.5+uTime*.07)*1.7+.35,0.),2.4); c+=mix(vec3(1.,.95,.86),mix(vec3(.55,.72,1.),vec3(.85,.42,.82),smoothstep(3.,8.,r)),smoothstep(1.2,3.6,r))*(max(.35+n*1.5,0.)*.75/(r*r*.7+.3)+ray*.16*exp(-r*.24)); }
  return vec4(c*s,a*s); }
/** The companion star: returns distance along the step, or -1. */
float hitStar(vec3 p,vec3 d,float s){ if(uStar.w<=0.) return -1.; vec3 o=p-uStar.xyz; float b=dot(o,d), c=dot(o,o)-uStar.w*uStar.w; if(b>0.&&c>0.) return -1.; float h=b*b-c; if(h<0.) return -1.; float t=-b-sqrt(h); return t>=0.&&t<=s?t:-1.; }
vec3 starFace(vec3 q,vec3 d){ vec3 n=(q-uStar.xyz)/uStar.w; float mu=max(dot(n,-d),0.), f=fbm(n*4.5+vec3(0.,uTime*.02,0.),4), g=fbm(n*13.+uTime*.03,3); return uStarC*(.35+.65*pow(mu,.6))*(1.+f*.9+g*.6)*1.4; }
vec3 far(vec3 d){ vec3 e=uTurn*d; vec3 bg=textureLod(tSky,vec3(-e.x,e.yz),0.).rgb*uSkyK;
  if(uCrowd>.01){ for(int i=0;i<16;i++){ float f=float(i), th=uTime*(.03+.013*fract(f*.77))*(fract(f*.31)>.5?1.:-1.)+f*1.9; vec3 o=normalize(vec3(cos(th),(fract(f*.53)-.5)*1.7+.2*sin(th*.9+f),sin(th))); float m=max(dot(d,o),0.); bg+=mix(vec3(.65,.8,1.),vec3(1.,.72,.45),fract(f*.37))*(pow(m,60000.)*30.+pow(m,3000.)*.3)*uCrowd; } }
  return bg; }
vec2 sunHalo(vec3 o,vec3 d){ vec3 v=uStar.xyz-o; float t=dot(v,d); return vec2(length(v-d*t)/max(uStar.w,.01),t); }
#define OUT 27.
void main(){
  vec3 d=normalize(uInv*vec3((vUv*2.-1.+vec2(uShift*2.,0.))*uTan,-1.)), p=uCam, col=vec3(0.); float T=1., gEnd=1.; bool in_=false;
  float reach=uTorus>.5?38.:max(OUT,uStar.w>0.?length(uStar.xyz)+uStar.w+1.:0.); reach=max(reach,uJet>.01?34.:0.);
  ${path !== 'fall' ? 'float b=dot(p,d), far0=length(p); if(far0>reach&&b<0.){ float q=b*b-far0*far0+reach*reach; if(q>0.) p+=d*(-b-sqrt(q)); }' : ''}
${
  path === 'plain'
    ? /* glsl */ `
  float h2=dot(cross(p,d),cross(p,d));
  for(int i=0;i<uSteps;i++){ float r=length(p); if(r<1.01){ in_=true; break; } if(r>reach+.5&&dot(p,d)>0.) break;
    float s=clamp((r-.95)*.11,.018,uTorus>.5?1.4:1.1); if(uJet>.01||uTorus>.5||uBubble>.5||uHot>.5) s*=.86; vec3 q=p+d*s; vec3 nd=normalize(d); float st=hitStar(p,nd,s*1.05); if(st>=0.){ col+=T*starFace(p+nd*st,nd); T=0.; break; }
    d+=-1.5*h2*q/pow(max(dot(q,q),.8),2.5)*s; // null geodesic around a hole that does not spin
    if(p.y*q.y<0.&&uDisc.z>0.){ vec3 m=mix(p,q,p.y/(p.y-q.y)); vec4 c=gas(m,shiftG(m,normalize(d)),uDisc.x,uDisc.y,uDisc.z); col+=T*c.rgb; T*=1.-c.a; if(T<.02) break; }
    vec4 z=haze(q,d,s); col+=T*z.rgb; T*=exp(-z.a); p=q; }
  d=normalize(d);`
    : ''
}
${
  path === 'spin'
    ? /* glsl */ `
  // Kerr black hole in Kerr-Schild coordinates, M = 1/2, axis along y. The Hamiltonian is differentiated numerically.
  #define KG(X,G,L,F) { float R2=dot(X,X)-SPIN*SPIN; float r2=.5*(R2+sqrt(R2*R2+4.*SPIN*SPIN*(X).y*(X).y)); float r_=sqrt(max(r2,1e-4)); F=r2*r_/(r2*r2+SPIN*SPIN*(X).y*(X).y+1e-5); L=vec3((r_*(X).x-SPIN*(X).z)/(r2+SPIN*SPIN),(X).y/r_,(r_*(X).z+SPIN*(X).x)/(r2+SPIN*SPIN)); G=r_; }
  vec3 k=-d, l; float f,rr; KG(p,rr,l,f) float lk=dot(l,k), qa=1.-f*lk*lk, qb=-f*lk, qc=-1.-f, sc=(-qb+sqrt(qb*qb-qa*qc))/qa; vec3 P=k*sc; float Lz=p.z*P.x-p.x*P.z; const float RP=.602;
  for(int i=0;i<uSteps+70;i++){ KG(p,rr,l,f) if(rr<RP*1.012){ in_=true; break; } float r=length(p); vec3 dn=-normalize(P); if(r>reach+.5&&dot(p,dn)>0.) break; if(dot(P,P)>900.){ in_=true; break; }
    float s=clamp((rr-RP*.96)*.105,.008,1.); float W=1.+dot(l,P); vec3 v=P-f*W*l;
    float e=.004+.004*r, h0=f*W*W; vec3 g; { vec3 L1; float F1,R1; vec3 X=p+vec3(e,0.,0.); KG(X,R1,L1,F1) float w=1.+dot(L1,P); g.x=F1*w*w; X=p+vec3(0.,e,0.); KG(X,R1,L1,F1) w=1.+dot(L1,P); g.y=F1*w*w; X=p+vec3(0.,0.,e); KG(X,R1,L1,F1) w=1.+dot(L1,P); g.z=F1*w*w; } g=(g-h0)/e*.5;
    vec3 q=p-v*s; P-=g*s;
    if(p.y*q.y<0.){ vec3 m=mix(p,q,p.y/(p.y-q.y)); float R=sqrt(max(dot(m.xz,m.xz)-SPIN*SPIN,.01)); if(R>uDisc.x&&R<uDisc.y){ float O=1./(pow(R,1.5)*1.41421+SPIN), gtt=-(1.-1./R), gtp=-SPIN/R, gpp=R*R+SPIN*SPIN+SPIN*SPIN/R; float ut=1./sqrt(max(-(gtt+2.*O*gtp+O*O*gpp),.004)); float gs=1./max(ut*(1.-O*Lz),.05); vec4 c=gas(vec3(m.x,0.,-m.z)*(R/length(m.xz)),min(gs,2.2),uDisc.x,uDisc.y,uDisc.z); col+=T*c.rgb; T*=1.-c.a; if(T<.02) break; } }
    vec4 z=haze(q,d,s); col+=T*z.rgb; T*=exp(-z.a); p=q; }
  d=-normalize(P);`
    : ''
}
${
  path === 'pair'
    ? /* glsl */ `
  // Two holes of half the mass each. Their pulls are simply added, which is close but not exact.
  float ph=uTime*.32; vec3 A=vec3(cos(ph),0.,sin(ph))*3.3, B=-A;
  for(int i=0;i<uSteps+40;i++){ vec3 a=p-A,b2=p-B; float ra=length(a),rb=length(b2),r=length(p); if(ra<.52||rb<.52){ in_=true; break; } if(r>reach+.5&&dot(p,d)>0.) break;
    float s=clamp((min(ra,rb)-.48)*.12,.014,1.); vec3 q=p+d*s; vec3 qa=q-A,qb=q-B, ca=cross(a,d), cb=cross(b2,d); d+=(-.75*dot(ca,ca)*qa/pow(max(dot(qa,qa),.2),2.5)-.75*dot(cb,cb)*qb/pow(max(dot(qb,qb),.2),2.5))*s;
    if(p.y*q.y<0.){ vec3 m=mix(p,q,p.y/(p.y-q.y)), dn=normalize(d); vec4 c=vec4(0.); vec3 ma=m-A, mb=m-B; float R=length(m.xz); if(length(ma.xz)<2.5) c=gas(ma*2.,shiftG(ma*2.,dn),2.6,5.,uDisc.z*1.15); else if(length(mb.xz)<2.5) c=gas(mb*2.,shiftG(mb*2.,dn),2.6,5.,uDisc.z*1.15); else { c=gas(m*.42,shiftG(m,dn),2.6,uDisc.y*.42,uDisc.z*.55); float an=atan(m.z,m.x)-ph; float st=exp(-pow((R-3.2-1.35*mod(an*.5/3.14159*2.+8.,1.)*3.)/.34,2.))*smoothstep(6.8,5.5,R); c.rgb+=vec3(1.,.5,.2)*st*.5; c.a=max(c.a,st*.4); } col+=T*c.rgb; T*=1.-c.a; if(T<.02) break; }
    vec4 z=haze(q,d,s); col+=T*z.rgb*.6; p=q; }
  d=normalize(d);`
    : ''
}
${
  path === 'fall'
    ? /* glsl */ `
  // The eye falls freely from far away (Gullstrand-Painleve coordinates), so this stays correct right through the horizon.
  vec3 P=-d; float r=length(p), pt=-1.+dot(p,P)*pow(r,-1.5);
  for(int i=0;i<uSteps+90;i++){ r=length(p); float i15=pow(r,-1.5), vp=-dot(p,P)*i15, W=-(pt+vp); if(W>70.||r<.012){ in_=true; break; } vec3 X=P-W*p*i15; vec3 dn=-normalize(P); if(r>27.5&&dot(p,X)<0.) break;
    float s=clamp(r*.085,.002,1.1)/max(length(X),.35); vec3 g=-P*i15+1.5*dot(p,P)*p*i15/(r*r); vec3 q=p-X*s; P+=W*g*s;
    if(p.y*q.y<0.&&uDisc.z>0.){ vec3 m=mix(p,q,p.y/(p.y-q.y)); float R=length(m.xz); if(R>uDisc.x&&R<uDisc.y){ float gs=min(shiftG(m,dn)/max(-pt,.12),2.4); vec4 c=gas(m,gs,uDisc.x,uDisc.y,uDisc.z); col+=T*c.rgb; T*=1.-c.a; if(T<.02) break; } }
    p=q; if(i==uSteps+89&&r<3.) in_=true; }
  d=-normalize(P); gEnd=clamp(pow(1./max(-pt,.15),2.4),.02,7.);`
    : ''
}
  if(!in_&&T>.02){ vec3 bg=far(d);
    ${path === 'plain' ? 'if(uStar.w>0.){ vec2 h=sunHalo(p,d); if(h.y>0.) { if(h.x<1.) bg=starFace(uStar.xyz-d*uStar.w,d); else bg+=uStarC*(.20*exp(-(h.x-1.)*2.6)+.03/(h.x*h.x)); } }' : ''}
    col+=T*bg*gEnd; }
  gl_FragColor=vec4(min(max(col,0.)*uDim,60.),0.); }`;

/** Black holes of every kind. Light paths are integrated around the hole, so the sky and disc bend as they should. */
export class BlackHole implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(48, 1, 0.1, 10);
  exposure = 1;
  bloom = 0.42;
  resolution = 0.75;
  shift = 0;
  shiftGoal = 0;
  dist = 90;
  distTarget = 21;
  def: HoleDef = HOLES[0];
  onLeave: () => void = () => {};
  /** Falling in: distance from the centre in units of the horizon, or −1. */
  fall = -1;
  onFallen: () => void = () => {};
  private fallV = 0;
  private fallT = 0;
  private fell = false;
  private lookX = 0;
  private lookY = 0;
  private yaw = 0.3;
  private pitch = 0.13;
  private yawV = 0;
  private pitchV = 0;
  private weave = new Interleave();
  private shown: THREE.IUniform = { value: null };
  private u = {
    uTurn: { value: new THREE.Matrix3() },
    uJit: { value: new THREE.Vector2() },
    tSky: { value: null as THREE.CubeTexture | null },
    tNz: { value: null as THREE.Texture | null },
    uCam: { value: new THREE.Vector3() },
    uInv: { value: new THREE.Matrix3() },
    uTan: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uShift: { value: 0 },
    uSteps: { value: 190 },
    uJet: { value: 0 },
    uSpiral: { value: 0 },
    uHot: { value: 0 },
    uTorus: { value: 0 },
    uBubble: { value: 0 },
    uCrowd: { value: 0 },
    uDim: { value: 1 },
    uSkyK: { value: 1 },
    uDisc: { value: new THREE.Vector4(2.7, 13, 1, 1) },
    uStar: { value: new THREE.Vector4() },
    uStarC: { value: new THREE.Vector3(1, 1, 1) },
  };
  private mats = new Map<Path, THREE.ShaderMaterial>();
  private quad = new FullScreenQuad();
  private core: THREE.CubeTexture;
  private mat(p: Path) {
    let m = this.mats.get(p);
    if (!m)
      this.mats.set(
        p,
        (m = new THREE.ShaderMaterial({
          uniforms: this.u,
          vertexShader: VERT,
          depthTest: false,
          depthWrite: false,
          fragmentShader: FRAG(p),
        })),
      );
    return m;
  }

  constructor(
    renderer: THREE.WebGLRenderer,
    private field: THREE.CubeTexture,
  ) {
    this.u.tNz.value = noiseVolume(renderer);
    const show = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { t: this.shown },
        vertexShader: VERT,
        fragmentShader: `varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor=vec4(texture2D(t,vUv).rgb,1.); }`,
      }),
    );
    show.frustumCulled = false;
    this.scene.add(show);
    // The crowded star field of the galactic centre, baked once.
    const room = new THREE.Scene(),
      sky = new Sky(),
      n = 26000,
      pos = new Float32Array(n * 3),
      c = new Float32Array(n * 3);
    sky.uniforms.uGain.value = 1.6;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832,
        y = (Math.random() + Math.random() + Math.random() - 1.5) * 0.75,
        q = Math.sqrt(Math.max(0, 1 - y * y)),
        m = 0.05 + 1.6 * Math.pow(Math.random(), 11);
      pos.set([Math.cos(a) * q * 5, y * 5, Math.sin(a) * q * 5], i * 3);
      c.set(Math.random() < 0.25 ? [0.7 * m, 0.82 * m, 1.1 * m] : [1.1 * m, 0.78 * m, 0.5 * m], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    room.add(
      sky,
      new THREE.Points(
        g,
        new THREE.PointsMaterial({
          size: 2.4,
          sizeAttenuation: false,
          vertexColors: true,
          blending: THREE.AdditiveBlending,
          depthTest: false,
        }),
      ),
    );
    const cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType });
    this.core = cube.texture as unknown as THREE.CubeTexture;
    this.show('sgra');
    void sky.loaded.then(() => new THREE.CubeCamera(0.1, 100, cube).update(renderer, room));
  }

  /** Compiles the shader for one kind without showing it. */
  async ready(id: string, r: THREE.WebGLRenderer, falling = false) {
    const s = new THREE.Scene(),
      q = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        this.mat(falling ? 'fall' : HOLES.find((h) => h.id === id)!.path),
      );
    q.frustumCulled = false;
    s.add(q);
    r.setRenderTarget(this.weave.target);
    const p = r.compileAsync(s, this.camera);
    r.setRenderTarget(null);
    await p.catch(() => {});
  }
  show(id: string) {
    const d = (this.def = HOLES.find((h) => h.id === id)!),
      u = this.u;
    this.fall = -1;
    u.uDim.value = 1;
    this.quad.material = this.mat(d.path);
    this.bloom = d.bloom ?? 0.42;
    u.tSky.value = d.sky === 'core' && id !== 'lone' ? this.core : this.field;
    u.uDisc.value.set(...d.disc);
    u.uJet.value = d.jet ?? 0;
    u.uSpiral.value = d.spiral ?? 0;
    u.uHot.value = d.hot ?? 0;
    u.uTorus.value = d.torus ?? 0;
    u.uBubble.value = d.bubble ?? 0;
    u.uSkyK.value = d.sky === 'core' && id !== 'lone' ? 1 : d.disc[0] === 0 && !d.bubble ? 3.6 : 2.6;
    this.quiet = (d.sky !== 'core' || id === 'lone') && d.disc[0] === 0;
    u.uCrowd.value = id === 'sgra' ? 0.5 : (d.crowd ?? 0);
    if (d.star) u.uStarC.value.set(...d.star.c);
    else u.uStar.value.set(0, 0, 0, 0);
  }
  set steps(n: number) {
    this.u.uSteps.value = n;
  }
  /** A black hole that eats nothing is black in front of black. So these stand before the bright middle of the Milky Way, and its light shows how space is bent. */
  private quiet = false;
  enter(id = 'sgra') {
    this.show(id);
    if (this.quiet) {
      const f = new THREE.Vector3(
          -Math.sin(this.yaw) * Math.cos(this.def.pitch),
          -Math.sin(this.def.pitch),
          -Math.cos(this.yaw) * Math.cos(this.def.pitch),
        ),
        g = new THREE.Vector3(1, 0, 0).applyMatrix4(galacticFrame()).normalize(),
        q = new THREE.Quaternion().setFromUnitVectors(f, g);
      this.u.uTurn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));
    } else this.u.uTurn.value.identity();
    this.dist = this.def.dist * 4.6;
    this.distTarget = this.def.dist;
    this.pitch = this.def.pitch + 0.3;
    this.goal = this.def.pitch;
  }
  /** Lets go of the ship. */
  dropIn() {
    if (this.fall >= 0) return;
    this.quad.material = this.mat('fall');
    this.fall = Math.min(this.dist, 16);
    this.fallV = 0;
    this.fallT = 0;
    this.fell = false;
    this.lookX = 0;
    this.lookY = 0;
    this.u.uStar.value.w = 0;
    this.shiftGoal = 0;
  }
  climbOut() {
    this.show(this.def.id);
    this.dist = 40;
    this.distTarget = this.def.dist;
    this.goal = this.def.pitch;
  }
  private goal: number | null = null;
  drag(dx: number, dy: number) {
    if (this.fall >= 0) {
      this.lookX += dx * 0.004;
      this.lookY = clamp(this.lookY + dy * 0.004, -1.5, 1.5);
      return;
    }
    this.goal = null;
    this.yawV -= dx * 0.01;
    this.pitchV += dy * 0.008;
  }
  wheel(d: number) {
    if (this.fall >= 0) return;
    this.distTarget = clamp(this.distTarget * Math.exp(d * 0.0011), 3.4, 130);
    if (this.distTarget > 115 && d > 0) {
      this.distTarget = 60;
      this.onLeave();
    }
  }
  get scale() {
    return Math.log10(Math.max(this.fall >= 0 ? this.fall : this.dist, 0.05) * 2953 * this.def.mass * 0.9);
  }

  update(dt: number, time: number) {
    const cam = this.camera,
      st = this.def.star;
    if (this.fall >= 0) {
      // The true speed of a free fall, slowed down a great deal near the end so that it can be seen.
      this.fallT += dt;
      const r = this.fall,
        v = Math.sqrt(1 / Math.max(r, 0.02)),
        slow = 0.03 + 0.09 * smoothstep(r, 0.4, 1.4) + 1.15 * smoothstep(r, 1, 14);
      this.fallV += (1 - this.fallV) * (1 - Math.exp(-dt * 0.8));
      this.fall = Math.max(0.03, r - v * dt * slow * this.fallV * 2.2);
      this.u.uDim.value = smoothstep(this.fall, 0.035, 0.22) * (0.22 + 0.78 * smoothstep(this.fall, 2, 14));
      this.bloom = 0.16 + 0.2 * smoothstep(this.fall, 3, 14);
      this.dist = this.fall;
      if (this.fall < 0.045 && !this.fell) {
        this.fell = true;
        this.onFallen();
      }
    } else {
      this.dist = Math.exp(
        Math.log(this.dist) + (Math.log(this.distTarget) - Math.log(this.dist)) * (1 - Math.exp(-dt * 1.3)),
      );
      if (this.goal !== null) this.pitch += (this.goal - this.pitch) * (1 - Math.exp(-dt * 0.8));
      this.yaw += (this.yawV * 6 + 0.018) * dt;
      this.pitch = clamp(this.pitch + this.pitchV * dt * 6, -1.5, 1.5);
      this.yawV *= Math.exp(-dt * 4);
      this.pitchV *= Math.exp(-dt * 4);
      if (st) {
        const a = time * (6.2832 / st.period) + 2.4;
        this.u.uStar.value.set(Math.cos(a) * st.at, 0, Math.sin(a) * st.at, st.r);
      }
    }
    cam.position
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .multiplyScalar(this.dist);
    cam.lookAt(0, 0, 0);
    cam.rotateZ(0.16);
    if (this.fall >= 0) {
      cam.rotateY(this.lookX + Math.PI * (1 - smoothstep(this.fall, 0.55, 1.15))); // turn to watch the sky shrink away
      cam.rotateX(this.lookY);
    }
    cam.fov = this.fall >= 0 ? 48 + 26 * (1 - smoothstep(this.fall, 1.5, 12)) : 48;
    cam.updateMatrixWorld();
    this.shift += (this.shiftGoal * (this.fall >= 0 ? 0 : 1) - this.shift) * (1 - Math.exp(-dt * 2));
    const h = Math.tan((cam.fov * Math.PI) / 360);
    this.u.uCam.value.copy(cam.position);
    this.u.uInv.value.setFromMatrix4(cam.matrixWorld);
    this.u.uTan.value.set(h * cam.aspect, h);
    this.u.uTime.value = time;
    this.u.uShift.value = this.shift;
  }
  private drawn: THREE.Material | null = null;
  readonly single = true;
  prepare(r: THREE.WebGLRenderer) {
    const s = frameSize,
      k = this.resolution * (this.def.path === 'spin' && this.fall < 0 ? 0.85 : 1),
      u = this.u;
    if (this.quad.material !== this.drawn) {
      this.drawn = this.quad.material as THREE.Material;
      this.weave.reset();
    }
    u.uJit.value.copy(this.weave.begin(Math.max(8, Math.round(s.x * k)), Math.max(8, Math.round(s.y * k))));
    this.shown.value = this.weave.draw(r, this.quad, {
      pos: u.uCam.value,
      inv: u.uInv.value,
      tan: u.uTan.value,
      shift: this.shift,
      z: this.dist,
      floor: this.fall >= 0 ? 0.35 : 0.2,
    });
  }
}
