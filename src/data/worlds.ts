import { more } from './worlds2';
import { alien3, earth3, space3 } from './worlds3';
// Every place you can walk. Weather lists hold only weather that has been observed there,
// or that models strongly support; the note says which.

import { wallZ } from '../surface/shared';
export type RGB = [number, number, number];
export type Kind = string;

export interface Weather {
  id: string;
  name: string;
  note: string;
  cover?: number; // 0..1 dust or haze hiding the sky
  wind?: number; // m/s
  high?: number; // 0..1 thin high clouds
  frost?: number; // 0..1 frost on the ground
  mist?: number; // 0..1 ground fog
  fall?: 'co2' | 'methane' | 'rain' | 'snow';
  cum?: number; // 0..1 heaped clouds, up to a dark overcast
  aurora?: number;
  wet?: number;
  bolt?: number; // lightning
  /** Colour and thickness of the air while this weather lasts. */
  col?: RGB; fog?: number; fogH?: number;
  day?: [number, number];
  /** Local hour to move to. */
  at?: number;
  rate?: number;
  devils?: boolean;
  /** Season: sine of the Sun's height at noon to look for. */
  noon?: number;
}

/** `to` leads to another world, such as from the foot of a volcano to its summit. */
export interface Place { id: string; name: string; x: number; z: number; note: string; to?: string; /** Stay on the ground, below whatever is built here. */ low?: boolean; /** Which way to face on arrival: yaw and pitch. */ look?: [number, number]; /** Somewhere along the top of the wall. */ wall?: boolean }
export interface Plume { x: number; z: number; h: number; w: number; umbrella: boolean; color: RGB }

export interface World {
  id: string;
  body: string;
  site: string;
  caption: string;
  lat: number;
  lon: number; // degrees east
  gravity: number;
  kind: Kind;
  solarDay: number; // Earth days between two noons
  retro?: boolean;
  hour: number;
  yaw: number;
  pitch?: number;
  start?: [x: number, z: number];
  /** Month and day that suit this place. */
  day?: [number, number]; year?: number;
  /** Null = no atmosphere. */
  air: null | {
    zenith: RGB; horizon: RGB; zenithLow: RGB; horizonLow: RGB; glow: RGB; glowK: number;
    fog: number; fogH: number; coverFog: number; coverH: number; coverCol: RGB; base: number;
  };
  sun: { radius: number; power: number; color: RGB };
  fill: number; /** Brighter or darker for the eye. */ expo?: number;
  pal: { dust: RGB; soil: RGB; dark: RGB; strataA: RGB; strataB: RGB; duneA: RGB; duneB: RGB; rock: RGB };
  rocks: number;
  liquid?: number;
  /** A place made for driving: the car stands ready. */
  drive?: 'moon' | 'mars';
  /** Glowing lava fills the smooth areas. */
  hot?: boolean;
  build?: string;
  /** Sounds of living things. */
  wild?: 'jungle';
  /** Shimmer of hot air, 0..1. */
  haze?: number;
  /** How thick the mist in the distance is; 1 for a normal day on Earth. */
  haze2?: number;
  /** Paving around a building: kind (1 cubes, 2 flags, 3 gravel), radius in metres, and its middle. */
  pave?: [number, number, number, number];
  /** 1 for a river without waves. */
  calm?: number;
  green?: number; // 0..1 grass and leaves
  sea?: RGB; mistY?: number; /** Snow lies above this height, in metres. */ snow?: number;
  /** Worlds of other stars: a sun that never moves (compass direction and height in degrees), and other things that hang in the sky. */
  fixed?: [az: number, el: number]; sky?: { az: number; el: number; /** Stays this many degrees beside the sun. */ near?: [number, number]; deg: number; color: RGB; glow?: number; bands?: number; ring?: boolean; pulse?: number }[]; system?: string;
  /** Stars stay visible by day. */
  dark?: boolean;
  /** The planet that hangs in the sky: angular width in degrees. */
  giant?: { body: 'earth' | 'jupiter' | 'saturn' | 'moon' | 'mars' | 'uranus' | 'neptune' | 'pluto'; name: string; deg: number };
  plumes?: Plume[];
  slabs?: number; // 0..1 cracked volcanic plates
  prop?: { file: string; name: string; x: number; z: number; yaw: number; r: number; tracks?: boolean; size?: number };
  weather: Weather[];
  places: Place[];
  /** Rough air or ground temperature in °C for a local hour. */
  temp: (h: number) => number;
  tempOf: string;
}

const swing = (mid: number, amp: number, peak = 14.2) => (h: number) => mid + amp * Math.cos(((h - peak) / 24) * 2 * Math.PI);
const MARS_AIR = {
  zenith: [0.37, 0.235, 0.15] as RGB, horizon: [0.8, 0.545, 0.345] as RGB, zenithLow: [0.085, 0.062, 0.066] as RGB, horizonLow: [0.4, 0.25, 0.19] as RGB,
  glow: [0.44, 0.62, 0.86] as RGB, glowK: 1, fog: 0.000135, fogH: 420, coverFog: 0.05, coverH: 90, coverCol: [0.4, 0.2, 0.1] as RGB, base: 0,
};
const MARS_PAL = {
  dust: [0.455, 0.245, 0.128] as RGB, soil: [0.285, 0.148, 0.082] as RGB, dark: [0.118, 0.074, 0.055] as RGB, strataA: [0.2, 0.115, 0.072] as RGB, strataB: [0.4, 0.235, 0.14] as RGB,
  duneA: [0.17, 0.105, 0.075] as RGB, duneB: [0.3, 0.16, 0.09] as RGB, rock: [0.22, 0.13, 0.085] as RGB,
};
const MARS = { body: 'mars', gravity: 3.71, solarDay: 1.02749, air: MARS_AIR, sun: { radius: 0.0031, power: 4.1, color: [1, 0.93, 0.83] as RGB }, fill: 1, pal: MARS_PAL, tempOf: 'Air' };
const CLEAR: Weather = { id: 'clear', name: 'Clear', note: 'Fine dust always hangs in the air, which makes the sky butterscotch.', wind: 4, devils: true };
const STORM: Weather = { id: 'storm', name: 'Dust storm', note: 'Storms can cover the whole planet for weeks. The air is so thin that even a fast wind pushes only lightly.', cover: 1, wind: 25 };
const ICE: Weather = { id: 'ice', name: 'Ice clouds', note: 'Thin clouds of water ice, most common when Mars is farthest from the Sun.', high: 1, wind: 5 };

