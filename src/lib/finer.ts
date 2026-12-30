/** Finer photos of the ground where nobody gives away sharper ones: the squares of zoom 14 are made four times finer by a small neural network, and cut into the squares of zoom 15 and 16.
 *  It makes edges crisp. It cannot know what the camera did not see. */
const PAD = 12,
  S = 256 + PAD * 2,
  Z = 14,
  KEEP = 28;
type Fetch = (z: number, x: number, y: number) => Promise<ImageBitmap | null>;
let worker: Worker | null = null,
  ready: Promise<boolean> | null = null,
  next = 0;
const asked = new Map<number, (b: ImageBitmap | null) => void>(),
  raw = new Map<string, Promise<ImageBitmap | null>>(),
  fine = new Map<string, Promise<ImageBitmap | null>>();
/** How long one square takes, in thousandths of a second. -1: this computer does without. */
export const upscaler = { ms: 0, on: true, force: false };
function begin() {
  return (ready ??= new Promise<boolean>((ok) => {
    if (typeof OffscreenCanvas === 'undefined' || typeof Worker === 'undefined') {
      upscaler.ms = -1;
      ok(false);
      return;
    }
    const w = (worker = new Worker(new URL('./finer.worker.ts', import.meta.url), { type: 'module' })),
      end = () => {
        upscaler.ms = -1;
        for (const f of asked.values()) f(null);
        asked.clear();
        ok(false);
      };
    w.onmessage = (e: MessageEvent<{ ms?: number; id?: number; pic?: ImageBitmap | null }>) => {
      const m = e.data;
      if (m.ms !== undefined) {
        upscaler.ms = m.ms;
        if (m.ms < 0) {
          end();
          w.terminate();
        } else ok(true);
        return;
      }
      asked.get(m.id!)?.(m.pic ?? null);
      asked.delete(m.id!);
    };
    w.onerror = end;
    w.postMessage({ url: new URL('./data/finer.bin', document.baseURI).href, force: upscaler.force });
  }));
}
function keep(
  m: Map<string, Promise<ImageBitmap | null>>,
  k: string,
  n: number,
  make: () => Promise<ImageBitmap | null>,
) {
  let p = m.get(k);
  if (p) {
    m.delete(k);
    m.set(k, p);
    return p;
  }
  p = make().catch(() => null);
  m.set(k, p);
  const own = p;
  void own.then((b) => {
    if (!b && m.get(k) === own) m.delete(k);
  });
  /* a failure is not kept */ while (m.size > n) {
    const [o, q] = m.entries().next().value!;
    m.delete(o);
    void q.then((b) => setTimeout(() => b?.close(), 4000));
  }
  return p;
}
async function whole(x: number, y: number, get: Fetch) {
  const n = 2 ** Z,
    one = (a: number, b: number) =>
      b < 0 || b >= n
        ? Promise.resolve(null)
        : keep(raw, `${(a + n) % n}/${b}`, 160, () => get(Z, (a + n) % n, b)),
    mid = await one(x, y);
  if (!mid) return null;
  // A rim from the squares around it, so that no line shows where two of them meet
  const around = await Promise.all(
      [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => (i || j ? one(x + i, y + j) : mid))),
    ),
    c = new OffscreenCanvas(S, S),
    g = c.getContext('2d')!;
  g.drawImage(mid, 0, 0, S, S);
  around.forEach((b, i) => {
    if (b)
      try {
        g.drawImage(b, PAD + ((i % 3) - 1) * 256, PAD + (Math.floor(i / 3) - 1) * 256, 256, 256);
      } catch {
        /* let go in the meantime */
      }
  });
  const pic = c.transferToImageBitmap(),
    id = next++;
  return new Promise<ImageBitmap | null>((ok) => {
    asked.set(id, ok);
    worker!.postMessage({ id, pic }, [pic]);
  });
}
/** One square of zoom 15 or 16. */
export async function sharper(z: number, x: number, y: number, get: Fetch): Promise<ImageBitmap | null> {
  if (!upscaler.on || upscaler.ms < 0 || !(await begin())) return null;
  const k = 2 ** (z - Z),
    px = x >> (z - Z),
    py = y >> (z - Z),
    b = await keep(fine, `${px}/${py}`, KEEP, () => whole(px, py, get));
  if (!b) return null;
  const s = 1024 / k;
  try {
    return await createImageBitmap(b, (x - px * k) * s, (y - py * k) * s, s, s);
  } catch {
    return null;
  }
}
