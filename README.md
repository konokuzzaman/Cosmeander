# Cosmeander

**Explore the universe, in your web browser.** Travel from the edge of the visible universe down to neutron stars, nebulae, planets and moons — fall through real clouds, walk famous places on Earth, drive a rover on Mars, dive under the sea, and fly on to other star systems.

🌐 **Live site:** https://cosmeander.vercel.app/ &nbsp;·&nbsp; *Beta*

![Cosmeander demo](docs/demo.gif)

Cosmeander is a free, open-source 3D space-exploration app built with TypeScript and three.js (WebGL). No sign-up, no ads — just open it and explore.

## Highlights

- **The whole journey:** edge of the universe → the Milky Way → the solar system → land on a world and walk around.
- **Real data:** 720,000 real stars (most measured by Gaia), live satellite pictures, real weather, and real earthquakes, floods, storms and fires on a 3D globe.
- **3D maps** of Earth and other worlds, from the round globe down to real mountains, with buildings and streets on Earth.
- **Fly a rocket** through the solar system and on to other star systems, with a first-person cockpit.
- **Walk and drive** on the Moon and Mars, visit famous places on Earth, go underwater, and fly a small plane through the clouds.
- **Deep space:** black holes of many kinds, nebulae, pulsars, a total eclipse, and a time machine from the Big Bang to the far future.
- **Stories and games:** real missions on their true paths, "escape the asteroids", and the night sky over any city on any date.

![More of Cosmeander: Moon rover, whales, plane, northern lights, dinosaurs, space station, nebula](docs/demo2.gif)

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```
npm install
npm run dev
```

`npm run build` writes the finished static site to `dist/`, which can be hosted anywhere.

### On Windows, just double-click

| File | What it does |
|---|---|
| `start.bat` | Starts the app and opens it in your normal browser. The simplest choice. |
| `start website (any browser).bat` | Builds the finished website and opens it with graphics that fit your computer. Good for PCs without a strong graphics card. |
| `start with strong GPU.bat` | Opens the app in its own window (Chrome, Brave or Edge) and asks Windows for the strong graphics card. Best for gaming laptops. |

All three need Node.js. The first start also downloads the needed packages, so it takes longer.

## Built with

