// Reads one square of the open street map and builds its houses in 3D, off the main thread.
import earcut from 'three/src/extras/lib/earcut.js';

import { Pbf, layer, rings } from './mvt';

export interface CityAsk {
  id: number;
  url: string;
  z: number;
  x: number;
  y: number;
  low: boolean;
}
export interface CityName {
  name: string;
  lat: number;
  lon: number;
  kind: string;
  rank: number;
}
export interface CityData {
  id: number;
  ok: boolean;
  pos: Float32Array;
  map: Float32Array;
  high: Float32Array;
  wall: Float32Array;
  nor: Int8Array;
  col: Uint8Array;
  idx: Uint32Array;
  at: Float32Array;
  start: Uint32Array;
  c: [number, number, number];
  names: CityName[];
}

const PI = Math.PI;
const WANT = new Set(['building', 'place', 'mountain_peak', 'poi', 'water_name', 'park', 'aerodrome_label']);
const area = (r: number[]) => {
  let a = 0;
  for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
};
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const WALL: [number, number, number][] = [
    [214, 206, 192],
    [196, 186, 170],
    [222, 216, 208],
    [180, 160, 140],
    [168, 120, 96],
    [204, 190, 160],
    [186, 188, 190],
    [230, 224, 214],
  ],
  GLASS: [number, number, number][] = [
    [112, 134, 150],
    [138, 150, 158],
    [92, 112, 132],
    [160, 164, 166],
    [176, 160, 136],
  ];
const PAINT: Record<string, [number, number, number]> = {
  red: [176, 74, 60],
  white: [236, 234, 228],
  black: [44, 44, 48],
  grey: [140, 140, 140],
  gray: [140, 140, 140],
  silver: [186, 190, 194],
  brown: [128, 92, 68],
  beige: [220, 206, 178],
  yellow: [222, 196, 112],
  orange: [212, 138, 72],
  green: [96, 136, 96],
  blue: [84, 116, 160],
  tan: [206, 180, 142],
  cream: [238, 228, 204],
  maroon: [120, 48, 44],
  pink: [222, 172, 168],
  lightgrey: [204, 204, 204],
  darkgrey: [96, 96, 98],
  sandybrown: [220, 160, 104],
};
const hex = (s: unknown): [number, number, number] | null => {
  if (typeof s === 'string' && PAINT[s]) return PAINT[s];
  const m = typeof s === 'string' && /^#([0-9a-f]{6})$/i.exec(s);
  return m
    ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]
    : null;
};

