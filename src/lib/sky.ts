import * as THREE from 'three';
import { MILKYWAY, NOISE } from './glsl';
import { galacticFrame } from './astro';

let starData: Promise<ArrayBuffer> | null = null;
const loadStars = () => (starData ??= fetch('./data/stars.bin').then((r) => r.arrayBuffer()));

/** Real star field (HYG catalogue) plus a Milky Way band. Follows the camera. */
export class Sky extends THREE.Group {
  readonly uniforms = {
    uGain: { value: 1 },
    uTwinkle: { value: 0 },
    uTime: { value: 0 },
    uPx: { value: 1 },
    uGal: { value: new THREE.Matrix3().setFromMatrix4(galacticFrame()).transpose() },
    uUp: { value: new THREE.Vector3(0, 0, 0) },
  };

  constructor() {
    super();
    const band = new THREE.Mesh(
      new THREE.SphereGeometry(1, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.uniforms,
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vD; uniform mat3 uGal; uniform float uGain; ${NOISE}${MILKYWAY}
          void main(){ gl_FragColor=vec4(milkyway(normalize(uGal*normalize(vD)))*uGain,1.); }`,
      }),
    );
    band.renderOrder = -20;
    band.frustumCulled = false;
    this.add(band);
    this.loaded = loadStars().then((buf) => this.addStars(buf));
  }
  readonly loaded: Promise<void>;

  private addStars(buf: ArrayBuffer) {
    const n = buf.byteLength / 8,
      v = new DataView(buf);
    const pos = new Float32Array(n * 3),
      prop = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) pos[i * 3 + k] = v.getInt16(i * 8 + k * 2, true) / 32767;
      prop[i * 2] = v.getUint8(i * 8 + 6) / 25 - 2;
      prop[i * 2 + 1] = v.getUint8(i * 8 + 7) / 90 - 0.5;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('prop', new THREE.BufferAttribute(prop, 2));
    const pts = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.uniforms,
        vertexShader: `attribute vec2 prop; uniform float uGain,uPx,uTime,uTwinkle; varying vec3 vC;
        void main(){
          float flux=pow(10.,-.4*(prop.x-1.2));
          float s=clamp(1.15+1.5*pow(flux,.33),1.4,6.5);
          float t=clamp(prop.y,-.3,1.8);
          vec3 c=t<.6?mix(vec3(.62,.74,1.),vec3(1.,.96,.9),(t+.3)/.9):mix(vec3(1.,.96,.9),vec3(1.,.62,.36),(t-.6)/1.2);
          float tw=1.-uTwinkle*.5*(.5+.5*sin(uTime*(4.+fract(prop.x*91.7)*6.)+prop.x*400.));
          vC=c*min(pow(flux,.62)*2.2+.05,5.)*uGain*tw;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=s*uPx; }`,
        fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-r*r*4.5)*step(r,1.),1.); }`,
      }),
    );
    pts.renderOrder = -19;
    pts.frustumCulled = false;
    this.add(pts);
  }
}
