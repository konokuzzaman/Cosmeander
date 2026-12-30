/** Small movements that answer to the hand: a wave where you press, a dock that swells under the pointer, tiles that tilt, a ring around what you point at. */
const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T;
const make = (tag: string, id = '', cls = '') => {
  const n = document.createElement(tag);
  if (id) n.id = id;
  if (cls) n.className = cls;
  return n;
};
const calm = matchMedia('(prefers-reduced-motion: reduce)'),
  clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export interface Peek {
  name: string;
  rows: [string, string][];
  line: string;
}
export interface Aim {
  x: number;
  y: number;
  r: number;
  name: string;
  hint: string;
}
export class Lively {
  private peek = make('div', 'peek', 'card');
  private ring = make('div', 'aim');
  private aimed = '';
  private peekFor = '';
  private peekT = 0;
  private mx = -1;
  private my = -1;
  private down = false;
  private held = false;
  constructor(private o: { peek: (id: string) => Peek | null; aim: (x: number, y: number) => Aim | null }) {
    this.peek.setAttribute('aria-hidden', 'true');
    this.ring.setAttribute('aria-hidden', 'true');
    this.ring.innerHTML = '<i></i><span><b></b><small></small></span>';
    document.body.append(this.peek, this.ring);
    this.press();
    this.dock();
    this.tilt();
    this.fresh();
    const c = $('#view');
    c.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mx = e.clientX;
      this.my = e.clientY;
      this.held = e.buttons > 0;
    });
    c.addEventListener('pointerleave', () => {
      this.mx = -1;
    });
    c.addEventListener('pointerdown', (e) => {
      this.down = true;
      this.sx = e.clientX;
      this.sy = e.clientY;
    });
    addEventListener('pointerup', (e) => {
      this.held = false;
      if (
        this.down &&
        Math.hypot(e.clientX - this.sx, e.clientY - this.sy) < 6 &&
        document.pointerLockElement === null
      )
        this.wave(e.clientX, e.clientY);
      this.down = false;
    });
  }
  private sx = 0;
  private sy = 0;
  /** A ring that runs out from a click in the picture. */
  private wave(x: number, y: number) {
    if (calm.matches || !this.aimed) return;
    const n = make('i', '', 'wave');
    n.style.left = `${x}px`;
    n.style.top = `${y}px`;
    document.body.append(n);
    setTimeout(() => n.remove(), 700);
  }
  /** Light spreads over a button from the point where it was pressed. */
  private press() {
    addEventListener(
      'pointerdown',
      (e) => {
        const b = (e.target as HTMLElement).closest?.('button') as HTMLButtonElement | null;
        if (!b || b.disabled || calm.matches || b.closest('#labels')) return;
        const r = b.getBoundingClientRect(),
          s = getComputedStyle(b),
          n = make('div', '', 'ripple'),
          i = document.createElement('i'),
          d =
            2 *
            Math.hypot(
              Math.max(e.clientX - r.left, r.right - e.clientX),
              Math.max(e.clientY - r.top, r.bottom - e.clientY),
            );
        Object.assign(n.style, {
          left: `${r.left}px`,
          top: `${r.top}px`,
          width: `${r.width}px`,
          height: `${r.height}px`,
          borderRadius: s.borderRadius,
        });
        Object.assign(i.style, {
          left: `${e.clientX - r.left}px`,
          top: `${e.clientY - r.top}px`,
          width: `${d}px`,
          height: `${d}px`,
        });
        n.append(i);
        (b.closest('dialog[open]') ?? document.body).append(n);
        setTimeout(() => n.remove(), 620);
      },
      true,
    );
  }
  /** The planets swell under the pointer, and a small card says what they are. */
  private dock() {
    const box = $('#bodies');
    box.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const near = (e.target as HTMLElement).closest?.('button') as HTMLElement | null;
      if (!calm.matches)
        for (const b of box.querySelectorAll<HTMLElement>('button')) {
          const r = b.getBoundingClientRect(),
            d = Math.abs(e.clientX - (r.left + r.width / 2)) / 92;
          b.style.setProperty('--grow', (1 + 0.55 * Math.max(0, 1 - d * d) ** 2).toFixed(3));
        }
      this.show(near?.dataset.id ?? '', near);
    });
    box.addEventListener('pointerleave', () => {
      for (const b of box.querySelectorAll<HTMLElement>('button')) b.style.removeProperty('--grow');
      this.show('', null);
    });
    box.addEventListener('click', () => this.show('', null));
  }
  private show(id: string, by: HTMLElement | null) {
    if (id === this.peekFor) return;
    this.peekFor = id;
    clearTimeout(this.peekT);
    const p = id && by ? this.o.peek(id) : null;
    if (!p || !by) {
      this.peek.classList.remove('on');
      delete document.body.dataset.peek;
      return;
    }
    this.peekT = window.setTimeout(
      () => {
        const h = make('h3'),
          l = make('p');
        h.textContent = p.name;
        l.textContent = p.line;
        const d = make('dl');
        for (const [k, v] of p.rows) {
          const a = make('dt'),
            b = make('dd');
          a.textContent = k;
          b.textContent = v;
          d.append(a, b);
        }
        this.peek.replaceChildren(h, d, l);
        const r = by.getBoundingClientRect(),
          w = 268;
        this.peek.style.left = `${clamp(r.left + r.width / 2 - w / 2, 12, innerWidth - w - 12)}px`;
        this.peek.style.bottom = `${innerHeight - r.top + 22}px`;
        this.peek.classList.add('on');
        document.body.dataset.peek = '1';
      },
      this.peek.classList.contains('on') ? 0 : 260,
    );
  }
  /** Pictures in Explore lean towards the pointer. */
  private tilt() {
    let was: HTMLElement | null = null;
    const box = $('#results'),
      off = () => {
        if (was) {
          was.style.removeProperty('--tx');
          was.style.removeProperty('--ty');
          was = null;
        }
      };
    box.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || calm.matches) return;
      const t = (e.target as HTMLElement).closest?.('.pic') as HTMLElement | null;
      if (t !== was) off();
      if (!t) return;
      was = t;
      const r = t.getBoundingClientRect();
      t.style.setProperty('--tx', `${(((e.clientY - r.top) / r.height - 0.5) * -9).toFixed(2)}deg`);
      t.style.setProperty('--ty', `${(((e.clientX - r.left) / r.width - 0.5) * 9).toFixed(2)}deg`);
    });
    box.addEventListener('pointerleave', off);
  }
  /** When a card tells of something new, its lines arrive one after the other and its numbers count up. */
  private fresh() {
    for (const q of ['#panel', '#deepinfo', '#holeinfo', '#sysinfo', '#sizeinfo', '#pHead', '#storyinfo']) {
      const box = document.querySelector<HTMLElement>(q),
        h = box?.querySelector('h2');
      if (!box || !h) continue;
      let was = h.textContent,
        t = 0;
      new MutationObserver(() => {
        if (h.textContent === was) return;
        was = h.textContent;
        clearTimeout(t);
        box.classList.remove('fresh');
        void box.offsetWidth;
        box.classList.add('fresh');
        t = window.setTimeout(() => box.classList.remove('fresh'), 1100);
        requestAnimationFrame(() => this.count(box));
      }).observe(h, { childList: true, characterData: true, subtree: true });
    }
  }
  private count(box: HTMLElement) {
    if (calm.matches) return;
    const L = [...box.querySelectorAll<HTMLElement>('dl dd')].slice(0, 8).flatMap((n) => {
        const t = n.textContent ?? '',
          m = /^(about )?(\d[\d,]*(?:\.\d+)?)(?=\D|$)/.exec(t);
        if (!m || n.children.length || /^\d{4}$/.test(m[2])) return [];
        const v = Number(m[2].replace(/,/g, '')),
          dot = m[2].split('.')[1]?.length ?? 0;
        return v
          ? [{ n, t, a: m[1] ?? '', v, dot, rest: t.slice(m[0].length), comma: m[2].includes(',') }]
          : [];
      }),
      t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 700),
        f = 1 - (1 - k) ** 3;
      for (const q of L) {
        if (!q.n.isConnected) continue;
        q.n.textContent =
          k >= 1
            ? q.t
            : `${q.a}${(q.v * f).toLocaleString('en', { minimumFractionDigits: q.dot, maximumFractionDigits: q.dot, useGrouping: q.comma })}${q.rest}`;
      }
      if (k < 1) requestAnimationFrame(step);
    };
    if (L.length) step();
  }
  /** Every frame: the ring around the world under the pointer. */
  frame() {
    const a =
        this.mx >= 0 && !this.held && document.pointerLockElement === null
          ? this.o.aim(this.mx, this.my)
          : null,
      n = this.ring,
      c = $('#view');
    if (!a) {
      if (this.aimed) {
        this.aimed = '';
        n.classList.remove('on');
        c.style.cursor = '';
      }
      return;
    }
    if (this.aimed !== a.name) {
      this.aimed = a.name;
      n.querySelector('b')!.textContent = a.name;
      c.style.cursor = 'pointer';
      n.classList.remove('on');
      void n.offsetWidth;
      n.classList.add('on');
    }
    const s = n.querySelector('small')!;
    if (s.textContent !== a.hint) s.textContent = a.hint;
    const d = Math.max(34, a.r * 2 + 18);
    n.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`;
    n.style.setProperty('--d', `${d.toFixed(0)}px`);
  }
}
