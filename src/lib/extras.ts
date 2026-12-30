import { moonmonth, radio, suit, sunset, weather } from './extras4';
import { ELEMENTS, MADE_OF, ORIGINS, type Element, type Origin } from '../data/elements';

/** The hands-on pages: elements, gravity, impacts, you in space, and what is coming up. Loaded only when opened. */
export type Extra =
  | 'suit'
  | 'sunset'
  | 'weather'
  | 'radio'
  | 'moonmonth'
  | 'elements'
  | 'gravity'
  | 'crater'
  | 'you'
  | 'coming'
  | 'galaxies'
  | 'drop'
  | 'travel'
  | 'light'
  | 'transit'
  | 'listen'
  | 'plan'
  | 'slit'
  | 'chaos'
  | 'cannon'
  | 'spectrum';
import { galaxyPage } from './galaxypage';
import { planner } from './planner';
import type { Flight } from '../data/flights';
import { cannon, chaos, slit, spectrum } from './extras3';
import { drop, travel, light, transit, listen, type Topic } from './extras2';
export interface Api {
  deep: (id: string) => void;
  story: (id: string) => void;
  seen: (id: string) => void;
  fly: (f: Flight) => void;
}

type Kid = Node | string;
function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, unknown> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) (n as unknown as Record<string, unknown>)[k] = v;
    else if (k === 'class') n.className = String(v);
    else n.setAttribute(k, String(v));
  }
  n.append(...kids);
  return n;
}
const say = (v: number, d = 3) =>
  v >= 1e12
    ? `${+(v / 1e12).toPrecision(d)} trillion`
    : v >= 1e9
      ? `${+(v / 1e9).toPrecision(d)} billion`
      : v >= 1e6
        ? `${+(v / 1e6).toPrecision(d)} million`
        : v >= 1000
          ? Math.round(+v.toPrecision(Math.max(d, 3))).toLocaleString('en')
          : String(+v.toPrecision(d));

let box: HTMLDialogElement | null = null,
  stop: (() => void) | null = null;
/** Any other page in the same window. */
export function openPage(kind: string, run: (p: HTMLElement) => () => void) {
  if (!box) make();
  stop?.();
  const close = h('button', { class: 'shut', onclick: () => box!.close() }, 'Close'),
    body = h('div', { class: 'page' });
  box!.dataset.kind = kind;
  box!.replaceChildren(close, body);
  if (!box!.open) box!.showModal();
  body.tabIndex = -1;
  body.focus({ preventScroll: true });
  box!.scrollTop = 0;
  stop = run(body);
}
function make() {
  box = h('dialog', { id: 'extra' });
  document.body.append(box);
  box.addEventListener('close', () => {
    stop?.();
    stop = null;
    box!.replaceChildren();
  });
  box.onclick = (e) => {
    if (e.target === box) box!.close();
  };
}
export function openExtra(kind: Extra, api: Api, topic: Topic = {}) {
  if (!box) make();
  stop?.();
  stop = null;
  const close = h('button', { class: 'shut', onclick: () => box!.close() }, 'Close'),
    body = h('div', { class: 'page' });
  box!.dataset.kind = kind;
  box!.replaceChildren(close, body);
  if (!box!.open) box!.showModal();
  body.tabIndex = -1;
  body.focus({ preventScroll: true });
  box!.scrollTop = 0;
  const go = (id: string) => {
    box!.close();
    api.story(id);
  };
  api.seen(`extra:${kind}`);
  stop =
    ({
      suit: (p: HTMLElement) => suit(p, topic),
      sunset: (p: HTMLElement) => sunset(p, topic),
      weather: (p: HTMLElement) => weather(p, topic),
      radio: (p: HTMLElement) => radio(p, topic),
      moonmonth,
      slit,
      chaos,
      cannon,
      spectrum,
      plan: (p: HTMLElement) =>
        planner(
          p,
          (f) => {
            box!.close();
            api.fly(f);
          },
          api.seen,
        ),
      drop: (p: HTMLElement) => drop(p, topic),
      travel: (p: HTMLElement) => travel(p, topic),
      light,
      transit: (p: HTMLElement) => transit(p, topic),
      listen: (p: HTMLElement) => listen(p, topic),
      elements,
      gravity,
      crater,
      you,
      coming,
      galaxies: (p: HTMLElement) =>
        galaxyPage(p, (id) => {
          box!.close();
          api.deep(id);
        }),
    }[kind](body, go) as (() => void) | undefined) ?? null;
}

