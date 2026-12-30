import * as THREE from 'three';
import { frameSize } from '../lib/upscale';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { Stage } from '../lib/pipeline';
import { PROFILES, readTable, type Layer, type Profile } from '../data/profiles';
import { PLANETS } from '../data/bodies';
import { MAPS } from './map3d';
import type { MapWorld } from '../data/mapplaces';
import { GroundPics, PICS_GLSL } from '../lib/groundpics';
import { HEIGHTS_GLSL, SHEETS, Heights } from '../lib/heights';
import { CUBIC } from '../lib/cubic';
import { Ride } from '../lib/ride';

/** How far the view looks down when the fall begins. */
export const PITCH = -0.5;
const { lerp, clamp, smoothstep } = THREE.MathUtils;
const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }`;

const BLANK = (() => {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return t;
})();
/** Falling through an atmosphere: ray-marched cloud layers with real heights, pressures and temperatures. */
export class Descent implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.1, 10);
  exposure = 1;
  bloom = 0.2;
  heat = 0;
  rain = 0;
  id = 'jupiter';
  p: Profile = PROFILES.jupiter;
  /** 0..1 through the fall; past 1 you float freely. */
  t = 0;
  km = 0;
  free = false;
  layer: Layer | null = null;
  onEnd: () => void = () => {};
  onThunder: (delay: number) => void = () => {};
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  resolution = 0.5;
  near: Stage['near'] = null;
  overlay: Stage['overlay'] = null;
  ride: Ride | null = null;
  pics: GroundPics | null = null;
  land: Heights | null = null;
  /** How far the ship is held up by mountains under it, in km. */ rise = 0;
  protected yaw = 0;
  protected pitch = -0.9;
  protected dyaw = 0;
  protected dpitch = 0;
  protected vel = new THREE.Vector3();
  protected off = new THREE.Vector3();
  protected rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private old = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  private shown: THREE.IUniform;
  private wasOff = new THREE.Vector3();
  private wasY = 0;
  private n = 0;
  noise!: THREE.WebGL3DRenderTarget;
  protected quad!: FullScreenQuad;
  protected fresh = true;
  /** Glowing air around the ship. */
  hotAir = 0;
  protected flash = 0;
  protected nextFlash = 2;
  protected u = {
    tN: { value: null as THREE.Texture | null },
    uInv: { value: new THREE.Matrix3() },
    uTan: { value: new THREE.Vector2() },
    uY: { value: 0 },
    uOff: { value: new THREE.Vector3() },
    uR: { value: 1e4 },
    uTime: { value: 0 },
    uFrame: { value: 0 },
    uL: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    uC: { value: [0, 1, 2].map(() => new THREE.Vector4()) },
    uF: { value: new THREE.Vector3() },
    uN: { value: 1 },
    uSun: { value: new THREE.Vector3(0.62, 0.36, -0.7).normalize() },
    uSky: { value: new THREE.Vector3() },
    uHaze: { value: new THREE.Vector4() },
    uHazeH: { value: 1 },
    uDeep: { value: new THREE.Vector3() },
    uLow: { value: new THREE.Vector3() },
    uFloor: { value: 0 },
    uFloorC: { value: new THREE.Vector3() },
    uFlash: { value: new THREE.Vector4() },
    uAlpha: { value: 1 },
    uSteps: { value: 60 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uBand: { value: 0 },
    uGlare: { value: 1 },
    uTop: { value: 1 },
    uBot: { value: 0 },
    tOld: { value: BLANK as THREE.Texture | null },
    uInvOld: { value: new THREE.Matrix3() },
    uTanOld: { value: new THREE.Vector2(1, 1) },
    uMove: { value: new THREE.Vector3() },
    uJit: { value: new THREE.Vector2() },
    tG: { value: Array.from({ length: 5 }, () => BLANK) as THREE.Texture[] },
    uGq: { value: Array.from({ length: 5 }, () => new THREE.Vector4()) },
    uGk: { value: [0, 0, 0, 0, 0] },
    uX0: { value: new THREE.Vector2() },
    uXo: { value: new THREE.Vector2() },
    uXm: { value: new THREE.Matrix2() },
    tMap: { value: BLANK as THREE.Texture | null },
    uMap: { value: 0 },
    tHt: { value: Array.from({ length: SHEETS }, () => BLANK) as THREE.Texture[] },
    uHq: { value: Array.from({ length: SHEETS }, () => new THREE.Vector4()) },
    uHk: { value: new Array(SHEETS).fill(0) as number[] },
    uHr: { value: new THREE.Vector3() },
    uPu: { value: 1 },
  };

  constructor(renderer: THREE.WebGLRenderer, shared?: THREE.WebGL3DRenderTarget) {
    if (shared) {
      this.noise = shared;
      this.u.tN.value = shared.texture;
    } else this.bake(renderer);
    const show = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { t: (this.shown = { value: this.rt.texture }) },
        vertexShader: VERT,
        fragmentShader: `varying vec2 vUv; uniform sampler2D t; ${CUBIC} void main(){ gl_FragColor=vec4(max(crisp(t,vUv,.55).rgb,0.),1.); }`,
      }),
    );
    show.frustumCulled = false;
    this.scene.add(show);
    this.quad = new FullScreenQuad(
      new THREE.ShaderMaterial({
        uniforms: this.u,
        vertexShader: VERT,
        depthTest: false,
        depthWrite: false,
        fragmentShader: this.shader(),
      }),
    );
  }

  protected shader() {
    return MARCH;
  }

  /** A tiling 3D noise texture: r = billows, g = broad cover, b = fine detail. */
  private bake(renderer: THREE.WebGLRenderer) {
    const S = 112;
    this.noise = new THREE.WebGL3DRenderTarget(S, S, S, { depthBuffer: false });
    const t = this.noise.texture;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    const m = new THREE.ShaderMaterial({
      uniforms: { z: { value: 0 } },
      vertexShader: VERT,
      fragmentShader: `varying vec2 vUv; uniform float z;
        vec3 h3(vec3 p){ p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6))); return fract(sin(p)*43758.5453); }
        float pn(vec3 p,float n){ vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float r=0.; for(int k=0;k<8;k++){ vec3 o=vec3(k&1,(k>>1)&1,k>>2); vec3 g=h3(mod(i+o,n))*2.-1.; r+=dot(g,f-o)*mix(1.-u.x,u.x,o.x)*mix(1.-u.y,u.y,o.y)*mix(1.-u.z,u.z,o.z); } return r; }
        float wo(vec3 p,float n){ vec3 i=floor(p),f=p-i; float d=1.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int w=-1;w<2;w++){ vec3 o=vec3(x,y,w); vec3 q=o+h3(mod(i+o,n))-f; d=min(d,dot(q,q)); } return 1.-sqrt(d); }
        void main(){ vec3 p=vec3(vUv,z); float P=pn(p*4.,4.)*.95+pn(p*8.+3.,8.)*.5+pn(p*16.+7.,16.)*.25+pn(p*32.,32.)*.12;
          float W=wo(p*4.,4.)*.6+wo(p*8.,8.)*.28+wo(p*16.,16.)*.14; float D=wo(p*8.+.5,8.)*.5+wo(p*16.,16.)*.32+wo(p*28.,28.)*.2;
          gl_FragColor=vec4(clamp(.5+P*.42+(W-.55)*.62,0.,1.),clamp(.5+(pn(p*3.+1.,3.)*1.0+pn(p*6.,6.)*.5)*.75,0.,1.),clamp(D,0.,1.),1.); }`,
    });
    const q = new FullScreenQuad(m);
    for (let i = 0; i < S; i++) {
      m.uniforms.z.value = (i + 0.5) / S;
      renderer.setRenderTarget(this.noise, i);
      q.render(renderer);
    }
    renderer.setRenderTarget(null);
    m.dispose();
    this.u.tN.value = t;
  }

  set steps(n: number) {
    this.u.uSteps.value = n;
  }

  start(id: string) {
    const p = (this.p = PROFILES[id]),
      u = this.u,
      s = 1 / p.unit,
      R = id === 'titan' ? 2574.7 : PLANETS.find((b) => b.id === (id === 'earthland' ? 'earth' : id))!.km;
    this.id = id;
    this.t = 0;
    this.free = false;
    this.km = p.from;
    this.fresh = true;
    this.yaw = 0;
    this.pitch = PITCH;
    this.off.set(0, 0, 0);
    this.end.set(0, 0, 0);
    this.place = null;
    this.dyaw = this.dpitch = 0;
    this.vel.set(0, 0, 0);
    this.flash = 0;
    this.heat = 0;
    this.rain = 0;
    u.uR.value = R * s;
    u.uN.value = p.layers.length;
    p.layers.forEach((l, i) => {
      u.uL.value[i].set(l.lo * s, l.hi * s, l.dens * (p.unit / 2) ** 0.35, l.cover);
      u.uC.value[i].set(...l.col, l.storm ?? 0);
      u.uF.value.setComponent(i, l.freq);
    });
    u.uSun.value.set(0.62, 0.36, -0.7).normalize();
    u.uTop.value = Math.max(...p.layers.map((l) => l.hi)) * s;
    u.uBot.value = Math.min(...p.layers.map((l) => l.lo)) * s;
    u.uSky.value.set(...p.sky);
    u.uHaze.value.set(...p.haze, p.hazeK * p.unit);
    u.uHazeH.value = p.hazeH * s;
    u.uDeep.value.set(...p.deep);
    u.uLow.value.set(...p.low);
    u.uGlare.value = (
      {
        venus: 1,
        earth: 1,
        mars: 0.7,
        jupiter: 0.22,
        saturn: 0.1,
        titan: 0.03,
        uranus: 0.05,
        neptune: 0.04,
      } as Record<string, number>
    )[id]; // the Sun shrinks and dims with distance
    u.uBand.value = p.tint ? 1 : 0;
    if (p.tint) u.uTint.value.set(...p.tint);
    u.uFloor.value = { none: 0, ocean: 1, land: 2 }[p.floor];
    u.uFloorC.value.set(...p.floorCol);
    u.uMap.value = 0;
    u.uGk.value = [0, 0, 0, 0, 0];
    if (this.pics) u.tG.value = this.pics.u.tG.value;
    u.uPu.value = s;
    u.uHk.value = new Array(SHEETS).fill(0);
    u.uHr.value = new THREE.Vector3();
    this.rise = 0;
  }
  /** Sunlight from where it really is, seen along the way we are heading, and a floor in the colours of the place below. */
  align(sun: THREE.Vector3, at: THREE.Vector3, yaw: number, floor: [number, number, number] | null) {
    const up = at.clone().normalize(),
      e = new THREE.Vector3(0, 1, 0).cross(up).normalize(),
      s = e.clone().cross(up),
      x = sun.dot(e),
      z = sun.dot(s),
      c = Math.cos(yaw),
      n = Math.sin(yaw);
    (this.u.uSun.value as THREE.Vector3)
      .set(x * c - z * n, Math.max(0.2, sun.dot(up)), x * n + z * c)
      .normalize();
    if (floor) this.u.uFloorC.value.set(...floor);
  }
  /** How far the ship flies over the ground during the fall, in units. */
  static far(id: string) {
    return PROFILES[id].secs * 2.86;
  }
  /** Puts the real map under the fall: the way ends above a place. `map` is our own map of the world, for when nothing can be loaded. */
  above(world: string, lat: number, lon: number, yaw: number, map: THREE.Texture | null) {
    const R = Math.PI / 180,
      km = PLANETS.find((b) => b.id === world)?.km ?? 2574.7,
      u = this.u,
      p = this.p,
      w = MAPS[world as MapWorld],
      merc = !!w?.merc;
    this.place = { world, la: lat * R, lo: lon * R, yaw, km };
    this.off.set(0, 0, 0);
    this.wasOff.copy(this.off);
    this.end.set(0, 0, -Descent.far(this.id));
    this.pics?.open(world);
    const la = lat * R,
      X = (lon * R + Math.PI) / (2 * Math.PI) - Math.floor((lon * R + Math.PI) / (2 * Math.PI)),
      Y = merc ? (1 - Math.asinh(Math.tan(la)) / Math.PI) / 2 : (Math.PI / 2 - la) / Math.PI,
      ex = p.unit / (2 * Math.PI * km * Math.max(0.05, Math.cos(la))),
      sy = merc ? ex : p.unit / (Math.PI * km),
      c = Math.cos(yaw),
      n = Math.sin(yaw);
    u.uX0.value.set(X, Y);
    u.uXm.value.set(ex * c, ex * n, -sy * n, sy * c);
    u.tMap.value = map ?? BLANK;
    u.uMap.value = map ? (merc ? 2 : 1) : 0;
    if (this.pics) {
      u.tG.value = this.pics.u.tG.value;
      u.uGq.value = this.pics.u.uGq.value;
      u.uGk.value = this.pics.u.uGk.value;
    }
    if (this.land) {
      this.land.open(world, lat, lon);
      Object.assign(u.tHt, this.land.u.tHt);
      Object.assign(u.uHq, this.land.u.uHq);
      Object.assign(u.uHk, this.land.u.uHk);
      Object.assign(u.uHr, this.land.u.uHr);
    }
  }
  /** Keeps clear of the mountains on the way. */
  private clearOf(dt: number) {
    const L = this.land,
      w = this.place;
    if (!L || !w) {
      this.rise = 0;
      return;
    }
    L.update(dt);
    if (!L.on) return;
    const D = this.p.unit / w.km,
      c = Math.cos(w.yaw),
      n = Math.sin(w.yaw);
    let top = -1e9;
    for (const [f, r] of [
      [0, 0],
      [0.7, 0],
      [1.6, 0],
      [3, 0],
      [0.8, 0.5],
      [0.8, -0.5],
    ]) {
      const x = this.off.x - this.end.x + r,
        z = this.off.z - this.end.z - f,
        e = x * c + z * n,
        so = -x * n + z * c;
      if (!this.free && z < -0.2 && f) continue;
      top = Math.max(top, L.at(w.la - so * D, w.lo + (e * D) / Math.cos(w.la)) - f * 0.12);
    }
    const goal = Math.max(0, top + Math.min(0.7, this.p.to * 0.75) - this.km);
    this.rise += (goal - this.rise) * (1 - Math.exp(-dt * (goal > this.rise ? 3.2 : 0.9)));
    if (top + 0.12 > this.km + this.rise) this.rise = top + 0.12 - this.km;
  }
  private place: { world: string; la: number; lo: number; yaw: number; km: number } | null = null;
  private end = new THREE.Vector3();
  skip() {
    if (!this.free) this.t = Math.max(this.t, 0.995);
  }

  drag(dx: number, dy: number) {
    this.dyaw -= dx * 0.0032;
    this.dpitch = clamp(this.dpitch - dy * 0.0032, -1.4, 1.4);
  }
  look(y: number, p: number) {
    this.dyaw += y;
    this.dpitch = clamp(this.dpitch + p, -1.4, 1.4);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov + d * 0.02, 25, 80);
    this.camera.updateProjectionMatrix();
  }

  get reading() {
    return { km: this.km, ...readTable(this.p.table, this.km) };
  }

  update(dt: number, time: number) {
    const p = this.p,
      u = this.u,
      s = 1 / p.unit,
      cam = this.camera;
    let goal = -0.04;
    if (!this.free) {
      this.t += dt / p.secs;
      const k = clamp(this.t, 0, 1),
        fall = 1 - Math.pow(1 - k, this.id === 'venus' ? 1.25 : p.floor === 'none' ? 1.5 : 2.3);
      this.km = lerp(p.from, p.to, fall);
      goal =
        lerp(PITCH, -0.14, smoothstep(k, 0.05, 0.75)) -
        0.1 * smoothstep(k, 0.78, 0.95) * (p.floor === 'none' ? 0 : 1);
      this.hotAir =
        smoothstep(k, 0.02, 0.12) * (1 - smoothstep(k, 0.24, 0.4)) * (this.id === 'mars' ? 0.7 : 0.95);
      this.heat = this.hotAir * (this.ride?.inside ? 0.8 : 0.1);
      this.off.z -= dt * lerp(5.5, 1.1, smoothstep(k, 0, 0.8));
      if (this.t >= 1) {
        this.free = true;
        this.heat = this.hotAir = 0;
        this.onEnd();
      }
    } else {
      const f =
          Number(this.keys.has('KeyW') || this.keys.has('ArrowUp')) -
          Number(this.keys.has('KeyS') || this.keys.has('ArrowDown')) -
          this.stick.y,
        r =
          Number(this.keys.has('KeyD') || this.keys.has('ArrowRight')) -
          Number(this.keys.has('KeyA') || this.keys.has('ArrowLeft')) +
          this.stick.x;
      const up =
          Number(this.keys.has('Space') || this.keys.has('KeyE')) -
          Number(this.keys.has('KeyQ') || this.keys.has('KeyC')),
        run = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 5 : 1.7;
      const e = new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'),
        want = new THREE.Vector3(r, 0, -f).applyEuler(e);
      want.y += up;
      want.multiplyScalar(run);
      want.z -= 0.25;
      this.vel.lerp(want, 1 - Math.exp(-dt * 1.6));
      this.off.x += this.vel.x * dt;
      this.off.z += this.vel.z * dt;
      this.km = clamp(
        this.km + this.vel.y * dt * p.unit,
        p.floor === 'none' ? p.layers[p.layers.length - 1].lo - 8 : Math.max(0.12, p.to * 0.3),
        Math.max(...p.layers.map((l) => l.hi)) * 1.5 + 4,
      );
    }
    const ease = 1 - Math.exp(-dt * 10);
    this.pitch += (clamp(goal + this.dpitch, -1.45, 1.45) - this.pitch) * ease;
    this.yaw += (this.dyaw - this.yaw) * ease;
    this.layer = p.layers.find((l) => this.km <= l.hi && this.km >= l.lo) ?? null;
    const buffet = (this.hotAir * 0.005 + (this.layer ? 0.0022 : 0.0006)) * (this.free ? 0.4 : 1);
    cam.rotation.set(
      this.pitch + Math.sin(time * 23) * buffet + Math.sin(time * 1.3) * 0.004,
      this.yaw + Math.sin(time * 19.3) * buffet,
      Math.sin(time * 0.7) * 0.012 + Math.sin(time * 17) * buffet,
      'YXZ',
    );
    cam.updateMatrixWorld();

    // Lightning, only where it has been detected.
    const storm = p.layers.find((l) => l.storm);
    this.flash *= Math.exp(-dt * 7);
    if (p.flash && storm && this.km < storm.hi * 1.0 + 30 * s && (this.nextFlash -= dt) < 0) {
      this.nextFlash = Math.random() < 0.45 ? 0.09 : 1.6 + Math.random() * 5;
      if (this.flash < 0.25) {
        const a = this.yaw + (Math.random() - 0.5) * 1.5,
          d = 6 + Math.random() * 16;
        u.uFlash.value.set(
          -Math.sin(a) * d,
          lerp(storm.lo, storm.hi, 0.2 + Math.random() * 0.5) * s,
          -Math.cos(a) * d,
          0,
        );
        this.onThunder(0.4 + d * 0.09);
      }
      this.flash = 0.7 + Math.random() * 0.8;
    }
    u.uFlash.value.w = this.flash;
    const low = p.layers[p.layers.length - 1];
    this.rain +=
      ((p.rain && this.km < lerp(low.lo, low.hi, 0.35) ? 1 : 0) - this.rain) * (1 - Math.exp(-dt * 0.9));

    u.uInv.value.setFromMatrix4(cam.matrixWorld);
    const h = Math.tan((cam.fov * Math.PI) / 360);
    u.uTan.value.set(h * cam.aspect, h);
    this.clearOf(dt);
    u.uY.value = (this.km + this.rise) * s;
    u.uOff.value.copy(this.off);
    u.uTime.value = time;
    u.uFrame.value = (u.uFrame.value + 1) % 64;
    u.uMove.value.set(this.off.x - this.wasOff.x, u.uY.value - this.wasY, this.off.z - this.wasOff.z);
    if (this.pics && this.place) {
      const w = this.place,
        D = p.unit / w.km,
        x = this.off.x - this.end.x,
        z = this.off.z - this.end.z,
        c = Math.cos(w.yaw),
        n = Math.sin(w.yaw),
        e = x * c + z * n,
        so = -x * n + z * c,
        m = MAPS[w.world as MapWorld];
      if (m)
        this.pics.aim(
          w.la - so * D,
          w.lo + (e * D) / Math.cos(w.la),
          Math.log2((40030 * (w.km / 6371)) / (256 * Math.max(this.km, 0.6) * 0.0016)) - (m.merc ? 0 : 1),
        );
      this.pics.update(dt);
      u.uXo.value.set(this.off.x - this.end.x, this.off.z - this.end.z);
    }
    this.board(dt, time);
  }
  /** The ship that carries us, seen from outside or from its seat. */
  protected board(dt: number, time: number) {
    const r = this.ride;
    this.near = this.overlay = null;
    if (!r || (this.free && !this.place)) return;
    const p = this.p,
      k = clamp(this.t, 0, 1),
      v = readTable(p.table, this.km),
      prev = this.lastKm,
      sp = Math.abs(this.km - prev) / Math.max(dt, 1e-4);
    this.lastKm = this.km;
    r.update(dt, time, {
      cam: this.camera,
      sun: this.u.uSun.value,
      sunK: lerp(4.4, 3.2, k),
      sky: S1.setRGB(...p.sky).lerp(S2.setRGB(...p.haze), 0.4 + 0.4 * k),
      ground: S2.setRGB(...p.low),
      heat: this.hotAir,
      burn: this.place ? smoothstep(k, 0.86, 0.94) : 0,
      k,
      enter: 1,
      yaw: this.yaw,
      view: this.rt.texture,
      exposure: this.exposure,
      scene: `${this.id}`,
      height: this.km,
      speed: sp * 3600,
      note: this.layer?.name ?? (this.hotAir > 0.2 ? 'Hot air outside' : 'Falling'),
      near: p.floor === 'none' ? 'No ground below' : 'Ground below',
      bar: v.bar,
    });
    this.near = r.near;
    this.overlay = r.overlay;
  }
  private lastKm = 0;
  /** Gets the big shader of the clouds ready for exactly the picture it will draw into. */
  async warmUp(r: THREE.WebGLRenderer) {
    const s = new THREE.Scene(),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quad.material as THREE.Material);
    q.frustumCulled = false;
    s.add(q);
    const was = r.getRenderTarget();
    r.setRenderTarget(this.rt);
    const p = r.compileAsync(s, this.camera);
    r.setRenderTarget(was);
    await p.catch(() => {});
  }

  prepare(r: THREE.WebGLRenderer) {
    const sz = frameSize,
      w = Math.max(8, Math.round(sz.x * this.resolution)),
      h = Math.max(8, Math.round(sz.y * this.resolution)),
      u = this.u;
    if (this.rt.width !== w || this.rt.height !== h) {
      this.rt.setSize(w, h);
      this.old.setSize(w, h);
      this.fresh = true;
    }
    // The last picture is moved to where things are now, and the new one is laid thinly over it: that removes the grain of the ray march without smearing.
    const t = this.rt;
    this.rt = this.old;
    this.old = t;
    u.tOld.value = t.texture;
    u.uAlpha.value = this.fresh ? 1 : 0.14;
    this.fresh = false;
    this.n = (this.n + 1) % 16;
    u.uJit.value.set((halton(this.n + 1, 2) - 0.5) / w, (halton(this.n + 1, 3) - 0.5) / h);
    r.setRenderTarget(this.rt);
    this.quad.render(r);
    r.setRenderTarget(null);
    this.shown.value = this.rt.texture;
    this.ride?.look(this.rt.texture);
    u.uInvOld.value.copy(u.uInv.value);
    u.uTanOld.value.copy(u.uTan.value);
    this.wasOff.copy(u.uOff.value);
    this.wasY = u.uY.value;
  }
}
const S1 = new THREE.Color(),
  S2 = new THREE.Color();
const halton = (i: number, b: number) => {
  let f = 1,
    r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

const MARCH = /* glsl */ `
precision highp sampler3D;
varying vec2 vUv; uniform sampler3D tN; uniform sampler2D tOld,tMap; uniform mat3 uInv,uInvOld; uniform vec2 uTan,uTanOld,uJit,uX0,uXo; uniform mat2 uXm; uniform float uY,uR,uTime,uFrame,uHazeH,uAlpha,uTop,uBot,uMap; uniform vec3 uOff,uMove,uF,uSun,uSky,uDeep,uLow,uFloorC; uniform vec4 uL[3],uC[3],uHaze,uFlash; uniform int uN,uFloor,uSteps; uniform vec3 uTint; uniform float uBand,uGlare;
${PICS_GLSL}
${HEIGHTS_GLSL}
uniform float uPu;
vec4 N3(vec3 p){ return vec4(vec3(textureLod(tN,p,0.).r),1.); }
float sat(float x){ return clamp(x,0.,1.); }
/** Density of one layer. fine: 2 = every detail, 1 = shape only, 0 = coarse. */
float layer(int i,vec3 p,float h,float fine,out float x){
  vec4 L=uL[i]; x=(h-L.x)/(L.y-L.x); if(x<=0.||x>=1.) return 0.;
  float f=uF[i], st=uC[i].w; vec3 q=vec3(p.x+uOff.x,h,p.z+uOff.z); q.x+=uTime*(.03+.03*float(i));
  vec2 bw=mat2(.77,.64,-.64,.77)*q.xz*f; bw+=(N3(vec3(bw*.037,.13)).gr-.5)*vec2(4.6,3.8); float big=N3(vec3(bw*.17,.31+float(i)*.2)).g*.55+N3(vec3(mat2(.8,-.6,.6,.8)*bw*.063,.57+float(i)*.2)).g*.45; big+=(N3(vec3(mat2(.6,.8,-.8,.6)*q.xz*f*.019,.83)).g-.5)*.55; big=.5+(big-.5)*1.5;
  if(L.z<.32){ // high ice clouds: long combed threads
    vec2 w=mat2(.82,-.57,.57,.82)*q.xz*f; w.y+=(N3(vec3(w*.35,.2)).g-.5)*.9; float a=N3(vec3(w.x*.32,.15,w.y*2.3)).r*.6+N3(vec3(w.x*.9,.55,w.y*6.1)).r*.4; float d=sat((a+(big-.5)*.8-(1.-L.w)*.72)*2.4)*4.*x*(1.-x); return d*d*L.z; }
  float cov=sat(L.w+(big-.5)*mix(1.25,1.25,st)), top=mix(.30,1.,smoothstep(.30,.80,cov)); // thick where the air rises most
  float g=smoothstep(0.,.09,x)*(1.-smoothstep(top*.55,top,x)); if(g*cov<.02) return 0.;
  vec4 b=N3(q*vec3(f,f*mix(1.5,1.1,st),f)*1.1+float(i)*.37); float s=b.r*.80+.20*b.b, need=1.-cov*g; float d=sat((s*1.18-need*.93+.02)*3.); if(d<=0.) return 0.;
  if(fine>0.){ vec4 e=N3(q*f*5.1+vec3(0.,uTime*.004,0.)); float er=e.b*.62+e.r*.38; er=mix(er,1.-er,smoothstep(.0,.25,x)*.35); d=sat(d-(1.-d)*er*1.05*min(fine,1.)); if(fine>1.&&d>0.&&d<.9){ vec4 e2=N3(q*f*19.+uTime*.01); d=sat(d-(1.-d)*(e2.b*.7+e2.r*.3)*.55*(fine-1.)); } }
  return d*L.z;
}
/** Light left after passing whole layers above. */
float under(float h){ float a=0.; for(int i=0;i<3;i++){ if(i>=uN) break; a+=smoothstep(uL[i].y,uL[i].x,h)*uL[i].z*uL[i].w; } return a; }
float hg(float m,float g){ float k=1.+g*g-2.*g*m; return (1.-g*g)/(12.566*k*sqrt(k)); }
vec3 airAt(float h){ float f=smoothstep(uBot-.4*(uTop-uBot)-.5,uTop+.3*uHazeH,h); return mix(uLow,uHaze.rgb,f); }
vec3 back(vec3 d){
  float h=uY, thin=exp(-max(h-uTop*.6,0.)/uHazeH), dip=sqrt(2.*max(h,0.)/uR), y=d.y+dip*(1.-thin), mu=max(dot(d,uSun),0.), un=under(h), open=exp(-un*1.1);
  float s=max(uSun.y,0.); vec3 zen=uSky*mix(vec3(.55,.72,1.),vec3(1.),.4+.6*s);
  vec3 up=mix(zen*.62,uHaze.rgb*.80,exp(-max(y,0.)*5.5))*thin; // blue overhead, pale near the horizon
  float e=y; up+=mix(uHaze.rgb,uSky*1.3,sat(e*14.))*exp(-abs(e)*mix(7.,34.,1.-thin))*mix(.10,.85,1.-thin); // the thin bright line of the air, from high up
  up+=(vec3(1.,.93,.82)*(pow(mu,mix(16000.,2600.,uGlare))*40.*sqrt(uGlare)+(pow(mu,120.)*.42+pow(mu,9.)*.13*(.3+.7*thin))*uGlare))*open;
  vec3 lo=mix(uLow*1.05,uLow*.62,smoothstep(0.,.9,d.y)); vec3 c=mix(lo,up,open);
  vec3 dn=mix(uDeep,airAt(h)*.8,exp(-max(-y,0.)*3.5)); return mix(c,dn,smoothstep(.01,-.10,d.y+dip));
}
/** Where a ray meets a layer: near and far end. */
bool span(float b,float q,float lo,float hi,out float t0,out float t1){
  float h=uY; if(h>hi){ if(b>=0.) return false; float D=b*b-4.*q*(h-hi); if(D<=0.) return false; D=sqrt(D); t0=2.*(h-hi)/(-b+D); float E=b*b-4.*q*(h-lo); t1=E>0.?2.*(h-lo)/(-b+sqrt(E)):(-b+D)/(2.*q+1e-9); return true; }
  if(h<lo){ t0=2.*(lo-h)/max(b+sqrt(b*b+4.*q*(lo-h)),1e-6); t1=2.*(hi-h)/max(b+sqrt(b*b+4.*q*(hi-h)),1e-6); return true; }
  t0=0.; float E=b*b-4.*q*(h-lo); if(b<0.&&E>0.) t1=2.*(h-lo)/(-b+sqrt(E)); else t1=2.*(hi-h)/max(b+sqrt(b*b+4.*q*(hi-h)),1e-6); return true; }
