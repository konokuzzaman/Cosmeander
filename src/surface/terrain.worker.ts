// Builds landing sites off the main thread: heights, slopes and surface masks.
import {
  N,
  SIZE,
  TILE_N,
  TILE_SIZE,
  SITES,
  amazonRiver,
  wallZ,
  wallY,
  type TerrainData,
  type TileData,
} from './shared';

const perm = new Uint8Array(512);
{
  let s = 1337;
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const GX = Float32Array.from({ length: 16 }, (_, i) => Math.cos((i / 16) * 6.28318)),
  GY = Float32Array.from({ length: 16 }, (_, i) => Math.sin((i / 16) * 6.28318));
/** 2D gradient noise; per > 0 makes it repeat every `per` cells. Range about -1..1. */
function noise(x: number, y: number, per = 0): number {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    fx = x - xi,
    fy = y - yi;
  let x0 = xi,
    x1 = xi + 1,
    y0 = yi,
    y1 = yi + 1;
  if (per) {
    x0 = ((x0 % per) + per) % per;
    x1 = ((x1 % per) + per) % per;
    y0 = ((y0 % per) + per) % per;
    y1 = ((y1 % per) + per) % per;
  }
  const g = (a: number, b: number, dx: number, dy: number) => {
    const h = perm[perm[a & 255] + (b & 255)] & 15;
    return GX[h] * dx + GY[h] * dy;
  };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10),
    v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = g(x0, y0, fx, fy),
    b = g(x1, y0, fx - 1, fy),
    c = g(x0, y1, fx, fy - 1),
    d = g(x1, y1, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
function fbm(x: number, y: number, o: number, gain = 0.5) {
  let s = 0,
    a = 1,
    n = 0;
  for (let i = 0; i < o; i++) {
    s += a * noise(x, y);
    n += a;
    a *= gain;
    x = x * 2.03 + 17.3;
    y = y * 2.03 - 9.1;
  }
  return s / n;
}
function ridged(x: number, y: number, o: number) {
  let s = 0,
    a = 1,
    n = 0,
    w = 1;
  for (let i = 0; i < o; i++) {
    let r = 1 - Math.abs(noise(x, y)) * 1.35;
    r = r * r * w;
    w = Math.min(1, Math.max(0, r * 1.8));
    s += a * r;
    n += a;
    a *= 0.5;
    x = x * 2.05 + 5.2;
    y = y * 2.05 + 1.3;
  }
  return s / n;
}
const ss = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

interface Crater {
  x: number;
  y: number;
  r: number;
  d: number;
}
const S = SITES,
  BIN = 256;
const MOONY = new Set([
  'moon',
  'mercury',
  'hadley',
  'apollo15',
  'malapert',
  'tycho',
  'ganymede',
  'callisto',
  'iapetus',
  'miranda',
  'phobos',
  'charon',
  'ceres',
  'mimas',
  'vonkarman',
  'ithaca',
  'dione',
  'ariel',
]);
let bins = new Map<number, Crater[]>();
/** Scatters craters for one site, binned so each point only tests its neighbours. */
function setCraters(kind: string) {
  let s = 99;
  const rand = () => {
    s = (Math.imul(s, 48271) >>> 0) % 2147483647;
    return s / 2147483647;
  };
  const list: Crater[] = [],
    jez = kind === 'jezero',
    moon = MOONY.has(kind);
  if (jez) list.push({ x: S.crater.x, y: S.crater.z, r: 190, d: 0.2 });
  if (kind === 'mercury')
    list.push({ x: 420, y: 480, r: 120, d: 0.21 }, { x: -1500, y: 900, r: 520, d: 0.13 });
  if (kind === 'moon')
    list.push(
      { x: 160, y: 45, r: 34, d: 0.2 },
      { x: -760, y: -520, r: 210, d: 0.17 },
      { x: 900, y: -1100, r: 330, d: 0.15 },
    );
  if (kind === 'ganymede')
    for (let i = -9; i < 13; i++)
      list.push({ x: i * 262 + 40, y: -545 - i * 34, r: 128 + 34 * Math.sin(i * 2.3), d: 0.23 });
  if (kind === 'phobos') list.push({ x: 0, y: -1950, r: 980, d: 0.2 });
  if (kind === 'malapert')
    list.push({ x: -900, y: -1500, r: 560, d: 0.22 }, { x: 1500, y: 700, r: 420, d: 0.2 });
  if (kind === 'iapetus')
    list.push({ x: -640, y: -640, r: 120, d: 0.2 }, { x: 900, y: 700, r: 300, d: 0.18 });
  if (kind === 'callisto')
    list.push({ x: 620, y: 320, r: 190, d: 0.15 }, { x: -1500, y: 800, r: 420, d: 0.13 });
  const n =
    (
      {
        jezero: 260,
        gale: 90,
        olympus: 70,
        marineris: 60,
        chryse: 420,
        moon: 5200,
        mercury: 4300,
        olympusbase: 60,
        enceladus: 26,
        pluto: 6,
        noctis: 20,
        victoria: 60,
        hadley: 3400,
        apollo15: 4200,
        opportunity: 34,
        malapert: 4200,
        tycho: 700,
        ganymede: 1300,
        callisto: 5000,
        iapetus: 4300,
        miranda: 1100,
        phobos: 3800,
        charon: 1300,
        ceres: 1700,
        mimas: 4600,
        triton: 8,
        cerberus: 40,
        vonkarman: 4600,
        ithaca: 3600,
        dione: 3400,
        ariel: 900,
        pulsar: 40,
      } as Record<string, number>
    )[kind] ?? 0;
  for (let i = 0; i < n; i++) {
    const r = moon ? 9 * Math.pow(1 - rand() * 0.985, -0.62) : 7 + 120 * Math.pow(rand(), 5),
      x = (rand() - 0.5) * SIZE * (moon ? 1 : 0.86),
      y = (rand() - 0.5) * SIZE * (moon ? 1 : 0.86);
    if (Math.hypot(x, y) < r + 45 || (jez && Math.hypot(x - S.crater.x, y - S.crater.z) < r + 260)) continue;
    list.push({ x, y, r, d: 0.1 + rand() * 0.11 });
  }
  bins = new Map();
  for (const c of list)
    for (let i = Math.floor((c.x - c.r * 2.2) / BIN); i <= Math.floor((c.x + c.r * 2.2) / BIN); i++)
      for (let j = Math.floor((c.y - c.r * 2.2) / BIN); j <= Math.floor((c.y + c.r * 2.2) / BIN); j++) {
        const k = i * 4096 + j;
        const b = bins.get(k);
        if (b) b.push(c);
        else bins.set(k, [c]);
      }
}

let mDune = 0,
  mRock = 0,
  mBright = 0,
  mRim = 0,
  mOcc = 1;
function jezero(x: number, y: number): number {
  const wx = x + fbm(x / 520, y / 520, 3) * 90,
    wy = y + fbm(x / 520 + 40, y / 520, 3) * 90;
  let h = fbm(x / 900, y / 900, 5) * 15 + fbm(x / 130, y / 130, 4) * 2.6;
  mDune = 0;
  mRock = ss(-0.1, 0.5, fbm(x / 210 + 9, y / 210, 4)) * 0.6;
  mBright = fbm(x / 340, y / 340 + 30, 4) * 0.5 + 0.5;

  // Delta: a lobed plateau with a stepped, eroded front.
  const dx = wx - S.delta.x,
    dy = wy - S.delta.z,
    a = Math.atan2(dy, dx),
    dr = Math.hypot(dx, dy);
  const edge = 1050 + 170 * Math.sin(a * 5 + 0.6) + 80 * Math.sin(a * 11 + 2) + fbm(x / 95, y / 95, 4) * 95;
  const inside = edge - dr;
  if (inside > -140) {
    const t = ss(-70, 85, inside),
      steps = 5,
      q = t * steps,
      f = q - Math.floor(q);
    const bench = (Math.floor(q) + ss(0.18, 0.86, f)) / steps;
    const plateau = 62 + fbm(x / 260, y / 260, 4) * 9 + Math.max(0, inside) * 0.016;
    const gully = ss(0.62, 1, ridged(x / 74, y / 74, 3)) * 11 * t * (1 - t) * 4;
    h = h * (1 - t * 0.7) + plateau * (t * 0.35 + bench * 0.65) - gully;
    const cliff = t * (1 - t) * 4;
    mRock = Math.max(mRock, cliff);
    mBright += t * 0.25;
  }
  // The old river that fed it, winding in from the west.
  const mid = S.delta.z + 260 * Math.sin((x + 300) / 520) + 90 * Math.sin(x / 190),
    cw = 74 + 24 * Math.sin(x / 260);
  const ch = (1 - ss(cw * 0.35, cw * 1.5, Math.abs(wy - mid))) * ss(-900, -1700, x);
  h -= ch * (34 + h * 0.25);

  // A butte left standing after the rest of the delta eroded away.
  const bd = Math.hypot(wx - S.butte.x, (wy - S.butte.z) * 1.35) + fbm(x / 40, y / 40, 3) * 22;
  if (bd < 190) {
    const t = 1 - ss(52, 165, bd);
    const q = t * 4,
      f = q - Math.floor(q);
    h += (((Math.floor(q) + ss(0.2, 0.8, f)) / 4) * 0.7 + t * 0.3) * 50;
    mRock = Math.max(mRock, ss(0, 0.4, t) * (1 - ss(0.85, 1, t)));
  }

  // Crater rim mountains around the horizon.
  const R = Math.hypot(x * 0.97, y) + fbm(x / 1100, y / 1100, 3) * 520,
    rim = ss(2500, 4050, R);
  if (rim > 0) {
    const m = ridged(x / 1250 + 3, y / 1250, 6);
    h += rim * (120 + 520 * m) * (1 - ch * 0.75);
    mRock = Math.max(mRock, rim * ss(0.35, 0.8, m));
    mRim = rim;
  }

  // Dunes: long crests, gentle on the windward side and steep on the lee.
  const ud = Math.hypot(wx - S.dunes.x, wy - S.dunes.z),
    dn = 1 - ss(260, 560, ud + fbm(x / 120, y / 120, 3) * 160);
  if (dn > 0) {
    const w = (x * 0.93 + y * 0.36) / 47 + fbm(x / 150, y / 150, 3) * 1.9,
      p = w - Math.floor(w);
    const prof = p < 0.7 ? ss(0, 0.7, p) : 1 - ss(0.7, 1, p);
    h = h * (1 - dn * 0.6) + dn * prof * (4.6 + 2.4 * fbm(x / 95, y / 95, 2));
    mDune = dn;
    mRock *= 1 - dn;
  }
  return h;
}

/** A field of long dunes. Returns its height and records the mask. */
function dunes(
  x: number,
  y: number,
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  wave = 47,
  tall = 4.6,
): number {
  const dn = 1 - ss(r0, r1, Math.hypot(x - cx, y - cy) + fbm(x / 120, y / 120, 3) * 160);
  if (dn <= 0) return 0;
  const w = (x * 0.93 + y * 0.36) / wave + fbm(x / 150, y / 150, 3) * 1.9,
    p = w - Math.floor(w);
  mDune = Math.max(mDune, dn);
  mRock *= 1 - dn;
  return dn * (p < 0.7 ? ss(0, 0.7, p) : 1 - ss(0.7, 1, p)) * (tall + tall * 0.5 * fbm(x / 95, y / 95, 2));
}
/** Turns a smooth 0..1 rise into benches, as layered rock erodes. */
const bench = (t: number, n: number, mix = 0.65) => {
  const q = t * n,
    f = q - Math.floor(q);
  return (1 - mix) * t + mix * ((Math.floor(q) + ss(0.18, 0.86, f)) / n);
};

const LAND: Record<string, (x: number, y: number) => number> = {
  jezero,
  amazon(x, y) {
    const [d, w] = amazonRiver(x, y),
      bank = ss(w * 0.72, w + 26, d + fbm(x / 30, y / 30, 3) * 9);
    let h =
      4.6 + fbm(x / 420, y / 420, 5) * 9 + fbm(x / 60, y / 60, 4) * 1.5 + ridged(x / 700, y / 700, 4) * 9;
    h = -5.5 * (1 - bank) + h * bank;
    const beach = bank * (1 - bank) * 4;
    mBright = 0.12 + 0.3 * ss(0, 0.5, fbm(x / 26, y / 26, 4)) + 0.4 * beach;
    mDune = beach * 0.35;
    mRock = 0;
    mOcc = 0.5 + 0.5 * Math.max(1 - ss(4, 30, h * 0 + (d - w) * 0.9), 1 - ss(12, 26, Math.hypot(x, y)));
    return h;
  },
  sundarban(x, y) {
    const q = Math.abs(fbm(x / 520 + 3, y / 520, 4)),
      c = Math.abs(noise(x / 210 + 5, y / 210) + 0.3 * noise(x / 90, y / 90)),
      w = Math.abs(y + 210 + 60 * Math.sin(x / 260));
    let h = 1.15 + fbm(x / 160, y / 160, 4) * 0.7;
    const cut =
      Math.max(
        1 - ss(0.02, 0.075, q),
        (1 - ss(0.03, 0.12, c)) * 0.9,
        1 - ss(90, 125, w + fbm(x / 60, y / 60, 3) * 20),
      ) * ss(20, 60, Math.hypot(x, y));
    h -= cut * 4.4;
    mBright = 0.2 + 0.3 * fbm(x / 20, y / 20, 3);
    mDune = 0.25 * cut;
    mRock = 0;
    mOcc = 0.72 + 0.28 * cut;
    return h;
  },
  taj(x, y) {
    let h = fbm(x / 600, y / 600, 4) * 3 * ss(320, 700, Math.max(Math.abs(x), Math.abs(y + 60))) + 0.3;
    const garden = Math.abs(x) < 150 && y < 150 && y > -112;
    mBright = garden ? 0.95 : 0.3 + 0.7 * ss(0, 0.2, fbm(x / 190, y / 190, 4));
    const ax = Math.abs(x),
      path = garden && (ax < 13 || Math.abs(y - 18) < 9 || ax % 72 < 3 || Math.abs(y - 18) % 62 < 3);
    if (path || (ax < 165 && y <= -112 && y > -270)) mBright = 0.2;
    const riv = ss(-330, -400, y);
    h -= riv * 7;
    if (riv > 0.3) mBright = 0.3;
    mRock = 0;
    return h;
  },
  paris(x, y) {
    let h = 0.6 + fbm(x / 900, y / 900, 3) * 6 * ss(600, 1500, Math.hypot(x, y));
    const lawn = Math.abs(x) < 62 && y > 104 && y < 900,
      tr = Math.abs(x) > 74 && Math.abs(x) < 128 && y > 60 && y < 900;
    mBright = (lawn && Math.abs(x) > 4 && y % 190 > 14) || tr ? 0.95 : 0.25;
    const riv = Math.abs(y + 252 + x * 0.22);
    h -= (1 - ss(62, 74, riv)) * 7;
    if (riv < 80) mBright = 0.15;
    const out = Math.max(Math.abs(x), Math.abs(y - 60));
    if (out > 1290) mBright = 0.35 + 0.75 * ss(-0.1, 0.12, fbm(x / 210, y / 210, 4)) * ss(1290, 1450, out);
    mRock = 0;
    return h;
  },
  wall(x, y) {
    const c = wallZ(x),
      d = Math.abs(y - c),
      crest = wallY(x),
      m = ridged(x / 1150 + 2, y / 1150, 6),
      far = ss(60, 1300, d);
    let h =
      crest -
      Math.pow(d, 1.06) * 0.46 * (0.75 + 0.5 * ridged(x / 260, y / 260, 4)) +
      fbm(x / 40, y / 40, 4) * 2.2 * ss(3, 40, d);
    h = h * (1 - far) + far * (m * 640 - 330 + fbm(x / 300, y / 300, 4) * 40);
    mRock = ss(0.55, 0.85, ridged(x / 170, y / 170, 4)) * ss(8, 60, d) * 0.7;
    mBright = 0.62 + 0.45 * fbm(x / 60, y / 60, 4);
    mRim = far;
    return h;
  },
  machu(x, y) {
    // A saddle of green between two peaks, with the river far below on both sides
    const side = Math.abs(x + 40 * Math.sin(y / 210)) - 105 - 60 * ss(200, -200, y),
      n = ridged(x / 420 + 1, y / 420, 5);
    let h = fbm(x / 150, y / 150, 4) * 3;
    const drop = ss(0, 900, side);
    h -= drop * 520 * (0.75 + 0.5 * n) + Math.max(0, side) * 0.16 * (1 - drop);
    const terr = (1 - ss(150, 260, Math.abs(x))) * ss(-330, -240, y) * (1 - ss(250, 330, y));
    if (side > -60 && terr > 0) {
      const st = 4.2,
        q = h / st,
        f = q - Math.floor(q);
      h = h * (1 - terr) + (Math.floor(q) + ss(0.62, 1, f)) * st * terr;
    }
    const hp = Math.hypot((x - 10) * 1.15, y + 640),
      pk = Math.pow(1 - ss(0, 400, hp + fbm(x / 90, y / 90, 4) * 70), 1.35);
    h += pk * 330 * (0.85 + 0.3 * n);
    const mp = Math.pow(1 - ss(0, 900, Math.hypot(x + 120, y - 1050)), 1.3);
    h += mp * 480 * (0.8 + 0.4 * n);
    const far = ss(1100, 2300, Math.hypot(x, y));
    h = h * (1 - far) + far * (-420 + 1250 * ridged(x / 1500 + 4, y / 1500, 6));
    mRock = Math.max(ss(0.3, 0.6, pk) * 0.8, far * ss(0.4, 0.8, n) * 0.6, drop * 0.35);
    mBright = 0.95 + 0.2 * fbm(x / 60, y / 60, 3);
    mRim = Math.max(far, pk);
    return h;
  },
  rome(x, y) {
    let h = fbm(x / 500, y / 500, 4) * 9 * ss(170, 420, Math.hypot(x, y + 130)) + 0.2;
    const e = Math.hypot(x / 100, (y + 130) / 84);
    mBright = e < 1.32 ? 0.2 : 0.35 + 0.7 * ss(0, 0.25, fbm(x / 130, y / 130, 4));
    mRock = 0;
    return h;
  },
  moai(x, y) {
    const c = -y - 120 + fbm(x / 260, 4, 3) * 60 + 26 * Math.sin(x / 130);
    let h = 4 + fbm(x / 420, y / 420, 5) * 9 + fbm(x / 50, y / 50, 3) * 0.8;
    h = h * (1 - ss(-20, 26, c)) - ss(-6, 300, c) * 14;
    const v = Math.hypot(x + 900, y - 700) + fbm(x / 160, y / 160, 4) * 80,
      k = 1 - ss(120, 640, v);
    h += Math.pow(k, 1.3) * 190 - Math.exp(-((v / 130) ** 2)) * 60;
    mRock = Math.max(ss(-26, 0, c) * (1 - ss(20, 50, c)), ss(0.55, 0.9, k) * 0.6 * ridged(x / 90, y / 90, 4));
    mBright = 0.9 + 0.35 * fbm(x / 70, y / 70, 4) - ss(-30, -8, c) * 0.7;
    mRim = ss(-30, -5, c);
    return h;
  },
  giza(x, y) {
    let h = fbm(x / 260, y / 260, 4) * 2.4 + fbm(x / 46, y / 46, 4) * 0.7;
    const up = ss(10, -420, x + fbm(x / 200, y / 200, 3) * 40);
    h += up * 25 - ss(150, 900, x) * 7;
    mBright = 0.42 + 0.3 * fbm(x / 160, y / 160, 4);
    mRock = 0.15 + 0.5 * ss(0.1, 0.5, fbm(x / 60, y / 60, 4)) * ss(30, -100, x);
    for (const [cx, cy, r, lv] of [
      [-399, -440, 128, 25],
      [-726, -92, 122, 32],
      [-967, 309, 66, 34],
      [-250, -455, 90, 21],
    ]) {
      const d = Math.max(Math.abs(x - cx), Math.abs(y - cy)),
        k = 1 - ss(r, r + 70, d);
      h = h * (1 - k) + (lv + fbm(x / 30, y / 30, 3) * 0.4) * k;
      mRock *= 1 - k * 0.4;
    }
    const yd = 1 - ss(0, 7, Math.max(Math.abs(x + 82) - 50, Math.abs(y) - 13));
    h = h * (1 - yd * 0.9) - yd * 3.2;
    mRock = Math.max(mRock, yd * 0.4);
    const far = ss(-500, -1500, x) + ss(500, 1300, y) + ss(-1000, -1700, y);
    h += Math.min(1, far) * (8 + fbm(x / 700, y / 700, 4) * 34);
    return (
      h +
      dunes(x, y, -1700, 900, 500, 900, 95, 9) +
      dunes(x, y, -400, 1500, 300, 700, 80, 7) +
      dunes(x, y, 210, 240, 60, 150, 26, 1.4)
    );
  },
  canyon(x, y) {
    let h = fbm(x / 700, y / 700, 4) * 14 + fbm(x / 90, y / 90, 4) * 2.2;
    mBright = 0.55 + 0.45 * fbm(x / 70, y / 70, 4);
    mRock = 0.3 + 0.4 * ss(0, 0.5, fbm(x / 110, y / 110, 4));
    const w = fbm(x / 620, y / 620, 5) * 520 + fbm(x / 150, y / 150, 4) * 120,
      d = Math.min(
        -y - 24 - 60 * Math.sin(x / 210 + 0.8) - ((x * x) / 9000) * 0.6 + w * ss(40, 700, -y),
        y + 3750 + w * 0.8,
      );
    if (d > -40) {
      const t = ss(-8, 1750, d),
        but = ss(0.52, 0.78, ridged(x / 780 + 2.2, y / 780, 4)) * ss(320, 900, d) * ss(1650, 1000, d),
        q = Math.max(0, t - but * 0.42 * t);
      const b = bench(Math.pow(q, 0.8), 8, 0.82);
      h = h * (1 - ss(0, 60, d)) - b * 1330 - ss(1500, 1800, d) * 90;
      const cl = ss(4, 60, d);
      mRock = Math.max(mRock, cl);
      mBright = mBright * (1 - cl) + 0.3 * cl;
      mRim = cl;
      const riv = Math.abs(y + 1980 - 190 * Math.sin(x / 480) - 80 * Math.sin(x / 170));
      if (d > 1200) h = Math.min(h, -1335 + ss(40, 330, riv) * 260 - (1 - ss(28, 62, riv)) * 22);
    }
    return h;
  },
  everest(x, y) {
    const r = Math.hypot(x, y),
      a = Math.atan2(y, x) + fbm(x / 700, y / 700, 3) * 0.45,
      rd = Math.pow(0.5 + 0.5 * Math.cos(a * 3 + 0.9), 3),
      n = ridged(x / 760 + 1.3, y / 760, 6),
      f = fbm(x / 60, y / 60, 4);
    let h =
      -Math.pow(r / 4096, 0.7) * 2900 * (1 - rd * 0.46) +
      (n - 0.5) * 520 * ss(60, 1400, r) +
      f * 5 * ss(12, 120, r) +
      ridged(x / 150, y / 150, 4) * 26 * ss(30, 300, r);
    const far = ss(2300, 4000, r);
    h += far * (ridged(x / 1400 + 7, y / 1400, 5) * 1500 - 250);
    mRock = ss(-0.15, 0.35, fbm(x / 130 + 5, y / 130, 4) + (0.4 - rd) * 0.6) * ss(20, 160, r);
    mBright = 0.7 + 0.4 * f;
    mRim = 1;
    return h;
  },
  coxs(x, y) {
    const c = x + fbm(y / 300, 2, 3) * 26 + 7 * Math.sin(y / 46);
    let h = 1.05 + c * 0.021 + fbm(x / 22, y / 60, 3) * 0.1;
    if (c < -70) h = Math.max(h, -9 + c * 0.004);
    const up = ss(38, 74, c);
    h += up * (2.4 + fbm(x / 60, y / 60, 4) * 2.2);
    const hill = ss(330, 1500, c + fbm(x / 400, y / 400, 3) * 160);
    h += hill * (40 + 120 * ridged(x / 620, y / 620, 5));
    mBright = 0.18 + 0.75 * ss(40, 62, c + fbm(x / 9, y / 9, 3) * 9) + 0.25 * hill;
    mRock = 0;
    mDune = (1 - ss(30, 48, c)) * 0.3;
    return h;
  },
  henge(x, y) {
    let h = fbm(x / 900, y / 900, 4) * 22 + fbm(x / 120, y / 120, 3) * 1.1;
    const r = Math.hypot(x, y - 0),
      flat = 1 - ss(24, 70, r);
    h *= 1 - flat * 0.9;
    h -= Math.exp(-(((r - 52) / 3.4) ** 2)) * 1.2 * (Math.abs(Math.atan2(x, -y) - 0.75) > 0.14 ? 1 : 0);
    h += Math.exp(-(((r - 45) / 3.6) ** 2)) * 0.5;
    const path =
      Math.abs(r - 24) < 2.2 + fbm(x / 6, y / 6, 2) ||
      (Math.abs(x * 0.73 + y * 0.68) < 1.6 && y < -26 && r < 260);
    mBright = path ? 0.35 : 0.95 + 0.1 * fbm(x / 30, y / 30, 3);
    mRock = 0;
    const wood = ss(0.12, 0.3, fbm(x / 340 + 3, y / 340, 4)) * ss(500, 900, r);
    h += wood * (9 + 4 * noise(x / 14, y / 14));
    return h;
  },
  ross(x, y) {
    let h = fbm(x / 900, y / 900, 4) * 14 + fbm(x / 60, y / 60, 3) * 0.7;
    const v = Math.hypot(x + 1500, y + 3050) + fbm(x / 500, y / 500, 4) * 260,
      c = 1 - ss(100, 2300, v);
    h +=
      Math.pow(c, 1.7) * 980 -
      Math.exp(-((v / 170) ** 2)) * 90 +
      c * (1 - c) * 220 * ridged(x / 420, y / 420, 5);
    const m = ss(2200, 3900, Math.hypot(x, y)) * ss(-400, 1200, y + x * 0.4);
    h += m * 520 * ridged(x / 900 + 3, y / 900, 6);
    mRock = ss(0.45, 0.75, ridged(x / 300, y / 300, 4)) * (m + ss(0.1, 0.5, c) * 0.4);
    mDune = 0.55 * (1 - ss(0.02, 0.1, c + m));
    mBright = 0.7;
    mRim = 1;
    return h;
  },
  cape(x, y) {
    const c = x - 420 - fbm(y / 500, 3, 3) * 90;
    let h =
      2.6 +
      fbm(x / 240, y / 240, 4) * 1.6 +
      fbm(x / 30, y / 30, 3) * 0.3 +
      Math.exp(-(((c + 60) / 26) ** 2)) * 2.6;
    h = h * (1 - ss(-34, 60, c)) - ss(-10, 700, c) * 9;
    const pond =
      ss(0.16, 0.34, fbm(x / 330 + 6, y / 330, 4)) * ss(200, 330, Math.hypot(x, y + 150)) * ss(-20, -120, c);
    h -= pond * 4.6;
    const pad = 1 - ss(60, 100, Math.hypot(x, y + 150));
    h = h * (1 - pad) + 2.4 * pad;
    const road = 1 - ss(17, 22, Math.abs(y - 0.92 * -(x + 1050) + 900 - 0) * 0.736);
    mBright = 0.85 + 0.15 * fbm(x / 40, y / 40, 3);
    mBright *= 1 - Math.max(pad * 0.75, road * 0.7 * ss(0, -60, x));
    if (c > -46) mBright = 0.15;
    mRock = 0;
    return h;
  },
  olympusbase(x, y) {
    // Lava plain, then the scarp that rings the volcano, then its gentle slope climbing out of sight.
    let h = fbm(x / 800, y / 800, 5) * 13 + fbm(x / 130, y / 130, 4) * 3 + ridged(x / 260, y / 520, 4) * 4;
    mRock = ss(-0.05, 0.5, fbm(x / 180 + 2, y / 180, 4)) * 0.75;
    const wob = fbm(x / 900, 3.1, 4) * 520 + fbm(x / 240, y / 700 + 8, 4) * 150,
      d = y - 1480 - wob * 0.8 + 260 * Math.sin(x / 1500);
    const t = ss(-260, 1950, d);
    if (t > 0) {
      // Buttresses and gullies high up, long fans of rubble below.
      const wx = x + fbm(x / 420, y / 420, 4) * 210,
        spur = ridged(wx / 640 + 1.7, y / 1250 + fbm(x / 500, 7, 2) * 0.5, 5),
        fan = ss(0, 0.32, t),
        face = ss(0.2, 0.95, t);
      h +=
        fan * 230 * (0.75 + 0.25 * spur) +
        bench(ss(0, 1, face + fbm(x / 300, y / 300, 3) * 0.05), 7, 0.55) *
          1330 *
          (0.66 + 0.34 * spur * (0.35 + 0.65 * face)) -
        4 * face * (1 - face) * ridged(wx / 130, y / 300, 4) * 60;
      h += Math.max(0, d - 1300) * 0.11;
      mRock = Math.max(mRock, ss(0.16, 0.36, t));
      mBright += 0.2 * t;
      mRim = t;
    }
    // Flow lobes with levees that poured down over the plain.
    for (const [c, w, end, k] of [
      [-760, 210, 160, 0],
      [640, 150, -260, 3.3],
      [1700, 260, 330, 6.1],
      [-2100, 240, -200, 9.4],
    ]) {
      const mid = c + 170 * Math.sin(y / 420 + k) + fbm(y / 200, k, 3) * 60,
        edge = Math.abs(x - mid) + fbm(x / 60, y / 60 + k, 3) * 26,
        on = ss(end - 60, end + 150, y) * (1 - ss(w * 0.72, w, edge)) * (1 - t * 0.7);
      if (on > 0) {
        const q = edge / w;
        h +=
          on *
          (15 +
            12 * Math.exp(-(((q - 0.42) / 0.15) ** 2)) -
            13 * Math.exp(-((q / 0.26) ** 2)) +
            ridged(x / 38, y / 38, 3) * 5);
        mRock = Math.max(mRock, on * 0.95);
        mBright -= on * 0.3;
      }
    }
    return h;
  },
  mercury(x, y) {
    let h = fbm(x / 900, y / 900, 5) * 26 + fbm(x / 210, y / 210, 4) * 4;
    mRock = 0.25 + 0.4 * ss(0, 0.6, fbm(x / 200, y / 200, 4));
    mBright = 0.4 + 0.5 * fbm(x / 500, y / 500, 4);
    // A lobed cliff where the crust was pushed over itself.
    const s =
        x * 0.5 - y * 0.87 - 800 + 190 * Math.sin((x * 0.87 + y * 0.5) / 420) + fbm(x / 170, y / 170, 4) * 90,
      up = ss(-150, 170, s) * (1 - 0.8 * ss(150, 2200, s));
    h += up * 165;
    mRock = Math.max(mRock, 0.6 * up);
    // Hollows: bright, shallow and flat-floored.
    const hd = Math.hypot(x + 470, y + 380) + fbm(x / 90, y / 90, 3) * 170,
      hz = 1 - ss(230, 380, hd),
      pit = ss(0.02, 0.16, fbm(x / 62, y / 62, 3)) * hz;
    h -= pit * 12;
    mDune = pit * 0.95;
    mBright += hz * 0.5;
    const far = ss(2500, 4000, Math.hypot(x, y));
    h += far * 420 * ridged(x / 1300, y / 1300, 5);
    mRim = far * 0.6;
    return h;
  },
  io(x, y) {
    let h = 13 + fbm(x / 700, y / 700, 5) * 16 + fbm(x / 120, y / 120, 4) * 3.2;
    mRock = ss(0, 0.5, fbm(x / 170 + 4, y / 170, 4)) * 0.7;
    mBright = 0.35 + 0.8 * fbm(x / 420 + 7, y / 420, 4);
    // The patera: a drop to a flat lake of lava with a crust, and one raised island.
    const e =
        -y -
        205 +
        130 * Math.sin(x / 430 + 0.4) +
        55 * Math.sin(x / 150 + 2) +
        fbm(x / 100, y / 100, 4) * 55 +
        (x * x) / 12000,
      isl = Math.hypot(x - 520, y + 1500) + fbm(x / 150, y / 150, 4) * 260,
      lake = ss(-8, 46, e) * (1 - ss(2900, 3150, -y)) * ss(380, 450, isl);
    if (lake > 0) {
      h = h * (1 - lake) - 14 * lake;
      mRock = lake < 0.98 ? 1 : 0;
      mDune = ss(0.86, 1, lake);
      mRim = lake;
    }
    // A tongue of fresh lava.
    const mid = -640 + 90 * Math.sin(y / 170),
      f =
        (1 - ss(30, 62, Math.abs(x - mid) + fbm(x / 40, y / 40, 3) * 26)) *
        ss(60, 150, y) *
        (1 - ss(620, 760, y));
    h += f * 4;
    mDune = Math.max(mDune, f * 0.9);
    mRock *= 1 - f;
    // Tilted blocks of crust.
    const m1 = ss(560, 1500, x * 0.86 + y * 0.5 + fbm(x / 300, y / 300, 4) * 240) * ss(2700, 1700, y),
      far = ss(2600, 3900, Math.hypot(x, y)) * ss(-2600, -1200, y);
    const r = ridged(x / 900 + 5, y / 900, 6);
    h += m1 * (90 + 900 * r * ss(900, 2600, x + y * 0.4)) + far * 700 * r;
    mRock = Math.max(mRock, m1 * 0.8, far * 0.7);
    mRim = Math.max(mRim, m1, far);
    mDune *= 1 - ss(0, 0.06, far * r);
    return h;
  },
  europa(x, y) {
    let h = fbm(x / 500, y / 500, 4) * 5 + ridged(x / 70, y / 70, 4) * 3.6 + fbm(x / 26, y / 26, 3) * 0.9;
    mRock = 0.35 + 0.5 * ridged(x / 60, y / 60, 3);
    mBright = 0.35 + 0.5 * fbm(x / 300, y / 300, 4);
    let stain = ss(0.0, 0.5, fbm(x / 190 + 3, y / 190, 4)) * 0.75;
    // Rafts: broken plates standing above frozen slush, each tilted its own way.
    const G = 560,
      ci = Math.floor(x / G),
      cj = Math.floor(y / G);
    let best = 1e9,
      sec = 1e9,
      bi = 0,
      bj = 0;
    const wx = x + fbm(x / 170, y / 170, 3) * 60,
      wy = y + fbm(x / 170 + 9, y / 170, 3) * 60;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          r1 = perm[perm[a & 255] + (b & 255)] / 255,
          r2 = perm[perm[(a + 31) & 255] + (b & 255)] / 255,
          d = Math.hypot(wx - (a + 0.2 + r1 * 0.6) * G, wy - (b + 0.2 + r2 * 0.6) * G);
        if (d < best) {
          sec = best;
          best = d;
          bi = a;
          bj = b;
        } else if (d < sec) sec = d;
      }
    const pick = perm[perm[(bi + 7) & 255] + ((bj + 3) & 255)] / 255,
      gap = sec - best,
      raft = pick > 0.42 ? ss(60, 86, gap) : 0;
    if (raft > 0) {
      const tx = (perm[(bi * 5 + bj) & 255] / 255 - 0.5) * 0.026,
        ty = (perm[(bj * 5 + bi + 40) & 255] / 255 - 0.5) * 0.026,
        g = Math.abs(((x * 0.8 + y * 0.6 + bi * 90) / 85) % 1),
        top =
          13 +
          24 * pick +
          (x - bi * G) * tx +
          (y - bj * G) * ty +
          5 * Math.abs(g - 0.5) +
          fbm(x / 60, y / 60, 3) * 1.2;
      h = h * (1 - raft) + top * raft;
      mRock = Math.max(mRock * (1 - raft), 4 * raft * (1 - raft));
      stain *= 1 - raft;
      mBright += raft * 0.5;
    }
    // A double ridge with a groove along its crest.
    const q = Math.abs(x * 0.72 + y * 0.69 + 430 + 60 * Math.sin(y / 700)),
      rg = Math.exp(-(((q - 46) / 30) ** 2));
    h = h * (1 - 0.8 * (1 - ss(60, 150, q))) + rg * 38 - Math.exp(-((q / 15) ** 2)) * 4;
    mRock = Math.max(mRock * ss(0, 160, q), rg * 0.5);
    stain = Math.max(
      stain * ss(60, 140, q),
      (1 - ss(6, 24, q)) * 0.95,
      Math.exp(-(((q - 120) / 34) ** 2)) * 0.8,
    );
    mDune = stain;
    mRim = 0;
    const far = ss(2700, 4000, Math.hypot(x, y));
    h += far * 46 * ridged(x / 700, y / 700, 4);
    return h;
  },
  enceladus(x, y) {
    let h = fbm(x / 700, y / 700, 5) * 20 + ridged(x / 150, y / 260, 4) * 9 + fbm(x / 40, y / 40, 3) * 1.4;
    mRock = 0.2 + 0.4 * ridged(x / 90, y / 90, 3);
    mBright = 0.7 + 0.4 * fbm(x / 400, y / 400, 3);
    // Parallel cracks between raised banks.
    for (const c of [-700, -3000, 2500]) {
      const q = Math.abs(y - c - 90 * Math.sin(x / 520 + c) - fbm(x / 160, c / 100, 4) * 90);
      h += Math.exp(-(((q - 125) / 95) ** 2)) * 78 * (0.75 + 0.5 * ridged(x / 130, y / 130, 3));
      const cut = 1 - ss(16, 78, q);
      h -= cut * (190 + h * 0.6);
      mRock = Math.max(mRock, 4 * cut * (1 - cut));
      mDune = Math.max(mDune, (1 - ss(60, 190, q + fbm(x / 50, y / 50, 3) * 60)) * 0.9);
      mRim = Math.max(mRim, 1 - ss(200, 400, q));
    }
    const far = ss(2600, 4000, Math.hypot(x, y));
    h += far * 200 * ridged(x / 900, y / 900, 5);
    return h;
  },
  pluto(x, y) {
    // Nitrogen ice: low domes with shallow troughs between them.
    const G = 620;
    const wx = x + fbm(x / 420, y / 420, 3) * 130,
      wy = y + fbm(x / 420 + 5, y / 420, 3) * 130,
      ci = Math.floor(wx / G),
      cj = Math.floor(wy / G);
    let best = 1e9,
      sec = 1e9;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          d = Math.hypot(
            wx - (a + 0.2 + (perm[perm[a & 255] + (b & 255)] / 255) * 0.6) * G,
            wy - (b + 0.2 + (perm[perm[(a + 50) & 255] + (b & 255)] / 255) * 0.6) * G,
          );
        if (d < best) {
          sec = best;
          best = d;
        } else if (d < sec) sec = d;
      }
    const gap = sec - best;
    let h = ss(0, 260, gap) * 16 + fbm(x / 60, y / 60, 3) * 0.7 - Math.exp(-((gap / 20) ** 2)) * 5;
    mDune = ss(20, 90, gap) * 0.95;
    mBright = 0.3 + 0.6 * ss(0, 160, gap);
    mRock = 0.35 * (1 - ss(0, 60, gap));
    const pd = Math.hypot(x - 620, y + 560) + fbm(x / 150, y / 150, 3) * 260,
      pit = ss(0.06, 0.3, noise(x / 34, y / 34)) * (1 - ss(260, 430, pd));
    h -= pit * 9;
    // Mountains of water ice along the western shore.
    const t = ss(950, 2500, -x - y * 0.25 + fbm(x / 520, y / 520, 4) * 700),
      hill = ss(0.5, 0.72, ridged(x / 330, y / 330, 3)) * ss(600, 1100, -x) * 60;
    if (t > 0) {
      const r = ridged(x / 1500 + 2, y / 1500, 6),
        k = ridged(x / 520, y / 520 + 4, 4);
      h += t * (60 + 900 * r * r + 230 * k * t);
      mRock = Math.max(mRock, t * 0.9);
      mDune *= 1 - ss(0, 0.15, t);
      mBright += t * ss(0.45, 0.8, r) * 0.5;
      mRim = t;
    }
    h += hill;
    if (hill > 4) {
      mDune *= 0.2;
      mRock = Math.max(mRock, 0.8);
    }
    return h;
  },
  gale(x, y) {
    let h = fbm(x / 700, y / 700, 5) * 12 + fbm(x / 120, y / 120, 4) * 2.4;
    mRock = ss(-0.1, 0.5, fbm(x / 190, y / 190, 4)) * 0.7;
    // Mount Sharp fills the south: benches low down, steep fluted rock above.
    const n = fbm(x / 620, y / 620, 5),
      t = ss(480, 4000, y + n * 640 - Math.abs(x) * 0.12),
      gul = ridged(x / 760 + 4, y / 1500, 5);
    const lift =
      bench(ss(0, 0.3, t), 6) * 150 +
      bench(ss(0.16, 1, t), 9, 0.35) *
        1020 *
        (0.8 + 0.2 * gul) *
        (0.72 + 0.28 * Math.exp(-((x - 500) ** 2) / 3.2e6));
    h = h * (1 - t * 0.6) + lift;
    mRock = Math.max(mRock, ss(0.02, 0.14, t) * (0.6 + 0.4 * gul));
    mBright += t * 0.3;
    const rim = ss(2300, 4000, -y + n * 500);
    h += rim * (90 + 430 * ridged(x / 1200, y / 1200 + 7, 6));
    mRock = Math.max(mRock, rim * 0.7);
    mRim = Math.max(rim, t);
    return h + dunes(x, y, -640, 470, 180, 430);
  },
  olympus(x, y) {
    let h =
      fbm(x / 900, y / 900, 4) * 9 +
      fbm(x / 160, y / 160, 4) * 3.2 +
      ridged(x / 240 + y / 900, y / 420, 4) * 3.4;
    mRock = ss(0.1, 0.6, fbm(x / 170 + 3, y / 170, 4)) * 0.8;
    // The caldera: scalloped cliffs stepping down to a lava floor.
    const edge =
        40 +
        95 * Math.sin(x / 330 + 0.9) +
        60 * Math.sin(x / 140 + 2.2) +
        fbm(x / 110, y / 110, 4) * 62 +
        (x * x) / 9000,
      d = -y - edge;
    if (d > -60) {
      const a = ss(-22, 210, d),
        b = ss(330, 640, d + fbm(x / 260, y / 260, 3) * 150),
        c = ss(960, 1330, d + fbm(x / 300 + 8, y / 300, 3) * 200),
        gul = ridged(x / 62, y / 210, 4);
      h -= bench(a, 5) * 330 + bench(b, 4) * 300 + bench(c, 4) * 330;
      const cliff = 4 * Math.max(a * (1 - a), b * (1 - b), c * (1 - c));
      h -= cliff * gul * 24;
      mRock = Math.max(mRock, cliff);
      mRim = Math.max(a, 0);
    }
    return h;
  },
  marineris(x, y) {
    let h = fbm(x / 800, y / 800, 5) * 16 + fbm(x / 130, y / 130, 4) * 2.8;
    mRock = ss(-0.1, 0.5, fbm(x / 200 + 5, y / 200, 4)) * 0.7;
    const wall = (d: number, k: number) => {
      const t = ss(1500, 3950, d + fbm(x / 900 + k, y / 900, 4) * 420);
      if (t <= 0) return;
      // Spur and gully: buttresses above, long talus slopes below.
      const spur = ridged(x / 620 + k * 3.1, y / 1900 + k, 5);
      h +=
        Math.pow(t, 0.82) * 2300 * (0.38 + 0.62 * spur * (0.4 + 0.6 * t) + 0.2 * t) +
        bench(ss(0.7, 1, t), 5) * 260;
      mRock = Math.max(mRock, ss(0.12, 0.5, t));
      mRim = Math.max(mRim, t);
    };
    wall(-y, 0);
    wall(y * 0.92 + 160, 5);
    const sd = Math.hypot((x + 640) / 1.5, y - 1080) + fbm(x / 160, y / 160, 4) * 170,
      sl = 1 - ss(260, 480, sd);
    if (sl > 0) {
      h += sl * (24 + 20 * ridged(x / 85, y / 85, 4));
      mRock = Math.max(mRock, sl * 0.9);
    }
    return h + dunes(x, y, 760, 330, 220, 470);
  },
  chryse(x, y) {
    mRock = 0.35 + 0.65 * ss(-0.2, 0.5, fbm(x / 90, y / 90, 4));
    const far = ss(2400, 4000, Math.hypot(x, y));
    mRim = far * 0.4;
    return (
      fbm(x / 600, y / 600, 5) * 11 +
      fbm(x / 70, y / 70, 4) * 1.9 +
      far * 60 * ridged(x / 900, y / 900, 4) +
      dunes(x, y, 330, -400, 90, 260, 21, 1.8) +
      dunes(x, y, -260, 190, 40, 170, 17, 1.4)
    );
  },
  pole(x, y) {
    const n = fbm(x / 1000, y / 1000, 4),
      u = (x * 0.55 + y * 0.84) / 1150 + n * 0.6,
      p = u - Math.floor(u);
    // Asymmetric spiral troughs: a layered cliff facing one way, a long ice slope the other.
    const t = p < 0.17 ? ss(0, 0.17, p) : 1 - ss(0.17, 1, p),
      face = p < 0.17 ? 4 * (p / 0.17) * (1 - p / 0.17) : 0;
    mRock = face;
    mBright = 0.75 + n * 0.3;
    mDune = 0.42 * (1 - face);
    mRim = 0.6;
    return (
      (p < 0.17 ? bench(t, 7, 0.75) : t) * 105 +
      n * 40 +
      fbm(x / 140, y / 140, 4) * 1.6 -
      face * ridged(x / 80, y / 80, 3) * 7
    );
  },
  noctis(x, y) {
    const n = fbm(x / 420, y / 420, 5),
      G = 1450,
      wx = x + 330 + fbm(x / 700, y / 700, 4) * 420,
      wy = y - 300 + fbm(x / 700 + 9, y / 700, 4) * 420,
      ci = Math.floor(wx / G),
      cj = Math.floor(wy / G);
    let a1 = 1e9,
      a2 = 1e9;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          d = Math.hypot(
            wx - (a + 0.2 + (perm[perm[a & 255] + (b & 255)] / 255) * 0.6) * G,
            wy - (b + 0.2 + (perm[perm[(a + 50) & 255] + (b & 255)] / 255) * 0.6) * G,
          );
        if (d < a1) {
          a2 = a1;
          a1 = d;
        } else if (d < a2) a2 = d;
      }
    const spur = ridged(x / 300 + 2, y / 300, 4),
      own = (1 - ss(150, 440, Math.abs(y + 640 + 70 * Math.sin(x / 330)) + n * 160)) * ss(130, 210, -y),
      maze = (1 - ss(90, 520, a2 - a1 + n * 150)) * ss(260, 620, Math.hypot(x, y)),
      c = Math.max(own, maze),
      t = bench(c, 7, 0.5),
      wall = 4 * c * (1 - c);
    mRock = Math.max(0.35 * ss(0, 0.5, n), wall);
    mBright = 0.5 + n * 0.5;
    mRim = c;
    return (
      fbm(x / 800, y / 800, 4) * 16 +
      n * 6 -
      t * 430 -
      wall * spur * 60 +
      dunes(x, y, 60, -660, 120, 330, 26, 2.2) * ss(0.8, 1, c)
    );
  },
  victoria(x, y) {
    const cy = -575,
      r = Math.hypot(x, y - cy),
      a = Math.atan2(y - cy, x),
      R = 372 + 26 * Math.sin(a * 9 + 1) + 17 * Math.sin(a * 17 + 2) + fbm(x / 60, y / 60, 3) * 16,
      d = R - r;
    let h = fbm(x / 900, y / 900, 4) * 7;
    const w = (x * 0.9 + y * 0.43) / 7.5 + fbm(x / 60, y / 60, 3) * 1.4,
      p = w - Math.floor(w);
    if (d < 0) {
      h += (p < 0.6 ? ss(0, 0.6, p) : 1 - ss(0.6, 1, p)) * 0.42;
      mDune = 0.42;
    }
    h += Math.exp(-((d / 90) ** 2)) * 4.5;
    if (d > 0) {
      const c = ss(0, 26, d) * 0.34 + ss(20, 230, d) * 0.66;
      h -= c * 66;
      mRock = 1 - ss(20, 60, d) * 0.7;
      mBright = 0.75 - 0.4 * ss(60, 200, d);
      mRim = 1;
      h += dunes(x, y, 0, cy, 90, 190, 24, 3.4);
    } else {
      mRock = 0.12;
      mBright = 0.45 + 0.3 * fbm(x / 200, y / 200, 3);
    }
    return h;
  },
  hadley(x, y) {
    let h = fbm(x / 900, y / 900, 4) * 14 + fbm(x / 210, y / 210, 4) * 2.6;
    mRock = 0.25 + 0.3 * ss(0, 0.5, fbm(x / 150, y / 150, 3));
    mBright = 0.4;
    const c = -395 + 150 * Math.sin(y / 430) + 75 * Math.sin(y / 170 + 1),
      q = Math.abs(x - c) + fbm(x / 70, y / 70, 3) * 14,
      cut = 1 - ss(18, 205, q);
    h -= Math.pow(cut, 0.85) * 128 - 4 * Math.exp(-(((q - 225) / 40) ** 2));
    mRock = Math.max(mRock, ss(0.1, 0.5, cut) * (0.6 + 0.4 * (1 - ss(0.5, 1, cut))));
    mRim = cut;
    // Smooth, rounded mountains: nothing has sharpened them but dust.
    const m = (cx: number, cy: number, r: number, t: number) => {
      const d = Math.hypot(x - cx, y - cy) + fbm(x / 520 + cx, y / 520, 4) * r * 0.16,
        k = 1 - ss(0, r, d);
      h += t * Math.pow(k, 1.5) * (0.9 + 0.25 * fbm(x / 230, y / 230, 4));
      mRim = Math.max(mRim, k);
      mBright += k * 0.5;
    };
    m(1500, 2500, 2300, 1180);
    m(3200, -1700, 2500, 1350);
    m(-3300, -2900, 1700, 520);
    m(700, -3900, 1500, 700);
    return h;
  },
  malapert(x, y) {
    const r = Math.hypot(x, y),
      n = fbm(x / 700, y / 700, 5);
    mRock = 0.2 + 0.4 * ss(0, 0.5, fbm(x / 160, y / 160, 3));
    mBright = 0.45 + n * 0.4;
    const far = ss(2000, 3900, r);
    return (
      34 * n +
      fbm(x / 170, y / 170, 4) * 3.4 +
      170 * Math.exp(-((Math.hypot(x + 380, y - 420) / 640) ** 2)) -
      620 * ss(420, 2300, r + n * 500) +
      far * 330 * Math.pow(ss(-0.3, 0.8, fbm(x / 1500 + 5, y / 1500, 5)), 1.3)
    );
  },
  /** Hadley Rille as NASA measured it, 87.5 metres from point to point. The lunar module stands at x 0, z -2300. */
  apollo15(x, y) {
    const u = 0.52 + x / 55998,
      v = 0.48 + (y + 2300) / 55998,
      s = Math.hypot(dem(u + 0.0016, v) - dem(u - 0.0016, v), dem(u, v + 0.0016) - dem(u, v - 0.0016)) / 179;
    mRock = 0.2 + 0.25 * ss(0, 0.5, fbm(x / 150, y / 150, 3)) + 0.6 * ss(0.24, 0.6, s);
    mBright = 0.4 + 0.3 * ss(0.1, 0.4, s);
    mRim = 0.75 * ss(0.12, 0.4, s);
    return (
      dem(u, v) + fbm(x / 210, y / 210, 4) * 2.2 + ss(0.15, 0.5, s) * (ridged(x / 120, y / 120, 4) - 0.4) * 9
    );
  },
  /** Victoria Crater as seen from orbit by HiRISE, 1.3 metres from point to point. The middle of the crater is at 0, 0. */
  opportunity(x, y) {
    const u = 0.47 + x / 835,
      v = 0.46 + y / 835,
      e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2,
      k = 1 - ss(0.86, 0.99, e),
      r = Math.hypot(x, y),
      s = Math.hypot(dem(u + 0.006, v) - dem(u - 0.006, v), dem(u, v + 0.006) - dem(u, v - 0.006)) / 10;
    const w = (x * 0.9 + y * 0.43) / 7.5 + fbm(x / 60, y / 60, 3) * 1.4,
      p = w - Math.floor(w),
      out = ss(330, 420, r);
    const rip = (p < 0.6 ? ss(0, 0.6, p) : 1 - ss(0.6, 1, p)) * 0.3 * out;
    mDune = Math.max(0.42 * out, (1 - ss(90, 190, r)) * 0.9);
    mRock = k * Math.max(0.1, ss(0.35, 0.9, s));
    mBright = 0.45 + 0.3 * fbm(x / 200, y / 200, 3) + 0.25 * ss(0.3, 0.8, s) * k;
    mRim = k;
    return (
      (dem(u, v) - 72) * k + fbm(x / 900, y / 900, 4) * 5 * out + rip + dunes(x, y, 0, 0, 70, 170, 22, 1.2)
    );
  },
  tycho(x, y) {
    const n = fbm(x / 420, y / 420, 5);
    let h = n * 16 + ridged(x / 120, y / 120, 4) * 7 + fbm(x / 40, y / 40, 3) * 1.6;
    mRock = 0.35 + 0.5 * ridged(x / 90, y / 90, 3);
    mBright = 0.4 + n * 0.4;
    const pk = (cx: number, cy: number, r: number, t: number) => {
      const k = 1 - ss(0, r, Math.hypot(x - cx, y - cy) + fbm(x / 300 + 3, y / 300, 5) * r * 0.26);
      if (k > 0) {
        h +=
          t * Math.pow(k, 1.25) * (0.86 + 0.2 * ridged(x / 520, y / 520, 4)) +
          k * 26 * fbm(x / 70, y / 70, 4);
        mRock = Math.max(mRock, k * 0.7);
        mRim = Math.max(mRim, k);
        mBright += k * 0.3;
      }
    };
    pk(120, -2050, 1350, 760);
    pk(980, -1750, 700, 260);
    const R = Math.hypot(x, y + 500) + fbm(x / 800, y / 800, 4) * 520,
      w = ss(2650, 4350, R);
    h += bench(w, 5, 0.55) * 1150 * (0.85 + 0.3 * ridged(x / 700, y / 700, 5));
    mRim = Math.max(mRim, w);
    mRock = Math.max(mRock, w * 0.8);
    return h;
  },
  maxwell(x, y) {
    const u = x * 0.5 + y * 0.87 + fbm(x / 900, y / 900, 4) * 330,
      w = Math.abs(((((u / 980) % 1) + 1) % 1) - 0.5) * 2,
      r = ridged(x / 760 + 3, y / 760, 6),
      k = ss(140, 900, Math.hypot(x, y));
    mRock = 0.4 + 0.5 * r;
    mBright = 0.35 + 0.5 * fbm(x / 160, y / 160, 4);
    mRim = 0.5;
    return (
      fbm(x / 300, y / 300, 5) * 24 +
      ridged(x / 110, y / 110, 4) * 9 +
      k * (Math.pow(w, 1.5) * 260 + 560 * r * r * (0.4 + 0.6 * w))
    );
  },
  dragonfly(x, y) {
    const w = (x + fbm(x / 900, y / 1500, 4) * 170 + 330) / 880,
      p = w - Math.floor(w),
      k = p < 0.36 ? 0 : ss(0.36, 0.76, p) * (1 - ss(0.76, 0.95, p)),
      top = 0.8 + 0.45 * fbm(x / 700, y / 700, 3),
      q = (x * 0.8 + y * 0.6) / 13 + fbm(x / 60, y / 60, 3),
      f = q - Math.floor(q);
    mDune = ss(0.02, 0.2, k);
    mRock = (1 - mDune) * 0.55;
    mBright = 0.5 + 0.4 * fbm(x / 120, y / 120, 3);
    mRim = mDune * 0.4;
    const far = ss(2700, 4000, -y);
    return (
      fbm(x / 500, y / 500, 4) * 5 +
      k * 88 * top +
      mDune * ss(0, 1, f < 0.7 ? f / 0.7 : (1 - f) / 0.3) * 0.7 +
      far * 260 * ridged(x / 1000, y / 1000, 5)
    );
  },
  phobos(x, y) {
    const r2 = x * x + y * y;
    let h = fbm(x / 700, y / 700, 5) * 40 + fbm(x / 150, y / 150, 4) * 5 - r2 / 22200;
    mRock = 0.25 + 0.3 * ss(0, 0.5, fbm(x / 140, y / 140, 3));
    mBright = 0.45 + 0.4 * fbm(x / 400, y / 400, 4);
    for (const [c, s] of [
      [-210, 0.32],
      [330, 0.25],
      [-900, 0.4],
      [1100, 0.3],
      [-1700, 0.36],
    ]) {
      const q = Math.abs(x - c - y * s + 16 * Math.sin(y / 45));
      h -= (1 - ss(8, 62, q)) * 17;
    }
    return h;
  },
  ganymede(x, y) {
    const zone = ss(-60, 140, y * 0.8 - x * 0.35 - 60 + fbm(x / 500, y / 500, 4) * 260),
      u = x * 0.86 + y * 0.5 + fbm(x / 900, y / 900, 3) * 120,
      g =
        Math.pow(0.5 + 0.5 * Math.sin(u / 23), 1.6) * 13 + Math.pow(0.5 + 0.5 * Math.sin(u / 71 + 1), 2) * 22;
    mRock = 0.3 + 0.4 * zone * (0.5 + 0.5 * Math.sin(u / 23));
    mBright = 0.3 + 0.55 * zone + 0.3 * fbm(x / 200, y / 200, 4);
    mDune = zone * 0.5 * ss(0.3, 0.9, 0.5 + 0.5 * Math.sin(u / 23));
    const far = ss(2600, 4000, Math.hypot(x, y));
    return (
      fbm(x / 800, y / 800, 5) * 22 +
      fbm(x / 120, y / 120, 4) * 3 +
      zone * g * ss(40, 160, Math.hypot(x, y)) +
      far * 240 * ridged(x / 900, y / 900, 5)
    );
  },
  callisto(x, y) {
    let h = fbm(x / 900, y / 900, 5) * 20 + fbm(x / 160, y / 160, 4) * 3;
    mRock = 0.2;
    mBright = 0.3 + 0.35 * fbm(x / 300, y / 300, 4);
    const ring = Math.hypot(x + 3600, y + 3300) + fbm(x / 500, y / 500, 4) * 170,
      p = (((ring / 1020) % 1) + 1) % 1,
      s = p < 0.14 ? ss(0, 0.14, p) : 1 - ss(0.14, 0.75, p);
    h += s * 78;
    mRock = Math.max(mRock, p < 0.14 ? 0.8 : 0);
    // Knobs of bright ice left standing in dark dust.
    const G = 210,
      ci = Math.floor(x / G),
      cj = Math.floor(y / G);
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          r1 = perm[perm[a & 255] + (b & 255)] / 255,
          r2 = perm[perm[(a + 31) & 255] + (b & 255)] / 255,
          r3 = perm[perm[(a + 77) & 255] + (b & 255)] / 255;
        if (r3 < 0.35) continue;
        const px = (a + 0.15 + r1 * 0.7) * G,
          py = (b + 0.15 + r2 * 0.7) * G;
        if (Math.hypot(px, py) < 90) continue;
        const R = 30 + 26 * r3 * r3,
          d = (Math.hypot(x - px, y - py) * (1 + 0.22 * noise(x / 17, y / 17))) / R;
        if (d < 1.4) {
          const k = Math.pow(1 - ss(0, 1.35, d), 1.35);
          h += k * (26 + 104 * r3 * r3) * (1 + 0.16 * noise(x / 12, y / 12));
          mDune = Math.max(mDune, ss(0.16, 0.5, k));
          mRock = Math.max(mRock, k * 0.6);
          mRim = Math.max(mRim, k);
        }
      }
    return h;
  },
  mimas(x, y) {
    let h = fbm(x / 800, y / 800, 5) * 26 + fbm(x / 160, y / 160, 4) * 4;
    mRock = 0.3 + 0.3 * ss(0, 0.5, fbm(x / 150, y / 150, 3));
    mBright = 0.5 + 0.4 * fbm(x / 400, y / 400, 4);
    const k = 1 - ss(0, 1250, Math.hypot(x + 60, y + 2150) + fbm(x / 420, y / 420, 5) * 330);
    if (k > 0) {
      h += 940 * Math.pow(k, 1.15) * (0.8 + 0.35 * ridged(x / 420, y / 420, 5));
      mRim = k;
      mRock = Math.max(mRock, k * 0.7);
    }
    const w = ss(2500, 4200, Math.hypot(x, y + 600) + fbm(x / 800, y / 800, 4) * 420);
    h += bench(w, 4, 0.4) * 900 * (0.85 + 0.3 * ridged(x / 800, y / 800, 5));
    mRim = Math.max(mRim, w);
    return h;
  },
  iapetus(x, y) {
    let h = fbm(x / 900, y / 900, 5) * 24 + fbm(x / 170, y / 170, 4) * 3.4;
    mRock = 0.25 + 0.3 * ss(0, 0.5, fbm(x / 150, y / 150, 3));
    mBright = 0.4 + 0.4 * fbm(x / 300, y / 300, 4);
    const q = Math.abs(y + 2050 + fbm(x / 900, y / 900, 4) * 260),
      k = 1 - ss(0, 1330, q),
      r = ridged(x / 560 + 1, y / 560, 6);
    if (k > 0) {
      h += 1180 * Math.pow(k, 1.12) * (0.84 + 0.24 * r) + k * 50 * fbm(x / 130, y / 130, 5);
      mRim = k;
      mRock = Math.max(mRock, k * 0.8);
      mDune = Math.max(mDune, ss(0.55, 0.8, r) * ss(0.45, 0.8, k) * 0.85);
    }
    const s = 1 - ss(70, 190, Math.hypot(x + 640, y + 640) + fbm(x / 50, y / 50, 3) * 50);
    mDune = Math.max(mDune, s * 0.8);
    return h;
  },
  miranda(x, y) {
    let h =
      fbm(x / 700, y / 700, 5) * 22 + ridged(x / 260 + 2, y / 420, 4) * 14 + fbm(x / 120, y / 120, 4) * 2.6;
    mRock = 0.3;
    mBright = 0.45 + 0.4 * fbm(x / 300, y / 300, 4);
    const edge = 150 + 80 * Math.sin(x / 410) + 45 * Math.sin(x / 150 + 1) + fbm(x / 170, y / 900, 4) * 90,
      d = -y - edge,
      flute = ridged(x / 74, y / 1600, 4);
    if (d > -70) {
      const a = ss(-6, 480, d + flute * 60),
        t = Math.pow(a, 0.62);
      h = h * (1 - 0.4 * a) - t * 1420 + 4 * a * (1 - a) * (flute - 0.5) * 120;
      mRock = Math.max(mRock, Math.min(1, 5 * a * (1 - a)));
      mRim = Math.max(a, 0);
      const far = ss(2500, 4000, -y);
      h += far * 900 * ridged(x / 1100, y / 1100, 5);
    }
    return h;
  },
  triton(x, y) {
    const G = 430,
      wx = x + fbm(x / 300, y / 300, 3) * 90,
      wy = y + fbm(x / 300 + 5, y / 300, 3) * 90,
      ci = Math.floor(wx / G),
      cj = Math.floor(wy / G);
    let a1 = 1e9,
      a2 = 1e9;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          d = Math.hypot(
            wx - (a + 0.2 + (perm[perm[a & 255] + (b & 255)] / 255) * 0.6) * G,
            wy - (b + 0.2 + (perm[perm[(a + 50) & 255] + (b & 255)] / 255) * 0.6) * G,
          );
        if (d < a1) {
          a2 = a1;
          a1 = d;
        } else if (d < a2) a2 = d;
      }
    const gap = a2 - a1,
      mel = ss(-200, 500, x * 0.4 + y + fbm(x / 500, y / 500, 3) * 300);
    let h =
      fbm(x / 900, y / 900, 4) * 18 +
      fbm(x / 90, y / 90, 4) * 1.6 +
      mel * (Math.exp(-((gap / 55) ** 2)) * 42 - ss(0, 220, gap) * 12);
    mRock = 0.2 + 0.5 * mel * Math.exp(-((gap / 60) ** 2));
    mBright = 0.6 + 0.35 * fbm(x / 260, y / 260, 4);
    // Dark fans, all blown the same way.
    for (const [sx, sy, L] of [
      [-420, -420, 900],
      [-900, -2300, 1500],
      [1300, -2900, 1500],
      [700, -700, 620],
      [-1700, -900, 1100],
    ]) {
      const u = (x - sx) * 0.82 + (y - sy) * 0.57,
        v = -(x - sx) * 0.57 + (y - sy) * 0.82;
      if (u > -40 && u < L)
        mDune = Math.max(
          mDune,
          (1 - ss(0.35, 1, Math.abs(v) / (30 + u * 0.2 + fbm(x / 60, y / 60, 3) * 30))) *
            (1 - ss(0.2, 1, u / L)) *
            0.95 *
            ss(-40, 10, u),
        );
    }
    const far = ss(2600, 4000, Math.hypot(x, y));
    return h + far * 150 * ridged(x / 900, y / 900, 4);
  },
  charon(x, y) {
    let h = fbm(x / 800, y / 800, 5) * 20 + fbm(x / 140, y / 140, 4) * 3;
    mRock = 0.3;
    mBright = 0.45 + 0.4 * fbm(x / 300, y / 300, 4);
    const n = fbm(x / 520, y / 520, 4),
      a = ss(0, 520, -y - 215 - 70 * Math.sin(x / 370) + n * 90),
      b = ss(2350, 3000, -y + n * 260 + 120 * Math.sin(x / 600)),
      t = bench(a, 4, 0.55) - bench(b, 4, 0.55),
      sp = ridged(x / 190, y / 420, 4),
      w = 4 * Math.max(a * (1 - a), b * (1 - b));
    h += -t * 760 + w * (sp - 0.5) * 90 + b * 240 * ridged(x / 900, y / 900, 5);
    mRock = Math.max(mRock, w);
    mRim = Math.max(a, b);
    const isl = (1 - ss(90, 330, Math.hypot(x - 700, (y + 1500) * 0.6) + fbm(x / 90, y / 90, 4) * 90)) * a;
    h += isl * 330 * (0.7 + 0.5 * sp);
    mRock = Math.max(mRock, isl);
    return h;
  },
  blades(x, y) {
    const w = (x + fbm(x / 700, y / 1100, 4) * 190 * ss(60, 400, Math.hypot(x, y))) / 425,
      i = Math.floor(w),
      p = w - i,
      tall = 0.55 + 0.5 * ss(0, 1, 0.5 + noise(i * 3.7, y / 760)) + 0.2 * noise(i * 1.9, y / 210),
      k = Math.pow(1 - Math.abs(2 * p - 1), 1.45),
      fl = ridged(x / 90, y / 46, 3);
    mRock = 0.35 + 0.6 * ss(0.15, 0.6, k);
    mBright = 0.35 + 0.6 * k;
    mDune = ss(0.55, 0.85, k) * 0.55;
    mRim = k;
    return fbm(x / 300, y / 300, 4) * 9 + k * 205 * tall - k * (1 - k) * fl * 34;
  },
  ceres(x, y) {
    const n = fbm(x / 420, y / 420, 5);
    let h = n * 18 + fbm(x / 120, y / 120, 4) * 3.4;
    mRock = 0.35 + 0.3 * ss(0, 0.5, fbm(x / 130, y / 130, 3));
    mBright = 0.4 + n * 0.4;
    const f = Math.min(Math.abs(noise(x / 420 + 3, y / 420)), Math.abs(noise(x / 260, y / 260 + 8)));
    h -= (1 - ss(0.012, 0.05, f)) * 9 * ss(90, 260, Math.hypot(x, y));
    const d = Math.hypot(x - 60, y + 900),
      dn = fbm(x / 110, y / 110, 5),
      pit = 1 - ss(260, 520, d);
    h -= pit * 60;
    h += 120 * Math.pow(1 - ss(0, 230, d), 1.2) * (0.85 + 0.3 * dn);
    mDune = Math.max(
      (1 - ss(200, 480, d + dn * 330)) * 0.97,
      ss(0.12, 0.3, fbm(x / 95 + 4, y / 95, 4)) * (1 - ss(150, 420, Math.hypot(x - 1150, y + 700))) * 0.9,
    );
    const w = ss(2500, 4100, Math.hypot(x, y + 500) + fbm(x / 800, y / 800, 4) * 480);
    h += bench(w, 4, 0.5) * 820 * (0.85 + 0.35 * ridged(x / 700, y / 700, 5));
    mRim = Math.max(w, pit * 0.6);
    mRock = Math.max(mRock, w * 0.7);
    return h;
  },
  moon(x, y) {
    mRock = 0.25 + 0.3 * ss(0, 0.5, fbm(x / 150, y / 150, 3));
    return fbm(x / 1100, y / 1100, 4) * 16 + fbm(x / 210, y / 210, 4) * 2.6;
  },
  venus(x, y) {
    let h = fbm(x / 1000, y / 1000, 5) * 26 + fbm(x / 210, y / 210, 3) * 4;
    const q = (h + fbm(x / 34, y / 34, 4) * 2.2) / 1.5,
      f = q - Math.floor(q);
    h = (Math.floor(q) + ss(0.62, 0.98, f)) * 1.5; // stacked slabs
    mRock = 0.45 + 0.55 * ss(0.5, 0.9, f);
    mBright = 0.4 + 0.4 * fbm(x / 60, y / 60, 3);
    const r = ridged(x / 1500 + 2, y / 1500, 5);
    h += Math.pow(r, 3) * 70;
    const v = Math.hypot(x + 1900, y + 3100);
    h += 560 * Math.pow(1 - ss(0, 2700, v), 1.7) - (v < 260 ? 60 * (1 - ss(150, 260, v)) : 0);
    mRim = 0.5;
    return h;
  },
  titan(x, y) {
    const n = fbm(x / 620, y / 620, 5),
      land = ss(-60, 900, y + 320 + n * 420 + 90 * Math.sin(x / 210)),
      r = ridged(x / 540 + 1, y / 540, 6);
    let h =
      -7 +
      land * 13 +
      Math.pow(ss(0.2, 1, land), 1.4) * 150 * Math.pow(r, 1.4) +
      fbm(x / 80, y / 80, 4) * 1.5 * land;
    // Channels cut by methane, running down to the sea.
    const c = Math.abs(x - 380 - 130 * Math.sin(y / 260) - 60 * Math.sin(y / 95)),
      cut = (1 - ss(16, 62, c)) * ss(-200, 60, y);
    h -= cut * (h + 0.4) * 0.92;
    mRock = Math.max(0.3 * land, cut * 0.8);
    mBright = 0.3 + 0.5 * land;
    mRim = land * 0.5;
    mDune = 0;
    return h;
  },
  fuji(x, y) {
    let h =
      (1.3 + 6.6 * ss(-64, 6, y)) * unlevel(x, y) +
      fbm(x / 210, y / 210, 4) * 2.6 * ss(30, 120, Math.hypot(x, y)) +
      ss(60, 900, y) * (26 + 60 * fbm(x / 500, y / 500, 4));
    const w = y + 74 + 16 * Math.sin(x / 90) + fbm(x / 80, y / 80, 3) * 12,
      lake = ss(0, -26, w) * ss(-1300, -1120, y + fbm(x / 260, y / 260, 4) * 150);
    h = h * (1 - lake) - 9 * lake;
    const dx = x + 60,
      dy = y + 3150,
      r = Math.hypot(dx, dy),
      a = Math.atan2(dy, dx),
      g = ridged(a * 5.5, r / 1500 + 2, 4),
      k = Math.exp(-r / 860),
      low = ss(1500, 900, r);
    const cone =
      1380 * k -
      160 * Math.exp(-((r / 105) ** 2)) -
      low * (1 - k) * (g * 74 + 10 * ridged(a * 22, r / 300, 3)) * ss(60, 300, r);
    h += Math.max(0, cone - 38) * ss(-1000, -1500, y);
    const hill = ss(-1150, -1500, y) * (1 - ss(0.12, 0.3, k)) + ss(1400, 2600, Math.abs(x));
    h += Math.min(1, hill) * 130 * Math.pow(ridged(x / 760 + 2, y / 760, 5), 1.6);
    mRock = ss(0.22, 0.4, k) * 0.8;
    mBright = ss(0.4, 0.24, k) * 0.95 + 0.1 * fbm(x / 40, y / 40, 3);
    if (Math.abs(x) < 3.4 + 0.6 * noise(x / 3, y / 5) && y > -58) mBright = 0.28;
    if (w < 7) mBright *= ss(-4, 7, w);
    mRim = Math.max(k, lake);
    return h;
  },
  moraine(x, y) {
    const c = 60 * Math.sin(y / 420),
      wv = fbm(x / 110, y / 110, 4) * 34,
      ax = Math.abs(x - c),
      W = 150 + 60 * Math.sin(-y / 640) - 40 * ss(-200, 0, y),
      lake = ss(W + 14, W - 20, ax + wv) * ss(-26, -62, y + wv * 0.3) * ss(-1720, -1600, y);
    let h =
      (1.4 + 12 * ss(-40, 4, y)) * unlevel(x, y) +
      fbm(x / 120, y / 120, 4) * 3 * ss(30, 100, Math.hypot(x, y));
    h = h * (1 - lake) - 15 * lake;
    const side = Math.max(0, ax + wv - W - 6),
      end = ss(-1650, -3300, y),
      t = Math.max(ss(20, 1350, side) * ss(700, 120, y), end),
      r = ridged(x / 760 + 3.4, y / 900 + 1, 6),
      pk = Math.pow(0.5 + 0.5 * Math.cos((y + 0.45 * ax * Math.sign(x)) / 118), 1.4);
    h += side * 0.1 + t * (330 + 1050 * r * (0.45 + 0.55 * pk)) + bench(t, 9, 0.6) * 160;
    h += ss(700, 2200, y) * 300 * ridged(x / 900, y / 900, 5);
    mRock = ss(0.22, 0.45, t) * 0.9;
    mBright = (1 - ss(0.16, 0.36, t)) * 0.95;
    if (y > -44 && Math.abs(x) < 3 + fbm(x / 9, y / 9, 2) * 2) mBright = 0.35;
    if (lake > 0.02) mBright *= 1 - lake;
    mRim = Math.max(t, lake);
    return h;
  },
  lavender(x, y) {
    let h = fbm(x / 900, y / 900, 4) * 24 + fbm(x / 200, y / 200, 3) * 1.4;
    const far = ss(1300, 3600, Math.hypot(x, y));
    h += far * 420 * Math.pow(ridged(x / 1500 + 5, y / 1500, 5), 1.7);
    const f = Math.max(Math.abs(x) - 210, Math.abs(y + 60) - 330),
      field = 1 - ss(-4, 2, f),
      farm = 1 - ss(30, 44, Math.hypot(x - 62, (y + 190) * 1.25)),
      path = Math.abs(((((y + 60) % 190) + 190) % 190) - 95) < 3 ? 1 : 0;
    mDune = field * (1 - farm) * (1 - path) * 0.62;
    const second = 1 - ss(-4, 2, Math.max(Math.abs(x + 640) - 260, Math.abs(y + 420) - 240));
    mDune = Math.max(mDune, second * 0.62);
    mBright = field || second ? 0.22 : 0.35 + 0.65 * ss(-0.05, 0.12, fbm(x / 260, y / 260, 3));
    if (farm > 0.2) mBright = 0.4;
    mRock = far * 0.3;
    mRim = far;
    return h;
  },
  iceland(x, y) {
    const c = -y - 26 + fbm(x / 240, 2, 3) * 26 + 7 * Math.sin(x / 40);
    let h = 2.4 - c * 0.045 + fbm(x / 26, y / 60, 3) * 0.12;
    if (c > 60) h = Math.max(h, -9);
    const wall = ss(24, 118, y - 10 * Math.sin(x / 70)) * ss(140, 20, x),
      back = ss(120, 700, y);
    h +=
      wall * 64 * (0.8 + 0.4 * ridged(x / 160, y / 160, 4)) +
      back * 240 * ridged(x / 900 + 1, y / 900, 5) * ss(-0.4, 0.4, fbm(x / 1100 + 3, y / 1100, 3)) +
      ss(1500, 3200, y) * 520;
    mBright = ss(60, 130, y + fbm(x / 40, y / 40, 3) * 26) * 0.95;
    mRock = wall * (1 - wall) * 3;
    mDune = (1 - ss(20, 46, y)) * 0.35;
    mRim = Math.max(wall, back) * 0.6;
    return h;
  },
  halong(x, y) {
    const G = 420,
      wx = x + fbm(x / 120, y / 120, 3) * 34,
      wy = y + fbm(x / 120 + 7, y / 120, 3) * 34,
      ci = Math.floor(x / G),
      cj = Math.floor(y / G);
    let h = -12,
      k0 = 0;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          r1 = perm[perm[a & 255] + (b & 255)] / 255,
          r2 = perm[perm[(a + 31) & 255] + (b & 255)] / 255,
          r3 = perm[perm[(a + 77) & 255] + ((b + 5) & 255)] / 255;
        if (r3 < 0.24) continue;
        const cx = (a + 0.2 + r1 * 0.6) * G,
          cy = (b + 0.2 + r2 * 0.6) * G,
          R = 44 + 92 * r3 * r1 + 26;
        if (Math.hypot(cx, cy) < 150 + R || Math.hypot(cx - 46, cy + 150) < 60 + R) continue;
        const d = Math.hypot(wx - cx, (wy - cy) * (0.7 + 0.6 * r2)),
          t = ss(R, R * 0.52, d),
          H = 60 + 130 * r3;
        if (t > 0) {
          const q = H * (0.62 * Math.pow(t, 0.45) + 0.38 * t) * (0.78 + 0.35 * ridged(x / 60, y / 60, 3));
          if (q - 12 > h) {
            h = q - 12;
            k0 = t;
          }
        }
      }
    const own = Math.hypot(x, y - 14) + fbm(x / 40, y / 40, 3) * 12,
      bch = ss(52, 26, own);
    h = Math.max(h, -12 + bch * (12 + 2.6 * unlevel(x, y)));
    const hill = ss(70, 24, Math.hypot(x - 66, y - 62) + fbm(x / 30, y / 30, 3) * 12);
    if (hill > 0) {
      h = Math.max(h, -8 + 54 * Math.pow(hill, 0.55));
      k0 = Math.max(k0, hill);
    }
    mRock = k0 > 0 ? 0.7 * (1 - ss(0.5, 0.95, k0)) : 0;
    mBright = k0 > 0.02 ? 0.95 : 0.2;
    mRim = k0;
    return h;
  },
  sahara(x, y) {
    const near = ss(34, 300, Math.hypot(x, y)),
      u = (x * 0.82 + y * 0.57) / 640 + fbm(x / 900, y / 900, 4) * 1.15,
      p = u - Math.floor(u),
      prof = p < 0.72 ? Math.pow(ss(0, 0.72, p), 0.9) : 1 - ss(0.72, 0.97, p),
      v = (x * -0.35 + y * 0.94) / 210 + fbm(x / 260, y / 260, 3) * 1.2,
      q = v - Math.floor(v),
      small = q < 0.7 ? ss(0, 0.7, q) : 1 - ss(0.7, 1, q);
    const tall = 0.45 + 0.75 * ss(-0.4, 0.5, fbm(x / 1100 + 4, y / 1100, 3));
    mDune = 1;
    mBright = 0.4 + 0.3 * fbm(x / 200, y / 200, 3);
    mRock = 0;
    mRim = 0.4;
    return near * (prof * 118 * tall + small * 15 * (0.4 + prof)) + fbm(x / 90, y / 90, 3) * 1.1;
  },
  kilauea(x, y) {
    let h = fbm(x / 420, y / 420, 5) * 10 + ridged(x / 90, y / 90, 4) * 2.4 + fbm(x / 26, y / 26, 3) * 0.7;
    const d =
        470 -
        Math.hypot(x - 60, y + 590) +
        fbm(x / 130, y / 130, 4) * 60 +
        26 * Math.sin(Math.atan2(y + 590, x - 60) * 5),
      t = ss(-6, 190, d),
      b = bench(t, 4, 0.8);
    h = h * (1 - b * 0.7) - b * 92;
    mRock = Math.max(0.5 * ss(0, 0.5, fbm(x / 150, y / 150, 4)), 4 * t * (1 - t));
    const L = Math.hypot(x - 110, y + 640) + fbm(x / 100, y / 100, 4) * 90,
      isl = Math.hypot(x - 40, y + 760) + fbm(x / 60, y / 60, 3) * 40,
      lk = ss(310, 278, L) * ss(46, 70, isl);
    if (lk > 0) {
      h = h * (1 - lk) - 101 * lk;
      mDune = ss(0.8, 1, lk);
      mRock *= 1 - lk;
    }
    mBright = 0.25;
    mRim = t;
    return h + 520 * Math.pow(ss(900, 4000, Math.hypot(x + 500, y - 900)), 1.5) * 0.5;
  },
  cerberus(x, y) {
    const n = fbm(x / 420, y / 420, 5);
    let h = fbm(x / 1100, y / 1100, 4) * 16 + n * 4 + ridged(x / 200, y / 200, 3) * 1.5;
    mRock = 0.35 + 0.4 * ss(0, 0.5, n);
    mBright = 0.45 + n * 0.4;
    for (const [c, w, dp, s] of [
      [-268, 126, 250, 0],
      [-1500, 70, 120, 3],
      [980, 46, 70, 6],
    ]) {
      const q = Math.abs(y - c - x * 0.11 - 26 * Math.sin(x / 340 + s) - fbm(x / 140, s, 4) * 44),
        t = ss(w * 1.16, w * 0.46, q + fbm(x / 60, y / 60, 3) * 14),
        gone = ss(-0.62, -0.3, noise(x / 1500 + s, s));
      h -= bench(t, 5, 0.55) * dp * gone;
      mRock = Math.max(mRock, 4 * t * (1 - t) * gone);
      mRim = Math.max(mRim, t);
      if (t > 0.9) mDune = Math.max(mDune, 0.5 * ss(0.92, 1, t));
    }
    const ash = ss(420, 120, Math.hypot(x + 520, (y - 280) * 1.6) + n * 170);
    mDune = Math.max(mDune, ash * 0.75);
    return h;
  },
  maat(x, y) {
    const n = fbm(x / 500, y / 500, 5),
      r = Math.hypot(x * 0.8, y + 4600),
      k = ss(4900, 500, r + n * 300);
    let h = n * 18 + k * k * 1650 + ridged(x / 210, y / 210, 4) * 5;
    mRock = 0.45 + 0.4 * ss(0, 0.5, n);
    mBright = 0.4 + n * 0.4;
    for (const [c, s, w] of [
      [-230, 0, 84],
      [420, 4, 60],
      [-900, 8, 110],
      [1200, 2, 90],
    ]) {
      const e =
          Math.abs(x - c - 120 * Math.sin(y / 420 + s) - fbm(y / 200, s, 3) * 90) +
          fbm(x / 50, y / 50, 3) * 20,
        f = ss(w, w * 0.7, e);
      h += f * (9 + 3 * ridged(x / 34, y / 34, 3)) + Math.exp(-(((e - w * 0.8) / 12) ** 2)) * 5;
      mDune = Math.max(mDune, f * 0.85);
    }
    mRim = 0.5;
    return h;
  },
  vonkarman(x, y) {
    const n = fbm(x / 800, y / 800, 4);
    mRock = 0.2 + 0.25 * ss(0, 0.5, fbm(x / 150, y / 150, 3));
    mBright = 0.3;
    const r = Math.hypot(x, y) + n * 600,
      w = ss(2700, 4300, r);
    mRim = w;
    return (
      n * 9 +
      fbm(x / 190, y / 190, 4) * 2.2 +
      bench(w, 4, 0.4) * 760 * (0.75 + 0.35 * fbm(x / 700, y / 700, 4))
    );
  },
  ithaca(x, y) {
    const n = fbm(x / 700, y / 700, 5),
      d = -y - 130 + n * 210 + 60 * Math.sin(x / 420),
      a = ss(0, 330, d),
      b = ss(460, 760, d + fbm(x / 300, y / 300, 3) * 160),
      o = ss(2450, 3500, d + n * 400),
      cl = 4 * Math.max(a * (1 - a), b * (1 - b), o * (1 - o));
    mRock = 0.25 + 0.7 * cl;
    mBright = 0.45 + n * 0.3;
    mRim = Math.max(a, 0) * 0.55;
    return (
      n * 26 +
      fbm(x / 160, y / 160, 4) * 5 -
      (bench(a, 3, 0.5) * 260 + bench(b, 3, 0.5) * 310) * (1 - o) -
      cl * 26 * ridged(x / 130, y / 200, 4)
    );
  },
  dione(x, y) {
    const n = fbm(x / 600, y / 600, 5),
      u = x * 0.62 + y * 0.78 + n * 130 + 40 * Math.sin((x * 0.78 - y * 0.62) / 300);
    let h = n * 22 + fbm(x / 130, y / 130, 4) * 4;
    mRock = 0.2;
    mBright = 0.4 + n * 0.3;
    for (const [c, H, w] of [
      [-330, 190, 78],
      [-860, 150, 66],
      [-1500, 240, 92],
      [900, 120, 60],
      [1700, 210, 80],
    ]) {
      const s = -(u - c),
        t = ss(-w, w, s),
        keep = 1 - ss(200, 1100, s) * 0.85;
      h += t * keep * H * (0.85 + 0.25 * ridged(x / 150, y / 150, 3));
      const cl = 4 * t * (1 - t) * keep;
      mRock = Math.max(mRock, cl);
      mBright += cl * 0.8;
      mRim = Math.max(mRim, cl * 0.8);
    }
    return h;
  },
  ariel(x, y) {
    const n = fbm(x / 700, y / 700, 5),
      q = Math.abs(x - 60 * Math.sin(y / 500) - n * 130),
      nearW = ss(60, -260, y),
      W = 340,
      t = ss(W - 40, W + 330, q),
      far = ss(-2600, -3600, y);
    let h =
      n * 9 * t +
      fbm(x / 70, y / 70, 3) * 1.1 -
      Math.exp(-(((x - 60 * Math.sin(y / 500)) / 26) ** 2)) * 15 * nearW;
    h +=
      bench(t, 4, 0.45) * 520 * (0.8 + 0.3 * ridged(x / 520, y / 520, 5)) * (0.55 + 0.45 * nearW) + far * 200;
    const cl = 4 * t * (1 - t);
    mRock = 0.15 + 0.8 * cl;
    mDune = (1 - ss(0.02, 0.1, t)) * 0.65;
    mBright = 0.45 + n * 0.3;
    mRim = Math.max(0.3, cl);
    return h - cl * 34 * ridged(x / 150, y / 150, 4);
  },
  // --- worlds of other stars. Nobody has seen their surfaces: these follow what is known of their size, light and heat.
  proxima(x, y) {
    const n = fbm(x / 700, y / 700, 5),
      c = -y - 90 + n * 260 + 40 * Math.sin(x / 160),
      sea = ss(0, 90, c),
      r = ridged(x / 620 + 2, y / 620, 6),
      up = ss(200, 1700, -c + n * 300),
      out = ss(0.55, 0.75, ridged(x / 260 + 7, y / 260, 4)) * sea * ss(900, 100, c);
    let h =
      (1.2 + 9 * ss(-120, 4, y)) * unlevel(x, y) +
      (n * 12 + fbm(x / 90, y / 90, 4) * 2) * ss(40, 200, Math.hypot(x, y)) +
      up * 760 * r * r;
    h = h * (1 - sea) - 11 * sea + out * 26;
    mRock = Math.max(0.35 + 0.4 * ss(0, 0.5, fbm(x / 130, y / 130, 4)), up * 0.7, out);
    mBright = 0.35 + n * 0.5;
    mRim = up;
    return h;
  },
  trappist(x, y) {
    const n = fbm(x / 600, y / 600, 5),
      G = 340,
      u = (x + n * 200) / G,
      a = Math.abs(u - Math.floor(u) - 0.5) * 2,
      sea = ss(-0.05, 0.12, n * 0.5 + ss(20, -300, y) - 0.62 + 0.18 * Math.sin(x / 300)),
      pil = Math.pow(ss(0.6, 0.92, ridged(x / 330 + 1, y / 330, 4)), 0.7) * ss(140, 320, Math.hypot(x, y));
    let h = (1.4 + 8 * ss(-100, 4, y)) * unlevel(x, y) + (n * 14 + a * 2) * ss(40, 200, Math.hypot(x, y));
    h =
      h * (1 - sea) -
      9 * sea +
      pil * 150 * (0.7 + 0.3 * a) +
      ss(1700, 3500, Math.hypot(x, y)) * 420 * ridged(x / 1000, y / 1000, 5);
    mRock = Math.max(0.3, pil);
    mBright = 0.4 + 0.5 * n;
    mRim = pil;
    return h;
  },
  janssen(x, y) {
    const n = fbm(x / 420, y / 420, 5),
      k = noise(x / 300 + 4, y / 300) + 0.4 * noise(x / 110, y / 110),
      lava = ss(0.02, -0.16, k + 0.25 * n) * ss(60, 170, Math.hypot(x, y)),
      r = ridged(x / 700 + 9, y / 700, 6),
      up = ss(900, 2600, Math.hypot(x, y));
    let h = 7 + n * 10 + ridged(x / 80, y / 80, 4) * 3 + up * 560 * r * r;
    h = h * (1 - lava) - 4 * lava;
    mDune = ss(0.8, 1, lava) * (1 - ss(0.02, 0.1, up * r * r));
    mRock = (1 - lava) * 0.7;
    mBright = 0.3;
    mRim = 0.6;
    return h;
  },
  lhs(x, y) {
    const n = fbm(x / 520, y / 520, 5),
      G = 300,
      wx = x + fbm(x / 150, y / 150, 3) * 70,
      wy = y + fbm(x / 150 + 9, y / 150, 3) * 70,
      ci = Math.floor(x / G),
      cj = Math.floor(y / G);
    let best = 1e9,
      sec = 1e9,
      bi = 0;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          r1 = perm[perm[a & 255] + (b & 255)] / 255,
          r2 = perm[perm[(a + 31) & 255] + (b & 255)] / 255,
          d = Math.hypot(wx - (a + 0.2 + r1 * 0.6) * G, wy - (b + 0.2 + r2 * 0.6) * G);
        if (d < best) {
          sec = best;
          best = d;
          bi = r1;
        } else if (d < sec) sec = d;
      }
    const open = ss(-30, -260, y + n * 160),
      plate = ss(8 + open * 46, 26 + open * 60, sec - best) * (bi > open * 0.8 ? 1 : 0),
      dome = ss(84, 62, Math.hypot(x, y) + 14 * noise(x / 24, y / 24)),
      p = Math.max(plate, dome);
    mBright = 0.7;
    mDune = p * 0.5;
    mRock = 4 * p * (1 - p);
    mRim = 0.4;
    return (
      -8 +
      p * (6.6 + 1.6 * bi + n * 1.2 + (dome ? 5 * unlevel(x, y) : 0) * ss(-70, 0, y)) +
      ss(700, 2600, y) * 260 * ridged(x / 700, y / 700, 5)
    );
  },
  tatooine(x, y) {
    const n = fbm(x / 700, y / 700, 5),
      b = ss(0.44, 0.62, ridged(x / 900 + 5.3, y / 900, 4)) * ss(260, 560, Math.hypot(x, y)),
      t = bench(b, 6, 0.75);
    mRock = Math.max(0.35, 4 * b * (1 - b), b * 0.7);
    mBright = 0.5 + n * 0.4;
    mRim = b;
    return (
      n * 12 + t * 330 * (0.85 + 0.2 * fbm(x / 200, y / 200, 3)) + dunes(x, y, -220, -420, 180, 480, 52, 5)
    );
  },
  pulsar(x, y) {
    const G = 260,
      wx = x + fbm(x / 130, y / 130, 3) * 50,
      wy = y + fbm(x / 130 + 5, y / 130, 3) * 50,
      ci = Math.floor(x / G),
      cj = Math.floor(y / G),
      n = fbm(x / 800, y / 800, 5);
    let best = 1e9,
      sec = 1e9,
      id = 0;
    for (let j = -1; j < 2; j++)
      for (let i = -1; i < 2; i++) {
        const a = ci + i,
          b = cj + j,
          r1 = perm[perm[a & 255] + (b & 255)] / 255,
          r2 = perm[perm[(a + 31) & 255] + (b & 255)] / 255,
          d = Math.hypot(wx - (a + 0.2 + r1 * 0.6) * G, wy - (b + 0.2 + r2 * 0.6) * G);
        if (d < best) {
          sec = best;
          best = d;
          id = r2;
        } else if (d < sec) sec = d;
      }
    const g = ss(4, 34, sec - best),
      spire = Math.pow(ss(0.66, 0.96, ridged(x / 210 + 2, y / 210, 3)), 1.4) * ss(150, 420, Math.hypot(x, y));
    mRock = Math.max(0.6 * (1 - g), spire);
    mDune = 0.4 * g;
    mBright = 0.35 + 0.3 * id;
    mRim = 0.7;
    return (
      n * 30 +
      g * (7 + 9 * id) +
      spire * 170 +
      ss(1800, 3800, Math.hypot(x, y)) * 700 * ridged(x / 900, y / 900, 6)
    );
  },
};

