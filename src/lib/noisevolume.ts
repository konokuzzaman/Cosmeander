import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

let made: THREE.Texture | null = null;
/** Bakes smooth gradient noise, one number per point,, 12 cells wide and tiling, into a volume on the graphics card. Done once. */
export function noiseVolume(renderer: THREE.WebGLRenderer): THREE.Texture {
  if (made) return made;
  const S = 96,
    rt = new THREE.WebGL3DRenderTarget(S, S, S, {
      depthBuffer: false,
      type: THREE.HalfFloatType,
      format: THREE.RedFormat,
    });
  const t = rt.texture;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({
    uniforms: { z: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader: `varying vec2 vUv; uniform float z;
      vec3 h3(vec3 p){ p=mod(p,12.); p=fract((p+1.)*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
      void main(){ vec3 p=vec3(vUv,z)*12., i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.); float r=0.;
        for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2), w=mix(1.-u,u,o); r+=dot(h3(i+o),f-o)*w.x*w.y*w.z; } gl_FragColor=vec4(r,r,r,1.); }`,
  });
  const q = new FullScreenQuad(m);
  for (let i = 0; i < S; i++) {
    m.uniforms.z.value = (i + 0.5) / S;
    renderer.setRenderTarget(rt, i);
    q.render(renderer);
  }
  renderer.setRenderTarget(null);
  m.dispose();
  return (made = t);
}
