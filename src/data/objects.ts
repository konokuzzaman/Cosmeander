import SAT from './satellites.json';
import SMALL from './small.json';
import { fromEquatorial, RAD } from '../lib/astro';
import type { Facts } from './bodies';

type SatRow = [
  name: string,
  cat: string,
  year: number,
  note: string,
  ep: number,
  i: number,
  node: number,
  e: number,
  peri: number,
  M: number,
  revs: number,
  norad: number,
];
type SmallRow = [
  name: string,
  kind: string,
  km: number,
  note: string,
  q: number,
  e: number,
  i: number,
  node: number,
  peri: number,
  tp: number,
];
const id = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
const num = (v: number) => Math.round(v).toLocaleString('en');

export interface SatDef {
  id: string;
  name: string;
  cat: string;
  norad: number;
  model?: string;
  el: { a: number; e: number; i: number; node: number; peri: number; M: number; ep: number; days: number };
  facts: Facts;
}
const MODEL: Record<string, string> = {
  'international-space-station': 'iss',
  'hubble-space-telescope': 'hubble',
  'landsat-8': 'landsat',
  'landsat-9': 'landsat',
  'chandra-x-ray-observatory': 'chandra',
};
/** Orbits come from June 2026 tracking data. Shapes and heights hold; exact positions drift from the truth. */
export const SATELLITES: SatDef[] = (SAT as unknown as SatRow[]).map(
  ([name, cat, year, note, ep, i, node, e, peri, M, revs, norad]) => {
    const a = Math.cbrt(398600.44 / ((revs * 2 * Math.PI) / 86400) ** 2),
      lo = a * (1 - e) - 6371,
      hi = a * (1 + e) - 6371,
      h = 24 / revs;
    return {
      id: id(name),
      name,
      cat,
      norad,
      model: MODEL[id(name)],
      el: { a, e, i, node, peri, M, ep, days: 1 / revs },
      facts: {
        kind: cat,
        line: note,
        rows: [
          ['Height', hi - lo > 400 ? `${num(lo)} to ${num(hi)} km` : `${num((lo + hi) / 2)} km`],
          ['One lap', h < 3 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`],
          ['Speed', `${Math.sqrt(398600.44 / a).toFixed(1)} km/s`],
          ['Tilt', `${i.toFixed(1)}°`],
          ['Launched', String(year)],
        ],
      },
    };
  },
);

export interface SmallDef {
  id: string;
  name: string;
  kind: string;
  km: number;
  tint: [number, number, number];
  el: { q: number; e: number; i: number; node: number; peri: number; tp: number; years: number };
  facts: Facts;
}
const TINT: Record<string, [number, number, number]> = {
  ceres: [0.36, 0.35, 0.34],
  eris: [0.92, 0.91, 0.9],
  haumea: [0.88, 0.88, 0.9],
  makemake: [0.85, 0.62, 0.45],
  sedna: [0.72, 0.36, 0.22],
  gonggong: [0.7, 0.34, 0.24],
  quaoar: [0.6, 0.42, 0.33],
  orcus: [0.6, 0.6, 0.62],
  vesta: [0.66, 0.62, 0.56],
  psyche: [0.6, 0.55, 0.48],
  eros: [0.62, 0.48, 0.36],
  itokawa: [0.6, 0.52, 0.42],
  apophis: [0.55, 0.48, 0.4],
};
export const SMALLS: SmallDef[] = (SMALL as unknown as SmallRow[]).map(
  ([name, kind, km, note, q, e, i, node, peri, tp]) => {
    const bound = e < 1,
      a = q / (1 - e),
      years = bound ? a ** 1.5 : Infinity,
      k = id(name);
    return {
      id: k,
      name,
      kind,
      km,
      tint: TINT[k] ?? (kind.includes('omet') ? [0.2, 0.19, 0.18] : [0.42, 0.38, 0.34]),
      el: { q, e, i, node, peri, tp, years },
      facts: {
        kind,
        line: note,
        rows: [
          ...(km > 0.05
            ? [
                ['Width', km < 1 ? `about ${Math.round(km * 2000)} m` : `about ${num(km * 2)} km`] as [
                  string,
                  string,
                ],
              ]
            : []),
          ['Closest to Sun', `${q.toFixed(2)} AU`],
          [
            'Farthest',
            bound ? `${num(a * (1 + e) * 10) === '0' ? 0 : (a * (1 + e)).toFixed(1)} AU` : 'Never returns',
          ],
          [
            'One lap',
            bound
              ? years < 2
                ? `${Math.round(years * 365.25)} days`
                : `${years < 100 ? years.toFixed(1) : num(years)} years`
              : 'None',
          ],
          ['Tilt', `${i.toFixed(1)}°`],
        ],
      },
    };
  },
);

export interface CraftDef {
  id: string;
  name: string;
  model: string;
  host: string;
  facts: Facts;
  /** Orbit round the host in km, or round the Sun in AU, or a straight path outwards, or the point behind Earth. */
  orbit?: { a: number; e: number; i: number; days: number };
  sun?: { a: number; e: number; i: number; node: number; peri: number; tp: number };
  away?: { ra: number; dec: number; au: number; perYear: number };
  l2?: boolean;
}
export const CRAFTS: CraftDef[] = [
  {
    id: 'webb',
    name: 'James Webb Space Telescope',
    model: 'webb',
    host: 'earth',
    l2: true,
    facts: {
      kind: 'Telescope',
      line: 'It sees heat from the first galaxies. Its sunshield, as big as a tennis court, keeps it below −220 °C.',
      rows: [
        ['From Earth', '1.5 million km'],
        ['Mirror', '6.5 m wide'],
        ['Launched', '2021'],
      ],
    },
  },
  {
    id: 'parker',
    name: 'Parker Solar Probe',
    model: 'parker',
    host: 'sun',
    sun: { a: 0.388, e: 0.882, i: 3.4, node: 76, peri: 23, tp: 9124.5 },
    facts: {
      kind: 'Spacecraft',
      line: 'The fastest thing people have made. It dips into the Sun’s outer atmosphere at about 690,000 km/h.',
      rows: [
        ['Closest pass', '6.1 million km'],
        ['One lap', '88 days'],
        ['Shield', '1,400 °C in front, 30 °C behind'],
        ['Launched', '2018'],
      ],
    },
  },
  {
    id: 'mro',
    name: 'Mars Reconnaissance Orbiter',
    model: 'mro',
    host: 'mars',
    orbit: { a: 3674, e: 0.008, i: 92.6, days: 0.0777 },
    facts: {
      kind: 'Spacecraft',
      line: 'Its camera can spot things the size of a desk on Mars, and has photographed landed rovers.',
      rows: [
        ['Height', '255 to 320 km'],
        ['One lap', '112 min'],
        ['Launched', '2005'],
      ],
    },
  },
  {
    id: 'juno',
    name: 'Juno',
    model: 'juno',
    host: 'jupiter',
    orbit: { a: 1510000, e: 0.95, i: 105, days: 33 },
    facts: {
      kind: 'Spacecraft',
      line: 'It swoops low over Jupiter’s poles on a long, stretched orbit, and mapped its gravity and storms.',
      rows: [
        ['One lap', 'about 33 days'],
        ['Arrived', '2016'],
        ['Power', 'Three solar wings'],
      ],
    },
  },
  {
    id: 'voyager-1',
    name: 'Voyager 1',
    model: 'voyager',
    host: 'sun',
    away: { ra: 258.4, dec: 12.3, au: 162.7, perYear: 3.57 },
    facts: {
      kind: 'Spacecraft',
      line: 'The most distant thing people have made. A radio message takes about a day to reach it.',
      rows: [
        ['Speed', '61,000 km/h'],
        ['Launched', '5 September 1977'],
        ['Left the Sun’s bubble', '2012'],
      ],
    },
  },
  {
    id: 'voyager-2',
    name: 'Voyager 2',
    model: 'voyager',
    host: 'sun',
    away: { ra: 301.4, dec: -59.4, au: 136.1, perYear: 3.19 },
    facts: {
      kind: 'Spacecraft',
      line: 'The only spacecraft to have visited Uranus and Neptune.',
      rows: [
        ['Speed', '55,000 km/h'],
        ['Launched', '20 August 1977'],
        ['Left the Sun’s bubble', '2018'],
      ],
    },
  },
  {
    id: 'pioneer-10',
    name: 'Pioneer 10',
    model: 'pioneer',
    host: 'sun',
    away: { ra: 79.2, dec: 26.1, au: 135.6, perYear: 2.51 },
    facts: {
      kind: 'Spacecraft',
      line: 'The first spacecraft through the asteroid belt and past Jupiter. Its last signal came in 2003.',
      rows: [
        ['Launched', '1972'],
        ['Heading for', 'Aldebaran, in about 2 million years'],
      ],
    },
  },
];
/** Direction and distance of an escaping craft. */
export const awayDir = (c: CraftDef) => fromEquatorial(c.away!.ra, c.away!.dec);
export const awayAu = (c: CraftDef, days: number) => c.away!.au + (c.away!.perYear * (days - 8766)) / 365.25; // from 1 January 2024
export { RAD };
