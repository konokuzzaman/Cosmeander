import * as THREE from 'three';
import type { MapWorld } from '../data/mapplaces';
import { MAPS, grab, rowOf } from '../stages/map3d';

const PI = Math.PI,
  N = 3,
  S = N * 256,
  { clamp } = THREE.MathUtils;
/** How many sheets, from wide to fine. */
export const SHEETS = 4;
interface Sheet {
  z: number;
  cx: number;
  cy: number;
  cols: number;
  rows: number;
  d: Float32Array | null;
  t: THREE.DataTexture;
  k: number;
  left: number;
  grid: (Float32Array | null)[];
}
/** The measured heights of the land around a place, from public elevation maps, as a stack of sheets. Everything is in km above or below that place. */
export class Heights {
  world: MapWorld | '' = '';
  private key = '';
  private run = 0;
  private sheets: Sheet[] = [];
  private made = false;
  base = 0;
  private la = 0;
  private lo = 0;
  u = {
    tHt: { value: [] as THREE.Texture[] },
    uHq: { value: Array.from({ length: SHEETS }, () => new THREE.Vector4()) },
    uHk: { value: new Array(SHEETS).fill(0) as number[] },
    uHr: { value: new THREE.Vector3() },
  };
  constructor() {
    for (let i = 0; i < SHEETS; i++) {
      const t = new THREE.DataTexture(new Uint16Array(4), 2, 2, THREE.RedFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      this.sheets.push({ z: -1, cx: 0, cy: 0, cols: 1, rows: 1, d: null, t, k: 0, left: 0, grid: [] });
    }
    this.u.tHt.value = this.sheets.map((s) => s.t);
  }
  /** Loads the land around a place, in degrees. Worlds without height maps stay smooth. */
  open(id: string, lat: number, lon: number) {
    const d = MAPS[id as MapWorld],
      w = d && d.demTop > 0 ? (id as MapWorld) : '',
      key = w ? `${w}/${lat.toFixed(3)}/${lon.toFixed(3)}` : '';
    if (key === this.key) return;
    this.key = key;
    this.world = w;
    this.made = false;
    this.base = 0;
    this.u.uHr.value.set(0, 0, 0);
    this.u.uHk.value.fill(0);
    const my = ++this.run;
    for (const s of this.sheets) {
      s.z = -1;
      s.k = 0;
      s.d = null;
    }
    if (!w) return;
    const la = (this.la = (lat * PI) / 180),
      lo = (this.lo = (lon * PI) / 180),
      X = (lo + PI) / (2 * PI) - Math.floor((lo + PI) / (2 * PI)),
      Y = rowOf(d, 0, la),
      top = d.demTop,
      step = d.merc ? 2 : 1;
    const Z = Array.from({ length: SHEETS }, (_, i) => top - (SHEETS - 1 - i) * step);
    this.sheets.forEach((s, i) => {
      const z = Z[i];
      if (z < 2) return;
      const cols = d.merc ? 2 ** z : 2 ** (z + 1),
        rows = 2 ** z,
        cx = Math.round(X * cols - N / 2),
        cy = clamp(Math.round(Y * rows - N / 2), 0, rows - N);
      Object.assign(s, { z, cx, cy, cols, rows, left: N * N, grid: new Array(N * N).fill(null) });
      this.u.uHq.value[i].set(cols / N, -cx / N, rows / N, -cy / N);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++)
          void this.tile(d.dem(z, (((cx + x) % cols) + cols) % cols, cy + y)).then((a) => {
            if (my !== this.run) return;
            s.grid[y * N + x] = a;
            if (--s.left === 0) this.join(i);
          });
    });
  }
  private async tile(url: string) {
    if (!url) return null;
    const b = await grab(url);
    if (!b) return null;
    const d = MAPS[this.world as MapWorld] ?? MAPS.earth,
      c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(b, 0, 0, 256, 256);
    b.close();
    const q = g.getImageData(0, 0, 256, 256).data,
      o = new Float32Array(65536);
    for (let i = 0; i < 65536; i++)
      o[i] = (q[i * 4 + 3] < 128 ? 0 : d.metres(q[i * 4], q[i * 4 + 1], q[i * 4 + 2])) / 1000;
    return o;
  }
  /** One sheet has arrived whole. */
  private join(i: number) {
    const s = this.sheets[i],
      d = MAPS[this.world as MapWorld];
    if (s.grid.filter(Boolean).length < N * N - 2) {
      s.z = -1;
      return;
    }
    let a = new Float32Array(S * S);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const g = s.grid[(y >> 8) * N + (x >> 8)];
        let v = g ? g[(y & 255) * 256 + (x & 255)] : 0;
        if (d.merc) v = Math.max(v, 0);
        a[y * S + x] = v;
      }
    s.grid = [];
    for (let n = 0; n < (d.soft ? (i === SHEETS - 1 ? 9 : 4) : 1); n++) a = soft(a);
    s.d = a;
    if (!this.made || i === SHEETS - 1) {
      const h = this.raw(this.la, this.lo);
      this.made = true;
      if (h !== this.base) {
        this.base = h;
        this.sheets.forEach((q, k) => q.d && this.send(k));
        return;
      }
    }
    this.send(i);
  }
  private send(i: number) {
    const s = this.sheets[i],
      a = s.d!,
      h = new Uint16Array(S * S),
      R = this.u.uHr.value;
    for (let k = 0; k < a.length; k++) {
      const v = a[k] - this.base;
      h[k] = THREE.DataUtils.toHalfFloat(v);
      if (v < R.x) R.x = v;
      if (v > R.y) R.y = v;
    }
    s.t.dispose();
    s.t.image = { data: h, width: S, height: S } as never;
    s.t.needsUpdate = true;
  }
  update(dt: number) {
    let any = 0;
    this.sheets.forEach((s, i) => {
      s.k += ((s.z >= 0 && s.d ? 1 : 0) - s.k) * (1 - Math.exp(-dt * 2.2));
      this.u.uHk.value[i] = s.k;
      any = Math.max(any, s.k);
    });
    this.u.uHr.value.z = any;
  }
  get on() {
    return this.u.uHr.value.z > 0.02;
  }
  /** Measured height at a place, in km above sea level (or the middle level of the world), in radians. */
  raw(la: number, lo: number) {
    if (!this.world) return 0;
    const d = MAPS[this.world],
      X = (lo + PI) / (2 * PI),
      Y = rowOf(d, 0, la);
    for (let i = SHEETS - 1; i >= 0; i--) {
      const s = this.sheets[i];
      if (!s.d || s.z < 0) continue;
      let u = X * s.cols - s.cx;
      u -= Math.round((u - N / 2) / s.cols) * s.cols;
      const v = Y * s.rows - s.cy;
      if (u < 0.02 || v < 0.02 || u > N - 0.02 || v > N - 0.02) continue;
      const x = clamp(u * 256 - 0.5, 0, S - 1.01),
        y = clamp(v * 256 - 0.5, 0, S - 1.01),
        a = Math.floor(x),
        b = Math.floor(y),
        f = x - a,
        g = y - b,
        q = s.d;
      return (
        (q[b * S + a] * (1 - f) + q[b * S + a + 1] * f) * (1 - g) +
        (q[(b + 1) * S + a] * (1 - f) + q[(b + 1) * S + a + 1] * f) * g
      );
    }
    return this.base;
  }
  /** The same, above the place that was opened. */
  at(la: number, lo: number) {
    return this.on ? (this.raw(la, lo) - this.base) * this.u.uHr.value.z : 0;
  }
}
function soft(a: Float32Array): Float32Array<ArrayBuffer> {
  const t = new Float32Array(a.length),
    o = new Float32Array(a.length);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      t[y * S + x] =
        (a[y * S + Math.max(x - 1, 0)] + 2 * a[y * S + x] + a[y * S + Math.min(x + 1, S - 1)]) / 4;
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      o[y * S + x] =
        (t[Math.max(y - 1, 0) * S + x] + 2 * t[y * S + x] + t[Math.min(y + 1, S - 1) * S + x]) / 4;
  return o;
}
/** `relief(X)`: height in km above the place at X, a spot on the whole map (0..1 each way). */
export const HEIGHTS_GLSL = /* glsl */ `
uniform sampler2D tHt[${SHEETS}]; uniform vec4 uHq[${SHEETS}]; uniform float uHk[${SHEETS}]; uniform vec3 uHr;
void hsheet(sampler2D t,vec4 g,float k,vec2 X,inout float h){ if(k<.01) return; vec2 q=X*g.xz+g.yw; vec2 m=min(q,1.-q); float e=min(m.x,m.y); if(e<=.002) return; h=mix(h,textureLod(t,q,0.).r,k*smoothstep(.002,.08,e)); }
float relief(vec2 X){ float h=0.; ${Array.from({ length: SHEETS }, (_, i) => `hsheet(tHt[${i}],uHq[${i}],uHk[${i}],X,h);`).join(' ')} return h; }
`;
