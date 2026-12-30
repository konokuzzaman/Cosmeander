import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { Upscaler, frameSize } from './upscale';
import { Art } from './art';
import { Steady } from './steady';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  exposure: number;
  bloom: number;
  update(dt: number, time: number): void;
  drag(dx: number, dy: number): void;
  wheel(d: number): void;
  tap?(x: number, y: number): void;
  /** Off-screen work to do just before the stage is drawn. */
  prepare?(renderer: THREE.WebGLRenderer): void;
  /** Something drawn over the finished view, such as a cockpit. */
  /** Richer contrast and colour, 0..1. */
  tone?: number;
  overlay?: { scene: THREE.Scene; camera: THREE.Camera } | null;
  /** Things within reach, drawn over the far view and under the overlay. */
  near?: { scene: THREE.Scene; camera: THREE.Camera } | null;
  /** Re-entry glow, 0..1. */
  heat?: number;
  /** For soft contact shadows and sunbeams: where the Sun is, and how much air there is to light up. */
  fx?: {
    sun: THREE.Vector3;
    air: number;
    /** Shimmer of hot air over the ground, 0..1. */ haze?: number;
    /** How strongly the Sun itself shines, for fine shadows. */ con?: number;
    /** 1 under an open sky, 0 when clouds hide the Sun. */ clear?: number;
  } | null;
  /** Rain on the lens, 0..1. */
  rain?: number;
  /** The rain itself hangs in the scene, so only the wet glass is added at the end. */
  rainOut?: boolean;
  /** A camera lens that is sharp at one distance: metres, and how open it is. */
  sharpAt?: { d: number; k: number } | null;
  /** One picture without edges of its own, so smoothing of edges would be wasted on it. */
  single?: boolean;
  /** Walks and drives: older pictures help to take out grain and shimmer. */
  steady?: boolean;
}

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;

const SUN = new THREE.Vector3(),
  SIZE = new THREE.Vector2();
