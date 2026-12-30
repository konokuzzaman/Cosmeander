import * as THREE from 'three';
import type { Stage } from './pipeline';
import { cabin } from './cabin';
import { dress, model, rig, skin } from './hardware';
import { PilotShip } from './pilotship';
import { FAST_NOISE } from './glsl';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
export interface RideState {
  cam: THREE.PerspectiveCamera;
  sun: THREE.Vector3;
  sunK: number;
  sky: THREE.Color;
  ground: THREE.Color;
  /** Glowing air, 0..1; the engines, 0..1; how far down we are, 0..1. */
  heat: number;
  burn: number;
  k: number;
  /** 0 = the ship is still behind us, 1 = in its place. */
  enter: number;
  yaw: number;
  view: THREE.Texture | null;
  exposure: number;
  scene: string;
  height: number;
  speed: number;
  note: string;
  near: string;
  bar: number;
  space?: boolean;
}
/** The rocket on its way down, in metres: seen from behind, or from its seat. Drawn over the distant view. */
export class Ride {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 0.3, 4000);
  near: Stage['near'] = null;
  overlay: Stage['overlay'] = null;
  inside = false;
  private ship = new THREE.Group();
  private body = new THREE.Group();
  private old = new PilotShip();
  private real = false;
  private sun = new THREE.DirectionalLight(0xffffff, 4);
  private fill = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  private env = '';
  private pm: THREE.PMREMGenerator;
  private envs = new Map<string, THREE.Texture>();
  private cab = cabin();
  private hot: THREE.ShaderMaterial;
  private plume: THREE.ShaderMaterial;
  private veil: THREE.Mesh;
  private hotSkin: THREE.IUniform<number> = { value: 0 };
  private wind: THREE.IUniform<THREE.Vector3> = { value: new THREE.Vector3(0, -1, 0) };
  private head = new THREE.Vector2();
  private zoom = 1;
  private asked = false;
  private u = {
    uTime: { value: 0 },
    tNz: { value: null as THREE.Texture | null },
    tV: { value: null as THREE.Texture | null },
    uK: { value: 0 },
    uFlow: { value: 0 },
    uInv: { value: new THREE.Matrix3() },
    uT: { value: new THREE.Vector2() },
  };
  constructor(renderer: THREE.WebGLRenderer, noise: THREE.Texture) {
    this.pm = new THREE.PMREMGenerator(renderer);
    this.u.tNz.value = noise;
    this.scene.add(this.ship, this.sun, this.sun.target, this.fill);
    this.ship.add(this.body);
    this.old.group.visible = true;
    this.old.group.scale.setScalar(5.6);
    this.body.add(this.old.group);
    // Air pressed so hard that it glows: bright under the belly, drawn out behind the ship
    const cap = new THREE.CapsuleGeometry(2.7, 12.5, 24, 64, 60).rotateX(Math.PI / 2);
    this.hot = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { ...this.u, uW: this.wind, uH: this.hotSkin },
      vertexShader: `uniform vec3 uW; uniform float uTime; varying float vW,vL; varying vec3 vN,vP,vQ; ${FAST_NOISE} void main(){ vec3 n=normalize(normal); float w=dot(n,uW); vW=w; float lee=smoothstep(.25,-.75,w); vec3 side=position-uW*dot(position,uW); float nz=fbm(vec3(side*.55+uW*uTime*7.),3); vL=lee; vec3 p=position+n*.35-uW*lee*(9.+16.*nz)-side*lee*.35; vQ=side; vN=normalMatrix*n; vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
      fragmentShader: `uniform float uH,uTime; uniform vec3 uW; varying float vW,vL; varying vec3 vN,vP,vQ; ${FAST_NOISE} void main(){ float st=fbm(vQ*1.3+uW*(vL*1.2-uTime*6.),4); float f=pow(clamp(1.-abs(dot(normalize(vN),normalize(vP))),0.,1.),1.2); float front=smoothstep(.1,.9,vW), tail=vL*pow(max(1.-vL,0.),.7)*2.; float a=front*(.35+.9*f)+tail*(.55+1.6*st); vec3 c=mix(vec3(1.,.22,.05),vec3(1.,.55,.26),front); c=mix(c,vec3(.80,.22,.55),tail*.25*(.5+st)); a*=smoothstep(8.,30.,-vP.z); gl_FragColor=vec4(c*clamp(a,0.,3.)*uH*1.1,1.); }`,
    });
    const shell = new THREE.Mesh(cap, this.hot);
    shell.frustumCulled = false;
    shell.renderOrder = 4;
    this.body.add(shell);
    shell.name = 'hot';
    // Engines for the last part
    const f = new THREE.CylinderGeometry(1, 1, 1, 40, 30, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.plume = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uB: { value: 0 }, uTime: this.u.uTime },
      vertexShader: `uniform float uB; varying float vZ; varying vec3 vN,vP; void main(){ vZ=position.z; vec3 p=position; float r=.42+1.1*pow(vZ,.8); p.xy*=r; p.z*=6.+15.*uB; vN=normalMatrix*vec3(normalize(position.xy+1e-4),-.1); vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
      fragmentShader: `uniform float uB,uTime; varying float vZ; varying vec3 vN,vP; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.6); float d=1.+.9*exp(-vZ*6.)*cos(vZ*70.); vec3 c=mix(vec3(.85,.90,1.),vec3(.45,.45,1.),smoothstep(0.,.35,vZ)); c=mix(c,vec3(1.,.66,.36),smoothstep(.1,.8,vZ)); gl_FragColor=vec4(c*f*d*exp(-vZ*2.8)*(1.-vZ)*uB*3.4*(.94+.06*sin(uTime*70.)),1.); }`,
    });
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3,
        m = new THREE.Mesh(f, this.plume);
      m.position.set(0.6 * Math.cos(a), 0.6 * Math.sin(a), 6.5);
      m.frustumCulled = false;
      m.renderOrder = 5;
      m.name = 'plume';
      this.body.add(m);
    }
    // Cloud that drifts between us and the ship. It takes its colour from the cloud behind.
    this.veil = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: `uniform sampler2D tV; varying vec2 vUv; varying float vM; void main(){ vUv=uv; float m=0.; for(int i=0;i<9;i++) m+=exp(-textureLod(tV,vec2(.2+.3*float(i%3),.2+.3*float(i/3)),0.).a*1.5); vM=m/9.; gl_Position=vec4(position.xy,0.,1.); }`,
        fragmentShader: `uniform sampler2D tV; uniform mat3 uInv; uniform vec2 uT; uniform float uFlow; varying vec2 vUv; varying float vM; ${FAST_NOISE} void main(){ if(vM<.01) discard; vec3 d=uInv*vec3((vUv*2.-1.)*uT,-1.); d=normalize(d); vec2 e=vec2(.05); vec3 c=textureLod(tV,vUv,0.).rgb*.4+(textureLod(tV,vUv+e,0.).rgb+textureLod(tV,vUv-e,0.).rgb+textureLod(tV,vUv+vec2(e.x,-e.y),0.).rgb+textureLod(tV,vUv+vec2(-e.x,e.y),0.).rgb)*.15; float s=0.,w=0.; for(int i=0;i<3;i++){ float z=fract(uFlow*.35+float(i)/3.), r=mix(16.,2.,z), k=sin(3.14159*z); s+=k*fbm(d*r*.9+float(i)*7.3,4); w+=k; } s=.5+s/w*1.7; gl_FragColor=vec4(c,clamp(vM*1.25*smoothstep(.15,.95,s+vM*.45),0.,.96)); }`,
      }),
    );
    this.veil.frustumCulled = false;
    this.veil.renderOrder = 20;
    this.scene.add(this.veil);
  }
  /** Loads the realistic rocket. */
  ready() {
    if (this.asked || !rig.real) return;
    this.asked = true;
    void Promise.all([model('ship/ship'), skin('ship/Ship')])
      .then(([g, s]) => {
        const made = new Map<THREE.Material, THREE.Material>();
        dress(
          g,
          (n) => {
            const base = n.endsWith('metal') ? s.metal : s.paint,
              had = made.get(base);
            if (had) return had;
            const m = base.clone();
            made.set(base, m);
            m.onBeforeCompile = (h) => {
              h.uniforms.uHotK = this.hotSkin;
              h.uniforms.uHotW = this.wind;
              h.vertexShader = h.vertexShader
                .replace('#include <common>', '#include <common>\nvarying vec3 vHotN;')
                .replace(
                  '#include <beginnormal_vertex>',
                  '#include <beginnormal_vertex>\nvHotN=objectNormal;',
                );
              h.fragmentShader = h.fragmentShader
                .replace(
                  '#include <common>',
                  '#include <common>\nvarying vec3 vHotN; uniform float uHotK; uniform vec3 uHotW;',
                )
                .replace(
                  '#include <emissivemap_fragment>',
                  '#include <emissivemap_fragment>\n{ float hw=max(dot(normalize(vec3(-vHotN.x,-vHotN.z,-vHotN.y)),uHotW),0.); totalEmissiveRadiance+=vec3(1.,.24,.05)*uHotK*pow(hw,1.5)*2.2; }',
                );
            };
            return m;
          },
          false,
        );
        const q = new THREE.Group();
        g.position.y = -7.6;
        g.rotation.y = Math.PI;
        q.add(g);
        q.rotation.set(-Math.PI / 2, 0, 0);
        this.body.add(q);
        this.real = true;
        this.old.group.visible = false;
      })
      .catch((e) => {
        console.warn('realistic rocket', e);
      });
  }
  /** The distant picture as it was drawn just now. */
  look(t: THREE.Texture) {
    this.u.tV.value = t;
  }
  turn(dx: number, dy: number) {
    this.head.x = clamp(this.head.x + dx, -1.6, 1.6);
    this.head.y = clamp(this.head.y + dy, -0.7, 0.7);
  }
  private light(o: RideState) {
    if (this.env === o.scene) return;
    this.env = o.scene;
    let t = this.envs.get(o.scene);
    if (!t) {
      const s = new THREE.Scene(),
        m = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          uniforms: { a: { value: o.sky }, b: { value: o.ground }, d: { value: o.sun } },
          vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec3 v; uniform vec3 a,b,d; void main(){ vec3 n=normalize(v); vec3 c=mix(b*.55,mix(a*1.2+.12,a*.55,smoothstep(0.,.8,n.y)),smoothstep(-.08,.05,n.y)); c+=vec3(1.,.95,.86)*pow(max(dot(n,normalize(d)),0.),40.)*3.; gl_FragColor=vec4(c,1.); }`,
        });
      s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), m));
      t = this.pm.fromScene(s, 0.02, 0.1, 20).texture;
      m.dispose();
      this.envs.set(o.scene, t);
    }
    this.scene.environment = t;
  }
  update(dt: number, time: number, o: RideState) {
    const c = this.camera,
      u = this.u;
    this.ready();
    this.light(o);
    u.uTime.value = time;
    if (o.view) u.tV.value = o.view;
    this.near = this.overlay = null;
    if (this.inside) {
      const s = V1.copy(o.sun).applyQuaternion(Q1.copy(o.cam.quaternion).invert()),
        g = 1 + 2.2 * o.heat + 0.8 * o.burn;
      Q2.setFromEuler(E1.set(o.cam.rotation.x * 0.5, o.yaw, 0, 'YXZ'));
      this.cab.update(
        dt,
        time,
        {
          sun: s,
          power: o.sunK,
          ambient: o.space ? 0.16 : 0.42,
          exposure: o.exposure,
          steer: new THREE.Vector2(Math.sin(time * 0.7) * 0.12, Math.sin(time * 0.5) * 0.12),
          throttle: o.burn,
          shake: o.heat * 1.3 + o.burn * 0.7 + 0.05,
          head: this.head,
          g,
          aspect: c.aspect,
        },
        {
          mode: 'land',
          speed: o.speed > 3600 * 2 ? (o.speed / 3600).toFixed(1) : Math.round(o.speed).toLocaleString('en'),
          unit: o.speed > 3600 * 2 ? 'km/s' : 'km/h',
          alt: `${Math.abs(o.height) < 10 ? o.height.toFixed(1) : Math.round(o.height).toLocaleString('en')} km`,
          altName: 'Height',
          throttle: o.burn,
          q: Q2,
          target: 'Landing',
          near: o.near,
          blips: [],
          note: o.note,
          g,
        },
      );
      this.overlay = this.cab;
      return;
    }
    c.fov = 46;
    c.aspect = o.cam.aspect;
    c.near = 0.5;
    c.far = 4000;
    c.quaternion.copy(o.cam.quaternion);
    c.updateProjectionMatrix();
    // The ship leans back against the air, then turns its engines down.
    const e = smoothstep(o.enter, 0, 1),
      belly = o.heat,
      up = lerp(lerp(0.05, 0.62, belly), 0.12, smoothstep(o.k, 0.4, 0.7)) + 1.05 * smoothstep(o.k, 0.8, 0.93),
      roll =
        Math.sin(time * 0.33) * 0.1 * (1 - belly) +
        Math.sin(o.k * 9) * 0.22 * smoothstep(o.k, 0.35, 0.5) * (1 - smoothstep(o.k, 0.7, 0.8)),
      sh = 0.012 * belly + 0.006 * o.burn;
    this.ship.quaternion.setFromEuler(
      E1.set(
        up + Math.sin(time * 31) * sh,
        o.yaw * 0.25 + 0.3 * Math.sin(o.k * 5 + 0.6),
        roll + Math.sin(time * 27) * sh,
        'YXZ',
      ),
    );
    const d = (c.aspect < 0.9 ? 56 : 42) * this.zoom;
    V1.set(
      0.26 * c.aspect * 17 * (1 - 0.35 * smoothstep(o.k, 0.75, 0.95)),
      -3.6 + 1.3 * Math.sin(time * 0.4) * 0.3,
      -d,
    ).applyQuaternion(c.quaternion);
    V2.set(0, 9, 40).applyQuaternion(c.quaternion);
    this.ship.position.copy(V1).lerp(V2, (1 - e) ** 2);
    this.ship.visible = o.enter > 0.02;
    // The air comes from the way we fly, a little from below
    this.wind.value
      .set(0, -0.62, -0.78)
      .normalize()
      .applyQuaternion(Q1.copy(this.ship.quaternion).invert())
      .normalize();
    this.hotSkin.value = o.heat;
    this.body.traverse((n) => {
      if (n.name === 'hot') n.visible = o.heat > 0.01;
      if (n.name === 'plume') n.visible = o.burn > 0.01;
    });
    this.plume.uniforms.uB.value = o.burn;
    if (!this.real) this.old.set(o.burn, time, 0, 0);
    this.sun.position.copy(o.sun).multiplyScalar(60).add(this.ship.position);
    this.sun.target.position.copy(this.ship.position);
    this.sun.intensity = o.sunK;
    this.fill.color.copy(o.sky);
    this.fill.groundColor.copy(o.ground);
    this.fill.intensity = o.space ? 0.25 : 0.7;
    this.scene.environmentIntensity = o.space ? 0.35 : 0.9;
    u.uFlow.value += dt * 1.1;
    u.uInv.value.setFromMatrix4(c.matrixWorld);
    const h = Math.tan((o.cam.fov * Math.PI) / 360);
    u.uT.value.set(h * c.aspect, h);
    c.updateMatrixWorld();
    u.uInv.value.setFromMatrix4(c.matrixWorld);
    this.veil.visible = !!u.tV.value && !o.space;
    this.near = { scene: this.scene, camera: c };
  }
}
const V1 = new THREE.Vector3(),
  V2 = new THREE.Vector3(),
  Q1 = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E1 = new THREE.Euler();
