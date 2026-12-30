/** Photos of the Earth from above that anybody may use, without an account or a key.
 *  The whole world: Sentinel-2 cloudless 2024 by EOX, about ten metres a dot. It is much clearer than the one of 2016, but CC BY-NC-SA 4.0:
 *  only for a site that earns no money. With FREE = true the older one is used, which is CC BY 4.0 and open for every use.
 *  Some countries give their own sharp air photos to everybody. There the map can go much nearer. */
type Box = [number, number, number, number];
interface Land {
  id: string;
  name: string;
  link: string;
  /** Finest square. */ top: number;
  /** Metres of ground in one dot of it, at the equator. */ dot: number;
  /** Makes its colours fit those of the world photo: factor and power for red, green and blue. */ tone: number[];
  url: (z: number, x: number, y: number) => string;
  /** Borders, roughly: longitude, latitude. */ edge: number[];
  boxes?: Box[];
}
const WORLD = 14,
  FROM = 13,
  WORLD_DOT = 6.5,
  FREE = false;
const world = (y: string, z: number, a: number, b: number) =>
  `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless${y}_3857/default/g/${z}/${b}/${a}.jpg`;
const LANDS: Land[] = [
  {
    id: 'ch',
    name: '© swisstopo',
    link: 'https://www.swisstopo.admin.ch',
    top: 18,
    dot: 0.6,
    tone: [1.323, 1.518, 1.266, 1.415, 1.164, 1.431],
    url: (z, x, y) =>
      `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/${z}/${x}/${y}.jpeg`,
    edge: [
      6, 46.15, 6.1, 46.6, 7, 47.35, 7.6, 47.55, 8.6, 47.75, 9.5, 47.5, 9.6, 47.05, 10.4, 46.9, 10.4, 46.6,
      10.1, 46.3, 9.3, 46.35, 9, 45.9, 8.5, 46.1, 7.9, 45.95, 7, 45.9, 6.8, 46.35,
    ],
  },
  {
    id: 'nl',
    name: 'Beeldmateriaal.nl by way of PDOK, CC BY 4.0',
    link: 'https://www.beeldmateriaal.nl',
    top: 18,
    dot: 0.6,
    tone: [1.309, 1.435, 1.265, 1.384, 1.159, 1.477],
    url: (z, x, y) =>
      `https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/${z}/${x}/${y}.jpeg`,
    edge: [
      3.4, 51.4, 4.9, 51.45, 5.7, 50.8, 6.05, 50.8, 6.1, 51.8, 6.9, 52, 7, 52.7, 7.15, 53.3, 6.1, 53.5, 4.7,
      53.1, 4, 51.95,
    ],
  },
  {
    id: 'fr',
    name: 'IGN France, Licence Ouverte',
    link: 'https://www.ign.fr',
    top: 18,
    dot: 0.6,
    tone: [1.149, 1.453, 1.151, 1.381, 0.96, 1.444],
    url: (z, x, y) =>
      `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&FORMAT=image/jpeg&TILEMATRIXSET=PM&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`,
    edge: [
      -5.2, 48.7, -1.9, 49.8, 1.4, 50.2, 1.6, 51, 2.5, 51.05, 4.1, 50, 5.8, 49.5, 8.1, 48.95, 7.55, 47.6, 6.9,
      47.3, 6.1, 46.5, 6.1, 46.2, 6.8, 46.4, 7, 45.9, 6.7, 45.1, 7.6, 44.1, 7.5, 43.75, 6.4, 43, 4.5, 43.3,
      3.1, 43, 3.15, 42.45, 1.7, 42.45, -1.7, 43.3, -1.3, 44.6, -2.3, 46.9, -4.8, 47.8,
    ],
    boxes: [[8.5, 41.3, 9.6, 43.05]],
  },
  {
    id: 'es',
    name: 'PNOA, CC BY 4.0 scne.es',
    link: 'https://www.scne.es',
    top: 18,
    dot: 0.6,
    tone: [1.348, 1.546, 1.344, 1.56, 1.504, 1.578],
    url: (z, x, y) =>
      `https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&format=image/jpeg&tilematrixset=GoogleMapsCompatible&tilematrix=${z}&tilerow=${y}&tilecol=${x}`,
    edge: [
      -9.3, 43.8, -1.8, 43.4, 0.7, 42.7, 3.35, 42.4, 3.25, 41.85, 2.2, 41.2, 1, 40.95, 0.95, 40.6, 0.2, 39.9,
      0.35, 38.7, -0.55, 37.5, -2, 36.6, -5.6, 35.95, -6.5, 36.55, -7.4, 37.15, -7, 38.2, -7.3, 39.5, -6.9,
      41, -8.2, 41.85, -8.9, 41.9,
    ],
    boxes: [
      [-18.2, 27.6, -13.4, 29.5],
      [1.1, 38.6, 4.4, 40.1],
    ],
  },
  {
    id: 'jp',
    name: 'Geospatial Information Authority of Japan',
    link: 'https://maps.gsi.go.jp/development/ichiran.html',
    top: 18,
    dot: 0.8,
    tone: [1.329, 1.68, 1.151, 1.523, 1.063, 1.649],
    url: (z, x, y) => `https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/${z}/${x}/${y}.jpg`,
    edge: [
      129.3, 32, 130.2, 31, 131.2, 31, 132.5, 32.7, 136, 33.4, 139, 34.5, 141, 35, 141.2, 37, 142.2, 39.5,
      141.7, 41.5, 143.3, 41.9, 145.8, 43.3, 145.4, 44.4, 142, 45.6, 141.2, 45.4, 139.6, 42.5, 139.7, 39,
      138.3, 38.4, 136.5, 37.6, 135.5, 35.8, 132.5, 35.7, 130.8, 34.6, 129.4, 33.5,
    ],
    boxes: [[127.5, 26, 128.4, 27]],
  },
  {
    id: 'us',
    name: 'USDA, USGS The National Map: Orthoimagery',
    link: 'https://www.usgs.gov/programs/national-geospatial-program/national-map',
    top: 16,
    dot: 2.39,
    tone: [1.17, 1.576, 1.112, 1.587, 1.043, 1.655],
    url: (z, x, y) =>
      `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`,
    edge: [
      -124.7, 48.3, -122.8, 48.95, -95.2, 48.95, -94.6, 48.6, -92, 48.2, -89.6, 47.95, -88, 48.1, -84.9, 46.6,
      -83.6, 45.9, -82.5, 45.2, -82.5, 43, -83.1, 42.2, -82.4, 41.7, -79, 42.75, -79, 43.2, -76.8, 43.55, -75,
      44.9, -71.5, 44.95, -70.9, 45.3, -70.2, 46.2, -69.2, 47.35, -68.2, 47.3, -67.85, 45.8, -67, 44.8, -69.8,
      43.6, -70.3, 42.6, -69.8, 41.3, -71.8, 40.9, -73.6, 40.3, -74, 38.8, -75.2, 35.1, -79, 33.2, -80.8,
      31.5, -80, 27, -80, 25, -81.9, 24.5, -83, 27.6, -83.3, 29.4, -85.4, 29.5, -89, 28.9, -94, 29.3, -97,
      27.5, -97.2, 26, -99.2, 26.5, -100.4, 28.6, -101.4, 29.85, -102.6, 29.85, -103.1, 29.1, -104.6, 29.7,
      -106.4, 31.85, -111, 31.4, -114.7, 32.6, -117, 32.6, -118.6, 33.5, -120.8, 34.4, -122.2, 36.2, -123.9,
      38.9, -124.5, 40.4, -124.3, 43, -124.2, 46.2,
    ],
    boxes: [[-160.4, 18.8, -154.7, 22.3]],
  },
];
const inside = (l: Land, lon: number, lat: number) => {
  if (l.boxes?.some((b) => lon > b[0] && lat > b[1] && lon < b[2] && lat < b[3])) return true;
  const e = l.edge;
  let on = false;
  for (let i = 0, j = e.length - 2; i < e.length; j = i, i += 2) {
    const x = e[i],
      y = e[i + 1],
      u = e[j],
      v = e[j + 1];
    if (y > lat !== v > lat && lon < ((u - x) * (lat - y)) / (v - y) + x) on = !on;
  }
  return on;
};
/** The country whose own sharp photos are used at a place, in degrees. */
export const landAt = (lat: number, lon: number) =>
  LANDS.find((l) => inside(l, ((((lon + 180) % 360) + 360) % 360) - 180, lat));
