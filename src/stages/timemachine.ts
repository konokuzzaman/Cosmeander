import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { h } from '../lib/playui';
import { MOMENTS, clockAt, type Sight } from '../data/moments';
import { KNOWN } from '../data/stories';
import type { Story } from './story';
import { blend, type Vista } from './vista';
import type { Wild } from './wild';
import type { Ambience, Teller } from '../lib/ambience';
import { hear, unheard } from './realworld';
import { flyer, grove, mammoth, rex, sauropod, type Beast } from '../lib/creatures';

const { clamp, lerp } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
interface Actor {
  b: Beast;
  from: THREE.Vector3;
  to: THREE.Vector3;
  secs: number;
  off: number;
  stride: number;
  fly?: boolean;
}

/** Living things around the viewer. They stand in front of the painted land and are lit by the same Sun. */
export class Nature {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.15, 900);
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private sky = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
  private floor: THREE.Mesh;
  private sets = new Map<Sight, { g: THREE.Group; a: Actor[] }>();
  private wind = { value: 0 };
  on: Sight = 'none';
  constructor() {
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.left = s.camera.bottom = -70;
    s.camera.right = s.camera.top = 70;
    s.camera.near = 10;
    s.camera.far = 420;
    s.bias = -0.0008;
    s.normalBias = 0.12;
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(320, 320).rotateX(-Math.PI / 2),
      new THREE.ShadowMaterial({ opacity: 0.5, transparent: true }),
    );
    this.floor.position.y = 2.98;
    this.floor.receiveShadow = true;
    this.scene.add(this.sun, this.sun.target, this.sky, this.floor);
    this.scene.fog = new THREE.FogExp2(0xffffff, 0.002);
  }
  private build(id: Sight) {
    const g = new THREE.Group(),
      a: Actor[] = [],
      w = this.wind,
      act = (
        b: Beast,
        x0: number,
        z0: number,
        x1: number,
        z1: number,
        secs: number,
        stride: number,
        off = 0,
        y = 2.9,
        fly = false,
      ) => {
        g.add(b.group);
        a.push({ b, from: V(x0, y, z0), to: V(x1, y, z1), secs, off, stride, fly });
      };
    if (id === 'dawn') {
      const m = new THREE.MeshStandardMaterial({ color: 0x5b5140, roughness: 0.95 }),
        q = new THREE.SphereGeometry(1, 20, 12, 0, 6.29, 0, 1.75),
        p = q.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i),
          k = 1 + 0.07 * Math.sin(y * 34) + 0.05 * Math.sin(p.getX(i) * 9 + p.getZ(i) * 7);
        p.setXYZ(i, p.getX(i) * k, y, p.getZ(i) * k);
      }
      q.computeVertexNormals();
      const I = new THREE.InstancedMesh(q, m, 90),
        M = new THREE.Matrix4();
      for (let i = 0; i < 90; i++) {
        const an = i * 2.399,
          d = 7 + 46 * Math.sqrt((i * 0.618) % 1),
          z = 0.25 + 0.6 * ((i * 0.377) % 1);
        M.compose(
          V(Math.cos(an) * d, 2.85, -12 - Math.abs(Math.sin(an) * d)),
          new THREE.Quaternion(),
          V(z, z * 1.15, z),
        );
        I.setMatrixAt(i, M);
      }
      I.castShadow = I.receiveShadow = true;
      g.add(I);
    }
    if (id === 'carbon') {
      g.add(
        grove('scale', 46, 24, 120, 0x4a4334, 0x3f6a24, w, 0.3),
        grove('fern', 70, 9, 70, 0x3f3020, 0x3d7426, w, 0.42),
        grove('low', 140, 4, 50, 0x3f3020, 0x4a7f2c, w, 0.16),
      );
      for (let i = 0; i < 3; i++)
        act(flyer(0.11), -9 + i * 3, -9 - i, 10 - i * 4, -7 - i * 2, 7 + i, 60, i * 0.3, 4.6 + i * 0.4, true);
    }
    if (id === 'dying') g.add(grove('dead', 60, 14, 130, 0x2b221b, 0, w, 0.25));
    if (id === 'jura') {
      g.add(
        grove('conifer', 90, 60, 210, 0x4a3827, 0x3a6a2e, w, 0.45),
        grove('fern', 46, 16, 90, 0x45351f, 0x47782a, w, 0.85),
        grove('low', 200, 5, 70, 0x45351f, 0x55842f, w, 0.3),
      );
      act(sauropod(1), -78, -62, 74, -48, 95, 0.62, 0.42);
      act(sauropod(0.86), -100, -82, 66, -70, 95, 0.7, 0.36);
      act(sauropod(0.45), -72, -50, 70, -38, 95, 1.2, 0.43);
      for (let i = 0; i < 4; i++)
        act(
          flyer(0.7),
          -70 - i * 9,
          -120 - i * 12,
          90,
          -60 - i * 20,
          34,
          5,
          0.3 + i * 0.03,
          38 + i * 5,
          true,
        );
    }
    if (id === 'creta') {
      g.add(
        grove('tree', 60, 44, 170, 0x4a3b2c, 0x4f7f32, w, 0.5),
        grove('conifer', 40, 70, 220, 0x4a3827, 0x2f5426, w, 0.7),
        grove('low', 220, 5, 70, 0x45351f, 0x5b862f, w, 0.25),
      );
      act(rex(1), -44, -36, 36, -24, 46, 1.5, 0.28);
      act(rex(0.72), -60, -52, 40, -38, 46, 2.0, 0.24);
      for (let i = 0; i < 3; i++)
        act(flyer(1.5), -90, -150 - i * 14, 110, -90, 40, 3.4, 0.2 + i * 0.08, 48 + i * 7, true);
    }
    if (id === 'impact') {
      g.add(grove('dead', 70, 26, 170, 0x17120e, 0, w, 0.45));
      act(sauropod(0.7), -52, -58, 60, -40, 60, 0.95, 0.3);
      act(rex(0.9), 44, -30, -60, -52, 34, 2.1, 0.1);
    }
    if (id === 'ice') {
      g.add(
        grove('grass', 3600, 2.5, 60, 0x6a6238, 0xa89a62, w, 0),
        grove('conifer', 14, 90, 220, 0x4a3827, 0x35492c, w, 0.9),
      );
      act(mammoth(1.05), -52, -34, 50, -25, 110, 1.5, 0.42);
      act(mammoth(0.92), -62, -40, 44, -32, 110, 1.7, 0.42);
      act(mammoth(0.55), -54, -30, 48, -21, 110, 2.7, 0.43);
      act(mammoth(1.0), -76, -47, 36, -40, 110, 1.55, 0.43);
    }
    if (id === 'today') {
      g.add(
        grove('tree', 60, 34, 190, 0x5a4836, 0x5d8a34, w, 0.42),
        grove('conifer', 34, 90, 240, 0x4a3827, 0x2f5a28, w, 0.4),
        grove('grass', 5200, 2.5, 60, 0x4a5a28, 0x7d9a44, w, 0),
        flowers(),
      );
      for (let i = 0; i < 9; i++)
        act(
          flyer(0.16),
          -30 - i * 1.6,
          -40 - (i % 2) * 3 - i,
          40,
          -26 - i,
          26,
          34,
          0.3 + (i % 3) * 0.004,
          15 + (i % 4) * 0.7,
          true,
        );
    }
    g.visible = false;
    this.scene.add(g);
    const s = { g, a };
    this.sets.set(id, s);
    return s;
  }
  show(id: Sight) {
    if (id === this.on) return;
    this.on = id;
    if (id !== 'none' && !this.sets.has(id)) this.build(id);
    for (const [k, s] of this.sets) s.g.visible = k === id;
  }
  update(dt: number, time: number, v: Vista) {
    const L = v.look,
      c = this.camera;
    c.position.copy(v.camera.position);
    c.quaternion.copy(v.camera.quaternion);
    c.fov = v.camera.fov;
    c.aspect = v.camera.aspect;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.wind.value = time;
    const night = Math.max(0, -v.sunDir.y) > 0.05 ? 0 : 1;
    this.sun.position
      .copy(v.sunDir)
      .multiplyScalar(180)
      .add(V(0, 0, -45));
    this.sun.target.position.set(0, 0, -45);
    this.sun.target.updateMatrixWorld();
    this.sun.color.setRGB(...L.sunC);
    this.sun.intensity = 4.4 * L.sunL * night;
    this.sky.color.setRGB(
      L.skyA[0] * 0.5 + L.skyB[0] * 0.5 + L.glow[0],
      L.skyA[1] * 0.5 + L.skyB[1] * 0.5 + L.glow[1],
      L.skyA[2] * 0.5 + L.skyB[2] * 0.5 + L.glow[2],
    );
    this.sky.groundColor.setRGB(...(L.g2.map((x) => x * 0.8) as [number, number, number]));
    this.sky.intensity = 2.3;
    (this.floor.material as THREE.ShadowMaterial).opacity = 0.55 * clamp(L.sunL, 0, 1);
    const f = this.scene.fog as THREE.FogExp2;
    f.color.setRGB(L.skyB[0] * 0.9 + L.glow[0], L.skyB[1] * 0.9 + L.glow[1], L.skyB[2] * 0.9 + L.glow[2]);
    f.density = 0.0009 + L.fog * 3 + L.ash * 0.002;
    const s = this.sets.get(this.on);
    if (!s) return;
    for (const a of s.a) {
      const k = (time / a.secs + a.off) % 1,
        p = a.b.group.position.copy(a.from).lerp(a.to, k),
        len = a.from.distanceTo(a.to);
      if (a.fly) p.y += Math.sin(time * 0.9 + a.off * 40) * 0.6 * Math.min(1, a.stride / 5 < 5 ? 1 : 0.3);
      else p.y = 2.9;
      a.b.group.rotation.y = -Math.atan2(a.to.z - a.from.z, a.to.x - a.from.x);
      a.b.walk(((time * len) / a.secs) * a.stride * (a.fly ? 1 : 1), time + a.off * 50);
    }
    void dt;
  }
}

