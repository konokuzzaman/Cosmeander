import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { Sky } from '../lib/sky';
import type { GamePlace, Globe } from '../data/gameplaces';

/** For each side of the cube, the direction of its middle and of its two axes. */
const SIDES: [number[], number[], number[]][] = [
  [
    [1, 0, 0],
    [0, 0, -1],
    [0, -1, 0],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
  ],
  [
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, -1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, -1, 0],
  ],
  [
    [0, 0, -1],
    [-1, 0, 0],
    [0, -1, 0],
  ],
];
const FRAG = /* glsl */ `
varying vec2 vUv; uniform vec3 uF,uR,uU,uSun,uA,uB,uC; uniform float uKind,uSeed,uN; ${FAST_NOISE}
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float bump(vec3 p){ return fbm(p,5); }
// A cloud of glowing gas around us, with dark dust in it, lit from the side of its young stars.
vec4 nebula(vec3 d){ vec3 col=vec3(0.); float T=1., n=uN, off=uSeed*7.3; float j=hash12(gl_FragCoord.xy+uF.xy*57.);
  vec3 star=normalize(uSun);
  for(float i=0.;i<n;i++){ float t=.55+2.9*(i+j)/n; vec3 p=d*t; vec3 q=p*1.35+off; q+=.75*vec3(gnoise(q*.8),gnoise(q*.8+17.),gnoise(q*.8+41.)); float w=bump(q*1.25); float ridge=1.-abs(gnoise(q*2.1+9.))*2.2;
    vec3 sp=p-star*1.75; float ds=length(sp), cav=smoothstep(.25,1.05,ds+w*.7);
    float gas=smoothstep(-.10,.62,w+.22*ridge*.5+.12-.10*abs(p.y))*cav, dark=smoothstep(.16,.52,bump(q*1.9+31.)+.12-.25*(1.-cav))*smoothstep(3.2,1.4,t);
    float lit=1./(.22+ds*ds*.95); float hue=smoothstep(-.35,.45,gnoise(q*.62+5.)); vec3 c=mix(uA,uB,smoothstep(1.7,.35,ds)*.85); c=mix(c,uC,hue*.55*(1.-smoothstep(1.9,.3,ds)));
    float st=3.3/n; float str=.45+1.1*smoothstep(-.35,.45,gnoise(q*4.3+2.)+.6*gnoise(q*9.1)); col+=T*c*gas*gas*lit*st*1.5*str; col+=T*uA*vec3(1.1,.6,.5)*pow(max(ridge,0.),6.)*gas*lit*st*.55; T*=exp(-st*(dark*3.4+gas*.55)); if(T<.02) break; }
  return vec4(col,T); }
// Columns of dust in front of glowing gas.
vec4 pillars(vec3 d){ vec3 star=normalize(uSun); vec3 back=vec3(0.); { vec3 q=d*2.1+uSeed*3.; q+=.6*vec3(gnoise(q*1.1),gnoise(q*1.1+11.),gnoise(q*1.1+23.)); float w=bump(q*1.3); float up=pow(max(dot(d,star),0.),2.); back=mix(uA*.42,uB*.95,smoothstep(.1,.95,up+w*.6))*(.25+1.15*smoothstep(-.35,.5,w))*(.32+.75*up); back+=uB*vec3(1.1,.85,.6)*pow(max(dot(d,star),0.),14.)*.75; }
  float T=1.; vec3 col=vec3(0.); float n=uN*1.4, j=hash12(gl_FragCoord.xy+uF.xy*31.);
  for(float i=0.;i<n;i++){ float t=.5+2.4*(i+j)/n; vec3 p=d*t; vec3 q=p; q.x+=.16*gnoise(vec3(p.y*1.3,p.z*2.,3.))+.05*gnoise(p*7.); float best=9., rim=0.;
    for(int k=0;k<5;k++){ float fk=float(k); vec2 c=k==0?vec2(-.62,-1.2):k==1?vec2(-.02,-1.42):k==2?vec2(.62,-1.15):k==3?vec2(1.2,.9):vec2(-1.3,.7); float top=k==0?.66:k==1?.34:k==2?.10:.5; float r=.085+.05*hash12(vec2(fk,5.))+.17*smoothstep(top,-1.3,p.y); r*=.74+.5*smoothstep(top-.45,top-.05,p.y)*(1.-smoothstep(top-.05,top+.13,p.y)); float dd=length(q.xz-c)-r; dd=max(dd,(p.y-top)*.8); best=min(best,dd); }
    float w=fbm(p*vec3(5.2,2.6,5.2)+uSeed,5); float den=smoothstep(.03,-.10,best+w*.17); if(den>.001){ float above=fbm((p+star*.09)*vec3(5.2,2.6,5.2)+uSeed,4); float edge=clamp(.5+(w-above)*-2.4,0.,1.)*smoothstep(-.17,.02,best+w*.17); float st=2.4/n; vec3 c=uC*.09+uB*1.45*pow(edge,2.)*(.5+.7*max(dot(normalize(p),star),0.)); col+=T*c*(1.-exp(-den*st*60.)); T*=exp(-den*st*60.); if(T<.02) break; } }
  return vec4(col+back*T,T*.45); }
// A great ball of old stars.
vec4 cluster(vec3 d){ vec3 col=vec3(0.); float to=max(dot(d,normalize(vec3(-.2,.1,-1.))),-1.), a=acos(to); float gl=exp(-a*a*2.1); for(int l=0;l<5;l++){ float s=26.+float(l)*23.; vec3 p=d*s, c=floor(p); for(int k=0;k<8;k++){ vec3 o=c+vec3(k&1,(k>>1)&1,k>>2); float h=hash12(o.xy*1.37+o.z*37.17+float(l)*11.3); float keep=.015+.17*gl; if(h>keep) continue; vec3 q=normalize(o+vec3(hash12(o.yz*1.7+o.x*13.31+1.),hash12(o.zx*1.3+o.y*17.73+2.),hash12(o.xy*1.9+o.z*11.97+3.))-.5); float r=acos(clamp(dot(q,d),-1.,1.)); float m=pow(hash12(o.zy*1.1+o.x*7.7+5.),9.)*3.2+.05; float w=.0011+.0007*min(m,2.); float hu=hash12(o.xz*1.2+o.y*9.1+8.); vec3 c1=hu<.62?uA:hu<.86?uB:uC; col+=c1*m*(exp(-r*r/(w*w))*1.7+.00000022*m/(r*r+4e-6)); } } col+=mix(uC,uA,.65)*gl*.085+uA*.012*exp(-a*.9); return vec4(col,1.); }
// Light bent by a black hole, with a disc of hot gas.
vec4 hole(vec3 rd){ vec3 ro=normalize(vec3(-.04,.10,1.))*23.; vec3 f=normalize(vec3(0.,1.2,0.)-ro), r=normalize(cross(f,vec3(.10,1.,0.))), u=cross(r,f); vec3 v=normalize(rd.x*r+rd.y*u-rd.z*f); vec3 p=ro, L=cross(p,v); float h2=dot(L,L); vec3 col=vec3(0.); float T=1.; float off=hash12(gl_FragCoord.xy)*.5;
  if(rd.z>.35) return vec4(0.,0.,0.,1.);
  for(int i=0;i<230;i++){ float R=length(p); if(R<1.02){ return vec4(col,0.); } if(R>34.&&dot(p,v)>0.) break; float st=clamp(R*.085,.035,.9)*(i==0?1.+off:1.); vec3 a=-1.5*h2*p/pow(R,5.); vec3 np=p+v*st; v+=a*st; 
    if(p.y*np.y<0.){ vec3 c=mix(p,np,p.y/(p.y-np.y)); float q=length(c.xz); if(q>2.6&&q<14.5){ float an=atan(c.z,c.x), sw=an+7.5/sqrt(q); float n1=fbm(vec3(cos(sw)*q*.55,sin(sw)*q*.55,q*1.9),4), n2=fbm(vec3(cos(an+3./sqrt(q))*2.,sin(an+3./sqrt(q))*2.,q*3.6),4); float k=smoothstep(2.6,3.5,q)*smoothstep(14.5,6.,q); float den=k*clamp(.62+1.5*n1+.9*n2,0.,1.6); float dop=1.+.62*c.x/q*sqrt(3./q)*1.5; dop=pow(max(dop,.12),3.); float hot=pow(3.4/q,1.2); vec3 e=mix(uC,mix(uA,uB,smoothstep(.45,1.4,hot*dop)),smoothstep(.08,.6,hot))*hot*dop*1.15; float al=1.-exp(-den*1.9); col+=T*e*al; T*=1.-al*.86; } }
    p=np; }
  float gl=exp(-pow(max(acos(clamp(dot(normalize(rd),normalize(vec3(0.,.02,-1.))),-1.,1.))-.12,0.),1.)*3.); return vec4(col+uA*.05*gl,T); }
// Gas and dust that streams off a comet.
vec4 coma(vec3 d){ vec3 s=normalize(uSun); float c=dot(d,s), a=acos(clamp(c,-1.,1.)); vec3 q=normalize(d-s*c+1e-4); float n=fbm(vec3(q*2.6)+vec3(a*.7),5), n2=fbm(vec3(q*7.)+vec3(a*.5),4); float ray=pow(clamp(.5+.8*n+.55*n2,0.,1.),2.2); vec3 col=uA*(.16+.75*exp(-a*1.3))*(.35+ray)+uB*exp(-a*2.6)*.55*(.5+ray)+uC*pow(max(-c,0.),1.4)*.42*(.2+1.25*ray); return vec4(col,.55); }
// The face of the Sun, very near.
vec4 sunny(vec3 d){ vec3 s=normalize(uSun); float a=acos(clamp(dot(d,s),-1.,1.)), R=.58; vec3 x=normalize(cross(s,vec3(0.,1.,.02))), y=cross(x,s); vec2 pl=vec2(dot(d,x),dot(d,y)); float an=atan(pl.y,pl.x); if(a<R){ float mu=sqrt(max(1.-pow(sin(a)/sin(R),2.),0.)); vec3 q=vec3(pl/sin(R),mu)*9.; float g=.5+.75*fbm(q*2.6,4)+.6*abs(gnoise(q*6.2)); float big=fbm(q*.35+4.,4); float spot=smoothstep(.30,.42,big+.16*gnoise(q*.8)); float fac=pow(max(0.,1.-abs(fbm(q*.8+9.,4))*3.6),4.); vec3 c=mix(vec3(.85,.20,.02),vec3(1.7,.92,.36),clamp(g,0.,1.2))*(.42+.62*mu); c=mix(c,vec3(.22,.05,.01),spot*.85); c+=vec3(1.4,.75,.3)*fac*.55*(1.-mu*.6); return vec4(c*.52,0.); }
  float h=(a-R); float st=fbm(vec3(cos(an)*3.,sin(an)*3.,h*1.1),5), st2=fbm(vec3(cos(an)*11.,sin(an)*11.,h*.7),4); float cor=pow(clamp(.52+.9*st+.5*st2,0.,1.),1.8)*exp(-h*1.9)*.85+exp(-h*11.)*.95; vec3 col=mix(uB,uA,smoothstep(0.,.5,h))*cor;
  for(int k=0;k<7;k++){ float fk=float(k), a0=hash12(vec2(fk,2.))*6.283-3.1416, w=.05+.09*hash12(vec2(fk,5.)), t=.05+.13*hash12(vec2(fk,7.)); float da=abs(mod(an-a0+3.1416,6.2832)-3.1416)*R; float e=length(vec2(da/w,h/t)); float wob=.10*fbm(vec3(an*16.,h*30.,fk),4); float arch=exp(-pow((e-1.+wob*2.)/.13,2.))+.45*exp(-pow((e-.72+wob*2.5)/.12,2.)); col+=vec3(1.5,.34,.08)*arch*smoothstep(0.,.012,h+.004)*(.5+.9*clamp(.5+st2*1.4,0.,1.)); }
  return vec4(col,clamp(.35+h*.7,0.,1.)); }
// Threads of gas from an exploded star, and the blue glow of its pulsar.
vec4 crab(vec3 d){ vec3 col=vec3(0.); float T=1., n=uN, j=hash12(gl_FragCoord.xy+uF.xy*17.); vec3 s=normalize(uSun);
  for(float i=0.;i<n;i++){ float t=.4+2.6*(i+j)/n; vec3 p=d*t; vec3 q=p*1.7+uSeed; q+=.42*vec3(gnoise(q*1.7),gnoise(q*1.7+13.),gnoise(q*1.7+29.)); float f1=1.-abs(gnoise(q*1.45))*3.3, f2=1.-abs(gnoise(q*3.1+7.))*3.; float fil=pow(clamp(f1,0.,1.),5.)+.55*pow(clamp(f2,0.,1.),5.)*smoothstep(-.1,.6,f1); fil*=smoothstep(.8,1.7,t); vec3 sp=p-s*1.5; float ds=dot(sp,sp); float syn=exp(-ds*.75)*(.55+.8*fbm(q*1.1+3.,4)); float hue=gnoise(q*.7+19.); vec3 fc=mix(uB,uC,smoothstep(-.05,.28,hue)); float st=2.6/n; col+=T*(fc*fil*1.9+uA*max(syn,0.)*.42)*st; T*=exp(-st*(fil*.8+.12)); }
  float c=dot(d,s), a=acos(clamp(c,-1.,1.)); vec3 ax=normalize(vec3(.5,.8,.1)); vec3 x=normalize(ax-s*dot(ax,s)), y=cross(s,x); vec2 pl=vec2(dot(d,x),dot(d,y)); float jet=exp(-pow(pl.y/(.012+.05*abs(pl.x)),2.))*exp(-abs(pl.x)*4.5)*smoothstep(.0,.03,abs(pl.x))*step(0.,c); float e=length(pl/vec2(.062,.19)); float ring=0.; for(int k=1;k<4;k++) ring+=exp(-pow((e-.45*float(k))/.10,2.))/float(k); col+=vec3(.55,.75,1.)*(jet*1.5+ring*.7*step(0.,c))*(.7+.6*gnoise(vec3(pl*30.,2.))); return vec4(col,T); }
void main(){ vec2 q=vUv*2.-1.; vec3 d=normalize(uF+uR*q.x+uU*q.y); vec4 o=vec4(0.,0.,0.,1.);
  if(uKind<1.5) o=nebula(d); else if(uKind<2.5) o=pillars(d); else if(uKind<3.5) o=cluster(d); else if(uKind<4.5) o=hole(d); else if(uKind<5.5) o=coma(d); else if(uKind<6.5) o=sunny(d); else o=crab(d);
  gl_FragColor=vec4(max(o.rgb,0.),clamp(o.a,0.,1.)); }`;