TypeScript · [Vite](https://vite.dev) · [three.js](https://threejs.org) (WebGL2), plus the open data and assets listed in [Credits](#credits).

Cosmeander was built with the help of [Claude](https://claude.com) (Anthropic).

## Credits

This list is made by `tools/make_credits.py`. The app shows the same one under About, and all licence texts are in `public/licences.html`.

### Maps of planets and moons

- Sun, Mercury, Earth, Mars, Jupiter, Saturn with its rings, Uranus, Neptune and the detailed Moon: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed: made smaller, colours adjusted; the seas of Earth are drawn by us along coastlines of [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- Mercury: also NASA, Johns Hopkins APL, Carnegie Institution. Moon: also NASA’s Scientific Visualization Studio.
- Pluto, Charon, Phobos, Deimos and the moons of Jupiter, Saturn and Uranus: NASA/JPL-Caltech, from [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources).
- Moving continents: Merdith et al. 2021, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), by way of [PhanGrids](https://github.com/LewisAJones/PhanGrids). Changed: simplified to 20 blocks.
- Coastlines and borders: Natural Earth, by way of [world-atlas](https://github.com/topojson/world-atlas) (ISC licence).

### 3D map of Earth

- World photo: [EOxCloudless](https://cloudless.eox.at) by [EOX IT Services GmbH](https://eox.at) (Contains modified Copernicus Sentinel data 2024), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Only for use that earns no money. Changed: colours adjusted, and made finer from close up with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) by Xintao Wang and others (BSD 3-Clause).
- Sharper air photos, colours adjusted. USA: USDA and [USGS The National Map: Orthoimagery](https://www.usgs.gov/programs/national-geospatial-program/national-map). France: [IGN, BD ORTHO](https://www.ign.fr), [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/). Spain: PNOA, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) [scne.es](https://www.scne.es). Switzerland: © [swisstopo](https://www.swisstopo.admin.ch). Netherlands: [Beeldmateriaal.nl](https://www.beeldmateriaal.nl) by way of PDOK, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Japan: [Geospatial Information Authority of Japan, GSI Tiles](https://maps.gsi.go.jp/development/ichiran.html).
- Buildings, streets and names: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL), © [OpenMapTiles](https://openmaptiles.org/), served by [OpenFreeMap](https://openfreemap.org/). Search: [Photon](https://photon.komoot.io/) by komoot.
- Heights: [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen. ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736. Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017. Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich. Canada terrain data contains information licensed under the Open Government Licence – Canada. Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers. Global ETOPO1 terrain data: U.S. National Oceanic and Atmospheric Administration. Mexico terrain data source: INEGI, Continental relief, 2016. New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved). Norway terrain data © Kartverket. United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved. United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.
- Landmarks: texts from [Wikipedia](https://en.wikipedia.org), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), shortened. Each photo comes from [Wikimedia Commons](https://commons.wikimedia.org) and names its photographer and licence next to it.
- 3D maps of other worlds: [NASA Solar System Treks](https://trek.nasa.gov/).

### Live pictures and data

- Satellite pictures: [NASA GIBS and Worldview](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), part of NASA’s Earth Science Data and Information System; [NOAA](https://www.star.nesdis.noaa.gov/goes/); Himawari pictures from the Japan Meteorological Agency; [NASA EPIC](https://epic.gsfc.nasa.gov/); contains modified [EUMETSAT](https://view.eumetsat.int/) Meteosat data of the year shown.
- The Sun today: courtesy of [NASA/SDO](https://sdo.gsfc.nasa.gov/) and the AIA, EVE, and HMI science teams.
- Events: [USGS](https://earthquake.usgs.gov/), [Global Disaster Alert and Coordination System, GDACS](https://www.gdacs.org/), [NASA EONET](https://eonet.gsfc.nasa.gov/), [NASA NeoWs](https://api.nasa.gov/), [NOAA SWPC](https://www.swpc.noaa.gov/). Launches: [The Space Devs](https://thespacedevs.com/). Station: [Where the ISS at](https://wheretheiss.at/).
- Weather and rivers: [Weather data by Open-Meteo.com](https://open-meteo.com/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

### Stars, orbits and spacecraft

- Stars: HYG and AT-HYG databases by [David Nash](https://github.com/astronexus/HYG-Database), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Changed: stars were selected and packed. Our star files are shared under the same licence. This work has made use of data from the European Space Agency (ESA) mission [Gaia](https://www.cosmos.esa.int/gaia), processed by the Gaia [Data Processing and Analysis Consortium (DPAC)](https://www.cosmos.esa.int/web/gaia/dpac/consortium).
- Constellation figures: [d3-celestial](https://github.com/ofrohn/d3-celestial) by Olaf Frohn (BSD 3-Clause).
- Planets of other stars: [Open Exoplanet Catalogue](https://github.com/OpenExoplanetCatalogue/oec_tables) (MIT). This work has made use of the [NASA Exoplanet Archive](https://exoplanetarchive.ipac.caltech.edu/), operated by the California Institute of Technology under contract with NASA.
- Orbits and paths: NASA/JPL, [Horizons](https://ssd.jpl.nasa.gov/horizons/), and values of small moons by way of the [Celestia](https://github.com/CelestiaProject/CelestiaContent) project. Satellites: [CelesTrak](https://celestrak.org/), by way of [Stellarium](https://github.com/Stellarium/stellarium). Origin of the elements: simplified after Johnson (2019). Moon formula: after Jean Meeus.
- Models of the space station, the telescopes, probes and rovers, and the shapes of Victoria Crater and the Apollo 15 site: [NASA 3D Resources](https://github.com/nasa/NASA-3D-Resources). Changed: made lighter. The rocket, the cockpits, the suit and the rooms of the station are our own.

### Nature and animals

- Dinosaurs, all [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [“Brachiosaurus realistic”](https://sketchfab.com/3d-models/brachiosaurus-realistic-0846c18d1b0e4fdfba4e9c528ae5ecac) by Nazar Striletskyj; [“Tyrannosaurus rex – Animated”](https://sketchfab.com/3d-models/tyrannosaurus-rex-animated-3f39bdd3b5ee4e9494700c6addf51c23) and [“Male Pteranodon – Natural Locomotion Rig”](https://sketchfab.com/3d-models/male-pteranodon-natural-locomotion-rig-cfc9ae11a807447dbcaece3753ded59f) by Animal Animator, [animalanimator.com](https://animalanimator.com); [“Triceratops dinosaur”](https://sketchfab.com/3d-models/triceratops-dinosaur-87527079bad44917ab1b98a456b46c7e) by wojciechmiedziocha. By way of [danielkogan/draw](https://github.com/danielkogan/draw). Changed: reduced, given joints, slightly recoloured.
- Ground, plants, rocks and skies: [Poly Haven](https://polyhaven.com/) and [ambientCG](https://ambientcg.com/), [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
- Sounds, all [CC0](https://creativecommons.org/publicdomain/zero/1.0/), from [OpenGameArt](https://opengameart.org): isaiah658 (birds), Ylmir (rain), rubberduck (water, thunder), Luke.RUSTLTD (wind), TinyWorlds (forest), RandomMind (waves), PagDev (fire). Wind on Mars: NASA/JPL-Caltech/LANL/CNES/ISAE-Supaéro.
- The mammoth, the Great Sphinx, the calls of the animals, footsteps, rumble, crickets and cicadas were made for Cosmeander by its own scripts, without any outside recording or model.

### Code and fonts

- [three.js](https://threejs.org) and [meshoptimizer](https://github.com/zeux/meshoptimizer) (MIT). Sharpening after the idea of AMD FidelityFX Super Resolution 1 (MIT).
- Fonts: Hanken Grotesk and Martian Mono (SIL Open Font License 1.1).

### Please note

Cosmeander is free, has no ads and earns no money. It is a private project. NASA, ESA, NOAA, USGS and all the others named here did not make it, check it or recommend it. Names of missions, companies, products and places belong to their owners and are used only to describe them.

If you own something shown here and want it credited in another way or removed, please write to Konokuzzaman through [the project page](https://github.com/konokuzzaman/Cosmeander).

The world photo may only be used while Cosmeander earns no money. For a paid site set `FREE = true` in `src/lib/earthpics.ts`; then the photo of 2016 is used, which is CC BY 4.0.

## Copyright

Cosmeander code © 2026 Konokuzzaman, under the [GNU AGPL-3.0](LICENSE.txt), with one added term ([NOTICE](NOTICE.txt)):

> You must keep the notice "Based on Cosmeander", with a link to the original project, in the app's About screen.

If you publish a changed version, also as a website, you must share its source code under the same license.

Third-party assets and data keep their own licenses, listed in Credits. In particular, the star files
`stars.bin`, `starmap.bin`, `starnames.json`, `gaia.bin` and `gaianames.json` in `public/data/` are shared
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and the world photo (EOxCloudless)
is [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/), for non-commercial use only.