float gT=0.;
/** Measured land. Everything here is in units of this fall; uPu turns km into them. */
float landH(vec2 g){ return relief(uX0+uXm*(g+uXo))*uPu; }
bool strike(float b,float q,vec3 d,float j,out float far){
  float hi=uHr.y*uPu+.02, lo=uHr.x*uPu, t=0., lim=420.; far=0.; if(uY>hi){ if(b>=0.) return false; float D=b*b-4.*q*(uY-hi); if(D<=0.) return false; t=2.*(uY-hi)/(-b+sqrt(D)); } else if(b>0.) lim=min(lim,2.*(hi-uY)/max(b+sqrt(b*b+4.*q*(hi-uY)),1e-5));
  if(b<0.){ float D=b*b-4.*q*(uY-lo); if(D>0.) lim=min(lim,2.*(uY-lo)/(-b+sqrt(D))+.01); }
  float a=t, px=uTan.y*2./float(textureSize(tOld,0).y); t+=j*px*t; for(int i=0;i<88;i++){ if(t>lim) break; float g=uY+b*t+q*t*t-landH(d.xz*t); if(g<px*t*.35){ float c=t; for(int k=0;k<6;k++){ float m=.5*(a+c); if(uY+b*m+q*m*m-landH(d.xz*m)>0.) a=m; else c=m; } far=.5*(a+c); return true; } a=t; t+=max(g*.62/(.55+max(-b,0.)),px*t*1.3+.0015); }
  if(b<0.&&t<lim){ far=lim; return true; } if(b<0.&&uY>0.){ float D=b*b-4.*q*uY; if(D>0.){ far=2.*uY/(-b+sqrt(D)); return true; } } return false; }
