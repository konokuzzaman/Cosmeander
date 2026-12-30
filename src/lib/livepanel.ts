import * as THREE from 'three';
import * as L from './live';
import type { Solar } from '../stages/solar';

type Api = {
  solar: Solar;
  toEarth: (then?: () => void) => void;
  toBody: (id: string) => void;
  realTime: () => void;
  say: (t: string) => void;
  seen: (id: string) => void;
  wide: () => number;
  stage: () => string;
};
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
    v.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d }),
  ago = (t: number) => {
    const m = Math.max(0, Math.round((Date.now() - t) / 6e4));
    return m < 1
      ? 'just now'
      : m < 60
        ? `${m} min ago`
        : m < 2880
          ? `${Math.round(m / 60)} h ago`
          : `${Math.round(m / 1440)} days ago`;
  };
const place = (lat: number, lon: number) =>
  `${Math.abs(lat).toFixed(1)}° ${lat < 0 ? 'S' : 'N'}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? 'W' : 'E'}`;
const roughly = (lat: number, lon: number) => {
  // big shapes only: enough to say what lies below
  const box: [string, number, number, number, number][] = [
    ['Bangladesh', 21, 26.5, 88, 92.6],
    ['India', 8, 32, 69, 88],
    ['China', 22, 45, 80, 122],
    ['Australia', -38, -12, 114, 153],
    ['Greenland', 61, 82, -55, -22],
    ['Antarctica', -90, -66, -180, 180],
    ['North America', 15, 70, -124, -75],
    ['South America', -40, 8, -72, -40],
    ['Europe', 37, 66, -8, 32],
    ['Russia and Central Asia', 40, 72, 32, 150],
    ['Africa', -33, 34, -10, 40],
    ['the Arabian Peninsula', 13, 31, 35, 57],
    ['Southeast Asia', -8, 22, 96, 122],
    ['the Indian Ocean', -60, 22, 40, 110],
    ['the Atlantic Ocean', -60, 65, -70, 12],
  ];
  for (const [n, a, b, c, d] of box)
    if (lat >= a && lat <= b && lon >= c && lon <= d) return `over or near ${n}`;
  return lat > 70 ? 'over the Arctic' : lat < -55 ? 'over the Southern Ocean' : 'over the Pacific Ocean';
};
const aurorae = (k: number) =>
  k >= 8
    ? 'Northern lights could reach southern Europe and the south of the USA.'
    : k >= 6
      ? 'Northern lights may be seen from Scotland, Denmark and the north of the USA.'
      : k >= 4
        ? 'Northern lights are bright over Scandinavia, Iceland and Canada.'
        : 'Quiet. Northern lights stay close to the Arctic.';
const flareWord = (c: string) =>
  ({ A: 'very calm', B: 'calm', C: 'small flares', M: 'strong flares', X: 'extreme flares' })[c[0]] ?? '';

/** The list of live things, and the switches that show them on our models. */
export class LivePanel {
  box = document.querySelector<HTMLElement>('#live')!;
  private timer = 0;
  private iss: L.Orbit | null = null;
  private issOld = false;
  private launch: L.Launch | null = null;
  private made = false;
  private quakes: L.Mark[] = [];
  private events: L.Mark[] = [];
  constructor(private api: Api) {
    document.querySelector<HTMLElement>('#liveClose')!.onclick = () => this.close();
  }
  get open() {
    return !this.box.hidden;
  }
  close() {
    this.box.hidden = true;
    clearInterval(this.timer);
    document.querySelector('#liveBtn')?.setAttribute('aria-pressed', 'false');
    delete document.body.dataset.live;
  }
  toggle() {
    if (this.open) this.close();
    else this.start();
  }
  start() {
    this.box.hidden = false;
    document.body.dataset.live = '1';
    document.querySelector('#liveBtn')?.setAttribute('aria-pressed', 'true');
    this.api.seen('live');
    if (!this.made) {
      this.made = true;
      this.build();
    }
    clearInterval(this.timer);
    this.timer = window.setInterval(() => this.tick(), 1000);
    this.tick();
  }

