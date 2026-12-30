/** Pictures and events of Earth from public satellite services. Your browser asks for them directly, and nothing passes through a server of ours. */
import { json, type Got } from './live';

export interface Box {
  w: number;
  s: number;
  e: number;
  n: number;
}
export const WORLD: Box = { w: -180, s: -90, e: 180, n: 90 };
type Src = {
  from: 'gibs' | 'eum';
  layer: string;
  png?: boolean;
  /** Longitude below the satellite; the blurred rim of its view is left out. */ sat?: number;
  cloud?: boolean;
  /** Uses the day before. */ back?: number;
  /** Black means that there is nothing yet. */ hole?: boolean;
};
export interface View {
  id: string;
  name: string;
  line: string;
  group: string;
  /** Minutes between pictures; 1440 for one a day. */ step: number;
  /** Usual delay in minutes. */ late: number;
  frames: number;
  src: Src[];
  credit: [string, string];
  key?: { c: string; a: string; b: string };
  note?: string;
  tint?: 'cold';
  dark?: boolean;
}
const NASA: [string, string] = ['NASA GIBS', 'https://worldview.earthdata.nasa.gov/'],
  EUM: [string, string] = [
    `Contains modified EUMETSAT Meteosat data ${new Date().getFullYear()}`,
    'https://view.eumetsat.int/',
  ],
  BOTH: [string, string] = [
    `NOAA, JMA and NASA GIBS; contains modified EUMETSAT Meteosat data ${new Date().getFullYear()}`,
    'https://worldview.earthdata.nasa.gov/',
  ];
