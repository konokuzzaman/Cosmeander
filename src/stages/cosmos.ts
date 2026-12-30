import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Stage } from '../lib/pipeline';
import { NOISE } from '../lib/glsl';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
export const SUN_POS = new THREE.Vector3(0.15, 0.03, 8.2);

// distance from the Milky Way, bearing, sideways, up, radius, spiral winding (-1 = elliptical), tilt
const HEROES: number[][] = [
  [2330, 0.5, 66, 24, 25, 2.6, 0.62],
  [2210, 0.5, 6, -66, 17, 3.1, 0.24],
  [2020, 0.5, 200, -52, 34, 2.1, 0.8],
  [1900, 0.5, -150, 96, 30, -1, 0.8],
  [1700, 0.56, 120, 70, 32, 3.4, 0.42],
  [1500, 0.62, -110, -30, 34, 2.4, 0.7],
  [1250, 0.72, 90, -60, 30, 2.8, 0.3],
  [1000, 0.85, -95, 45, 32, 2.2, 0.9],
  [700, 1.0, 85, 30, 26, 3.2, 0.5],
  [420, 1.12, -70, -26, 20, 2.5, 0.36],
];

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r());

// The camera path: journey position, distance to target, log10 of the view width in metres.
const PATH: [number, number, number][] = [
  [0, 2500, 26.9],
  [0.22, 1300, 25.3],
  [0.44, 95, 21.6],
  [0.6, 27, 21.1],
  [0.8, 3.2, 19.7],
  [1, 0.05, 16.2],
];
// Monotone cubic through the keys (Fritsch-Carlson), so the zoom never stalls or lurches at one.
const CURVES = ([1, 2] as const).map((k) => {
  const x = PATH.map((p) => p[0]),
    y = PATH.map((p) => (k === 1 ? Math.log(p[1]) : p[2])),
    n = x.length;
  const d = x.slice(1).map((v, i) => (y[i + 1] - y[i]) / (v - x[i]));
  const m = x.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    const a = x[i] - x[i - 1],
      b = x[i + 1] - x[i],
      w1 = 2 * b + a,
      w2 = b + 2 * a;
    return d[i - 1] * d[i] <= 0 ? 0 : (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return { x, y, m };
});
function along(t: number, k: 1 | 2) {
  const { x, y, m } = CURVES[k - 1];
  let i = 0;
  while (i < x.length - 2 && t > x[i + 1]) i++;
  const h = x[i + 1] - x[i],
    s = clamp((t - x[i]) / h, 0, 1),
    s2 = s * s,
    s3 = s2 * s;
  const v =
    (2 * s3 - 3 * s2 + 1) * y[i] +
    (s3 - 2 * s2 + s) * h * m[i] +
    (-2 * s3 + 3 * s2) * y[i + 1] +
    (s3 - s2) * h * m[i + 1];
  return k === 1 ? Math.exp(v) : v;
}
const YEARS_PER_ORBIT = 230e6;

export class Cosmos implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.01, 12000);
  exposure = 1;
  bloom = 0.55;
  /** Journey position, 0 = universe, 1 = arriving at the Sun. */
  t = 0;
  target = 0;
  onArrive: () => void = () => {};
  private yaw = 0;
  private drift = 0;
  private pitch = 0;
  private yawV = 0;
  private pitchV = 0;
  private mw!: THREE.ShaderMaterial;
  private gal!: THREE.ShaderMaterial;
  private web!: THREE.ShaderMaterial;
  private stars!: THREE.ShaderMaterial;
  private beacon!: THREE.ShaderMaterial;
  readonly sunScreen = new THREE.Vector3();
  readonly coreScreen = new THREE.Vector3();
  /** 1 while watching the Sun travel around the galaxy. */
  orbit = 0;
  orbitGoal = 0;
  years = 0;
  /** 1 while diving to the black hole. */
  core = 0;
  coreGoal = 0;
  onCore: () => void = () => {};
  /** How much faster than usual the galaxy turns. */
  spin = 1;
  private spinNow = 1;
  shiftGoal = 0;
  private shift = 0;
  readonly galaxy = new THREE.Group();
  private trail!: THREE.ShaderMaterial;
  private vel = 0;

  constructor(renderer: THREE.WebGLRenderer) {
    this.scene.add(this.galaxy);
    this.buildWeb();
    this.buildMilkyWay(renderer);
  }

  set steps(n: number) {
    this.mw.uniforms.uSteps.value = n;
  }
  set px(v: number) {
    for (const m of [this.web, this.stars]) m.uniforms.uPx.value = v;
  }

  private buildWeb() {
    const r = rng(7);
    // A cosmic web: nodes joined to their neighbours by filaments.
    const nodes: THREE.Vector3[] = [];
    while (nodes.length < 230) {
      const p = new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
      if (p.length() < 1) nodes.push(p.multiplyScalar(3600));
    }
    const links: [THREE.Vector3, THREE.Vector3][] = [];
    for (const n of nodes) {
      const near = nodes
        .filter((m) => m !== n)
        .sort((a, b) => a.distanceToSquared(n) - b.distanceToSquared(n))
        .slice(0, 3);
      for (const m of near) links.push([n, m]);
    }
    const place = (out: THREE.Vector3, spread: number) => {
      const [a, b] = links[(r() * links.length) | 0];
      const s = r() < 0.4 ? Math.pow(r(), 3) : r();
      const w = spread * (0.35 + Math.abs(s - 0.5) * 1.3);
      return out.lerpVectors(a, b, s).add(new THREE.Vector3(gauss(r), gauss(r), gauss(r)).multiplyScalar(w));
    };

    const N = 46000,
      pos = new Float32Array(N * 3),
      seed = new Float32Array(N),
      v = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      place(v, 70).toArray(pos, i * 3);
      seed[i] = r();
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    this.web = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: 1 }, uGain: { value: 1 }, uTime: { value: 0 }, uGrow: { value: 1 } },
      vertexShader: `attribute float seed; uniform float uPx,uGain,uTime,uGrow; varying vec3 vC;
        void main(){ vec3 w=position*uGrow+16.*vec3(sin(uTime*.11+position.y*.004),sin(uTime*.09+position.z*.004),sin(uTime*.1+position.x*.004)); vec4 p=modelViewMatrix*vec4(w,1.); float d=-p.z; gl_Position=projectionMatrix*p;
          float s=1500./max(d,1.)*(.5+1.6*pow(seed,6.)); gl_PointSize=clamp(s,1.1,3.2)*uPx;
          float a=clamp(s*.55,.05,1.)*exp(-d/5200.);
          vC=mix(vec3(1.,.72,.5),vec3(.6,.74,1.),fract(seed*37.))*a*1.15*uGain; }`,
      fragmentShader: `varying vec3 vC; void main(){ float q=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-q*q*3.),1.); }`,
    });
    const web = new THREE.Points(pg, this.web);
    web.frustumCulled = false;
    this.scene.add(web);

    const G = 4200,
      off = new Float32Array(G * 3),
      look = new Float32Array(G * 4),
      tint = new Float32Array(G * 4);
    for (let i = 0; i < G; i++) {
      do place(v, 60);
      while (v.length() < 190);
      v.toArray(off, i * 3);
      const elliptical = r() < 0.32;
      look.set(
        [
          lerp(12, 46, Math.pow(r(), 2.2)),
          r() * 6.2832,
          elliptical ? 0.55 + r() * 0.45 : 0.16 + r() * 0.84,
          elliptical ? -1 : 1.6 + r() * 2.4,
        ],
        i * 4,
      );
      tint.set([r(), r(), r() < 0.5 ? 1 : -1, 0.55 + r() * 0.7], i * 4);
    }
    // A few large galaxies beside the flight path, to pass on the way in.
    HEROES.forEach(([D, yaw, side, up, size, kind, tilt], i) => {
      const f = new THREE.Vector3(Math.sin(yaw), 0.12, Math.cos(yaw)),
        right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      f.multiplyScalar(D)
        .addScaledVector(right, side)
        .add(new THREE.Vector3(0, up, 0))
        .toArray(off, i * 3);
      look.set([size, i * 1.3 + 0.5, tilt, kind], i * 4);
      tint.set([(i * 0.37) % 1, (i * 0.61) % 1, i % 2 ? 1 : -1, 1.15], i * 4);
    });
    const quad = new THREE.PlaneGeometry(2, 2);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('off', new THREE.InstancedBufferAttribute(off, 3));
    g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4));
    g.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 4));
    g.instanceCount = G;
    this.gal = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uGain: { value: 1 }, uTime: { value: 0 }, uGrow: { value: 1 } },
      vertexShader: `uniform float uTime,uGrow; attribute vec3 off; attribute vec4 look,tint; varying vec2 vP; varying vec4 vL,vT; varying float vA;
        void main(){ vec3 w=off*uGrow+16.*vec3(sin(uTime*.11+off.y*.004),sin(uTime*.09+off.z*.004),sin(uTime*.1+off.x*.004)); vec4 c=modelViewMatrix*vec4(w,1.); float d=-c.z; vP=position.xy; vL=look; vT=tint;
          vA=smoothstep(look.x*1.2,look.x*4.,d)*exp(-d/3400.); float s=look.x*(vA>.004?1.:0.);
          gl_Position=projectionMatrix*(c+vec4(position.xy*s,0.,0.)); }`,
      fragmentShader: `varying vec2 vP; varying vec4 vL,vT; varying float vA; uniform float uGain,uTime; ${NOISE}
        void main(){
          float c=cos(vL.y),s=sin(vL.y); vec2 p=mat2(c,-s,s,c)*vP; p.y/=vL.z; float r=length(p); if(r>1.) discard;
          vec3 warm=vec3(1.,.76,.5),cool=mix(vec3(.55,.7,1.),vec3(.8,.85,1.),vT.x),col; float edge=1.-smoothstep(.55,1.,r);
          float core=exp(-r*r*60.)*1.9+exp(-r*9.)*.8;
          if(vL.w<0.){ col=warm*(core+exp(-r*5.)*.5); }
          else { float spin=uTime*.16*vT.w, sc=cos(spin*vT.z), ss=sin(spin*vT.z); p=mat2(sc,ss,-ss,sc)*p; float th=atan(p.y,p.x)*vT.z; // arms trail as it turns
            float arm=.5+.5*cos(2.*(th-vL.w*log(r+.04))+vT.y*6.28);
            float n=gnoise(vec3(p*9.,vT.x*50.))*.8+gnoise(vec3(p*22.,vT.y*50.))*.5;
            arm=pow(arm,2.2)*(1.+n)*smoothstep(.05,.2,r);
            float lane=smoothstep(.2,.7,n+.25)*smoothstep(.1,.3,r)*.5;
            col=warm*core+cool*(exp(-r*3.6)*(.22+arm*1.15))*(1.-lane)+vec3(1.,.4,.55)*pow(max(arm-.8,0.),2.)*exp(-r*2.5)*.5; }
          gl_FragColor=vec4(col*edge*vA*vT.w*uGain*1.35,1.); }`,
    });
    const gals = new THREE.Mesh(g, this.gal);
    gals.frustumCulled = false;
    this.scene.add(gals);
  }

  private buildMilkyWay(renderer: THREE.WebGLRenderer) {
    // Face-on map: rgb = starlight, a = dust. Four logarithmic arms and a central bar.
    const map = new THREE.WebGLRenderTarget(1536, 1536, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const paint = new FullScreenQuad(
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `varying vec2 vUv; ${NOISE}
        void main(){
          vec2 p=(vUv*2.-1.)*18.; float r=length(p);
          vec2 q=p+vec2(fbm(vec3(p*.35,1.),4),fbm(vec3(p*.35,7.),4))*1.5; float rq=length(q),th=atan(q.y,q.x);
          float ph=th-log(max(rq,.3)/3.2)*4.1+.5;
          float a1=pow(.5+.5*cos(2.*ph),5.), a2=pow(.5+.5*cos(2.*ph+3.1416),7.)*.6;
          float inner=smoothstep(2.6,4.4,rq), arm=(a1+a2)*inner;
          float d1=pow(.5+.5*cos(2.*(ph+.24)),8.)+.55*pow(.5+.5*cos(2.*(ph+.24)+3.1416),8.);
          float n=fbm(vec3(p*1.1,3.),6), f=fbm(vec3(p*3.4,5.),5);
          float ba=.47; vec2 b=mat2(cos(ba),-sin(ba),sin(ba),cos(ba))*p;
          float bar=exp(-pow(abs(b.x)/3.6,3.5)-pow(b.y/.95,2.)), core=exp(-r*r*.9)*1.8+exp(-r*.95)*.5;
          float disk=exp(-r/4.6)*(1.-smoothstep(12.5,17.,r));
          float cl=max(0.,1.+2.1*n+1.3*f);
          vec3 young=mix(vec3(.22,.42,1.),vec3(.55,.72,1.),clamp(n+.4,0.,1.)), old=vec3(1.,.74,.46);
          vec3 c=old*(core*.8+bar*.62)+mix(old,vec3(.72,.66,.72),smoothstep(3.,9.,r))*disk*(.26+.3*n)+young*disk*arm*cl*cl*3.3;
          float knots=smoothstep(.14,.36,gnoise(vec3(p*2.9,9.)))*arm*disk;
          c+=vec3(1.,.16,.34)*knots*3.4;
          float dust=(d1*inner*1.4+.32+bar*.4)*disk*smoothstep(-.18,.42,f*1.2+n*.8+.12)*smoothstep(.5,2.6,r);
          gl_FragColor=vec4(max(c,0.),dust*5.2); }`,
      }),
    );
    renderer.setRenderTarget(map);
    paint.render(renderer);
    renderer.setRenderTarget(null);
    paint.material.dispose();

    this.mw = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: {
        tMap: { value: map.texture },
        uSteps: { value: 44 },
        uGain: { value: 1 },
        uCam: { value: new THREE.Vector3() },
      },
      vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec3 vP; uniform vec3 uCam; uniform sampler2D tMap; uniform float uGain; uniform int uSteps; ${NOISE}
        const vec3 B=vec3(17.5,2.6,17.5);
        void main(){
          vec3 d=normalize(vP-uCam), inv=1./d, a=(-B-uCam)*inv, b=(B-uCam)*inv, lo=min(a,b), hi=max(a,b);
          float t0=max(max(lo.x,lo.y),max(lo.z,0.)), t1=min(hi.x,min(hi.y,hi.z)); if(t1<=t0) discard;
          // Concentrate samples where the ray crosses the thin disc.
          float tc=clamp(-uCam.y/(abs(d.y)<1e-4?1e-4:d.y),t0,t1), h=.5/max(abs(d.y),.035);
          float u0=max(t0,tc-h*1.6), u1=min(t1,tc+h*1.6);
          float jit=hash12(gl_FragCoord.xy), dt=(u1-u0)/float(uSteps); vec3 sum=vec3(0.); float T=1.;
          for(int i=0;i<uSteps;i++){
            vec3 p=uCam+d*(u0+(float(i)+jit)*dt); vec4 m=textureLod(tMap,p.xz/36.+.5,0.); float r=length(p.xz), y=abs(p.y);
            float thick=.055+.009*r, light=exp(-y/thick)*2.1, bulge=exp(-dot(p,p*vec3(1.,2.6,1.))*.55);
            float du=m.a*exp(-y/.05)*dt*2.; T*=exp(-du);
            sum+=T*dt*(m.rgb*light*.62+vec3(1.,.72,.42)*bulge*.6); if(T<.02) break;
          }
          gl_FragColor=vec4(sum*uGain,clamp(1.-T,0.,1.)*min(uGain,1.)); }`,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(35, 5.2, 35), this.mw);
    box.frustumCulled = false;
    box.renderOrder = 5;
    this.galaxy.add(box);

    const r = rng(21),
      N = 78000,
      pos = new Float32Array(N * 3),
      c = new Float32Array(N * 4);
    for (let i = 70000; i < N; i++) {
      const d = 0.05 * Math.pow(60, r()),
        a = r() * 6.2832,
        y = r() * 2 - 1,
        q = Math.sqrt(1 - y * y);
      pos.set(
        [SUN_POS.x + Math.cos(a) * q * d, SUN_POS.y + y * d * 0.6, SUN_POS.z + Math.sin(a) * q * d],
        i * 3,
      );
      c.set(r() < 0.4 ? [0.62, 0.76, 1, -0.115 + 0.02 * r()] : [1, 0.82, 0.62, -0.115 + 0.02 * r()], i * 4);
    }
    for (let i = 0; i < 70000;) {
      const R = -Math.log(1 - r() * 0.97) * 4.6,
        th = r() * 6.2832;
      if (R > 16.5) continue;
      const ph = th - Math.log(Math.max(R, 0.3) / 3.2) * 4.1 + 0.5;
      const arm = Math.pow(0.5 + 0.5 * Math.cos(2 * ph), 4);
      if (R > 3 && r() > 0.25 + arm) continue;
      pos.set(
        [
          Math.cos(th) * R + gauss(r) * 0.12,
          gauss(r) * (0.09 + (R < 2.5 ? 0.35 * Math.exp(-R) : 0)),
          Math.sin(th) * R + gauss(r) * 0.12,
        ],
        i * 3,
      );
      const hot = R > 3 && r() < 0.5 * arm + 0.15,
        m = Math.pow(r(), 9);
      c.set(hot ? [0.6, 0.74, 1, m] : [1, 0.8, 0.58, m], i * 4);
      i++;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('c', new THREE.BufferAttribute(c, 4));
    this.stars = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: 1 }, uGain: { value: 1 } },
      vertexShader: `attribute vec4 c; uniform float uPx,uGain; varying vec3 vC; void main(){
        vec4 p=modelViewMatrix*vec4(position,1.); float d=-p.z; gl_Position=projectionMatrix*p;
        float s=(8.+60.*c.w)/max(d,.02); gl_PointSize=clamp(s,1.2,3.6)*uPx; if(c.w<0.) s=(.35+30.*(c.w+.115))*(.5+1.8*fract(position.x*917.))/max(d,.01)*.6; gl_PointSize=clamp(s,1.2,3.6)*uPx; vC=c.rgb*clamp(s*s*.5,.02,1.1)*(.35+3.*max(c.w,.1))*uGain; }`,
      fragmentShader: `varying vec3 vC; void main(){ float q=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-q*q*4.),1.); }`,
    });
    const pts = new THREE.Points(g, this.stars);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    this.galaxy.add(pts);

    this.beacon = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uS: { value: 0 }, uK: { value: 0 } },
      vertexShader: `uniform float uS; varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(position.xy*uS,0.,0.)); }`,
      fragmentShader: `varying vec2 vP; uniform float uK; void main(){ float r=length(vP); float e=1.-smoothstep(.6,1.,r);
        gl_FragColor=vec4(vec3(1.,.9,.74)*(exp(-r*r*2600.)*16.+.0022/(r*r+.0012)*.55+exp(-r*9.)*.10)*e*uK,1.); }`,
    });
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.beacon);
    sun.position.copy(SUN_POS);
    sun.frustumCulled = false;
    sun.renderOrder = 7;
    this.galaxy.add(sun);

    // The path the Sun has covered. It also bobs gently up and down through the disc.
    const R0 = Math.hypot(SUN_POS.x, SUN_POS.z),
      a0 = Math.atan2(SUN_POS.z, SUN_POS.x);
    const curve = new (class extends THREE.Curve<THREE.Vector3> {
      getPoint(u: number, o = new THREE.Vector3()) {
        const a = a0 + u * 2 * Math.PI * 0.995;
        return o.set(Math.cos(a) * R0, SUN_POS.y + 0.11 * Math.sin(u * 2 * Math.PI * 3.4), Math.sin(a) * R0);
      }
    })();
    this.trail = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `varying float vU; void main(){ vU=uv.x; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying float vU; uniform float uK,uTime; void main(){ float a=pow(1.-vU,1.6); float tick=.55+.45*smoothstep(.75,1.,sin((vU*230.+uTime*3.8)*.6283)); gl_FragColor=vec4(vec3(1.,.66,.3)*a*tick*uK*1.6,1.); }`,
    });
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 420, 0.035, 5), this.trail);
    tube.frustumCulled = false;
    tube.renderOrder = 8;
    this.galaxy.add(tube);
  }

  /** Where an object lies in the galaxy model, from its galactic longitude, latitude and distance. */
  deepPoint(l: number, b: number, ly: number) {
    const k = Math.PI / 180,
      d = ly / 3261.56,
      cb = Math.cos(b * k);
    return new THREE.Vector3(
      SUN_POS.x + Math.sin(l * k) * cb * d,
      SUN_POS.y + Math.sin(b * k) * d,
      SUN_POS.z - Math.cos(l * k) * cb * d,
    );
  }

  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.012;
    this.pitchV += dy * 0.008;
  }
  wheel(d: number) {
    this.orbitGoal = 0;
    if (this.coreGoal) return;
    this.target = clamp(this.target + d * 0.00042, 0, 1.02);
  }
  /** Glides to a point on the journey. */
  to(t: number) {
    this.orbitGoal = 0;
    this.coreGoal = 0;
    this.target = t;
  }
  watchOrbit() {
    this.orbitGoal = 1;
    this.coreGoal = 0;
    this.target = 0.6;
    this.years = 0;
  }
  enterCore() {
    this.orbitGoal = 0;
    this.coreGoal = 1;
    this.target = 0.62;
  }

  /** log10 of the width of the view, in metres. */
  get scale() {
    return lerp(along(clamp(this.t, 0, 1), 2), 14, this.core);
  }

  update(dt: number, time: number) {
    // Critically damped follow: starts and stops gently, with no overshoot.
    const w = 2.6,
      x = this.t - this.target,
      k = (this.vel + w * x) * dt,
      ex = Math.exp(-w * dt);
    this.vel = (this.vel - w * k) * ex;
    this.t = this.target + (x + k) * ex;
    const t = clamp(this.t, 0, 1);
    this.yaw += this.yawV * dt * 6;
    this.pitch = clamp(this.pitch + this.pitchV * dt * 6, -0.9, 0.85);
    this.yawV *= Math.exp(-dt * 5);
    this.pitchV *= Math.exp(-dt * 5);
    this.orbit += (this.orbitGoal - this.orbit) * (1 - Math.exp(-dt * 1.1));
    this.core = clamp(this.core + (this.coreGoal ? dt / 5.5 : -dt), 0, 1);
    const c = this.core * this.core * (3 - 2 * this.core),
      o = this.orbit;

    const toSun = smoothstep(t, 0.6, 0.82),
      rate =
        lerp(0.02, 0.105, o) *
        (1 - toSun) *
        (this.spinNow += (this.spin - this.spinNow) * (1 - Math.exp(-dt * 1.5)));
    this.galaxy.rotation.y += rate * dt;
    this.galaxy.updateMatrixWorld();
    this.years += ((rate * dt) / (2 * Math.PI)) * YEARS_PER_ORBIT;
    const sun = this.galaxy.localToWorld(new THREE.Vector3().copy(SUN_POS));
    const D = Math.exp(lerp(lerp(Math.log(along(t, 1)), Math.log(23), o), Math.log(0.16), c));
    this.drift += dt * 0.012 * Math.min(1, 60 / D) * (1 - toSun) * (1 - o * 0.6);
    const yaw = 0.5 + this.drift + t * 1.9 + this.yaw + this.galaxy.rotation.y * toSun;
    const pitch = clamp(
      lerp(
        lerp(lerp(lerp(0.12, 0.62, smoothstep(t, 0.2, 0.58)), 0.12, smoothstep(t, 0.68, 0.98)), 0.86, o),
        0.16,
        c,
      ) + this.pitch,
      -1.45,
      1.45,
    );
    const look = new THREE.Vector3().lerpVectors(new THREE.Vector3(), sun, toSun);
    const dir = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const cam = this.camera;
    cam.position.copy(look).addScaledVector(dir, D);
    cam.near = Math.max(D * 0.01, 0.0005);
    this.shift += (this.shiftGoal * o - this.shift) * (1 - Math.exp(-dt * 2));
    cam.setViewOffset(innerWidth, innerHeight, this.shift * innerWidth, 0, innerWidth, innerHeight);
    cam.lookAt(look);
    cam.updateMatrixWorld();

    this.galaxy.worldToLocal(this.mw.uniforms.uCam.value.copy(cam.position));
    // From far away the galaxy covers few pixels, so its light is lifted to stay visible.
    this.mw.uniforms.uGain.value =
      lerp(1.7, 1, smoothstep(t, 0.2, 0.5)) *
      lerp(1, 0.17, smoothstep(t, 0.62, 0.84)) *
      lerp(1, 0.16, smoothstep(c, 0.25, 0.9));
    this.stars.uniforms.uGain.value = lerp(1, 0.6, smoothstep(t, 0.8, 1));
    const bg = lerp(1, 0.25, smoothstep(t, 0.4, 0.62)) * (1 - smoothstep(t, 0.72, 0.92)) * (1 - c),
      grow = 1 + 0.4 * (1 - Math.exp(-time / 150));
    for (const m of [this.gal, this.web]) {
      m.uniforms.uGain.value = bg;
      m.uniforms.uTime.value = time;
      m.uniforms.uGrow.value = grow;
    } // space expands, so far galaxies recede
    this.trail.uniforms.uK.value =
      o * (1 - c) + 0.25 * smoothstep(t, 0.5, 0.58) * (1 - smoothstep(t, 0.62, 0.7)) * (1 - o);
    this.trail.uniforms.uTime.value = time;
    this.beacon.uniforms.uS.value = lerp(D * 0.5, 1.5, o * (1 - toSun));
    this.beacon.uniforms.uK.value = smoothstep(t, 0.7, 1) * 0.8 + o * 0.75 * (1 - c);
    this.sunScreen.copy(sun).project(cam);
    this.coreScreen.set(0, 0, 0).project(cam);
    if (this.t > 0.992 && this.target >= 0.99) this.onArrive();
    if (this.core >= 0.94 && this.coreGoal) this.onCore();
  }
}
