import type { Watch } from '../stages/watch';
import { closePops } from './shell';
import { CITIES } from '../data/cities';
import { KINDS, PHOTOS, VIEWS, happenings, riverAt, weatherAt, type Happening, type Kind } from './earthnow';

type Api = { watch: Watch; say: (t: string) => void; seen: (id: string) => void; active: () => boolean };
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
const num = (v: number, d = 0) =>
  v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
const ago = (t: number) => {
  const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
  return m < 1
    ? 'just now'
    : m < 60
      ? `${m} min ago`
      : m < 90
        ? 'an hour ago'
        : m < 2880
          ? `${Math.round(m / 60)} hours ago`
          : `${Math.round(m / 1440)} days ago`;
};
const where = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;
export const SPOTS: [string, number, number, number][] = [
  ['Whole Earth', 18, 90, 2.3],
  ['Bangladesh', 23.8, 90.3, 0.13],
  ['Bay of Bengal', 15.5, 88.5, 0.42],
  ['South Asia', 23, 80, 0.62],
  ['East Asia', 33, 118, 0.75],
  ['Europe', 49, 12, 0.62],
  ['Africa', 3, 20, 1.25],
  ['North America', 40, -98, 0.95],
  ['Caribbean', 20, -70, 0.5],
  ['South America', -16, -60, 1.05],
  ['Pacific', 0, -160, 1.7],
  ['Australia', -26, 134, 0.75],
  ['Arctic', 80, 0, 0.9],
  ['Antarctica', -84, 0, 1.0],
];