/** Measured heights, 640 points each way. */
let DEM: Float32Array | null = null;
const DN = 640;
function dem(u: number, v: number) {
  if (!DEM) return 0;
  const f = DEM;
  u = Math.min(1, Math.max(0, u)) * (DN - 1);
  v = Math.min(1, Math.max(0, v)) * (DN - 1);
  const i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    t = v - j,
    c = (a: number, b: number, d: number, e: number, q: number) =>
      b + 0.5 * q * (d - a + q * (2 * a - 5 * b + 4 * d - e + q * (3 * (b - d) + e - a))),
    g = (a: number, b: number) =>
      f[Math.min(DN - 1, Math.max(0, j + b)) * DN + Math.min(DN - 1, Math.max(0, i + a))],
    r = (b: number) => c(g(-1, b), g(0, b), g(1, b), g(2, b), s);
  return c(r(-1), r(0), r(1), r(2), t);
}
const FILES: Record<string, [string, number]> = {
  apollo15: ['hadley', 4684],
  opportunity: ['victoria', 76.1],
};

/** Undoes the levelling at the landing point, for places that set their own height there. */
function unlevel(x: number, y: number) {
  return 1 / (1 - 0.85 * (1 - ss(14, 90, Math.hypot(x, y))));
}
let land = jezero,
  base = 0;