const GLOBE = /* glsl */ `varying vec3 vN,vO; uniform sampler2D tM; uniform vec3 uSun,uAir,uTint,uSunC; uniform float uK; uniform vec4 uRg; uniform sampler2D tRg; varying vec3 vV;
void main(){ vec3 n=normalize(vN), o=normalize(vO); vec2 uv=vec2(atan(o.z,-o.x)/6.2831853+.5,asin(clamp(o.y,-1.,1.))/3.14159265+.5); vec2 dx=dFdx(uv), dy=dFdy(uv); dx.x-=floor(dx.x+.5); dy.x-=floor(dy.x+.5); vec3 c=textureGrad(tM,uv,dx,dy).rgb*uTint; float nl=dot(n,uSun), v=max(dot(n,normalize(-vV)),0.); float day=smoothstep(-.10,.32,nl)*(.25+.75*max(nl,0.)); float f=pow(1.-v,2.6);
  vec3 col=pow(c,vec3(1.12))*uSunC*day*1.75+c*.010; col=mix(col,uAir*uSunC*(day*2.2),clamp(f*.85*step(.001,uK),0.,1.)); col+=uAir*pow(1.-v,5.)*smoothstep(-.35,.2,nl)*uK*.7; gl_FragColor=vec4(col,1.); }`;