/** How near the eye may come, in km: where one dot of the photo is about as large as one dot of the screen. Nearer, everything turns to a blur. */
export const nearAt = (lat: number, lon: number) =>
  (landAt(lat, lon)?.dot ?? WORLD_DOT) *
  Math.max(0.2, Math.cos((lat * Math.PI) / 180)) *
  Math.min(1300, Math.max(600, innerHeight)) *
  0.0013;
/** Addresses for one square of the map, the best one first, parted by a space. Empty: there is nothing finer here, so the coarser picture stays. */
export function earthPhoto(z: number, x: number, y: number) {
  const n = 2 ** z,
    a: string[] = [],
    l =
      z >= FROM
        ? landAt(
            (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n))) * 180) / Math.PI,
            ((x + 0.5) / n) * 360 - 180,
          )
        : undefined;
  if (l && z <= l.top && (z >= 14 || l.id !== 'jp')) a.push(l.url(z, x, y));
  if (z <= WORLD) {
    a.push(worldPhoto(z, x, y));
  } else if (z <= WORLD + 2) a.push(`sharper:${z}/${x}/${y}`);
  return a.join(' ');
}
export const PHOTO_TOP = 18;
/** The world photo alone, as raw material for the finer squares. */
export const worldPhoto = (z: number, x: number, y: number) => world(FREE ? '' : '-2024', z, x, y);
/** Does this address belong to one of the countries? */
export const isLand = (url: string) =>
  LANDS.some((l) => url.startsWith(l.url(0, 0, 0).split(/[?]|\/0\/0/)[0]));
