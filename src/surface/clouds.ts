import * as THREE from 'three';
import { frameSize } from '../lib/upscale';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FAST_NOISE } from '../lib/glsl';

/** Shape of the cloud layer, shared by the sky, and by the shadows that clouds throw on the land. p in metres. */
export const CLOUD_SHAPE = /* glsl */ `
#ifndef NZ_VOLUME
#define NZ_VOLUME
uniform highp sampler3D tNz;
#endif
uniform highp sampler3D tCl; uniform vec2 uWindP; uniform vec2 uLayer; uniform float uVolK,uCumV;
float cloudCover(vec2 p){ p+=uWindP; float n=textureLod(tNz,vec3(p/5600.,uTime*.004+3.)/12.,0.).r*1.15+.55*textureLod(tNz,vec3(p/2100.,uTime*.008+7.)/12.,0.).r; float th=mix(.40,-.95,uCumV); return smoothstep(th,th+.42,n); }
float cloudShade(vec2 wp){ if(uVolK<.01||uCumV<.02||uSun.y<.02) return 1.; vec2 p=wp+uSun.xz/max(uSun.y,.18)*(uLayer.x+350.); float c=cloudCover(p); if(c<.02) return 1.; float s=textureLod(tCl,vec3(p+uWindP,uLayer.x+500.)/3400.,0.).r; float d=max(0.,s-(1.-c*.92))/max(c*.92,.05); return 1.-.66*smoothstep(.02,.34,d)*uVolK*(1.-uStorm); }
`;
let vol: THREE.Texture | null = null;
/** Bakes billowy noise into a volume: r large billows, g and b finer ones. */
export function billows(renderer: THREE.WebGLRenderer) {
  if (vol) return vol;
  const S = 96,
    rt = new THREE.WebGL3DRenderTarget(S, S, S, { depthBuffer: false, type: THREE.UnsignedByteType }),
    t = rt.texture;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    uniforms: { z: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float z;
    vec3 h3(vec3 p){ p=fract((p+1.)*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
    float W(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float d=9.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int w=-1;w<2;w++){ vec3 o=vec3(x,y,w), r=o+h3(mod(i+o,n))-f; d=min(d,dot(r,r)); } return 1.-min(1.,sqrt(d)); }
    float G(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i,u=f*f*(3.-2.*f); float r=0.; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2),w=mix(1.-u,u,o); r+=dot(h3(mod(i+o,n))*2.-1.,f-o)*w.x*w.y*w.z; } return r; }
    void main(){ vec3 p=vec3(vUv,z); float pe=.5+.9*(G(p,4.)*.55+G(p,8.)*.28+G(p,16.)*.14), w1=W(p,4.)*.625+W(p,8.)*.25+W(p,16.)*.125, w2=W(p,8.)*.625+W(p,16.)*.25+W(p,30.)*.125, w3=W(p,14.)*.6+W(p,28.)*.4; float pw=clamp((pe-(1.-w1)*.62)/(1.-(1.-w1)*.62),0.,1.); gl_FragColor=vec4(clamp(mix(pw,w1,.42)*1.22-.10,0.,1.),w2,w3,1.); }`,
  });
  const q = new FullScreenQuad(m);
  for (let i = 0; i < S; i++) {
    m.uniforms.z.value = (i + 0.5) / S;
    renderer.setRenderTarget(rt, i);
    q.render(renderer);
  }
  renderer.setRenderTarget(null);
  m.dispose();
  return (vol = t);
}
const ORDER = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
/** Real three-dimensional clouds. Each frame works out one sixteenth of the picture; the rest is carried over, turned with the head. */
export class CloudSky {
  on = false;
  steps = 44;
  private low = this.rt(4, 4);
  private a = this.rt(4, 4);
  private b = this.rt(4, 4);
  private march: THREE.ShaderMaterial;
  private fold: THREE.ShaderMaterial;
  private quad = new FullScreenQuad();
  private n = 0;
  private fresh = 2;
  private was = new THREE.Matrix3();
  private now = new THREE.Matrix3();
  private tan = new THREE.Vector2(1, 1);
  /** Uniforms for the sky and the ground. */
  readonly out = {
    tSkyC: { value: null as THREE.Texture | null },
    uRes: { value: new THREE.Vector2(1, 1) },
    tCl: { value: null as THREE.Texture | null },
    uVolK: { value: 0 },
    uWindP: { value: new THREE.Vector2() },
    uLayer: { value: new THREE.Vector2(1050, 2900) },
  };
  private rt(w: number, h: number) {
    const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
    t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
    return t;
  }
  constructor(renderer: THREE.WebGLRenderer, u: Record<string, THREE.IUniform>, atmos: string) {
    this.out.tCl.value = billows(renderer);
    this.march = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...u,
        ...this.out,
        uInv: { value: this.now },
        uTan: { value: this.tan },
        uJit: { value: new THREE.Vector2() },
        uCamY: { value: 0 },
        uCamP: { value: new THREE.Vector2() },
        uLow: { value: new THREE.Vector2() },
        uN: { value: 44 },
        uF: { value: 0 },
      },
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform mat3 uInv; uniform vec2 uTan,uJit,uCamP,uLow; uniform float uCamY,uF; uniform int uN; uniform vec3 uBoltP; ${FAST_NOISE} ${atmos}
      const float RE=6.371e6;
      float dens(vec3 p,float h,bool fine){ float c=cloudCover(p.xz); if(c<.01) return 0.; float tall=mix(.32,1.,c*c)*mix(.62,1.,uCumV); float pr=smoothstep(0.,.07,h)*(1.-smoothstep(tall*.45,tall,h)); float m=c*pr; if(m<.02) return 0.;
        vec3 q=p; q.xz+=uWindP; q.y*=1.15; float s=textureLod(tCl,q/3400.,0.).r; float d=max(0.,s-(1.-m*.94))/max(m*.94,.05); if(d<=0.) return 0.;
        if(fine){ vec3 w=q; w.xz+=uWindP*.35; float e=textureLod(tCl,w/860.,0.).g*.62+textureLod(tCl,w/270.,0.).b*.38; if(length(p.xz-uCamP)<7000.) e=e*.84+textureLod(tCl,w/94.,0.).b*.17; e=mix(1.-e,e,clamp(h*5.,0.,1.)); d=max(0.,d-(1.-e)*.62*(1.-d*.72)); } return d*d*.6+d*.4; }
      float hg(float m,float g){ float k=1.+g*g-2.*g*m; return (1.-g*g)/(12.566*k*sqrt(k)); }
      float hit(float y,float H){ float k=(1.-y*y)/RE; return (-y+sqrt(max(y*y+2.*k*H,0.)))/max(k,1e-9); }
      void main(){ vec2 px=(floor(vUv*uLow)+(uJit+.5)/4.)/uLow; vec3 d=normalize(uInv*vec3((px*2.-1.)*uTan,-1.)); vec4 o=vec4(0.,0.,0.,1.); float B=uLayer.x,T=uLayer.y;
        if(d.y>-.012&&uCumV>.01){ float t0=hit(d.y,B-uCamY), t1=min(hit(d.y,T-uCamY),t0+9000.); if(t0<62000.){
          float ig=fract(52.9829189*fract(dot(floor(vUv*uLow)*4.+uJit,vec2(.06711056,.00583715)))+uF*.61803), ds=(t1-t0)/float(uN), t=t0+ds*ig, Tr=1., dep=0., wsum=0.; vec3 S=vec3(0.); float mu=dot(d,uSun), day=smoothstep(-.10,.16,uSun.y);
          vec3 sc=mix(vec3(1.,.42,.17),vec3(1.,.965,.92),smoothstep(-.02,.30,uSun.y))*day*9.4*(1.-uStorm*.55)*uEc*uEc; vec3 up=mix(uZnL*.6+uHzL*.5,uZn*1.0+uHz*.75,smoothstep(.02,.35,uSun.y))*day*uEc+vec3(.004,.006,.012); vec3 dn=mix(uHz*vec3(.42,.40,.34),vec3(.34,.22,.20),1.-smoothstep(.0,.4,uEc))*day*mix(.22,1.,uEc);
          float ph0=mix(hg(mu,.78),hg(mu,-.18),.42), ph1=mix(hg(mu,.40),hg(mu,-.10),.45), ph2=.0796;
          for(int i=0;i<uN;i++){ vec3 p=vec3(uCamP.x,uCamY,uCamP.y)+d*t; float al=p.y+t*t*(1.-d.y*d.y)/(2.*RE), h=(al-B)/(T-B); p.y=al; float de=dens(p,h,true);
            if(de>.004){ float od=0., st=55., l=st*.5; for(int k=0;k<6;k++){ vec3 q=p+uSun*l; float hh=(q.y-B)/(T-B); if(hh>1.||hh<0.) break; od+=dens(q,hh,k<2)*st; st*=1.75; l+=st*.75; } od*=.032;
              float x=de*.036*ds, a=1.-exp(-x); float L=exp(-od)*ph0+exp(-od*.28)*ph1*.62+exp(-od*.08)*ph2*.44; float pw=1.-.55*exp(-de*9.)*(1.-max(mu,0.)); vec3 c=sc*L*pw*1.35+mix(dn,up,smoothstep(0.,.75,h))*(.30+.34*h)+vec3(.60,.66,.95)*uFlash*(.10+1.9*exp(-length(p.xz-uBoltP.xz)/1500.))*(.35+.9*de); S+=Tr*a*c; dep+=Tr*a*t; wsum+=Tr*a; Tr*=1.-a; if(Tr<.012){ Tr=0.; break; } }
            t+=ds; }
          if(wsum>.001){ float D=dep/wsum, hz=exp(-pow(D/27000.,1.35)); vec3 hc=skyColor(normalize(vec3(d.x,max(d.y,.02),d.z)))*(1.-Tr); S*=mix(1.,.40,smoothstep(.70,1.,uCumV)*(.45+.55*smoothstep(.1,.6,uStorm))); S=mix(hc,S,hz); } float edge=smoothstep(-.012,.008,d.y); o=vec4(S*edge,mix(1.,Tr,edge)); } }
        gl_FragColor=o; }`,
    });
    this.fold = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tL: { value: null },
        tH: { value: null },
        uInv: { value: this.now },
        uWas: { value: new THREE.Matrix3() },
        uTan: { value: this.tan },
        uJit: { value: new THREE.Vector2() },
        uFresh: { value: 1 },
        uLow: { value: new THREE.Vector2() },
      },
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform sampler2D tL,tH; uniform mat3 uInv,uWas; uniform vec2 uTan,uJit,uLow; uniform float uFresh;
      void main(){ ivec2 c=ivec2(gl_FragCoord.xy); vec4 cur=texture2D(tL,vUv-(uJit-1.5)/4./uLow); vec3 d=uWas*(uInv*vec3((vUv*2.-1.)*uTan,-1.)); vec2 p=d.xy/max(-d.z,1e-3)/uTan*.5+.5; bool in1=d.z<0.&&p.x>0.&&p.y>0.&&p.x<1.&&p.y<1.; if(!in1||uFresh>.5){ gl_FragColor=cur; return; }
        vec4 h=texture2D(tH,p); if(c.x%4==int(uJit.x)&&c.y%4==int(uJit.y)) h=mix(h,texelFetch(tL,c/4,0),.62); gl_FragColor=h; }`,
    });
  }
  reset() {
    this.fresh = 18;
  }
  render(
    r: THREE.WebGLRenderer,
    cam: THREE.PerspectiveCamera,
    time: number,
    wind: number,
    share: number,
    floor: number,
  ) {
    const o = this.out,
      up = 1 - THREE.MathUtils.smoothstep(cam.position.y - floor, 420, 760);
    o.uVolK.value = this.on ? up : 0;
    if (!o.uVolK.value) {
      this.fresh = 18;
      return;
    }
    o.uLayer.value.set(floor + 1050, floor + 2900);
    o.uWindP.value.set(time * (4 + wind * 0.9), time * (1.5 + wind * 0.35));
    const s = o.uRes.value.copy(frameSize),
      w = Math.max(16, Math.round((s.x * share) / 4)),
      h = Math.max(16, Math.round((s.y * share) / 4));
    if (this.low.width !== w || this.low.height !== h) {
      this.low.setSize(w, h);
      this.a.setSize(w * 4, h * 4);
      this.b.setSize(w * 4, h * 4);
      this.fresh = 18;
    }
    const k = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
    this.tan.set(k * cam.aspect, k);
    this.now.setFromMatrix4(cam.matrixWorld);
    const auto = r.autoClear;
    r.autoClear = false;
    // The first pictures after a jump run through all sixteen parts at once.
    const passes = this.fresh > 2 ? 4 : 1;
    for (let i = 0; i < passes; i++) {
      const j = ORDER[this.n++ % 16],
        m = this.march.uniforms,
        f = this.fold.uniforms;
      m.uJit.value.set(j % 4, j >> 2);
      f.uJit.value.set(j % 4, j >> 2);
      m.uLow.value.set(w, h);
      f.uLow.value.set(w, h);
      m.uN.value = this.steps;
      m.uF.value = this.n % 64;
      m.uCamY.value = cam.position.y;
      m.uCamP.value.set(cam.position.x, cam.position.z);
      this.quad.material = this.march;
      r.setRenderTarget(this.low);
      this.quad.render(r);
      f.tL.value = this.low.texture;
      f.tH.value = this.a.texture;
      (f.uWas.value as THREE.Matrix3).copy(this.was).transpose();
      f.uFresh.value = this.fresh === 18 ? 1 : 0;
      this.quad.material = this.fold;
      r.setRenderTarget(this.b);
      this.quad.render(r);
      [this.a, this.b] = [this.b, this.a];
      this.was.copy(this.now);
      if (this.fresh > 0) this.fresh--;
    }
    r.setRenderTarget(null);
    r.autoClear = auto;
    o.tSkyC.value = this.a.texture;
  }
}