  /** One block. It fills itself, says so if the source does not answer, and can try again. */
  private block(
    title: string,
    source: [string, string],
    fill: (body: HTMLElement) => Promise<{ at: number; old: boolean }>,
  ) {
    const body = h('div'),
      foot = h('p', '', { className: 'src' }),
      sec = h('section', '', {}, h('h3', title), body, foot);
    this.box.querySelector('#liveList')!.append(sec);
    const go = () => {
      body.replaceChildren(h('p', 'Asking…', { className: 'soft' }));
      foot.replaceChildren();
      const fresh = h('div');
      void fill(fresh).then(
        (g) => {
          body.replaceChildren(fresh);
          foot.replaceChildren(
            h('a', source[0], { href: source[1], target: '_blank', rel: 'noreferrer' }),
            `, ${ago(g.at)}${g.old ? '. No answer now, so this is an older copy' : ''}`,
          );
        },
        (e) => {
          console.warn('live', title, e);
          body.replaceChildren(
            h('p', `${source[0]} did not answer. Check your internet, or try again in a while.`, {
              className: 'soft',
            }),
            h('button', 'Try again', { onclick: go }),
          );
        },
      );
    };
    go();
  }
  private onEarth(text: string, on: () => boolean, set: (v: boolean) => void) {
    const b = h('button', text, {
      onclick: () => {
        const v = !on();
        set(v);
        b.setAttribute('aria-pressed', String(v));
        if (v) this.api.toEarth();
      },
    });
    b.setAttribute('aria-pressed', String(on()));
    return b;
  }