// --- elements ---------------------------------------------------------------
function elements(page: HTMLElement, go: (id: string) => void) {
  const grid = h('div', { class: 'ptable', role: 'group', 'aria-label': 'Table of the elements' }),
    card = h('div', { class: 'ecard', 'aria-live': 'polite' }),
    key = h('div', { class: 'ekey' }),
    modes = h('div', { class: 'row' }),
    note = h('p', { class: 'soft' });
  let mode = 'origin',
    only: Origin | null = null;
  const cells = new Map<Element, HTMLElement>();
  const pick = (e: Element) => {
    for (const [x, n] of cells) n.setAttribute('aria-current', String(x === e));
    const o = e.from.map((c) => ORIGINS[c]);
    const parts = Object.values(MADE_OF)
      .map((m) => [m.name, m.of[e.sym]] as const)
      .filter((x) => x[1]);
    card.replaceChildren(
      h('p', { class: 'big', style: `color:${o[0].color}` }, e.sym, h('small', {}, String(e.n))),
      h(
        'div',
        {},
        h('h3', {}, e.name),
        h('p', {}, e.fact),
        h(
          'p',
          { class: 'soft' },
          h('b', {}, o[0].name),
          `. ${o[0].text}`,
          ...(o.length > 1
            ? [
                ` Also from: ${o
                  .slice(1)
                  .map((x) => x.name.toLowerCase())
                  .join(', ')
                  .replace('the big bang', 'the Big Bang')}.`,
              ]
            : []),
        ),
        ...(parts.length
          ? [
              h(
                'p',
                { class: 'soft' },
                parts.map(([k, v]) => `${k}: ${v < 0.001 ? 'a trace' : `${v}%`}`).join('. ') + '.',
              ),
            ]
          : []),
        ...(o[0].story
          ? [h('button', { class: 'primary', onclick: () => go(o[0].story!) }, 'Watch how it was made')]
          : []),
      ),
    );
  };
  const paint = () => {
    const m = MADE_OF[mode];
    for (const [e, n] of cells) {
      const c = ORIGINS[e.from[0]].color,
        d = ORIGINS[e.from[1] ?? e.from[0]].color;
      let k = 1;
      if (m) {
        const v = m.of[e.sym] ?? 0;
        k = v ? 0.25 + 0.75 * Math.max(0, Math.min(1, (Math.log10(v) + 3) / 4.5)) : 0;
      } else if (only) k = e.from[0] === only ? 1 : e.from.includes(only) ? 0.5 : 0;
      n.style.background = k ? `linear-gradient(135deg, ${c} 60%, ${d} 60%)` : 'rgb(255 255 255 / .05)';
      n.style.opacity = String(k ? 0.35 + 0.65 * k : 0.55);
      n.style.color = k ? '#140c08' : 'var(--dim)';
      const s = n.querySelector('small')!;
      s.textContent = m
        ? m.of[e.sym]
          ? m.of[e.sym] < 0.01
            ? '<0.01%'
            : `${m.of[e.sym]}%`
          : ''
        : String(e.n);
    }
    note.textContent = m
      ? `${m.note} Colours still show where each element was made.`
      : 'A cell with two colours has two important sources. Which share comes from where is still being worked out, mostly for the heavy ones.';
    for (const b of modes.children)
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.m === mode));
    for (const b of key.children)
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.o === only));
  };
  for (const e of ELEMENTS) {
    const n = h(
      'button',
      {
        style: `grid-column:${e.col};grid-row:${e.row}`,
        title: e.name,
        'aria-label': e.name,
        onclick: () => pick(e),
      },
      h('small', {}),
      e.sym,
    );
    cells.set(e, n);
    grid.append(n);
  }
  grid.onkeydown = (ev) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key];
    if (!d) return;
    const at = [...cells].find(([, n]) => n === document.activeElement)?.[0];
    if (!at) return;
    ev.preventDefault();
    for (let i = 1; i < 18; i++) {
      const q = ELEMENTS.find((e) => e.col === at.col + d[0] * i && e.row === at.row + d[1] * i);
      if (q) {
        cells.get(q)!.focus();
        pick(q);
        break;
      }
    }
  };
  for (const [id, name] of [
    ['origin', 'Where they were made'],
    ...Object.entries(MADE_OF).map(([k, v]) => [k, v.name]),
  ])
    modes.append(
      h(
        'button',
        {
          'data-m': id,
          onclick: () => {
            mode = id;
            paint();
          },
        },
        name,
      ),
    );
  for (const [id, o] of Object.entries(ORIGINS))
    key.append(
      h(
        'button',
        {
          'data-o': id,
          style: `--c:${o.color}`,
          onclick: () => {
            only = only === id ? null : (id as Origin);
            mode = 'origin';
            paint();
          },
        },
        o.name,
      ),
    );
  page.append(
    h('h2', {}, 'You are made of stars'),
    h('p', {}, 'Every atom was made somewhere. Choose one to see where.'),
    modes,
    h('div', { class: 'pwrap' }, grid),
    key,
    note,
    card,
  );
  paint();
  pick(ELEMENTS[78]);
}

