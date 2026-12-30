import { byHand } from './touch';
import type { SkyView, Target, Kind } from '../stages/skyview';
import { SHOWERS } from '../stages/skyview';
import { Observer, daily, magnitude, moonPhase } from './ephem';
import { RAD } from './astro';
import { CITIES } from '../data/cities';
import { DEEP } from '../data/deepsky';
import { PLANETS } from '../data/bodies';
import { closePops } from './shell';
import { EYEPIECES, SCOPES, teleOf } from './telescope';

type Api = {
  sky: SkyView;
  seen: (id: string) => void;
  leave: () => void;
  body: (id: string) => void;
  deep: (id: string) => void;
  star: (name: string) => (() => void) | null;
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
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
  way = (az: number) => COMPASS[Math.round(az / 45) % 8],
  NAME: Record<string, string> = Object.fromEntries([
    ...PLANETS.map((p) => [p.id, p.name]),
    ['moon', 'Moon'],
    ['sun', 'Sun'],
    ['io', 'Io'],
    ['europa', 'Europa'],
    ['ganymede', 'Ganymede'],
    ['callisto', 'Callisto'],
    ['titan', 'Titan'],
  ]);
const SEEN = ['mercury', 'venus', 'mars', 'jupiter', 'saturn'];
interface Moment {
  name: string;
  at: string;
  place: string;
  lat: number;
  lon: number;
  t: Target;
  fov: number;
  note: string;
  rate?: number;
}
/** Sights worth travelling to, in time and place. */
export const MOMENTS: Moment[] = [
  {
    name: 'Total eclipse over Luxor, 2027',
    at: '2027-08-02T09:56:00Z',
    place: 'Luxor, Egypt',
    lat: 25.69,
    lon: 32.64,
    t: { kind: 'sun', id: 'sun', name: 'Sun' },
    fov: 4,
    rate: 60,
    note: 'The longest total eclipse on land until 2114: 6 minutes and 20 seconds of night at noon.',
  },
  {
    name: 'Eclipse over Sydney, 2028',
    at: '2028-07-22T03:52:00Z',
    place: 'Sydney',
    lat: -33.87,
    lon: 151.21,
    t: { kind: 'sun', id: 'sun', name: 'Sun' },
    fov: 4,
    rate: 60,
    note: 'The shadow of the Moon crosses the whole of Australia and leaves over Sydney harbour.',
  },
  {
    name: 'Blood Moon on New Year’s Eve, 2028',
    at: '2028-12-31T15:20:00Z',
    place: 'Dhaka',
    lat: 23.81,
    lon: 90.41,
    t: { kind: 'moon', id: 'moon', name: 'Moon' },
    fov: 1.6,
    rate: 600,
    note: 'The Moon goes through the shadow of the Earth. The red light on it is that of all sunrises and sunsets at once.',
  },
  {
    name: 'Blood Moon over Dhaka, 2025',
    at: '2025-09-07T16:20:00Z',
    place: 'Dhaka',
    lat: 23.81,
    lon: 90.41,
    t: { kind: 'moon', id: 'moon', name: 'Moon' },
    fov: 1.6,
    rate: 600,
    note: 'It was seen all over Asia, and stayed red for 82 minutes.',
  },
  {
    name: 'Jupiter meets Saturn, 2020',
    at: '2020-12-21T12:15:00Z',
    place: 'Dhaka',
    lat: 23.81,
    lon: 90.41,
    t: { kind: 'planet', id: 'jupiter', name: 'Jupiter' },
    fov: 0.5,
    note: 'They stood a tenth of a degree apart, so both fitted in one telescope view. It had not been so close at night since 1226.',
  },
  {
    name: 'Venus crosses the Sun, 2012',
    at: '2012-06-05T22:40:00Z',
    place: 'Sydney',
    lat: -33.87,
    lon: 151.21,
    t: { kind: 'sun', id: 'sun', name: 'Sun' },
    fov: 0.9,
    rate: 600,
    note: 'The black dot is a world as large as ours. It happens again in 2117.',
  },
  {
    name: 'The night of the first Moon landing',
    at: '1969-07-21T02:56:00Z',
    place: 'Houston',
    lat: 29.76,
    lon: -95.37,
    t: { kind: 'moon', id: 'moon', name: 'Moon' },
    fov: 2.4,
    note: 'The Moon as it stood over Houston when Neil Armstrong stepped onto it.',
  },
  {
    name: 'Perseids in the Sahara',
    at: '2027-08-13T01:30:00Z',
    place: 'Sahara, Algeria',
    lat: 24.5,
    lon: 6,
    t: { kind: 'shower', id: 'Perseids', name: 'Perseids' },
    fov: 85,
    note: 'Crumbs of comet Swift–Tuttle burn up at 59 km a second. A dark place shows ten times more than a city.',
  },
  {
    name: 'Midnight Sun in Tromsø',
    at: '2027-06-21T20:30:00Z',
    place: 'Tromsø, Norway',
    lat: 69.65,
    lon: 18.96,
    t: { kind: 'sun', id: 'sun', name: 'Sun' },
    fov: 60,
    rate: 3600,
    note: 'North of the Arctic Circle the summer Sun goes round the sky and does not set.',
  },
  {
    name: 'The heart of the Milky Way, from Chile',
    at: '2027-06-05T04:10:00Z',
    place: 'Atacama, Chile',
    lat: -24.63,
    lon: -70.4,
    t: { kind: 'con', id: 'Sagittarius', name: 'Sagittarius' },
    fov: 90,
    note: 'The middle of our galaxy passes straight overhead. That is why the largest telescopes stand here.',
  },
];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Names, cards and buttons of the night sky. */
export class SkyUi {
  private made = false;
  private place = 'Dhaka';
  private pins = new Map<string, HTMLElement>();
  private names = true;
  private tick = 0;
  private note = 0;
  private sel: Target | null = null;
  constructor(private api: Api) {}
  /** Clock time at the place: the visitor's own clock when they are there, otherwise the time by the Sun. */
  private zone() {
    const o = this.api.sky.obs,
      own = -new Date(this.api.sky.ms).getTimezoneOffset() / 60,
      by = o.lon / RAD / 15;
    return Math.abs(own - by) < 0.55 ? { h: own, own: true } : { h: Math.round(by), own: false };
  }
  private clock(ms: number) {
    const d = new Date(ms + this.zone().h * 36e5);
    return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }
  private date(ms: number) {
    const d = new Date(ms + this.zone().h * 36e5);
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  }
  open(m?: Moment) {
    if (!this.made) {
      this.made = true;
      this.build();
      this.home();
    }
    void this.api.sky.start().then(() => this.tonight());
    closePops();
    if (m) this.jump(m);
    else {
      this.tonightTime();
      this.tell('Drag to look around, scroll to zoom in. Press any light to learn what it is.');
    }
    this.state();
  }
  /** Telescope mode: your place, this very moment, and real optics. */
  telescope(on = true, live = true) {
    const s = this.api.sky,
      T = s.tele;
    if (on === T.on && !live) return;
    T.start(on);
    if (on) {
      this.api.seen('done:teleon');
      if (live) this.now();
      if (s.city < 0.05) s.city = 0.1;
      s.lines = false;
      const b = T.best()[0];
      if (b) this.select(b.t);
      this.tell(
        s.day > 0.7
          ? 'It is day where you are, so only the Moon and bright planets show. Move the clock on, or wait for the evening.'
          : 'This is your sky, right now. Press "Best now" to find something, or drag to look around.',
        12,
      );
    } else {
      s.look(null, 72);
      s.lines = true;
      this.sel = null;
      $('#kCard').hidden = true;
    }
    this.state();
  }
  /** Turns the telescope to a planet, on the next night when it stands high enough here. */
  planet(id: string) {
    const s = this.api.sky,
      T = s.tele;
    T.scope = SCOPES.find((q) => q.id === 'big') ?? T.scope;
    T.eyepiece = 5;
    if (!T.on) this.telescope(true, false);
    if (s.city < 0.05) s.city = 0.1;
    const from = Date.now();
    let ms = from,
      ok = false;
    for (const low of [28, 16, 9]) {
      for (let h = 0; h < 24 * 420 && !ok; h++) {
        ms = from + h * 36e5;
        const o = s.obs.at(ms);
        if (
          o.where(o.see('sun').dir).alt < (id === 'mercury' || id === 'venus' ? -4 : -9) &&
          o.where(o.see(id).dir).alt > low
        )
          ok = true;
      }
      if (ok) break;
    }
    if (!ok) ms = from;
    s.ms = ms;
    s.rate = 1;
    s.obs.at(ms);
    this.tonight();
    this.select({ kind: 'planet', id, name: NAME[id] });
    this.tell(
      `${NAME[id]} from ${this.place}, on ${this.date(ms)} at ${this.clock(ms)}. ${{ jupiter: 'Look for its bands and up to four moons.', saturn: 'The rings are real, and tilted as they are that night.', venus: 'It has phases, like the Moon.', mars: 'Small and red. It is largest about every two years.', mercury: 'Always low, close to the Sun.', uranus: 'A tiny green disc. Nobody knew it was a planet until 1781.', neptune: 'The faintest one, a blue dot. It takes a telescope to see it at all.' }[id] ?? ''} Press another planet below.`,
      14,
    );
    this.planets();
    this.state();
  }
  /** A row of planets to choose from. */
  private planets() {
    let n = document.querySelector<HTMLElement>('#kPlanets');
    if (!n) {
      n = h(
        'div',
        '',
        { id: 'kPlanets', className: 'strip' },
        ...['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'].map((id) => {
          const b = h('button', NAME[id], { onclick: () => this.planet(id) });
          b.dataset.p = id;
          return b;
        }),
      );
      document.querySelector('#kDock')!.before(n);
    }
    for (const b of n.querySelectorAll<HTMLElement>('button'))
      b.setAttribute('aria-current', String(this.sel?.id === b.dataset.p));
  }
  private now() {
    const s = this.api.sky;
    s.ms = Date.now();
    s.rate = 1;
    s.obs.at(s.ms);
    navigator.geolocation?.getCurrentPosition(
      (p) => {
        if (!s.tele.on) return;
        this.go('your place', p.coords.latitude, p.coords.longitude, false);
        this.tell('Your own place and time. What you see here is above you now.');
        this.scopes();
      },
      () =>
        this.tell(
          `Your browser did not share your place, so this is ${this.place}. You can choose another city under Place.`,
        ),
      { timeout: 12000 },
    );
    this.tonight();
    this.state();
  }
  /** The list of telescopes and what they show. */
  private scopes() {
    const s = this.api.sky,
      T = s.tele,
      box = $('#kScopes');
    if (!box) return;
    box.replaceChildren(
      ...SCOPES.map((q) => {
        const b = h(
          'button',
          '',
          {
            onclick: () => {
              T.scope = q;
              if (!T.on) this.telescope(true, false);
              this.api.seen(`scope:${q.id}`);
              this.state();
            },
          },
          h('b', q.name),
          h('small', q.line),
        );
        b.dataset.keep = '';
        b.setAttribute('aria-pressed', String(T.on && T.scope === q));
        return b;
      }),
    );
    this.planets();
    const L = $('#kBest');
    L.replaceChildren(
      ...T.best()
        .slice(0, 40)
        .map((q) =>
          h(
            'button',
            '',
            { onclick: () => this.select(q.t) },
            h('b', q.t.name),
            h('small', `${Math.round(q.alt)}° high. ${q.line}`),
          ),
        ),
    );
    if (!L.children.length)
      L.append(h('p', 'Nothing bright is up at this moment. Try a later hour.', { className: 'soft' }));
    $('#kEye').replaceChildren(
      ...EYEPIECES.map((e) => {
        const b = h('button', `${e} mm`, {
          onclick: () => {
            T.eyepiece = e;
            this.state();
          },
        });
        b.dataset.keep = '';
        b.setAttribute('aria-pressed', String(T.eyepiece === e));
        return b;
      }),
    );
    $('#kEye').hidden = !!T.scope.fixed;
    $('#kEyeCap').hidden = !!T.scope.fixed;
  }
  private home() {
    let z = '';
    try {
      z = Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop()!.replace('_', ' ');
    } catch {
      /* keep Dhaka */
    }
    const off = -new Date().getTimezoneOffset() / 4,
      near = (a: number) => Math.abs(((a - off + 540) % 360) - 180),
      c =
        CITIES.find((q) => q.rank && q.name === z) ??
        CITIES.filter((q) => q.rank).sort((a, b) => near(a.lon) - near(b.lon) || a.rank - b.rank)[0];
    this.go(c.name, c.lat, c.lon, false);
  }
  private go(name: string, lat: number, lon: number, say = true) {
    const s = this.api.sky;
    this.place = name;
    s.obs.lat = lat * RAD;
    s.obs.lon = lon * RAD;
    s.obs.at(s.ms);
    if (say) {
      this.tell(
        `You stand in ${name}.${lat < 0 ? ' South of the equator, the figures stand on their heads and the Moon is upside down.' : ''}`,
      );
      this.api.seen('done:skyplace');
    }
    this.tonight();
    this.state();
  }
  /** If it is day there, start at nine in the evening. */
  private tonightTime() {
    const s = this.api.sky;
    s.ms = Date.now();
    s.rate = 1;
    s.obs.at(s.ms);
    if (s.obs.see('sun').dir.dot(s.obs.up) > -0.2) {
      const z = this.zone().h * 36e5,
        d = Math.floor((s.ms + z) / 864e5) * 864e5 + 20.5 * 36e5 - z;
      s.ms = d;
    }
    s.look(null);
    const o = s.obs.at(s.ms);
    let best: Target | null = null;
    for (const id of ['jupiter', 'saturn', 'moon', 'venus', 'mars'])
      if (o.where(o.see(id).dir).alt > 14) {
        best = { kind: id === 'moon' ? 'moon' : 'planet', id, name: NAME[id] };
        break;
      }
    const w = best ? o.where(o.see(best.id).dir) : { alt: 40, az: 180 };
    s.fov = 95;
    s.face(Math.min(34, w.alt * 0.7), w.az - 12, 72);
  }
  jump(m: Moment) {
    const s = this.api.sky;
    s.ms = Date.parse(m.at);
    this.go(m.place, m.lat, m.lon, false);
    s.city = m.t.kind === 'shower' || m.t.kind === 'con' ? 0 : 0.2;
    s.rate = m.rate ?? 1;
    this.select(m.t, m.fov);
    this.tell(`${m.place}, ${this.date(s.ms)}. ${m.note}`, 14);
    this.api.seen(`moment:${m.at.slice(0, 10)}`);
    this.state();
  }
  private build() {
    const s = this.api.sky;
    for (const m of MOMENTS)
      $('#kMoments').append(
        h(
          'button',
          '',
          { onclick: () => this.jump(m) },
          h('b', m.name),
          h('small', `${m.place}, ${this.date(Date.parse(m.at))}`),
        ),
      );
    const list = $('#kCities'),
      q = $<HTMLInputElement>('#kFind'),
      fill = () => {
        const v = q.value.toLowerCase();
        list.replaceChildren(
          ...CITIES.filter((c) => c.rank && c.name.toLowerCase().includes(v))
            .sort((a, b) => (v ? 0 : a.rank - b.rank))
            .slice(0, 40)
            .map((c) => h('button', c.name, { onclick: () => this.go(c.name, c.lat, c.lon) })),
        );
      };
    q.oninput = fill;
    fill();
    $('#kHere').onclick = () =>
      navigator.geolocation?.getCurrentPosition(
        (p) => this.go('your place', p.coords.latitude, p.coords.longitude),
        () => this.tell('Your browser did not share the place. Choose a city instead.'),
        { timeout: 12000 },
      );
    const t = $<HTMLInputElement>('#kTime');
    t.oninput = () => {
      const z = this.zone().h * 36e5,
        day = Math.floor((s.ms + z - 432e5) / 864e5) * 864e5 + 432e5;
      s.ms = day + Number(t.value) * 6e4 - z;
      s.rate = 1;
      this.tonight();
      this.state();
    };
    const d = $<HTMLInputElement>('#kDate');
    d.onchange = () => {
      if (!d.value) return;
      const z = this.zone().h * 36e5,
        was = (s.ms + z) % 864e5,
        n = Date.parse(`${d.value}T00:00:00Z`);
      if (!Number.isFinite(n)) return;
      s.ms = n + ((was + 864e5) % 864e5) - z;
      this.tonight();
      this.state();
    };
    for (const b of document.querySelectorAll<HTMLElement>('[data-krate]'))
      b.onclick = () => {
        s.rate = Number(b.dataset.krate);
        this.state();
      };
    $('#kNow').onclick = () => {
      s.ms = Date.now();
      s.rate = 1;
      this.tonight();
      this.state();
    };
    const T = s.tele;
    s.onZoom = (d) => {
      if (T.scope.fixed) return;
      const i = EYEPIECES.indexOf(T.eyepiece),
        n = Math.max(0, Math.min(EYEPIECES.length - 1, i - Math.sign(d)));
      if (n !== i && performance.now() - this.zoomed > 350) {
        this.zoomed = performance.now();
        T.eyepiece = EYEPIECES[n];
        this.state();
      }
    };
    $('#kTele').onclick = () => this.telescope(!T.on);
    $('#kBestBtn').addEventListener('click', () => this.scopes());
    $('#kMotor').onclick = () => {
      T.motor = !T.motor;
      T.hold = null;
      if (!T.motor) {
        s.look(null);
        this.tell('The motor is off. The Earth turns, and everything drifts out of the view.');
        this.api.seen('done:drift');
      }
      this.state();
    };
    $('#kFlip').onclick = () => {
      T.flip = !T.flip;
      this.state();
    };
    $('#kCam').onclick = () => {
      T.camera = !T.camera;
      if (T.camera) {
        this.tell('The camera collects light for longer than an eye can. Colours appear.');
        this.api.seen('done:telephoto');
      }
      this.state();
    };
    const ex = $<HTMLInputElement>('#kExp');
    ex.oninput = () => {
      T.expose = 2 ** Number(ex.value);
      this.state();
    };
    $('#kLive').onclick = () => this.now();
    $('#kLines').onclick = () => {
      s.lines = !s.lines;
      this.state();
    };
    $('#kNames').onclick = () => {
      this.names = !this.names;
      this.state();
    };
    $('#kGround').onclick = () => {
      s.ground = !s.ground;
      this.state();
    };
    const c = $<HTMLInputElement>('#kCity');
    c.oninput = () => {
      s.city = Number(c.value);
      if (s.city < 0.02) this.api.seen('done:darksky');
      this.state();
    };
    $('#kLeave').onclick = () => this.api.leave();
    $('#kWide').onclick = () => {
      s.look(null, 72);
      this.sel = null;
      $('#kCard').hidden = true;
    };
    $('#kShut').onclick = () => {
      this.sel = null;
      $('#kCard').hidden = true;
      s.look(null);
    };
  }
  private zoomed = 0;
  private state() {
    document.querySelector('#kPlanets')?.toggleAttribute('hidden', !this.api.sky.tele.on);
    {
      const T = this.api.sky.tele,
        p = (id: string, v: boolean) => $(id).setAttribute('aria-pressed', String(v));
      p('#kTele', T.on);
      p('#kMotor', T.motor);
      p('#kFlip', T.flip);
      p('#kCam', T.camera);
      $('#kExpRow').hidden = !T.camera;
      $('#kExpOut').textContent =
        T.expose < 60 ? `${Math.round(T.expose)} s` : `${Math.round(T.expose / 60)} min`;
      $('#kBestBtn').hidden = !T.on;
      $('#kTeleMore').hidden = !T.on;
      if (T.on || !$('#kScopes').children.length) this.scopes();
    }
    const s = this.api.sky,
      on = (id: string, v: boolean) => $(id).setAttribute('aria-pressed', String(v));
    on('#kLines', s.lines);
    on('#kNames', this.names);
    on('#kGround', s.ground);
    $<HTMLInputElement>('#kCity').value = String(s.city);
    $('#kCityOut').textContent =
      s.city < 0.08 ? 'desert' : s.city < 0.35 ? 'village' : s.city < 0.7 ? 'town' : 'big city';
    for (const b of document.querySelectorAll<HTMLElement>('[data-krate]'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.krate) === s.rate));
    $('#kPlace').textContent = this.place;
  }
  /** What can be seen between dusk and dawn. */
  private tonight() {
    const s = this.api.sky,
      o = new Observer();
    o.lat = s.obs.lat;
    o.lon = s.obs.lon;
    const noon = s.ms - ((((s.ms / 36e5 + o.lon / RAD / 15) % 24) + 24 + 12) % 24) * 36e5,
      sun = daily(o, noon, (q) => q.see('sun').dir, -0.8),
      out: HTMLElement[] = [],
      dusk = sun.set || noon + 6 * 36e5,
      dawn = sun.rise > dusk ? sun.rise : noon + 18 * 36e5;
    $('#kSun').textContent = sun.set
      ? `Sunset ${this.clock(sun.set)}, sunrise ${this.clock(sun.rise)}. ${this.zone().own ? '' : 'Times are by the Sun there, not by the official clock.'}`
      : 'The Sun does not set or rise here today.';
    const row = (t: Target, at: number, text: string, fov: number) =>
      out.push(
        h(
          'button',
          '',
          {
            onclick: () => {
              s.ms = at;
              s.rate = 1;
              this.select(t, fov);
              this.state();
            },
          },
          h('b', t.name),
          h('small', text),
        ),
      );
    const mp = moonPhase((dusk + dawn) / 2);
    for (const id of ['moon', ...SEEN]) {
      let best = -99,
        at = 0;
      for (let t = dusk + 24e5; t < dawn - 24e5; t += 6e5) {
        o.at(t);
        const a = o.where(o.see(id).dir).alt;
        if (a > best) {
          best = a;
          at = t;
        }
      }
      if (best < 6) continue;
      o.at(at);
      const w = o.where(o.see(id).dir),
        look = id === 'moon' ? `${mp.name}, ${Math.round(mp.lit * 100)}% lit. ` : '';
      row(
        { kind: id === 'moon' ? 'moon' : 'planet', id, name: NAME[id] },
        at,
        `${look}Best at ${this.clock(at)}, ${Math.round(w.alt)}° high in the ${way(w.az)}`,
        id === 'moon' ? 1.6 : 24,
      );
    }
    const y = new Date(s.ms).getUTCFullYear();
    for (const q of SHOWERS) {
      const d = Math.abs(s.ms - Date.UTC(y, q[1] - 1, q[2], 12)) / 864e5;
      if (d < 4)
        row(
          { kind: 'shower', id: q[0], name: `${q[0]} meteors` },
          dawn - 9e6,
          `Up to ${q[5]} an hour under a dark sky, crumbs from ${q[6]}`,
          85,
        );
    }
    $('#kList').replaceChildren(
      ...(out.length
        ? out
        : [h('p', 'No bright planet is up in this night. The stars are.', { className: 'soft' })]),
    );
  }
  private tell(t: string, secs = 8) {
    const n = $('#kNote');
    n.textContent = byHand(t);
    n.classList.remove('on');
    void n.offsetWidth;
    n.classList.add('on');
    clearTimeout(this.note);
    this.note = window.setTimeout(() => n.classList.remove('on'), secs * 1000);
  }
  private all(): Target[] {
    const s = this.api.sky,
      L: Target[] = [
        { kind: 'sun', id: 'sun', name: 'Sun' },
        { kind: 'moon', id: 'moon', name: 'Moon' },
        ...PLANETS.filter((p) => !['earth', 'pluto'].includes(p.id)).map((p) => ({
          kind: 'planet' as Kind,
          id: p.id,
          name: p.name,
        })),
      ];
    if (s.scope < 2.5)
      for (const id of ['io', 'europa', 'ganymede', 'callisto', 'titan'])
        L.push({ kind: 'jmoon', id, name: NAME[id] });
    return L;
  }
  tap(x: number, y: number) {
    closePops();
    const s = this.api.sky;
    let best: Target | null = null,
      bd = 30;
    const test = (t: Target, d: { x: number; y: number } | null, k = 1) => {
      if (!d) return;
      const q = Math.hypot(d.x - x, d.y - y) * k;
      if (q < bd) {
        bd = q;
        best = t;
      }
    };
    for (const t of this.all()) test(t, s.spot(s.dirOf(t)!), 0.55);
    if (s.day < 0.8) {
      for (const q of s.stars)
        if (q.mag < 5 || s.scope < 25) test({ kind: 'star', id: q.name, name: q.name }, s.spot(q.dir));
      for (const d of DEEP)
        if (d.ly && s.scope < 60)
          test({ kind: 'deep', id: d.id, name: d.name }, s.spot(s.deepAt(d.id)!), 1.1);
      if (!best)
        for (const c of s.cons) {
          bd = Math.max(bd, 46);
          test({ kind: 'con', id: c.name, name: c.name }, s.spot(c.dir));
        }
    }
    if (best) this.select(best);
    else {
      this.sel = null;
      $('#kCard').hidden = true;
      s.look(null);
    }
  }
  select(t: Target, fov?: number) {
    this.sel = t;
    this.api.sky.look(t, fov);
    this.card();
    this.api.seen(`look:${t.id}`);
  }
  private card() {
    const s = this.api.sky,
      t = this.sel;
    if (!t) return;
    const box = $('#kCard'),
      o = s.obs,
      d = s.dirOf(t);
    if (!d) return;
    box.hidden = false;
    const w = o.where(d),
      rows: [string, string][] = [],
      acts: HTMLElement[] = [];
    let kind = '',
      line = '';
    const act = (text: string, icon: string, run: () => void) => {
      const n = h('button', text, { onclick: run });
      n.dataset.i = icon;
      acts.push(n);
    };
    if (t.kind === 'planet' || t.kind === 'sun' || t.kind === 'moon') {
      const e = o.see(t.id);
      kind = t.kind === 'planet' ? 'Planet' : t.kind === 'sun' ? 'Our star' : 'Moon of the Earth';
      rows.push(
        [
          'Distance',
          e.km > 3e6
            ? `${(e.km / 1e6).toFixed(0)} million km`
            : `${Math.round(e.km).toLocaleString('en')} km`,
        ],
        [
          'Its light needs',
          e.km > 1.8e7
            ? `${(e.km / 299792.458 / 60).toFixed(0)} minutes`
            : `${(e.km / 299792.458).toFixed(1)} seconds`,
        ],
      );
      if (t.kind === 'planet') rows.push(['Brightness', magnitude(t.id, e, o.earth).toFixed(1)]);
      if (t.kind === 'moon') {
        const p = moonPhase(s.ms);
        line =
          s.shade > 0.98
            ? 'It is inside the shadow of the Earth: a total eclipse.'
            : s.shade > 0.01
              ? `The shadow of the Earth covers ${Math.round(s.shade * 100)}% of it.`
              : `${p.name}. ${Math.round(p.lit * 100)}% of it is lit.`;
      }
      if (t.kind === 'sun')
        line =
          s.eclipsed >= 1
            ? 'Totality. You see the corona, a million degrees hot.'
            : s.eclipsed > 0
              ? `The Moon covers ${Math.round(s.eclipsed * 100)}% of it.`
              : 'Never look at the real one without eclipse glasses.';
      act(t.kind === 'planet' ? 'Through the telescope' : 'Look closer', 'search', () => {
        s.look(t, s.zoomFor(t));
        this.api.seen('done:telescope');
        if (t.id === 'jupiter')
          this.tell(
            'The small lights beside it are the moons that Galileo found in 1610. Speed up time to see them move.',
          );
        if (t.id === 'saturn')
          this.tell('The rings lean towards us or away from us, once round in 29 years.');
      });
      act('Go there', 'rocket', () => this.api.body(t.id));
    } else if (t.kind === 'tele') {
      const q = teleOf(t.id)!;
      kind = q.kind;
      line = q.line;
      if (q.mag) rows.push(['Brightness', q.mag.toFixed(1)]);
      rows.push([
        'Wide in the sky',
        q.size > 60
          ? `${(q.size / 60).toFixed(1)}°`
          : q.size < 1
            ? `${Math.round(q.size * 60)}″`
            : `${Math.round(q.size)}′`,
      ]);
      act('Point at it', 'search', () => s.look(t));
    } else if (t.kind === 'jmoon') {
      kind = t.id === 'titan' ? 'Moon of Saturn' : 'Moon of Jupiter';
      line =
        t.id === 'titan'
          ? 'Larger than Mercury, with thick air.'
          : 'One of the four that Galileo saw. They showed that not everything circles the Earth.';
      act('Go there', 'rocket', () => this.api.body(t.id));
    } else if (t.kind === 'star') {
      const q = s.stars.find((v) => v.name === t.id)!;
      kind = `Star in ${q.con}`;
      const c = q.type[0];
      line =
        {
          O: 'A very hot blue star.',
          B: 'A hot blue-white star.',
          A: 'A white star.',
          F: 'A yellow-white star, a little hotter than the Sun.',
          G: 'A yellow star like the Sun.',
          K: 'An orange star, cooler than the Sun.',
          M: 'A cool red star.',
        }[c] ?? '';
      if (q.ly > 0)
        rows.push(
          ['Distance', `${q.ly < 20 ? q.ly : Math.round(q.ly).toLocaleString('en')} light-years`],
          [
            'Its light left in',
            q.ly < 5000
              ? String(Math.round(new Date(s.ms).getUTCFullYear() - q.ly)).replace(/^-(\d+)/, '$1 BC')
              : 'the Stone Age',
          ],
        );
      if (q.lum)
        rows.push([
          'It shines like',
          q.lum > 1.4
            ? `${q.lum > 10 ? Math.round(q.lum).toLocaleString('en') : q.lum.toFixed(1)} Suns`
            : `${(q.lum * 100).toPrecision(2)}% of the Sun`,
        ]);
      rows.push(['Brightness', q.mag.toFixed(1)]);
      const go = this.api.star(q.name);
      if (go) act('Visit its planets', 'star', go);
      act('Look closer', 'search', () => s.look(t, 6));
    } else if (t.kind === 'deep') {
      const q = DEEP.find((v) => v.id === t.id)!;
      kind = q.kind;
      line = q.line;
      rows.push([
        'Distance',
        q.ly >= 1e6
          ? `${+(q.ly / 1e6).toFixed(1)} million light-years`
          : `${q.ly.toLocaleString('en')} light-years`,
      ]);
      act('Fly there', 'rocket', () => this.api.deep(q.id));
    } else if (t.kind === 'con') {
      const c = s.cons.find((v) => v.name === t.id)!,
        inside = s.stars.filter((q) => q.con === c.name).sort((a, b) => a.mag - b.mag);
      kind = 'Constellation';
      line = c.en !== c.name ? `The name means ${c.en}. ` : '';
      line += 'Its stars only look close together. They lie at very different distances.';
      if (inside.length) rows.push(['Brightest star', inside[0].name]);
      if (inside.length > 1) {
        const y = inside.filter((q) => q.ly > 0).map((q) => q.ly);
        if (y.length > 1)
          rows.push([
            'Nearest and farthest',
            `${Math.round(Math.min(...y))} and ${Math.round(Math.max(...y)).toLocaleString('en')} light-years`,
          ]);
      }
      act('Show all of it', 'search', () => s.look(t, 45));
    } else {
      const q = SHOWERS.find((v) => v[0] === t.id)!;
      kind = 'Meteor shower';
      line = `Up to ${q[5]} an hour under a dark sky. They are crumbs from ${q[6]}, burning about 90 km up. All seem to come from this point.`;
    }
    rows.push(['Now', w.alt > 0 ? `${Math.round(w.alt)}° high, ${way(w.az)}` : 'below the horizon']);
    if (t.kind !== 'shower') {
      const o2 = new Observer();
      o2.lat = o.lat;
      o2.lon = o.lon;
      const r = daily(o2, s.ms, (q) => s.dirOf(t, q)!, t.kind === 'sun' || t.kind === 'moon' ? -0.3 : 0.2);
      if (r.rise || r.set)
        rows.push(
          r.rise && (!r.set || r.rise < r.set) ? ['Rises', this.clock(r.rise)] : ['Sets', this.clock(r.set)],
        );
      else rows.push(['Today', r.best > 0 ? 'up all day and night' : 'never rises here']);
    }
    box.querySelector('h2')!.textContent = t.name;
    box.querySelector('.kind')!.textContent = kind;
    box.querySelector('.line')!.textContent = line;
    box.querySelector('dl')!.replaceChildren(...rows.flatMap(([a, b]) => [h('dt', a), h('dd', b)]));
    box.querySelector('.doings')!.replaceChildren(...acts);
  }
  private pin(id: string, text: string, cls: string, p: { x: number; y: number } | null, k = 1) {
    let n = this.pins.get(id);
    if (!p || (!this.names && cls !== 'dir')) {
      if (n) n.style.opacity = '0';
      return;
    }
    if (!n) {
      n = h('span', text, { className: cls });
      $('#kNamesBox').append(n);
      this.pins.set(id, n);
    }
    n.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`;
    n.style.opacity = String(k);
  }
  frame() {
    const s = this.api.sky,
      o = s.obs,
      dark = 1 - s.day;
    this.tick++;
    for (let i = 0; i < 8; i++)
      this.pin(
        `d${i}`,
        COMPASS[i]
          .split('-')
          .map((q) => q[0].toUpperCase())
          .join(''),
        'dir',
        s.scope < 4 ? null : s.spot(o.dir(0.3, i * 45), true),
      );
    for (const t of this.all()) {
      let p = t.kind === 'jmoon' && s.scope > 1.4 ? null : s.spot(s.dirOf(t)!);
      const big = s.sizeOf(t);
      if (big > 14 && (this.sel?.id === t.id || (s.eclipsed > 0 && t.id === 'moon'))) p = null;
      else if (p && big > 6) p = { x: p.x + big * 0.72, y: p.y + big * 0.72 };
      this.pin(
        `b${t.id}`,
        t.name,
        t.kind === 'jmoon' ? 'small' : 'body',
        p,
        t.kind === 'sun' || t.kind === 'moon'
          ? 1
          : t.id === 'uranus' || t.id === 'neptune'
            ? s.scope < 25
              ? dark
              : 0
            : dark,
      );
    }
    if (s.scope >= 2.5)
      for (const id of ['io', 'europa', 'ganymede', 'callisto', 'titan'])
        this.pin(`b${id}`, '', 'small', null);
    if (this.tick % 2 === 0) {
      const lim = s.scope > 60 ? 1.3 : s.scope > 35 ? 2.2 : s.scope > 18 ? 3.4 : 5;
      for (const q of s.stars)
        this.pin(`s${q.name}`, q.name, 'star', q.mag < lim && dark > 0.3 ? s.spot(q.dir) : null, dark * 0.85);
      for (const c of s.cons)
        this.pin(
          `c${c.name}`,
          c.name,
          'con',
          (s.lines || s.picked === c) && dark > 0.3 && s.scope > 12 ? s.spot(c.dir) : null,
          dark *
            (s.picked === c
              ? 1
              : 0.38 + 0.5 * Math.max(0, Math.min(1, (c.dir.dot(s.forward) - 0.78) / 0.19))),
        );
      if (s.cons.length)
        for (const c of s.cons) this.pins.get(`c${c.name}`)?.classList.toggle('on', s.picked === c);
      for (const d of DEEP)
        if (d.ly)
          this.pin(
            `g${d.id}`,
            d.name,
            'deep',
            s.scope < 42 && dark > 0.4 ? s.spot(s.deepAt(d.id)!) : null,
            dark * 0.9,
          );
    }
    if (this.tick % 12) return;
    $('#kWhen').textContent = `${this.date(s.ms)}, ${this.clock(s.ms)}`;
    $('#kLiveTag').hidden = !(s.rate === 1 && Math.abs(s.ms - Date.now()) < 5000);
    const t = $<HTMLInputElement>('#kTime'),
      z = this.zone().h * 36e5;
    if (document.activeElement !== t || s.rate > 1)
      t.value = String(((((s.ms + z - 432e5) % 864e5) + 864e5) % 864e5) / 6e4);
    const dt = $<HTMLInputElement>('#kDate');
    if (document.activeElement !== dt) dt.value = new Date(s.ms + z).toISOString().slice(0, 10);
    const f = s.scope;
    document.body.toggleAttribute(
      'data-scope',
      (s.tele.on ? s.tele.scope.id !== 'eye' : f < 3) && document.body.dataset.stage === 'skyview',
    );
    $('#kZoom').textContent = s.tele.on ? s.tele.text : f < 40 ? `${Math.round(60 / f)}× closer` : '';
    if (this.sel && this.tick % 48 === 0) this.card();
  }
}