export const VIEWS: View[] = [
  {
    id: 'live',
    name: 'Earth right now',
    line: 'Weather satellites take a picture every 10 to 15 minutes. The night side shows clouds in infrared, and city lights.',
    group: 'Live',
    step: 30,
    late: 40,
    frames: 13,
    credit: BOTH,
    src: [
      { from: 'eum', layer: 'mumi:worldcloudmap_ir108', cloud: true },
      { from: 'eum', layer: 'mtg_fd:rgb_geocolour', sat: 0 },
      { from: 'gibs', layer: 'GOES-West_ABI_GeoColor', png: true, sat: -137 },
      { from: 'gibs', layer: 'GOES-East_ABI_GeoColor', png: true, sat: -75.2 },
    ],
    note: 'Over Asia and Australia the colour pictures are not public, so you see measured clouds, up to three hours old, over a map.',
  },
  {
    id: 'asia',
    name: 'Asia and Indian Ocean',
    line: 'Heat picture from the satellite over the Indian Ocean, every 15 minutes. It covers Bangladesh, India and the Bay of Bengal, by day and by night.',
    group: 'Live',
    step: 30,
    late: 25,
    frames: 13,
    credit: EUM,
    src: [{ from: 'eum', layer: 'msg_iodc:ir108', cloud: true, sat: 45.5 }],
  },
  {
    id: 'cold',
    name: 'Storm tops',
    line: 'The colder a cloud top, the higher it reaches. Red and white mark the tallest storms.',
    group: 'Live',
    step: 180,
    late: 220,
    frames: 9,
    credit: EUM,
    src: [{ from: 'eum', layer: 'mumi:worldcloudmap_ir108' }],
    tint: 'cold',
    dark: true,
    key: { c: '#2b3340,#7a8794,#37b6e8,#2fd07a,#ffe14a,#ff5a2a,#fff', a: 'warm, low', b: 'cold, high' },
  },
  {
    id: 'air',
    name: 'Air masses',
    line: 'Red is dry air sinking from high up, green is warm moist air, blue is cold polar air. Forecasters use it to see storms being born.',
    group: 'Live',
    step: 30,
    late: 40,
    frames: 9,
    credit: BOTH,
    src: [
      { from: 'eum', layer: 'msg_iodc:rgb_airmass', sat: 45.5 },
      { from: 'eum', layer: 'msg_fes:rgb_airmass', sat: 0 },
      { from: 'gibs', layer: 'Himawari_AHI_Air_Mass', png: true, sat: 140.7 },
      { from: 'gibs', layer: 'GOES-West_ABI_Air_Mass', png: true, sat: -137 },
      { from: 'gibs', layer: 'GOES-East_ABI_Air_Mass', png: true, sat: -75.2 },
    ],
  },
  {
    id: 'day',
    name: 'True colour, each day',
    line: 'What you would see from orbit at noon. Satellites pass every place once a day, and each strip is one pass.',
    group: 'Every day',
    step: 1440,
    late: 300,
    frames: 14,
    credit: NASA,
    src: [
      { from: 'gibs', layer: 'VIIRS_NOAA20_CorrectedReflectance_TrueColor', back: 1 },
      { from: 'gibs', layer: 'VIIRS_NOAA21_CorrectedReflectance_TrueColor', png: true, hole: true },
    ],
  },
  {
    id: 'night',
    name: 'Night lights',
    line: 'Cities, fishing boats and clouds in moonlight, seen by a camera that works in the dark.',
    group: 'Every day',
    step: 1440,
    late: 1500,
    frames: 14,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'VIIRS_NOAA20_DayNightBand' }],
  },
  {
    id: 'rain',
    name: 'Rain',
    line: 'How hard it rained or snowed, put together from many satellites every half hour.',
    group: 'Water',
    step: 30,
    late: 390,
    frames: 17,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'IMERG_Precipitation_Rate_30min', png: true }],
    key: { c: '#4aa84a,#e6e23c,#f0902a,#d8322a', a: 'light rain', b: 'very heavy' },
    note: 'Blue shows snow.',
  },
  {
    id: 'flood',
    name: 'Flood water',
    line: 'Water where there is usually land, found by comparing satellite pictures of the last two days.',
    group: 'Water',
    step: 1440,
    late: 1500,
    frames: 10,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'VIIRS_Combined_Flood_2-Day', png: true }],
    key: { c: '#5ac8f0,#e05a5a', a: 'usual water', b: 'flooding' },
    note: 'Grey means clouds hid the ground. Zoom in to see rivers.',
  },
  {
    id: 'sea',
    name: 'Sea temperature',
    line: 'The skin of the ocean. Hurricanes need water of about 26 °C or more.',
    group: 'Water',
    step: 1440,
    late: 2900,
    frames: 14,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'GHRSST_L4_MUR_Sea_Surface_Temperature', png: true }],
    key: { c: '#3a1a5a,#2a5ad0,#3ac0d0,#6ad04a,#f0e03a,#f08a2a,#a01a10', a: '0 °C', b: '32 °C' },
  },
  {
    id: 'warm',
    name: 'Warmer or colder than usual',
    line: 'How far the sea is from its usual temperature for the day. A red band along the equator in the Pacific means El Niño, a blue one La Niña.',
    group: 'Water',
    step: 1440,
    late: 2900,
    frames: 14,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies', png: true }],
    key: { c: '#2a3ad0,#7ab0f0,#f4f4f4,#f0a07a,#c01a1a', a: 'colder', b: 'warmer' },
  },
  {
    id: 'fire',
    name: 'Fires',
    line: 'Every red dot is a hot spot that a satellite found in one day. Many are farm fires.',
    group: 'Land and air',
    step: 1440,
    late: 1500,
    frames: 10,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'VIIRS_NOAA20_Thermal_Anomalies_375m_All', png: true }],
  },
  {
    id: 'haze',
    name: 'Smoke, dust and haze',
    line: 'How much the air blocks sunlight. Gaps are clouds, or places the satellite did not pass.',
    group: 'Land and air',
    step: 1440,
    late: 1600,
    frames: 10,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'MODIS_Combined_Value_Added_AOD', png: true }],
    key: { c: '#ffffc0,#f8b850,#e05a2a,#8a1010', a: 'clear', b: 'thick' },
  },
  {
    id: 'plants',
    name: 'Plants',
    line: 'How green the land is, from the light that leaves reflect.',
    group: 'Land and air',
    step: 1440,
    late: 2900,
    frames: 8,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'VIIRS_NOAA20_NDVI_8Day', png: true }],
    key: { c: '#d8c8b0,#a8c060,#2a7a20,#0a3a0a', a: 'bare', b: 'lush' },
  },
  {
    id: 'gas',
    name: 'Volcanic gas',
    line: 'Sulphur dioxide, mostly from volcanoes and coal. A long plume means an eruption. Loose dots over South America are noise from radiation in space.',
    group: 'Land and air',
    step: 1440,
    late: 1500,
    frames: 14,
    credit: NASA,
    dark: true,
    src: [{ from: 'gibs', layer: 'OMPS_NOAA20_SO2_Lower_Troposphere', png: true }],
  },
];
export const viewById = (id: string) => VIEWS.find((v) => v.id === id) ?? VIEWS[0];

