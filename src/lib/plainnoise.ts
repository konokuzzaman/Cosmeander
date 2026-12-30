/** Noise without any graphics, so that background workers can use it too. */
export const H = (x: number, y: number) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise, -1..1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    f = x - i,
    g = y - j,
    u = f * f * f * (f * (f * 6 - 15) + 10),
    v = g * g * g * (g * (g * 6 - 15) + 10),
    q = (a: number, b: number) => {
      const t = H(i + a, j + b) * 6.28318;
      return Math.cos(t) * (f - a) + Math.sin(t) * (g - b);
    };
  const a = q(0, 0),
    b = q(1, 0),
    c = q(0, 1),
    d = q(1, 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export function fbm(x: number, y: number, n = 5) {
  let a = 0.5,
    s = 0;
  for (let i = 0; i < n; i++) {
    s += a * noise(x, y);
    const t = x * 1.6 - y * 1.2 + 7.1;
    y = x * 1.2 + y * 1.6 + 3.7;
    x = t;
    a *= 0.5;
  }
  return s;
}
export function ridge(x: number, y: number, n = 6) {
  let a = 0.5,
    s = 0,
    w = 1;
  for (let i = 0; i < n; i++) {
    let r = 1 - Math.abs(noise(x, y));
    r *= r;
    s += r * a * w;
    w = Math.min(1, r * 1.5);
    const t = x * 1.6 - y * 1.2 + 9.2;
    y = x * 1.2 + y * 1.6 + 1.3;
    x = t;
    a *= 0.5;
  }
  return s;
}
