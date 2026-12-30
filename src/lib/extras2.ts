import { PULL } from '../stages/toys';

/** More hands-on pages, each about the thing the visitor was looking at. */
export interface Topic {
  id?: string;
  name?: string;
  ly?: number;
  km?: number;
  k?: number;
  star?: number;
  days?: number;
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
const big = (v: number) =>
  v >= 1e12
    ? `${+(v / 1e12).toPrecision(3)} trillion`
    : v >= 1e9
      ? `${+(v / 1e9).toPrecision(3)} billion`
      : v >= 1e6
        ? `${+(v / 1e6).toPrecision(3)} million`
        : v >= 1000
          ? Math.round(+v.toPrecision(3)).toLocaleString('en')
          : v >= 10
            ? String(Math.round(v))
            : String(+v.toPrecision(2));
function sheet(
  label: string,
  draw: (g: CanvasRenderingContext2D, W: number, H: number, dt: number, t: number) => void,
) {
  const cv = h('canvas', { class: 'play', 'aria-label': label }),
    g = cv.getContext('2d')!;
  let raf = 0,
    last = performance.now(),
    t = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now(),
      dt = Math.min(0.05, (now - last) / 1000),
      pr = Math.min(devicePixelRatio, 2),
      b = cv.getBoundingClientRect();
    last = now;
    t += dt;
    if (!b.width) return;
    const w = Math.round(b.width * pr),
      k = Math.round(b.height * pr);
    if (cv.width !== w || cv.height !== k) {
      cv.width = w;
      cv.height = k;
    }
    g.setTransform(pr, 0, 0, pr, 0, 0);
    g.fillStyle = '#0a090c';
    g.fillRect(0, 0, b.width, b.height);
    draw(g, b.width, b.height, dt, t);
  };
  raf = requestAnimationFrame(loop);
  return { cv, stop: () => cancelAnimationFrame(raf) };
}
const press = (row: HTMLElement, on: (n: HTMLElement) => boolean) => {
  for (const n of row.children) n.setAttribute('aria-pressed', String(on(n as HTMLElement)));
};

// --- drop a hammer -----------------------------------------------------------
const NAMES: Record<string, string> = {
    sun: 'Sun',
    mercury: 'Mercury',
    venus: 'Venus',
    earth: 'Earth',
    moon: 'Moon',
    mars: 'Mars',
    jupiter: 'Jupiter',
    saturn: 'Saturn',
    uranus: 'Uranus',
    neptune: 'Neptune',
    pluto: 'Pluto',
    ceres: 'Ceres',
    io: 'Io',
    europa: 'Europa',
    ganymede: 'Ganymede',
    callisto: 'Callisto',
    titan: 'Titan',
    triton: 'Triton',
    charon: 'Charon',
    enceladus: 'Enceladus',
    vesta: 'Vesta',
    eris: 'Eris',
  },
  TINT: Record<string, string> = {
    sun: '#ffc060',
    mercury: '#a39a90',
    venus: '#e8c98a',
    earth: '#6fa8e8',
    moon: '#c9c6c0',
    mars: '#d98052',
    jupiter: '#d9b48c',
    saturn: '#e6cf9c',
    uranus: '#9fdde0',
    neptune: '#6d8cf0',
    pluto: '#d8bfa4',
  };
