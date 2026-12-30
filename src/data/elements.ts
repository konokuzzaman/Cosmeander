/** Where each element mostly comes from. First letter: main source, second: another important one. After Johnson (2019), simplified. */
export type Origin = 'b' | 'c' | 'l' | 'm' | 'w' | 'n' | 'd' | 'h';
export const ORIGINS: Record<Origin, { name: string; text: string; color: string; story?: string }> = {
  b: {
    name: 'The Big Bang',
    text: 'Made in the first 20 minutes of the universe.',
    color: '#6fa8ff',
    story: 'bigbang',
  },
  c: {
    name: 'Broken by cosmic rays',
    text: 'Fast particles in space hit larger atoms and chip pieces off.',
    color: '#8fe0e0',
  },
  l: {
    name: 'Dying small stars',
    text: 'Cooked slowly in stars like the Sun and blown out in their last years.',
    color: '#7ed49a',
    story: 'sunfuture',
  },
  m: {
    name: 'Exploding giant stars',
    text: 'Forged in stars more than eight times as heavy as the Sun, and thrown out when they explode.',
    color: '#f0a068',
    story: 'starlife',
  },
  w: {
    name: 'Exploding white dwarfs',
    text: 'The burnt-out core of a small star takes in gas from a neighbour until it blows up completely.',
    color: '#f3e08a',
  },
  n: {
    name: 'Crashing neutron stars',
    text: 'Made in seconds when two neutron stars merge, and perhaps in a few rare kinds of exploding stars.',
    color: '#c9a2ff',
    story: 'kilonova',
  },
  d: {
    name: 'Decay of heavier atoms',
    text: 'Too short-lived to last. New atoms keep forming as uranium and thorium slowly fall apart.',
    color: '#b89a8c',
  },
  h: {
    name: 'Made by people',
    text: 'Made in reactors and laboratories. Any that nature made here has long since decayed, apart from traces.',
    color: '#e88a9a',
  },
};
/** symbol|name|origins|group|period|fact. Groups 3 in periods 6 and 7 hold the two long rows, shown below. */
const RAW = `H|Hydrogen|b|1|1|Three out of four grams of all normal matter. Every one in your body is 13.8 billion years old.
He|Helium|bl|18|1|Found in the Sun 27 years before anyone found it on Earth. Ours comes from decaying rock underground.
Li|Lithium|lcb|1|2|One of only three elements that the Big Bang made. It holds the charge in your phone.
Be|Beryllium|c|2|2|Stars destroy it. The Webb telescope’s golden mirrors are made of it.
B|Boron|c|13|2|Makes glass that does not crack in the oven.
C|Carbon|lm|14|2|Made when three helium atoms meet in an old star. The basis of all known life.
N|Nitrogen|l|15|2|Most of the air you breathe, and nitrogen ice covers the heart of Pluto.
O|Oxygen|m|16|2|Two thirds of your weight. Nearly all of it was made in giant stars.
F|Fluorine|ml|17|2|So hungry for electrons that it sets water on fire. A little protects your teeth.
Ne|Neon|m|18|2|The fifth most common element in the universe, yet rare on Earth. It glows red-orange in signs.
Na|Sodium|m|1|3|Explodes in water. Joined with chlorine, it is table salt. Jupiter’s moon Io throws it into space.
Mg|Magnesium|m|2|3|Sits in the middle of every green leaf and in much of Earth’s mantle.
Al|Aluminium|m|13|3|Once worth more than gold. Now it makes planes and most of the space station.
Si|Silicon|mw|14|3|Sand, glass, computer chips and most of the rock under your feet.
P|Phosphorus|m|15|3|Part of your DNA and bones. It may be the scarcest of life’s ingredients in space.
S|Sulfur|mw|16|3|Paints Io yellow and makes the acid clouds of Venus.
Cl|Chlorine|m|17|3|Kills germs in water, and salts the seas.
Ar|Argon|mw|18|3|Nearly one hundredth of the air. It never joins with anything.
K|Potassium|m|1|4|Bananas have it, and it makes your nerves work. Its slow decay helps keep Earth warm inside.
Ca|Calcium|mw|2|4|Your bones hold about a kilogram of dust from exploded stars.
Sc|Scandium|m|3|4|Makes light, strong bicycle frames.
Ti|Titanium|mw|4|4|As strong as steel at half the weight. Used for spacecraft and new hips.
V|Vanadium|wm|5|4|Some sea animals have green blood full of it.
Cr|Chromium|wm|6|4|Makes steel stainless and rubies red.
Mn|Manganese|wm|7|4|Lies in lumps all over the deep sea floor.
Fe|Iron|wm|8|4|The end of the road for a star: fusing it gives no energy. It reddens Mars and your blood.
Co|Cobalt|wm|9|4|Gives glass its deep blue. Its glow lights up a supernova for months.
Ni|Nickel|wm|10|4|Together with iron it makes up Earth’s core and iron meteorites.
Cu|Copper|m|11|4|Carries the power in your walls. An octopus has blue blood because of it.
Zn|Zinc|m|12|4|Every cell in your body needs it.
Ga|Gallium|m|13|4|Melts in your hand, at 30 °C.
Ge|Germanium|m|14|4|Its place was left empty in the first table, and then it was found.
As|Arsenic|m|15|4|The poison of old crime stories. Now in some fast chips.
Se|Selenium|m|16|4|Named after the Moon, Selene in Greek.
Br|Bromine|m|17|4|One of only two elements that are liquid in a normal room.
Kr|Krypton|m|18|4|Nothing to do with Superman. A gas once used to define the metre.
Rb|Rubidium|ml|1|5|Keeps time in the clocks of navigation satellites.
Sr|Strontium|l|2|5|Colours fireworks red. Seen fresh from a neutron-star crash in 2017.
Y|Yttrium|l|3|5|Named after a Swedish village, Ytterby, that gave its name to four elements.
Zr|Zirconium|l|4|5|Its crystals, zircons, are the oldest bits of Earth: 4.4 billion years.
Nb|Niobium|l|5|5|Used in rocket nozzles and in the magnets of hospital scanners.
Mo|Molybdenum|ln|6|5|Helps some bacteria turn air into plant food.
Tc|Technetium|h|7|5|The lightest element with no stable form. Seen in old stars, which proved that stars make elements.
Ru|Ruthenium|nl|8|5|Hardens pen tips and electrical contacts.
Rh|Rhodium|n|9|5|Cleans the exhaust of cars. Often dearer than gold.
Pd|Palladium|nl|10|5|Can soak up 900 times its own volume of hydrogen.
Ag|Silver|n|11|5|The best of all metals at carrying electricity, and the best mirror.
Cd|Cadmium|ln|12|5|Gave painters bright yellow. It is poisonous.
In|Indium|nl|13|5|A thin layer of it makes your touch screen work.
Sn|Tin|ln|14|5|Mixed with copper it made bronze, and an age was named after that.
Sb|Antimony|nl|15|5|Used as eye make-up in ancient Egypt.
Te|Tellurium|n|16|5|Rarer than gold in Earth’s crust. Webb saw signs of it in a neutron-star crash in 2023.
I|Iodine|n|17|5|Your thyroid needs it. You carry something from a neutron-star crash in your neck.
Xe|Xenon|n|18|5|Pushes spacecraft gently in ion engines.
Cs|Caesium|n|1|6|Defines the second: 9,192,631,770 beats of its atom.
Ba|Barium|l|2|6|Colours fireworks green.
La|Lanthanum|l|L1|6|First of the rare earths, which are not really rare.
Ce|Cerium|l|L2|6|Makes the sparks in a lighter.
Pr|Praseodymium|ln|L3|6|Its name means green twin.
Nd|Neodymium|ln|L4|6|Makes the strongest magnets, as in headphones and wind turbines.
Pm|Promethium|h|L5|6|All of Earth’s crust holds less than a kilogram of it at any time.
Sm|Samarium|nl|L6|6|Helps to date Moon rocks.
Eu|Europium|n|L7|6|Glows red under ultraviolet light and protects euro notes. Astronomers use it to trace neutron-star crashes.
Gd|Gadolinium|n|L8|6|Makes body scans clearer.
Tb|Terbium|n|L9|6|Changes its length in a magnetic field.
Dy|Dysprosium|n|L10|6|Its name means hard to get.
Ho|Holmium|n|L11|6|The strongest magnetic atom there is.
Er|Erbium|n|L12|6|Boosts the light in the cables that carry the internet under the sea.
Tm|Thulium|n|L13|6|One of the rarest of the rare earths.
Yb|Ytterbium|nl|L14|6|The heart of clocks that would lose a second in the age of the universe.
Lu|Lutetium|n|L15|6|Tells the age of very old rocks.
Hf|Hafnium|ln|4|6|Showed that Earth’s core formed within some tens of millions of years.
Ta|Tantalum|nl|5|6|In nearly every phone, in tiny parts that store charge.
W|Tungsten|ln|6|6|Melts at 3,422 °C, higher than any other metal.
Re|Rhenium|n|7|6|Used in the hottest parts of jet engines. The last stable element to be found, in 1925.
Os|Osmium|n|8|6|The densest of all: a litre weighs over 22 kg.
Ir|Iridium|n|9|6|A thin layer of it around the world gave away the asteroid that killed the dinosaurs.
Pt|Platinum|n|10|6|Rarer than gold, and it does not tarnish.
Au|Gold|n|11|6|All the gold ever dug up would fit into a cube 22 metres wide.
Hg|Mercury|ln|12|6|The only metal that is liquid in a cold room. It is poisonous.
Tl|Thallium|ln|13|6|Tasteless and very poisonous.
Pb|Lead|ln|14|6|Where the decay of uranium ends. That tells us the age of Earth.
Bi|Bismuth|ln|15|6|Thought to be stable until 2003. Half of it lasts a billion times longer than the universe has.
Po|Polonium|d|16|6|Found by Marie Curie and named after Poland.
At|Astatine|d|17|6|Less than a gram exists in all of Earth’s crust.
Rn|Radon|d|18|6|A gas that seeps out of the ground into cellars.
Fr|Francium|d|1|7|Lasts about 22 minutes.
Ra|Radium|d|2|7|Once painted on watches to make them glow. It made the painters ill.
Ac|Actinium|d|A1|7|Glows blue in the dark.
Th|Thorium|n|A2|7|Its decay helps to keep Earth hot inside.
Pa|Protactinium|d|A3|7|So rare and dangerous that it has almost no use.
U|Uranium|n|A4|7|Half of it lasts 4.5 billion years, so half of Earth’s first uranium is still here.
Np|Neptunium|h|A5|7|Named after Neptune, the planet after Uranus.
Pu|Plutonium|h|A6|7|Powers the Voyager probes and the rovers Curiosity and Perseverance.
Am|Americium|h|A7|7|A speck of it works in many smoke detectors.
Cm|Curium|h|A8|7|Named after Marie and Pierre Curie. It feeds an instrument on the Mars rovers.
Bk|Berkelium|h|A9|7|Named after Berkeley in California.
Cf|Californium|h|A10|7|One gram costs many millions of dollars.
Es|Einsteinium|h|A11|7|Found in the fallout of the first hydrogen bomb.
Fm|Fermium|h|A12|7|Also from that bomb, and kept secret for years.
Md|Mendelevium|h|A13|7|Named after the man who drew the first good table of the elements.
No|Nobelium|h|A14|7|Three laboratories argued for years about who made it first.
Lr|Lawrencium|h|A15|7|Its longest-lived form lasts about half a day.
Rf|Rutherfordium|h|4|7|Named after the man who found the atomic nucleus.
Db|Dubnium|h|5|7|Named after Dubna, a research town in Russia.
Sg|Seaborgium|h|6|7|Named after Glenn Seaborg while he was still alive.
Bh|Bohrium|h|7|7|Named after Niels Bohr.
Hs|Hassium|h|8|7|Only a little over a hundred atoms have been seen in many experiments.
Mt|Meitnerium|h|9|7|Named after Lise Meitner, who explained nuclear fission.
Ds|Darmstadtium|h|10|7|Named after Darmstadt in Germany, where it was made.
Rg|Roentgenium|h|11|7|Sits under gold, and might look like silver.
Cn|Copernicium|h|12|7|Named after Copernicus. It may be a liquid.
Nh|Nihonium|h|13|7|The first element found in Asia, in Japan.
Fl|Flerovium|h|14|7|Close to an island of longer life that physicists hope to reach.
Mc|Moscovium|h|15|7|Lasts a fraction of a second.
Lv|Livermorium|h|16|7|Lasts a few hundredths of a second.
Ts|Tennessine|h|17|7|The newest to be found, in 2010.
Og|Oganesson|h|18|7|The heaviest of all. Only a handful of atoms have ever been made.`;
export interface Element {
  n: number;
  sym: string;
  name: string;
  from: Origin[];
  col: number;
  row: number;
  fact: string;
}
export const ELEMENTS: Element[] = RAW.split('\n').map((l, i) => {
  const [sym, name, from, g, p, fact] = l.split('|');
  const long = /^[LA]/.test(g);
  return {
    n: i + 1,
    sym,
    name,
    from: [...from] as Origin[],
    col: long ? 2 + Number(g.slice(1)) : Number(g),
    row: long ? (g[0] === 'L' ? 9 : 10) : Number(p),
    fact,
  };
});
/** Share by weight, in percent. */
export const MADE_OF: Record<string, { name: string; note: string; of: Record<string, number> }> = {
  you: {
    name: 'In your body',
    note: 'Share of your weight. The rest are traces.',
    of: {
      O: 65,
      C: 18.5,
      H: 9.5,
      N: 3.2,
      Ca: 1.5,
      P: 1,
      K: 0.4,
      S: 0.3,
      Na: 0.2,
      Cl: 0.2,
      Mg: 0.1,
      Fe: 0.006,
      Zn: 0.003,
      F: 0.004,
      Si: 0.002,
      Cu: 0.0001,
      I: 0.00002,
    },
  },
  earth: {
    name: 'In all of Earth',
    note: 'Share of Earth’s weight, core included. Partly worked out from meteorites.',
    of: {
      Fe: 32,
      O: 30,
      Si: 15,
      Mg: 14,
      S: 2.9,
      Ni: 1.8,
      Ca: 1.5,
      Al: 1.4,
      Cr: 0.5,
      Na: 0.2,
      P: 0.1,
      Mn: 0.1,
      C: 0.1,
      Co: 0.09,
      Ti: 0.08,
      K: 0.02,
    },
  },
  sun: {
    name: 'In the Sun',
    note: 'Share of weight at its surface.',
    of: {
      H: 73.8,
      He: 24.9,
      O: 0.57,
      C: 0.24,
      Ne: 0.13,
      Fe: 0.13,
      N: 0.07,
      Si: 0.07,
      Mg: 0.07,
      S: 0.03,
      Ar: 0.007,
      Ca: 0.006,
      Al: 0.006,
      Ni: 0.007,
      Na: 0.003,
    },
  },
};
