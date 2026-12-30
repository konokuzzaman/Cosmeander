/** The moment between choosing a place and being there. Grains gather into the world while its ground is built, then we dive through them. */
export interface Trip {
  body: string;
  kind: string;
  name: string;
  fact: string;
  tint: string;
  lat?: number;
  lon?: number;
}
export const FACTS: Record<string, string[]> = {
  sun: [
    'Every second it turns four million tonnes of matter into light.',
    'The light you see now left it eight minutes ago.',
  ],
  mercury: [
    'One day here, from noon to noon, lasts two of its years.',
    'Ice hides at its poles, in craters that never see the Sun.',
  ],
  venus: [
    'It turns backwards, so the Sun rises in the west.',
    'The air presses as hard as water 900 metres deep.',
  ],
  earth: [
    'You are moving around the Sun at 107,000 km/h, right now.',
    'Seen from the Moon, it is four times as wide as the Moon is in our sky.',
    'All its air, gathered in one ball, would be only 2,000 km wide.',
    'Its days are getting longer, by about two thousandths of a second each century.',
  ],
  moon: [
    'Footprints here can last for millions of years. There is no wind to blow them away.',
    'It drifts away from us by 3.8 cm a year, about as fast as nails grow.',
    'You could jump six times as high as at home.',
  ],
  mars: [
    'Sunsets here are blue.',
    'Its volcano Olympus Mons is more than twice as high as Everest.',
    'A day lasts 24 hours and 37 minutes. A year lasts 687 days.',
    'It once had rivers, lakes, and perhaps an ocean.',
  ],
  jupiter: [
    'More than twice as heavy as all the other planets together.',
    'Its lightning can be stronger than any on Earth.',
  ],
  saturn: [
    'Its rings are 280,000 km wide, but in most places only about 10 metres thick.',
    'It is so light for its size that it would float in water.',
  ],
  uranus: [
    'It lies on its side, so each pole has 42 years of light, then 42 of darkness.',
    'It smells of rotten eggs: there is hydrogen sulfide in its clouds.',
  ],
  neptune: [
    'The fastest winds of any planet blow here, at about 2,000 km/h.',
    'It was found with mathematics, before anyone saw it.',
  ],
  pluto: [
    'Its great pale heart is a sea of frozen nitrogen that slowly turns over.',
    'Its year lasts 248 of ours.',
  ],
  io: [
    'Over 400 volcanoes keep it new. It has almost no craters from impacts.',
    'Jupiter kneads it like dough, and that keeps it hot.',
  ],
  europa: [
    'Under the ice there is probably twice as much water as in all our oceans.',
    'It is the smoothest world we know.',
  ],
  ganymede: [
    'It is larger than the planet Mercury.',
    'The only moon with its own magnetic field, and so with its own northern lights.',
  ],
  callisto: [
    'Its surface is among the oldest anywhere, four billion years of impacts.',
    'It lies outside Jupiter’s worst radiation, so people may one day live here.',
  ],
  enceladus: [
    'It sprays its ocean into space. Cassini flew through the spray and tasted it.',
    'It is one of the whitest things in the solar system.',
  ],
  titan: [
    'The air is so thick and gravity so weak that you could fly with wings on your arms.',
    'It rains here, but the rain is liquid methane.',
  ],
  triton: [
    'It goes around Neptune the wrong way. It was probably captured.',
    'At minus 235 °C, its geysers throw nitrogen eight kilometres high.',
  ],
  iapetus: [
    'One half is as dark as coal, the other as bright as snow.',
    'A ridge up to 20 km high runs along its equator.',
  ],
  ceres: [
    'The bright spots are salt, left by water from below.',
    'It holds about a third of all matter in the asteroid belt.',
  ],
  phobos: [
    'It races around Mars three times a day, and rises in the west.',
    'In 50 million years it will break up, or crash into Mars.',
  ],
  charon: [
    'Pluto and Charon always show each other the same face.',
    'A canyon runs around its middle, longer than the Grand Canyon.',
  ],
  miranda: [
    'It looks as if it had been broken and put back together.',
    'A stone dropped from its highest cliff would fall for about ten minutes.',
  ],
};
const MAPS = new Set(
  'ariel callisto charon deimos dione earth enceladus europa ganymede iapetus io jupiter mars mercury mimas miranda moon neptune oberon phobos pluto rhea saturn sun tethys titania umbriel uranus'.split(
    ' ',
  ),
);
export const factOf = (id: string) => {
  const f = FACTS[id];
  return f ? f[Math.floor(Math.random() * f.length)] : 'Every world is different. This one is waiting.';
};
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const colours = new Map<string, Promise<ImageData | null>>();
function colour(id: string) {
  let p = colours.get(id);
  if (!p) {
    p = MAPS.has(id)
      ? new Promise((ok) => {
          const i = new Image();
          i.onload = () => {
            const c = document.createElement('canvas');
            c.width = 256;
            c.height = 128;
            const g = c.getContext('2d', { willReadFrequently: true })!;
            g.drawImage(i, 0, 0, 256, 128);
            ok(g.getImageData(0, 0, 256, 128));
          };
          i.onerror = () => ok(null);
          i.src = `./textures/${id}.jpg`;
        })
      : Promise.resolve(null);
    colours.set(id, p);
  }
  return p;
}

