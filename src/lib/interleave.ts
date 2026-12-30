import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`;
const ORDER = [
  [0, 0],
  [1, 1],
  [1, 0],
  [0, 1],
];
/** Draws heavy pictures a quarter at a time. Every frame computes one dot of each block of four, a different one each time, and takes the other three
    from the pictures before, moved to where they belong now. A still view ends up with every dot computed many times over, so it is sharper than before, for a quarter of the work. */
export class Interleave {
  private low = this.make();
  private a = this.make(true);
  private b = this.make(true);
  private k = 0;
  private fresh = true;
  private quad: FullScreenQuad;
  private oldPos = new THREE.Vector3();
  private oldInv = new THREE.Matrix3();
  private oldTan = new THREE.Vector2(1, 1);
  private oldShift = 0;
  private u = {
    tN: { value: null as THREE.Texture | null },
    tH: { value: null as THREE.Texture | null },
    uOff: { value: new THREE.Vector2() },
    uJit: { value: new THREE.Vector2() },
    uInv: { value: new THREE.Matrix3() },
    uOldInv: { value: new THREE.Matrix3() },
    uTan: { value: new THREE.Vector2() },
    uOldTan: { value: new THREE.Vector2() },
    uMove: { value: new THREE.Vector3() },
    uShift: { value: new THREE.Vector2() },
    uZ: { value: 1 },
    uFresh: { value: 1 },
    uFloor: { value: 0.12 },
    uTight: { value: 1.4 },
  };
  constructor() {
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: VERT,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        fragmentShader: `varying vec2 vUv; uniform highp sampler2D tN,tH; uniform vec2 uOff,uJit,uTan,uOldTan,uShift; uniform mat3 uInv,uOldInv; uniform vec3 uMove; uniform float uZ,uFresh,uFloor,uTight;
      vec3 squash(vec3 c){ return c/(1.+max(c.r,max(c.g,c.b))); } vec3 open(vec3 c){ return c/max(1.-max(c.r,max(c.g,c.b)),1e-3); }
      vec2 was(vec3 P){ vec3 v=transpose(uOldInv)*P; if(v.z>-1e-6) return vec2(-9.); return ((v.xy/-v.z)/uOldTan-vec2(uShift.y*2.,0.))*.5+.5; }
      vec4 smoothTap(vec2 uv){ vec2 s=vec2(textureSize(tH,0)), p=uv*s-.5, i=floor(p), f=p-i; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2; vec2 a=(i-.5)/s, b=(i+.5+w2/w12)/s, c=(i+2.5)/s;
        vec4 o=textureLod(tH,vec2(b.x,a.y),0.)*w12.x*w0.y+textureLod(tH,vec2(a.x,b.y),0.)*w0.x*w12.y+textureLod(tH,b,0.)*w12.x*w12.y+textureLod(tH,vec2(c.x,b.y),0.)*w3.x*w12.y+textureLod(tH,vec2(b.x,c.y),0.)*w12.x*w3.y; float k=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; o/=k; o.a=textureLod(tH,uv,0.).a; return max(o,0.); }
      void main(){ ivec2 P=ivec2(gl_FragCoord.xy), c=P/2, m=textureSize(tN,0)-1; bool mine=(P.x&1)==int(uOff.x)&&(P.y&1)==int(uOff.y);
        vec3 mean=vec3(0.), sq=vec3(0.), lo=vec3(9.), hi=vec3(0.); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec3 q=squash(texelFetch(tN,clamp(c+ivec2(x,y),ivec2(0),m),0).rgb); mean+=q; sq+=q*q; lo=min(lo,q); hi=max(hi,q); } mean/=9.; vec3 sd=sqrt(max(sq/9.-mean*mean,0.));
        vec4 raw=texelFetch(tN,clamp(c,ivec2(0),m),0); vec3 now=squash(mine?raw.rgb:textureLod(tN,vUv-uJit,0.).rgb);
        if(uFresh>.5){ gl_FragColor=vec4(open(now),.125); return; }
        vec3 d=uInv*vec3((vUv*2.-1.+vec2(uShift.x*2.,0.))*uTan,-1.); float L=length(d); d/=L; float z=raw.a>0.?raw.a:uZ; vec2 q1=was(d*z+uMove), q2=was(d); vec4 H=vec4(0.); bool ok=false; vec3 mn=max(lo,mean-sd*uTight)-.004, mx=min(hi,mean+sd*uTight)+.004;
        float move=length((q1-vUv)*vec2(textureSize(tH,0))); now=mix(now,mean,.55*smoothstep(.4,3.,move));
        if(all(greaterThan(q1,vec2(0.)))&&all(lessThan(q1,vec2(1.)))){ H=move<.02?texelFetch(tH,P,0):smoothTap(q1); H.rgb=squash(H.rgb); ok=true; }
        if(raw.a<=0.&&distance(q1,q2)*float(textureSize(tH,0).x)>.3&&all(greaterThan(q2,vec2(0.)))&&all(lessThan(q2,vec2(1.)))){ vec4 h2=smoothTap(q2); h2.rgb=squash(h2.rgb); float e1=dot(H.rgb-now,H.rgb-now)+1e-5, e2=dot(h2.rgb-now,h2.rgb-now)+1e-5; H=ok?mix(h2,H,e2/(e1+e2)):h2; ok=true; }
        if(!ok){ gl_FragColor=vec4(open(mix(now,mean,.75)),.125); return; }
        vec3 k=clamp(H.rgb,mn,mx); float off=length(k-H.rgb)/(length(sd)+.02); H.rgb=k; float n=H.a*8.; n*=1.-.6*smoothstep(0.,1.5,off); n*=mix(1.,.72,smoothstep(.3,6.,move)); float w=mine?max(1./(n+1.),uFloor):.45/(n*1.6+1.); vec3 o=mix(H.rgb,now,clamp(w,0.,1.)); gl_FragColor=vec4(open(o),min(n+(mine?1.:0.),8.)/8.); }`,
      }),
    );
  }
  private make(linear = true) {
    const t = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    t.texture.minFilter = t.texture.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter;
    return t;
  }
  reset() {
    this.fresh = true;
  }
  get target() {
    return this.low;
  }
  get height() {
    return this.a.height;
  }
  get width() {
    return this.a.width;
  }
  /** The shift of the rays of this frame, for the shader that is about to run. */
  begin(w: number, h: number) {
    w += w & 1;
    h += h & 1;
    if (this.a.width !== w || this.a.height !== h) {
      this.a.setSize(w, h);
      this.b.setSize(w, h);
      this.low.setSize(w / 2, h / 2);
      this.fresh = true;
    }
    this.k = (this.k + 1) % 4;
    const [x, y] = ORDER[this.k];
    this.u.uOff.value.set(x, y);
    return this.u.uJit.value.set((x - 0.5) / w, (y - 0.5) / h);
  }
  /** Draws a quarter with `quad`, and puts the whole picture together. `z` is how far away things are when the shader does not say so in alpha. */
  draw(
    r: THREE.WebGLRenderer,
    quad: FullScreenQuad,
    o: {
      pos: THREE.Vector3;
      inv: THREE.Matrix3;
      tan: THREE.Vector2;
      shift?: number;
      z: number;
      floor?: number;
      tight?: number;
    },
  ): THREE.Texture {
    const u = this.u,
      s = o.shift ?? 0,
      auto = r.autoClear;
    r.autoClear = false;
    r.setRenderTarget(this.low);
    quad.render(r);
    u.tN.value = this.low.texture;
    u.tH.value = this.a.texture;
    u.uInv.value.copy(o.inv);
    u.uTan.value.copy(o.tan);
    u.uOldInv.value.copy(this.oldInv);
    u.uOldTan.value.copy(this.oldTan);
    u.uMove.value.copy(o.pos).sub(this.oldPos);
    u.uShift.value.set(s, this.oldShift);
    u.uZ.value = o.z;
    u.uFresh.value = this.fresh ? 1 : 0;
    u.uFloor.value = o.floor ?? 0.12;
    u.uTight.value = o.tight ?? 1.4;
    this.fresh = false;
    r.setRenderTarget(this.b);
    this.quad.render(r);
    r.setRenderTarget(null);
    r.autoClear = auto;
    const t = this.a;
    this.a = this.b;
    this.b = t;
    this.oldPos.copy(o.pos);
    this.oldInv.copy(o.inv);
    this.oldTan.copy(o.tan);
    this.oldShift = s;
    return this.a.texture;
  }
}
