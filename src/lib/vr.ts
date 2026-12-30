import * as THREE from 'three';
import type { Stage } from './pipeline';
import { QuadStage } from './quadstage';

type Pad = { axes: readonly number[]; buttons: readonly { pressed: boolean }[] };
type Source = { handedness: string; gamepad?: Pad };
type Session = EventTarget & {
  end(): Promise<void>;
  inputSources: Iterable<Source>;
  updateRenderState(s: { depthNear: number; depthFar: number }): void;
};
type XR = {
  isSessionSupported(m: string): Promise<boolean>;
  requestSession(m: string, o?: object): Promise<Session>;
};
const FRAG = /* glsl */ `varying vec2 v; uniform sampler2D t; uniform float uE,uFade; vec3 aces(vec3 c){ c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c; c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.432951)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); } void main(){ vec3 c=aces(min(texture2D(t,v).rgb,40.)*uE)*(1.-uFade); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c)); gl_FragColor=vec4(c,1.); }`;
/** The same world in a VR headset: one picture for each eye, and the head decides where you look. Pages that are drawn as one flat picture hang on a large screen in front of you. */
export class Vr {
  on = false;
  private s: Session | null = null;
  private eyes: THREE.WebGLRenderTarget[] = [];
  private flat: THREE.WebGLRenderTarget | null = null;
  private cams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
  private quad: THREE.Scene;
  private mat: THREE.ShaderMaterial;
  private hall: THREE.Scene;
  private wall: THREE.ShaderMaterial;
  private held = new Set<string>();
  private range = '';
  onEnd: () => void = () => {};
  constructor(private r: THREE.WebGLRenderer) {
    const M = (vs: string) =>
      new THREE.ShaderMaterial({
        uniforms: { t: { value: null }, uE: { value: 1 }, uFade: { value: 0 } },
        vertexShader: vs,
        fragmentShader: FRAG,
        depthTest: false,
        depthWrite: false,
      });
    this.mat = M('varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }');
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    q.frustumCulled = false;
    q.onBeforeRender = (_r, _s, cam) => {
      const L = this.r.xr.getCamera().cameras;
      this.mat.uniforms.t.value = this.eyes[Math.max(0, L.indexOf(cam as never))]?.texture ?? null;
      this.mat.uniformsNeedUpdate = true;
    };
    this.quad = new THREE.Scene();
    this.quad.add(q);
    this.wall = M(
      'varying vec2 v; void main(){ v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    );
    const g = new THREE.CylinderGeometry(3.4, 3.4, 2.7, 48, 1, true, Math.PI - 0.7, 1.4);
    g.scale(-1, 1, 1);
    this.wall.side = THREE.DoubleSide;
    const w = new THREE.Mesh(g, this.wall);
    this.hall = new THREE.Scene();
    this.hall.background = new THREE.Color(0x020203);
    this.hall.add(w);
  }
  private get xr() {
    return (navigator as unknown as { xr?: XR }).xr;
  }
  async able() {
    try {
      return !!(await this.xr?.isSessionSupported('immersive-vr'));
    } catch {
      return false;
    }
  }
  /** Must be called by a click. */
  async start() {
    if (this.on || !this.xr) return false;
    const s = (this.s = await this.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] }));
    this.r.xr.enabled = true;
    this.r.xr.setReferenceSpaceType('local');
    await this.r.xr.setSession(s as never);
    this.on = true;
    this.range = '';
    s.addEventListener('end', () => {
      this.on = false;
      this.s = null;
      this.r.xr.enabled = false;
      for (const k of [...this.held]) this.key(k, false);
      for (const e of this.eyes) e.dispose();
      this.eyes = [];
      this.onEnd();
    });
    return true;
  }
  stop() {
    void this.s?.end();
  }
  private key(code: string, down: boolean) {
    if (down === this.held.has(code)) return;
    if (down) this.held.add(code);
    else this.held.delete(code);
    (document.querySelector('#view') ?? window).dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }),
    );
  }
  /** Sticks and buttons: left to walk, right to turn, trigger to use something, A to jump, grip to run, B to leave. */
  private hands(st: Stage, dt: number) {
    const k = (st as { stick?: { x: number; y: number } }).stick;
    for (const i of this.s?.inputSources ?? []) {
      const p = i.gamepad;
      if (!p) continue;
      const x = p.axes[2] ?? p.axes[0] ?? 0,
        y = p.axes[3] ?? p.axes[1] ?? 0,
        d = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
      if (i.handedness === 'left') {
        if (k) {
          k.x = d(x);
          k.y = d(y);
        }
        this.key('ShiftLeft', !!p.buttons[1]?.pressed);
      } else {
        if (d(x)) st.drag(-0, 0);
        if (d(x)) st.drag(d(x) * 520 * dt, 0);
        this.key('KeyE', !!p.buttons[0]?.pressed);
        this.key('Space', !!p.buttons[4]?.pressed);
        if (p.buttons[5]?.pressed) this.stop();
      }
    }
  }
  draw(st: Stage, dt: number, fade: number) {
    const r = this.r,
      xr = r.xr,
      home = r.getRenderTarget(),
      L = xr.getCamera().cameras;
    this.hands(st, dt);
    const auto = r.autoClear,
      flat = st instanceof QuadStage || !(st.camera as THREE.PerspectiveCamera).isPerspectiveCamera;
    const c = st.camera,
      key = flat ? 'flat' : `${c.near}|${c.far}`;
    if (key !== this.range) {
      this.range = key;
      this.s?.updateRenderState({ depthNear: flat ? 0.1 : c.near, depthFar: flat ? 50 : c.far });
    }
    xr.enabled = false;
    const shadow = r.shadowMap.autoUpdate;
    st.prepare?.(r);
    if (flat || L.length < 1) {
      this.flat ??= new THREE.WebGLRenderTarget(1920, 1080, { type: THREE.HalfFloatType });
      r.setRenderTarget(this.flat);
      r.clear();
      const was = c.aspect;
      c.aspect = 16 / 9;
      c.updateProjectionMatrix();
      r.render(st.scene, c);
      r.autoClear = false;
      for (const o of [st.near, st.overlay])
        if (o) {
          r.clearDepth();
          r.render(o.scene, o.camera);
        }
      r.autoClear = auto;
      c.aspect = was;
      c.updateProjectionMatrix();
      this.wall.uniforms.t.value = this.flat.texture;
      this.wall.uniforms.uE.value = st.exposure;
      this.wall.uniforms.uFade.value = fade;
    } else {
      L.forEach((v, i) => {
        const vp = (v as unknown as { viewport: THREE.Vector4 }).viewport,
          w = Math.max(64, vp?.z || 1024),
          h = Math.max(64, vp?.w || 1024);
        const soft = st.near || st.overlay ? 0 : 4;
        let t: THREE.WebGLRenderTarget | null = this.eyes[i] ?? null;
        if (t && t.samples !== soft) {
          t.dispose();
          t = null;
        }
        if (!t)
          t = this.eyes[i] = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: soft });
        if (t.width !== w || t.height !== h) t.setSize(w, h);
        r.setRenderTarget(t);
        r.clear();
        const eye = this.cams[i] ?? (this.cams[i] = new THREE.PerspectiveCamera());
        eye.matrixAutoUpdate = false;
        if (i) r.shadowMap.autoUpdate = false;
        r.autoClear = false;
        [st, st.near, st.overlay].forEach((o, k) => {
          if (!o) return;
          const b = o.camera as THREE.PerspectiveCamera;
          b.updateMatrixWorld();
          const e = new THREE.Euler().setFromQuaternion(
            new THREE.Quaternion().setFromRotationMatrix(b.matrixWorld),
            'YXZ',
          );
          if (!(st as { free?: boolean }).free) {
            e.x = 0;
            e.z = 0;
          }
          const B = new THREE.Matrix4()
            .makeRotationFromEuler(e)
            .setPosition(new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
          eye.matrix.copy(B).multiply(v.matrix);
          eye.matrix.decompose(eye.position, eye.quaternion, eye.scale);
          eye.near = b.near;
          eye.far = b.far;
          const P = v.projectionMatrix.elements,
            Q = eye.projectionMatrix.copy(v.projectionMatrix).elements;
          Q[10] = -(b.far + b.near) / (b.far - b.near);
          Q[14] = (-2 * b.far * b.near) / (b.far - b.near);
          void P;
          eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
          eye.updateMatrixWorld(true);
          if (k) r.clearDepth();
          r.render(o.scene, eye);
        });
      });
      r.shadowMap.autoUpdate = shadow;
      r.autoClear = auto;
      this.mat.uniforms.uE.value = st.exposure;
      this.mat.uniforms.uFade.value = fade;
    }
    xr.enabled = true;
    r.setRenderTarget(home);
    r.render(flat ? this.hall : this.quad, c);
  }
}
