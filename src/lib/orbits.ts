/** Paths under the pull of the Sun alone. Lengths in AU, times in days. */
export type P3 = [number, number, number];
export const GM = 0.01720209895 ** 2,
  KMS = 149597870.7 / 86400;
const C = (z: number) =>
    z > 1e-6
      ? (1 - Math.cos(Math.sqrt(z))) / z
      : z < -1e-6
        ? (Math.cosh(Math.sqrt(-z)) - 1) / -z
        : 0.5 - z / 24,
  S = (z: number) => {
    if (Math.abs(z) < 1e-6) return 1 / 6 - z / 120;
    const s = Math.sqrt(Math.abs(z));
    return z > 0 ? (s - Math.sin(s)) / s ** 3 : (Math.sinh(s) - s) / s ** 3;
  };
const len = (a: P3) => Math.hypot(a[0], a[1], a[2]),
  dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where something is after some days, and how fast. */
export function fall(r: P3, v: P3, dt: number): { r: P3; v: P3 } {
  if (!dt) return { r, v };
  const r0 = len(r),
    rv = dot(r, v),
    m = Math.sqrt(GM),
    a = 2 / r0 - dot(v, v) / GM;
  let x = (m * dt) / r0;
  if (a > 1e-9) x = m * a * dt;
  else if (a < 0)
    x =
      Math.sign(dt) *
      Math.sqrt(-1 / a) *
      Math.log(
        Math.max(
          1.0001,
          (-2 * GM * a * Math.abs(dt)) / (Math.sign(dt) * rv + Math.sqrt(-GM / a) * (1 - r0 * a)),
        ),
      );
  for (let i = 0; i < 80; i++) {
    const z = a * x * x,
      c = C(z),
      s = S(z),
      F = (rv / m) * x * x * c + (1 - a * r0) * x ** 3 * s + r0 * x - m * dt,
      D = (rv / m) * x * (1 - z * s) + (1 - a * r0) * x * x * c + r0,
      d = F / D;
    x -= d;
    if (Math.abs(d) < 1e-10) break;
  }
  const z = a * x * x,
    c = C(z),
    s = S(z),
    f = 1 - ((x * x) / r0) * c,
    g = dt - (x ** 3 * s) / m,
    R = r.map((q, i) => f * q + g * v[i]) as P3,
    r1 = len(R),
    fd = (m / (r1 * r0)) * (a * x ** 3 * s - x),
    gd = 1 - ((x * x) / r1) * c;
  return { r: R, v: r.map((q, i) => fd * q + gd * v[i]) as P3 };
}
/** The path from one place to another in a given time, the way round that the planets go (Lambert's problem). */
export function lambert(a: P3, b: P3, dt: number): { v1: P3; v2: P3 } | null {
  const r1 = len(a),
    r2 = len(b),
    cz = a[0] * b[1] - a[1] * b[0];
  let th = Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (r1 * r2))));
  if (cz < 0) th = 2 * Math.PI - th;
  const A = Math.sin(th) * Math.sqrt((r1 * r2) / (1 - Math.cos(th)));
  if (Math.abs(A) < 1e-6) return null;
  const m = Math.sqrt(GM),
    y = (z: number) => r1 + r2 + (A * (z * S(z) - 1)) / Math.sqrt(C(z)),
    F = (z: number) => {
      const q = y(z);
      return q < 0 ? -1 : (q / C(z)) ** 1.5 * S(z) + A * Math.sqrt(q) - m * dt;
    };
  let lo = -60,
    hi = 4 * Math.PI ** 2 - 1e-4;
  if (F(hi) < 0) return null;
  for (let i = 0; i < 60; i++) {
    const z = (lo + hi) / 2;
    if (F(z) < 0) lo = z;
    else hi = z;
  }
  const z = (lo + hi) / 2,
    q = y(z);
  if (q < 0) return null;
  const f = 1 - q / r1,
    g = A * Math.sqrt(q / GM),
    gd = 1 - q / r2;
  return { v1: a.map((p, i) => (b[i] - f * p) / g) as P3, v2: a.map((p, i) => (gd * b[i] - p) / g) as P3 };
}
