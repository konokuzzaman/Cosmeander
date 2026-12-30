export const N = 1024;
export const SIZE = 8192; // metres
export const TILE_N = 512;
export const TILE_SIZE = 24; // metres
export const LIMIT = 3300; // how far from the landing point you can walk

/** Features of the Jezero site, in metres from the landing point. x = east, z = south. */
export const SITES = {
  delta: { x: -1720, z: -620 },
  butte: { x: -330, z: -720 },
  crater: { x: 640, z: 330 },
  dunes: { x: 520, z: -880 },
};

export interface TerrainData {
  kind: string;
  h: Float32Array<ArrayBuffer>;
  geo: Uint16Array<ArrayBuffer>; // half floats: slope x, slope z, height, 1
  mask: Uint8Array<ArrayBuffer>; // occlusion, dune, rock, brightness
}
/** Small repeating relief, shared by every world. */
export interface TileData {
  tile: Float32Array<ArrayBuffer>;
  rip: Float32Array<ArrayBuffer>;
  micro: Uint16Array<ArrayBuffer>;
  bumps: Uint16Array<ArrayBuffer>;
}

const WA = new Float64Array(4),
  WB = new Float64Array(4);
function weights(t: number, o: Float64Array) {
  const q = 1 - t,
    t2 = t * t,
    t3 = t2 * t;
  o[0] = (q * q * q) / 6;
  o[1] = (3 * t3 - 6 * t2 + 4) / 6;
  o[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6;
  o[3] = t3 / 6;
  return o;
}

/** CPU copy of exactly the surface the GPU draws, for walking on. */
export class Ground {
  constructor(
    private d: TerrainData,
    private t: TileData,
  ) {}

  macro(x: number, z: number): number {
    const gx = (x / SIZE + 0.5) * N - 0.5,
      gz = (z / SIZE + 0.5) * N - 0.5,
      i = Math.floor(gx),
      j = Math.floor(gz),
      f = gx - i,
      g = gz - j,
      h = this.d.h;
    const a = weights(f, WA),
      b = weights(g, WB);
    let s = 0;
    for (let n = 0; n < 4; n++) {
      const row = Math.min(N - 1, Math.max(0, j + n - 1)) * N;
      let r = 0;
      for (let m = 0; m < 4; m++) r += h[row + Math.min(N - 1, Math.max(0, i + m - 1))] * a[m];
      s += r * b[n];
    }
    return s;
  }
  mask(x: number, z: number, ch: 0 | 1 | 2 | 3): number {
    const i = Math.floor((x / SIZE + 0.5) * N),
      j = Math.floor((z / SIZE + 0.5) * N);
    return i < 0 || j < 0 || i >= N || j >= N ? 0 : this.d.mask[(j * N + i) * 4 + ch] / 255;
  }
  private bil(t: Float32Array, x: number, z: number) {
    const u = (x / TILE_SIZE) * TILE_N - 0.5,
      v = (z / TILE_SIZE) * TILE_N - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      f = u - i,
      g = v - j,
      w = (n: number) => ((n % TILE_N) + TILE_N) % TILE_N;
    const a = t[w(j) * TILE_N + w(i)],
      b = t[w(j) * TILE_N + w(i + 1)],
      c = t[w(j + 1) * TILE_N + w(i)],
      d = t[w(j + 1) * TILE_N + w(i + 1)];
    return (a + (b - a) * f) * (1 - g) + (c + (d - c) * f) * g;
  }
  height(x: number, z: number): number {
    const k = this.mask(x, z, 1);
    return (
      this.macro(x, z) +
      this.bil(this.t.tile, x, z) * 0.1 * (1 - k * 0.85) +
      this.bil(this.t.rip, x, z) * 0.075 * (0.15 + 0.85 * k)
    );
  }
  normal(x: number, z: number, e = 0.25): [number, number, number] {
    const dx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e),
      dz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e),
      l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  }
}

/** The river of the jungle: distance from its middle, and half its width, for a point. */
export function amazonRiver(x: number, z: number): [number, number] {
  const main = Math.abs(z + 235 + 70 * Math.sin(x / 300) + 26 * Math.sin(x / 95 + 1)) * 0.95,
    creek = Math.hypot(Math.max(0, z + 30), 0) + Math.abs(x - 78 - 20 * Math.sin(z / 38));
  return main - 58 < creek - 5 ? [main, 58] : [creek, 5];
}
/** The Great Wall: where it runs, and the height of the ridge it follows. */
export const wallZ = (x: number) =>
  46 * Math.sin(x / 190) + 90 * Math.sin(x / 520 + 0.4) - 35.05 + 14 * Math.sin(x / 71);
const rise = (x: number) =>
  62 * Math.sin(x / 330 + 0.2) + 95 * (1 - Math.cos(x / 900)) + 16 * Math.sin(x / 105) + 5 * Math.sin(x / 47);
export const wallY = (x: number) => rise(x) - rise(0);
