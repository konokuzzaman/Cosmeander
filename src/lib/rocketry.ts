/** Real engines, a real atmosphere, and the numbers that decide whether a rocket gets there. SI units, angles in radians. */
export type Fuel = 'kerosene' | 'hydrogen' | 'methane' | 'solid' | 'nuclear';
export interface Engine {
  id: string;
  name: string;
  fuel: Fuel;
  /** Thrust in newtons at sea level and in space. */ sl: number;
  vac: number;
  /** Seconds of push per kilo of fuel. */ ispSl: number;
  isp: number;
  mass: number;
  wide: number;
  from: string;
  note: string;
}
/** Published figures, rounded. */
export const ENGINES: Engine[] = [
  {
    id: 'merlin',
    name: 'Merlin 1D',
    fuel: 'kerosene',
    sl: 845e3,
    vac: 914e3,
    ispSl: 282,
    isp: 311,
    mass: 470,
    wide: 0.92,
    from: 'Falcon 9',
    note: 'Small, light and cheap. It can land again.',
  },
  {
    id: 'merlinv',
    name: 'Merlin Vacuum',
    fuel: 'kerosene',
    sl: 0,
    vac: 981e3,
    ispSl: 0,
    isp: 348,
    mass: 550,
    wide: 2.7,
    from: 'Falcon 9, upper stage',
    note: 'Made for space. It cannot start at sea level.',
  },
  {
    id: 'raptor',
    name: 'Raptor 2',
    fuel: 'methane',
    sl: 2256e3,
    vac: 2350e3,
    ispSl: 327,
    isp: 350,
    mass: 1630,
    wide: 1.3,
    from: 'Starship',
    note: 'Burns methane, which could be made on Mars.',
  },
  {
    id: 'raptorv',
    name: 'Raptor Vacuum',
    fuel: 'methane',
    sl: 0,
    vac: 2530e3,
    ispSl: 0,
    isp: 370,
    mass: 1900,
    wide: 2.3,
    from: 'Starship, upper stage',
    note: 'Strong and thrifty, for space only.',
  },
  {
    id: 'f1',
    name: 'F-1',
    fuel: 'kerosene',
    sl: 6770e3,
    vac: 7770e3,
    ispSl: 263,
    isp: 304,
    mass: 8400,
    wide: 3.7,
    from: 'Saturn V',
    note: 'Five of these started people on the way to the Moon.',
  },
  {
    id: 'j2',
    name: 'J-2',
    fuel: 'hydrogen',
    sl: 0,
    vac: 1033e3,
    ispSl: 0,
    isp: 421,
    mass: 1790,
    wide: 2.1,
    from: 'Saturn V, upper stages',
    note: 'Hydrogen gives more push per kilo, but needs huge tanks.',
  },
  {
    id: 'rs25',
    name: 'RS-25',
    fuel: 'hydrogen',
    sl: 1860e3,
    vac: 2279e3,
    ispSl: 366,
    isp: 452,
    mass: 3180,
    wide: 2.4,
    from: 'Space Shuttle',
    note: 'One of the best engines ever made, and one of the dearest.',
  },
  {
    id: 'rl10',
    name: 'RL10',
    fuel: 'hydrogen',
    sl: 0,
    vac: 110e3,
    ispSl: 0,
    isp: 465,
    mass: 300,
    wide: 2.1,
    from: 'Centaur upper stage',
    note: 'Weak but very thrifty. It sent probes to every planet.',
  },
  {
    id: 'rutherford',
    name: 'Rutherford',
    fuel: 'kerosene',
    sl: 25e3,
    vac: 26e3,
    ispSl: 303,
    isp: 311,
    mass: 35,
    wide: 0.25,
    from: 'Electron',
    note: 'Printed by machines. You could lift it with a friend.',
  },
  {
    id: 'rutherfordv',
    name: 'Rutherford Vacuum',
    fuel: 'kerosene',
    sl: 0,
    vac: 26e3,
    ispSl: 0,
    isp: 343,
    mass: 40,
    wide: 0.7,
    from: 'Electron, upper stage',
    note: 'Its pumps run on batteries.',
  },
  {
    id: 'nerva',
    name: 'NERVA',
    fuel: 'nuclear',
    sl: 0,
    vac: 334e3,
    ispSl: 0,
    isp: 825,
    mass: 11800,
    wide: 2.6,
    from: 'Tested on the ground, 1969',
    note: 'A reactor heats hydrogen. It worked in tests but never flew.',
  },
];
export const BOOSTERS = [
  { id: 'none', name: 'None', thrust: 0, isp: 0, ispSl: 0, prop: 0, dry: 0, wide: 0, high: 0 },
  {
    id: 'gem',
    name: 'Small',
    thrust: 1650e3,
    isp: 280,
    ispSl: 245,
    prop: 44e3,
    dry: 5e3,
    wide: 1.6,
    high: 20,
  },
  {
    id: 'ariane',
    name: 'Medium',
    thrust: 5300e3,
    isp: 275,
    ispSl: 250,
    prop: 240e3,
    dry: 33e3,
    wide: 3.05,
    high: 31,
  },
  {
    id: 'srb',
    name: 'Shuttle size',
    thrust: 12000e3,
    isp: 268,
    ispSl: 242,
    prop: 500e3,
    dry: 90e3,
    wide: 3.71,
    high: 45,
  },
] as const;
/** Kilos in a cubic metre of fuel and oxygen together, and how much of a full tank is tank. */
export const DENS: Record<Fuel, [number, number]> = {
  kerosene: [1020, 0.045],
  hydrogen: [360, 0.095],
  methane: [820, 0.05],
  solid: [1750, 0.12],
  nuclear: [71, 0.16],
};
export interface StageDef {
  engine: string;
  count: number;
  fuel: number; /** tonnes */
}
export type Goal = 'orbit' | 'moon' | 'mars';
export interface Design {
  name: string;
  stages: StageDef[];
  booster: string;
  pair: number;
  payload: number /** tonnes */;
  goal: Goal;
}
export const PRESETS: Design[] = [
  {
    name: 'First rocket',
    stages: [
      { engine: 'merlin', count: 1, fuel: 38 },
      { engine: 'rutherfordv', count: 1, fuel: 4 },
    ],
    booster: 'none',
    pair: 0,
    payload: 0.5,
    goal: 'orbit',
  },
  {
    name: 'Like Electron',
    stages: [
      { engine: 'rutherford', count: 9, fuel: 10.4 },
      { engine: 'rutherfordv', count: 1, fuel: 2.1 },
    ],
    booster: 'none',
    pair: 0,
    payload: 0.25,
    goal: 'orbit',
  },
  {
    name: 'Like Falcon 9',
    stages: [
      { engine: 'merlin', count: 9, fuel: 411 },
      { engine: 'merlinv', count: 1, fuel: 107 },
    ],
    booster: 'none',
    pair: 0,
    payload: 16,
    goal: 'orbit',
  },
  {
    name: 'Like Saturn V',
    stages: [
      { engine: 'f1', count: 5, fuel: 2160 },
      { engine: 'j2', count: 5, fuel: 444 },
      { engine: 'j2', count: 1, fuel: 107 },
    ],
    booster: 'none',
    pair: 0,
    payload: 45,
    goal: 'moon',
  },
  {
    name: 'Like the Shuttle',
    stages: [
      { engine: 'rs25', count: 4, fuel: 980 },
      { engine: 'rl10', count: 4, fuel: 125 },
    ],
    booster: 'srb',
    pair: 1,
    payload: 24,
    goal: 'moon',
  },
  {
    name: 'Mars ship',
    stages: [
      { engine: 'raptor', count: 33, fuel: 3400 },
      { engine: 'raptorv', count: 6, fuel: 1200 },
      { engine: 'rl10', count: 3, fuel: 60 },
    ],
    booster: 'none',
    pair: 0,
    payload: 25,
    goal: 'mars',
  },
];
export const engine = (id: string) => ENGINES.find((e) => e.id === id)!;
export const booster = (id: string) => BOOSTERS.find((b) => b.id === id)!;
export const G0 = 9.80665,
  RE = 6378137,
  MU = 3.986004418e14,
  MOON = 384400e3,
  MUM = 4.9048695e12,
  RM = 1737400,
  WM = 2.6617e-6;