/** Renders one stage, or two while cross-fading, then bloom, tone mapping and grading. */
export class Pipeline {
  private a: THREE.WebGLRenderTarget;
  readonly b: THREE.WebGLRenderTarget;
  private plain = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private post: THREE.WebGLRenderTarget;
  /** How one place turns into the next: 0 fade, 1 circle, 2 jump, 3 gas, 4 bent light. */
  kind = 0;
  raw = 0;
  private bloom: UnrealBloomPass;
  private mixer = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        uMix: { value: 0 },
        uEA: { value: 1 },
        uEB: { value: 1 },
        uVeil: { value: new THREE.Vector4() },
        uBlur: { value: 0 },
        uHeat: { value: 0 },
        uTime: { value: 0 },
        uTurn: { value: new THREE.Matrix3() },
        uT: { value: new THREE.Vector2(1, 1) },
        uKind: { value: 0 },
        uAsp: { value: 1 },
        uRaw: { value: 0 },
        uShut: { value: 0 },
        uHaze: { value: 0 },
        tD: { value: null },
        uNF: { value: new THREE.Vector2(0.1, 100) },
      },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tA,tB; uniform highp sampler2D tD; uniform mat3 uTurn; uniform vec2 uT,uNF; uniform float uShut,uHaze; uniform float uMix,uEA,uEB,uBlur,uHeat,uTime,uKind,uAsp,uRaw; uniform vec4 uVeil;
      float whole1(float c){ uint b=floatBitsToUint(c); return (b&0x7f800000u)!=0x7f800000u?c:b==0x7f800000u?60.:0.; } vec3 whole(vec3 c){ return vec3(whole1(c.r),whole1(c.g),whole1(c.b)); } // a dot without a number would spread and turn the whole picture black
      float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
      // Radial blur along the direction of travel hides the seam between two scales.
      vec3 tap(sampler2D t,vec2 uv){ if(uBlur<.002) return min(texture2D(t,uv).rgb,40.); vec3 s=vec3(0.); float w=0.,j=h2(gl_FragCoord.xy); for(int i=0;i<10;i++){ float k=(float(i)+j)/10.; s+=min(texture2D(t,.5+(uv-.5)*(1.-uBlur*k)).rgb,40.)*(1.-k*.5); w+=1.-k*.5; } return s/w; }
      vec3 first(){ vec2 uv=vUv;
        if(uHaze>.005){ float d=textureLod(tD,vUv,0.).r, z=uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); float k=smoothstep(60.,900.,z)*uHaze; vec2 q=vec2(vUv.x*70.,vUv.y*150.-uTime*3.2); uv+=(vec2(vn(q),vn(q+31.))-.5)*vec2(.0022,.0034)*k; }
        if(uShut<.002) return tap(tA,uv); vec3 v=uTurn*vec3((uv*2.-1.)*uT,-1.); vec2 p=(v.xy/max(-v.z,.05)/uT)*.5+.5, m=clamp((p-uv)*uShut,-.022,.022); if(dot(m,m)<1.5e-7) return tap(tA,uv); vec3 s=vec3(0.); for(int i=0;i<15;i++) s+=min(texture2D(tA,uv+m*((float(i)+.5)/15.-.5)).rgb,30.); return s/15.; }
      // Four more ways to go from one place to the next: a growing circle, a jump, drifting gas, and bent light.
      vec3 cross2(){ vec2 c=(vUv-.5)*vec2(uAsp,1.); float r=length(c), a=atan(c.y,c.x), b=sin(3.14159*uRaw);
        if(uKind>7.5){ // clouds of light rush past, as when a ship falls through the sky
          vec2 L=vec2(.30,.24); float s=0.,sh=0.,w=0.; for(int i=0;i<3;i++){ float z=fract(uRaw*1.15+float(i)/3.), q=exp2(2.6-3.2*z), g=sin(3.14159*z); vec2 p=c*q+float(i)*vec2(7.3,3.1); p+=(vec2(vn(p*1.3+uTime*.1),vn(p*1.3+9.))-.5)*.7; float n=vn(p)*.5+vn(p*2.1+3.)*.28+vn(p*4.7+8.)*.14+vn(p*9.9)*.08, m=vn(p+L)*.5+vn(p*2.1+3.+L)*.28+vn(p*4.7+8.+L)*.14; s+=n*g; sh+=(n-m)*g; w+=g; } s/=w; sh/=w;
          float d=smoothstep(.62,.20,s+.62-1.02*b); vec2 z1=.5+(vUv-.5)*(1.-.22*uMix), z2=.5+(vUv-.5)*(1.22-.22*uMix); vec3 M=mix(tap(tA,z1)*uEA,tap(tB,z2)*uEB,smoothstep(.36,.64,uRaw)); vec3 av=min((textureLod(tA,vec2(.5,.7),5.).rgb*uEA+textureLod(tB,vec2(.5,.7),5.).rgb*uEB)*.5,vec3(1.)); vec3 C=mix(vec3(.56,.60,.67),vec3(.93,.92,.90),clamp(.45+sh*2.6,0.,1.)); C=mix(C,C*(av/max(max(av.r,max(av.g,av.b)),.05)),.55)*(.42+.5*max(av.r,max(av.g,av.b))); return mix(M,C,(1.-d)*smoothstep(0.,.14,b)); }
        if(uKind>6.5){ // a ring of water
          float R=uRaw*(.62*length(vec2(uAsp,1.))+.3), e=r-R, w=exp(-e*e*90.)*b, dp=sin(e*46.)*w; vec2 d=c/max(r,1e-3)*dp*.035/vec2(uAsp,1.); vec3 A=tap(tA,vUv+d)*uEA, B=tap(tB,vUv+d)*uEB; return mix(A,B,smoothstep(.03,-.05,e))+vec3(.75,.9,1.)*max(dp,0.)*.30; }
        if(uKind>5.5){ // the new place is drawn line by line, like a plan that comes to life
          float s=uRaw*1.24-.12+(vn(vec2(vUv.y*9.,2.))-.5)*.05, e=vUv.x-s; vec2 q=abs(fract(vUv*vec2(uAsp,1.)*26.)-.5); float g=smoothstep(.455,.5,max(q.x,q.y))*exp(-abs(e)*9.)*b; vec3 A=tap(tA,vUv)*uEA, B=tap(tB,vUv)*uEB; float l=dot(B,vec3(.3,.6,.1)); vec3 pl=vec3(.05,.16,.32)*(.6+l*1.6); B=mix(B,pl,smoothstep(-.22,0.,e)*.85); return mix(B,A,smoothstep(-.002,.002,e))+vec3(.45,.75,1.)*(exp(-abs(e)*160.)*1.6+g*.8); }
        if(uKind>4.5){ // light leaks into the film
          float n=vn(c*1.6+vec2(uTime*.4,uRaw*3.))*.65+vn(c*4.+uRaw*5.)*.35, k=smoothstep(.12,.88,uMix*1.5-.25+(n-.5)*.7); vec2 z=(vUv-.5)*.05*b; vec3 A=tap(tA,vUv-z)*uEA, B=tap(tB,vUv+z)*uEB; return mix(A,B,k)+mix(vec3(1.,.30,.08),vec3(1.,.78,.42),n)*pow(b,1.6)*smoothstep(.25,.95,n+.45*b)*1.35; }
        if(uKind<1.5){ float R=uMix*(.5*length(vec2(uAsp,1.))+.12), e=R-r+.012*sin(a*3.+uTime*2.)*b; float k=smoothstep(0.,.006,e); vec2 z=.5+(vUv-.5)*(1.18-.18*uMix); vec3 A=tap(tA,.5+(vUv-.5)*(1.-.10*uMix))*uEA, B=tap(tB,z)*uEB; return mix(A*(1.-.35*uMix),B,k)+vec3(1.,.72,.42)*exp(-abs(e)*70.)*b*.9; }
        if(uKind<2.5){ float st=pow(b,1.4); vec2 q=.5+(vUv-.5)*(1.-.55*st*(.4+r)); vec3 A=tap(tA,q)*uEA, B=tap(tB,.5+(vUv-.5)*(1.-.5*st*(.4+r)))*uEB; vec3 m=mix(A,B,uMix); float id=floor((a+3.1416)*38.), h=h2(vec2(id,3.)), l=fract(h*7.+uTime*(1.1+h)*1.3-log(r+.04)*-.55); float w=abs(fract((a+3.1416)*38.)-.5); float s=smoothstep(.5,.1,w*(1.+r))*smoothstep(.72,1.,l)*smoothstep(.04,.55,r); return m*(1.-.5*st)+mix(vec3(.55,.75,1.),vec3(1.,.86,.7),h)*s*st*1.5+vec3(.7,.82,1.)*exp(-r*r*60.)*st*1.6; }
        if(uKind<3.5){ float n=vn(c*3.2+uTime*.05)*.55+vn(c*8.+4.)*.3+vn(c*21.)*.15; n=mix(n,1.-min(r,1.),.25); float k=smoothstep(n-.13,n+.05,uMix*1.25-.10); vec2 o=vec2(n-.5,vn(c*4.+9.)-.5)*.07*b; vec3 A=tap(tA,vUv+o)*uEA, B=tap(tB,vUv-o)*uEB; return mix(A,B,k)+mix(vec3(.9,.35,.45),vec3(.35,.6,1.),vn(c*2.+2.))*k*(1.-k)*2.2*b; }
        float R=.34*b, f=R*R/max(r*r,.0009), tw=f*1.6*b; vec2 d=c*(1.-f*.85); d=mat2(cos(tw),-sin(tw),sin(tw),cos(tw))*d; vec2 q=abs(fract(d/vec2(uAsp,1.)*.5+.25)*2.-1.); vec3 m=mix(tap(tA,q.yx==q?q:q)*uEA,tap(tB,q)*uEB,uMix); float hole=smoothstep(R*.60,R*.66,r); return m*hole+vec3(1.,.74,.42)*exp(-pow((r-R*.68)*60.,2.))*b*1.6; }
      void main(){ vec3 a; if(uMix>0.&&uKind>.5) a=cross2(); else { a=first()*uEA; if(uMix>0.) a=mix(a,tap(tB,vUv)*uEB,uMix); }
        if(uHeat>.002){ // glowing air streaming past during entry
          vec2 q=vUv-vec2(.5,.42); float r=length(q*vec2(1.5,1.)), an=abs(atan(q.x,-q.y)); float f=vn(vec2(an*7.,r*3.-uTime*9.))*.6+vn(vec2(an*19.,r*5.-uTime*17.))*.4;
          float g=smoothstep(.2,.95,r+f*.32-.1)*uHeat; a+=mix(vec3(1.,.28,.06),vec3(1.,.72,.38),f*g)*g*(.5+1.1*f*f); }
        a=mix(whole(a),uVeil.rgb,uVeil.a); gl_FragColor=vec4(clamp(a,0.,60.),1.); }`,
    }),
  );
  private grade = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tA: { value: null },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uRain: { value: 0 },
        uFilm: { value: 0 },
        uLook: { value: 0 },
        tD: { value: null },
        uFlare: { value: new THREE.Vector3() },
        uCol: { value: new THREE.Vector4(1, 1, 1, 1) },
        uFin: { value: new THREE.Vector4(1, 0, 0, 0) },
        uStreak: { value: 0 },
        uTone: { value: 1 },
        tE: { value: null },
      },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tA; uniform highp sampler2D tD; uniform vec3 uFlare; uniform vec4 uCol,uFin; uniform float uTime,uAspect,uRain,uFilm,uLook,uStreak,uTone; uniform sampler2D tE;
      // AgX, as in three.js (MIT), with a little more life: very bright colours turn pale, as they do on film, and do not shift their hue
      vec3 agx(vec3 v){ v=max(mat3(.627404,.069097,.016391,.329283,.919540,.088013,.043313,.011362,.895595)*v,0.); v=mat3(.856627,.137318,.111898,.095121,.761241,.076799,.048251,.101439,.811302)*v; v=clamp((log2(max(v,1e-10))+12.47393)/(4.026069+12.47393),0.,1.);
        vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.38)); l=dot(v,vec3(.2126,.7152,.0722)); v=l+1.34*(v-l);
        v=mat3(1.127101,-.141330,-.141330,-.110607,1.157824,-.110607,-.016494,-.016494,1.251936)*v; v=pow(max(v,0.),vec3(2.2)); v=mat3(1.660500,-.124551,-.018151,-.587656,1.132896,-.100579,-.072840,-.008349,1.118730)*v; return clamp(v,0.,1.); }
      vec3 aces(vec3 v){ v=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*v;
        v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.432951)+.238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){
        vec2 uv=vUv; float streak=0.;
        if(uStreak>.01){ for(int i=0;i<3;i++){ float z=1.+float(i)*.7; vec2 p=vec2(vUv.x*uAspect+vUv.y*.10,vUv.y)*vec2(46.,2.6)*z; p.y+=uTime*(5.5-float(i))+h(vec2(floor(p.x),float(i)))*9.; vec2 id=floor(p), f=fract(p);
            float on=step(1.-.42*uStreak,h(id+float(i)*17.)); streak+=on*smoothstep(.5,.0,abs(f.x-.5)*2.2)*smoothstep(0.,.35,f.y)*smoothstep(1.,.6,f.y)*(.5/z); } }
        if(uRain>.01){ // drops on the glass: small ones that sit, and a few that run
          for(int k=0;k<2;k++){ float K=float(k); vec2 g=vec2(vUv.x*uAspect,vUv.y)*vec2(1.,k==0?1.:.34)*(k==0?15.:9.); float col=h(vec2(floor(g.x),9.+K)); if(k==1) g.y+=uTime*(.10+.16*col)+col*7.; vec2 id=floor(g), f=fract(g); float r1=h(id+K*31.), life=k==0?fract(uTime*.13+r1):.35; if(r1<1.-.30*uRain) continue; vec2 c0=.3+.4*vec2(h(id+5.),h(id+8.)); if(k==1) c0.x+=.10*sin(g.y*3.+r1*20.); vec2 o=(f-c0)*vec2(1.,k==0?1.:2.6); float R=(k==0?.05+.16*h(id+3.)*h(id+3.):.13), d=length(o)/R; float lens=smoothstep(1.,.55,d)*(1.-life*life); uv-=o*lens*(k==0?.10:.16); streak+=lens*smoothstep(.4,1.,dot(normalize(o+1e-4),vec2(-.5,.86)))*smoothstep(.55,.95,d)*.35; if(k==1&&f.y>c0.y){ float tr=smoothstep(.045,.0,abs(f.x-c0.x-.02*sin(f.y*9.)))*(1.-f.y)*.6; uv.x+=(f.x-c0.x)*tr*.22; } } }
        if(uRain<-1.){ vec2 g=vec2(vUv.x*uAspect,vUv.y)*9.; vec2 id=floor(g); float t=fract(uTime*.22+h(id)); vec2 o=fract(g)-.3-.4*vec2(h(id+5.),h(id+8.)); float d=length(o); uv+=o*smoothstep(.16,.0,d)*(1.-t)*step(.72,h(id+floor(uTime*.22+h(id))))*uRain*.35; }
        uv=clamp(uv,.001,.999); vec3 c=texture2D(tA,uv).rgb; if(uFilm>.01){ vec2 e=(uv-.5)*dot(uv-.5,uv-.5)*  .004*uFilm; c.r=texture2D(tA,uv+e).r; c.b=texture2D(tA,uv-e).b; } c+=streak*(.05+.35*c);
        if(uFlare.z>.002){ // the Sun catches the glass of the lens
          float see=0.; for(int i=0;i<9;i++){ float a=float(i)*2.4; vec2 u=uFlare.xy+vec2(cos(a)/uAspect,sin(a))*.0045*sqrt(float(i)); see+=step(.999999,textureLod(tD,clamp(u,0.001,.999),0.).r); } see=see/9.*uFlare.z;
          if(see>.003){ vec2 A=vec2(uAspect,1.), s=(uFlare.xy-.5)*A, p=(vUv-.5)*A, r=p-s; float d=length(r), an=atan(r.y,r.x); float star=pow(abs(cos(an*3.+.35)),90.)+.5*pow(abs(cos(an*3.+1.4)),160.); c+=vec3(1.,.93,.80)*see*(star*.30*exp(-d*7.)+.05*exp(-d*5.)); c+=vec3(.55,.75,1.)*see*.09*exp(-abs(r.y)*150.)*exp(-abs(r.x)*2.6);
            for(int i=0;i<6;i++){ float f=float(i), k=-.42-.36*f+step(3.,f)*2.05, R=.028+.045*fract(f*.618+.2); vec2 g=p-s*k; float e=length(g)/R, hx=max(abs(g.x)*.866+abs(g.y)*.5,abs(g.y))/R; e=mix(e,hx,.65); float disc=smoothstep(1.,.93,e)*(.35+.65*smoothstep(.45,1.,e)); vec3 h3=.5+.5*cos(6.2832*(vec3(0.,.33,.62)+f*.23+e*.12)); c+=h3*disc*see*.035; } } }
        vec2 q=(vUv-.5)*vec2(uAspect,1.)/max(uAspect,1.);
        c*=max(0.,1.-smoothstep(.25,.95,length(q)*1.35)*(.27+.22*uFilm)*uFin.x); c*=(1.+.10*uFilm)*uCol.x*texture2D(tE,vec2(.5)).r;
        { vec3 v0=c; if(uTone<.999) c=aces(v0); if(uTone>.001) c=mix(c,agx(v0*1.10),uTone); }
        c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
        if(uLook>.01){ float l=dot(c,vec3(.2126,.7152,.0722)); vec3 f=mix(c,c*c*(3.-2.*c),.40); float mx=max(f.r,max(f.g,f.b)), mn=min(f.r,min(f.g,f.b)), sat=(mx-mn)/max(mx,1e-3); f=mix(vec3(dot(f,vec3(.2126,.7152,.0722))),f,1.+.34*(1.-sat)); f+=mix(vec3(-.004,.000,.008),vec3(.010,.004,-.008),smoothstep(.15,.7,l))*smoothstep(0.,.1,l); c=mix(c,clamp(f,0.,1.),uLook); }
        if(uFilm>.01){ // the look of cinema film: deeper contrast, cool shadows, warm lights, richer colour
          float l=dot(c,vec3(.2126,.7152,.0722)); vec3 f=mix(c,c*c*(3.-2.*c),.42); f=mix(vec3(dot(f,vec3(.2126,.7152,.0722))),f,1.16); f+=mix(vec3(-.006,.004,.016),vec3(.018,.004,-.016),smoothstep(.12,.75,l))*smoothstep(0.,.1,l); c=mix(c,clamp(f,0.,1.),uFilm); }
        if(uFin.y>.5){ float l=dot(c,vec3(.2126,.7152,.0722)); int m=int(uFin.y+.5);
          if(m==1) c=mix(c,c*vec3(1.10,1.0,.80)+vec3(.02,.008,0.)*smoothstep(0.,.1,l),.9); else if(m==2) c=mix(vec3(l),c,.82)*vec3(.88,1.,1.13); else if(m==3){ float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)); c=mix(vec3(l),c,1.+.65*(1.-(mx-mn)/max(mx,1e-3))); c=mix(c,c*c*(3.-2.*c),.25); }
          else if(m==6){ vec3 sh=vec3(.0,.055,.075), hi=vec3(.085,.030,-.055); c+=mix(sh,hi,smoothstep(.10,.72,l))*smoothstep(0.,.08,l)*(1.-smoothstep(.85,1.,l)); c=mix(c,c*c*(3.-2.*c),.30); }
          else if(m==7){ c=1.-(1.-c)*(1.-c*.22); c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,.92)*vec3(1.035,1.,.965)+vec3(.018,.012,.022)*smoothstep(0.,.08,l); }
          else if(m==8){ float w=smoothstep(.75,.98,l); c=mix(mix(vec3(l),c,.35)*vec3(.40,.56,.86),c,w*.5); }
          else if(m==9){ c=mix(vec3(l),c,1.22); c=pow(max(c,0.),vec3(.96,1.,1.05)); c=mix(c,c*c*(3.-2.*c),.22)+vec3(.012,.018,.0)*(1.-l)*smoothstep(0.,.08,l); c.g*=1.012; }
          else if(m==4){ c=mix(vec3(l),c,1.12); c=c*vec3(1.06,.98,.90); c=mix(c,c*c*(3.-2.*c),.35); c=c*.94+vec3(.030,.018,.034)*smoothstep(0.,.06,l); } else { l=mix(l,l*l*(3.-2.*l),.45); c=vec3(l); } }
        c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,uCol.z); c=uCol.y>1.?mix(c,c*c*(3.-2.*c),(uCol.y-1.)*2.):mix(vec3(.40)*smoothstep(0.,.25,c)+c*.4,c,1.-(1.-uCol.y)*1.6); c=clamp(c,0.,1.);
        c+=(h(gl_FragCoord.xy)-.5)*.0036; if(uCol.w>.01) c+=(h(gl_FragCoord.xy+fract(uTime)*917.)-.5)*.018*uCol.w; /* a trace against bands in the sky, and grain only if wanted */
        if(uFin.z>.001){ float b=max(0.,(1.-uAspect/2.39)*.5)*uFin.z; c*=smoothstep(b-.0008,b+.0008,vUv.y)*smoothstep(b-.0008,b+.0008,1.-vUv.y); }
        gl_FragColor=vec4(c,1.); }`,
    }),
  );
  /** Smooths stair-steps on edges and shimmer far away, then brings back fine detail. */
  private finish = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, uP: { value: new THREE.Vector2() }, uSharp: { value: 0.3 } },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uP; uniform float uSharp;
      float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); } vec3 S(vec2 o){ return textureLod(t,vUv+o*uP,0.).rgb; }
      void main(){ vec3 c=S(vec2(0.)), n=S(vec2(0.,1.)), s=S(vec2(0.,-1.)), e=S(vec2(1.,0.)), w=S(vec2(-1.,0.));
        float lc=L(c), ln=L(n), ls=L(s), le=L(e), lw=L(w), hi=max(lc,max(max(ln,ls),max(le,lw))), lo=min(lc,min(min(ln,ls),min(le,lw))), rng=hi-lo; vec3 o=c;
        if(rng>max(.035,hi*.115)){
          float nw=L(S(vec2(-1.,1.))), ne=L(S(vec2(1.,1.))), sw=L(S(vec2(-1.,-1.))), se=L(S(vec2(1.,-1.)));
          float hz=abs(nw+sw-2.*lw)+2.*abs(ln+ls-2.*lc)+abs(ne+se-2.*le), vt=abs(nw+ne-2.*ln)+2.*abs(lw+le-2.*lc)+abs(sw+se-2.*ls); bool H=hz>=vt;
          float a=H?ls:lw, b=H?ln:le, ga=abs(a-lc), gb=abs(b-lc); vec2 stp=H?vec2(0.,uP.y):vec2(uP.x,0.); float mean, g=max(ga,gb)*.25; if(ga>=gb){ stp=-stp; mean=.5*(a+lc); } else mean=.5*(b+lc);
          vec2 p=vUv+stp*.5, d=H?vec2(uP.x,0.):vec2(0.,uP.y), p1=p-d, p2=p+d; float e1=0.,e2=0.; bool d1=false,d2=false;
          for(int i=0;i<9;i++){ float k=i<3?1.:i<6?2.:4.; if(!d1){ e1=L(textureLod(t,p1,0.).rgb)-mean; d1=abs(e1)>=g; if(!d1) p1-=d*k; } if(!d2){ e2=L(textureLod(t,p2,0.).rgb)-mean; d2=abs(e2)>=g; if(!d2) p2+=d*k; } if(d1&&d2) break; }
          float q1=H?vUv.x-p1.x:vUv.y-p1.y, q2=H?p2.x-vUv.x:p2.y-vUv.y, len=q1+q2; bool near1=q1<q2; float en=near1?e1:e2; float off=((en<0.)!=(lc-mean<0.))?.5-min(q1,q2)/len:0.;
          float sub=abs((2.*(ln+ls+le+lw)+nw+ne+sw+se)/12.-lc)/rng; sub=clamp(sub,0.,1.); sub=sub*sub*(3.-2.*sub); off=max(off,sub*sub*.70); o=textureLod(t,vUv+stp*off,0.).rgb; }
        // Sharpen by how much room there is, so that edges do not get halos
        vec3 mn=min(o,min(min(n,s),min(e,w))), mx=max(o,max(max(n,s),max(e,w))); vec3 amp=sqrt(clamp(min(mn,1.-mx)/max(mx,vec3(1e-3)),0.,1.)); vec3 k=-amp*mix(.0,.20,uSharp); o=clamp((o+(n+s+e+w)*k)/(1.+4.*k),0.,1.);
        gl_FragColor=vec4(o,1.); }`,
    }),
  );
  private ldr = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  private sharp = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
  private up = new Upscaler();
  /** Paints the picture in a style of its own. */
  art = new Art();
  /** Darkens corners and the places where things touch the ground, and lets beams of sunlight stream past whatever stands in front of the Sun. */
  private near = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        tD: { value: null },
        tC: { value: null },
        uT: { value: new THREE.Vector2() },
        uNF: { value: new THREE.Vector2() },
        uSun: { value: new THREE.Vector4() },
        uAo: { value: 1 },
        uL: { value: new THREE.Vector4() },
        uGi: { value: 0 },
      },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform highp sampler2D tD; uniform sampler2D tC; uniform vec2 uT,uNF; uniform vec4 uSun,uL; uniform float uAo,uGi;
      const int B4[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); // a pattern of four by four dots, which the soft blur afterwards takes out completely
      float Z(vec2 u){ float d=textureLod(tD,u,0.).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
      vec3 P(vec2 u){ float z=Z(u); return vec3((u*2.-1.)*uT*z,-z); }
      void main(){ vec2 px=1./vec2(textureSize(tD,0)); vec3 p=P(vUv); float z=-p.z, n1=(float(B4[(int(gl_FragCoord.y)&3)*4+(int(gl_FragCoord.x)&3)])+.5)/16., ao=1.; vec3 gi=vec3(0.);
        if(z<520.&&(uAo>.01||uL.w>.01)){ vec3 a=P(vUv+vec2(px.x*2.,0.))-p, b=p-P(vUv-vec2(px.x*2.,0.)), c=P(vUv+vec2(0.,px.y*2.))-p, e=p-P(vUv-vec2(0.,px.y*2.)); vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e)); float R=.5+.04*z, sr=min(R/(z*uT.y)*.5,.14), o=0.;
          for(int i=0;i<16;i++){ float k=(float(i)+n1)/16., t=k*31.4159+n1*6.2832; vec2 q=vUv+vec2(cos(t)*uT.y/uT.x,sin(t))*k*sr; vec3 v=P(q)-p; float l=dot(v,v); float g=max(dot(v,N)-.012*z-.01,0.)/(l+.02*R*R)*smoothstep(R*R*1.6,0.,l)*R; o+=g; if(uGi>.01) gi+=min(textureLod(tC,q,0.).rgb,2.)*g; }
          ao=1.-clamp(o/16.*1.9*uAo,0.,.85)*smoothstep(520.,180.,z);
          // Light that one thing throws onto the next: a red wall colours the sand beside it
          if(uGi>.01){ vec3 own=textureLod(tC,vUv,0.).rgb; gi*=uGi*.055*own/(max(own.r,max(own.g,own.b))+.12)*smoothstep(520.,180.,z); }
          // Small shadows that the big shadow map is too coarse for: blades, pebbles, the edge of a step
          if(uL.w>.01&&z<170.&&dot(N,uL.xyz)>.02){ float len=.16+.030*z, oc=0.; for(int i=0;i<12;i++){ float t=(float(i)+n1)/12.; vec3 q=p+N*(.006+.0022*z)+uL.xyz*len*t*t; vec2 u=q.xy/(-q.z)/uT*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float dz=-q.z-Z(u); if(dz>.006+.0018*z&&dz<.22+.035*z){ oc=1.-t*.55; break; } } ao*=1.-.50*oc*uL.w*smoothstep(170.,90.,z)*smoothstep(.02,.18,dot(N,uL.xyz)); } }
        vec3 s=vec3(0.); if(uSun.w>.001){ vec2 d=(uSun.xy-vUv); for(int i=0;i<34;i++){ float k=(float(i)+n1)/34.; vec2 u=vUv+d*k*.96; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) continue; float open=step(.999999,textureLod(tD,u,0.).r); vec2 g=(uSun.xy-u)*vec2(uT.x/uT.y,1.); s+=min(textureLod(tC,u,0.).rgb,1.4)*open*exp(-dot(g,g)*6.)*(1.-k*.35); } s*=uSun.w/34.; }
        gl_FragColor=vec4(s+gi,ao); }`,
    }),
  );
  /** Like an eye, or a camera on automatic: it opens a little in the dark and closes in glaring light. */
  private eyeA = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private eyeB = this.eyeA.clone();
  private eyeOf: Stage | null = null;
  private eye = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, tP: { value: null }, uK: { value: 1 }, uOn: { value: 0 } },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `uniform sampler2D t,tP; uniform float uK,uOn; void main(){ float s=0.,w=0.; for(int y=0;y<9;y++) for(int x=0;x<12;x++){ vec2 u=(vec2(float(x),float(y))+.5)/vec2(12.,9.); float q=1.-.6*length(u-.5); s+=log(clamp(dot(textureLod(t,u,0.).rgb,vec3(.2126,.7152,.0722)),.004,6.))*q; w+=q; } float L=exp(s/w), g=mix(1.,clamp(pow(.26/L,.42),.74,1.55),uOn), p=texture2D(tP,vec2(.5)).r; if((floatBitsToUint(g)&0x7f800000u)==0x7f800000u) g=1.; if((floatBitsToUint(p)&0x7f800000u)==0x7f800000u||p<.5||p>2.) p=g; gl_FragColor=vec4(vec3(uK>.99?g:mix(p,g,uK)),1.); }`,
    }),
  );
  private meter(r: THREE.WebGLRenderer, pic: THREE.Texture, s: Stage, two: boolean, dt: number) {
    const u = (this.eye.material as THREE.ShaderMaterial).uniforms;
    u.t.value = pic;
    u.tP.value = this.eyeA.texture;
    u.uOn.value = s.fx ? this.opt.eye : 0;
    u.uK.value = this.eyeOf !== s && !two ? 1 : 1 - Math.exp(-dt * 1.3);
    if (!two) this.eyeOf = s;
    r.setRenderTarget(this.eyeB);
    this.eye.render(r);
    [this.eyeA, this.eyeB] = [this.eyeB, this.eyeA];
    return this.eyeA.texture;
  }
  private lay = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, uP: { value: new THREE.Vector2() } },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.SrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform vec2 uP; void main(){ vec4 s=vec4(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=textureLod(t,vUv+(vec2(float(x),float(y))-1.5)*uP,0.); gl_FragColor=s/16.; }`,
    }),
  );
  private half = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  /** Contact shadows and sunbeams on or off. */
  get rich() {
    return this.richOn;
  }
  set rich(on: boolean) {
    if (on === this.richOn) return;
    this.richOn = on;
    this.depths(true);
    void on;
  }
  setLook(id: string) {
    this.art.look = id;
    this.depths(true);
  }
  private deep = false;
  private depths(on: boolean) {
    if (on === this.deep) return;
    this.deep = on;
    const w = this.a.width,
      h = this.a.height;
    for (const t of [this.a, this.b]) {
      t.dispose();
      t.depthTexture?.dispose();
      t.depthTexture = on ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null;
    }
  }
  private calm = new Steady();
  private calmOf: Stage | null = null;
  private richOn = false;
  private first: Stage | null = null;
  private flare = new THREE.Vector3();
  private last = new THREE.Matrix3();
  private turned = new THREE.Matrix3();
  private lastOf: Stage | null = null;
  /** Blur from turning the head, as a film camera shows it. */
  shutter = 0;
  private depthFx(s: Stage, t: THREE.WebGLRenderTarget) {
    if (s === this.first) this.flare.z = 0;
    if (!this.richOn || !s.fx) return;
    const r = this.renderer,
      c = s.camera,
      u = (this.near.material as THREE.ShaderMaterial).uniforms,
      k = Math.tan((c.fov * Math.PI) / 360) / c.zoom;
    u.tD.value = t.depthTexture;
    u.tC.value = t.texture;
    u.uT.value.set(k * c.aspect, k);
    u.uNF.value.set(c.near, c.far);
    SUN.copy(s.fx.sun).transformDirection(c.matrixWorldInverse);
    const f = -SUN.z,
      on = f > 0.05 && s.fx.sun.y > -0.03;
    if (s === this.first)
      this.flare.set(
        0.5 + SUN.x / Math.max(f, 0.05) / (k * c.aspect) / 2,
        0.5 + SUN.y / Math.max(f, 0.05) / k / 2,
        f > 0.1 && s.fx.sun.y > -0.02 ? Math.min(1, (f - 0.1) * 4) * (s.fx.clear ?? 1) : 0,
      );
    u.uSun.value.set(
      0.5 + SUN.x / Math.max(f, 0.05) / (k * c.aspect) / 2,
      0.5 + SUN.y / Math.max(f, 0.05) / k / 2,
      f,
      on ? s.fx.air * this.opt.rays * Math.min(1, (f - 0.05) * 3) : 0,
    );
    u.uSun.value.w *= s.fx.clear ?? 1;
    u.uAo.value = this.opt.ao;
    u.uL.value.set(SUN.x, SUN.y, SUN.z, s.fx.con === undefined ? 0 : s.fx.con * this.opt.con);
    u.uGi.value = this.opt.gi;
    r.setRenderTarget(this.half);
    this.near.render(r);
    const q = (this.lay.material as THREE.ShaderMaterial).uniforms;
    q.t.value = this.half.texture;
    q.uP.value.set(1 / this.half.width, 1 / this.half.height);
    r.autoClear = false;
    r.setRenderTarget(t);
    this.lay.render(r);
    r.autoClear = true;
  }
  /** Things much nearer or farther than the point of focus melt into soft discs. */
  private lens = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: {
        t: { value: null },
        tD: { value: null },
        uNF: { value: new THREE.Vector2() },
        uF: { value: new THREE.Vector3() },
      },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t; uniform highp sampler2D tD; uniform vec2 uNF; uniform vec3 uF; float Z(vec2 u){ float d=textureLod(tD,u,0.).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); } float C(vec2 u){ return clamp((1./uF.x-1./max(Z(u),.05))*uF.x/(1.+uF.x*.35)*uF.y,-1.,.55); }
      void main(){ float c0=C(vUv); const float n=.2; vec3 s=min(textureLod(t,vUv,0.).rgb,12.); float w=1.; const float R=.0125; float mx=abs(c0); for(int i=0;i<6;i++){ float a=float(i)*1.0472+n*6.28; mx=max(mx,-C(vUv+vec2(cos(a)/uF.z,sin(a))*R*.8)); }
        if(mx>.03) for(int i=0;i<34;i++){ float k=(float(i)+.5)/34., a=float(i)*2.39996+n*6.2832, r=sqrt(k)*mx; vec2 u=vUv+vec2(cos(a)/uF.z,sin(a))*r*R; float c=C(u), g=c<c0-.05?smoothstep(r-.12,r+.04,abs(c)):smoothstep(r-.12,r+.04,min(abs(c),max(abs(c0),.0))+.02); vec3 q=min(textureLod(t,u,0.).rgb,12.); g*=1.+.25*dot(q,vec3(.33)); s+=q*g; w+=g; } gl_FragColor=vec4(s/w,1.); }`,
    }),
  );
  private lensRt: THREE.WebGLRenderTarget | null = null;
  private lensK = 0;
  /** What the person chose in the graphics menu. */
  flash = 1;
  opt = {
    rays: 1,
    ao: 1,
    flare: 1,
    focus: true,
    glow: 1,
    bright: 1,
    contrast: 1,
    colour: 1,
    grain: 0,
    sharp: 1,
    vig: 1,
    tint: 0,
    bars: 0,
    con: 1,
    gi: 1,
    eye: 1,
    tone: 1,
    lens: 1,
  };
  private barsNow = 0;
  /** 0 = natural, 1 = like cinema film. */
  film = 0;
  private filmNow = 0;
  clean = true;
  veil = new THREE.Vector4(0, 0, 0, 0);
  blur = 0;
  bloomOn = true;

  constructor(private renderer: THREE.WebGLRenderer) {
    const o = { type: THREE.HalfFloatType, samples: 4 };
    this.a = new THREE.WebGLRenderTarget(4, 4, o);
    this.b = new THREE.WebGLRenderTarget(4, 4, o);
    this.post = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.depths(true);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.7, 1);
  }

  /** Compiles a stage's shaders ahead of time, so its first frame does not stall. */
  async warm(stage: Stage) {
    const r = this.renderer;
    r.setRenderTarget(this.b);
    const p = r.compileAsync(stage.scene, stage.camera);
    r.setRenderTarget(null);
    await p;
  }

  /** Gives a picture another size, together with its depth. While another place is on the screen the old depth may still be on the card with its old size; three would then join two sizes in one, the card refuses, and the place stays black. So the depth is always made new. */
  private fit(t: THREE.WebGLRenderTarget, w: number, h: number) {
    const d = t.depthTexture as THREE.DepthTexture | null,
      i = d?.image as { width: number; height: number } | undefined;
    if (t.width === w && t.height === h && (!i || (i.width === w && i.height === h))) return;
    t.dispose();
    if (d) {
      d.dispose();
      t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    }
    t.setSize(w, h);
  }
  resize(w: number, h: number, samples: number) {
    frameSize.set(w, h);
    for (const t of [this.a, this.b]) {
      if (t.samples !== samples) {
        t.dispose();
        t.samples = samples;
        if (t.depthTexture) {
          t.depthTexture.dispose();
          t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
        }
      }
      this.fit(t, w, h);
    }
    this.half.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
    this.post.setSize(w, h);
    this.ldr.setSize(w, h);
    this.sharp.setSize(w, h);
    {
      const k = Math.min(1, 1080 / h);
      this.bloom.setSize(Math.round(w * k), Math.round(h * k));
    } // a glow has no fine detail
    const lone = this.plain;
    if (lone.width !== w || lone.height !== h) lone.setSize(w, h);
  }

  private over(s: Stage) {
    const r = this.renderer;
    for (const l of [s.near, s.overlay]) {
      if (!l) continue;
      r.autoClear = false;
      r.clearDepth();
      r.render(l.scene, l.camera);
      r.autoClear = true;
    }
  }
  private spare = 0;
  /** While one place turns into another and the card is too slow for both, each is drawn in every second picture. */ share = false;
  private turnN = 0;
  private toWas: Stage | null = null;
  private lastA: THREE.Texture | null = null;
  render(from: Stage, to: Stage | null, k: number, dt: number, time: number) {
    const r = this.renderer; // the second picture is only needed while one place turns into another; in between, its memory is given back
    if (to) {
      this.spare = 0;
      this.fit(this.b, this.a.width, this.a.height);
    } else if (++this.spare === 400 && this.a.width * this.a.height > 1.8e6) this.fit(this.b, 4, 4);
    const fresh = to !== this.toWas;
    this.toWas = to;
    if (fresh) this.turnN = 0;
    const turn = to && this.share && !fresh ? ++this.turnN & 1 : -1,
      drawA = turn !== 1 || !this.lastA,
      drawB = turn !== 0;
    if (drawA) from.prepare?.(r);
    if (drawB) to?.prepare?.(r);
    this.first = from;
    const A =
      from.single && from.scene.children.length < 2 && !from.near && !from.overlay && !from.fx && !this.art.on
        ? this.plain
        : this.a; // with real models in it a place needs to know what is in front
    r.setRenderTarget(A);
    if (drawA) r.clear();
    const calm = !to && !!from.steady && !!A.depthTexture;
    if (calm && drawA) {
      if (this.calmOf !== from) this.calm.reset();
      this.calm.nudge(from.camera, A.width, A.height);
    }
    this.calmOf = calm ? from : null;
    let pictureA: THREE.Texture = A.texture;
    if (!drawA) pictureA = this.lastA!;
    else {
      r.render(from.scene, from.camera);
      if (calm) this.calm.straight(from.camera);
      this.depthFx(from, A);
      if (calm) {
        const more = !!(from.near || from.overlay),
          t = this.calm.blend(r, A, from.camera, more);
        if (!more) pictureA = t;
      }
      this.over(from);
    }
    this.lastA = to ? pictureA : null;
    if (to && drawB) {
      r.setRenderTarget(this.b);
      r.clear();
      r.render(to.scene, to.camera);
      this.depthFx(to, this.b);
      this.over(to);
    }
    const m = (this.mixer.material as THREE.ShaderMaterial).uniforms;
    m.tA.value = pictureA;
    m.tB.value = this.b.texture;
    m.uMix.value = to ? k : 0;
    m.uKind.value = to ? this.kind : 0;
    m.uAsp.value = innerWidth / innerHeight;
    m.uRaw.value = to ? this.raw : 0;
    m.uEA.value = from.exposure;
    m.uEB.value = to?.exposure ?? 1;
    m.uVeil.value.copy(this.veil);
    {
      const c = from.camera,
        k2 = Math.tan((c.fov * Math.PI) / 360) / c.zoom,
        now = this.turned.setFromMatrix4(c.matrixWorld),
        use = this.shutter > 0 && this.lastOf === from && dt > 0.002;
      m.uT.value.set(k2 * c.aspect, k2);
      m.uShut.value = use ? Math.min(1, 0.012 / dt) * this.shutter : 0;
      if (use) (m.uTurn.value as THREE.Matrix3).copy(this.last).transpose().multiply(now);
      this.last.copy(now);
      this.lastOf = from;
      const hz = this.richOn ? (from.fx?.haze ?? 0) : 0;
      m.uHaze.value = hz;
      m.tD.value = this.richOn ? this.a.depthTexture : null;
      m.uNF.value.set(c.near, c.far);
    }
    m.uBlur.value = this.blur;
    m.uHeat.value = to ? (from.heat ?? 0) * (1 - k) + (to.heat ?? 0) * k : (from.heat ?? 0);
    m.uTime.value = time;
    r.setRenderTarget(this.post);
    this.mixer.render(r);
    let pic = this.post;
    {
      const f = from.sharpAt;
      this.lensK += ((f && !to && this.opt.focus ? f.k : 0) - this.lensK) * Math.min(1, dt * 2.5);
      if (f && this.richOn && this.lensK > 0.02 && this.a.depthTexture) {
        const L = (this.lensRt ??= new THREE.WebGLRenderTarget(4, 4, {
          type: THREE.HalfFloatType,
          depthBuffer: false,
        }));
        if (L.width !== this.post.width || L.height !== this.post.height)
          L.setSize(this.post.width, this.post.height);
        const u = (this.lens.material as THREE.ShaderMaterial).uniforms;
        u.t.value = this.post.texture;
        u.tD.value = this.a.depthTexture;
        u.uNF.value.set(from.camera.near, from.camera.far);
        u.uF.value.set(f.d, this.lensK, this.post.width / this.post.height);
        r.setRenderTarget(L);
        this.lens.render(r);
        pic = L;
        r.setRenderTarget(this.post);
      }
    }
    if (this.bloomOn) {
      this.bloom.strength =
        (to ? THREE.MathUtils.lerp(from.bloom, to.bloom, k) : from.bloom) *
        (1 + 0.35 * this.filmNow) *
        this.opt.glow;
      this.bloom.radius = 0.7 + 0.2 * this.filmNow;
      this.bloom.render(r, pic, pic, dt, false);
    }
    const g = (this.grade.material as THREE.ShaderMaterial).uniforms;
    g.tA.value = pic.texture;
    g.uTime.value = time;
    g.tD.value = this.richOn ? this.a.depthTexture : null;
    (g.uFlare.value as THREE.Vector3)
      .copy(this.flare)
      .setZ(this.flare.z * (to ? 1 - k : 1) * (this.richOn ? this.opt.flare : 0));
    {
      const o = this.opt;
      this.barsNow += (o.bars - this.barsNow) * (1 - Math.exp(-dt * 5));
      g.uCol.value.set(o.bright * this.flash, o.contrast, o.colour, o.grain);
      g.uFin.value.set(o.vig, o.tint, this.barsNow, 0);
    }
    {
      const a = from.rain ?? 0,
        b = to?.rain ?? 0,
        q = to ? k : 0;
      g.uRain.value = (a * (1 - q) + b * q) * this.opt.lens;
      g.uStreak.value = (from.rainOut ? 0 : a) * (1 - q) + (to?.rainOut ? 0 : b) * q;
    }
    g.uTone.value = this.opt.tone * ((from.fx ? 1 : 0) * (to ? 1 - k : 1) + (to?.fx ? k : 0));
    g.tE.value = this.meter(r, pic.texture, from, !!to, dt);
    g.uAspect.value = this.post.width / this.post.height;
    this.filmNow += (this.film - this.filmNow) * (1 - Math.exp(-dt * 4));
    g.uFilm.value = this.filmNow;
    g.uLook.value = to ? THREE.MathUtils.lerp(from.tone ?? 0, to.tone ?? 0, k) : (from.tone ?? 0);
    const screen = r.getDrawingBufferSize(SIZE),
      same = Math.abs(screen.x - this.ldr.width) < 2 && Math.abs(screen.y - this.ldr.height) < 2;
    r.setRenderTarget(this.ldr);
    this.grade.render(r);
    let done = this.ldr.texture;
    if (this.art.on)
      done = this.art.render(r, this.ldr, this.deep ? this.a.depthTexture : null, from.camera, time);
    const f = (this.finish.material as THREE.ShaderMaterial).uniforms;
    f.t.value = done;
    f.uP.value.set(1 / this.ldr.width, 1 / this.ldr.height);
    f.uSharp.value = (same ? 0.16 : 0.42) * this.opt.sharp + (calm ? 0.1 : 0);
    r.setRenderTarget(same ? null : this.sharp);
    this.finish.render(r);
    if (!same) {
      r.setRenderTarget(null);
      this.up.render(r, this.sharp.texture);
    }
  }
}
