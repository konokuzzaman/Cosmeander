import type { RGB, Weather, World } from './worlds';

const V = (a: number, b: number, c: number): RGB => [a, b, c];
const swing = (mid: number, amp: number) => (h: number) => mid + amp * Math.cos(((h - 13.5) / 24) * 2 * Math.PI);
const airless = (day: number, night: number) => (h: number) => (h > 6 && h < 18 ? night + (day - night) * Math.pow(Math.max(0, Math.sin(((h - 6) / 12) * Math.PI)), 0.55) : night);
const still = (note: string, name = 'No weather'): Weather[] => [{ id: 'none', name, note }];
const GREY = { dust: V(0.31, 0.298, 0.282), soil: V(0.225, 0.216, 0.205), dark: V(0.12, 0.116, 0.112), strataA: V(0.2, 0.192, 0.184), strataB: V(0.32, 0.305, 0.29), duneA: V(0.21, 0.2, 0.192), duneB: V(0.29, 0.278, 0.265), rock: V(0.31, 0.298, 0.284) };
const MOON = { body: 'moon', gravity: 1.62, solarDay: 29.530589, air: null, sun: { radius: 0.0052, power: 5.2, color: V(1, 0.98, 0.95) }, fill: 0.05, giant: { body: 'earth' as const, name: 'Earth', deg: 1.9 }, tempOf: 'Ground', pal: GREY };
const far = (au: number) => ({ radius: 0.00465 / au, power: au < 6 ? 3.6 : au < 12 ? 3.2 : 2.9, color: V(1, 0.98, 0.95) });

