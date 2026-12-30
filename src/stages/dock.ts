import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { h } from '../lib/playui';
import type { Spacewalk } from './spacewalk';

const { clamp, radToDeg: deg } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The front docking port of the station model, and the way a ship flies into it. */
const PORT = V(-17.75, 1.38, 0.0),
  FACE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -Math.PI / 2, 0));
/** Turns per second of the station around the Earth, in radians. */
const N = 0.001134;
/** What a soft docking allows, from the international docking standard. */
export const LIMIT = { speed: 0.1, side: 0.11, angle: 4 };

/** Flying a capsule into the space station by hand. The port sees x to the right, y up and z towards the ship. */
export class Dock implements Play {
  camera = new THREE.PerspectiveCamera(58, 1, 0.05, 1500);
  bloom = 0.35;
  overlay = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  /** Ship to port: x right, y up, z how far to go. */
  p = V();
  v = V();
  q = new THREE.Quaternion();
  w = V();
  state: 'fly' | 'done' | 'hit' | 'lost' = 'fly';
  fine = true;
  auto = false;
  outside = false;
  fuel = 100;
  clock = 0;
  fast = false;
  private look = { x: 0.6, y: 0.25, d: 24 };
  private used = 0;
  private ship: THREE.Group;
  private ring: THREE.Group;
  private jets: THREE.Mesh[] = [];
  private puff = V();
  private spin = V();
  private ui: PlayUi | null = null;
  private held = new Set<string>();
  private hud2: Record<string, SVGElement | HTMLElement> = {};
  private tick = 0;
  private last = V();
  private shake = 0;
  constructor(
    private eva: Spacewalk,
    private inside: () => void,
  ) {
    this.ship = capsule(this.jets);
    this.ring = target();
    this.start(0);
  }
  get scene() {
    return this.eva.scene;
  }
  get exposure() {
    return this.eva.exposure;
  }
  /** Puts the ship in front of the station, a little off course. */
  start(level: 0 | 1 | 2) {
    const r = () => Math.random() * 2 - 1,
      k = [0.5, 1, 1.7][level],
      s = (n: number) => (Math.sign(r()) || 1) * n;
    this.level = level;
    this.p.set(s(3 + Math.random() * 3) * k, s(2 + Math.random() * 3) * k, 42 + 22 * level);
    this.v.set(0, 0, 0);
    this.w.set(0, 0, 0);
    const e = 0.1 * k;
    this.q.setFromEuler(new THREE.Euler(r() * e, s(e * 0.8), s(e * 1.3), 'YXZ'));
    if (level === 2) {
      this.w.set(r(), r(), r()).multiplyScalar(0.006);
      this.v.set(r() * 0.03, r() * 0.03, 0);
    }
    this.state = 'fly';
    this.fuel = 100;
    this.used = 0;
    this.clock = 0;
    this.auto = false;
    this.fine = true;
    this.ui?.end(null);
    this.last.copy(this.p);
    if (this.ui)
      this.ui.note(
        'Turn until the cross sits in the middle, then drift in slowly. Nothing slows you down but your own jets.',
        12,
      );
  }
  level: 0 | 1 | 2 = 0;
  open() {
    return this.eva.open(true).then(() => {
      if (this.eva.indoor) this.eva.goInside(false);
    });
  }
  drag(dx: number, dy: number) {
    this.look.x -= dx * 0.006;
    this.look.y = clamp(this.look.y + dy * 0.005, -1.2, 1.3);
  }
  wheel(d: number) {
    if (this.outside) this.look.d = clamp(this.look.d * Math.exp(d * 0.001), 8, 60);
    else {
      this.camera.fov = clamp(this.camera.fov + d * 0.02, 18, 70);
      this.camera.updateProjectionMatrix();
    }
  }
  /** Turns off course in degrees: roll, pitch and yaw. */
  get off() {
    E.setFromQuaternion(this.q, 'YXZ');
    return { roll: deg(E.z), pitch: deg(E.x), yaw: deg(E.y) };
  }
  update(dt: number, time: number) {
    const live = this.state === 'fly';
    if (live) {
      let left = Math.min(dt, 0.1) * (this.fast ? 4 : 1);
      this.clock += left;
      while (left > 1e-5) {
        const s = Math.min(left, 0.05);
        this.step(s);
        left -= s;
        if (this.state !== 'fly') break;
      }
    }
    const cam = this.camera,
      pos = A.set(PORT.x - this.p.z, PORT.y + this.p.y, PORT.z + this.p.x),
      q = Q.copy(FACE).multiply(this.q);
    this.ship.position.copy(pos);
    this.ship.quaternion.copy(q);
    this.shake *= Math.exp(-dt * 2.5);
    if (this.outside) {
      const l = this.look;
      cam.position
        .copy(pos)
        .add(
          B.set(
            Math.sin(l.x - 1.5) * Math.cos(l.y),
            Math.sin(l.y),
            Math.cos(l.x - 1.5) * Math.cos(l.y),
          ).multiplyScalar(l.d),
        );
      cam.lookAt(B.copy(pos).lerp(PORT, 0.14));
    } else {
      cam.position.copy(pos);
      cam.quaternion.copy(q);
      if (this.shake > 0.002) {
        cam.position.x += Math.sin(time * 61) * this.shake * 0.05;
        cam.position.y += Math.sin(time * 53) * this.shake * 0.05;
      }
    }
    this.eva.world(dt, time, cam);
    if (this.ship.parent !== this.scene) this.scene.add(this.ship, this.ring);
    this.ship.visible = this.outside;
    this.ring.visible = true;
    const show = (m: THREE.Mesh, k: number) => {
      const u = m.material as THREE.MeshBasicMaterial;
      u.opacity += (clamp(k, 0, 1) * 0.55 - u.opacity) * (1 - Math.exp(-dt * 14));
      m.visible = u.opacity > 0.01;
    };
    const P = this.puff,
      D = [-P.z, P.z, -P.x, P.x, -P.y, P.y];
    this.jets.forEach((m, i) => show(m, D[i % 6] + 0.5 * Math.abs([P.y, P.x, this.spin.z][i % 3] * 0)));
    this.puff.multiplyScalar(Math.exp(-dt * 9));
    this.spin.multiplyScalar(Math.exp(-dt * 9));
  }
  /** Leaves the shared scene tidy. */
  hide() {
    this.ship.visible = this.ring.visible = false;
  }
  private want() {
    const k = (...c: string[]) => (c.some((x) => this.keys.has(x) || this.held.has(x)) ? 1 : 0);
    return {
      t: C.set(
        k('KeyD') - k('KeyA') + this.stick.x,
        k('KeyR') - k('KeyF') - this.stick.y,
        k('KeyS') - k('KeyW'),
      ),
      r: D.set(k('ArrowUp') - k('ArrowDown'), k('ArrowLeft') - k('ArrowRight'), k('KeyQ') - k('KeyE')),
    };
  }
  private step(dt: number) {
    let { t, r } = this.want();
    const own = t.lengthSq() + r.lengthSq() > 0.01;
    if (own && this.auto) this.auto = false;
    if (this.auto) ({ t, r } = this.pilot());
    // Pushes work along the ship's own axes. The jets are weak: a second of push changes the speed by a few centimetres a second.
    const a = this.fine ? 0.04 : 0.14,
      al = this.fine ? 0.012 : 0.04;
    if (this.fuel > 0) {
      const m = t.length(),
        n = r.length();
      if (m > 1e-3) {
        this.puff.copy(t);
        this.v.add(
          B.copy(t)
            .multiplyScalar(this.auto ? dt : a * dt)
            .applyQuaternion(this.q),
        );
      }
      if (n > 1e-3) {
        this.spin.copy(r);
        this.w.addScaledVector(r, this.auto ? dt : al * dt);
      }
      const cost = this.auto ? (m + n * 2) * dt * 6 : (m * a + n * al * 2) * dt * 6;
      this.fuel = Math.max(0, this.fuel - cost);
      this.used += cost;
    }
    // Both ships fall around the Earth, on slightly different paths, so nothing stays still for ever.
    const { p, v } = this;
    v.z += 2 * N * v.y * dt;
    v.y += (3 * N * N * p.y - 2 * N * v.z) * dt;
    v.x -= N * N * p.x * dt;
    p.x += v.x * dt;
    p.y += v.y * dt;
    p.z += v.z * dt;
    const wn = this.w.length();
    if (wn > 1e-7) this.q.multiply(Q.setFromAxisAngle(B.copy(this.w).divideScalar(wn), wn * dt)).normalize();
    this.meet();
  }
  /** The flight computer: turns first, lines up, then comes in. It works like a spring with a brake. */
  private pilot() {
    const o = E.setFromQuaternion(this.q, 'YXZ'),
      far = Math.hypot(this.p.x, this.p.y),
      sure = far < 0.05 + this.p.z * 0.03 && Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < 0.06,
      go = sure ? (this.p.z > 14 ? 0.35 : this.p.z > 4 ? 0.14 : 0.07) : this.p.z < 8 ? 0 : 0.02;
    B.set(-this.p.x * 0.09 - this.v.x, -this.p.y * 0.09 - this.v.y, -(go + this.v.z)).clampLength(0, 0.1);
    const t = C.copy(B).applyQuaternion(Q.copy(this.q).invert()).multiplyScalar(0.9),
      r = D.set(
        clamp(-o.x * 0.12, -0.02, 0.02) - this.w.x,
        clamp(-o.y * 0.12, -0.02, 0.02) - this.w.y,
        clamp(-o.z * 0.12, -0.02, 0.02) - this.w.z,
      ).multiplyScalar(0.9);
    return { t, r };
  }
  private meet() {
    const { p, v } = this,
      o = this.off,
      side = Math.hypot(p.x, p.y),
      ang = Math.max(Math.abs(o.roll), Math.abs(o.pitch), Math.abs(o.yaw)),
      speed = -v.z;
    if (p.z <= 0.02 && side < 1.1) {
      const bad: string[] = [];
      if (speed > LIMIT.speed * 1.5)
        bad.push(`you were too fast: ${speed.toFixed(2)} m/s, and 0.10 is the limit`);
      if (side > LIMIT.side)
        bad.push(`you were ${Math.round(side * 100)} cm beside the centre, and 11 cm is the limit`);
      if (ang > LIMIT.angle) bad.push(`you were turned by ${ang.toFixed(1)}°, and 4° is the limit`);
      this.shake = clamp(speed * 5, 0.15, 1.5);
      if (bad.length)
        return this.stop(
          speed > 0.5 ? 'hit' : 'lost',
          speed > 0.5 ? 'You crashed into the port' : 'The latches did not catch',
          `Because ${bad.join(', and ')}.`,
        );
      p.set(0, 0, 0);
      v.set(0, 0, 0);
      this.w.set(0, 0, 0);
      this.q.identity();
      const m = Math.floor(this.clock / 60),
        s = Math.round(this.clock % 60),
        soft = side < 0.05 && speed < 0.08 && ang < 1.5;
      this.ui?.api.sound('win');
      this.ui?.api.seen(this.auto ? 'done:dockwatch' : 'done:docked');
      this.state = 'done';
      this.ui?.end(
        'Contact and capture',
        `${this.auto ? 'The computer flew it.' : soft ? 'A perfect docking.' : 'You are docked.'} You touched at ${speed.toFixed(2)} m/s, ${Math.max(1, Math.round(side * 100))} cm from the centre, after ${m} min ${s} s.\nTwelve hooks now pull both ships together. The crew waits about two hours for the leak check before the hatch opens. You do not have to.`,
        [
          { text: 'Go inside', main: true, run: () => this.inside() },
          { text: 'Fly it again', run: () => this.start(this.level) },
        ],
        true,
      );
      return;
    }
    if (++this.tick % 6 === 0 && p.z < 45) {
      const at = A.set(PORT.x - p.z, PORT.y + p.y, PORT.z + p.x),
        go = B.set(at.x - this.last.x, at.y - this.last.y, at.z - this.last.z);
      if (go.lengthSq() > 1e-8 && (side > 1.1 || p.z < 0)) {
        const d = this.eva.touches(at, go.normalize(), 2.2);
        if (d !== null) {
          this.shake = 1;
          this.stop(
            'hit',
            'You hit the station',
            'Your ship touched the wrong part of it. In 1997 a cargo ship did the same to the station Mir, and made a hole in it.',
          );
        }
      }
      this.last.copy(at);
    }
    if (p.z < -6 || p.length() > 170)
      this.stop(
        'lost',
        'You missed the station',
        'You drifted too far away. The computer would now fly a new approach, one orbit later: 92 minutes.',
      );
  }
  private stop(s: 'hit' | 'lost', title: string, text: string) {
    this.state = s;
    this.v.multiplyScalar(-0.2);
    this.ui?.api.sound(s === 'hit' ? 'boom' : 'warn');
    this.ui?.end(title, text, [
      { text: 'Try again', main: true, run: () => this.start(this.level) },
      {
        text: 'Watch the computer',
        run: () => {
          this.start(this.level);
          this.auto = true;
        },
      },
    ]);
  }
  key(e: KeyboardEvent) {
    if (e.repeat) return false;
    if (e.code === 'KeyV') {
      this.outside = !this.outside;
      return true;
    }
    if (e.code === 'KeyX') {
      this.fine = !this.fine;
      return true;
    }
    return false;
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    ui.title('Space station', 'Dock by hand');
    const say = (t: string, k: string, code: string) => {
      const b = h('button', t, { title: `${k}` });
      b.setAttribute('aria-label', k);
      const on = (v: boolean) => (e: Event) => {
        e.preventDefault();
        if (v) this.held.add(code);
        else this.held.delete(code);
      };
      b.addEventListener('pointerdown', on(true));
      for (const x of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(x, on(false));
      b.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') on(true)(e);
      });
      b.addEventListener('keyup', on(false));
      b.addEventListener('blur', on(false));
      return b;
    };
    const pad = (name: string, keys: [string, string, string, string][]) => {
      const g = h('div', '', { className: 'dpad' });
      for (const [t, k, c, at] of keys) {
        const b = say(t, k, c);
        b.style.gridArea = at;
        g.append(b);
      }
      return h('div', '', { className: 'dgroup' }, g, h('p', name));
    };
    const turn = pad('Turn', [
        ['↑', 'Nose up: arrow up', 'ArrowUp', '1/2'],
        ['↓', 'Nose down: arrow down', 'ArrowDown', '3/2'],
        ['←', 'Nose left: arrow left', 'ArrowLeft', '2/1'],
        ['→', 'Nose right: arrow right', 'ArrowRight', '2/3'],
        ['↺', 'Roll left: Q', 'KeyQ', '1/1'],
        ['↻', 'Roll right: E', 'KeyE', '1/3'],
      ]),
      move = pad('Move', [
        ['↑', 'Up: R', 'KeyR', '1/2'],
        ['↓', 'Down: F', 'KeyF', '3/2'],
        ['←', 'Left: A', 'KeyA', '2/1'],
        ['→', 'Right: D', 'KeyD', '2/3'],
        ['+', 'Forward: W', 'KeyW', '1/3'],
        ['−', 'Back: S', 'KeyS', '3/3'],
      ]);
    turn.classList.add('l');
    move.classList.add('r');
    const box = h('div', '', { className: 'reticle' });
    box.innerHTML =
      '<svg viewBox="-200 -200 400 400" aria-hidden="true"><g class="f"><circle r="150"/><circle r="4"/><path d="M-190 0H-120M190 0H120M0 -190V-120M0 190V120"/></g><g id="dkRoll"><path d="M-118 0H-86M118 0H86M0 -118V-104"/></g><g id="dkAim"><path d="M-16 0H16M0 -16V16"/><circle r="26"/></g><path id="dkVel" d="M-7 0L0 -7L7 0L0 7Z"/></svg><b id="dkRo"></b><b id="dkPi"></b><b id="dkYa"></b><b id="dkRa"></b><b id="dkSp"></b>';
    ui.mid.replaceChildren(box, turn, move);
    for (const k of ['dkRoll', 'dkAim', 'dkVel', 'dkRo', 'dkPi', 'dkYa', 'dkRa', 'dkSp'])
      this.hud2[k] = box.querySelector(`#${k}`)!;
    this.start(this.level);
    ui.dock([
      {
        text: 'Fine jets',
        icon: 'speed',
        run: () => {
          this.fine = !this.fine;
        },
        on: () => this.fine,
      },
      {
        text: 'Outside view',
        icon: 'camera',
        run: () => {
          this.outside = !this.outside;
        },
        on: () => this.outside,
      },
      {
        text: '4× time',
        icon: 'clock',
        run: () => {
          this.fast = !this.fast;
        },
        on: () => this.fast,
      },
      {
        text: 'Computer flies',
        icon: 'compass',
        run: () => {
          this.auto = !this.auto;
          if (this.state !== 'fly') {
            this.start(this.level);
            this.auto = true;
          }
        },
        on: () => this.auto,
      },
      { text: 'Easy', run: () => this.start(0), on: () => this.level === 0 },
      { text: 'Normal', run: () => this.start(1), on: () => this.level === 1 },
      { text: 'Drifting', run: () => this.start(2), on: () => this.level === 2 },
    ]);
  }
  hud(ui: PlayUi) {
    const { p, v } = this,
      o = this.off,
      good = (x: number, a: number, b: number) => (x < a ? 'ok' : x < b ? 'so' : 'bad'),
      max = clamp(p.z / 90, 0.1, 1),
      sp = -v.z;
    ui.data([
      ['Right', `${p.x.toFixed(2)} m`, good(Math.abs(p.x), 0.11, 1)],
      ['Up', `${p.y.toFixed(2)} m`, good(Math.abs(p.y), 0.11, 1)],
      ['Side drift', `${Math.hypot(v.x, v.y).toFixed(3)} m/s`, good(Math.hypot(v.x, v.y), 0.03, 0.1)],
      ['Fuel', `${Math.round(this.fuel)}%`, good(100 - this.fuel, 60, 90)],
      ['Time', `${Math.floor(this.clock / 60)}:${String(Math.floor(this.clock % 60)).padStart(2, '0')}`],
    ]);
    const set = (k: string, t: string, c: string) => {
        const n = this.hud2[k];
        if (n.textContent !== t) n.textContent = t;
        n.setAttribute('class', c);
      },
      a = (x: number) => `${x < 0 ? '−' : ''}${Math.abs(x).toFixed(1)}°`;
    set('dkRo', `roll ${a(o.roll)}`, good(Math.abs(o.roll), 2, 6));
    set('dkPi', `pitch ${a(o.pitch)}`, good(Math.abs(o.pitch), 2, 6));
    set('dkYa', `yaw ${a(o.yaw)}`, good(Math.abs(o.yaw), 2, 6));
    set('dkRa', `${Math.max(0, p.z).toFixed(1)} m to go`, 'ok');
    set(
      'dkSp',
      `${(Math.abs(sp) < 5e-4 ? 0 : sp).toFixed(3)} m/s`,
      sp > max * 1.4 ? 'bad' : sp > max ? 'so' : 'ok',
    );
    ui.line(
      this.state !== 'fly'
        ? ''
        : this.auto
          ? 'The computer is flying. Press any control to take over.'
          : sp > max
            ? `Too fast for this distance. Stay under ${max.toFixed(2)} m/s.`
            : p.z < 6 && Math.hypot(p.x, p.y) > 0.3
              ? 'You are not lined up yet. Stop, then move sideways.'
              : 'Keep every number green.',
    );
  }
  each() {
    this.hud2.dkAim?.parentElement?.parentElement?.classList.toggle('off', this.outside);
    if (this.outside || !this.hud2.dkAim || this.state !== 'fly') return;
    const o = this.off,
      H = innerHeight,
      k = 400 / Math.min(H * 0.62, innerWidth * 0.6),
      f = H / 2 / Math.tan((this.camera.fov * Math.PI) / 360);
    // Where the port is in the picture, and where the ship is heading.
    A.copy(PORT).project(this.camera);
    if (!Number.isFinite(A.x)) return;
    this.hud2.dkAim.setAttribute(
      'transform',
      `translate(${clamp(((A.x * innerWidth) / 2) * k, -185, 185).toFixed(1)} ${clamp(((-A.y * H) / 2) * k, -185, 185).toFixed(1)})`,
    );
    this.hud2.dkRoll.setAttribute('transform', `rotate(${o.roll.toFixed(2)})`);
    const s = Math.max(0.02, -this.v.z),
      B2 = B.set(this.v.x, this.v.y, -s).applyQuaternion(Q.copy(this.q).invert());
    this.hud2.dkVel.setAttribute(
      'transform',
      `translate(${clamp((B2.x / -B2.z) * f * k, -150, 150).toFixed(1)} ${clamp((-B2.y / -B2.z) * f * k, -150, 150).toFixed(1)})`,
    );
  }
}
const A = V(),
  B = V(),
  C = V(),
  D = V(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler();

/** A crew capsule, 4 metres wide, nose forward (−z), with its twelve jets. */
function capsule(jets: THREE.Mesh[]) {
  const g = new THREE.Group(),
    M = (color: number, roughness: number, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.9 }),
    white = M(0xe9e8e4, 0.5),
    dark = M(0x1d1f24, 0.45, 0.2),
    glass = M(0x0a0f18, 0.06, 0.4),
    cell = M(0x10182c, 0.28, 0.5),
    ring = M(0x9aa0a8, 0.3, 0.9),
    add = (geo: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
      return o;
    };
  const prof = [
      [0.62, 0],
      [0.72, 0.05],
      [0.86, 0.35],
      [1.05, 0.9],
      [1.5, 2.1],
      [1.88, 3.1],
      [1.96, 3.5],
      [1.9, 3.75],
      [1.2, 3.95],
      [0, 4.0],
    ].map(([r, z]) => new THREE.Vector2(r, z)),
    body = new THREE.LatheGeometry(new THREE.SplineCurve(prof).getPoints(60), 72);
  body.rotateX(Math.PI / 2);
  add(body, white);
  add(new THREE.TorusGeometry(0.66, 0.07, 16, 60), ring, 0, 0, 0.02);
  add(new THREE.CylinderGeometry(1.86, 1.86, 3.4, 72, 1, true).rotateX(Math.PI / 2), white, 0, 0, 5.6);
  add(
    new THREE.CylinderGeometry(1.868, 1.868, 3.2, 40, 1, true, 0, Math.PI).rotateX(Math.PI / 2),
    cell,
    0,
    0,
    5.6,
  );
  add(new THREE.CylinderGeometry(1.83, 1.9, 0.18, 72, 1, true).rotateX(Math.PI / 2), dark, 0, 0, 3.86);
  add(new THREE.CircleGeometry(1.8, 48), dark, 0, 0, 7.28);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    add(
      new THREE.BoxGeometry(0.07, 1.5, 1.5),
      white,
      Math.cos(a) * 2.3,
      Math.sin(a) * 2.3,
      6.4,
      0,
      0,
      a + Math.PI / 2,
    );
    const pod = add(
      new THREE.SphereGeometry(0.42, 24, 16),
      white,
      Math.cos(a) * 1.72,
      Math.sin(a) * 1.72,
      3.0,
    );
    pod.scale.set(1, 1, 1.9);
    add(
      new THREE.CylinderGeometry(0.13, 0.17, 0.3, 20).rotateX(Math.PI / 2),
      dark,
      Math.cos(a) * 1.98,
      Math.sin(a) * 1.98,
      3.2,
    );
  }
  for (const x of [-0.42, 0.42]) {
    const w = add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 32), glass, x, 1.24, 1.75, 0.38);
    w.scale.z = 1.3;
  }
  add(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 32), glass, -1.27, 0.25, 1.95, 0, 0, Math.PI / 2 - 0.1);
  const cone = new THREE.ConeGeometry(0.3, 1.5, 20, 1, true).translate(0, -0.75, 0),
    D6: [number, number, number][] = [
      [0, 0, -1],
      [0, 0, 1],
      [-1, 0, 0],
      [1, 0, 0],
      [0, -1, 0],
      [0, 1, 0],
    ];
  for (let k = 0; k < 2; k++)
    for (const d of D6) {
      const m = new THREE.Mesh(
        cone,
        new THREE.MeshBasicMaterial({
          color: 0xcfe0ff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      m.position.set(d[0] ? -d[0] * 1.95 : (k ? 1 : -1) * 1.4, d[1] ? -d[1] * 1.95 : (k ? 1 : -1) * 1.2, 3);
      m.quaternion.setFromUnitVectors(V(0, -1, 0), V(...d).negate());
      m.visible = false;
      jets.push(m);
      g.add(m);
    }
  g.visible = false;
  return g;
}
/** The cross that pilots line up: a white cross that stands in front of a black plate, so that it moves when you are off to the side. */
function target() {
  const g = new THREE.Group(),
    b = (c: number, e = 0) =>
      new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: e }),
    white = b(0xffffff, 0.35),
    black = b(0x08090b),
    add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      g.add(o);
      return o;
    };
  add(new THREE.CircleGeometry(0.42, 48), black, 0, 0, -0.62);
  for (const [w, t] of [
    [0.7, 0.02],
    [0.02, 0.7],
  ])
    add(new THREE.BoxGeometry(w, t, 0.004), white, 0, 0, -0.615);
  add(new THREE.RingGeometry(0.36, 0.375, 48), white, 0, 0, -0.614);
  add(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8).rotateX(Math.PI / 2), black, 0, 0, -0.46);
  add(new THREE.CircleGeometry(0.075, 32), black, 0, 0, -0.312);
  for (const [w, t] of [
    [0.13, 0.014],
    [0.014, 0.13],
  ])
    add(new THREE.BoxGeometry(w, t, 0.003), white, 0, 0, -0.309);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5,
      m = add(
        new THREE.SphereGeometry(0.035, 12, 8),
        new THREE.MeshBasicMaterial({ color: i ? 0x8effa8 : 0xffffff }),
        Math.cos(a) * 0.93,
        Math.sin(a) * 0.93,
        0.02,
      );
    m.scale.z = 0.5;
  }
  g.position.copy(PORT);
  g.quaternion.copy(FACE);
  return g;
}
