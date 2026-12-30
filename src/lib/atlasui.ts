import type { Atlas, Dot, Filter } from '../stages/atlas';
import { ALSO, CLASS, classOf, heatOf, known, systemOf } from './exo';
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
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
type Api = {
  at: Atlas;
  visit: (id: string) => void;
  fly: (id: string) => void;
  leave: () => void;
  seen: (id: string) => void;
};
const COL: Record<string, string> = {
  lava: '#ff7a36',
  rocky: '#b98a6a',
  warm: '#5fd49a',
  cold: '#bfe0f0',
  super: '#8fb8c0',
  neptune: '#6a9aee',
  hotjup: '#ff9a5c',
  giant: '#dcb98a',
  puff: '#eab8dc',
};
const ly = (n: number) =>
  `${n < 12 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString('en')} light years`;
/** Names, search and cards of the star atlas. */
export class AtlasUi {
  private made = false;
  private pins: HTMLElement[] = [];
  private marks: Record<string, HTMLElement> = {};
  private tick = 0;
  private last: Dot[] = [];
  constructor(private api: Api) {
    api.at.onPick = (d) => this.card(d);
  }
  open() {
    if (!this.made) {
      this.made = true;
      this.build();
    }
    this.api.at.open();
    this.card(null);
    this.state();
  }
  private build() {
    const a = this.api.at;
    for (const b of document.querySelectorAll<HTMLElement>('[data-af]'))
      b.onclick = () => {
        a.setFilter(b.dataset.af as Filter);
        this.state();
      };
    const y = $<HTMLInputElement>('#aYear');
    y.oninput = () => {
      a.playing = false;
      a.setYear(Number(y.value) + 0.99);
      this.state();
    };
    $('#aPlay').onclick = () => {
      if (a.playing) a.playing = false;
      else {
        if (a.year > 2026.9) a.setYear(1992);
        a.playing = true;
        a.dG = 2600;
        a.pick(null);
        this.api.seen('done:discoveries');
      }
      this.state();
    };
    $('#aHome').onclick = () => a.home();
    $('#aLeave').onclick = () => this.api.leave();
    $('#aShut').onclick = () => a.pick(null, false);
    $('#aDice').onclick = () => {
      const L = a.dots.filter((d) => a.visible(d) && d.r[3] < 3000);
      if (L.length) a.pick(L[Math.floor(Math.random() * L.length)]);
    };
    const q = $<HTMLInputElement>('#aFind'),
      box = $('#aHits'),
      clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    q.oninput = () => {
      const v = clean(q.value),
        L = v
          ? a.dots
              .filter((d) => clean(d.r[0]).includes(v) || clean(ALSO.get(d.r) ?? '').includes(v))
              .sort((c, e) => clean(c.r[0]).indexOf(v) - clean(e.r[0]).indexOf(v) || c.r[3] - e.r[3])
              .slice(0, 8)
          : [];
      box.hidden = !v;
      box.replaceChildren(
        ...(L.length
          ? L.map((d) =>
              h(
                'button',
                '',
                {
                  onclick: () => {
                    q.value = '';
                    box.hidden = true;
                    a.filter = 'all';
                    a.setYear(2026.99);
                    a.pick(d);
                    this.state();
                  },
                },
                h('b', d.r[0]),
                h('small', `${ly(d.r[3])}, ${d.r[7].length} ${d.r[7].length > 1 ? 'planets' : 'planet'}`),
              ),
            )
          : [h('p', 'No star with that name in the list.', { className: 'soft' })]),
      );
    };
    q.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') (box.querySelector('button') as HTMLElement | null)?.click();
      if (e.key === 'Escape') {
        q.value = '';
        box.hidden = true;
        q.blur();
      }
    };
  }
  private state() {
    const a = this.api.at;
    for (const b of document.querySelectorAll<HTMLElement>('[data-af]'))
      b.setAttribute('aria-pressed', String(b.dataset.af === a.filter));
    $('#aPlay').textContent = a.playing ? 'Pause' : 'Watch the discoveries';
  }
  private card(d: Dot | null) {
    const box = $('#aCard');
    box.hidden = !d;
    this.api.at.shiftGoal = d && innerWidth > 900 ? 0.1 : 0;
    if (!d) return;
    const r = d.r,
      id = known(r);
    box.querySelector('h2')!.textContent = r[0];
    box.querySelector('.kind')!.textContent = `${ly(r[3])} away`;
    box.querySelector('.line')!.textContent =
      `${r[4] < 3900 ? 'Red dwarf' : r[4] < 5300 ? 'Orange star' : r[4] < 6100 ? 'Star like the Sun' : 'Hot white star'}, ${(r[4] - 273).toLocaleString('en')} °C, ${r[5] < 0.02 ? 'the size of Earth or smaller' : `${r[5]} times as wide as the Sun`}.`;
    $('#aPlanets').replaceChildren(
      ...r[7].map((p) => {
        const c = classOf(r, p),
          i = h('i'),
          s = Math.min(26, 7 + 5 * Math.sqrt(p[3]));
        i.style.cssText = `width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 35%, #fff8, ${COL[c]} 55%)`;
        return h(
          'div',
          '',
          {},
          i,
          h('b', p[0] ? (p[0].length > 1 ? p[0] : `Planet ${p[0]}`) : 'Planet'),
          h(
            'small',
            `${CLASS[c]}, ${p[3] < 6 ? `${p[3].toFixed(1)} × Earth` : `${(p[3] / 11.2).toFixed(1)} × Jupiter`}, ${Math.round(heatOf(r, p[1]) - 273)} °C`,
          ),
        );
      }),
    );
    $('#aNote').textContent = id
      ? 'We made this system by hand.'
      : 'Its look is worked out from size and heat.';
    $('#aVisit').onclick = () => this.api.visit(systemOf(r));
    $('#aFly').onclick = () => this.api.fly(systemOf(r));
    this.api.seen(`atlas:${r[0]}`);
  }
  frame() {
    const a = this.api.at;
    this.tick++;
    if (this.tick % 10 === 1) {
      this.last = a.ready ? a.names(innerWidth < 700 ? 8 : 16) : [];
      if (a.chosen && !this.last.includes(a.chosen)) this.last.unshift(a.chosen);
      $('#aCount').textContent = a.failed
        ? 'The star list could not be loaded.'
        : a.ready
          ? `${a.planets.toLocaleString('en')} planets around ${a.shown.toLocaleString('en')} stars`
          : 'Loading the stars';
      $('#aYearOut').textContent = String(Math.floor(a.year));
      const y = $<HTMLInputElement>('#aYear');
      if (document.activeElement !== y || a.playing) y.value = String(Math.floor(a.year));
      if (!a.playing && $('#aPlay').textContent === 'Pause') this.state();
    }
    while (this.pins.length < this.last.length) {
      const n = h('span');
      $('#aNames').append(n);
      this.pins.push(n);
    }
    const used: [number, number][] = [],
      sun = a.spot(a.middle.clone().set(0, 0, 0));
    if (sun) used.push([sun.x, sun.y]);
    this.pins.forEach((n, i) => {
      const d = this.last[i],
        s = d && a.spot(d.p);
      const hit = s && used.some(([x, y]) => Math.abs(x - s.x) < 92 && Math.abs(y - s.y) < 17);
      if (!s || (hit && d !== a.chosen)) {
        n.style.opacity = '0';
        return;
      }
      used.push([s.x, s.y]);
      if (n.textContent !== d.r[0]) n.textContent = d.r[0];
      n.className = d === a.chosen ? 'on' : d.hand ? 'hand' : '';
      n.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
      n.style.opacity = '1';
    });
    const mark = (id: string, text: string, p: { x: number; y: number } | null, on: boolean) => {
      const n = (this.marks[id] ??= (() => {
        const q = h('span', text, { className: 'mark' });
        $('#aNames').append(q);
        return q;
      })());
      n.style.opacity = p && on ? '1' : '0';
      if (p) n.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`;
    };
    const V = a.middle.clone();
    mark('core', 'Middle of our galaxy', a.spot(V.copy(a.core)), a.span > 9000);
    mark('sun', 'Our Sun', a.spot(V.set(0, 0, 0)), true);
    for (const r of [10, 100, 1000, 10000])
      mark(
        `r${r}`,
        `${r.toLocaleString('en')} light years`,
        a.spot(V.set(r * 0.7071, 0, r * 0.7071)),
        r / a.span > 0.12 && r / a.span < 1.3,
      );
  }
}
