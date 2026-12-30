// Builds one square of a real city at the size it has: houses, streets, water and parks from the open street map. Lengths in metres, x to the east, z to the south.
import earcut from 'three/src/extras/lib/earcut.js';
import { Pbf, layer, rings } from './mvt';

export interface StreetAsk {
  id: number;
  url: string;
  x: number;
  y: number;
  ox: number;
  oy: number;
  scale: number;
  far: boolean;
  style: number;
}
export interface Mesh3 {
  pos: Float32Array;
  nor: Int8Array;
  uv: Float32Array;
  col: Uint8Array;
  ex: Float32Array;
  idx: Uint32Array;
}
export interface StreetData {
  id: number;
  ok: boolean;
  houses: Mesh3 | null;
  flat: {
    pos: Float32Array;
    uv: Float32Array;
    k: Float32Array;
    idx: Uint32Array;
    groups: [number, number, number][];
  } | null;
  edges: Float32Array;
  trees: Float32Array;
  lines: { w: number; major: number; p: Float32Array }[];
  names: { name: string; x: number; z: number; rank: number; kind: string }[];
  count: number;
}
const WANT = new Set([
  'building',
  'transportation',
  'transportation_name',
  'water',
  'waterway',
  'park',
  'landcover',
  'landuse',
  'poi',
]);
class F {
  a = new Float32Array(4096);
  n = 0;
  push(...v: number[]) {
    if (this.n + v.length > this.a.length) {
      const b = new Float32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    for (const x of v) this.a[this.n++] = x;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}
class U {
  a = new Uint32Array(4096);
  n = 0;
  push(...v: number[]) {
    if (this.n + v.length > this.a.length) {
      const b = new Uint32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    for (const x of v) this.a[this.n++] = x;
  }
  done() {
    return this.a.slice(0, this.n);
  }
}
const area = (r: number[]) => {
  let a = 0;
  for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1];
  return a / 2;
};
const hash = (a: number, b: number) => {
  const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
type C3 = [number, number, number];
/** Colours that are common for houses in different parts of the world. */
const WALLS: C3[][] = [
    [
      [206, 194, 172],
      [186, 172, 150],
      [214, 206, 192],
      [160, 104, 80],
      [146, 88, 66],
      [196, 180, 148],
      [176, 176, 174],
      [222, 214, 200],
    ],
    [
      [226, 214, 190],
      [218, 204, 176],
      [230, 222, 204],
      [208, 194, 166],
      [222, 210, 186],
    ],
    [
      [214, 198, 160],
      [198, 208, 196],
      [226, 212, 186],
      [206, 150, 120],
      [188, 200, 210],
      [222, 222, 214],
      [214, 184, 140],
      [176, 168, 156],
    ],
    [
      [214, 212, 206],
      [196, 196, 194],
      [226, 224, 218],
      [186, 176, 164],
      [204, 198, 186],
      [170, 172, 176],
    ],
    [
      [226, 208, 176],
      [218, 198, 162],
      [232, 220, 196],
      [210, 188, 150],
    ],
  ],
  GLASS: C3[] = [
    [96, 122, 140],
    [120, 138, 150],
    [78, 100, 122],
    [140, 150, 156],
    [150, 134, 112],
    [88, 118, 118],
  ];
const WIDE: Record<string, [number, number]> = {
  motorway: [20, 3],
  trunk: [18, 3],
  primary: [15, 3],
  secondary: [12.5, 2],
  tertiary: [10.5, 2],
  minor: [7.6, 1],
  service: [4.4, 0],
  track: [3, 0],
  path: [2.6, -1],
  pedestrian: [7, -1],
  busway: [7, 1],
};
const PAINT = (s: unknown): C3 | null => {
  const m = typeof s === 'string' && /^#([0-9a-f]{6})$/i.exec(s);
  return m
    ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)]
    : null;
};
async function make(a: StreetAsk): Promise<StreetData> {
  const none: StreetData = {
    id: a.id,
    ok: false,
    houses: null,
    flat: null,
    edges: new Float32Array(0),
    trees: new Float32Array(0),
    lines: [],
    names: [],
    count: 0,
  };
  let buf: ArrayBuffer | null = null;
  for (let k = 0; k < 3 && !buf; k++)
    try {
      const r = await fetch(a.url);
      if (r.status === 404 || r.status === 204) return { ...none, ok: true };
      if (r.ok) buf = await r.arrayBuffer();
    } catch {
      await new Promise((r) => setTimeout(r, 600));
    }
  if (!buf) return none;
  const pos = new F(),
    nor: number[] = [],
    uv = new F(),
    col: number[] = [],
    ex = new F(),
    idx = new U(),
    edges = new F(),
    trees = new F(),
    names: StreetData['names'] = [],
    lines: StreetData['lines'] = [];
  let nv = 0,
    count = 0;
  const T = a.scale,
    wx = (u: number) => (a.x - a.ox + u) * T,
    wz = (v: number) => (a.y - a.oy + v) * T,
    W = WALLS[a.style] ?? WALLS[0];
  // Flat things lie in layers: 0 grass, 1 wood, 2 water, 3 pavement, 4 paths, 5 small streets, 6 large streets, 7 rails
  const L: { pos: F; uv: F; k: F; idx: U; n: number }[] = Array.from({ length: 8 }, () => ({
    pos: new F(),
    uv: new F(),
    k: new F(),
    idx: new U(),
    n: 0,
  }));
  const poly = (l: number, R: number[][], X: number, seed: number) => {
    for (let i = 0; i < R.length;) {
      const parts = [R[i++]],
        sg = Math.sign(area(parts[0]));
      while (i < R.length && Math.sign(area(R[i])) !== sg) parts.push(R[i++]);
      if (parts[0].length < 6) continue;
      const flat: number[] = [],
        holes: number[] = [];
      for (const [k, r] of parts.entries()) {
        if (k) holes.push(flat.length / 2);
        for (const v of r) flat.push(v);
      }
      const t = earcut(flat, holes),
        q = L[l],
        b = q.n;
      for (let k = 0; k < flat.length; k += 2) {
        const x = wx(flat[k] / X),
          z = wz(flat[k + 1] / X);
        q.pos.push(x, 0, z);
        q.uv.push(0, 0);
        q.k.push(0, seed);
        q.n++;
      }
      for (const v of t) q.idx.push(b + v);
      if (a.far || l > 1) continue;
      let x0 = 1e9,
        x1 = -1e9,
        y0 = 1e9,
        y1 = -1e9;
      const o = parts[0];
      for (let k = 0; k < o.length; k += 2) {
        x0 = Math.min(x0, o[k]);
        x1 = Math.max(x1, o[k]);
        y0 = Math.min(y0, o[k + 1]);
        y1 = Math.max(y1, o[k + 1]);
      }
      x0 = Math.max(0, x0);
      y0 = Math.max(0, y0);
      x1 = Math.min(X, x1);
      y1 = Math.min(X, y1);
      const st = ((l ? 8.5 : 17) / T) * X;
      for (let gx = Math.ceil(x0 / st) * st; gx < x1 && trees.n < 48000; gx += st)
        for (let gy = Math.ceil(y0 / st) * st; gy < y1; gy += st) {
          const h = hash(gx, gy);
          if (h > (l ? 0.9 : 0.5)) continue;
          const px = gx + (hash(gy, gx) - 0.5) * st * 0.9,
            py = gy + (hash(gx + 3, gy) - 0.5) * st * 0.9;
          let inn = false;
          for (const r of parts)
            for (let k = 0, j = r.length - 2; k < r.length; j = k, k += 2)
              if (
                r[k + 1] > py !== r[j + 1] > py &&
                px < ((r[j] - r[k]) * (py - r[k + 1])) / (r[j + 1] - r[k + 1]) + r[k]
              )
                inn = !inn;
          if (inn) trees.push(wx(px / X), wz(py / X), 6 + h * 9, h);
        }
    }
  };
  const ribbon = (l: number, P: number[], half: number, kind: number) => {
    const q = L[l],
      n = P.length / 2;
    let len = 0;
    const all = (() => {
      let s = 0;
      for (let i = 1; i < n; i++) s += Math.hypot(P[i * 2] - P[i * 2 - 2], P[i * 2 + 1] - P[i * 2 - 1]);
      return s;
    })();
    for (let i = 0; i < n; i++) {
      const ax = i ? P[i * 2] - P[i * 2 - 2] : P[2] - P[0],
        az = i ? P[i * 2 + 1] - P[i * 2 - 1] : P[3] - P[1],
        bx = i < n - 1 ? P[i * 2 + 2] - P[i * 2] : ax,
        bz = i < n - 1 ? P[i * 2 + 3] - P[i * 2 + 1] : az,
        la = Math.hypot(ax, az) || 1,
        lb = Math.hypot(bx, bz) || 1;
      let nx = -(az / la + bz / lb),
        nz = ax / la + bx / lb;
      const m = Math.hypot(nx, nz) || 1;
      nx /= m;
      nz /= m;
      const c = Math.max(0.5, Math.abs((nx * -az + nz * ax) / la));
      if (i) len += la;
      const e = half / c,
        cap = i === 0 ? -half * 0.45 : i === n - 1 ? half * 0.45 : 0,
        dx = i === 0 ? ax / la : i === n - 1 ? ax / la : 0,
        dz = i === 0 ? az / la : i === n - 1 ? az / la : 0;
      q.pos.push(
        P[i * 2] + nx * e + dx * cap,
        0,
        P[i * 2 + 1] + nz * e + dz * cap,
        P[i * 2] - nx * e + dx * cap,
        0,
        P[i * 2 + 1] - nz * e + dz * cap,
      );
      q.uv.push(-half, len, half, len);
      q.k.push(kind, all, kind, all);
      q.n += 2;
      if (i) q.idx.push(q.n - 4, q.n - 2, q.n - 3, q.n - 3, q.n - 2, q.n - 1);
    }
  };
  const push = (
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    u: number,
    v: number,
    c: C3,
    seed: number,
    top: number,
    kind: number,
  ) => {
    pos.push(x, y, z);
    nor.push(nx * 127, ny * 127, nz * 127, 0);
    uv.push(u, v);
    col.push(c[0], c[1], c[2], seed * 255);
    ex.push(top, kind);
    return nv++;
  };
  const box = (x: number, z: number, y: number, w: number, d: number, t: number, an: number, c: C3) => {
    const cs = Math.cos(an),
      sn = Math.sin(an),
      P = [
        [-w, -d],
        [w, -d],
        [w, d],
        [-w, d],
      ].map(([p, q]) => [x + p * cs - q * sn, z + p * sn + q * cs]);
    for (let i = 0; i < 4; i++) {
      const A = P[i],
        B = P[(i + 1) % 4],
        l = Math.hypot(B[0] - A[0], B[1] - A[1]),
        nx = (B[1] - A[1]) / l,
        nz = -(B[0] - A[0]) / l,
        b = push(A[0], y, A[1], nx, 0, nz, 0, 0, c, 0.5, 0, 9);
      push(B[0], y, B[1], nx, 0, nz, 0, 0, c, 0.5, 0, 9);
      push(A[0], y + t, A[1], nx, 0, nz, 0, 0, c, 0.5, 0, 9);
      push(B[0], y + t, B[1], nx, 0, nz, 0, 0, c, 0.5, 0, 9);
      idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
    const b = nv;
    for (const p of P) push(p[0], y + t, p[1], 0, 1, 0, 0, 0, c, 0.5, 0, 9);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  const q = new Pbf(new Uint8Array(buf));
  q.each((t) => {
    if (t !== 3) return false;
    const Y = layer(q.bytes(), WANT),
      X = Y.extent;
    if (Y.name === 'building')
      for (const f of Y.feats) {
        if (f.type !== 3 || f.tags.hide_3d) continue;
        const R = rings(f.geo);
        const top = Number(f.tags.render_height ?? 5),
          low = Number(f.tags.render_min_height ?? 0);
        if (top <= low) continue;
        for (let i = 0; i < R.length;) {
          const parts = [R[i++]],
            sg = Math.sign(area(parts[0]));
          while (i < R.length && Math.sign(area(R[i])) !== sg) parts.push(R[i++]);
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
          if (cx < 0 || cy < 0 || cx >= X || cy >= X) continue;
          const m2 = Math.abs(area(o)) * (T / X) ** 2,
            rnd = hash(Math.round(cx) + a.x, Math.round(cy) + a.y);
          if (m2 < 9) continue;
          let h = top;
          if (top <= 5 && !low)
            h = m2 < 60 ? 3.4 + rnd * 1.5 : m2 < 160 ? 6 + rnd * 6 : m2 < 700 ? 9 + rnd * 12 : 8 + rnd * 12;
          if (a.far && h < 24 && m2 < 900) continue;
          count++;
          const own = PAINT(f.tags.colour),
            base =
              own ??
              (h > 70 && rnd < 0.75
                ? GLASS[Math.floor(rnd * 97) % GLASS.length]
                : W[Math.floor(rnd * 211) % W.length]),
            sh = 0.88 + 0.2 * hash(cx, rnd),
            c = base.map((v) => Math.min(255, v * sh)) as C3,
            kind =
              h - low < 2.6
                ? 8
                : h > 70 && rnd < 0.75
                  ? 3
                  : h > 26
                    ? hash(cy, cx) < 0.5
                      ? 2
                      : 1
                    : hash(cx, cy) < 0.18
                      ? 2
                      : 1,
            floors = Math.max(1, Math.round((h - 4.2) / 3.3)),
            fh = h > 7.5 ? (h - 4.2) / floors : 3.3;
          void fh;
          const flat: number[] = [],
            holes: number[] = [];
          for (const [k, r] of parts.entries()) {
            if (k) holes.push(flat.length / 2);
            for (const v of r) flat.push(v);
          }
          const tri = earcut(flat, holes),
            b = nv,
            rc: C3 = [118 + rnd * 46, 114 + rnd * 44, 108 + rnd * 40];
          for (let k = 0; k < flat.length; k += 2)
            push(
              wx(flat[k] / X),
              h,
              wz(flat[k + 1] / X),
              0,
              1,
              0,
              wx(flat[k] / X),
              wz(flat[k + 1] / X),
              rc,
              rnd,
              h,
              0,
            );
          for (let k = 0; k < tri.length; k += 3) {
            const p0 = tri[k] * 2,
              p1 = tri[k + 1] * 2,
              p2 = tri[k + 2] * 2,
              cr =
                (flat[p1] - flat[p0]) * (flat[p2 + 1] - flat[p0 + 1]) -
                (flat[p2] - flat[p0]) * (flat[p1 + 1] - flat[p0 + 1]);
            if (cr > 0) idx.push(b + tri[k], b + tri[k + 2], b + tri[k + 1]);
            else idx.push(b + tri[k], b + tri[k + 1], b + tri[k + 2]);
          }
          for (const r of parts) {
            let along = 0;
            const n = r.length;
            for (let k = 0; k < n; k += 2) {
              const x0 = wx(r[k] / X),
                z0 = wz(r[k + 1] / X),
                x1 = wx(r[(k + 2) % n] / X),
                z1 = wz(r[(k + 3) % n] / X),
                l = Math.hypot(x1 - x0, z1 - z0);
              if (l < 0.05) continue;
              const nx = ((z1 - z0) / l) * sg,
                nz = (-(x1 - x0) / l) * sg,
                up = h + (low ? 0 : 0.9),
                v0 = push(x0, low, z0, nx, 0, nz, along, low, c, rnd, h, kind),
                v1 = push(x1, low, z1, nx, 0, nz, along + l, low, c, rnd, h, kind),
                v2 = push(x0, up, z0, nx, 0, nz, along, up, c, rnd, h, kind),
                v3 = push(x1, up, z1, nx, 0, nz, along + l, up, c, rnd, h, kind);
              if (sg > 0) idx.push(v0, v2, v1, v1, v2, v3);
              else idx.push(v0, v1, v2, v1, v3, v2);
              if (!a.far && low < 2.5) edges.push(x0, z0, x1, z1);
              along += l;
            }
          }
          // What stands on a flat roof: stairs, tanks and machines
          if (!a.far && m2 > 110 && h > 7 && kind !== 8 && !low) {
            const e = (k: number) => hash(cx + k, cy - k),
              an = Math.atan2(wz(o[3] / X) - wz(o[1] / X), wx(o[2] / X) - wx(o[0] / X)),
              s = Math.sqrt(m2),
              n = 1 + Math.floor(e(1) * 3);
            for (let k = 0; k < n; k++) {
              const px = cx + ((e(k + 2) - 0.5) * s * 0.42 * X) / T,
                py = cy + ((e(k + 5) - 0.5) * s * 0.42 * X) / T;
              let inn = false;
              for (let u = 0, j = o.length - 2; u < o.length; j = u, u += 2)
                if (
                  o[u + 1] > py !== o[j + 1] > py &&
                  px < ((o[j] - o[u]) * (py - o[u + 1])) / (o[j + 1] - o[u + 1]) + o[u]
                )
                  inn = !inn;
              if (inn)
                box(
                  wx(px / X),
                  wz(py / X),
                  h,
                  0.8 + e(k + 8) * s * 0.07,
                  0.8 + e(k + 9) * s * 0.06,
                  1.2 + e(k + 11) * 2.2,
                  an,
                  e(k + 3) < 0.5 ? c : [150, 150, 148],
                );
            }
          }
        }
      }
    else if (Y.name === 'transportation')
      for (const f of Y.feats) {
        if (f.type !== 2) continue;
        const k = String(f.tags.class ?? ''),
          tun = f.tags.brunnel === 'tunnel';
        if (tun) continue;
        const w = /rail|transit/.test(k) ? null : WIDE[k.replace('_construction', '')];
        if (!w && !/^rail$/.test(k)) continue;
        if (a.far && (!w || w[1] < 2)) continue;
        for (const r of rings(f.geo)) {
          const P: number[] = [];
          for (let i = 0; i < r.length; i += 2) {
            const x = wx(r[i] / X),
              z = wz(r[i + 1] / X),
              n = P.length;
            if (n && Math.hypot(P[n - 2] - x, P[n - 1] - z) < 0.6) continue;
            P.push(x, z);
          }
          if (P.length < 4) continue;
          if (!w) {
            ribbon(7, P, 1.6, 0);
            continue;
          }
          const half = (w[0] / 2) * (f.tags.oneway ? 0.78 : 1);
          if (w[1] > 0) {
            ribbon(3, P, half + (w[1] > 1 ? 3.4 : 2.3), 0);
            lines.push({ w: half * 2, major: w[1], p: new Float32Array(P) });
          }
          ribbon(w[1] < 0 ? 4 : w[1] < 2 ? 5 : 6, P, half, f.tags.oneway ? w[1] + 10 : w[1]);
          if (w[1] > 0 && !a.far) {
            let d = 6 + hash(P[0], P[1]) * 10;
            for (let i = 2; i < P.length; i += 2) {
              const dx = P[i] - P[i - 2],
                dz = P[i + 1] - P[i - 1],
                l = Math.hypot(dx, dz);
              while (d < l) {
                const s = hash(Math.round(P[i - 2] + d), Math.round(P[i - 1]));
                for (const g of [-1, 1])
                  if (hash(s * 91 + g, d) < 0.42)
                    trees.push(
                      P[i - 2] + (dx / l) * d - (dz / l) * g * (half + 1.5),
                      P[i - 1] + (dz / l) * d + (dx / l) * g * (half + 1.5),
                      5.5 + s * 4,
                      s + 2,
                    );
                d += 13;
              }
              d -= l;
            }
          }
        }
      }
    else if (Y.name === 'water') {
      for (const f of Y.feats) if (f.type === 3 && f.tags.brunnel !== 'tunnel') poly(2, rings(f.geo), X, 0);
    } else if (Y.name === 'waterway') {
      for (const f of Y.feats)
        if (f.type === 2 && f.tags.brunnel !== 'tunnel')
          for (const r of rings(f.geo)) {
            const P: number[] = [];
            for (let i = 0; i < r.length; i += 2) P.push(wx(r[i] / X), wz(r[i + 1] / X));
            if (P.length >= 4) ribbon(2, P, f.tags.class === 'river' ? 9 : 2.5, 0);
          }
    } else if (Y.name === 'park' || Y.name === 'landcover' || Y.name === 'landuse') {
      for (const f of Y.feats) {
        if (f.type !== 3) continue;
        const k = `${f.tags.class ?? ''} ${f.tags.subclass ?? ''}`;
        if (
          Y.name === 'landuse'
            ? /cemetery|pitch|playground|stadium/.test(k)
            : Y.name === 'park' || /grass|wood|farmland|wetland/.test(k)
        )
          poly(/wood|forest/.test(k) ? 1 : 0, rings(f.geo), X, 1);
      }
    } else if (!a.far)
      for (const f of Y.feats) {
        const n = f.tags['name:en'] ?? f.tags['name:latin'] ?? f.tags.name;
        if (!n) continue;
        const g = rings(f.geo)[0];
        if (!g) continue;
        const m = Y.name === 'poi' ? 0 : Math.floor(g.length / 4) * 2;
        if (g[m] < 0 || g[m + 1] < 0 || g[m] >= X || g[m + 1] >= X) continue;
        if (Y.name === 'poi') {
          const k = String(f.tags.class ?? ''),
            rank = Number(f.tags.rank ?? 99);
          if (
            rank > 25 &&
            !/attraction|museum|castle|monument|stadium|college|place_of_worship|railway|theatre|town_hall|art_gallery/.test(
              k,
            )
          )
            continue;
          names.push({ name: String(n), x: wx(g[m] / X), z: wz(g[m + 1] / X), rank, kind: 'poi' });
        } else names.push({ name: String(n), x: wx(g[m] / X), z: wz(g[m + 1] / X), rank: 50, kind: 'road' });
      }
    return true;
  });
  const fp = new F(),
    fu = new F(),
    fk = new F(),
    fi = new U(),
    groups: [number, number, number][] = [];
  let base = 0;
  L.forEach((l, i) => {
    if (!l.idx.n) return;
    groups.push([fi.n, l.idx.n, i]);
    const P = l.pos.done(),
      Q = l.uv.done(),
      K = l.k.done(),
      I = l.idx.done();
    for (let k = 0; k < P.length; k++) fp.push(P[k]);
    for (let k = 0; k < Q.length; k++) {
      fu.push(Q[k]);
      fk.push(K[k]);
    }
    for (let k = 0; k < I.length; k++) fi.push(I[k] + base);
    base += l.n;
  });
  return {
    id: a.id,
    ok: true,
    houses: nv
      ? {
          pos: pos.done(),
          nor: Int8Array.from(nor),
          uv: uv.done(),
          col: Uint8Array.from(col),
          ex: ex.done(),
          idx: idx.done(),
        }
      : null,
    flat: { pos: fp.done(), uv: fu.done(), k: fk.done(), idx: fi.done(), groups },
    edges: edges.done(),
    trees: trees.done(),
    lines,
    names,
    count,
  };
}
self.onmessage = (e: MessageEvent<StreetAsk>) => {
  void make(e.data)
    .catch((x) => {
      console.warn(x);
      return null;
    })
    .then((r) => {
      const out = r ?? {
        id: e.data.id,
        ok: false,
        houses: null,
        flat: null,
        edges: new Float32Array(0),
        trees: new Float32Array(0),
        lines: [],
        names: [],
        count: 0,
      };
      const T: ArrayBuffer[] = [];
      if (out.houses) for (const v of Object.values(out.houses)) T.push(v.buffer as ArrayBuffer);
      (self as unknown as Worker).postMessage(out, T);
    });
};