const LEVEL = new Set([
  'noctis',
  'victoria',
  'hadley',
  'apollo15',
  'opportunity',
  'malapert',
  'tycho',
  'maxwell',
  'dragonfly',
  'phobos',
  'ganymede',
  'callisto',
  'mimas',
  'iapetus',
  'miranda',
  'triton',
  'charon',
  'blades',
  'ceres',
  'cerberus',
  'maat',
  'vonkarman',
  'ithaca',
  'dione',
  'sahara',
  'kilauea',
  'lavender',
  'tatooine',
  'pulsar',
  'ariel',
]);
function height(x: number, y: number): number {
  mDune = mRock = mBright = mRim = 0;
  mOcc = 1;
  let h = land(x, y) - base;
  const list = bins.get(Math.floor(x / BIN) * 4096 + Math.floor(y / BIN));
  if (list)
    for (const c of list) {
      const d = (Math.hypot(x - c.x, y - c.y) / c.r) * (1 + noise((x / c.r) * 1.6, (y / c.r) * 1.6) * 0.09);
      if (d > 2.2) continue;
      const bowl = d < 1 ? (d * d - 1) * c.d * c.r : 0,
        lip = Math.exp(-Math.pow((d - 1) / (d < 1 ? 0.16 : 0.42), 2)) * c.d * c.r * 0.27;
      h += (bowl + lip) * (1 - mRim * 0.85);
      mDune *= ss(0.6, 1.4, d);
      mRock = Math.max(mRock, Math.exp(-Math.pow((d - 1.05) / 0.3, 2)) * 0.8 * (1 - mRim));
    }
  // Flat, safe ground at the landing point.
  if (DEM) return h;
  const flat = 1 - ss(land === LAND.everest ? 5 : 14, land === LAND.everest ? 26 : 90, Math.hypot(x, y));
  h = h * (1 - flat * 0.85);
  mRock *= 1 - flat * 0.6;
  return h;
}

