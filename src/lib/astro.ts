import { Matrix4, Vector3 } from 'three';

export const RAD = Math.PI / 180;
export const DAY = 86400000;
const OBLIQUITY = 23.4392911 * RAD;
const J2000 = Date.UTC(2000, 0, 1, 12);

export const daysSinceJ2000 = (ms: number) => (ms - J2000) / DAY;

/** Equatorial RA/Dec (degrees) to a unit vector in scene axes: ecliptic plane = xz, north = +y. */
export function fromEquatorial(ra: number, dec: number, out = new Vector3()): Vector3 {
  const r = ra * RAD,
    d = dec * RAD;
  const x = Math.cos(d) * Math.cos(r),
    y = Math.cos(d) * Math.sin(r),
    z = Math.sin(d);
  const ye = y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY);
  const ze = -y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY);
  return out.set(x, ze, -ye);
}

/** Heliocentric position in AU, scene axes, from approximate Keplerian elements. */
export function planetPosition(el: number[], rate: number[], ms: number, out: Vector3): Vector3 {
  const T = daysSinceJ2000(ms) / 36525;
  const v = el.map((x, i) => x + rate[i] * T);
  const M = ((((v[3] - v[4]) % 360) + 540) % 360) - 180;
  return fromElements(v[0], v[1], v[2], v[4], v[5], M * RAD, out);
}

export function fromElements(
  a: number,
  e: number,
  inc: number,
  peri: number,
  node: number,
  M: number,
  out: Vector3,
): Vector3 {
  let E = M + e * Math.sin(M);
  for (let k = 0; k < 6; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  const xp = a * (Math.cos(E) - e),
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const w = (peri - node) * RAD,
    O = node * RAD,
    I = inc * RAD;
  const cw = Math.cos(w),
    sw = Math.sin(w),
    cO = Math.cos(O),
    sO = Math.sin(O),
    cI = Math.cos(I),
    sI = Math.sin(I);
  const X = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const Y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const Z = sw * sI * xp + cw * sI * yp;
  return out.set(X, Z, -Y);
}

/** Position in AU for any orbit given by its closest point, ellipse or hyperbola. tp = days since J2000. */
export function conic(
  q: number,
  e: number,
  inc: number,
  node: number,
  peri: number,
  tp: number,
  days: number,
  out: Vector3,
): Vector3 {
  const a = q / Math.abs(1 - e),
    n = 0.01720209895 / a ** 1.5;
  let M = n * (days - tp),
    x: number,
    y: number;
  if (e < 1) {
    M = ((((M + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    let E = e > 0.8 ? Math.sign(M) * Math.min(Math.abs(M) + 0.85 * e, Math.PI) : M;
    for (let k = 0; k < 14; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    x = a * (Math.cos(E) - e);
    y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  } else {
    let H = Math.asinh(M / e);
    for (let k = 0; k < 20; k++) H -= (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1);
    x = a * (e - Math.cosh(H));
    y = a * Math.sqrt(e * e - 1) * Math.sinh(H);
  }
  return turn(x, y, inc, node, peri, out);
}
/** Turns a point in the plane of an orbit into scene axes. */
export function turn(x: number, y: number, inc: number, node: number, peri: number, out: Vector3): Vector3 {
  const w = peri * RAD,
    O = node * RAD,
    I = inc * RAD,
    cw = Math.cos(w),
    sw = Math.sin(w),
    cO = Math.cos(O),
    sO = Math.sin(O),
    cI = Math.cos(I),
    sI = Math.sin(I);
  const X = (cw * cO - sw * sO * cI) * x + (-sw * cO - cw * sO * cI) * y,
    Y = (cw * sO + sw * cO * cI) * x + (-sw * sO + cw * cO * cI) * y;
  return out.set(X, sw * sI * x + cw * sI * y, -Y);
}
/** Frame of a planet's equator: x along its ascending node on Earth's equator (the equinox, for Earth). */
export function equatorFrame(pole: [number, number], out: Matrix4): Matrix4 {
  const y = fromEquatorial(pole[0], pole[1]),
    x = pole[1] > 89.99 ? fromEquatorial(0, 0) : fromEquatorial(pole[0] + 90, 0);
  return out.makeBasis(x, y, new Vector3().crossVectors(x, y));
}

const P = new Vector3(),
  Q = new Vector3(),
  R = new Vector3(),
  X0 = new Vector3(),
  Z0 = new Vector3();

/** Body-fixed frame: x = longitude 0, y = north pole, -z = 90° east. */
export function bodyRotation(pole: [number, number], w: [number, number], ms: number, out: Matrix4): Matrix4 {
  fromEquatorial(pole[0], pole[1], P);
  fromEquatorial(pole[0] + 90, 0, Q);
  R.crossVectors(P, Q);
  const W = ((w[0] + w[1] * daysSinceJ2000(ms)) % 360) * RAD;
  X0.copy(Q).multiplyScalar(Math.cos(W)).addScaledVector(R, Math.sin(W));
  Z0.crossVectors(X0, P);
  return out.makeBasis(X0, P, Z0);
}

/** Matrix whose columns are the galactic x (centre), y (north pole) and z axes in scene axes. */
export function galacticFrame(): Matrix4 {
  const n = fromEquatorial(192.859, 27.128),
    c = fromEquatorial(266.405, -28.936);
  return new Matrix4().makeBasis(c, n, new Vector3().crossVectors(c, n));
}