// --- gravity ----------------------------------------------------------------
interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  m: number;
  r: number;
  c: string;
  hole?: boolean;
  path: number[];
  dead?: boolean;
}
function gravity(page: HTMLElement) {
  const cv = h('canvas', { class: 'play', tabindex: '0', 'aria-label': 'Space to throw planets into' }),
    g = cv.getContext('2d')!,
    info = h('p', { class: 'soft' });
  let balls: Ball[] = [],
    dust = new Float32Array(0),
    kind = 'planet',
    run = true,
    speed = 1,
    trails = true,
    zoom = 1,
    raf = 0,
    last = 0,
    eaten = 0,
    W = 0,
    H = 0;
  const G = 900;
  const KIND: Record<string, { name: string; m: number; r: number; c: string }> = {
    planet: { name: 'Planet', m: 0.6, r: 5, c: '#7fb4ff' },
    giant: { name: 'Giant planet', m: 14, r: 10, c: '#e8b98a' },
    star: { name: 'Star', m: 900, r: 20, c: '#ffd58a' },
    hole: { name: 'Black hole', m: 5200, r: 13, c: '#000' },
  };
  const COL = ['#7fb4ff', '#8fe0e0', '#7ed49a', '#e88a9a', '#c9a2ff', '#f0a068'];
  const add = (k: string, x: number, y: number, vx = 0, vy = 0, over: Partial<Ball> = {}) => {
    const q = KIND[k];
    const b: Ball = {
      x,
      y,
      vx,
      vy,
      ax: 0,
      ay: 0,
      m: q.m,
      r: q.r,
      c: k === 'planet' ? COL[balls.length % COL.length] : q.c,
      hole: k === 'hole',
      path: [],
      ...over,
    };
    balls.push(b);
    return b;
  };
  const orbit = (k: string, r: number, a: number, M: number, over: Partial<Ball> = {}) => {
    const v = Math.sqrt((G * M) / r);
    return add(k, r * Math.cos(a), r * Math.sin(a), -v * Math.sin(a), v * Math.cos(a), over);
  };
  const swarm = (n: number, r0: number, r1: number, M: number, cx = 0, cy = 0, cvx = 0, cvy = 0, at = 0) => {
    for (let i = at; i < at + n; i++) {
      const r = r0 + (r1 - r0) * Math.sqrt(Math.random()),
        a = Math.random() * 6.283,
        v = Math.sqrt((G * M) / r);
      dust.set(
        [cx + r * Math.cos(a), cy + r * Math.sin(a), cvx - v * Math.sin(a), cvy + v * Math.cos(a)],
        i * 4,
      );
    }
  };
  const PRE: Record<string, [string, string, () => void]> = {
    sun: [
      'A solar system',
      'Inner planets race, outer ones crawl. Kepler found that rule 400 years ago.',
      () => {
        add('star', 0, 0);
        for (const [i, r] of [70, 105, 145, 195, 270].entries())
          orbit(i === 3 ? 'giant' : 'planet', r, i * 2.1, 900);
      },
    ],
    two: [
      'Two suns',
      'About half of all Sun-like stars have a partner. A planet can circle both, if it stays far enough out.',
      () => {
        const d = 55,
          m = 900,
          v = Math.sqrt((G * m) / (4 * d));
        add('star', -d, 0, 0, -v);
        add('star', d, 0, 0, v, { c: '#ff9d6b', r: 16 });
        orbit('planet', 235, 1, 1800);
        orbit('planet', 300, 3, 1800);
      },
    ],
    eight: [
      'Dance of three',
      'Three equal stars on one path shaped like an 8. It was found by computer in 1993, and no one has seen one in the sky.',
      () => {
        const s = 120,
          m = 900,
          k = Math.sqrt((G * m) / s),
          p = [0.97000436, -0.24308753],
          v = [-0.93240737, -0.86473146];
        add('star', p[0] * s, p[1] * s, (-v[0] / 2) * k, (-v[1] / 2) * k, { c: '#8fbcff', r: 11 });
        add('star', -p[0] * s, -p[1] * s, (-v[0] / 2) * k, (-v[1] / 2) * k, { c: '#ffb27a', r: 11 });
        add('star', 0, 0, v[0] * k, v[1] * k, { c: '#9fe3b0', r: 11 });
      },
    ],
    chaos: [
      'Chaos',
      'The same rules, but no pattern. A change smaller than a hair gives a new ending every time.',
      () => {
        for (let i = 0; i < 6; i++) {
          const a = i * 1.047 + Math.random() * 0.4,
            r = 110 + Math.random() * 90;
          add('star', r * Math.cos(a), r * Math.sin(a), -Math.sin(a) * 42, Math.cos(a) * 42, {
            m: 420,
            r: 13,
            c: ['#ffd58a', '#8fbcff', '#ff9d6b'][i % 3],
          });
        }
      },
    ],
    disc: [
      'Feed a black hole',
      'Dust that comes too close is swallowed. The rest just goes round: a black hole does not suck things in from afar.',
      () => {
        add('hole', 0, 0);
        dust = new Float32Array(2400 * 4);
        swarm(2400, 40, 300, 5200);
      },
    ],
    galaxies: [
      'Crash two galaxies',
      'Stars almost never hit each other. Gravity still pulls out long tails, as in the real Antennae galaxies.',
      () => {
        const m = 2600;
        add('hole', -190, -70, 38, 22, { m, r: 6 });
        add('hole', 190, 70, -38, -22, { m, r: 6 });
        dust = new Float32Array(2600 * 4);
        swarm(1300, 14, 125, m, -190, -70, 38, 22);
        swarm(1300, 14, 125, m, 190, 70, -38, -22, 1300);
      },
    ],
  };
  let now = 'sun';
  const presets = h('div', { class: 'row' }),
    kinds = h('div', { class: 'row' }, h('span', { class: 'soft' }, 'Throw a'));
  const load = (id: string) => {
    now = id;
    balls = [];
    dust = new Float32Array(0);
    eaten = 0;
    zoom = 1;
    PRE[id][2]();
    acc();
    info.textContent = PRE[id][1];
    for (const b of presets.children)
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.p === id));
  };
  for (const [id, p] of Object.entries(PRE))
    presets.append(h('button', { 'data-p': id, onclick: () => load(id) }, p[0]));
  for (const [id, k] of Object.entries(KIND))
    kinds.append(
      h(
        'button',
        {
          'data-k': id,
          'aria-pressed': String(id === kind),
          onclick: () => {
            kind = id;
            for (const b of kinds.querySelectorAll('button'))
              b.setAttribute('aria-pressed', String(b.dataset.k === id));
          },
        },
        k.name,
      ),
    );
  function acc() {
    for (const b of balls) b.ax = b.ay = 0;
    for (let i = 0; i < balls.length; i++)
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i],
          b = balls[j],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d2 = dx * dx + dy * dy + 9,
          f = G / (d2 * Math.sqrt(d2));
        a.ax += dx * f * b.m;
        a.ay += dy * f * b.m;
        b.ax -= dx * f * a.m;
        b.ay -= dy * f * a.m;
      }
  }
  function step(dt: number) {
    for (const b of balls) {
      b.vx += (b.ax * dt) / 2;
      b.vy += (b.ay * dt) / 2;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    acc();
    for (const b of balls) {
      b.vx += (b.ax * dt) / 2;
      b.vy += (b.ay * dt) / 2;
    }
    for (let i = 0; i < balls.length; i++)
      for (let j = i + 1; j < balls.length; j++) {
        let a = balls[i],
          b = balls[j];
        if (a.dead || b.dead) continue;
        if (Math.hypot(a.x - b.x, a.y - b.y) < Math.max(a.r, b.r) * 0.9 + Math.min(a.r, b.r) * 0.3) {
          if (b.m > a.m || (b.hole && !a.hole)) [a, b] = [b, a];
          const m = a.m + b.m;
          a.vx = (a.vx * a.m + b.vx * b.m) / m;
          a.vy = (a.vy * a.m + b.vy * b.m) / m;
          a.x = (a.x * a.m + b.x * b.m) / m;
          a.y = (a.y * a.m + b.y * b.m) / m;
          a.r = a.hole ? a.r * Math.cbrt(m / a.m) : Math.min(46, Math.cbrt(a.r ** 3 + b.r ** 3));
          a.m = m;
          b.dead = true;
        }
      }
    if (balls.some((b) => b.dead)) {
      balls = balls.filter((b) => !b.dead);
      acc();
    }
    for (let i = 0; i < dust.length; i += 4) {
      let x = dust[i],
        y = dust[i + 1],
        ax = 0,
        ay = 0;
      if (x > 1e8) continue;
      for (const b of balls) {
        if (b.m < 5) continue;
        const dx = b.x - x,
          dy = b.y - y,
          d2 = dx * dx + dy * dy + 16,
          f = (G * b.m) / (d2 * Math.sqrt(d2));
        ax += dx * f;
        ay += dy * f;
        if (d2 < b.r * b.r * 0.8 + 16) {
          dust[i] = x = 1e9;
          eaten++;
          break;
        }
      }
      if (x > 1e8) continue;
      dust[i + 2] += ax * dt;
      dust[i + 3] += ay * dt;
      dust[i] += dust[i + 2] * dt;
      dust[i + 1] += dust[i + 3] * dt;
    }
  }
  let from: [number, number] | null = null,
    to: [number, number] = [0, 0];
  const pos = (e: PointerEvent): [number, number] => {
    const b = cv.getBoundingClientRect();
    return [(e.clientX - b.left - b.width / 2) / zoom, (e.clientY - b.top - b.height / 2) / zoom];
  };
  cv.onpointerdown = (e) => {
    from = to = pos(e);
    cv.setPointerCapture(e.pointerId);
  };
  cv.onpointermove = (e) => {
    if (from) to = pos(e);
  };
  cv.onpointercancel = () => {
    from = null;
  };
  cv.onpointerup = () => {
    if (!from) return;
    if (balls.length < 60) {
      add(kind, from[0], from[1], (from[0] - to[0]) * 1.6, (from[1] - to[1]) * 1.6);
      acc();
    }
    from = null;
  };
  cv.onwheel = (e) => {
    e.preventDefault();
    zoom = Math.min(3, Math.max(0.25, zoom * Math.exp(-e.deltaY * 0.001)));
  };
  const draw = () => {
    const pr = Math.min(devicePixelRatio, 2),
      b0 = cv.getBoundingClientRect();
    if (W !== b0.width || H !== b0.height) {
      W = b0.width;
      H = b0.height;
      cv.width = W * pr;
      cv.height = H * pr;
    }
    const base = Math.min(1, Math.min(W, H * 1.3) / 700) * zoom;
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    g.translate(W / 2, H / 2);
    g.scale(zoom, zoom);
    void base;
    g.globalCompositeOperation = 'lighter';
    if (dust.length) {
      g.fillStyle = now === 'galaxies' ? 'rgb(170 195 255 / .75)' : 'rgb(255 190 130 / .75)';
      for (let i = 0; i < dust.length; i += 4)
        if (dust[i] < 1e8) g.fillRect(dust[i], dust[i + 1], 1.3 / zoom, 1.3 / zoom);
    }
    if (trails)
      for (const b of balls) {
        const p = b.path;
        g.strokeStyle = b.hole ? '#f0a068' : b.c;
        g.lineWidth = 1.4 / zoom;
        for (let s = 0; s < 6; s++) {
          const n = p.length / 2,
            a = Math.floor((n * s) / 6),
            z = Math.min(n - 1, Math.floor((n * (s + 1)) / 6));
          if (z <= a) continue;
          g.globalAlpha = 0.08 + s * 0.11;
          g.beginPath();
          g.moveTo(p[a * 2], p[a * 2 + 1]);
          for (let i = a + 1; i <= z; i++) g.lineTo(p[i * 2], p[i * 2 + 1]);
          g.stroke();
        }
      }
    g.globalAlpha = 1;
    for (const b of balls) {
      if (b.m > 100 && !b.hole) {
        const q = g.createRadialGradient(b.x, b.y, b.r * 0.4, b.x, b.y, b.r * 4);
        q.addColorStop(0, `${b.c}99`);
        q.addColorStop(1, `${b.c}00`);
        g.fillStyle = q;
        g.beginPath();
        g.arc(b.x, b.y, b.r * 4, 0, 7);
        g.fill();
      }
    }
    g.globalCompositeOperation = 'source-over';
    for (const b of balls) {
      if (b.hole) {
        g.fillStyle = '#000';
        g.strokeStyle = '#ffbe85';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, 7);
        g.fill();
        g.stroke();
        continue;
      }
      const q = g.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.35, 0, b.x, b.y, b.r);
      q.addColorStop(0, '#fff');
      q.addColorStop(0.45, b.c);
      q.addColorStop(1, b.m > 100 ? b.c : '#1a1a2a');
      g.fillStyle = q;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 7);
      g.fill();
    }
    if (from) {
      g.strokeStyle = '#f4ece2';
      g.lineWidth = 1.5 / zoom;
      g.setLineDash([5 / zoom, 5 / zoom]);
      g.beginPath();
      g.moveTo(...to);
      g.lineTo(...from);
      g.stroke();
      g.setLineDash([]); // where it would go
      const t = { x: from[0], y: from[1], vx: (from[0] - to[0]) * 1.6, vy: (from[1] - to[1]) * 1.6 };
      g.fillStyle = '#f0a068';
      for (let i = 0; i < 420; i++) {
        let ax = 0,
          ay = 0;
        for (const b of balls) {
          const dx = b.x - t.x,
            dy = b.y - t.y,
            d2 = dx * dx + dy * dy + 9,
            f = (G * b.m) / (d2 * Math.sqrt(d2));
          ax += dx * f;
          ay += dy * f;
        }
        t.vx += ax / 120;
        t.vy += ay / 120;
        t.x += t.vx / 120;
        t.y += t.vy / 120;
        if (i % 6 === 0) {
          g.globalAlpha = 1 - i / 440;
          g.beginPath();
          g.arc(t.x, t.y, 1.5 / zoom, 0, 7);
          g.fill();
        }
      }
      g.globalAlpha = 1;
    }
    g.setTransform(pr, 0, 0, pr, 0, 0);
    if (eaten) {
      g.fillStyle = 'rgb(244 236 226 / .8)';
      g.font = "14px 'Hanken Grotesk Variable', sans-serif";
      g.fillText(`Swallowed: ${eaten}`, 14, H - 14);
    }
  };
  let tick = 0;
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.033, (t - last) / 1000 || 0);
    last = t;
    if (run && !from) {
      const n = Math.ceil(8 * speed);
      for (let i = 0; i < n; i++) step((dt * speed) / n);
      if (++tick % 2 === 0)
        for (const b of balls) {
          b.path.push(b.x, b.y);
          if (b.path.length > 700) b.path.splice(0, 2);
        }
    }
    draw();
  };
  const flip = h(
      'button',
      {
        onclick: () => {
          run = !run;
          flip.textContent = run ? 'Pause' : 'Play';
        },
      },
      'Pause',
    ),
    fast = h(
      'button',
      {
        onclick: () => {
          speed = speed === 1 ? 2.5 : speed === 2.5 ? 0.35 : 1;
          fast.textContent = speed === 1 ? 'Normal speed' : speed > 1 ? 'Fast' : 'Slow';
        },
      },
      'Normal speed',
    ),
    tr = h(
      'button',
      {
        'aria-pressed': 'true',
        onclick: () => {
          trails = !trails;
          tr.setAttribute('aria-pressed', String(trails));
        },
      },
      'Trails',
    );
  page.append(
    h('h2', {}, 'Gravity playground'),
    h('p', {}, 'Drag back and let go, like a slingshot. The dots show where it will fly.'),
    presets,
    cv,
    h(
      'div',
      { class: 'row tools' },
      kinds,
      h('div', { class: 'row' }, flip, fast, tr, h('button', { onclick: () => load(now) }, 'Start again')),
    ),
    info,
    h(
      'p',
      { class: 'soft' },
      'Real gravity law, seen from above. Sizes and masses are chosen so that you can see what happens.',
    ),
  );
  load('sun');
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}

