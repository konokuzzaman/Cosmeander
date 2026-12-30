import { byFinger, byHand } from './touch';
/** A short tour of the page. It points at one thing at a time, and moves on as soon as the visitor has tried it. */
export interface Step {
  at?: string;
  title: string;
  text: string;
  keys?: [string, string][];
  /** Goes on by itself once this has happened. */ done?: () => boolean;
  before?: () => void;
  round?: boolean;
}
export interface Finish {
  text: string;
  icon: string;
  run: () => void;
}
export class Tutor {
  on = false;
  private n = 0;
  private box: HTMLElement;
  private hole: HTMLElement;
  private card: HTMLElement;
  private raf = 0;
  private since = 0;
  private ok = 0;
  onEnd: (finished: boolean) => void = () => {};
  constructor(
    private steps: Step[],
    private ends: Finish[],
  ) {
    this.box = document.createElement('div');
    this.box.id = 'tutor';
    this.box.hidden = true;
    this.box.innerHTML =
      '<div class="hole" aria-hidden="true"></div><section class="card" role="dialog" aria-live="polite" aria-label="Tutorial"></section>';
    document.body.append(this.box);
    this.hole = this.box.querySelector('.hole')!;
    this.card = this.box.querySelector('section')!;
    addEventListener(
      'keydown',
      (e) => {
        if (!this.on || e.repeat) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.stop(false);
        } else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('#tutor button')) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.go(1);
        }
      },
      true,
    );
  }
  start() {
    if (this.on) return;
    this.on = true;
    this.n = 0;
    this.box.hidden = false;
    document.body.dataset.tutor = '1';
    this.show();
    const tick = () => {
      if (!this.on) return;
      this.raf = requestAnimationFrame(tick);
      this.place();
      const s = this.steps[this.n];
      if (s?.done && !this.ok && performance.now() - this.since > 500 && s.done()) {
        this.ok = performance.now();
        this.card.classList.add('ok');
      }
      if (this.ok && performance.now() - this.ok > 900) this.go(1);
    };
    tick();
  }
  stop(finished: boolean) {
    if (!this.on) return;
    this.on = false;
    cancelAnimationFrame(this.raf);
    this.box.hidden = true;
    delete document.body.dataset.tutor;
    this.onEnd(finished);
  }
  private go(d: number) {
    this.n = Math.max(0, this.n + d);
    if (this.n > this.steps.length) {
      this.stop(true);
      return;
    }
    this.show();
  }
  private target() {
    const s = this.steps[this.n];
    if (!s?.at) return null;
    const n = document.querySelector<HTMLElement>(s.at);
    if (!n) return null;
    const r = n.getBoundingClientRect();
    return r.width > 4 && getComputedStyle(n).visibility !== 'hidden' ? r : null;
  }
  private place() {
    const r = this.target(),
      h = this.hole.style,
      W = innerWidth,
      H = innerHeight,
      c = this.card.getBoundingClientRect(),
      k = this.card.style;
    this.hole.classList.toggle('none', !r);
    if (!r) {
      k.left = `${(W - c.width) / 2}px`;
      k.top = `${this.n >= this.steps.length || !this.n ? (H - c.height) / 2 : H - c.height - 120}px`;
      return;
    }
    const g = 8;
    h.left = `${r.left - g}px`;
    h.top = `${r.top - g}px`;
    h.width = `${r.width + g * 2}px`;
    h.height = `${r.height + g * 2}px`;
    const m = 18,
      clampX = (x: number) => Math.max(12, Math.min(W - c.width - 12, x)),
      clampY = (y: number) => Math.max(12, Math.min(H - c.height - 12, y));
    let x: number, y: number;
    if (r.height > H * 0.45) {
      y = clampY(r.top + r.height / 2 - c.height / 2);
      x = r.left > W / 2 ? r.left - c.width - m - g : r.right + m + g;
    } else {
      x = clampX(r.left + r.width / 2 - c.width / 2);
      y = r.top > H / 2 ? r.top - c.height - m - g : r.bottom + m + g;
    }
    k.left = `${clampX(x)}px`;
    k.top = `${clampY(y)}px`;
  }
  private show() {
    const s = this.steps[this.n],
      el = <K extends keyof HTMLElementTagNameMap>(t: K, text = '', c = '') => {
        const n = document.createElement(t);
        if (text) n.textContent = text;
        if (c) n.className = c;
        return n;
      };
    s?.before?.();
    this.since = performance.now();
    this.ok = 0;
    this.card.classList.remove('ok');
    const C = this.card;
    C.replaceChildren();
    const dots = el('div', '', 'dots');
    for (let i = 0; i <= this.steps.length; i++)
      dots.append(el('i', '', i === this.n ? 'on' : i < this.n ? 'was' : ''));
    const skip = el('button', 'Skip', 'skip');
    skip.onclick = () => this.stop(false);
    const top = el('div', '', 'tt');
    top.append(dots, skip);
    C.append(top);
    if (!s) {
      skip.textContent = 'Close';
      C.append(
        el('h2', 'Where do you want to go first?'),
        el('p', 'You can open this tutorial again at any time: press the question mark, or look in Explore.'),
      );
      const g = el('div', '', 'ends');
      for (const f of this.ends) {
        const b = el('button', f.text);
        b.dataset.i = f.icon;
        b.onclick = () => {
          this.stop(true);
          f.run();
        };
        g.append(b);
      }
      C.append(g);
      (g.firstChild as HTMLElement).focus({ preventScroll: true });
      this.place();
      return;
    }
    C.append(el('h2', s.title), el('p', byHand(s.text)));
    if (s.keys) {
      const d = el('dl', '', 'kk');
      for (const [k, t] of byFinger(s.keys)) {
        const a = el('dt');
        for (const q of k.startsWith('Stick') ? [k] : k.split(' ')) a.append(el('kbd', q));
        d.append(a, el('dd', t));
      }
      C.append(d);
    }
    const row = el('div', '', 'row'),
      next = el('button', this.n ? 'Next' : 'Start', 'primary');
    next.onclick = () => this.go(1);
    if (this.n) {
      const b = el('button', 'Back');
      b.onclick = () => this.go(-1);
      row.append(b);
    }
    if (s.done) row.append(el('span', 'Try it now', 'try'));
    row.append(next);
    C.append(row);
    this.place();
    if (!s.done) next.focus({ preventScroll: true });
  }
}
/** What the mouse and the keys do, place by place. */
type Keys = [string, string][];
const LOOK: Keys = [
    ['Drag', 'Look around'],
    ['Scroll', 'Closer or farther'],
  ],
  WALK: Keys = [
    ['W A S D', 'Walk'],
    ['Shift', 'Run'],
    ['Space', 'Jump'],
    ['F', 'Lamp'],
    ['E', 'Board your rocket'],
    ['R', 'Drive, where there is a car'],
  ],
  FLY: Keys = [
    ['W A S D', 'Move'],
    ['Q E', 'Down and up'],
    ['Shift', 'Faster'],
  ];
