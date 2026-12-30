import { byHand } from './touch';
import type { Map3D, Skin } from '../stages/map3d';
import { MAPS } from '../stages/map3d';
import { landAt } from './earthpics';
import { PLACES3D, type MapWorld, type Place } from '../data/mapplaces';
import { CITIES } from '../data/cities';
import { closePops } from './shell';
import { DIVES, GUESTS, impact } from '../stages/mapfun';
import { find, page, sights, type Sight, taken } from './wiki';

type Api = {
  map: Map3D;
  say: (t: string) => void;
  seen: (id: string) => void;
  land: (world: string) => void;
  leave: () => void;
  cities: () => boolean;
  pins: () => { body: string; world: string; name: string; lat: number; lon: number }[];
};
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
const n0 = (v: number) => Math.round(v).toLocaleString('en'),
  DEG = 57.29578,
  clock = (v: number) =>
    `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`;
interface Tag {
  n: HTMLElement;
  lat: number;
  lon: number;
  rank: number;
  w: number;
  go?: () => void;
}

/** Buttons, names and tools of the 3D map. */
export class MapUi {
  private made = false;
  private tags: Tag[] = [];
  private names = true;
  private tagWorld = '';
  private tick = 0;
  private note = 0;
  private cut: { lat: number; lon: number }[] | null = null;
  private pins: ReturnType<Api['pins']> = [];
  private landing = '';
  private live = new Map<
    string,
    { n: HTMLElement; lat: number; lon: number; w: number; seen: number; s?: Sight; rank: number }
  >();
  private wiki = true;
  private over: () => void = () => {};
  private divedAt: [number, number] = [0, 0];
  private hideHit() {
    $('#hitCard').hidden = true;
  }
  private near: Sight[] = [];
  private askAt = '';
  private touring = -1;
  private tourAt = 0;
  private opened = '';
  constructor(private api: Api) {}
  open() {
    if (!this.made) {
      this.made = true;
      this.build();
    }
    this.pins = this.api.pins();
    this.calm();
    this.stopCut();
    this.world();
    this.tell('Scroll to come closer. The mountains stand up as you go down.');
  }
  private build() {
    const m = this.api.map;
    for (const w of Object.keys(MAPS) as MapWorld[]) {
      const b = h('button', MAPS[w].name, {
        onclick: () => {
          m.open(w, { lat: PLACES3D[w][0][1], lon: PLACES3D[w][0][2], dist: 2.4 });
          this.api.seen(`map:${w}`);
          this.stopCut();
          this.world();
        },
      });
      b.dataset.world = w;
      $('#mWorlds').append(b);
    }
    for (const b of document.querySelectorAll<HTMLElement>('[data-skin]'))
      b.onclick = () => {
        m.setSkin(b.dataset.skin as Skin);
        this.state();
      };
    const bind = (id: string, f: (v: number) => void) => {
      const i = $<HTMLInputElement>(id);
      i.oninput = () => {
        f(Number(i.value));
        this.state();
      };
    };
    bind('#mHour', (v) => {
      m.hour = v;
    });
    bind('#mEx', (v) => {
      m.tall = v;
    });
    bind('#mSea', (v) => {
      m.u.uSea.value = v;
      m.u.uSeaOn.value = v ? 1 : 0;
      if (v) {
        m.u.uFloor.value = 0;
        this.api.seen('done:sealevel');
      }
    });
    $('#mHouses').onclick = () => {
      m.city.on = !m.city.on;
      this.state();
    };
    $('#mWiki').onclick = () => {
      this.wiki = !this.wiki;
      this.state();
    };
    $('#mShut').onclick = () => this.shut();
    $('#mTour').onclick = () => this.tour(this.touring < 0);
    const zoom = (k: number) => {
        m.flight0();
        const g = m.aim;
        m.nudge(clamp2(g.dist * k));
      },
      clamp2 = (d: number) => Math.min(2.8, Math.max(m.nearAt(m.aim.lat, m.aim.lon), d));
    let said = 0;
    m.onNear = () => {
      if (m.world !== 'earth' || landAt(m.lat * DEG, m.lon * DEG) || performance.now() - said < 90000) return;
      said = performance.now();
      this.tell(
        'This is as near as the free photo stays clear here. Places lists where you can go much closer.',
        9,
      );
    };
    $('#mIn').onclick = () => {
      if (m.aim.dist <= m.nearAt(m.aim.lat, m.aim.lon) * 1.02) m.onNear();
      zoom(0.5);
    };
    $('#mOut').onclick = () => zoom(2);
    $('#mNorth').onclick = () => {
      m.flight0();
      m.aim.head = Math.round(m.head / (2 * Math.PI)) * 2 * Math.PI;
    };
    $('#m2d').onclick = () => {
      m.flight0();
      m.turnTo(m.tilt > 0.25 ? 0 : 1.05);
    };
    $('#mMe').onclick = () => {
      navigator.geolocation?.getCurrentPosition(
        (p) => {
          if (m.world !== 'earth') {
            m.open('earth');
            this.world();
          }
          m.fly(p.coords.latitude, p.coords.longitude, 1.2, 0, 58);
          this.tell('This is where you are. Your place is not sent to us or kept.');
          this.api.seen('done:myhome');
        },
        () => this.tell('Your browser did not share your place. Search for your town instead.'),
      );
    };
    const f = $<HTMLInputElement>('#mFind'),
      box = $('#mHits');
    let due = 0,
      stop: AbortController | null = null;
    const go = () => {
      stop?.abort();
      const q = f.value.trim();
      if (q.length < 2) {
        box.hidden = true;
        return;
      }
      stop = new AbortController();
      void find(q, stop.signal).then(
        (L) => {
          box.hidden = false;
          box.replaceChildren(
            ...(L.length
              ? L.map((r) =>
                  h(
                    'button',
                    '',
                    {
                      onclick: () => {
                        box.hidden = true;
                        f.value = r.name;
                        f.blur();
                        this.touring = -1;
                        m.fly(r.lat, r.lon, r.km, 0, r.km < 30 ? 60 : 20);
                        this.api.seen(`found:${r.name}`);
                        void page(r.name).then((p) => {
                          if (p && r.km < 1000) this.card(r.name, r.lat, r.lon, p.about);
                        });
                      },
                    },
                    h('b', r.name),
                    h('small', r.where),
                  ),
                )
              : [h('p', 'Nothing by that name.', { className: 'soft' })]),
          );
        },
        (e: Error) => {
          if (e.name !== 'AbortError') {
            box.hidden = false;
            box.replaceChildren(
              h('p', 'The search service does not answer. Try again in a moment.', { className: 'soft' }),
            );
          }
        },
      );
    };
    f.oninput = () => {
      clearTimeout(due);
      due = window.setTimeout(go, 380);
    };
    f.onkeydown = (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const b = box.querySelector('button');
        if (b && !box.hidden) b.click();
        else go();
      }
      if (e.key === 'Escape') {
        box.hidden = true;
        f.blur();
      }
    };
    // The dive
    const start = () => {
      if (m.touched) m.touched = false;
      this.touring = -1;
      this.shut();
      closePops();
      this.hideHit();
      $('#diveEnd').hidden = true;
      m.jump();
      $('#dName').textContent = `Dive from ${DIVES[m.world]!.name}`;
      $('#diveHud').hidden = false;
      document.body.dataset.dive = '1';
      this.api.seen(`dive:${m.world}`);
      (document.activeElement as HTMLElement | null)?.blur();
      document.querySelector<HTMLElement>('#view')?.focus();
    };
    const over = () => {
      m.endDive();
      $('#diveHud').hidden = true;
      $('#diveEnd').hidden = true;
      delete document.body.dataset.dive;
    };
    this.over = over;
    $('#mDive').onclick = start;
    $('#dAgain').onclick = () => {
      m.dive = null;
      m.jumpAt(this.divedAt);
      start();
    };
    $('#dStop').onclick = over;
    $('#dStay').onclick = over;
    const pull = $('#dPull');
    pull.onclick = () => m.dive?.pull();
    pull.onpointerdown = () => {
      if (m.dive?.w.engine) m.keys.add('Space');
    };
    pull.onpointerup = pull.onpointerleave = () => m.keys.delete('Space');
    m.onDive = () => {
      const v = m.dive!,
        soft = v.w.engine ? v.v < 4 : v.chute > 0.9,
        box = $('#diveEnd'),
        off = v.off;
      $('#diveHud').hidden = true;
      box.hidden = false;
      this.divedAt = [v.lat * DEG, v.lon * DEG];
      const rows: [string, string][] = [
        ['Top speed', `${n0(v.top * 3.6)} km/h${v.best > 1 ? `, Mach ${v.best.toFixed(2)}` : ''}`],
        ['Speed on the ground', `${(v.v * 3.6).toFixed(0)} km/h`],
        ['From the target', off < 1500 ? `${n0(off)} m` : `${(off / 1000).toFixed(1)} km`],
        ['The fall took', `${Math.floor(v.t / 60)} min ${Math.round(v.t % 60)} s`],
      ];
      box.querySelector('h2')!.textContent = !soft
        ? 'That was too fast'
        : off < 60
          ? 'Right on the target'
          : off < 400
            ? 'A good landing'
            : 'You are down';
      box.querySelector('.line')!.textContent = !soft
        ? 'Fire the engine earlier, and in short bursts. Three or four metres a second is a safe touch.'
        : v.best > 1
          ? 'You fell faster than sound, as Felix Baumgartner did in 2012.'
          : 'Lean with W, A, S and D to land closer to the ring.';
      box.querySelector('dl')!.replaceChildren(...rows.flatMap(([a, b]) => [h('dt', a), h('dd', b)]));
      if (soft) this.api.seen(`done:dived-${m.world}`);
      if (soft && off < 60) this.api.seen('done:bullseye');
    };
    // An asteroid, and things at true size
    const size = $<HTMLInputElement>('#mHitSize'),
      wide = () => 10 ** Number(size.value),
      word = (v: number) =>
        v < 995
          ? `${v < 100 ? Math.round(v) : Math.round(v / 10) * 10} m wide`
          : `${(v / 1000).toFixed(1)} km wide`,
      out = () => {
        $('#mHitOut').textContent = word(wide());
      };
    size.oninput = out;
    out();
    $('#mStrike').onclick = () => {
      const s = Math.round(wide()),
        q = impact(s, m.world === 'earth' ? 9.81 : 3, m.world === 'earth');
      this.shut();
      this.hideHit();
      m.strike(q);
      this.tell('Here it comes, at 19 km a second.', 3);
    };
    m.onHit = () => {
      const q = m.hit!.h,
        c = $('#hitCard'),
        km = (v: number) => (v < 1 ? `${n0(v * 1000)} m` : `${v < 10 ? v.toFixed(1) : n0(v)} km`),
        bomb = (q.mt * 1000) / 15,
        key: [string, string, string][] = [];
      if (q.crater) key.push(['#ff4020', 'Crater', `${km(q.crater)} wide`]);
      if (q.fire > q.crater / 2) key.push(['#b3402a', 'Everything burns', `up to ${km(q.fire)} away`]);
      if (q.heavy) key.push(['#ff8c40', 'Houses fall', `up to ${km(q.heavy)} away`]);
      if (q.glass) key.push(['#ffe68c', 'Windows break', `up to ${km(q.glass)} away`]);
      c.querySelector('h2')!.textContent = q.burst > 2 ? 'It explodes in the air' : 'It hits the ground';
      c.querySelector('.kind')!.textContent = `${word(q.size)}, at 19 km a second`;
      c.querySelector('.line')!.textContent =
        `${q.burst > 2 ? `It breaks up ${km(q.burst)} above the ground. ` : ''}The energy is that of ${q.mt < 0.05 ? `${n0(q.mt * 1e6)} tons` : q.mt < 1e6 ? `${q.mt < 10 ? q.mt.toFixed(1) : n0(q.mt)} million tons` : `${(q.mt / 1e6).toFixed(1)} million million tons`} of explosives${bomb > 2 ? `, or ${bomb < 1e6 ? n0(bomb) : `${(bomb / 1e6).toFixed(bomb < 1e7 ? 1 : 0)} million`} Hiroshima bombs` : ''}. One this size comes ${q.every}.`;
      $('#hKey').replaceChildren(
        ...key.map(([col, a, b]) => {
          const i = h('i');
          i.style.background = col;
          return h('p', '', {}, i, h('b', a), h('span', b));
        }),
      );
      c.querySelector('.soft')!.textContent =
        'A rough estimate with simple laws. No known asteroid is on its way to us in the next hundred years.';
      c.hidden = false;
      this.api.seen('done:impactmap');
    };
    $('#hShut').onclick = () => {
      this.hideHit();
      m.clearFun();
    };
    $('#mGuests').replaceChildren(
      ...GUESTS.map((g) =>
        h(
          'button',
          '',
          {
            onclick: () => {
              this.hideHit();
              this.shut();
              const same = m.guest?.g.id === g.id;
              m.clearFun();
              if (same) return;
              m.putGuest(g);
              this.tell(`${g.name}: ${g.km < 1 ? `${n0(g.km * 1000)} m` : `${g.km} km`} wide. ${g.note}`, 14);
              this.api.seen(`guest:${g.id}`);
            },
          },
          h('b', g.name),
          h('small', g.km < 1 ? `${n0(g.km * 1000)} m` : `${g.km} km`),
        ),
      ),
    );
    $('#mFloor').onclick = () => {
      const on = !m.u.uFloor.value;
      m.u.uFloor.value = on ? 1 : 0;
      if (on) {
        m.u.uSeaOn.value = 0;
        $<HTMLInputElement>('#mSea').value = '0';
      }
      this.state();
    };
    $('#mLines').onclick = () => {
      m.u.uLines.value = m.u.uLines.value ? 0 : 1;
      this.state();
    };
    $('#mTrees').onclick = () => {
      m.forest.on = !m.forest.on;
      this.state();
    };
    $('#mLabels').onclick = () => {
      this.names = !this.names;
      this.state();
    };
    $('#mGlide').onclick = () => {
      m.glide = !m.glide;
      m.orbit = false;
      if (m.glide) {
        if (m.km > 90) m.fly(m.lat * DEG, m.lon * DEG, m.world === 'earth' ? 14 : 60, m.head * DEG, 74, 3);
        else m.fly(m.lat * DEG, m.lon * DEG, Math.max(4, m.km), m.head * DEG, 74, 1.6);
        m.glide = true;
        this.tell('You are flying. A and D steer, W and S change height, Shift is faster.');
        this.api.seen('done:flyover');
      }
      this.state();
    };
    $('#mOrbit').onclick = () => {
      m.orbit = !m.orbit;
      m.glide = false;
      if (m.orbit && m.tilt < 0.6) {
        const km = Math.min(m.km, 60);
        m.fly(m.lat * DEG, m.lon * DEG, km, m.head * DEG, 62, 2);
        m.orbit = true;
      }
      this.state();
    };
    $('#mCut').onclick = () => {
      if (this.cut) {
        this.stopCut();
        return;
      }
      this.cut = [];
      this.tell('Press two places. You will see the ground between them from the side.');
      this.state();
    };
    $('#mpClose').onclick = () => this.stopCut();
    $('#mLeave').onclick = () => this.api.leave();
    $('#mLand').onclick = () => {
      if (this.landing) this.api.land(this.landing);
    };
  }
  private world() {
    this.over();
    this.hideHit();
    for (const [id, on] of [
      ['#mDive', !!DIVES[this.api.map.world]],
      ['[data-skin=relief]', !!MAPS[this.api.map.world].demTop],
      ['#mCut', !!MAPS[this.api.map.world].demTop],
    ] as const)
      ($(id) as HTMLElement).hidden = !on;
    const m = this.api.map,
      w = m.world;
    const list = (P: Place[]) =>
        P.map((p) =>
          h(
            'button',
            '',
            {
              onclick: () => {
                this.touring = -1;
                this.visit(p);
              },
            },
            h('b', p[0]),
          ),
        ),
      all = w === 'earth' ? PLACES3D.earth.filter((p) => p[3] <= 3.2) : [],
      sharp = w === 'earth' ? PLACES3D.earth.filter((p) => landAt(p[1], p[2])) : [],
      towns = [...sharp, ...all.filter((p) => !sharp.includes(p))];
    $('#mPlaces').replaceChildren(
      ...(towns.length
        ? [
            h('p', 'Sharpest from close up', { className: 'cap' }),
            ...list(sharp),
            h('p', 'More cities and buildings, from higher up', { className: 'cap' }),
            ...list(towns.slice(sharp.length)),
            h('p', 'Mountains, coasts and craters', { className: 'cap' }),
          ]
        : []),
      ...list(PLACES3D[w].filter((p) => !towns.includes(p))),
    );
    this.shut();
    this.near = [];
    for (const t of this.live.values()) t.n.remove();
    this.live.clear();
    for (const id of ['#mSearch', '#mTrees', '#mHouses', '#mWiki', '#mMe']) $(id).hidden = w !== 'earth';
    for (const t of this.tags) t.n.remove();
    this.tags = [];
    this.tagWorld = w;
    const add = (name: string, lat: number, lon: number, rank: number, c: string) => {
      const n = h('span', name, { className: c });
      $('#mNames').append(n);
      this.tags.push({ n, lat, lon, rank, w: name.length * 4 + 14 });
    };
    for (const p of PLACES3D[w]) add(p[0], p[1], p[2], w === 'earth' && p[3] <= 3.2 ? 2.5 : 1.5, 'peak');
    if (w === 'earth') for (const c of CITIES) add(c.name, c.lat, c.lon, c.rank, c.rank ? 'city' : 'land');
    this.owners();
    $<HTMLInputElement>('#mSea').value = '0';
    $('#mSeaBox').hidden = $('#mFloor').hidden = w !== 'earth';
    ($('[data-skin=today]') as HTMLElement).hidden = w !== 'earth';
    m.hour = Number($<HTMLInputElement>('#mHour').value);
    this.state();
  }
  private owned = '';
  /** Who made what is on the screen. It changes with the country. */
  private owners() {
    const c = this.api.map.credit,
      k = c.join('|');
    if (k === this.owned) return;
    this.owned = k;
    const bits = (l: string[]) =>
      l.flatMap((t, i) =>
        i % 2 ? [] : [l[i + 1] ? h('a', t, { href: l[i + 1], target: '_blank', rel: 'noreferrer' }) : t],
      );
    $('#mCredit').replaceChildren(
      'Map data: ',
      ...bits(c.slice(0, 2)),
      ...(c.length > 2 ? ['. Pictures: ', ...bits(c.slice(2))] : []),
    );
  }
  private visit(p: Place) {
    this.api.map.fly(p[1], p[2], p[3], p[4], p[5]);
    this.shut();
    this.tell(`${p[0]}. ${p[6]}`, 14);
    this.api.seen(`spot3d:${p[0]}`);
  }
  /** Flies from one famous place to the next and circles each for a while. */
  private tour(on: boolean) {
    const m = this.api.map;
    this.touring = on ? 0 : -1;
    m.orbit = false;
    if (on) {
      this.order = PLACES3D[m.world].map((_, i) => i).sort(() => Math.random() - 0.5);
      this.tourAt = 0;
      this.api.seen('done:maptour');
    } else this.tell('The tour has ended here.');
    this.state();
  }
  private order: number[] = [];
  private shut() {
    $('#mCard').hidden = true;
    this.opened = '';
  }
  /** The page about a place, beside the map. */
  private card(title: string, lat: number, lon: number, about = '', pic = '') {
    const c = $('#mCard'),
      m = this.api.map,
      img = $<HTMLImageElement>('#mPic');
    this.opened = title;
    c.hidden = false;
    c.querySelector('h2')!.textContent = title;
    c.querySelector('.kind')!.textContent = about;
    c.querySelector('.line')!.textContent = '';
    img.hidden = true;
    $('#mSrc').replaceChildren();
    void pic;
    c.querySelector('.doings')!.replaceChildren(
      h('button', 'Circle it', {
        onclick: () => {
          m.fly(lat, lon, Math.min(m.km, 0.8), m.head * DEG + 30, 64, 2.4);
          m.orbit = true;
          this.state();
        },
      }),
      h('button', 'Look from above', { onclick: () => m.fly(lat, lon, 0.7, 0, 0, 2) }),
    );
    this.api.seen(`landmark:${title}`);
    void page(title).then((p) => {
      if (this.opened !== title || !p) return;
      c.querySelector('.kind')!.textContent = p.about || about;
      c.querySelector('.line')!.textContent = p.text;
      const src = $('#mSrc'),
        out = { target: '_blank', rel: 'noreferrer' };
      src.replaceChildren(
        'Text: ',
        h('a', 'Wikipedia', { href: p.url, ...out }),
        ', ',
        h('a', 'CC BY-SA 4.0', { href: 'https://creativecommons.org/licenses/by-sa/4.0/', ...out }),
        ', shortened.',
      );
      if (p.pic)
        void taken(p.pic).then((q) => {
          if (this.opened !== title || !q) return;
          img.src = p.pic;
          img.hidden = false;
          const l = /^https?:/.test(q.link) ? h('a', q.licence, { href: q.link, ...out }) : q.licence;
          src.append(
            ' Photo: ',
            h('a', q.by, { href: q.file, ...out }),
            ', ',
            l,
            ', by way of Wikimedia Commons.',
          );
        });
    });
  }
  calm() {
    const m = this.api.map;
    m.glide = m.orbit = false;
    this.state();
  }
  private state() {
    const m = this.api.map,
      on = (id: string, v: boolean) => $(id).setAttribute('aria-pressed', String(v));
    $('#mWorld').textContent = MAPS[m.world].name;
    for (const b of document.querySelectorAll<HTMLElement>('[data-skin]'))
      b.setAttribute('aria-pressed', String(b.dataset.skin === m.skin));
    for (const b of document.querySelectorAll<HTMLElement>('[data-world]'))
      b.setAttribute('aria-pressed', String(b.dataset.world === m.world));
    on('#mFloor', !!m.u.uFloor.value);
    on('#mLines', !!m.u.uLines.value);
    on('#mLabels', this.names);
    on('#mHouses', m.city.on);
    on('#mTrees', m.forest.on);
    on('#mWiki', this.wiki);
    on('#mTour', this.touring >= 0);
    on('#mGlide', m.glide);
    on('#mOrbit', m.orbit);
    on('#mCut', !!this.cut);
    $('#mHourOut').textContent = clock(m.hour);
    const ex = m.tall;
    $('#mExOut').textContent = ex === 1 ? 'true shape' : `${ex} times too high`;
    const s = m.u.uSea.value;
    $('#mSeaOut').textContent = !m.u.uSeaOn.value ? 'as today' : s > 0 ? `${s} m higher` : `${-s} m lower`;
    $('#mSeaNote').textContent =
      m.u.uSeaOn.value && s > 0
        ? 'Every place lower than this turns to water, also behind dikes. The height data can be a few metres wrong, most of all in cities and forests.'
        : 'Minus 120 m was the last ice age. If all ice melted, the sea would rise by about 65 m.';
  }
  private tell(t: string, secs = 8) {
    const n = $('#mNote');
    n.textContent = byHand(t);
    n.classList.remove('on');
    void n.offsetWidth;
    n.classList.add('on');
    clearTimeout(this.note);
    this.note = window.setTimeout(() => n.classList.remove('on'), secs * 1000);
  }
  private stopCut() {
    this.cut = null;
    $('#mProfile').hidden = true;
    this.dots.forEach((d) => d.remove());
    this.dots = [];
    if (this.made) this.state();
  }
  private dots: HTMLElement[] = [];
  tap(x: number, y: number) {
    closePops();
    const m = this.api.map,
      p = m.under(x, y);
    $('#mHits').hidden = true;
    if (!p) return;
    if (!this.cut) {
      let best: { s?: Sight } | null = null,
        bd = 34;
      for (const t of this.live.values()) {
        if (!t.s || t.n.style.opacity !== '1') continue;
        const q = m.spot(t.lat, t.lon, 20),
          d = Math.hypot(q.x + 40 - x, (q.y - y) * 2.2);
        const e = Math.min(d * 0.6, Math.hypot(q.x - x, q.y - y));
        if (e < bd) {
          bd = e;
          best = t;
        }
      }
      if (best?.s) {
        const s = best.s;
        this.card(s.title, s.lat, s.lon, s.about, s.pic);
        return;
      }
    }
    if (this.cut) {
      if (this.cut.length > 1) {
        this.cut = [];
        this.dots.forEach((d) => d.remove());
        this.dots = [];
      }
      this.cut.push(p);
      const d = h('i', '', { className: 'dot' });
      $('#mNames').append(d);
      this.dots.push(d);
      if (this.cut.length === 2) void this.draw();
      return;
    }
    this.tell(
      `${n0(m.heightAt(p.lat, p.lon))} m ${m.world === 'earth' ? 'above the sea' : 'from the average level'}, at ${Math.abs(p.lat * DEG).toFixed(2)}° ${p.lat < 0 ? 'S' : 'N'}, ${Math.abs(p.lon * DEG).toFixed(2)}° ${p.lon < 0 ? 'W' : 'E'}`,
      5,
    );
  }
  private async draw() {
    const [a, b] = this.cut!,
      box = $('#mProfile'),
      c = box.querySelector('canvas')!,
      g = c.getContext('2d')!,
      note = box.querySelector('p')!;
    box.hidden = false;
    note.textContent = 'Measuring…';
    g.clearRect(0, 0, 640, 180);
    const r = await this.api.map.profile(a, b);
    if (!this.cut) return;
    const lo = Math.min(...r.h),
      hi = Math.max(...r.h),
      pad = Math.max(20, (hi - lo) * 0.1),
      X = (i: number) => 8 + (i / (r.h.length - 1)) * 624,
      Y = (v: number) => 168 - ((v - lo + pad) / (hi - lo + pad * 2)) * 150;
    const f = g.createLinearGradient(0, 10, 0, 175);
    f.addColorStop(0, 'rgba(240,160,104,.85)');
    f.addColorStop(1, 'rgba(240,160,104,.12)');
    g.beginPath();
    g.moveTo(8, 178);
    r.h.forEach((v, i) => g.lineTo(X(i), Y(v)));
    g.lineTo(632, 178);
    g.closePath();
    g.fillStyle = f;
    g.fill();
    g.beginPath();
    r.h.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v))));
    g.strokeStyle = '#ffd9b0';
    g.lineWidth = 2;
    g.stroke();
    if (lo < 0 && hi > 0 && this.api.map.world === 'earth') {
      g.strokeStyle = 'rgba(120,190,255,.8)';
      g.setLineDash([5, 5]);
      g.beginPath();
      g.moveTo(8, Y(0));
      g.lineTo(632, Y(0));
      g.stroke();
      g.setLineDash([]);
    }
    let up = 0;
    for (let i = 1; i < r.h.length; i++) up += Math.max(0, r.h[i] - r.h[i - 1]);
    note.textContent = `${r.km < 20 ? r.km.toFixed(1) : n0(r.km)} km long. Lowest ${n0(lo)} m, highest ${n0(hi)} m, ${n0(up)} m of climbing. The heights are stretched in this drawing.`;
    this.api.seen('done:heightline');
  }
  private drive() {
    const m = this.api.map;
    if (performance.now() < this.tourAt) return;
    const L = PLACES3D[m.world];
    if (!L[0]) return;
    this.visit(L[this.order[this.touring % L.length]]);
    this.touring++;
    this.tourAt = performance.now() + 17000;
    clearTimeout(this.spin);
    this.spin = window.setTimeout(() => {
      if (this.touring >= 0) m.orbit = true;
    }, 7400);
  }
  private spin = 0;
  private goal: HTMLElement | null = null;
  /** The target of the dive, as a ring on the ground. */
  private ring() {
    const m = this.api.map,
      v = m.dive;
    if (!this.goal) {
      this.goal = h('i', '', { className: 'target' });
      $('#mNames').append(this.goal);
    }
    const s = v ? m.spot(v.lat * DEG, v.lon * DEG) : null;
    this.goal.style.opacity = s?.on && !v!.landed ? '1' : '0';
    if (s) {
      this.goal.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
      const w = Math.min(150, Math.max(16, (0.05 / Math.max(s.far, 0.01)) * innerHeight));
      this.goal.style.width = this.goal.style.height = `${w}px`;
      this.goal.style.margin = `${-w / 2}px`;
    }
  }
  private diveHud() {
    const m = this.api.map,
      v = m.dive!;
    if (v.landed) return;
    const agl = m.altitude * 1000,
      w = v.w;
    $('#dH').textContent = agl > 9950 ? `${(agl / 1000).toFixed(1)} km` : `${n0(Math.max(0, agl))} m`;
    $('#dV').textContent =
      `${n0(Math.abs(v.v) * 3.6)} km/h${v.mach > 0.8 ? `, Mach ${v.mach.toFixed(2)}` : ''}`;
    $('#dXt').textContent = m.world === 'earth' ? 'Air' : 'From the target';
    $('#dX').textContent =
      m.world === 'earth'
        ? `${Math.round(v.temp)} °C`
        : v.off < 2000
          ? `${n0(v.off)} m`
          : `${(v.off / 1000).toFixed(1)} km`;
    $('#dT').textContent =
      `${Math.floor(v.t / 60)}:${String(Math.floor(v.t % 60)).padStart(2, '0')}${v.warp > 1.4 ? `, ${v.warp.toFixed(0)}× speed` : ''}`;
    $('#dFuel').hidden = !w.engine;
    ($('#dFuel i') as HTMLElement).style.width = `${v.fuel * 100}%`;
    const b = $<HTMLButtonElement>('#dPull');
    b.textContent = w.engine ? 'Hold to fire the engine' : v.open ? 'Parachute open' : 'Open the parachute';
    b.disabled = !w.engine && (v.open || v.h > 12000);
    $('#dSay').textContent = w.engine
      ? v.fuel <= 0
        ? 'No fuel left.'
        : agl > 6000
          ? 'There is hardly any air here, so only the engine can slow you down. Hold Space to fire it. Fuel is short, so wait.'
          : v.v > Math.sqrt(2 * w.g * 2.2 * Math.max(agl, 1)) * 0.92
            ? 'Brake now! Hold Space.'
            : agl < 300 && v.v < 12
              ? 'Gently now.'
              : 'Steer to the ring with W, A, S and D.'
      : v.open
        ? 'Steer to the ring with W, A, S and D.'
        : v.mach > 1
          ? 'Faster than sound. You hear nothing: the air is too thin.'
          : v.h > 30000
            ? 'The sky is black up here. Lean with W, A, S and D once the air gets thicker.'
            : agl < 3000
              ? 'Open the parachute, or it opens by itself at 1,500 m.'
              : 'The air gets thicker and slows you down. Steer to the ring with W, A, S and D.';
  }
  /** Names of streets' ends, quarters, peaks and landmarks around the place we look at. */
  private towns(fresh: boolean, used: [number, number, number][]) {
    const m = this.api.map,
      la = m.lat * DEG,
      lo = Math.atan2(Math.sin(m.lon), Math.cos(m.lon)) * DEG,
      on = m.world === 'earth' && this.names && m.km < 14;
    if (this.tick % 30 === 0) {
      const now = this.tick;
      if (on) {
        if (this.wiki && m.km < 9 && m.calmNow) {
          const k = `${Math.round(la / 0.04)}|${Math.round(lo / 0.05)}`;
          if (k !== this.askAt) {
            this.askAt = k;
            void sights(la, lo).then((L) => {
              if (this.askAt === k) this.near = L;
            });
          }
        }
        const add = (
          k: string,
          name: string,
          lat: number,
          lon: number,
          rank: number,
          c: string,
          s?: Sight,
        ) => {
          let t = this.live.get(k);
          if (!t) {
            const n = h(s ? 'button' : 'span', name, { className: c });
            if (s) (n as HTMLButtonElement).onclick = () => this.card(s.title, s.lat, s.lon, s.about, s.pic);
            n.style.opacity = '0';
            $('#mNames').append(n);
            t = { n, lat, lon, w: name.length * 3.6 + 12, seen: now, s, rank };
            this.live.set(k, t);
          }
          t.seen = now;
        };
        const close = (lat: number, lon: number) =>
          Math.hypot(lat - la, (lon - lo) * Math.cos(m.lat)) * 111 < m.km * 2.4 + 0.6;
        const have = new Set<string>();
        if (this.wiki)
          for (const [i, s] of this.near.slice(0, 24).entries())
            if (close(s.lat, s.lon)) {
              add(`w${s.title}`, s.title, s.lat, s.lon, i < 8 ? 3 : 14, 'sight', s);
              have.add(s.title);
            }
        for (const l of m.city.labels)
          if (l.rank < 30 && close(l.lat, l.lon) && !have.has(l.name))
            add(
              `o${l.name}${l.lat.toFixed(2)}`,
              l.name,
              l.lat,
              l.lon,
              l.kind === 'suburb' || l.kind === 'town' || l.kind === 'city' ? 6 : 9 + l.rank,
              l.kind === 'peak' ? 'peak' : l.kind === 'poi' ? 'small' : 'town',
            );
      }
      for (const [k, t] of this.live)
        if (t.seen !== now) {
          t.n.remove();
          this.live.delete(k);
        }
      this.sorted = [...this.live.values()].sort((a, b) => a.rank - b.rank);
    }
    for (const t of this.sorted) {
      const s = m.spot(t.lat, t.lon, t.s ? 24 : 8);
      let show = on && s.on;
      if (
        show &&
        (fresh || t.n.style.opacity === '1') &&
        used.some(([x, y, q]) => Math.abs(x - s.x) < q + t.w && Math.abs(y - s.y) < 18)
      )
        show = false;
      if (show) used.push([s.x, s.y, t.w]);
      t.n.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
      if (fresh || !s.on) {
        t.n.style.opacity = show ? '1' : '0';
        t.n.style.pointerEvents = show && t.s ? 'auto' : 'none';
      }
    }
  }
  private sorted: { n: HTMLElement; lat: number; lon: number; w: number; s?: Sight; rank: number }[] = [];
  frame() {
    const m = this.api.map,
      fresh = this.tick++ % 8 === 0;
    if (m.world !== this.tagWorld && this.made) this.world();
    const used: [number, number, number][] = [],
      far = m.km,
      R = MAPS[m.world].km,
      max = far > R * 0.9 ? 0 : far > R * 0.35 ? 1 : far > R * 0.1 ? 2 : 3;
    for (const t of this.tags) {
      const ok =
        this.names &&
        (t.rank === 1.5
          ? true
          : t.rank === 2.5
            ? far < 900 && far > 3
            : t.rank === 0
              ? far > R * 0.1
              : t.rank <= max && far > 2);
      if (!ok) {
        t.n.style.opacity = '0';
        continue;
      }
      const s = m.spot(t.lat, t.lon, t.rank === 1.5 ? 60 : 20);
      let show = s.on && (t.rank === 1.5 || s.far < far * 7 + 40);
      if (show && used.some(([x, y, q]) => Math.abs(x - s.x) < q + t.w && Math.abs(y - s.y) < 17))
        show = false;
      if (show) used.push([s.x, s.y, t.w]);
      t.n.style.translate = `${s.x.toFixed(1)}px ${s.y.toFixed(1)}px`;
      if (fresh || !s.on) t.n.style.opacity = show ? '1' : '0';
    }
    if (m.dive) this.diveHud();
    this.ring();
    this.towns(fresh, used);
    if (this.touring >= 0) {
      if (m.touched) this.tour(false);
      else this.drive();
    }
    m.touched = false;
    $('#m2d').textContent = m.tilt > 0.25 ? '2D' : '3D';
    $('#mNorth i').style.rotate = `${(-m.head * DEG).toFixed(1)}deg`;
    this.cut?.forEach((p, i) => {
      const s = m.spot(p.lat * DEG, p.lon * DEG);
      if (this.dots[i]) {
        this.dots[i].style.translate = `${s.x}px ${s.y}px`;
        this.dots[i].style.opacity = s.on ? '1' : '0';
      }
    });
    if (!fresh) return;
    this.owners();
    const la = m.lat * DEG,
      lo = Math.atan2(Math.sin(m.lon), Math.cos(m.lon)) * DEG,
      gr = m.heightAt(m.lat, lo / DEG),
      alt = m.altitude;
    $('#mName').textContent = MAPS[m.world].name;
    $('#mWhere').textContent =
      `${Math.abs(la).toFixed(2)}° ${la < 0 ? 'S' : 'N'}, ${Math.abs(lo).toFixed(2)}° ${lo < 0 ? 'W' : 'E'}. Ground ${n0(gr)} m. You are ${alt < 20 ? `${n0(alt * 1000)} m` : `${n0(alt)} km`} up.`;
    $('#mBusy').hidden = m.busy < 2;
    if (m.dead)
      $('#mWhere').textContent =
        'The map services do not answer. Check your internet connection. This is our own simple map.';
    const near =
      m.km < 400
        ? this.pins.find(
            (p) =>
              p.body === m.world && Math.hypot(p.lat - la, (p.lon - lo) * Math.cos(m.lat)) * (R / DEG) < 60,
          )
        : undefined;
    if ((near?.world ?? '') !== this.landing) {
      this.landing = near?.world ?? '';
      const b = $('#mLand');
      b.hidden = !near;
      if (near) b.textContent = `Walk at ${near.name}`;
    }
  }
}
