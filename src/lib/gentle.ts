import * as THREE from 'three';
import type { Stage } from './pipeline';

/** Sends pictures to the graphics card a little at a time, and lets shaders get ready beside the picture. New things that are not ready yet stay hidden for a moment, so that nothing ever has to wait for them. */
type Prog = { isReady(): boolean };
type Props = { get(o: object): { __webglTexture?: WebGLTexture; __version?: number; currentProgram?: Prog } };
type Img = { width: number; height: number; depth?: number };
interface Job {
  t: THREE.Texture;
  bits: ImageBitmap | null;
  done: () => void;
}
interface Wait {
  mask: number;
  mats: THREE.Material[];
  sent: boolean;
  asked: boolean;
  from: number;
  scene: THREE.Scene;
  cam: THREE.Camera;
}
const ROWS = 256;
class Gentle {
  private r!: THREE.WebGLRenderer;
  private queue: Job[] = [];
  private asked = new Map<THREE.Texture, Promise<void>>();
  private late = new Set<THREE.Texture>();
  private known = new WeakSet<object>();
  private full = new WeakSet<object>();
  private seen = new WeakSet<object>();
  private hidden = new Map<THREE.Object3D, Wait>();
  private now: { t: THREE.Texture; bits: ImageBitmap; y: number; gl: WebGLTexture; done: () => void } | null =
    null;
  start(r: THREE.WebGLRenderer) {
    this.r = r;
  }
  private props(o: object) {
    return (this.r.properties as unknown as Props).get(o);
  }
  private here(t: THREE.Texture) {
    const p = this.props(t);
    return !!p.__webglTexture && p.__version === t.version;
  }
  private plain(t: unknown): t is THREE.Texture {
    const x = t as THREE.Texture | null;
    return (
      !!x?.isTexture &&
      !x.isRenderTargetTexture &&
      !(x as THREE.VideoTexture).isVideoTexture &&
      !(x as THREE.CubeTexture).isCubeTexture &&
      !(x as THREE.CompressedTexture).isCompressedTexture
    );
  }
  private loaded(t: THREE.Texture) {
    const i = t.image as (Img & { complete?: boolean }) | null;
    return t.version > 0 && !!i?.width && i.complete !== false;
  }
  /** Sends a picture in the background. Colour space and wrapping must be set before. */
  send(t: THREE.Texture): Promise<void> {
    const k = this.asked.get(t);
    if (k) return k;
    if (!this.r || !this.plain(t) || !this.loaded(t) || this.here(t)) return Promise.resolve();
    const p = this.bits(t)
      .then(
        (bits) =>
          new Promise<void>((done) => {
            this.queue.push({ t, bits, done });
          }),
      )
      .finally(() => this.asked.delete(t));
    this.asked.set(t, p);
    return p;
  }
  /** Pictures from files are unpacked by a helper of the browser, not in the middle of a frame. */
  private async bits(t: THREE.Texture): Promise<ImageBitmap | null> {
    const i = t.image as unknown,
      max = this.r.capabilities.maxTextureSize;
    if (
      typeof HTMLImageElement === 'undefined' ||
      !(i instanceof HTMLImageElement) ||
      i.width > max ||
      i.height > max ||
      t.type !== THREE.UnsignedByteType ||
      t.format !== THREE.RGBAFormat ||
      t.premultiplyAlpha
    )
      return null;
    const how: ImageBitmapOptions = {
      imageOrientation: t.flipY ? 'flipY' : 'none',
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    };
    try {
      if (i.src.startsWith(location.origin) || i.src.startsWith('blob:')) {
        const r = await fetch(i.src);
        if (r.ok) {
          const b = await createImageBitmap(await r.blob(), how);
          if (b.width === i.width && b.height === i.height) return b;
          b.close();
        }
      }
    } catch {
      /* the other way, then */
    }
    try {
      await i.decode();
      return await createImageBitmap(i, how);
    } catch {
      return null;
    }
  }
  /** Makes room for a picture on the card, still empty. */
  private room(t: THREE.Texture) {
    const s = t.source as unknown as { dataReady: boolean };
    const g = this.r.getContext() as { generateMipmap?: unknown };
    s.dataReady = false;
    g.generateMipmap = () => {};
    try {
      this.r.initTexture(t);
    } finally {
      s.dataReady = true;
      delete g.generateMipmap;
    }
    return this.props(t).__webglTexture;
  }
  /** Work for one frame, up to `mb` megabytes of pictures and a few milliseconds of shaders. */
  tick(mb: number, ms: number) {
    for (const t of this.late)
      if (this.loaded(t)) {
        this.late.delete(t);
        if (this.here(t) || this.asked.has(t)) continue;
        const gl = this.room(t);
        if (gl)
          void this.bits(t).then((b) => {
            if (b) this.queue.push({ t, bits: b, done: () => {} });
            else t.needsUpdate = true;
          });
      }
    let left = mb;
    while (left > 0) {
      if (!this.now) {
        const j = this.queue[0];
        if (!j) break;
        const i = j.t.image as Img;
        if (!j.bits) {
          const size = (i.width * i.height * (i.depth ?? 1) * 4) / 1e6;
          if (size > left && left < mb) break;
          this.queue.shift();
          if (!this.here(j.t)) {
            this.r.initTexture(j.t);
            left -= size;
          }
          j.done();
          continue;
        }
        this.queue.shift();
        const gl = this.here(j.t) ? this.props(j.t).__webglTexture : this.room(j.t);
        if (!gl) {
          j.bits.close();
          j.done();
          continue;
        }
        this.now = { t: j.t, bits: j.bits, y: 0, gl, done: j.done };
      }
      left -= this.rows(left);
    }
    this.shaders(ms);
  }
  private rows(mb: number) {
    const b = this.now!,
      g = this.r.getContext() as WebGL2RenderingContext,
      st = this.r.state as unknown as {
        bindTexture(a: number, b: WebGLTexture | null): void;
        pixelStorei(a: number, v: unknown): void;
      },
      w = b.bits.width,
      h = b.bits.height;
    let used = 0;
    if (this.props(b.t).__webglTexture !== b.gl) {
      b.bits.close();
      this.now = null;
      b.done();
      return 0;
    } // it was put away again
    st.bindTexture(g.TEXTURE_2D, b.gl);
    st.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false);
    st.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    st.pixelStorei(g.UNPACK_ALIGNMENT, 4);
    st.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE);
    while (b.y < h && used < mb) {
      const n = Math.min(ROWS, h - b.y);
      st.pixelStorei(g.UNPACK_SKIP_ROWS, b.y);
      g.texSubImage2D(g.TEXTURE_2D, 0, 0, b.y, w, n, g.RGBA, g.UNSIGNED_BYTE, b.bits);
      b.y += n;
      used += (w * n * 4) / 1e6;
    }
    st.pixelStorei(g.UNPACK_SKIP_ROWS, 0);
    if (b.y >= h) {
      if (b.t.generateMipmaps) g.generateMipmap(g.TEXTURE_2D);
      b.bits.close();
      this.now = null;
      b.done();
    }
    return used;
  }
  private pics(m: THREE.Material) {
    const out: THREE.Texture[] = [],
      take = (v: unknown) => {
        if (!this.plain(v)) return;
        if (this.loaded(v)) {
          if (!this.here(v) || this.asked.has(v)) out.push(v);
        } else if (v.version === 0) this.late.add(v);
      };
    for (const v of Object.values(m)) take(v);
    const u = (m as THREE.ShaderMaterial).uniforms;
    if (u) for (const v of Object.values(u)) take(v?.value);
    return out;
  }
  private mats(o: THREE.Object3D) {
    const m = (o as THREE.Mesh).material;
    return m ? (Array.isArray(m) ? m : [m]) : null;
  }
  private rt: THREE.WebGLRenderTarget | null = null;
  /** Hidden things: ask for their shaders, and show those that are ready. */
  private shaders(ms: number) {
    if (!this.hidden.size) return;
    const r = this.r,
      t0 = performance.now(),
      was = r.getRenderTarget();
    let set = false;
    for (const [o, w] of this.hidden) {
      if (!w.asked) {
        if (performance.now() - t0 > ms) continue;
        if (!set) {
          r.setRenderTarget(this.rt);
          set = true;
        }
        this.compile(o, w.scene, w.cam);
        w.asked = true;
      }
      if (
        (w.sent && w.mats.every((m) => this.props(m).currentProgram?.isReady() ?? true)) ||
        performance.now() - w.from > 9000
      ) {
        for (const m of w.mats) {
          this.known.add(m);
          this.full.add(m);
        }
        this.seen.add(o);
        if (o.layers.mask === 0) o.layers.mask = w.mask;
        this.hidden.delete(o);
      }
    }
    if (set) r.setRenderTarget(was);
  }
  private compile(o: THREE.Object3D, scene: THREE.Scene, cam: THREE.Camera) {
    const kids = o.children,
      mask = o.layers.mask;
    o.children = [];
    o.layers.mask = 1;
    try {
      this.r.compile(o as unknown as THREE.Scene, cam, scene);
    } catch (e) {
      console.warn(e);
    } finally {
      o.children = kids;
      o.layers.mask = mask;
    }
  }
  /** Looks for things that are new in a scene and gets them ready. Returns how many are still on their way. */
  private guard(scene: THREE.Scene, cam: THREE.Camera, ms: number, fresh: boolean): number {
    let wait = 0;
    const r = this.r,
      t0 = performance.now(),
      was = r.getRenderTarget();
    let set = false;
    scene.traverseVisible((o) => {
      const M = this.mats(o);
      if (!M) return;
      if (this.hidden.has(o)) {
        wait++;
        return;
      }
      if (o.userData.now) return; // its own place already made sure that it is ready if (M.every((m) => this.full.has(m))) { this.seen.add(o); return; }
      for (const m of M as THREE.MeshPhysicalMaterial[])
        if (m.transmission > 0) {
          m.transmission = 0;
          m.transparent = true;
          m.opacity = 0.5;
          m.needsUpdate = true;
        } // small lenses that bend light would make the whole scene be drawn twice
      const pics = M.flatMap((m) => (this.full.has(m) ? [] : this.pics(m))),
        news = M.some((m) => !this.known.has(m));
      let asked = !news;
      if (news && performance.now() - t0 < ms) {
        if (!set) {
          r.setRenderTarget(this.rt);
          set = true;
        }
        this.compile(o, scene, cam);
        asked = true;
      }
      if (!fresh && this.seen.has(o)) {
        for (const m of M) {
          this.known.add(m);
          this.full.add(m);
        }
        for (const t of pics) void this.send(t);
        return;
      } // already on the screen: never hide it again
      if (asked && !pics.length && M.every((m) => this.props(m).currentProgram?.isReady() ?? true)) {
        for (const m of M) {
          this.known.add(m);
          this.full.add(m);
        }
        this.seen.add(o);
        return;
      }
      const w: Wait = {
        mask: o.layers.mask,
        mats: M,
        sent: !pics.length,
        asked,
        from: performance.now(),
        scene,
        cam,
      };
      this.hidden.set(o, w);
      o.layers.mask = 0;
      wait++;
      if (pics.length)
        void Promise.all(pics.map((t) => this.send(t))).then(() => {
          w.sent = true;
        });
    });
    if (set) r.setRenderTarget(was);
    return wait;
  }
  /** Everything a place draws: its scene, what is near, and the cabin around you. `fresh`: the place is not on the screen yet. */
  place(s: Stage, rt: THREE.WebGLRenderTarget, ms: number, fresh = false) {
    this.rt = rt;
    let n = this.guard(s.scene, s.camera, ms, fresh);
    for (const l of [s.near, s.overlay]) if (l) n += this.guard(l.scene as THREE.Scene, l.camera, ms, fresh);
    return n;
  }
  /** Pictures were put away: look at all materials again. */
  forget() {
    this.full = new WeakSet();
    this.seen = new WeakSet();
  }
  /** Things that are still hidden because they are not ready. */
  get waiting() {
    return this.hidden.size;
  }
  get busy() {
    return this.queue.length + this.hidden.size + (this.now ? 1 : 0);
  }
}
export const gentle = new Gentle();
