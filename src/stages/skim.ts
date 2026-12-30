import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { QUAD_VERT, QuadStage } from '../lib/quadstage';
import { GroundPics, PICS_GLSL } from '../lib/groundpics';
import { HEIGHTS_GLSL, type Heights } from '../lib/heights';
import type { Ride } from '../lib/ride';
import type { Stage } from '../lib/pipeline';
import { MAPS } from './map3d';
import type { MapWorld } from '../data/mapplaces';
import { gentle } from '../lib/gentle';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const RAD = Math.PI / 180;

/** What a world looks like from close by. Heights in km. */
export interface Close {
  km: number;
  tex?: string;
  tint: [number, number, number];
  /** Lowest height to fly at, and the highest ground. */
  min: number;
  top: number;
  /** Height of craters, ridges and rolling ground, and the size of the largest pattern in km. */
  rough: [number, number, number];
  scale: number;
  look: 0 | 1 | 2; // bare ground, Earth, clouds without a ground
  /** Air: how strongly it scatters red, green and blue light per km, how thick it is, and haze. */
  air?: {
    ray: [number, number, number];
    h: number;
    mie: number;
    mieCol: [number, number, number];
    g: number;
  };
  gain?: number;
}
const rock = (
  km: number,
  tex: string | undefined,
  craters: number,
  ridges: number,
  roll: number,
  scale: number,
  tint: [number, number, number] = [1, 1, 1],
  more: Partial<Close> = {},
): Close => ({
  km,
  tex,
  tint,
  min: Math.max(1.6, craters * 1.1 + ridges * 1.0),
  top: craters * 1.0 + ridges * 1.75 + roll * 1.6,
  rough: [craters * 3.6, ridges, roll],
  scale,
  look: 0,
  ...more,
});
export const CLOSE: Record<string, Close> = {
  mercury: rock(2439.7, 'mercury', 2.6, 0.7, 0.5, 420),
  venus: {
    km: 6051.8,
    tint: [0.95, 0.74, 0.42],
    min: 74,
    top: 3,
    rough: [0, 0.3, 2.9],
    scale: 300,
    look: 2,
    air: { ray: [0.0016, 0.0022, 0.0028], h: 12, mie: 0.0055, mieCol: [1, 0.8, 0.46], g: 0.7 },
  },
  earth: {
    km: 6371,
    tex: 'earth',
    tint: [1, 1, 1],
    min: 12,
    top: 10.5,
    rough: [0, 7, 0.7],
    scale: 620,
    look: 1,
    air: { ray: [0.0058, 0.0135, 0.0331], h: 8.2, mie: 0.0011, mieCol: [1, 1, 1], g: 0.76 },
  },
  moon: rock(1737.4, 'moon', 3.0, 0.6, 0.5, 300),
  mars: rock(3389.5, 'mars', 1.5, 4.2, 0.9, 520, [1, 1, 1], {
    min: 6,
    air: { ray: [0.0016, 0.0012, 0.0008], h: 11, mie: 0.0052, mieCol: [1, 0.72, 0.48], g: 0.72 },
  }),
  jupiter: {
    km: 69911,
    tex: 'jupiter',
    tint: [1, 1, 1],
    min: 130,
    top: 75,
    rough: [0, 9, 62],
    scale: 2600,
    look: 2,
    air: { ray: [0.00016, 0.00024, 0.00042], h: 27, mie: 0.00016, mieCol: [1, 0.9, 0.75], g: 0.7 },
  },
  saturn: {
    km: 58232,
    tex: 'saturn',
    tint: [1, 1, 1],
    min: 130,
    top: 65,
    rough: [0, 7, 54],
    scale: 2600,
    look: 2,
    air: { ray: [0.0001, 0.00013, 0.00019], h: 55, mie: 0.00016, mieCol: [1, 0.92, 0.72], g: 0.7 },
  },
  uranus: {
    km: 25362,
    tex: 'uranus',
    tint: [1, 1, 1],
    min: 70,
    top: 34,
    rough: [0, 3, 28],
    scale: 1700,
    look: 2,
    air: { ray: [0.00014, 0.0004, 0.0006], h: 28, mie: 0.0002, mieCol: [0.7, 0.95, 1], g: 0.7 },
  },
  neptune: {
    km: 24622,
    tex: 'neptune',
    tint: [1, 1, 1],
    min: 70,
    top: 40,
    rough: [0, 4, 32],
    scale: 1700,
    look: 2,
    air: { ray: [0.00012, 0.0004, 0.001], h: 21, mie: 0.0002, mieCol: [0.6, 0.8, 1], g: 0.7 },
  },
  pluto: rock(1188.3, 'pluto', 0.9, 3.4, 0.4, 260, [1, 1, 1], {
    min: 3.5,
    air: { ray: [0.0004, 0.0008, 0.002], h: 50, mie: 0.0002, mieCol: [0.6, 0.75, 1], g: 0.6 },
  }),
  titan: {
    km: 2574.7,
    tint: [0.86, 0.58, 0.24],
    min: 190,
    top: 2,
    rough: [0, 0, 1.6],
    scale: 260,
    look: 2,
    air: { ray: [0.0008, 0.001, 0.0014], h: 42, mie: 0.0022, mieCol: [1, 0.66, 0.28], g: 0.6 },
  },
  io: rock(1821.6, 'io', 0, 4.6, 0.5, 340),
  europa: rock(1560.8, 'europa', 0.1, 0.55, 0.25, 150),
  ganymede: rock(2634.1, 'ganymede', 1.4, 0.9, 0.4, 340),
  callisto: rock(2410.3, 'callisto', 2.2, 0.2, 0.5, 330),
  enceladus: rock(252.1, 'enceladus', 0.35, 0.6, 0.2, 70, [1, 1, 1], { gain: 0.8 }),
  mimas: rock(198.2, 'mimas', 2.4, 0, 0.5, 70),
  tethys: rock(531.1, 'tethys', 1.8, 0.2, 0.4, 130),
  dione: rock(561.4, 'dione', 1.7, 0.4, 0.4, 130),
  rhea: rock(763.8, 'rhea', 2, 0.2, 0.4, 170),
  iapetus: rock(734.5, 'iapetus', 2.4, 1.2, 0.5, 170),
  miranda: rock(235.8, 'miranda', 1, 2.2, 0.5, 70),
  ariel: rock(578.9, 'ariel', 1.2, 1.2, 0.4, 130),
  umbriel: rock(584.7, 'umbriel', 1.7, 0.2, 0.4, 130),
  titania: rock(788.4, 'titania', 1.6, 0.7, 0.4, 170),
  oberon: rock(761.4, 'oberon', 1.8, 0.6, 0.4, 170),
  triton: rock(1353.4, undefined, 0.15, 0.4, 0.3, 180, [0.8, 0.7, 0.66]),
  charon: rock(606, 'charon', 1.2, 1.6, 0.4, 130),
};

export interface Pose {
  pos: THREE.Vector3;
  q: THREE.Quaternion;
  fov: number;
}