// --- impacts ----------------------------------------------------------------
/** Collins, Melosh and Marcus (2005): what an object of this size does to Earth. */
export function strike(L: number, v: number, rho: number, angle = 45, target = 2500) {
  const g = 9.81,
    th = (angle * Math.PI) / 180,
    vi = v * 1000,
    m = (Math.PI / 6) * rho * L ** 3,
    E = 0.5 * m * vi * vi,
    Mt = E / 4.184e15,
    H8 = 8000,
    Cd = 2;
  const Y = 10 ** (2.107 + 0.0624 * Math.sqrt(rho)),
    If = (4.07 * Cd * H8 * Y) / (rho * L * vi * vi * Math.sin(th));
  let burst = 0,
    vg = vi * Math.exp((-3 * 1.225 * Cd * H8) / (4 * rho * L * Math.sin(th)));
  if (If < 1) {
    const zs = -H8 * (Math.log(Y / (1.225 * vi * vi)) + 1.308 - 0.314 * If - 1.303 * Math.sqrt(1 - If)),
      rz = 1.225 * Math.exp(-zs / H8),
      l = L * Math.sin(th) * Math.sqrt(rho / (Cd * rz)),
      zb = zs - 2 * H8 * Math.log(1 + (l / (2 * H8)) * Math.sqrt(48));
    if (zb > 0) burst = zb;
    else vg = Math.max(vg * 0.9, vi * 0.35);
  }
  const Dt = 1.161 * Math.cbrt(rho / target) * L ** 0.78 * vg ** 0.44 * g ** -0.22 * Math.cbrt(Math.sin(th)),
    D = burst ? 0 : Dt < 2560 ? 1.25 * Dt : (1.17 * Dt ** 1.13) / 3200 ** 0.13;
  return {
    Mt,
    burst,
    crater: D,
    years: 109 * Mt ** 0.78,
    wreck: 6.2 * Math.cbrt(Mt),
    glass: 17 * Math.cbrt(Mt),
  };
}
function crater(page: HTMLElement, go: (id: string) => void) {
  const KINDS: [string, number][] = [
      ['Ice (comet)', 1000],
      ['Loose rock', 2000],
      ['Solid rock', 3000],
      ['Iron', 8000],
    ],
    KNOWN: [string, number, number, number, string][] = [
      [
        'Chelyabinsk 2013',
        19,
        19,
        1,
        'It broke up high over Russia. Glass from windows hurt about 1,500 people.',
      ],
      ['Tunguska 1908', 55, 15, 1, 'It flattened 80 million trees in Siberia and left no crater.'],
      ['Meteor Crater', 50, 12.8, 3, 'Its crater in Arizona is 1.2 km wide and about 50,000 years old.'],
      ['Apophis', 375, 12.6, 2, 'It will miss us in 2029. This is only “what if”.'],
      ['Dinosaur killer', 12000, 20, 2, 'Its crater lies buried under Mexico.'],
    ];
  let L = 100,
    v = 20,
    k = 2;
  const cv = h('canvas', { class: 'play short', 'aria-label': 'The impact drawn to scale' }),
    g = cv.getContext('2d')!,
    facts = h('dl'),
    text = h('p', { class: 'verdict' }),
    note = h('p', { class: 'soft' });
  const sz = h('input', { type: 'range', min: 0, max: 1, step: 0.001, id: 'xL' }),
    sp = h('input', { type: 'range', min: 11, max: 72, step: 0.5, id: 'xV' }),
    oL = h('output'),
    oV = h('output'),
    kinds = h('div', { class: 'row' }),
    known = h('div', { class: 'row' });
  const THINGS: [string, number][] = [
    ['a football field', 105],
    ['the Eiffel Tower', 330],
    ['Central Park', 4000],
    ['Mount Everest’s height', 8849],
    ['Dhaka', 20000],
    ['the Grand Canyon’s length', 446000],
    ['Bangladesh', 620000],
  ];
  const len = (m: number) => (m >= 1000 ? `${say(m / 1000)} km` : `${say(m)} m`);
  const draw = () => {
    const r = strike(L, v, KINDS[k][1]);
    oL.textContent = len(L);
    oV.textContent = `${v} km/s`;
    sz.value = String(Math.log10(L / 5) / Math.log10(20000 / 5));
    sp.value = String(v);
    for (const [i, b] of [...kinds.children].entries()) b.setAttribute('aria-pressed', String(i === k));
    const hiro = (r.Mt * 1000) / 15;
    const rows: [string, string][] = [
      ['Energy', r.Mt < 1 ? `${say(r.Mt * 1000)} kilotons of TNT` : `${say(r.Mt)} million tons of TNT`],
      ['Hiroshima bombs', hiro < 1 ? 'less than one' : say(hiro, 2)],
      r.burst ? ['Explodes in the air at', len(r.burst)] : ['Crater', `${len(r.crater)} wide`],
      ['Buildings wrecked up to', `${say(r.wreck, 2)} km away`],
      ['Windows broken up to', r.glass > 20000 ? 'everywhere' : `${say(r.glass, 2)} km away`],
      ['Happens about once in', r.years < 1.5 ? 'a year or less' : `${say(r.years, 2)} years`],
    ];
    facts.replaceChildren(...rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));
    text.textContent =
      L < 12
        ? 'A bright flash in the sky, and perhaps a few small stones to find.'
        : r.burst
          ? r.Mt < 1
            ? 'A blinding flash and a loud bang. Windows may break in the towns below.'
            : 'It never reaches the ground, but the blast from above can flatten a city.'
          : r.Mt < 1000
            ? 'A city would be gone. The rest of the world would hardly notice.'
            : r.Mt < 1e5
              ? 'A small country would be destroyed. Dust would cool the world a little.'
              : r.Mt < 1e7
                ? 'Harvests would fail around the world. Many countries would face hunger.'
                : 'A mass extinction. Soot and dust would darken the whole planet, and most large animals would die.';
    const pr = Math.min(devicePixelRatio, 2),
      b = cv.getBoundingClientRect(),
      W = b.width,
      Hh = b.height;
    cv.width = W * pr;
    cv.height = Hh * pr;
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.fillStyle = '#0b0a0d';
    g.fillRect(0, 0, W, Hh);
    const main = r.burst ? r.wreck * 2000 : r.crater,
      cmp = THINGS.reduce((a, q) =>
        Math.abs(Math.log(q[1] / main)) < Math.abs(Math.log(a[1] / main)) ? q : a,
      ),
      cx = W * 0.4,
      cy = Hh * 0.52,
      s = Math.min(Hh * 0.8, W * 0.46) / Math.max(main, cmp[1] * 0.9);
    const R = (main * s) / 2;
    if (r.burst) {
      const q = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      q.addColorStop(0, '#fff3d8');
      q.addColorStop(0.25, '#f0a068');
      q.addColorStop(1, 'rgb(240 90 40 / .08)');
      g.fillStyle = q;
      g.beginPath();
      g.arc(cx, cy, R, 0, 7);
      g.fill();
    } else {
      for (let i = 0; i < 90; i++) {
        const a = i * 2.39996,
          l = R * (1.1 + 0.6 * ((((Math.sin(i * 91.7) * 43758.5) % 1) + 1) / 2));
        g.strokeStyle = `rgb(200 150 110 / ${0.1 + 0.15 * ((i * 0.377) % 1)})`;
        g.lineWidth = Math.max(1, R * 0.03);
        g.beginPath();
        g.moveTo(cx + R * Math.cos(a), cy + R * Math.sin(a));
        g.lineTo(cx + l * Math.cos(a), cy + l * Math.sin(a));
        g.stroke();
      }
      const q = g.createRadialGradient(cx - R * 0.25, cy - R * 0.25, R * 0.05, cx, cy, R);
      q.addColorStop(0, '#2a1a14');
      q.addColorStop(0.75, '#5e3c2a');
      q.addColorStop(0.93, '#c08a62');
      q.addColorStop(1, '#6b4634');
      g.fillStyle = q;
      g.beginPath();
      g.arc(cx, cy, R, 0, 7);
      g.fill();
      if (r.crater > 4000) {
        g.fillStyle = '#9a6b4c';
        g.beginPath();
        g.arc(cx, cy, R * 0.12, 0, 7);
        g.fill();
      }
    }
    g.fillStyle = '#e9f2ff';
    const ro = Math.max(1.2, (L * s) / 2);
    g.beginPath();
    g.arc(cx, cy - R - 14 - ro, ro, 0, 7);
    g.fill();
    g.font = "14px 'Hanken Grotesk Variable', sans-serif";
    g.textAlign = 'left';
    g.fillText('The object, same scale', cx + ro + 10, cy - R - 9 - ro);
    const w = cmp[1] * s,
      x = Math.min(W * 0.7, W - 170),
      y0 = cy - w / 2;
    g.strokeStyle = '#8fbcff';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y0 + w);
    g.moveTo(x - 6, y0);
    g.lineTo(x + 6, y0);
    g.moveTo(x - 6, y0 + w);
    g.lineTo(x + 6, y0 + w);
    g.stroke();
    g.fillStyle = '#cfe0ff';
    g.fillText(cmp[0][0].toUpperCase() + cmp[0].slice(1), x + 14, cy);
    g.fillText(len(cmp[1]), x + 14, cy + 19);
  };
  sz.oninput = () => {
    const q = 5 * 4000 ** Number(sz.value);
    L = +q.toPrecision(2);
    note.textContent = '';
    draw();
  };
  sp.oninput = () => {
    v = Number(sp.value);
    note.textContent = '';
    draw();
  };
  KINDS.forEach(([n], i) =>
    kinds.append(
      h(
        'button',
        {
          onclick: () => {
            k = i;
            note.textContent = '';
            draw();
          },
        },
        n,
      ),
    ),
  );
  for (const [n, l, s, i, t] of KNOWN)
    known.append(
      h(
        'button',
        {
          onclick: () => {
            L = l;
            v = s;
            k = i;
            note.textContent = t;
            draw();
          },
        },
        n,
      ),
    );
  page.append(
    h('h2', {}, 'Make an impact'),
    h('p', {}, 'Choose a rock and drop it on Earth. Or try a real one.'),
    known,
    h(
      'div',
      { class: 'split' },
      h(
        'div',
        {},
        h('label', { for: 'xL' }, 'Size ', oL),
        sz,
        h('label', { for: 'xV' }, 'Speed ', oV),
        sp,
        kinds,
        text,
        note,
        facts,
      ),
      cv,
    ),
    h('button', { class: 'primary', onclick: () => go('impact') }, 'Watch the day the dinosaurs died'),
    h(
      'p',
      { class: 'soft' },
      'Worked out with the formulas of Collins, Melosh and Marcus (2005), for a fall at 45 degrees on land. Real events can differ by a factor of two or more. No known asteroid is on its way to hit us in the next hundred years.',
    ),
  );
  draw();
  addEventListener('resize', draw);
  return () => removeEventListener('resize', draw);
}