/** Pressure in pascal and density in kg/m³ at a height in metres. */
export function atmosphere(h: number): [number, number] {
  if (h > 160000) return [0, 0];
  if (h < 11000) {
    const t = 288.15 - 0.0065 * Math.max(h, 0),
      p = 101325 * (t / 288.15) ** 5.2559;
    return [p, p / (287.05 * t)];
  }
  if (h < 25000) {
    const p = 22632 * Math.exp(-(h - 11000) / 6341.6);
    return [p, p / (287.05 * 216.65)];
  }
  const p = 2488 * Math.exp(-(h - 25000) / 7150);
  return [p, p / (287.05 * (h < 50000 ? 245 : 220))];
}
export interface Part {
  e: Engine | null;
  count: number;
  prop: number;
  dry: number;
  thrust: number;
  sl: number;
  isp: number;
  ispSl: number;
  wide: number;
  high: number;
  tank: number;
}
/** Works out sizes and weights. */
export function build(d: Design) {
  const vol = (s: StageDef) => (s.fuel * 1000) / DENS[engine(s.engine).fuel][0];
  let wide = 0;
  const parts: Part[] = [];
  const total = d.stages.reduce((a, s) => a + vol(s), 0),
    base = Math.cbrt((4 * total) / (Math.PI * 9.5));
  d.stages.forEach((s, i) => {
    const e = engine(s.engine),
      v = vol(s),
      ring =
        e.wide * (s.count === 1 ? 1.05 : s.count <= 4 ? 2.3 : s.count <= 9 ? 3.0 : Math.sqrt(s.count) * 1.22),
      own = Math.max(Math.cbrt((4 * v) / (Math.PI * (i ? 2.6 : 7))), Math.min(ring * 0.8, base * 1.3));
    wide = i ? Math.min(own, wide) : Math.max(base, own);
    const tank = v / ((Math.PI * wide * wide) / 4) + wide * 0.45;
    parts.push({
      e,
      count: s.count,
      prop: s.fuel * 1000,
      dry: s.fuel * 1000 * DENS[e.fuel][1] + e.mass * s.count + 60 * wide * wide * 0.8,
      thrust: e.vac * s.count,
      sl: e.sl * s.count,
      isp: e.isp,
      ispSl: e.ispSl,
      wide,
      tank,
      high: tank + e.wide * 1.1 + 0.4,
    });
  });
  const top = parts[parts.length - 1],
    need = Math.max(top.wide, Math.min(9, 1.15 * Math.cbrt(d.payload) * 1.35)),
    shell = { wide: need, high: need * 2.3, mass: 25 * need * need * 4 * 0.75 },
    b = booster(d.booster),
    nb = b.id === 'none' ? 0 : d.pair * 2;
  const sum = (from: number) =>
      parts.slice(from).reduce((a, p) => a + p.prop + p.dry, 0) +
      d.payload * 1000 +
      (from < 2 ? shell.mass : 0),
    mass = sum(0) + nb * (b.prop + b.dry);
  // Rocket equation, stage by stage
  let dv = 0;
  const each = parts.map((p, i) => {
    let m0 = sum(i),
      isp = i ? p.isp : p.ispSl ? p.isp * 0.8 + p.ispSl * 0.2 : 0;
    if (!i && nb) {
      const bt = b.prop / (b.thrust / (b.isp * G0)),
        mf = p.thrust / (p.isp * G0),
        used = Math.min(p.prop, mf * bt),
        F = b.thrust * nb + p.thrust,
        md = (b.prop * nb + used) / bt,
        ve = F / md,
        m = mass;
      const a = ve * 0.95 * Math.log(m / (m - b.prop * nb - used));
      m0 = sum(0) - used;
      const r = isp * G0 * Math.log(m0 / (m0 - (p.prop - used)));
      dv += a + r;
      return a + r;
    }
    const v = isp * G0 * Math.log(m0 / (m0 - p.prop));
    dv += v;
    return v;
  });
  const lift = parts[0].sl + nb * b.thrust * (b.ispSl / (b.isp || 1)),
    high = parts.reduce((a, p) => a + p.high, 0) + shell.high;
  return { parts, shell, b, nb, mass, dv, each, lift, twr: lift / (mass * G0), high, wide: parts[0].wide };
}
export type Built = ReturnType<typeof build>;
export interface Sim {
  t: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Which stage burns. */ s: number;
  prop: number[];
  bprop: number;
  boost: boolean;
  shell: boolean;
  mass: number;
  thrust: number;
  acc: number;
  q: number;
  qmax: number;
  h: number;
  speed: number;
  pitch: number;
  phase: 'pad' | 'climb' | 'coast' | 'orbit' | 'burn' | 'trip' | 'arrive' | 'end';
  down: number;
  log: { t: number; text: string; h: number; v: number }[];
  end: string;
  dvLeft: number;
  throttle: number;
  stuck: number;
}
/** How fast the ground of Florida already turns to the east. */
const SPIN = 408;
export function begin(b: Built): Sim {
  return {
    t: 0,
    x: 0,
    y: RE,
    vx: SPIN,
    vy: 0,
    s: 0,
    prop: b.parts.map((p) => p.prop),
    bprop: b.b.prop,
    boost: b.nb > 0,
    shell: true,
    mass: b.mass,
    thrust: 0,
    acc: 0,
    q: 0,
    qmax: 0,
    h: 0,
    speed: 0,
    pitch: Math.PI / 2,
    phase: 'pad',
    down: 0,
    log: [],
    end: '',
    dvLeft: b.dv,
    throttle: 0,
    stuck: 0,
  };
}
export function orbit(x: number, y: number, vx: number, vy: number, mu = MU) {
  const r = Math.hypot(x, y),
    v2 = vx * vx + vy * vy,
    en = v2 / 2 - mu / r,
    L = x * vy - y * vx,
    a = -mu / (2 * en),
    e = Math.sqrt(Math.max(0, 1 + (2 * en * L * L) / (mu * mu)));
  return {
    a,
    e,
    en,
    L,
    peri: en < 0 ? a * (1 - e) : (L * L) / mu / (1 + e),
    apo: en < 0 ? a * (1 + e) : Infinity,
  };
}
const left = (b: Built, s: Sim) => {
  let m = 0;
  for (let i = s.s; i < b.parts.length; i++) m += s.prop[i] + b.parts[i].dry;
  return m;
};
export function massOf(b: Built, s: Sim, payload: number) {
  return left(b, s) + payload + (s.shell ? b.shell.mass : 0) + (s.boost ? b.nb * (s.bprop + b.b.dry) : 0);
}
export function dvLeft(b: Built, s: Sim, payload: number) {
  let v = 0;
  for (let i = s.s; i < b.parts.length; i++) {
    let above = payload;
    for (let j = i + 1; j < b.parts.length; j++) above += b.parts[j].dry + b.parts[j].prop;
    const p = b.parts[i],
      m1 = above + p.dry;
    v += p.isp * G0 * Math.log((m1 + s.prop[i]) / m1);
  }
  return v;
}
export const ORBIT_H = 200e3;
/** One step of the flight to orbit. `kick` is how far the rocket leans after it has cleared the tower. */
export function fly(b: Built, s: Sim, dt: number, kick: number, payload: number) {
  const r = Math.hypot(s.x, s.y),
    ux = s.x / r,
    uy = s.y / r,
    h = r - RE,
    ex = uy,
    ey = -ux,
    [P, rho] = atmosphere(h),
    wx = ex * SPIN * (r / RE),
    wy = ey * SPIN * (r / RE),
    ax = s.vx - wx,
    ay = s.vy - wy,
    air = Math.hypot(ax, ay),
    vr = s.vx * ux + s.vy * uy,
    vt = s.vx * ex + s.vy * ey,
    p = b.parts[s.s],
    m = massOf(b, s, payload),
    sl = P / 101325;
  let F = 0,
    flow = 0,
    Fb = 0;
  const on = s.phase === 'pad' || s.phase === 'climb';
  if (on && p && s.prop[s.s] > 0) {
    const isp = p.ispSl ? p.isp - (p.isp - p.ispSl) * Math.min(1, sl) : p.isp * Math.max(0, 1 - sl * 6);
    F = p.thrust * (isp / p.isp);
    flow = p.thrust / (p.isp * G0);
  }
  if (s.boost && on) Fb = b.nb * b.b.thrust * (1 - (1 - b.b.ispSl / b.b.isp) * Math.min(1, sl));
  // Engines are turned down when the push would break the crew or the ship, and while the air is thickest
  const cap = Math.min(1, Math.max(0.35, (45 * m - Fb) / Math.max(F, 1)), s.q > 32000 && !s.boost ? 0.72 : 1);
  s.throttle = F ? cap : Fb ? 1 : 0;
  F *= cap;
  flow *= cap;
  F += Fb;
  let dx = ux,
    dy = uy;
  if ((h > 45000 && s.s > 0) || h > 70000) {
    const need = Math.max(20, ((Math.sqrt(MU / (RE + ORBIT_H)) - vt) / Math.max(1, F / m)) * 1.12),
      want = Math.max(-120, Math.min(1500, ((ORBIT_H - h) / need) * 1.75)),
      av = MU / (r * r) - (vt * vt) / r + (want - vr) / Math.max(8, need * 0.1),
      sn = Math.max(-0.35, Math.min(0.93, av / Math.max(0.5, F / m))),
      c = Math.sqrt(1 - sn * sn);
    dx = ux * sn + ex * c;
    dy = uy * sn + ey * c;
  } else if (air > 45) {
    const lean = air < 95 ? kick : 0;
    const gx = ax / air,
      gy = ay / air;
    dx = gx;
    dy = gy;
    if (lean) {
      const c = Math.cos(lean),
        q = Math.sin(lean);
      dx = ux * c + ex * q;
      dy = uy * c + ey * q;
    }
  }
  if (s.phase === 'orbit' || s.phase === 'coast') {
    const q = Math.hypot(s.vx, s.vy);
    dx = s.vx / q;
    dy = s.vy / q;
  }
  s.pitch = Math.asin(Math.max(-1, Math.min(1, dx * ux + dy * uy)));
  const mach = air / 300,
    cd =
      mach < 0.8 ? 0.3 : mach < 1.3 ? 0.3 + (mach - 0.8) * 0.5 : Math.max(0.25, 0.55 - (mach - 1.3) * 0.09),
    area = (Math.PI / 4) * (Math.max(b.wide, b.shell.wide) ** 2 + (s.boost ? b.nb * b.b.wide ** 2 : 0)),
    D = 0.5 * rho * air * air * cd * area,
    g = MU / (r * r);
  s.q = 0.5 * rho * air * air;
  s.qmax = Math.max(s.qmax, s.q);
  let fx = (F * dx - (air > 0.1 ? (D * ax) / air : 0)) / m,
    fy = (F * dy - (air > 0.1 ? (D * ay) / air : 0)) / m;
  s.acc = Math.hypot(fx, fy);
  fx -= g * ux;
  fy -= g * uy;
  s.thrust = F;
  s.mass = m;
  if (s.phase === 'pad') {
    if (F > m * g * 1.002) {
      s.phase = 'climb';
      note(s, 'Lift-off');
    } else {
      if (F <= 0) s.stuck += dt * 4;
      s.stuck += dt;
      s.x = 0;
      s.y = RE;
    }
  }
  if (s.phase !== 'pad') {
    s.vx += fx * dt;
    s.vy += fy * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
  }
  if (on) {
    if (flow) s.prop[s.s] = Math.max(0, s.prop[s.s] - flow * dt);
    if (s.boost) {
      s.bprop -= (b.b.thrust / (b.b.isp * G0)) * dt;
      if (s.bprop <= 0) {
        s.boost = false;
        note(s, 'Boosters drop off');
      }
    }
  }
  s.t += dt;
  const R = Math.hypot(s.x, s.y);
  s.h = R - RE;
  s.speed = Math.hypot(s.vx - wx, s.vy - wy);
  s.down = Math.atan2(s.x, s.y) - (SPIN / RE) * s.t;
  if (s.shell && s.h > 110000) {
    s.shell = false;
    note(s, 'The nose cone opens');
  }
  if (on && s.phase === 'climb' && s.prop[s.s] <= 0 && !s.boost) {
    if (s.s < b.parts.length - 1) {
      s.s++;
      note(s, `Stage ${s.s} is empty and falls away`);
    } else {
      s.phase = 'coast';
      note(s, 'The last fuel is used up');
    }
  }
  if (s.phase === 'climb') {
    const o = orbit(s.x, s.y, s.vx, s.vy);
    if (o.peri > RE + 160e3 || (s.h > 180e3 && o.peri > RE + 140e3 && o.apo > RE + 420e3)) {
      s.phase = 'orbit';
      note(s, 'Engine off. You are in orbit');
      s.thrust = 0;
    }
  }
  if (s.h < -5) {
    s.h = 0;
    s.phase = 'end';
    s.end = 'fall';
  }
  if (s.q > 95000) {
    s.end = s.t > 200 || vr < 0 ? 'fall' : 'air';
    s.phase = 'end';
  }
  if (s.phase === 'pad' && s.stuck > 14) {
    s.phase = 'end';
    s.end = 'heavy';
  }
  if (s.phase === 'coast') {
    const o = orbit(s.x, s.y, s.vx, s.vy);
    if (o.peri > RE + 120e3) s.phase = 'orbit';
  }
}
export const note = (s: Sim, text: string) => {
  s.log.push({ t: s.t, text, h: s.h, v: s.speed });
};
/** The flight computer flies the rocket many times on paper and keeps the best way. */
export function plan(b: Built, payload: number) {
  let best = 0.05,
    score = -1e12;
  for (let k = 0.01; k < 0.42; k += 0.0125) {
    const s = begin(b);
    while (s.t < 1500 && s.phase !== 'orbit' && s.phase !== 'end') fly(b, s, 0.25, k, payload);
    const o = orbit(s.x, s.y, s.vx, s.vy),
      v =
        s.phase === 'orbit'
          ? 1e6 + dvLeft(b, s, payload) * 100
          : (s.end === 'air' ? -1e7 : 0) + (o.peri - RE) / 1000;
    if (v > score) {
      score = v;
      best = k;
    }
  }
  return { kick: best, ok: score >= 1e6 };
}