export const KEYS: Record<string, { name: string; keys: Keys }> = {
  cosmos: {
    name: 'The universe',
    keys: [
      ['Scroll', 'Travel from galaxies to home'],
      ['Drag', 'Turn the view'],
    ],
  },
  solar: {
    name: 'The solar system',
    keys: [
      ...LOOK,
      ['Click', 'Go to a planet or moon'],
      ['Shift', 'With a click on the ground: measure or mark'],
    ].slice(0, 3) as Keys,
  },
  pilot: {
    name: 'In the rocket',
    keys: [
      ['Mouse', 'Steer'],
      ['W S', 'More or less power'],
      ['Q E', 'Roll'],
      ['1 2 3 4', 'Speed: slow to extreme'],
      ['Shift', 'Boost'],
      ['F', 'Let go and look around'],
      ['C', 'Inside or outside'],
      ['L', 'Land, when you are near'],
      ['Esc', 'Leave'],
    ],
  },
  surface: { name: 'On the ground', keys: [...LOOK, ...WALK] },
  drive: {
    name: 'At the wheel',
    keys: [
      ['W S', 'Drive and brake'],
      ['A D', 'Steer'],
      ['Shift', 'Faster'],
      ['C', 'Seat or outside'],
      ['R', 'Get out'],
    ],
  },
  fly: {
    name: 'In the plane',
    keys: [
      ['Mouse', 'Steer'],
      ['W S', 'Speed'],
      ['C', 'Inside or outside'],
    ],
  },
  ocean: { name: 'Under water', keys: [...LOOK.slice(0, 1), ...FLY] },
  cave: { name: 'In the cave', keys: [...LOOK.slice(0, 1), ...WALK.slice(0, 2)] },
  storm: { name: 'In the storm', keys: [...LOOK, ...WALK.slice(0, 2)] },
  street: { name: 'In the city', keys: [...LOOK, ...WALK.slice(0, 2)] },
  real: { name: 'On the ground', keys: [...LOOK, ...WALK.slice(0, 2)] },
  map3d: {
    name: '3D map',
    keys: [
      ['Drag', 'Move the map'],
      ['Right drag', 'Turn and tilt'],
      ['Scroll', 'Closer or farther'],
      ['W A S D', 'Move'],
      ['Q E', 'Turn'],
    ],
  },
  skim: { name: 'Close to the surface', keys: FLY },
  descent: { name: 'In the air', keys: FLY },
  sunfly: { name: 'Over the Sun', keys: FLY },
  eva: { name: 'Spacewalk', keys: [...LOOK.slice(0, 1), ...FLY] },
  any: { name: 'Here', keys: LOOK },
};
export const ALWAYS: Keys = [
  ['/', 'Search everything'],
  ['M', 'Open the menu'],
  ['N', 'Sound on or off'],
  ['G', 'Next picture style'],
  ['P', 'Take a photo'],
  ['H', 'Hide all buttons'],
  ['Backspace', 'Back to the last place'],
];