// --- you --------------------------------------------------------------------
const WORLDS: [string, number, number, string][] = [
  ['Mercury', 0.378, 87.969, ''],
  ['Venus', 0.905, 224.701, ''],
  ['Moon', 0.166, 0, ''],
  ['Mars', 0.379, 686.98, ''],
  ['Jupiter', 2.53, 4332.59, 'at the cloud tops'],
  ['Saturn', 1.07, 10759.2, 'at the cloud tops'],
  ['Uranus', 0.89, 30688.5, 'at the cloud tops'],
  ['Neptune', 1.14, 60182, 'at the cloud tops'],
  ['Pluto', 0.063, 90560, ''],
];
const LIGHT: [number, string][] = [
  [0, 'the edge of the solar system'],
  [4.25, 'Proxima Centauri, the nearest star'],
  [5.96, 'Barnard’s Star'],
  [8.6, 'Sirius, the brightest star in the night sky'],
  [10.5, 'Epsilon Eridani, which has a planet'],
  [11.9, 'Tau Ceti, a star much like the Sun'],
  [16.7, 'Altair'],
  [20.5, 'Gliese 581 and its planets'],
  [25, 'Vega'],
  [33.8, 'Pollux, a giant star with a planet'],
  [36.7, 'Arcturus'],
  [40.7, 'TRAPPIST-1 with its seven rocky worlds'],
  [42.8, 'Capella'],
  [50.5, 'the planet Dimidium, the first found around a Sun-like star'],
  [65, 'Aldebaran, the eye of the Bull'],
  [79, 'Regulus, the heart of the Lion'],
  [97, 'Alkaid, at the end of the Big Dipper'],
  [120, 'stars beyond the Hyades'],
];
function you(page: HTMLElement) {
  const day = h('input', {
      type: 'date',
      id: 'yD',
      min: '1905-01-01',
      max: new Date().toISOString().slice(0, 10),
      value: '2003-06-15',
    }),
    kg = h('input', { type: 'number', id: 'yK', min: 2, max: 400, value: 65 }),
    out = h('div', { class: 'yout' });
  const date = (t: number) =>
    new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const draw = () => {
    const b = Date.parse(day.value),
      w = Math.min(400, Math.max(2, Number(kg.value) || 65)),
      days = (Date.now() - b) / 864e5;
    if (!(days > 0) || days > 45000) {
      out.replaceChildren(h('p', {}, 'Choose a date in the past.'));
      return;
    }
    const y = days / 365.256,
      far = LIGHT.filter((q) => q[0] <= y).pop()!,
      next = LIGHT.find((q) => q[0] > y);
    const big: [string, string][] = [
      ['You have flown around the Sun', `${say(days * 86400 * 29.78)} km`],
      ['With the Sun around the galaxy', `${say(days * 86400 * 230)} km`],
      ['Your heart has beaten about', `${say(days * 1440 * 75, 2)} times`],
      [
        'Atoms in your body',
        `about ${say((w * 1e26) / 1e24, 2)} million billion billion`.replace(
          'million billion billion',
          'septillion (24 zeros)',
        ),
      ],
      ['Iron from exploded stars in you', `${(w * 0.06).toFixed(1)} g`],
    ];
    out.replaceChildren(
      h(
        'p',
        { class: 'verdict' },
        `The light that left Earth on the day you were born has travelled ${y.toFixed(1)} light-years. It has passed ${far[1]}.`,
        ...(next && next[0] - y < 40
          ? [` It reaches ${next[1]} in ${new Date(b + next[0] * 365.25 * 864e5).getFullYear()}.`]
          : []),
      ),
      h('dl', {}, ...big.flatMap(([a, c]) => [h('dt', {}, a), h('dd', {}, c)])),
      h(
        'table',
        {},
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            ...['World', 'You would weigh', 'You could jump', 'Your age there', 'Next birthday there'].map(
              (t) => h('th', {}, t),
            ),
          ),
        ),
        h(
          'tbody',
          {},
          ...WORLDS.map(([n, g, p, s]) => {
            const a = p ? days / p : 0,
              nx = p ? b + Math.ceil(a) * p * 864e5 : 0;
            return h(
              'tr',
              {},
              h('th', {}, n, ...(s ? [h('small', {}, ` ${s}`)] : [])),
              h('td', {}, `${say(w * g)} kg`),
              h('td', {}, s ? 'no ground' : `${(0.45 / g).toFixed(1)} m high`),
              h('td', {}, p ? `${a >= 10 ? Math.floor(a) : a.toFixed(1)} years` : 'as on Earth'),
              h('td', {}, p ? date(nx) : ''),
            );
          }),
        ),
      ),
    );
  };
  day.oninput = kg.oninput = draw;
  page.append(
    h('h2', {}, 'You in space'),
    h('p', {}, 'Your birthday and weight stay in this window. Nothing is saved or sent.'),
    h(
      'div',
      { class: 'row' },
      h('label', { for: 'yD' }, 'Born on ', day),
      h('label', { for: 'yK' }, 'Weight in kg ', kg),
    ),
    out,
    h(
      'p',
      { class: 'soft' },
      'Weight is what a bathroom scale would show there. Jumps are for someone who can jump 45 cm on Earth, without a suit. The Sun moves around the galaxy at about 230 km per second.',
    ),
  );
  draw();
}

