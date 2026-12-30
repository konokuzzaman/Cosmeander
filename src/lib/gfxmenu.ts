/** Every part of the picture that can be changed by hand. `auto` means: go with the quality level. */
export interface Gfx {
  res: number;
  aa: string;
  shadow: string;
  ao: number;
  rays: number;
  flare: boolean;
  glow: number;
  mirror: string;
  plants: number;
  scan: boolean;
  cloud: string;
  focus: boolean;
  shutter: number;
  film: number;
  tint: string;
  bright: number;
  contrast: number;
  colour: number;
  grain: number;
  sharp: number;
  vig: number;
  bars: boolean;
  card: boolean;
  cap: string;
  tone: string;
  eye: boolean;
  con: boolean;
  gi: number;
  warm: boolean;
  rain: string;
  lens: boolean;
  flash: number;
  clouds: number;
  sea: string;
  smooth: boolean;
}
export const PLAIN: Gfx = {
  res: 1,
  aa: 'auto',
  shadow: 'auto',
  ao: 1,
  rays: 1,
  flare: true,
  glow: 1,
  mirror: 'auto',
  plants: 1,
  scan: true,
  cloud: 'auto',
  focus: true,
  shutter: 0,
  film: 0,
  tint: 'none',
  bright: 1,
  contrast: 1,
  colour: 1,
  grain: 0,
  sharp: 1,
  vig: 1,
  bars: false,
  card: false,
  cap: '0',
  tone: 'strong',
  eye: true,
  con: true,
  gi: 1,
  warm: true,
  rain: 'real',
  lens: true,
  flash: 1,
  clouds: 1,
  sea: 'natural',
  smooth: true,
};
/** The two ready-made sets: one for a strong graphics card, one for any browser. */
export const SETS: Record<string, Partial<Gfx>> = {
  gpu: { ao: 1.1, rays: 1.2, film: 0.8, shutter: 0, shadow: 'high', mirror: 'high', cloud: 'high' },
  web: {
    ao: 0,
    rays: 0,
    flare: false,
    focus: false,
    scan: false,
    cap: '0',
    con: false,
    gi: 0,
    rain: 'simple',
  },
  auto: {},
};
type Row = [key: keyof Gfx, name: string, hint: string, kind: [number, number] | [string, string][] | 'tick'];
const Q3: [string, string][] = [
  ['auto', 'Auto'],
  ['low', 'Low'],
  ['mid', 'Medium'],
  ['high', 'High'],
];
const GROUPS: [string, Row[]][] = [
  [
    'Light',
    [
      [
        'tone',
        'Light and colour',
        'Like a real camera, or stronger and more colourful as before',
        [
          ['strong', 'Strong'],
          ['film', 'Real camera'],
        ],
      ],
      ['eye', 'Eyes get used to the light', 'Darker places open up slowly, glaring ones calm down', 'tick'],
      ['warm', 'Strong sunlight', 'A brighter Sun and deeper shade', 'tick'],
      ['con', 'Fine shadows', 'Blades of grass, pebbles and steps throw their own small shadows', 'tick'],
      ['gi', 'Bounced light', 'Bright things colour what stands beside them', [0, 2]],
      [
        'shadow',
        'Shadows',
        'How sharp the shadows of the Sun are',
        [['auto', 'Auto'], ['off', 'Off'], ...Q3.slice(1)],
      ],
      ['ao', 'Contact shadows', 'Soft dark where things touch', [0, 1.5]],
      ['rays', 'Sunbeams', 'Light that streams past trees and walls', [0, 2]],
      ['glow', 'Glow', 'Shine around very bright things', [0, 2]],
      ['flare', 'Lens flare', 'The Sun catches the glass of the camera', 'tick'],
    ],
  ],
  [
    'World',
    [
      ['scan', 'Scanned ground', 'Photos of real rock, sand and soil under your feet', 'tick'],
      [
        'plants',
        'Plants and small stones',
        'More makes the ground richer and the computer work harder',
        [0.2, 1.6],
      ],
      ['mirror', 'Reflections in water', '', Q3],
      ['cloud', 'Clouds and mist', 'How finely they are worked out', Q3],
    ],
  ],
  [
    'Weather',
    [
      ['clouds', 'Amount of cloud', 'On fine days on Earth', [0, 2]],
      [
        'rain',
        'Rain',
        'Real drops hang in the air and splash on the ground',
        [
          ['real', 'Real drops'],
          ['simple', 'Simple'],
          ['off', 'Off'],
        ],
      ],
      ['lens', 'Drops on the glass', 'As on a camera that gets wet', 'tick'],
      ['flash', 'Lightning', 'Turn this down if flashes bother you', [0, 1]],
      [
        'sea',
        'Movement of the sea',
        'How high the waves are',
        [
          ['calm', 'Calm'],
          ['natural', 'Natural'],
          ['lively', 'Lively'],
          ['rough', 'Rough'],
        ],
      ],
    ],
  ],
  [
    'Camera',
    [
      ['film', 'Film look', 'Deep shadows and warm lights', [0, 1]],
      ['focus', 'Focus blur', 'Things very near or far go soft', 'tick'],
      ['shutter', 'Motion blur', 'When you turn your head', [0, 1]],
      [
        'tint',
        'Colour style',
        '',
        [
          ['none', 'Natural'],
          ['teal', 'Cinema'],
          ['dream', 'Soft dream'],
          ['holiday', 'Old holiday film'],
          ['night', 'Moonlight'],
          ['warm', 'Golden'],
          ['cold', 'Cold'],
          ['vivid', 'Vivid'],
          ['apollo', '1969 slide'],
          ['mono', 'Black and white'],
        ],
      ],
      ['grain', 'Film grain', 'Off is cleanest', [0, 2]],
      ['vig', 'Dark corners', '', [0, 2]],
      ['bars', 'Wide cinema bars', '', 'tick'],
      [
        'card',
        'Photos as postcards',
        'Press P for a photo. A frame and the name of the place are added',
        'tick',
      ],
    ],
  ],
  [
    'Picture',
    [
      ['bright', 'Brightness', '', [0.5, 1.8]],
      ['contrast', 'Contrast', '', [0.7, 1.4]],
      ['colour', 'Colour', '', [0, 1.8]],
      ['sharp', 'Sharpness', 'Too much looks rough', [0, 3]],
    ],
  ],
  [
    'Speed',
    [
      [
        'smooth',
        'Keep it smooth',
        'Draws a little less finely for as long as a place is too heavy for this computer',
        'tick',
      ],
      ['res', 'Resolution', 'The strongest switch of all. Lower is faster, higher is finer', [0.5, 1.6]],
      [
        'aa',
        'Smooth edges',
        '',
        [
          ['auto', 'Auto'],
          ['0', 'Off'],
          ['2', '2 ×'],
          ['4', '4 ×'],
          ['8', '8 ×'],
        ],
      ],
      [
        'cap',
        'Pictures per second',
        'A limit keeps a laptop cool and quiet',
        [
          ['0', 'No limit'],
          ['60', '60'],
          ['30', '30'],
        ],
      ],
    ],
  ],
];
/** Fills `box` with one switch for everything, and calls `change` after each move. */
export function gfxMenu(
  box: HTMLElement,
  tabs: HTMLElement,
  g: Gfx,
  change: (key: keyof Gfx, done: boolean) => void,
) {
  const draw: (() => void)[] = [];
  let open = 0;
  const pages = GROUPS.map(([name, rows], i) => {
    const page = document.createElement('div'),
      tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = name;
    tab.setAttribute('role', 'tab');
    tab.onclick = () => {
      open = i;
      pick();
    };
    tabs.append(tab);
    page.className = 'gpage';
    page.setAttribute('role', 'tabpanel');
    for (const [key, title, hint, kind] of rows) {
      const row = document.createElement(kind === 'tick' || !Array.isArray(kind[0]) ? 'label' : 'div');
      row.className = 'grow';
      row.innerHTML = `<span><b>${title}</b>${hint ? `<small>${hint}</small>` : ''}</span>`;
      const set = (v: unknown, done: boolean) => {
        (g as unknown as Record<string, unknown>)[key] = v;
        show();
        change(key, done);
      };
      let show = () => {};
      if (kind === 'tick') {
        const t = document.createElement('input');
        t.type = 'checkbox';
        t.className = 'switch';
        t.onchange = () => set(t.checked, true);
        show = () => {
          t.checked = g[key] as boolean;
        };
        row.append(t);
      } else if (typeof kind[0] === 'number') {
        const [a, b] = kind as [number, number],
          r = document.createElement('input'),
          o = document.createElement('output');
        r.type = 'range';
        r.min = String(a);
        r.max = String(b);
        r.step = '0.05';
        r.oninput = () => set(Number(r.value), false);
        r.onchange = () => set(Number(r.value), true);
        show = () => {
          r.value = String(g[key]);
          o.textContent = `${Math.round((g[key] as number) * 100)} %`;
        };
        row.querySelector('span')!.prepend(o);
        row.append(r);
        row.classList.add('slide');
      } else {
        const s = document.createElement('div');
        s.className = 'seg';
        s.setAttribute('role', 'group');
        s.setAttribute('aria-label', title);
        for (const [v, t] of kind as [string, string][]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = t;
          b.dataset.v = v;
          b.onclick = () => set(v, true);
          s.append(b);
        }
        show = () => {
          for (const b of s.children)
            b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === g[key]));
        };
        row.append(s);
        row.classList.add('many');
      }
      draw.push(() => show());
      page.append(row);
    }
    box.append(page);
    return [page, tab] as const;
  });
  const pick = () =>
    pages.forEach(([p, t], i) => {
      p.hidden = i !== open;
      t.setAttribute('aria-selected', String(i === open));
    });
  const refresh = () => draw.forEach((d) => d());
  pick();
  refresh();
  return refresh;
}