const EARTH_AIR = {
  zenith: [0.052, 0.165, 0.47] as RGB, horizon: [0.42, 0.59, 0.83] as RGB, zenithLow: [0.045, 0.085, 0.23] as RGB, horizonLow: [0.86, 0.50, 0.30] as RGB,
  glow: [1.0, 0.50, 0.18] as RGB, glowK: 0.8, fog: 0.00006, fogH: 900, coverFog: 0.0022, coverH: 900, coverCol: [0.36, 0.40, 0.45] as RGB, base: 0,
};
const EARTH_PAL = { dust: [0.52, 0.40, 0.25] as RGB, soil: [0.40, 0.30, 0.18] as RGB, dark: [0.22, 0.17, 0.11] as RGB, strataA: [0.34, 0.26, 0.17] as RGB, strataB: [0.56, 0.45, 0.30] as RGB, duneA: [0.46, 0.33, 0.18] as RGB, duneB: [0.62, 0.47, 0.28] as RGB, rock: [0.45, 0.36, 0.25] as RGB };
const EARTH = { body: 'earth', gravity: 9.81, solarDay: 1, air: EARTH_AIR, sun: { radius: 0.0047, power: 5.2, color: [1, 0.955, 0.87] as RGB }, fill: 0.95, pal: EARTH_PAL, tempOf: 'Air', giant: { body: 'moon' as const, name: 'Moon', deg: 0.62 } };
const NIGHT: Weather = { id: 'night', name: 'Starry night', note: 'These are the real stars over this place, in their true positions. Bright steady lights are Venus, Mars and Jupiter when they are up.', wind: 1, at: 22.5 };
const EARTHLY: World[] = [
  {
    ...EARTH, id: 'giza', haze: 0.7, day: [10, 20], site: 'Pyramids of Giza', caption: 'The pyramids of Giza in Egypt, already 2,500 years old when Rome was young', lat: 29.975, lon: 31.138, kind: 'giza', build: 'giza', hour: 14.3, yaw: 1.42, pitch: 0.05, rocks: 0.55,
    weather: [
      { id: 'clear', name: 'Clear', note: 'It rains here on only a few days a year. That is one reason why so much has survived.', wind: 3, cum: 0.12 },
      { id: 'khamsin', name: 'Sandstorm', note: 'The khamsin, a hot wind from the desert, blows on some spring days and can hide the pyramids completely.', cover: 0.92, wind: 18, col: [0.62, 0.42, 0.2], fog: 0.012, fogH: 160 },
      { id: 'sunset', name: 'Sunset', note: 'The ancient Egyptians linked sunset with the land of the dead, which is why the tombs lie west of the Nile.', wind: 2, high: 0.5, cum: 0.2, at: 17.5 }, NIGHT,
    ],
    temp: swing(22, 8),
    places: [
      { id: 'sphinx', name: 'Great Sphinx', x: -27, z: 0.5, note: 'Carved from a single ridge of rock, 73 m long. It probably has the face of King Khafre. Its nose was broken off centuries ago.' },
      { id: 'khufu', name: 'Great Pyramid', x: -270, z: -380, note: 'Built for King Khufu around 2560 BC from about 2.3 million blocks. It was the tallest building on Earth for some 3,800 years.' },
      { id: 'khafre', name: 'Pyramid of Khafre', x: -606, z: -70, note: 'The smooth cap is what is left of the white limestone that once covered all three, and made them shine.' },
      { id: 'menkaure', name: 'Pyramid of Menkaure', x: -900, z: 330, note: 'The smallest of the three. The scar in its north side was made in the 1190s, in a failed attempt to pull it down.' },
      { id: 'dunes', name: 'Desert view', x: -420, z: 1180, note: 'The classic view with all the pyramids in a row. Behind you, the Sahara runs for 5,000 km to the Atlantic.' },
    ],
  },
  {
    ...EARTH, id: 'canyon', haze2: 0.45, day: [5, 4], site: 'Grand Canyon', caption: 'The South Rim of the Grand Canyon, where a river cut through almost 2 billion years of rock', lat: 36.06, lon: 247.86, kind: 'canyon', hour: 8.0, yaw: 0.25, pitch: -0.16, start: [0, -214], rocks: 0.9, green: 0.55, liquid: -1338, sea: [0.05, 0.07, 0.045],
    pal: { dust: [0.50, 0.34, 0.21], soil: [0.37, 0.23, 0.14], dark: [0.20, 0.12, 0.08], strataA: [0.36, 0.15, 0.085], strataB: [0.62, 0.42, 0.27], duneA: [0.4, 0.25, 0.15], duneB: [0.5, 0.33, 0.2], rock: [0.46, 0.29, 0.18] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'On a clear day you can see over 150 km from here.', wind: 3, cum: 0.3 },
      { id: 'monsoon', day: [7, 28], name: 'Thunderstorm', note: 'In July and August storms build almost every afternoon. Lightning strikes the park about 25,000 times a year.', cum: 0.95, cover: 0.42, rate: 0.9, fall: 'rain', bolt: 1, wet: 1, wind: 11 },
      { id: 'inversion', name: 'Sea of clouds', note: 'A rare sight. Cold air is trapped below warm air, and the whole canyon fills with cloud.', mist: 1, wind: 1, high: 0.3 },
      { id: 'snow', at: 10.2, day: [1, 15], name: 'Winter snow', note: 'The South Rim is 2,100 m high and gets about 1.5 m of snow a year. Down at the river it rains instead.', fall: 'snow', rate: 0.9, frost: 0.85, cum: 0.9, cover: 0.35, wind: 3 }, NIGHT,
    ],
    mistY: -420, temp: swing(12, 9),
    places: [
      { id: 'rim', name: 'Rim edge', x: 60, z: -262, note: 'The river is about 1.5 km straight down. Rock at the top is 270 million years old, and at the bottom over 1.7 billion.' },
      { id: 'point', name: 'Lookout', x: -420, z: -98, note: 'Each coloured band is a lost world: a desert, a swamp, a shallow sea full of early life.' },
      { id: 'river', name: 'Colorado River', x: 130, z: -1900, note: 'The river began to carve the canyon about 5 to 6 million years ago, and it has not stopped.' },
    ],
  },
  {
    ...EARTH, id: 'everest', haze2: 0.6, day: [5, 20], site: 'Mount Everest', caption: 'The summit of Mount Everest, 8,849 m above the sea', lat: 27.99, lon: 86.93, kind: 'everest', build: 'everest', hour: 7.6, yaw: 0.5, pitch: -0.12, rocks: 0.5, mistY: -900,
    air: { ...EARTH_AIR, zenith: [0.016, 0.055, 0.22], horizon: [0.34, 0.52, 0.80], zenithLow: [0.012, 0.022, 0.08], horizonLow: [0.72, 0.42, 0.30], fog: 0.000045, coverFog: 0.03, coverH: 1500, coverCol: [0.66, 0.70, 0.76] },
    pal: { dust: [0.84, 0.88, 0.94], soil: [0.76, 0.81, 0.88], dark: [0.24, 0.23, 0.23], strataA: [0.17, 0.155, 0.145], strataB: [0.40, 0.35, 0.27], duneA: [0.76, 0.81, 0.88], duneB: [0.86, 0.9, 0.95], rock: [0.25, 0.22, 0.2] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'The air holds only a third of the oxygen that it does at sea level. The sky overhead is almost black.', wind: 9 },
      { id: 'clouds', name: 'Above the clouds', note: 'Climbers often look down on a sea of clouds with only the highest peaks showing.', mist: 1, wind: 6 },
      { id: 'blizzard', name: 'Blizzard', note: 'The jet stream can blow across the summit at over 160 km/h. Most people climb in a short calm window in May.', cover: 1, wind: 26, fall: 'snow', rate: 1, cum: 0.8 }, { ...NIGHT, note: 'High above most of the air, the stars barely twinkle.' },
    ],
    temp: swing(-27, 5),
    places: [
      { id: 'top', name: 'Summit flags', x: 1.5, z: 1.5, note: 'Tenzing Norgay and Edmund Hillary first stood here on 29 May 1953. The prayer flags are changed by every year’s climbers.' },
      { id: 'ridge', name: 'Summit ridge', x: -60, z: 42, note: 'The grey rock at the very top is limestone from the floor of an ancient sea, with fossils in it. The mountain still rises a few millimetres a year.' },
    ],
  },
  {
    ...EARTH, id: 'coxs', day: [1, 14], site: 'Cox’s Bazar', caption: 'Cox’s Bazar in Bangladesh, about 120 km of unbroken sandy beach', lat: 21.43, lon: 91.97, kind: 'coxs', build: 'coxs', hour: 16.1, yaw: 0.12, start: [-6, 14], rocks: 0.03, liquid: 0, sea: [0.02, 0.085, 0.085], green: 1,
    air: { ...EARTH_AIR, horizon: [0.56, 0.68, 0.80], fog: 0.0001 },
    pal: { ...EARTH_PAL, dust: [0.56, 0.47, 0.34], soil: [0.47, 0.39, 0.28], dark: [0.34, 0.28, 0.2], duneA: [0.44, 0.36, 0.26], duneB: [0.54, 0.45, 0.33] },
    weather: [
      { id: 'clear', name: 'Sunny', note: 'Winter, from November to February, is dry, mild and calm.', wind: 4, cum: 0.35 },
      { id: 'sunset', name: 'Sunset', note: 'The beach faces west, so the Sun sets into the Bay of Bengal.', wind: 3, high: 0.6, cum: 0.3, at: 17.35 },
      { id: 'monsoon', day: [7, 10], name: 'Monsoon rain', note: 'From June to September it pours: about 3,500 mm in a year, six times as much as London.', cum: 0.95, cover: 0.5, rate: 1, fall: 'rain', wet: 1, wind: 10, col: [0.3, 0.34, 0.38] },
      { id: 'storm', day: [4, 20], name: 'Nor’wester', note: 'Kalbaishakhi storms strike on spring evenings, with sudden wind and fierce lightning.', cum: 1, cover: 0.68, rate: 1, fall: 'rain', bolt: 1, wet: 1, wind: 22, col: [0.24, 0.28, 0.33] }, NIGHT,
    ],
    temp: swing(26, 4),
    places: [
      { id: 'sea', name: 'Water’s edge', x: -36, z: 0, note: 'The beach is so flat that the tide can move the edge of the sea by hundreds of metres.' },
      { id: 'boats', name: 'Moon boats', x: 3, z: -22, note: 'These curved wooden boats, called chander nouka, ride over the breaking waves. They are built only along this coast.' },
      { id: 'palms', name: 'Jhau forest', x: 74, z: 30, note: 'Behind the beach stands a belt of casuarina trees, called jhau. It was planted to hold the sand and to soften the force of cyclones.' },
      { id: 'chairs', name: 'Beach chairs', x: -15, z: 26, note: 'Long rows of wooden loungers under bright parasols are the trademark of this beach.' },
    ],
  },
  {
    ...EARTH, id: 'henge', day: [6, 12], site: 'Stonehenge', caption: 'Stonehenge in England, raised about 4,500 years ago', lat: 51.18, lon: 358.17, kind: 'henge', build: 'henge', hour: 17.8, yaw: 0.35, start: [6, 38], rocks: 0.05, green: 1,
    air: { ...EARTH_AIR, horizon: [0.52, 0.64, 0.78] }, pal: { ...EARTH_PAL, dust: [0.40, 0.35, 0.25], soil: [0.3, 0.25, 0.17], rock: [0.4, 0.39, 0.36] },
    weather: [
      { id: 'clear', name: 'Broken clouds', note: 'A typical English sky. The ring stands on open grassland, so wind and light change quickly.', wind: 5, cum: 0.5 },
      { id: 'fog', name: 'Morning fog', note: 'Fog often lies over Salisbury Plain on cool, still mornings.', mist: 0.5, cover: 0.35, wind: 1, fog: 0.011, fogH: 60, col: [0.62, 0.66, 0.70], at: 7.6 },
      { id: 'rain', name: 'Rain', note: 'It rains here on about one day in three, usually gently.', cum: 0.92, cover: 0.4, fall: 'rain', rate: 0.6, wet: 1, wind: 6 },
      { id: 'storm', name: 'Thunderstorm', note: 'Summer storms are most common in the afternoon after a hot day.', cum: 1, cover: 0.6, fall: 'rain', rate: 1, wet: 1, bolt: 1, wind: 14, col: [0.24, 0.27, 0.32] },
      { id: 'snow', at: 11.3, day: [1, 20], name: 'Snow', note: 'Snow settles here on only a few days in most winters.', fall: 'snow', rate: 0.8, frost: 1, cum: 0.85, cover: 0.3, wind: 3 }, NIGHT,
    ],
    temp: swing(10, 4),
    places: [
      { id: 'centre', name: 'Inside the ring', x: 0, z: 1.5, note: 'The largest stones weigh over 30 tonnes. They were shaped with stone hammers and joined like woodwork.' },
      { id: 'heel', name: 'Heel Stone', x: 34, z: -56, note: 'On the longest day of the year, the Sun rises close to this stone when you stand in the middle of the ring.' },
      { id: 'ditch', name: 'Bank and ditch', x: -52, z: 20, note: 'The oldest part, dug about 5,000 years ago with tools made of deer antler.' },
    ],
  },
  {
    ...EARTH, id: 'amazon', day: [6, 20], site: 'Amazon rainforest', caption: 'The Amazon rainforest in Brazil, home to about one in ten of all known kinds of living things', lat: -3.1, lon: 299.5, kind: 'amazon', build: 'amazon', hour: 8.7, yaw: 0.35, pitch: 0.06, start: [0, 6], rocks: 0.02, liquid: -1.2, sea: [0.060, 0.045, 0.020], green: 0.6, wild: 'jungle', calm: 1,
    air: { ...EARTH_AIR, zenith: [0.09, 0.21, 0.46], horizon: [0.58, 0.68, 0.74], fog: 0.0011, fogH: 70 }, fill: 0.72,
    pal: { dust: [0.24, 0.155, 0.085], soil: [0.125, 0.078, 0.042], dark: [0.055, 0.038, 0.022], strataA: [0.25, 0.13, 0.07], strataB: [0.4, 0.22, 0.12], duneA: [0.42, 0.34, 0.23], duneB: [0.52, 0.43, 0.3], rock: [0.2, 0.17, 0.13] },
    weather: [
      { id: 'clear', name: 'Sun through the leaves', note: 'So little light gets down here that only shade plants grow on the ground. Most of the life is far above you, in the treetops.', wind: 1.5, cum: 0.4 },
      { id: 'mist', name: 'Morning mist', note: 'The forest breathes out so much water that it makes its own clouds. Scientists call them flying rivers.', wind: 1, cover: 0.4, fog: 0.012, fogH: 45, col: [0.62, 0.68, 0.68], at: 7.1 },
      { id: 'rain', name: 'Downpour', note: 'It rains on about 200 days a year. A drop can need ten minutes to find its way from the treetops to the ground.', cum: 0.95, cover: 0.42, fall: 'rain', rate: 1, wet: 1, wind: 7, col: [0.34, 0.39, 0.38], fog: 0.006, fogH: 90 },
      { id: 'storm', name: 'Thunderstorm', note: 'Hot, wet air rises every afternoon and builds towers of cloud up to 18 km high.', cum: 1, cover: 0.6, fall: 'rain', rate: 1, wet: 1, bolt: 1, wind: 16, col: [0.22, 0.27, 0.28], fog: 0.006, fogH: 90 },
      { ...NIGHT, name: 'Night with fireflies', note: 'After dark the forest gets louder: frogs, crickets and owls. Fireflies flash to find a partner. Your lamp is on the F key.' },
    ],
    temp: swing(27, 4),
    places: [
      { id: 'tower', name: 'Climb above the trees', x: -46, z: -52, look: [-0.7, -0.12], note: 'A deck 41 m up, like the towers that scientists use. The treetops hold more kinds of life than the ground below.' },
      { id: 'river', name: 'River bank', x: -34, z: -176, look: [-0.35, 0.02], note: 'The Amazon carries more water than the next seven largest rivers together. In places you cannot see the other side.' },
      { id: 'house', name: 'Round house', x: 8, z: -6, note: 'Built like a maloca, the shared house of many peoples of the Amazon. People have lived here for over 12,000 years.' },
      { id: 'deep', name: 'Deep forest', x: 190, z: 150, note: 'The great trees hold on with wide, flat roots, because the good soil is only a few centimetres deep.' },
    ],
  },
  {
    ...EARTH, id: 'sundarbans', day: [12, 20], site: 'Sundarbans', caption: 'The Sundarbans of Bangladesh and India, the largest mangrove forest in the world', lat: 21.9, lon: 89.3, kind: 'sundarban', build: 'sundarban', hour: 8.6, yaw: 0.1, pitch: 0.02, start: [0, 6], rocks: 0, liquid: 0, sea: [0.085, 0.085, 0.055], green: 0.5, wild: 'jungle', calm: 0.9,
    air: { ...EARTH_AIR, horizon: [0.62, 0.70, 0.74], fog: 0.0009, fogH: 80 }, fill: 0.85,
    pal: { dust: [0.30, 0.26, 0.20], soil: [0.185, 0.155, 0.115], dark: [0.09, 0.077, 0.058], strataA: [0.2, 0.17, 0.13], strataB: [0.3, 0.26, 0.2], duneA: [0.17, 0.15, 0.115], duneB: [0.24, 0.21, 0.165], rock: [0.2, 0.18, 0.15] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'Twice a day the tide floods the forest with salt water. Only a few kinds of tree can live with that.', wind: 2, cum: 0.35 },
      { id: 'fog', name: 'Winter fog', note: 'From December to February fog lies on the rivers until late in the morning.', wind: 1, cover: 0.45, fog: 0.016, fogH: 40, col: [0.68, 0.71, 0.73], at: 7.3 },
      { id: 'monsoon', day: [7, 12], name: 'Monsoon rain', note: 'The mangroves take the force out of cyclones and storm waves, and protect millions of people behind them.', cum: 0.95, cover: 0.5, fall: 'rain', rate: 1, wet: 1, wind: 11, col: [0.3, 0.34, 0.37], fog: 0.004, fogH: 90 },
      { id: 'sunset', name: 'Sunset', note: 'Tigers here swim between the islands, and hunt mostly at dawn and dusk.', wind: 2, high: 0.6, cum: 0.3, at: 17.1 }, { ...NIGHT, note: 'In some places thousands of fireflies sit in one tree and flash together.' },
    ],
    temp: swing(23, 5),
    places: [
      { id: 'tower', name: 'Watchtower', x: 30, z: -44, note: 'From towers like this, rangers look for the Royal Bengal tiger. About 125 live on the Bangladesh side, and about 100 in India.' },
      { id: 'path', name: 'Plank path', x: -21, z: -56, note: 'The spikes in the mud are roots that stick up to breathe air when the tide is out.' },
      { id: 'river', name: 'River landing', x: -13.4, z: -99, note: 'Hundreds of rivers and creeks run through the forest. River dolphins and saltwater crocodiles live in them.' },
    ],
  },
  {
    ...EARTH, id: 'taj', pave: [2, 260, 0, 0], day: [2, 10], site: 'Taj Mahal', caption: 'The Taj Mahal in Agra, India, built by an emperor for the wife he had lost', lat: 27.175, lon: 78.042, kind: 'taj', build: 'taj', hour: 8.2, yaw: 0, pitch: 0.03, start: [5.8, 31], rocks: 0, liquid: -5, sea: [0.05, 0.065, 0.055], green: 1, calm: 0.9,
    air: { ...EARTH_AIR, horizon: [0.62, 0.68, 0.76], fog: 0.00025, fogH: 200 }, pal: { ...EARTH_PAL, dust: [0.52, 0.36, 0.26], soil: [0.42, 0.28, 0.20], dark: [0.26, 0.18, 0.13] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'The marble seems to change colour through the day: pink in the morning, white at noon, golden in the evening.', wind: 2, cum: 0.2 },
      { id: 'fog', name: 'Winter fog', note: 'In winter the dome often seems to float on thick fog.', wind: 1, cover: 0.5, fog: 0.013, fogH: 26, col: [0.72, 0.72, 0.73], at: 7.6 },
      { id: 'monsoon', day: [7, 25], name: 'Monsoon', note: 'From July to September brief, heavy rain washes the dust from the marble.', cum: 0.92, cover: 0.4, fall: 'rain', rate: 0.9, wet: 1, wind: 8, col: [0.36, 0.4, 0.44] },
      { id: 'sunset', name: 'Sunset', note: 'The four towers lean outwards a little, so that in an earthquake they would fall away from the tomb.', wind: 2, high: 0.6, cum: 0.2, at: 17.7 }, NIGHT,
    ],
    temp: swing(22, 8),
    places: [
      { id: 'pool', name: 'Classic view', x: 0, z: 139, look: [0, 0.05], note: 'Everything is mirrored left and right around this line. The only thing out of place is the emperor’s own tomb, added later.' },
      { id: 'tomb', name: 'Front of the tomb', x: 0, z: -124, look: [0, 0.32], note: 'Shah Jahan built it for Mumtaz Mahal, who died in 1631. Some 20,000 people worked on it for about 20 years.' },
      { id: 'mosque', name: 'Mosque side', x: -84, z: -160, note: 'The red sandstone mosque has a twin on the other side, which is there only for balance.' },
    ],
  },
  {
    ...EARTH, id: 'paris', pave: [3, 420, 0, 60], day: [5, 28], site: 'Eiffel Tower', caption: 'The Eiffel Tower in Paris, France, 330 m high', lat: 48.858, lon: 2.294, kind: 'paris', build: 'eiffel', hour: 7.6, yaw: 0, pitch: 0.32, start: [0, 150], rocks: 0, liquid: -5.2, sea: [0.045, 0.060, 0.045], green: 1, calm: 0.9,
    air: { ...EARTH_AIR, fog: 0.00016, fogH: 400 }, pal: { ...EARTH_PAL, dust: [0.55, 0.49, 0.40], soil: [0.45, 0.40, 0.33], dark: [0.3, 0.27, 0.23] },
    weather: [
      { id: 'clear', name: 'Fair', note: 'On a clear day you can see about 70 km from the top.', wind: 4, cum: 0.45 },
      { id: 'rain', name: 'Rain', note: 'The iron grows on hot days: the tower can be 15 cm taller in summer than in winter.', cum: 0.92, cover: 0.38, fall: 'rain', rate: 0.6, wet: 1, wind: 6, col: [0.42, 0.46, 0.5] },
      { id: 'storm', name: 'Thunderstorm', note: 'Lightning strikes the tower about five times a year.', cum: 1, cover: 0.55, fall: 'rain', rate: 1, wet: 1, bolt: 1, wind: 14, col: [0.24, 0.27, 0.32] },
      { id: 'sunset', name: 'Sunset', note: 'Painters give it a new coat about every seven years, by hand. That takes 60 tonnes of paint.', wind: 2, high: 0.7, cum: 0.3, at: 20.2 },
      { ...NIGHT, name: 'Night lights', note: 'After dark the tower glows gold. Twenty thousand lamps sparkle for five minutes every hour.' },
    ],
    temp: swing(15, 5),
    places: [
      { id: 'top', name: 'Go up to the top', x: 0, z: -53.5, look: [Math.PI, -0.22], note: 'You are 276 m up. When it opened in 1889 this was the tallest thing people had ever built. Many Parisians hated it.' },
      { id: 'under', name: 'Under the arches', x: 0, z: -18, low: true, look: [0, 0.75], note: 'It is made of 18,000 pieces of iron and 2.5 million rivets, and was up in just over two years.' },
      { id: 'bridge', name: 'Bridge over the Seine', x: 0, z: -230, note: 'The river has linked the city to the sea for over 2,000 years.' },
      { id: 'lawn', name: 'Long lawn', x: 0, z: 480, look: [0, 0.22], note: 'The Champ de Mars was once a training ground for soldiers. In 1783 one of the first hydrogen balloons took off here.' },
    ],
  },
  {
    ...EARTH, id: 'greatwall', day: [10, 12], site: 'Great Wall of China', caption: 'The Great Wall of China near Beijing, following the ridges of the hills', lat: 40.43, lon: 116.57, kind: 'wall', build: 'wall', hour: 14.2, yaw: -2.05, pitch: 0.05, start: [16, 9.5], rocks: 0.15, green: 0.9,
    air: { ...EARTH_AIR, fog: 0.00026, fogH: 300 }, pal: { ...EARTH_PAL, dust: [0.42, 0.34, 0.22], soil: [0.32, 0.25, 0.16], strataA: [0.32, 0.28, 0.23], strataB: [0.48, 0.43, 0.36], rock: [0.42, 0.39, 0.34] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'You cannot see the wall from the Moon. It is long, but only as wide as a small road.', wind: 5, cum: 0.35 },
      { id: 'mist', name: 'Sea of clouds', note: 'After rain, mist fills the valleys and only the towers stand clear.', mist: 0.9, wind: 1, high: 0.3, at: 7.2 },
      { id: 'snow', at: 10, day: [1, 18], name: 'Snow', note: 'Soldiers kept watch here in winter at minus 20 degrees.', fall: 'snow', rate: 0.8, frost: 0.95, cum: 0.85, cover: 0.3, wind: 4 },
      { id: 'sunset', name: 'Sunset', note: 'Smoke by day and fire by night carried a warning from tower to tower, faster than a horse.', wind: 3, high: 0.6, cum: 0.25, at: 17.1 }, NIGHT,
    ],
    mistY: -46, temp: swing(12, 7),
    places: [
      { id: 'tower', name: 'Next watchtower', x: -168, z: 0, wall: true, note: 'Soldiers slept, cooked and stored weapons in these towers.' },
      { id: 'high', name: 'High point', x: -620, z: 0, wall: true, note: 'All walls of all ages together were measured at over 21,000 km. Most of what you see here is from the Ming dynasty, 400 to 600 years old.' },
      { id: 'other', name: 'The other way', x: 470, z: 0, wall: true, note: 'The builders mixed sticky rice into the mortar. It is one reason why the wall still stands.' },
    ],
  },
  {
    ...EARTH, id: 'machupicchu', day: [6, 21], site: 'Machu Picchu', caption: 'Machu Picchu in Peru, a city of the Inca on a mountain ridge, 2,430 m high', lat: -13.163, lon: 287.455, kind: 'machu', build: 'machu', hour: 9.2, yaw: 0.12, pitch: 0.03, start: [2, -30], rocks: 0.1, green: 1, mistY: -190,
    air: { ...EARTH_AIR, zenith: [0.055, 0.155, 0.42], fog: 0.0001 }, pal: { ...EARTH_PAL, dust: [0.36, 0.31, 0.20], soil: [0.27, 0.22, 0.14], strataA: [0.28, 0.27, 0.24], strataB: [0.45, 0.44, 0.40], rock: [0.42, 0.41, 0.38] },
    weather: [
      { id: 'clear', name: 'Clear', note: 'The dry season, from May to September, is the best time to come.', wind: 3, cum: 0.45 },
      { id: 'clouds', name: 'City in the clouds', note: 'On many mornings clouds rise from the river valley, 450 m below, and swallow the city.', mist: 1, wind: 1, high: 0.3, at: 7.4 },
      { id: 'rain', day: [2, 5], name: 'Rain', note: 'It gets almost 2,000 mm of rain a year. More than half of the building work is hidden below ground, to drain the water.', cum: 0.95, cover: 0.42, fall: 'rain', rate: 0.8, wet: 1, wind: 5, col: [0.44, 0.48, 0.52] }, NIGHT,
    ],
    temp: swing(14, 5),
    places: [
      { id: 'houses', name: 'Between the houses', x: 54.5, z: -110, look: [0.15, 0.05], note: 'Stones were cut to fit so well that they needed no mortar. In an earthquake they move, and then settle back.' },
      { id: 'stone', name: 'Stone of the Sun', x: -84, z: -190, note: 'The Intihuatana. Priests are thought to have used it to follow the Sun through the year.' },
      { id: 'terrace', name: 'Terraces', x: 108, z: 60, look: [-0.6, -0.12], note: 'Steps cut into the hill held warm soil for maize and potatoes, and kept the slope from sliding away.' },
      { id: 'llamas', name: 'Llamas', x: 0, z: -34, note: 'Llamas still keep the grass short. The Inca had no horses and no wheels for carts.' },
    ],
  },
  {
    ...EARTH, id: 'colosseum', pave: [1, 230, 0, -110], day: [5, 2], site: 'Colosseum', caption: 'The Colosseum in Rome, Italy, opened in the year 80', lat: 41.89, lon: 12.492, kind: 'rome', build: 'rome', hour: 16.3, yaw: 0.08, pitch: 0.14, start: [-14, 30], rocks: 0.05, green: 1,
    air: { ...EARTH_AIR, horizon: [0.54, 0.66, 0.80] }, pal: { ...EARTH_PAL, dust: [0.56, 0.48, 0.38], soil: [0.44, 0.37, 0.29] },
    weather: [
      { id: 'clear', name: 'Sunny', note: 'Sailors once pulled a giant cloth roof over the seats to give shade.', wind: 3, cum: 0.3 },
      { id: 'rain', name: 'Rain', note: 'The holes in the stone are where people dug out the iron clamps in the Middle Ages.', cum: 0.92, cover: 0.38, fall: 'rain', rate: 0.7, wet: 1, wind: 6, col: [0.4, 0.44, 0.48] },
      { id: 'sunset', name: 'Sunset', note: 'One side fell in a great earthquake in 1349. Its stones went into churches and palaces.', wind: 2, high: 0.6, cum: 0.3, at: 19.2 }, NIGHT,
    ],
    temp: swing(18, 6),
    places: [
      { id: 'arena', name: 'Into the arena', x: 0, z: -130, look: [0.5, 0.12], note: 'Fifty thousand people or more looked down on this floor. Lifts hidden below it brought up animals and scenery.' },
      { id: 'arch', name: 'Arch of Constantine', x: -84, z: -4, note: 'Built in 315 to celebrate a victory, with parts taken from older monuments.' },
      { id: 'high', name: 'The tall side', x: 20, z: -240, note: 'Here all four floors still stand, 48 m high. Each of the 80 entrances had a number, just like a stadium today.' },
    ],
  },
  {
    ...EARTH, id: 'rapanui', day: [12, 20], site: 'Easter Island', caption: 'Rapa Nui, or Easter Island, one of the loneliest inhabited places on Earth', lat: -27.126, lon: 250.723, kind: 'moai', build: 'moai', hour: 8.0, yaw: 0.1, pitch: 0.04, start: [4, -26], rocks: 0.25, green: 1, liquid: 0, sea: [0.012, 0.07, 0.11],
    pal: { ...EARTH_PAL, dust: [0.38, 0.30, 0.19], soil: [0.28, 0.21, 0.14], dark: [0.12, 0.10, 0.085], strataA: [0.13, 0.12, 0.115], strataB: [0.24, 0.21, 0.19], rock: [0.2, 0.185, 0.17] },
    weather: [
      { id: 'clear', name: 'Trade-wind clouds', note: 'The nearest neighbours live 2,000 km away.', wind: 6, cum: 0.5 },
      { id: 'dawn', name: 'Dawn', note: 'These fifteen look inland, over the village they were meant to protect.', wind: 3, high: 0.5, cum: 0.35, at: 6.4 },
      { id: 'rain', name: 'Shower', note: 'Rain comes suddenly and is soon over.', cum: 0.9, cover: 0.32, fall: 'rain', rate: 0.8, wet: 1, wind: 9, col: [0.42, 0.47, 0.52] }, NIGHT,
    ],
    temp: swing(23, 3),
    places: [
      { id: 'ahu', name: 'The fifteen', x: 0, z: -50, note: 'A tsunami knocked them all down in 1960. They were put back with a crane in the 1990s.' },
      { id: 'quarry', name: 'The quarry', x: -392, z: 560, look: [1.45, 0.06], note: 'Almost all of the island’s 1,000 or so statues were carved from the rock of this volcano. Many never left. Their bodies are hidden in the earth.' },
      { id: 'coast', name: 'Cliff edge', x: -120, z: -78, look: [-1.2, 0], note: 'People came here by canoe about 800 years ago, finding their way by stars, waves and birds.' },
    ],
  },
  {
    ...EARTH, id: 'antarctica', site: 'Antarctica', caption: 'Ross Island in Antarctica, below the volcano Erebus', lat: -77.6, lon: 166.7, kind: 'ross', build: 'pole', hour: 9, yaw: 0.35, pitch: 0.02, rocks: 0.08,
    air: { ...EARTH_AIR, zenith: [0.06, 0.18, 0.46], horizon: [0.56, 0.68, 0.84], coverFog: 0.035, coverH: 300, coverCol: [0.78, 0.82, 0.88] },
    pal: { dust: [0.84, 0.89, 0.95], soil: [0.76, 0.83, 0.91], dark: [0.42, 0.44, 0.47], strataA: [0.2, 0.19, 0.19], strataB: [0.46, 0.45, 0.45], duneA: [0.72, 0.80, 0.90], duneB: [0.87, 0.92, 0.97], rock: [0.24, 0.22, 0.22] },
    plumes: [{ x: -1500, z: -3050, h: 700, w: 420, umbrella: false, color: [0.42, 0.45, 0.5] }],
    weather: [
      { id: 'clear', name: 'Midnight Sun', note: 'In summer the Sun circles the sky for months without setting.', wind: 4, high: 0.25, noon: 0.55 },
      { id: 'aurora', name: 'Winter aurora', note: 'In winter the Sun stays down for about four months, and the southern lights dance overhead.', aurora: 1, wind: 2, noon: -0.17 },
      { id: 'blizzard', name: 'Blizzard', note: 'The windiest continent. In a whiteout you may not see your own hand at the end of your arm.', cover: 1, wind: 26, fall: 'snow', rate: 1 },
    ],
    temp: swing(-19, 3),
    places: [
      { id: 'flags', name: 'Flags and globe', x: 0, z: -5, note: 'The mirror ball copies the one at the South Pole. By treaty, Antarctica belongs to no country, and is kept for peace and science.' },
      { id: 'hut', name: 'Research hut', x: 12, z: -16, note: 'About 1,000 people stay on the continent through the winter, and 4,000 or more in summer.' },
      { id: 'erebus', name: 'View of Erebus', x: -420, z: -760, note: 'Mount Erebus is the southernmost active volcano, 3,794 m high, with a lake of glowing lava inside.' },
    ],
  },
  {
    ...EARTH, id: 'cape', day: [4, 18], site: 'Launch pad', caption: 'Cape Canaveral in Florida, where Apollo 11 left for the Moon', lat: 28.6, lon: 279.4, kind: 'cape', build: 'cape', hour: 8.1, yaw: 0.05, pitch: 0.12, rocks: 0.02, green: 1, liquid: 0, sea: [0.012, 0.055, 0.075],
    air: { ...EARTH_AIR, horizon: [0.52, 0.66, 0.82] }, pal: { ...EARTH_PAL, dust: [0.54, 0.49, 0.40], soil: [0.44, 0.39, 0.31] },
    weather: [
      { id: 'clear', name: 'Good to go', note: 'Rockets need calm wind, no thick cloud and no lightning anywhere near.', wind: 4, cum: 0.4 },
      { id: 'storm', name: 'Thunderstorm', note: 'Central Florida gets more lightning than almost anywhere else in the United States. The tall masts protect the rocket.', cum: 1, cover: 0.55, fall: 'rain', rate: 1, wet: 1, bolt: 1, wind: 14, col: [0.26, 0.3, 0.35] },
      { id: 'dawn', name: 'Dawn', note: 'A launch just before sunrise can light up the sky for hundreds of kilometres.', high: 0.6, cum: 0.2, wind: 2, at: 6.7 }, NIGHT,
    ],
    temp: swing(22, 5),
    places: [
      { id: 'pad', name: 'Pad', x: 0, z: -104, note: 'The rocket is made up for this journey. It is about as tall as a 22-floor building, like many of today’s real rockets.' },
      { id: 'vab', name: 'Assembly building', x: -930, z: 760, note: 'Based on NASA’s Vehicle Assembly Building, 160 m high. It is so big that clouds can form inside.' },
      { id: 'beach', name: 'Atlantic beach', x: 372, z: 40, note: 'Rockets fly east over the sea, so that Earth’s spin gives them a free push of about 1,470 km/h.' },
    ],
  },
];

