// Vertical profiles for the descents. Heights in km. On the giant planets, 0 km is where the
// pressure is 1 bar, because there is no ground. Values are rounded from published reference
// atmospheres (VIRA for Venus, the Galileo probe for Jupiter, Huygens for Titan) and, deep in
// Saturn, Uranus and Neptune, from models.
import type { RGB } from './worlds';

export interface Layer { name: string; note: string; lo: number; hi: number; dens: number; cover: number; freq: number; col: RGB; storm?: number }
export interface Profile {
  from: number; to: number; secs: number;
  unit: number; // km per shader unit
  table: [number, number, number][]; // km, bar, °C
  layers: Layer[];
  sky: RGB; haze: RGB; hazeH: number; hazeK: number; deep: RGB; low: RGB;
  floor: 'none' | 'ocean' | 'land';
  floorCol: RGB;
  flash: number; rain?: number;
  tint?: RGB; // colour of the darker belts
  end: string;
}

export const PROFILES: Record<string, Profile> = {
  venus: {
    from: 96, to: 3, secs: 20, unit: 3,
    table: [[100, 0.00003, -112], [90, 0.00037, -104], [80, 0.0048, -76], [70, 0.037, -43], [60, 0.236, -10], [50, 1.07, 75], [40, 3.5, 143], [30, 9.85, 222], [20, 22.5, 306], [10, 47.4, 385], [0, 92.1, 462]],
    layers: [
      { name: 'Upper clouds', note: 'Droplets of sulfuric acid. They circle the whole planet in about four days.', lo: 57, hi: 70, dens: 0.75, cover: 0.62, freq: 0.05, col: [1, 0.9, 0.66] },
      { name: 'Lower clouds', note: 'The thickest layer. Acid rain falls from here, then evaporates in the heat below.', lo: 47, hi: 53, dens: 1.2, cover: 0.68, freq: 0.07, col: [1, 0.78, 0.45] },
    ],
    sky: [0.75, 0.62, 0.42], haze: [0.95, 0.66, 0.32], hazeH: 18, hazeK: 0.02, deep: [0.62, 0.33, 0.1], low: [0.78, 0.43, 0.14], tint: [1, 0.82, 0.55], floor: 'land', floorCol: [0.2, 0.12, 0.06], flash: 0,
    end: 'Below the clouds, the air is clear and hot enough to melt lead',
  },
  earth: {
    from: 105, to: 0.55, secs: 24, unit: 1,
    table: [[105, 0.0000002, -60], [90, 0.0000018, -86], [75, 0.00002, -65], [60, 0.0002, -26], [50, 0.0008, -2], [30, 0.012, -46], [20, 0.055, -56], [12, 0.194, -56], [10, 0.265, -50], [5, 0.54, -17], [0, 1.013, 15]],
    layers: [
      { name: 'Cirrus', note: 'Thin streaks of ice crystals, higher than most airliners fly.', lo: 9.4, hi: 11, dens: 0.16, cover: 0.45, freq: 0.055, col: [1, 1, 1] },
      { name: 'Storm clouds', note: 'Rising warm, wet air. One large storm cloud can hold more than a million tonnes of water.', lo: 1.4, hi: 7.6, dens: 1.5, cover: 0.52, freq: 0.1, col: [1, 1, 1], storm: 1 },
    ],
    sky: [0.16, 0.36, 0.8], haze: [0.5, 0.68, 0.92], hazeH: 7, hazeK: 0.012, deep: [0.03, 0.09, 0.14], low: [0.34, 0.42, 0.5], floor: 'ocean', floorCol: [0.012, 0.05, 0.075], flash: 1, rain: 1,
    end: 'Rain over the open ocean, the only liquid-water ocean on any planet’s surface',
  },
  earthland: {
    from: 105, to: 1.1, secs: 22, unit: 1,
    table: [[105, 0.0000002, -60], [90, 0.0000018, -86], [75, 0.00002, -65], [60, 0.0002, -26], [50, 0.0008, -2], [30, 0.012, -46], [20, 0.055, -56], [12, 0.194, -56], [10, 0.265, -50], [5, 0.54, -17], [0, 1.013, 15]],
    layers: [
      { name: 'Cirrus', note: 'Thin streaks of ice crystals, higher than most airliners fly.', lo: 9.4, hi: 11, dens: 0.2, cover: 0.42, freq: 0.06, col: [1, 1, 1] },
      { name: 'Towering clouds', note: 'Warm air rises from the ground, and turns to cloud where it is cool enough.', lo: 1.7, hi: 6.2, dens: 1.1, cover: 0.44, freq: 0.115, col: [1, 1, 1] },
    ],
    sky: [0.16, 0.36, 0.8], haze: [0.5, 0.68, 0.92], hazeH: 7, hazeK: 0.012, deep: [0.34, 0.3, 0.22], low: [0.5, 0.56, 0.6], floor: 'land', floorCol: [0.2, 0.17, 0.1], flash: 0,
    end: 'Solid ground ahead',
  },
  mars: {
    from: 90, to: 2.2, secs: 18, unit: 2,
    table: [[70, 0.00001, -135], [50, 0.0001, -125], [30, 0.0006, -95], [10, 0.0027, -72], [0, 0.0065, -50]],
    layers: [{ name: 'Water-ice clouds', note: 'Wispy, like cirrus on Earth. Mars has too little water for thick clouds.', lo: 18, hi: 25, dens: 0.17, cover: 0.44, freq: 0.05, col: [0.95, 0.95, 1] }],
    sky: [0.52, 0.33, 0.2], haze: [0.78, 0.52, 0.33], hazeH: 10, hazeK: 0.014, deep: [0.5, 0.3, 0.18], low: [0.78, 0.53, 0.34], floor: 'land', floorCol: [0.33, 0.165, 0.085], flash: 0,
    end: '',
  },
  jupiter: {
    from: 170, to: -33, secs: 24, unit: 8,
    table: [[170, 0.001, -105], [100, 0.01, -120], [50, 0.1, -163], [0, 1, -108], [-50, 5, -8], [-90, 10, 62], [-132, 22, 153]],
    layers: [
      { name: 'Ammonia clouds', note: 'The white and tan bands seen from Earth are the tops of these ammonia-ice clouds.', lo: 2, hi: 26, dens: 0.95, cover: 0.55, freq: 0.045, col: [1, 0.9, 0.76] },
      { name: 'Ammonium hydrosulfide clouds', note: 'Compounds of sulfur here may help to colour Jupiter brown and orange.', lo: -30, hi: -12, dens: 1.0, cover: 0.5, freq: 0.05, col: [0.86, 0.56, 0.32] },
      { name: 'Water clouds', note: 'Towering thunderstorms start here. Jupiter’s lightning can be far stronger than Earth’s.', lo: -66, hi: -40, dens: 1.35, cover: 0.55, freq: 0.045, col: [0.74, 0.66, 0.62], storm: 1 },
    ],
    sky: [0.42, 0.46, 0.55], haze: [0.8, 0.62, 0.44], hazeH: 42, hazeK: 0.006, deep: [0.16, 0.075, 0.035], low: [0.5, 0.3, 0.17], tint: [0.98, 0.56, 0.3], floor: 'none', floorCol: [0, 0, 0], flash: 1,
    end: 'Lightning flickers in the water clouds below. There is no ground, only thicker, hotter gas',
  },
  saturn: {
    from: 260, to: -108, secs: 24, unit: 14,
    table: [[260, 0.002, -140], [90, 0.1, -188], [0, 1, -139], [-100, 5, -50], [-160, 10, -3], [-200, 14, 25]],
    layers: [
      { name: 'Ammonia clouds', note: 'A deep golden haze lies above them, which hides Saturn’s bands.', lo: -20, hi: 24, dens: 0.85, cover: 0.58, freq: 0.05, col: [1, 0.9, 0.66] },
      { name: 'Ammonium hydrosulfide clouds', note: 'Saturn’s weaker gravity spreads its cloud layers farther apart than Jupiter’s.', lo: -96, hi: -58, dens: 0.95, cover: 0.52, freq: 0.05, col: [0.84, 0.64, 0.38] },
      { name: 'Water clouds', note: 'Every 20 to 30 years, a giant storm rises from here and can circle the planet.', lo: -178, hi: -134, dens: 1.3, cover: 0.56, freq: 0.045, col: [0.72, 0.62, 0.5], storm: 1 },
    ],
    sky: [0.5, 0.48, 0.44], haze: [0.92, 0.77, 0.5], hazeH: 85, hazeK: 0.0065, deep: [0.17, 0.1, 0.045], low: [0.55, 0.4, 0.22], tint: [0.98, 0.76, 0.45], floor: 'none', floorCol: [0, 0, 0], flash: 1,
    end: 'The water clouds lie below. There is no ground to land on, only rising pressure',
  },
  uranus: {
    from: 190, to: -15, secs: 21, unit: 8,
    table: [[190, 0.001, -180], [50, 0.1, -220], [0, 1, -197], [-30, 2.3, -172], [-62, 4.7, -145]],
    layers: [
      { name: 'Methane clouds', note: 'Methane gas absorbs red light, which leaves the pale blue-green colour.', lo: -10, hi: 4, dens: 0.4, cover: 0.48, freq: 0.05, col: [0.9, 1, 1] },
      { name: 'Hydrogen sulfide clouds', note: 'This is the gas that smells of rotten eggs. It was confirmed in the clouds here in 2018.', lo: -52, hi: -26, dens: 1.05, cover: 0.58, freq: 0.05, col: [0.72, 0.9, 0.86] },
    ],
    sky: [0.36, 0.66, 0.74], haze: [0.56, 0.84, 0.87], hazeH: 60, hazeK: 0.011, deep: [0.05, 0.17, 0.2], low: [0.22, 0.46, 0.5], floor: 'none', floorCol: [0, 0, 0], flash: 0,
    end: 'Below lies a hot, dense fluid of water, methane and ammonia',
  },
  neptune: {
    from: 190, to: -4, secs: 21, unit: 8,
    table: [[190, 0.001, -150], [50, 0.1, -221], [0, 1, -201], [-35, 3, -168], [-66, 5.5, -140]],
    layers: [
      { name: 'Methane-ice cirrus', note: 'Bright streaks that cast shadows on the clouds far below. Voyager 2 photographed them in 1989.', lo: 30, hi: 42, dens: 0.3, cover: 0.44, freq: 0.045, col: [1, 1, 1] },
      { name: 'Hydrogen sulfide clouds', note: 'Neptune’s winds reach about 2,000 km/h, the fastest measured on any planet.', lo: -56, hi: -24, dens: 1.1, cover: 0.57, freq: 0.05, col: [0.52, 0.68, 0.95] },
    ],
    sky: [0.14, 0.32, 0.78], haze: [0.3, 0.52, 0.92], hazeH: 60, hazeK: 0.009, deep: [0.015, 0.05, 0.17], low: [0.1, 0.22, 0.5], floor: 'none', floorCol: [0, 0, 0], flash: 0,
    end: 'Deeper still, the pressure may be high enough to make diamonds from carbon',
  },
  titan: {
    from: 240, to: 3, secs: 18, unit: 5,
    table: [[240, 0.0002, -100], [150, 0.0025, -98], [100, 0.01, -130], [70, 0.045, -190], [40, 0.2, -203], [20, 0.62, -198], [10, 0.95, -189], [0, 1.47, -179]],
    layers: [{ name: 'Methane clouds', note: 'Clouds of methane, which rains, runs in rivers and fills seas, as water does on Earth.', lo: 14, hi: 30, dens: 0.6, cover: 0.52, freq: 0.055, col: [0.95, 0.78, 0.5] }],
    sky: [0.5, 0.33, 0.13], haze: [0.72, 0.45, 0.16], hazeH: 62, hazeK: 0.024, deep: [0.3, 0.17, 0.05], low: [0.47, 0.28, 0.09], floor: 'land', floorCol: [0.13, 0.08, 0.035], flash: 0,
    end: '',
  },
};
export function readTable(t: [number, number, number][], h: number): { bar: number; temp: number } {
  let i = 0;
  while (i < t.length - 2 && h < t[i + 1][0]) i++;
  const k = Math.min(1, Math.max(0, (t[i][0] - h) / (t[i][0] - t[i + 1][0])));
  return { bar: Math.exp(Math.log(t[i][1]) + (Math.log(t[i + 1][1]) - Math.log(t[i][1])) * k), temp: t[i][2] + (t[i + 1][2] - t[i][2]) * k };
}

