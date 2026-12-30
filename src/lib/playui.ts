import { byHand } from './touch';
import type { Stage } from './pipeline';

export const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  o: Record<string, unknown> = {},
  ...kids: (Node | string)[]
): HTMLElementTagNameMap[K] => {
  const n = document.createElement(tag);
  n.textContent = text;
  Object.assign(n, o);
  n.append(...kids);
  return n;
};
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector<T>(s)!;

/** Something to do that brings its own instruments. All of them share one set of panels. */
export interface Play extends Stage {
  keys: Set<string>;
  stick: { x: number; y: number };
  /** Fills the panels when the visitor arrives. */
  mount(ui: PlayUi): void;
  /** Refreshes the instruments, about ten times a second. */
  hud?(ui: PlayUi): void;
  /** Every frame. */
  each?(ui: PlayUi): void;
  key?(e: KeyboardEvent): boolean;
  px?: number;
}
export interface Act {
  text: string;
  icon?: string;
  run: () => void;
  main?: boolean;
  on?: () => boolean;
  hide?: () => boolean;
}
export type Api = {
  seen: (id: string) => void;
  leave: () => void;
  sound: (kind: 'hit' | 'boom' | 'near' | 'gate' | 'gift' | 'warn' | 'win') => void;
  thunder: (delay: number) => void;
};

/** Title, numbers, side panel, overlay, message, buttons and result card of the hands-on pages. */
export class PlayUi {
  side = $('#pSide');
  mid = $('#pMid');
  private acts: { n: HTMLButtonElement; a: Act }[] = [];
  private noteT = 0;
  private tick = 0;
  play: Play | null = null;
  private rows = new Map<string, HTMLElement>();
  constructor(public api: Api) {}
  open(p: Play) {
    this.play = p;
    this.end(null);
    this.side.replaceChildren();
    this.side.hidden = true;
    this.mid.replaceChildren();
    this.data([]);
    this.dock([]);
    $('#pNote').classList.remove('on');
    p.mount(this);
    this.frame(true);
  }
  title(kind: string, name: string, line = '') {
    $('#pHead .kind').textContent = kind;
    $('#pHead h2').textContent = name;
    $('#pLine').textContent = byHand(line);
  }
  line(t: string) {
    t = byHand(t);
    const n = $('#pLine');
    if (n.textContent !== t) n.textContent = t;
  }
  /** Name and value pairs. Values are only written when they change. */
  data(rows: [string, string, string?][]) {
    const box = $('#pData'),
      key = rows.map((r) => r[0]).join('|');
    if (box.dataset.k !== key) {
      box.dataset.k = key;
      this.rows.clear();
      box.replaceChildren(
        ...rows.flatMap(([a]) => {
          const d = h('dd');
          this.rows.set(a, d);
          return [h('dt', a), d];
        }),
      );
      box.hidden = !rows.length;
    }
    for (const [a, b, c] of rows) {
      const d = this.rows.get(a)!;
      if (d.textContent !== b) d.textContent = b;
      if ((d.dataset.c ?? '') !== (c ?? '')) d.dataset.c = c ?? '';
    }
  }
  dock(acts: Act[]) {
    const leave: Act = { text: 'Leave', icon: 'leave', run: () => this.api.leave() };
    this.acts = [...acts, leave].map((a) => {
      const n = h('button', a.text, {
        onclick: () => {
          a.run();
          this.frame(true);
        },
      });
      if (a.icon) n.dataset.i = a.icon;
      if (a.main) n.className = 'primary';
      return { n, a };
    });
    $('#pDock').replaceChildren(...this.acts.map((q) => q.n));
    this.marks();
  }
  private marks() {
    for (const { n, a } of this.acts) {
      if (a.on) n.setAttribute('aria-pressed', String(a.on()));
      if (a.hide) n.hidden = a.hide();
    }
  }
  panel(...kids: (Node | string)[]) {
    this.side.hidden = !kids.length;
    this.side.replaceChildren(...kids);
  }
  note(t: string, secs = 9) {
    const n = $('#pNote');
    n.textContent = byHand(t);
    n.classList.remove('on');
    if (!t) return;
    void n.offsetWidth;
    n.classList.add('on');
    clearTimeout(this.noteT);
    this.noteT = window.setTimeout(() => n.classList.remove('on'), secs * 1000);
  }
  /** The card that shows how it went. */
  end(title: string | null, text = '', acts: Act[] = [], good = false) {
    const n = $('#pEnd');
    n.hidden = !title;
    if (!title) return;
    n.classList.toggle('good', good);
    n.replaceChildren(
      h('h2', title),
      ...text.split('\n').map((t) => h('p', t)),
      h(
        'div',
        '',
        { className: 'doings' },
        ...acts.map((a) => {
          const b = h('button', a.text, { onclick: a.run });
          if (a.icon) b.dataset.i = a.icon;
          if (a.main) b.className = 'primary';
          return b;
        }),
      ),
    );
  }
  get ended() {
    return !$<HTMLElement>('#pEnd').hidden;
  }
  frame(force = false) {
    const p = this.play;
    if (!p) return;
    p.each?.(this);
    if (force || ++this.tick % 6 === 0) {
      p.hud?.(this);
      this.marks();
    }
  }
}
/** A labelled slider. */
export function slider(
  name: string,
  min: number,
  max: number,
  step: number,
  value: number,
  show: (v: number) => string,
  on: (v: number) => void,
) {
  const out = h('output', show(value)),
    i = h('input', '', { type: 'range' });
  i.min = String(min);
  i.max = String(max);
  i.step = String(step);
  i.value = String(value);
  i.setAttribute('aria-label', name);
  i.oninput = () => {
    out.textContent = show(Number(i.value));
    on(Number(i.value));
  };
  const box = h('label', '', { className: 'slide' }, h('span', name), out, i);
  return {
    box,
    set: (v: number) => {
      i.value = String(v);
      out.textContent = show(v);
    },
    input: i,
  };
}
/** A row of buttons of which one is chosen. */
export function choose<T extends string | number>(list: [T, string][], value: T, on: (v: T) => void) {
  const box = h('div', '', { className: 'seg' }),
    mark = (v: T) => {
      for (const b of box.children)
        b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === String(v)));
    };
  for (const [v, text] of list) {
    const b = h('button', text, {
      onclick: () => {
        mark(v);
        on(v);
      },
    });
    b.dataset.v = String(v);
    box.append(b);
  }
  mark(value);
  return { box, mark };
}
/** Reads the movement keys and the touch stick together. */
export function pushes(p: { keys: Set<string>; stick: { x: number; y: number } }) {
  const k = (...c: string[]) => (c.some((x) => p.keys.has(x)) ? 1 : 0);
  return {
    f: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown') - p.stick.y,
    s: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + p.stick.x,
    v: k('KeyE', 'Space') - k('KeyQ', 'KeyC'),
    run: k('ShiftLeft', 'ShiftRight'),
  };
}
