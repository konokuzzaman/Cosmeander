import { fbm, ridge } from './plainnoise';

type Land = 'coast' | 'alps' | 'delta' | 'desert';
const smoothstep = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Heights of the lands you can fly over, in km. */
const HEIGHT: Record<Land, (x: number, z: number) => number> = {
  coast: (x, z) => {
    const a = fbm(x / 21 + 3, z / 21, 5) * 1.5 + 0.1,
      m = smoothstep(a, -0.05, 0.5);
    return a < 0 ? Math.max(-0.4, a * 0.35) : a * 0.1 + m * ridge(x / 7.5, z / 7.5, 6) * 0.95 + m * m * 0.22;
  },
  alps: (x, z) => {
    const b = fbm(x / 34 + 9, z / 34 + 4, 4),
      r = ridge(x / 15 + fbm(x / 20, z / 20, 3) * 0.5, z / 15, 7),
      m = smoothstep(b, -0.32, 0.28);
    return 0.35 + m * r * 4.9 + (1 - m) * r * 0.9 + 0.1 * fbm(x / 1.7, z / 1.7, 3);
  },
  delta: (x, z) => {
    const w = Math.abs(z - 48 + 14 * Math.sin(x / 13) + 6 * Math.sin(x / 5.1 + 1) + fbm(x / 9, z / 9, 3) * 5),
      c = Math.abs(fbm(x / 13 + 5, z / 13, 4)) * 13,
      a = 0.03 + 0.022 * fbm(x / 6, z / 6, 3),
      d = Math.min(w - 1.1 - 0.5 * Math.sin(x / 7), c - 0.13),
      hill = smoothstep(z, 82, 96) * ridge(x / 9, z / 9, 5) * 0.8;
    return d < 0 ? Math.max(-0.05, d * 0.06) : Math.min(a, 0.002 + d * 0.03) + hill;
  },
  desert: (x, z) => {
    const t = fbm(x / 17 + 2, z / 17 + 8, 5),
      mesa =
        smoothstep(t, 0.1, 0.155) * 0.42 +
        smoothstep(t, 0.21, 0.25) * 0.34 +
        smoothstep(t, 0.31, 0.34) * 0.25,
      d = ridge(x / 3.4 + fbm(x / 6, z / 6, 2), z / 5.2, 2);
    return 0.35 + mesa + (1 - smoothstep(t, 0, 0.12)) * d * 0.13 + 0.04 * fbm(x / 1.3, z / 1.3, 3);
  },
};
onmessage = (e: MessageEvent<{ id: Land; from: number; to: number; n: number; span: number }>) => {
  const { id, from, to, n, span } = e.data,
    a = new Float32Array((to - from) * n),
    f = HEIGHT[id];
  for (let j = from; j < to; j++)
    for (let i = 0; i < n; i++) a[(j - from) * n + i] = f((i / n) * span, (j / n) * span);
  (self as unknown as Worker).postMessage({ from, a }, [a.buffer]);
};
