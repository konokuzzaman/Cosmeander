import { Vector3 } from 'three';
import { DAY, RAD, daysSinceJ2000, fromEquatorial, planetPosition } from './astro';
import { PLANETS } from '../data/bodies';

/** Where things stand in the sky of a place on Earth. All vectors are in scene axes (ecliptic and equinox of 2000). */
export const AU = 149597870.7;
const EARTH = PLANETS.find((p) => p.id === 'earth')!;
// D, M, M', F, then millionths of a degree and metres (Meeus, chapter 47, the largest terms)
const LR =
  `0,0,1,0,6288774,-20905355;2,0,-1,0,1274027,-3699111;2,0,0,0,658314,-2955968;0,0,2,0,213618,-569925;0,1,0,0,-185116,48888;0,0,0,2,-114332,-3149;2,0,-2,0,58793,246158;2,-1,-1,0,57066,-152138;2,0,1,0,53322,-170733;2,-1,0,0,45758,-204586;0,1,-1,0,-40923,-129620;1,0,0,0,-34720,108743;0,1,1,0,-30383,104755;2,0,0,-2,15327,10321;0,0,1,2,-12528,0;0,0,1,-2,10980,79661;4,0,-1,0,10675,-34782;0,0,3,0,10034,-23210;4,0,-2,0,8548,-21636;2,1,-1,0,-7888,24208;2,1,0,0,-6766,30824;1,0,-1,0,-5163,-8379;1,1,0,0,4987,-16675;2,-1,1,0,4036,-12831;2,0,2,0,3994,-10445;4,0,0,0,3861,-11650;2,0,-3,0,3665,14403;0,1,-2,0,-2689,-7003;2,0,-1,2,-2602,0;2,-1,-2,0,2390,10056;1,0,1,0,-2348,6322;2,-2,0,0,2236,-9884;0,1,2,0,-2120,5751;0,2,0,0,-2069,0`
    .split(';')
    .map((q) => q.split(',').map(Number));
const LB =
  `0,0,0,1,5128122;0,0,1,1,280602;0,0,1,-1,277693;2,0,0,-1,173237;2,0,-1,1,55413;2,0,-1,-1,46271;2,0,0,1,32573;0,0,2,1,17198;2,0,1,-1,9266;0,0,2,-1,8822;2,-1,0,-1,8216;2,0,-2,-1,4324;2,0,1,1,4200;2,1,0,-1,-3359;2,-1,-1,1,2463;2,-1,0,1,2211;2,-1,-1,-1,2065;0,1,-1,-1,-1870;4,0,-1,-1,1828;0,1,0,1,-1794;0,0,0,3,-1749`
    .split(';')
    .map((q) => q.split(',').map(Number));
const TT = 70000;
/** The Moon as seen from the middle of the Earth, in km. */
export function moonFromEarth(ms: number, out = new Vector3()) {
  const T = daysSinceJ2000(ms + TT) / 36525,
    L = 218.3164477 + 481267.88123421 * T - 0.0015786 * T * T,
    D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T * T,
    M = 357.5291092 + 35999.0502909 * T,
    A = 134.9633964 + 477198.8675055 * T + 0.0087414 * T * T,
    F = 93.272095 + 483202.0175233 * T - 0.0036539 * T * T,
    E = 1 - 0.002516 * T;
  let l = 0,
    r = 0,
    b = 0;
  for (const [d, m, a, f, x, y] of LR) {
    const q = (d * D + m * M + a * A + f * F) * RAD,
      e = E ** Math.abs(m);
    l += x * e * Math.sin(q);
    r += y * e * Math.cos(q);
  }
  for (const [d, m, a, f, x] of LB)
    b += x * E ** Math.abs(m) * Math.sin((d * D + m * M + a * A + f * F) * RAD);
  const A1 = 119.75 + 131.849 * T,
    A2 = 53.09 + 479264.29 * T,
    A3 = 313.45 + 481266.484 * T;
  l += 3958 * Math.sin(A1 * RAD) + 1962 * Math.sin((L - F) * RAD) + 318 * Math.sin(A2 * RAD);
  b +=
    -2235 * Math.sin(L * RAD) +
    382 * Math.sin(A3 * RAD) +
    175 * Math.sin((A1 - F) * RAD) +
    175 * Math.sin((A1 + F) * RAD) +
    127 * Math.sin((L - A) * RAD) -
    115 * Math.sin((L + A) * RAD);
  const lo = (L + l / 1e6 - 1.396971 * T) * RAD,
    la = (b / 1e6) * RAD,
    R = 385000.56 + r / 1000;
  return out.set(Math.cos(la) * Math.cos(lo) * R, Math.sin(la) * R, -Math.cos(la) * Math.sin(lo) * R);
}
const P = new Vector3(),
  X = new Vector3(),
  Y = new Vector3(),
  Z = new Vector3();
