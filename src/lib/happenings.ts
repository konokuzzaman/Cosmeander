/** Things that really happen outside a spacecraft, one now and then while the rocket is under way. */
export interface Happening {
  id: string;
  name: string;
  text: string;
  zone: [number, number];
  secs: number;
}
export const HAPPENINGS: Happening[] = [
  {
    id: 'flare',
    name: 'Solar flare',
    text: 'The Sun has just thrown out a burst of X-rays. They need eight minutes to reach Earth. The slower cloud of gas that may follow needs one to three days.',
    zone: [0, 2.4],
    secs: 7,
  },
  {
    id: 'cosmic',
    name: 'Cosmic rays',
    text: 'Those flashes are not outside. They are in your eyes. Single atoms from exploded stars pass right through your head. Apollo crews saw them too.',
    zone: [0, 90],
    secs: 9,
  },
  {
    id: 'dust',
    name: 'A grain of dust',
    text: 'Tock! A grain smaller than sand hit the hull, at more than 20 km every second. Shields with two walls break such grains into powder.',
    zone: [0.3, 90],
    secs: 3,
  },
  {
    id: 'stream',
    name: 'The trail of a comet',
    text: 'You are crossing the path of an old comet. When Earth flies through such a trail, people see a night of shooting stars.',
    zone: [0.4, 3.5],
    secs: 11,
  },
  {
    id: 'burst',
    name: 'A gamma-ray burst',
    text: 'That flash came from another galaxy. A giant star fell into a black hole there, billions of years ago. Satellites notice about one each day.',
    zone: [0.2, 90],
    secs: 6,
  },
  {
    id: 'wind',
    name: 'Gust of solar wind',
    text: 'The Sun always blows. Its wind is thinner than any vacuum on Earth, yet it races past you at 400 km a second.',
    zone: [0, 6],
    secs: 8,
  },
  {
    id: 'silence',
    name: 'Far from home',
    text: 'Radio calls to Earth now take so long that you can no longer have a conversation. You send letters instead.',
    zone: [4, 90],
    secs: 6,
  },
];
/** Draws the happenings on a clear sheet over the picture. */
export class Happenings {
  private cv = document.createElement('canvas');
  private q = this.cv.getContext('2d')!;
  private wait = 22;
  private now: Happening | null = null;
  private t = 0;
  private seen = new Set<string>();
  private bits: { x: number; y: number; a: number; l: number; t: number; w: number }[] = [];
  private at = [0.5, 0.5];
  private dirty = false;
  /** How much brighter the Sun is at this moment. */ glow = 1;
  shake = 0;
  constructor(
    host: HTMLElement,
    private tell: (h: Happening) => void,
    private sound: (id: string) => void,
  ) {
    this.cv.className = 'happen';
    this.cv.setAttribute('aria-hidden', 'true');
    host.after(this.cv);
  }
  play(id: string) {
    const h = HAPPENINGS.find((x) => x.id === id);
    if (h) this.begin(h);
  }
  private begin(h: Happening) {
    this.now = h;
    this.t = 0;
    this.seen.add(h.id);
    this.tell(h);
    this.sound(h.id);
    const R = Math.random;
    this.at = [0.18 + R() * 0.64, 0.12 + R() * 0.4];
    this.bits = Array.from(
      { length: h.id === 'cosmic' ? 16 : h.id === 'stream' ? 90 : h.id === 'wind' ? 60 : 0 },
      () => ({ x: R(), y: R(), a: R() * 6.283, l: R(), t: R() * h.secs * 0.85, w: R() }),
    );
  }
  stop() {
    this.now = null;
    this.glow = 1;
    this.shake = 0;
    this.wait = 22;
    if (this.dirty) {
      this.q.clearRect(0, 0, this.cv.width, this.cv.height);
      this.dirty = false;
    }
  }
  update(dt: number, on: boolean, au: number, quiet: boolean) {
    if (!on) {
      if (this.now || this.dirty) this.stop();
      return;
    }
    if (!this.now) {
      this.glow += (1 - this.glow) * Math.min(1, dt * 2);
      if (quiet || (this.wait -= dt) > 0) return;
      const fit = HAPPENINGS.filter((h) => au >= h.zone[0] && au <= h.zone[1]),
        fresh = fit.filter((h) => !this.seen.has(h.id));
      if (!fresh.length) fit.forEach((h) => this.seen.delete(h.id));
      const pool = fresh.length ? fresh : fit;
      if (!pool.length) return;
      this.wait = 28 + Math.random() * 26;
      this.begin(pool[Math.floor(Math.random() * pool.length)]);
      return;
    }
    const h = this.now,
      q = this.q,
      W = innerWidth,
      H = innerHeight;
    this.t += dt;
    const t = this.t,
      k = t / h.secs;
    if (this.cv.width !== W || this.cv.height !== H) {
      this.cv.width = W;
      this.cv.height = H;
    }
    q.clearRect(0, 0, W, H);
    this.dirty = true;
    if (k >= 1) {
      this.now = null;
      return;
    }
    if (h.id === 'flare') this.glow = 1 + 0.55 * Math.min(1, t * 2.5) * Math.exp(-t * 0.55);
    this.shake = h.id === 'dust' ? Math.exp(-t * 7) : 0;
    q.globalCompositeOperation = 'lighter';
    q.lineCap = 'round';
    if (h.id === 'cosmic')
      for (const b of this.bits) {
        const s = t - b.t;
        if (s < 0 || s > 0.32) continue;
        const f = 1 - s / 0.32,
          x = b.x * W,
          y = b.y * H,
          l = 8 + b.l * b.l * 170,
          g = q.createLinearGradient(x, y, x + Math.cos(b.a) * l, y + Math.sin(b.a) * l);
        g.addColorStop(0, 'rgba(210,225,255,0)');
        g.addColorStop(0.5, `rgba(225,235,255,${0.75 * f})`);
        g.addColorStop(1, 'rgba(210,225,255,0)');
        q.strokeStyle = g;
        q.lineWidth = 1 + b.w * 1.6;
        q.beginPath();
        q.moveTo(x, y);
        q.lineTo(x + Math.cos(b.a) * l, y + Math.sin(b.a) * l);
        q.stroke();
      }
    if (h.id === 'stream' || h.id === 'wind') {
      const env = Math.sin(Math.PI * k),
        X = W / 2,
        Y = H * 0.46;
      for (const b of this.bits) {
        const life = h.id === 'wind' ? 1.6 : 1.1,
          s = ((t + b.t) % life) / life,
          r = (0.06 + s * s * 0.9) * W * (0.6 + b.l * 0.6),
          len = (h.id === 'wind' ? 0.1 : 0.02) * r;
        const cx = X + Math.cos(b.a) * r,
          cy = Y + Math.sin(b.a) * r * 0.75;
        q.strokeStyle =
          h.id === 'wind'
            ? `rgba(255,214,160,${0.1 * env * s})`
            : `rgba(230,240,255,${0.6 * env * s * (0.3 + b.w)})`;
        q.lineWidth = h.id === 'wind' ? 1.4 : 0.8 + 1.4 * s * b.w;
        q.beginPath();
        q.moveTo(cx, cy);
        q.lineTo(cx + Math.cos(b.a) * len, cy + Math.sin(b.a) * len * 0.75);
        q.stroke();
      }
    }
    if (h.id === 'burst') {
      const x = this.at[0] * W,
        y = this.at[1] * H,
        f = Math.min(1, t * 6) * Math.exp(-t * 1.1) * (0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17)),
        r = 26 + 90 * f,
        g = q.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${f})`);
      g.addColorStop(0.08, `rgba(200,215,255,${0.7 * f})`);
      g.addColorStop(0.35, `rgba(120,130,255,${0.14 * f})`);
      g.addColorStop(1, 'rgba(90,90,255,0)');
      q.fillStyle = g;
      q.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
}