const MIN = 6e4,
  DAY = 864e5;
/** The newest moment a view should have. */
export const newest = (v: View, now = Date.now()) =>
  v.step >= 1440
    ? Math.floor((now - v.late * MIN) / DAY) * DAY
    : Math.floor((now - v.late * MIN) / (v.step * MIN)) * v.step * MIN;
const stamp = (v: View, t: number) =>
  v.step >= 1440 ? new Date(t).toISOString().slice(0, 10) : `${new Date(t).toISOString().slice(0, 19)}Z`;
export function address(s: Src, v: View, b: Box, w: number, h: number, t: number) {
  const box = `${b.w},${b.s},${b.e},${b.n}`,
    fmt = s.png ? 'image/png' : 'image/jpeg',
    time = stamp(v, t - (s.back ?? 0) * DAY);
  return s.from === 'gibs'
    ? `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${s.layer}&STYLES=&FORMAT=${fmt}&TRANSPARENT=TRUE&SRS=EPSG:4326&BBOX=${box}&WIDTH=${w}&HEIGHT=${h}&TIME=${time}`
    : `https://view.eumetsat.int/geoserver/wms?service=WMS&version=1.1.1&request=GetMap&layers=${s.layer}&styles=&format=${fmt}&transparent=${!!s.png}&srs=EPSG:4326&bbox=${box}&width=${w}&height=${h}&time=${time}`;
}
/** The latest full-disc photos, shown as plain pictures. */
export const PHOTOS: {
  name: string;
  line: string;
  url: () => Promise<{ src: string; when: string }>;
  credit: [string, string];
}[] = [
  {
    name: 'Americas',
    line: 'GOES-19 at 36,000 km, a new one every 10 minutes',
    url: async () => ({
      src: `https://cdn.star.nesdis.noaa.gov/GOES19/ABI/FD/GEOCOLOR/1808x1808.jpg?${Math.floor(Date.now() / 6e5)}`,
      when: 'newest picture',
    }),
    credit: ['NOAA', 'https://www.star.nesdis.noaa.gov/goes/'],
  },
  {
    name: 'Pacific',
    line: 'GOES-18 at 36,000 km, a new one every 10 minutes',
    url: async () => ({
      src: `https://cdn.star.nesdis.noaa.gov/GOES18/ABI/FD/GEOCOLOR/1808x1808.jpg?${Math.floor(Date.now() / 6e5)}`,
      when: 'newest picture',
    }),
    credit: ['NOAA', 'https://www.star.nesdis.noaa.gov/goes/'],
  },
  {
    name: 'The whole day side',
    line: 'DSCOVR at 1.5 million km, four times as far as the Moon',
    url: async () => {
      const j = await json(
        'https://epic.gsfc.nasa.gov/api/natural',
        120,
        (q) => q as { image: string; date: string }[],
      );
      const p = j.data[j.data.length - 1],
        d = p.date.slice(0, 10).replace(/-/g, '/');
      return {
        src: `https://epic.gsfc.nasa.gov/archive/natural/${d}/jpg/${p.image}.jpg`,
        when: `${p.date} UTC`,
      };
    },
    credit: ['NASA EPIC', 'https://epic.gsfc.nasa.gov/'],
  },
];

