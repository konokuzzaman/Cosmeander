/** Live numbers and pictures from space agencies. Everything is fetched by the visitor's own browser, straight from the source, and kept for a while so that nobody is asked too often. */
import { daysSinceJ2000 } from './astro';

const RAD = Math.PI / 180,
  J2000 = Date.UTC(2000, 0, 1, 12),
  DAY = 864e5,
  J2 = 1.08262668e-3,
  GM = 398600.4418,
  RE = 6378.137;
/** One orbit: degrees, laps a day, and the day (counted from the year 2000) it was measured. */
export interface Orbit {
  id: number;
  name: string;
  ep: number;
  i: number;
  node: number;
  e: number;
  peri: number;
  M: number;
  n: number;
}
export interface Got<T> {
  data: T;
  at: number;
  old: boolean;
}

const memory = new Map<string, { t: number; body: string }>(),
  STORE = 'cosmeander-live-1';
async function saved(url: string): Promise<{ t: number; body: string } | null> {
  const m = memory.get(url);
  if (m) return m;
  try {
    const r = await (await caches.open(STORE)).match(url);
    if (!r) return null;
    const o = { t: Number(r.headers.get('x-at')), body: await r.text() };
    memory.set(url, o);
    return o;
  } catch {
    return null;
  }
}
async function keep(url: string, body: string) {
  const o = { t: Date.now(), body };
  memory.set(url, o);
  try {
    await (await caches.open(STORE)).put(url, new Response(body, { headers: { 'x-at': String(o.t) } }));
  } catch {
    /* private window: memory only */
  }
}
/** Fetches text, but never again within `minutes`. If the source does not answer, an older copy is used and marked as old. */
async function fetchText(url: string, minutes: number): Promise<Got<string>> {
  const s = await saved(url);
  if (s && Date.now() - s.t < minutes * 6e4) return { data: s.body, at: s.t, old: false };
  const stop = new AbortController(),
    timer = setTimeout(() => stop.abort(), 25000);
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok) throw new Error(`${r.status}`);
    const t = await r.text();
    await keep(url, t);
    return { data: t, at: Date.now(), old: false };
  } catch (e) {
    if (s) return { data: s.body, at: s.t, old: true };
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
export async function json<T>(url: string, minutes: number, pick: (j: any) => T): Promise<Got<T>> {
  const r = await fetchText(url, minutes);
  return { ...r, data: pick(JSON.parse(r.data)) };
}
const last = (j: any) => (Array.isArray(j) ? j[j.length - 1] : j);

// --- satellites (CelesTrak) --------------------------------------------------
function orbits(csv: string): Orbit[] {
  const L = csv.trim().split(/\r?\n/),
    H = L[0].split(','),
    at = (k: string) => H.indexOf(k),
    c = [
      'NORAD_CAT_ID',
      'OBJECT_NAME',
      'EPOCH',
      'INCLINATION',
      'RA_OF_ASC_NODE',
      'ECCENTRICITY',
      'ARG_OF_PERICENTER',
      'MEAN_ANOMALY',
      'MEAN_MOTION',
    ].map(at);
  if (c.some((k) => k < 0)) throw new Error('format');
  const out: Orbit[] = [];
  for (let k = 1; k < L.length; k++) {
    const f = L[k].split(','),
      n = Number(f[c[8]]);
    if (!(n > 0)) continue;
    const t = f[c[2]];
    out.push({
      id: Number(f[c[0]]),
      name: f[c[1]],
      ep: (Date.parse(t.endsWith('Z') ? t : `${t}Z`) - J2000) / DAY,
      i: Number(f[c[3]]),
      node: Number(f[c[4]]),
      e: Number(f[c[5]]),
      peri: Number(f[c[6]]),
      M: Number(f[c[7]]),
      n,
    });
  }
  return out;
}
const TRAK = 'https://celestrak.org/NORAD/elements/gp.php?FORMAT=csv&GROUP=';
/** The source asks for at most one download every two hours. */
export const group = async (name: string): Promise<Got<Orbit[]>> => {
  const r = await fetchText(TRAK + name, 125);
  return { ...r, data: orbits(r.data) };
};
export const DEBRIS = ['fengyun-1c-debris', 'cosmos-2251-debris', 'iridium-33-debris', 'cosmos-1408-debris'];

/** Slow turning of an orbit, in degrees a day, because Earth is a little flat. */
export function drift(o: { i: number; e: number; n: number }) {
  const a = Math.cbrt(GM / ((o.n * 2 * Math.PI) / 86400) ** 2),
    p = a * (1 - o.e * o.e),
    f = 1.5 * J2 * (RE / p) ** 2 * o.n * 360,
    c = Math.cos(o.i * RAD);
  return {
    a,
    node: -f * c,
    peri: f * (2.5 * c * c - 0.5),
    M: f * Math.sqrt(1 - o.e * o.e) * (1.5 * c * c - 0.5),
  };
}
/** The same orbit, carried to another day. */
export function carry<
  T extends { ep: number; i: number; node: number; e: number; peri: number; M: number; n: number },
>(o: T, day: number): T {
  const d = drift(o),
    t = day - o.ep,
    w = (v: number) => ((v % 360) + 360) % 360;
  return {
    ...o,
    ep: day,
    node: w(o.node + d.node * t),
    peri: w(o.peri + d.peri * t),
    M: w(o.M + ((o.n * t) % 1) * 360 + d.M * t),
  };
}
/** Which place on Earth a satellite is above. */
export function above(o: Orbit, ms: number) {
  const q = carry(o, daysSinceJ2000(ms)),
    a = drift(o).a,
    M = q.M * RAD;
  let E = M;
  for (let k = 0; k < 6; k++) E -= (E - q.e * Math.sin(E) - M) / (1 - q.e * Math.cos(E));
  const x = Math.cos(E) - q.e,
    y = Math.sqrt(1 - q.e * q.e) * Math.sin(E),
    u = Math.atan2(y, x) + q.peri * RAD,
    r = a * (1 - q.e * Math.cos(E)),
    i = q.i * RAD,
    lat = Math.asin(Math.sin(i) * Math.sin(u)),
    ra = Math.atan2(Math.cos(i) * Math.sin(u), Math.cos(u)) + q.node * RAD,
    gmst = (280.46061837 + 360.98564736629 * daysSinceJ2000(ms)) * RAD;
  let lon = ((ra - gmst) / RAD) % 360;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return { lat: lat / RAD, lon, h: r - 6371, v: Math.sqrt(GM * (2 / r - 1 / a)) * 3600 };
}

// --- the Sun and its wind (NOAA) ----------------------------------------------
const SWPC = 'https://services.swpc.noaa.gov/';
export const wind = () =>
  json(`${SWPC}products/summary/solar-wind-speed.json`, 5, (j) => {
    const v = last(j);
    return Number(v.proton_speed ?? v.WindSpeed);
  });
export const kp = () =>
  json(`${SWPC}products/noaa-planetary-k-index.json`, 30, (j) => {
    const v = last(j);
    return Number(v.Kp ?? v.kp ?? v[1]);
  });
export const flare = () =>
  json(`${SWPC}json/goes/primary/xray-flares-latest.json`, 10, (j) => {
    const v = last(j);
    return { now: String(v.current_class), peak: String(v.max_class), when: Date.parse(v.max_time) };
  });
/** Chance of northern and southern lights, on a grid of one degree. */
export const aurora = () =>
  json(`${SWPC}json/ovation_aurora_latest.json`, 30, (j) => {
    const g = new Uint8Array(360 * 181);
    let top = 0;
    for (const [lon, lat, v] of j.coordinates as [number, number, number][]) {
      g[(lat + 90) * 360 + ((lon + 360) % 360)] = Math.min(255, v * 2.55);
      top = Math.max(top, v);
    }
    return { grid: g, top, when: Date.parse(j['Forecast Time']) };
  });
export const SUN_NOW = 'https://sdo.gsfc.nasa.gov/assets/img/latest/latest_512_0171.jpg';

// --- Earth today ----------------------------------------------------------------
export interface Mark {
  kind: 'quake' | 'fire' | 'storm' | 'volcano' | 'ice' | 'pad';
  name: string;
  lat: number;
  lon: number;
  size: number;
  when: number;
}
export const quakes = () =>
  json('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson', 10, (j): Mark[] =>
    (j.features as any[])
      .map((f) => ({
        kind: 'quake' as const,
        name: `${f.properties.mag.toFixed(1)}, ${f.properties.place}`,
        lon: f.geometry.coordinates[0],
        lat: f.geometry.coordinates[1],
        size: f.properties.mag,
        when: f.properties.time,
      }))
      .sort((a, b) => b.size - a.size),
  );
const KINDS: Record<string, Mark['kind']> = {
  wildfires: 'fire',
  severeStorms: 'storm',
  volcanoes: 'volcano',
  seaLakeIce: 'ice',
};
export const events = () =>
  json('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=20&limit=300', 60, (j): Mark[] =>
    (j.events as any[]).flatMap((e) => {
      const k = KINDS[e.categories?.[0]?.id],
        g = e.geometry?.[e.geometry.length - 1];
      if (!k || !g) return [];
      const p = g.type === 'Point' ? g.coordinates : g.coordinates?.[0]?.[0];
      return p
        ? [
            {
              kind: k,
              name: String(e.title),
              lon: p[0],
              lat: p[1],
              size: k === 'fire' ? 3 : 5,
              when: Date.parse(g.date),
            },
          ]
        : [];
    }),
  );
/** Whole Earth in true colour, put together from one day of satellite passes. */
export function dayPicture(wide: number) {
  const d = new Date(Date.now() - 30 * 36e5).toISOString().slice(0, 10);
  return {
    day: d,
    url: `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=VIIRS_NOAA20_CorrectedReflectance_TrueColor&STYLES=&FORMAT=image/jpeg&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=${wide}&HEIGHT=${wide / 2}&TIME=${d}`,
  };
}

// --- what is coming ----------------------------------------------------------------
export interface Rock {
  name: string;
  near: number;
  far: number;
  km: number;
  moons: number;
  kmh: number;
  when: number;
  risky: boolean;
}
export const rocks = () =>
  json('https://api.nasa.gov/neo/rest/v1/feed/today?detailed=false&api_key=DEMO_KEY', 360, (j): Rock[] =>
    (Object.values(j.near_earth_objects).flat() as any[])
      .map((r) => {
        const c = r.close_approach_data[0],
          d = r.estimated_diameter.meters;
        return {
          name: String(r.name).replace(/[()]/g, ''),
          near: d.estimated_diameter_min,
          far: d.estimated_diameter_max,
          km: Number(c.miss_distance.kilometers),
          moons: Number(c.miss_distance.lunar),
          kmh: Number(c.relative_velocity.kilometers_per_hour),
          when: Number(c.epoch_date_close_approach),
          risky: !!r.is_potentially_hazardous_asteroid,
        };
      })
      .sort((a, b) => a.km - b.km),
  );
export interface Launch {
  name: string;
  when: number;
  status: string;
  who: string;
  place: string;
  lat: number;
  lon: number;
  what: string;
}
export const launches = () =>
  json(
    'https://ll.thespacedevs.com/2.3.0/launches/upcoming/?limit=4&hide_recent_previous=true',
    60,
    (j): Launch[] =>
      (j.results as any[]).map((r) => ({
        name: String(r.name),
        when: Date.parse(r.net),
        status: String(r.status?.name ?? ''),
        who: String(r.launch_service_provider?.name ?? ''),
        place: String(r.pad?.location?.name ?? ''),
        lat: Number(r.pad?.latitude),
        lon: Number(r.pad?.longitude),
        what: String(r.mission?.description ?? ''),
      })),
  );
