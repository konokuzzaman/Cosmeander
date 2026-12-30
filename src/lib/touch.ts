/** Everything that makes the site work with fingers: a round stick, a slider for power, big buttons, and words that fit. */
export const coarse = matchMedia('(pointer: coarse)').matches;
/** A phone, and not a tablet or a laptop with a touch screen. */
export const phone = coarse && Math.min(screen.width, screen.height) < 620;
const WORDS: [RegExp, string][] = [
  [
    /Drag to steer, W for more power, 1 to 4 for the speed\./,
    'Drag to steer. The slider gives power, and the four bars set the speed.',
  ],
  [
    /Or fly yourself: W and S for speed, drag to steer\./,
    'Or fly yourself: the slider gives speed, drag to steer.',
  ],
  [
    /Drag to look around, W A S D to move, Q and E for down and up\. F takes the controls again\./,
    'Drag to look around. Press the button again to steer.',
  ],
  [
    /scroll to move closer or away\. F takes the controls again\./,
    'pinch to move closer or away. Press the button again to steer.',
  ],
  [
    /W climbs, S sinks, A and D turn, Shift goes faster\./,
    'Push the stick up to climb, down to sink, and to the sides to turn.',
  ],
  [/walk up to it and press E/, 'walk up to it and tap “Board”'],
  [/Press E to board/, 'Tap “Board”'],
  [/Let go of W A S D/, 'Let go of the stick'],
  [
    /W, A, S and D swim, E and Q go up and down, Shift is faster\./,
    'The round stick swims, the two arrows go up and down.',
  ],
  [/W A S D to walk, Shift to run, scroll to zoom\./, 'The round stick walks, and runs at its edge.'],
  [/A and D steer, W and S change height, Shift is faster\./, 'The stick steers and changes height.'],
  [/press R to drive/, 'tap the car button to drive'],
  [/Hold Shift for/, 'Push the stick to its edge for'],
  [/Rolling with Q and E/, 'Rolling'],
  [/Press W, A, S or D to take over\./, 'Use the stick to take over.'],
  [/, press C to give it back/, ''],
  [/\bW, A, S and D\b/g, 'the stick'],
  [/Press P for a photo\. /, ''],
  [
    /Hold the mouse button and drag to turn the view\. Scroll to come closer or move away\. On a phone, use one finger, then two\./,
    'Drag with one finger to turn the view. Pinch with two fingers to come closer or move away.',
  ],
  [/ ?\(([A-Z]|Esc)\)/g, ''],
  [/\bW A S D\b/g, 'the round stick'],
  [/\bW and S\b/g, 'the stick'],
  [/\bScroll\b/g, 'Pinch'],
  [/\bscroll(ing)?\b/g, 'pinch'],
  [/\bClick\b/g, 'Tap'],
  [/\bclick\b/g, 'tap'],
  [/\bthe mouse\b/g, 'your finger'],
  [/\bpress the question mark\b/g, 'tap the question mark'],
];
/** The same sentence, for people without a mouse and a keyboard. */
export const byHand = (t: string) => {
  if (coarse && t) for (const [a, b] of WORDS) t = t.replace(a, b);
  return t;
};
const KEY: Record<string, string> = {
  Drag: 'Drag',
  Scroll: 'Pinch',
  Mouse: 'Drag',
  Click: 'Tap',
  'W A S D': 'Stick',
};
export const byFinger = (rows: [string, string][]): [string, string][] => {
  if (!coarse) return rows;
  const out = rows.filter(([k]) => KEY[k]).map(([k, t]) => [KEY[k], byHand(t)] as [string, string]);
  if (out.some(([k]) => k === 'Stick')) out.push(['Stick to the edge', 'Faster']);
  return out;
};

interface Hands {
  keys?: Set<string>;
  stick?: { x: number; y: number };
}
export interface TouchPlan {
  stick?: boolean;
  lift?: boolean;
  boost?: boolean;
  /** Reads and sets the power. */ power?: { min: number; get: () => number; set: (v: number) => void };
}
const h = (tag: string, cls = '', text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};
export class Touch {
  private box = h('div');
  private up = h('button', 'tb up', '▲');
  private down = h('button', 'tb down', '▼');
  private boost = h('button', 'tb boost', 'Boost');
  private slide = h('div', 'pw');
  private fill = h('i');
  private plan: TouchPlan = {};
  private held = false;
  private ran = false;
  private was = '';
  constructor(
    private now: () => Hands,
    stick: HTMLElement,
  ) {
    this.box.id = 'touch';
    this.slide.append(this.fill, h('small', '', 'Power'));
    this.up.ariaLabel = 'Up';
    this.down.ariaLabel = 'Down';
    this.box.append(stick, this.slide, this.up, this.down, this.boost);
    document.body.append(this.box);
    if (!coarse) {
      this.box.hidden = true;
      return;
    }
    const hold = (n: HTMLElement, key: string) => {
      const off = () => {
        n.classList.remove('on');
        this.now().keys?.delete(key);
      };
      n.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        n.setPointerCapture(e.pointerId);
        n.classList.add('on');
        this.now().keys?.add(key);
      });
      for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) n.addEventListener(q, off);
      n.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold(this.up, 'KeyE');
    hold(this.down, 'KeyQ');
    hold(this.boost, 'ShiftLeft');
    const set = (e: PointerEvent) => {
      const p = this.plan.power;
      if (!p) return;
      const r = this.slide.getBoundingClientRect(),
        k = Math.min(1, Math.max(0, 1 - (e.clientY - r.top - 14) / (r.height - 28)));
      let v = p.min + (1 - p.min) * k;
      if (Math.abs(v) < 0.07) v = 0;
      p.set(v);
    };
    this.slide.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.held = true;
      this.slide.setPointerCapture(e.pointerId);
      set(e);
    });
    this.slide.addEventListener('pointermove', (e) => {
      if (this.held) set(e);
    });
    for (const q of ['pointerup', 'pointercancel'])
      this.slide.addEventListener(q, () => {
        this.held = false;
      });
  }
  /** The stick, pushed right to its edge, also makes you run. */
  run(far: boolean) {
    if (far === this.ran) return;
    this.ran = far;
    const k = this.now().keys;
    if (far) k?.add('ShiftLeft');
    else k?.delete('ShiftLeft');
  }
  frame(p: TouchPlan) {
    if (!coarse) return;
    this.plan = p;
    const c = this.box.classList,
      key = `${!!p.stick}${!!p.lift}${!!p.boost}${!!p.power}`;
    if (key !== this.was) {
      this.was = key;
      c.toggle('st', !!p.stick);
      c.toggle('li', !!p.lift);
      c.toggle('bo', !!p.boost);
      c.toggle('po', !!p.power);
      document.body.toggleAttribute('data-touching', !!(p.stick || p.power));
    }
    if (p.power) {
      const v = p.power.get(),
        z = (0 - p.power.min) / (1 - p.power.min),
        k = (v - p.power.min) / (1 - p.power.min);
      this.fill.style.bottom = `${Math.min(z, k) * 100}%`;
      this.fill.style.height = `${Math.abs(k - z) * 100}%`;
    }
  }
}
