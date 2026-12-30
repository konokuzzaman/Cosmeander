import { PLANETS } from '../data/bodies';
import { daysSinceJ2000, planetPosition } from './astro';
import { Vector3 } from 'three';
import { KMS, lambert, type P3 } from './orbits';
import { flightFrom } from './odysseyui';
import type { Flight } from '../data/flights';

const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  o: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
) => {
  const n = Object.assign(document.createElement(tag), { textContent: text }, o);
  n.append(...kids);
  return n;
};
// Speed to leave from, or to be caught into, a low orbit: speed on that orbit and speed to escape from it, km/s
const LOW: Record<string, [number, number]> = {
  mercury: [2.95, 4.2],
  venus: [7.2, 10.2],
  earth: [7.78, 11.01],
  mars: [3.4, 4.85],
  jupiter: [42, 59.5],
  saturn: [25, 35.5],
  uranus: [15, 21.3],
  neptune: [16.5, 23.3],
  pluto: [0.8, 1.2],
};
const SPAN: Record<string, [number, number]> = {
    mercury: [60, 200],
    venus: [70, 260],
    mars: [110, 420],
    jupiter: [500, 1700],
    saturn: [900, 3000],
    uranus: [2000, 8000],
    neptune: [3500, 14000],
    pluto: [3500, 14000],
  },
  YEARS: Record<string, number> = {
    mercury: 1.2,
    venus: 3.3,
    mars: 4.6,
    jupiter: 3.4,
    saturn: 3.2,
    uranus: 3.2,
    neptune: 3.1,
    pluto: 3.1,
  };
const J0 = Date.UTC(2000, 0, 1, 12),
  at = (id: string, d: number): P3 => {
    const p = PLANETS.find((q) => q.id === id)!,
      v = planetPosition(p.el, p.rate, J0 + d * 864e5, new Vector3());
    return [v.x, -v.z, v.y];
  },
  speed = (id: string, d: number): P3 => {
    const a = at(id, d - 0.5),
      b = at(id, d + 0.5);
    return [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  };
export interface Trip {
  go: number;
  days: number;
  out: number;
  stop: number;
  v: P3;
  r: P3;
}
export function trip(
  to: string,
  go: number,
  days: number,
  a = at('earth', go),
  va = speed('earth', go),
): Trip | null {
  const b = at(to, go + days),
    vb = speed(to, go + days),
    s = lambert(a, b, days);
  if (!s) return null;
  const inf = (x: P3, y: P3) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) * KMS,
    i1 = inf(s.v1, va),
    i2 = inf(s.v2, vb),
    L = LOW.earth,
    M = LOW[to];
  return {
    go,
    days,
    out: Math.hypot(i1, L[1]) - L[0],
    stop: Math.hypot(i2, M[1]) - M[1] * 0.985,
    v: s.v1,
    r: a,
  };
}