const kept = new Map<string, Promise<ImageBitmap | null>>();
const probe = document.createElement('canvas');
probe.width = 48;
probe.height = 24;
/** Loads a picture. Gives null if the source does not answer or has nothing for this moment. */
export function load(url: string): Promise<ImageBitmap | null> {
  let p = kept.get(url);
  if (p) return p;
  p = (async () => {
    const stop = new AbortController(),
      timer = setTimeout(() => stop.abort(), 30000);
    try {
      const r = await fetch(url, { signal: stop.signal });
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image')) return null;
      return await createImageBitmap(await r.blob());
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  })();
  kept.set(url, p);
  void p.then((b) => {
    if (!b) kept.delete(url);
  });
  if (kept.size > 90) {
    const k = kept.keys().next().value as string;
    const old = kept.get(k)!;
    kept.delete(k);
    void old.then((b) => setTimeout(() => b?.close(), 20000));
  }
  return p;
}
function empty(b: ImageBitmap) {
  const g = probe.getContext('2d', { willReadFrequently: true })!;
  g.clearRect(0, 0, 48, 24);
  g.drawImage(b, 0, 0, 48, 24);
  const d = g.getImageData(0, 0, 48, 24).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20 && d[i] + d[i + 1] + d[i + 2] > 18) n++;
  return n < 2;
}
const COLD: [number, number, number, number][] = [
  [0, 43, 51, 64],
  [0.45, 122, 135, 148],
  [0.62, 55, 182, 232],
  [0.72, 47, 208, 122],
  [0.81, 255, 225, 74],
  [0.9, 255, 90, 42],
  [1, 255, 255, 255],
];
const LUT = new Uint8Array(1024);
for (let i = 0; i < 256; i++) {
  const v = i / 255;
  let k = 0;
  while (k < COLD.length - 2 && v > COLD[k + 1][0]) k++;
  const a = COLD[k],
    b = COLD[k + 1],
    f = (v - a[0]) / (b[0] - a[0]);
  for (let c = 0; c < 3; c++) LUT[i * 4 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * f;
}
export interface Sheet {
  /** Colour with its own transparency. */ picture: HTMLCanvasElement | null;
  /** Clouds only, as brightness. */ clouds: HTMLCanvasElement | null;
  time: number;
  missing: number;
  box: Box;
}
/** Puts the pictures of one moment together, and shows each as soon as it is there: first small ones, then sharp ones. One slow service never holds up the others. */
export function paint(
  v: View,
  box: Box,
  w: number,
  h: number,
  time: number,
  small: boolean,
  show: (s: Sheet, left: number) => void,
): () => void {
  let off = false,
    left = v.src.length,
    missing = 0,
    first = time,
    queued = false;
  const make = () => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    layer: (HTMLCanvasElement | null)[] = v.src.map(() => null),
    out: Sheet = { picture: null, clouds: null, time, missing: 0, box };
  const compose = () => {
    queued = false;
    if (off) return;
    out.picture = out.picture && null;
    let p: HTMLCanvasElement | null = null,
      c: HTMLCanvasElement | null = null;
    v.src.forEach((s, i) => {
      const l = layer[i];
      if (!l) return;
      const t = s.cloud ? (c ??= make()) : (p ??= make());
      t.getContext('2d')!.drawImage(l, 0, 0, w, h);
    });
    out.picture = p;
    out.clouds = c;
    out.time = first;
    out.missing = missing;
    show({ ...out }, left);
  };
  const soon = () => {
    if (!queued && !off) {
      queued = true;
      setTimeout(compose, 30);
    }
  };
  const ask = (s: Src, k: number, W: number) =>
    load(address(s, v, box, W, Math.round((W * h) / w), time - k * v.step * MIN));
  v.src.forEach(
    (s, i) =>
      void (async () => {
        // The European service is slow with large pictures, so it is asked for medium ones.
        const full = Math.min(w, s.from === 'eum' ? 1024 : small ? 1280 : w),
          quick = Math.min(full, 640);
        let k = 0,
          got: ImageBitmap | null = null;
        for (; k < 4 && !off; k++) {
          got = await ask(s, k, quick);
          if (got && box.e - box.w > 60 && empty(got)) got = null;
          if (got) break;
        }
        if (got && !off) {
          layer[i] = trim(got, s, v, box);
          if (!s.cloud || v.src.length === 1) first = Math.min(first, time - k * v.step * MIN);
          if (full === quick) left--;
          soon();
          if (full > quick) {
            const big = await ask(s, k, full);
            if (off) return;
            if (big) layer[i] = trim(big, s, v, box);
            left--;
            soon();
          }
        } else {
          missing++;
          left--;
          soon();
        }
      })(),
  );
  return () => {
    off = true;
  };
}
/** Fades the rim of a satellite's view, where everything is stretched, and colours storm tops. */
function trim(b: ImageBitmap, s: Src, v: View, box: Box): HTMLCanvasElement {
  const pw = b.width,
    ph = b.height,
    c = document.createElement('canvas');
  c.width = pw;
  c.height = ph;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  if (s.sat === undefined && !v.tint && !s.hole) return c;
  const im = g.getImageData(0, 0, pw, ph),
    d = im.data;
  if (s.sat !== undefined) {
    const cl = new Float32Array(pw);
    for (let x = 0; x < pw; x++)
      cl[x] = Math.cos(((box.w + ((x + 0.5) / pw) * (box.e - box.w) - s.sat) * Math.PI) / 180);
    for (let y = 0; y < ph; y++) {
      const co = Math.cos(((box.n - ((y + 0.5) / ph) * (box.n - box.s)) * Math.PI) / 180);
      for (let x = 0; x < pw; x++) {
        const k = co * cl[x],
          a = k <= 0.33 ? 0 : k >= 0.5 ? 1 : (k - 0.33) / 0.17;
        if (a < 1) {
          const i = (y * pw + x) * 4;
          if (s.cloud) {
            d[i] *= a;
            d[i + 1] *= a;
            d[i + 2] *= a;
          } else d[i + 3] *= a;
        }
      }
    }
  }
  if (s.hole) for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 8) d[i + 3] = 0;
  if (v.tint)
    for (let i = 0; i < d.length; i += 4) {
      const k = d[i] * 4;
      if (d[i] < 3) {
        d[i + 3] = 0;
        continue;
      }
      d[i] = LUT[k];
      d[i + 1] = LUT[k + 1];
      d[i + 2] = LUT[k + 2];
    }
  g.putImageData(im, 0, 0);
  return c;
}

