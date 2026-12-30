import * as THREE from 'three';
import type { Mark } from './live';

const RAD = Math.PI / 180,
  TONE: Record<Mark['kind'], [number, number, number]> = {
    quake: [1, 0.78, 0.28],
    fire: [1, 0.33, 0.1],
    storm: [0.45, 0.85, 1],
    volcano: [1, 0.18, 0.3],
    ice: [0.8, 0.95, 1],
    pad: [0.6, 1, 0.65],
  };
/** Live things drawn on our globe: marks, the northern lights and yesterday's picture. */
export class Globe {
  group = new THREE.Group();
  marks: Mark[] = [];
  private dots: THREE.Points;
  private dotMat: THREE.ShaderMaterial;
  private glow: THREE.Mesh;
  private glowMat: THREE.ShaderMaterial;
  private k = 0;
  private a = 0;
  private d = 0;
  showMarks = false;
  showAurora = false;
  showDay = false;
  private day: THREE.Texture | null = null;
  private grid: THREE.DataTexture | null = null;
  constructor() {
    this.dotMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uPx: { value: 1 } },
      vertexShader: `attribute vec4 tone; attribute float seed; uniform float uT,uK,uPx; varying vec4 vC; varying float vS; void main(){ vC=tone; vS=seed; vec4 p=modelViewMatrix*vec4(position,1.); vec3 n=normalize(normalMatrix*normalize(position)); float f=dot(n,normalize(-p.xyz)); vC.a=uK*smoothstep(.02,.22,f); gl_Position=projectionMatrix*p; gl_PointSize=(7.+tone.a*4.2)*uPx; }`,
      fragmentShader: `uniform float uT; varying vec4 vC; varying float vS; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float w=fract(uT*.42+vS); float ring=exp(-pow((r-w*.92)/.075,2.))*(1.-w); float c=exp(-r*r*60.)*1.8+exp(-r*r*9.)*.28; gl_FragColor=vec4(vC.rgb*(c+ring*.9)*vC.a,1.); }`,
    });
    this.dots = new THREE.Points(new THREE.BufferGeometry(), this.dotMat);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = 6;
    this.glowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        tG: { value: null },
        uT: { value: 0 },
        uK: { value: 0 },
        uSun: { value: new THREE.Vector3(1, 0, 0) },
      },
      vertexShader: `varying vec3 vP,vN,vV; void main(){ vP=position; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }`,
      fragmentShader: `uniform sampler2D tG; uniform float uT,uK; uniform vec3 uSun; varying vec3 vP,vN,vV; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),f.x),f.y); }
        void main(){ vec3 d=normalize(vP); float lon=atan(-d.z,d.x)/6.28319; vec2 uv=vec2(fract(lon+1.+.5/360.),(asin(d.y)/3.14159+.5)*180./181.+.5/181.); float v=texture2D(tG,uv).r; float night=1.-smoothstep(-.12,.10,dot(d,uSun)); float ray=.45+.9*n2(vec2(lon*420.+uT*.25,d.y*30.+uT*.1))*n2(vec2(lon*90.-uT*.12,d.y*60.)); float rim=1.-abs(dot(normalize(vN),normalize(vV))); vec3 c=mix(vec3(.12,1.,.42),vec3(.55,.35,1.),smoothstep(.35,.9,v)*.5+rim*.3); gl_FragColor=vec4(c*pow(v,.85)*(.35+1.5*rim)*ray*mix(.10,1.5,night)*uK,1.); }`,
    });
    this.glow = new THREE.Mesh(new THREE.SphereGeometry(1.017, 96, 64), this.glowMat);
    this.glow.visible = this.dots.visible = false;
    this.glow.renderOrder = 5;
    this.group.add(this.glow, this.dots);
  }
  set px(v: number) {
    this.dotMat.uniforms.uPx.value = v;
  }
  put(list: Mark[]) {
    this.marks = list;
    const P: number[] = [],
      C: number[] = [],
      S: number[] = [];
    for (const m of list) {
      const c = Math.cos(m.lat * RAD),
        r = 1.004;
      P.push(r * c * Math.cos(m.lon * RAD), r * Math.sin(m.lat * RAD), -r * c * Math.sin(m.lon * RAD));
      C.push(...TONE[m.kind], m.size);
      S.push((m.lat * 0.37 + m.lon * 0.11 + 100) % 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('tone', new THREE.Float32BufferAttribute(C, 4));
    g.setAttribute('seed', new THREE.Float32BufferAttribute(S, 1));
    this.dots.geometry.dispose();
    this.dots.geometry = g;
  }
  lights(grid: Uint8Array) {
    this.grid?.dispose();
    const t = new THREE.DataTexture(grid, 360, 181, THREE.RedFormat);
    t.wrapS = THREE.RepeatWrapping;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.grid = t;
    this.glowMat.uniforms.tG.value = t;
  }
  picture(t: THREE.Texture) {
    this.day?.dispose();
    this.day = t;
  }
  update(dt: number, time: number, near: boolean, sun: THREE.Vector3, earth: Record<string, THREE.IUniform>) {
    const e = 1 - Math.exp(-dt * 2.4);
    this.k += ((near && this.showMarks && this.marks.length ? 1 : 0) - this.k) * e;
    this.a += ((near && this.showAurora && this.grid ? 1 : 0) - this.a) * e;
    this.d += ((this.showDay && this.day ? 1 : 0) - this.d) * e;
    this.dots.visible = this.k > 0.01;
    this.glow.visible = this.a > 0.01;
    this.dotMat.uniforms.uT.value = this.glowMat.uniforms.uT.value = time;
    this.dotMat.uniforms.uK.value = this.k;
    this.glowMat.uniforms.uK.value = this.a;
    (this.glowMat.uniforms.uSun.value as THREE.Vector3).copy(sun);
    earth.uDay.value = this.day ? this.d : 0;
    if (this.day) earth.tDay.value = this.day;
  }
}
