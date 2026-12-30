/** Where everything comes from, and how sure it is: measured, worked out, a best guess, or drawn by us. */
export type Mark = 'fact' | 'worked' | 'guess' | 'drawn';
export type Row = [Mark, string, ...[string, string][]];
export const MARKS: Record<Mark, [string, string]> = {
  fact: ['Fact', 'Measured or seen'],
  worked: ['Worked out', 'Calculated from things we measured'],
  guess: ['Assumption', 'A best guess, or still debated'],
  drawn: ['Drawn', 'Made for this site'],
};
type Link = [string, string];
const look = (n: string): Link => [
    'Wikipedia',
    `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(n)}`,
  ],
  simbad = (n: string): Link => [
    'SIMBAD star catalogue',
    `https://simbad.cds.unistra.fr/simbad/sim-basic?Ident=${encodeURIComponent(n)}&submit=SIMBAD+search`,
  ],
  papers = (n: string): Link => [
    'Papers on it',
    `https://ui.adsabs.harvard.edu/search/q=${encodeURIComponent(`title:"${n}"`)}`,
  ];
export const L = {
  facts: ['NASA fact sheets', 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/'],
  orbits: ['JPL planet positions', 'https://ssd.jpl.nasa.gov/planets/approx_pos.html'],
  horizons: ['JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'],
  moons: ['JPL moons', 'https://ssd.jpl.nasa.gov/sats/phys_par/'],
  small: ['JPL small bodies', 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html'],
  celestrak: ['CelesTrak', 'https://celestrak.org/'],
  models: ['NASA 3D Resources', 'https://github.com/nasa/NASA-3D-Resources'],
  sss: ['Solar System Scope', 'https://www.solarsystemscope.com/textures/'],
  treks: ['NASA Treks', 'https://trek.nasa.gov/'],
  exo: ['NASA Exoplanet Archive', 'https://exoplanetarchive.ipac.caltech.edu/'],
  oec: ['Open Exoplanet Catalogue', 'https://github.com/OpenExoplanetCatalogue/oec_tables'],
  hyg: ['HYG star list', 'https://github.com/astronexus/HYG-Database'],
  haven: ['Poly Haven', 'https://polyhaven.com/'],
  amb: ['ambientCG', 'https://ambientcg.com/'],
  gibs: [
    'NASA GIBS',
    'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api',
  ],
  usgs: ['USGS', 'https://earthquake.usgs.gov/'],
  eonet: ['NASA EONET', 'https://eonet.gsfc.nasa.gov/'],
  terrain: ['Terrain Tiles', 'https://registry.opendata.aws/terrain-tiles/'],
  osm: ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  eox: ['EOxCloudless 2024 (Copernicus Sentinel-2)', 'https://cloudless.eox.at'],
  natmap: ['USGS National Map', 'https://www.usgs.gov/programs/national-geospatial-program/national-map'],
  swiss: ['swisstopo', 'https://www.swisstopo.admin.ch'],
  dutch: ['Beeldmateriaal.nl, PDOK', 'https://www.beeldmateriaal.nl'],
  ign: ['IGN France', 'https://www.ign.fr'],
  pnoa: ['PNOA, scne.es', 'https://www.scne.es'],
  gsi: ['GSI Japan', 'https://maps.gsi.go.jp/development/ichiran.html'],
  eso: ['Event Horizon Telescope', 'https://eventhorizontelescope.org/'],
  ligo: ['LIGO', 'https://www.ligo.caltech.edu/'],
  planck: ['Planck 2018', 'https://arxiv.org/abs/1807.06209'],
  merdith: ['Merdith et al. 2021', 'https://doi.org/10.1016/j.earscirev.2020.103477'],
  eclipse: ['NASA eclipses', 'https://eclipse.gsfc.nasa.gov/'],
  wmo: ['World Meteorological Organization', 'https://wmo.int/'],
  cloud: ['Cloud atlas of the WMO', 'https://cloudatlas.wmo.int/'],
} satisfies Record<string, [string, string]>;

/** Planets, moons, small bodies, satellites and spacecraft. */
export function ofBody(b: {
  id: string;
  name: string;
  planet?: unknown;
  moon?: { small?: boolean };
  sat?: unknown;
  small?: unknown;
  craft?: unknown;
  parent?: { name: string };
}): Row[] {
  if (b.id === 'sun')
    return [
      ['fact', 'Size, weight, heat and turning time are measured.', L.facts],
      [
        'worked',
        'What goes on inside comes from sound waves that make its surface tremble.',
        look('Helioseismology'),
      ],
      [
        'drawn',
        'The moving grains, flames and spots are drawn after films from space telescopes. They are not today’s spots.',
        ['Today’s Sun', 'https://sdo.gsfc.nasa.gov/'],
      ],
    ];
  if (b.sat)
    return [
      ['fact', 'Its orbit comes from radar and tracking, stored in June 2026.', L.celestrak],
      [
        'worked',
        'Where it is along that orbit is carried forward from then, so it can be off by a lot by now. Height and tilt still hold.',
      ],
      ['drawn', 'It is drawn far larger than it is, or you would never see it.'],
    ];
  if (b.craft)
    return [
      ['fact', 'Its path or place follows the mission’s own records.', L.horizons],
      ['drawn', 'The model is simplified and drawn far too large.', L.models],
    ];
  if (b.small)
    return [
      ['fact', 'Its orbit and size come from telescopes and, for a few, from visits.', L.small],
      ['worked', 'Its place today is calculated without the pull of the planets, so it is a little off.'],
      [
        ['ceres', 'vesta', 'pluto'].includes(b.id) ? 'fact' : 'guess',
        ['ceres', 'vesta', 'pluto'].includes(b.id)
          ? 'The map was made from pictures of a spacecraft that went there.'
          : 'Unless a spacecraft went there, nobody knows its true face. Shape and colour then follow its type.',
        look(b.name),
      ],
    ];
  if (b.moon)
    return b.moon.small
      ? [
          ['fact', 'Its orbit is measured.', L.moons],
          ['worked', 'Its size is worked out from how bright it is.'],
          ['guess', 'Its shape and face are a likeness. Most moons this small are only dots in a telescope.'],
          ['guess', 'Where it stands on its orbit today is not exact.'],
        ]
      : [
          ['fact', 'Size, weight and orbit are measured.', L.moons],
          [
            'fact',
            'The map was put together from pictures of spacecraft. Parts that were never seen in sunlight are smoothed.',
            L.models,
          ],
          ['worked', 'Its place today is calculated and can be a little ahead or behind.'],
        ];
  const seen: Record<string, Row> = {
    mercury: ['fact', 'The map was made by the spacecraft MESSENGER.', L.treks],
    venus: ['fact', 'The clouds hide the ground. What lies below was mapped with radar by Magellan.', L.sss],
    earth: [
      'fact',
      'Land and sea are satellite pictures. The clouds are real ones, but not today’s.',
      L.gibs,
    ],
    mars: ['fact', 'The map was made from pictures of the Viking orbiters.', L.models],
    jupiter: [
      'fact',
      'The bands come from pictures of Cassini and Hubble. They have moved since then.',
      L.sss,
    ],
    saturn: ['fact', 'Rings and bands come from pictures of Cassini.', L.sss],
    uranus: ['fact', 'Only one spacecraft went there: Voyager 2 in 1986.', L.sss],
    neptune: [
      'fact',
      'Only one spacecraft went there: Voyager 2 in 1989. The dark spot it saw is gone.',
      L.sss,
    ],
  };
  return [
    ['fact', 'Size, weight, day, year and heat are measured.', L.facts],
    [
      'worked',
      'Its place today is calculated from its orbit. It is good to a small part of a degree.',
      L.orbits,
    ],
    ...(seen[b.id] ? [seen[b.id]] : []),
    ['drawn', 'Light, haze and glow at the edge are drawn to look like photos.'],
  ];
}
const IDEAS = new Set(['wormhole', 'white', 'tiny']),
  HOLES = new Set(['m87', 'sgra']);
/** Nebulae, stars, galaxies. */
export function ofDeep(d: { id: string; name: string; kind: string; ly: number; truth: string }): Row[] {
  if (IDEAS.has(d.id))
    return [
      [
        'guess',
        'Nobody has ever seen one. The equations of Einstein allow it, and that is all we have.',
        look(d.name),
      ],
      ['worked', 'The bending of light follows those equations, in a simple form.'],
      ['drawn', d.truth],
    ];
  if (d.id === 'web')
    return [
      [
        'worked',
        'The pattern comes from maps of millions of galaxies and from computer models of dark matter.',
        ['Sloan survey', 'https://www.sdss.org/'],
      ],
      ['guess', 'What dark matter is made of is not known.'],
      ['drawn', d.truth],
    ];
  if (d.id === 'eclipse' || d.id === 'aurora')
    return [
      ['fact', 'Millions of people have seen it.', look(d.name)],
      ['drawn', d.truth],
    ];
  const n = d.name.replace(/’/g, "'"),
    far = d.ly > 1e6,
    maybe = ['superring', 'tabby', 'rogue'].includes(d.id);
  return [
    [
      'fact',
      far
        ? 'It is real, and telescopes on the ground and in space have photographed it.'
        : 'It is real. Its place in the sky, its brightness and its light have been measured.',
      simbad(n),
      look(n),
    ],
    [
      d.ly ? 'worked' : 'fact',
      far
        ? 'Its distance comes from how bright certain stars in it look, or from how far its light is stretched. It can be off by a tenth.'
        : d.ly > 3000
          ? 'Its distance is an estimate, often good to ten or twenty percent.'
          : 'Its distance is known well.',
      papers(n),
    ],
    ...(maybe ? [['guess', 'What it really is remains open. This is one of the explanations.'] as Row] : []),
    ['drawn', `We see it from one side only, so its depth is modelled. ${d.truth}`],
  ];
}
export function ofHole(d: { id: string; name: string; truth: string }): Row[] {
  if (IDEAS.has(d.id))
    return [
      ['guess', 'Only an idea. Nobody has found one.', look(d.name)],
      ['worked', 'The light paths follow Einstein’s equations.'],
      ['drawn', d.truth],
    ];
  const first: Row = HOLES.has(d.id)
    ? ['fact', 'Its shadow has been photographed with telescopes all over the Earth, linked together.', L.eso]
    : d.id === 'gw150914'
      ? ['fact', 'Heard on 14 September 2015 as a tremble of space itself.', L.ligo]
      : d.id === 'lone'
        ? [
            'fact',
            'Such holes are found when one passes in front of a star and bends its light.',
            look('OGLE-2011-BLG-0462'),
          ]
        : [
            'fact',
            'It is known from what it does to the stars and the gas around it. The hole itself has not been photographed.',
            simbad(d.name.replace(/’/g, "'")),
            look(d.name),
          ];
  return [
    first,
    [
      'worked',
      'Its weight is worked out from how fast things move around it. For far ones it can be wrong by half.',
      papers(d.name),
    ],
    ['worked', 'The bent light in this picture is calculated ray by ray with Einstein’s equations.'],
    ...(d.id === 'reddot'
      ? [['guess', 'What little red dots are is one of the open questions of these years.'] as Row]
      : []),
    ['drawn', d.truth],
  ];
}
/** Stars with planets. */
export function ofSystem(
  name: string,
  planet?: { name: string; how: string; m?: string; maybe?: boolean },
  star = false,
): Row[] {
  const out: Row[] = [
    [
      'fact',
      star
        ? 'Colour, brightness and distance of the star are measured.'
        : planet
          ? `Found by this method: ${planet.how.toLowerCase()}. Its year and ${planet.m ? 'its size or weight' : 'its size'} are measured.`
          : 'The stars, their distances and the years of their planets are measured.',
      [
        'NASA Exoplanet Archive',
        `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent((planet?.name ?? name).replace(/’/g, "'"))}`,
      ],
    ],
  ];
  if (planet?.maybe) out.push(['guess', 'This planet has not been confirmed. It may turn out not to exist.']);
  if (planet)
    out.push(
      ['worked', 'Its heat is worked out from the light it gets, as if it had no air.'],
      ['guess', 'If only its size or only its weight is known, the other one is estimated.'],
      [
        'drawn',
        'Nobody has seen its face. Colours, clouds, seas and ground are imagined to fit its heat and weight.',
      ],
    );
  else
    out.push(
      [
        'worked',
        star
          ? 'Size and weight come from its light and colour, compared with stars we know well.'
          : 'Where each planet stands today is a guess, but their speeds are right.',
      ],
      ['drawn', 'Distances are squeezed and planets enlarged, or they would be too small to see.'],
    );
  return out;
}
/** A place to walk. */
export function ofWorld(
  w: { id: string; body: string; site: string; wild?: unknown; build?: string; drive?: unknown },
  alien: boolean,
): Row[] {
  if (alien)
    return [
      [
        'fact',
        'The planet is real. Its year, its size or its weight, and the light it gets are measured.',
        L.exo,
      ],
      ['worked', 'The size and colour of its sun in the sky follow from that.'],
      ['guess', 'If it has air, and which, is mostly unknown.'],
      ['drawn', 'All of the ground is imagined.'],
    ];
  if (w.body === 'earth')
    return [
      [
        'fact',
        `${w.site} is a real place, and Sun, Moon and stars stand where they stand there at that hour and date.`,
        look(w.site),
      ],
      ['fact', 'The weather to choose from is what really happens there.', L.wmo],
      [
        'fact',
        'Ground, bark, leaves and stones are scans of real ones, but from other places.',
        L.haven,
        L.amb,
      ],
      ['worked', 'Waves, haze, clouds and shadows are calculated.'],
      [
        'drawn',
        w.build
          ? 'Buildings and boats are built by hand after photos and published sizes. The land around them is a likeness, not a survey.'
          : 'The land is a likeness, not a survey.',
      ],
    ];
  const dem = ['apollo15', 'opportunity', 'victoria'].includes(w.id),
    been: Record<string, Row> = {
      moon: ['fact', 'People and machines have walked and driven here, and brought back stones.', L.treks],
      mars: ['fact', 'Rovers and orbiters have photographed this world from close up.', L.treks],
      venus: [
        'fact',
        'Four Soviet probes sent pictures from the ground, the last in 1982.',
        look('Venera 13'),
      ],
      titan: [
        'fact',
        'One probe, Huygens, landed here in 2005 and sent pictures.',
        look('Huygens (spacecraft)'),
      ],
    };
  return [
    been[w.body] ?? ['fact', 'Spacecraft have photographed this place from far above.', L.treks],
    [
      'fact',
      'Gravity, heat and the length of the day are measured, and the Sun has its true size in the sky.',
      L.facts,
    ],
    dem
      ? ['fact', 'The shape of the land was measured by NASA from orbit.', L.models]
      : [
          'drawn',
          'The land has the real kinds of features of this place, arranged for walking. It is not a survey map.',
        ],
    ...(been[w.body]
      ? []
      : [
          [
            'guess',
            'Nothing has ever stood on this ground. How it looks from close up is a best guess.',
          ] as Row,
        ]),
    ['guess', 'Weather and dust follow what was seen, or what models say. You choose when it happens.'],
  ];
}
export function ofStory(s: { name: string; sure: string; when?: string }): Row[] {
  return [
    [
      s.when === 'future' ? 'worked' : 'fact',
      s.when === 'future'
        ? 'It has not happened yet. It follows from what we know today.'
        : 'Told after current science. Each step says for itself how sure it is.',
      look(s.name),
    ],
    ['guess', s.sure],
    ['drawn', 'The pictures are drawn, not filmed, and time is squeezed.'],
  ];
}
const KNOWN_ROW: Record<string, Row> = {
  seen: ['fact', 'This moment is well measured.'],
  likely: ['worked', 'This moment is likely. Several finds point to it.'],
  maybe: ['guess', 'This moment is possible, but not settled.'],
  idea: ['guess', 'This moment is only an idea.'],
  sure: ['worked', 'This will happen, as far as we know.'],
};
export const ofMoment = (m: { name: string; known: string }): Row[] => [
  KNOWN_ROW[m.known] ?? KNOWN_ROW.likely,
  [
    'fact',
    'Ages come from the decay of atoms in old rocks, and from the oldest light in the sky.',
    L.planck,
    look('Radiometric dating'),
  ],
  ['worked', 'Continents follow a published model.', L.merdith],
  ['guess', 'Skin, colours and voices of extinct animals are guesses.', look(m.name)],
  ['drawn', 'The valleys are invented. Ground and plants are scans of living relatives.', L.haven],
];

/** Pages without a card of their own. */
const PAGES: Record<string, Row[]> = {
  cosmos: [
    [
      'fact',
      'Kinds and numbers of galaxies follow large surveys of the sky.',
      ['Sloan survey', 'https://www.sdss.org/'],
    ],
    ['worked', 'The age and the width of the universe come from its oldest light.', L.planck],
    [
      'worked',
      'The shape of the Milky Way is pieced together from the inside. Nobody has seen it from outside.',
      ['Gaia', 'https://www.cosmos.esa.int/web/gaia'],
    ],
    ['drawn', 'Each galaxy here is drawn, and everything moves far faster than in life.'],
  ],
  orbit: [
    [
      'fact',
      'The Sun needs about 230 million years for one turn, at about 230 km a second.',
      ['Gaia', 'https://www.cosmos.esa.int/web/gaia'],
    ],
    ['worked', 'The mass inside our orbit follows from that speed. Most of it is dark matter.'],
    ['drawn', 'Motion is sped up, and paths are drawn as lines.'],
  ],
  solar: [
    ['fact', 'Orbits, sizes and tilts are measured.', L.facts, L.orbits],
    ['worked', 'Where the planets stand is calculated for the chosen time.', L.horizons],
    ['drawn', 'Planets are enlarged and distances squeezed until you choose “True sizes and distances”.'],
  ],
  descent: [
    [
      'fact',
      'Heights, pressures, heat and the storeys of the air were measured by balloons, rockets and probes.',
      L.facts,
    ],
    [
      'fact',
      'On Earth, the Moon, Mars and Mercury the picture of the ground is from satellites, when you are online.',
      L.eox,
      L.natmap,
      L.ign,
      L.pnoa,
      L.swiss,
      L.dutch,
      L.gsi,
      L.treks,
    ],
    ['fact', 'The mountains have their measured height.', L.terrain],
    ['worked', 'The clouds are calculated in three dimensions. They are not today’s weather.'],
    ['drawn', 'The rocket is invented, and it flies slower than a real one.'],
  ],
  sunfly: [
    [
      'fact',
      'Grains, spots, loops and heat are known from telescopes such as SDO and Solar Orbiter.',
      ['SDO', 'https://sdo.gsfc.nasa.gov/'],
    ],
    ['guess', 'Why the outer gas is hotter than the surface is still debated.'],
    ['drawn', 'The surface is drawn. No machine could be this close.'],
  ],
  lab: [
    ['fact', 'That far galaxies move away was found in the 1920s.', look("Hubble's law")],
    ['worked', 'All numbers are calculated with the values of Planck 2018.', L.planck],
  ],
  sizes: [
    ['fact', 'The sizes of planets and near stars are measured.', L.facts],
    ['worked', 'The sizes of giant stars and far galaxies are estimates, some of them rough.', L.hyg],
    ['drawn', 'Things stand side by side only here.'],
  ],
  eva: [
    ['fact', 'The station is NASA’s own model at its true height and speed.', L.models],
    ['drawn', 'The rooms are built after photos and plans, and are simpler than the real ones.'],
  ],
  inside: [
    [
      'fact',
      'On Earth, quakes show the layers. The Moon, Mars and the Sun were measured with waves too.',
      look('Seismology'),
    ],
    [
      'guess',
      'For the other worlds, the inside is worked out from weight, spin and magnetism. Some of it may be wrong.',
    ],
    ['drawn', 'Colours only help to tell the layers apart.'],
  ],
  voyage: [
    ['fact', 'Distance and place of the star are measured.', L.hyg],
    [
      'worked',
      'Both clocks and the bent, coloured sky follow Einstein’s rules.',
      look('Relativistic aberration'),
    ],
    ['drawn', 'The engine is invented. Nothing we can build goes this fast.'],
  ],
  game: [
    ['fact', 'The places are real.', look('Asteroid belt')],
    ['drawn', 'This is a game. Nowhere in space do rocks fly this close together, and there is no sound.'],
  ],
  watch: [
    [
      'fact',
      'The pictures and events come straight from public services, minutes to a day old.',
      L.gibs,
      L.usgs,
      L.eonet,
    ],
    ['worked', 'Colours in rain, sea and storm views stand for measured values.'],
    [
      'worked',
      'Fine ground lines come from sharper pictures that may be a few years old.',
      L.eox,
      L.natmap,
      L.ign,
      L.pnoa,
      L.swiss,
      L.dutch,
      L.gsi,
    ],
  ],
  map3d: [
    [
      'worked',
      'Outside a few countries the closest photos are made finer by a small neural network. Edges are crisp, but tiny details can be wrong.',
      ['Real-ESRGAN', 'https://github.com/xinntao/Real-ESRGAN'],
    ],
    [
      'fact',
      'Satellite pictures and heights are real, and up to a few years old.',
      L.eox,
      L.natmap,
      L.ign,
      L.pnoa,
      L.swiss,
      L.dutch,
      L.gsi,
      L.terrain,
    ],
    ['fact', 'Houses come from the open street map.', L.osm],
    ['guess', 'Where nobody entered a height, it is guessed from the size of the house.'],
    [
      'drawn',
      'Windows, wall colours and trees are invented to fit. Mountains can be stretched under Layers.',
    ],
  ],
  skyview: [
    ['fact', 'Places, brightness and colours of the stars are measured.', L.hyg],
    [
      'worked',
      'Sun, Moon and planets are calculated for your place and time, good to a small part of a degree.',
      L.orbits,
    ],
    [
      'worked',
      'What a telescope shows depends on the width of its mirror and on the air. This is calculated.',
    ],
    [
      'drawn',
      'Pictures in the telescope are drawn, at the right place, size, tilt and brightness. The hills on the horizon are invented.',
    ],
  ],
  odyssey: [
    ['fact', 'The paths are the real ones, from the navigation of the missions.', L.horizons],
    ['worked', 'A flight you plan yourself is calculated with the pull of the Sun only.'],
  ],
  atlas: [
    ['fact', '3,755 stars with known planets, at their measured places.', L.oec, L.exo],
    ['worked', 'The warmth and kind of a planet is estimated from its size and its star.'],
    ['guess', 'Many more are not found yet. We see best those that are close or large.'],
  ],
  dock: [
    ['fact', 'Orbit, size and docking speed are the real ones.', L.models],
    ['worked', 'The motion follows the laws of orbits.'],
    ['drawn', 'The ship is invented.'],
  ],
  nova: [
    ['fact', 'Supernovae have been seen many times, and one nearly up close in 1987.', look('SN 1987A')],
    ['worked', 'Light and wind follow models.'],
    ['guess', 'Nobody has stood under one. The planet is imagined.'],
  ],
  plunge: [
    ['fact', 'Down to 132 km the numbers are from the Galileo probe of 1995.', look('Galileo probe')],
    ['guess', 'Below that, only models exist.'],
    ['drawn', 'The clouds are drawn after pictures of Juno.'],
  ],
  ocean: [
    [
      'fact',
      'The places, depths, temperatures and animals are real, and so is the way light fades: red goes first, blue last.',
      look('Underwater photography'),
    ],
    [
      'fact',
      'What is told about each animal comes from research.',
      ['FishBase', 'https://www.fishbase.org/'],
      ['NOAA Fisheries', 'https://www.fisheries.noaa.gov/'],
    ],
    ['worked', 'Rays, dancing light, the round window above you and the sounds are calculated.'],
    [
      'drawn',
      'The animals are models made for this site. Reef, kelp and seabed are a likeness, not a survey, and more animals meet here than on a usual dive. The whale song is made here after real ones.',
    ],
  ],
  cave: [
    [
      'fact',
      'The caves are real, and so is what is told about them.',
      ['Show caves of the world', 'https://www.showcaves.com/'],
      look('Speleothem'),
    ],
    ['worked', 'Light that falls in, shines through water and ice, or glows is calculated.'],
    [
      'drawn',
      'The shape of the rock is a likeness and much smaller than some of the real halls. It is not a survey.',
    ],
  ],
  street: [
    [
      'fact',
      'The outlines and many heights of the houses, the streets, parks and water come from OpenStreetMap, which volunteers all over the world draw together.',
      ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
      ['OpenFreeMap', 'https://openfreemap.org'],
    ],
    ['guess', 'Where nobody has entered a height, it is guessed from the size of the house.'],
    [
      'drawn',
      'Windows, colours, shops, trees along the streets, lamps and cars are invented, and the ground is flat. Famous buildings have only their outline and height.',
    ],
  ],
  gaia: [
    [
      'fact',
      'The stars come from the AT-HYG list by David Nash. Nearly all of their distances were measured by the Gaia spacecraft of the European Space Agency.',
      ['AT-HYG database', 'https://github.com/astronexus/ATHYG-Database'],
      ['Gaia', 'https://www.cosmos.esa.int/web/gaia'],
    ],
    ['worked', 'Width and heat of a star are calculated from its colour and brightness, so they are rough.'],
    [
      'drawn',
      'The galaxy beyond about 10,000 light years is drawn after the shape that astronomers worked out. The nebulae stand at their true places, but look simpler than they are.',
    ],
    ['guess', 'No ship can fly this fast. Nothing moves faster than light.'],
  ],
  trip: [
    [
      'fact',
      'Sizes, distances, speeds and the order of what happens are those of real flights to the Moon. The map pictures of Earth and Moon come from NASA.',
      ['How Apollo flew to the Moon', 'https://www.nasa.gov/history/afj/'],
    ],
    [
      'fact',
      'The ground at Hadley has the shape that a NASA spacecraft measured, and the Genesis Rock was found at Spur Crater.',
      ['Apollo 15 journal', 'https://www.nasa.gov/history/alsj/a15/a15j.html'],
    ],
    [
      'drawn',
      'Three days pass in a minute or two. The rocket is invented, small craters seen from orbit are added, and the cabin on parachutes is built after real ones.',
    ],
  ],
  shrink: [
    [
      'fact',
      'Names, numbers and sizes of cells, DNA, atoms and quarks are measured. They can be looked up in the BioNumbers collection and in the lists of the Particle Data Group.',
      ['BioNumbers', 'https://bionumbers.hms.harvard.edu'],
      ['Particle Data Group', 'https://pdg.lbl.gov'],
    ],
    ['worked', 'The cloud of the electrons follows the equations of quantum physics.'],
    [
      'drawn',
      'Colours below the size of light waves are invented, and cells are shown emptier than they are, so that you can see something.',
    ],
    ['guess', 'Nobody has seen the inside of a proton. That picture shows what the theory says.'],
  ],
  storm: [
    [
      'fact',
      'The order of what happens, the winds, sizes and warnings follow what weather services and storm researchers have measured.',
      ['NOAA storms lab', 'https://www.nssl.noaa.gov/education/svrwx101/'],
      L.wmo,
    ],
    ['worked', 'Clouds, funnel, rain and dust are calculated as they move.'],
    [
      'drawn',
      'A whole storm is squeezed into three minutes, and the farm and the beach are invented. In real life, take shelter and never go near.',
    ],
  ],
  fly: [
    [
      'fact',
      'The kinds of clouds, their heights and how they form are taken from the cloud atlas of the weather services.',
      L.cloud,
    ],
    [
      'fact',
      'A rainbow always stands 42 degrees from the point opposite the Sun, and rings of colour around your shadow on a cloud are real too.',
      look('Glory (optical phenomenon)'),
    ],
    ['worked', 'Light and shadow inside the clouds are calculated in three dimensions.'],
    ['drawn', 'The land, the plane and today’s weather are invented.'],
  ],
  sea: [
    [
      'worked',
      'That there is a salty sea follows from the magnetism and the cracks of Europa.',
      ['Europa Clipper', 'https://europa.nasa.gov/'],
    ],
    ['guess', 'How thick the ice is and what the floor looks like is not known.'],
    ['drawn', 'All life here is imagined. None has been found.'],
  ],
  build: [
    [
      'fact',
      'Thrust, weight and use of fuel of the engines are published numbers.',
      look('Comparison of orbital rocket engines'),
    ],
    ['worked', 'The flight is calculated with real air and gravity. Wind and failures are left out.'],
  ],
  real: [
    ['fact', 'Ground, stones, plants and sky are scans and photos of real ones.', L.haven, L.amb],
    ['drawn', 'How they are put together is invented, unless the place says it was measured.'],
  ],
  land: [
    ['fact', 'Dates, order, heights and speeds follow the records of the mission.', L.horizons],
    ['worked', 'What lies between two records is filled in.'],
    ['drawn', 'Nobody was there to film. The camera is invented.'],
  ],
  engine: [
    ['fact', 'Pushes, pressures and how the pumps are driven are real.', look('Staged combustion cycle')],
    ['drawn', 'The parts are simplified and moved apart.'],
  ],
};
export const ofPage = (id: string): Row[] => PAGES[id] ?? PAGES.solar;
export const addPage = (id: string, rows: Row[]) => {
  PAGES[id] = rows;
};

const el = (tag: string, cls = '', text = '') => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};
/** The rows as a list, with links that open beside the site. */
export function list(rows: Row[]): HTMLElement {
  const box = el('ul', 'srcs');
  for (const [m, text, ...links] of rows) {
    const li = el('li'),
      b = el('b', '', MARKS[m][0]),
      p = el('p', '', `${text.trim()} `);
    b.dataset.m = m;
    b.title = MARKS[m][1];
    links.forEach(([t, url], i) => {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = t;
      p.append(...(i ? [', ', a] : [a]));
    });
    li.append(b, p);
    box.append(li);
  }
  return box;
}
/** Adds or renews the folded part of a card that says where it comes from. */
export function origin(card: string, rows: Row[]) {
  const box = document.querySelector<HTMLElement>(card);
  if (!box) return;
  let d = box.querySelector<HTMLDetailsElement>(':scope > .origin');
  if (!d) {
    d = document.createElement('details');
    d.className = 'origin';
    box.append(d);
    const q = d;
    d.addEventListener('toggle', () => {
      if (q.open)
        requestAnimationFrame(() =>
          (q.querySelector('.srcs li') ?? q).scrollIntoView({ block: 'center', behavior: 'smooth' }),
        );
    });
  }
  const s = el('summary', '', 'Reference and facts'),
    dots = el('span', 'dots');
  for (const m of new Set(rows.map((r) => r[0]))) {
    const i = el('i');
    i.dataset.m = m;
    dots.append(i);
  }
  s.append(dots);
  d.replaceChildren(s, list(rows));
}