export const WORLDS: World[] = [
  ...EARTHLY,
  {
    ...MARS, id: 'jezero', site: 'Jezero Crater', caption: 'Jezero Crater, a lake about 3.5 billion years ago', lat: 18.44, lon: 77.45, kind: 'jezero', hour: 16.1, yaw: -0.42, rocks: 1,
    prop: { file: 'perseverance', name: 'Perseverance', x: 7.5, z: -10.5, yaw: 2.35, r: 1.9, tracks: true },
    weather: [CLEAR, ICE, STORM], temp: swing(-52, 27),
    places: [
      { id: 'delta', name: 'Delta front', x: -470, z: -390, note: 'A river built these layers in a lake. The rover drilled rock from this delta to look for signs of ancient life.' },
      { id: 'butte', name: 'Butte', x: -130, z: -660, note: 'A leftover block of the delta, cut off as wind and water wore the rest away.' },
      { id: 'dunes', name: 'Dune field', x: 290, z: -720, note: 'Wind still moves dunes on Mars, usually less than a metre a year.' },
      { id: 'crater', name: 'Crater', x: 425, z: 270, note: 'With little weather to erase them, craters here last for billions of years.' },
      { id: 'prop', name: 'Perseverance', x: 3.3, z: -6, note: 'The rover has explored Jezero since February 2021.' },
    ],
  },
  {
    ...MARS, id: 'gale', site: 'Gale Crater', caption: 'Gale Crater and Mount Sharp, explored by Curiosity since 2012', lat: -4.6, lon: 137.44, kind: 'gale', hour: 9.2, yaw: 3.0, rocks: 1.15,
    weather: [CLEAR, ICE, STORM], temp: swing(-40, 36),
    places: [
      { id: 'sharp', name: 'Foot of Mount Sharp', x: 60, z: 560, note: 'The real mountain rises about 5 km. Its lowest layers are mudstone, laid down in a long-lived lake.' },
      { id: 'dunes', name: 'Dark dunes', x: -430, z: 330, note: 'The Bagnold dunes were the first active dunes studied up close on another planet.' },
      { id: 'bench', name: 'Layered bench', x: 330, z: 1010, note: 'Curiosity found carbon-based molecules in 3-billion-year-old mudstone here in Gale.' },
    ],
  },
  {
    ...MARS, id: 'olympus', site: 'Olympus Mons summit', caption: 'The rim of Olympus Mons, the tallest volcano known, about 22 km high', lat: 18.35, lon: 226.9, kind: 'olympus', hour: 7.4, yaw: 0.15, rocks: 0.7,
    air: { ...MARS_AIR, zenith: [0.13, 0.085, 0.062], horizon: [0.52, 0.34, 0.215], zenithLow: [0.03, 0.024, 0.03], horizonLow: [0.27, 0.165, 0.13], fog: 0.00007, coverFog: 0.03 },
    pal: { ...MARS_PAL, dust: [0.43, 0.25, 0.15], soil: [0.25, 0.14, 0.09] },
    weather: [
      { ...CLEAR, note: 'At this height the air is about ten times thinner than on the plains, so the sky is much darker.', devils: false },
      { id: 'frost', name: 'Morning frost', note: 'Water frost on this summit was reported in 2024. It is thinner than a hair and gone soon after sunrise.', frost: 1, high: 0.35, wind: 3 },
      { ...ICE, note: 'Water-ice clouds often gather around the great volcanoes.' },
    ],
    temp: swing(-78, 34),
    places: [
      { id: 'base', name: 'Go to the foot of the volcano', x: 0, z: 0, to: 'olympus-base', note: '' },
      { id: 'rim', name: 'Caldera rim', x: 0, z: -178, note: 'The summit caldera is about 80 km across and up to 3 km deep. It formed when emptied magma chambers collapsed.' },
      { id: 'terrace', name: 'Collapse terrace', x: 180, z: -400, note: 'Six overlapping pits show that the summit collapsed again and again.' },
      { id: 'flow', name: 'Lava plain', x: -420, z: 420, note: 'The slopes are so gentle, about 5 degrees, that the volcano’s edge lies beyond the horizon.' },
    ],
  },
  {
    ...MARS, id: 'olympus-base', site: 'Olympus Mons base', caption: 'The foot of Olympus Mons. This cliff rings the volcano, and in places it is 8 km high', lat: 23.6, lon: 226.5, kind: 'olympusbase', hour: 15.4, yaw: 3.0, rocks: 1.1,
    weather: [
      { ...CLEAR, note: 'From down here you cannot see the summit. It is about 300 km away, and the mountain curves away with the planet.' },
      { ...ICE, name: 'Volcano clouds', note: 'As air climbs the volcano it cools, and thin clouds of water ice form over the slopes.', high: 1 },
      STORM,
    ],
    temp: swing(-55, 30),
    places: [
      { id: 'climb', name: 'Go up to the summit', x: 0, z: 0, to: 'olympus', note: '' },
      { id: 'scarp', name: 'Foot of the great cliff', x: 60, z: 1450, note: 'Nobody is sure how this cliff formed. The edges of the volcano may have slid away under their own weight.' },
      { id: 'flow', name: 'Lava flow', x: -700, z: 640, note: 'Runny lava poured over the cliff and spread across the plain, building the volcano layer by layer.' },
      { id: 'channel', name: 'Lava channel', x: 640, z: 420, note: 'The youngest flows on Olympus Mons may be only a few million years old, so it might not be extinct.' },
      { id: 'blocks', name: 'Fallen blocks', x: 720, z: 1330, note: 'Rocks as big as houses have rolled down from the cliff.' },
    ],
  },
  {
    ...MARS, id: 'marineris', site: 'Valles Marineris', caption: 'Valles Marineris, a canyon system 4,000 km long', lat: -13.5, lon: 298.5, kind: 'marineris', hour: 8.1, yaw: -1.15, rocks: 1.2,
    weather: [
      CLEAR,
      { id: 'fog', name: 'Morning mist', note: 'Orbiters have photographed low, bright haze filling these canyons in the morning.', mist: 1, high: 0.3, wind: 1 },
      STORM,
    ],
    temp: swing(-45, 32),
    places: [
      { id: 'wall', name: 'Canyon wall', x: 120, z: -1480, note: 'In places the real walls are 7 km high, about four times as deep as the Grand Canyon.' },
      { id: 'slide', name: 'Landslide', x: -620, z: 900, note: 'Huge landslides ran out for tens of kilometres across the canyon floor.' },
      { id: 'dunes', name: 'Floor dunes', x: 560, z: 230, note: 'Dark sand on the canyon floor comes from volcanic rock.' },
    ],
  },
  {
    ...MARS, id: 'chryse', site: 'Chryse Planitia', caption: 'Chryse Planitia, where Viking 1 made the first long-lived landing on Mars in 1976', lat: 22.27, lon: 312.05, kind: 'chryse', hour: 17.1, yaw: 0.5, rocks: 1.9,
    prop: { file: 'viking', name: 'Viking 1', x: -7, z: -9, yaw: 0.6, r: 2, size: 3 },
    weather: [CLEAR, ICE, STORM], temp: swing(-58, 26),
    places: [
      { id: 'prop', name: 'Viking 1', x: -3, z: -4.5, note: 'It worked for more than six years, and took the first clear photographs from the surface.' },
      { id: 'drift', name: 'Sand drifts', x: 250, z: -300, note: 'Viking’s first pictures showed drifts like these between the rocks.' },
    ],
  },
  {
    ...MARS, id: 'pole', site: 'North Pole', caption: 'The north polar cap, layers of water ice and dust up to 3 km thick', lat: 86.5, lon: 20, kind: 'pole', hour: 12, yaw: -0.7, rocks: 0.12,
    air: { ...MARS_AIR, fog: 0.0002, coverFog: 0.02, coverCol: [0.42, 0.33, 0.28] },
    pal: { ...MARS_PAL, dust: [0.56, 0.53, 0.52], soil: [0.47, 0.415, 0.39], dark: [0.4, 0.28, 0.21], strataA: [0.34, 0.2, 0.14], strataB: [0.56, 0.5, 0.47], duneA: [0.4, 0.35, 0.33], duneB: [0.58, 0.55, 0.54], rock: [0.3, 0.2, 0.15] },
    weather: [
      { ...CLEAR, devils: false, noon: 0.45, note: 'In summer the Sun circles here without setting, and the bright ice is water.' },
      { id: 'co2', name: 'Dry-ice snow', note: 'In the dark of winter it snows carbon dioxide. It is the only place known where this happens.', fall: 'co2', rate: 1, cover: 0.3, frost: 0.7, wind: 3, noon: -0.03 },
      { ...ICE, name: 'Polar hood', note: 'In autumn and winter a hood of ice clouds covers the pole.', high: 1, cover: 0.1, noon: 0.1 },
    ],
    temp: swing(-85, 6),
    places: [
      { id: 'scarp', name: 'Layered scarp', x: -240, z: -330, note: 'Each band records an older climate, a little like tree rings.' },
      { id: 'trough', name: 'Spiral trough', x: 420, z: 520, note: 'Cold winds sliding off the cap carved troughs that spiral around the pole.' },
    ],
  },
  {
    id: 'tranquility', body: 'moon', site: 'Tranquility Base', caption: 'Tranquility Base, where people first walked on another world, 20 July 1969', lat: 0.674, lon: 23.473, gravity: 1.62, kind: 'moon',
    solarDay: 29.530589, hour: 8.1, yaw: 0.35, air: null, sun: { radius: 0.0052, power: 5.2, color: [1, 0.98, 0.95] }, fill: 0.05, giant: { body: 'earth', name: 'Earth', deg: 1.9 }, rocks: 0.75, tempOf: 'Ground',
    pal: { dust: [0.31, 0.298, 0.282], soil: [0.225, 0.216, 0.205], dark: [0.12, 0.116, 0.112], strataA: [0.2, 0.192, 0.184], strataB: [0.32, 0.305, 0.29], duneA: [0.21, 0.2, 0.192], duneB: [0.29, 0.278, 0.265], rock: [0.31, 0.298, 0.284] },
    prop: { file: 'apollo_lm', name: 'Lunar module', x: -8, z: -13, yaw: 0.4, r: 3.4, size: 9.4 },
    weather: [{ id: 'none', name: 'No air, no weather', note: 'With no air there is no sound, no haze and no wind. Shadows are almost black, and by day the sunlit ground is too bright for your eyes to see stars.' }],
    temp: (h) => (h > 6 && h < 18 ? -20 + 140 * Math.pow(Math.max(0, Math.sin(((h - 6) / 12) * Math.PI)), 0.6) : -150 - 20 * (((h + 6) % 24) / 12)),
    places: [
      { id: 'prop', name: 'Lunar module', x: -2.5, z: -5.5, note: 'The Eagle’s lower half is still standing here. This model shows it before lift-off.' },
      { id: 'crater', name: 'Little West crater', x: 118, z: 30, note: 'Neil Armstrong ran out to a crater like this one just before the walk ended.' },
      { id: 'ridge', name: 'Crater field', x: -420, z: -260, note: 'With no wind or rain, footprints here can last for millions of years.' },
    ],
  },
  {
    id: 'beta', body: 'venus', site: 'Venera 13 site', caption: 'The plains of Venus, where Venera 13 worked for 127 minutes in 1982', lat: -7.5, lon: 303.5, gravity: 8.87, kind: 'venus',
    solarDay: 116.75, retro: true, hour: 11, yaw: -0.5, sun: { radius: 0.0064, power: 0.5, color: [1, 0.72, 0.4] }, fill: 1.7, rocks: 1.3, slabs: 1, tempOf: 'Air',
    air: { zenith: [0.75, 0.42, 0.14], horizon: [0.85, 0.5, 0.19], zenithLow: [0.3, 0.14, 0.05], horizonLow: [0.4, 0.2, 0.07], glow: [0.8, 0.5, 0.2], glowK: 0, fog: 0.0005, fogH: 30000, coverFog: 0.00042, coverH: 40000, coverCol: [0.78, 0.415, 0.125], base: 1 },
    pal: { dust: [0.24, 0.18, 0.13], soil: [0.17, 0.125, 0.09], dark: [0.085, 0.066, 0.052], strataA: [0.13, 0.098, 0.072], strataB: [0.25, 0.19, 0.135], duneA: [0.15, 0.11, 0.08], duneB: [0.23, 0.17, 0.12], rock: [0.17, 0.128, 0.095] },
    weather: [{ id: 'haze', name: 'Permanent overcast', note: 'Clouds never clear. Sulfuric acid rain falls inside them, but evaporates far above the ground, so it never rains here. Wind at the surface is only about 1 m/s.', wind: 1 }],
    temp: () => 465,
    places: [
      { id: 'slabs', name: 'Basalt slabs', x: 60, z: -80, note: 'Venera 13 and 14 photographed flat, cracked slabs of volcanic rock like these.' },
      { id: 'volcano', name: 'Lava ridge', x: -900, z: -1500, note: 'Elsewhere on Venus, radar images show that a vent on Maat Mons changed shape in 1991, a sign of a recent eruption.' },
    ],
  },
  {
    id: 'ligeia', body: 'titan', site: 'Ligeia Mare', caption: 'The shore of Ligeia Mare, a sea of liquid methane on Titan', lat: 78, lon: 111, gravity: 1.35, kind: 'titan',
    solarDay: 15.945, hour: 10.5, yaw: 0.1, sun: { radius: 0.0005, power: 0.35, color: [1, 0.75, 0.45] }, fill: 0.95, rocks: 0.9, liquid: -1.2, tempOf: 'Air',
    air: { zenith: [0.42, 0.25, 0.08], horizon: [0.5, 0.31, 0.11], zenithLow: [0.12, 0.065, 0.025], horizonLow: [0.18, 0.1, 0.035], glow: [0.5, 0.35, 0.15], glowK: 0, fog: 0.0003, fogH: 20000, coverFog: 0.00038, coverH: 20000, coverCol: [0.45, 0.262, 0.082], base: 1 },
    pal: { dust: [0.36, 0.26, 0.15], soil: [0.25, 0.175, 0.1], dark: [0.07, 0.05, 0.034], strataA: [0.14, 0.098, 0.062], strataB: [0.34, 0.25, 0.155], duneA: [0.08, 0.055, 0.035], duneB: [0.14, 0.095, 0.058], rock: [0.42, 0.33, 0.22] },
    weather: [
      { id: 'haze', name: 'Calm haze', note: 'The orange haze is made of carbon compounds. The air is thicker than Earth’s, and very still.', wind: 0.5 },
      { id: 'rain', name: 'Methane rain', note: 'Drops up to about a centimetre wide drift down at 1.6 m/s, as slowly as snow falls on Earth.', fall: 'methane', rate: 1, wind: 1 },
    ],
    temp: () => -181,
    places: [
      { id: 'shore', name: 'Methane shore', x: 0, z: -12, note: 'Titan is the only other world known to have seas on its surface today. Here water ice is as hard as rock.' },
      { id: 'channel', name: 'River channel', x: 340, z: 260, note: 'Huygens landed on Titan in 2005 and saw rounded pebbles and channels cut by flowing liquid.' },
    ],
  },
  {
    id: 'caloris', body: 'mercury', site: 'Caloris Basin', caption: 'Caloris Basin on Mercury, a crater 1,550 km wide', lat: 30.5, lon: 170.2, gravity: 3.7, kind: 'mercury',
    solarDay: 175.94, hour: 8.2, yaw: 0.9, air: null, sun: { radius: 0.0121, power: 5.6, color: [1, 0.97, 0.92] }, fill: 0.05, rocks: 0.5, tempOf: 'Ground',
    pal: { dust: [0.25, 0.222, 0.195], soil: [0.175, 0.155, 0.138], dark: [0.09, 0.08, 0.074], strataA: [0.15, 0.134, 0.12], strataB: [0.27, 0.242, 0.215], duneA: [0.34, 0.33, 0.33], duneB: [0.42, 0.42, 0.43], rock: [0.24, 0.215, 0.19] },
    weather: [{ id: 'none', name: 'No weather', note: 'There is almost no air to hold heat. Noon can reach 430 °C, and the long night falls to −180 °C. The Sun looks up to three times as wide as from Earth.' }],
    temp: (h) => (h > 6 && h < 18 ? -60 + 470 * Math.pow(Math.max(0, Math.sin(((h - 6) / 12) * Math.PI)), 0.55) : -160 - 20 * (((h + 6) % 24) / 12)),
    places: [
      { id: 'hollows', name: 'Hollows', x: -380, z: -300, note: 'Bright, shallow pits found only on Mercury. Something in the rock seems to be turning to gas and escaping.' },
      { id: 'scarp', name: 'Wrinkle cliff', x: 560, z: -620, note: 'Mercury is shrinking as its iron core cools, and its crust wrinkles like the skin of an old apple.' },
      { id: 'crater', name: 'Fresh crater', x: 330, z: 380, note: 'With no wind or rain, a crater can look new for hundreds of millions of years.' },
    ],
  },
  {
    id: 'loki', body: 'io', site: 'Loki Patera', caption: 'Loki Patera on Io, the largest lava lake known', lat: 13, lon: 51.2, gravity: 1.8, kind: 'io',
    solarDay: 1.7699, hour: 7.9, yaw: 1.05, pitch: 0.4, air: null, sun: { radius: 0.00095, power: 3.6, color: [1, 0.97, 0.92] }, fill: 0.09, rocks: 0.7, hot: true, tempOf: 'Ground', giant: { body: 'jupiter', name: 'Jupiter', deg: 19.5 },
    pal: { dust: [0.7, 0.53, 0.2], soil: [0.55, 0.36, 0.12], dark: [0.19, 0.12, 0.07], strataA: [0.2, 0.13, 0.08], strataB: [0.56, 0.46, 0.22], duneA: [0.035, 0.028, 0.026], duneB: [0.06, 0.046, 0.04], rock: [0.3, 0.21, 0.12] },
    plumes: [{ x: 2100, z: -5200, h: 2300, w: 2100, umbrella: true, color: [0.72, 0.78, 1] }],
    weather: [{ id: 'none', name: 'Sulfur frost', note: 'Io has only a trace of air, made by its volcanoes. The yellow and white ground is coated with sulfur and frozen sulfur dioxide.' }],
    temp: () => -130,
    places: [
      { id: 'shore', name: 'Lava shore', x: -40, z: -176, note: 'The real lake is about 200 km wide. Its crust sinks and is replaced in waves, every year or two.' },
      { id: 'cliff', name: 'Sulfur cliffs', x: 760, z: 420, note: 'Io’s mountains are not volcanoes. They are blocks of crust pushed up, and some are taller than Everest.' },
      { id: 'vent', name: 'Fresh lava flow', x: -520, z: 260, note: 'Jupiter’s gravity squeezes and stretches Io on every lap. That friction melts its insides.' },
    ],
  },
  {
    id: 'conamara', body: 'europa', site: 'Conamara Chaos', caption: 'Conamara Chaos on Europa, broken ice above a hidden ocean', lat: 9.7, lon: 87.3, gravity: 1.31, kind: 'europa',
    solarDay: 3.5541, hour: 8.3, yaw: 1.3, air: null, sun: { radius: 0.00095, power: 3.5, color: [1, 0.98, 0.95] }, fill: 0.12, rocks: 0.5, tempOf: 'Ground', giant: { body: 'jupiter', name: 'Jupiter', deg: 12.2 },
    pal: { dust: [0.72, 0.74, 0.76], soil: [0.6, 0.63, 0.67], dark: [0.36, 0.33, 0.33], strataA: [0.42, 0.47, 0.54], strataB: [0.76, 0.79, 0.83], duneA: [0.36, 0.17, 0.09], duneB: [0.56, 0.36, 0.25], rock: [0.66, 0.7, 0.75] },
    weather: [{ id: 'none', name: 'No weather', note: 'There is almost no air. Jupiter’s radiation is so strong here that a person without shielding would get a deadly dose in a day.' }],
    temp: () => -160,
    places: [
      { id: 'raft', name: 'Ice raft', x: 240, z: -330, note: 'Slabs of ice broke, drifted and froze in again, like pack ice in the Arctic.' },
      { id: 'ridge', name: 'Double ridge', x: -430, z: -160, note: 'Ridges like these run for hundreds of kilometres. The reddish stain is probably salt from below.' },
      { id: 'matrix', name: 'Frozen slush', x: 60, z: 470, note: 'Under the ice there is probably an ocean with about twice as much water as all of Earth’s. Europa Clipper arrives in 2030 to study it.' },
    ],
  },
  {
    id: 'tiger', body: 'enceladus', site: 'Tiger stripes', caption: 'The tiger stripes of Enceladus, where an ocean sprays into space', lat: -80, lon: 325, gravity: 0.113, kind: 'enceladus',
    solarDay: 1.3702, hour: 14.5, yaw: 0.2, air: null, sun: { radius: 0.0006, power: 3.1, color: [1, 0.98, 0.95] }, fill: 0.16, rocks: 0.9, tempOf: 'Ground', giant: { body: 'saturn', name: 'Saturn', deg: 29.3 },
    pal: { dust: [0.84, 0.87, 0.9], soil: [0.74, 0.79, 0.84], dark: [0.5, 0.58, 0.66], strataA: [0.5, 0.63, 0.74], strataB: [0.85, 0.9, 0.94], duneA: [0.4, 0.62, 0.72], duneB: [0.58, 0.78, 0.84], rock: [0.8, 0.86, 0.91] },
    plumes: [{ x: -260, z: -706, h: 1900, w: 300, umbrella: false, color: [0.85, 0.93, 1] }, { x: 170, z: -771, h: 1500, w: 240, umbrella: false, color: [0.85, 0.93, 1] }, { x: 700, z: -785, h: 2300, w: 380, umbrella: false, color: [0.85, 0.93, 1] }, { x: -1100, z: -610, h: 1700, w: 280, umbrella: false, color: [0.85, 0.93, 1] }],
    weather: [
      { id: 'jets', name: 'Ice jets', note: 'More than 100 jets blast water vapour and ice grains out of these cracks. Cassini flew through them and found salt and organic compounds.' },
      { id: 'snow', name: 'Falling ice', note: 'Most grains fall back as very fine snow, but far more slowly than this: the layer grows by less than a millimetre a year.', fall: 'co2', rate: 0.7 },
    ],
    temp: () => -190,
    places: [
      { id: 'crack', name: 'Edge of the crack', x: 0, z: -664, note: 'The real cracks are about 130 km long and 500 m deep. Inside they are more than 100 °C warmer than the ice around them.' },
      { id: 'boulders', name: 'Ice boulders', x: 420, z: 180, note: 'Gravity is so weak here that a jump could carry you over a house, and take about half a minute.' },
    ],
  },
  {
    id: 'sputnik', body: 'pluto', site: 'Sputnik Planitia', caption: 'Sputnik Planitia on Pluto, a glacier of frozen nitrogen', lat: 11, lon: 170, gravity: 0.62, kind: 'pluto',
    solarDay: 6.3873, hour: 15.2, yaw: 1.2, sun: { radius: 0.0009, power: 2.6, color: [1, 0.96, 0.9] }, fill: 0.34, rocks: 0.35, tempOf: 'Ground', dark: true,
    air: { zenith: [0.006, 0.009, 0.017], horizon: [0.075, 0.115, 0.19], zenithLow: [0.004, 0.006, 0.013], horizonLow: [0.06, 0.1, 0.19], glow: [0.25, 0.42, 0.8], glowK: 0.6, fog: 0.00002, fogH: 900, coverFog: 0.00002, coverH: 900, coverCol: [0.1, 0.15, 0.25], base: 0 },
    pal: { dust: [0.72, 0.65, 0.56], soil: [0.6, 0.51, 0.42], dark: [0.24, 0.13, 0.085], strataA: [0.44, 0.38, 0.34], strataB: [0.76, 0.73, 0.7], duneA: [0.66, 0.6, 0.53], duneB: [0.8, 0.76, 0.7], rock: [0.66, 0.67, 0.7] },
    weather: [{ id: 'haze', name: 'Blue haze', note: 'New Horizons saw about 20 thin layers of blue haze. The air is about 100,000 times thinner than Earth’s, so stars show by day.' }],
    temp: () => -230,
    places: [
      { id: 'cells', name: 'Ice cells', x: 260, z: 330, note: 'The nitrogen ice slowly turns over, like soup simmering for hundreds of thousands of years. Each cell is tens of kilometres wide in reality.' },
      { id: 'mountains', name: 'Water-ice mountains', x: -1250, z: -420, note: 'Peaks up to 3.5 km high. At −230 °C, water ice is as strong as rock.' },
      { id: 'pits', name: 'Pits', x: 480, z: -420, note: 'Holes left where nitrogen ice turned straight into gas.' },
    ],
  },
];
WORLDS.push(...more(MARS, CLEAR, STORM, ICE)); WORLDS.push(...earth3(EARTH, NIGHT), ...space3(MARS, CLEAR, STORM, ICE, WORLDS.find((w) => w.id === 'tycho')!, WORLDS.find((w) => w.id === 'maxwell')!));
export const worldById = (id: string) => (WORLDS.find((w) => w.id === id) ?? ALIENS.find((w) => w.id === id))!;

