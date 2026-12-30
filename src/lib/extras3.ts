/** Four more experiments: light through two slits, chaos, Newton's cannon, and the colours of a star. */
type Kid = Node | string;
export function h<K extends keyof HTMLElementTagNameMap>(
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
const FONT = "14px 'Hanken Grotesk Variable', sans-serif";
/** A canvas that is always as sharp as the screen, and a loop that ends with the page. */
export function stageOf(
  cv: HTMLCanvasElement,
  frame: (g: CanvasRenderingContext2D, W: number, H: number, dt: number) => void,
) {
  const g = cv.getContext('2d')!;
  let raf = 0,
    last = performance.now();
  const loop = (t: number) => {
    raf = requestAnimationFrame(loop);
    const pr = Math.min(devicePixelRatio, 2),
      b = cv.getBoundingClientRect(),
      W = b.width,
      H = b.height;
    if (!W) return;
    if (cv.width !== Math.round(W * pr) || cv.height !== Math.round(H * pr)) {
      cv.width = Math.round(W * pr);
      cv.height = Math.round(H * pr);
    }
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.font = FONT;
    g.textAlign = 'left';
    frame(g, W, H, Math.min(0.04, (t - last) / 1000 || 0));
    last = t;
  };
  raf = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(raf);
}
export function slide(
  name: string,
  min: number,
  max: number,
  step: number,
  v: number,
  show: (v: number) => string,
  on: (v: number) => void,
) {
  const o = h('output', {}, show(v)),
    i = h('input', { type: 'range', min, max, step, value: v, 'aria-label': name });
  i.oninput = () => {
    o.textContent = show(Number(i.value));
    on(Number(i.value));
  };
  return h('label', { class: 'xs' }, `${name} `, o, i);
}
/** Approximate colour of light of one wavelength, in nm. */
export function waveColour(n: number): [number, number, number] {
  const r = n < 440 ? (440 - n) / 60 : n < 510 ? 0 : n < 580 ? (n - 510) / 70 : 1,
    gr = n < 440 ? 0 : n < 490 ? (n - 440) / 50 : n < 580 ? 1 : n < 645 ? (645 - n) / 65 : 0,
    b = n < 490 ? 1 : n < 510 ? (510 - n) / 20 : 0,
    k = n < 420 ? 0.35 + (0.65 * (n - 380)) / 40 : n > 700 ? 0.35 + (0.65 * (780 - n)) / 80 : 1;
  return [r, gr, b].map((v) => Math.max(0, v) * Math.max(0, k)) as [number, number, number];
}

// --- light through two slits ---------------------------------------------------
export function slit(page: HTMLElement) {
  const cv = h('canvas', { class: 'play', 'aria-label': 'Grains of light land on a screen, one by one' }),
    NB = 320,
    bins = new Float32Array(NB),
    dots: [number, number][] = [];
  let nm = 540,
    d = 60,
    open2 = true,
    watch = false,
    rate = 260,
    total = 0,
    due = 0;
  const say = h('p', { class: 'verdict' });
  const wave = (x: number) => {
      const a = 12,
        L = 1,
        s = x * 0.02,
        be = (Math.PI * a * 1e-6 * s) / (nm * 1e-9 * L),
        al = (Math.PI * d * 1e-6 * s) / (nm * 1e-9 * L),
        one = be ? (Math.sin(be) / be) ** 2 : 1;
      return open2 && !watch ? one * Math.cos(al) ** 2 : one;
    },
    P = new Float32Array(NB);
  const table = () => {
    let s = 0;
    for (let i = 0; i < NB; i++) {
      const x = (i / (NB - 1)) * 2 - 1;
      s += wave(x * 5);
      P[i] = s;
    }
    for (let i = 0; i < NB; i++) P[i] /= s;
  };
  const wipe = () => {
    bins.fill(0);
    dots.length = 0;
    total = 0;
    table();
    say.textContent = !open2
      ? 'One slit: a single soft patch, as you would expect.'
      : watch
        ? 'Somebody watches which slit each grain takes, and the stripes are gone. Knowing the way destroys them.'
        : 'Each grain lands in one spot. Yet together they draw stripes, as only waves can. Every single grain has gone through both slits.';
  };
  wipe();
  const stop = stageOf(cv, (g, W, H, dt) => {
    due += dt * rate;
    while (due > 1) {
      due--;
      const r = Math.random();
      let lo = 0,
        hi = NB - 1;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (P[m] < r) lo = m + 1;
        else hi = m;
      }
      bins[lo]++;
      total++;
      if (dots.length < 9000) dots.push([(lo + Math.random()) / NB, Math.random()]);
      else dots[Math.floor(Math.random() * 9000)] = [(lo + Math.random()) / NB, Math.random()];
    }
    const c = waveColour(nm).map((v) => Math.round(70 + v * 185)),
      col = `rgb(${c})`;
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    const top = H * 0.6;
    g.fillStyle = 'rgb(255 255 255 / .035)';
    g.fillRect(0, 0, W, top);
    g.fillStyle = col;
    g.globalAlpha = 0.75;
    for (const [x, y] of dots) g.fillRect(x * W, y * top, 1.5, 1.5);
    g.globalAlpha = 1;
    const mx = Math.max(6, ...bins);
    g.beginPath();
    g.moveTo(0, H);
    for (let i = 0; i < NB; i++) g.lineTo(((i + 0.5) / NB) * W, H - (bins[i] / mx) * (H - top - 14));
    g.lineTo(W, H);
    g.fillStyle = `rgb(${c} / .35)`;
    g.fill();
    g.strokeStyle = col;
    g.stroke();
    g.fillStyle = '#f4ece2';
    g.fillText(`${total.toLocaleString('en')} grains of light`, 14, 24);
  });
  const b2 = h(
      'button',
      {
        'aria-pressed': 'true',
        onclick: () => {
          open2 = !open2;
          b2.setAttribute('aria-pressed', String(open2));
          wipe();
        },
      },
      'Both slits open',
    ),
    bw = h(
      'button',
      {
        'aria-pressed': 'false',
        onclick: () => {
          watch = !watch;
          bw.setAttribute('aria-pressed', String(watch));
          wipe();
        },
      },
      'Watch the slits',
    );
  page.append(
    h('h2', {}, 'Light through two slits'),
    h(
      'p',
      {},
      'Light comes in single grains, called photons. Send them through two narrow slits, one at a time.',
    ),
    cv,
    h('div', { class: 'row tools' }, b2, bw, h('button', { onclick: wipe }, 'Start again')),
    slide(
      'Colour',
      400,
      690,
      5,
      nm,
      (v) => `${v} nm`,
      (v) => {
        nm = v;
        wipe();
      },
    ),
    slide(
      'Between the slits',
      20,
      140,
      5,
      d,
      (v) => `${v / 1000} mm`,
      (v) => {
        d = v;
        wipe();
      },
    ),
    slide('Grains per second', 1, 2500, 1, rate, String, (v) => {
      rate = v;
    }),
    say,
    h(
      'p',
      { class: 'soft' },
      'The odds of each spot follow the real formula. In 1909 G. I. Taylor used light so weak that one photon at a time was on its way, and the stripes still came.',
    ),
  );
  return stop;
}

