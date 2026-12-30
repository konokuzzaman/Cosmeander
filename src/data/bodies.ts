import TABLE from './moons.json';
// Orbital elements: E. M. Standish (JPL), "Keplerian Elements for Approximate Positions
// of the Major Planets", valid 1800-2050. Order: a[au], e, i, L, long.peri, long.node (deg),
// each followed by its change per century.
// Pole and rotation values: IAU Working Group on Cartographic Coordinates.

export interface Facts {
  kind: string;
  line: string;
  rows: [string, string][];
}

export interface PlanetDef {
  id: string;
  name: string;
  km: number;
  el: number[];
  rate: number[];
  pole: [number, number];
  w: [number, number];
  color: string;
  tex?: string;
  look: 'rock' | 'earth' | 'venus' | 'gas' | 'ice';
  air?: [number, number, number, number]; // r g b strength
  facts: Facts;
}

export interface MoonDef {
  id: string;
  name: string;
  parent: string;
  km: number;
  a: number; // km
  days: number; // orbital period, negative = retrograde
  el?: { e: number; i: number; node: number; peri: number; M: number; ep: number; frame: string };
  small?: boolean; // tiny, drawn as a lump of rock or ice
  tex?: string;
  tint?: [number, number, number];
  facts: Facts;
}

export const SUN_FACTS: Facts = {
  kind: 'Star',
  line: 'Everything else in the solar system adds up to about 0.14% of the mass here.',
  rows: [
    ['Radius', '695,700 km'],
    ['Surface', '5,500 °C'],
    ['Core', '15 million °C'],
    ['Gravity', '274 m/s²'],
    ['Light to Earth', '8 min 19 s'],
  ],
};

