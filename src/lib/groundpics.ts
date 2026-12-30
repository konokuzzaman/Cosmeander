import * as THREE from 'three';
import type { MapWorld } from '../data/mapplaces';
import { MAPS, grab, rowOf } from '../stages/map3d';
import { landAt } from './earthpics';
import { CUBIC } from './cubic';

const PI = Math.PI;
/** True pictures of the ground from public map servers, as a stack of sheets: a wide one, and finer ones around the place in the middle. */
export const PICS = 5;
interface Sheet {
  z: number;
  cx: number;
  cy: number;
  key: string;
  c: HTMLCanvasElement;
  t: THREE.CanvasTexture;
  got: number;
  k: number;
  dirty: boolean;
  at: number;
}
export class GroundPics {
  world: MapWorld | '' = '';
  private sheets: Sheet[] = [];
  private bits = new Map<string, { b: ImageBitmap | null | undefined; t: number }>();
  private clock = 0;
  private wait: { url: string; key: string }[] = [];
  private busy = 0;
  u = {
    tG: { value: [] as THREE.Texture[] },
    uGq: { value: Array.from({ length: PICS }, () => new THREE.Vector4()) },
    uGk: { value: new Array(PICS).fill(0) as number[] },
  };
  private make() {
    const S = this.N * 256;
    if (this.sheets.length) return;
    for (let i = 0; i < PICS; i++) {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      const t = new THREE.CanvasTexture(c);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      this.sheets.push({ z: -1, cx: 0, cy: 0, key: '', c, t, got: 0, k: 0, dirty: false, at: 0 });
    }
    this.u.tG.value = this.sheets.map((s) => s.t);
  }
  /** Textures must exist before the first picture is drawn. */
  constructor(private N = 4) {
    this.make();
  }
  /** Which world; an unknown one simply has no pictures. */
  open(id: string) {
    const w = id in MAPS && !['venus'].includes(id) ? (id as MapWorld) : '';
    if (w === this.world) return;
    this.world = w;
    this.bits.clear();
    this.wait = [];
    for (const s of this.sheets) {
      s.key = '';
      s.z = -1;
      s.k = s.got = 0;
    }
  }
  /** The part of the whole map, 0..1 each way, where a place lies. */
  static at(w: MapWorld, la: number, lo: number): [number, number] {
    const d = MAPS[w];
    const x = (lo + PI) / (2 * PI);
    return [x - Math.floor(x), rowOf(d, 0, la)];
  }
  /** Asks for sheets around a place, in radians. `fine` is the finest zoom that is worth having. */
  aim(la: number, lo: number, fine: number) {
    if (!this.world) return;
    this.la = la;
    this.lo = lo;
    const N = this.N,
      d = MAPS[this.world],
      [X, Y] = GroundPics.at(this.world, la, lo),
      top = Math.min(Math.round(fine), d.top),
      step = d.merc ? 2 : 1;
    this.sheets.forEach((s, i) => {
      const z = top - (PICS - 1 - i) * step,
        min = d.merc ? 2 : 1;
      if (z < min) {
        if (s.z !== -1) {
          s.z = -1;
          s.key = '';
          s.k = 0;
        }
        return;
      }
      const cols = d.merc ? 2 ** z : 2 ** (z + 1),
        rows = 2 ** z,
        cx = Math.round(X * cols - N / 2),
        cy = THREE.MathUtils.clamp(Math.round(Y * rows - N / 2), 0, Math.max(0, rows - N)),
        key = `${z}/${cx}/${cy}`;
      if (key === s.key) return;
      if (
        s.key &&
        s.z === z &&
        Math.abs(X * cols - N / 2 - s.cx) < 0.8 &&
        Math.abs(THREE.MathUtils.clamp(Y * rows - N / 2, 0, Math.max(0, rows - N)) - s.cy) < 0.8
      )
        return;
      if (s.z !== z) s.k = 0;
      Object.assign(s, { z, cx, cy, key, dirty: true, at: 0 });
      this.u.uGq.value[i].set(cols / N, -cx / N, rows / N, -cy / N);
      for (let y = 0; y < N; y++)
        for (let x = 0; x < N; x++) {
          const tx = (((cx + x) % cols) + cols) % cols,
            ty = cy + y;
          if (ty < 0 || ty >= rows) continue;
          const k = `${z}/${tx}/${ty}`,
            h = this.bits.get(k);
          if (h) {
            h.t = this.clock;
            continue;
          }
          this.bits.set(k, { b: undefined, t: this.clock });
          this.wait.push({ key: k, url: d.img(z, tx, ty, 'photo') });
        }
    });
  }
  /** Paints what has arrived, and lets it fade in. */
  update(dt: number) {
    this.clock += dt;
    if (!this.world) {
      this.u.uGk.value.fill(0);
      return;
    }
    while (this.busy < 10 && this.wait.length) {
      const w = this.wait.shift()!,
        own = this.world;
      if (!this.bits.has(w.key)) continue;
      if (!this.sheets.some((q) => w.key.startsWith(`${q.z}/`) && this.holds(q, w.key))) {
        this.bits.delete(w.key);
        continue;
      }
      this.busy++;
      void grab(w.url).then((b) => {
        this.busy--;
        if (this.world !== own) {
          b?.close();
          return;
        }
        const h = this.bits.get(w.key);
        if (h) h.b = b;
        else b?.close();
        for (const s of this.sheets) if (w.key.startsWith(`${s.z}/`)) s.dirty = true;
      });
    }
    if (this.bits.size > this.N * this.N * 5 + 160) {
      const old = [...this.bits]
        .filter(([, v]) => v.b !== undefined)
        .sort((a, b) => a[1].t - b[1].t)
        .slice(0, 60);
      for (const [k, v] of old) {
        if (this.sheets.some((s) => k.startsWith(`${s.z}/`) && this.holds(s, k))) continue;
        v.b?.close();
        this.bits.delete(k);
      }
    }
    let done = false;
    this.sheets.forEach((s, i) => {
      if (s.z >= 0 && s.dirty && !done && this.clock - s.at > 0.2) {
        this.paint(s, i);
        done = true;
      }
      s.k += ((s.z >= 0 && s.got >= 0.99 ? 1 : 0) - s.k) * (1 - Math.exp(-dt * 3));
      this.u.uGk.value[i] = s.k;
    });
  }
  private holds(s: Sheet, k: string) {
    const N = this.N,
      [, x, y] = k.split('/').map(Number),
      c = MAPS[this.world as MapWorld]?.merc ? 2 ** s.z : 2 ** (s.z + 1),
      u = (((x - s.cx) % c) + c) % c;
    return u < N && y >= s.cy && y < s.cy + N;
  }
  private paint(s: Sheet, i: number) {
    const N = this.N,
      S = N * 256,
      d = MAPS[this.world as MapWorld],
      q = s.c.getContext('2d')!,
      cols = d.merc ? 2 ** s.z : 2 ** (s.z + 1),
      T = S / N;
    s.dirty = false;
    s.at = this.clock;
    let ok = 0,
      all = 0;
    const up = this.sheets[i - 1];
    if (up && up.z >= 0) {
      const f = 2 ** (s.z - up.z),
        sx = (s.cx / f - up.cx) * T,
        sy = (s.cy / f - up.cy) * T,
        w = S / f;
      q.imageSmoothingQuality = 'high';
      q.drawImage(up.c, sx, sy, w, w, 0, 0, S, S);
    }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const tx = (((s.cx + x) % cols) + cols) % cols,
          h = this.bits.get(`${s.z}/${tx}/${s.cy + y}`);
        if (!h) continue;
        all++;
        if (h.b === undefined) continue;
        if (h.b) {
          q.drawImage(h.b, x * T, y * T, T, T);
          ok++;
        } else if (up && up.got > 0.5) ok++;
      }
    s.got = all ? ok / all : 0;
    s.t.needsUpdate = true;
  }
  /** A square of the real picture, north up, `m` metres wide around a place. Returns false while there is nothing good enough. */
  square(c: HTMLCanvasElement, la: number, lo: number, m: number) {
    if (!this.world) return false;
    const d = MAPS[this.world],
      [X, Y] = GroundPics.at(this.world, la, lo),
      g = c.getContext('2d')!,
      W = c.width,
      circ = 2 * PI * d.km * 1000,
      T = 256;
    let ok = false;
    g.imageSmoothingQuality = 'high';
    for (const s of this.sheets) {
      if (s.z < 0 || s.got < 0.9) continue;
      const cols = d.merc ? 2 ** s.z : 2 ** (s.z + 1),
        rows = 2 ** s.z,
        w = (m / (circ * Math.max(0.05, Math.cos(la)))) * cols * T,
        h = d.merc ? w : (m / (circ / 2)) * rows * T,
        x = (X * cols - s.cx) * T,
        y = (Y * rows - s.cy) * T,
        S = this.N * T;
      const k = W / w,
        l = W / h,
        sx = Math.max(0, x - w / 2),
        sy = Math.max(0, y - h / 2),
        ex = Math.min(S, x + w / 2),
        ey = Math.min(S, y + h / 2);
      if (ex - sx < 4 || ey - sy < 4) continue;
      if (!ok && (ex - sx < w * 0.98 || ey - sy < h * 0.98)) continue;
      g.drawImage(
        s.c,
        sx,
        sy,
        ex - sx,
        ey - sy,
        (sx - (x - w / 2)) * k,
        (sy - (y - h / 2)) * l,
        (ex - sx) * k,
        (ey - sy) * l,
      );
      ok = true;
    }
    return ok;
  }
  /** How much of the real picture is there, 0..1. */
  get here() {
    return Math.max(...this.u.uGk.value);
  }
  get credit() {
    if (!this.world || this.here <= 0.3) return '';
    const c = MAPS[this.world].credit,
      l = this.world === 'earth' ? landAt((this.la * 180) / PI, (this.lo * 180) / PI) : undefined;
    return (
      (c.length > 2
        ? c
            .slice(2)
            .filter((_, i) => i % 2 === 0)
            .join('')
        : c[0].split(';')[0]) + (l ? `; ${l.name}` : '')
    );
  }
  private la = 0;
  private lo = 0;
}
/** `pics(X, dx, dy, c)` lays the pictures over a colour. X is the place on the whole map; alpha says how much of the colour is a real picture. */
export const PICS_GLSL = /* glsl */ `${CUBIC}
uniform sampler2D tG[${PICS}]; uniform vec4 uGq[${PICS}]; uniform float uGk[${PICS}];
void sheet(sampler2D t,vec4 g,float k,vec2 X,vec2 dx,vec2 dy,inout vec4 c){ if(k<.01) return; vec2 q=X*g.xz+g.yw; vec2 m=min(q,1.-q); float e=min(m.x,m.y); if(e<=0.) return; vec2 a=dx*g.xz, b=dy*g.xz; float px=sqrt(length(a)*length(b))*float(textureSize(t,0).x); if(px>14.) return; vec3 s=px<.8?crisp(t,q,.9).rgb:textureGrad(t,q,a,b).rgb; float w=k*smoothstep(0.,.07,e)*smoothstep(14.,7.,px); c=vec4(mix(c.rgb,s,w),max(c.a,w)); }
vec4 pics(vec2 X,vec2 dx,vec2 dy,vec3 base){ vec4 c=vec4(base,0.); ${Array.from({ length: PICS }, (_, i) => `sheet(tG[${i}],uGq[${i}],uGk[${i}],X,dx,dy,c);`).join(' ')} return c; }
`;