// --- chaos -----------------------------------------------------------------------
export function chaos(page: HTMLElement) {
  const cv = h('canvas', { class: 'play', 'aria-label': 'Ten double pendulums' }),
    N = 12;
  type S = [number, number, number, number];
  let S: S[] = [],
    tr: [number, number][] = [],
    gap = 1e-4,
    g0 = 9.81,
    held = false,
    t = 0;
  const say = h('p', { class: 'verdict' });
  const start = (a = 2.2, b = 2.6) => {
    S = Array.from({ length: N }, (_, i) => [a + i * gap, b, 0, 0]);
    tr = [];
    t = 0;
  };
  start();
  const f = ([a, b, u, v]: S): S => {
      const d = a - b,
        D = 3 - Math.cos(2 * d);
      return [
        u,
        v,
        (-g0 * 3 * Math.sin(a) - g0 * Math.sin(a - 2 * b) - 2 * Math.sin(d) * (v * v + u * u * Math.cos(d))) /
          D,
        (2 * Math.sin(d) * (2 * u * u + 2 * g0 * Math.cos(a) + v * v * Math.cos(d))) / D,
      ];
    },
    add = (s: S, k: S, q: number): S => [s[0] + k[0] * q, s[1] + k[1] * q, s[2] + k[2] * q, s[3] + k[3] * q];
  const stop = stageOf(cv, (g, W, H, dt) => {
    if (!held) {
      t += dt;
      const n = 8,
        q = dt / n;
      for (let j = 0; j < n; j++)
        S = S.map((s) => {
          const a = f(s),
            b = f(add(s, a, q / 2)),
            c = f(add(s, b, q / 2)),
            e = f(add(s, c, q));
          return [0, 1, 2, 3].map((i) => s[i] + (q / 6) * (a[i] + 2 * b[i] + 2 * c[i] + e[i])) as S;
        });
    }
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    const L = Math.min(W, H) * 0.235,
      cx = W / 2,
      cy = H * 0.5,
      end = (s: S): [number, number, number, number] => {
        const x = cx + Math.sin(s[0]) * L,
          y = cy + Math.cos(s[0]) * L;
        return [x, y, x + Math.sin(s[1]) * L, y + Math.cos(s[1]) * L];
      };
    const e0 = end(S[0]);
    if (!held) {
      tr.push([e0[2], e0[3]]);
      if (tr.length > 420) tr.shift();
    }
    g.lineWidth = 1.4;
    for (let i = 1; i < tr.length; i++) {
      g.strokeStyle = `rgb(240 160 104 / ${(i / tr.length) * 0.6})`;
      g.beginPath();
      g.moveTo(...tr[i - 1]);
      g.lineTo(...tr[i]);
      g.stroke();
    }
    for (let i = N - 1; i >= 0; i--) {
      const [x, y, u, v] = end(S[i]),
        c = `hsl(${24 + i * 26} 85% 68%)`;
      g.strokeStyle = g.fillStyle = c;
      g.globalAlpha = i ? 0.75 : 1;
      g.lineWidth = i ? 1.6 : 3;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(x, y);
      g.lineTo(u, v);
      g.stroke();
      for (const [p, q] of [
        [x, y],
        [u, v],
      ]) {
        g.beginPath();
        g.arc(p, q, i ? 5 : 8, 0, 7);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    let far = 0;
    const e = end(S[N - 1]);
    far = Math.hypot(e[2] - e0[2], e[3] - e0[3]) / L;
    g.fillStyle = '#f4ece2';
    g.fillText(`${t.toFixed(1)} seconds`, 14, 24);
    say.textContent = held
      ? 'Let go.'
      : far < 0.05
        ? 'Still together. They look like one.'
        : far < 0.6
          ? 'They begin to part.'
          : 'Nobody could have told where each would go. Weather works like this too: that is why a forecast fails after about two weeks.';
  });
  const to = (e: PointerEvent) => {
    const b = cv.getBoundingClientRect(),
      x = e.clientX - b.left - b.width / 2,
      y = e.clientY - b.top - b.height * 0.5,
      a = Math.atan2(x, y);
    start(a, a);
  };
  cv.onpointerdown = (e) => {
    held = true;
    cv.setPointerCapture(e.pointerId);
    to(e);
  };
  cv.onpointermove = (e) => {
    if (held) to(e);
  };
  cv.onpointerup = () => {
    held = false;
  };
  page.append(
    h('h2', {}, 'Chaos'),
    h(
      'p',
      {},
      'Twelve swings start almost exactly alike. Drag them somewhere, let go, and watch how long they agree.',
    ),
    cv,
    h(
      'div',
      { class: 'row tools' },
      h('button', { onclick: () => start() }, 'Start again'),
      ...(
        [
          ['Earth', 9.81],
          ['Moon', 1.62],
          ['Jupiter', 24.8],
        ] as const
      ).map(([n, v]) =>
        h(
          'button',
          {
            onclick: () => {
              g0 = v;
              start();
            },
          },
          n,
        ),
      ),
    ),
    slide(
      'Difference at the start',
      -7,
      -1,
      0.5,
      -4,
      (v) =>
        v < -5
          ? `${10 ** v < 1e-6 ? 'a ten-millionth' : 'a millionth'} of a turn`
          : `${(10 ** v * 57.3 * 11).toPrecision(2)}°`,
      (v) => {
        gap = 10 ** v;
        start();
      },
    ),
    say,
    h(
      'p',
      { class: 'soft' },
      'The motion follows the exact equations. Nothing here is random: chaos means that tiny differences grow very fast.',
    ),
  );
  return stop;
}

// --- Newton's cannon ----------------------------------------------------------------
const WORLDS: [string, number, number, string][] = [
  ['Earth', 6371, 398600, '#3f76b4'],
  ['Moon', 1737, 4903, '#8d8a86'],
  ['Mars', 3390, 42828, '#b0623c'],
  ['Ceres', 470, 62.6, '#77716b'],
  ['Bennu', 0.245, 4.9e-9, '#54504c'],
];
export function cannon(page: HTMLElement) {
  const cv = h('canvas', { class: 'play', 'aria-label': 'A cannon on a very high mountain' });
  let w = 0,
    v = 7,
    balls: {
      x: number;
      y: number;
      u: number;
      v: number;
      path: [number, number][];
      end: string;
      a0: number;
      turn: number;
    }[] = [];
  const say = h('p', { class: 'verdict' });
  const top = () => WORLDS[w][1] * 1.09,
    round = () => Math.sqrt(WORLDS[w][2] / top()),
    away = () => round() * Math.SQRT2,
    fmt = (k: number) => (k < 0.1 ? `${(k * 1000).toFixed(k < 0.001 ? 2 : 1)} m/s` : `${k.toFixed(2)} km/s`);
  const pace = () => (2 * Math.PI * Math.sqrt(top() ** 3 / WORLDS[w][2])) / 9,
    fire = () => {
      balls.push({ x: 0, y: top(), u: v, v: 0, path: [], end: '', a0: Math.PI / 2, turn: 0 });
      if (balls.length > 8) balls.shift();
      say.textContent = 'It is on its way.';
    };
  const sl = h('input', { type: 'range', min: 0, max: 1.7, step: 0.005, value: 0.8, 'aria-label': 'Speed' }),
    out = h('output');
  const set = () => {
    v = Number(sl.value) * round();
    out.textContent = fmt(v);
  };
  sl.oninput = set;
  const pick = h(
      'div',
      { class: 'row' },
      ...WORLDS.map(([n], i) =>
        h(
          'button',
          {
            onclick: () => {
              w = i;
              balls = [];
              mark();
              set();
              say.textContent =
                n === 'Bennu'
                  ? 'On this small asteroid you could throw a ball into orbit by hand, very gently.'
                  : n === 'Ceres'
                    ? 'A fast car would be quick enough to leave Ceres, if it had a ramp.'
                    : '';
            },
          },
          n,
        ),
      ),
    ),
    mark = () => [...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === w)));
  const stop = stageOf(cv, (g, W, H, dt) => {
    const [, R, mu, col] = WORLDS[w],
      s = (Math.min(W, H) * 0.3) / R,
      cx = W / 2,
      cy = H * 0.54,
      n = 60,
      q = (dt * pace()) / n;
    for (const b of balls) {
      if (b.end) continue;
      for (let i = 0; i < n && !b.end; i++) {
        const r = Math.hypot(b.x, b.y),
          k = -mu / r ** 3;
        b.u += b.x * k * q;
        b.v += b.y * k * q;
        b.x += b.u * q;
        b.y += b.v * q;
        const a = Math.atan2(b.y, b.x);
        let d = a - b.a0;
        d -= Math.round(d / 6.2832) * 6.2832;
        b.turn += d;
        b.a0 = a;
        if (Math.hypot(b.x, b.y) < R) {
          b.end = 'down';
          const km = Math.abs(b.turn) * R;
          say.textContent = `It came down after ${km > 1 ? `${Math.round(km).toLocaleString('en')} km` : `${Math.round(km * 1000)} m`}. Shoot faster, and it falls farther around the curve.`;
        } else if (Math.abs(b.turn) > 6.2832) {
          b.end = 'orbit';
          say.textContent =
            'It came back from behind. It falls all the time and always misses the ground. That is what an orbit is.';
        } else if (r > R * 14) {
          b.end = 'gone';
          say.textContent = 'It never returns. It was faster than the escape speed.';
        }
      }
      b.path.push([b.x, b.y]);
    }
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    const gr = g.createRadialGradient(cx - R * s * 0.4, cy - R * s * 0.4, R * s * 0.1, cx, cy, R * s);
    gr.addColorStop(0, col);
    gr.addColorStop(1, '#0d0c12');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, R * s, 0, 7);
    g.fill();
    g.fillStyle = '#6d6a68';
    g.beginPath();
    g.moveTo(cx - R * s * 0.07, cy - R * s * 0.995);
    g.lineTo(cx, cy - top() * s);
    g.lineTo(cx + R * s * 0.07, cy - R * s * 0.995);
    g.fill();
    g.fillStyle = '#f4ece2';
    g.fillRect(cx - 4, cy - top() * s - 4, 15, 5);
    balls.forEach((b, i) => {
      g.strokeStyle = b.end === 'orbit' ? '#8fd6a2' : b.end === 'gone' ? '#8fbcff' : '#f0a068';
      g.globalAlpha = 0.35 + (0.65 * (i + 1)) / balls.length;
      g.lineWidth = 2;
      g.beginPath();
      b.path.forEach(([x, y], k) => (k ? g.lineTo(cx + x * s, cy - y * s) : g.moveTo(cx, cy - top() * s)));
      g.stroke();
      if (!b.end) {
        g.fillStyle = '#fff';
        g.beginPath();
        g.arc(cx + b.x * s, cy - b.y * s, 4.5, 0, 7);
        g.fill();
      }
    });
    g.globalAlpha = 1;
    g.fillStyle = '#f4ece2';
    g.fillText(`Round and round from ${fmt(round())}. Away for ever from ${fmt(away())}.`, 14, 24);
  });
  mark();
  set();
  page.append(
    h('h2', {}, 'Newton’s cannon'),
    h(
      'p',
      {},
      'Isaac Newton imagined a cannon on a mountain far above the air. How fast must the ball fly so that it never lands?',
    ),
    pick,
    cv,
    h('label', { class: 'xs' }, 'Speed ', out, sl),
    h(
      'div',
      { class: 'row tools' },
      h('button', { onclick: fire }, 'Fire'),
      h(
        'button',
        {
          onclick: () => {
            balls = [];
            say.textContent = '';
          },
        },
        'Clear',
      ),
    ),
    say,
    h(
      'p',
      { class: 'soft' },
      'Sizes and gravity are real. The mountain is not, and there is no air. On Earth such a flight takes about an hour and a half.',
    ),
  );
  return stop;
}

