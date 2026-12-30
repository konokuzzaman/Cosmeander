// Layers from the outside in: name, outer radius (km), colour, what it is.
// Rounded from published models. Values for the giant planets and most moons are uncertain.
export type LayerDef = [name: string, km: number, color: string, note: string];
export const INTERIORS: Record<string, { sure: string; layers: LayerDef[] }> = {
  sun: {
    sure: 'Measured with sound waves that ripple through the Sun',
    layers: [
      ['Convective zone', 695700, '#ff8a2a', 'Hot gas rises, cools and sinks, like boiling soup'],
      ['Radiative zone', 496000, '#ffc04a', 'Light takes many thousands of years to leak out'],
      ['Core', 174000, '#fff6d8', '15 million °C. Hydrogen fuses into helium here'],
    ],
  },
  mercury: {
    sure: 'From MESSENGER gravity and spin measurements',
    layers: [
      ['Crust and mantle', 2440, '#8f8375', 'Rock, only about 420 km thick'],
      ['Liquid iron core', 2020, '#e08a35', 'Makes a weak magnetic field'],
      ['Solid inner core', 1000, '#ffd58a', 'Iron. The whole core fills most of the planet'],
    ],
  },
  venus: {
    sure: 'Mostly a guess from its size. No seismometer has lasted there',
    layers: [
      ['Crust', 6052, '#a5794a', 'Volcanic rock, tens of km thick'],
      ['Mantle', 6015, '#b8502a', 'Hot, slowly flowing rock'],
      ['Core', 3200, '#ffb84d', 'Iron, perhaps still partly liquid'],
    ],
  },
  earth: {
    sure: 'Measured with earthquake waves',
    layers: [
      ['Crust', 6371, '#6f7f5c', '5 to 70 km thick. Everything we know lives on it'],
      ['Upper mantle', 6336, '#9c4a26', 'Rock that flows a few centimetres a year'],
      ['Lower mantle', 5711, '#c4551f', 'Hotter, denser rock, up to about 3,700 °C'],
      ['Outer core', 3480, '#ff9a2e', 'Liquid iron. Its motion makes our magnetic field'],
      ['Inner core', 1221, '#fff0b8', 'Solid iron, about as hot as the Sun’s surface'],
    ],
  },
  moon: {
    sure: 'From Apollo seismometers and the GRAIL spacecraft',
    layers: [
      ['Crust', 1737, '#a8a49c', 'About 40 km thick'],
      ['Mantle', 1697, '#7d6a58', 'Solid rock, with deep moonquakes'],
      ['Soft layer', 480, '#b5562c', 'Partly melted rock'],
      ['Outer core', 330, '#ff9a3a', 'Liquid iron'],
      ['Inner core', 250, '#ffe3a0', 'Solid iron'],
    ],
  },
  mars: {
    sure: 'From InSight, which recorded marsquakes from 2018 to 2022',
    layers: [
      ['Crust', 3390, '#b5653a', 'About 50 km thick on average'],
      ['Mantle', 3340, '#99401f', 'Solid rock'],
      ['Molten layer', 1825, '#d9652a', 'Melted rock wrapped around the core'],
      ['Liquid core', 1675, '#ffa83f', 'Iron with lighter elements such as sulfur'],
      ['Possible inner core', 610, '#ffe6a6', 'A 2025 study of marsquakes suggests it is solid'],
    ],
  },
  jupiter: {
    sure: 'From Juno gravity measurements, and models',
    layers: [
      ['Hydrogen and helium', 69911, '#c99b6d', 'Gas that thickens into liquid, with no surface'],
      ['Metallic hydrogen', 56000, '#7f93a8', 'Squeezed until it conducts electricity, like a metal'],
      ['Fuzzy core', 33000, '#d98a4a', 'Rock and ice dissolved in hydrogen, with no sharp edge'],
    ],
  },
  saturn: {
    sure: 'From ripples that its insides make in the rings',
    layers: [
      ['Hydrogen and helium', 58232, '#d9c08a', 'Helium rain may fall through the lower part'],
      ['Metallic hydrogen', 36000, '#8a97a6', 'Source of the magnetic field'],
      ['Fuzzy core', 33000, '#c98f55', 'Ice, rock and gas mixed across half the planet'],
    ],
  },
  uranus: {
    sure: 'Mostly models. Only Voyager 2 has visited, in 1986',
    layers: [
      ['Hydrogen, helium, methane', 25362, '#9fd8dd', 'The visible atmosphere'],
      ['Hot, dense fluid', 20300, '#3f86a3', 'Water, methane and ammonia under huge pressure'],
      ['Rocky core', 5100, '#c27a44', 'Probably rock and iron'],
    ],
  },
  neptune: {
    sure: 'Mostly models. Only Voyager 2 has visited, in 1989',
    layers: [
      ['Hydrogen, helium, methane', 24622, '#5b84e0', 'The visible atmosphere'],
      ['Hot, dense fluid', 20000, '#27519c', 'It may rain diamonds in here'],
      ['Rocky core', 7000, '#c4824d', 'About as heavy as Earth'],
    ],
  },
  pluto: {
    sure: 'Models based on New Horizons, 2015',
    layers: [
      ['Nitrogen and water ice', 1188, '#d8c6ae', 'Water ice is the bedrock, as hard as stone'],
      ['Possible ocean', 960, '#3d74a8', 'Liquid water may survive here'],
      ['Rocky core', 860, '#8a6242', 'Warmed by slow radioactive decay'],
    ],
  },
  io: {
    sure: 'From Galileo and Juno',
    layers: [
      ['Crust', 1822, '#d8c25a', 'Sulfur frost and lava'],
      ['Mantle', 1790, '#c4521f', 'Partly melted by the squeeze of Jupiter’s gravity'],
      ['Core', 900, '#ffbf55', 'Iron and iron sulfide'],
    ],
  },
  europa: {
    sure: 'From Galileo. Europa Clipper arrives in 2030',
    layers: [
      ['Ice shell', 1561, '#e2e6e8', 'Perhaps 15 to 30 km thick'],
      ['Salty ocean', 1536, '#2f78b5', 'Probably holds more water than all of Earth’s oceans'],
      ['Rocky mantle', 1440, '#8d6a4e', 'Sea-floor vents could feed life'],
      ['Core', 600, '#f0a040', 'Iron'],
    ],
  },
  ganymede: {
    sure: 'From Galileo and Hubble',
    layers: [
      ['Ice shell', 2634, '#b9aea2', 'About 150 km thick'],
      ['Ocean', 2484, '#2f6ea5', 'Salt water between layers of ice'],
      ['Dense ice', 2380, '#9fb8c6', 'Ice crushed into heavier forms'],
      ['Mantle', 1800, '#8a6242', 'Rock'],
      ['Core', 700, '#ffb24a', 'Liquid iron. The only moon with its own magnetic field'],
    ],
  },
  callisto: {
    sure: 'From Galileo',
    layers: [
      ['Ice and rock crust', 2410, '#7d7065', 'Hardly changed in 4 billion years'],
      ['Possible ocean', 2260, '#33699a', 'Thin, salty water'],
      ['Mixed ice and rock', 2240, '#917a63', 'It never got hot enough to separate'],
    ],
  },
  enceladus: {
    sure: 'From Cassini',
    layers: [
      ['Ice shell', 252, '#eef3f6', 'Thinnest at the south pole, where it cracks'],
      ['Global ocean', 231, '#2f80bd', 'Salt water that sprays into space'],
      ['Rocky core', 186, '#8c6b50', 'Loose, warm rock'],
    ],
  },
  titan: {
    sure: 'From Cassini. Newer work suggests slush in place of an open ocean',
    layers: [
      ['Ice shell', 2575, '#d6a55a', 'Covered in methane seas and dunes'],
      ['Ocean or slush', 2475, '#3a6f96', 'Water with ammonia or salt'],
      ['Dense ice', 2300, '#a9bcc4', 'High-pressure ice'],
      ['Rocky core', 2050, '#8a6646', 'Rock rich in water'],
    ],
  },
  triton: {
    sure: 'Models based on Voyager 2',
    layers: [
      ['Nitrogen ice crust', 1353, '#dccbc4', 'With dark geysers'],
      ['Possible ocean', 1200, '#39709c', 'Kept liquid by tides'],
      ['Rock and metal', 1000, '#8d674a', 'About two-thirds of its mass'],
    ],
  },
  ceres: {
    sure: 'From Dawn',
    layers: [
      ['Crust', 470, '#8b8781', 'Ice, salts and clay'],
      ['Muddy mantle', 430, '#6b5a4a', 'Rock with traces of salty water'],
    ],
  },
};