/** Small wild flowers in the grass. */
function flowers() {
  const g = new THREE.CircleGeometry(0.045, 7).rotateX(-1.2).translate(0, 0.42, 0),
    n = 900,
    I = new THREE.InstancedMesh(
      g,
      new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }),
      n,
    ),
    m = new THREE.Matrix4(),
    c = new THREE.Color(),
    C = [0xffffff, 0xffd84a, 0xd86ab8, 0x7a78e0, 0xf0503a];
  for (let i = 0; i < n; i++) {
    const k = Math.floor(i / 9),
      a = k * 2.399 + Math.sin(i * 9.1) * 0.09,
      d = 4 + 42 * Math.sqrt((k * 0.618) % 1) + Math.sin(i * 5.3) * 0.8,
      z = 0.7 + ((i * 0.37) % 1) * 0.7;
    m.compose(
      V(Math.sin(a) * d, 2.92, -Math.cos(a) * d),
      new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), i),
      V(z, z, z),
    );
    I.setMatrixAt(i, m);
    I.setColorAt(i, c.set(C[k % 5]));
  }
  I.frustumCulled = false;
  return I;
}

/** One slider from the first instant to the last. Every stop can be seen from space, and many from the ground. */
export class TimeMachine implements Play {
  p = 22;
  goal = 22;
  stand = false;
  bloom = 0.42;
  overlay = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  playing = false;
  private nature = new Nature();
  private shown = '';
  private ready = new Set<string>();
  private asked = new Set<string>();
  private dip = 0;
  private ui: PlayUi | null = null;
  private range!: HTMLInputElement;
  private last = -1;
  private held = 0;
  onStory: (id: string) => void = () => {};
  constructor(
    private r: THREE.WebGLRenderer,
    private story: Story,
    private vista: Vista,
    private wild: Wild,
    private am: Ambience,
    private tell: Teller,
  ) {}
  /** Off in the light version for any browser, which keeps the painted land. */
  real = true;
  private told = '';
  private want: string | undefined;
  private dark = 0;
  /** The real-looking place that belongs to this moment, if it is being shown. */
  private get spot() {
    return this.real && this.stand ? this.moment.place : undefined;
  }
  get steady() {
    return this.act === this.wild;
  }
  get fx() {
    return this.act === this.wild ? this.wild.fx : null;
  }
  get sharpAt() {
    return this.act === this.wild ? this.wild.sharpAt : null;
  }
  get tone() {
    return this.act === this.wild ? this.wild.tone : 0;
  }
  get act() {
    return this.stand && this.canStand ? (this.wild.is(this.spot) ? this.wild : this.vista) : this.story;
  }
  get scene() {
    return this.act.scene;
  }
  get camera() {
    return this.act.camera;
  }
  get exposure() {
    return this.act.exposure * (1 - Math.max(this.dip, this.dark) * 0.985);
  }
  get near() {
    return this.act === this.vista && this.nature.on !== 'none'
      ? { scene: this.nature.scene, camera: this.nature.camera }
      : null;
  }
  get canStand() {
    return !!MOMENTS[Math.round(this.p)].ground;
  }
  prepare(r: THREE.WebGLRenderer) {
    this.act.prepare(r);
  }
  /** What is still being made ready, if anything, and how far it is. */
  get wait(): { when: string; name: string; step: string; k: number } | null {
    const m = MOMENTS[clamp(Math.round(this.goal), 0, MOMENTS.length - 1)],
      spot = this.real && this.stand && m.ground ? m.place : undefined;
    if (spot && !this.wild.is(spot) && Math.abs(this.goal - this.p) < 0.3)
      return {
        when: m.when,
        name: m.name,
        step:
          this.wild.progress < 0.3
            ? 'Bringing the ground and the sky'
            : this.wild.progress < 0.85
              ? 'Planting and building the land'
              : 'Setting the light',
        k: this.wild.done(spot) ? 1 : clamp(this.wild.progress, 0.04, 0.97),
      };
    if (!this.stand && !this.ready.has(m.story))
      return { when: m.when, name: m.name, step: 'Winding the clock to this moment', k: 0.5 };
    return null;
  }
  get moment() {
    return MOMENTS[Math.round(this.p)];
  }
  drag(dx: number, dy: number) {
    this.act.drag(dx, dy);
  }
  wheel(d: number) {
    if (this.act === this.story && d > 0) {
      this.story.wheel(Math.min(d, 40));
      return;
    }
    this.act.wheel(d);
  }
  go(i: number) {
    this.goal = clamp(i, 0, MOMENTS.length - 1);
  }
  async warm(i = this.goal) {
    await this.load(MOMENTS[Math.round(i)].story);
    await this.vista.warm();
  }
  private async load(id: string) {
    if (this.asked.has(id)) return;
    this.asked.add(id);
    try {
      await this.story.ready(id, this.r);
      this.ready.add(id);
    } catch {
      this.asked.delete(id);
    }
  }
  key(e: KeyboardEvent) {
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      this.playing = false;
      this.go(Math.round(this.goal) + (e.code === 'ArrowRight' ? 1 : -1));
      return true;
    }
    if (e.code === 'KeyV' && !e.repeat) {
      this.toggle();
      return true;
    }
    if (e.code === 'Space') {
      this.play();
      return true;
    }
    if (e.code === 'KeyF' && !e.repeat && this.act === this.wild) {
      this.wild.startFilm();
      return true;
    }
    if (e.code === 'KeyL' && !e.repeat) {
      if (this.moment.place) this.tell.say(this.moment.place);
      return true;
    }
    return false;
  }
  private play() {
    this.playing = !this.playing;
    if (this.playing && this.goal >= MOMENTS.length - 1) this.go(0);
    this.held = 0;
  }
  toggle(on = !this.stand) {
    this.stand = on;
    this.dip = 1;
    if (on && !this.canStand) {
      let best = 22,
        d = 99;
      MOMENTS.forEach((m, i) => {
        if (m.ground && Math.abs(i - this.p) < d) {
          d = Math.abs(i - this.p);
          best = i;
        }
      });
      this.go(best);
      this.ui?.note('There was no ground to stand on yet, so this is the nearest moment that has some.');
    }
    if (on) this.vista.face(0.02, 0.05, true);
    else {
      this.tell.stop();
      this.told = '';
      unheard(this.am);
      this.wild.startFilm(false);
    }
  }
  update(dt: number, time: number) {
    if (this.playing) {
      this.held += dt;
      if (this.held > (this.stand ? 12 : 9) && !this.dark && Math.abs(this.p - this.goal) < 0.05) {
        this.held = 0;
        if (this.goal >= MOMENTS.length - 1) this.playing = false;
        else this.go(Math.round(this.goal) + 1);
      }
    }
    const far = this.goal - this.p;
    this.p += clamp(far * (1 - Math.exp(-dt * 3.2)), -dt * 14, dt * 14);
    if (Math.abs(this.goal - this.p) < 0.002) this.p = this.goal;
    const i = clamp(Math.floor(this.p), 0, MOMENTS.length - 2),
      k = this.p - i,
      a = MOMENTS[i],
      b = MOMENTS[i + 1],
      m = this.moment;
    this.dip = Math.max(0, this.dip - dt * 1.7);
    if (Math.round(this.p) !== this.last) {
      this.last = Math.round(this.p);
      void this.load(m.story);
      const n = MOMENTS[clamp(Math.round(this.goal), 0, MOMENTS.length - 1)];
      void this.load(n.story);
      if (this.ui && Math.abs(far) < 1.2) {
        this.ui.api.seen(`era:${this.last}`);
      }
      this.words();
    }
    // the real-looking place is loaded in the dark, then the light comes up
    const spot = Math.abs(far) < 0.3 ? this.spot : undefined;
    if (spot && !this.wild.is(spot)) {
      this.dark = Math.min(1, this.dark + dt * 3);
      if (this.want !== spot) {
        this.want = spot;
        void this.wild.load(spot).catch(() => {
          this.real = false;
          this.ui?.note('The detailed land could not be loaded, so this is the simple one.');
        });
      }
      if (this.dark > 0.98 && this.wild.done(spot)) {
        this.wild.enter(spot);
        this.want = undefined;
      }
    } else {
      this.dark = Math.max(0, this.dark - dt * 1.1);
      this.want = undefined;
    }
    if (spot && this.wild.is(spot) && this.told !== spot && this.dark < 0.4) {
      this.told = spot;
      this.tell.say(spot);
    }
    if (this.act === this.wild) {
      for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft'])
        if (this.keys.has(k)) this.wild.keys.add(k);
        else this.wild.keys.delete(k);
      this.wild.stick.x = this.stick.x;
      this.wild.stick.y = this.stick.y;
      this.wild.update(dt, time);
      hear(this.am, this.wild, dt);
    } else unheard(this.am);
    if (this.act === this.wild) {
      /* done above */
    } else if (this.act === this.vista) {
      const A = a.ground ?? b.ground!,
        B = b.ground ?? a.ground!,
        s = k * k * (3 - 2 * k);
      this.vista.look = blend(A, B, s);
      this.vista.exposure = 1;
      this.nature.show(Math.abs(this.p - Math.round(this.p)) < 0.34 ? (m.sight ?? 'none') : 'none');
      this.vista.shake = m.sight === 'impact' ? 0.25 : 0;
      this.vista.update(dt, time);
      this.nature.update(dt, time, this.vista);
    } else if (this.ready.has(m.story)) {
      const s = this.story;
      if (s.def.id !== m.story || this.shown !== m.story) {
        s.open(m.story);
        s.playing = false;
        this.shown = m.story;
        this.dip = 1;
      } // slides on inside a story, jumps between two
      const same = a.story === b.story,
        t = same ? lerp(a.at, b.at, k) : m.at;
      s.playing = false;
      if (Math.abs(s.t - t) > 0.0004) {
        if (Math.abs(s.t - t) > 0.05 || s.def.id === 'collision') s.seek(t);
        else s.t = t;
      }
      s.update(dt, time);
    } else this.story.update(dt, time);
  }
  /** The clock runs evenly in powers of ten between two stops. */
  get years() {
    const i = clamp(Math.floor(this.p), 0, MOMENTS.length - 2),
      k = this.p - i,
      a = MOMENTS[i].t,
      b = MOMENTS[i + 1].t;
    if (k === 0) return a;
    const N = 13.8e9,
      log = (x: number, y: number) =>
        Math.exp(
          Math.log(Math.max(x, 1e-20)) + (Math.log(Math.max(y, 1e-20)) - Math.log(Math.max(x, 1e-20))) * k,
        );
    return b <= 9.2e9
      ? log(a, b)
      : b <= N
        ? N - (N - b < 1 ? (N - a) * (1 - k) : log(N - a, N - b))
        : a === N
          ? N + (b - N) * k
          : a > 1e12 || b > 1e12
            ? log(a, b)
            : N + log(a - N, b - N);
  }
  private words() {
    const ui = this.ui,
      m = this.moment;
    if (!ui) return;
    const g = this.stand && !!m.ground;
    ui.title(m.when, m.name, g ? (m.what ?? m.text) : m.text);
    ui.panel();
    const n = ui.mid.querySelector('.known');
    if (n) {
      n.textContent = KNOWN[m.known];
      (n as HTMLElement).dataset.known = m.known;
    }
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.last = -1;
    const r = (this.range = h('input', '', {
      type: 'range',
      min: '0',
      max: String(MOMENTS.length - 1),
      step: '0.01',
      value: String(this.goal),
      id: 'tmRange',
    }));
    r.setAttribute('aria-label', 'Time, from the Big Bang to the end');
    r.oninput = () => {
      this.playing = false;
      this.go(Number(r.value));
    };
    r.onchange = () => {
      this.go(Math.round(Number(r.value)));
      r.value = String(this.goal);
    };
    const ticks = h('div', '', { className: 'ticks' });
    MOMENTS.forEach((m, i) => {
      const b = h('button', m.short ?? '', {
        title: `${m.when}: ${m.name}`,
        onclick: () => {
          this.playing = false;
          this.go(i);
        },
      });
      b.setAttribute('aria-label', `${m.when}: ${m.name}`);
      b.style.left = `${(i / (MOMENTS.length - 1)) * 100}%`;
      if (m.ground) b.classList.add('land');
      ticks.append(b);
    });
    ui.mid.replaceChildren(
      h(
        'div',
        '',
        { className: 'timebar' },
        h('div', '', { className: 'tclock' }, h('b'), h('span', '', { className: 'known' })),
        r,
        ticks,
      ),
    );
    ui.dock([
      {
        text: 'Stand there',
        icon: 'walk',
        run: () => {
          this.toggle();
          this.words();
        },
        on: () => this.stand,
      },
      {
        text: 'Film',
        icon: 'camera',
        run: () => this.wild.startFilm(),
        on: () => this.wild.film,
        hide: () => this.act !== this.wild,
      },
      {
        text: 'Tell me',
        icon: 'book',
        run: () => {
          if (this.moment.place) this.tell.say(this.moment.place);
        },
        hide: () => this.act !== this.wild,
      },
      { text: 'Play', icon: 'speed', run: () => this.play(), on: () => this.playing },
      {
        text: 'Back',
        run: () => {
          this.playing = false;
          this.go(Math.round(this.goal) - 1);
        },
      },
      {
        text: 'Next',
        run: () => {
          this.playing = false;
          this.go(Math.round(this.goal) + 1);
        },
      },
      {
        text: 'Now',
        run: () => {
          this.playing = false;
          this.go(22);
        },
      },
    ]);
    this.words();
  }
  each(ui: PlayUi) {
    const b = ui.mid.querySelector('.tclock b');
    if (b) {
      const t = clockAt(this.years);
      if (b.textContent !== t) b.textContent = t;
    }
    if (this.range && document.activeElement !== this.range) this.range.value = String(this.p);
  }
}