// Float to half float, by table lookup of the exponent.
const F = new Float32Array(1),
  I = new Int32Array(F.buffer);
function half(v: number): number {
  F[0] = Math.max(-65504, Math.min(65504, v));
  const b = I[0],
    s = (b >> 16) & 0x8000,
    e = ((b >> 23) & 255) - 112,
    m = b & 0x7fffff;
  if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (14 - e));
  return s | (e << 10) | (m >> 13);
}

function build(kind: string): TerrainData {
  land = LAND[kind];
  setCraters(kind);
  base = LEVEL.has(kind) ? land(0, 0) : 0;
  const occ0 = new Float32Array(N * N),
    h = new Float32Array(N * N),
    geo = new Uint16Array(N * N * 4),
    mask = new Uint8Array(N * N * 4),
    cell = SIZE / N;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      h[k] = height((i + 0.5) * cell - SIZE / 2, (j + 0.5) * cell - SIZE / 2);
      occ0[k] = mOcc;
      mask[k * 4 + 1] = mDune * 255;
      mask[k * 4 + 2] = Math.min(1, mRock) * 255;
      mask[k * 4 + 3] = Math.min(1, Math.max(0, mBright)) * 255;
    }
  const at = (i: number, j: number) =>
      h[Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i))],
    one = half(1);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = (j * N + i) * 4;
      geo[k] = half((at(i + 1, j) - at(i - 1, j)) / (2 * cell));
      geo[k + 1] = half((at(i, j + 1) - at(i, j - 1)) / (2 * cell));
      geo[k + 2] = half(at(i, j));
      geo[k + 3] = one;
      let occ = 0;
      for (const r of [2, 6, 14])
        occ +=
          Math.max(0, (at(i + r, j) + at(i - r, j) + at(i, j + r) + at(i, j - r)) / 4 - at(i, j)) /
          (r * cell);
      mask[k] = 255 * Math.max(0.35, 1 - occ * 1.1) * occ0[j * N + i];
    }
  return { kind, h, geo, mask };
}