vec4 done(vec3 c,float z){ // builds on the picture before
  if(uAlpha>.99) return vec4(c,z); vec3 d=normalize(uInv*vec3((vUv*2.-1.)*uTan,-1.)), P=d*min(z,400.)+uMove, v=transpose(uInvOld)*P; if(v.z>-1e-4) return vec4(c,z); vec2 q=v.xy/-v.z/uTanOld*.5+.5; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return vec4(c,z);
  vec4 o=textureLod(tOld,q,0.); vec2 e=1./vec2(textureSize(tOld,0)); vec3 a=textureLod(tOld,q+vec2(e.x,0.),0.).rgb,b=textureLod(tOld,q-vec2(e.x,0.),0.).rgb,f=textureLod(tOld,q+vec2(0.,e.y),0.).rgb,g=textureLod(tOld,q-vec2(0.,e.y),0.).rgb; vec3 mn=min(min(a,b),min(f,g)),mx=max(max(a,b),max(f,g)),sp=(mx-mn)*1.5+.10*(mx+mn); c=mix(c,clamp(c,mn-sp,mx+sp),.7);
  float al=uAlpha+.5*smoothstep(.985,1.,gT)+.35*sat(length(q-vUv)*3.)+.4*sat(abs(o.a-z)/max(z,.5)-.8); return vec4(mix(o.rgb,c,min(al,1.)),mix(o.a,z,min(al*1.5,1.))); }