export interface Trip {
  ok: 'short' | 'miss' | 'swing' | 'orbit' | 'land' | 'sun';
  title: string;
  text: string;
  /** Metres for the Moon, astronomical units for Mars. */ path: [number, number][];
  times: number[];
  moon0: number;
  burn: number;
  left: number;
  days: number;
  far: number;
  meet: number;
}
/** Burns whatever is left along the way of flight, until `done` says stop. */
function push(b: Built, s: Sim, payload: number, done: (o: ReturnType<typeof orbit>) => boolean) {
  const dt = 0.5;
  let t = 0,
    used = 0;
  for (;;) {
    const o = orbit(s.x, s.y, s.vx, s.vy);
    if (done(o)) return { ok: true, t, used };
    if (s.prop[s.s] <= 0) {
      if (s.s < b.parts.length - 1) {
        s.s++;
        continue;
      }
      return { ok: false, t, used };
    }
    const p = b.parts[s.s],
      m = massOf(b, s, payload),
      flow = Math.min(p.thrust / (p.isp * G0), s.prop[s.s] / dt),
      a = (flow * p.isp * G0) / m,
      v = Math.hypot(s.vx, s.vy),
      r = Math.hypot(s.x, s.y),
      g = MU / (r * r * r);
    s.vx += (a * (s.vx / v) - g * s.x) * dt;
    s.vy += (a * (s.vy / v) - g * s.y) * dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.prop[s.s] -= flow * dt;
    t += dt;
    used += a * dt;
    if (t > 40000) return { ok: false, t, used };
  }
}
/** Falls freely under the Earth and the Moon. The Moon starts at an angle and goes the same way round as the ship. */
function coast(
  x: number,
  y: number,
  vx: number,
  vy: number,
  m0: number,
  max: number,
  keep: boolean,
  stopNear = false,
) {
  let t = 0,
    near = Infinity,
    at = 0,
    sx = 0,
    sy = 0;
  const path: [number, number][] = [],
    times: number[] = [],
    acc = (X: number, Y: number, T: number): [number, number] => {
      const a = m0 - WM * T,
        mx = Math.cos(a) * MOON,
        my = Math.sin(a) * MOON,
        r3 = (X * X + Y * Y) ** 1.5,
        dx = X - mx,
        dy = Y - my,
        d3 = (dx * dx + dy * dy) ** 1.5;
      return [(-MU * X) / r3 - (MUM * dx) / d3, (-MU * Y) / r3 - (MUM * dy) / d3];
    };
  let hit: 'moon' | 'earth' | '' = '',
    last = -1e9;
  while (t < max) {
    const a = m0 - WM * t,
      dm = Math.hypot(x - Math.cos(a) * MOON, y - Math.sin(a) * MOON),
      re = Math.hypot(x, y);
    if (dm < near) {
      near = dm;
      at = t;
      sx = vx - Math.sin(a) * MOON * WM;
      sy = vy + Math.cos(a) * MOON * WM;
    } else if (stopNear && dm > near * 1.02 && near < 7e7) break;
    if (dm < RM) {
      hit = 'moon';
      break;
    }
    if (re < RE + 70e3 && t > 20000) {
      hit = 'earth';
      break;
    }
    if (keep && t - last > 900) {
      path.push([x, y]);
      times.push(t);
      last = t;
    }
    const h = Math.max(
      1,
      Math.min(600, (0.008 * Math.min(re, dm * 1.4)) / Math.max(600, Math.hypot(vx, vy))),
    );
    let [ax, ay] = acc(x, y, t);
    vx += ax * h * 0.5;
    vy += ay * h * 0.5;
    x += vx * h;
    y += vy * h;
    t += h;
    [ax, ay] = acc(x, y, t);
    vx += ax * h * 0.5;
    vy += ay * h * 0.5;
  }
  return { near, at, path, times, hit, v: Math.hypot(sx, sy), t };
}
const km = (m: number) => Math.round(m / 1000).toLocaleString('en');
/** From a low orbit to the Moon with what is left in the tanks. */
export function toMoon(b: Built, s: Sim, payload: number): Trip {
  const p = push(b, s, payload, (o) => o.apo > MOON * 1.01),
    o = orbit(s.x, s.y, s.vx, s.vy);
  if (!p.ok && o.apo < MOON * 0.86) {
    const c = coast(s.x, s.y, s.vx, s.vy, 0, Math.min(8e5, 2 * Math.PI * Math.sqrt(o.a ** 3 / MU)), true);
    return {
      ok: 'short',
      title: 'Not enough fuel for the Moon',
      text: `Your ship climbs to ${km(o.apo - RE)} km and then falls back towards the Earth, round and round. The Moon is 384,400 km away. You needed about 3.1 km/s more after reaching orbit and had ${(p.used / 1000).toFixed(1)}.`,
      path: c.path,
      times: c.times,
      moon0: Math.atan2(s.y, s.x) + 2.4,
      burn: p.used,
      left: 0,
      days: c.t / 86400,
      far: o.apo,
      meet: 0,
    };
  }
  // Choose the moment to leave so that the ship passes 150 km over the far side.
  const go = (m: number) => coast(s.x, s.y, s.vx, s.vy, m, 7 * 86400, false, true).near - (RM + 150e3),
    start = Math.atan2(-s.y, -s.x);
  let best = 0,
    d = Infinity;
  for (let i = 0; i < 90; i++) {
    const m = start + (i / 90) * Math.PI * 2,
      v = Math.abs(go(m));
    if (v < d) {
      d = v;
      best = m;
    }
  }
  let w = Math.PI / 45;
  for (let i = 0; i < 26; i++) {
    for (const q of [best - w, best + w]) {
      const v = Math.abs(go(q));
      if (v < d) {
        d = v;
        best = q;
      }
    }
    w *= 0.6;
  }
  const near = coast(s.x, s.y, s.vx, s.vy, best, 9 * 86400, false, true),
    l = dvLeft(b, s, payload),
    circ = near.v - Math.sqrt(MUM / near.near),
    bound = near.v - Math.sqrt((2 * MUM) / near.near) + 60,
    days = near.at / 86400,
    base = { moon0: best, burn: p.used, days, far: MOON, meet: near.at };
  if (near.near > 6e7) {
    const c = coast(s.x, s.y, s.vx, s.vy, best, 12 * 86400, true);
    return {
      ...base,
      ok: 'miss',
      title: 'You miss the Moon',
      text: `Your ship comes no closer than ${km(near.near - RM)} km.`,
      path: c.path,
      times: c.times,
      left: l,
    };
  }
  const cut = (c: { path: [number, number][]; times: number[] }) => {
    const n = c.times.findIndex((t) => t > near.at);
    return n < 0 ? c : { path: c.path.slice(0, n), times: c.times.slice(0, n) };
  };
  if (l > circ + 1780) {
    const c = cut(coast(s.x, s.y, s.vx, s.vy, best, 9 * 86400, true));
    return {
      ...base,
      ok: 'land',
      title: 'You land on the Moon',
      text: `After ${days.toFixed(1)} days you brake into an orbit, and then all the way down. ${l - circ - 1750 > 2300 ? 'There is even enough fuel left to fly home.' : `${Math.round(l - circ - 1750).toLocaleString('en')} m/s are left. The way home needs about 2,500, so this ship stays.`}`,
      path: c.path,
      times: c.times,
      left: l,
    };
  }
  if (l > bound) {
    const c = cut(coast(s.x, s.y, s.vx, s.vy, best, 9 * 86400, true));
    return {
      ...base,
      ok: 'orbit',
      title: 'You are in orbit around the Moon',
      text: `After ${days.toFixed(1)} days your engine brakes behind the Moon, and its pull catches you. To land you would need about ${km((circ + 1750 - l) * 1000)} m/s more.`,
      path: c.path,
      times: c.times,
      left: l,
    };
  }
  const c = coast(s.x, s.y, s.vx, s.vy, best, 16 * 86400, true);
  return {
    ...base,
    ok: 'swing',
    title: 'You fly around the Moon',
    text: `You pass ${km(near.near - RM)} km over its far side. There is not enough fuel to brake, so its pull swings you ${c.hit === 'earth' ? 'straight back to the Earth. Apollo 13 came home like this.' : 'onto a new path.'}`,
    path: c.path,
    times: c.times,
    left: l,
  };
}
/** From a low orbit to Mars. */
export function toMars(b: Built, s: Sim, payload: number): Trip {
  const need = 2950,
    p = push(b, s, payload, (o) => o.en > 0 && Math.sqrt(2 * o.en) >= need),
    o = orbit(s.x, s.y, s.vx, s.vy),
    none = { moon0: 0, burn: p.used, left: 0, meet: 0 };
  if (o.en <= 0)
    return {
      ...none,
      ok: 'short',
      title: 'You cannot leave the Earth',
      text: `Your ship reaches ${km(o.apo - RE)} km and comes back. To leave for Mars you need about 3.6 km/s after reaching orbit. You had ${(p.used / 1000).toFixed(1)}.`,
      path: [],
      times: [],
      days: 0,
      far: o.apo,
    };
  const vinf = Math.sqrt(2 * o.en),
    AU = 1.496e11,
    MS = 1.327e20,
    v = 29785 + vinf,
    a = 1 / (2 / AU - (v * v) / MS),
    far = (2 * a - AU) / AU,
    e = 1 - 1 / (a / AU),
    path: [number, number][] = [],
    times: number[] = [],
    T = Math.PI * Math.sqrt(a ** 3 / MS);
  for (let i = 0; i <= 160; i++) {
    const M = (i / 160) * Math.PI;
    let E = M;
    for (let k = 0; k < 6; k++) E = M + e * Math.sin(E);
    path.push([(a / AU) * (Math.cos(E) - e), (a / AU) * Math.sqrt(1 - e * e) * Math.sin(E)]);
    times.push((i / 160) * T);
  }
  const days = T / 86400,
    l = dvLeft(b, s, payload);
  if (!p.ok)
    return {
      ...none,
      ok: 'sun',
      title: 'You are a small planet now',
      text: `You left the Earth, but too slowly for Mars. Your ship circles the Sun and comes out to ${far.toFixed(2)} times the distance of the Earth. Mars is at 1.52.`,
      path,
      times,
      days,
      far,
    };
  return {
    ...none,
    ok: l > 760 ? 'orbit' : 'swing',
    title: l > 760 ? 'You are in orbit around Mars' : 'You reach Mars',
    text:
      l > 760
        ? `After ${Math.round(days)} days your engine brakes for some minutes and Mars catches you. ${Math.round(l).toLocaleString('en')} m/s were left when you arrived.`
        : `After ${Math.round(days)} days you fly past Mars. To stop there you need about 700 m/s, and you have ${Math.round(l)}. Many probes slow down in the air of Mars instead.`,
    path,
    times,
    days,
    far,
    left: l,
  };
}