// --- what is happening ------------------------------------------------------
export type Kind = 'quake' | 'storm' | 'flood' | 'volcano' | 'fire' | 'ice' | 'drought';
export interface Happening {
  id: string;
  kind: Kind;
  name: string;
  lat: number;
  lon: number;
  when: number;
  /** 0..1, for its size on the globe. */ size: number;
  big: string;
  facts: [string, string][];
  url: string;
  credit: string;
  track?: [number, number, number][];
  alert?: string;
}
export const KINDS: Record<Kind, { name: string; many: string; c: string; what: string }> = {
  quake: {
    name: 'Earthquake',
    many: 'Earthquakes',
    c: '#ffcf5a',
    what: 'Found by thousands of seismometers on the ground. Satellites with radar later measure how far the land moved.',
  },
  storm: {
    name: 'Storm',
    many: 'Storms',
    c: '#7fd8ff',
    what: 'Satellites see the eye, and measure how cold the cloud tops and how warm the sea below are.',
  },
  flood: {
    name: 'Flood',
    many: 'Floods',
    c: '#5a8cff',
    what: 'Radar satellites see flood water through clouds and at night.',
  },
  volcano: {
    name: 'Volcano',
    many: 'Volcanoes',
    c: '#ff6a5a',
    what: 'Satellites see the heat of lava, and follow ash and gas around the world.',
  },
  fire: {
    name: 'Fire',
    many: 'Fires',
    c: '#ff9a3c',
    what: 'Satellites feel the heat of flames, even through smoke.',
  },
  ice: {
    name: 'Iceberg',
    many: 'Icebergs',
    c: '#e6f6ff',
    what: 'Big icebergs have names, and are followed from orbit for years.',
  },
  drought: {
    name: 'Drought',
    many: 'Droughts',
    c: '#d8a878',
    what: 'Satellites weigh the water in the ground and see plants turn brown.',
  },
};
const deep = (d: number) => (d < 70 ? 'shallow' : d < 300 ? 'medium' : 'deep'),
  n0 = (v: number) => Math.round(v).toLocaleString('en');