const N = 3400;
export class Arrive {
  private box = $('#arrive');
  private art = $<HTMLCanvasElement>('#arriveArt');
  private raf = 0;
  private p = 0;
  private goal = 0;
  private out = 0;
  private seed = new Float32Array(N * 4);
  private rgb = new Uint8ClampedArray(N * 3);
  private trip: Trip | null = null;
  private t0 = 0;
  private turn = 0;
  on = false;
  constructor() {
    for (let i = 0; i < N * 4; i++) this.seed[i] = Math.random();
  }
  /** True once the picture behind is hidden, so nothing needs to be drawn there. */
  get covers() {
    return this.on && this.out === 0 && performance.now() - this.t0 > 750;
  }
  /** On its way, but not yet over the whole screen. */
  get rising() {
    return this.on && this.out === 0 && !this.covers;
  }
  /** Last work behind the picture, once the jobs are done. */
  before: () => Promise<void> = () => Promise.resolve();
  /** Shows the world while the jobs run. Resolves when all are done and there has been time to look. False if a job failed. */
  async run(trip: Trip, jobs: [string, Promise<unknown>][], least = 2600): Promise<boolean> {
    this.trip = trip;
    this.on = true;
    this.p = this.goal = 0;
    this.out = 0;
    this.t0 = performance.now();
    document.body.dataset.arrive = '1';
    $('#arriveKind').textContent = trip.kind;
    $('#arriveName').textContent = trip.name;
    $('#arriveFact').textContent = trip.fact;
    this.box.style.setProperty('--tone', trip.tint);
    this.box.hidden = false;
    this.box.classList.add('out');
    requestAnimationFrame(() => this.box.classList.remove('out'));
    void colour(trip.body).then((d) => {
      for (let i = 0; i < N; i++) {
        const y = 1 - ((i + 0.5) / N) * 2,
          a = i * 2.399963,
          u = (((a / (2 * Math.PI)) % 1) + 1) % 1,
          k = d
            ? (Math.min(127, Math.floor((0.5 - Math.asin(y) / Math.PI) * 128)) * 256 + Math.floor(u * 256)) *
              4
            : 0,
          m = trip.tint.split(' ').map(Number);
        const n = 0.75 + this.seed[i * 4 + 2] * 0.5;
        for (let c = 0; c < 3; c++) this.rgb[i * 3 + c] = d ? d.data[k + c] * 1.25 + 14 : m[c] * n;
      }
    });
    let done = 0,
      ok = true;
    const step = () => {
      const left = jobs.filter((j) => !(j as unknown as { ok?: boolean }).ok);
      $('#arriveStep').textContent = left.length ? `${left[0][0]}…` : 'Ready';
    };
    step();
    cancelAnimationFrame(this.raf);
    this.loop();
    const all = jobs.map((j) =>
      j[1]
        .then(
          (v) => {
            if (v === false) ok = false;
          },
          () => {
            ok = false;
          },
        )
        .finally(() => {
          (j as unknown as { ok?: boolean }).ok = true;
          done++;
          this.goal = Math.max(this.goal, 0.12 + (0.88 * done) / jobs.length);
          step();
        }),
    );
    await Promise.all([
      ...all,
      new Promise((r) => setTimeout(r, matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : least)),
    ]);
    if (ok) await this.before().catch(() => {});
    this.goal = 1;
    const t = performance.now();
    while (this.p < 0.985 && performance.now() - t < 1500) await new Promise((r) => setTimeout(r, 40));
    return ok;
  }
  /** Dives through the grains and lets the picture behind come forward. */
  leave() {
    if (!this.on || this.out) return;
    this.out = performance.now();
    this.box.classList.add('out');
    delete document.body.dataset.arrive;
    setTimeout(() => {
      this.on = false;
      this.out = 0;
      this.box.hidden = true;
      cancelAnimationFrame(this.raf);
    }, 760);
  }
  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const c = this.art,
      g = c.getContext('2d')!,
      S = c.width,
      now = performance.now(),
      dive = this.out ? (now - this.out) / 760 : 0;
    if (this.goal < 0.9) this.goal += (0.86 - this.goal) * 0.004;
    this.p += (this.goal - this.p) * 0.055;
    this.box.style.setProperty('--p', this.p.toFixed(3));
    this.turn += 0.0042 + dive * 0.02;
    g.clearRect(0, 0, S, S);
    const R = S * 0.33 * (1 + dive * dive * 5),
      t = (now - this.t0) / 1000,
      trip = this.trip!,
      base = trip.lon === undefined ? 0 : -(trip.lon * Math.PI) / 180 + Math.PI / 2,
      yaw =
        base +
        (1 - Math.min(1, this.p * 1.02)) * 3.4 +
        (trip.lon === undefined ? this.turn : Math.sin(t * 0.35) * 0.05),
      tilt = trip.lat === undefined ? 0.35 : ((trip.lat * Math.PI) / 180) * 0.55,
      ct = Math.cos(tilt),
      st = Math.sin(tilt),
      cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    const img = g.createImageData(S, S),
      D = img.data;
    const put = (x: number, y: number, r: number, gg: number, b: number, a: number, w: number) => {
      const X = x | 0,
        Y = y | 0;
      for (let j = 0; j < w; j++)
        for (let i = 0; i < w; i++) {
          const q = X + i,
            z = Y + j;
          if (q < 0 || z < 0 || q >= S || z >= S) continue;
          const k = (z * S + q) * 4;
          if (D[k + 3] > a) continue;
          D[k] = r;
          D[k + 1] = gg;
          D[k + 2] = b;
          D[k + 3] = a;
        }
    };
    const place = (x: number, y: number, z: number) => {
      const X = x * cy + z * sy,
        Z = -x * sy + z * cy,
        Y = y * ct - Z * st,
        W = y * st + Z * ct;
      return [X, Y, W];
    };
    for (let i = 0; i < N; i++) {
      const y = 1 - ((i + 0.5) / N) * 2,
        q = Math.sqrt(1 - y * y),
        a = i * 2.399963,
        s = this.seed,
        k = i * 4,
        late = s[k + 3] * 0.55,
        e0 = Math.min(1, Math.max(0, (this.p * 1.6 - late) / 0.75)),
        e = 1 - (1 - e0) ** 3;
      const sw = s[k] * 6.283 + t * (0.35 + s[k + 1] * 0.5),
        far = 1.25 + s[k + 1] * 0.75,
        dx = Math.cos(sw) * far,
        dz = Math.sin(sw) * far,
        dy = (s[k + 2] - 0.5) * 0.12;
      const [X, Y, Z] = place(-Math.cos(a) * q, y, Math.sin(a) * q);
      const [U, V, W] = [dx, dy * 1 - dz * 0.32, dz];
      const x3 = U + (X - U) * e,
        y3 = V + (Y - V) * e,
        z3 = W + (Z - W) * e;
      const lit = e > 0.98 ? Math.max(0.05, X * -0.45 + Y * 0.35 + Z * 0.82) : 0.75,
        vis = z3 > -0.05 || e < 0.9 ? 1 : 0.1;
      const m = i * 3;
      put(
        S / 2 + x3 * R,
        S / 2 - y3 * R,
        this.rgb[m] * lit,
        this.rgb[m + 1] * lit,
        this.rgb[m + 2] * lit,
        255 * vis * (1 - dive) * Math.min(1, t * 1.4),
        z3 > 0.35 ? 4 : 3,
      );
    }
    g.putImageData(img, 0, 0);
    g.lineWidth = 1.5;
    const al = (1 - dive) * Math.min(1, t);
    // Instruments: two rings that lock on, and the place itself
    for (const [r, len, sp] of [
      [1.22, 1.1, 0.5],
      [1.32, 0.5, -0.8],
    ]) {
      g.strokeStyle = `rgba(244,236,226,${0.34 * al})`;
      g.beginPath();
      const b = t * sp + this.p * 4;
      g.arc(S / 2, S / 2, S * 0.33 * r * (1 + dive), b, b + len + this.p * (6.283 - len));
      g.stroke();
    }
    if (trip.lat !== undefined && this.p > 0.55) {
      const la = (trip.lat * Math.PI) / 180,
        lo = (trip.lon! * Math.PI) / 180 + Math.PI,
        [X, Y, Z] = place(-Math.cos(lo) * Math.cos(la), Math.sin(la), Math.sin(lo) * Math.cos(la));
      if (Z > 0) {
        const x = S / 2 + X * R,
          y = S / 2 - Y * R,
          k = Math.min(1, (this.p - 0.55) * 3),
          f = (t * 0.7) % 1;
        g.strokeStyle = `rgba(255,178,120,${al * k})`;
        g.lineWidth = 2;
        g.beginPath();
        g.arc(x, y, 5, 0, 7);
        g.stroke();
        g.globalAlpha = 1 - f;
        g.beginPath();
        g.arc(x, y, 6 + f * 26, 0, 7);
        g.stroke();
        g.globalAlpha = 1;
        const L = (1 - k) * 90 + 16;
        g.beginPath();
        for (const [i, j] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          g.moveTo(x + i * L, y + j * L);
          g.lineTo(x + i * (L + 14), y + j * (L + 14));
        }
        g.stroke();
      }
    }
  };
}