/** Axes of the turning Earth in the scene: x to longitude 0, z to the pole, with the slow swing of the axis. */
export function earthAxes(ms: number, x: Vector3, y: Vector3, z: Vector3) {
  const d = daysSinceJ2000(ms),
    T = d / 36525,
    G = (280.46061837 + 360.98564736629 * d + 0.000387933 * T * T) * RAD,
    ze = 0.640616 * T * RAD,
    th = 0.556753 * T * RAD;
  // From the equator of the day back to that of 2000: turn by z, by -theta, by zeta.
  const back = (a: number, b: number, c: number, out: Vector3) => {
    let p = Math.cos(ze) * a + Math.sin(ze) * b,
      q = -Math.sin(ze) * a + Math.cos(ze) * b;
    const r = Math.cos(th) * p + Math.sin(th) * c,
      s = -Math.sin(th) * p + Math.cos(th) * c;
    p = Math.cos(ze) * r + Math.sin(ze) * q;
    q = -Math.sin(ze) * r + Math.cos(ze) * q;
    const ra = Math.atan2(q, p) / RAD,
      de = Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
    fromEquatorial(ra, de, out);
  };
  back(Math.cos(G), Math.sin(G), 0, x);
  back(-Math.sin(G), Math.cos(G), 0, y);
  back(0, 0, 1, z);
}
export interface Seen {
  dir: Vector3;
  km: number;
  /** From the Sun, in km. */ sun: Vector3;
}
export class Observer {
  lat = 23.81 * RAD;
  lon = 90.41 * RAD;
  north = new Vector3();
  east = new Vector3();
  up = new Vector3();
  pos = new Vector3();
  earth = new Vector3();
  ms = 0;
  at(ms: number) {
    this.ms = ms;
    earthAxes(ms, X, Y, Z);
    const cl = Math.cos(this.lat),
      sl = Math.sin(this.lat),
      co = Math.cos(this.lon),
      so = Math.sin(this.lon),
      N = 6378.137 / Math.sqrt(1 - 0.00669438 * sl * sl);
    const mix = (a: number, b: number, c: number, o: Vector3) =>
      o.set(0, 0, 0).addScaledVector(X, a).addScaledVector(Y, b).addScaledVector(Z, c);
    mix(cl * co, cl * so, sl, this.up);
    mix(-so, co, 0, this.east);
    mix(-sl * co, -sl * so, cl, this.north);
    mix(N * cl * co, N * cl * so, N * 0.99330562 * sl, this.pos);
    planetPosition(EARTH.el, EARTH.rate, ms + TT, this.earth).multiplyScalar(AU);
    return this;
  }
  /** Sun, Moon or planet as it stands from here. */
  see(id: string): Seen {
    const s = new Vector3();
    if (id === 'sun') s.set(0, 0, 0);
    else if (id === 'moon') s.copy(this.earth).add(moonFromEarth(this.ms, P));
    else {
      const p = PLANETS.find((q) => q.id === id)!;
      planetPosition(p.el, p.rate, this.ms + TT, s).multiplyScalar(AU);
    }
    const v = s.clone().sub(this.earth).sub(this.pos),
      km = v.length();
    return { dir: v.divideScalar(km), km, sun: s };
  }
  /** Height and compass direction in degrees; the air lifts things a little near the horizon. */
  where(d: Vector3) {
    const a = Math.asin(Math.max(-1, Math.min(1, d.dot(this.up)))) / RAD,
      lift = a > -1 ? 1.02 / Math.tan((a + 10.3 / (a + 5.11)) * RAD) / 60 : 0;
    return { alt: a + lift, az: (Math.atan2(d.dot(this.east), d.dot(this.north)) / RAD + 360) % 360 };
  }
  dir(alt: number, az: number, o = new Vector3()) {
    const c = Math.cos(alt * RAD);
    return o
      .set(0, 0, 0)
      .addScaledVector(this.up, Math.sin(alt * RAD))
      .addScaledVector(this.north, c * Math.cos(az * RAD))
      .addScaledVector(this.east, c * Math.sin(az * RAD));
  }
}
/** Rising, setting and highest time within a day from a start, for anything that has a direction at each moment. */
export function daily(o: Observer, from: number, dir: (o: Observer) => Vector3, horizon = -0.3, span = DAY) {
  let rise = 0,
    set = 0,
    top = 0,
    best = -99,
    was = NaN;
  const keep = o.ms,
    step = 6e5;
  for (let t = from; t <= from + span; t += step) {
    o.at(t);
    const a = o.where(dir(o)).alt;
    if (was < horizon && a >= horizon && !rise) rise = t - (step * (a - horizon)) / (a - was);
    if (was >= horizon && a < horizon && !set) set = t - (step * (a - horizon)) / (a - was);
    if (a > best) {
      best = a;
      top = t;
    }
    was = a;
  }
  o.at(keep);
  return { rise, set, top, best };
}
/** Part of the Moon that is lit, 0 to 1, and whether it grows. */
export function moonPhase(ms: number) {
  const o = new Observer().at(ms),
    m = moonFromEarth(ms),
    e = o.earth.clone().negate(),
    c = m.clone().normalize().dot(e.normalize()),
    l = Math.atan2(-m.z, m.x) - Math.atan2(-e.z, e.x),
    a = (((l / RAD) % 360) + 360) % 360;
  return {
    lit: (1 - c) / 2,
    grows: a < 180,
    angle: a,
    name: [
      'New Moon',
      'Young crescent',
      'Half Moon, growing',
      'Nearly full, growing',
      'Full Moon',
      'Past full, shrinking',
      'Half Moon, shrinking',
      'Old crescent',
    ][Math.round(a / 45) % 8],
  };
}
/** How bright a planet looks (smaller is brighter). */
export function magnitude(id: string, s: Seen, earth: Vector3) {
  const r = s.sun.length() / AU,
    d = s.km / AU,
    R = earth.length() / AU,
    i = Math.acos(Math.max(-1, Math.min(1, (r * r + d * d - R * R) / (2 * r * d)))) / RAD,
    k = 5 * Math.log10(r * d);
  return (
    {
      mercury: -0.6 + k + 0.0497 * i - 0.000497 * i * i + 2.8e-6 * i ** 3,
      venus: -4.4 + k + 0.001 * i + 0.000236 * i * i - 6.5e-7 * i ** 3,
      mars: -1.52 + k + 0.016 * i,
      jupiter: -9.4 + k + 0.005 * i,
      saturn: -8.7 + k + 0.044 * i,
      uranus: -7.19 + k,
      neptune: -6.87 + k,
    }[id] ?? 10
  );
}