/** The scenery of one place: real stars, glowing gas baked once into a cube, planets, and a sun. It moves with the camera, so it is always far away. */
export class Backdrop {
  group = new THREE.Group();
  sky = new Sky();
  ready = 0;
  private cube: THREE.WebGLCubeRenderTarget | null = null;
  private quad = new FullScreenQuad();
  private side = 6;
  private bake: THREE.ShaderMaterial;
  private gas: THREE.Mesh;
  private sun: THREE.Mesh;
  private globes: { m: THREE.Mesh; ring?: THREE.Mesh; air?: THREE.Mesh; g: Globe }[] = [];
  private maps = new Map<string, THREE.Texture>();
  private ball = new THREE.SphereGeometry(1, 128, 80);
  place!: GamePlace;
  size = 1024;
  steps = 40;
  sunDir = new THREE.Vector3();
  constructor(renderer: THREE.WebGLRenderer) {
    this.bake = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tNz: { value: noiseVolume(renderer) },
        uF: { value: new THREE.Vector3() },
        uR: { value: new THREE.Vector3() },
        uU: { value: new THREE.Vector3() },
        uSun: { value: new THREE.Vector3() },
        uA: { value: new THREE.Vector3() },
        uB: { value: new THREE.Vector3() },
        uC: { value: new THREE.Vector3() },
        uKind: { value: 0 },
        uSeed: { value: 0 },
        uN: { value: 40 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: FRAG,
    });
    this.gas = new THREE.Mesh(
      new THREE.SphereGeometry(4000, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.SrcAlphaFactor,
        uniforms: { t: { value: null } },
        vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 v; uniform samplerCube t; void main(){ vec4 c=textureCube(t,v); gl_FragColor=c; }`,
      }),
    );
    this.gas.renderOrder = -18;
    this.gas.frustumCulled = false;
    this.sun = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uS: { value: 0.01 }, uC: { value: new THREE.Vector3(1, 1, 1) } },
        vertexShader: `varying vec2 q; void main(){ q=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); c.xy+=position.xy*3800.*.55; gl_Position=projectionMatrix*c; }`,
        fragmentShader: `varying vec2 q; uniform float uS; uniform vec3 uC; void main(){ float r=length(q)*.55, g=max(r-uS,0.); float a=atan(q.y,q.x); float ray=.6+.4*pow(abs(sin(a*3.)),22.); vec3 c=uC*(1.-smoothstep(uS*.92,uS*1.06,r))*14.+uC*(.9*exp(-g*60.)+.13*exp(-g*11.)*ray+.0011/(g+.006))*(1.-smoothstep(.3,.55,r)); gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.sun.renderOrder = -17;
    this.sun.frustumCulled = false;
    this.group.add(this.sky, this.gas, this.sun);
    this.sky.scale.setScalar(4200);
  }
  private map(id: string) {
    let t = this.maps.get(id);
    if (!t) {
      t = new THREE.TextureLoader().load(`./textures/${id}.${id.startsWith('hd/') ? 'webp' : 'jpg'}`);
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      this.maps.set(id, t);
    }
    return t;
  }
  open(p: GamePlace) {
    if (this.place === p) return;
    this.place = p;
    this.sunDir.set(...p.sun).normalize();
    const u = this.bake.uniforms;
    u.uSun.value.copy(this.sunDir);
    u.uA.value.set(...p.c[0]);
    u.uB.value.set(...p.c[1]);
    u.uC.value.set(...p.c[2]);
    u.uKind.value = p.sky;
    u.uSeed.value = p.seed;
    u.uN.value = this.steps;
    this.sky.uniforms.uGain.value = p.stars;
    const b = this.sky.children[0] as THREE.Mesh;
    b.visible = p.band > 0;
    this.gas.visible = false;
    this.side = p.sky ? 0 : 6;
    this.ready = p.sky ? 0 : 1;
    if (p.sky) {
      if (!this.cube || this.cube.width !== this.size) {
        this.cube?.dispose();
        this.cube = new THREE.WebGLCubeRenderTarget(this.size, {
          type: THREE.HalfFloatType,
          depthBuffer: false,
          generateMipmaps: false,
          minFilter: THREE.LinearFilter,
          magFilter: THREE.LinearFilter,
        });
      }
      (this.gas.material as THREE.ShaderMaterial).uniforms.t.value = this.cube.texture;
    } else {
      this.cube?.dispose();
      this.cube = null;
    }
    const s = (this.sun.material as THREE.ShaderMaterial).uniforms;
    s.uS.value = p.sunSize;
    s.uC.value.set(...p.sunC);
    this.sun.visible = p.sunSize > 0 && p.sunSize < 0.3;
    this.sun.position.copy(this.sunDir).multiplyScalar(3800);
    for (const q of this.globes)
      for (const m of [q.m, q.ring, q.air])
        if (m) {
          this.group.remove(m);
          (m.material as THREE.Material).dispose();
        }
    this.globes = p.globes.map((g) => this.globe(g, p));
  }
  private globe(g: Globe, p: GamePlace) {
    const D = 3400,
      dir = new THREE.Vector3(...g.dir).normalize(),
      r = D * Math.sin(g.size),
      q = new THREE.Quaternion().setFromEuler(new THREE.Euler(g.tilt ?? 0.2, 0, (g.tilt ?? 0.2) * 1.4));
    const u = {
      tM: { value: this.map(g.map) },
      uSun: { value: this.sunDir },
      uSunC: { value: new THREE.Vector3(...p.sunC) },
      uAir: { value: new THREE.Vector3(...(g.air ?? [0, 0, 0])) },
      uTint: { value: new THREE.Vector3(...(g.tint ?? [1, 1, 1])) },
      uK: { value: g.air ? (g.glow ?? 0.6) : 0 },
      uRg: { value: new THREE.Vector4() },
      tRg: { value: null },
    };
    const m = new THREE.Mesh(
      this.ball,
      new THREE.ShaderMaterial({
        uniforms: u,
        vertexShader: `varying vec3 vN,vO,vV; void main(){ vO=position; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: GLOBE,
      }),
    );
    m.position.copy(dir).multiplyScalar(D);
    m.scale.setScalar(r);
    m.quaternion.copy(q);
    m.frustumCulled = false;
    m.renderOrder = -15;
    (m.material as THREE.Material).depthWrite = true;
    this.group.add(m);
    let ring: THREE.Mesh | undefined, air: THREE.Mesh | undefined;
    if (g.air) {
      air = new THREE.Mesh(
        this.ball,
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: u,
          vertexShader: `varying vec3 vN,vV; void main(){ vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vV=w.xyz-cameraPosition; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying vec3 vN,vV; uniform vec3 uSun,uAir,uSunC; uniform float uK; void main(){ float v=max(dot(normalize(vN),normalize(vV)),0.); float nl=dot(normalize(vN),uSun); gl_FragColor=vec4(uAir*uSunC*pow(v,3.4)*smoothstep(-.35,.4,nl)*uK*3.2,1.); }`,
        }),
      );
      air.position.copy(m.position);
      air.scale.setScalar(r * 1.055);
      air.renderOrder = -16;
      air.frustumCulled = false;
      this.group.add(air);
    }
    if (g.ring) {
      const t = this.maps.get('ring') ?? new THREE.TextureLoader().load('./textures/saturn_ring.png');
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.maps.set('ring', t);
      const G = new THREE.RingGeometry(1.24, 2.27, 200, 1).rotateX(-Math.PI / 2);
      ring = new THREE.Mesh(
        G,
        new THREE.ShaderMaterial({
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.CustomBlending,
          uniforms: { ...u, tR: { value: t }, uC0: { value: m.position }, uR0: { value: r } },
          vertexShader: `varying vec3 vP,vW; void main(){ vP=position; vec4 w=modelMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,0.)).xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: `varying vec3 vP,vW; uniform sampler2D tR; uniform vec3 uSun,uSunC; uniform float uR0; void main(){ float k=(length(vP)-1.24)/1.03; vec4 c=texture2D(tR,vec2(k,.5)); vec3 p=vW/uR0; float b=dot(p,uSun); float sh=1.; if(b<0.){ float d=length(p-uSun*b); sh=smoothstep(.97,1.03,d); } gl_FragColor=vec4(c.rgb*uSunC*(1.15*sh+.03),c.a*.95); }`,
        }),
      );
      ring.position.copy(m.position);
      ring.scale.setScalar(r);
      ring.quaternion.copy(q);
      ring.renderOrder = -14;
      ring.frustumCulled = false;
      this.group.add(ring);
    }
    return { m, ring, air, g };
  }
  /** One side of the cube each frame, so that nothing ever hangs. */
  prepare(r: THREE.WebGLRenderer) {
    if (this.side > 5 || !this.cube) return;
    const [f, x, y] = SIDES[this.side],
      u = this.bake.uniforms;
    u.uF.value.set(...f);
    u.uR.value.set(...x);
    u.uU.value.set(...y);
    this.quad.material = this.bake;
    const a = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.cube, this.side);
    this.quad.render(r);
    r.setRenderTarget(null);
    r.autoClear = a;
    this.side++;
    this.ready = this.side / 6;
    if (this.side > 5) this.gas.visible = true;
  }
  update(dt: number, time: number, cam: THREE.Vector3, px: number) {
    this.group.position.copy(cam);
    this.sky.uniforms.uPx.value = px;
    this.sky.uniforms.uTime.value = time;
    for (const q of this.globes) {
      q.m.rotateY(dt * 0.006);
    }
  }
  leave() {
    this.cube?.dispose();
    this.cube = null;
    this.place = undefined as unknown as GamePlace;
  }
}
