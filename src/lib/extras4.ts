import { moonPhase } from './ephem';
import { h, slide, stageOf } from './extras3';
import type { Topic } from './extras2';

/** Five more pages: without a spacesuit, sunsets, weather, driving by radio, and the Moon month by month. */
const lerp = (a: number, b: number, t: number) => a + (b - a) * t,
  clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  soft = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
const tabs = (list: [string, string][], now: () => string, on: (id: string) => void) => {
  const row = h('div', { class: 'row' }),
    mark = () =>
      [...row.children].forEach((b, i) => b.setAttribute('aria-pressed', String(list[i][0] === now())));
  row.append(
    ...list.map(([id, name]) =>
      h(
        'button',
        {
          onclick: () => {
            on(id);
            mark();
          },
        },
        name,
      ),
    ),
  );
  mark();
  return row;
};

// --- without a spacesuit --------------------------------------------------------
interface Danger {
  name: string;
  bar: string;
  temp: string;
  air: string;
  /** Seconds until you faint, or 0 when you do not. */ faint: number;
  need: [string, boolean][];
  steps: [number, string][];
  end: string;
}
const NEED = (p: boolean, o: boolean, w: boolean, c: boolean, r: boolean): [string, boolean][] => [
  ['Pressure suit', p],
  ['Oxygen', o],
  ['Heating', w],
  ['Cooling', c],
  ['Shelter from radiation', r],
];
const EMPTY: [number, string][] = [
  [0, 'The air rushes out of your lungs. Do not hold your breath: that would tear them.'],
  [3, 'You feel your skin swell a little. It is tight enough to hold you together, so you do not burst.'],
  [6, 'The water on your tongue begins to boil. A man in a NASA test chamber felt exactly this in 1966.'],
  [9, 'Your blood carries less and less oxygen to your brain. Everything looks grey.'],
  [13, 'You faint. You do not feel cold yet, because nothing around you takes your warmth away.'],
];
const DANGERS: Record<string, Danger> = {
  moon: {
    name: 'The Moon',
    bar: 'none',
    temp: '120 °C by day, −130 °C at night',
    air: 'none',
    faint: 14,
    need: NEED(true, true, true, true, true),
    steps: EMPTY,
    end: 'If someone closes the door within about a minute and a half, you would probably recover.',
  },
  mars: {
    name: 'Mars',
    bar: '0.006 of ours',
    temp: '−60 °C on average',
    air: '95% carbon dioxide',
    faint: 14,
    need: NEED(true, true, true, false, true),
    steps: [
      [0, 'The wind is so thin that you hardly feel it.'],
      [4, 'Water boils at 0 °C in air this thin, so your tongue goes dry at once.'],
      [9, 'You breathe in, and get nothing: there is almost no oxygen.'],
      [14, 'You faint, as fast as in empty space.'],
    ],
    end: 'Mars looks like a desert on Earth, but for your body it is nearly empty space.',
  },
  venus: {
    name: 'Venus',
    bar: '92 times ours',
    temp: '464 °C, day and night',
    air: '96% carbon dioxide',
    faint: 1,
    need: NEED(true, true, false, true, false),
    steps: [
      [0, 'It is hotter than a pizza oven, and the air presses like the sea 900 metres down.'],
      [1, 'It ends at once.'],
    ],
    end: 'Even machines give up here. The record is about two hours, held by the lander Venera 13 from 1982.',
  },
  titan: {
    name: 'Titan',
    bar: '1.5 times ours',
    temp: '−179 °C',
    air: '95% nitrogen',
    faint: 20,
    need: NEED(false, true, true, false, false),
    steps: [
      [0, 'The pressure is pleasant. You need no pressure suit here, as nowhere else away from Earth.'],
      [5, 'The cold bites. It is colder than anything ever measured in nature on Earth.'],
      [12, 'Each breath is cold nitrogen. There is no oxygen in it.'],
      [20, 'You faint.'],
    ],
    end: 'With an oxygen mask and a very warm suit you could walk around. You could even fly with wings on your arms.',
  },
  jupiter: {
    name: 'In the clouds of Jupiter',
    bar: 'like ours, at one height',
    temp: '−108 °C at that height',
    air: 'hydrogen and helium',
    faint: 18,
    need: NEED(false, true, true, false, true),
    steps: [
      [0, 'There is no ground. You fall, and gravity pulls 2.5 times as hard as at home.'],
      [6, 'A storm wind carries you along. Your voice is high, from the light gas.'],
      [18, 'You faint, because there is no oxygen.'],
    ],
    end: 'Deeper down it gets as hot as an oven, and the pressure crushes any ship.',
  },
  europa: {
    name: 'Europa',
    bar: 'almost none',
    temp: '−160 °C',
    air: 'a trace of oxygen',
    faint: 14,
    need: NEED(true, true, true, false, true),
    steps: EMPTY,
    end: 'Even in a good suit you could not stay. In one day you would get about 5 sieverts of radiation from the belts of Jupiter, and that is deadly.',
  },
  mercury: {
    name: 'Mercury',
    bar: 'none',
    temp: '430 °C by day, −180 °C at night',
    air: 'none',
    faint: 14,
    need: NEED(true, true, true, true, true),
    steps: EMPTY,
    end: 'Near the line between day and night the ground is mild. You could stay there by walking slowly, at about 4 km an hour.',
  },
  pluto: {
    name: 'Pluto',
    bar: 'a hundred-thousandth of ours',
    temp: '−230 °C',
    air: 'a little nitrogen',
    faint: 14,
    need: NEED(true, true, true, false, true),
    steps: EMPTY,
    end: 'At noon it is about as bright as it is at home just after sunset. You could read a book.',
  },
  earth: {
    name: 'Earth',
    bar: 'just right',
    temp: '15 °C on average',
    air: '21% oxygen',
    faint: 0,
    need: NEED(false, false, false, false, false),
    steps: [
      [0, 'You breathe in.'],
      [4, 'You breathe out.'],
      [8, 'Nothing happens. It is the only place we know where that is true.'],
    ],
    end: 'All of it is kept in a layer of air as thin, for its size, as the skin of an apple.',
  },
};
export function suit(page: HTMLElement, topic: Topic = {}) {
  let id = topic.id && DANGERS[topic.id] ? topic.id : 'mars',
    t = -1;
  const cv = h('canvas', { class: 'play', 'aria-label': 'What you would see, and a clock' }),
    list = h('div', { class: 'gcard', 'aria-live': 'polite' }),
    facts = h('p', { class: 'soft' }),
    need = h('div', { class: 'row' }),
    go = h('button', { class: 'primary' }),
    end = h('p', { class: 'verdict' });
  const show = () => {
    const d = DANGERS[id];
    t = -1;
    list.replaceChildren(h('p', {}, 'The door is still closed.'));
    facts.textContent = `Pressure: ${d.bar}. Temperature: ${d.temp}. Air: ${d.air}.`;
    need.replaceChildren(
      ...d.need.map(([n, y]) => h('span', { class: y ? 'need yes' : 'need' }, `${n}: ${y ? 'yes' : 'no'}`)),
    );
    go.textContent = 'Open the door';
    end.textContent = '';
  };
  go.onclick = () => {
    t = 0;
    list.replaceChildren();
    end.textContent = '';
    go.textContent = 'Close the door and try again';
  };
  const col: Record<string, [string, string, string]> = {
    moon: ['#020203', '#0b0b0d', '#77736e'],
    mars: ['#c69468', '#e2bd94', '#8a4a2a'],
    venus: ['#c98a34', '#f0c068', '#5e3a18'],
    titan: ['#a8702a', '#d8a04c', '#4a3018'],
    jupiter: ['#8fa6b8', '#e8d2b0', '#b98a5e'],
    europa: ['#020205', '#0a0c14', '#b8c4cc'],
    mercury: ['#020202', '#0a0908', '#8c8279'],
    pluto: ['#05070d', '#1a2436', '#c9b09a'],
    earth: ['#3f7fc8', '#bcdcf4', '#4d7a35'],
  };
  const stop = stageOf(cv, (g, W, H, dt) => {
    const d = DANGERS[id],
      [a, b, c] = col[id];
    if (t >= 0) {
      const was = t;
      t += dt;
      for (const [s, x] of d.steps)
        if ((s >= was && s < t) || (s === 0 && was === 0)) {
          if (![...list.children].some((n) => n.lastChild?.textContent === x))
            list.append(h('p', {}, h('b', {}, s ? `${s} s ` : 'Now '), x));
        }
      const last = d.steps[d.steps.length - 1][0];
      if (was < last + 2 && t >= last + 2) end.textContent = d.end;
    }
    const q = g.createLinearGradient(0, 0, 0, H * 0.72);
    q.addColorStop(0, a);
    q.addColorStop(1, b);
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
    if (['moon', 'mercury', 'europa', 'pluto'].includes(id)) {
      g.fillStyle = '#fff';
      for (let i = 0; i < 150; i++) {
        g.globalAlpha = 0.25 + 0.6 * ((i * 0.618) % 1);
        g.fillRect(((i * 0.7548) % 1) * W, ((i * 0.5698) % 1) * H * 0.62, 1.4, 1.4);
      }
      g.globalAlpha = 1;
    }
    if (id !== 'jupiter') {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += 6)
        g.lineTo(
          x,
          H *
            (0.68 +
              0.045 * Math.sin(x * 0.006 + 1) +
              0.02 * Math.sin(x * 0.021) +
              0.008 * Math.sin(x * 0.07)),
        );
      g.lineTo(W, H);
      g.fill();
      const s = g.createLinearGradient(0, H * 0.62, 0, H);
      s.addColorStop(0, 'rgba(0,0,0,0)');
      s.addColorStop(1, 'rgba(0,0,0,.45)');
      g.fillStyle = s;
      g.fillRect(0, H * 0.6, W, H * 0.4);
    } else
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 2 ? 'rgba(190,140,95,.35)' : 'rgba(245,230,205,.35)';
        g.beginPath();
        g.ellipse(
          W * (0.5 + 0.2 * Math.sin(i * 2 + Math.max(t, 0) * 0.1)),
          H * (0.45 + i * 0.07),
          W * 0.8,
          H * 0.05,
          0.03 * Math.sin(i),
          0,
          7,
        );
        g.fill();
      }
    if (t >= 0 && d.faint) {
      const k = soft(d.faint * 0.35, d.faint, t),
        r = Math.hypot(W, H) * 0.5,
        v = g.createRadialGradient(
          W / 2,
          H / 2,
          r * Math.max(0, 0.95 - k * 1.05),
          W / 2,
          H / 2,
          r * (1.25 - k),
        );
      v.addColorStop(0, `rgba(4,3,5,${k ** 3})`);
      v.addColorStop(1, `rgba(4,3,5,${0.25 + 0.75 * k})`);
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);
    }
    if (t < 0) {
      g.fillStyle = 'rgba(16,15,19,.55)';
      g.fillRect(0, 0, W, H);
    }
    g.fillStyle = '#f4ece2';
    g.font = "700 30px 'Hanken Grotesk Variable', sans-serif";
    g.fillText(t < 0 ? d.name : `${Math.min(t, 99).toFixed(1)} s`, 18, 42);
    if (t >= 0 && d.faint) {
      const k = clamp(1 - t / d.faint);
      g.fillStyle = 'rgba(255,255,255,.2)';
      g.fillRect(18, 58, 170, 7);
      g.fillStyle = k > 0.4 ? '#8fd6a2' : '#f07a50';
      g.fillRect(18, 58, 170 * k, 7);
      g.font = "14px 'Hanken Grotesk Variable', sans-serif";
      g.fillStyle = '#f4ece2';
      g.fillText('Oxygen for your brain', 18, 84);
    }
  });
  show();
  page.append(
    h('h2', {}, 'Without a spacesuit'),
    h('p', {}, 'What would happen if you stepped outside in your normal clothes?'),
    tabs(
      Object.entries(DANGERS).map(([k, d]) => [k, d.name]),
      () => id,
      (k) => {
        id = k;
        show();
      },
    ),
    cv,
    facts,
    h('div', { class: 'row tools' }, go),
    list,
    end,
    h('h3', {}, 'What you would need'),
    need,
    h(
      'p',
      { class: 'soft' },
      'Based on: a NASA accident in a vacuum chamber in 1966, tests by the US Air Force in the 1960s, and measurements by space probes. The times are typical, not exact. Nobody has stood on most of these worlds.',
    ),
  );
  return stop;
}

