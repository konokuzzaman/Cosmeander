// Reads the squares of the open street map, which come packed as small binary files.
export class Pbf {
  p = 0;
  private v: DataView;
  constructor(
    private b: Uint8Array,
    private end = b.length,
  ) {
    this.v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  }
  int() {
    let r = 0,
      s = 1,
      c = 0;
    do {
      c = this.b[this.p++];
      r += (c & 127) * s;
      s *= 128;
    } while (c & 128);
    return r;
  }
  each(f: (tag: number, wire: number) => boolean | void) {
    while (this.p < this.end) {
      const k = this.int(),
        w = k & 7;
      if (f(k >> 3, w)) continue;
      if (w === 0) this.int();
      else if (w === 1) this.p += 8;
      else if (w === 5) this.p += 4;
      else if (w === 2) {
        const n = this.int();
        this.p += n;
      } else return;
    }
  }
  bytes() {
    const n = this.int(),
      s = this.b.subarray(this.p, this.p + n);
    this.p += n;
    return s;
  }
  text() {
    return new TextDecoder().decode(this.bytes());
  }
  list() {
    const q = new Pbf(this.bytes()),
      o: number[] = [];
    while (q.p < q.end) o.push(q.int());
    return o;
  }
  f32() {
    const r = this.v.getFloat32(this.p, true);
    this.p += 4;
    return r;
  }
  f64() {
    const r = this.v.getFloat64(this.p, true);
    this.p += 8;
    return r;
  }
}
export interface Feat {
  tags: Record<string, string | number | boolean>;
  type: number;
  geo: number[];
}
export function layer(b: Uint8Array, want: Set<string>): { name: string; extent: number; feats: Feat[] } {
  let name = '',
    extent = 4096;
  const raw: Uint8Array[] = [],
    keys: string[] = [],
    vals: (string | number | boolean)[] = [];
  const q = new Pbf(b);
  q.each((t, w) => {
    if (t === 1) name = q.text();
    else if (t === 2) raw.push(q.bytes());
    else if (t === 3) keys.push(q.text());
    else if (t === 4) {
      const v = new Pbf(q.bytes());
      let r: string | number | boolean = '';
      v.each((a) => {
        if (a === 1) r = v.text();
        else if (a === 2) r = v.f32();
        else if (a === 3) r = v.f64();
        else if (a === 4 || a === 5) r = v.int();
        else if (a === 6) {
          const n = v.int();
          r = n % 2 ? -(n + 1) / 2 : n / 2;
        } else if (a === 7) r = !!v.int();
        else return false;
        return true;
      });
      vals.push(r);
    } else if (t === 5 && w === 0) extent = q.int();
    else return false;
    return true;
  });
  if (!want.has(name)) return { name, extent, feats: [] };
  return {
    name,
    extent,
    feats: raw.map((r) => {
      const f: Feat = { tags: {}, type: 0, geo: [] },
        v = new Pbf(r);
      v.each((t) => {
        if (t === 2) {
          const l = v.list();
          for (let i = 0; i < l.length; i += 2) f.tags[keys[l[i]]] = vals[l[i + 1]];
        } else if (t === 3) f.type = v.int();
        else if (t === 4) f.geo = v.list();
        else return false;
        return true;
      });
      return f;
    }),
  };
}
export function rings(geo: number[]): number[][] {
  const out: number[][] = [];
  let x = 0,
    y = 0,
    i = 0,
    r: number[] = [];
  const z = (n: number) => (n >> 1) ^ -(n & 1);
  while (i < geo.length) {
    const c = geo[i] & 7,
      n = geo[i] >> 3;
    i++;
    if (c === 7) {
      if (r.length) out.push(r);
      r = [];
      continue;
    }
    for (let k = 0; k < n; k++) {
      x += z(geo[i++]);
      y += z(geo[i++]);
      if (c === 1) {
        if (r.length) out.push(r);
        r = [x, y];
      } else r.push(x, y);
    }
  }
  if (r.length) out.push(r);
  return out;
}