/** Choose a day to leave and a time to travel; the colours show how much rocket it takes. */
export function planner(page: HTMLElement, fly: (f: Flight) => void, seen: (id: string) => void) {
  const NX = 150,
    NY = 96,
    W = 900,
    H = 520;
  let to = 'mars',
    grid: (Trip | null)[] = [],
    best: Trip | null = null,
    sel: Trip | null = null,
    first = 0,
    long = 0;
  const row = h('div', '', { className: 'row' }),
    cv = h('canvas', '', { className: 'play', width: W, height: H }),
    g = cv.getContext('2d')!,
    info = h('div', '', { className: 'plan' }),
    go = h('button', 'Fly it', { className: 'primary' }),
    top = h('button', 'Back to the best day');
  cv.style.cursor = 'crosshair';
  cv.setAttribute('aria-label', 'Chart of departure days and travel times');
  const cost = (t: Trip) => t.out + t.stop,
    name = () => PLANETS.find((p) => p.id === to)!.name,
    date = (d: number) =>
      new Date(J0 + d * 864e5).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
  const solve = () => {
    first = Math.floor(daysSinceJ2000(Date.now())) + 20;
    long = YEARS[to] * 365.25;
    const [a, b] = SPAN[to];
    grid = [];
    best = null;
    for (let i = 0; i < NX; i++) {
      const d = first + (i / (NX - 1)) * long,
        p = at('earth', d),
        v = speed('earth', d);
      for (let j = 0; j < NY; j++) {
        const t = trip(to, d, a + (j / (NY - 1)) * (b - a), p, v);
        grid.push(t);
        if (t && (!best || cost(t) < cost(best))) best = t;
      }
    }
    sel = best;
  };
  const shade = (x: number): [number, number, number] => {
    const S: [number, number, number][] = [
        [255, 236, 190],
        [250, 170, 90],
        [205, 80, 80],
        [105, 45, 110],
        [34, 26, 62],
        [14, 13, 26],
      ],
      k = Math.max(0, Math.min(0.999, x)) * 5,
      i = Math.floor(k),
      f = k - i;
    return S[i].map((c, q) => c + (S[i + 1][q] - c) * f) as [number, number, number];
  };
  const paint = () => {
    const im = new ImageData(NX, NY),
      lo = cost(best!);
    for (let i = 0; i < NX; i++)
      for (let j = 0; j < NY; j++) {
        const t = grid[i * NY + j],
          c = t ? shade(Math.log(cost(t) / lo) / 1.35) : [14, 13, 26],
          o = ((NY - 1 - j) * NX + i) * 4;
        im.data.set([c[0], c[1], c[2], 255], o);
      }
    const s = document.createElement('canvas');
    s.width = NX;
    s.height = NY;
    s.getContext('2d')!.putImageData(im, 0, 0);
    const L = 74,
      B = 44;
    g.fillStyle = '#0a090c';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(s, L, 0, W - L, H - B);
    g.fillStyle = 'rgba(255,255,255,.72)';
    g.font = '15px system-ui';
    g.textAlign = 'center';
    for (let k = 0; k <= 4; k++)
      g.fillText(
        new Date(J0 + (first + ((k + 0.5) / 5) * long) * 864e5).toLocaleDateString('en-GB', {
          month: 'short',
          year: 'numeric',
        }),
        L + ((k + 0.5) / 5) * (W - L),
        H - 16,
      );
    g.textAlign = 'right';
    const [a, b] = SPAN[to];
    for (let k = 0; k <= 4; k++) {
      const d = a + ((k + 0.5) / 5) * (b - a);
      g.fillText(
        d < 700 ? `${Math.round(d)} d` : `${(d / 365.25).toFixed(1)} y`,
        L - 10,
        (H - B) * (1 - (k + 0.5) / 5) + 5,
      );
    }
    const mark = (t: Trip, c: string, r: number) => {
      const x = L + ((t.go - first) / long) * (W - L),
        y = (H - B) * (1 - (t.days - a) / (b - a));
      g.strokeStyle = c;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.stroke();
      g.beginPath();
      g.moveTo(x, y - r - 9);
      g.lineTo(x, y - r);
      g.moveTo(x, y + r);
      g.lineTo(x, y + r + 9);
      g.moveTo(x - r - 9, y);
      g.lineTo(x - r, y);
      g.moveTo(x + r, y);
      g.lineTo(x + r + 9, y);
      g.stroke();
    };
    mark(best!, 'rgba(20,14,10,.55)', 6);
    if (sel) mark(sel, '#fff', 9);
    if (sel) {
      const c = cost(sel),
        k = c / lo,
        fuel = 1 - Math.exp(-c / 3.7);
      info.replaceChildren(
        h(
          'p',
          '',
          {},
          h('b', `Leave on ${date(sel.go)}, arrive on ${date(sel.go + sel.days)}`),
          ` after ${sel.days < 700 ? `${Math.round(sel.days)} days` : `${(sel.days / 365.25).toFixed(1)} years`}.`,
        ),
        h(
          'p',
          `Leaving low Earth orbit takes ${sel.out.toFixed(1)} km/s. Being caught by ${name()} takes ${sel.stop.toFixed(1)} km/s more.`,
        ),
        h(
          'p',
          `${k < 1.03 ? 'This is the cheapest way.' : k < 1.35 ? 'A little dearer than the best day.' : k < 2 ? 'You pay a lot for this day.' : 'No rocket of today could do this.'} With a good chemical engine, ${(fuel * 100).toFixed(fuel > 0.985 ? 1 : 0)}% of your ship in orbit would have to be fuel.${['saturn', 'uranus', 'neptune', 'pluto'].includes(to) ? ' That is why real ships let Jupiter push them.' : ''}`,
        ),
      );
    }
  };
  const pick = (e: PointerEvent) => {
    if (e.type === 'pointermove' && !e.buttons) return;
    const b = cv.getBoundingClientRect(),
      x = ((e.clientX - b.left) / b.width) * W,
      y = ((e.clientY - b.top) / b.height) * H,
      [a, c] = SPAN[to],
      d = first + Math.max(0, Math.min(1, (x - 74) / (W - 74))) * long,
      t = a + Math.max(0, Math.min(1, 1 - y / (H - 44))) * (c - a);
    sel = trip(to, d, t) ?? sel;
    paint();
  };
  cv.onpointerdown = cv.onpointermove = pick;
  for (const id of Object.keys(SPAN))
    row.append(
      h('button', PLANETS.find((p) => p.id === id)!.name, {
        onclick: (e) => {
          to = id;
          for (const n of row.children) n.setAttribute('aria-pressed', String(n === e.currentTarget));
          solve();
          paint();
        },
      }),
    );
  row.children[2].setAttribute('aria-pressed', 'true');
  top.onclick = () => {
    sel = best;
    paint();
  };
  go.onclick = () => {
    if (!sel) return;
    seen('done:planned');
    fly(flightFrom(name(), 'earth', to, sel.go, sel.days, sel.r, sel.v));
  };
  page.append(
    h('h2', 'Plan your own mission'),
    h(
      'p',
      'Where do you want to go? Bright means easy. Press anywhere in the chart to choose your day and your travel time.',
    ),
    row,
    cv,
    info,
    h('div', '', { className: 'row' }, go, top),
    h(
      'p',
      'From left to right: the day you leave. From bottom to top: how long you travel. Real planet positions, one engine burn at each end, no push from other planets.',
      { className: 'soft' },
    ),
  );
  solve();
  paint();
}
