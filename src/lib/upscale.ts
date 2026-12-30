import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Size of the picture before it is enlarged to the screen. Stages that draw in parts use this, not the canvas. */
export const frameSize = new THREE.Vector2(4, 4);

/** Enlarges the picture along its edges, after the idea of AMD's FSR 1, so that lines stay thin and clean. */
export class Upscaler {
  private quad = new FullScreenQuad(
    new THREE.ShaderMaterial({
      uniforms: { t: { value: null } },
      depthTest: false,
      depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 vUv; uniform sampler2D t;
      float L(vec3 c){ return c.b*.5+c.r*.5+c.g; }
      void tap(inout vec3 C,inout float W,vec2 o,vec2 dir,vec2 len,float lob,float clp,vec3 c){ vec2 v=vec2(dot(o,dir),dot(o,vec2(-dir.y,dir.x)))*len; float d=min(dot(v,v),clp), b=.4*d-1., a=lob*d-1.; b*=b; a*=a; b=1.5625*b-.5625; float w=b*a; C+=c*w; W+=w; }
      void part(inout vec2 dir,inout float len,float w,float a,float b,float c,float d,float e){ float x=d-b, lx=clamp(abs(x)/max(max(abs(d-c),abs(c-b)),1e-5),0.,1.); dir.x+=x*w; len+=lx*lx*w; float y=e-a, ly=clamp(abs(y)/max(max(abs(e-c),abs(c-a)),1e-5),0.,1.); dir.y+=y*w; len+=ly*ly*w; }
      vec3 g(ivec2 p,ivec2 m){ return texelFetch(t,clamp(p,ivec2(0),m),0).rgb; }
      void main(){ ivec2 sz=textureSize(t,0), m=sz-1; vec2 pp=vUv*vec2(sz)-.5, fp=floor(pp); pp-=fp; ivec2 i=ivec2(fp);
        vec3 b=g(i+ivec2(0,-1),m),c=g(i+ivec2(1,-1),m),e=g(i+ivec2(-1,0),m),f=g(i,m),G=g(i+ivec2(1,0),m),h=g(i+ivec2(2,0),m),q=g(i+ivec2(-1,1),m),j=g(i+ivec2(0,1),m),k=g(i+ivec2(1,1),m),l=g(i+ivec2(2,1),m),n=g(i+ivec2(0,2),m),o=g(i+ivec2(1,2),m);
        float bL=L(b),cL=L(c),eL=L(e),fL=L(f),gL=L(G),hL=L(h),iL=L(q),jL=L(j),kL=L(k),lL=L(l),nL=L(n),oL=L(o); vec2 dir=vec2(0.); float len=0.;
        part(dir,len,(1.-pp.x)*(1.-pp.y),bL,eL,fL,gL,jL); part(dir,len,pp.x*(1.-pp.y),cL,fL,gL,hL,kL); part(dir,len,(1.-pp.x)*pp.y,fL,iL,jL,kL,nL); part(dir,len,pp.x*pp.y,gL,jL,kL,lL,oL);
        float r=dot(dir,dir); if(r<3.05e-5) dir=vec2(1.,0.); else dir*=inversesqrt(r); len*=.5; len*=len; float st=dot(dir,dir)/max(abs(dir.x),abs(dir.y)); vec2 l2=vec2(1.+(st-1.)*len,1.-.5*len); float lob=.5-.29*len, clp=1./lob; vec3 C=vec3(0.); float W=0.;
        tap(C,W,vec2(0.,-1.)-pp,dir,l2,lob,clp,b); tap(C,W,vec2(1.,-1.)-pp,dir,l2,lob,clp,c); tap(C,W,vec2(-1.,1.)-pp,dir,l2,lob,clp,q); tap(C,W,vec2(0.,1.)-pp,dir,l2,lob,clp,j); tap(C,W,-pp,dir,l2,lob,clp,f); tap(C,W,vec2(-1.,0.)-pp,dir,l2,lob,clp,e); tap(C,W,vec2(1.,1.)-pp,dir,l2,lob,clp,k); tap(C,W,vec2(2.,1.)-pp,dir,l2,lob,clp,l); tap(C,W,vec2(2.,0.)-pp,dir,l2,lob,clp,h); tap(C,W,vec2(1.,0.)-pp,dir,l2,lob,clp,G); tap(C,W,vec2(1.,2.)-pp,dir,l2,lob,clp,o); tap(C,W,vec2(0.,2.)-pp,dir,l2,lob,clp,n);
        vec3 mn=min(min(f,G),min(j,k)), mx=max(max(f,G),max(j,k)); gl_FragColor=vec4(clamp(C/W,mn,mx),1.); }`,
    }),
  );
  render(r: THREE.WebGLRenderer, t: THREE.Texture) {
    (this.quad.material as THREE.ShaderMaterial).uniforms.t.value = t;
    this.quad.render(r);
  }
}