/** Close to a world at its true size: from a few thousand km up, down to just above the ground. Everything is in km, in a frame that turns with the world. */
export class Skim extends QuadStage {
  /** The world whose maps are loaded, or nothing yet. */
  id = '';
  c: Close = CLOSE.earth;
  mode: 'fly' | 'land' | 'rise' = 'fly';
  /** Height above the ground's mean level. */
  h = 400;
  hGoal = 400;
  speed = 0;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  steer = true;
  onDone: () => void = () => {};
  near: Stage['near'] = null;
  overlay: Stage['overlay'] = null;
  ride: Ride | null = null;
  private pics!: GroundPics;
  private hills!: Heights;
  private held = 0;
  t = 0;
  secs = 14;
  done = false;
  rich = false;
  fine = false;
  sharp = false;
  private up = new THREE.Vector3(0, 1, 0);
  private fwd = new THREE.Vector3(0, 0, -1);
  private pitch = -0.2;
  private lookP = -0.2;
  private turnV = 0;
  private roll = 0;
  private dyaw = 0;
  private dpitch = 0;
  private cruise = 0;
  private a: Pose = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 42 };
  private site = { up: new THREE.Vector3(), yaw: 0, h: 60, pitch: -0.9, fov: 62 };
  private maps = new Map<string, Promise<THREE.Texture>>();
  private relief: THREE.Texture | null = null;
  private mats: Partial<Record<string, THREE.ShaderMaterial>> = {};
  private loader = new THREE.TextureLoader();
  constructor(noise: THREE.Texture, stars: THREE.Texture, pics: GroundPics, hills: Heights) {
    super();
    this.pics = pics;
    this.hills = hills;
    Object.assign(this.u, pics.u, hills.u, { uMerc: { value: 0 } });
    this.blend = 0.42;
    this.bloom = 0.35;
    this.resolution = 0.8;
    const u = this.u;
    u.tN.value = noise;
    u.tSky.value = stars;
    Object.assign(u, {
      tMap: { value: null },
      tAux: { value: null },
      tRel: { value: null },
      tHost: { value: null },
      tRing: { value: null },
      uPos: { value: new THREE.Vector3() },
      uH: { value: 400 },
      uR: { value: 6371 },
      uRel: { value: new THREE.Vector4() },
      uScale: { value: 500 },
      uSun: { value: new THREE.Vector3(1, 0, 0) },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
      uRay: { value: new THREE.Vector3() },
      uMie: { value: new THREE.Vector4() },
      uG: { value: 0.7 },
      uAirH: { value: 0 },
      uW: { value: new THREE.Matrix3() },
      uHost: { value: new THREE.Vector4() },
      uHostM: { value: new THREE.Matrix3() },
      uMap: { value: 1 },
      uRingOn: { value: 0 },
      uMarch: { value: 1 },
      uPxA: { value: 0.001 },
      uGain: { value: 1 },
      uGlowC: { value: new THREE.Vector4() },
      uEnd: { value: 0 },
      uEndC: { value: new THREE.Vector3() },
      uSunK: { value: 1 },
      uPrec: { value: 1 },
    });
  }

  /** Loads the maps of one world. */
  async ready(id: string, r: THREE.WebGLRenderer) {
    const c = CLOSE[id],
      fine = this.sharp && ['earth', 'mars', 'moon', 'mercury', 'jupiter', 'saturn'].includes(id);
    if (!this.relief) this.relief = bakeRelief(r);
    const get = (f: string, srgb = true) => {
      let p = this.maps.get(f);
      if (!p)
        this.maps.set(
          f,
          (p = this.loader.loadAsync(`./textures/${f}`).then(async (t) => {
            if (srgb) t.colorSpace = THREE.SRGBColorSpace;
            t.wrapS = THREE.RepeatWrapping;
            t.anisotropy = 4;
            await gentle.send(t);
            return t;
          })),
        );
      return p;
    };
    // Large maps of worlds that are no longer near are let go again.
    for (const [f, p] of this.maps)
      if (f.startsWith('hd/') && !f.startsWith(`hd/${id}`)) {
        this.maps.delete(f);
        void p.then((t) => t.dispose());
      }
    const map = c.tex ? await get(fine ? `hd/${c.tex}.webp` : `${c.tex}.jpg`) : null,
      aux = id === 'earth' ? await get(fine ? 'hd/earth_aux.webp' : 'earth_aux.jpg', false) : null,
      ring = id === 'saturn' ? await get('saturn_ring.png') : null;
    const m = this.mats[c.look] ?? (this.mats[c.look] = this.material(`#define LOOK ${c.look}\n${SKIM}`));
    this.quad.material = m;
    await this.warmUp(r);
    return { map, aux, ring };
  }
  /** Shows a world. The sun direction and turn come from the solar system view, so the picture matches. */
  open(id: string, t: { map: THREE.Texture | null; aux: THREE.Texture | null; ring: THREE.Texture | null }) {
    const c = CLOSE[id],
      u = this.u;
    this.id = id;
    this.c = c;
    this.quad.material = this.mats[c.look]!;
    u.tMap.value = t.map;
    u.uMap.value = t.map ? 1 : 0;
    u.tAux.value = t.aux;
    u.tRing.value = t.ring;
    u.uRingOn.value = t.ring ? 1 : 0;
    u.tRel.value = this.relief;
    u.uR.value = c.km;
    u.uRel.value.set(...c.rough, c.top);
    u.uScale.value = c.scale;
    u.uTint.value.set(...c.tint);
    u.uGain.value = c.gain ?? 1;
    if (c.air) {
      u.uRay.value.set(...c.air.ray);
      u.uMie.value.set(...c.air.mieCol, c.air.mie);
      u.uG.value = c.air.g;
      u.uAirH.value = c.air.h;
    } else {
      u.uRay.value.set(0, 0, 0);
      u.uMie.value.set(0, 0, 0, 0);
      u.uAirH.value = 0;
    }
    u.uHost.value.set(0, 0, 0, 0);
    this.fresh = true;
    this.done = false;
    this.t = 0;
    this.pics.open(id);
    u.uMerc.value = this.pics.world ? (MAPS[this.pics.world].merc ? 2 : 1) : 0;
    if (c.look === 2) u.uMerc.value = 0;
  }
  /** Direction of the Sun, and the turn from this frame to the stars. */
  frame(sun: THREE.Vector3, toWorld: THREE.Quaternion, au: number) {
    this.spin = 0;
    this.u.uSun.value.copy(sun).normalize();
    this.u.uW.value.setFromMatrix4(M1.makeRotationFromQuaternion(toWorld));
    this.u.uSunK.value = clamp(1 / Math.sqrt(au), 0.16, 1.6);
  }
  /** The planet that a moon goes around, hanging in its sky. `at` in km from the middle of this world. */
  hostAt(map: THREE.Texture | null, at: THREE.Vector3, km: number, turn: THREE.Quaternion) {
    this.u.tHost.value = map;
    this.u.uHost.value.set(at.x, at.y, at.z, map ? km : 0);
    this.u.uHostM.value.setFromMatrix4(M1.makeRotationFromQuaternion(turn));
  }

  private static dir(lat: number, lon: number, out = new THREE.Vector3()) {
    const k = Math.cos(lat * RAD);
    return out.set(k * Math.cos(lon * RAD), Math.sin(lat * RAD), -k * Math.sin(lon * RAD));
  }
  /** East, up and south at a point, as the ground stage uses them. */
  private static basis(up: THREE.Vector3, m = new THREE.Matrix4()) {
    const e = V1.set(0, 1, 0).cross(up);
    if (e.lengthSq() < 1e-8) e.set(1, 0, 0);
    e.normalize();
    return m.makeBasis(e, up, V2.copy(e).cross(up));
  }

  /** From wherever the camera is, down to a height above a place, looking along a compass direction. */
  land(
    from: Pose,
    lat: number,
    lon: number,
    end: { h: number; yaw: number; pitch: number; fov: number },
    secs: number,
  ) {
    this.mode = 'land';
    this.a = { pos: from.pos.clone(), q: from.q.clone(), fov: from.fov };
    this.t = 0;
    this.done = false;
    this.secs = secs;
    this.dyaw = this.dpitch = 0;
    Skim.dir(lat, lon, this.site.up);
    Object.assign(this.site, end);
    this.pose(0);
  }
  /** Straight back up from a place, to look at the whole world. */
  rise(
    lat: number,
    lon: number,
    from: { h: number; yaw: number; pitch: number; fov: number },
    to: Pose,
    secs: number,
  ) {
    this.land(to, lat, lon, from, secs);
    this.mode = 'rise';
    this.free = null;
    this.t = 0;
    this.pose(1);
  }
  /** From the present view up to another one. */
  leave(to: Pose, secs: number) {
    const cam = this.camera,
      from: Pose = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov };
    this.mode = 'rise';
    this.free = { from, to: { pos: to.pos.clone(), q: to.q.clone(), fov: to.fov } };
    this.t = 0;
    this.done = false;
    this.secs = secs;
  }
  /** Lets the hours pass on the way down, so that the place is reached at a given local time. */
  dayAt(lon: number, hour: number) {
    const s = this.u.uSun.value as THREE.Vector3,
      now = 12 + (lon - Math.atan2(-s.z, s.x) / RAD) / 15;
    let d = (hour - now) % 24;
    if (d > 12) d -= 24;
    if (d < -12) d += 24;
    this.spin = -d * 15 * RAD;
    this.spun = 0;
  }
  private spin = 0;
  private spun = 0;
  private free: { from: Pose; to: Pose } | null = null;
  fly(lat: number, lon: number, h: number, yaw = 0) {
    this.mode = 'fly';
    Skim.dir(lat, lon, this.up);
    const m = Skim.basis(this.up);
    this.fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)).applyMatrix4(m).normalize();
    this.h = this.hGoal = h;
    this.pitch = this.lookP = this.horizon() * 0.8;
    this.cruise = 0.4;
    this.u.uEnd.value = 0;
    this.done = false;
  }
  /** Carries on by hand from the present view. */
  takeOver() {
    const cam = this.camera;
    this.up.copy(cam.position).normalize();
    this.h = cam.position.length() - this.c.km;
    this.hGoal = clamp(this.h, this.c.min, this.c.km * 0.5);
    this.fwd
      .set(0, 0, -1)
      .applyQuaternion(cam.quaternion)
      .addScaledVector(this.up, -V1.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(this.up))
      .normalize();
    this.lookP = this.pitch = Math.asin(
      clamp(V1.set(0, 0, -1).applyQuaternion(cam.quaternion).dot(this.up), -1, 1),
    );
    this.mode = 'fly';
  }
  /** Angle of the horizon below level. */
  horizon(h = this.h) {
    return -Math.acos(clamp(this.c.km / (this.c.km + Math.max(h, 0.001)), 0, 1));
  }
  get lat() {
    return Math.asin(clamp(this.camera.position.y / this.camera.position.length(), -1, 1)) / RAD;
  }
  get lon() {
    return Math.atan2(-this.camera.position.z, this.camera.position.x) / RAD;
  }
  /** Width of ground in view, for the scale ruler. */
  get scale() {
    return Math.log10(
      Math.max(1, 2 * Math.min(Math.sqrt(2 * this.c.km * this.h + this.h * this.h), this.c.km) * 1000),
    );
  }

  private pose(k: number) {
    if (this.free && this.mode === 'rise') {
      const { from: f, to: g } = this.free,
        R = this.c.km,
        x = 1 - k,
        e = x * x * (3 - 2 * x),
        cam = this.camera,
        h = Math.exp(lerp(Math.log(Math.max(f.pos.length() - R, 1)), Math.log(g.pos.length() - R), e));
      cam.position
        .copy(V5.copy(f.pos).normalize().lerp(V4.copy(g.pos).normalize(), e).normalize())
        .multiplyScalar(R + h);
      this.h = h;
      cam.quaternion.copy(f.q).slerp(g.q, smoothstep(x, 0.05, 0.9));
      cam.fov = lerp(f.fov, g.fov, e);
      cam.updateProjectionMatrix();
      return;
    }
    const s = this.site,
      R = this.c.km,
      cam = this.camera,
      a = this.a,
      h0 = Math.max(a.pos.length() - R, 1);
    // Height falls by a constant share each second, slower at both ends.
    const e = k * k * k * (k * (k * 6 - 15) + 10),
      kh = lerp(k, e, 0.72),
      h = Math.exp(lerp(Math.log(h0), Math.log(s.h), kh));
    const m = Skim.basis(s.up, M2),
      back = V3.set(Math.sin(s.yaw), 0, Math.cos(s.yaw)).applyMatrix4(m); // behind the place, along the way we look
    const off = ((h - s.h) * 0.55) / R,
      ang = Math.min(off, 0.5),
      goal = V4.copy(s.up).multiplyScalar(Math.cos(ang)).addScaledVector(back, Math.sin(ang)).normalize();
    const w = smoothstep(k, 0, 0.55),
      dir = V5.copy(a.pos).normalize().lerp(goal, w).normalize();
    {
      const L = this.hills;
      if (L.on) {
        const g = L.at(Math.asin(dir.y), Math.atan2(-dir.z, dir.x)),
          want = Math.max(0, g + Math.min(1.2, s.h * 0.6) - h);
        this.held += (want - this.held) * 0.12;
      }
    }
    const h2 = h + this.held;
    cam.position.copy(dir).multiplyScalar(R + h2);
    this.h = h2;
    // Look at the place at first, then level out.
    const mm = Skim.basis(dir, M3),
      level = Q1.setFromEuler(
        E1.set(lerp(-1.18, s.pitch, smoothstep(k, 0.35, 0.96)), s.yaw, 0, 'YXZ'),
      ).premultiply(Q2.setFromRotationMatrix(mm));
    cam.quaternion.copy(a.q).slerp(level, smoothstep(k, 0.02, 0.5));
    cam.quaternion.multiply(Q2.setFromEuler(E1.set(this.dpitch, this.dyaw, 0, 'YXZ')));
    cam.fov = lerp(a.fov, s.fov, smoothstep(k, 0, 0.6));
    cam.updateProjectionMatrix();
  }

  drag(dx: number, dy: number) {
    this.look(-dx * 0.003, -dy * 0.003);
  }
  look(y: number, p: number) {
    if (this.mode === 'fly') {
      this.fwd.applyAxisAngle(this.up, y);
      this.lookP = clamp(this.lookP + p, -1.5, 1.2);
    } else {
      this.dyaw = clamp(this.dyaw + y, -1.2, 1.2);
      this.dpitch = clamp(this.dpitch + p, -0.8, 0.8);
    }
  }
  wheel(d: number) {
    if (this.mode === 'fly')
      this.hGoal = clamp(this.hGoal * Math.exp(d * 0.0011), this.c.min, this.c.km * 0.6);
  }

  update(dt: number, time: number) {
    const cam = this.camera,
      u = this.u,
      R = this.c.km;
    if (this.mode === 'fly') {
      const k = this.keys,
        has = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0),
        f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - this.stick.y,
        side = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x,
        climb = has('KeyE', 'Space') - has('KeyQ', 'KeyC'),
        fast = has('ShiftLeft', 'ShiftRight') ? 3.2 : 1;
      if (climb) this.hGoal = clamp(this.hGoal * Math.exp(climb * dt * 1.1), this.c.min, R * 0.6);
      this.h = Math.exp(lerp(Math.log(this.h), Math.log(this.hGoal), 1 - Math.exp(-dt * 1.6)));
      this.cruise += ((f || 0.28) * fast - this.cruise) * (1 - Math.exp(-dt * 1.4));
      this.turnV += (-side * 0.55 - this.turnV) * (1 - Math.exp(-dt * 2.2));
      this.fwd.applyAxisAngle(this.up, this.turnV * dt);
      const v = this.cruise * (this.h * 0.42 + 0.4);
      this.speed = v;
      const a = (v * dt) / (R + this.h),
        axis = V1.crossVectors(this.up, this.fwd).normalize();
      this.up.applyAxisAngle(axis, a).normalize();
      this.fwd.applyAxisAngle(axis, a);
      this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
      this.pitch += (this.lookP - this.pitch) * (1 - Math.exp(-dt * 12));
      this.roll += (this.turnV * 0.42 - this.roll) * (1 - Math.exp(-dt * 3));
      cam.position.copy(this.up).multiplyScalar(R + this.h);
      M2.makeBasis(V1.crossVectors(this.fwd, this.up).normalize(), this.up, V2.copy(this.fwd).negate());
      cam.quaternion
        .setFromRotationMatrix(M2)
        .multiply(Q2.setFromEuler(E1.set(this.pitch, 0, this.roll, 'YXZ')));
      if (Math.abs(cam.fov - 62) > 0.05) {
        cam.fov += (62 - cam.fov) * (1 - Math.exp(-dt * 2));
        cam.updateProjectionMatrix();
      }
    } else {
      this.t = Math.min(1, this.t + dt / this.secs);
      this.pose(this.mode === 'land' ? this.t : 1 - this.t);
      if (this.t >= 1 && !this.done) {
        this.done = true;
        this.onDone();
      }
      if (this.spin && this.mode === 'land') {
        const a = this.spin * smoothstep(this.t, 0.04, 0.6);
        (u.uSun.value as THREE.Vector3).applyAxisAngle(Y, a - this.spun);
        this.spun = a;
        if (this.t > 0.6) this.spin = 0;
      }
      u.uEnd.value = (1 - smoothstep(this.h, this.site.h * 1.3, this.site.h * 14)) * (this.ending ? 1 : 0);
    }
    this.hills.update(dt);
    this.real(dt);
    this.fly2(dt, time);
    this.aim(dt, time);
    u.uPos.value.copy(cam.position);
    u.uH.value = this.h;
    u.uMarch.value = this.rich ? (this.fine ? 2 : 1) : 0;
    u.uPxA.value = (2 * u.uTan.value.y) / Math.max(1, this.rt.height);
  }
  /** Asks for true pictures of the ground that is in view. */
  private real(dt: number) {
    const p = this.pics;
    if (!this.u.uMerc.value || !p.world) return;
    const w = p.world as MapWorld,
      h = Math.max(this.h, 1),
      v = V1.set(0, 0, -1).applyQuaternion(this.camera.quaternion),
      g = V2.copy(this.camera.position)
        .addScaledVector(
          v,
          clamp(h / Math.max(0.35, -v.dot(V3.copy(this.camera.position).normalize())), 0, this.c.km * 0.5),
        )
        .normalize();
    if (this.mode === 'land') g.lerp(this.site.up, smoothstep(this.t, 0.3, 0.7)).normalize();
    p.aim(
      Math.asin(g.y),
      Math.atan2(-g.z, g.x),
      Math.log2((40030 * (this.c.km / 6371)) / (256 * h * 0.0016)) - (MAPS[w].merc ? 0 : 1),
    );
    p.update(dt);
  }
  /** The ship on its way to the air. */
  private fly2(dt: number, time: number) {
    this.near = this.overlay = null;
    const r = this.ride;
    if (!r || this.mode !== 'land' || !this.steer2) return;
    const m = Skim.basis(F1.copy(this.camera.position).normalize(), M2),
      q = QF.setFromRotationMatrix(m).invert(),
      sun = F2.copy(this.u.uSun.value as THREE.Vector3);
    const cam = CAM;
    cam.fov = this.camera.fov;
    cam.aspect = this.camera.aspect;
    cam.quaternion.copy(q).multiply(this.camera.quaternion);
    E1.setFromQuaternion(cam.quaternion, 'YXZ');
    cam.quaternion.setFromEuler(E1.set(E1.x, E1.y - this.site.yaw, E1.z, 'YXZ'));
    cam.updateMatrixWorld();
    sun.applyQuaternion(q).applyAxisAngle(Y, -this.site.yaw);
    const enter = smoothstep(this.t, 0.3, 0.62);
    if (enter <= 0 && !r.inside) return;
    const air = this.c.air;
    r.update(dt, time, {
      cam,
      sun,
      sunK: 4.6,
      sky: air ? C1.setRGB(...air.ray).multiplyScalar(14) : C1.setRGB(0.01, 0.01, 0.01),
      ground: C2.setRGB(...this.c.tint).multiplyScalar(0.5),
      heat: 0,
      burn: this.c.look === 0 && !air ? smoothstep(this.t, 0.72, 0.86) : 0,
      k: 0,
      enter,
      yaw: 0,
      view: null,
      exposure: this.exposure,
      scene: `s${this.id}`,
      height: this.h,
      speed: Math.min(28000, 7000 + this.h * 9),
      note: 'On the way down',
      near: `Above ${this.id === 'moon' ? 'the Moon' : this.id[0].toUpperCase() + this.id.slice(1)}`,
      bar: 0,
      space: true,
    });
    this.near = r.near;
    this.overlay = r.overlay;
  }
  /** Off for flights that end in flying by hand. */
  steer2 = true;
  /** The colour of the ground at the place we are about to reach, so that the two pictures meet. */
  private ending = false;
  meet(c: [number, number, number] | null) {
    this.ending = !!c;
    if (c) this.u.uEndC.value.set(...c);
    else this.u.uEnd.value = 0;
  }
}
const F1 = new THREE.Vector3(),
  F2 = new THREE.Vector3(),
  QF = new THREE.Quaternion(),
  CAM = new THREE.PerspectiveCamera(),
  C1 = new THREE.Color(),
  C2 = new THREE.Color(),
  Y = new THREE.Vector3(0, 1, 0),
  V1 = new THREE.Vector3(),
  V2 = new THREE.Vector3(),
  V3 = new THREE.Vector3(),
  V4 = new THREE.Vector3(),
  V5 = new THREE.Vector3(),
  M1 = new THREE.Matrix4(),
  M2 = new THREE.Matrix4(),
  M3 = new THREE.Matrix4(),
  Q1 = new THREE.Quaternion(),
  Q2 = new THREE.Quaternion(),
  E1 = new THREE.Euler();