export const quakes = () =>
  json('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', 5, (j): Happening[] =>
    (j.features as any[])
      .filter((f) => f.geometry && f.properties.mag !== null)
      .map((f) => {
        const m = Number(f.properties.mag),
          [lon, lat, dep] = f.geometry.coordinates as number[];
        return {
          id: `q${f.id}`,
          kind: 'quake' as const,
          name: String(f.properties.place ?? 'Earthquake'),
          lat,
          lon,
          when: Number(f.properties.time),
          size: Math.min(1, Math.max(0.12, (m - 4) / 4)),
          big: `Magnitude ${m.toFixed(1)}`,
          facts: [
            ['Depth', `${n0(dep)} km, ${deep(dep)}`],
            ['Reports of shaking', f.properties.felt ? n0(f.properties.felt) : 'none'],
            ['Tsunami check', f.properties.tsunami ? 'yes, see the source' : 'no'],
          ] as [string, string][],
          url: String(f.properties.url),
          credit: 'USGS',
          alert: m >= 6.5 ? 'strong' : undefined,
        };
      })
      .sort((a, b) => b.size - a.size),
  );
const G: Record<string, Kind> = { FL: 'flood', TC: 'storm', VO: 'volcano', DR: 'drought' };
export const gdacs = () =>
  json('https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP', 20, (j): Happening[] =>
    (j.features as any[]).flatMap((f) => {
      const p = f.properties,
        k = G[p?.eventtype as string];
      if (!k || f.geometry?.type !== 'Point' || p.iscurrent === 'false') return [];
      const [lon, lat] = f.geometry.coordinates as number[],
        lev = String(p.alertlevel ?? ''),
        sev = Number(p.severitydata?.severity ?? 0);
      return [
        {
          id: `g${p.eventtype}${p.eventid}`,
          kind: k,
          name: String(p.name || p.description),
          lat,
          lon,
          when: Date.parse(`${p.todate}Z`) || Date.now(),
          size: lev === 'Red' ? 1 : lev === 'Orange' ? 0.7 : 0.42,
          big: k === 'storm' && sev ? `Wind up to ${n0(sev)} km/h` : KINDS[k].name,
          facts: [
            ['Country', String(p.country || 'at sea')],
            ['Began', String(p.fromdate).slice(0, 10)],
            ['Alert level', lev || 'none'],
          ] as [string, string][],
          url: String(p.url?.report ?? 'https://www.gdacs.org/'),
          credit: 'GDACS',
          alert: lev === 'Red' || lev === 'Orange' ? lev.toLowerCase() : undefined,
        },
      ];
    }),
  );
const E: Record<string, Kind> = {
  severeStorms: 'storm',
  volcanoes: 'volcano',
  wildfires: 'fire',
  seaLakeIce: 'ice',
  floods: 'flood',
  drought: 'drought',
};
export const eonet = () =>
  json('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=500', 30, (j): Happening[] =>
    (j.events as any[]).flatMap((e) => {
      const k = E[e.categories?.[0]?.id as string],
        pts = (e.geometry as any[]).filter((g) => g.type === 'Point');
      if (!k || !pts.length) return [];
      const l = pts[pts.length - 1],
        mag = Number(l.magnitudeValue ?? 0),
        unit = String(l.magnitudeUnit ?? '');
      const track =
        pts.length > 1 && (k === 'storm' || k === 'ice')
          ? pts.map(
              (g) =>
                [g.coordinates[1], g.coordinates[0], Number(g.magnitudeValue ?? 0)] as [
                  number,
                  number,
                  number,
                ],
            )
          : undefined;
      return [
        {
          id: `e${e.id}`,
          kind: k,
          name: String(e.title),
          lat: Number(l.coordinates[1]),
          lon: Number(l.coordinates[0]),
          when: Date.parse(l.date),
          size: k === 'storm' ? Math.min(1, 0.4 + mag / 200) : k === 'fire' ? 0.25 : 0.4,
          big:
            k === 'storm' && mag
              ? `Wind ${n0(mag * 1.852)} km/h`
              : k === 'fire' && mag && unit === 'acres'
                ? `${n0(mag * 0.4047)} hectares burnt`
                : k === 'ice' && mag
                  ? `${n0(mag * 3.43)} km² of ice`
                  : KINDS[k].name,
          facts: [
            ['Began', String(pts[0].date).slice(0, 10)],
            ['Last seen', String(l.date).slice(0, 10)],
          ] as [string, string][],
          url: String(e.sources?.[0]?.url ?? 'https://eonet.gsfc.nasa.gov/'),
          credit: 'NASA EONET',
          track,
        },
      ];
    }),
  );