export const PLANETS: PlanetDef[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    km: 2439.7,
    look: 'rock',
    tex: 'mercury',
    color: '#b9aea2',
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rate: [3.7e-7, 1.906e-5, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    pole: [281.01, 61.414],
    w: [329.5469, 6.1385025],
    facts: {
      kind: 'Rocky planet',
      line: 'With almost no air to hold heat, day and night differ by about 600 °C.',
      rows: [
        ['Radius', '2,440 km'],
        ['Gravity', '3.7 m/s²'],
        ['Temperature', '−180 to 430 °C'],
        ['Solar day', '176 Earth days'],
        ['Year', '88 days'],
        ['Moons', '0'],
      ],
    },
  },
  {
    id: 'venus',
    name: 'Venus',
    km: 6051.8,
    look: 'venus',
    color: '#e8cf9f',
    air: [1.0, 0.86, 0.6, 0.9],
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rate: [3.9e-6, -4.107e-5, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    pole: [272.76, 67.16],
    w: [160.2, -1.4813688],
    facts: {
      kind: 'Rocky planet',
      line: 'The hottest planet. Its acid rain evaporates long before it reaches the ground.',
      rows: [
        ['Radius', '6,052 km'],
        ['Gravity', '8.9 m/s²'],
        ['Temperature', '465 °C'],
        ['Solar day', '117 Earth days'],
        ['Year', '225 days'],
        ['Air pressure', '92 × Earth'],
      ],
    },
  },
  {
    id: 'earth',
    name: 'Earth',
    km: 6371,
    look: 'earth',
    tex: 'earth',
    color: '#7fb4e6',
    air: [0.32, 0.6, 1.0, 1.0],
    el: [1.00000261, 0.01671123, -1.531e-5, 100.46457166, 102.93768193, 0],
    rate: [5.62e-6, -4.392e-5, -0.01294668, 35999.37244981, 0.32327364, 0],
    pole: [0, 90],
    w: [190.147, 360.9856235],
    facts: {
      kind: 'Rocky planet',
      line: 'The only place we know of with open oceans, and the only one with anyone to look back.',
      rows: [
        ['Radius', '6,371 km'],
        ['Gravity', '9.8 m/s²'],
        ['Temperature', '15 °C average'],
        ['Day', '24 h'],
        ['Year', '365.25 days'],
        ['Moons', '1'],
      ],
    },
  },
  {
    id: 'mars',
    name: 'Mars',
    km: 3389.5,
    look: 'rock',
    tex: 'mars',
    color: '#e2905a',
    air: [0.95, 0.6, 0.4, 0.42],
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rate: [1.847e-5, 7.882e-5, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    pole: [317.68143, 52.8865],
    w: [176.63, 350.89198226],
    facts: {
      kind: 'Rocky planet',
      line: 'Its sky is butterscotch by day and blue at sunset. You can land here.',
      rows: [
        ['Radius', '3,390 km'],
        ['Gravity', '3.7 m/s²'],
        ['Temperature', '−60 °C average'],
        ['Day', '24 h 37 min'],
        ['Year', '687 days'],
        ['Moons', '2'],
      ],
    },
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    km: 69911,
    look: 'gas',
    tex: 'jupiter',
    color: '#d9b38c',
    air: [0.85, 0.75, 0.62, 0.35],
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    pole: [268.057, 64.495],
    w: [284.95, 870.536],
    facts: {
      kind: 'Gas giant',
      line: 'The Great Red Spot is a storm wider than Earth.',
      rows: [
        ['Radius', '69,911 km'],
        ['Gravity', '24.8 m/s²'],
        ['Cloud tops', '−145 °C'],
        ['Day', '9 h 56 min'],
        ['Year', '11.9 years'],
        ['Ground', 'None'],
      ],
    },
  },
  {
    id: 'saturn',
    name: 'Saturn',
    km: 58232,
    look: 'gas',
    tex: 'saturn',
    color: '#e6d3a3',
    air: [0.95, 0.85, 0.65, 0.3],
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    pole: [40.589, 83.537],
    w: [38.9, 810.7939024],
    facts: {
      kind: 'Gas giant',
      line: 'The main rings stretch about 280,000 km across, yet most are only tens of metres thick.',
      rows: [
        ['Radius', '58,232 km'],
        ['Gravity', '10.4 m/s²'],
        ['Cloud tops', '−178 °C'],
        ['Day', '10 h 33 min'],
        ['Year', '29.4 years'],
        ['Ground', 'None'],
      ],
    },
  },
  {
    id: 'uranus',
    name: 'Uranus',
    km: 25362,
    look: 'ice',
    tex: 'uranus',
    color: '#a9e0e6',
    air: [0.6, 0.9, 1.0, 0.4],
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rate: [-0.00196176, -4.397e-5, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    pole: [257.311, -15.175],
    w: [203.81, -501.1600928],
    facts: {
      kind: 'Ice giant',
      line: 'It is tipped on its side, so each pole gets about 42 years of sunlight, then 42 of dark.',
      rows: [
        ['Radius', '25,362 km'],
        ['Gravity', '8.9 m/s²'],
        ['Lowest recorded', '−224 °C'],
        ['Day', '17 h 14 min'],
        ['Year', '84 years'],
        ['Ground', 'None'],
      ],
    },
  },
  {
    id: 'neptune',
    name: 'Neptune',
    km: 24622,
    look: 'ice',
    tex: 'neptune',
    color: '#6f95ea',
    air: [0.4, 0.6, 1.0, 0.45],
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rate: [0.00026291, 5.105e-5, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    pole: [299.36, 43.46],
    w: [253.18, 536.3128492],
    facts: {
      kind: 'Ice giant',
      line: 'The fastest winds in the solar system, about 2,000 km/h.',
      rows: [
        ['Radius', '24,622 km'],
        ['Gravity', '11.2 m/s²'],
        ['Cloud tops', '−200 °C'],
        ['Day', '16 h 7 min'],
        ['Year', '165 years'],
        ['Ground', 'None'],
      ],
    },
  },
  {
    id: 'pluto',
    name: 'Pluto',
    km: 1188.3,
    look: 'rock',
    tex: 'pluto',
    color: '#cdb59a',
    air: [0.45, 0.6, 0.95, 0.16],
    el: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
    rate: [-0.00031596, 5.17e-5, 4.818e-5, 145.20780515, -0.04062942, -0.01183482],
    pole: [132.993, -6.163],
    w: [302.695, 56.3625225],
    facts: {
      kind: 'Dwarf planet',
      line: 'Its bright, heart-shaped plain is a slowly churning sea of nitrogen ice.',
      rows: [
        ['Radius', '1,188 km'],
        ['Gravity', '0.62 m/s²'],
        ['Temperature', '−230 °C'],
        ['Day', '6.4 Earth days'],
        ['Year', '248 years'],
        ['Moons', '5'],
      ],
    },
  },
];

const moon = (
  id: string,
  name: string,
  parent: string,
  km: number,
  a: number,
  days: number,
  line: string,
  rows: [string, string][],
  o: Partial<MoonDef> = {},
): MoonDef => ({
  id,
  name,
  parent,
  km,
  a,
  days,
  tex: id,
  ...o,
  facts: {
    kind: 'Moon',
    line,
    rows: [
      ['Radius', `${km < 10 ? km : Math.round(km).toLocaleString('en')} km`],
      [
        'Orbit',
        Math.abs(days) < 2
          ? `${(Math.abs(days) * 24).toFixed(1)} hours`
          : `${Math.round(Math.abs(days) * 10) / 10} days`,
      ],
      ['Distance', `${Math.round(a).toLocaleString('en')} km`],
      ...rows,
    ],
  },
});

const FAMOUS: MoonDef[] = [
  moon(
    'moon',
    'Moon',
    'earth',
    1737.4,
    384400,
    27.322,
    'Twelve people have walked here. Their footprints are still there.',
    [
      ['Gravity', '1.62 m/s²'],
      ['Temperature', '−173 to 127 °C'],
    ],
  ),
  moon(
    'phobos',
    'Phobos',
    'mars',
    11.3,
    9376,
    0.319,
    'It circles Mars three times a day, and is slowly falling towards it.',
    [],
  ),
  moon(
    'deimos',
    'Deimos',
    'mars',
    6.2,
    23463,
    1.263,
    'So small that you could jump off it and never come down.',
    [],
  ),
  moon(
    'io',
    'Io',
    'jupiter',
    1821.6,
    421800,
    1.769,
    'The most volcanic world known, with hundreds of active volcanoes.',
    [['Gravity', '1.80 m/s²']],
  ),
  moon(
    'europa',
    'Europa',
    'jupiter',
    1560.8,
    671100,
    3.551,
    'An ocean larger than all of Earth’s probably lies under its cracked ice.',
    [['Gravity', '1.31 m/s²']],
    { tint: [1.0, 0.93, 0.84] },
  ),
  moon(
    'ganymede',
    'Ganymede',
    'jupiter',
    2634.1,
    1070400,
    7.155,
    'The largest moon in the solar system. It is bigger than Mercury.',
    [['Gravity', '1.43 m/s²']],
    { tint: [0.95, 0.88, 0.8] },
  ),
  moon(
    'callisto',
    'Callisto',
    'jupiter',
    2410.3,
    1882700,
    16.689,
    'One of the most heavily cratered surfaces known.',
    [['Gravity', '1.24 m/s²']],
    { tint: [0.78, 0.7, 0.62] },
  ),
  moon(
    'enceladus',
    'Enceladus',
    'saturn',
    252.1,
    238040,
    1.37,
    'It sprays water from a hidden ocean straight into space.',
    [['Gravity', '0.11 m/s²']],
  ),
  moon(
    'rhea',
    'Rhea',
    'saturn',
    763.8,
    527108,
    4.518,
    'An icy, cratered moon, the second largest of Saturn’s.',
    [['Gravity', '0.26 m/s²']],
  ),
  moon(
    'titan',
    'Titan',
    'saturn',
    2574.7,
    1221870,
    15.945,
    'Thick orange air, and rivers and lakes of liquid methane.',
    [
      ['Gravity', '1.35 m/s²'],
      ['Temperature', '−179 °C'],
    ],
    { tex: undefined, tint: [0.93, 0.62, 0.24] },
  ),
  moon(
    'iapetus',
    'Iapetus',
    'saturn',
    734.5,
    3560820,
    79.32,
    'One half is as dark as coal, the other as bright as snow.',
    [['Gravity', '0.22 m/s²']],
  ),
  moon(
    'titania',
    'Titania',
    'uranus',
    788.4,
    435910,
    8.706,
    'The largest moon of Uranus, cut by huge canyons.',
    [],
    {},
  ),
  moon('oberon', 'Oberon', 'uranus', 761.4, 583520, 13.463, 'The outermost large moon of Uranus.', [], {}),
  moon(
    'triton',
    'Triton',
    'neptune',
    1353.4,
    354759,
    -5.877,
    'It orbits backwards, which suggests that Neptune captured it.',
    [['Gravity', '0.78 m/s²']],
    { tex: undefined, tint: [0.66, 0.58, 0.55] },
  ),
  moon(
    'charon',
    'Charon',
    'pluto',
    606,
    19591,
    6.387,
    'Half as wide as Pluto. The two always show each other the same face.',
    [['Gravity', '0.29 m/s²']],
  ),
  moon(
    'mimas',
    'Mimas',
    'saturn',
    198.2,
    186000,
    0.942,
    'One huge crater, Herschel, makes it look like a giant eye. An ocean may hide under its ice.',
    [],
  ),
  moon(
    'tethys',
    'Tethys',
    'saturn',
    531,
    295000,
    1.888,
    'Almost pure water ice, split by a canyon that runs most of the way round.',
    [],
  ),
  moon('dione', 'Dione', 'saturn', 561.4, 377700, 2.737, 'Bright ice cliffs streak one side.', []),
  moon(
    'hyperion',
    'Hyperion',
    'saturn',
    135,
    1481500,
    21.28,
    'It looks like a sponge, and tumbles so wildly that its next sunrise cannot be predicted.',
    [],
    { tex: undefined, tint: [0.72, 0.62, 0.5], small: true },
  ),
  moon(
    'phoebe',
    'Phoebe',
    'saturn',
    106.5,
    12929400,
    550.3,
    'Dark, and orbiting backwards. It was probably captured from the outer solar system.',
    [],
    { tex: undefined, tint: [0.32, 0.29, 0.27], small: true },
  ),
  moon(
    'miranda',
    'Miranda',
    'uranus',
    235.8,
    129846,
    1.413,
    'A patchwork world. Its cliff Verona Rupes may be the tallest known, up to 20 km high.',
    [],
  ),
  moon(
    'ariel',
    'Ariel',
    'uranus',
    578.9,
    190929,
    2.52,
    'The brightest moon of Uranus, crossed by wide valleys.',
    [],
  ),
  moon(
    'umbriel',
    'Umbriel',
    'uranus',
    584.7,
    265986,
    4.144,
    'The darkest large moon of Uranus, with one mysterious bright ring.',
    [],
  ),
  moon(
    'proteus',
    'Proteus',
    'neptune',
    210,
    117700,
    1.123,
    'About as large as a body can be without gravity pulling it into a ball.',
    [],
    { tex: undefined, tint: [0.4, 0.38, 0.37], small: true },
  ),
  moon(
    'nereid',
    'Nereid',
    'neptune',
    170,
    5513900,
    360.1,
    'Its stretched orbit carries it seven times farther out at one end than at the other.',
    [],
    { tex: undefined, tint: [0.62, 0.6, 0.58], small: true },
  ),
  moon(
    'amalthea',
    'Amalthea',
    'jupiter',
    83.5,
    181400,
    0.498,
    'One of the reddest objects in the solar system. It gives off more heat than it gets from the Sun.',
    [],
    { tex: undefined, tint: [0.62, 0.32, 0.22], small: true },
  ),
];

type Row = [
  name: string,
  parent: string,
  km: number,
  a: number,
  days: number,
  e: number,
  i: number,
  node: number,
  peri: number,
  M: number,
  ep: number,
  frame: string,
];
const EXTRA: Record<string, string> = {
  Himalia: 'The largest of Jupiter’s outer moons, probably a captured asteroid.',
  Pan: 'It orbits inside a gap that it cleared in Saturn’s rings, and is shaped like a ravioli.',
  Daphnis: 'Its gravity raises waves in the edges of the rings.',
  Janus: 'It swaps orbits with Epimetheus every four years.',
  Epimetheus: 'It swaps orbits with Janus every four years.',
  Prometheus: 'It helps to keep Saturn’s thin F ring in shape.',
  Pandora: 'It orbits just outside Saturn’s F ring.',
  Methone: 'So smooth that it looks like an egg.',
  Metis: 'Jupiter’s innermost moon. It circles faster than Jupiter spins.',
  Thebe: 'Dust knocked off it feeds one of Jupiter’s faint rings.',
  Puck: 'The largest inner moon of Uranus.',
  Sycorax: 'The largest of the captured, backwards moons of Uranus.',
  Hippocamp: 'Tiny. It may be a chip broken off Proteus.',
  Neso: 'One of the most distant moons known. One lap takes about 26 years.',
  Nix: 'It tumbles unpredictably.',
  Hydra: 'Pluto’s outermost known moon, and one of the brightest.',
  Kerberos: 'Two lumps stuck together.',
  Styx: 'Pluto’s smallest known moon.',
  Valetudo: 'It moves against the traffic, so it may one day hit another moon.',
  Pasiphae: 'The largest of a family of moons that orbit Jupiter backwards.',
  Larissa: 'First glimpsed in 1981, when it blocked the light of a star.',
};
/** Every named moon: the well-known ones first, then the rest from the orbit table. */
export const MOONS: MoonDef[] = (() => {
  const out = FAMOUS.map((m) => ({ ...m })),
    by = new Map(out.map((m) => [m.id, m]));
  for (const [name, parent, km, a, days, e, i, node, peri, M, ep, frame] of TABLE as unknown as Row[]) {
    const id = name.toLowerCase(),
      el = { e, i, node, peri, M, ep, frame };
    const known = by.get(id);
    if (known) {
      known.el = el;
      continue;
    }
    const back = i > 90;
    out.push(
      moon(
        id,
        name,
        parent.toLowerCase(),
        km,
        a,
        days,
        EXTRA[name] ??
          (back
            ? `A small captured moon that orbits backwards. It is only about ${Math.max(1, Math.round(km * 2))} km wide.`
            : `A small moon, about ${Math.max(1, Math.round(km * 2))} km wide.`),
        [],
        { tex: undefined, tint: back ? [0.42, 0.36, 0.32] : [0.6, 0.57, 0.53], small: true, el },
      ),
    );
  }
  return out;
})();