export function drop(page: HTMLElement, topic: Topic) {
  const all = Object.keys(NAMES).filter((k) => PULL[k]),
    me = topic.id && NAMES[topic.id] ? topic.id : 'moon';
  let set = [...new Set(['earth', 'moon', 'mars', 'jupiter', me])],
    t = -0.8,
    high = 100,
    jump = false;
  const row = h('div', { class: 'row' }),
    modes = h('div', { class: 'row' }),
    note = h('p', { class: 'soft', 'aria-live': 'polite' });
  const time = (k: string) => Math.sqrt((2 * high) / PULL[k]);
  const say = () => {
    const k = me === 'earth' ? 'moon' : me;
    note.textContent = jump
      ? `A jump that lifts you half a metre on Earth would lift you ${big((0.5 * 9.81) / PULL[k])} m on ${NAMES[k]}${PULL[k] < 0.2 ? ', and you would be in the air for minutes' : ''}. There is no air resistance in this drawing.`
      : `From ${high} m, a hammer needs ${time('earth').toFixed(1)} s on Earth and ${time(k).toFixed(1)} s on ${NAMES[k]}. It lands there at ${Math.round(Math.sqrt(2 * PULL[k] * high) * 3.6)} km/h. Air would slow it on worlds that have some; the giants and the Sun have no ground at all.`;
  };
  const s = sheet('Hammers falling on different worlds', (g, W, H, dt) => {
    t += dt;
    const base = H - 46,
      w = W / set.length,
      vj = Math.sqrt(2 * 9.81 * 0.5),
      top = jump ? Math.max(...set.map((k) => (vj * vj) / 2 / PULL[k])) : high,
      longest = jump ? Math.max(...set.map((k) => (2 * vj) / PULL[k])) : Math.max(...set.map(time)),
      speed = Math.max(1, longest / 9);
    if (t * speed > longest + 1.6 * speed) t = -0.8;
    set.forEach((k, i) => {
      const x = w * (i + 0.5),
        q = Math.max(0, t * speed),
        y = jump ? Math.max(0, vj * q - 0.5 * PULL[k] * q * q) : Math.max(0, high - 0.5 * PULL[k] * q * q),
        Y = base - (y / top) * (base - 46);
      g.fillStyle = `${TINT[k] ?? '#b0a89e'}`;
      g.globalAlpha = 0.16;
      g.fillRect(x - w * 0.42, 30, w * 0.84, base - 30);
      g.globalAlpha = 1;
      g.fillRect(x - w * 0.42, base, w * 0.84, 4);
      g.save();
      g.translate(x, Y - 9);
      if (jump) {
        g.strokeStyle = '#fff';
        g.lineWidth = 3;
        g.lineCap = 'round';
        g.beginPath();
        g.arc(0, -15, 5, 0, 7);
        g.moveTo(0, -10);
        g.lineTo(0, 0);
        g.lineTo(-5, 9);
        g.moveTo(0, 0);
        g.lineTo(5, 9);
        g.moveTo(-7, y > 0 ? -12 : -2);
        g.lineTo(0, -7);
        g.lineTo(7, y > 0 ? -12 : -2);
        g.stroke();
      } else {
        g.rotate(y > 0 ? q * 0.7 : 1.3);
        g.fillStyle = '#d9a066';
        g.fillRect(-2, -12, 4, 22);
        g.fillStyle = '#dfe3ea';
        g.fillRect(-9, -16, 18, 8);
      }
      g.restore();
      g.fillStyle = '#fff';
      g.font = '600 14px system-ui';
      g.textAlign = 'center';
      g.fillText(NAMES[k], x, base + 22);
      g.fillStyle = 'rgba(255,255,255,.65)';
      g.font = '12.5px system-ui';
      g.fillText(
        jump
          ? `${big((0.5 * 9.81) / PULL[k])} m`
          : y <= 0 && q > 0
            ? `${time(k).toFixed(1)} s`
            : `${Math.min(q, time(k)).toFixed(1)} s`,
        x,
        base + 39,
      );
    });
    if (speed > 1.05) {
      g.textAlign = 'left';
      g.fillStyle = 'rgba(255,255,255,.5)';
      g.fillText(`${speed.toFixed(speed < 10 ? 1 : 0)} times faster than real`, 10, 18);
    }
  });
  for (const k of all)
    row.append(
      h(
        'button',
        {
          'data-k': k,
          onclick: () => {
            set = set.includes(k)
              ? set.length > 1
                ? set.filter((x) => x !== k)
                : set
              : [...set, k].slice(-7);
            t = -0.8;
            press(row, (n) => set.includes(n.dataset.k!));
          },
        },
        NAMES[k],
      ),
    );
  for (const [n, m, j] of [
    ['Drop from 100 m', 100, false],
    ['Drop from 2 m', 2, false],
    ['Jump', 2, true],
  ] as [string, number, boolean][])
    modes.append(
      h(
        'button',
        {
          onclick: (e: Event) => {
            high = m;
            jump = j;
            t = -0.8;
            press(modes, (x) => x === e.currentTarget);
            say();
          },
        },
        n,
      ),
    );
  page.append(
    h('h2', {}, 'Drop a hammer'),
    h('p', {}, 'The same hammer, the same height, a different world under it.'),
    modes,
    s.cv,
    note,
    row,
  );
  press(row, (n) => set.includes(n.dataset.k!));
  press(modes, (n) => n === modes.firstChild);
  say();
  return s.stop;
}