/** All sources together. The same storm from two lists is shown once. */
export async function happenings(): Promise<{ list: Happening[]; at: number; failed: string[] }> {
  const r = await Promise.allSettled([quakes(), gdacs(), eonet()]),
    failed: string[] = [],
    all: Happening[] = [];
  let at = Date.now();
  r.forEach((q, i) => {
    if (q.status === 'fulfilled') {
      at = Math.min(at, (q.value as Got<Happening[]>).at);
      for (const h of q.value.data) {
        const twin =
          h.kind !== 'quake' &&
          all.find(
            (o) =>
              o.kind === h.kind && Math.hypot(o.lat - h.lat, o.lon - h.lon) < (h.kind === 'storm' ? 4 : 0.6),
          );
        if (twin) {
          twin.track ??= h.track;
          continue;
        }
        all.push(h);
      }
    } else failed.push(['USGS', 'GDACS', 'NASA EONET'][i]);
  });
  return { list: all, at, failed };
}
const CODE: [number, string][] = [
  [0, 'clear sky'],
  [1, 'mostly clear'],
  [2, 'some clouds'],
  [3, 'cloudy'],
  [48, 'fog'],
  [57, 'drizzle'],
  [67, 'rain'],
  [77, 'snow'],
  [82, 'showers'],
  [86, 'snow showers'],
  [99, 'thunderstorm'],
];
export const weatherAt = (lat: number, lon: number) =>
  json(
    `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m,weather_code,pressure_msl`,
    15,
    (j) => {
      const c = j.current;
      return {
        t: Number(c.temperature_2m),
        rh: Number(c.relative_humidity_2m),
        rain: Number(c.precipitation),
        wind: Number(c.wind_speed_10m),
        gust: Number(c.wind_gusts_10m),
        hpa: Number(c.pressure_msl),
        sky: (CODE.find(([k]) => Number(c.weather_code) <= k) ?? CODE[3])[1],
        high: Number(j.elevation),
      };
    },
  );
/** Water in the nearest big river: the last week and the week to come, from a flood model. */
export const riverAt = (lat: number, lon: number) =>
  json(
    `https://flood-api.open-meteo.com/v1/flood?latitude=${lat.toFixed(2)}&longitude=${lon.toFixed(2)}&daily=river_discharge&past_days=7&forecast_days=8`,
    180,
    (j) => (j.daily?.river_discharge as (number | null)[] | undefined)?.map((v) => v ?? 0) ?? [],
  );
export const station = () =>
  json('https://api.wheretheiss.at/v1/satellites/25544', 0, (j) => ({
    lat: Number(j.latitude),
    lon: Number(j.longitude),
    km: Number(j.altitude),
    kmh: Number(j.velocity),
    light: j.visibility === 'daylight',
  }));
/** The point where the Sun stands overhead. */
export function sunAt(ms: number) {
  const d = ms / DAY - 10957.5,
    g = ((357.529 + 0.98560028 * d) * Math.PI) / 180,
    q = 280.459 + 0.98564736 * d,
    L = ((q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * Math.PI) / 180,
    e = 0.40909,
    dec = Math.asin(Math.sin(e) * Math.sin(L)),
    ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)),
    st = ((280.46062 + 360.98564737 * d) * Math.PI) / 180;
  let lon = ra - st;
  lon = Math.atan2(Math.sin(lon), Math.cos(lon));
  return { lat: dec, lon };
}
