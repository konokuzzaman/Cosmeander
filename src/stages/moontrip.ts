import * as THREE from 'three';
import { pushes, type Play, type PlayUi } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';
import { cabin } from '../lib/cabin';
import type { Src } from '../lib/surround';
import { gentle } from '../lib/gentle';

const { clamp, lerp, smoothstep, degToRad } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Lengths are in thousands of kilometres. The Earth stands in the middle, and the Moon at its average distance.
const RE = 6.371,
  RM = 1.7374,
  MOON = V(0, 0, -384.4),
  SUN = V(0.985, 0.16, 0.06).normalize(),
  MU = 0.3986;
export type Leg = 'orbit' | 'burn' | 'coast' | 'moon' | 'wait' | 'leave' | 'back' | 'entry';
const SECS: Record<Leg, number> = {
    orbit: 34,
    burn: 15,
    coast: 82,
    moon: 70,
    wait: 1e9,
    leave: 20,
    back: 46,
    entry: 42,
  },
  NEXT: Partial<Record<Leg, Leg>> = {
    orbit: 'burn',
    burn: 'coast',
    coast: 'moon',
    leave: 'back',
    back: 'entry',
  };
const HEAD: Record<Leg, [string, string]> = {
  orbit: ['Day 1', 'Once around the Earth'],
  burn: ['Day 1', 'The push to the Moon'],
  coast: ['Three days of falling', 'Between two worlds'],
  moon: ['Day 4', 'Behind the Moon'],
  wait: ['Day 4', 'Around the Moon'],
  leave: ['Going home', 'Goodbye, Moon'],
  back: ['Three days of falling', 'The Earth grows'],
  entry: ['Coming home', 'Through the fire'],
};
/** What is said, and when: seconds into the leg, or a distance from the middle of the Earth. */
const SAID: Partial<Record<Leg, [number, string, number?][]>> = {
    orbit: [
      [
        1.5,
        'The engine is off, and everything floats. You are falling around the Earth at 28,000 kilometres an hour.',
        9,
      ],
      [15, 'The Sun comes up. Out here that happens every 90 minutes.', 8],
      [25.5, 'Next, the engine will burn for almost six minutes. After that there is no quick way back.', 8],
    ],
    burn: [
      [0.4, 'Ignition. From 7.8 to 10.9 kilometres a second.', 7],
      [11, 'Engine off. From here on you fall, all the way to the Moon.', 7],
    ],
    moon: [
      [1, 'The Moon pulls you around it. Its far side is always turned away from Earth.', 9],
      [20, 'Now the Moon hides the Earth. No radio, no voices. For 45 minutes nobody can reach you.', 9],
      [30, 'The engine must slow you down here. If it stays silent, you fly on past the Moon.', 8],
      [53, 'Look ahead, and take the camera.', 5],
      [59.5, 'Earthrise. Every person you know is there.', 12],
    ],
    leave: [[1, 'One more burn, behind the Moon, and you are on the way home.', 8]],
    back: [
      [
        2,
        'It weighs a hundred times less than the Earth, but it makes the tides, and it steadies the axis of our planet.',
        10,
      ],
      [
        18,
        'You fall faster and faster. In the last hours the Earth grows so quickly that you can see it.',
        9,
      ],
      [35, 'The cabin leaves the engine part behind. Only the heat shield is needed now.', 8],
    ],
    entry: [
      [
        1.5,
        'Forty thousand kilometres an hour. The air in front of you is pressed together until it glows, about half as hot as the surface of the Sun.',
        9,
      ],
      [
        13,
        'You sit with your back to the fire, and look at your own trail. Radio waves cannot get through it.',
        9,
      ],
      [26, 'You weigh six times as much as usual.', 6],
      [35, 'The worst is over. Now the parachutes must open.', 7],
    ],
  },
  PASS: [number, string, number][] = [
    [11, 'Look back. The whole Earth in one window.', 8],
    [
      42.2,
      'Weather and television satellites circle at this height. Nothing that people use every day is farther out.',
      9,
    ],
    [
      92,
      'If you put all the other planets side by side, they would just about fit between here and there: between the Earth and the Moon.',
      10,
    ],
    [
      205,
      'More than half the way. Your ship has slowed down to a tenth of its speed, because the Earth still pulls it back.',
      9,
    ],
    [318, 'A little farther on, the Moon pulls harder than the Earth. From there you fall towards it.', 9],
  ];
const Q = new THREE.Quaternion(),
  look = (from: THREE.Vector3, to: THREE.Vector3, up: THREE.Vector3) =>
    new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(from, to, up));
const LEAN = V(0, 0.1, -0.34);
const at = (a: number, r: number, y = 0) =>
  V(Math.cos(a) * r, y * r, Math.sin(a) * r)
    .normalize()
    .multiplyScalar(r);
const side = (p: number, r: number, y = 0) =>
  V(Math.sin(p) * r, y * r, Math.cos(p) * r)
    .normalize()
    .multiplyScalar(r);