/** A repeating sheet of ground shapes: craters, mountain ridges, rolling hills and fine grain. */
function bakeRelief(r: THREE.WebGLRenderer) {
  const S = 1024,
    rt = new THREE.WebGLRenderTarget(S, S, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      wrapS: THREE.RepeatWrapping,
      wrapT: THREE.RepeatWrapping,
    });
  const m = new THREE.ShaderMaterial({
    vertexShader: QUAD_VERT,
    depthTest: false,
    depthWrite: false,
    fragmentShader: `varying vec2 vUv;
    vec3 h(vec2 p,float n){ p=mod(p,n); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)+n*.0137); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
    float pn(vec2 p,float n){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); float s=0.; for(int k=0;k<4;k++){ vec2 o=vec2(k&1,k>>1); float a=h(i+o,n).x*6.2832; s+=dot(vec2(cos(a),sin(a)),f-o)*mix(1.-u.x,u.x,o.x)*mix(1.-u.y,u.y,o.y); } return s*1.5; }
    float fb(vec2 p,float n){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*pn(p*n,n); a*=.5; n*=2.; } return s; }
    float rid(vec2 p,float n){ float s=0.,a=.5,w=1.; for(int i=0;i<7;i++){ float r=1.-abs(pn(p*n,n))*1.25; r*=r*w; w=clamp(r*1.7,0.,1.); s+=a*r; a*=.52; n*=2.; } return s; }
    float cr(vec2 p,float n,float keep){ p*=n; vec2 i=floor(p); float s=0.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y); vec3 k=h(c,n); if(k.z>keep) continue; float r=.14+.34*k.z/keep*k.z/keep; vec2 v=c+.3+.4*k.xy-p; float d=length(v)/r; d*=1.+.05*sin(atan(v.y,v.x)*7.+k.x*40.); if(d<2.) s+=r*(d<1.?mix(-.55,.30,pow(d,2.6)):.30*exp(-(d-1.)*3.6)-.0)*(1.-smoothstep(1.4,2.,d)); if(r>.3&&d<.22) s+=r*.35*(1.-d/.22); } return s; }
    void main(){ vec2 u=vUv; float w=.012*pn(u*5.,5.); vec2 q=u+w; float c=cr(q,3.,.8)*1.+cr(q+.37,7.,.75)*.46+cr(q+.11,16.,.7)*.21+cr(q+.7,37.,.7)*.095+cr(q+.2,83.,.6)*.045;
      gl_FragColor=vec4(c,rid(u+.02*pn(u*7.,7.),4.),fb(u,5.),fb(u+.5,23.)); }`,
  });
  const q = new FullScreenQuad(m);
  r.setRenderTarget(rt);
  q.render(r);
  r.setRenderTarget(null);
  rt.texture.anisotropy = 4;
  m.dispose();
  return rt.texture;
}