  private build() {
    const s = this.api.solar,
      g = s.globe,
      w = s.swarm;
    this.block('International Space Station', ['CelesTrak', 'https://celestrak.org/'], async (b) => {
      let at = Date.now(),
        old = false;
      try {
        const r = await L.group('stations');
        s.refresh(r.data);
        this.iss = r.data.find((o) => o.id === 25544) ?? null;
        at = r.at;
        old = r.old;
      } catch (e) {
        const d = s.byId.get('international-space-station')!.sat!;
        this.iss = { id: 25544, name: 'ISS', ...d.el, n: 1 / d.el.days };
        this.issOld = true;
        console.warn('live', e);
      }
      b.append(
        h('p', '', { id: 'issNow', className: 'big' }),
        h('p', '', { id: 'issMore' }),
        h('button', 'Show it now', {
          onclick: () => {
            this.api.toBody('international-space-station');
            setTimeout(() => this.api.realTime(), 50);
          },
        }),
      );
      setTimeout(() => this.tick(), 0);
      return { at, old };
    });
    this.block('Satellites and debris', ['CelesTrak', 'https://celestrak.org/'], async (b) => {
      const p = h('p', this.countText()),
        load = h('button', 'Load today’s orbits', {
          title: 'About 3 MB',
          onclick: () => {
            load.disabled = true;
            p.textContent = 'Loading every working satellite and the largest clouds of debris…';
            void Promise.allSettled([L.group('active'), ...L.DEBRIS.map(L.group)]).then((r) => {
              const ok = r.map((x) => (x.status === 'fulfilled' ? x.value : null)),
                sats = ok[0]?.data ?? null,
                bits = ok.slice(1).flatMap((x) => x?.data ?? []);
              if (sats) {
                s.refresh(sats);
                w.use(sats, null);
              }
              if (bits.length) w.use(null, bits);
              w.set(w.on);
              p.textContent =
                sats || bits.length
                  ? `Live now. ${this.countText()}`
                  : 'CelesTrak did not answer. The stored orbits are still shown.';
              load.disabled = false;
              load.textContent = 'Check again';
            });
          },
        });
      b.append(
        p,
        h(
          'div',
          '',
          { className: 'row' },
          this.onEarth(
            'All satellites',
            () => w.on && !this.wrecks,
            (v) => {
              this.wrecks = false;
              w.set(v, false);
              if (v) this.fit(8);
            },
          ),
          this.onEarth(
            'Space debris',
            () => w.on && this.wrecks,
            (v) => {
              this.wrecks = v;
              w.set(v, true);
              if (v) this.fit(6);
            },
          ),
          load,
        ),
      );
      return { at: Date.now(), old: false };
    });
    this.block('The Sun today', ['NOAA and NASA', 'https://www.swpc.noaa.gov/'], async (b) => {
      const [v, k, f] = await Promise.all([L.wind(), L.kp(), L.flare()]);
      const img = h('img', '', {
        src: L.SUN_NOW,
        alt: 'The Sun a few minutes ago, in extreme ultraviolet light',
        loading: 'lazy',
      });
      img.onerror = () => img.remove();
      b.append(
        img,
        h(
          'dl',
          '',
          {},
          h('dt', 'Solar wind'),
          h('dd', `${num(v.data)} km/s`),
          h('dt', 'X-rays'),
          h('dd', `${f.data.now}, ${flareWord(f.data.now)}`),
          h('dt', 'Last flare'),
          h('dd', `${f.data.peak}, ${ago(f.data.when)}`),
          h('dt', 'Magnetic storm level'),
          h('dd', `${k.data.toFixed(1)} of 9`),
        ),
        h('p', aurorae(k.data)),
      );
      b.append(
        this.onEarth(
          'Show the northern lights now',
          () => g.showAurora,
          (x) => {
            g.showAurora = x;
            if (x)
              void L.aurora().then(
                (a) => {
                  g.lights(a.data.grid);
                  this.api.say(
                    `Where the lights are likely right now. The best chance anywhere is ${a.data.top}%.`,
                  );
                  this.lookUp();
                },
                () => this.api.say('NOAA did not answer. Try again in a while.'),
              );
          },
        ),
      );
      return { at: Math.min(v.at, k.at, f.at), old: v.old || k.old || f.old };
    });
    this.block('Earth today', ['USGS and NASA EONET', 'https://eonet.gsfc.nasa.gov/'], async (b) => {
      const [q, e] = await Promise.allSettled([L.quakes(), L.events()]);
      if (q.status === 'rejected' && e.status === 'rejected') throw q.reason;
      this.quakes = q.status === 'fulfilled' ? q.value.data : [];
      this.events = e.status === 'fulfilled' ? e.value.data : [];
      this.marks();
      const n = (k: string) => this.events.filter((m) => m.kind === k).length,
        list = h('ul'),
        big = [
          ...this.quakes.slice(0, 4),
          ...this.events.filter((m) => m.kind === 'storm').slice(0, 3),
          ...this.events.filter((m) => m.kind === 'volcano').slice(0, 3),
        ];
      const only = this.onEarth(
        'Show them on Earth',
        () => g.showMarks,
        (v) => {
          g.showMarks = v;
        },
      );
      for (const m of big)
        list.append(
          h(
            'li',
            '',
            {},
            h('button', m.kind === 'quake' ? `Earthquake ${m.name}` : m.name, {
              className: m.kind,
              onclick: () => {
                g.showMarks = true;
                only.setAttribute('aria-pressed', 'true');
                this.api.toEarth(() => {
                  s.face(m.lat, m.lon);
                  this.api.realTime();
                });
                this.api.say(
                  `${m.kind === 'quake' ? 'Earthquake, strength ' : ''}${m.name}. ${ago(m.when).replace(/^./, (c) => c.toUpperCase())}.`,
                );
              },
            }),
          ),
        );
      b.append(
        h(
          'p',
          `${this.quakes.length} earthquakes above strength 4.5 in the last day. ${n('storm')} large storms, ${n('volcano')} active volcanoes and ${n('fire')} fires that NASA is following.`,
        ),
        list,
        h('div', '', { className: 'row' }, only),
      );
      const at = [q, e].flatMap((x) => (x.status === 'fulfilled' ? [x.value.at] : []));
      return { at: Math.min(...at), old: false };
    });
    this.block(
      'Earth’s real clouds',
      ['NASA Worldview', 'https://worldview.earthdata.nasa.gov/'],
      async (b) => {
        const p = L.dayPicture(this.api.wide()),
          day = new Date(p.day).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
        b.append(
          h(
            'p',
            `Satellites photograph the whole Earth once a day. This puts the picture from ${day} on our globe. Dark gaps, such as the pole in winter, keep our own map.`,
          ),
          this.onEarth(
            'Put it on the globe',
            () => g.showDay,
            (v) => {
              g.showDay = v;
              if (v && !this.pic) {
                this.pic = true;
                this.api.say('Loading the picture from NASA. It can take a few seconds.');
                new THREE.TextureLoader().setCrossOrigin('anonymous').load(
                  p.url,
                  (t) => {
                    t.colorSpace = THREE.SRGBColorSpace;
                    t.wrapS = THREE.RepeatWrapping;
                    t.anisotropy = 8;
                    g.picture(t);
                    this.api.say(`Earth on ${day}, as the NOAA-20 satellite saw it.`);
                  },
                  undefined,
                  () => {
                    this.pic = false;
                    this.api.say('NASA did not answer. Try again in a while.');
                  },
                );
              }
            },
          ),
        );
        return { at: Date.now(), old: false };
      },
    );
    this.block('Asteroids passing today', ['NASA', 'https://cneos.jpl.nasa.gov/ca/'], async (b) => {
      const r = await L.rocks(),
        ul = h('ul');
      for (const o of r.data.slice(0, 5))
        ul.append(
          h(
            'li',
            '',
            {},
            h('b', o.name),
            ` ${num(o.near)} to ${num(o.far)} m wide, ${o.moons < 10 ? o.moons.toFixed(1) : num(o.moons)} times as far as the Moon, at ${num(o.kmh)} km/h`,
          ),
        );
      b.append(
        h(
          'p',
          r.data.length
            ? `${r.data.length} known asteroids come fairly close today. None of them will hit us.`
            : 'None known today.',
        ),
        ul,
      );
      return r;
    });
    this.block('Next rocket launch', ['The Space Devs', 'https://thespacedevs.com/'], async (b) => {
      const r = await L.launches(),
        o = r.data.find((x) => x.when > Date.now()) ?? r.data[0];
      if (!o) {
        b.append(h('p', 'Nothing on the list.'));
        return r;
      }
      this.launch = o;
      b.append(
        h('p', '', { id: 'liveT', className: 'big' }),
        h('p', `${o.name.replace(' | ', ', ')}. ${o.who}, from ${o.place}. ${o.status}.`),
        h('p', o.what, { className: 'soft' }),
        h('button', 'Show the launch site', {
          onclick: () => {
            this.marks();
            g.showMarks = true;
            this.api.toEarth(() => s.face(o.lat, o.lon));
          },
        }),
      );
      this.marks();
      setTimeout(() => this.tick(), 0);
      return r;
    });
    const lastly = h(
      'section',
      '',
      {},
      h('h3', 'Planets and moons'),
      h(
        'p',
        'These need no internet. Where each planet stands is worked out from its orbit, for this very moment.',
      ),
      h('button', 'Set the clock to now', {
        onclick: () => {
          this.api.realTime();
          this.api.say('The solar system as it is at this moment.');
        },
      }),
    );
    this.box.querySelector('#liveList')!.append(lastly);
  }
  /** Steps back far enough to see what is in orbit. */
  private fit(radii: number) {
    const s = this.api.solar;
    setTimeout(() => {
      if (s.focus.id === 'earth') {
        s.distTarget = s.focus.r * radii;
        s.daySide();
      }
    }, 300);
    for (const b of this.box.querySelectorAll('button'))
      if (
        (b.textContent === 'All satellites' && this.wrecks) ||
        (b.textContent === 'Space debris' && !this.wrecks)
      )
        b.setAttribute('aria-pressed', 'false');
  }
  private pic = false;
  private wrecks = false;
  private countText() {
    const w = this.api.solar.swarm;
    if (!w.size) w.use(null, null);
    const n = [0, 1, 2, 3, 4, 5].map((k) => w.count(k as 0)),
      sats = n[0] + n[1] + n[2] + n[3];
    return `${num(sats)} satellites${w.live ? ` in orbit today, ${num(n[0])} of them Starlink` : ' with stored orbits from June 2026'}. ${w.liveDebris ? `Debris from four break-ups is live; the rest of the ${num(n[4] + n[5])} pieces are placed where radar usually finds them.` : `${num(n[4] + n[5])} pieces of debris, placed at the heights where radar finds them.`}`;
  }
  private marks() {
    const g = this.api.solar.globe,
      l = this.launch;
    g.put([
      ...this.quakes,
      ...this.events,
      ...(l && Number.isFinite(l.lat)
        ? [{ kind: 'pad' as const, name: l.name, lat: l.lat, lon: l.lon, size: 6, when: l.when }]
        : []),
    ]);
  }
  private lookUp() {
    const s = this.api.solar;
    setTimeout(() => {
      if (s.focus.id === 'earth') s.face(62, -20);
    }, 1500);
  }
  private tick() {
    if (!this.open) return;
    const t = this.box.querySelector('#liveT');
    if (t && this.launch) {
      const d = Math.round((this.launch.when - Date.now()) / 1000),
        a = Math.abs(d);
      t.textContent = `${d < 0 ? 'Planned' : 'In'} ${a >= 86400 ? `${Math.floor(a / 86400)} days ` : ''}${String(Math.floor((a % 86400) / 3600)).padStart(2, '0')}:${String(Math.floor((a % 3600) / 60)).padStart(2, '0')}:${String(a % 60).padStart(2, '0')}${d < 0 ? ' ago' : ''}`;
    }
    const n = this.box.querySelector('#issNow');
    if (n && this.iss) {
      const p = L.above(this.iss, Date.now());
      n.textContent = place(p.lat, p.lon);
      this.box.querySelector('#issMore')!.textContent =
        `${num(p.h)} km high, ${roughly(p.lat, p.lon)}, at ${num(p.v)} km/h.${this.issOld ? ' CelesTrak did not answer, so this comes from an old orbit and the place is only a guess.' : ''}`;
    }
  }
}