async function make(a: CityAsk): Promise<CityData> {
  const none: CityData = {
    id: a.id,
    ok: false,
    pos: new Float32Array(0),
    map: new Float32Array(0),
    high: new Float32Array(0),
    wall: new Float32Array(0),
    nor: new Int8Array(0),
    col: new Uint8Array(0),
    idx: new Uint32Array(0),
    at: new Float32Array(0),
    start: new Uint32Array(0),
    c: [0, 0, 0],
    names: [],
  };
  let buf: ArrayBuffer | null = null;
  for (let k = 0; k < 2 && !buf; k++)
    try {
      const r = await fetch(a.url);
      if (r.status === 404 || r.status === 204) return { ...none, ok: true };
      if (r.ok) buf = await r.arrayBuffer();
    } catch {
      /* once more */
    }
  if (!buf) return none;
  const S = 2 ** a.z,
    lat = (v: number) => Math.atan(Math.sinh(PI * (1 - (2 * (a.y + v)) / S))),
    lon = (u: number) => ((a.x + u) / S) * 2 * PI - PI,
    on = (la: number, lo: number) => {
      const c = Math.cos(la);
      return [c * Math.sin(lo), Math.sin(la), c * Math.cos(lo)];
    },
    la0 = lat(0.5),
    lo0 = lon(0.5),
    C = on(la0, lo0) as [number, number, number],
    metre = (2 * PI * 6371000 * Math.cos(la0)) / S,
    E = [Math.cos(lo0), 0, -Math.sin(lo0)],
    N = [C[1] * E[2] - C[2] * E[1], C[2] * E[0] - C[0] * E[2], C[0] * E[1] - C[1] * E[0]];
  const pos: number[] = [],
    map: number[] = [],
    high: number[] = [],
    wall: number[] = [],
    nor: number[] = [],
    col: number[] = [],
    idx: number[] = [],
    at: number[] = [],
    start: number[] = [],
    names: CityName[] = [];
  let nv = 0;
  const q = new Pbf(new Uint8Array(buf));
  q.each((t) => {
    if (t !== 3) return false;
    const L = layer(q.bytes(), WANT),
      X = L.extent;
    if (L.name === 'building')
      for (const f of L.feats) {
        if (f.type !== 3 || f.tags.hide_3d) continue;
        const R = rings(f.geo);
        let top = Number(f.tags.render_height ?? 5),
          low = Number(f.tags.render_min_height ?? 0);
        if (top <= low) continue;
        for (let i = 0; i < R.length;) {
          const parts = [R[i++]];
          const sgn = Math.sign(area(parts[0]));
          while (i < R.length && Math.sign(area(R[i])) !== sgn) parts.push(R[i++]);
          const o = parts[0];
          if (o.length < 6) continue;
          let cx = 0,
            cy = 0;
          for (let k = 0; k < o.length; k += 2) {
            cx += o[k];
            cy += o[k + 1];
          }
          cx /= o.length / 2;
          cy /= o.length / 2;
          const m2 = Math.abs(area(o)) * (metre / X) ** 2;
          if (m2 < 12 || (a.low && m2 < 60 && top < 12)) continue;
          // No height is known for many houses. Then it follows from the size of the house.
          let h1 = top;
          const rnd = hash(Math.round(cx) + a.x, Math.round(cy) + a.y);
          if (top <= 5 && !low) h1 = m2 < 90 ? 3.5 + rnd * 2 : m2 < 400 ? 5 + rnd * 7 : 7 + rnd * 11;
          const paint = hex(f.tags.colour),
            c0 =
              paint ??
              (h1 > 60 ? GLASS[Math.floor(rnd * GLASS.length)] : WALL[Math.floor(rnd * WALL.length)]),
            sh = paint ? 1 : 0.86 + 0.2 * hash(cx, rnd),
            c = c0.map((v) => Math.min(255, v * sh)),
            kind = h1 - low < 2.6 ? 0 : h1 > 60 ? 2 : 1;
          start.push(nv);
          at.push(cx / X, cy / X);
          const push = (x: number, y: number, h: number, n: number[], u: number, v: number) => {
            const p = on(lat(y / X), lon(x / X));
            pos.push(p[0] - C[0], p[1] - C[1], p[2] - C[2]);
            map.push(x / X, y / X);
            high.push(h);
            wall.push(u, v);
            nor.push(n[0] * 127, n[1] * 127, n[2] * 127, kind * 40);
            col.push(c[0], c[1], c[2], rnd * 255);
            return nv++;
          };
          // The pyramids are the one place where straight walls would be plainly wrong
          if (h1 > 18 && m2 > 1800 && la0 > 0.5228 && la0 < 0.524 && lo0 > 0.5425 && lo0 < 0.544) {
            const top2 = h1,
              n2 = o.length;
            for (let k = 0; k < n2; k += 2) {
              const x0 = o[k],
                y0 = o[k + 1],
                x1 = o[(k + 2) % n2],
                y1 = o[(k + 3) % n2],
                dx = x1 - x0,
                dy = y1 - y0,
                l = Math.hypot(dx, dy) || 1,
                nn = [0, 1, 2].map(
                  (j) => (E[j] * (dy / l) * sgn + N[j] * (dx / l) * sgn) * 0.78 + C[j] * 0.62,
                );
              const a0 = push(x0, y0, -4, nn, -1, 0),
                a1 = push(x1, y1, -4, nn, -1, 0),
                a2 = push(cx, cy, top2, nn, -1, 0);
              idx.push(a0, a1, a2);
            }
            continue;
          }
          const flat: number[] = [],
            holes: number[] = [];
          for (const [k, r] of parts.entries()) {
            if (k) holes.push(flat.length / 2);
            flat.push(...r);
          }
          const T = earcut(flat, holes),
            b = nv;
          for (let k = 0; k < flat.length; k += 2) push(flat[k], flat[k + 1], h1, C, -1, h1);
          for (let k = 0; k < T.length; k += 3) idx.push(b + T[k], b + T[k + 1], b + T[k + 2]);
          const bot = low > 0 ? low : -14;
          for (const r of parts) {
            let along = 0;
            const n = r.length;
            for (let k = 0; k < n; k += 2) {
              const x0 = r[k],
                y0 = r[k + 1],
                x1 = r[(k + 2) % n],
                y1 = r[(k + 3) % n];
              if (x0 === x1 && y0 === y1) continue;
              const dx = ((x1 - x0) * metre) / X,
                dy = ((y1 - y0) * metre) / X,
                l = Math.hypot(dx, dy);
              if (
                (x0 <= 0 && x1 <= 0) ||
                (x0 >= X && x1 >= X) ||
                (y0 <= 0 && y1 <= 0) ||
                (y0 >= X && y1 >= X)
              ) {
                along += l;
                continue;
              }
              const ex = (dy / l) * sgn,
                ny = (dx / l) * sgn,
                nn = [0, 1, 2].map((j) => E[j] * ex + N[j] * ny),
                v0 = push(x0, y0, bot, nn, along, bot),
                v1 = push(x1, y1, bot, nn, along + l, bot),
                v2 = push(x0, y0, h1, nn, along, h1),
                v3 = push(x1, y1, h1, nn, along + l, h1);
              idx.push(v0, v1, v2, v2, v1, v3);
              along += l;
            }
          }
        }
      }
    else
      for (const f of L.feats) {
        const n = f.tags['name:en'] ?? f.tags['name:latin'] ?? f.tags.name;
        if (!n || f.type !== 1) continue;
        const g = rings(f.geo)[0];
        if (!g || g[0] < 0 || g[1] < 0 || g[0] >= X || g[1] >= X) continue;
        const k = String(f.tags.class ?? '');
        let rank = Number(f.tags.rank ?? 9);
        if (L.name === 'poi') {
          if (
            rank > 60 ||
            !/attraction|museum|castle|monument|stadium|zoo|college|place_of_worship|railway|park|theatre|town_hall|art_gallery|airport/.test(
              k,
            )
          )
            continue;
          rank = 20 + rank;
        } else if (L.name === 'mountain_peak') rank = 5;
        else if (L.name !== 'place') rank = 12;
        if (/island|country|state|province|continent/.test(k)) continue;
        names.push({
          name: String(n),
          lat: lat(g[1] / X) * 57.29578,
          lon: lon(g[0] / X) * 57.29578,
          kind: L.name === 'mountain_peak' ? 'peak' : L.name === 'place' ? k : L.name,
          rank,
        });
      }
    return true;
  });
  return {
    id: a.id,
    ok: true,
    pos: new Float32Array(pos),
    map: new Float32Array(map),
    high: new Float32Array(high),
    wall: new Float32Array(wall),
    nor: Int8Array.from(nor),
    col: Uint8Array.from(col),
    idx: new Uint32Array(idx),
    at: new Float32Array(at),
    start: new Uint32Array(start),
    c: C,
    names,
  };
}
self.onmessage = (e: MessageEvent<CityAsk>) => {
  void make(e.data)
    .catch((x) => {
      console.warn(x);
      return null;
    })
    .then((r) => {
      if (r)
        (self as unknown as Worker).postMessage(r, [
          r.pos.buffer,
          r.map.buffer,
          r.high.buffer,
          r.wall.buffer,
          r.nor.buffer,
          r.col.buffer,
          r.idx.buffer,
          r.at.buffer,
          r.start.buffer,
        ]);
      else (self as unknown as Worker).postMessage({ id: e.data.id, ok: false, names: [] });
    });
};