/** The storeys of the air, from the top down: name, where it ends below (km), and one true thing about it. Heights are for the usual state; they move with the Sun and the seasons. */
export const AIRS: Record<string, [string, number, string][]> = {
  earth: [['Exosphere', 600, 'So thin that atoms rarely meet'], ['Thermosphere', 85, 'Northern lights and the space station'], ['Mesosphere', 50, 'Shooting stars burn up here'], ['Stratosphere', 12, 'The ozone layer stops harmful light'], ['Troposphere', 0, 'Nearly all weather and clouds']],
  mars: [['Exosphere', 200, 'Mars loses its air to space here'], ['Thermosphere', 100, 'Heated by the Sun, thin as a vacuum'], ['Mesosphere', 45, 'Cold enough to freeze carbon dioxide'], ['Troposphere', 0, 'Dust, thin ice clouds and wind']],
  venus: [['Thermosphere', 120, 'Hot by day, freezing by night'], ['Mesosphere', 70, 'Haze above the clouds'], ['Troposphere', 0, 'Acid clouds, then hot, heavy air']],
  jupiter: [['Thermosphere', 320, 'Hundreds of degrees hot, nobody is sure why'], ['Stratosphere', 50, 'Thin haze made by sunlight'], ['Troposphere', -3000, 'Three decks of cloud, and no ground']],
  saturn: [['Thermosphere', 450, 'Hot, and very thin'], ['Stratosphere', 90, 'A golden haze'], ['Troposphere', -3000, 'Three decks of cloud, and no ground']],
  uranus: [['Thermosphere', 4000, 'Reaches far out into space'], ['Stratosphere', 50, 'Thin haze of frozen gases'], ['Troposphere', -300, 'Methane ice, then smelly clouds']],
  neptune: [['Thermosphere', 4000, 'Strangely hot, so far from the Sun'], ['Stratosphere', 50, 'Thin haze of frozen gases'], ['Troposphere', -300, 'The fastest winds of any planet']],
  titan: [['Thermosphere', 600, 'Orange haze is born up here'], ['Mesosphere', 300, 'A thin blue layer of haze'], ['Stratosphere', 40, 'Thick orange haze'], ['Troposphere', 0, 'Methane clouds and rain']],
};