// --- sunsets --------------------------------------------------------------------
type C3 = [number, number, number];
interface Dusk {
  name: string;
  deg: number;
  mins: number;
  zen: C3;
  hor: C3;
  low: C3;
  glow: C3;
  air: number;
  haze: number;
  hill: C3;
  say: string;
  kind: string;
}
const DUSK: Record<string, Dusk> = {
  earth: {
    name: 'Earth',
    deg: 0.53,
    mins: 2.1,
    zen: [62, 118, 205],
    hor: [190, 218, 240],
    low: [255, 128, 48],
    glow: [255, 214, 150],
    air: 1,
    haze: 0.1,
    hill: [40, 58, 36],
    say: 'Air scatters blue light away on the long path, and red is what is left.',
    kind: 'Photographed every day',
  },
  mars: {
    name: 'Mars',
    deg: 0.35,
    mins: 1.4,
    zen: [178, 128, 86],
    hor: [224, 186, 142],
    low: [150, 172, 196],
    glow: [190, 216, 242],
    air: 0.8,
    haze: 0.35,
    hill: [92, 48, 28],
    say: 'The other way round: the sky is butter-brown, and close to the Sun it turns blue. The dust in the air has just the right size for that.',
    kind: 'Photographed by Spirit, Curiosity and others',
  },
  titan: {
    name: 'Titan',
    deg: 0.056,
    mins: 3.7,
    zen: [150, 98, 38],
    hor: [206, 146, 64],
    low: [150, 84, 30],
    glow: [214, 140, 62],
    air: 1,
    haze: 0.96,
    hill: [52, 34, 18],
    say: 'You never see the Sun itself. The whole orange sky slowly goes dark, and it stays dim for days.',
    kind: 'Calculated from measurements by Huygens',
  },
  venus: {
    name: 'Venus',
    deg: 0.74,
    mins: 350,
    zen: [205, 146, 62],
    hor: [238, 186, 96],
    low: [196, 112, 40],
    glow: [240, 180, 90],
    air: 1,
    haze: 0.99,
    hill: [70, 44, 22],
    say: 'Clouds 20 km thick hide the Sun. The light only fades, and very slowly: one day here lasts 117 of ours.',
    kind: 'Calculated from measurements by Venera',
  },
  moon: {
    name: 'The Moon',
    deg: 0.53,
    mins: 62,
    zen: [3, 3, 5],
    hor: [3, 3, 5],
    low: [3, 3, 5],
    glow: [255, 252, 244],
    air: 0,
    haze: 0,
    hill: [70, 67, 63],
    say: 'No air, so no colours. The white Sun takes an hour to sink, and then it is suddenly night for two weeks.',
    kind: 'Photographed by Surveyor in 1966 and later',
  },
  mercury: {
    name: 'Mercury',
    deg: 1.4,
    mins: 980,
    zen: [3, 3, 4],
    hor: [3, 3, 4],
    low: [3, 3, 4],
    glow: [255, 250, 238],
    air: 0,
    haze: 0,
    hill: [74, 66, 58],
    say: 'The Sun is almost three times as wide as at home. In some places it sinks, comes back up for a while, and sinks again.',
    kind: 'Calculated. No lander has been there',
  },
  uranus: {
    name: 'Uranus',
    deg: 0.028,
    mins: 0.08,
    zen: [40, 120, 150],
    hor: [130, 205, 214],
    low: [70, 150, 170],
    glow: [220, 250, 250],
    air: 1,
    haze: 0.45,
    hill: [60, 132, 148],
    say: 'From blue through turquoise to green. There is no ground, so this is the view from a balloon in the clouds.',
    kind: 'From a computer model by NASA',
  },
  pluto: {
    name: 'Pluto',
    deg: 0.013,
    mins: 0.33,
    zen: [6, 9, 18],
    hor: [38, 62, 104],
    low: [70, 110, 170],
    glow: [255, 252, 246],
    air: 0.35,
    haze: 0.05,
    hill: [118, 96, 82],
    say: 'The Sun is only a very bright star. Thin layers of haze shine blue above the ground.',
    kind: 'Seen from space by New Horizons',
  },
};
export function sunset(page: HTMLElement, topic: Topic = {}) {
  let id = topic.id && DUSK[topic.id] && topic.id !== 'earth' ? topic.id : 'mars',
    alt = 7,
    run = true;
  const cv = h('canvas', { class: 'play', 'aria-label': 'Two sunsets side by side: Earth on the left' }),
    say = h('p', { class: 'verdict' }),
    fact = h('p', { class: 'soft' }),
    lo = document.createElement('canvas'),
    W0 = 150,
    H0 = 170;
  lo.width = W0;
  lo.height = H0;
  const lg = lo.getContext('2d')!,
    img = lg.createImageData(W0, H0);
  /** The sky, worked out dot by dot on a small picture that is then drawn large and soft. */
  const draw = (g: CanvasRenderingContext2D, d: Dusk, x0: number, W: number, H: number) => {
    const D = img.data,
      hor = 0.74,
      FOV = 34,
      asp = W / H,
      sy = hor - alt / FOV,
      day = soft(-9, 7, alt),
      red = 1 - soft(-1, 13, alt);
    for (let j = 0; j < H0; j++)
      for (let i = 0; i < W0; i++) {
        const u = (i + 0.5) / W0,
          v = (j + 0.5) / H0,
          el = Math.max(0, (hor - v) * FOV),
          dx = (u - 0.5) * asp * FOV,
          r = Math.hypot(dx, (v - sy) * FOV),
          up = 1 - Math.exp(-el * 0.1),
          near = Math.exp(-((dx * 0.045) ** 2) - el * 0.1) * red,
          k = (j * W0 + i) * 4,
          n = ((i * 7 + j * 13) % 5) * 0.4;
        for (let c = 0; c < 3; c++) {
          let q = lerp(d.hor[c], d.zen[c], up) * day;
          q = lerp(q, d.low[c] * (0.35 + 0.65 * soft(-10, 3, alt)), near * d.air);
          const gl = (Math.exp(-r * 0.16) * 0.5 + Math.exp(-r * 0.6) * 0.6) * d.air * soft(-7, 1, alt);
          q = lerp(q, d.glow[c], clamp(gl * (1 - d.haze * 0.6)));
          D[k + c] = q + n;
        }
        D[k + 3] = 255;
      }
    lg.putImageData(img, 0, 0);
    g.save();
    g.beginPath();
    g.rect(x0, 0, W, H);
    g.clip();
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(lo, x0, 0, W, H);
    const dark = 1 - soft(-8, 3, alt) * d.air;
    if (d.haze < 0.9 && dark > 0.1) {
      g.fillStyle = '#fff';
      for (let i = 0; i < 120; i++) {
        g.globalAlpha = dark * (0.15 + 0.7 * ((i * 0.618) % 1));
        g.fillRect(x0 + ((i * 0.7548) % 1) * W, ((i * 0.5698) % 1) * H * hor, 1.4, 1.4);
      }
      g.globalAlpha = 1;
    }
    const px = Math.max(1.4, (d.deg / FOV) * H * 0.5),
      SX = x0 + W / 2,
      SY = sy * H;
    if (d.haze < 0.9) {
      const f = 1 - d.haze * 0.4,
        R = Math.max(px * 5, 14),
        s = g.createRadialGradient(SX, SY, 0, SX, SY, R);
      s.addColorStop(0, `rgba(255,250,238,${0.75 * f})`);
      s.addColorStop(0.25, `rgba(${d.glow},${0.28 * f})`);
      s.addColorStop(1, `rgba(${d.glow},0)`);
      g.fillStyle = s;
      g.fillRect(SX - R, SY - R, R * 2, R * 2);
      g.fillStyle = d.air
        ? `rgb(${[255, lerp(246, 196, red * (d === DUSK.earth ? 1 : 0.2)), lerp(225, 120, red * (d === DUSK.earth ? 1 : 0.1))].map(Math.round)})`
        : '#fffdf6';
      g.beginPath();
      g.arc(SX, SY, px, 0, 7);
      g.fill();
    }
    const lit = d.air ? 0.1 + 0.55 * day : alt > -d.deg / 2 ? 0.75 : 0.05;
    g.fillStyle = `rgb(${d.hill.map((c) => Math.round(c * lit))})`;
    g.beginPath();
    g.moveTo(x0, H);
    for (let x = 0; x <= W; x += 4)
      g.lineTo(
        x0 + x,
        H *
          (hor +
            0.008 * Math.sin(x * 0.02 + d.deg * 9) +
            0.012 * Math.sin(x * 0.0071 + d.mins) +
            0.003 * Math.sin(x * 0.09)),
      );
    g.lineTo(x0 + W, H);
    g.fill();
    g.fillStyle = '#fff';
    g.shadowColor = '#000';
    g.shadowBlur = 6;
    g.font = "700 19px 'Hanken Grotesk Variable', sans-serif";
    g.fillText(d.name, x0 + 14, 30);
    g.restore();
  };
  const sl = slide(
      'Height of the Sun',
      -10,
      15,
      0.1,
      alt,
      (v) => `${v > 0 ? '' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(0)}°`,
      (v) => {
        alt = v;
        run = false;
        bt.setAttribute('aria-pressed', 'false');
      },
    ),
    bt = h(
      'button',
      {
        'aria-pressed': 'true',
        onclick: () => {
          run = !run;
          bt.setAttribute('aria-pressed', String(run));
        },
      },
      'Let it set',
    );
  const stop = stageOf(cv, (g, W, H, dt) => {
    if (run) {
      alt -= dt * 1.5;
      if (alt < -10) alt = 13;
      (sl.querySelector('input') as HTMLInputElement).value = String(alt);
      sl.querySelector('output')!.textContent = `${alt < 0 ? '−' : ''}${Math.abs(alt).toFixed(0)}°`;
    }
    draw(g, DUSK.earth, 0, W / 2 - 2, H);
    draw(g, DUSK[id], W / 2 + 2, W / 2 - 2, H);
  });
  const time = (m: number) =>
      m < 0.5
        ? `${Math.round(m * 60)} seconds`
        : m < 90
          ? `${m < 10 ? m.toFixed(1) : Math.round(m)} minutes`
          : `${Math.round(m / 60)} hours`,
    ui = () => {
      const d = DUSK[id];
      say.textContent = d.say;
      fact.textContent = `The Sun looks ${(d.deg / 0.53).toFixed(d.deg < 0.1 ? 2 : 1)} times as wide as at home. From first touch to gone: ${time(d.mins)}. On Earth it is about 2 minutes. ${d.kind}.`;
    };
  ui();
  page.append(
    h('h2', {}, 'Sunset on other worlds'),
    h('p', {}, 'Earth on the left, another world on the right, at the same moment of their evening.'),
    tabs(
      Object.entries(DUSK)
        .filter(([k]) => k !== 'earth')
        .map(([k, d]) => [k, d.name]),
      () => id,
      (k) => {
        id = k;
        ui();
      },
    ),
    cv,
    h('div', { class: 'row tools' }, bt),
    sl,
    say,
    fact,
    h(
      'p',
      { class: 'soft' },
      'The size of the Sun and the times are calculated for the equator. The colours follow photos or measurements where there are any; the hills are drawn.',
    ),
  );
  return stop;
}