void main(){
  vec3 d=normalize(uInv*vec3(((vUv+uJit)*2.-1.)*uTan,-1.)); float mu=dot(d,uSun), b=d.y, q=dot(d.xz,d.xz)/(2.*uR);
  float ign=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803);
  vec3 bg=back(d); float tEnd=900.; float x0;
  // Ground or sea
  float disc=b*b-4.*q*uY;
  bool ups=uFloor==2&&uHr.z>.02; float tL=0.; bool struck=ups?strike(b,q,d,ign,tL):(uFloor>0&&b<0.&&disc>0.);
  if(struck){ float t=ups?tL:2.*uY/(-b+sqrt(disc)); tEnd=t; vec3 p=d*t; vec2 g=p.xz+uOff.xz; float un=under(0.), lit=exp(-un*.55);
    float sh=0.; for(int i=0;i<uN;i++){ float hm=mix(uL[i].x,uL[i].y,.35); vec3 cp=p+uSun*(hm/max(uSun.y,.15)); sh+=layer(i,cp,hm,0.,x0)*(uL[i].y-uL[i].x)*.55; } lit*=.34+.66*exp(-sh*1.3);
    vec3 c; if(uFloor==1){ float k=1.-smoothstep(4.,60.,t); vec2 n=(N3(vec3(g*.9+uTime*.02,uTime*.03)).rb-.5)*.22+(N3(vec3(g*4.3-uTime*.05,uTime*.07)).rb-.5)*.3*k+(N3(vec3(g*17.+uTime*.1,uTime*.1)).rb-.5)*.22*k*k; vec3 nn=normalize(vec3(n.x,1.,n.y)), r=reflect(d,nn); r.y=abs(r.y); float F=.02+.98*pow(max(1.-max(dot(nn,-d),0.),0.),5.);
      c=mix(uFloorC*(.35+.65*lit),mix(uLow*.75,uSky*1.0,lit),F)+vec3(1.,.92,.8)*pow(max(dot(r,uSun),0.),120.)*1.1*lit*lit; mat2 fm=mat2(.8,-.6,.6,.8); float foam=smoothstep(.60,.76,N3(vec3(g*1.37,uTime*.04)).r*.5+N3(vec3(fm*g*.47,uTime*.03)).r*.32+N3(vec3(fm*fm*g*4.1,uTime*.1)).b*.24)*k; c=mix(c,vec3(.75)*(.3+.7*lit),foam*.55); }
    else { mat2 m=mat2(.8,-.6,.6,.8); vec3 h=vec3(0.); float a=0., w=1., F=.017; vec2 r=g; for(int i=0;i<5;i++){ float seen=smoothstep(.9,.2,t*.0022*F*40.); if(seen<=0.) break; vec4 n0=N3(vec3(r*F,.2+.13*float(i))), nx=N3(vec3((r+vec2(.02/F,0.))*F,.2+.13*float(i))), nz=N3(vec3((r+vec2(0.,.02/F))*F,.2+.13*float(i))); a+=(n0.r-.5)*w*seen; h.xz+=vec2(nx.r-n0.r,nz.r-n0.r)*w*seen*4.; w*=.62; F*=3.1; r=m*r; }
      vec2 X=uX0+uXm*(p.xz+uXo), fw=normalize(d.xz+1e-6); float pa=t*2.*uTan.y/float(textureSize(tOld,0).y); vec2 dx=uXm*(vec2(-fw.y,fw.x)*pa), dy=uXm*(fw*pa/max(-b,.03)); vec3 base=uFloorC*(1.+1.1*a)*1.35; float real=0.;
      if(uMap>.5){ vec2 M=X; if(uMap>1.5) M.y=.5-atan(sinh(3.14159265*(1.-2.*X.y)))/3.14159265; vec2 wob=vec2(a,h.x)*1.6/vec2(textureSize(tMap,0)); vec3 mp=cubic(tMap,vec2(M.x,1.-M.y)+wob).rgb; base=mix(mp*(1.+.85*a),base,uMap>1.5?smoothstep(18.,3.,uY)*.7:.0); }
      vec4 pc=pics(X,dx,dy,base); real=pc.a; c=pc.rgb; if(uMap<1.5) c*=1.+.75*a*real*smoothstep(30.,6.,uY); vec3 n=normalize(vec3(-h.x,1.6,-h.z)); float sl=max(dot(n,uSun),0.)/max(uSun.y,.2); c*=mix(sl*.75+.25,1.,real);
      if(ups){ float e=max(pa*1.5,.012*uPu); vec2 gx=vec2(landH(p.xz+vec2(e,0.))-landH(p.xz-vec2(e,0.)),landH(p.xz+vec2(0.,e))-landH(p.xz-vec2(0.,e)))/(2.*e); vec3 m1=normalize(vec3(-gx.x,1.,-gx.y)); float hl=max(dot(m1,uSun),0.)/max(uSun.y,.25), h1=landH(p.xz), sd=1.; // slopes turned to the Sun, and the shadows of the mountains
        if(uSun.y<.9){ float st=max(pa*2.,.06*uPu), a1=st; for(int i=0;i<11;i++){ vec3 lp=vec3(p.x,h1,p.z)+uSun*a1; sd=min(sd,.5+(lp.y-landH(lp.xz))/(a1*.10+.004)); if(sd<=0.) break; a1+=st*(1.+float(i)*.85); } sd=clamp(sd,0.,1.); }
        c*=mix(1.,mix(.30,1.12,clamp(hl*.72,0.,1.15))*mix(.45,1.,sd)+.12,uHr.z*mix(1.,.78,real)); }
      c*=lit*(.55+.75*uSun.y)*1.35*(1.+.35*smoothstep(8.,1.2,uY)*real); float hc=max(c.r,max(c.g,c.b)); if(hc>.62) c*=(.62+(hc-.62)*.3)/hc; }
    bg=c; }
  float hb=exp(-min(tEnd,900.)*uHaze.w*uHazeH/max(uY,.05)*(1.-exp(-max(uY,.05)/uHazeH))*(uFloor==2?.62:.5)); vec3 hc=airAt(uY*.5)*(.4+.6*exp(-under(min(uY,uBot)))); hc=mix(uLow,hc,exp(-under(uY)*1.1)); if(ups&&tEnd<899.) hb=exp(-tEnd*uHaze.w*uHazeH/max(uY,.05)*(1.-exp(-max(uY,.05)/uHazeH))*.62); if(tEnd<899.) bg=mix(hc,bg,hb);
  if(uFloor==0&&b<.0){ vec2 g=(d*min(40./(.06-b),220.)).xz+uOff.xz; float a=N3(vec3(g*.012,.4)).r*.6+N3(vec3(mat2(.8,-.6,.6,.8)*g*.045,.7)).b*.4; bg*=mix(1.,.55+.95*a,smoothstep(0.,-.12,b)); }
  // Clouds, layer after layer, from the nearest to the farthest
  float T=1., Z=0., ZW=0.; vec3 S=vec3(0.); int left=uSteps*2;
  float ph0=mix(hg(mu,.80),hg(mu,-.25),.35), ph1=mix(hg(mu,.45),hg(mu,-.12),.4), ph2=.0796;
  float near[3], ends[3]; for(int i=0;i<3;i++){ near[i]=1e9; ends[i]=0.; if(i<uN){ float a,e; if(span(b,q,uL[i].x,uL[i].y,a,e)){ near[i]=a; ends[i]=e; } } }
  for(int k=0;k<3;k++){ if(T<.02) break; int i=near[0]<=near[1]&&near[0]<=near[2]?0:near[1]<=near[2]?1:2; float t0=near[i], t1=ends[i]; if(t0>420.) break; near[i]=1e9; vec4 L=uL[i]; t1=min(t1,tEnd); if(t1<=t0) continue; t1=min(t1,t0+260.); float f=uF[i], base=.055/(f*7.), span1=t1-t0, t=t0, quick=1., seen=-1.; bool first=true; vec3 tint=uC[i].rgb;
    if(uBand>.5){ vec2 bq=(d*min(t0+span1*.2,200.)).xz+uOff.xz; tint*=mix(vec3(1.),uTint,smoothstep(.36,.66,N3(vec3(bq.x*f*.05,.7,bq.y*f*.11)).g)); }
    for(int n=0;n<260;n++){ if(t>=t1||T<.02||left<=0) break; left--; float ds=min(base+.032*t,max(span1/20.,base)); if(first){ t+=ds*ign; first=false; }
      vec3 p=d*t; float h=uY+b*t+q*t*t, x; float fine=2.*(1.-smoothstep(6./f*.12,6./f*1.1,t)); fine=max(fine,1.-smoothstep(90.,260.,t)); float w=layer(i,p,h,fine,x);
      if(w>.003){ if(quick>1.5&&t>seen){ seen=t; t-=ds*.8; quick=1.; continue; }
        float od=0., st=.30/(f*7.)*(1.+t*.01), x2, a0=0.; for(int j=0;j<4;j++){ float s=st*(float(j)+.6)*(1.+float(j)*.75); vec3 lp=p+uSun*s; od+=layer(i,lp,h+uSun.y*s+dot(p.xz,p.xz)*0.,j<2?1.:0.,x2)*st*(1.+float(j)*1.6); }
        float dim=0.; for(int j=0;j<3;j++){ if(j>=i) break; dim+=uL[j].z*uL[j].w; } od*=3.1*f*7.*.85;
        // Light that bounces about inside: three rounds, each wider and weaker
        float sun=exp(-od)*(ph0*1.6+.10)*1.5+.42*exp(-od*.36)*(ph1*1.3+.05)*1.6+.16*exp(-od*.11)*ph2*3.4; if(L.z<.32) sun=max(sun,.30+ph1*.8); sun*=exp(-dim*1.1)*mix(1.,1.-exp(-w*9.),.45*sat(.6-mu*.6));
        vec3 sunC=mix(vec3(1.,.62,.36),vec3(1.,.95,.87),sat(uSun.y*2.6)); vec3 amb=mix(uLow*.7,mix(uSky,uHaze.rgb,.45)+.10,exp(-dim)*(.35+.65*x))*(.12+.24*x*x);
        vec3 C=pow(tint,vec3(1.2))*(sunC*sun*2.9+amb);
        if(uFlash.w>.01){ vec3 v=p-uFlash.xyz; C+=vec3(.68,.78,1.)*uFlash.w*(2.6*exp(-dot(v,v)*.07)+.16*exp(-dot(v,v)*.006)); }
        float a=1.-exp(-w*ds*2.4*max(1.,f*7.)), hz=exp(-t*uHaze.w*exp(-max(min(h,uY),0.)/uHazeH)*.42); S+=T*a*mix(airAt(h)*(.32+.62*exp(-dim)),C,hz); Z+=T*a*t; ZW+=T*a; T*=1.-a; t+=ds; }
      else { quick=min(quick+.25,2.2); t+=ds*quick; } } }
  if(uFlash.w>.01) bg+=vec3(.5,.6,.85)*uFlash.w*.03;
  gT=T; Z+=max(T-.05,0.)*min(tEnd,400.); ZW+=T;
  gl_FragColor=done(max(S+bg*T,0.),Z/max(ZW,1e-4));
}`;