/** Landing places added after the first ones. */
export const more = (MARS: Pick<World, 'body' | 'gravity' | 'solarDay' | 'air' | 'sun' | 'fill' | 'pal' | 'tempOf'>, CLEAR: Weather, STORM: Weather, ICE: Weather): World[] => [
  // --- Mars
  {
    ...MARS, id: 'noctis', site: 'Noctis Labyrinthus', caption: 'Noctis Labyrinthus, the Labyrinth of Night, a maze of canyons on Mars', lat: -7, lon: 258, kind: 'noctis', hour: 8.4, yaw: 0.35, pitch: -0.16, start: [0, -152], rocks: 1, mistY: -300,
    weather: [
      { id: 'fog', name: 'Morning fog', note: 'At sunrise, frost on the canyon floors turns to vapour and freezes into a thin fog of ice. Orbiters have watched it fill the maze.', mist: 1.5, high: 0.25, wind: 1 },
      CLEAR, ICE, STORM,
    ],
    temp: swing(-68, 34),
    places: [
      { id: 'rim', name: 'Edge of the maze', x: 0, z: -205, note: 'The ground here cracked as the great Tharsis bulge rose, then sank along the cracks. The real canyons are up to 5 km deep.' },
      { id: 'floor', name: 'Canyon floor', x: 60, z: -640, note: 'Slopes of loose rock have slid down from both walls and covered most of the floor.' },
      { id: 'mesa', name: 'Lonely mesa', x: -760, z: -1080, note: 'A piece of the old plain, left standing with canyons on every side.' },
    ],
  },
  {
    ...MARS, id: 'victoria', site: 'Victoria Crater', caption: 'Victoria Crater in Meridiani Planum, explored by the rover Opportunity from 2006 to 2008', lat: -2.05, lon: 354.5, kind: 'victoria', hour: 15.6, yaw: 0.25, pitch: -0.12, start: [0, -178], rocks: 0.5,
    weather: [CLEAR, ICE, STORM], temp: swing(-52, 32),
    places: [
      { id: 'cape', name: 'Cape Verde', x: 40, z: -262, note: 'Cliffs stick out like capes between sandy bays. Their layers are sandstone from old dunes, once soaked by water.' },
      { id: 'duck', name: 'Dunes in the crater', x: 0, z: -650, note: 'The crater is about 750 m wide and 70 m deep. Wind keeps the dunes at its centre moving.' },
      { id: 'berries', name: 'Blueberries', x: -60, z: 60, note: 'The ground is full of small round grains of hematite, nicknamed blueberries. They grew in wet rock, so they show there was water.' },
    ],
  },
  {
    ...MARS, id: 'opportunity', site: 'Around Victoria Crater', caption: 'Drive around Victoria Crater, in the shape that NASA measured from orbit', lat: -2.05, lon: 354.5, kind: 'opportunity', hour: 15.2, yaw: -2.2, pitch: -0.06, start: [-262, -236], rocks: 0.45, drive: 'mars',
    weather: [CLEAR, ICE, STORM], temp: swing(-52, 32),
    places: [
      { id: 'duck', name: 'Duck Bay', x: -238, z: -214, note: 'Opportunity reached the rim here on 26 September 2006, after 21 months of driving, and later drove down this gentle slope into the crater.' },
      { id: 'verde', name: 'Cape Verde', x: -226, z: -283, note: 'A cliff of old dune sandstone, clockwise from Duck Bay. The rover took one of its best panoramas from the top.' },
      { id: 'frio', name: 'Cabo Frio', x: -330, z: -112, note: 'The next cape the other way round, about 150 metres from where the rover first looked in.' },
      { id: 'sand', name: 'Dunes in the middle', x: 0, z: 0, note: 'The crater is about 750 metres wide and 70 metres deep. Wind still moves this sand.' },
      { id: 'east', name: 'The far rim', x: 392, z: 60, note: 'The real rover drove about a quarter of the way around and never came here.' },
    ],
  },
  // --- The Moon
  {
    ...MOON, id: 'apollo15', site: 'The road of Apollo 15', caption: 'Drive where Apollo 15 drove, in the shape that NASA measured: every distance is real', lat: 26.13, lon: 3.63, kind: 'apollo15', hour: 8.4, yaw: 0.4, pitch: -0.05, start: [18, -2286], rocks: 0.7, drive: 'moon',
    prop: { file: 'apollo_lm', name: 'Falcon', x: 0, z: -2300, yaw: 0.6, r: 4.2, size: 9 },
    weather: still('Scott and Irwin drove 27.8 km here in three days, in July and August 1971.', 'No air, no weather'), temp: airless(100, -170),
    places: [
      { id: 'prop', name: 'Lunar module Falcon', x: 9, z: -2290, note: 'Falcon landed on 30 July 1971 at 26.132° north, 3.633° east.' },
      { id: 'alsep', name: 'The experiments', x: -92, z: -2351, note: 'Here stood the science station, with a mirror for laser light. Observatories on Earth still use it to measure the distance to the Moon.' },
      { id: 'parked', name: 'Last parking place', x: 129, z: -2280, note: 'Scott left the real car here so that its camera could film the take-off. It is still there.' },
      { id: 'rille', name: 'Edge of Hadley Rille', x: -1900, z: -2260, note: 'Stations 9a and 10. Lava dug this channel over 3 billion years ago. It is about 1.5 km wide and 300 m deep.' },
      { id: 'elbow', name: 'Elbow Crater', x: -907, z: 805, note: 'Station 1, the first stop: 340 metres wide, at the bend of the rille, 3.2 km from the lunar module.' },
      { id: 'george', name: 'Below St George Crater', x: -1700, z: 1900, note: 'Near station 2, on the slope of Hadley Delta. The crater above is 2.4 km wide.' },
      { id: 'spur', name: 'Spur Crater', x: 999, z: 2320, note: 'Station 7, about 5 km from the lunar module. Here they found the Genesis Rock, more than 4 billion years old.' },
    ],
  },
  {
    ...MOON, id: 'hadley', site: 'Hadley Rille', caption: 'Hadley Rille, where Apollo 15 landed in 1971 with the first car on the Moon', lat: 26.13, lon: 3.63, kind: 'hadley', hour: 8.6, yaw: 0.75, pitch: -0.08, start: [-148, -30], rocks: 0.8,
    weather: still('With no air there is no haze, so the mountains look close and small. Hadley Delta is really 3.5 km high.', 'No air, no weather'), temp: airless(100, -170),
    places: [
      { id: 'edge', name: 'Edge of the rille', x: -150, z: -40, note: 'A river of lava dug this channel over 3 billion years ago. The real one is about 1.5 km wide and 300 m deep.' },
      { id: 'delta', name: 'Foot of Hadley Delta', x: 640, z: 820, note: 'On this slope Dave Scott and Jim Irwin found the Genesis Rock, more than 4 billion years old.' },
      { id: 'floor', name: 'Bottom of the channel', x: -385, z: -40, note: 'Blocks of lava have rolled down from the walls. Some are as big as a house.' },
    ],
  },
  {
    ...MOON, id: 'malapert', site: 'Malapert Mountain', caption: 'Malapert Mountain near the Moon’s south pole, where people may walk again', lat: -86, lon: 2.9, kind: 'malapert', hour: 10, yaw: 0.6, pitch: -0.05, expo: 1.25, rocks: 0.6,
    weather: still('The Sun never climbs more than a few degrees here. It rolls around the horizon, and every pebble throws a long shadow.', 'Endless morning'), temp: airless(-20, -170),
    places: [
      { id: 'top', name: 'High ridge', x: -330, z: 370, note: 'The mountain is about 5 km high. From up here Earth is almost always in view, low over the horizon.' },
      { id: 'dark', name: 'Edge of the dark', x: -620, z: -880, note: 'Some craters near here have not seen the Sun for over 2 billion years. They are colder than Pluto, and hold water ice.' },
    ],
  },
  {
    ...MOON, id: 'tycho', site: 'Tycho crater', caption: 'Inside Tycho, one of the youngest large craters on the Moon', lat: -43.3, lon: 348.7, kind: 'tycho', hour: 7.5, yaw: 0, pitch: 0.03, rocks: 1.5,
    weather: still('An asteroid struck here about 108 million years ago, when dinosaurs lived on Earth. They could have seen the flash.', 'No air, no weather'), temp: airless(90, -170),
    places: [
      { id: 'peak', name: 'Central mountain', x: 60, z: -1180, note: 'The ground splashed back up in a few minutes and froze as a mountain, 2 km high. A boulder 120 m wide sits right on top.' },
      { id: 'melt', name: 'Melted floor', x: -300, z: 160, note: 'The heat of the impact melted the rock. It cooled into this rough, cracked floor.' },
      { id: 'wall', name: 'Terraced wall', x: 1900, z: 900, note: 'The crater is 85 km wide. Its walls slumped down in giant steps.' },
    ],
  },
  // --- Venus
  {
    id: 'maxwell', body: 'venus', site: 'Maxwell Montes', caption: 'Maxwell Montes, the highest mountains on Venus, 11 km above the plains', lat: 65.2, lon: 3.3, gravity: 8.87, kind: 'maxwell', solarDay: 116.75, retro: true, hour: 10, yaw: 0.4, pitch: 0.05,
    sun: { radius: 0.0064, power: 0.6, color: V(1, 0.74, 0.44) }, fill: 1.7, rocks: 1, tempOf: 'Air',
    air: { zenith: V(0.80, 0.50, 0.20), horizon: V(0.82, 0.52, 0.24), zenithLow: V(0.3, 0.15, 0.06), horizonLow: V(0.4, 0.21, 0.08), glow: V(0.8, 0.5, 0.2), glowK: 0, fog: 0.00026, fogH: 30000, coverFog: 0.0002, coverH: 40000, coverCol: V(0.80, 0.47, 0.18), base: 1 },
    pal: { dust: V(0.25, 0.19, 0.14), soil: V(0.18, 0.135, 0.1), dark: V(0.09, 0.07, 0.056), strataA: V(0.14, 0.105, 0.08), strataB: V(0.27, 0.205, 0.15), duneA: V(0.42, 0.40, 0.38), duneB: V(0.56, 0.54, 0.51), rock: V(0.18, 0.138, 0.105) },
    weather: [{ id: 'frost', name: 'Metal frost', note: 'Radar shows that these heights shine. Probably a metal compound turns to vapour in the hot plains and settles up here, like snow.', wind: 1, frost: 0.85 }, { id: 'bare', name: 'Bare rock', note: 'This is how the slopes would look without the shining coat.', wind: 1 }],
    temp: () => 380,
    places: [
      { id: 'ridge', name: 'Shining ridge', x: 260, z: -620, note: 'At 380 °C this is one of the coolest places on Venus. It is still hot enough to melt lead.' },
      { id: 'folds', name: 'Folded rock', x: -700, z: 300, note: 'The crust was squeezed into long folds here, much like the Himalaya on Earth.' },
    ],
  },
  // --- Titan
  {
    id: 'dragonfly', body: 'titan', site: 'Shangri-La dunes', caption: 'The dunes of Shangri-La on Titan, where NASA’s flying robot Dragonfly will land', lat: 7, lon: 161, gravity: 1.35, kind: 'dragonfly', solarDay: 15.945, hour: 9.5, yaw: 0.25, sun: { radius: 0.0005, power: 0.35, color: V(1, 0.75, 0.45) }, fill: 0.95, rocks: 0.8, tempOf: 'Air',
    air: { zenith: V(0.42, 0.25, 0.08), horizon: V(0.52, 0.33, 0.12), zenithLow: V(0.12, 0.065, 0.025), horizonLow: V(0.18, 0.1, 0.035), glow: V(0.5, 0.35, 0.15), glowK: 0, fog: 0.00026, fogH: 20000, coverFog: 0.0003, coverH: 20000, coverCol: V(0.47, 0.28, 0.09), base: 1 },
    pal: { dust: V(0.36, 0.26, 0.15), soil: V(0.25, 0.175, 0.1), dark: V(0.07, 0.05, 0.034), strataA: V(0.14, 0.098, 0.062), strataB: V(0.34, 0.25, 0.155), duneA: V(0.085, 0.058, 0.036), duneB: V(0.155, 0.105, 0.062), rock: V(0.42, 0.33, 0.22) },
    weather: [{ id: 'haze', name: 'Calm haze', note: 'The sand is not rock. It is grains of dark, plastic-like matter that fall out of the sky.', wind: 1 }, { id: 'rain', name: 'Methane rain', note: 'Rain is rare at the equator, but it has been seen. The drops fall as slowly as snow.', fall: 'methane', rate: 1, wind: 1 }],
    temp: () => -179,
    places: [
      { id: 'crest', name: 'Crest of a dune', x: 230, z: -120, note: 'Dunes like this are about 100 m high and run for hundreds of kilometres, side by side, around the equator.' },
      { id: 'cobbles', name: 'Pebbles of ice', x: -20, z: -260, note: 'Between the dunes lie rounded pebbles of water ice, as the Huygens probe saw in 2005.' },
    ],
  },
  // --- Moons of Mars, Jupiter, Saturn, Uranus, Neptune and Pluto
  {
    id: 'stickney', body: 'phobos', site: 'Stickney crater', caption: 'Stickney on Phobos, with Mars filling the sky', lat: 1, lon: 311, gravity: 0.0057, kind: 'phobos', solarDay: 0.31891, hour: 15.2, yaw: -1.25, pitch: 0.24, expo: 1.5, air: null, sun: { radius: 0.0031, power: 4.4, color: V(1, 0.97, 0.92) }, fill: 0.10, rocks: 0.7, tempOf: 'Ground', giant: { body: 'mars', name: 'Mars', deg: 42 },
    pal: { dust: V(0.20, 0.178, 0.16), soil: V(0.15, 0.134, 0.122), dark: V(0.085, 0.077, 0.071), strataA: V(0.13, 0.117, 0.107), strataB: V(0.21, 0.188, 0.17), duneA: V(0.16, 0.144, 0.13), duneB: V(0.21, 0.19, 0.172), rock: V(0.19, 0.17, 0.153) },
    weather: still('Phobos is only 22 km wide, so the ground curves away in front of you. You weigh about as much as an apple.'), temp: airless(-5, -110),
    places: [
      { id: 'rim', name: 'Rim of Stickney', x: 0, z: -930, note: 'The crater is 9 km wide. The blow that made it almost broke this little moon apart.' },
      { id: 'groove', name: 'Long groove', x: -240, z: 160, note: 'Hundreds of grooves run across Phobos. Rolling boulders may have made them, or the pull of Mars.' },
    ],
  },
  {
    id: 'enki', body: 'ganymede', site: 'Enki Catena', caption: 'Enki Catena on Ganymede, thirteen craters in a row, made by a broken comet', lat: 38.8, lon: 346.5, gravity: 1.43, kind: 'ganymede', solarDay: 7.1664, hour: 8.4, yaw: 0.2, pitch: -0.08, start: [40, -400], expo: 1.15, air: null, sun: far(5.2), fill: 0.09, rocks: 0.7, tempOf: 'Ground', giant: { body: 'jupiter', name: 'Jupiter', deg: 7.6 },
    pal: { dust: V(0.44, 0.42, 0.40), soil: V(0.32, 0.30, 0.285), dark: V(0.17, 0.155, 0.145), strataA: V(0.27, 0.26, 0.255), strataB: V(0.55, 0.555, 0.56), duneA: V(0.55, 0.555, 0.565), duneB: V(0.68, 0.69, 0.71), rock: V(0.46, 0.45, 0.44) },
    weather: still('Ganymede has a trace of oxygen, far too thin to breathe. Its own magnetic field makes faint northern lights.'), temp: airless(-120, -185),
    places: [
      { id: 'chain', name: 'Chain of craters', x: 40, z: -330, note: 'Jupiter pulled a comet to pieces, and they hit one after another. In 1994 we saw the same thing happen to a comet that then struck Jupiter.' },
      { id: 'grooves', name: 'Grooved ice', x: 300, z: 420, note: 'The crust was stretched, and split into long ridges and valleys. A salty ocean lies deep below. The JUICE spacecraft will orbit this moon from 2034.' },
    ],
  },
  {
    id: 'valhalla', body: 'callisto', site: 'Valhalla', caption: 'Valhalla on Callisto, the largest set of impact rings known', lat: 14.7, lon: 304, gravity: 1.236, kind: 'callisto', solarDay: 16.753, hour: 15.4, yaw: -1.1, pitch: 0.12, expo: 1.5, air: null, sun: far(5.2), fill: 0.08, rocks: 0.8, tempOf: 'Ground', giant: { body: 'jupiter', name: 'Jupiter', deg: 4.3 },
    pal: { dust: V(0.235, 0.205, 0.175), soil: V(0.165, 0.143, 0.122), dark: V(0.09, 0.079, 0.069), strataA: V(0.20, 0.18, 0.165), strataB: V(0.62, 0.62, 0.62), duneA: V(0.40, 0.40, 0.41), duneB: V(0.54, 0.545, 0.56), rock: V(0.34, 0.315, 0.29) },
    weather: still('Nothing has happened here for billions of years, except impacts. It is one of the oldest landscapes anywhere.'), temp: airless(-110, -190),
    places: [
      { id: 'spires', name: 'Ice spires', x: 170, z: -260, note: 'The Galileo spacecraft saw bright knobs of ice, 80 to 100 m tall, standing out of dark dust. They are slowly wearing away.' },
      { id: 'ring', name: 'Ring cliff', x: -640, z: -560, note: 'The rings of Valhalla spread like waves in a pond, about 3,800 km from side to side.' },
    ],
  },
  {
    id: 'herschel', body: 'mimas', site: 'Herschel crater', caption: 'Inside Herschel on Mimas, the crater that makes this moon look like a space station', lat: 1.4, lon: 248.2, gravity: 0.064, kind: 'mimas', solarDay: 0.94242, hour: 8, yaw: 0, pitch: 0.08, air: null, sun: far(9.5), fill: 0.12, rocks: 0.6, tempOf: 'Ground',
    pal: { dust: V(0.66, 0.67, 0.68), soil: V(0.54, 0.555, 0.57), dark: V(0.35, 0.365, 0.385), strataA: V(0.45, 0.47, 0.5), strataB: V(0.7, 0.72, 0.74), duneA: V(0.6, 0.62, 0.64), duneB: V(0.72, 0.74, 0.76), rock: V(0.62, 0.64, 0.66) },
    weather: still('Mimas is only 396 km wide. Its wobble suggests that a young ocean hides under 20 to 30 km of ice.'), temp: airless(-180, -210),
    places: [
      { id: 'peak', name: 'Central peak', x: -60, z: -1240, note: 'The crater is about 130 km wide, a third of the whole moon. Its central peak is over 6 km high.' },
      { id: 'wall', name: 'Crater wall', x: 2300, z: -500, note: 'The walls stand about 5 km high. A slightly bigger blow would have shattered Mimas.' },
    ],
  },
  {
    id: 'ridge', body: 'iapetus', site: 'The great ridge', caption: 'The ridge of Iapetus, a wall of mountains along the equator, up to 20 km high', lat: 1, lon: 285, gravity: 0.223, kind: 'iapetus', solarDay: 79.92, hour: 14.6, yaw: -0.75, pitch: 0.12, expo: 1.55, air: null, sun: far(9.5), fill: 0.09, rocks: 0.7, tempOf: 'Ground', giant: { body: 'saturn', name: 'Saturn', deg: 1.94 },
    pal: { dust: V(0.155, 0.118, 0.088), soil: V(0.115, 0.088, 0.066), dark: V(0.065, 0.05, 0.039), strataA: V(0.13, 0.10, 0.078), strataB: V(0.62, 0.60, 0.57), duneA: V(0.42, 0.41, 0.39), duneB: V(0.55, 0.54, 0.51), rock: V(0.17, 0.135, 0.105) },
    weather: still('This side of Iapetus sweeps up dark dust from another moon, Phoebe. The other side is ten times brighter.'), temp: airless(-145, -220),
    places: [
      { id: 'foot', name: 'Foot of the ridge', x: 120, z: -820, note: 'It runs dead straight along the equator for 1,300 km. Perhaps a ring once circled Iapetus and slowly fell down.' },
      { id: 'ice', name: 'Bright ice', x: -520, z: -520, note: 'Under a thin dark coat lies clean ice. Fresh craters punch through to it.' },
    ],
  },
  {
    id: 'verona', body: 'miranda', site: 'Verona Rupes', caption: 'Verona Rupes on Miranda, perhaps the highest cliff in the solar system, up to 20 km', lat: -18.3, lon: 347.8, gravity: 0.079, kind: 'miranda', solarDay: 1.4135, retro: true, hour: 9.5, yaw: 0.3, pitch: -0.34, start: [0, -126], expo: 1.1, day: [1, 24], year: 1986, air: null, sun: far(12), fill: 0.13, rocks: 0.6, tempOf: 'Ground', giant: { body: 'uranus', name: 'Uranus', deg: 22.7 },
    pal: { dust: V(0.42, 0.42, 0.425), soil: V(0.325, 0.327, 0.333), dark: V(0.19, 0.192, 0.198), strataA: V(0.27, 0.28, 0.295), strataB: V(0.52, 0.53, 0.545), duneA: V(0.4, 0.405, 0.415), duneB: V(0.5, 0.505, 0.515), rock: V(0.43, 0.435, 0.445) },
    weather: still('The Sun stands as it did on 24 January 1986, when Voyager 2 flew past. No spacecraft has been back.'), temp: () => -187,
    places: [
      { id: 'edge', name: 'Edge of the cliff', x: 0, z: -118, note: 'Gravity is so weak that a fall from the real cliff would last about 12 minutes. You would land at the speed of a car on a motorway.' },
      { id: 'base', name: 'Foot of the cliff', x: 120, z: -900, note: 'The long grooves in the wall were scratched as one side slid past the other.' },
    ],
  },
  {
    id: 'geysers', body: 'triton', site: 'Geysers of Triton', caption: 'The south of Triton, where dark geysers rise 8 km high', lat: -50.5, lon: 359.5, gravity: 0.779, kind: 'triton', solarDay: 5.877, retro: true, hour: 9.5, yaw: 0.1, pitch: 0.2, dark: true, sun: far(30), fill: 0.30, rocks: 0.35, tempOf: 'Ground', giant: { body: 'neptune', name: 'Neptune', deg: 8 },
    air: { zenith: V(0.004, 0.006, 0.012), horizon: V(0.05, 0.07, 0.11), zenithLow: V(0.003, 0.004, 0.009), horizonLow: V(0.04, 0.06, 0.11), glow: V(0.25, 0.36, 0.6), glowK: 0.5, fog: 0.00002, fogH: 700, coverFog: 0.00002, coverH: 700, coverCol: V(0.08, 0.1, 0.16), base: 0 },
    pal: { dust: V(0.76, 0.66, 0.60), soil: V(0.65, 0.55, 0.50), dark: V(0.27, 0.215, 0.19), strataA: V(0.5, 0.44, 0.41), strataB: V(0.78, 0.71, 0.66), duneA: V(0.21, 0.17, 0.155), duneB: V(0.36, 0.295, 0.265), rock: V(0.62, 0.56, 0.53) },
    plumes: [{ x: -900, z: -2300, h: 2600, w: 420, umbrella: true, color: V(0.30, 0.25, 0.25) }, { x: 1300, z: -2900, h: 2200, w: 360, umbrella: true, color: V(0.28, 0.24, 0.24) }],
    weather: still('Triton has a whisper of nitrogen air, with thin haze and a few faint clouds.', 'Thin haze'), temp: () => -235,
    places: [
      { id: 'streak', name: 'Dark streak', x: -260, z: -480, note: 'Voyager 2 saw geysers throw dark dust 8 km up in 1989. The wind then draws it out into streaks on the pink ice.' },
      { id: 'cells', name: 'Cantaloupe ground', x: 420, z: 260, note: 'Much of Triton is covered in dimples like the skin of a melon. Warm ice may have risen from below in blobs.' },
    ],
  },
  {
    id: 'serenity', body: 'charon', site: 'Serenity Chasma', caption: 'Serenity Chasma on Charon, part of a belt of canyons around the middle of this moon', lat: 28, lon: 5, gravity: 0.288, kind: 'charon', solarDay: 6.3873, hour: 9.6, yaw: 0.35, pitch: -0.12, start: [0, -214], expo: 1.3, dark: true, air: null, sun: far(35), fill: 0.20, rocks: 0.6, tempOf: 'Ground', giant: { body: 'pluto', name: 'Pluto', deg: 6.95 },
    pal: { dust: V(0.36, 0.35, 0.345), soil: V(0.28, 0.27, 0.265), dark: V(0.165, 0.155, 0.15), strataA: V(0.25, 0.245, 0.245), strataB: V(0.44, 0.435, 0.435), duneA: V(0.33, 0.325, 0.325), duneB: V(0.42, 0.415, 0.415), rock: V(0.37, 0.365, 0.365) },
    weather: still('From here Pluto never rises or sets. It hangs in one spot, and turns through its phases in 6.4 days.'), temp: () => -220,
    places: [
      { id: 'edge', name: 'Edge of the canyon', x: 0, z: -190, note: 'An ocean inside Charon froze long ago. Ice takes more room than water, so the crust split open.' },
      { id: 'floor', name: 'Canyon floor', x: 90, z: -1100, note: 'In places these canyons are deeper than the Grand Canyon by far. New Horizons saw them in 2015.' },
    ],
  },
  {
    id: 'blades', body: 'pluto', site: 'Tartarus Dorsa', caption: 'Tartarus Dorsa on Pluto, blades of methane ice as tall as skyscrapers', lat: 15, lon: 230, gravity: 0.62, kind: 'blades', solarDay: 6.3873, hour: 9.4, yaw: 0.05, pitch: 0.08, sun: { radius: 0.0009, power: 2.7, color: V(1, 0.96, 0.9) }, fill: 0.34, rocks: 0.3, tempOf: 'Ground', dark: true,
    air: { zenith: V(0.006, 0.009, 0.017), horizon: V(0.075, 0.115, 0.19), zenithLow: V(0.004, 0.006, 0.013), horizonLow: V(0.06, 0.1, 0.19), glow: V(0.25, 0.42, 0.8), glowK: 0.6, fog: 0.00002, fogH: 900, coverFog: 0.00002, coverH: 900, coverCol: V(0.1, 0.15, 0.25), base: 0 },
    pal: { dust: V(0.62, 0.50, 0.39), soil: V(0.45, 0.33, 0.24), dark: V(0.22, 0.125, 0.082), strataA: V(0.50, 0.42, 0.35), strataB: V(0.82, 0.76, 0.68), duneA: V(0.7, 0.63, 0.55), duneB: V(0.84, 0.79, 0.72), rock: V(0.66, 0.6, 0.53) },
    weather: [{ id: 'haze', name: 'Blue haze', note: 'The blades grow where methane freezes out of the air, and sunlight then sharpens them.' }], temp: () => -232,
    places: [
      { id: 'blade', name: 'Between two blades', x: 10, z: -420, note: 'The real blades are up to 500 m high and a few kilometres apart. Snow in the Andes forms the same shapes, but only as tall as a person.' },
      { id: 'crest', name: 'Crest of a blade', x: 212, z: -160, note: 'No other world we know has a landscape like this one.' },
    ],
  },
  {
    id: 'occator', body: 'ceres', site: 'Occator crater', caption: 'Occator on Ceres, with the brightest spots in the asteroid belt', lat: 19.8, lon: 239.3, gravity: 0.284, kind: 'ceres', solarDay: 0.3781, hour: 8.8, yaw: 0.1, pitch: -0.04, start: [0, -300], expo: 1.45, air: null, sun: far(2.77), fill: 0.07, rocks: 0.9, tempOf: 'Ground',
    pal: { dust: V(0.19, 0.187, 0.182), soil: V(0.14, 0.137, 0.133), dark: V(0.078, 0.076, 0.074), strataA: V(0.13, 0.127, 0.124), strataB: V(0.24, 0.235, 0.23), duneA: V(0.60, 0.605, 0.61), duneB: V(0.74, 0.745, 0.75), rock: V(0.18, 0.176, 0.172) },
    weather: still('Ceres has no air to speak of, only a trace of water vapour that comes and goes.'), temp: airless(-40, -140),
    places: [
      { id: 'salt', name: 'Cerealia salt dome', x: 60, z: -640, note: 'The white is salt, left when brine from below reached the surface and dried up. Some of it came up less than 2 million years ago.' },
      { id: 'cracks', name: 'Cracked floor', x: -480, z: -120, note: 'The crater is 92 km wide. Its floor was pushed up from below and split.' },
    ],
  },
];