/** Behind a border or out at sea these services send a white or black square. Such a picture is no picture. */
let eye: CanvasRenderingContext2D | null = null;
export function empty(b: ImageBitmap) {
  eye ??= Object.assign(document.createElement('canvas'), { width: 16, height: 16 }).getContext('2d', {
    willReadFrequently: true,
  })!;
  eye.clearRect(0, 0, 16, 16);
  eye.drawImage(b, 0, 0, 16, 16);
  const d = eye.getImageData(0, 0, 16, 16).data;
  let k = 0;
  for (let i = 0; i < d.length; i += 4) {
    const s = d[i] + d[i + 1] + d[i + 2];
    if (s >= 762 || s <= 3 || d[i + 3] < 128) k++;
  }
  return k > 24;
}
const WORLD_TONE = [1.06, 0.8, 1.06, 0.8, 1.06, 0.8],
  tables = new Map<number[], Uint8Array[]>();
let desk: CanvasRenderingContext2D | null = null;
/** Every service has its own light. Side by side that gives squares of different brightness, so all photos are brought to one look. */
export function sameLook(b: ImageBitmap, url: string): Promise<ImageBitmap> {
  const l = LANDS.find((q) => url.startsWith(q.url(0, 0, 0).split(/[?]|\/0\/0/)[0])),
    t = l ? l.tone : url.startsWith('sharper:') || url.includes('s2cloudless') ? WORLD_TONE : null;
  if (!t) return Promise.resolve(b);
  let T = tables.get(t);
  if (!T) {
    T = [0, 1, 2].map((c) =>
      Uint8Array.from({ length: 256 }, (_, i) =>
        Math.min(255, Math.round(255 * t[c * 2] * (i / 255) ** t[c * 2 + 1])),
      ),
    );
    tables.set(t, T);
  }
  desk ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const w = b.width,
    h = b.height;
  if (desk.canvas.width !== w || desk.canvas.height !== h) {
    desk.canvas.width = w;
    desk.canvas.height = h;
  }
  desk.drawImage(b, 0, 0);
  b.close();
  const p = desk.getImageData(0, 0, w, h),
    d = p.data,
    [R, G, B] = T;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = R[d[i]];
    d[i + 1] = G[d[i + 1]];
    d[i + 2] = B[d[i + 2]];
  }
  return createImageBitmap(p);
}
