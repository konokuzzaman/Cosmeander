import type { Odyssey } from '../stages/odyssey';
import { msOf } from '../stages/odyssey';
import { FLIGHTS, type Flight } from '../data/flights';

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
  od: Odyssey;
  show: (id: string) => void;
  leave: () => void;
  plan: () => void;
  seen: (id: string) => void;
};
/** The controls of the famous flights. */
export class OdysseyUi {
  private made = false;
  private pins = new Map<string, HTMLElement>();
  private tick = 0;
  constructor(private api: Api) {
    api.od.onMark = (i) => this.mark(i);
  }
  open() {
    const od = this.api.od;
    if (!this.made) {
      this.made = true;
      $('#yPlay').onclick = () => {
        if (od.s >= 1) od.seek(0);
        od.playing = !od.playing;
        this.state();
      };
      $<HTMLInputElement>('#ySeek').oninput = (e) => {
        od.seek(Number((e.target as HTMLInputElement).value));
        this.mark(od.markAt.findLastIndex((m) => od.s >= m));
      };
      $('#ySpeed').onclick = () => {
        od.speed = od.speed === 1 ? 3 : od.speed === 3 ? 0.4 : 1;
        this.state();
      };
      $('#yWide').onclick = () => {
        od.toggleWide();
        this.state();
      };
      $('#yLeave').onclick = () => this.api.leave();
      $('#yPlan').onclick = () => this.api.plan();
      for (const [id, n] of [['fleet', 'All at once'], ...FLIGHTS.map((f) => [f.id, f.name])]) {
        const b = h('button', n, { onclick: () => this.api.show(id) });
        b.dataset.y = id;
        $('#yNav').append(b);
      }
    }
    const f = od.flight;
    $('#yInfo h2').textContent = od.fleet ? 'Everything we sent out' : f.name;
    $('#yInfo .kind').textContent = od.fleet ? '1972 to today' : f.years;
    $('#yText').textContent = od.fleet
      ? 'Fourteen explorers on their real paths, on one clock. Five of them will never come back.'
      : f.line;
    $('#yTitle').textContent = '';
    for (const b of document.querySelectorAll<HTMLElement>('[data-y]')) {
      const on = b.dataset.y === (od.fleet ? 'fleet' : f.id);
      b.setAttribute('aria-current', String(on));
      if (on) $('#yNav').scrollTo({ left: b.offsetLeft - innerWidth / 2, behavior: 'smooth' });
    }
    $('#yTicks').replaceChildren(
      ...od.markAt.map((m, i) => {
        const n = h('button', '', {
          title: f.marks[i][2],
          onclick: () => {
            od.toMark(i);
          },
        });
        n.style.left = `${m * 100}%`;
        n.setAttribute('aria-label', f.marks[i][2]);
        return n;
      }),
    );
    for (const p of this.pins.values()) p.remove();
    this.pins.clear();
    $('#yGraph').hidden = od.fleet;
    this.state();
  }
  private mark(i: number) {
    const od = this.api.od;
    if (od.fleet || i < 0) return;
    const m = od.flight.marks[i];
    const t = $('#yTitle');
    t.textContent = m[2];
    $('#yText').textContent = m[3];
    const box = $('#yInfo');
    box.classList.remove('new');
    void box.offsetWidth;
    box.classList.add('new');
    if (i === od.flight.marks.length - 1) this.api.seen(`flown:${od.flight.id}`);
  }
  private state() {
    const od = this.api.od;
    $('#yPlay').textContent = od.playing ? 'Pause' : 'Play';
    $('#ySpeed').textContent = `${od.speed}×`;
    $('#yWide').setAttribute('aria-pressed', String((od as unknown as { wide: number }).wide > 0.5));
  }
  frame() {
    const od = this.api.od;
    this.tick++;
    for (const t of od.tags()) {
      let n = this.pins.get(t.id);
      if (!n) {
        n = h('span', t.text, { className: t.color ? 'craft' : '' });
        if (t.color) n.style.color = t.color;
        $('#yNames').append(n);
        this.pins.set(t.id, n);
      }
      n.style.translate = `${t.x.toFixed(1)}px ${t.y.toFixed(1)}px`;
      n.style.opacity = t.on ? '1' : '0';
    }
    if (this.tick % 4) return;
    const k = $<HTMLInputElement>('#ySeek');
    if (document.activeElement !== k || od.playing) k.value = String(od.s);
    $('#yDate').textContent = new Date(msOf(od.day)).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    if ($('#yPlay').textContent !== (od.playing ? 'Pause' : 'Play')) this.state();
    if (!od.fleet) {
      const lt = od.toEarth * 499.005;
      $('#yFacts').replaceChildren(
        ...(
          [
            ['Speed', `${od.vel.toFixed(1)} km/s`],
            [
              'From the Sun',
              od.toSun < 3
                ? `${Math.round(od.toSun * 149.6)} million km`
                : `${(od.toSun * 0.1496).toFixed(1)} billion km`,
            ],
            [
              'Radio to Earth',
              lt < 90
                ? `${Math.round(lt)} s`
                : lt < 5400
                  ? `${Math.round(lt / 60)} min`
                  : `${(lt / 3600).toFixed(1)} h`,
            ],
          ] as [string, string][]
        ).flatMap(([a, b]) => [h('dt', a), h('dd', b)]),
      );
      this.graph();
    } else $('#yFacts').replaceChildren();
  }
  private graph() {
    const od = this.api.od,
      c = $<HTMLCanvasElement>('#yGraph canvas'),
      g = c.getContext('2d')!,
      W = c.width,
      H = c.height,
      v = od.graph,
      top = Math.max(...v) * 1.08,
      X = (i: number) => {
        const d = od.from + (i / 600) * (od.to - od.from);
        return (od as unknown as { sOf: (d: number) => number }).sOf(d) * W;
      },
      now = od.s * W;
    g.clearRect(0, 0, W, H);
    g.beginPath();
    v.forEach((q, i) => {
      const x = X(i),
        y = H - 4 - (q / top) * (H - 14);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    });
    g.strokeStyle = od.flight.color;
    g.lineWidth = 2.5;
    g.stroke();
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.globalAlpha = 0.12;
    g.fillStyle = od.flight.color;
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.fillRect(now - 1, 0, 2, H);
  }
}
export const flightFrom = (
  name: string,
  from: string,
  to: string,
  start: number,
  days: number,
  r: number[],
  v: number[],
): Flight => {
  const iso = (d: number) => new Date(msOf(d)).toISOString().slice(0, 10);
  return {
    id: 'mine',
    name: 'Your spacecraft',
    years: `${new Date(msOf(start)).getUTCFullYear()} to ${new Date(msOf(start + days)).getUTCFullYear()}`,
    line: `Your own flight to ${name}, on the path that the Sun allows.`,
    color: '#ffb46a',
    end: iso(start + days),
    legs: [[start, ...r.map((x) => x * 1e4), ...v.map((x) => x * 1e6)] as Flight['legs'][0]],
    marks: [
      [iso(start), from, 'Lift-off', 'Your engine burns once. From now on you only fall round the Sun.'],
      [iso(start + days / 2), '', 'Half-way', 'Nothing to do but wait. The planet comes to meet you.'],
      [
        iso(start + days),
        to,
        'Arrival',
        `You and ${name} are at the same place at the same time. Now brake, or fly past.`,
      ],
    ],
  };
};