// --- what a star is made of ------------------------------------------------------------
/** Strong lines in nm, from the tables of NIST, rounded. */
const LINES: Record<string, { c: string; l: number[]; say: string }> = {
  Hydrogen: {
    c: '#ff8f8f',
    l: [656.3, 486.1, 434.0, 410.2],
    say: 'The stuff that stars burn. Nine out of ten atoms in the universe.',
  },
  Helium: {
    c: '#ffd27a',
    l: [587.6, 667.8, 501.6, 492.2, 471.3, 447.1],
    say: 'It was found in the light of the Sun in 1868, before anybody had seen it on Earth.',
  },
  Sodium: { c: '#ffb84a', l: [589.0, 589.6], say: 'The orange of old street lamps.' },
  Calcium: {
    c: '#c9b0ff',
    l: [393.4, 396.8, 422.7],
    say: 'As in your bones. Dark and strong in the light of stars like the Sun.',
  },
  Iron: {
    c: '#d8cfc4',
    l: [438.4, 430.8, 404.6, 495.8, 516.7, 527.0, 532.8, 526.9, 404.6, 382.0],
    say: 'As in your blood. It was made in stars that blew up.',
  },
  Magnesium: { c: '#9df0c0', l: [516.7, 517.3, 518.4], say: 'As in green leaves.' },
  Oxygen: {
    c: '#8fe0ff',
    l: [500.7, 495.9, 436.3],
    say: 'In thin nebulae it glows green. That is why so many are teal.',
  },
  Neon: {
    c: '#ff7a5a',
    l: [585.2, 588.2, 603.0, 607.4, 614.3, 616.4, 621.7, 626.6, 633.4, 638.3, 640.2, 650.7, 659.9],
    say: 'Red signs in the night.',
  },
};
const STARS: [string, number, string[], string, boolean][] = [
  [
    'The Sun',
    5772,
    ['Hydrogen', 'Calcium', 'Sodium', 'Magnesium', 'Iron'],
    'It has more than 60 elements in its light. Most of it is hydrogen and helium all the same.',
    false,
  ],
  ['Vega', 9600, ['Hydrogen'], 'Hot. Hydrogen draws almost all of its lines.', false],
  ['Rigel', 12100, ['Hydrogen', 'Helium'], 'So hot that helium shows itself too.', false],
  [
    'Orion Nebula',
    0,
    ['Hydrogen', 'Oxygen', 'Helium'],
    'Not a star but thin gas, so the lines are bright instead of dark.',
    true,
  ],
  ['A neon sign', 0, ['Neon'], 'On Earth, and with one element only.', true],
];
export function spectrum(page: HTMLElement) {
  const cv = h('canvas', { class: 'play short', 'aria-label': 'A rainbow with lines' });
  let k = 0,
    on = new Set<string>();
  const say = h('p', { class: 'verdict' }),
    found = h('p', { class: 'soft' });
  const X = (n: number, W: number) => ((n - 380) / 340) * W;
  const els = h(
      'div',
      { class: 'row' },
      ...Object.keys(LINES).map((e) =>
        h(
          'button',
          {
            onclick: () => {
              if (on.has(e)) on.delete(e);
              else on.add(e);
              ui();
              say.textContent = `${e}: ${LINES[e].say}`;
            },
          },
          e,
        ),
      ),
    ),
    stars = h(
      'div',
      { class: 'row' },
      ...STARS.map(([n], i) =>
        h(
          'button',
          {
            onclick: () => {
              k = i;
              on = new Set();
              ui();
              say.textContent = 'Which elements fit the lines? Try them below.';
            },
          },
          n,
        ),
      ),
    );
  const ui = () => {
    [...els.children].forEach((b) => b.setAttribute('aria-pressed', String(on.has(b.textContent!))));
    [...stars.children].forEach((b, i) => b.setAttribute('aria-pressed', String(i === k)));
    const need = STARS[k][2],
      hit = need.filter((e) => on.has(e)),
      wrong = [...on].filter((e) => !need.includes(e));
    found.textContent =
      hit.length === need.length && !wrong.length
        ? `All found. ${STARS[k][3]}`
        : `${hit.length} of ${need.length} found${wrong.length ? `. ${wrong.join(' and ')} ${wrong.length > 1 ? 'do' : 'does'} not fit` : ''}.`;
  };
  ui();
  say.textContent = 'Which elements fit the lines? Try them below.';
  const stop = stageOf(cv, (g, W, H) => {
    const [, T, need, , glow] = STARS[k],
      top = H * 0.58;
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    const pl = (n: number) => 1 / (n ** 5 * (Math.exp(14387768 / (n * T)) - 1)),
      mx = T ? Math.max(...Array.from({ length: 35 }, (_, i) => pl(380 + i * 10))) : 1;
    if (!glow)
      for (let x = 0; x < W; x++) {
        const n = 380 + (x / W) * 340,
          c = waveColour(n),
          b = 0.25 + 0.75 * (pl(n) / mx);
        g.fillStyle = `rgb(${c.map((v) => Math.round(v * 255 * b))})`;
        g.fillRect(x, 0, 1.5, top);
      }
    for (const e of need)
      for (const n of LINES[e].l) {
        const x = X(n, W);
        if (glow) {
          const c = waveColour(n).map((v) => Math.round(60 + v * 195));
          g.fillStyle = `rgb(${c} / .25)`;
          g.fillRect(x - 4, 0, 9, top);
          g.fillStyle = `rgb(${c})`;
          g.fillRect(x - 1, 0, 2.5, top);
        } else {
          g.fillStyle = `rgb(5 4 8 / ${e === 'Iron' ? 0.6 : 0.88})`;
          g.fillRect(x - 1, 0, e === 'Iron' ? 1.4 : 2.6, top);
        }
      }
    let y = top + 12;
    for (const e of on) {
      g.fillStyle = LINES[e].c;
      for (const n of LINES[e].l) g.fillRect(X(n, W) - 1, y, 2, 15);
      g.globalAlpha = 0.9;
      g.fillText(e, 10, y + 13);
      g.globalAlpha = 1;
      y += 22;
    }
    if (!on.size) {
      g.fillStyle = 'rgb(244 236 226 / .6)';
      g.fillText('The lines of the elements you choose appear here.', 14, top + 30);
    }
  });
  page.append(
    h('h2', {}, 'What is a star made of?'),
    h(
      'p',
      {},
      'Spread starlight into a rainbow and dark lines appear. Each element leaves its own pattern, like a fingerprint. This is how we know what stars are made of without ever going there.',
    ),
    stars,
    cv,
    els,
    found,
    say,
    h(
      'p',
      { class: 'soft' },
      'The lines lie at their measured places. Only the strongest are shown, and their strength is simplified.',
    ),
  );
  return stop;
}