// --- coming up --------------------------------------------------------------
const EVENTS: [string, string, string, string?][] = [
  ['2027-02-06', 'Ring of fire', 'The Moon leaves a thin ring of Sun over Chile, Argentina and West Africa.'],
  [
    '2027-08-02',
    'The long eclipse',
    'Total darkness for up to 6 and a half minutes near Luxor in Egypt. No longer one comes on land until 2114.',
  ],
  ['2028-01-26', 'Ring of fire', 'From Ecuador and Brazil to Spain.'],
  [
    '2028-07-22',
    'Total eclipse over Sydney',
    'The Moon’s shadow crosses all of Australia and then New Zealand.',
  ],
  [
    '2028-12-31',
    'A red Moon for New Year',
    'A total lunar eclipse in the last hours of the year, seen best from Asia, Europe and Australia.',
  ],
  [
    '2029-04-13',
    'Apophis passes',
    'An asteroid 375 metres long flies by, closer than TV satellites. You can see it without a telescope.',
    'apophis',
  ],
  [
    '2030-04-11',
    'Europa Clipper arrives',
    'NASA’s probe reaches Jupiter to look for places fit for life under the ice of Europa.',
  ],
  [
    '2031-07-20',
    'JUICE arrives',
    'Europe’s probe reaches Jupiter. Later it will become the first to circle another planet’s moon, Ganymede.',
  ],
  ['2032-11-13', 'Mercury crosses the Sun', 'A tiny black dot slides over the Sun’s face for hours.'],
  [
    '2034-12-15',
    'Dragonfly lands on Titan',
    'A flying robot as large as a car explores Saturn’s largest moon. The day is not fixed yet.',
  ],
  ['2045-08-12', 'Total eclipse across the USA', 'From California to Florida, with six minutes of darkness.'],
  [
    '2061-07-28',
    'Halley’s Comet returns',
    'It comes back every 75 years or so. This time it will be brighter than in 1986.',
  ],
  [
    '2117-12-11',
    'Venus crosses the Sun',
    'The last time was in 2012. Nobody who saw that is likely to see this.',
  ],
];
function coming(page: HTMLElement, go: (id: string) => void) {
  const list = h('ol', { class: 'events' }),
    now = Date.now();
  for (const [d, n, t, s] of EVENTS) {
    const at = Date.parse(d),
      left = Math.ceil((at - now) / 864e5);
    if (left < 0) continue;
    list.append(
      h(
        'li',
        {},
        h(
          'div',
          {},
          h('b', {}, left > 730 ? `${Math.floor(left / 365.25)} years` : `${left} days`),
          h(
            'small',
            {},
            new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
          ),
        ),
        h(
          'div',
          {},
          h('h3', {}, n),
          h('p', {}, t),
          ...(s ? [h('button', { onclick: () => go(s) }, 'Watch the story')] : []),
        ),
      ),
    );
  }
  page.append(
    h('h2', {}, 'What the sky will do next'),
    h(
      'p',
      {},
      'Eclipses and fly-bys are exact to the day. Arrivals of spacecraft are plans, and plans can slip.',
    ),
    list,
    h('p', { class: 'soft' }, 'Never look at the Sun without proper eclipse glasses.'),
  );
}
