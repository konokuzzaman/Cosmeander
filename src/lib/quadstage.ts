import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Stage } from './pipeline';
import { Sky } from './sky';
import { frameSize } from './upscale';
import { Interleave } from './interleave';

export const QUAD_VERT = `varying vec2 vUv; uniform vec2 uJit; void main(){ vUv=uv+uJit; gl_Position=vec4(position.xy,1.,1.); }`;

/** A stage drawn by one full-screen shader, at reduced resolution, with an orbiting or free camera. */
export abstract class QuadStage implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 10);
  exposure = 1;
  bloom = 0.45;
  resolution = 0.6;
  readonly single = true;
  shift = 0;
  shiftGoal = 0;
  protected weave = new Interleave();
  private shown: THREE.IUniform = { value: null };
  /** Size of the finished picture. */
  protected get rt() {
    return this.weave;
  }
  protected quad = new FullScreenQuad();
  protected fresh = true;
  protected blend = 0.4;
  readonly u: Record<string, THREE.IUniform> = {
    uCam: { value: new THREE.Vector3() },
    uInv: { value: new THREE.Matrix3() },
    uTan: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uAge: { value: 0 },
    uShift: { value: 0 },
    uAlpha: { value: 0 },
    uJit: { value: new THREE.Vector2() },
    uFrame: { value: 0 },
    uSteps: { value: 60 },
    tN: { value: null },
    tSky: { value: null },
  };
  constructor() {
    const show = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { t: this.shown },
        vertexShader: QUAD_VERT,
        fragmentShader: `varying vec2 vUv; uniform sampler2D t; 
      void main(){ vec2 s=vec2(textureSize(t,0)); if(1./s.x<=dFdx(vUv.x)*1.02){ gl_FragColor=vec4(texture2D(t,vUv).rgb,1.); return; }
        vec2 p=vUv*s-.5, f=fract(p), i=floor(p)+.5; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2; vec2 a=(i-1.)/s, b=(i+w2/w12)/s, c=(i+2.)/s; // a sharp cubic curve instead of a straight line between dots
        vec3 o=texture2D(t,vec2(b.x,a.y)).rgb*w12.x*w0.y+texture2D(t,vec2(a.x,b.y)).rgb*w0.x*w12.y+texture2D(t,b).rgb*w12.x*w12.y+texture2D(t,vec2(c.x,b.y)).rgb*w3.x*w12.y+texture2D(t,vec2(b.x,c.y)).rgb*w12.x*w3.y; float k=w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y; gl_FragColor=vec4(max(o/k,0.),1.); }`,
      }),
    );
    show.frustumCulled = false;
    this.scene.add(show);
  }
  set steps(n: number) {
    this.u.uSteps.value = n;
  }
  abstract update(dt: number, time: number): void;
  abstract drag(dx: number, dy: number): void;
  abstract wheel(d: number): void;
  protected aim(dt: number, time: number) {
    const cam = this.camera,
      h = Math.tan((cam.fov * Math.PI) / 360),
      u = this.u;
    cam.updateMatrixWorld();
    this.shift += (this.shiftGoal - this.shift) * (1 - Math.exp(-dt * 2));
    u.uCam.value.copy(cam.position);
    u.uInv.value.setFromMatrix4(cam.matrixWorld);
    u.uTan.value.set(h * cam.aspect, h);
    u.uTime.value = time;
    u.uShift.value = this.shift;
    u.uFrame.value = (u.uFrame.value + 1) % 64;
  }
  prepare(r: THREE.WebGLRenderer) {
    const s = frameSize,
      w = Math.max(8, Math.round(s.x * this.resolution)),
      h = Math.max(8, Math.round(s.y * this.resolution));
    if (this.fresh) {
      this.weave.reset();
      this.fresh = false;
    }
    const u = this.u;
    u.uJit.value.copy(this.weave.begin(w, h));
    this.shown.value = this.weave.draw(r, this.quad, {
      pos: u.uCam.value,
      inv: u.uInv.value,
      tan: u.uTan.value,
      shift: this.shift,
      z: this.focus,
      floor: this.blend > 0.6 ? 0.3 : 0.12,
    });
  }
  /** Gets the big shader ready for exactly the picture it will draw into. Anything else would be made again, in the middle of the flight. */
  async warmUp(r: THREE.WebGLRenderer) {
    const s = new THREE.Scene(),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quad.material as THREE.Material);
    q.frustumCulled = false;
    s.add(q);
    const was = r.getRenderTarget();
    r.setRenderTarget(this.weave.target);
    const p = r.compileAsync(s, this.camera);
    r.setRenderTarget(was);
    await p.catch(() => {});
  }
  /** How far away the main thing is, for moving older pictures along. */
  protected get focus() {
    return Math.max((this.u.uCam.value as THREE.Vector3).length(), 1e-3);
  }
  protected material(frag: string) {
    return new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: QUAD_VERT,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      fragmentShader: HEAD + frag,
    });
  }
}

const HEAD = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tN; uniform samplerCube tSky; uniform vec3 uCam; uniform mat3 uInv; uniform vec2 uTan; uniform float uTime,uAge,uShift,uAlpha,uFrame; uniform int uSteps;
const float PI=3.14159265;
float h1(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
vec4 N3(vec3 p){ return vec4(vec3(textureLod(tN,p,0.).r),1.); }
/** Layered noise, about 0..1, from the baked volume. */
float fb(vec3 p){ return N3(p).r*.55+N3(p*2.13+.31).r*.28+N3(p*4.7+.17).r*.17; }
float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803); }
vec3 sky(vec3 d){ return textureLod(tSky,vec3(-d.x,d.yz),0.).rgb; }
vec2 sph(vec3 o,vec3 d,float r){ float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c; if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
/** Glow of a point of light at s, seen along the ray. */
vec3 pt(vec3 o,vec3 d,vec3 s,vec3 c,float w){ vec3 v=s-o; float t=dot(v,d); if(t<0.) return vec3(0.); float a=dot(v-d*t,v-d*t)/(t*t); return c*w*(1.4e-6/(a*a*900.+1.2e-7)*1e-2+2.2e-5/(a+3e-5)*.5*exp(-a*160.)); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
vec3 ray(){ return normalize(uInv*vec3((vUv*2.-1.+vec2(uShift*2.,0.))*uTan,-1.)); }
`;

/** Bakes the real star field into a cube map once. */
export function bakeSky(renderer: THREE.WebGLRenderer, size = 1024): THREE.CubeTexture {
  const room = new THREE.Scene(),
    sky = new Sky(),
    cube = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
  sky.uniforms.uGain.value = 1.1;
  room.add(sky);
  void sky.loaded.then(() => new THREE.CubeCamera(0.1, 100, cube).update(renderer, room));
  return cube.texture as unknown as THREE.CubeTexture;
}