// --- weather --------------------------------------------------------------------
type Fall = 'none' | 'dust' | 'acid' | 'methane' | 'snow' | 'glass' | 'iron' | 'diamond' | 'rain';
interface Report {
  name: string;
  hi: string;
  lo: string;
  wind: string;
  w: number;
  fall: Fall;
  sky: [string, string];
  head: string;
  say: string;
  sure: string;
}
const REPORT: Record<string, Report> = {
  mercury: {
    name: 'Mercury',
    hi: '430 °C',
    lo: '−180 °C',
    wind: 'no air, no wind',
    w: 0,
    fall: 'none',
    sky: ['#020203', '#15120f'],
    head: 'Sunny for the next 88 days',
    say: 'Then 88 days of night. No other planet swings between such heat and such cold.',
    sure: 'Measured',
  },
  venus: {
    name: 'Venus',
    hi: '464 °C',
    lo: '464 °C',
    wind: '360 km/h up in the clouds, 3 km/h on the ground',
    w: 3,
    fall: 'acid',
    sky: ['#b57a2a', '#e9bd6b'],
    head: 'Clouds, as always',
    say: 'It rains sulfuric acid, but the drops dry up in the heat long before they reach the ground.',
    sure: 'Measured by Venera, Pioneer and others',
  },
  earth: {
    name: 'Earth',
    hi: '56.7 °C, the record',
    lo: '−89.2 °C, the record',
    wind: '408 km/h, the strongest gust',
    w: 6,
    fall: 'rain',
    sky: ['#5b7fa8', '#b9cbd8'],
    head: 'A little of everything',
    say: 'The only weather we know with liquid water falling all the way to the ground.',
    sure: 'Measured by the World Meteorological Organization',
  },
  moon: {
    name: 'The Moon',
    hi: '120 °C',
    lo: '−130 °C',
    wind: 'no air, no wind',
    w: 0,
    fall: 'none',
    sky: ['#020203', '#0d0d0f'],
    head: 'No weather',
    say: 'But some deep craters at the poles have not seen the Sun for two thousand million years. It is −240 °C in there.',
    sure: 'Measured by Lunar Reconnaissance Orbiter',
  },
  mars: {
    name: 'Mars',
    hi: '−10 °C',
    lo: '−76 °C',
    wind: '20 km/h, gusts of 90',
    w: 7,
    fall: 'dust',
    sky: ['#a8764c', '#d9b083'],
    head: 'Clear, with dust devils after noon',
    say: 'Every few years a dust storm covers the whole planet for weeks. In 2018 one of them ended the life of Opportunity.',
    sure: 'Measured by Curiosity in Gale Crater, typical numbers',
  },
  jupiter: {
    name: 'Jupiter',
    hi: '−108 °C in the upper clouds',
    lo: 'much hotter deeper down',
    wind: '430 km/h around the Great Red Spot',
    w: 14,
    fall: 'none',
    sky: ['#a5764e', '#e6cda6'],
    head: 'Storm, for at least 190 years',
    say: 'Its lightning can be stronger than ours, and balls of ammonia and water may fall like hail.',
    sure: 'Measured by Voyager, Galileo and Juno',
  },
  saturn: {
    name: 'Saturn',
    hi: '−139 °C',
    lo: 'warmer below',
    wind: '1,800 km/h at the equator',
    w: 22,
    fall: 'none',
    sky: ['#a68a58', '#ecd9aa'],
    head: 'Very windy',
    say: 'At its north pole a jet stream blows in a hexagon, each side wider than the Earth.',
    sure: 'Measured by Cassini',
  },
  titan: {
    name: 'Titan',
    hi: '−179 °C',
    lo: '−181 °C',
    wind: '3 km/h on the ground',
    w: 1,
    fall: 'methane',
    sky: ['#7d5420', '#c58e3e'],
    head: 'Drizzle of methane',
    say: 'The drops are bigger than ours and fall as slowly as snow. They fill rivers and seas.',
    sure: 'Measured by Huygens and Cassini',
  },
  uranus: {
    name: 'Uranus',
    hi: '−197 °C',
    lo: '−224 °C, the coldest of all planets',
    wind: '900 km/h',
    w: 15,
    fall: 'none',
    sky: ['#5fa9b5', '#b9e2e6'],
    head: 'Calm and hazy',
    say: 'In spring storms wake up that are as wide as a continent.',
    sure: 'Measured by Voyager 2, Hubble and Webb',
  },
  neptune: {
    name: 'Neptune',
    hi: '−201 °C',
    lo: '−218 °C',
    wind: '2,000 km/h',
    w: 26,
    fall: 'diamond',
    sky: ['#1c3f8f', '#6b9be0'],
    head: 'The fastest winds of the solar system',
    say: 'Deep inside it may rain diamonds: experiments with lasers made tiny ones under the same pressure.',
    sure: 'Winds measured by Voyager 2. The diamonds are an idea',
  },
  hd189733: {
    name: 'HD 189733 b',
    hi: 'about 930 °C',
    lo: 'about 650 °C',
    wind: '8,700 km/h',
    w: 40,
    fall: 'glass',
    sky: ['#143a9a', '#5a8df0'],
    head: 'Glass, sideways',
    say: 'It looks blue from far away. Its clouds probably hold tiny grains of glass, and the wind drives them along faster than any bullet.',
    sure: 'Wind and colour measured. The glass is a likely explanation',
  },
  wasp76: {
    name: 'WASP-76 b',
    hi: 'about 2,400 °C',
    lo: 'about 1,400 °C',
    wind: 'about 18,000 km/h',
    w: 34,
    fall: 'iron',
    sky: ['#5c1a12', '#e07038'],
    head: 'Rain of iron, in the evening',
    say: 'Iron turns to gas on the day side. Winds carry it to the cooler night side, where it may fall as drops.',
    sure: 'Iron gas was measured in 2020. The rain is still debated',
  },
};
export function weather(page: HTMLElement, topic: Topic = {}) {
  let id = topic.id && REPORT[topic.id] ? topic.id : 'neptune',
    t = 0;
  const cv = h('canvas', { class: 'play short', 'aria-label': 'The sky and what falls from it' }),
    head = h('p', { class: 'verdict' }),
    say = h('p'),
    dl = h('dl', { class: 'wx' }),
    sure = h('p', { class: 'soft' });
  const P = Array.from({ length: 260 }, (_, i) => ({
      x: (i * 0.7548) % 1,
      y: (i * 0.5698) % 1,
      z: 0.35 + 0.65 * ((i * 0.618) % 1),
    })),
    LOOK: Record<Fall, { c: string; v: number; l: number; n: number }> = {
      none: { c: 'rgba(255,255,255,.13)', v: 0, l: 26, n: 90 },
      dust: { c: 'rgba(120,70,40,.55)', v: 0.02, l: 3, n: 260 },
      acid: { c: 'rgba(255,240,170,.6)', v: 0.35, l: 9, n: 200 },
      methane: { c: 'rgba(255,220,160,.75)', v: 0.12, l: 5, n: 120 },
      snow: { c: '#fff', v: 0.1, l: 2, n: 200 },
      glass: { c: 'rgba(220,240,255,.85)', v: 0.03, l: 34, n: 260 },
      iron: { c: 'rgba(255,200,110,.95)', v: 0.7, l: 15, n: 200 },
      diamond: { c: 'rgba(230,245,255,.8)', v: 0.22, l: 3, n: 90 },
      rain: { c: 'rgba(225,238,255,.6)', v: 1.1, l: 17, n: 260 },
    };
  const ui = () => {
    const r = REPORT[id];
    head.textContent = r.head;
    say.textContent = r.say;
    sure.textContent = `${r.sure}.`;
    dl.replaceChildren(
      ...[
        ['Warmest', r.hi],
        ['Coldest', r.lo],
        ['Wind', r.wind],
      ].flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]),
    );
  };
  ui();
  const stop = stageOf(cv, (g, W, H, dt) => {
    t += dt;
    const r = REPORT[id],
      L = LOOK[r.fall],
      q = g.createLinearGradient(0, 0, 0, H);
    q.addColorStop(0, r.sky[0]);
    q.addColorStop(1, r.sky[1]);
    g.fillStyle = q;
    g.fillRect(0, 0, W, H);
    const air = !['mercury', 'moon'].includes(id);
    if (!air) {
      g.fillStyle = '#fff';
      for (const p of P) {
        g.globalAlpha = p.z * 0.8;
        g.fillRect(p.x * W, p.y * H * 0.8, 1.4, 1.4);
      }
      g.globalAlpha = 1;
      const s = g.createRadialGradient(W * 0.78, H * 0.3, 2, W * 0.78, H * 0.3, H * 0.35);
      s.addColorStop(0, '#fff');
      s.addColorStop(0.12, '#fff');
      s.addColorStop(0.2, 'rgba(255,240,215,.3)');
      s.addColorStop(1, 'rgba(255,240,215,0)');
      g.fillStyle = s;
      g.fillRect(0, 0, W, H);
    } else {
      for (let i = 0; i < 16; i++) {
        const z = 0.4 + 0.6 * ((i * 0.618) % 1),
          w = W * (0.25 + 0.3 * ((i * 0.7548) % 1)),
          x =
            ((((((i * 0.5698) % 1) * (W + 2 * w) + t * r.w * 12 * z) % (W + 2 * w)) + W + 2 * w) %
              (W + 2 * w)) -
            w,
          y = H * (0.08 + 0.5 * ((i * 0.38) % 1)),
          s = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        s.addColorStop(0, `rgba(255,255,255,${0.2 * z})`);
        s.addColorStop(1, 'rgba(255,255,255,0)');
        g.save();
        g.translate(x, y);
        g.scale(w, H * 0.14 * z);
        g.fillStyle = s;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
      }
      g.strokeStyle = L.c;
      g.lineCap = 'round';
      const vx = r.w * 0.014,
        a = Math.atan2(L.v, vx || 0.0001);
      for (const p of P.slice(0, L.n)) {
        const x = ((p.x + t * vx * p.z) % 1.1) * W,
          y = ((p.y + t * L.v * p.z) % 1.05) * H,
          l = L.l * p.z;
        g.lineWidth = r.fall === 'methane' || r.fall === 'diamond' ? 3 * p.z : 1.5 * p.z;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - Math.cos(a) * l, y - Math.sin(a) * l);
        g.stroke();
      }
      if (id === 'jupiter' && t % 5 < 0.14) {
        g.fillStyle = 'rgba(255,255,255,.18)';
        g.fillRect(0, 0, W, H);
      }
    }
    g.fillStyle = '#fff';
    g.shadowColor = 'rgba(0,0,0,.6)';
    g.shadowBlur = 8;
    g.font = "700 26px 'Hanken Grotesk Variable', sans-serif";
    g.fillText(r.name, 18, H - 48);
    g.font = "600 17px 'Hanken Grotesk Variable', sans-serif";
    g.fillText(r.head, 18, H - 22);
    g.shadowBlur = 0;
  });
  page.append(
    h('h2', {}, 'Weather on other worlds'),
    h('p', {}, 'Pack the right clothes.'),
    tabs(
      Object.entries(REPORT).map(([k, r]) => [k, r.name]),
      () => id,
      (k) => {
        id = k;
        ui();
      },
    ),
    cv,
    head,
    say,
    dl,
    sure,
  );
  return stop;
}

