import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
/** Milliseconds this computer needs for one hard test picture. The best of a few tries counts. */
export function measure(r: THREE.WebGLRenderer) {
  const t = new THREE.WebGLRenderTarget(1280, 720, { depthBuffer: false }),
    m = new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 } },
      depthTest: false,
      vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader:
        'varying vec2 u; uniform float k; void main(){ vec3 p=vec3(u*3.,k); float s=0.; for(int i=0;i<110;i++){ p=abs(p)/max(dot(p,p),.08)-vec3(.72,.61,.83); s+=exp(-3.*abs(dot(p,vec3(.3,.5,.2))-k)); } gl_FragColor=vec4(vec3(s*.02),1.); }',
    }),
    q = new FullScreenQuad(m),
    px = new Uint8Array(4),
    old = r.getRenderTarget();
  let best = 1e9;
  const go = (n: number) => {
    const a = performance.now();
    for (let i = 0; i < n; i++) {
      m.uniforms.k.value = Math.random();
      r.setRenderTarget(t);
      q.render(r);
    }
    r.readRenderTargetPixels(t, 0, 0, 1, 1, px);
    return (performance.now() - a) / n;
  };
  go(1);
  const first = go(1);
  best = first;
  if (first < 60) for (let i = 0; i < 4; i++) best = Math.min(best, go(first < 8 ? 8 : 3));
  r.setRenderTarget(old);
  t.dispose();
  m.dispose();
  q.dispose();
  return best;
}