function tiles(): TileData {
  const tile = new Float32Array(TILE_N * TILE_N),
    rip = new Float32Array(TILE_N * TILE_N);
  for (let j = 0; j < TILE_N; j++)
    for (let i = 0; i < TILE_N; i++) {
      const u = i / TILE_N,
        v = j / TILE_N;
      let s = 0,
        a = 1;
      for (const p of [6, 12, 24, 48, 96, 160]) {
        s += a * noise(u * p, v * p, p);
        a *= 0.54;
      }
      const peb =
        Math.pow(Math.max(0, noise(u * 70, v * 70, 70)), 2) * 0.55 +
        Math.pow(Math.max(0, noise(u * 34 + 7, v * 34, 34)), 3) * 0.9;
      tile[j * TILE_N + i] = s * 0.36 + peb * 0.5;
      const w = noise(u * 5, v * 5, 5) * 0.42 + noise(u * 13, v * 13, 13) * 0.14,
        q = u * 42 + v * 6 + w,
        f = q - Math.floor(q);
      rip[j * TILE_N + i] =
        (f < 0.66 ? ss(0, 0.66, f) : 1 - ss(0.66, 1, f)) * (0.72 + 0.4 * noise(u * 9, v * 9, 9)) + s * 0.05;
    }
  const micro = new Uint16Array(TILE_N * TILE_N * 4),
    bumps = new Uint16Array(TILE_N * TILE_N * 4),
    w = (i: number) => ((i % TILE_N) + TILE_N) % TILE_N,
    tc = TILE_SIZE / TILE_N;
  for (let j = 0; j < TILE_N; j++)
    for (let i = 0; i < TILE_N; i++) {
      const k = (j * TILE_N + i) * 4;
      [tile, rip].forEach((t, n) => {
        micro[k + n * 2] = half((t[j * TILE_N + w(i + 1)] - t[j * TILE_N + w(i - 1)]) / (2 * tc));
        micro[k + n * 2 + 1] = half((t[w(j + 1) * TILE_N + i] - t[w(j - 1) * TILE_N + i]) / (2 * tc));
        bumps[k + n] = half(t[j * TILE_N + i]);
      });
    }
  return { tile, rip, micro, bumps };
}

const send = postMessage as (m: unknown, t: Transferable[]) => void;
onmessage = (e: MessageEvent<string>) => {
  const [kind, at] = e.data.split('|');
  const F = FILES[kind];
  DEM = null;
  if (F) {
    void fetch(new URL(`wild/dem/${F[0]}.bin`, at))
      .then((r) => {
        if (!r.ok) throw new Error('heights');
        return r.arrayBuffer();
      })
      .then(
        (b) => {
          const a = new Uint16Array(b);
          DEM = Float32Array.from(a, (v) => (v / 65535) * F[1]);
          const d = build(kind);
          DEM = null;
          send({ land: d }, [d.h.buffer, d.geo.buffer, d.mask.buffer]);
        },
        () =>
          setTimeout(() => {
            throw new Error('heights');
          }),
      );
    return;
  }
  if (kind === 'tiles') {
    const t = tiles();
    send({ tiles: t }, [t.tile.buffer, t.rip.buffer, t.micro.buffer, t.bumps.buffer]);
    return;
  }
  const d = build(kind);
  send({ land: d }, [d.h.buffer, d.geo.buffer, d.mask.buffer]);
};
