import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
/** Halton numbers: eight places inside one dot, evenly spread. */
const SPOTS = [
  [0.5, 0.333],
  [0.25, 0.667],
  [0.75, 0.111],
  [0.125, 0.444],
  [0.625, 0.778],
  [0.375, 0.222],
  [0.875, 0.556],
  [0.0625, 0.889],
].map(([x, y]) => [x - 0.5, y - 0.5]);

/** Takes the grain and the shimmer out of a picture. Every frame looks at a slightly different place inside each dot. The pictures before are moved to where
    they belong now, with the help of the depth, and all are blended. So a view that stands still gets finer and finer, and one that moves stays calm. */
export class Steady {
  private a = this.make();
  private b = this.make();
  private fresh = true;
  private n = 0;
  private pos = new THREE.Vector3();
  private inv = new THREE.Matrix3();
  private tan = new THREE.Vector2(1, 1);
  private keep = new THREE.Matrix4();
  private keepI = new THREE.Matrix4();
  private u = {
    tC: { value: null as THREE.Texture | null },
    tD: { value: null as THREE.Texture | null },
    tH: { value: null as THREE.Texture | null },
    uNF: { value: new THREE.Vector2() },
    uInv: { value: new THREE.Matrix3() },
    uOld: { value: new THREE.Matrix3() },
    uTan: { value: new THREE.Vector2() },
    uTan0: { value: new THREE.Vector2() },
    uMove: { value: new THREE.Vector3() },
    uFresh: { value: 1 },
  };
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      fragmentShader: `varying vec2 vUv; float ok1(float c){ uint b=floatBitsToUint(c); return (b&0x7f800000u)!=0x7f800000u?c:b==0x7f800000u?60.:0.; } vec3 ok(vec3 c){ return vec3(ok1(c.r),ok1(c.g),ok1(c.b)); } uniform sampler2D tC,tH; uniform highp sampler2D tD; uniform vec2 uNF,uTan,uTan0; uniform mat3 uInv,uOld; uniform vec3 uMove; uniform float uFresh;
    vec3 sq(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 op(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
    vec4 old(vec2 uv){ vec2 s=vec2(textureSize(tH,0)), p=uv*s-.5, i=floor(p), f=p-i; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2; vec2 a=(i-.5)/s, b=(i+.5+w2/w)/s, c=(i+2.5)/s;
      vec4 o=textureLod(tH,vec2(b.x,a.y),0.)*w.x*w0.y+textureLod(tH,vec2(a.x,b.y),0.)*w0.x*w.y+textureLod(tH,b,0.)*w.x*w.y+textureLod(tH,vec2(c.x,b.y),0.)*w3.x*w.y+textureLod(tH,vec2(b.x,c.y),0.)*w.x*w3.y; o/=w.x*w0.y+w0.x*w.y+w.x*w.y+w3.x*w.y+w.x*w3.y; o.a=textureLod(tH,uv,0.).a; return max(o,0.); }
    void main(){ ivec2 P=ivec2(gl_FragCoord.xy), M=textureSize(tC,0)-1; vec3 now=sq(min(ok(texelFetch(tC,P,0).rgb),60.)); if(uFresh>.5){ gl_FragColor=vec4(op(now),.0157); return; }
      vec3 mean=vec3(0.), s2=vec3(0.), lo=vec3(9.), hi=vec3(0.); float d=1.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ ivec2 q=clamp(P+ivec2(x,y),ivec2(0),M); vec3 c=sq(min(ok(texelFetch(tC,q,0).rgb),60.)); mean+=c; s2+=c*c; lo=min(lo,c); hi=max(hi,c); d=min(d,texelFetch(tD,q,0).r); } mean/=9.; vec3 sd=sqrt(max(s2/9.-mean*mean,0.));
      float z=uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); vec3 p=uInv*vec3((vUv*2.-1.)*uTan,-1.)*z+uMove, v=transpose(uOld)*p; vec2 q=(v.xy/max(-v.z,1e-4))/uTan0*.5+.5; if(v.z>-1e-4||any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))){ gl_FragColor=vec4(op(mix(now,mean,.6)),.0157); return; } // what has just come into view starts soft, not grainy
      float mv=length((q-vUv)*vec2(M+1)), rest=1.-smoothstep(.01,.3,mv); vec4 H=mv<.02?texelFetch(tH,P,0):old(q); vec3 h=sq(ok(H.rgb)); if((floatBitsToUint(H.a)&0x7f800000u)==0x7f800000u) H.a=0.; float w=mix(1.35,3.,rest); vec3 k=clamp(h,max(mix(lo,lo-(hi-lo)*.35,rest),mean-sd*w)-.003,min(mix(hi,hi+(hi-lo)*.35,rest),mean+sd*w)+.003); float n=H.a*64., off=length(k-h)/(length(sd)+.015); n*=1.-.6*smoothstep(.25,1.6,off); n=min(n,mix(12.,64.,rest)); vec3 o=mix(k,now,1./(n+1.)); gl_FragColor=vec4(op(o),min(n+1.,64.)/64.); }`,
    }),
  );
  private copy = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: null } },
      vertexShader: VERT,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
      fragmentShader: `uniform sampler2D t; void main(){ gl_FragColor=vec4(texelFetch(t,ivec2(gl_FragCoord.xy),0).rgb,1.); }`,
    }),
  );
  private make() {
    return new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  }
  reset() {
    this.fresh = true;
  }
  /** Moves the view by a part of a dot. Call `straight` after the picture is drawn. */
  nudge(c: THREE.PerspectiveCamera, w: number, h: number) {
    this.keep.copy(c.projectionMatrix);
    this.keepI.copy(c.projectionMatrixInverse);
    this.n = (this.n + 1) % 8;
    const [x, y] = SPOTS[this.n];
    c.projectionMatrix.elements[8] += (x * 2) / w;
    c.projectionMatrix.elements[9] += (y * 2) / h;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  straight(c: THREE.PerspectiveCamera) {
    c.projectionMatrix.copy(this.keep);
    c.projectionMatrixInverse.copy(this.keepI);
  }
  /** Blends the new picture with those before. `back` puts the result into the target again, so that more can be drawn over it. */
  blend(
    r: THREE.WebGLRenderer,
    t: THREE.WebGLRenderTarget,
    c: THREE.PerspectiveCamera,
    back: boolean,
  ): THREE.Texture {
    const u = this.u,
      k = Math.tan((c.fov * Math.PI) / 360) / c.zoom;
    if (this.a.width !== t.width || this.a.height !== t.height) {
      this.a.setSize(t.width, t.height);
      this.b.setSize(t.width, t.height);
      this.fresh = true;
    }
    if (c.position.distanceToSquared(this.pos) > 36) this.fresh = true;
    u.tC.value = t.texture;
    u.tD.value = t.depthTexture;
    u.tH.value = this.a.texture;
    u.uNF.value.set(c.near, c.far);
    u.uTan.value.set(k * c.aspect, k);
    u.uInv.value.setFromMatrix4(c.matrixWorld);
    u.uOld.value.copy(this.inv);
    u.uTan0.value.copy(this.tan);
    u.uMove.value.setFromMatrixPosition(c.matrixWorld).sub(this.pos);
    u.uFresh.value = this.fresh ? 1 : 0;
    this.fresh = false;
    const auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.b);
    this.quad.render(r);
    const q = this.a;
    this.a = this.b;
    this.b = q;
    this.pos.setFromMatrixPosition(c.matrixWorld);
    this.inv.copy(u.uInv.value);
    this.tan.copy(u.uTan.value);
    if (back) {
      (this.copy.material as THREE.ShaderMaterial).uniforms.t.value = this.a.texture;
      r.setRenderTarget(t);
      this.copy.render(r);
    }
    r.autoClear = auto;
    return this.a.texture;
  }
}