/** Marked points on the globes. Those with a `world` can be visited. */
export interface Pin { body: string; name: string; lat: number; lon: number; note: string; world?: string }
/** Imagined ground on real planets of other stars. They have their own list, since they are not on any globe here. */
export const ALIENS: World[] = alien3();
export const PINS: Pin[] = [
  ...WORLDS.map((w) => ({ body: w.body, name: w.site, lat: w.lat, lon: w.lon, note: `${w.caption}.`, world: w.id })),
  { body: 'mars', name: 'Hellas basin', lat: -42.4, lon: 70.5, note: 'One of the largest impact craters known: about 2,300 km wide and 7 km deep.' },
  { body: 'mars', name: 'Syrtis Major', lat: 8.4, lon: 69.5, note: 'The first feature ever drawn on another planet, sketched by Christiaan Huygens in 1659.' },
  { body: 'mars', name: 'Gusev Crater', lat: -14.57, lon: 175.47, note: 'Spirit explored here from 2004 to 2010, and found traces of ancient hot springs.' },
  { body: 'mars', name: 'Elysium Planitia', lat: 4.5, lon: 135.62, note: 'InSight listened here for marsquakes, and recorded more than 1,300.' },
  { body: 'mars', name: 'Utopia Planitia', lat: 25.07, lon: 109.93, note: 'China’s Zhurong rover landed here in 2021. Viking 2 landed in the same plain in 1976.' },
  { body: 'mars', name: 'Phoenix site', lat: 68.22, lon: 234.25, note: 'Phoenix dug up water ice here in 2008, and saw snow falling from the clouds.' },
  { body: 'moon', name: 'Apollo 17', lat: 20.19, lon: 30.77, note: 'The last people to walk on the Moon left from here in December 1972.' },
  { body: 'moon', name: 'South pole', lat: -89, lon: 0, note: 'Craters here never see the Sun, and hold water ice.' },
  { body: 'mars', name: 'Arsia Mons', lat: -8.35, lon: 239.9, note: 'One of three great volcanoes in a row. A cloud up to 1,800 km long often stretches from it in spring.' },
  { body: 'mars', name: 'Argyre basin', lat: -49.7, lon: 316, note: 'An impact basin 1,800 km wide, ringed by mountains.' },
  { body: 'mars', name: 'South polar cap', lat: -86, lon: 0, note: 'Water ice with a skin of dry ice that lasts all year.' },
  { body: 'moon', name: 'Copernicus', lat: 9.62, lon: 339.92, note: 'A crater 93 km wide with terraced walls. You can see it with binoculars.' },
  { body: 'moon', name: 'Sea of Serenity', lat: 28, lon: 17.5, note: 'The dark “seas” are plains of old lava, not water.' },
  { body: 'moon', name: 'Chandrayaan-3', lat: -69.37, lon: 32.32, note: 'India landed here in August 2023, the first landing near the lunar south pole.' },
  { body: 'moon', name: 'Aitken basin', lat: -53, lon: 191, note: 'The far side’s giant scar, about 2,500 km wide. Chang’e 6 brought back rock from it in 2024.' },
  { body: 'mercury', name: 'Rachmaninoff', lat: 27.6, lon: 57.4, note: 'A double-ringed crater 290 km wide, with young lava on its floor.' },
  { body: 'mercury', name: 'Kuiper crater', lat: -11.3, lon: 328.7, note: 'One of the brightest and freshest craters on Mercury.' },
  { body: 'mercury', name: 'North pole ice', lat: 87, lon: 0, note: 'Water ice survives in craters here that sunlight never reaches, on the planet nearest the Sun.' },
  { body: 'venus', name: 'Maat Mons', lat: 0.5, lon: 194.6, note: 'The highest volcano on Venus, about 8 km tall. Radar images show that a vent here changed shape in 1991.' },
  { body: 'venus', name: 'Aphrodite Terra', lat: -5.8, lon: 104.8, note: 'A highland about as large as Africa.' },
  { body: 'venus', name: 'Baltis Vallis', lat: 37.3, lon: 161.4, note: 'The longest channel known in the solar system, about 6,800 km. Lava probably carved it.' },
  { body: 'earth', name: 'Dhaka', lat: 23.81, lon: 90.41, note: 'One of the largest cities on Earth, on the plains of the Ganges delta.' },
  { body: 'earth', name: 'Mariana Trench', lat: 11.35, lon: 142.2, note: 'The deepest place in the ocean, about 10.9 km down. Everest would fit inside.' },
  { body: 'earth', name: 'Sahara', lat: 23, lon: 13, note: 'The largest hot desert. It was green, with lakes, about 6,000 years ago.' },
  { body: 'earth', name: 'Amazon', lat: -4, lon: 298, note: 'The largest rainforest, home to about one in ten known species.' },
  { body: 'earth', name: 'Great Barrier Reef', lat: -18, lon: 147.5, note: 'The largest structure made by living things. It can be seen from orbit.' },
  { body: 'earth', name: 'Kilauea', lat: 19.41, lon: 204.7, note: 'One of the most active volcanoes on Earth.' },
  { body: 'earth', name: 'South Pole', lat: -89.5, lon: 0, note: 'People live here all year, on ice about 2,700 m thick.' },
  { body: 'jupiter', name: 'Great Red Spot', lat: -21, lon: 311, note: 'A storm wider than Earth that has raged for at least 190 years. It is slowly shrinking.' },
  { body: 'jupiter', name: 'North polar cyclones', lat: 84, lon: 60, note: 'Juno found eight cyclones packed in a ring around a ninth.' },
  { body: 'jupiter', name: 'Equatorial zone', lat: 2, lon: 40, note: 'Pale ammonia clouds, blown by jet winds of about 360 km/h.' },
  { body: 'saturn', name: 'The Hexagon', lat: 78, lon: 0, note: 'A six-sided jet stream around the north pole. Each side is longer than Earth is wide.' },
  { body: 'saturn', name: 'Great storm of 2010', lat: 35, lon: 90, note: 'A storm erupted here that wrapped all the way around the planet. Such giants come about every 30 years.' },
  { body: 'uranus', name: 'North polar cap', lat: 80, lon: 0, note: 'Uranus lies on its side, so each pole gets about 42 years of sunlight, then 42 years of night.' },
  { body: 'neptune', name: 'Great Dark Spot', lat: -16, lon: 15, note: 'A storm the size of Earth, seen by Voyager 2 in 1989. By 1994 it had vanished.' },
  { body: 'neptune', name: 'Fastest winds', lat: -22, lon: 120, note: 'Winds here reach about 2,000 km/h, the fastest known on any planet of ours.' },
  { body: 'pluto', name: 'Tombaugh Regio', lat: 0, lon: 190, note: 'Pluto’s “heart”, named after Clyde Tombaugh, who found Pluto in 1930.' },
  { body: 'pluto', name: 'Wright Mons', lat: -22, lon: 173, note: 'A mountain with a deep hole in the top. It is probably a volcano that erupted ice.' },
  { body: 'pluto', name: 'Belton Regio', lat: -8, lon: 110, note: 'A dark region the length of a continent, stained red by compounds that sunlight makes from methane.' },
  { body: 'io', name: 'Pele', lat: -18.7, lon: 104.7, note: 'A volcano with a red ring as wide as Alaska. Its plume can rise 300 km.' },
  { body: 'io', name: 'Tvashtar', lat: 62.8, lon: 236.5, note: 'New Horizons filmed this volcano erupting in 2007.' },
  { body: 'io', name: 'Prometheus', lat: -1.5, lon: 206, note: 'Its plume was there on every visit since 1979, like a fountain that never stops.' },
  { body: 'europa', name: 'Pwyll crater', lat: -25.2, lon: 88.6, note: 'A young crater that splashed bright, clean ice for more than 1,000 km.' },
  { body: 'europa', name: 'Tyre', lat: 33.6, lon: 213.4, note: 'Rings around an old impact show that the ice was thin or soft enough to flow.' },
  { body: 'ganymede', name: 'Galileo Regio', lat: 35.6, lon: 222, note: 'A dark, ancient plain as wide as the United States.' },
  { body: 'ganymede', name: 'Osiris', lat: -38, lon: 193.7, note: 'A crater with bright rays of fresh ice.' },
  { body: 'callisto', name: 'Valhalla', lat: 14.7, lon: 304, note: 'The largest set of impact rings known, about 3,800 km across.' },
  { body: 'enceladus', name: 'Samarkand Sulci', lat: 30, lon: 30, note: 'Old, cratered ice beside younger ice that has been pulled and folded.' },
  { body: 'mimas', name: 'Herschel crater', lat: -1.4, lon: 248.2, note: 'A third as wide as Mimas itself. A slightly bigger hit could have broken the moon apart.' },
  { body: 'tethys', name: 'Odysseus crater', lat: 32.8, lon: 231.1, note: '445 km wide, on a moon only 1,060 km wide.' },
  { body: 'dione', name: 'Bright cliffs', lat: -10, lon: 70, note: 'Pale streaks that turned out to be walls of clean ice hundreds of metres high.' },
  { body: 'rhea', name: 'Inktomi crater', lat: -14.1, lon: 247.9, note: 'A young crater with a splash of bright ice around it.' },
  { body: 'iapetus', name: 'Equatorial ridge', lat: 0, lon: 200, note: 'A wall of mountains up to 20 km high along the equator. It makes the moon look like a walnut.' },
  { body: 'iapetus', name: 'Dark side', lat: 0, lon: 270, note: 'One half is as black as coal, the other as white as snow.' },
  { body: 'miranda', name: 'Verona Rupes', lat: -18.3, lon: 347.8, note: 'Perhaps the tallest cliff in the solar system, up to about 20 km. A fall would last around 12 minutes.' },
  { body: 'titania', name: 'Messina Chasmata', lat: -33.3, lon: 25, note: 'A canyon about 1,500 km long.' },
  { body: 'phobos', name: 'Stickney crater', lat: 1, lon: 311, note: 'Nine kilometres wide, on a moon only 22 km wide. The hit nearly broke Phobos apart.' },
  { body: 'charon', name: 'Mordor Macula', lat: 75, lon: 0, note: 'A red cap made of gas that escaped from Pluto and froze here.' },
  { body: 'titan', name: 'Kraken Mare', lat: 68, lon: 50, note: 'Titan’s largest sea of methane, larger than the Caspian Sea.' },
  { body: 'titan', name: 'Xanadu', lat: -10, lon: 260, note: 'A bright highland as large as Australia.' },
  { body: 'titan', name: 'Huygens site', lat: -10.6, lon: 167.7, note: 'The most distant landing ever made, by the Huygens probe in January 2005.' },
];

for (const w of WORLDS) for (const p of w.places) if (p.wall) p.z = wallZ(p.x);
