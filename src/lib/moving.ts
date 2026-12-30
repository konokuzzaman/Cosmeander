/** Texts and numbers for “See how it moves”: how each planet, the Moon, the Sun and the whole solar system travel through space. */
export type Step = 'spin' | 'orbit' | 'moons' | 'wobble' | 'all' | 'inner' | 'outer' | 'galaxy';
export const STEP: Record<Step, string> = {
  spin: 'It turns',
  orbit: 'Around the Sun',
  moons: 'Its moons',
  wobble: 'The Sun wobbles',
  all: 'All together',
  inner: 'Inner planets',
  outer: 'Giant planets',
  galaxy: 'Through the galaxy',
};
/** Which parts there are for each world. */
export const STEPS: Record<string, Step[]> = {
  mercury: ['orbit', 'spin', 'galaxy'],
  venus: ['orbit', 'spin', 'galaxy'],
  earth: ['orbit', 'spin', 'moons', 'galaxy'],
  mars: ['orbit', 'spin', 'moons', 'galaxy'],
  jupiter: ['orbit', 'spin', 'moons', 'galaxy'],
  saturn: ['orbit', 'spin', 'moons', 'galaxy'],
  uranus: ['orbit', 'spin', 'moons', 'galaxy'],
  neptune: ['orbit', 'spin', 'moons', 'galaxy'],
  pluto: ['orbit', 'spin', 'moons', 'galaxy'],
  moon: ['moons', 'orbit', 'galaxy'],
  sun: ['spin', 'wobble', 'galaxy'],
  system: ['all', 'inner', 'outer', 'wobble', 'galaxy'],
};
/** The moon that sets the pace when the moons go round. */
export const LEAD: Record<string, string> = {
  earth: 'moon',
  moon: 'moon',
  mars: 'deimos',
  jupiter: 'ganymede',
  saturn: 'titan',
  uranus: 'titania',
  neptune: 'triton',
  pluto: 'charon',
};
export const ORBIT: Record<string, string> = {
  mercury: 'The fastest planet. Its path is a clear oval: at its closest it rushes, far out it slows down.',
  venus: 'The roundest path of all planets. It overtakes Earth on the inside every 19 months.',
  earth: 'One lap is one year. In early January we are closest to the Sun, 5 million km closer than in July.',
  moon: 'The Moon goes around the Sun together with Earth. Seen from far away, its path hardly wiggles at all.',
  mars: 'One lap takes almost two of our years. Every 26 months Earth overtakes it, and that is when spacecraft leave.',
  jupiter:
    'One lap takes 12 years. Its pull keeps thousands of asteroids on the same path, ahead of it and behind it.',
  saturn: 'One lap takes 29 years. On the way we see its rings from above, from the edge, and from below.',
  uranus: 'One lap takes 84 years. It rolls along its path on its side.',
  neptune: 'One lap takes 165 years. Since it was found in 1846 it has been around only once.',
  pluto:
    'One lap takes 248 years. The path is tilted, and for 20 years of each lap Pluto is closer to the Sun than Neptune.',
};
export const MOONS: Record<string, string> = {
  earth:
    'The Moon needs 27.3 days for one lap, and always shows us the same face. The distance is drawn shorter here.',
  moon: 'One lap around Earth takes 27.3 days. It turns once in the same time, so we always see the same side.',
  mars: 'Little Phobos races around three times a day. Deimos needs 30 hours.',
  jupiter:
    'Io goes around four times while Ganymede goes once, and Europa twice. They pull each other into this beat.',
  saturn: 'Titan needs 16 days. Many small moons run close to the rings and keep their edges sharp.',
  uranus: 'The moons circle around its middle, and Uranus lies on its side. So their paths stand upright.',
  neptune: 'Triton goes around the wrong way, against the turn of its planet. It was probably captured.',
  pluto: 'Pluto and Charon circle each other in 6.4 days. Both always show each other the same face.',
};
export const TALK: Record<string, string> = {
  spinsun:
    'The Sun turns too, but it is not solid. Its middle needs about 25 days, the regions near its poles about 34.',
  wobble:
    'The planets pull at the Sun, mostly Jupiter. So the Sun itself circles around the common centre of mass, the small cross. The line is its real path over 60 years. Planets around other stars are found by this wobble.',
  all: 'Everything moves the same way round, as the cloud did that the Sun and the planets were born from. The closer to the Sun, the faster.',
  inner: 'Mercury laps the Sun four times while Earth goes around once.',
  outer: 'Out here everything is slow. While Jupiter goes around once, Neptune does a fourteenth of its lap.',
  galaxy:
    'The Sun flies around the galaxy and takes all planets along, so their paths become corkscrews. One lap takes about 230 million years.',
};
/** km/s along the path right now, from the distance and the size of the path, both in astronomical units. */
export const pathSpeed = (r: number, a: number) => 29.785 * Math.sqrt(Math.max(0, 2 / r - 1 / a));
/** How far the Sun is from the common centre of mass, in radii of the Sun: masses of the four giants against the Sun. */
export const PULL: [string, number][] = [
  ['jupiter', 1 / 1047.35],
  ['saturn', 1 / 3497.9],
  ['uranus', 1 / 22903],
  ['neptune', 1 / 19412],
];
export const spell = (days: number) => {
  const d = Math.abs(days);
  return d < 2
    ? `${Math.floor(d * 24)} h ${Math.round(((d * 24) % 1) * 60)} min`
    : d < 700
      ? `${d < 40 ? d.toFixed(1) : Math.round(d)} days`
      : `${(d / 365.25).toFixed(d < 20000 ? 1 : 0)} years`;
};