const SKIM = /* glsl */ `
${PICS_GLSL}
${HEIGHTS_GLSL}
uniform float uMerc;
uniform sampler2D tMap,tAux,tRel,tHost,tRing; uniform vec3 uPos,uSun,uTint,uRay,uEndC; uniform vec4 uRel,uMie,uHost; uniform float uH,uR,uScale,uG,uAirH,uMap,uRingOn,uMarch,uPxA,uGain,uEnd,uSunK; uniform mat3 uW,uHostM;
vec2 uvOf(vec3 q){ return vec2(atan(-q.z,q.x)/6.2831853+.5,asin(clamp(q.y,-1.,1.))/PI+.5); }
vec4 tri(vec3 P,vec3 w,float L,float t){ float lod=max(0.,log2(max(t*uPxA*1024./L,1e-4))); vec4 s=vec4(0.); if(w.x>.03) s+=textureLod(tRel,P.zy/L,lod)*w.x; if(w.y>.03) s+=textureLod(tRel,P.xz/L+.31,lod)*w.y; if(w.z>.03) s+=textureLod(tRel,P.xy/L+.63,lod)*w.z; return s; }
vec3 wt(vec3 n){ vec3 w=pow(abs(n),vec3(9.)); return w/(w.x+w.y+w.z); }
float landAt(vec3 n,float t){
#if LOOK==1
  float lod=max(0.,log2(t*uPxA/uR*float(textureSize(tAux,0).x)/6.28)); float s=textureLod(tAux,uvOf(n),lod).g; return 1.-smoothstep(.12,.55,s);
#else
  return 1.;
#endif
}
/** Height of the ground in km. n points up from the middle; t is the distance from the eye, for the level of detail. */
float ground(vec3 P,vec3 n,vec3 w,float t,int fine){
  float s=0.,k=1.,L=uScale; float hill=1., known=0., H=0.;
  if(uHr.z>.02&&uMerc>.5){ float la=asin(clamp(n.y,-1.,1.)); H=relief(vec2(uvOf(n).x,uMerc>1.5?.5-log(tan(.7853982+la*.5))/6.2831853:.5-la/PI)); known=uHr.z; }
#if LOOK==1
  if(known>.98) return H; hill=landAt(n,max(t,400.)); if(hill<.01) return H*known; float far=tri(P,w,3100.,t).b; hill*=smoothstep(-.10,.42,far)*.95+.05;
#elif LOOK==0
  hill=.45+1.1*smoothstep(-.3,.4,tri(P,w,uScale*5.3,t).b);
#endif
  for(int i=0;i<3;i++){ if(i>fine) break; vec4 r=tri(P+float(i)*vec3(3.1,7.7,5.3)*L,w,L,t); s+=k*(r.r*uRel.x+(r.g*r.g*1.4)*uRel.y*hill+r.b*uRel.z); k*=.23; L*=.137; }
  return mix(s,H+s*.10,known);
}
float chap(float X,float h,float c){ float q=sqrt(X+h); if(c>=0.) return q/(q*c+1.)*exp(-h); float x0=sqrt(max(1.-c*c,0.))*(X+h), c0=sqrt(x0); return 2.*c0*exp(min(X-x0,20.))-q/(1.-c*q)*exp(-h); }
/** Light of the Sun left at a point, after its way through the air. */
vec3 sunAt(vec3 P){ float r=length(P), h=r-uR; vec3 n=P/r; float mu=dot(n,uSun); if(uAirH<=0.) return vec3(smoothstep(-.012,.012,mu+sqrt(max(2.*h/uR,0.)))); float X=uR/uAirH, o=min(chap(X,max(h,0.)/uAirH,mu)*uAirH*.62,1e4); return exp(-o*(uRay+uMie.w*.75)); }
float hg(float m,float g){ float k=1.+g*g-2.*g*m; return (1.-g*g)/(12.566*k*sqrt(k)); }
vec2 shell(float b,float hh,float r){ // near and far crossing of a sphere r km above the ground; hh is our own height
  float c=(hh-r)*(2.*uR+hh+r), D=b*b-c; if(D<0.) return vec2(1e9,-1e9); D=sqrt(D); if(b<0.) return vec2(c/(-b+D),-b+D); return vec2(-b-D,-c/(b+D)); }
#if LOOK==1
float cover(vec3 n,float t){ float lod=max(0.,log2(t*uPxA/uR*float(textureSize(tAux,0).x)/6.28)-.3); return textureLod(tAux,uvOf(n),lod).b; }
float puff(vec3 P,float h,float c,float t){ float x=(h-2.2)/9.; if(x<0.||x>1.) return 0.; vec4 a=N3(P/190.), b=N3(P/61.+.4); float base=c*1.05-.30+(a.r-.5)*.75+(b.r-.5)*.55*(1.-smoothstep(900.,2400.,t)); float tall=.16+.95*clamp(base,0.,1.); float d=base*1.5-pow(max(x-.05,0.)/tall,2.)*.9-smoothstep(.12,.0,x)*.4; if(t<500.){ vec4 e=N3(P/19.+.3); d+=(e.r*.6+e.b*.4-.5)*.80*(1.-smoothstep(200.,500.,t)); if(t<110.) d+=(N3(P/5.2+.7).b-.5)*.55*(1.-smoothstep(40.,110.,t)); } return clamp(d*2.2,0.,1.); }
#endif
vec3 stars(vec3 d){ return sky(uW*d); }
vec3 rings(vec3 o,vec3 d,float tmax,inout float a){ a=0.; if(uRingOn<.5||abs(d.y)<1e-5) return vec3(0.); float t=-o.y/d.y; if(t<0.||t>tmax) return vec3(0.); vec3 p=o+d*t; float r=length(p.xz)/uR; if(r<1.24||r>2.27) return vec3(0.); vec4 c=textureLod(tRing,vec2((r-1.24)/1.03,.5),0.); float b=dot(p,uSun), sh=b<0.?smoothstep(.985,1.02,length(p-uSun*b)/uR):1.; a=c.a*.95; float same=step(0.,uSun.y*o.y); return c.rgb*vec3(1.05,.98,.88)*(sh*mix(.35,1.3,same)+.012)*a; }
void main(){
  vec3 d=ray(); float R=uR, r0=R+uH; vec3 up=normalize(uPos); float mu=dot(up,d), b=r0*mu; float bs=dot(d,uSun);
  vec3 col=vec3(0.); float far=1e9; vec3 P=vec3(0.), n=up; bool hit=false; float j=ign();
  float top=max(uRel.w,uHr.y*uHr.z*1.02+.1);
  vec2 g=shell(b,uH,0.); vec2 q=top>0.&&uMarch>.5?shell(b,uH,top):g;
  if(q.y>0.&&q.x<1e8){
    float t=max(q.x,0.), lim=g.x>0.&&g.x<1e8?g.x:q.y; 
    if(uMarch<.5||t>uScale*26.){ if(g.x>0.&&g.x<1e8){ hit=true; far=g.x; } }
    else { // step along the ray until it is below the ground
      vec3 w=wt(normalize(uPos+d*mix(t,lim,.5))); float low=min(-uRel.x*.5-uRel.z*.8,uHr.x*uHr.z-.1); vec2 g2=shell(b,uH,low); lim=g2.x>0.&&g2.x<1e8?g2.x:q.y; float tp=t, dh=1.; bool in1=false; t+=uPxA*t*j*2.;
      for(int i=0;i<96;i++){ if(t>lim||i>=(uMarch>1.5?96:60)) break; vec3 p=uPos+d*t; float l=length(p), h=l-R; vec3 nn=p/l; dh=h-ground(p,nn,w,t,t<uScale*.6?2:1); if(dh<uPxA*t*.5){ in1=true; break; } tp=t; t+=max(dh*.72/(.35+max(-dot(nn,d),0.)*1.),uPxA*t*1.5); }
      if(in1){ float a=tp,c=t; for(int i=0;i<5;i++){ float m=.5*(a+c); vec3 p=uPos+d*m; float l=length(p); if(l-R-ground(p,p/l,w,m,2)>0.) a=m; else c=m; } hit=true; far=.5*(a+c); }
      else if(g2.x>0.&&g2.x<1e8){ hit=true; far=g2.x; }
    }
  }
  if(hit){
    P=uPos+d*far; n=normalize(P); vec3 w=wt(n); vec2 uv=uvOf(n); float px=uPxA*far;
    float lodM=log2(px/R*float(textureSize(tMap,0).x)/6.28); vec3 T=normalize(cross(vec3(0.,1.,0.),n)+vec3(1e-5,0.,0.)), B=cross(n,T); float e=max(px*1.2,.012);
    vec4 r1=tri(P,w,uScale*.137*.137*2.,far), r2=tri(P,w,uScale*.31,far), r3=tri(P,w,uScale*3.7,far);
    // The colours of the map run out close up. The edges between them are broken up by the shapes of the ground.
    vec2 wob=vec2(r2.b,r2.a)*.5*max(-lodM,0.)/vec2(textureSize(tMap,0)); vec3 alb=uMap>.5?textureLod(tMap,uv+wob,max(lodM,0.)).rgb:vec3(1.); alb*=uTint; float real=0.;
    if(uMerc>.5&&uMap>.5){ float la=asin(clamp(n.y,-1.,1.)); vec2 X=vec2(uv.x,uMerc>1.5?.5-log(tan(.7853982+la*.5))/6.2831853:.5-la/PI); float k=px/(6.2831853*R*max(cos(la),.05)), sl=max(dot(-d,n),.06); vec3 fw=normalize(d-n*dot(d,n)+1e-6); vec2 f2=vec2(dot(fw,T),-dot(fw,B)), k2=vec2(k,uMerc>1.5?k:px/(PI*R)); vec4 pc=pics(X,vec2(-f2.y,f2.x)*k2,f2*k2/sl,alb); real=pc.a; alb=pc.rgb; }
    float close=smoothstep(uScale*9.,uScale*.7,far)*(1.-.92*real); vec4 r0=tri(P,w,uScale*.0032,far);
    float h0=ground(P,n,w,far,2), hx=ground(P+T*e,n,w,far,2), hy=ground(P+B*e,n,w,far,2); vec2 sl=vec2(hx-h0,hy-h0)/e; float spec=0., sea=0.;
#if LOOK==0
    { vec2 pm=1.5/vec2(textureSize(tMap,0)); float cl=max(length(n.xz),.12); vec3 lum=vec3(.33); vec2 gm=uMap>.5?vec2(dot(texture2D(tMap,uv+vec2(pm.x,0.)).rgb-texture2D(tMap,uv-vec2(pm.x,0.)).rgb,lum)/(pm.x*12.566*cl),dot(texture2D(tMap,uv+vec2(0.,pm.y)).rgb-texture2D(tMap,uv-vec2(0.,pm.y)).rgb,lum)/(pm.y*6.283))*.014:vec2(0.); sl=sl*mix(.35,1.,close)+clamp(gm,-.4,.4)*(1.-close*.8); }
    alb*=1.+close*(r1.b*.55+r1.a*.6+r2.a*.55+r2.g*.35+r0.a*.5+r0.b*.4-.12); alb*=mix(1.,.80+.45*smoothstep(-.2,.5,h0/max(uRel.w,.1)),close);
#elif LOOK==1
    { float land=landAt(n,far); vec3 aux=textureLod(tAux,uv,max(lodM,0.)).rgb; sea=1.-land; float green=smoothstep(.0,.05,alb.g-alb.r*.92), sand=smoothstep(.03,.20,alb.r-alb.b), ice=smoothstep(.55,.8,min(alb.r,alb.b));
      vec3 a2=pow(alb,vec3(.92))*1.14; float mt=smoothstep(.8,3.6,h0); vec3 rockc=mix(vec3(.16,.13,.10),vec3(.30,.22,.15),sand);
      vec3 det=mix(a2*(1.+.7*r1.b+.7*r1.a+.35*r2.b+.45*r0.a+.35*r0.b),mix(vec3(.030,.052,.018),vec3(.075,.095,.032),clamp(.5+r1.b*1.5+r2.a,0.,1.)),green*.45); det=mix(det,rockc*(1.+r1.a),mt*.55*(1.-ice)); det=mix(det,vec3(.82,.86,.92),smoothstep(3.2,4.6,h0+r1.b*.8)*smoothstep(1.2,.2,length(sl))); alb=mix(a2,det,close*land);
      sl*=land*mix(mix(.45,.22,real),1.,close); alb=mix(alb,mix(a2,vec3(.010,.032,.060),.72),sea*.85*(1.-real*.7)); spec=sea; { float gl=dot(alb,vec3(.33)); alb+=(1.-sea)*(1.-ice)*smoothstep(.10,.015,gl)*vec3(.030,.052,.008)*(1.+r1.b+.8*r2.a*close); } }
#else
    { vec3 pp=vec3(P.x,P.y*2.6,P.z)/uScale*.5; vec4 fl=N3(pp*.7); if(uMap>.5) alb=textureLod(tMap,uv+vec2((fl.r-.5)*.012+(N3(pp*2.3+fl.g).r-.5)*.006,(fl.g-.5)*.006+(N3(pp*2.9+fl.r+.4).r-.5)*.004)*close,max(lodM,0.)).rgb*uTint; vec4 a=N3(pp*.9), f=N3(pp*vec3(3.1,4.2,3.1)+a.rgb*.3), h=N3(pp*vec3(11.,13.,11.)+f.rgb*.25); float m=(a.r-.5)*.5+(f.r-.5)*.5*close+(h.b-.5)*.35*close; alb*=1.+m*.85; alb=mix(alb,alb*mix(vec3(.72,.62,.55),vec3(1.12,1.1,1.05),smoothstep(-.35,.45,h0/uRel.z)),uMap*close*.8); if(uMap<.5) alb*=1.+(N3(vec3(n.x*1.1,n.y*4.2-abs(n.y)*2.,n.z*1.1)+f.rgb*.05*close).r-.5)*.35; sl*=mix(.4,1.4,close); }
#endif
    vec3 N=normalize(n-T*sl.x-B*sl.y); float ms=dot(N,uSun), m0=dot(n,uSun); vec3 L=sunAt(n*(R+max(h0,.01)));
    // Mountains throw shadows
    float sh=1.; if(uMarch>.5&&m0>-.02&&m0<.75&&far<uScale*5.&&LOOK!=2){ float st=max(px*2.,.05), a=st; for(int i=0;i<14;i++){ vec3 p=P+n*.01+uSun*a; float l=length(p); float dh=l-R-ground(p,p/l,w,far,1); sh=min(sh,.5+dh/(a*.05+.02)*.5); if(sh<=0.) break; a+=st*(1.+float(i)*.7); if(l-R>top) break; } sh=clamp(sh,0.,1.); }
#if LOOK==2
    float wrap=max((ms+.18)/1.18,0.); col=alb*L*wrap*1.35;
#else
    col=alb*L*max(ms,0.)*sh*1.75; if(uAirH<=0.) col*=mix(1.,1./(max(ms,0.)+max(dot(N,-d),0.)+.35),.55);
#endif
    vec3 amb=uAirH>0.?(uRay*uAirH*2.6+uMie.rgb*uMie.w*uAirH*.6)*smoothstep(-.16,.3,m0)*.45:vec3(.004); col+=alb*amb;
#if LOOK==1
    { float cs=0.; vec3 cp=normalize(P+uSun*(6./max(m0,.12))); cs=smoothstep(.15,.8,cover(cp,far)); col*=1.-.62*cs*smoothstep(0.,.2,m0);
      vec3 wv=normalize(n+T*(r1.b*.03+(N3(P/3.+uTime*.01).r-.5)*.05*exp(-far/90.))+B*(r1.a*.03)); vec3 rf=reflect(d,wv); float F=.02+.98*pow(max(1.-max(dot(wv,-d),0.),0.),5.); float gl=pow(max(dot(rf,uSun),0.),mix(900.,130.,smoothstep(20.,900.,far))); col=mix(col,(uRay*uAirH*3.)*L*smoothstep(-.05,.3,m0)*.5,F*sea*.8); col+=vec3(1.,.93,.82)*L*gl*sea*2.2*(1.-cs);
      float night=1.-smoothstep(-.16,.05,m0); if(night>0.){ float c=textureLod(tAux,uv,max(lodM,0.)).r; float dots=mix(1.,smoothstep(.50,.78,N3(P/9.).b)*2.6+smoothstep(.55,.8,N3(P/2.6).b)*1.8*exp(-far/200.),close); col+=vec3(1.,.70,.36)*pow(c,1.5)*night*1.45*dots; } }
#endif
    if(uRingOn>.5){ vec3 h=P+uSun*(-P.y/uSun.y); if(-P.y/uSun.y>0.){ float rr=length(h.xz)/R; col*=1.-.8*textureLod(tRing,vec2(clamp((rr-1.24)/1.03,0.,1.),.5),0.).a*step(1.24,rr)*step(rr,2.27); } }
    if(uEnd>0.) col=mix(col,uEndC*(1.+r1.b*.5+r2.b*.4)*L*max(ms,0.)*2.7,uEnd);
  } else {
    col=stars(d); float s=smoothstep(.0046*uSunK*1.02,.0046*uSunK*.9,acos(min(bs,1.))); col+=vec3(1.,.96,.88)*(s*40.+pow(max(bs,0.),1800.)*2.5*uSunK+pow(max(bs,0.),90.)*.10*uSunK);
    if(uHost.w>0.){ vec3 o=uPos-uHost.xyz; float bb=dot(o,d), cc=dot(o,o)-uHost.w*uHost.w, D=bb*bb-cc; if(D>0.&&bb<0.){ vec3 hn=normalize(o+d*(-bb-sqrt(D))); vec3 c=texture2D(tHost,uvOf(uHostM*hn)).rgb; float edge=smoothstep(0.,.0006*uHost.w*uHost.w,D); col=mix(col,c*smoothstep(-.06,.2,dot(hn,uSun))*max(dot(hn,uSun)+.1,0.)*1.3,edge); } }
  }
  // Air: light scattered towards us along the way, reddened near sunset.
  float A=1.; 
  { float ra; vec3 rc=rings(uPos,d,hit?far:1e9,ra); col=col*(1.-ra)+rc; }
#if LOOK==1
  // Clouds, as a layer with real thickness
  { vec2 o=shell(b,uH,11.2), i=shell(b,uH,2.2); float t0=uH>11.2?o.x:0., t1=min(o.y,hit?far:1e9); if(uH<=11.2&&uH>2.2) t0=0.; if(uH>11.2&&i.x>0.&&i.x<1e8) t1=min(t1,i.x); 
    if(t0<1e8&&t1>t0&&t1>0.){ t0=max(t0,0.); float len=min(t1-t0,900.); int cn=uMarch>.5?(uH<900.?34:9):6; float ds=len/float(cn), t=t0+ds*j, T1=1.; vec3 S=vec3(0.); 
      for(int k=0;k<34;k++){ if(k>=cn||T1<.03) break; vec3 p=uPos+d*t; float l=length(p), h=l-R; vec3 nn=p/l; float c=cover(nn,t); float w=c>.05?puff(p,h,c,t):0.; if(w>.005){ float a=1.-exp(-w*ds*.42); vec3 L=sunAt(p); float m0=dot(nn,uSun); float od=0.; if(uMarch>.5){ vec3 lp=p+uSun*2.6; float ll=length(lp); od=puff(lp,ll-R,cover(lp/ll,t),t)*2.6; lp=p+uSun*7.; ll=length(lp); od+=puff(lp,ll-R,cover(lp/ll,t),t)*4.; } else od=w*2.; float ph=.78+2.2*hg(bs,.6)*.8; S+=T1*a*(L*(exp(-od*.55)*.95+exp(-od*.10)*.16)*ph*smoothstep(-.08,.1,m0)*1.05+uRay*uAirH*1.3*smoothstep(-.12,.25,m0)*.55); T1*=1.-a; } t+=ds; }
      col=col*T1+S; } }
#endif
  if(uAirH>0.){ vec2 o=shell(b,uH,uAirH*9.); float t0=max(o.x,0.), t1=min(o.y,hit?far:1e9);
    if(o.x<1e8&&t1>t0){ int an=uMarch>.5?18:10; float len=t1-t0; vec3 S=vec3(0.), od=vec3(0.); vec3 be=uRay+uMie.w*.85; float pr=.0597*(1.+bs*bs), pm=hg(bs,uG)*.75+.02; float last=0.;
      for(int k=0;k<18;k++){ if(k>=an) break; float jj=.5+(j-.5)*.55, x=(float(k)+jj)/float(an); // more samples near the lowest point
        x=hit?1.-pow(1.-x,1.6):x; float t=t0+len*x, ds=len*(hit?1.6*pow(1.-(float(k)+jj)/float(an),.6):1.)/float(an); vec3 p=uPos+d*t; float h=length(p)-R; float rho=exp(-max(h,0.)/uAirH); od+=be*rho*ds; vec3 L=sunAt(p); S+=rho*ds*exp(-od+be*rho*ds*.5)*L*(uRay*(pr+.012)+uMie.rgb*uMie.w*pm); }
      vec3 TT=exp(-od); 
#if LOOK==1
      if(hit&&b>-1e8){ S*=.40; TT=pow(TT,vec3(.7)); col*=1.25; }
#endif
      col=col*TT+S*10.5*uGain; } 
#if LOOK==1
    { vec2 a1=shell(b,uH,92.), a2=shell(b,uH,99.); float lA=max(0.,min(a2.y,hit?far:1e9)-max(a2.x,0.))-max(0.,min(a1.y,hit?far:1e9)-max(a1.x,0.)); float nt=smoothstep(.05,-.2,dot(normalize(uPos+d*max(a2.x,0.)),uSun)); col+=vec3(.25,1.,.42)*max(lA,0.)*1.1e-5*nt; // airglow, seen edge-on at night
      if(uMarch>.5&&uH>60.){ vec2 z1=shell(b,uH,110.), z2=shell(b,uH,260.); float s0=max(z2.x,0.), s1=min(z2.y,hit?far:1e9); if(z2.x<1e8&&s1>s0){ for(int k=0;k<14;k++){ float t=s0+(s1-s0)*(float(k)+j)/14.; vec3 p=uPos+d*t; float l=length(p), h=l-R; if(h<105.) continue; vec3 nn=p/l; float ml=dot(nn,vec3(.157,.985,-.05)); float ring=exp(-pow((abs(ml)-.921)/.013,2.)); if(ring<.02) continue; vec3 qn=vec3(nn.xz*7.,uTime*.012); float cu=pow(1.-abs(N3(qn+N3(qn*2.).rgb*.2).r-.5)*2.,9.); float nn2=smoothstep(.12,-.12,dot(nn,uSun)); col+=mix(vec3(.10,1.,.36),vec3(.75,.12,.35),smoothstep(130.,230.,h))*ring*cu*nn2*exp(-(h-105.)/55.)*min(s1-s0,1500.)*3.2e-4; } } } }
#endif
  }
  gl_FragColor=vec4(max(col,0.),hit?far:0.);
}`;