// --- how long would it take --------------------------------------------------
export function travel(page: HTMLElement, topic: Topic) {
  const km = topic.ly ? topic.ly * 9.4607e12 : (topic.km ?? 384400),
    name = topic.name ?? 'the Moon',
    HOW: [string, number, string][] = [
      ['On foot', 5, '5 km/h, no sleep'],
      ['By car', 100, '100 km/h'],
      ['By airliner', 900, '900 km/h'],
      ['Like the Apollo crews', 39000, 'their top speed, 39,000 km/h'],
      ['Like Voyager 1', 61000, '61,000 km/h, leaving the solar system'],
      ['Like Parker Solar Probe', 692000, '692,000 km/h, the fastest thing we ever built'],
      ['A beam of light', 1.0793e9, '300,000 km every second'],
    ];
  const span = (hr: number) =>
      hr < 1 / 60
        ? `${big(hr * 3600)} seconds`
        : hr < 1
          ? `${big(hr * 60)} minutes`
          : hr < 48
            ? `${big(hr)} hours`
            : hr < 24 * 700
              ? `${big(hr / 24)} days`
              : `${big(hr / 8766)} years`,
    lg = HOW.map(([, v]) => Math.log10(km / v)),
    hi = Math.max(...lg),
    lo = Math.min(...lg) - 0.6;
  const age = km / 1.0793e9 / 8766,
    was: [number, string][] = [
      [0.001, 'You see it almost as it is now.'],
      [1, 'You see it as it was a short while ago.'],
      [80, 'The light you see now set out within one lifetime.'],
      [600, 'The light you see now set out before there were telescopes, or not long after.'],
      [6000, 'The light you see now set out in the time of old kingdoms, or of the first cities.'],
      [12000, 'The light you see now set out as the last ice age ended.'],
      [3e5, 'The light you see now set out when all people still lived by hunting and gathering.'],
      [6.6e7, 'The light you see now set out before there were any people.'],
      [4.5e9, 'The light you see now set out in the time of the dinosaurs, or long before.'],
      [2e10, 'The light you see now is older than the Earth.'],
    ];
  page.append(
    h('h2', {}, 'How long would it take?'),
    h(
      'p',
      {},
      `${name[0].toUpperCase() + name.slice(1)} is ${topic.ly ? `${big(topic.ly)} light-years` : `about ${big(km)} km`} away. In a straight line, without stopping:`,
    ),
    h(
      'div',
      { class: 'race' },
      ...HOW.map(([n, v, how], i) =>
        h(
          'div',
          {},
          h('b', {}, n),
          h('i', { style: `--w:${(((lg[i] - lo) / (hi - lo)) * 100).toFixed(1)}%;--d:${i * 0.09}s` }),
          h('span', {}, span(km / v)),
          h('small', {}, how),
        ),
      ),
    ),
    h(
      'p',
      { class: 'soft' },
      'Each step along a bar means ten times longer, otherwise the short ones could not be seen.',
    ),
    h('p', {}, was.find(([y]) => age <= y)?.[1] ?? ''),
  );
}