/** Buttons, lists and cards of the live Earth. */
export class WatchUi {
  private made = false;
  private timer = 0;
  private failed: string[] = [];
  private at = 0;
  private card = 0;
  private w: Watch;
  constructor(private api: Api) {
    this.w = api.watch;
    this.w.onChange = () => this.status();
    this.w.onStation = () => this.toggles();
  }
  open() {
    if (!this.made) {
      this.made = true;
      this.build();
    }
    this.status();
    this.toggles();
    void this.refresh();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      if (this.api.active()) void this.refresh();
      else this.close();
    }, 5 * 6e4);
  }
  close() {
    clearInterval(this.timer);
    this.w.playing = false;
    this.w.follow = false;
    this.w.tiltGo = 0;
  }
  private build() {
    const w = this.w,
      V = $('#wViews');
    let g = '';
    for (const v of VIEWS) {
      if (v.group !== g) {
        g = v.group;
        V.append(h('p', g, { className: 'cap' }));
      }
      const b = h('button', v.name, {
        onclick: () => {
          w.setView(v.id);
          this.api.seen(`view:${v.id}`);
          if (v.id === 'asia') w.fly(18, 84, 0.75);
          this.status();
        },
      });
      b.dataset.view = v.id;
      V.append(b);
    }
    $('#wSpots').append(
      ...SPOTS.map(([n, a, b, c]) =>
        h('button', n, {
          onclick: () => {
            w.fly(a, b, c);
            this.toggles();
            this.shut();
            closePops();
          },
        }),
      ),
    );
    const k = $('#wKinds');
    for (const [id, d] of Object.entries(KINDS) as [Kind, (typeof KINDS)[Kind]][]) {
      const b = h('button', d.many, {
        onclick: () => {
          if (w.hidden.has(id)) w.hidden.delete(id);
          else w.hidden.add(id);
          w.setMarks();
          this.events();
        },
      });
      b.dataset.kind = id;
      b.dataset.keep = '1';
      b.style.setProperty('--c', d.c);
      k.append(b);
    }
    const s = $<HTMLInputElement>('#wTime');
    s.oninput = () => {
      if (w.playing) w.play(false);
      w.setIndex(Number(s.value));
      this.toggles();
    };
    $('#wPlay').onclick = () => {
      w.play(!w.playing);
      this.toggles();
    };
    $('#wFlat').onclick = () => {
      w.flatGo = w.flatGo ? 0 : 1;
      if (w.follow) {
        w.follow = false;
        w.tiltGo = 0;
        w.fly(20, 0, 2.2);
      }
      this.toggles();
    };
    $('#wNight').onclick = () => {
      w.night = !w.night;
      this.toggles();
    };
    $('#wLines').onclick = () => {
      if (!w.lines) {
        w.lines = true;
        w.names = false;
      } else if (!w.names) w.names = true;
      else w.lines = w.names = false;
      w.setLines();
      this.toggles();
    };
    $('#wIss').onclick = () => {
      if (w.follow) {
        w.fly(w.lat * 57.3, w.lon * 57.3, 1.6);
        this.toggles();
        return;
      }
      if (!w.ride()) {
        this.api.say('The position of the space station has not arrived yet. Try again in a moment.');
        return;
      }
      this.api.seen('view:iss');
      if (w.view.id !== 'live') w.setView('live');
      this.toggles();
      this.shut();
      this.api.say(
        'This is what lies below the space station at this moment, from its true height of about 420 km.',
      );
    };
    $('#wClose').onclick = () => this.shut();
    for (const p of PHOTOS) {
      const im = h('img', '', { alt: `Newest satellite photo: ${p.name}`, loading: 'lazy' }),
        note = h('p', p.line, { className: 'soft' });
      const fig = h('figure', '', {}, im, h('b', p.name), note);
      $('#wPhotos').append(fig);
      fig.dataset.lazy = '1';
      this.lazy.push(() => {
        void p.url().then(
          (q) => {
            im.src = q.src;
            im.onclick = () => window.open(q.src, '_blank', 'noopener');
            im.onerror = () => {
              im.hidden = true;
              note.textContent = 'This source does not answer now.';
            };
            note.replaceChildren(
              `${p.line}. ${q.when[0].toUpperCase()}${q.when.slice(1)}. `,
              h('a', p.credit[0], { href: p.credit[1], target: '_blank', rel: 'noreferrer' }),
            );
          },
          () => {
            note.textContent = 'This source does not answer now.';
          },
        );
      });
    }
    document.querySelector<HTMLElement>('[data-pop=popWatch]')!.addEventListener('click', () => {
      for (const f of this.lazy.splice(0)) f();
    });
  }
  private lazy: (() => void)[] = [];
  /** Name, age and source of the picture on the globe. */
  private status() {
    if (!this.made) return;
    const w = this.w,
      s = w.shown,
      v = w.view,
      daily = v.step >= 1440;
    for (const b of document.querySelectorAll<HTMLElement>('[data-view]'))
      b.setAttribute('aria-pressed', String(b.dataset.view === v.id));
    const d = new Date(s.time);
    $('#wName').textContent = v.name;
    $('#wLine').textContent = v.note && !s.loading ? `${v.line} ${v.note}` : v.line;
    const a = h('a', v.credit[0], { href: v.credit[1], target: '_blank', rel: 'noreferrer' });
    $('#wWhen').textContent = daily
      ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      : `${d.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC, ${ago(s.time)}`;
    $('#wSrc').replaceChildren(
      s.loading
        ? 'More is on its way. '
        : !s.ok
          ? 'No picture came back. The source may be busy, or you are offline. '
          : s.missing
            ? 'One of the satellites did not answer, so a part is missing. '
            : '',
      'Source: ',
      a,
    );
    $('#wBusy').hidden = !s.loading && !w.busy;
    if (!s.ok)
      $('#wWhen').textContent = s.loading
        ? 'Asking the satellites'
        : 'No answer from this source. The map is our own.';
    const k = $('#wKey');
    k.hidden = !v.key;
    if (v.key)
      k.replaceChildren(
        h('span', v.key.a),
        (() => {
          const i = h('i');
          i.style.background = `linear-gradient(90deg, ${v.key!.c})`;
          return i;
        })(),
        h('span', v.key.b),
      );
    const r = $<HTMLInputElement>('#wTime');
    r.max = String(w.times.length - 1);
    r.value = String(w.index);
    $('#wPlay').setAttribute('aria-pressed', String(w.playing));
    $('#wPlay').textContent = w.playing ? 'Stop' : 'Play';
    $('#wNight').hidden = daily || !!v.dark;
  }
  private toggles() {
    const w = this.w;
    $('#wFlat').textContent = w.flatGo ? 'Round globe' : 'Flat map';
    $('#wNight').setAttribute('aria-pressed', String(w.night));
    $('#wLines').textContent = !w.lines ? 'Borders: off' : w.names ? 'Borders and names' : 'Coastlines only';
    $('#wIss').textContent = w.follow ? 'Leave the station' : 'Look down from the station';
    this.status();
  }
  private async refresh() {
    const r = await happenings();
    this.failed = r.failed;
    this.at = r.at;
    const old = this.w.picked?.id;
    this.w.list = r.list;
    if (old) this.w.picked = r.list.find((q) => q.id === old) ?? null;
    this.w.setMarks();
    this.events();
  }
  private events() {
    const w = this.w,
      n = (k: Kind) => w.list.filter((q) => q.kind === k).length;
    for (const b of document.querySelectorAll<HTMLElement>('[data-kind]')) {
      const k = b.dataset.kind as Kind,
        c = n(k);
      b.setAttribute('aria-pressed', String(!w.hidden.has(k)));
      b.hidden = !c;
      b.textContent = `${KINDS[k].many} ${c}`;
    }
    const L = [...w.seen]
      .sort(
        (a, b) =>
          (b.alert ? 1 : 0) - (a.alert ? 1 : 0) ||
          { storm: 5, flood: 4, volcano: 3, quake: 2, drought: 1, fire: 0, ice: 0 }[b.kind] -
            { storm: 5, flood: 4, volcano: 3, quake: 2, drought: 1, fire: 0, ice: 0 }[a.kind] ||
          b.size - a.size,
      )
      .slice(0, 90);
    $('#wList').replaceChildren(
      ...L.map((q) => {
        const b = h(
          'button',
          '',
          {
            onclick: () => {
              closePops();
              this.pick(q);
            },
          },
          h('b', q.name),
          h('small', `${q.big}, ${ago(q.when)}`),
        );
        b.style.setProperty('--c', KINDS[q.kind].c);
        if (q === w.picked) b.setAttribute('aria-current', 'true');
        return b;
      }),
    );
    $('#wEv').textContent = w.list.length ? `Events ${w.seen.length}` : 'Events';
    $('#wCount').textContent = w.list.length
      ? `${w.list.length} events on Earth now. Lists asked ${ago(this.at)}.`
      : this.failed.length
        ? ''
        : 'Asking for the newest lists…';
    $('#wFail').textContent = this.failed.length ? `No answer from ${this.failed.join(' and ')}.` : '';
  }
  /** Goes to an event and tells what is known about it. */
  pick(q: Happening) {
    const w = this.w;
    if (w.hidden.has(q.kind)) w.hidden.delete(q.kind);
    w.picked = q;
    w.setMarks();
    this.events();
    this.api.seen(`event:${q.kind}`);
    w.fly(
      q.lat,
      q.lon,
      q.kind === 'storm' ? 0.42 : q.kind === 'quake' ? 0.36 : q.kind === 'drought' ? 0.5 : 0.1,
    );
    this.toggles();
    const day = (n: number, t: string) => {
        const b = h('button', t, {
          onclick: () => {
            w.setView('day', Math.min(Date.now() - 864e5, q.when) + n * 864e5);
            if (w.h > 0.2) w.fly(q.lat, q.lon, q.kind === 'storm' ? 0.3 : 0.07);
          },
        });
        return b;
      },
      row = h('div', '', { className: 'row' });
    if (q.kind === 'storm')
      row.append(
        h('button', 'Clouds now', { onclick: () => w.setView(q.lon > 40 && q.lon < 105 ? 'asia' : 'live') }),
        h('button', 'Rain', { onclick: () => w.setView('rain') }),
        h('button', 'Sea temperature', { onclick: () => w.setView('sea') }),
      );
    else if (q.kind === 'flood')
      row.append(
        h('button', 'Flood map', { onclick: () => w.setView('flood') }),
        h('button', 'Rain', { onclick: () => w.setView('rain') }),
      );
    else if (q.kind === 'volcano')
      row.append(
        h('button', 'Gas', {
          onclick: () => {
            w.setView('gas');
            w.fly(q.lat, q.lon, 0.5);
          },
        }),
      );
    else if (q.kind === 'fire')
      row.append(
        h('button', 'Hot spots', { onclick: () => w.setView('fire') }),
        h('button', 'Smoke', {
          onclick: () => {
            w.setView('haze');
            w.fly(q.lat, q.lon, 0.4);
          },
        }),
      );
    row.append(day(-14, 'Two weeks before'), day(0, 'That day'));
    this.show(
      q.name,
      KINDS[q.kind].name,
      q.big,
      [...q.facts, ['Place', where(q.lat, q.lon)], ['Last news', ago(q.when)]],
      `${KINDS[q.kind].what} The pictures come once a day, and clouds can hide the ground.`,
      row,
      q.lat,
      q.lon,
      KINDS[q.kind].c,
      [q.credit, q.url],
      q.kind === 'flood',
    );
  }
  /** Weather at any place that someone presses. */
  place(lat: number, lon: number) {
    this.w.picked = null;
    this.w.setMarks();
    this.events();
    this.show(
      where(lat, lon),
      'This place',
      '',
      [],
      '',
      h(
        'div',
        '',
        { className: 'row' },
        h('button', 'Look closer', { onclick: () => this.w.fly(lat, lon, Math.max(0.03, this.w.h * 0.3)) }),
      ),
      lat,
      lon,
      '#fff',
      null,
      true,
    );
  }
  private show(
    title: string,
    kind: string,
    big: string,
    facts: [string, string][],
    text: string,
    row: HTMLElement,
    lat: number,
    lon: number,
    c: string,
    src: [string, string] | null,
    river: boolean,
  ) {
    const id = ++this.card,
      box = $('#wCard');
    box.hidden = false;
    box.style.setProperty('--c', c);
    $('#wcName').textContent = title;
    $('#wcKind').textContent = kind;
    $('#wcBig').textContent = big;
    const dl = $('#wcFacts');
    dl.replaceChildren(...facts.flatMap(([a, b]) => [h('dt', a), h('dd', b)]));
    $('#wcText').textContent = text;
    $('#wcRow').replaceChildren(...row.children);
    $('#wcSrc').replaceChildren(
      ...(src
        ? ['Source: ', h('a', src[0], { href: src[1], target: '_blank', rel: 'noreferrer' }), '. ']
        : []),
      'Weather: ',
      h('a', 'Open-Meteo', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noreferrer' }),
    );
    const wx = $('#wcSky'),
      rv = $('#wcRiver');
    wx.textContent = 'Asking for the weather there…';
    rv.hidden = true;
    void weatherAt(lat, lon).then(
      ({ data: d }) => {
        if (id !== this.card) return;
        wx.replaceChildren(
          h('b', `${num(d.t)} °C`),
          ` ${d.sky}, wind ${num(d.wind)} km/h${d.gust > d.wind + 12 ? ` with gusts of ${num(d.gust)}` : ''}${d.rain > 0 ? `, ${num(d.rain, 1)} mm of rain now` : ''}. Air pressure ${num(d.hpa)} hPa. `,
          h('a', 'Weather data by Open-Meteo.com', {
            href: 'https://open-meteo.com/',
            target: '_blank',
            rel: 'noreferrer',
          }),
          ' (CC BY 4.0)',
        );
      },
      () => {
        if (id === this.card) wx.textContent = 'The weather service does not answer now.';
      },
    );
    if (river)
      void riverAt(lat, lon).then(
        ({ data: v }) => {
          if (id !== this.card || v.length < 8 || Math.max(...v) < 3) return;
          rv.hidden = false;
          const m = Math.max(...v),
            now = v[7];
          rv.replaceChildren(
            h(
              'p',
              `Nearest river in the flood model: ${num(now)} m³ of water each second today, ${v[v.length - 1] > now * 1.15 ? 'and rising' : v[v.length - 1] < now * 0.87 ? 'and falling' : 'and steady'}.`,
            ),
            h(
              'div',
              '',
              { className: 'bars' },
              ...v.map((q, i) => {
                const b = h('i');
                b.style.height = `${Math.max(4, (q / m) * 100)}%`;
                if (i > 7) b.className = 'next';
                return b;
              }),
            ),
            h('p', 'Last week, today, and the forecast for the next days. ', { className: 'soft' }),
            h('a', 'Flood model GloFAS, by way of Open-Meteo.com', {
              href: 'https://open-meteo.com/en/docs/flood-api',
              target: '_blank',
              rel: 'noreferrer',
            }),
          );
        },
        () => {},
      );
  }
  shut() {
    this.card++;
    $('#wCard').hidden = true;
    if (this.w.picked) {
      this.w.picked = null;
      this.w.setMarks();
      this.events();
    }
  }
  tap(x: number, y: number) {
    const q = this.w.hit(x, y);
    if (q) {
      this.pick(q);
      return;
    }
    const p = this.w.under(x, y);
    if (p) this.place(p.lat, p.lon);
  }
  /** Name beside the pointer or the chosen event. */
  frame() {
    this.cities();
    this.w.side = innerWidth > 900 && !$('#wCard').hidden ? -150 : 0;
    const n = $('#wTag'),
      q = this.w.picked ?? this.over;
    if (!q) {
      n.style.opacity = '0';
      return;
    }
    const s = this.w.spot(q.lat, q.lon);
    n.style.opacity = s.on ? '1' : '0';
    if (n.dataset.id !== q.id) {
      n.dataset.id = q.id;
      n.replaceChildren(h('b', q.name), h('small', q.big));
    }
    n.style.translate = `${Math.round(s.x)}px ${Math.round(s.y)}px`;
    const i = this.w.iss;
    $('#wIssAt').textContent =
      this.w.follow && i
        ? `Space station: ${num(i.km)} km up, ${num(i.kmh)} km/h, ${i.light ? 'in sunlight' : 'in the shadow of Earth'}`
        : '';
  }
  private tags: HTMLElement[] = [];
  private tick = 0;
  /** Names of countries from far away, and of more and more cities as you come closer. */
  private cities() {
    const w = this.w,
      on = w.lines && w.names && !w.follow;
    if (!on) {
      for (const t of this.tags) t.style.opacity = '0';
      return;
    }
    const max = w.h > 1.1 ? 0 : w.h > 0.45 ? 1 : w.h > 0.2 ? 2 : 3,
      fresh = this.tick++ % 10 === 0;
    if (!this.tags.length) {
      for (const c of CITIES) {
        const n = h('span', c.name, { className: c.rank ? 'city' : 'land' });
        $('#wNames').append(n);
        this.tags.push(n);
      }
    }
    const used: [number, number, number][] = [];
    CITIES.forEach((c, i) => {
      const n = this.tags[i],
        ok = c.rank <= max && (c.rank > 0 || w.h > 0.16);
      if (!ok) {
        n.style.opacity = '0';
        return;
      }
      const s = w.spot(c.lat, c.lon),
        wd = c.name.length * 4 + 14;
      let show = s.on;
      if (show && used.some(([x, y, q]) => Math.abs(x - s.x) < q + wd && Math.abs(y - s.y) < 17))
        show = false;
      if (show) used.push([s.x, s.y, wd]);
      n.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
      if (fresh || !s.on) n.style.opacity = show ? '1' : '0';
    });
  }
  over: Happening | null = null;
  move(x: number, y: number) {
    const q = this.w.hit(x, y);
    if (q !== this.over) {
      this.over = q;
      document.querySelector<HTMLElement>('#view')!.style.cursor = q ? 'pointer' : '';
    }
  }
}
