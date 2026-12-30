import { EXTRA, SYSTEMS, type Exo, type Skin, type SystemDef } from '../data/systems';
import { zone } from '../data/systems2';
import { ALIAS3 } from '../data/systems3';
/** One line of the catalogue: name, right ascension, declination, light years, then heat, radius and mass of the star, and its planets. */
export type Row = [
  name: string,
  ra: number,
  dec: number,
  ly: number,
  T: number,
  R: number,
  M: number,
  planets: [
    letter: string,
    a: number,
    p: number,
    r: number,
    m: number,
    e: number,
    year: number,
    how: string,
  ][],
];
let rows: Row[] | null = null,
  busy: Promise<Row[]> | null = null;
export const catalogue = () =>
  (busy ??= fetch('./data/exoplanets.json')
    .then((r) => {
      if (!r.ok) throw new Error('catalogue');
      return r.json() as Promise<Row[]>;
    })
    .then((r) => (rows = complete(r)))
    .catch((e) => {
      busy = null;
      throw e;
    }));
export const loaded = () => rows;
const OWN = new Map<Row, string>();
/** The name in the catalogue, where ours is different. */
export const ALSO = new Map<Row, string>();
/** The hand-made systems replace their lines, and the ones that the list lacks are added. */
function complete(list: Row[]) {
  const out = list.filter((r) => !/^PSR 1257\+12 [BC]$/.test(r[0])),
    have = new Set<string | null>();
  for (const r of out) {
    const id = known(r);
    if (!id) continue;
    have.add(id);
    const s = SYSTEMS.find((q) => q.id === id)!;
    OWN.set(r, id);
    ALSO.set(r, r[0]);
    r[0] = s.name;
    r[1] = s.ra;
    r[2] = s.dec;
    r[3] = s.ly;
  }
  for (const s of SYSTEMS)
    if (!have.has(s.id)) {
      const u = s.suns[0],
        r: Row = [
          s.name,
          s.ra,
          s.dec,
          s.ly,
          u.t,
          u.r,
          u.m,
          s.planets.map((p) => [
            p.name.split(' ').pop()!.length === 1 ? p.name.split(' ').pop()! : p.name,
            p.a,
            p.p,
            p.r,
            0,
            p.e ?? 0,
            p.year,
            p.how[0] === 'S' ? (p.how[1] === 'h' ? 's' : 'p') : 'w',
          ]),
        ];
      OWN.set(r, s.id);
      out.push(r);
    }
  return out.sort((a, b) => a[3] - b[3]);
}
const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/gliese|^gl\b/g, 'gj')
    .replace(/’|'/g, '')
    .replace(/[^a-z0-9]/g, '')
    .replace(/a$/, '');
const SAME: Record<string, string> = {
  ...ALIAS3,
  proximacentauri: 'proxima',
  gj887: 'gj887',
  trappist1: 'trappist',
  '55cnc': 'cancri',
  '55cancri': 'cancri',
  lhs1140: 'lhs1140',
  '51peg': 'pegasi',
  '51pegb': 'pegasi',
  betapic: 'betapic',
  betapictoris: 'betapic',
  hd189733: 'hd189',
  k218: 'k218',
  kepler16: 'kepler16',
  kepler16ab: 'kepler16',
  kepler186: 'kepler186',
  wasp12: 'wasp12',
  psrb125712: 'pulsar',
  psr125712: 'pulsar',
  psr1257p12: 'pulsar',
  kepler90: 'kepler90',
  epsiloneridani: 'epseri',
  epserid: 'epseri',
  barnardsstar: 'barnard',
  barnardsstr: 'barnard',
  tauceti: 'tauceti',
  taucet: 'tauceti',
  teegardensstr: 'teegarden',
  teegardensstar: 'teegarden',
  hd20794: 'eridani82',
  ltt1445: 'ltt1445',
  gj367: 'gj367',
  aumic: 'aumic',
  gj436: 'gj436',
  l9859: 'l9859',
  gj12: 'gliese12',
  upsilonandromedae: 'upsand',
  upsand: 'upsand',
  upsilonand: 'upsand',
  gj1214: 'gj1214',
  lhs3844: 'lhs3844',
  wd1856534: 'wd1856',
  wd1856: 'wd1856',
  toi700: 'toi700',
  hd110067: 'hd110067',
  hr8799: 'hr8799',
  hd209458: 'hd209458',
  k2141: 'k2141',
  toi178: 'toi178',
  wasp107: 'wasp107',
  hd80606: 'hd80606',
  ltt9779: 'ltt9779',
  wasp76: 'wasp76',
  kepler22: 'kepler22',
  kelt9: 'kelt9',
  wasp39: 'wasp39',
  wasp121: 'wasp121',
  kepler442: 'kepler442',
  kepler452: 'kepler452',
  kepler51: 'kepler51',
  kepler47: 'kepler47',
  kepler47ab: 'kepler47',
};
/** The hand-made system for a row, if there is one. */
export const known = (r: Row): string | null => {
  const id = OWN.get(r) ?? SAME[norm(r[0])] ?? SAME[r[0].toLowerCase().replace(/[^a-z0-9]/g, '')];
  return id && SYSTEMS.some((s) => s.id === id) ? id : null;
};
export const heatOf = (r: Row, a: number) =>
  278.5 * Math.sqrt(r[5]) * (r[4] / 5772) * Math.sqrt(1 / a) * 0.93;
export type Class = 'lava' | 'rocky' | 'warm' | 'cold' | 'super' | 'neptune' | 'hotjup' | 'giant' | 'puff';
export function classOf(r: Row, p: Row[7][number]): Class {
  const T = heatOf(r, p[1]),
    R = p[3],
    est = p[7].endsWith('e');
  if (R > 7.5) return T > 900 ? 'hotjup' : 'giant';
  if (R > 5.5 && p[4] && p[4] < 12 && !est) return 'puff';
  if (R > 2.6) return 'neptune';
  if (T > 1300) return 'lava';
  if (R > 1.85) return 'super';
  const [z0, z1] = zone(r[5], r[4]);
  return p[1] >= z0 && p[1] <= z1 ? 'warm' : T < 200 ? 'cold' : 'rocky';
}
export const CLASS: Record<Class, string> = {
  lava: 'World of lava',
  rocky: 'Hot rocky world',
  warm: 'Rocky, in the warm zone',
  cold: 'Frozen rocky world',
  super: 'Between Earth and Neptune',
  neptune: 'Like Neptune',
  hotjup: 'Hot Jupiter',
  giant: 'Giant planet',
  puff: 'Candy floss planet',
};
const LOOK: Record<Class, [Skin, string][]> = {
  lava: [
    ['lava', '#1c1210 #40221a #ff7426'],
    ['lava', '#221612 #55301f #ff9038'],
    ['metal', '#5a524c #aea296 #ff7a30'],
  ],
  rocky: [
    ['dead', '#564439 #96765f #271d19'],
    ['rock', '#7d4c33 #bd8159 #37231b'],
    ['sulfur', '#a58c3a #e8d683 #52361e'],
    ['dead', '#4c4846 #8d857d #232120'],
    ['rock', '#6b5a4c #ac967d #302821'],
  ],
  warm: [
    ['ocean', '#6f7a45 #1a5678 #f1f5f6'],
    ['eye', '#86684a #1f5b73 #ebeff0'],
    ['ocean', '#8a6d44 #21607a #eef1ee'],
    ['eye', '#75604f #27566c #dfe8ec'],
  ],
  cold: [
    ['ice', '#8fa4b3 #e8eff2 #465d6c'],
    ['ice', '#9b9aae #eceaf2 #57546c'],
    ['ice', '#a39a8c #efe9df #5f5648'],
  ],
  super: [
    ['steam', '#b39a7a #f0e0c2 #78624a'],
    ['cloud', '#5d8ea6 #eaf1f2 #315a70'],
    ['neptune', '#6d9a94 #c9e2da #3e625d'],
    ['steam', '#8f9fa6 #e6edf0 #59686f'],
  ],
  neptune: [
    ['neptune', '#4478b4 #b4d6f4 #234a80'],
    ['neptune', '#5f9aa8 #c4e4e8 #35626e'],
    ['neptune', '#7a70b6 #d0c8f0 #453c7c'],
    ['sand', '#a5835a #ecd6ac #6b4d31'],
    ['cloud', '#7497b4 #edf3f6 #43637e'],
  ],
  hotjup: [
    ['hot', '#3a2028 #a24c44 #ffa862'],
    ['hot', '#1c2a5c #4f6fc0 #c8d8ff'],
    ['iron', '#2c1b22 #84403c #ffae64'],
    ['hot', '#4a2a1c #c0683a #ffc47e'],
    ['mirror', '#b8bdc6 #fbfbfa #7c8494'],
  ],
  giant: [
    ['gas', '#b48a62 #ead4ae #77543c'],
    ['gas', '#9aa3b4 #e6e8ee #5e6780'],
    ['gas', '#c09a84 #f0dcd0 #7f5a4a'],
    ['gas', '#8f8a70 #dcd8bc #585440'],
    ['ember', '#5b2618 #c8562b #ffb878'],
  ],
  puff: [
    ['puff', '#c08c9a #f7d8de #8e5b6a'],
    ['puff', '#8f98cc #dfe2fa #5c6498'],
    ['puff', '#c4a47a #f5e2c0 #8a6c48'],
  ],
};
const HOW: Record<string, string> = {
  w: 'Wobble of the star',
  s: 'Shadow in front of the star',
  p: 'Seen directly',
  l: 'Bent light',
  t: 'Timing',
  a: 'Star moving on the sky',
  d: 'Gap in a disc',
};
const num = (v: number) =>
  v >= 1000
    ? Math.round(v).toLocaleString('en')
    : v >= 10
      ? String(Math.round(v))
      : String(+v.toPrecision(2));
function sentence(r: Row, p: Row[7][number], c: Class) {
  const g = p[4] && p[3] ? p[4] / p[3] ** 2 : 0,
    est = p[7].endsWith('e'),
    yr = p[2] < 1 ? `A year lasts ${Math.round(p[2] * 24)} hours. ` : '',
    sun = r[5] / p[1],
    big =
      sun > 3
        ? `Its sun looks ${Math.round(sun)} times wider than ours. `
        : sun < 0.2
          ? 'Its sun is only a bright point in the sky. '
          : '',
    w =
      !est && g && p[3] < 6
        ? `You would weigh ${g > 1.15 || g < 0.85 ? `${g.toFixed(1)} times what you weigh on Earth` : 'about the same as on Earth'}. `
        : '';
  const s: Record<Class, string> = {
    lava: 'So close to its star that rock melts. ',
    rocky: 'Solid ground, and too hot for water to stay liquid. ',
    warm: 'At a distance where water could be liquid, if it has the right air. ',
    cold: 'Small, and far enough out for everything to freeze. ',
    super: 'A size that our solar system does not have. It may be a large rock, or a small ball of gas. ',
    neptune: 'Probably a deep sea of gas round a core of rock and ice. ',
    hotjup: 'A giant that glows from the heat of its star. One side always has day. ',
    giant: 'A ball of gas with no ground to stand on. ',
    puff: 'As wide as a giant, but it holds almost nothing. ',
  };
  return (s[c] + yr + big + (yr && big ? '' : w)).trim();
}
/** Turns a line of the catalogue into a place that can be visited. Looks follow size and heat. */
export function build(r: Row): SystemDef {
  const id = `x-${norm(r[0])}`,
    had = EXTRA.get(id);
  if (had) return had;
  const [name, ra, dec, ly, T, R, M, P] = r,
    seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7),
    hz = zone(R, T),
    n = P.length,
    warm = P.filter((p) => classOf(r, p) === 'warm').length,
    first = Math.min(...P.map((p) => p[6] || 2100));
  const star =
    T < 3900
      ? 'a small red star'
      : T < 5300
        ? 'an orange star, a little cooler than the Sun'
        : T < 6100
          ? 'a star much like our Sun'
          : T < 7600
            ? 'a white star, hotter than the Sun'
            : 'a hot blue-white star';
  const planets: Exo[] = P.map((p, i) => {
    const c = classOf(r, p),
      young = c === 'giant' && p[7][0] === 'p',
      L = LOOK[c],
      k = young ? L[4] : L[(seed + i * 7 + Math.floor(p[3] * 13)) % (c === 'giant' ? 4 : L.length)],
      est = p[7].endsWith('e'),
      t = young ? 1200 : heatOf(r, p[1]);
    return {
      id: `${id}-${p[0] || 'b'}`,
      name: p[0] ? `${name} ${p[0]}` : name,
      a: p[1],
      p: p[2],
      r: p[3],
      m: p[4] ? (p[4] > 60 ? `${num(p[4] / 317.8)} Jupiters` : `${num(p[4])} Earths`) : undefined,
      t: t - 273,
      e: p[5] > 0.05 ? p[5] : undefined,
      skin: k[0],
      c: k[1].split(' ') as [string, string, string],
      line: `${CLASS[c]}. ${sentence(r, p, c)}${est ? ' Its size is worked out from its weight.' : ''}`,
      year: p[6],
      how: HOW[p[7][0]] ?? 'Not noted',
      ring: (c === 'giant' && (seed + i) % 5 === 0) || undefined,
      tail: c === 'hotjup' && t > 1700 ? 0.5 : undefined,
    };
  });
  const d: SystemDef = {
    id,
    name,
    made: 'list',
    kind: n > 1 ? `${n} known planets` : 'One known planet',
    ly,
    ra,
    dec,
    suns: [{ name, r: R, t: T, m: M }],
    hz: hz[0] < Math.max(...P.map((p) => p[1])) * 1.3 ? hz : undefined,
    line: `${name} is ${star}. ${n > 1 ? `${n} planets have been found here so far` : 'One planet has been found here so far'}${first < 2100 ? `, ${n > 1 ? 'the first ' : ''}in ${first}` : ''}.${warm ? ` ${warm > 1 ? `${warm} of them are` : n > 1 ? 'One of them is' : 'It is'} small and in the warm zone.` : ''}`,
    truth:
      'Sizes, years and distances come from the catalogue. What the planets look like is worked out from their size and heat, not from pictures.',
    planets,
  };
  EXTRA.set(id, d);
  return d;
}
/** Opens the right version of a system for a row and gives back its id. */
export const systemOf = (r: Row) => known(r) ?? build(r).id;
/** Finds a made system again from its id, for links and the way back. */
export async function remake(id: string) {
  if (EXTRA.has(id)) return true;
  try {
    const r = (await catalogue()).find((q) => `x-${norm(q[0])}` === id);
    if (r) {
      build(r);
      return true;
    }
  } catch {
    /* no list */
  }
  return false;
}