/** The flight from the Earth to the Moon and back, seen from the pilot's seat. Days pass in minutes. */
export class MoonTrip extends QuadStage implements Play {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  overlay: Play['overlay'] = null;
  near = null;
  private glow = 0;
  leg: Leg = 'orbit';
  t = 0;
  power = 0;
  private pos = V();
  private q = new THREE.Quaternion();
  private head = { x: 0, y: 0 };
  private headT = { x: 0, y: 0 };
  private held = 0;
  private said = 0;
  private passed = 0;
  private ui: PlayUi | null = null;
  private made = false;
  private speed = 7.8;
  private bare = false;
  private things = new THREE.Group();
  private hung = false;
  private shot = false;
  private wasPos = V();
  private g = 0;
  /** The Moon is near and waits for a pilot. */ onMoon: () => void = () => {};
  /** Out of the fire, high above the sea. */ onSea: () => void = () => {};
  /** A leg begins. */ onLeg: (l: Leg) => void = () => {};
  moonReady = () => true;
  seaReady = () => true;
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.camera.fov = 67;
    this.bloom = 0.5;
    this.u.tSky.value = sky;
    Object.assign(this.u, {
      tE: { value: null },
      tX: { value: null },
      tM: { value: null },
      uE: { value: V() },
      uM: { value: V() },
      uSun: { value: SUN },
      uEr: { value: new THREE.Matrix3() },
      uPxA: { value: 0.001 },
      uHot: { value: new THREE.Vector4() },
      uBk: { value: V(0, 0, -1) },
      uStar: { value: 0.4 },
    });
    const M = (c: number, r = 0.5, m = 0, o = {}) =>
        new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...o }),
      put = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, y = 0) => {
        const o = new THREE.Mesh(g, m);
        o.position.y = y;
        to.add(o);
        return o;
      };
    const pen = new THREE.Group();
    put(new THREE.CylinderGeometry(0.0045, 0.0045, 0.11, 14), M(0x9aa0a8, 0.55, 0.4), pen);
    put(new THREE.ConeGeometry(0.0045, 0.016, 14).rotateX(Math.PI), M(0x30343a, 0.4, 0.5), pen, -0.063);
    put(new THREE.CylinderGeometry(0.0052, 0.0052, 0.03, 14), M(0xe07a30, 0.45), pen, 0.035);
    pen.userData = { at: V(-0.17, 0.13, -0.66), w: V(0.5, 0.23, 0.31) };
    const drop = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.014, 5),
      new THREE.MeshPhysicalMaterial({
        color: 0xcfe6f4,
        roughness: 0.02,
        metalness: 0,
        transparent: true,
        opacity: 0.42,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
      }),
    );
    drop.userData = { at: V(0.15, 0.17, -0.64), w: V(0.2, 0.3, 0.1), wob: 1 };
    const book = new THREE.Group();
    put(new THREE.BoxGeometry(0.085, 0.012, 0.12), M(0xe9e4d6, 0.9), book);
    put(new THREE.BoxGeometry(0.089, 0.0025, 0.124), M(0x2f4a63, 0.7), book, 0.0072);
    put(new THREE.BoxGeometry(0.089, 0.0025, 0.124), M(0x2f4a63, 0.7), book, -0.0072);
    book.userData = { at: V(0.36, 0.0, -0.7), w: V(0.12, 0.16, 0.09) };
    this.things.add(pen, drop, book);
    this.things.traverse((o) => {
      o.castShadow = true;
    });
  }
  protected get focus() {
    return Math.max(Math.min(this.pos.length() - RE, this.pos.distanceTo(MOON) - RM), 0.05);
  }
  async warm() {
    if (this.made) return;
    this.made = true;
    this.u.tN.value = noiseVolume(this.r);
    const L = new THREE.TextureLoader(),
      get = async (f: string, srgb: boolean) => {
        const t = await L.loadAsync(`./textures/${f}`);
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        await gentle.send(t);
        return t;
      };
    const [a, b, c] = await Promise.all([
      get('hd/earth.webp', true),
      get('hd/earth_aux.webp', false),
      get('hd/moon.webp', true),
    ]);
    this.u.tE.value = a;
    this.u.tX.value = b;
    this.u.tM.value = c;
    this.quad.material = this.material(FRAG);
    const s = new THREE.Scene(),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.quad.material as THREE.Material);
    q.frustumCulled = false;
    s.add(q);
    await this.r.compileAsync(s, this.camera).catch(() => {});
  }
  go(leg: Leg) {
    this.leg = leg;
    this.t = 0;
    this.said = 0;
    if (leg === 'orbit' || leg === 'leave') {
      this.passed = 0;
      this.fresh = true;
      this.headT.x = this.headT.y = this.head.x = this.head.y = 0;
      this.path();
      this.q.copy(this.aimAt());
      this.wasPos.copy(this.pos);
    }
    this.ui?.title(...HEAD[leg]);
    this.onLeg(leg);
  }
  drag(dx: number, dy: number) {
    this.headT.x = clamp(this.headT.x - dx * 0.0034, -1.7, 1.7);
    this.headT.y = clamp(this.headT.y - dy * 0.0034, -0.9, 0.9);
    this.held = 6;
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0006), 24, 67);
  }
  skip() {
    const n = NEXT[this.leg];
    if (n) this.go(n);
    else if (this.leg === 'moon') this.arrive();
    else if (this.leg === 'entry') this.t = Math.max(this.t, SECS.entry - 1.5);
  }
  private arrive() {
    if (this.moonReady()) this.onMoon();
    else if (this.leg !== 'wait') {
      this.leg = 'wait';
      this.said = 0;
    }
  }
  /** Where the ship is now. */
  private path() {
    const t = this.t,
      k = clamp(t / SECS[this.leg], 0, 1),
      D = degToRad,
      P = this.pos,
      far = V(...[0, 0, 0]);
    if (this.leg === 'orbit') P.copy(at(D(lerp(112, 40, k)), RE + 0.32, 0.12 * Math.sin(k * 3)));
    else if (this.leg === 'burn')
      P.copy(at(D(lerp(40, 8, k)), RE + 0.32 + 0.45 * k * k * k, 0.12 * Math.sin(3) * (1 - k)));
    else if (this.leg === 'coast') {
      const p1 = far.copy(MOON).add(side(D(-8), 60, 0.02)),
        a1 = Math.atan2(p1.z, p1.x),
        r1 = p1.length(),
        r0 = RE + 0.77,
        e = lerp(k, smoothstep(k, 0, 1), 0.35),
        r = Math.exp(lerp(Math.log(r0), Math.log(r1), e)),
        s = (1 - (r0 / r) ** 0.62) / (1 - (r0 / r1) ** 0.62);
      P.copy(at(lerp(D(8), a1, s), r, 0.004 * s));
    } else if (this.leg === 'moon' || this.leg === 'wait') {
      const w = this.leg === 'wait' ? 1 : k,
        e = 1 - (1 - clamp(w / 0.36, 0, 1)) ** 1.7,
        r = Math.exp(lerp(Math.log(60), Math.log(RM + 0.115), e)),
        a =
          w < 0.24
            ? lerp(-8, -30, (w / 0.24) ** 2)
            : w < 0.42
              ? lerp(-30, -150, (w - 0.24) / 0.18)
              : lerp(-150, -288, (w - 0.42) / 0.58);
      P.copy(side(D(a - (this.leg === 'wait' ? t * 2.4 : 0)), r, 0.05)).add(MOON);
    } else if (this.leg === 'leave') {
      const r = Math.exp(lerp(Math.log(RM + 0.13), Math.log(46), smoothstep(k, 0.1, 1) ** 1.25));
      P.copy(side(D(lerp(-262, -352, 1 - (1 - k) ** 2)), r, 0.06)).add(MOON);
    } else if (this.leg === 'back') {
      const p0 = far.copy(MOON).add(side(D(-352), 46, 0.06)),
        a0 = Math.atan2(p0.z, p0.x),
        r0 = p0.length(),
        r1 = RE + 0.62,
        e = k ** 1.12,
        r = Math.exp(lerp(Math.log(r0), Math.log(r1), e)),
        s = 1 - (1 - (r1 / r0) ** 0.7 - (1 - (r1 / r) ** 0.7)) / (1 - (r1 / r0) ** 0.7);
      P.copy(at(lerp(D(-28), a0, clamp(1 - s, 0, 1)), r, 0.004));
    } else {
      const h =
        k < 0.3
          ? lerp(0.62, 0.085, 1 - (1 - k / 0.3) ** 2)
          : k < 0.75
            ? 0.085 - 0.022 * Math.sin(((k - 0.3) / 0.45) * 3.1)
            : lerp(0.085, 0.034, smoothstep(k, 0.75, 1));
      P.copy(at(D(-28 + 34 * (1 - (1 - k) ** 1.6)), RE + h, 0.03));
    }
  }
  /** Which way the nose points. */
  private aimAt() {
    const P = this.pos,
      k = clamp(this.t / SECS[this.leg], 0, 1),
      up = P.clone().normalize(),
      a = 0.004,
      now = P.clone(),
      t0 = this.t;
    this.t += 0.05;
    this.path();
    const v = P.clone().sub(now).normalize();
    this.t = t0;
    P.copy(now);
    const Y = V(0, 1, 0);
    void a;
    if (this.leg === 'orbit' || this.leg === 'burn')
      return look(
        P,
        P.clone()
          .add(v)
          .addScaledVector(up, -0.4 + (this.leg === 'burn' ? 0.1 * k : 0)),
        up,
      );
    if (this.leg === 'coast') {
      const e = look(P, V(), Y),
        m = look(P, MOON, Y),
        s = look(P, P.clone().add(v).addScaledVector(up, 0.0), up);
      const r = P.length();
      return r < 60 ? s.slerp(e, smoothstep(r, 7.4, 10.5)) : e.slerp(m, smoothstep(r, 130, 235));
    }
    if (this.leg === 'moon' || this.leg === 'wait') {
      const c = P.clone().sub(MOON),
        n = c.clone().normalize(),
        d = c.length(),
        m = look(P, MOON, Y),
        f = look(P, P.clone().add(v).addScaledVector(n, -0.52), n),
        h = look(P, P.clone().add(v).addScaledVector(n, -0.33), n);
      const w = this.leg === 'wait' ? 1 : k,
        E = look(P, P.clone().addScaledVector(P.clone().normalize(), -1).addScaledVector(n, -0.07), n);
      return m.slerp(
        f.slerp(h.slerp(E, this.leg === 'wait' ? 0 : smoothstep(w, 0.78, 0.83)), smoothstep(w, 0.62, 0.76)),
        1 - smoothstep(d, 2.4, 5),
      );
    }
    if (this.leg === 'leave') {
      const n = P.clone().sub(MOON).normalize(),
        f = look(P, P.clone().add(v).addScaledVector(n, -0.15), n);
      return f.slerp(look(P, MOON, Y), smoothstep(k, 0.32, 0.72));
    }
    if (this.leg === 'back') return look(P, MOON, Y).slerp(look(P, V(), Y), smoothstep(k, 0.1, 0.34));
    return look(P, P.clone().addScaledVector(v, -1).addScaledVector(up, -0.16), up);
  }
  update(dt: number, time: number) {
    this.t += dt;
    const L = this.leg,
      S = SECS[L];
    if (this.t >= S) {
      if (NEXT[L]) {
        this.go(NEXT[L]!);
      } else if (L === 'moon') this.arrive();
      else if (L === 'entry') {
        if (this.seaReady()) this.onSea();
        this.t = Math.min(this.t, S + 0.5);
      }
    }
    if (this.leg === 'wait' && this.moonReady()) this.onMoon();
    this.path();
    const P = this.pos,
      goal = this.aimAt();
    this.q.slerp(goal, 1 - Math.exp(-dt * (this.leg === 'coast' || this.leg === 'back' ? 1.1 : 2.4)));
    const r = P.length(),
      k = clamp(this.t / SECS[this.leg], 0, 1),
      rm = P.distanceTo(MOON);
    const list = SAID[this.leg];
    if (list && this.said < list.length && this.t >= list[this.said][0]) {
      const [, w, s] = list[this.said++];
      this.ui?.note(w, s);
    }
    if (this.leg === 'coast' && this.passed < PASS.length && r > PASS[this.passed][0]) {
      const [, w, s] = PASS[this.passed++];
      this.ui?.note(w, s);
    }
    const near = this.leg === 'moon' || this.leg === 'wait' || (this.leg === 'leave' && rm < 20);
    const burn =
      this.leg === 'burn'
        ? smoothstep(this.t, 0.3, 1.3) * (1 - smoothstep(this.t, 10.6, 11.2))
        : this.leg === 'moon'
          ? smoothstep(this.t, 32, 33) * (1 - smoothstep(this.t, 42, 42.6))
          : this.leg === 'leave'
            ? smoothstep(this.t, 1.2, 2) * (1 - smoothstep(this.t, 7.5, 8))
            : 0;
    this.power = burn;
    this.speed =
      this.leg === 'orbit'
        ? 7.7
        : this.leg === 'burn'
          ? lerp(7.7, 10.8, smoothstep(this.t, 0.5, 11))
          : near
            ? this.leg === 'moon' && this.t < 33
              ? lerp(1.0, 2.5, 1 - smoothstep(rm, 2, 40))
              : this.leg === 'leave'
                ? lerp(1.6, 2.5, smoothstep(this.t, 1, 8))
                : lerp(2.5, 1.6, smoothstep(this.t, 33, 42))
            : this.leg === 'entry'
              ? 11.05 * (1 - smoothstep(k, 0.32, 1) * 0.985)
              : Math.sqrt(Math.max(0.8, 10.8 ** 2 - 2 * MU * 1000 * (1 / (RE + 0.5) - 1 / r)));
    // The fire of the return
    const hot = this.leg === 'entry' ? smoothstep(k, 0.14, 0.32) * (1 - smoothstep(k, 0.7, 0.88)) : 0;
    this.glow = hot * 0.55;
    this.g =
      this.leg === 'entry'
        ? 6.2 * smoothstep(k, 0.25, 0.5) * (1 - smoothstep(k, 0.72, 0.95) * 0.84)
        : burn * 0.9;
    const shake = burn * 0.35 + hot * 0.9;
    const e = 1 - Math.exp(-dt * 8),
      m = pushes(this);
    if (m.f || m.s) {
      this.headT.x = clamp(this.headT.x - m.s * dt * 1.2, -1.7, 1.7);
      this.headT.y = clamp(this.headT.y + m.f * dt, -0.9, 0.9);
      this.held = 5;
    }
    if ((this.held -= dt) < 0) {
      const f = Math.exp(-dt * 0.5);
      this.headT.x *= f;
      this.headT.y *= f;
    }
    this.head.x += (this.headT.x - this.head.x) * e;
    this.head.y += (this.headT.y - this.head.y) * e;
    const shot = this.leg === 'moon' && this.t > 57;
    {
      const c0 = this.camera,
        z = shot ? 18 : 0;
      if (shot !== this.shot) {
        this.shot = shot;
        c0.fov = shot ? 30 : 67;
        this.fresh = true;
      }
      if (z) c0.fov += (z - c0.fov) * (1 - Math.exp(-dt * 0.35));
    }
    const cam = this.camera;
    cam.quaternion
      .copy(this.q)
      .multiply(
        Q.setFromEuler(
          new THREE.Euler(
            this.head.y - 0.02 + Math.sin(time * 43) * shake * 0.0035,
            this.head.x + Math.sin(time * 37) * shake * 0.003,
            Math.sin(time * 0.23) * 0.012,
            'YXZ',
          ),
        ),
      );
    cam.position.copy(P);
    const u = this.u;
    (u.uE.value as THREE.Vector3).copy(P).negate();
    (u.uM.value as THREE.Vector3).copy(MOON).sub(P);
    const spin =
        0.1 +
        (this.leg === 'coast'
          ? k * 0.55
          : this.leg === 'back'
            ? 1.2 + k * 0.4
            : this.leg === 'entry'
              ? 2.6
              : this.leg === 'moon' || this.leg === 'leave'
                ? 0.65
                : 0),
      M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.18, spin, 0.24, 'XYZ')).invert();
    (u.uEr.value as THREE.Matrix3).setFromMatrix4(M);
    u.uPxA.value = (2 * Math.tan(degToRad(cam.fov) / 2)) / Math.max(400, innerHeight * this.resolution);
    u.uHot.value.set(hot, hot * (0.8 + 0.2 * Math.sin(time * 31)), 0, 0);
    (u.uBk.value as THREE.Vector3).set(0, 0.06, -1).normalize().applyQuaternion(this.q);
    // Bright things nearby hide the stars from your eyes
    const c = V(0, 0, -1).applyQuaternion(cam.quaternion),
      see = (p: THREE.Vector3, R: number) => {
        const d = p.length();
        return smoothstep(c.dot(p) / d, 0.45, 0.85) * clamp((R / d) * 3, 0, 1);
      };
    const lit = Math.max(
      see(u.uE.value, RE) * smoothstep(-SUN.dot(u.uE.value) / r, -0.5, 0.3),
      see(u.uM.value, RM) * smoothstep(-SUN.dot(u.uM.value) / rm, -0.4, 0.3),
    );
    u.uStar.value += ((this.shot ? 0.1 : lerp(1.2, 0.12, lit)) - u.uStar.value) * (1 - Math.exp(-dt * 0.8));
    const expo = this.shot ? 1.7 : this.leg === 'moon' && this.t > 22 && this.t < 40 ? 1.5 : 1;
    this.exposure += (expo - this.exposure) * (1 - Math.exp(-dt));
    this.aim(dt, time);
    if (this.wasPos.distanceTo(P) > this.focus * 0.2) this.fresh = true;
    this.wasPos.copy(P);
    this.cabinUp(dt, time, burn, shake, near ? (rm - RM) * 1000 : (r - RE) * 1000);
  }
  private cabinUp(dt: number, time: number, burn: number, shake: number, km: number) {
    const cab = cabin();
    if (this.bare || this.shot) {
      this.overlay = null;
      return;
    }
    const sun = SUN.clone().applyQuaternion(Q.copy(this.q).invert()),
      P = this.pos;
    let light = smoothstep(P.clone().normalize().dot(SUN), -0.32, -0.22);
    if (P.length() > RE * 2.5) light = 1;
    const c = P.clone().sub(MOON),
      dm = c.length();
    if (dm < 6) {
      const b = c.dot(SUN);
      light = b > 0 || Math.sqrt(Math.max(dm * dm - b * b, 0)) > RM ? 1 : 0;
    }
    const say =
      this.leg === 'burn'
        ? burn > 0.1
          ? 'Engine at full power'
          : 'Engine off'
        : this.leg === 'entry'
          ? this.t < 12
            ? 'Heat shield first'
            : this.t < 32
              ? 'No radio'
              : 'Parachutes ready'
          : burn > 0.1
            ? 'Engine is burning'
            : 'All systems good';
    const glow = this.glow;
    cab.update(
      dt,
      time,
      {
        sun: sun,
        power: 4.4 * light,
        ambient: 0.06 + 0.1 * light + glow * 1.2,
        exposure: this.exposure,
        steer: new THREE.Vector2(Math.sin(time * 0.7) * 0.05, Math.sin(time * 0.5) * 0.05),
        throttle: burn,
        shake: shake * 1.3,
        seat: LEAN,
        head: new THREE.Vector2(this.head.x, this.head.y),
        g: this.g,
        aspect: this.camera.aspect,
      },
      {
        mode: this.leg === 'entry' ? 'land' : 'space',
        speed: this.speed.toFixed(1),
        unit: 'km/s',
        alt: `${Number(km.toPrecision(3)).toLocaleString('en')} km`,
        altName: 'Height',
        throttle: burn,
        q: this.q,
        target:
          this.leg === 'orbit' || this.leg === 'burn' || this.leg === 'coast' || this.leg === 'moon'
            ? 'To the Moon'
            : 'Going home',
        near: dm < 60 ? 'Near the Moon' : P.length() < 40 ? 'Near the Earth' : 'Between worlds',
        blips: [],
        note: say,
        g: this.g,
      },
    );
    this.overlay = cab;
    const sc = cab.scene;
    if (this.things.parent !== sc) sc.add(this.things);
    this.hung = true;
    const still = this.g < 0.05 ? 1 : 0;
    this.things.visible = this.leg !== 'entry';
    this.things.children.forEach((o, i) => {
      const d = o.userData as { at: THREE.Vector3; w: THREE.Vector3; wob?: number; v?: number };
      d.v = (d.v ?? 0) + ((still ? 0 : 1) - (d.v ?? 0)) * (1 - Math.exp(-dt * 1.4));
      o.position.set(
        d.at.x + 0.07 * Math.sin(time * d.w.x * 0.6 + i),
        d.at.y + 0.05 * Math.sin(time * d.w.y + i * 2),
        d.at.z + 0.03 * Math.cos(time * d.w.z + i) + d.v * 0.3,
      );
      o.rotation.set(time * d.w.x * 0.8, time * d.w.y * 0.7, time * d.w.z * 0.9);
      if (d.wob)
        o.scale.set(
          1 + 0.1 * Math.sin(time * 2.3),
          1 - 0.1 * Math.sin(time * 2.3),
          1 + 0.06 * Math.sin(time * 1.7),
        );
    });
  }
  /** Takes the floating things out of the cabin, which others use too. */
  leave() {
    if (this.hung) {
      this.things.removeFromParent();
      this.hung = false;
    }
    this.power = 0;
  }
  sources(): Src[] {
    return [
      {
        key: 'fan',
        file: 'hum',
        p: this.pos.clone().add(V(0.6, 0.4, 0.8).applyQuaternion(this.q)),
        vol: 0.1,
        ref: 1,
      },
    ];
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    ui.title(...HEAD[this.leg]);
    ui.panel();
    ui.dock([
      {
        text: 'Without the cabin',
        icon: 'seat',
        run: () => {
          this.bare = !this.bare;
        },
        on: () => this.bare,
      },
      { text: 'Skip ahead', icon: 'speed', run: () => this.skip(), hide: () => this.leg === 'wait' },
    ]);
  }
  hud(ui: PlayUi) {
    const r = this.pos.length(),
      rm = this.pos.distanceTo(MOON),
      km = (v: number) =>
        `${(Math.round((v * 1000) / (v > 20 ? 1000 : v > 1 ? 100 : 1)) * (v > 20 ? 1000 : v > 1 ? 100 : 1)).toLocaleString('en')} km`,
      k = clamp(this.t / SECS[this.leg], 0, 1),
      hours = {
        orbit: 1 + k * 1.2,
        burn: 2.6 + k * 0.1,
        coast: 2.7 + k * 66,
        moon: 69 + k * 8,
        wait: 77,
        leave: 0,
        back: 0,
        entry: 0,
      }[this.leg];
    ui.data([
      ...(hours
        ? [
            [
              'Time since launch',
              hours < 24
                ? `${Math.floor(hours)} h ${String(Math.floor((hours % 1) * 60)).padStart(2, '0')} min`
                : `${Math.floor(hours / 24)} days ${Math.floor(hours % 24)} h`,
            ] as [string, string],
          ]
        : []),
      ['Earth', km(r - RE)],
      ['Moon', km(rm - RM)],
      [
        'Speed',
        `${Math.round((this.speed * 3600) / 100) * 100 > 999 ? (Math.round((this.speed * 3600) / 100) * 100).toLocaleString('en') : Math.round(this.speed * 3600)} km/h`,
      ],
      ...(this.leg === 'entry'
        ? [['You weigh', `${Math.max(1, this.g).toFixed(1)} × normal`] as [string, string]]
        : []),
    ]);
  }
}
const FRAG = /* glsl */ `
uniform sampler2D tE,tX,tM; uniform vec3 uE,uM,uSun,uBk; uniform mat3 uEr; uniform float uPxA,uStar; uniform vec4 uHot;
const float RE=6.371, RM=1.7374; const vec3 RAY=vec3(5.8,13.5,33.1);
float gz(vec3 p){ return N3(p/12.).r; }
float n3(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gz(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
vec2 uvOf(vec3 q){ return vec2(atan(-q.z,q.x)/6.2831853+.5,asin(clamp(q.y,-1.,1.))/PI+.5); }
/** Where a ray meets a ball around c: near and far. Written so that small numbers stay exact far away. */
vec2 ball(vec3 c,vec3 d,float R){ float b=dot(c,d); vec3 l=c-d*b; float h=R*R-dot(l,l); if(h<0.) return vec2(1e9,-1e9); h=sqrt(h); return vec2(b-h,b+h); }
float lodOf(float t,float cs,float R,sampler2D s){ return log2(max(t*uPxA/max(sqrt(cs),.12)/R*float(textureSize(s,0).x)/6.2832,1.))-.4; }
/** Sunlight that is left after its way through the air. */
vec3 sunAt(vec3 p){ float r=length(p), mu=dot(p,uSun)/r, h=r-RE; float od; if(mu>=0.) od=exp(-h/.0082)*.0082/(mu+.028+.11*exp(-mu*12.)); else { float rm=r*sqrt(max(1.-mu*mu,0.)), hm=rm-RE; if(hm<-.012) return vec3(0.); od=2.*exp(-hm/.0082)*.0082*13.5; od*=1.; } return exp(-od*(RAY*.95+1.6))*smoothstep(-.012,.004,mu<0.?r*sqrt(max(1.-mu*mu,0.))-RE:1.); }
/** Craters of all sizes, for the ground that the map cannot show. */
float pits(vec3 p){ vec3 i=floor(p), f=p-i; float h=0.; for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) for(int z=-1;z<=1;z++){ vec3 g=vec3(x,y,z), k=h3(i+g); float r=.12+.30*k.x*k.x, d=length(g+.2+.6*k.yzx-f)/r; if(d<1.7) h+=r*((d<1.?(d*d-1.)*.75:0.)+.24*exp(-pow((d-1.)*3.2,2.))); } return h; }
vec3 moon(vec3 d,float t,vec3 P){ vec3 n=normalize(P); float cs=max(dot(n,-d),.02); vec2 uv=uvOf(vec3(n.z,n.y,-n.x)); vec3 c=textureLod(tM,uv,max(lodOf(t,cs,RM,tM),0.)).rgb; c=pow(c,vec3(1.35)); float px=t*uPxA/sqrt(cs); vec3 N=n; float al=dot(c,vec3(.3,.6,.1));
  { float e=max(px*1.5,.0009); vec3 a=normalize(cross(n,vec3(0.,1.,.01))), b=cross(n,a); float h0=0.,ha=0.,hb=0.; float F=15., A=1.; for(int k=0;k<5;k++){ float w=1.-smoothstep(.10,.55,px*F*2.2); if(w>0.){ vec3 q=P*F+float(k)*7.1; float en=e*F; float s=A/F*w; h0+=pits(q)*s; ha+=pits(q+a*en)*s; hb+=pits(q+b*en)*s; } F*=2.7; A*=.92; } float K=.75; N=normalize(n-K*((ha-h0)*a+(hb-h0)*b)/e); float ga=0.; vec3 q=P*3.1; ga=n3(P*26.,4)*(1.-smoothstep(.01,.05,px)); c*=1.+.30*ga; }
  { float lod=max(lodOf(t,cs,RM,tM),0.); float du=1.5*exp2(lod)/float(textureSize(tM,0).x); vec3 a=normalize(vec3(n.z,0.,-n.x)+1e-4), b=cross(n,a); float l1=textureLod(tM,uv+vec2(du,0.),lod).g-textureLod(tM,uv-vec2(du,0.),lod).g, l2=textureLod(tM,uv+vec2(0.,du*2.),lod).g-textureLod(tM,uv-vec2(0.,du*2.),lod).g; N=normalize(N+(a*l1*.5-vec3(0.,1.,0.)*l2*.5)*.9); }
  float nl=dot(N,uSun), g0=dot(n,uSun), lit=max(nl,0.)*smoothstep(-.03,.06,g0); float ph=dot(d,-uSun)*-1.; float sur=1.+.35*pow(max(dot(-d,uSun),0.),8.); vec3 e=normalize(uE-uM); float es=max(dot(n,e),0.)*.010; return c*vec3(1.02,1.,.96)*(lit*1.25*sur+es*vec3(1.4,1.7,2.4)+.0006); }
vec3 earth(vec3 d,float t,vec3 P){ vec3 n=normalize(P), q=uEr*n; float cs=max(dot(n,-d),.02); vec2 uv=uvOf(q); float lod=max(lodOf(t,cs,RE,tE),0.), lx=max(lodOf(t,cs,RE,tX),0.); vec3 c=textureLod(tE,uv,lod).rgb; vec3 x=textureLod(tX,uv,lx).rgb; float px=t*uPxA; float fine=1.-smoothstep(.002,.03,px); vec3 sl=sunAt(P*(1.+.0006)); float nl=dot(n,uSun);
  c*=1.+fine*.55*n3(q*RE*38.,4); float sea=smoothstep(.25,.6,x.g); vec3 o=pow(c,vec3(1.12))*sl*max(nl,0.)*1.75; vec3 h=normalize(uSun-d); float gl=pow(max(dot(n,h),0.),110.); gl=pow(max(dot(n,h),0.),240.)*.8*(1.+fine*2.*n3(q*RE*20.,3))+pow(max(dot(n,h),0.),24.)*.07; o+=sea*sl*gl*vec3(1.,.95,.86)*smoothstep(-.05,.1,nl);
  float nt=1.-smoothstep(-.16,.02,nl); o+=vec3(1.,.66,.32)*pow(x.r,1.5)*nt*1.1*(1.-x.b*.7);
  // Clouds, with finer edges near by, and their shadows
  float cl=x.b; if(fine>0.){ vec3 w=q*RE; float a=n3(w*9.,5), b=n3(w*44.+a*2.,5); cl=clamp(cl+fine*((a*.55+b*.75)*(.42+cl*.8))+fine*.05,0.,1.); cl=mix(cl,smoothstep(.18,.72,cl),fine*.8); } float cs2=textureLod(tX,uvOf(uEr*normalize(P+uSun*.022)),lx+.5).b; o*=1.-.45*cs2*smoothstep(0.,.3,nl); float bmp=1.; if(fine>0.){ vec3 w=uEr*normalize(P+uSun*.0035)*RE; bmp=1.-fine*1.6*(n3(w*9.,4)-n3(q*RE*9.,4)); } vec3 cc=sl*(.05+max(nl,0.)*1.10)*clamp(bmp,.35,1.5)*smoothstep(-.10,.02,nl); o=mix(o,cc,cl*.96); return o; }
void main(){ vec3 d=ray(); float j=ign(); vec3 col=vec3(0.); float dep=0.; float mu=dot(d,uSun);
  vec2 e=ball(uE,d,RE), a=ball(uE,d,RE+.10), m=ball(uM,d,RM); bool he=e.x>0.&&e.x<1e8, hm=m.x>0.&&m.x<1e8; if(he&&hm){ if(e.x<m.x) hm=false; else he=false; }
  if(!he&&!hm){ col=sky(d)*uStar; col+=vec3(1.,.97,.92)*(smoothstep(.999988,.9999895,mu)*60.+pow(max(mu,0.),1800.)*1.6+pow(max(mu,0.),140.)*.10+pow(max(mu,0.),14.)*.012); }
  float px=uPxA; if(hm){ col=moon(d,m.x,d*m.x-uM); dep=m.x; } if(he){ col=earth(d,e.x,d*e.x-uE); dep=e.x; }
  if(uE.x*uE.x>=0.&&a.y>0.&&a.x<1e8&&!(hm&&m.x<a.x)){ float t0=max(a.x,0.), t1=he?e.x:a.y; float tc=dot(uE,d); if(length(uE)<60.||true){ const int N=14; vec3 S=vec3(0.); float od=0.; float mid=clamp(tc,t0,t1), A=mid-t0, B=t1-mid; float tp=t0; float ph=.0596*(1.+mu*mu), pm=.0796*(1.-.58)/pow(1.+.58-1.52*mu,1.5); for(int i=0;i<N;i++){ float x=(float(i)+1.)/float(N)*2.-1.; float s=sign(x)*pow(abs(x),1.8); float t2=mid+(s<0.?A:B)*s; if(he) t2=mix(t0,t1,1.-pow(1.-(float(i)+1.)/float(N),1.9)); float tm=mix(tp,t2,.5+(j-.5)*.8); float dt=t2-tp; tp=t2; vec3 p=d*tm-uE; float h=max(length(p)-RE,0.); float r=exp(-h/.0082), rm=exp(-h/.0018); od+=(r+rm*.12)*dt; vec3 T=exp(-od*(RAY*.95+1.2)); vec3 sl=sunAt(p); S+=T*sl*dt*(RAY*r*ph+4.2*rm*pm); } vec3 Tt=exp(-od*(RAY*.95+1.2)); col=col*Tt+S*8.5; if(!he){ float hl=length(cross(uE,d))-RE; col+=vec3(.05,.24,.09)*exp(-pow((hl-.095)/.006,2.))*.16*(1.-smoothstep(-.1,.3,dot(normalize(-uE),uSun))); } } }
  if(uHot.x>.002){ // the glowing trail that is left behind
    vec3 bk=uBk; float c=dot(d,bk); vec3 s=d-bk*c; float r=length(s)/max(c,.05); vec3 ax=normalize(cross(bk,vec3(.1,1.,.2))), ay=cross(bk,ax); float an=atan(dot(s,ay),dot(s,ax)); float z=1./max(r,.02); vec3 k=vec3(cos(an)*1.7,sin(an)*1.7,z*.42+uTime*2.6); float n=n3(k*1.4,4), n2=n3(vec3(k.xy*3.4,z*.9+uTime*5.2),4); float tube=smoothstep(1.5,.10,r+n*.5)*step(0.,c); n2*=smoothstep(.02,.34,r); n*=smoothstep(.0,.2,r); float core=exp(-r*r*7.); float wall=smoothstep(.22,1.05,r+n*.55); vec3 f=mix(vec3(1.,.30,.10),vec3(1.,.62,.34),smoothstep(-.2,.4,n2)); f=mix(f,vec3(1.,.52,.70),smoothstep(.0,.35,n)*.5); vec3 g=f*(wall*(.55+1.5*max(n2+.18,0.))+core*(.9+.8*n2)*1.5+tube*max(n2,0.)*1.1)*1.35; g+=vec3(1.,.82,.62)*pow(max(n2+.06,0.),3.)*9.*smoothstep(.05,.5,r); col=mix(col,col*.35,uHot.x)+g*uHot.y; }
  gl_FragColor=vec4(max(col,0.),dep); }`;