// --- driving by radio --------------------------------------------------------------
export function radio(page: HTMLElement, topic: Topic = {}) {
  type S = { x: number; y: number; a: number; v: number; hit: number; won: boolean };
  const FAR: Record<string, [string, number, string]> = {
    here: ['Same room', 0, 'No delay.'],
    moon: ['The Moon', 1.28, 'True speed. A signal needs 1.3 seconds each way.'],
    marsnear: [
      'Mars, close',
      3,
      'Sixty times faster than real. A signal needs 3 minutes each way, here 3 seconds.',
    ],
    marsfar: [
      'Mars, far',
      22,
      'Sixty times faster than real. A signal needs 22 minutes each way, here 22 seconds.',
    ],
  };
  let far = topic.id === 'mars' ? 'marsnear' : 'moon',
    t = 0,
    rover: S,
    log: { t: number; s: S }[] = [],
    cmd: { t: number; f: number; r: number }[] = [],
    rocks: [number, number, number][] = [],
    now = { f: 0, r: 0 },
    act = { f: 0, r: 0 },
    level = 0;
  const say = h('p', { class: 'verdict', 'aria-live': 'polite' }),
    info = h('p', { class: 'soft' }),
    cv = h('canvas', { class: 'play', 'aria-label': 'Picture from the rover, seen from above', tabindex: 0 });
  const LX = 40,
    LY = 22,
    start = () => {
      rover = { x: 2.5, y: LY / 2, a: 0, v: 0, hit: 0, won: false };
      log = [{ t: -99, s: { ...rover } }];
      cmd = [];
      now = { f: 0, r: 0 };
      act = { f: 0, r: 0 };
      t = 0;
      rocks = [];
      let q = 17 + level * 101;
      const r = () => (q = (q * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 26; i++) {
        const x = 7 + r() * 29,
          y = r() * LY;
        if (Math.hypot(x - 37, y - LY / 2) < 3) continue;
        rocks.push([x, y, 0.5 + r() * 1.1]);
      }
      info.textContent = FAR[far][2];
      say.textContent = 'Bring the rover to the flag. You see it as it was when the picture left.';
    };
  const send = (f: number, r: number) => {
      if (f === now.f && r === now.r) return;
      now = { f, r };
      cmd.push({ t, f, r });
    },
    held = new Set<string>(),
    read = () =>
      send(
        (held.has('ArrowUp') || held.has('KeyW') ? 1 : 0) -
          (held.has('ArrowDown') || held.has('KeyS') ? 1 : 0),
        (held.has('ArrowRight') || held.has('KeyD') ? 1 : 0) -
          (held.has('ArrowLeft') || held.has('KeyA') ? 1 : 0),
      );
  const onKey = (e: KeyboardEvent) => {
    if (!/^(Arrow|Key[WASD])/.test(e.code)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'keydown') held.add(e.code);
    else held.delete(e.code);
    read();
  };
  cv.onkeydown = cv.onkeyup = onKey;
  cv.onblur = () => {
    held.clear();
    read();
  };
  const pad = (name: string, code: string) => {
    const b = h('button', {}, name);
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      held.add(code);
      read();
    };
    b.onpointerup = b.onpointercancel = () => {
      held.delete(code);
      read();
    };
    return b;
  };
  const stop = stageOf(cv, (g, W, H, dt) => {
    t += dt;
    const d = FAR[far][1];
    while (cmd.length && cmd[0].t + d <= t) {
      act = cmd[0];
      cmd.shift();
    }
    const s = rover;
    if (!s.won) {
      s.v += (act.f * 2.6 - s.v) * (1 - Math.exp(-dt * 3));
      s.a += act.r * dt * 1.5;
      const nx = s.x + Math.cos(s.a) * s.v * dt,
        ny = s.y + Math.sin(s.a) * s.v * dt;
      let ok = nx > 0.8 && nx < LX - 0.8 && ny > 0.8 && ny < LY - 0.8;
      for (const [x, y, r] of rocks) if (Math.hypot(nx - x, ny - y) < r + 0.75) ok = false;
      if (ok) {
        s.x = nx;
        s.y = ny;
      } else if (Math.abs(s.v) > 0.4) {
        s.v = 0;
        s.hit++;
      }
      if (Math.hypot(s.x - 37, s.y - LY / 2) < 1.4) s.won = true;
    }
    log.push({ t, s: { ...s } });
    while (log.length > 2 && log[1].t + d <= t) log.shift();
    const see = log[0].s,
      k = Math.min(W / LX, H / LY),
      ox = (W - LX * k) / 2,
      oy = (H - LY * k) / 2,
      red = far.startsWith('mars');
    g.fillStyle = '#07060a';
    g.fillRect(0, 0, W, H);
    g.save();
    g.translate(ox, oy);
    g.scale(k, k);
    g.beginPath();
    g.rect(0, 0, LX, LY);
    g.clip();
    const q = g.createLinearGradient(0, 0, LX, LY);
    q.addColorStop(0, red ? '#a0603a' : '#8a867f');
    q.addColorStop(1, red ? '#7c4326' : '#66625c');
    g.fillStyle = q;
    g.fillRect(0, 0, LX, LY);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + 0.06 * ((i * 0.618) % 1)})`;
      g.beginPath();
      g.ellipse(
        ((i * 0.7548) % 1) * LX,
        ((i * 0.5698) % 1) * LY,
        0.4 + 2 * ((i * 0.38) % 1),
        0.3 + 1.2 * ((i * 0.38) % 1),
        i,
        0,
        7,
      );
      g.fill();
    }
    for (const [x, y, r] of rocks) {
      g.fillStyle = 'rgba(0,0,0,.4)';
      g.beginPath();
      g.ellipse(x + r * 0.35, y + r * 0.3, r * 1.1, r * 0.9, 0.4, 0, 7);
      g.fill();
      g.fillStyle = red ? '#5f3420' : '#4a4743';
      g.beginPath();
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * 6.283,
          m = r * (0.85 + 0.2 * Math.sin(i * 7 + x));
        g.lineTo(x + Math.cos(a) * m, y + Math.sin(a) * m);
      }
      g.fill();
      g.fillStyle = 'rgba(255,240,220,.16)';
      g.beginPath();
      g.arc(x - r * 0.25, y - r * 0.25, r * 0.5, 0, 7);
      g.fill();
    }
    g.fillStyle = '#fff';
    g.fillRect(36.93, LY / 2 - 2, 0.12, 2.2);
    g.fillStyle = '#f07a3a';
    g.beginPath();
    g.moveTo(37.05, LY / 2 - 2);
    g.lineTo(38.7, LY / 2 - 1.5);
    g.lineTo(37.05, LY / 2 - 1);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.5)';
    g.lineWidth = 0.08;
    g.beginPath();
    g.arc(37, LY / 2, 1.4, 0, 7);
    g.stroke();
    g.save();
    g.translate(see.x, see.y);
    g.rotate(see.a);
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(-0.75, -0.5, 1.8, 1.4);
    g.fillStyle = '#1b1c1f';
    for (const y of [-0.72, 0.46]) for (const x of [-0.8, -0.18, 0.44]) g.fillRect(x, y, 0.42, 0.26);
    g.fillStyle = '#ece8df';
    g.fillRect(-0.72, -0.48, 1.35, 0.96);
    g.fillStyle = '#d9722e';
    g.fillRect(0.28, -0.34, 0.24, 0.68);
    g.fillStyle = '#26282c';
    g.beginPath();
    g.arc(0.5, 0, 0.17, 0, 7);
    g.fill();
    g.restore();
    g.restore();
    g.fillStyle = '#f4ece2';
    g.textAlign = 'left';
    g.fillText(`Commands on their way: ${cmd.length}`, 14, 22);
    g.textAlign = 'right';
    g.fillText(d ? `This picture is ${d < 10 ? d.toFixed(1) : d} s old` : 'Live picture', W - 14, 22);
    g.textAlign = 'left';
    if (see.won && !say.textContent!.startsWith('There'))
      say.textContent = `There! It took ${Math.round(t)} seconds and ${see.hit} ${see.hit === 1 ? 'bump' : 'bumps'}.${d ? ' Now you know why real rovers get a plan for the whole day and steer around rocks by themselves.' : ''}`;
  });
  start();
  page.append(
    h('h2', {}, 'Drive by radio'),
    h(
      'p',
      {},
      'Radio is as fast as light, and still too slow for driving. Click the picture and use the arrow keys, or hold the buttons.',
    ),
    tabs(
      Object.entries(FAR).map(([k, [n]]) => [k, n]),
      () => far,
      (k) => {
        far = k;
        start();
      },
    ),
    cv,
    h(
      'div',
      { class: 'row tools' },
      pad('Left', 'ArrowLeft'),
      pad('Forward', 'ArrowUp'),
      pad('Back', 'ArrowDown'),
      pad('Right', 'ArrowRight'),
      h(
        'button',
        {
          onclick: () => {
            level++;
            start();
          },
        },
        'New field',
      ),
    ),
    say,
    info,
    h(
      'p',
      { class: 'soft' },
      'The delays are real. The field and the speed of the rover are made up: a real one drives about 150 metres in an hour.',
    ),
  );
  return stop;
}

// --- the Moon, month by month ---------------------------------------------------------
export function moonmonth(page: HTMLElement) {
  const now = new Date();
  let y = now.getFullYear(),
    m = now.getMonth();
  const grid = h('div', { class: 'moons', role: 'list' }),
    title = h('h3'),
    note = h('p', { class: 'verdict' }),
    DAY = 86400000,
    lit = (p: ReturnType<typeof moonPhase>) => p.lit;
  /** Moments when the Moon is new or full: the lit part is smallest or largest. */
  const turnAt = (from: number, full: boolean) => {
    const s = full ? 1 : -1;
    let a = from;
    for (let i = 0; i < 70; i++, a += DAY / 2) {
      const x = s * lit(moonPhase(a)),
        l = s * lit(moonPhase(a - DAY / 2)),
        r = s * lit(moonPhase(a + DAY / 2));
      if (x >= l && x >= r && (full ? x > 0.5 : x > -0.5)) {
        let lo = a - DAY / 2,
          hi = a + DAY / 2;
        for (let k = 0; k < 24; k++) {
          const u = lo + (hi - lo) / 3,
            v = hi - (hi - lo) / 3;
          if (s * lit(moonPhase(u)) < s * lit(moonPhase(v))) lo = u;
          else hi = v;
        }
        const at = (lo + hi) / 2;
        if (at > from) return at;
      }
    }
    return from;
  };
  const face = (ms: number, size: number) => {
    const c = h('canvas', { width: size * 2, height: size * 2, 'aria-hidden': 'true' });
    c.style.width = c.style.height = `${size}px`;
    const g = c.getContext('2d')!,
      k = lit(moonPhase(ms)),
      wax = moonPhase(ms).grows,
      R = size - 3;
    g.translate(size, size);
    g.fillStyle = '#1d1c21';
    g.beginPath();
    g.arc(0, 0, R, 0, 7);
    g.fill();
    g.save();
    g.scale(wax ? 1 : -1, 1);
    const w = (1 - 2 * k) * R;
    g.beginPath();
    g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
    g.ellipse(0, 0, Math.abs(w), R, 0, Math.PI / 2, -Math.PI / 2, w > 0);
    g.closePath();
    g.clip();
    g.scale(wax ? 1 : -1, 1);
    g.fillStyle = '#efe9dc';
    g.fillRect(-R, -R, 2 * R, 2 * R);
    g.fillStyle = 'rgba(120,115,110,.55)';
    for (const [a, b, r] of [
      [-0.35, -0.35, 0.26],
      [0.12, -0.38, 0.17],
      [0.34, -0.12, 0.2],
      [0.62, -0.28, 0.1],
      [0.52, 0.12, 0.14],
      [-0.6, 0.05, 0.24],
      [-0.25, 0.3, 0.18],
    ]) {
      g.beginPath();
      g.arc(a * R, b * R, r * R, 0, 7);
      g.fill();
    }
    g.restore();
    return c;
  };
  const fmt = (ms: number) =>
    new Date(ms).toLocaleString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });
  const draw = () => {
    title.textContent = new Date(y, m, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const first = (new Date(y, m, 1).getDay() + 6) % 7,
      n = new Date(y, m + 1, 0).getDate();
    const out: HTMLElement[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => h('b', {}, d));
    for (let i = 0; i < first; i++) out.push(h('span'));
    for (let d = 1; d <= n; d++) {
      const ms = new Date(y, m, d, 21).getTime(),
        k = lit(moonPhase(ms)),
        today = new Date().toDateString() === new Date(ms).toDateString();
      out.push(
        h(
          'div',
          { role: 'listitem', class: today ? 'now' : '', title: `${Math.round(k * 100)}% lit` },
          h('small', {}, String(d)),
          face(ms, 38),
          h('small', {}, `${Math.round(k * 100)}%`),
        ),
      );
    }
    grid.replaceChildren(...out);
  };
  const step = (d: number) => {
    m += d;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    draw();
  };
  draw();
  const F = turnAt(Date.now(), true),
    N = turnAt(Date.now(), false);
  note.textContent = `Next full moon: ${fmt(F)}. Next new moon: ${fmt(N)}.`;
  page.append(
    h('h2', {}, 'The Moon, month by month'),
    h(
      'p',
      {},
      'How the Moon looks at nine in the evening, on every day of any month, in the time of your computer.',
    ),
    note,
    h(
      'div',
      { class: 'row tools' },
      h('button', { onclick: () => step(-1) }, 'Month before'),
      title,
      h('button', { onclick: () => step(1) }, 'Next month'),
    ),
    grid,
    h(
      'p',
      { class: 'soft' },
      'Calculated from the paths of the Moon and the Earth, right to within about an hour. Drawn as seen from the northern half of the Earth. In the south it stands on its head. The dark nights around new moon are best for faint stars and nebulae.',
    ),
  );
  return () => {};
}
