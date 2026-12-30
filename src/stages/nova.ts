import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { choose, h } from '../lib/playui';
import { look, blend, type Vista } from './vista';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const AU = 1.496e8,
  LY = 9.461e12,
  SUN = 695700,
  MAG = -26.74;
/** How far the ground is from the star, in km, with a word about what that means. */
export const FAR = {
  near: {
    name: 'Next door',
    km: 500 * AU,
    sub: '500 times as far as our Sun. Nobody would live through it.',
  },
  ten: { name: '10 light years', km: 10 * LY, sub: 'Close enough to harm all life on the ground.' },
  safe: { name: '160 light years', km: 160 * LY, sub: 'Safe, and still as bright as a full Moon.' },
  orion: {
    name: 'Betelgeuse',
    km: 550 * LY,
    sub: 'As far as the red star in Orion. It will explode one day, perhaps in 100,000 years.',
  },
} as const;
type Far = keyof typeof FAR;
/** Steps of the story in days from the moment the light arrives. The slider is stretched, because it runs from seconds to centuries. */
const S: [p: number, day: number, name: string, text: string][] = [
  [
    0,
    -3.65e5 * 0.02,
    'An old giant',
    'This star is 15 times as heavy as the Sun and has swollen to 800 times its width. It has used up almost all of its fuel.',
  ],
  [
    0.12,
    -300,
    'It trembles',
    'In its last year it burns the ash of its older fires: neon, oxygen, silicon. It throws off gas, swells and flickers.',
  ],
  [
    0.24,
    -1,
    'The last day',
    'Silicon turns into iron in a single day. Iron gives no more heat. The middle of the star has nothing left to hold it up.',
  ],
  [
    0.3,
    -0.1,
    'Something passed through you',
    'The core has fallen in within a second. A burst of ghostly particles, neutrinos, arrives hours before the light. The star still looks the same.',
  ],
  [
    0.345,
    0.0,
    'The flash',
    'The shock breaks through the surface. For an hour the star shines in ultraviolet and X-rays.',
  ],
  [
    0.42,
    3,
    'The brightest thing',
    'The star grows by 10,000 km every second. What you see is the hot skin of a cloud that flies apart.',
  ],
  [
    0.55,
    60,
    'It stays for months',
    'Hydrogen that was torn apart joins up again and feeds the light for about 100 days.',
  ],
  [
    0.68,
    130,
    'It fades',
    'Now the light comes from cobalt that was made in the blast and turns into iron. It halves every 77 days.',
  ],
  [
    0.8,
    700,
    'A star less',
    'Two years later, eyes can hardly find it. In the middle a neutron star spins, as heavy as the Sun and as wide as a city.',
  ],
  [
    0.9,
    36500,
    'A cloud with a heart',
    'After a hundred years the cloud is light years wide, and glows where it hits the gas between the stars.',
  ],
  [
    1.0,
    365000,
    'What it leaves',
    'After a thousand years threads of oxygen, sulphur and iron drift away. New stars and planets will be made of them. So were we.',
  ],
];
const at = (p: number) => {
  let i = 0;
  while (i < S.length - 2 && p > S[i + 1][0]) i++;
  return i;
};
/** Days before or after the flash, from the place of the slider. */
export function dayOf(p: number) {
  const i = at(p),
    k = clamp((p - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1),
    a = S[i][1],
    b = S[i + 1][1];
  if (b <= 0) return a < 0 && b < 0 ? -Math.exp(lerp(Math.log(-a), Math.log(-b), k)) : lerp(a, b, k);
  return a <= 0 ? b * k * k : Math.exp(lerp(Math.log(a), Math.log(b), k));
}
/** Brightness as magnitudes at 32.6 light years: a star that rises within days, stays for 100 and then follows the cobalt. */
export function absolute(day: number) {
  if (day < 0) return -5.8 - (day > -300 ? 0.25 * Math.sin(day * 0.5) : 0);
  if (day < 0.06) return lerp(-5.8, -17.6, smoothstep(day, 0, 0.02));
  if (day < 6) return lerp(-16.4, -17.0, smoothstep(day, 0.06, 6));
  if (day < 95) return -17.0 + 0.5 * (day / 95);
  if (day < 130) return lerp(-16.5, -14.4, smoothstep(day, 95, 130));
  return Math.min(-14.4 + (day - 130) * 0.0098, 12);
}

/** Standing on an imagined world while a nearby star explodes. */
export class Nova implements Play {
  p = 0;
  far: Far = 'near';
  playing = true;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  bloom = 0.55;
  overlay = null;
  private eyes = 1;
  private ui: PlayUi | null = null;
  private step = -1;
  private slide!: HTMLInputElement;
  private dir = new THREE.Vector3();
  private wide = 0;
  private was = 0;
  constructor(private vista: Vista) {}
  get scene() {
    return this.vista.scene;
  }
  get camera() {
    return this.vista.camera;
  }
  get exposure() {
    return this.eyes;
  }
  prepare(r: THREE.WebGLRenderer) {
    this.vista.prepare(r);
  }
  drag(x: number, y: number) {
    this.vista.drag(x, y);
  }
  wheel(d: number) {
    this.vista.wheel(d);
  }
  enter() {
    this.p = 0;
    this.playing = true;
    this.step = -1;
    this.vista.face(0.02, 0.26, true);
  }
  update(dt: number, time: number) {
    if (this.playing && !this.ui?.ended) {
      this.p = Math.min(1, this.p + (dt / 105) * (this.p > 0.335 && this.p < 0.36 ? 0.45 : 1));
      if (this.p >= 1) {
        this.playing = false;
        this.ui?.api.seen('done:nova');
      }
    }
    const d = dayOf(this.p),
      km = FAR[this.far].km,
      v = this.vista,
      u = v.u,
      close = this.far === 'near',
      M = absolute(d),
      pc = km / 3.0857e13,
      m = M + 5 * Math.log10(pc / 10),
      suns = 10 ** (-0.4 * (m - MAG));
    this.now = { d, m, suns };
    // Size: the giant, then a cloud that grows by 10,000 km a second, then an old remnant that slows down.
    const age = Math.max(0, d) * 86400,
      R =
        d < 0
          ? SUN *
            800 *
            (1 +
              0.22 * smoothstep(this.p, 0.1, 0.29) +
              0.025 * Math.sin(time * 0.9) * smoothstep(this.p, 0.1, 0.2))
          : SUN * 800 + 5000 * Math.min(age, 90 * 86400),
      photo = d > 95 ? Math.max(0, 1 - (d - 95) / 60) : 1,
      rad = Math.atan(R / km);
    this.wide = (rad * 360) / Math.PI;
    const cloudKm = 9000 * age * (d > 36500 ? (36500 / d) ** 0.55 : 1),
      sh = Math.min(1.2, Math.atan(cloudKm / km));
    this.reach = cloudKm;
    const hot = d < 0 ? 0 : Math.exp(-d / 6),
      tint: [number, number, number] =
        d < 0
          ? [1, 0.36, 0.12]
          : [lerp(1, 0.7, hot), lerp(d > 60 ? 0.52 : 0.76, 0.82, hot), lerp(d > 60 ? 0.3 : 0.55, 1, hot)];
    this.dir.copy(v.dir(-2, 33));
    u.uNv.value.copy(this.dir);
    u.uNvC.value.set(...tint);
    u.uNvR.value = close ? Math.min(rad, 1.15) * photo : 0;
    const lum = Math.min(suns, 60);
    // The eye gets used to bright light, so the picture shows both a lamp of a star and a sky on fire.
    const L = Math.min(2.6, 0.9 * lum ** 0.42) * (d > 300 ? Math.exp(-(d - 300) / 300) : 1);
    u.uNvL.value = d < 0 ? (close ? 0.34 : 0.0015) : L * (this.far === 'orion' ? 0.75 : 1) + 0.0015;
    u.uNvB.value = close
      ? (d < 0 ? 1.5 + 0.35 * smoothstep(this.p, 0.12, 0.3) : lerp(2.2, 9, Math.exp(-Math.max(0, d) / 30))) *
        (photo > 0 ? 1 : 0)
      : 0;
    const flash = Math.exp(-(((this.p - 0.349) / 0.006) ** 2));
    u.uNvG.value =
      (d < 0
        ? close
          ? 0.35
          : 0.24
        : Math.min(5, 1.0 + 1.7 * lum ** 0.3) * (d > 200 ? Math.exp(-(d - 200) / 160) + 0.02 : 1)) *
        (close ? 1 - smoothstep(rad, 0.1, 0.35) : 1) +
      flash * 22;
    u.uSh.value = close ? (d > 0 ? Math.min(sh, 1.4) : 0.01) : Math.max(sh, d > 5000 ? 0.012 : 0);
    u.uShA.value = d > 20 ? smoothstep(d, 20, 400) * (close ? 0.55 : 1.0) * (d > 100000 ? 0.75 : 1) : 0;
    u.uShC.value.set(0.55, 0.28, 0.85);
    if (d > 5000 && !close) u.uSh.value *= this.far === 'ten' ? 1 : 3.2; // drawn larger when it is far, and the text says so
    const day = clamp(L * 0.62, 0, 1.2),
      burn = close && d > 0 ? smoothstep(d, 0.2, 30) * (d > 3000 ? Math.exp(-(d - 3000) / 9000) : 1) : 0;
    u.uBurn.value = burn;
    const blow = close ? smoothstep(d, 80, 92) * (d > 600 ? 0 : 1) : 0;
    v.look = blend(
      NIGHT,
      look({
        sunL: 0,
        sunAlt: -20,
        skyA: [tint[0] * 0.1, tint[1] * 0.16, tint[2] * 0.36],
        skyB: [tint[0] * 0.55, tint[1] * 0.5, tint[2] * 0.52],
        stars: 0,
        cloud: 0.25,
        water: NIGHT.water,
        g1: NIGHT.g1,
        g2: NIGHT.g2,
        rock: NIGHT.rock,
        green: 0.55,
        moonL: 0.1,
        fog: 0.00016,
      }),
      clamp(day, 0, 1),
    );
    v.look.green *= 1 - burn;
    v.look.water -= burn * 34;
    v.look.ash = blow * 0.75;
    v.look.snow *= 1 - burn;
    if (burn > 0) {
      const k = burn * 0.8;
      v.look.g1 = v.look.g1.map((x) => lerp(x, 0.05, k)) as [number, number, number];
      v.look.g2 = v.look.g2.map((x) => lerp(x, 0.09, k)) as [number, number, number];
      v.look.glow = [0.25 * burn, 0.06 * burn, 0.012 * burn];
    }
    if (blow) v.shake = blow * 2.4;
    const want = d < 0 || d > 400 ? 1.55 : 1 / (1 + 0.1 * L * L),
      f = this.was < 0 && d >= 0;
    this.was = d;
    if (f) {
      this.ui?.api.sound('boom');
      this.ui?.api.seen('done:novaflash');
    }
    this.eyes += (want - this.eyes) * (1 - Math.exp(-dt * (want < this.eyes ? 1.1 : 0.35)));
    v.update(dt, time);
  }
  now = { d: 0, m: 0, suns: 0 };
  reach = 0;
  key(e: KeyboardEvent) {
    if (e.code === 'Space') {
      this.playing = !this.playing;
      return true;
    }
    if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      this.jump(at(this.p + 1e-6) + (e.code === 'ArrowRight' ? 1 : -1));
      return true;
    }
    return false;
  }
  private jump(i: number) {
    this.p = clamp(S[clamp(i, 0, S.length - 1)][0] + 0.0005, 0, 1);
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.step = -1;
    const r = (this.slide = h('input', '', {
      type: 'range',
      min: '0',
      max: '1',
      step: '0.001',
      value: String(this.p),
    }));
    r.setAttribute('aria-label', 'Time before and after the explosion');
    r.oninput = () => {
      this.p = Number(r.value);
      this.playing = false;
    };
    const ticks = h('div', '', { className: 'ticks' });
    S.forEach((q, i) => {
      const b = h('button', '', { title: q[2], onclick: () => this.jump(i) });
      b.setAttribute('aria-label', q[2]);
      b.style.left = `${q[0] * 100}%`;
      if (i === 4) {
        b.classList.add('land');
        b.textContent = 'Flash';
      }
      ticks.append(b);
    });
    ui.mid.replaceChildren(
      h('div', '', { className: 'timebar' }, h('div', '', { className: 'tclock' }, h('b')), r, ticks),
    );
    const c = choose(
        (Object.keys(FAR) as Far[]).map((k) => [k, FAR[k].name] as [Far, string]),
        this.far,
        (k) => {
          this.far = k;
          note.textContent = FAR[k].sub;
        },
      ),
      note = h('p', FAR[this.far].sub, { className: 'soft' });
    ui.panel(h('p', 'How far is the star?', { className: 'cap' }), c.box, note);
    ui.dock([
      {
        text: 'Play',
        icon: 'speed',
        run: () => {
          if (this.p >= 1) this.p = 0;
          this.playing = !this.playing;
        },
        on: () => this.playing,
      },
      { text: 'Look at the star', icon: 'star', run: () => this.vista.face(0.035, 0.42) },
      {
        text: 'From the start',
        run: () => {
          this.p = 0;
          this.playing = true;
        },
      },
    ]);
  }
  hud(ui: PlayUi) {
    const { d, m, suns } = this.now,
      i = at(this.p),
      n = this.p >= 1 ? S.length - 1 : i,
      a = Math.abs(d);
    if (n !== this.step) {
      this.step = n;
      ui.title('Supernova', S[n][2], S[n][3]);
    }
    const cl =
      a < 1 / 24
        ? `${Math.max(1, Math.round(a * 1440))} minutes`
        : a < 2
          ? `${Math.round(a * 24)} hours`
          : a < 700
            ? `${Math.round(a)} days`
            : `${Math.round(a / 365.25).toLocaleString('en')} years`;
    const b = ui.mid.querySelector('.tclock b');
    if (b) b.textContent = d < 0 ? `${cl} before the flash` : `${cl} after the flash`;
    if (document.activeElement !== this.slide) this.slide.value = String(this.p);
    const lum =
      suns >= 0.5
        ? `${suns >= 10 ? Math.round(suns).toLocaleString('en') : suns.toFixed(1)} × the Sun`
        : m < -12.7
          ? `${n2(10 ** (-0.4 * (m + 12.74)))} full Moons`
          : m < -4.6
            ? `${n2(10 ** (-0.4 * (m + 4.6)))} × Venus`
            : m < 6
              ? 'a star among others'
              : 'too faint for eyes';
    const rows: [string, string, string?][] = [
      ['It shines like', lum],
      [
        'Distance',
        this.far === 'near'
          ? '75 billion km'
          : FAR[this.far].name === 'Betelgeuse'
            ? '550 light years'
            : FAR[this.far].name,
      ],
    ];
    if (this.far === 'near')
      rows.push(['Wide in the sky', `${this.wide < 10 ? this.wide.toFixed(1) : Math.round(this.wide)}°`]);
    if (d > 0) {
      const hitDay = FAR[this.far].km / 9000 / 86400;
      rows.push(
        [
          'The cloud',
          this.reach > LY
            ? `${((this.reach * 2) / LY).toFixed(1)} light years wide`
            : `${n2((this.reach * 2) / 1e9)} billion km wide`,
        ],
        [
          'You are',
          this.far === 'near'
            ? d < 0.3
              ? 'burnt in minutes'
              : d < hitDay
                ? 'gone, only this machine is left'
                : 'inside the cloud'
            : this.far === 'ten' && d < 3000
              ? 'in danger from its rays'
              : 'safe',
          this.far === 'near' || (this.far === 'ten' && d < 3000) ? 'bad' : 'ok',
        ],
      );
    }
    ui.data(rows);
  }
}
const n2 = (v: number) => (v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en'));
/** A clear night on a world with a lake and trees. */
const NIGHT = look({
  sunL: 0,
  sunAlt: -20,
  skyA: [0.014, 0.021, 0.05],
  skyB: [0.048, 0.062, 0.11],
  stars: 1,
  cloud: 0.05,
  fog: 0.00006,
  g1: [0.1, 0.13, 0.08],
  g2: [0.18, 0.18, 0.12],
  rock: [0.24, 0.23, 0.25],
  green: 0.55,
  snow: 0.5,
  water: 0.6,
  waterC: [0.012, 0.03, 0.06],
  moonL: 0,
  relief: 1.15,
});