// --- light beside a black hole -----------------------------------------------
export function light(page: HTMLElement) {
  let aim = 7,
    rays: { p: [number, number][]; end: number }[] = [],
    all = true;
  const note = h('p', { class: 'soft', 'aria-live': 'polite' }),
    out = h('output'),
    inp = h('input', {
      type: 'range',
      min: '0',
      max: '12',
      step: '0.02',
      value: '7',
      'aria-label': 'How far from the middle the light is aimed',
    }),
    row = h('div', { class: 'row' });
  // Exact paths of light round a hole that does not turn; lengths in half horizons.
  const path = (b: number) => {
    const p: [number, number][] = [],
      x0 = 26;
    let x = x0,
      y = b,
      vx = -1,
      vy = 0,
      end = 0;
    const L2 = b * b,
      dt = 0.02;
    const acc = (x: number, y: number) => {
      const r2 = x * x + y * y,
        k = (-3 * L2) / r2 ** 2.5;
      return [x * k, y * k];
    };
    for (let i = 0; i < 6000; i++) {
      let [ax, ay] = acc(x, y);
      vx += (ax * dt) / 2;
      vy += (ay * dt) / 2;
      x += vx * dt;
      y += vy * dt;
      [ax, ay] = acc(x, y);
      vx += (ax * dt) / 2;
      vy += (ay * dt) / 2;
      if (i % 3 === 0) p.push([x, y]);
      const r = Math.hypot(x, y);
      if (r < 2) {
        end = 1;
        break;
      }
      if (r > 30 && i > 200) break;
    }
    return { p, end };
  };
  const make = () => {
    rays = all ? Array.from({ length: 49 }, (_, i) => path((i - 24) * 0.5 + 0.001)) : [];
    const me = path(aim);
    rays.push(me);
    out.textContent = `${(aim / 2).toFixed(2)} horizons from the middle`;
    let turn = 0;
    for (let i = 1; i < me.p.length; i++) {
      const a = Math.atan2(me.p[i][1], me.p[i][0]) - Math.atan2(me.p[i - 1][1], me.p[i - 1][0]);
      turn += Math.atan2(Math.sin(a), Math.cos(a));
    }
    const bend = Math.abs(turn) * 57.3 - 180;
    note.textContent = me.end
      ? 'This light goes in and never comes out. Aimed any closer than 2.6 horizons, all light is lost, so the dark patch looks 2.6 times wider than the hole itself.'
      : bend > 300
        ? 'The light runs right round the hole before it leaves. Look there and you could see the back of your own head.'
        : bend > 90
          ? `The light is turned by about ${Math.round(bend)}°. You would see things that are behind you.`
          : `The light is bent by about ${Math.round(bend)}°. Stars behind the hole seem to move apart, and light can form a ring.`;
  };
  const s = sheet('Light passing a black hole', (g, W, H, _dt, t) => {
    const k = Math.min(W / 44, H / 27),
      X = (x: number) => W * 0.45 + x * k,
      Y = (y: number) => H / 2 - y * k;
    g.lineJoin = 'round';
    rays.forEach((r, i) => {
      const me = i === rays.length - 1;
      g.strokeStyle = me ? '#ffb46a' : r.end ? 'rgba(210,90,80,.34)' : 'rgba(150,190,255,.30)';
      g.lineWidth = me ? 3 : 1.2;
      g.beginPath();
      r.p.forEach(([x, y], j) => (j ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
      g.stroke();
      const at = Math.floor((t * 90) % 900);
      if (r.p[at]) {
        g.fillStyle = me ? '#fff' : 'rgba(255,255,255,.75)';
        g.beginPath();
        g.arc(X(r.p[at][0]), Y(r.p[at][1]), me ? 5 : 2, 0, 7);
        g.fill();
      }
    });
    g.strokeStyle = 'rgba(255,200,120,.6)';
    g.setLineDash([4, 5]);
    g.lineWidth = 1.3;
    g.beginPath();
    g.arc(X(0), Y(0), 3 * k, 0, 7);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(X(0), Y(0), 2 * k, 0, 7);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = 1;
    g.stroke();
  });
  inp.oninput = () => {
    aim = Number(inp.value);
    make();
  };
  s.cv.onpointerdown = s.cv.onpointermove = (e: PointerEvent) => {
    if (e.type === 'pointermove' && !e.buttons) return;
    const b = s.cv.getBoundingClientRect();
    aim = Math.min(12, Math.abs(b.height / 2 - (e.clientY - b.top)) / Math.min(b.width / 44, b.height / 27));
    inp.value = String(aim);
    make();
  };
  row.append(
    h(
      'button',
      {
        'aria-pressed': 'true',
        onclick: (e: Event) => {
          all = !all;
          (e.currentTarget as HTMLElement).setAttribute('aria-pressed', String(all));
          make();
        },
      },
      'Show many rays',
    ),
  );
  page.append(
    h('h2', {}, 'Light beside a black hole'),
    h('p', {}, 'Light comes from the right. Move the slider, or drag in the picture, to aim it.'),
    s.cv,
    h('div', { class: 'aim' }, inp, out),
    note,
    row,
    h(
      'p',
      { class: 'soft' },
      'The white circle is the horizon. On the dashed one light can circle, for a moment. These are the true paths for a hole that does not spin.',
    ),
  );
  make();
  return s.stop;
}

// --- how a planet is found ----------------------------------------------------
export function transit(page: HTMLElement, topic: Topic = {}) {
  let r = 0.1,
    days = 6,
    big1 = 1,
    pts: number[] = [];
  const note = h('p', { class: 'soft', 'aria-live': 'polite' }),
    row = h('div', { class: 'row' }),
    KINDS: [string, number, number, number][] = [
      ['Earth and the Sun', 0.00917, 1, 365],
      ['Jupiter and the Sun', 0.103, 1, 4333],
      ['TRAPPIST-1 e', 0.0706, 0.119, 6.1],
      ['Hot Jupiter HD 189733 b', 0.155, 0.75, 2.2],
    ];
  if (topic.k) KINDS.unshift([topic.name!, topic.k, topic.star!, topic.days!]);
  const shade = (d: number, k: number) => {
    if (d >= 1 + k) return 0;
    if (d <= 1 - k) return k * k * (1.18 - 0.35 * d * d);
    const a = Math.acos((d * d + k * k - 1) / (2 * d * k)),
      b = Math.acos((d * d + 1 - k * k) / (2 * d));
    return (
      ((k * k * a + b - 0.5 * Math.sqrt(Math.max(0, 4 * d * d - (1 + d * d - k * k) ** 2))) / Math.PI) * 0.9
    );
  };
  const s = sheet('A planet passing in front of its star, and the light it blocks', (g, W, H, _d, t) => {
    const R = Math.min(H * 0.2, W * 0.15) * (0.55 + 0.45 * big1),
      cx = W / 2,
      cy = H * 0.27,
      u = ((t / 7) % 1) * 5 - 2.5,
      k = r,
      x = cx + u * R,
      dip = shade(Math.hypot(u, 0.2), k),
      gr = g.createRadialGradient(cx, cy, 0, cx, cy, R),
      warm = big1 < 0.3;
    gr.addColorStop(0, warm ? '#ffb27a' : '#fff6de');
    gr.addColorStop(0.75, warm ? '#f07a3c' : '#ffd890');
    gr.addColorStop(1, warm ? '#a83c18' : '#e89a48');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(cx, cy, R, 0, 7);
    g.fill();
    g.fillStyle = Math.abs(u) < 1.1 ? '#050406' : '#3b3f4a';
    g.beginPath();
    g.arc(x, cy + R * 0.2, Math.max(1, R * k), 0, 7);
    g.fill();
    const deep = Math.max(k * k * 1.18, 1e-6),
      y0 = H * 0.6,
      yh = H * 0.28,
      Yy = (v: number) => y0 + (v / deep) * yh * 0.8,
      i = Math.floor(((u + 2.5) / 5) * 220);
    if (i < 2) pts = [];
    pts[i] = dip + (Math.random() - 0.5) * 6e-5;
    g.strokeStyle = 'rgba(255,255,255,.2)';
    g.beginPath();
    g.moveTo(30, y0);
    g.lineTo(W - 20, y0);
    g.stroke();
    g.fillStyle = '#9fc2ff';
    pts.forEach((v, j) => g.fillRect(30 + (j / 220) * (W - 50), Yy(v) - 1.5, 3, 3));
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.font = '13px system-ui';
    g.fillText('Light that reaches us', 30, y0 - 12);
  });
  const pick = (i: number) => {
    const [n, k, st, d] = KINDS[i];
    r = k;
    big1 = st;
    days = d;
    pts = [];
    press(row, (x) => x === row.children[i]);
    const dip = k * k * 100;
    note.textContent = `${n}: the star loses ${dip < 0.1 ? dip.toFixed(4) : dip.toFixed(1)}% of its light, and it happens again every ${days < 400 ? `${days} days` : `${(days / 365.25).toFixed(0)} years`}. ${k < 0.02 ? 'That is so little that the flicker of the star nearly hides it.' : 'The depth tells the size of the planet, the time between two dips tells its year.'}`;
  };
  KINDS.forEach(([n], i) => row.append(h('button', { onclick: () => pick(i) }, n)));
  page.append(
    h('h2', {}, 'Find a planet yourself'),
    h(
      'p',
      {},
      'We almost never see these planets. We see their stars get a little dimmer when they pass in front.',
    ),
    row,
    s.cv,
    note,
    h('p', { class: 'soft' }, 'About three quarters of the 6,000 known planets were found like this.'),
  );
  pick(topic.k ? 0 : 3);
  return s.stop;
}

// --- the sound of space -------------------------------------------------------
type Voice = (
  c: AudioContext,
  out: AudioNode,
) => { stop: () => void; beat?: number; pitch?: (t: number) => number };
const pulse =
  (hz: number, tone: number): Voice =>
  (c, out) => {
    const n = c.createBufferSource(),
      len = Math.max(1, Math.ceil(1 / hz)),
      b = c.createBuffer(1, c.sampleRate * len, c.sampleRate),
      d = b.getChannelData(0),
      per = c.sampleRate / hz,
      w = Math.min(per * 0.3, c.sampleRate * 0.012);
    for (let i = 0; i < d.length; i++) {
      const p = i % per;
      d[i] = p < w ? Math.sin((p / c.sampleRate) * 6.283 * tone) * (1 - p / w) ** 1.5 : 0;
    }
    n.buffer = b;
    n.loop = true;
    n.loopEnd = Math.max(1, Math.floor(hz * len)) / hz;
    n.connect(out);
    n.start();
    return { stop: () => n.stop(), beat: hz };
  };
const tones =
  (list: [number, number][], wob = 0): Voice =>
  (c, out) => {
    const o = list.map(([f, v]) => {
      const s = c.createOscillator(),
        g = c.createGain(),
        l = c.createOscillator(),
        lg = c.createGain();
      s.frequency.value = f;
      g.gain.value = v;
      l.frequency.value = 0.07 + Math.random() * 0.2;
      lg.gain.value = v * wob;
      l.connect(lg).connect(g.gain);
      s.connect(g).connect(out);
      s.start();
      l.start();
      return [s, l];
    });
    return { stop: () => o.flat().forEach((s) => s.stop()), pitch: () => list[0][0] };
  };
const octaves = (days: number) => {
  let f = 1 / (days * 86400),
    n = 0;
  while (f < 130) {
    f *= 2;
    n++;
  }
  return { f, n };
};
const orbit = (days: number): Voice => {
  const { f } = octaves(days);
  return tones(
    [
      [f, 0.3],
      [f * 2, 0.09],
      [f * 1.5, 0.07],
      [f * 3, 0.03],
    ],
    0.5,
  );
};
const chirp: Voice = (c, out) => {
  let live = true,
    timer = 0,
    o: OscillatorNode | null = null,
    t0 = c.currentTime;
  const once = () => {
    if (!live) return;
    o = c.createOscillator();
    const g = c.createGain(),
      t = c.currentTime + 0.05,
      T = 1.6;
    t0 = t;
    o.connect(g).connect(out);
    g.gain.setValueAtTime(0.02, t);
    for (let i = 0; i <= 80; i++) {
      const q = (i / 80) * T,
        left = Math.max(T - q, 0.004),
        f = Math.min(250, 35 * (T / left) ** 0.375 * 0.95);
      o.frequency.linearRampToValueAtTime(f * 1.6, t + q);
      g.gain.linearRampToValueAtTime(0.05 + 0.5 * (f / 250), t + q);
    }
    g.gain.exponentialRampToValueAtTime(0.001, t + T + 0.12);
    o.start(t);
    o.stop(t + T + 0.2);
    timer = window.setTimeout(once, 2900);
  };
  once();
  return {
    stop: () => {
      live = false;
      clearTimeout(timer);
      try {
        o?.stop();
      } catch {
        /* ended */
      }
    },
    pitch: () => 56 * Math.min(4, (1.6 / Math.max(0.03, 1.6 - (c.currentTime - t0))) ** 0.375),
  };
};
const YEAR: Record<string, number> = {
  mercury: 87.97,
  venus: 224.7,
  earth: 365.26,
  mars: 686.98,
  jupiter: 4332.6,
  saturn: 10759,
  uranus: 30687,
  neptune: 60190,
  moon: 27.32,
  pluto: 90560,
};
export function listen(page: HTMLElement, topic: Topic) {
  const LIST: [string, string, Voice, string][] = [
    [
      'sun',
      'The Sun',
      tones(
        [
          [110, 0.3],
          [116, 0.2],
          [122.5, 0.18],
          [104, 0.14],
          [128, 0.1],
        ],
        0.9,
      ),
      'The Sun rings like a bell. One swing takes about five minutes, so the notes are raised about 36,000 times to reach your ears. Their spacing tells us how old the Sun is inside.',
    ],
    [
      'pulsar',
      'Vela pulsar',
      pulse(11.19, 900),
      'Real rhythm, no change of speed: this dead star turns 11 times a second, and its beam sweeps over us each time.',
    ],
    [
      'crab',
      'Crab pulsar',
      pulse(29.95, 1100),
      'Real rhythm: 30 turns a second. It is what is left of a star that people saw explode in the year 1054.',
    ],
    [
      'fast',
      'The fastest known pulsar',
      pulse(716, 716),
      'Real rhythm: 716 turns a second. The ball is as heavy as the Sun and more, and its equator moves at up to a quarter of the speed of light.',
    ],
    [
      'slow',
      'First pulsar ever found',
      pulse(0.7477, 700),
      'Real rhythm: one turn in 1.337 seconds. Jocelyn Bell found it in 1967. For a short time it was called LGM, for little green men.',
    ],
    [
      'hole',
      'Two black holes meet',
      chirp,
      'The shape of the signal of September 2015, raised by half and stretched so that you can hear it. Space itself shook; the real signal lasted 0.2 seconds.',
    ],
    ...Object.entries(YEAR).map(([k, d]): [string, string, Voice, string] => {
      const { n } = octaves(d);
      return [
        k,
        k === 'moon' ? 'The Moon' : k[0].toUpperCase() + k.slice(1),
        orbit(d),
        `One ${k === 'moon' ? 'trip round the Earth' : 'year'} here is ${d < 1000 ? `${Math.round(d)} days` : `${Math.round(d / 365.25)} Earth years`}. That is its note, raised by ${n} octaves. No microphone could hear it: this is a fact turned into a tone.`,
      ];
    }),
  ];
  let ctx: AudioContext | null = null,
    now: ReturnType<Voice> | null = null,
    an: AnalyserNode | null = null,
    id = '',
    buf = new Uint8Array(1024);
  const row = h('div', { class: 'row' }),
    note = h(
      'p',
      { 'aria-live': 'polite' },
      'Space is silent, because there is no air. But many things in it have a rhythm, and a rhythm can be played.',
    );
  const halt = () => {
      now?.stop();
      now = null;
      id = '';
      press(row, () => false);
    },
    play = (i: number) => {
      const [k, , v, text] = LIST[i];
      if (id === k) {
        halt();
        return;
      }
      halt();
      if (!ctx) {
        ctx = new AudioContext();
        an = ctx.createAnalyser();
        an.fftSize = 2048;
        buf = new Uint8Array(an.fftSize);
        const g = ctx.createGain();
        g.gain.value = 0.55;
        g.connect(an).connect(ctx.destination);
        (an as AnalyserNode & { front?: GainNode }).front = g;
      }
      void ctx.resume();
      id = k;
      now = v(ctx, (an as AnalyserNode & { front: GainNode }).front);
      note.textContent = text;
      press(row, (n) => n === row.children[i]);
    };
  LIST.forEach(([, n], i) => row.append(h('button', { onclick: () => play(i) }, n)));
  const s = sheet('The wave that you hear', (g, W, H, _d, t) => {
    const mid = H / 2;
    if (an && now) an.getByteTimeDomainData(buf);
    else buf.fill(128);
    g.lineWidth = 2.5;
    const gr = g.createLinearGradient(0, 0, W, 0);
    gr.addColorStop(0, '#7fb4ff');
    gr.addColorStop(0.5, '#ffb46a');
    gr.addColorStop(1, '#e88a9a');
    g.strokeStyle = gr;
    g.beginPath();
    for (let i = 0; i < buf.length; i++) {
      const x = (i / buf.length) * W,
        y = mid + ((buf[i] - 128) / 128) * H * 0.62 + (now ? 0 : Math.sin(i * 0.02 + t) * 3);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
    if (now?.beat && now.beat < 40) {
      const a = t * now.beat * 6.283;
      g.save();
      g.translate(W - 60, 56);
      g.rotate(a);
      g.fillStyle = 'rgba(160,200,255,.45)';
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-10, -44);
      g.lineTo(10, -44);
      g.moveTo(0, 0);
      g.lineTo(-10, 44);
      g.lineTo(10, 44);
      g.fill();
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(0, 0, 8, 0, 7);
      g.fill();
      g.restore();
    }
  });
  page.append(h('h2', {}, 'Listen to space'), row, s.cv, note);
  const at = LIST.findIndex(([k]) => k === topic.id);
  if (at >= 0) play(at);
  return () => {
    s.stop();
    halt();
    void ctx?.close();
  };
}
