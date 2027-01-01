// Cosmeander. Copyright (C) 2026 Konokuzzaman. License: AGPL-3.0-only, with an additional term under section 7(b), see NOTICE.txt.
import { noiseVolume } from './lib/noisevolume';
import { LivePanel } from './lib/livepanel';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/martian-mono';
import './style.css';
import './ui.css';
import { GroundPics } from './lib/groundpics';
import { Heights } from './lib/heights';
import { Ride } from './lib/ride';
import { SideMenu } from './lib/sidemenu';
import { closePops, iconFor, shell, tab } from './lib/shell';
import { Keeper } from './lib/keeper';
import { dots } from './lib/wildkit';
import { Arrive, factOf, type Trip } from './lib/arrive';
import THUMBS from './data/thumbs.json';
import * as THREE from 'three';
import { Pipeline, type Stage } from './lib/pipeline';
import { LOOKS } from './lib/art';
import { StarSystem, type Item } from './stages/starsystem';
import { Voyage, Course, type Mark } from './stages/voyage';
import { Game, LEVEL, type Level as GameLevel } from './stages/game';
import { PLACES } from './data/gameplaces';
import { Watch } from './stages/watch';
import { ROCKS, PULL } from './stages/toys';
import type { Topic } from './lib/extras2';
import { SkyView } from './stages/skyview';
import { MOMENTS, SkyUi } from './lib/skyui';
import { Odyssey } from './stages/odyssey';
import { OdysseyUi } from './lib/odysseyui';
import { FLIGHTS, type Flight } from './data/flights';
import { dayInSpace } from './data/daysinspace';
import { MAPS, Map3D } from './stages/map3d';
import { MapUi } from './lib/mapui';
import type { MapWorld } from './data/mapplaces';
import { WatchUi } from './lib/watchui';
import { VIEWS } from './lib/earthnow';
import { SYSTEMS, systemById } from './data/systems';
import { Atlas } from './stages/atlas';
import { AtlasUi } from './lib/atlasui';
import { PlayUi, type Play } from './lib/playui';
import { Dock } from './stages/dock';
import { Vista } from './stages/vista';
import { TimeMachine } from './stages/timemachine';
import { Wild, wildQ } from './stages/wild';
import { Happenings } from './lib/happenings';
import { gfxMenu, PLAIN, SETS, type Gfx } from './lib/gfxmenu';
import { EngineRoom } from './stages/engineroom';
import { LANDINGS, Landing, type LandId } from './stages/landing';
import { REAL, RealWorld, unheard } from './stages/realworld';
import { PLACES as SCANNED } from './data/places';
import { Ambience, Teller } from './lib/ambience';
import { measure } from './lib/tests';
import { Nova } from './stages/nova';
import { Plunge } from './stages/plunge';
import { CAVES, Caves, type CaveId } from './stages/caves';
import { StarWay } from './stages/starway';
import { Vr } from './lib/vr';
import { MoonTrip } from './stages/moontrip';
import { Shrink } from './stages/shrink';
import { STORMS, Tempest, type StormId } from './stages/tempest';
import { Ocean, SEAS, type Sea } from './stages/ocean';
import { Surround, type Src } from './lib/surround';
import { Flyer } from './stages/flyer';
import { EuropaSea, KINDS } from './stages/europasea';
import { RocketLab } from './stages/rocketlab';
import { catalogue, known, loaded, remake, systemOf, type Row } from './lib/exo';
import { OrbitSong, theirSky } from './lib/otherworlds';
import { cabin } from './lib/cabin';
import type { Extra } from './lib/extras';
import { lite, rig } from './lib/hardware';
import { Sound } from './lib/audio';
import { Cosmos } from './stages/cosmos';
import { far, GEARS, LIGHT, Solar, type Body } from './stages/solar';
import { pace as flightPace } from './lib/pace';
import { foldPanel, small, smallScreen } from './lib/small';
import { byFinger, byHand, coarse, phone, Touch, type TouchPlan } from './lib/touch';
import { WayBack, type Spot } from './lib/wayback';
import { Lively } from './lib/lively';
import { FACTS } from './lib/arrive';
import { Surface } from './stages/surface';
import { Descent, PITCH } from './stages/descent';
import { BlackHole } from './stages/blackhole';
import { Story } from './stages/story';
import { Lab, distanceNow, lookback, spectrum, type LabMode } from './stages/lab';
import { ITEMS, Sizes } from './stages/sizes';
import { Inside, WAYS } from './stages/inside';
import {
  ofBody,
  ofDeep,
  ofHole,
  ofMoment,
  ofPage,
  ofStory,
  ofSystem,
  ofWorld,
  list as srcList,
  origin,
  type Row as SrcRow,
} from './lib/origins';
import { KNOWN, STORIES } from './data/stories';
import { SunFly } from './stages/sunfly';
import { lush } from './surface/forest';
import { CLOSE, Skim, type Pose } from './stages/skim';
import { DeepSky } from './stages/deepsky';
import { bakeSky } from './lib/quadstage';
import { LEAD, MOONS, ORBIT, STEP, STEPS, TALK, pathSpeed, spell, type Step } from './lib/moving';
import { SHAPES, SHIELDS, Structures } from './lib/structures';
import { DEEP, isGalaxy } from './data/deepsky';
import { Spacewalk } from './stages/spacewalk';
import { HOLES } from './data/blackholes';
import { INTERIORS } from './data/interiors';
import { ECLIPSES, eclipseAt } from './surface/eclipse';
import { ALIENS, PINS, worldById, type Pin, type World } from './data/worlds';
import { AIRS, PROFILES } from './data/profiles';
import { gentle } from './lib/gentle';
import { ALWAYS, KEYS, Tutor } from './lib/tutor';

const $ = <T extends HTMLElement>(q: string) => document.querySelector(q) as T;
const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  o: Partial<HTMLElementTagNameMap[K]> = {},
) => Object.assign(document.createElement(tag), { textContent: text }, o);
shell();
const body = document.body,
  canvas = $<HTMLCanvasElement>('#view');
const { clamp, smoothstep } = THREE.MathUtils;

const renderer = (() => {
  try {
    return new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  } catch {
    $('#intro p').textContent =
      'This browser could not start 3D graphics. Turn on hardware acceleration, or try another browser.';
    throw new Error('WebGL 2 is not available');
  }
})();
/** Which graphics chip is at work? Laptops often have a slow one and a fast one, and browsers tend to pick the slow one. */
const chip = (() => {
  const gl = renderer.getContext(),
    x = gl.getExtension('WEBGL_debug_renderer_info');
  const t = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return (/ANGLE \([^,]*, ([^,]*?)(?: \(0x| Direct3D| vs_|,|\)$)/.exec(t)?.[1] ?? t).trim();
})();
const slowChip =
  /swiftshader|basic render|llvmpipe|intel(?!.*\barc\b)|radeon(\(tm\)|™)? (rx )?(vega|graphics)|vega \d+ graphics|\badreno|\bmali/i.test(
    chip,
  );
// If the graphics card gives up, say so and offer a way back, instead of a black page.
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  renderer.setAnimationLoop(null);
  const i = ORDER.indexOf(level);
  if (choice === 'auto') {
    memo.base = ORDER[Math.max(0, i - 2)];
    memo.places = {};
    memo.at = Date.now();
    store.set('pace', JSON.stringify(memo));
  } else store.set('quality', ORDER[Math.max(0, i - 1)]);
  const d = $<HTMLDialogElement>('#lost');
  if (!d.open) d.showModal();
});
$('#again').onclick = () => location.reload();
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const pipe = new Pipeline(renderer),
  vr = new Vr(renderer);
const cosmos = new Cosmos(renderer);
const solar = new Solar(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
const ground = new Surface(renderer);
const fall = new Descent(renderer);
const starCube = bakeSky(renderer, slowChip || phone ? 1024 : 1536);
const hole = new BlackHole(renderer, starCube);
const sunfly = new SunFly(fall.noise.texture, starCube);
const RAD = Math.PI / 180;
const pics = new GroundPics(),
  hills = new Heights(),
  skim = new Skim(fall.noise.texture, starCube, pics, hills),
  ride = new Ride(renderer, noiseVolume(renderer));
fall.pics = pics;
fall.land = hills;
fall.ride = skim.ride = ride;
const deep = new DeepSky(fall.noise.texture, starCube);
const story = new Story(fall.noise.texture, starCube),
  lab = new Lab(fall.noise.texture, starCube),
  sizes = new Sizes(),
  inside = new Inside(fall.noise.texture as THREE.Data3DTexture, starCube),
  eva = new Spacewalk(renderer);
const system = new StarSystem(renderer),
  voyage = new Voyage(),
  game = new Game(renderer),
  watch = new Watch(renderer),
  map3d = new Map3D(renderer),
  skyview = new SkyView(),
  odyssey = new Odyssey(),
  atlas = new Atlas();
const vista = new Vista(renderer, starCube),
  dock = new Dock(eva, () => showInside()),
  wild = new Wild(renderer, SCANNED),
  nature = new Ambience(),
  teller = new Teller(),
  realworld = new RealWorld(wild, nature, teller, (id) => showReal(id)),
  landing = new Landing(renderer, wild, nature, teller),
  engines = new EngineRoom(renderer, nature),
  time0 = new TimeMachine(renderer, story, vista, wild, nature, teller),
  nova = new Nova(vista),
  plunge = new Plunge(renderer, fall.noise),
  flyer = new Flyer(renderer, starCube),
  ocean = new Ocean(renderer),
  caves = new Caves(renderer, starCube),
  tempest = new Tempest(renderer, starCube),
  shrink = new Shrink(renderer),
  moontrip = new MoonTrip(renderer, starCube),
  starway = new StarWay(renderer),
  around = new Surround(),
  sea = new EuropaSea(renderer),
  rocketlab = new RocketLab(renderer, starCube);
type PlayName =
  | 'dock'
  | 'time'
  | 'nova'
  | 'plunge'
  | 'sea'
  | 'build'
  | 'real'
  | 'land'
  | 'engine'
  | 'fly'
  | 'ocean'
  | 'cave'
  | 'storm'
  | 'shrink'
  | 'trip'
  | 'gaia';
let toldT = 0;
teller.onWords = (t, s) => {
  const n = $('#told');
  clearTimeout(toldT);
  if (t) n.textContent = t;
  n.classList.toggle('on', !!t && words);
  if (t) toldT = window.setTimeout(() => n.classList.remove('on'), s * 1000);
};
const PLAYS: Record<PlayName, Play> = {
  dock,
  time: time0,
  nova,
  plunge,
  sea,
  build: rocketlab,
  real: realworld,
  land: landing,
  engine: engines,
  fly: flyer,
  ocean,
  cave: caves,
  storm: tempest,
  shrink,
  trip: moontrip,
  gaia: starway,
};
const playing = (n: string): n is PlayName => n in PLAYS;
const sound = new Sound();

type Name =
  | 'cosmos'
  | 'hole'
  | 'solar'
  | 'descent'
  | 'surface'
  | 'sunfly'
  | 'deep'
  | 'story'
  | 'lab'
  | 'sizes'
  | 'eva'
  | 'skim'
  | 'inside'
  | 'system'
  | 'voyage'
  | 'game'
  | 'watch'
  | 'map3d'
  | 'skyview'
  | 'odyssey'
  | 'atlas'
  | PlayName;
const stages: Record<Name, Stage> = {
  cosmos,
  hole,
  solar,
  descent: fall,
  surface: ground,
  sunfly,
  deep,
  story,
  lab,
  sizes,
  eva,
  skim,
  inside,
  system,
  voyage,
  game,
  watch,
  map3d,
  skyview,
  odyssey,
  atlas,
  ...PLAYS,
};
let stage: Name = 'cosmos',
  next: Name | null = null,
  mix = 0,
  mixDur = 2,
  time = 0,
  blurPeak = 0;

/** Cross-fades to another stage. `rush` adds blur along the direction of travel. */
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** The way from one kind of place to another. */
const cross = (a: Name, b: Name) => {
  const has = (...n: Name[]) => n.includes(a) || n.includes(b);
  return still.matches || body.dataset.film
    ? 0
    : has('sea')
      ? 7
      : has('build', 'engine', 'dock')
        ? 6
        : has('real', 'time')
          ? 5
          : has('skim')
            ? 0
            : has('land', 'plunge', 'nova', 'descent')
              ? 8
              : has('skyview', 'atlas', 'odyssey')
                ? 3
                : has('hole')
                  ? 4
                  : has('system', 'voyage', 'game')
                    ? 2
                    : has('deep')
                      ? 3
                      : has('story', 'lab', 'sizes', 'inside', 'watch')
                        ? 1
                        : 0;
};
function goto(to: Name, dur: number, rush = 0) {
  if (next || to === stage) return;
  newPace(stage, to);
  if (onMap !== (to === 'map3d')) {
    onMap = to === 'map3d';
    resize(true);
  }
  pipe.kind = cross(stage, to);
  if (pipe.kind) {
    dur = clamp(dur, 1.3, 2);
    rush = Math.min(rush, 0.12);
  }
  next = to;
  mix = 0;
  held = 0;
  gentleWait = true;
  coming = null;
  if (!arrive.on) awaited = null;
  mixDur = dur;
  blurPeak = rush;
  body.dataset.stage = to;
  $('#look').hidden = true;
}

let roaring = false,
  held = 0,
  gentleWait = false,
  coming: Name | null = null,
  awaited: Name | null = null,
  ready: Name = 'cosmos';
gentle.start(renderer);
renderer.debug.checkShaderErrors = import.meta.env.DEV && location.search.includes('check');
const keeper = new Keeper();
const PLAINLOOK: Record<string, string> = {
  triton: '#e3d3c8, #9c8a80',
  ceres: '#8a8580, #4a4744',
  eris: '#f0eeea, #a8a49e',
  haumea: '#e8e6e2, #98948e',
  makemake: '#d8a888, #7d5138',
  sedna: '#c06a48, #5c2a1c',
};
// --- quality ----------------------------------------------------------------
/** The short texts on the screen. */
let words = true;
const LEVELS = {
  low: {
    pr: 0.8,
    msaa: 0,
    steps: 20,
    shadow: 0,
    rocks: 0.45,
    bloom: false,
    march: 0.36,
    cloud: 40,
    hole: 0.62,
    bend: 110,
  },
  medium: {
    pr: 1,
    msaa: 2,
    steps: 32,
    shadow: 1024,
    rocks: 0.75,
    bloom: true,
    march: 0.5,
    cloud: 52,
    hole: 0.85,
    bend: 150,
  },
  high: {
    pr: 1.5,
    msaa: 4,
    steps: 44,
    shadow: 2048,
    rocks: 1,
    bloom: true,
    march: 0.6,
    cloud: 64,
    hole: 1,
    bend: 190,
  },
  ultra: {
    pr: 2,
    msaa: 4,
    steps: 72,
    shadow: 4096,
    rocks: 1.3,
    bloom: true,
    march: 0.75,
    cloud: 84,
    hole: 1,
    bend: 260,
  },
  max: {
    pr: 3,
    msaa: 4,
    steps: 90,
    shadow: 4096,
    rocks: 1.6,
    bloom: true,
    march: 0.9,
    cloud: 100,
    hole: 1,
    bend: 320,
  },
};
type Level = keyof typeof LEVELS;
const ORDER: Level[] = ['low', 'medium', 'high', 'ultra', 'max'];
const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* private mode */
    }
  },
};
// Since update 30 the hum of space, strong colours and the texts are on, also for those who were here before. After that everybody's own choice counts.
if (store.get('fresh30') === null) {
  store.set('fresh30', '1');
  store.set('hum', '1');
  store.set('tell', '1');
  try {
    const g = JSON.parse(store.get('gfx') ?? 'null');
    if (g) {
      g.tone = 'strong';
      store.set('gfx', JSON.stringify(g));
    }
  } catch {
    /* start fresh */
  }
}
// Since update 35 the web version starts in Automatic once, also where a level was picked long ago, and the computer is measured anew. A level picked after that stays. The start file for a strong graphics card is left alone.
if (store.get('auto35') === null && !new URLSearchParams(location.search).has('gpu')) {
  store.set('auto35', '1');
  try {
    const g = store.get('gfx'),
      same = (id: string) => {
        const o = JSON.parse(g!),
          w = { ...PLAIN, ...SETS[id] } as Record<string, unknown>;
        return Object.keys(w).every((k) => o[k] === w[k]);
      };
    if (g && Object.keys(SETS).some(same)) localStorage.removeItem('gfx');
    for (const k of ['quality', 'pace', 'measuredMs']) localStorage.removeItem(k);
  } catch {
    /* private mode */
  }
}
const big8 = renderer.capabilities.maxTextureSize >= 8192;
/** Automatic starts with the level that fits this computer, and goes lower where that is not smooth. What worked is remembered for two weeks, for this graphics chip. */
type Pace = { l: Level; d: number };
const memo: { chip: string; at: number; base: Level | null; places: Record<string, Pace> } = {
  chip,
  at: Date.now(),
  base: null,
  places: {},
};
try {
  const m = JSON.parse(store.get('pace') ?? 'null');
  if (m && m.chip === chip && Date.now() - m.at < 12096e5) {
    memo.at = m.at;
    memo.base = m.base in LEVELS ? m.base : null;
    for (const [k, v] of Object.entries(m.places as Record<string, Pace>))
      if (v.l in LEVELS && v.d > 0.3) memo.places[k] = v;
  }
} catch {
  /* start fresh */
}
let memoTimer = 0;
const remember = () => {
  clearTimeout(memoTimer);
  memoTimer = window.setTimeout(() => store.set('pace', JSON.stringify(memo)), 600);
};
/** What this computer has: the time for one hard test picture, dots of the screen, memory and processor cores. A browser tells the last two only roughly, or not at all. */
const has = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  return {
    ms: Number(store.get('measuredMs') ?? (slowChip ? 40 : 5)),
    dots: innerWidth * innerHeight * Math.min(devicePixelRatio, 2) ** 2,
    ram: n.deviceMemory,
    cores: n.hardwareConcurrency || 0,
    thrift: !!n.connection?.saveData,
  };
};
/** The level that should run smoothly from the first second. A sharp, large screen has more dots to fill, so it counts as a slower card. */
const fitting = (): Level => {
  const h = has(),
    ms = h.ms * Math.min(2.2, Math.max(0.8, Math.sqrt(h.dots / 2.07e6)));
  let i = ms > 60 ? 0 : ms > 30 ? 1 : ms > 14 ? 2 : ms > 7 ? 3 : 4;
  const most = (n: number) => {
    i = Math.min(i, n);
  };
  if (coarse) most(1);
  if (h.ram && h.ram <= 2) most(0);
  else if (h.ram && h.ram <= 4) most(2);
  if (h.cores && h.cores <= 2) most(1);
  else if (h.cores && h.cores <= 4) most(3);
  if (h.thrift) most(2);
  return ORDER[i];
}; // a phone would get hot and run out of memory
if (store.get('testedChip') !== chip || !store.get('measuredMs')) {
  store.set('measuredMs', measure(renderer).toFixed(1));
  store.set('testedChip', chip);
}
const tested = fitting;
const autoLevel = (): Level =>
  memo.base && ORDER.indexOf(memo.base) < ORDER.indexOf(tested()) ? memo.base : tested();
let choice = store.get('quality') ?? 'auto',
  level: Level = autoLevel(),
  dyn = slowChip ? 0.9 : 1;
if (choice in LEVELS) level = choice as Level;
else {
  choice = 'auto';
  const m = memo.places.cosmos;
  if (m) {
    level = m.l;
    dyn = m.d;
  }
}
$<HTMLSelectElement>('#quality').value = choice;
let film = store.get('film') === '1';
/** The switches in the graphics menu. */
const gfx: Gfx = { ...PLAIN, film: film ? 1 : 0 };
try {
  Object.assign(gfx, JSON.parse(store.get('gfx') ?? '{}'));
} catch {
  /* start fresh */
}
if (store.get('clean') !== '2') {
  gfx.grain = 0;
  gfx.shutter = 0;
  gfx.sharp = 1;
  store.set('clean', '2');
  if (store.get('gfx')) store.set('gfx', JSON.stringify(gfx));
}
const pickQ = <T>(v: string, auto: T, a: T, b: T, c: T): T =>
  v === 'low' ? a : v === 'mid' ? b : v === 'high' ? c : auto;
const TINT: Record<string, number> = {
  warm: 1,
  cold: 2,
  vivid: 3,
  apollo: 4,
  mono: 5,
  teal: 6,
  dream: 7,
  night: 8,
  holiday: 9,
};
let capMs = 0;
/** Applies the switches that cost nothing to change. */
function gfxApply() {
  const g = gfx,
    top = ORDER.indexOf(level) >= 2,
    made = store.get('gfx') !== null;
  Object.assign(pipe.opt, {
    rays: g.rays,
    ao: g.ao,
    flare: g.flare ? 1 : 0,
    focus: g.focus,
    glow: g.glow,
    bright: g.bright,
    contrast: g.contrast,
    colour: g.colour,
    grain: g.grain,
    sharp: g.sharp,
    vig: g.vig,
    tint: TINT[g.tint] ?? 0,
    bars: g.bars ? 1 : 0,
    tone: g.tone === 'film' ? 1 : 0,
    eye: g.eye ? 1 : 0,
    con: g.con ? 1 : 0,
    gi: g.gi,
    lens: g.lens ? 1 : 0,
  });
  Object.assign(ground.taste, {
    rain: g.rain,
    sea: { calm: 0.5, natural: 1.15, lively: 1.75, rough: 2.5 }[g.sea] ?? 1.15,
    cloud: g.clouds,
    flash: g.flash,
    sun: g.warm,
  });
  Object.assign(tempest.taste, { rain: g.rain, flash: g.flash });
  pipe.film = g.film;
  film = g.film > 0.01;
  pipe.rich = top || (made && level !== 'low' && (g.rays > 1 || g.ao > 1));
  pipe.shutter = pipe.rich ? g.shutter : 0;
  capMs = Number(g.cap) ? 1000 / Number(g.cap) : phone ? 1000 / 60 : 0;
} // 60 pictures a second are enough on a phone, and keep it cool
let gfxTimer = 0;
function gfxChange(key: keyof Gfx, done: boolean) {
  store.set('gfx', JSON.stringify(gfx));
  gfxApply();
  if (['res', 'aa', 'shadow', 'mirror', 'cloud', 'plants', 'scan'].includes(key)) {
    clearTimeout(gfxTimer);
    gfxTimer = window.setTimeout(
      () => {
        resize();
        if (key === 'scan') ground.rescan();
        if (key === 'plants') toast('You will see it in the next place you visit');
      },
      done ? 30 : 200,
    );
  }
  gfxUi();
}
const gfxShow = gfxMenu($('#gbox'), $('#gtabs'), gfx, gfxChange);
const gfxSet = (id: string) => {
  Object.assign(gfx, PLAIN, SETS[id]);
  store.set('gfx', JSON.stringify(gfx));
};
/** Three ready-made ways to draw, and the look of the picture. */
function gfxUi() {
  testUi();
  $<HTMLSelectElement>('#quality').value = choice;
  gfxApply();
  gfxShow();
  const m = choice === 'max' ? 'gpu' : choice === 'auto' ? 'auto' : choice === 'low' ? 'web' : '';
  for (const n of document.querySelectorAll<HTMLElement>('#modes button'))
    n.setAttribute('aria-pressed', String(n.dataset.mode === m));
}
const setQuality = (v: string) => {
  choice = v;
  store.set('quality', v);
  if (v !== 'auto') level = v as Level;
  else level = autoLevel();
  dyn = 1;
  ceiling = 1;
  resize();
  gfxUi();
};
for (const n of document.querySelectorAll<HTMLElement>('#modes button'))
  n.onclick = () => {
    const m = n.dataset.mode!;
    gfxSet(m);
    setQuality(m === 'gpu' ? 'max' : m === 'web' ? 'low' : 'auto');
  };
$('#greset').onclick = () => {
  gfxSet('auto');
  resize();
  gfxUi();
  toast('Everything is back to normal');
};
$('#graphics').onclick = () => {
  gfxUi();
  $<HTMLDialogElement>('#gfx').showModal();
};
$('#gfx').onclick = (e) => {
  if (e.target === $('#gfx')) $<HTMLDialogElement>('#gfx').close();
};
/** Draws a hard test picture a few times and sees how long it takes. */
function speedTest() {
  store.set('measuredMs', measure(renderer).toFixed(1));
  memo.base = null;
  memo.places = {};
  memo.at = Date.now();
  base = null;
  paceOf.clear();
  slowPlaces.clear();
  remember();
  if (choice === 'auto') {
    level = autoLevel();
    dyn = 1;
    ceiling = 1;
    resize();
  }
  testUi();
  say(`This computer was measured. Automatic now starts at ${autoLevel()}.`);
}
function testUi() {
  const h = has();
  $('#mres').textContent =
    `This computer: ${chip}${h.ram ? `, ${h.ram}${h.ram >= 8 ? ' or more' : ''} GB memory` : ''}${h.cores ? `, ${h.cores} processor threads` : ''}. Speed test: ${h.ms} thousandths of a second for one test picture. Automatic opens at “${autoLevel()}” and goes lower only where that is not smooth.`;
  for (const b of document.querySelectorAll<HTMLElement>('#levels button'))
    b.setAttribute('aria-pressed', String(b.dataset.v === choice));
}
for (const [v, t] of [
  ['auto', 'Automatic'],
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
  ['ultra', 'Ultra'],
  ['max', 'Maximum'],
]) {
  const b = el('button', t, { onclick: () => setQuality(v) });
  b.dataset.v = v;
  $('#levels').append(b);
}
$('#measure').onclick = () => speedTest();
{
  // start.bat may ask for a mode in the address: ?gpu or ?web
  const q = new URLSearchParams(location.search);
  if (q.has('gpu') && !store.get('quality')) {
    store.set('quality', 'max');
    gfxSet('gpu');
    choice = level = 'max';
  }
  lite.on = (level === 'low' && !q.has('gpu')) || (phone && choice === 'auto');
  if (choice === 'auto' && level === 'low' && store.get('gfx') === null) Object.assign(gfx, PLAIN, SETS.web); // a phone has less memory for each page
}

/** Room for a card beside the picture: on a wide screen, and on a phone held sideways. */
const wideUi = () => innerWidth > 900 || (innerWidth > innerHeight * 1.25 && innerHeight < 520);
/** Wide, and not a phone on its side, where the cards are only small bars. */
const roomy = () => wideUi() && !small.matches;
let sizeWas = '',
  onMap = false;
function resize(quick = false) {
  const q = { ...LEVELS[level] },
    w = innerWidth,
    h = innerHeight;
  if (wayDown) q.pr = Math.min(q.pr, devicePixelRatio);
  if (coarse) q.pr = Math.max(q.pr, { low: 1.1, medium: 1.35, high: 1.6, ultra: 2, max: 2.4 }[level]);
  sizeWas = `${w} ${h}`;
  if (onMap) q.pr = Math.max(q.pr, Math.min(devicePixelRatio, 1.5));
  /* the map is light work, and a photo shows every missing dot */ const pr =
    Math.min(level === 'max' && !wayDown ? devicePixelRatio * 1.5 : devicePixelRatio, q.pr) *
    (onMap ? Math.max(dyn, level === 'low' ? 0.8 : 0.95) : dyn) *
    gfx.res;
  if (gfx.aa !== 'auto') q.msaa = Math.min(Number(gfx.aa), renderer.capabilities.maxSamples);
  q.shadow = gfx.shadow === 'off' ? 0 : pickQ(gfx.shadow, q.shadow, 1024, 2048, 4096);
  {
    const c = pickQ(gfx.cloud, 1, 0.6, 1, 1.35);
    q.cloud = Math.round(q.cloud * c);
    q.march = Math.min(1, q.march * Math.sqrt(c));
  } // Maximum draws more points than the screen has, then blends them
  renderer.setPixelRatio(level === 'low' ? Math.min(devicePixelRatio, 1.25) : Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false); // the canvas always has the screen's own dots; the picture is enlarged to it with care
  pipe.resize(Math.round(w * pr), Math.round(h * pr), q.msaa);
  dots.h = Math.round(h * pr);
  keeper.budget = { low: 500, medium: 800, high: 1100, ultra: 1300, max: 1500 }[level] * (phone ? 0.5 : 1);
  if (quick) {
    for (const p of Object.values(stages)) if ('px' in p) p.px = pr;
    pipe.clean = level !== 'low' || dyn > 0.9;
    return;
  } // only the number of dots changed
  pipe.bloomOn = q.bloom;
  pipe.clean = level !== 'low' || dyn > 0.9;
  cosmos.steps = q.steps;
  for (const p of Object.values(PLAYS)) if ('px' in p) p.px = pr;
  vista.resolution = Math.min(1, q.hole * 0.8);
  rocketlab.resolution = Math.min(0.9, q.hole * 0.72);
  plunge.resolution = q.march;
  plunge.steps = q.cloud;
  flyer.resolution = Math.min(1, q.march * 1.05);
  flyer.steps = q.cloud;
  moontrip.resolution = Math.min(1, q.march * 1.15);
  shrink.resolution = Math.min(1, q.march * 1.1);
  tempest.resolution = Math.min(1, q.march * 1.05);
  caves.resolution = Math.min(1, q.march * 1.1);
  caves.detail = { low: 0.55, medium: 0.75, high: 1, ultra: 1.15, max: 1.3 }[level];
  atlas.px =
    skyview.px =
    odyssey.px =
    map3d.px =
    watch.px =
    game.px =
    system.px =
    voyage.px =
    cosmos.px =
    solar.px =
    ground.px =
    eva.px =
      pr;
  eva.setShadow(q.shadow);
  fall.resolution = q.march * 0.85;
  fall.steps = q.cloud;
  hole.resolution = q.hole;
  hole.steps = q.bend;
  sunfly.resolution = q.hole * 0.9;
  deep.resolution = story.resolution = q.hole;
  story.sharp = !lite.on && ORDER.indexOf(level) >= 2 && big8;
  solar.detailed = !lite.on && ORDER.indexOf(level) >= 2 && big8;
  gfxApply();
  skim.resolution = level === 'max' ? 0.85 : Math.min(0.95, Math.max(0.5, q.hole * 0.85));
  skim.rich = level !== 'low';
  inside.resolution = level === 'max' ? 1 : level === 'ultra' ? 0.9 : Math.min(1, q.hole);
  inside.steps = q.cloud;
  skim.fine = level === 'max' || level === 'ultra';
  skim.sharp = !lite.on && ORDER.indexOf(level) >= 2 && big8;
  lab.resolution = Math.min(1, q.hole * 1.25);
  story.steps = q.cloud;
  story.px = sizes.px = pr;
  sunfly.steps = q.cloud + 10;
  deep.steps = q.cloud;
  ground.clouds.steps = Math.round(
    { low: 24, medium: 34, high: 46, ultra: 60, max: 72 }[level] * pickQ(gfx.cloud, 1, 0.6, 1, 1.35),
  );
  ground.sharpGround = gfx.scan && level !== 'low' && !lite.on;
  ground.mirror =
    level === 'low' || lite.on
      ? 0
      : pickQ(gfx.mirror, { low: 0, medium: 0.25, high: 0.4, ultra: 0.5, max: 0.6 }[level], 0.2, 0.4, 0.75);
  ground.cloudy = level !== 'low' && !lite.on;
  Object.assign(
    wildQ,
    {
      low: { tex: 512, shadow: 1024, plants: 0.3, mirror: 0.3, rings: 120 },
      medium: { tex: 512, shadow: 2048, plants: 0.6, mirror: 0.4, rings: 170 },
      high: { tex: 1024, shadow: 4096, plants: 0.9, mirror: 0.5, rings: 230 },
      ultra: { tex: 1024, shadow: 4096, plants: 1, mirror: 0.65, rings: 280 },
      max: { tex: 1024, shadow: 4096, plants: 1.25, mirror: 0.8, rings: 330 },
    }[level],
  );
  wildQ.plants *= gfx.plants;
  wildQ.mirror = pickQ(gfx.mirror, wildQ.mirror, 0.25, 0.5, 1);
  if (gfx.shadow !== 'auto') wildQ.shadow = pickQ(gfx.shadow, 512, 1024, 2048, 4096);
  time0.real = !lite.on;
  ground.setShadow(q.shadow);
  ground.rockScale = q.rocks * gfx.plants;
  ground.lush = { low: 0.3, medium: 0.6, high: 0.85, ultra: 1, max: 1 }[level] * Math.min(1.3, gfx.plants);
  lush.k = { low: 0.4, medium: 0.65, high: 0.9, ultra: 1, max: 1 }[level];
  for (const s of Object.values(stages)) {
    s.camera.aspect = w / h;
    s.camera.updateProjectionMatrix();
  }
  hole.shiftGoal = roomy() ? 0.1 : 0;
  cosmos.shiftGoal = roomy() ? 0.13 : 0;
  deep.shiftGoal = roomy() ? 0.09 : 0;
  story.shiftGoal = wideUi() ? -0.12 : 0;
  sizes.shiftGoal = roomy() ? 0.08 : 0;
  inside.shiftGoal = roomy() ? 0.09 : 0;
  system.shiftGoal = roomy() ? 0.09 : 0;
  system.detail = { low: 0.4, medium: 0.7, high: 1, ultra: 1.3, max: 1.6 }[level];
  solar.fov = w < h ? 62 : 42; // keeps the subject clear of the text on tall, narrow screens
}
addEventListener('resize', () => {
  if (
    coarse &&
    (document.activeElement?.matches('input:not([type=range])') || sizeWas === `${innerWidth} ${innerHeight}`)
  )
    return;
  resize();
}); // the keyboard of a phone must not make the whole picture new
$<HTMLSelectElement>('#quality').onchange = (e) => setQuality((e.target as HTMLSelectElement).value);

/** Maximum may lower the number of points drawn, but keeps the full scene. */
const lowest = () => (choice === 'max' ? 2 : choice === 'auto' ? 0 : ORDER.indexOf(level));
let crawl = 0;
// In Auto, resolution follows the frame rate in small steps, and only then the level changes.
let frames = 0,
  span = 0,
  calm = 0,
  ceiling = 1,
  dropAt = -99,
  triedAt = -99,
  patience = 18; // after a try that was too much it waits three times as long
/** Every place keeps its own pace, so a heavy nebula does not make the next walk look coarse. */
const paceOf = new Map<string, { dyn: number; level: Level; ceiling: number }>(),
  slowPlaces = new Set<string>();
let base: Level | null = null;
if (choice === 'auto')
  for (const [k, v] of Object.entries(memo.places))
    paceOf.set(k, { level: v.l, dyn: v.d, ceiling: Math.max(v.d, 0.75) });
/** Keeps for the next visit what is smooth here. */
const keepPace = () => {
  if (choice !== 'auto') return;
  memo.places[stage] = { l: level, d: Number(dyn.toFixed(2)) };
  memo.base = base ?? memo.base;
  remember();
};
function newPace(from: string, to: string) {
  if (choice !== 'auto' && choice !== 'max' && !gfx.smooth) return;
  if (from === to) return;
  paceOf.set(from, { dyn, level, ceiling });
  const p = paceOf.get(to),
    l = p?.level ?? base ?? (choice !== 'auto' ? (choice as Level) : autoLevel()),
    d = wayDown
      ? Math.min(dyn, p?.dyn ?? 1)
      : p
        ? Math.min(1, p.dyn * 1.12)
        : choice === 'auto' && slowChip
          ? 0.9
          : 1;
  frames = span = calm = crawl = 0;
  ceiling = p ? Math.min(1, p.ceiling * 1.15) : 1;
  if (l !== level || Math.abs(d - dyn) > 0.01) {
    const same = l === level;
    level = l;
    dyn = d;
    resize(same);
  }
}
/** One level lower here. If three places needed that, all places start lower. */
function stepDown(d: number) {
  const i = ORDER.indexOf(level);
  if (i <= lowest()) return false;
  level = ORDER[i - 1];
  dyn = d;
  slowPlaces.add(stage);
  if (slowPlaces.size === (choice === 'auto' ? 2 : 3)) {
    base = level;
    slowPlaces.clear();
  } else if (choice === 'auto' && i - 1 <= ORDER.indexOf(autoLevel()) - 3) base = level;
  keepPace();
  return true;
}
function watchSpeed(dt: number) {
  if ((choice !== 'auto' && choice !== 'max' && !gfx.smooth) || document.hidden || capMs > 20) {
    frames = span = crawl = 0;
    return;
  }
  if (dt > 0.18) {
    // far too slow: act at once, even in the middle of a change of scene
    if (dt < 3 && ++crawl >= 4) {
      crawl = 0;
      if (!stepDown(0.85)) dyn = Math.max(0.6, dyn * 0.8);
      ceiling = 1;
      dropAt = time;
      resize();
    }
    frames = span = 0;
    return;
  }
  if (wayDown && !arrive.on) {
    // a landing is short, so there is no time to wait and see
    frames++;
    span += dt;
    if (span < 0.4) return;
    const fps = frames / span;
    frames = span = 0;
    if (fps < 52 && time - wayAt > 0.7 && dyn > 0.56) {
      wayAt = time;
      dyn = Math.max(0.55, dyn * clamp(fps / 58, 0.72, 0.93));
      resize(true);
    }
    return;
  }
  if (next || arrive.on) {
    frames = span = 0;
    return;
  }
  frames++;
  span += dt;
  if (span < 1.1) return;
  const fps = frames / span;
  frames = span = 0;
  if (fps < 50) {
    calm = 0;
    dropAt = time;
    if (fps < 32 && choice === 'auto' && stepDown(1)) {
      ceiling = 1;
      resize();
    } // far from smooth: do not wait
    else if (dyn > 0.73) {
      ceiling = dyn;
      if (time - triedAt < 8) patience = Math.min(600, patience * 3);
      dyn = Math.max(0.72, dyn * clamp(fps / 57, 0.78, 0.94));
      resize(true);
      keepPace();
    } else if (fps < 42 && stepDown(0.9)) {
      ceiling = 1;
      resize();
    }
  } else if (fps > 57) {
    if (time - dropAt > patience && ceiling < 1) {
      triedAt = time;
      ceiling = Math.min(1, ceiling * 1.12);
      dropAt = time;
    } // later it tries again, so a short slow moment leaves no mark
    if (dyn < ceiling * 0.97 && ++calm > 2) {
      calm = 0;
      triedAt = time;
      dyn = Math.min(ceiling, dyn * 1.08);
      resize(true);
    }
  } else calm = 0;
}

// --- scale ruler ------------------------------------------------------------
const TOP = 27,
  rail = $('.rail');
for (let p = 0; p <= TOP; p++)
  rail.insertAdjacentHTML(
    'beforeend',
    `<i${p % 3 ? '' : ' class="big"'} style="top:${100 - (p / TOP) * 100}%"></i>`,
  );
const MARKS: [number, string][] = [
  [26.4, 'Galaxies'],
  [21, 'Milky Way'],
  [16, 'Nearest stars'],
  [12.6, 'Solar system'],
  [7, 'A planet'],
  [0.3, 'A person'],
];
const marks = MARKS.map(([p, t]) => {
  const s = el('span', t);
  s.style.top = `${100 - (p / TOP) * 100}%`;
  rail.append(s);
  return [p, s] as const;
});
const num = (v: number) => Number(v.toPrecision(2)).toLocaleString('en');
function size(log: number) {
  const m = 10 ** log,
    ly = m / 9.4607e15,
    au = m / 1.495979e11;
  if (ly >= 1e9) return `${num(ly / 1e9)} billion light-years`;
  if (ly >= 1e6) return `${num(ly / 1e6)} million light-years`;
  if (ly >= 0.1) return `${num(ly)} light-years`;
  if (au >= 0.1) return `${num(au)} AU`;
  if (m >= 1e9) return `${num(m / 1e9)} million km`;
  return m >= 1000 ? `${num(m / 1000)} km` : `${num(m)} m`;
}
let rulerWas = 0;
function ruler(log: number) {
  rulerWas += (log - rulerWas) * 0.25;
  if (Math.abs(log - rulerWas) > 9) rulerWas = log;
  $('.needle').style.top = `${100 - (clamp(rulerWas, 0, TOP) / TOP) * 100}%`;
  $('#width').textContent = size(log);
  for (const [p, s] of marks) s.style.opacity = String(smoothstep(Math.abs(p - rulerWas), 1.6, 2.6));
}

// --- captions ---------------------------------------------------------------
let captionUntil = 0;
function caption(text: string, secs = 0) {
  const c = $('#caption');
  if (text) c.textContent = byHand(text);
  c.classList.toggle('on', !!text);
  captionUntil = secs ? time + secs : 0;
}
const readFor = (t: string) => clamp(t.length * 0.075, 5, 13);
const say = (t: string) => caption(t, readFor(t));

// --- journey ----------------------------------------------------------------
const CAPTIONS: [number, number, string][] = [
  [0.02, 0.2, 'Every point is a galaxy. Space itself is growing, so the far ones drift away from us.'],
  [0.47, 0.64, 'The Milky Way. Our home, 100,000 light-years wide, and always turning.'],
  [0.72, 0.9, 'A quiet region between two spiral arms, 27,000 light-years from the centre.'],
];
let auto = false,
  pace = 0;
/** One minute from the edge of what can be seen, through the turning Milky Way, down to the small blue dot where we live. It tells its story in writing. */
let openingOn = 0,
  openingRuns = 0;
/** Names that hang on things while the film runs. */
const filmPins: { n: HTMLElement; at: () => THREE.Vector3; on: boolean }[] = [];
const pinBox = el('div', '', { id: 'filmPins' });
document.body.append(pinBox);
function filmPin(name: string, sub: string, at: () => THREE.Vector3, big = false) {
  const n = el('div', '', { className: big ? 'fpin big' : 'fpin' });
  n.append(el('i'), el('span', name));
  if (sub) n.append(el('small', sub));
  pinBox.append(n);
  const p = { n, at, on: true };
  filmPins.push(p);
  return p;
}
function drawFilmPins() {
  for (const p of filmPins) {
    const q = p.at(),
      on = p.on && q.z < 1 && q.z > -1 && Math.abs(q.x) < 0.96 && Math.abs(q.y) < 0.96;
    p.n.classList.toggle('on', on);
    if (q.z < 1)
      p.n.style.transform = `translate(${((q.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - q.y * 0.5) * innerHeight).toFixed(1)}px)`;
  }
}
const dropPins = () => {
  for (const p of filmPins.splice(0)) {
    p.n.classList.remove('on');
    setTimeout(() => p.n.remove(), 900);
  }
};
function opening() {
  tidy();
  nature.start();
  const me = ++openingRuns;
  openingOn = me;
  auto = false;
  body.dataset.film = '1';
  const live2 = () => openingOn === me,
    wait = (s: number) => new Promise<void>((ok, no) => setTimeout(() => (live2() ? ok() : no()), s * 1000)),
    until = async (n: Name) => {
      for (let i = 0; i < 80 && (stage !== n || next); i++) await wait(0.1);
    };
  const over = async (secs: number, f: (k: number) => void) => {
    const t0 = performance.now();
    for (;;) {
      const k = Math.min(1, (performance.now() - t0) / 1000 / secs);
      f(k * k * (3 - 2 * k));
      if (k >= 1) return;
      await wait(0.016);
    }
  };
  void (async () => {
    // The edge of what can be seen, and then in between the galaxies
    cosmos.t = 0;
    cosmos.to(0);
    if (stage !== 'cosmos') {
      goto('cosmos', 1.6, 0.1);
      await until('cosmos');
    }
    cosmos.spin = 1;
    await wait(0.8);
    teller.tell('This is the edge of everything we can see. Every point of light is a galaxy.', 7);
    await over(8, (k) => cosmos.to(0.24 * k));
    // Our own galaxy, turning
    teller.tell(
      'One of them is ours: the Milky Way. More than a hundred billion stars, all turning together.',
      8,
    );
    await over(8, (k) => {
      cosmos.to(lerp(0.24, 0.56, k));
      cosmos.spin = lerp(1, 7, k);
    });
    await wait(1.5);
    // The Sun on its way around the centre
    cosmos.watchOrbit();
    cosmos.spin = 2.6;
    const a = filmPin('Sagittarius A*', 'the black hole in the middle', () => cosmos.coreScreen),
      b = filmPin('Our Sun', '', () => cosmos.sunScreen);
    a.on = b.on = false;
    await wait(1.2);
    a.on = b.on = true;
    teller.tell(
      'Our Sun travels around the centre, where a giant black hole sits. One lap takes about 230 million years.',
      9,
    );
    await wait(9.5);
    a.on = false;
    teller.tell('', 0);
    cosmos.spin = 1;
    await over(6, (k) => cosmos.to(lerp(0.6, 0.97, k)));
    b.on = false;
    // The Sun flies through the galaxy, and the planets come along
    const sun = solar.byId.get('sun')!,
      earth = solar.byId.get('earth')!;
    solar.showSats = false;
    solar.hold = false;
    solar.focus = sun;
    solar.arrive();
    solar.dist = 1100;
    solar.showMotion(true);
    solar.motion = 1;
    solar.rate = 40 * 86400;
    goto('solar', 1.8, 0.12);
    await until('solar');
    dropPins();
    teller.tell(
      'The Sun never stands still. It flies 230 kilometres every second, and all its planets fly along.',
      8,
    );
    await wait(8.4);
    // The same planets, seen from the Sun
    solar.showMotion(false);
    solar.distTarget = 300;
    solar.pitchGoal = 0.62;
    const e = filmPin('Earth', '', () => earth.screen);
    teller.tell('Seen from the Sun, the Earth goes round and round. One lap is one year.', 7.5);
    await over(2.5, (k) => {
      solar.rate = lerp(40, 55, k) * 86400;
    });
    await wait(5.5);
    // Down towards it, and a stop before we arrive
    await over(1.6, (k) => {
      solar.rate = lerp(55 * 86400, 900, k);
    });
    e.on = false;
    solar.now();
    solar.placeAll();
    solar.go(earth, 6, earth.r * 9);
    solar.yawGoal = Math.atan2(-earth.pos.x, -earth.pos.z) + 0.8;
    solar.pitchGoal = 0.16;
    await wait(5.2);
    dropPins();
    filmPin(
      'You are here',
      'Earth, the only place where we know that anything lives',
      () => earth.screen,
      true,
    );
    await wait(6);
    endOpening();
  })().catch(() => endOpening());
}
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
function endOpening() {
  delete body.dataset.film;
  cosmos.spin = 1;
  teller.stop();
  if (openingOn) {
    openingOn = 0;
    dropPins();
    solar.showMotion(false);
    cosmos.orbitGoal = 0;
    setRate(1, false);
    intro(false);
    if (stage !== 'solar' || next) open(() => toBodyClean(solar.byId.get('earth')!))();
    else {
      select(solar.byId.get('earth')!);
      setTimeout(() => {
        if (stage === 'solar' && !next) say('This is home. Everything else is in the menu at the top left.');
      }, 1200);
    }
    firstTime();
  }
}
const intro = (on: boolean) => {
  if (on) body.dataset.intro = '1';
  else {
    if (body.dataset.intro && stage === 'solar') solar.shiftTarget = 0;
    delete body.dataset.intro;
  }
};
$('#begin').onclick = () => opening();
$('#skip').onclick = () => {
  sound.start();
  firstTime();
  intro(false);
  if (stage === 'solar') select(solar.byId.get('earth')!);
  else toSolar(1.6);
};
function toSolar(dur: number) {
  auto = false;
  view(null);
  solar.arrive();
  goto('solar', dur, 0.12);
}
cosmos.onArrive = () => {
  if (stage === 'cosmos' && !next) toSolar(2.6);
};
cosmos.onCore = () => {
  if (stage === 'cosmos' && !next) {
    hole.enter();
    holeUi();
    goto('hole', 2.4, 0.22);
    say('Light itself is bent here. The bright arch above is the far side of the disc, seen over the top.');
  }
};
solar.onLeave = () => {
  if (next) return;
  stopTour();
  cosmos.t = 0.97;
  cosmos.to(0.84);
  goto('cosmos', 1.8, 0.1);
};
hole.onLeave = () => {
  if (next || wayBack.back(true)) return;
  cosmos.core = 0.9;
  cosmos.t = 0.6;
  cosmos.to(0.56);
  goto('cosmos', 2, 0.15);
};

const view = (v: 'orbit' | null) => {
  if (v) body.dataset.view = v;
  else delete body.dataset.view;
};
function leaveHole(then: () => void) {
  auto = false;
  caption('');
  if (stage === 'hole') {
    if (!next) {
      cosmos.core = 0.9;
      cosmos.t = 0.6;
      cosmos.to(0.56);
      goto('cosmos', 2, 0.15);
    }
  } else if (stage === 'deep' && !next) {
    cosmos.t = 0.6;
    cosmos.core = 0;
    cosmos.to(0.56);
    goto('cosmos', 2, 0.12);
  }
  then();
}
deep.onLeave = () => {
  if (next || wayBack.back(true)) return;
  cosmos.t = 0.6;
  cosmos.core = 0;
  cosmos.to(0.56);
  goto('cosmos', 2, 0.12);
};
/** Our own galaxy, seen from outside. */
function toMilky() {
  if (next) return;
  tidy();
  mark('galaxy:milkyway');
  view(null);
  if (stage === 'cosmos') {
    cosmos.to(0.56);
    return;
  }
  cosmos.t = 0.66;
  cosmos.core = 0;
  cosmos.to(0.56);
  goto('cosmos', 2, 0.12);
}
/** Opens one of the deep-space objects, from anywhere. */
let deepBusy = false;
const seen = new Set<string>(JSON.parse(store.get('seen') ?? '[]') as string[]);
const mark = (id: string) => {
  if (
    !id.startsWith('done:') &&
    !/^(sky|rocket|view|event|won|look:|flown|spot3d|hit|turn|move|beside|ringed|atlas:|song:|heard|mate|landmark:|guest:|found:|dive:|era:|scope:|alien:)/.test(
      id,
    ) &&
    !(import.meta.env.DEV && location.hash === '#manual')
  )
    history.replaceState(null, '', `#${id}`); // the address always leads back here
  if (seen.has(id)) return;
  const was = MISSIONS.map((m) => m.now() >= m.of);
  seen.add(id);
  store.set('seen', JSON.stringify([...seen]));
  MISSIONS.forEach((m, i) => {
    if (!was[i] && m.now() >= m.of) toast(`Mission complete: ${m.name}`);
  });
};
const count = (re: RegExp) => [...seen].filter((x) => re.test(x)).length,
  did = (id: string) => () => (seen.has(id) ? 1 : 0);
/** Goals to work towards. Progress is kept in this browser. */
const MISSIONS: { name: string; how: string; of: number; now: () => number; go: () => void }[] = [
  {
    name: 'Reach space',
    how: 'Launch from Earth and ride it all the way up',
    of: 1,
    now: did('done:launch'),
    go: () => toPad(),
  },
  {
    name: 'Touch down',
    how: 'Land your rocket on another world',
    of: 1,
    now: did('done:land'),
    go: () => visit('jezero'),
  },
  {
    name: 'Going home',
    how: 'Take off again from another world',
    of: 1,
    now: did('done:takeoff'),
    go: () => visit('jezero'),
  },
  {
    name: 'Rover driver',
    how: 'Drive to four real stops on the Moon or on Mars',
    of: 4,
    now: () => count(/^drove:/),
    go: () => driveOn('apollo15'),
  },
  {
    name: 'Moon jump',
    how: 'Jump on the Moon and see how long you float',
    of: 1,
    now: did('done:moonjump'),
    go: () => visit(PINS.find((p) => p.body === 'moon' && p.world)!.world!),
  },
  {
    name: 'Lost in space',
    how: 'Float up to a piece of debris on a spacewalk',
    of: 1,
    now: did('litter'),
    go: () => showEva(),
  },
  {
    name: 'What is under your feet',
    how: 'Look inside three worlds, down to the centre',
    of: 3,
    now: () => Object.keys(WAYS).filter((k) => seen.has(`inside:${k}`)).length,
    go: () => showCore('earth'),
  },
  {
    name: 'Step outside',
    how: 'Float beside the space station',
    of: 1,
    now: did('eva'),
    go: () => showEva(),
  },
  {
    name: 'Room with a view',
    how: 'Float to the Cupola, the window of the space station',
    of: 1,
    now: did('room:cupola'),
    go: () => showInside(),
  },
  {
    name: 'Point of no return',
    how: 'Fall into a black hole',
    of: 1,
    now: did('done:fall'),
    go: () => showHole('sgra'),
  },
  {
    name: 'Explorer',
    how: 'Walk on five different worlds',
    of: 5,
    now: () => new Set(PINS.filter((p) => p.world && seen.has(`walk:${p.world}`)).map((p) => p.body)).size,
    go: () => toBodyClean(solar.byId.get('mars')!),
  },
  {
    name: 'World traveller',
    how: 'Walk at ten places on Earth',
    of: 10,
    now: () => PINS.filter((p) => p.body === 'earth' && p.world && seen.has(`walk:${p.world}`)).length,
    go: () => toBodyClean(solar.byId.get('earth')!),
  },
  {
    name: 'Grand tour',
    how: 'Visit all eight planets',
    of: 8,
    now: () => count(/^body:(mercury|venus|earth|mars|jupiter|saturn|uranus|neptune)$/),
    go: () => toBodyClean(solar.byId.get('mercury')!),
  },
  {
    name: 'Into the dark',
    how: `Meet all ${HOLES.length} kinds of black hole`,
    of: HOLES.length,
    now: () => count(/^hole:/),
    go: () => showHole('gaia'),
  },
  {
    name: 'Star gazer',
    how: 'See 20 wonders of deep space',
    of: 20,
    now: () => count(/^deep:/),
    go: () => showDeep('butterfly'),
  },
  {
    name: 'Made of stars',
    how: 'Find out where the elements in you were made',
    of: 1,
    now: did('extra:elements'),
    go: () => showExtra('elements'),
  },
  {
    name: 'Fortune teller',
    how: 'Watch all five stories about the future',
    of: 5,
    now: () => STORIES.filter((d) => d.when === 'future' && seen.has(`story:${d.id}`)).length,
    go: () => showStory('apophis'),
  },
  {
    name: 'Island universes',
    how: 'Fly to ten galaxies',
    of: 10,
    now: () => DEEP.filter((d) => isGalaxy(d) && seen.has(`deep:${d.id}`)).length,
    go: () => showDeep('andromeda'),
  },
  {
    name: 'Unseen things',
    how: 'Show all six hidden parts of the solar system',
    of: 6,
    now: () => count(/^shape:/),
    go: () =>
      toBodyClean(solar.byId.get('sun')!, () => {
        if (!solar.shapes.on) showShape('zone');
      }),
  },
  {
    name: 'Moon hopper',
    how: 'Walk on six different moons',
    of: 6,
    now: () =>
      new Set(
        PINS.filter(
          (p) =>
            p.world && seen.has(`walk:${p.world}`) && (p.body === 'moon' || solar.byId.get(p.body)?.moon),
        ).map((p) => p.body),
      ).size,
    go: () => visit('verona'),
  },
  {
    name: 'Out of the seat',
    how: 'Use free look in the rocket and look out of another window',
    of: 1,
    now: did('done:freelook'),
    go: () => toBodyClean(solar.byId.get('saturn')!, boardHere),
  },
  {
    name: 'Star traveller',
    how: 'Fly the rocket all the way to another star',
    of: 1,
    now: did('done:star'),
    go: () => flyStar('proxima'),
  },
  {
    name: 'Planet hunter',
    how: 'Visit 15 planets of other stars',
    of: 15,
    now: () => count(/^exo:/),
    go: () => showSystem('trappist'),
  },
  {
    name: 'Strange ground',
    how: 'Walk on three planets of other stars',
    of: 3,
    now: () => ALIENS.filter((w) => seen.has(`walk:${w.id}`)).length,
    go: () => showSystem('proxima'),
  },
  {
    name: 'Close shave',
    how: 'Escape the asteroids in one place',
    of: 1,
    now: () => Math.min(1, count(/^won:/)),
    go: () => showGame('belt'),
  },
  {
    name: 'Untouchable',
    how: 'Escape the asteroids in seven places',
    of: 7,
    now: () => count(/^won:/),
    go: () => showGame('rings'),
  },
  {
    name: 'Artist',
    how: 'Try five picture styles',
    of: 5,
    now: () => count(/^done:style-/),
    go: () => $('#lookBtn').click(),
  },
  {
    name: 'Map maker',
    how: 'Fly to ten places on the 3D maps',
    of: 10,
    now: () => count(/^spot3d:/),
    go: () => showMap('earth'),
  },
  {
    name: 'Bad day for a planet',
    how: 'Throw an asteroid at six different worlds',
    of: 6,
    now: () => count(/^hit:/),
    go: () => toBodyClean(solar.byId.get('mars')!, () => throwing(solar.byId.get('mars')!)),
  },
  {
    name: 'Night watch',
    how: 'Look at twelve things in the night sky',
    of: 12,
    now: () => count(/^look:/),
    go: () => showSky(),
  },
  {
    name: 'Eclipse chaser',
    how: 'Travel to three sights in time and place',
    of: 3,
    now: () => count(/^moment:/),
    go: () => showSky(0),
  },
  {
    name: 'Mission control',
    how: 'Plan your own flight and launch it',
    of: 1,
    now: did('done:planned'),
    go: () => showExtra('plan'),
  },
  {
    name: 'Follow the explorers',
    how: 'Follow five real spacecraft to the end',
    of: 5,
    now: () => count(/^flown:/),
    go: () => showFlight('v1'),
  },
  {
    name: 'Rocket maker',
    how: 'Reach orbit with a rocket that you built',
    of: 1,
    now: did('done:ownorbit'),
    go: () => showPlay('build'),
  },
  {
    name: 'Moon shot',
    how: 'Send your own rocket to the Moon',
    of: 1,
    now: did('done:ownmoon'),
    go: () => showPlay('build'),
  },
  {
    name: 'Soft contact',
    how: 'Dock with the space station by hand',
    of: 1,
    now: did('done:docked'),
    go: () => showPlay('dock'),
  },
  {
    name: 'Time traveller',
    how: 'Stop at fifteen moments between the Big Bang and the end',
    of: 15,
    now: () => count(/^era:/),
    go: () => showPlay('time'),
  },
  {
    name: 'Cave explorer',
    how: 'Walk through all five caves',
    of: 5,
    now: () => count(/^cave:/),
    go: () => showCave('sondoong'),
  },
  {
    name: 'Star sailor',
    how: 'Fly to five places on the galaxy map',
    of: 1,
    now: did('done:starway'),
    go: () => showPlay('gaia'),
  },
  {
    name: 'There and back again',
    how: 'Fly to the Moon and come home safely',
    of: 1,
    now: did('done:journey'),
    go: () => moonway.start(),
  },
  {
    name: 'First geologist',
    how: 'Find the Genesis Rock on the Moon',
    of: 1,
    now: did('done:gem'),
    go: () => moonway.start(),
  },
  {
    name: 'Storm chaser',
    how: 'Live through one whole storm',
    of: 1,
    now: did('done:storm'),
    go: () => showStorm('tornado'),
  },
  {
    name: 'As small as it gets',
    how: 'Shrink all the way down to the quarks',
    of: 1,
    now: did('done:shrink'),
    go: () => showPlay('shrink'),
  },
  {
    name: 'Many sizes',
    how: 'Change your own size while you walk',
    of: 1,
    now: did('done:size'),
    go: () => visit('jezero'),
  },
  {
    name: 'Naturalist',
    how: 'Meet ten things that live or lie in the sea',
    of: 10,
    now: () => count(/^sealife:/),
    go: () => showSea('reef'),
  },
  {
    name: 'All kinds of weather',
    how: 'Fly through four different skies',
    of: 4,
    now: () => count(/^flysky:/),
    go: () => showPlay('fly'),
  },
  {
    name: 'In the shadow of the Moon',
    how: 'Stand under a total eclipse of the Sun',
    of: 1,
    now: did('done:totality'),
    go: () => eclipseOn('coxs'),
  },
  {
    name: 'No way back',
    how: 'Fall into Jupiter until your ship is crushed',
    of: 1,
    now: did('done:crushed'),
    go: () => showPlay('plunge'),
  },
  {
    name: 'Under the ice',
    how: 'Meet all six imagined animals in the sea of Europa',
    of: KINDS.length,
    now: () => count(/^alien:/),
    go: () => showPlay('sea'),
  },
  {
    name: 'Witness',
    how: 'Watch a star explode, to the end',
    of: 1,
    now: did('done:nova'),
    go: () => showPlay('nova'),
  },
  {
    name: 'Eyepiece',
    how: 'Look through four telescopes',
    of: 4,
    now: () => count(/^scope:/),
    go: () => showTelescope(),
  },
  {
    name: 'Star map reader',
    how: 'Look at ten stars on the star map',
    of: 10,
    now: () => count(/^atlas:/),
    go: () => showAtlas(),
  },
  {
    name: 'Far and wide',
    how: 'Visit 25 other star systems',
    of: 25,
    now: () => count(/^star:/),
    go: () => showAtlas(),
  },
  {
    name: 'Space diver',
    how: 'Dive from the edge of space and land safely',
    of: 1,
    now: did('done:dived-earth'),
    go: () => startDive(27.9881, 86.925),
  },
  {
    name: 'Right on the ring',
    how: 'Dive and land less than 60 m from the target',
    of: 1,
    now: did('done:bullseye'),
    go: () => startDive(29.977, 31.1325),
  },
  {
    name: 'Land on fire',
    how: 'Dive to the Moon and Mars, and brake with the engine',
    of: 2,
    now: () => count(/^done:dived-(moon|mars)$/),
    go: () => startDive(0.6741, 23.473, 'moon'),
  },
  {
    name: 'Sightseer',
    how: 'Read about twelve landmarks on the 3D map',
    of: 12,
    now: () => count(/^landmark:/),
    go: () => showMap('earth'),
  },
  {
    name: 'Uninvited guests',
    how: 'Put five objects from space over a city',
    of: 5,
    now: () => count(/^guest:/),
    go: () => showMap('earth'),
  },
  {
    name: 'Music of the worlds',
    how: 'Hear the orbits of five systems',
    of: 5,
    now: () => count(/^song:/),
    go: () => showSystem('toi178'),
  },
  {
    name: 'Under another sun',
    how: 'Look at the sky over a planet of another star',
    of: 1,
    now: did('done:theirsky'),
    go: () => showSystem('trappist'),
  },
  {
    name: 'Historian',
    how: `Watch all ${STORIES.length} stories`,
    of: STORIES.length,
    now: () => count(/^story:/),
    go: () => showStory('bigbang'),
  },
];
let toastOff = 0;
function toast(t: string) {
  const n = $('#toast');
  n.textContent = byHand(t);
  n.classList.add('on');
  clearTimeout(toastOff);
  toastOff = window.setTimeout(() => n.classList.remove('on'), 5200);
}
/** Goes to a place on some world and shows it on the globe, ready to land. */
const visit = (world: string) => {
  const p = PINS.find((x) => x.world === world)!;
  toBodyClean(solar.byId.get(p.body)!, () => pick(p));
};
/** Counts every jump. Work that is still being prepared for a place looks here first, and gives up when you have gone somewhere else since. */
let jumps = 0;
/** Ends whatever is going on, before a jump to somewhere else. */
function tidy() {
  jumps++;
  stopMove(false);
  wayBack.keep();
  teller.stop();
  unheard(nature);
  openingOn = 0;
  closePops();
  if (solar.toys.armed) disarm();
  if (stage === 'solar') {
    solar.axisOn = false;
    if (solar.toys.scars) solar.toys.clear();
  }
  if (arrive.on) arrive.leave();
  document.exitPointerLock?.();
  sound.start();
  intro(false);
  auto = false;
  stopTour();
  view(null);
  caption('');
  after = null;
  ground.active = false;
  if (stage !== 'surface') ground.settle();
  for (const k of ['landing', 'free', 'pilot', 'launch', 'seat', 'falling']) delete body.dataset[k];
  if (hole.fall >= 0) hole.climbOut();
  if (solar.pilot) solar.leave();
  solar.diving = 0;
  solar.hold = false;
  waitSkim = false;
  skimFor = null;
  delete body.dataset.skimfly;
  $('#count').hidden = true;
}
const noShow = (e: unknown) => {
  console.error(e);
  deepBusy = false;
  say('This one failed to load. Please try again.');
};
const groupOf = (d: (typeof DEEP)[number]) =>
  d.kind.startsWith('Phenomenon') || d.kind === 'Only an idea'
    ? 'Phenomena'
    : isGalaxy(d)
      ? 'Galaxies'
      : 'Stars and nebulae';
function showDeep(id: string) {
  clearTimeout(again);
  if (deepBusy) return;
  if (next) {
    again = window.setTimeout(() => showDeep(id), 250);
    return;
  }
  const d = DEEP.find((x) => x.id === id)!;
  deepBusy = true;
  tidy();
  mark(`deep:${id}`);
  void deep.ready(id, renderer).then(() => {
    deepBusy = false;
    const show = () => {
      deep.open(id);
      $('#deepinfo h2').textContent = d.name;
      $('#deepinfo .kind').textContent = d.kind;
      $('#deepinfo .line').textContent = d.line;
      $('#deepinfo .soft').textContent = d.truth;
      origin('#deepinfo', ofDeep(d));
      doings('#deepinfo', [
        ...(d.ly
          ? [
              ['How long to get there', 'clock', () => showExtra('travel', { name: d.name, ly: d.ly })] as [
                string,
                string,
                () => void,
              ],
            ]
          : []),
        ...(['pulsar', 'crab', 'magnetar'].includes(id)
          ? [
              ['Listen to it', 'ear', () => showExtra('listen', { id: id === 'magnetar' ? 'slow' : id })] as [
                string,
                string,
                () => void,
              ],
            ]
          : []),
        ...(['kilonova', 'm87', 'cygnus', 'lens'].includes(id)
          ? [['Bend the light', 'magnet', () => showExtra('light')] as [string, string, () => void]]
          : []),
        ...(['trappist', 'proxima', 'hotjupiter', 'superring', 'twosuns'].includes(id)
          ? [['Find a planet yourself', 'star', () => showExtra('transit')] as [string, string, () => void]]
          : []),
        ...(['pillars', 'orion', 'carina', 'crab', 'casa', 'kilonova', 'veil', 'sn1987a'].includes(id)
          ? [['Elements made here', 'core', () => showExtra('elements')] as [string, string, () => void]]
          : []),
      ]);
      const far =
        d.ly >= 1e9
          ? `${+(d.ly / 1e9).toFixed(1)} billion light-years`
          : d.ly >= 1e6
            ? `${+(d.ly / 1e6).toFixed(1)} million light-years`
            : `${d.ly.toLocaleString('en')} light-years`;
      $('#deepinfo dl').replaceChildren(
        ...([...(d.ly ? [['Distance', far]] : []), ...d.rows] as [string, string][]).flatMap(([k, v]) => [
          el('dt', k),
          el('dd', v),
        ]),
      );
      for (const n of document.querySelectorAll<HTMLElement>('#deepnav button')) {
        const on = n.dataset.id === id;
        n.hidden = groupOf(DEEP.find((x) => x.id === n.dataset.id)!) !== groupOf(d);
        n.setAttribute('aria-current', String(on));
        if (on)
          $('#deepnav').scrollTo({
            left: n.offsetLeft - innerWidth / 2 + n.offsetWidth / 2,
            behavior: 'smooth',
          });
      }
    };
    if (stage === 'deep') {
      fadeDir = 1;
      onDark = show;
    } else {
      show();
      goto('deep', 2.4, 0.2);
    }
  }, noShow);
}
for (const d of DEEP) {
  const n = el('button', d.name, { onclick: () => showDeep(d.id) });
  n.dataset.id = d.id;
  $('#deepnav').append(n);
}

// --- black holes ------------------------------------------------------------
function holeUi() {
  const d = hole.def;
  mark(`hole:${d.id}`);
  doings('#holeinfo', [
    ['Bend the light', 'magnet', () => showExtra('light')],
    ['Hear two holes meet', 'ear', () => showExtra('listen', { id: 'hole' })],
    ['Feed a black hole', 'orbit', () => showExtra('gravity')],
  ]);
  $('#holeinfo h2').textContent = d.name;
  $('#holeinfo .kind').textContent = d.kind;
  $('#holeinfo .line').textContent = d.line;
  $('#holeinfo .soft').textContent = d.truth;
  origin('#holeinfo', ofHole(d));
  $('#holeinfo dl').replaceChildren(...d.rows.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  $('#fallIn').hidden = d.path !== 'plain' || ['tiny', 'white'].includes(d.id);
  delete body.dataset.falling;
  for (const n of document.querySelectorAll<HTMLElement>('#holenav button')) {
    const on = n.dataset.id === d.id;
    n.setAttribute('aria-current', String(on));
    if (on)
      $('#holenav').scrollTo({ left: n.offsetLeft - innerWidth / 2 + n.offsetWidth / 2, behavior: 'smooth' });
  }
}
function showHole(id: string) {
  clearTimeout(again);
  if (deepBusy) return;
  if (next) {
    again = window.setTimeout(() => showHole(id), 250);
    return;
  }
  deepBusy = true;
  tidy();
  void hole.ready(id, renderer).then(() => {
    deepBusy = false;
    const show = () => {
      hole.enter(id);
      holeUi();
    };
    if (stage === 'hole') {
      fadeDir = 1;
      onDark = show;
    } else {
      show();
      goto('hole', 2.4, 0.22);
    }
  }, noShow);
}
for (const d of HOLES) {
  const n = el('button', d.name, { onclick: () => showHole(d.id) });
  n.dataset.id = d.id;
  $('#holenav').append(n);
}
const FALLING: [number, string][] = [
  [14, 'You have let go. From here on, only gravity steers.'],
  [6, 'A clock on your wrist runs normally. Far away, years are passing faster and faster.'],
  [2.2, 'Past this point nothing can circle the hole any more. Even light falls in.'],
  [0.96, 'You have crossed the horizon. You feel nothing special, but no path leads out any more.'],
  [0.42, 'Look back: the whole universe shrinks into a bright patch behind you.'],
];
let fellTo = 0;
$('#fallIn').onclick = () => {
  if (next || hole.fall >= 0) return;
  void hole.ready(hole.def.id, renderer, true).then(() => {
    if (stage !== 'hole') return;
    hole.dropIn();
    fellTo = 0;
    body.dataset.falling = '1';
    canvas.focus();
  });
};
const climb = () => {
  fadeDir = 1;
  onDark = () => {
    hole.climbOut();
    holeUi();
    caption('');
    hole.shiftGoal = roomy() ? 0.1 : 0;
  };
};
$('#fallOut').onclick = climb;
hole.onFallen = () => {
  mark('done:fall');
  say('This is where our knowledge ends. Every known equation breaks down at the centre.');
  setTimeout(() => {
    if (stage === 'hole' && hole.fall >= 0) climb();
  }, 6500);
};

// --- spacewalk --------------------------------------------------------------
function showEva() {
  if (deepBusy || next || stage === 'eva') return;
  deepBusy = true;
  tidy();
  say('Getting into your suit.');
  void eva
    .open()
    .then(() => pipe.warm(eva))
    .then(
      () => {
        deepBusy = false;
        mark('eva');
        eva.enter();
        evaUi();
        goto('eva', 2.2, 0.12);
        say(
          'You are 420 km up, falling around Earth at 27,600 km/h. Your jets push you gently. Take your time.',
        );
        evaUntil = time + 14;
        canvas.focus();
      },
      () => {
        deepBusy = false;
        say('The space station failed to load.');
      },
    );
}
let evaUntil = 0,
  litterWas = '';
/** Words and buttons for floating outside or inside. */
function evaUi() {
  const n = eva.indoor;
  $('#evaName').textContent = n ? eva.room || 'Harmony' : 'Spacewalk';
  $('#evaRoom').hidden = !n;
  $('#eva dl').hidden = $('#evaNote').hidden = n;
  $('#evaView').hidden = n;
  $('#evaIn').textContent = n ? 'Go outside' : 'Go inside';
  $('#evaKeys').replaceChildren(
    ...(n
      ? [
          ['W A S D', 'float'],
          ['Q E', 'down, up'],
          ['Shift', 'faster'],
        ]
      : [
          ['W A S D', 'jets'],
          ['Q E', 'down, up'],
          ['Shift', 'stronger'],
          ['V', 'view'],
        ]
    ).flatMap(([k, t]) => [el('kbd', k), ` ${t} `]),
  );
}
eva.onRoom = (name, text) => {
  $('#evaName').textContent = name;
  $('#evaRoom').textContent = text;
  mark(`room:${name.toLowerCase()}`);
};
/** Into the station, from anywhere. */
function showInside() {
  if (deepBusy || next) return;
  const here = stage === 'eva';
  if (here && eva.indoor) return;
  deepBusy = true;
  if (!here) {
    tidy();
    say('Opening the hatch.');
  } else toast('Opening the hatch');
  void eva
    .open()
    .then(() => eva.openInside(renderer))
    .then(
      async () => {
        if (here) {
          fadeDir = 1;
          holdDark = true;
          darkFor = 0;
          await new Promise((r) => setTimeout(r, 450));
        }
        eva.goInside(true);
        await pipe.warm(eva);
        holdDark = false;
        deepBusy = false;
        mark('inside');
        evaUi();
        if (!here) goto('eva', 2.2, 0.05);
        evaUntil = time + 12;
        canvas.focus();
      },
      () => {
        deepBusy = false;
        holdDark = false;
        say('The station’s rooms failed to load.');
      },
    );
}
$('#evaIn').onclick = () => {
  if (next || deepBusy) return;
  if (eva.indoor) {
    fadeDir = 1;
    onDark = () => {
      eva.goInside(false);
      evaUi();
    };
  } else showInside();
};
const evaView = () => {
  if (eva.indoor) return;
  eva.outside = !eva.outside;
  $('#evaView').textContent = eva.outside ? 'Helmet view' : 'See yourself';
};
$('#evaView').onclick = evaView;
$('#evaLeave').onclick = () => {
  if (!next) {
    document.exitPointerLock?.();
    toBodyClean(solar.byId.get('earth')!);
  }
};
$('#evaTime').onclick = () => {
  eva.rate = eva.rate > 1 / 200 ? 1 / 5560 : eva.rate < 1 / 1000 ? 1 / 260 : 1 / 60;
  $('#evaTime').textContent =
    eva.rate > 1 / 200 ? 'Orbit: 1 min' : eva.rate < 1 / 1000 ? 'Orbit: real time' : 'Orbit: 4 min';
};

// --- stories ----------------------------------------------------------------
function showStory(id: string) {
  if (deepBusy || next) return;
  deepBusy = true;
  tidy();
  mark(`story:${id}`);
  void story.ready(id, renderer).then(() => {
    deepBusy = false;
    const show = () => {
      story.open(id);
      const d = story.def;
      $('#storyName').textContent = d.name;
      $('#sureText').textContent = d.sure;
      $('#stepClock small').textContent = d.unit;
      stepWas = -1;
      storyExtras();
      $('#ticks').replaceChildren(
        ...d.steps.map((s) => {
          const n = el('button', '', {
            title: s[2],
            onclick: () => {
              story.seek(s[0] + 0.001);
              story.playing = true;
            },
          });
          n.setAttribute('aria-label', s[2]);
          n.style.left = `${s[0] * 100}%`;
          return n;
        }),
      );
      for (const n of document.querySelectorAll<HTMLElement>('#storynav button')) {
        const on = n.dataset.id === id;
        n.setAttribute('aria-current', String(on));
        if (on)
          $('#storynav').scrollTo({
            left: n.offsetLeft - innerWidth / 2 + n.offsetWidth / 2,
            behavior: 'smooth',
          });
      }
    };
    if (stage === 'story') {
      fadeDir = 1;
      onDark = show;
    } else {
      show();
      goto('story', 2.2, 0.2);
    }
  });
}
let stepWas = -1;
for (const [title, group] of [
  ['It happened', STORIES.filter((d) => d.when !== 'future')],
  ['It will, or might', STORIES.filter((d) => d.when === 'future')],
] as const) {
  $('#storynav').append(el('span', title));
  for (const d of group) {
    const n = el('button', d.name, { onclick: () => showStory(d.id) });
    n.dataset.id = d.id;
    $('#storynav').append(n);
  }
}
{
  $('#storynav').append(el('span', 'Missions'));
  for (const id of Object.keys(LANDINGS) as LandId[])
    $('#storynav').append(el('button', LANDINGS[id].name, { onclick: () => showLanding(id) }));
  $('#storynav').append(el('button', 'Everything we sent out', { onclick: () => showFlight('fleet') }));
}
/** Numbers and names that belong to the open story. */
let gaugeOut: HTMLElement[] = [],
  tagOut: HTMLElement[] = [];
function storyExtras() {
  const d = story.def;
  for (const n of tagOut) n.remove();
  $('#gaugebox').replaceChildren(...(d.gauges ?? []).flatMap((g) => [el('dt', g.name), el('dd', '')]));
  gaugeOut = [...$('#gaugebox').querySelectorAll<HTMLElement>('dd')];
  tagOut = (d.tags ?? []).map((t) => {
    const n = el('span', t.name, { className: 'tag' });
    $('#labels').append(n);
    return n;
  });
}
function storyMarks(show: boolean) {
  const d = story.def;
  if (!show) {
    for (const n of tagOut) n.style.opacity = '0';
    return;
  }
  (d.gauges ?? []).forEach((g, i) => {
    const v = Story.read(g.pts, story.t),
      big = Math.abs(v) >= 1e6;
    gaugeOut[i].textContent =
      `${big ? `${(v / 1e6).toFixed(1)} million` : g.digits ? v.toFixed(g.digits) : Math.round(Math.abs(v) > 3000 ? Math.round(v / 100) * 100 : v).toLocaleString('en')} ${g.unit}${g.name === 'Time' ? (v < -0.5 ? ' ago' : v > 0.5 ? ' from now' : '') : ''}`.replace(
        /^-/,
        '',
      );
  });
  (d.tags ?? []).forEach((t, i) => {
    const n = tagOut[i],
      on = story.t >= t.from && story.t <= t.to,
      p = story.spot(t.at, V);
    n.style.opacity = on && p.x > 0.02 && p.x < 0.98 ? '1' : '0';
    n.style.transform = `translate(${(p.x * innerWidth).toFixed(1)}px,${(p.y * innerHeight).toFixed(1)}px)`;
  });
}
const seek = $<HTMLInputElement>('#seek');
seek.oninput = () => {
  story.seek(Number(seek.value));
  story.playing = false;
};
const playPause = () => {
  if (story.t >= 1) story.seek(0);
  story.playing = !story.playing;
};
$('#storyPlay').onclick = playPause;
$('#storySpeed').onclick = () => {
  story.speed = story.speed === 1 ? 2 : story.speed === 2 ? 0.5 : 1;
  $('#storySpeed').textContent = `${story.speed === 0.5 ? '½' : story.speed}×`;
};
$('#storySure').onclick = () => {
  const t = $('#sureText');
  t.hidden = !t.hidden;
  $('#storySure').setAttribute('aria-expanded', String(!t.hidden));
};
function storyHud() {
  const k = story.step,
    s = story.def.steps[k];
  seek.value = String(story.t);
  seek.style.setProperty('--p', `${story.t * 100}%`);
  $('#storyPlay').textContent = story.playing ? 'Pause' : story.t >= 1 ? 'Replay' : 'Play';
  if (k !== stepWas) {
    stepWas = k;
    $('#stepTitle').textContent = s[2];
    $('#stepClock output').textContent = s[1];
    $('#stepText').textContent = s[3];
    const kn = s[4];
    $('#known').hidden = !kn;
    $('#known').textContent = kn ? KNOWN[kn] : '';
    $('#known').dataset.k = kn ?? '';
    $('#stepClock small').hidden =
      /^(the |today|afterwards|after that|around|in |any |a normal)/.test(s[1]) ||
      /ago$|the impact$/.test(s[1]);
    [...$('#ticks').children].forEach((n, i) => n.classList.toggle('done', i <= k));
  }
}
const leaveSpecial = () => {
  if (next) return;
  $('#sureText').hidden = true;
  deep.onLeave();
};
story.onLeave = lab.onLeave = sizes.onLeave = leaveSpecial;
$('#back').onclick = leaveSpecial;

// --- redshift lab -----------------------------------------------------------
const LAB: Record<LabMode, { name: string; line: string; max: number; ex: [string, number][] }> = {
  space: {
    name: 'Space expands',
    line: 'Space itself grows while light crosses it, and the light is stretched along the way. Longer waves look redder, so far galaxies are redder. This is how we know that the universe is expanding.',
    max: 1100,
    ex: [
      ['Nearby galaxy', 0.01],
      ['Quasar 3C 273', 0.158],
      ['Half the age of the universe', 0.8],
      ['Galaxy GN-z11', 10.6],
      ['Oldest light', 1089],
    ],
  },
  motion: {
    name: 'Things move',
    line: 'A star that moves away sends out stretched, redder light. One that comes closer is bluer. It works like the siren of an ambulance. Tiny shifts like this show us planets around other stars.',
    max: 1,
    ex: [
      ['Andromeda, coming closer', -0.001],
      ['10% of light speed, away', 0.1055],
      ['Half of light speed, away', 0.732],
      ['Half of light speed, closer', -0.4226],
    ],
  },
  gravity: {
    name: 'Gravity pulls',
    line: 'Light loses energy as it climbs away from something heavy, and time runs slower down there. The GPS satellites in the sky must correct for this every day.',
    max: 1,
    ex: [
      ['The Sun', 0.0000021],
      ['White dwarf Sirius B', 0.00027],
      ['Neutron star', 0.3],
      ['Close to a black hole', 0.95],
    ],
  },
};
const zed = $<HTMLInputElement>('#zed'),
  LINES: [number, string][] = [
    [393.4, 'Ca'],
    [434, 'Hγ'],
    [486.1, 'Hβ'],
    [517.3, 'Mg'],
    [589.3, 'Na'],
    [656.3, 'Hα'],
  ];
const toZ = (v: number) =>
    lab.mode === 'space'
      ? Math.exp(v ** 1.6 * Math.log(1101)) - 1
      : lab.mode === 'motion'
        ? v < 0.5
          ? (v - 0.5) * 1.2
          : (v - 0.5) * 2
        : v ** 2,
  fromZ = (z: number) =>
    lab.mode === 'space'
      ? (Math.log(1 + z) / Math.log(1101)) ** (1 / 1.6)
      : lab.mode === 'motion'
        ? z < 0
          ? 0.5 + z / 1.2
          : 0.5 + z / 2
        : Math.sqrt(z);
const fmtZ = (z: number) =>
  (Math.abs(z) < 0.0001
    ? z
        .toExponential(1)
        .replace('e-', ' × 10⁻')
        .replace(/(\d)$/, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])
    : Math.abs(z) < 0.01
      ? z.toFixed(4)
      : z < 20
        ? z.toFixed(3)
        : z.toFixed(0)
  ).replace('-', '−');
for (const [k, m] of Object.entries(LAB) as [LabMode, (typeof LAB)[LabMode]][]) {
  const n = el('button', m.name, { onclick: () => labMode(k) });
  n.dataset.m = k;
  $('#labmodes').append(n);
}
function labMode(m: LabMode) {
  lab.mode = m;
  $('#labline').textContent = LAB[m].line;
  for (const n of $('#labmodes').children)
    n.setAttribute('aria-pressed', String((n as HTMLElement).dataset.m === m));
  $('#labex').replaceChildren(...LAB[m].ex.map(([t, z]) => el('button', t, { onclick: () => setZ(z) })));
  $('#zedName').textContent = m === 'motion' ? 'Shift (left: coming closer, right: moving away)' : 'Redshift';
  setZ(LAB[m].ex[m === 'space' ? 1 : 2][1]);
}
function setZ(z: number, slide = true) {
  lab.z = z;
  if (slide) zed.value = String(fromZ(z));
  $('#zedOut').textContent = `z = ${fmtZ(z)}`;
  const f = 1 + z,
    rows: [string, string][] = [
      [
        'Waves stretched',
        `${f < 2 ? f.toFixed(f < 1.01 && f > 0.99 ? 5 : 3) : f < 100 ? f.toFixed(1) : f.toFixed(0)} times`,
      ],
      [
        'Green light arrives as',
        f * 530 < 380
          ? 'ultraviolet'
          : f * 530 < 450
            ? 'violet'
            : f * 530 < 495
              ? 'blue'
              : f * 530 < 570
                ? 'green'
                : f * 530 < 590
                  ? 'yellow'
                  : f * 530 < 620
                    ? 'orange'
                    : f * 530 < 750
                      ? 'red'
                      : f * 530 < 3e5
                        ? 'invisible infrared'
                        : 'microwaves',
      ],
    ];
  if (lab.mode === 'space') {
    const lb = lookback(z),
      yr = (v: number) => (v < 1 ? `${Math.round(v * 1000)} million` : `${v.toFixed(1)} billion`);
    rows.push(
      ['Light has travelled', `${yr(lb)} years`],
      ['Distance today', `${yr(distanceNow(z))} light-years`],
      ['Universe was', z > 500 ? '380,000 years old' : `${yr(Math.max(13.79 - lb, 0.0004))} years old`],
    );
  } else if (lab.mode === 'motion') {
    const b = (f * f - 1) / (f * f + 1);
    rows.push(
      [
        'Speed',
        `${Math.abs(b * 299792) < 1000 ? Math.round(Math.abs(b * 299792)) : Math.round(Math.abs(b * 299792) / 100) * 100} km/s`.replace(
          /\B(?=(\d{3})+ )/g,
          ',',
        ),
      ],
      ['Direction', b < 0 ? 'towards us' : 'away from us'],
      ['Of light speed', `${(Math.abs(b) * 100).toFixed(Math.abs(b) < 0.01 ? 2 : 0)}%`],
    );
  } else
    rows.push([
      'One hour there',
      z < 0.001
        ? `${(z * 3600).toFixed(z < 1e-5 ? 3 : 1)} s more passes here`
        : `${Math.round(f * 60)} minutes pass here`,
    ]);
  $('#labfacts').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  drawSpectrum(f);
}
function drawSpectrum(f: number) {
  const c = $<HTMLCanvasElement>('#spectrum'),
    x = c.getContext('2d')!,
    W = c.width,
    lo = 330,
    hi = 1130,
    X = (nm: number) => ((nm - lo) / (hi - lo)) * W;
  x.fillStyle = '#0b0909';
  x.fillRect(0, 0, W, c.height);
  x.font = '500 21px "Hanken Grotesk Variable", sans-serif';
  (
    [
      [24, 1, 'In the lab'],
      [112, f, 'As it reaches us'],
    ] as const
  ).forEach(([y, k, t]) => {
    for (let i = 0; i < W; i += 2) {
      const nm = lo + (i / W) * (hi - lo),
        [r, g, b] = spectrum(nm).map((v) => Math.round(255 * Math.pow(v, 0.55)));
      x.fillStyle = r + g + b ? `rgb(${r},${g},${b})` : nm < 400 ? '#1b1524' : '#1d1110';
      x.fillRect(i, y, 2, 54);
    }
    for (const [nm, name] of LINES) {
      const p = X(nm * k);
      if (p < -5 || p > W + 5) continue;
      x.fillStyle = '#000';
      x.fillRect(p - 2.5, y, 5, 54);
      x.strokeStyle = 'rgba(255,255,255,.55)';
      x.lineWidth = 1;
      x.strokeRect(p - 3, y - 0.5, 6, 55);
      x.fillStyle = '#f4ece2';
      x.textAlign = 'center';
      if (k === 1) x.fillText(name, p, y - 5);
    }
    x.textAlign = 'right';
    x.fillStyle = 'rgba(244,236,226,.75)';
    x.fillText(t, W - 14, y + 34);
  });
  x.strokeStyle = 'rgba(240,160,104,.75)';
  x.lineWidth = 2;
  for (const [nm] of LINES) {
    const a = X(nm),
      b = X(nm * f);
    if (b > W + 200) continue;
    x.beginPath();
    x.moveTo(a, 80);
    x.lineTo(b, 110);
    x.stroke();
  }
  if (X(393.4 * f) > W) {
    x.fillStyle = '#f0a068';
    x.textAlign = 'left';
    x.fillText('All the lines have moved far into the infrared →', 700, 146);
  }
}
zed.oninput = () => setZ(toZ(Number(zed.value)), false);
function showLab() {
  if (deepBusy || next || stage === 'lab') return;
  tidy();
  mark('lab');
  lab.enter();
  labMode('space');
  goto('lab', 1.8, 0.15);
}

// --- sizes ------------------------------------------------------------------
ITEMS.forEach((it, i) =>
  $('#sizenav').append(
    el('button', it.name, {
      onclick: () => {
        sizes.at = i;
        sizes.onPick();
      },
    }),
  ),
);
sizes.onPick = () => {
  const it = ITEMS[sizes.at],
    w = it.r * 2,
    e = it.r / 6.371e6;
  $('#sizeinfo h2').textContent = it.name;
  $('#sizeinfo .line').textContent = it.note;
  $('#sizeinfo .kind').textContent =
    `${w >= 1.496e11 * 0.5 ? `${(w / 1.496e11).toFixed(w > 1.5e12 ? 0 : 1)} times the distance from Earth to the Sun` : `${Number((w / 1000).toPrecision(w < 2e7 ? 5 : 3)).toLocaleString('en')} km wide`}${it.name === 'Earth' || e < 0.01 || w > 1e11 ? '' : `, ${e < 1 ? `${Math.round(e * 100)}% of Earth` : `${Number(e.toPrecision(2)).toLocaleString('en')} Earths across`}`}`;
  [...$('#sizenav').children].forEach((n, i) => {
    n.setAttribute('aria-current', String(i === sizes.at));
    if (i === sizes.at)
      $('#sizenav').scrollTo({
        left: (n as HTMLElement).offsetLeft - innerWidth / 2 + (n as HTMLElement).offsetWidth / 2,
        behavior: 'smooth',
      });
  });
  $<HTMLButtonElement>('#smaller').disabled = !sizes.at;
  $<HTMLButtonElement>('#bigger').disabled = sizes.at === ITEMS.length - 1;
};
// --- journey to the centre --------------------------------------------------
for (const id of Object.keys(WAYS))
  $('#corenav').append(
    el('button', WAYS[id].name, {
      onclick: () => {
        inside.open(id);
        mark(`inside:${id}`);
      },
    }),
  );
const big = (v: number) =>
  v >= 1e9
    ? `${Number((v / 1e9).toPrecision(2))} billion`
    : v >= 1e6
      ? `${Number((v / 1e6).toPrecision(2))} million`
      : v >= 1e3
        ? Number(v.toPrecision(2)).toLocaleString('en')
        : v >= 10
          ? String(Math.round(v))
          : v < 0.01
            ? 'less than 0.01'
            : v.toPrecision(2);
let coreLay = -1;
inside.onChange = () => {
  if (!inside.id) return;
  const w = inside.way,
    x = INTERIORS[inside.id],
    open = !document.querySelector('#coreAt:active');
  if (open) $<HTMLInputElement>('#coreAt').value = String(inside.goal * 1000);
  $('#core h2').textContent = w.name;
  $('#coreSure').textContent =
    `${x.sure}. Temperatures and pressures are rounded, and less certain the deeper you go.`;
  $('#coreField').hidden = !w.field;
  $('#coreField').setAttribute('aria-pressed', String(inside.field));
  $('#coreQuake').hidden = !w.quake;
  $('#coreFall').textContent = inside.falling
    ? 'Stop here'
    : inside.goal >= 0.999
      ? 'Back to the top'
      : 'Fall to the centre';
  $('#coreBack').textContent = inside.id === 'sun' ? 'Back to the Sun' : 'Back to the planet';
  [...$('#corenav').children].forEach((n, i) =>
    n.setAttribute('aria-current', String(Object.keys(WAYS)[i] === inside.id)),
  );
  coreLay = -1;
};
$<HTMLInputElement>('#coreAt').oninput = (e) => {
  inside.falling = false;
  inside.goal = Number((e.target as HTMLInputElement).value) / 1000;
  inside.onChange();
};
$('#coreFall').onclick = () => {
  if (inside.falling) inside.falling = false;
  else if (inside.goal >= 0.999) inside.goal = 0;
  else inside.falling = true;
  inside.onChange();
};
$('#coreField').onclick = () => {
  inside.field = !inside.field;
  if (inside.field && inside.goal > 0) {
    inside.goal = 0;
    inside.falling = false;
  }
  inside.onChange();
};
$('#coreQuake').onclick = () => {
  inside.goal = 0;
  inside.falling = false;
  inside.quake();
  inside.onChange();
  $('#coreNote').textContent =
    'Blue waves squeeze and stretch, and pass through everything. Yellow waves shake sideways, and cannot cross liquid. That is how we know the core is liquid. (Real waves also bend.)';
  coreLay = 0;
  quakeUntil = time + 14;
};
let quakeUntil = 0;
$('#coreBack').onclick = () => toBodyClean(solar.byId.get(inside.id)!);
function showCore(id = 'earth') {
  if (deepBusy || next) return;
  if (stage === 'inside') {
    inside.open(id);
    return;
  }
  tidy();
  mark(`inside:${id}`);
  inside.open(id);
  goto('inside', 1.8, 0.2);
}
function coreHud() {
  if (stage !== 'inside' && next !== 'inside') return;
  const h = inside.here,
    l = inside.layers[h.layer];
  if (h.layer !== coreLay && time > quakeUntil) {
    coreLay = h.layer;
    $('#coreLayer').textContent = l[0];
    $('#coreNote').textContent = `${l[3]}.`;
  }
  $('#coreKm').textContent = `${Math.round(h.km).toLocaleString('en')} km`;
  $('#coreT').textContent = `${h.c < 0 ? '−' : ''}${big(Math.abs(h.c)).replace('less than 0.01', '0')} °C`;
  $('#coreP').textContent = h.gpa * 9869 < 0.02 ? 'almost none' : `${big(h.gpa * 9869)} × air`;
  const box = $('#corelabels'),
    list = inside.labels();
  while (box.children.length < list.length) box.append(el('span'));
  [...box.children].forEach((n, i) => {
    const q = list[i],
      s = (n as HTMLElement).style;
    s.opacity = String(q?.o ?? 0);
    if (!q) return;
    if (n.textContent !== q.t) n.textContent = q.t;
    s.transform = `translate(${q.x * innerWidth}px, ${q.y * innerHeight}px) translate(-50%, -50%)`;
  });
}
$('#smaller').onclick = () => sizes.go(-1);
$('#bigger').onclick = () => sizes.go(1);
function showSizes() {
  if (deepBusy || next || stage === 'sizes') return;
  tidy();
  mark('sizes');
  sizes.enter();
  sizes.onPick();
  goto('sizes', 1.8, 0.15);
}

// --- rocket -----------------------------------------------------------------
/** Builds a world and compiles its shaders in the background, so that arriving never stalls. False if another world was chosen meanwhile. */
const openWorld = async (w: World) => {
  if (!(await ground.open(w))) return false;
  await Promise.race([ground.greens, pause(6000)]);
  await Promise.race([pipe.warm(ground).catch(() => {}), new Promise((r) => setTimeout(r, 25000))]);
  if (arrive.on && ground.world === w) coming = 'surface';
  return ground.world === w;
};
/** Goes to the launch pad on Earth. */
function toPad() {
  if (deepBusy || next) return;
  deepBusy = true;
  tidy();
  mark('rocket');
  const w = worldById('cape');
  void arrive
    .run(trip(solar.byId.get('earth')!, w), [
      ['Rolling out the rocket', pause(300).then(() => openWorld(w))],
      ['Checking the cockpit', pause(900).then(() => solar.readyFlight(renderer))],
    ])
    .then((ok) => {
      deepBusy = false;
      arrive.leave();
      if (!ok) {
        say('The launch pad failed to load.');
        return;
      }
      target = w;
      site = PINS.find((p) => p.world === 'cape') ?? null;
      buildSurfaceUi(w);
      marks2();
      solar.focus = solar.byId.get('earth')!;
      ground.active = true;
      mark('walk:cape');
      goto('surface', 0.6, 0.05);
      say('Your rocket is ready. Press Launch and you are in the pilot’s seat, or walk around first.');
      canvas.focus();
    });
}
let launchSoon = false;
function launch() {
  if (ground.aloft) return;
  if (next) {
    launchSoon = next === 'surface';
    return;
  }
  document.exitPointerLock?.();
  body.dataset.launch = '1';
  caption('');
  sound.start();
  ground.inside = true;
  ground.launch();
  mark('done:board');
}
$('#launch').onclick = launch;
ground.onTouchdown = () => {
  const byHand = ground.hand?.done;
  if (byHand) setTimeout(() => say(byHand), 1800);
  fadeDir = 1;
  onDark = () => {
    setWay(false);
    ground.stepOut();
    if (ground.world.body !== 'earth') mark('done:land');
    if (moonway.on) {
      moonway.down();
      return;
    }
    say(
      ground.world.body !== 'earth'
        ? 'You are down. Your rocket waits here for the way back: walk up to it and press E.'
        : `${ground.world.caption}.`,
    );
  };
};
ground.onOrbit = () => {
  if (next) return;
  if (moonway.on && moonway.up()) return;
  if (ground.world.system) {
    const w = ground.world;
    mark('done:takeoff');
    showSystem(w.system!, w.body);
    return;
  }
  const b = solar.byId.get(ground.world.body) ?? solar.byId.get('earth')!;
  mark(b.id === 'earth' ? 'done:launch' : 'done:takeoff');
  startPilot(b);
  goto('solar', 2.8, 0.1);
  say('You are in space. Pick a world for the autopilot, or steer yourself.');
};
// --- to the Moon and back, in one go ------------------------------------------
/** Leads through the whole journey. Each place is made ready while you are still on the way to it, so nothing ever has to load in front of you. */
const moonway = {
  on: false,
  stage: '' as 'pad' | 'out' | 'down' | 'moon' | 'home' | 'sea' | 'end' | '',
  moon: false,
  sea: false,
  began: 0,
  landed: 0,
  driven: 0,
  gem: false,
  start() {
    if (deepBusy || next) return;
    void moontrip
      .warm()
      .then(() => pipe.warm(moontrip))
      .catch(() => {});
    toPad();
    this.on = true;
    this.stage = 'pad';
    this.moon = this.sea = this.gem = false;
    this.began = Date.now();
    mark('moonway');
  },
  /** Off the ground: from the Earth or from the Moon. */
  up() {
    const home = ground.world.body === 'moon',
      cape = ground.cape;
    if (!home && !cape) return false;
    mark(home ? 'done:takeoff' : 'done:launch');
    delete body.dataset.launch;
    $('#count').hidden = true;
    $('#goal').hidden = true;
    ground.active = false;
    this.stage = home ? 'home' : 'out';
    this.driven += home ? (ground.rover?.driven ?? 0) : 0;
    playUi.open(moontrip);
    moontrip.go(home ? 'leave' : 'orbit');
    goto('trip', 2.6, 0);
    canvas.focus();
    caption('');
    const later = (f: () => void) => {
      const t = setInterval(() => {
        if (stage === 'trip' && !next) {
          clearInterval(t);
          setTimeout(f, 2500);
        } else if (!this.on) clearInterval(t);
      }, 300);
    };
    if (home)
      later(
        () =>
          void flyer
            .warm()
            .then(() => pipe.warm(flyer))
            .catch(() => {})
            .then(() => {
              this.sea = true;
            }),
      );
    else
      later(
        () =>
          void openWorld(worldById('apollo15')).then((ok) => {
            this.moon = ok;
            if (!ok) say('The Moon failed to load.');
          }),
      );
    return true;
  },
  /** The last kilometre to the Moon is yours. */
  land() {
    if (next || !this.on) return;
    const w = worldById('apollo15');
    this.stage = 'down';
    target = w;
    site = PINS.find((p) => p.world === 'apollo15') ?? null;
    buildSurfaceUi(w);
    body.dataset.landing = '1';
    marks2();
    const [x, z] = ground.level(950, 1830, 260);
    ground.byHand(x, z, Math.PI);
    ground.layGem(968, 2292);
    goto('surface', 2.4, 0.02);
    say('You have the controls. The mountain ahead is Hadley Delta, 3,500 metres high.');
    canvas.focus();
  },
  down() {
    this.stage = 'moon';
    this.landed = Date.now();
    mark('done:hand');
    setTimeout(() => {
      if (this.on && stage === 'surface')
        say('You are on the Moon. Your car stands next to you: press R to drive.');
    }, 5200);
  },
  water() {
    if (next || !this.on) return;
    this.stage = 'sea';
    flyer.splash(true);
    flyer.fall!.onOpen = () => {
      sound.game('boom');
      playUi.note('Three parachutes, each wider than a tennis court is long.', 9);
    };
    flyer.fall!.onWet = () => {
      sound.game('boom');
      nature.start();
      nature.once('water', 0.9, 0.8);
      nature.set({ waves: 0.7 });
      mark('done:journey');
      setTimeout(() => this.end(), 6500);
    };
    playUi.open(flyer);
    goto('fly', 1.8, 0.02);
  },
  end() {
    if (stage !== 'fly' || !flyer.fall) return;
    this.stage = 'end';
    const m = Math.max(1, Math.round((Date.now() - this.began) / 60000));
    playUi.end(
      'Welcome home',
      `You travelled about 800,000 kilometres, and came back to the only place where you can breathe outside.\nTime: ${m} minutes. The real trip takes about ten days.${this.gem ? '\nYou brought back the Genesis Rock. It is older than any mountain on Earth.' : '\nThe Genesis Rock is still waiting near Spur Crater.'}`,
      [
        {
          text: 'Once more',
          run: () => {
            playUi.end(null);
            this.on = false;
            nature.hush();
            this.start();
          },
        },
        {
          text: 'Back to space',
          main: true,
          run: () => {
            playUi.end(null);
            this.on = false;
            nature.hush();
            toBodyClean(solar.byId.get('earth')!);
          },
        },
      ],
      true,
    );
  },
  /** What to do next, and where it is. */
  hud() {
    const g = $('#goal'),
      h = ground.hand,
      hud = $('#handHud'),
      here = this.on && stage === 'surface' && !next;
    hud.hidden = !(here && h && !h.done);
    if (!hud.hidden && h) {
      const v = Math.hypot(h.v.x, h.v.z),
        d = Math.hypot(h.goal.x - ground.pos.x, h.goal.y - ground.pos.z);
      $('#haH').textContent = `${Math.max(0, Math.round(h.h))} m`;
      $('#haV').textContent = `${Math.max(0, h.sink).toFixed(1)} m/s`;
      $('#haS').textContent = `${v.toFixed(1)} m/s`;
      $('#haF').textContent = `${Math.round(h.fuel)}%`;
      $('#haD').textContent = metres(d);
      $('#haV').toggleAttribute('data-bad', h.h < 30 && h.sink > 3);
      $('#haS').toggleAttribute('data-bad', h.h < 30 && v > 2.5);
      $('#haMsg').textContent = h.auto
        ? h.msg || 'The computer is flying.'
        : h.msg ||
          (h.h > 250
            ? 'Fly towards the good ground.'
            : h.h > 40
              ? 'Slow down, and look for a flat place.'
              : 'Let go of W A S D. She stops by herself, and sinks slowly.');
      $('#haAuto').setAttribute('aria-pressed', String(h.auto));
      (hud.querySelector('.arrow') as HTMLElement).style.rotate =
        `${(ground.craft.look - Math.atan2(-(h.goal.x - ground.pos.x), -(h.goal.y - ground.pos.z))) * 57.2958}deg`;
    }
    const walk = here && this.stage === 'moon' && ground.active && !ground.aloft && !ground.landing;
    g.hidden = !walk;
    if (!walk) return;
    const m = ground.gem!,
      near = ground.toGem,
      to = m.got ? { x: ground.craft.x, z: ground.craft.z } : m,
      d = Math.hypot(to.x - ground.pos.x, to.z - ground.pos.z);
    $('#goalGet').hidden = !(near < 3 && !ground.driving);
    $('#goalText').textContent = m.got
      ? d < 12
        ? 'Press E to board. The way home is open.'
        : `Back to your rocket, ${metres(d)}`
      : near < 3
        ? ground.driving
          ? 'Step out of the car (R).'
          : 'There it is, the white one.'
        : near < 60
          ? `Something white glints here, ${metres(d)}`
          : `${ground.driving ? 'To' : 'Drive to'} Spur Crater, ${metres(d)}`;
    (g.querySelector('.arrow') as HTMLElement).style.rotate =
      `${(ground.yaw - Math.atan2(-(to.x - ground.pos.x), -(to.z - ground.pos.z))) * 57.2958}deg`;
  },
  watch() {
    if (
      this.on &&
      this.stage === 'pad' &&
      stage === 'surface' &&
      !next &&
      !arrive.on &&
      !deepBusy &&
      ground.cape &&
      !ground.aloft &&
      !fadeDir
    ) {
      this.stage = '';
      fadeDir = 1;
      onDark = () => {
        launch();
        say('You lie on your back, sixty metres above the ground, and wait.');
      };
    }
    if (flyer.fall && stage !== 'fly' && next !== 'fly') {
      flyer.splash(false);
      nature.hush();
    }
    if (stage !== 'trip' && next !== 'trip') moontrip.leave();
    if (this.on && !next && !deepBusy && !arrive.on && !['surface', 'trip', 'fly'].includes(stage)) {
      this.on = false;
      $('#goal').hidden = $('#handHud').hidden = true;
    }
    if (
      this.on &&
      stage === 'surface' &&
      !next &&
      !deepBusy &&
      !arrive.on &&
      ground.ready &&
      !ground.cape &&
      ground.world.id !== 'apollo15'
    )
      this.on = false;
  },
};
moontrip.moonReady = () => moonway.moon;
moontrip.seaReady = () => moonway.sea;
moontrip.onMoon = () => moonway.land();
moontrip.onSea = () => moonway.water();
ground.onGem = () => {
  moonway.gem = true;
  mark('done:gem');
  sound.game('gift');
  say(
    'The Genesis Rock. It is 4.46 billion years old, a piece of the very first crust of the Moon. David Scott and James Irwin found the real one here on 1 August 1971.',
  );
};
ground.onThunder = (d) => {
  if (stage === 'surface') sound.thunder(d);
};
function startPilot(b: Body) {
  solar.readyFlight(renderer);
  delete body.dataset.launch;
  delete body.dataset.landing;
  $('#count').hidden = true;
  ground.active = false;
  closeCut(false);
  solar.showSats = false;
  solar.board(b);
  body.dataset.pilot = body.dataset.seat = '1';
  $('#pView').textContent = 'Outside view';
  $('#pLook').setAttribute('aria-pressed', 'false');
  panel.hidden = true;
  $('#real').setAttribute('aria-pressed', 'false');
  $('#motion').setAttribute('aria-pressed', 'false');
  setRate(1, false);
  mark('rocket');
  canvas.focus();
  if (b.id === 'earth')
    setTimeout(() => {
      const p = solar.pilot;
      if (p?.near.id === 'earth' && !p.auto)
        solar.near3.meet(9, new THREE.Vector3(0, 0, -1).applyQuaternion(p.q), 'station');
    }, 9000);
}
function boardHere() {
  if (next || solar.diving || stage !== 'solar' || solar.pilot) return;
  if (fadeDir || holdDark) return;
  stopTour();
  caption('Closing the hatch', 2);
  const b = solar.focus.sat || solar.focus.craft ? solar.byId.get('earth')! : solar.focus;
  fadeDir = 1;
  holdDark = true;
  darkFor = 0;
  onDark = () => {
    startPilot(b);
    const t0 = performance.now(),
      wait = () => {
        if (performance.now() - t0 > 450 && (gentle.waiting < 1 || performance.now() - t0 > 3500)) {
          holdDark = false;
          fadeDir = -1;
          say(
            'Drag to steer, W for more power, 1 to 4 for the speed. Click any name to fly there by itself.',
          );
        } else setTimeout(wait, 60);
      };
    wait();
  };
}
function leavePilot(b = solar.pilot?.near) {
  if (!solar.pilot || !b) return;
  solar.leave(b);
  delete body.dataset.pilot;
  delete body.dataset.seat;
  sunPicked = b.id === 'sun';
  select(b);
}
$('#pLeave').onclick = () => leavePilot();
const cockpit = () => {
  const p = solar.pilot;
  if (!p) return;
  p.cockpit = !p.cockpit;
  $('#pView').textContent = p.cockpit ? 'Outside view' : 'Cockpit view';
  if (p.cockpit) body.dataset.seat = '1';
  else delete body.dataset.seat;
};
$('#pView').onclick = cockpit;
/** Lets go of the controls to look and move around; the ship flies on. */
const freeLook = (on = !solar.pilot?.free) => {
  const p = solar.pilot;
  if (!p) return;
  p.free = on;
  $('#pLook').setAttribute('aria-pressed', String(on));
  $('#pilotDock').dataset.free = on ? '1' : '';
  if (on) {
    mark('done:freelook');
    say(
      p.cockpit
        ? 'Free look. Drag to look around, W A S D to move, Q and E for down and up. F takes the controls again.'
        : 'Free look. Drag to go around the rocket, scroll to move closer or away. F takes the controls again.',
    );
  } else {
    caption('');
  }
};
$('#pLook').onclick = () => {
  freeLook();
  canvas.focus();
};
const canLand = (b: Body) => PINS.some((p) => p.body === b.id && p.world) || !!ENTER[b.id];
const pLand = () => {
  const p = solar.pilot;
  if (!p || !canLand(p.near) || p.reach > p.near.r * 6) return;
  const b = p.near;
  leavePilot(b);
  enter();
};
$('#pLand').onclick = pLand;
/** How strong the engine is. */
function setGear(n: number, tell = true) {
  solar.gear = clamp(n, 0, GEARS.length - 1);
  store.set('gear', String(solar.gear));
  [...$('#gears').children].forEach((b, i) => {
    b.setAttribute('aria-pressed', String(i === solar.gear));
    b.classList.toggle('lit', i <= solar.gear);
  });
  if (tell) {
    sound.game('tock');
    const q = $('#gears');
    q.classList.remove('kick');
    void q.offsetWidth;
    q.classList.add('kick');
    toast(`Speed: ${GEARS[solar.gear].name}`);
    if (solar.pilot && solar.pilot.throttle < 0.3 && n > 0) solar.pilot.throttle = 0.6;
  }
  canvas.focus();
}
GEARS.forEach((g, i) => {
  const b = el('button', '', {
    title: `${g.name} ( ${i + 1} )`,
    ariaLabel: `Speed: ${g.name}`,
    onclick: () => setGear(i),
  });
  $('#gears').append(b);
});
setGear(Number(store.get('gear') ?? 1), false);
/** Back into a flight that was left, at the same place and looking the same way. */
function toRocket(b: Body, off: THREE.Vector3, q: THREE.Quaternion, seat: boolean, goal: Body | null) {
  const put = () => {
    startPilot(b);
    solar.resume(off, q);
    if (!seat) cockpit();
    if (solar.pilot) solar.pilot.auto = goal;
    say(
      goal
        ? `Back in your rocket, on the way to ${the(goal)}.`
        : 'Back in your rocket, right where you were.',
    );
  };
  if (stage === 'solar') {
    if (solar.pilot) return;
    tidy();
    fadeDir = 1;
    onDark = put;
  } else {
    tidy();
    put();
    goto('solar', 1.8, 0.1);
  }
  canvas.focus();
}
/** Comes close enough to a world with a place to stand on, and the rocket goes down by itself after a short countdown, unless the pilot says no. */
const autoland = { on: store.get('autoland') !== '0', body: '', armed: false, left: 0, off: '', was: 0 };
const setAutoland = (on: boolean) => {
  autoland.on = on;
  store.set('autoland', on ? '1' : '0');
  for (const n of document.querySelectorAll('[data-autoland]')) n.setAttribute('aria-pressed', String(on));
  if (!on) stayUp();
};
const stayUp = () => {
  if (autoland.left > 0) say('Staying in space. Press “Land” when you want to go down.');
  autoland.left = 0;
  autoland.off = autoland.body;
  $('#goDown').hidden = true;
};
for (const n of document.querySelectorAll<HTMLElement>('[data-autoland]')) {
  n.setAttribute('aria-pressed', String(autoland.on));
  n.onclick = () => setAutoland(!autoland.on);
}
$('#goStay').onclick = () => {
  stayUp();
  canvas.focus();
};
$('#goNow').onclick = () => {
  $('#goDown').hidden = true;
  autoland.left = 0;
  pLand();
};
function closing(dt: number) {
  const A = autoland,
    p = solar.pilot;
  if (!p || stage !== 'solar' || next) {
    A.left = 0;
    A.armed = false;
    A.off = '';
    $('#goDown').hidden = true;
    return;
  }
  const b = p.near,
    d = p.reach / b.r;
  if (p.reach <= 0) return;
  if (A.body !== b.id) {
    A.body = b.id;
    A.armed = false;
    A.off = '';
    A.left = 0;
  }
  if (d > 1.5) {
    A.armed = true;
    A.off = '';
  }
  if (d < 0.3 && A.was >= 0.3) A.armed = true;
  A.was = d;
  const want =
    A.on && A.armed && A.off !== b.id && canLand(b) && d < 0.42 && !p.free && !p.auto && !grand.length;
  if (!want) {
    if (A.left > 0) {
      A.left = 0;
      $('#goDown').hidden = true;
    }
    return;
  }
  if (A.left <= 0) {
    A.left = 6;
    $('#goDown').hidden = false;
    $('#goName').textContent = $('#pLand').textContent || `Land on ${the(b)}`;
    sound.game('tock');
  }
  A.left -= dt;
  p.throttle = Math.min(p.throttle, 0.05);
  $('#goSecs').textContent = String(Math.max(1, Math.ceil(A.left)));
  $('#goDown').style.setProperty('--p', String(1 - A.left / 6));
  if (A.left <= 0) {
    A.left = 0;
    $('#goDown').hidden = true;
    mark('done:closeland');
    pLand();
  }
}
const the = (b: Body) => (b.id === 'moon' || b.id === 'sun' ? `the ${b.name}` : b.name);
const flyTo = (b: Body) => {
  if (!solar.pilot) return;
  solar.pilot.auto = b;
  say(`Autopilot on. Next stop: ${the(b)}.`);
  canvas.focus();
};
solar.onSight = solar.near3.onSight = (s) => {
  mark(`sight:${s.id}`);
  say(`${s.name}. ${s.text}`);
};
/** The simple rocket, or the realistic one. Both stay available. */
function setRig(real: boolean, tell = true) {
  rig.real = real;
  if (tell) store.set(lite.on ? 'rig-web' : 'rig', real ? 'real' : 'simple');
  ground.dressShip();
  for (const n of document.querySelectorAll<HTMLElement>('[data-rig]'))
    n.setAttribute('aria-pressed', String((n.dataset.rig === 'real') === real));
  if (tell) toast(real ? 'Realistic rocket' : 'Classic rocket');
}
for (const n of document.querySelectorAll<HTMLElement>('[data-rig]'))
  n.onclick = () => setRig(n.dataset.rig === 'real');
/** Which cabin the rocket has inside. */
function setCabin(id: typeof rig.cabin, tell = true) {
  rig.cabin = id;
  if (tell) store.set('cabin', id);
  for (const n of document.querySelectorAll<HTMLElement>('[data-cab]'))
    n.setAttribute('aria-pressed', String(n.dataset.cab === id));
  if (tell)
    void cabin()
      .load(renderer)
      .then(() => toast(id === 'new' ? 'New cockpit' : id === 'old' ? 'Older cabin' : 'Simple cockpit'));
}
for (const n of document.querySelectorAll<HTMLElement>('[data-cab]'))
  n.onclick = () => setCabin(n.dataset.cab as typeof rig.cabin);
{
  const c = store.get('cabin');
  setCabin(c === 'old' || c === 'simple' ? c : 'new', false);
}
/** The grand tour: one flight past all the great worlds. */
let grand: string[] = [],
  grandT = 0;
const GRAND = [
  'moon',
  'mars',
  'jupiter',
  'io',
  'europa',
  'saturn',
  'titan',
  'uranus',
  'neptune',
  'triton',
  'pluto',
];
function grandTour() {
  closePops();
  grand = GRAND.slice();
  mark('grand');
  nextStop();
}
function nextStop() {
  clearTimeout(grandT);
  const id = grand.shift();
  if (!id || !solar.pilot) {
    grand = [];
    return;
  }
  flyTo(solar.byId.get(id)!);
  solar.pilot.throttle = 1;
  say(`Grand tour, stop ${GRAND.length - grand.length} of ${GRAND.length}: ${the(solar.byId.get(id)!)}.`);
}
solar.onReach = (b) => {
  mark(`body:${b.id}`);
  say(`Welcome to ${the(b)}. ${b.facts.line}`);
  if (grand.length) {
    clearTimeout(grandT);
    grandT = window.setTimeout(nextStop, 11000);
  }
};
const outside = new Happenings(
  canvas,
  (h) => {
    mark(`happen:${h.id}`);
    say(`${h.name}. ${h.text}`);
  },
  (id) => {
    if (id === 'dust') sound.game('tock');
    if (id === 'flare') sound.game('warn');
  },
);
for (const id of [
  'sun',
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'io',
  'europa',
  'ganymede',
  'callisto',
  'saturn',
  'titan',
  'enceladus',
  'iapetus',
  'uranus',
  'miranda',
  'neptune',
  'triton',
  'pluto',
  'charon',
  'ceres',
  'eris',
  'haumea',
  'makemake',
  'sedna',
].filter((q) => solar.byId.has(q))) {
  const n = disc(id, id[0].toUpperCase() + id.slice(1), () => {
    grand = [];
    clearTimeout(grandT);
    flyTo(solar.byId.get(id)!);
  });
  n.classList.add('disc');
  n.dataset.id = id;
  $('#targets').append(n);
}
$('#grand').onclick = () => grandTour();
function pilotHud() {
  const p = solar.pilot!;
  {
    const f = flightPace(p.vel / LIGHT),
      v = f.text;
    $('#pTime').textContent = f.time;
    $('#pSpeed').textContent = v;
    const L = $('#tripLine');
    L.classList.toggle('on', !!p.auto && solar.left > p.auto.r * 3);
    if (p.auto) {
      L.style.setProperty('--p', solar.gone.toFixed(3));
      $('#tlTo').textContent = `${p.auto.name}, ${far(solar.left)}`;
      $('#tlFrom').textContent = f.short ? `${v}, ${f.short}` : v;
    }
  }
  ($('#thr i') as HTMLElement).style.width = `${p.throttle * 100}%`;
  const t = solar.eta;
  $('#pTrip').hidden = !p.auto;
  if (p.auto) {
    const L = solar.left / LIGHT;
    $('#pTrip').textContent =
      `${far(solar.left)} to go. Light needs ${L < 90 ? `${Math.round(L)} seconds` : L < 5400 ? `${Math.round(L / 60)} minutes` : `${(L / 3600).toFixed(1)} hours`} for that.${t > 3 && t < 900 && p.throttle > 0.4 ? ` You arrive in about ${t < 60 ? `${Math.round(t / 5) * 5} s` : `${Math.round(t / 60)} min`}.` : ''}`;
  }
  $('#pNear').textContent = p.auto
    ? `Flying to ${the(p.auto)}`
    : p.reach < p.near.r * 30
      ? `Near ${the(p.near)}`
      : 'Between worlds';
  const l = $('#pLand'),
    ok = canLand(p.near) && p.reach < p.near.r * 6;
  l.hidden = !ok;
  if (ok)
    l.textContent = PINS.some((q) => q.body === p.near.id && q.world)
      ? `Land on ${p.near.id === 'moon' ? 'the Moon' : p.near.name}`
      : ENTER[p.near.id];
  for (const n of $('#targets').children)
    n.setAttribute('aria-pressed', String((n as HTMLElement).dataset.id === p.auto?.id));
}

// --- solar system -----------------------------------------------------------
const panel = $('#panel');
let sunPicked = false,
  rateChosen = false,
  site: Pin | null = null;
const ENTER: Record<string, string> = {
  earth: 'Fly into a storm',
  jupiter: 'Fly into the clouds',
  saturn: 'Fly into the clouds',
  uranus: 'Fly into the clouds',
  neptune: 'Fly into the clouds',
  sun: 'Fly over the surface',
};
let queued: Body | null = null;
function select(b: Body) {
  if (next === 'solar') {
    queued = b;
    return;
  } // finish arriving first
  if (next || solar.diving) return;
  if (moving && !moveOwn) stopMove(false);
  if (b.id !== 'sun' || !solar.motionGoal) $('#motion').setAttribute('aria-pressed', 'false');
  if (b !== solar.focus) {
    if (solar.toys.armed) disarm();
    solar.axisOn = false;
  }
  solar.go(b);
  site = null;
  if (!b.moon?.small) mark(`body:${b.id}`);
  for (const n of document.querySelectorAll<HTMLElement>('#bodies button'))
    n.setAttribute('aria-current', String(n.dataset.id === b.id));
  panel.hidden = b.id === 'sun' && !sunPicked;
  sunPicked = false;
  panel.style.setProperty('--accent', b.color);
  $('#panel h2').textContent = b.name;
  $('#panel .kind').textContent = b.moon ? `Moon of ${b.parent!.name}` : b.facts.kind;
  $('#close').textContent = b.parent ? `Back to ${b.parent.name}` : 'Back to the Sun';
  $('#close').hidden = b.id === 'sun';
  extras(b);
  origin('#panel .inner', ofBody(b));
  $('#panel .line').textContent = b.facts.line;
  closeCut(false);
  $('#panel dl').replaceChildren(...b.facts.rows.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  const spots = PINS.filter((p) => p.body === b.id && p.world);
  panel.toggleAttribute('data-sites', spots.length > 1);
  $('#siteCount').textContent = String(spots.length);
  if (panel.dataset.tab !== 'about' || !panel.dataset.tab) tab('about');
  foldPanel(panel);
  $('#sites').replaceChildren(
    ...(spots.length > 1
      ? spots.map((p) => {
          const n = el('button', p.name, { onclick: () => pick(p) });
          n.append(
            el(
              'small',
              b.id === 'mars' && p.name.startsWith('Olympus')
                ? ''
                : `${Math.abs(Math.round(p.lat))}°${p.lat < 0 ? 'S' : 'N'}`,
            ),
          );
          n.dataset.w = p.world!;
          return n;
        })
      : []),
  );
  const l = $('#land');
  l.hidden = !spots.length && !ENTER[b.id];
  l.textContent = spots.length ? `Land at ${spots[0].name}` : (ENTER[b.id] ?? '');
  if (spots.length) {
    site = spots[0];
    $('#sites button')?.setAttribute('aria-pressed', 'true');
    void openWorld(worldById(spots[0].world!)).catch(() => {});
  }
  solar.shiftTarget = panel.hidden || !wideUi() ? 0 : innerWidth > 900 ? 0.09 : 0.18;
  if (!rateChosen) setRate(b.id === 'sun' ? 6 * 86400 : b.small ? 86400 : b.sat ? 60 : spinRate(b), false);
}
/** A speed of time at which one turn of a world takes about 40 seconds. */
const spinRate = (b: Body) =>
  b.planet
    ? clamp((Math.abs(360 / b.planet.w[1]) * 86400) / 40, 700, 864000)
    : b.moon
      ? clamp((Math.abs(b.moon.days) * 86400) / 70, 600, 86400)
      : 900;
/** Chooses a landmark on the globe. */
function pick(p: Pin) {
  if (next || solar.diving) return;
  stopTour();
  solar.visit(p.lat, p.lon);
  if (!rateChosen) setRate(1, false);
  solar.distTarget = solar.focus.r * (p.world ? 3 : 3.4);
  $('#panel .line').textContent = p.note;
  if (p.world && panel.dataset.sites !== undefined) tab('places');
  if (p.world) {
    site = p;
    $('#land').textContent = `Land at ${p.name}`;
    for (const n of document.querySelectorAll<HTMLElement>('#sites button'))
      n.setAttribute('aria-pressed', String(n.dataset.w === p.world));
    void openWorld(worldById(p.world)).catch(() => {}); // starts building while you look
  }
}
solar.onPick = (b) => {
  if (solar.pilot) {
    flyTo(b);
    return;
  }
  stopTour();
  sunPicked = b.id === 'sun';
  select(b);
};
$('#close').onclick = () => {
  stopTour();
  select(solar.focus.parent ?? solar.byId.get('sun')!);
};

/** Buttons that only some bodies have. */
function extras(b: Body) {
  const out: HTMLElement[] = [];
  if (solar.canCut(b))
    out.push(
      el('button', 'Look inside', { id: 'cut', onclick: () => (solar.cutGoal ? closeCut() : openCut()) }),
    );
  if (b.id === 'earth') {
    const n = el('button', 'Satellites', {
      onclick: () => {
        solar.showSats = !solar.showSats;
        n.setAttribute('aria-pressed', String(solar.showSats));
        solar.distTarget = solar.showSats ? b.r * 17 : solar.viewDist(b);
        if (solar.showSats) {
          solar.swarm.set(false);
          closeCut();
          if (!rateChosen) setRate(60, false);
          say(
            'Ninety-four well-known satellites, at their true heights. Zoom in for the low ones, and click a name.',
          );
        }
      },
    });
    n.setAttribute('aria-pressed', String(solar.showSats));
    out.push(n);
  }
  if (SHIELDS[b.id]) {
    const n = el('button', 'Magnetic shield', { onclick: () => showShield(b.id) });
    n.dataset.shield = '1';
    n.setAttribute('aria-pressed', String(solar.shapes.shield === b.id));
    out.push(n);
  }
  if (b.id === 'sun')
    for (const s of SHAPES) {
      const n = el('button', s.name, { onclick: () => showShape(s.id) });
      n.dataset.shape = s.id;
      n.setAttribute('aria-pressed', String(solar.shapes.on === s.id));
      out.push(n);
    }
  if (WAYS[b.id]) out.push(el('button', 'Journey to the centre', { onclick: () => showCore(b.id) }));
  if (b.id === 'earth')
    for (const [t, w, note] of [
      [
        'Everything in orbit',
        false,
        'More than 3,000 satellites on their stored orbits. Blue is Starlink, green is navigation, orange is the high ring where TV satellites stand still over one place. “Live numbers” in the menu has today’s full list.',
      ],
      [
        'Space debris',
        true,
        'Each red dot stands for a piece larger than a fist. Radar follows more than 30,000 of them. Dots are drawn far larger than life: the real ones are a long way apart.',
      ],
    ] as [string, boolean, string][]) {
      const n = el('button', t, {
        className: 'swarm',
        onclick: () => {
          const s = solar.swarm,
            now = s.on && s.wrecks === w;
          s.set(!now, w);
          document
            .querySelectorAll('#extras .swarm')
            .forEach((q) => q.setAttribute('aria-pressed', String(q === n && !now)));
          if (!now) {
            if (solar.showSats) {
              solar.showSats = false;
              extras(b);
            }
            closeCut();
            solar.distTarget = b.r * (w ? 6 : 17);
            solar.daySide();
            if (!rateChosen) setRate(60, false);
            say(note);
            mark(w ? 'debris' : 'swarm');
          }
        },
      });
      n.setAttribute('aria-pressed', String(solar.swarm.on && solar.swarm.wrecks === w));
      out.push(n);
    }
  if (b.small && b.small.el.e < 1 && b.small.kind !== 'Spacecraft' && b.small.kind !== 'Dwarf planet')
    out.push(
      el('button', 'Next pass by the Sun', {
        onclick: () => {
          const d = solar.toPerihelion(b);
          setRate(86400, false);
          solar.distTarget = b.small!.kind.includes('omet') ? 26 : solar.viewDist(b);
          say(
            `${b.name} is next closest to the Sun around ${d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}.`,
          );
        },
      }),
    );
  if (MAPPED.includes(b.id))
    out.unshift(
      el('button', 'Zoom to the 3D map', {
        title: 'Down from the round globe to real mountains',
        onclick: () => showMap(b.id as MapWorld),
      }),
    );
  if (b.id === 'earth')
    out.unshift(
      el('button', 'The sky tonight', {
        title: 'Stars and planets over your city',
        onclick: () => showSky(),
      }),
      el('button', 'See the planets from here', {
        title: 'Through a telescope, from the ground',
        onclick: () => showTelescope(40, 'saturn'),
      }),
    );
  if (['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'].includes(b.id))
    out.push(
      el('button', 'See it from Earth', {
        title: 'Through a telescope, from your place',
        onclick: () => showTelescope(40, b.id),
      }),
    );
  if (b.id === 'sun')
    out.unshift(
      el('button', 'Map of other suns', {
        title: 'Every star with known planets',
        onclick: () => showAtlas(),
      }),
      el('button', 'Famous space flights', { onclick: () => showFlight('v1') }),
      el('button', 'Plan your own mission', { onclick: () => showExtra('plan') }),
    );
  if (b.id === 'earth')
    out.push(
      el('button', 'Fly into a storm', {
        onclick: () => {
          site = null;
          solar.site = null;
          enter();
        },
      }),
    );
  // Things to play with, on nearly every world
  const flip = (text: string, on: () => boolean, run: () => void, tip = '') => {
    const n = el('button', text, {
      title: tip,
      onclick: () => {
        run();
        n.setAttribute('aria-pressed', String(on()));
      },
    });
    n.setAttribute('aria-pressed', String(on()));
    out.push(n);
  };
  const solid = !b.sat && !b.craft && b.small?.kind !== 'Spacecraft';
  if (solid)
    flip(
      'Throw asteroids',
      () => solar.toys.armed,
      () => throwing(b),
      'Click the world to hit it',
    );
  if (b.planet)
    flip(
      'Show how it turns',
      () => solar.axisOn,
      () => turning(b),
    );
  if (solid && b.km > 1000)
    flip(
      b.id === 'earth' ? 'Put the Moon beside it' : 'Put Earth beside it',
      () => solar.toys.hasTwin,
      () => beside(b),
      'At true size',
    );
  if (b.planet && b.id !== 'saturn')
    flip(
      'Give it rings',
      () => solar.toys.hasRings,
      () => ringed(b),
      'Saturn’s rings, just for fun',
    );
  if (PULL[b.id]) out.push(el('button', 'Drop a hammer', { onclick: () => showExtra('drop', { id: b.id }) }));
  if (LISTEN.includes(b.id))
    out.push(el('button', 'Listen to it', { onclick: () => showExtra('listen', { id: b.id }) }));
  if (b.id !== 'earth' && !b.sat)
    out.push(
      el('button', 'How long to get there', {
        onclick: () => {
          const e = solar.byId.get('earth')!;
          showExtra('travel', {
            name: b.name,
            km:
              b.id === 'moon'
                ? 384400
                : b.parent && b.parent !== e
                  ? b.parent.au.distanceTo(e.au) * 1.496e8
                  : b.au.distanceTo(e.au) * 1.496e8,
          });
        },
      }),
    );
  if (b.sat?.model === 'iss') out.push(el('button', 'Go outside', { onclick: showEva }));
  if (CLOSE[b.id])
    out.push(
      el('button', 'Fly low', { title: 'Close to the surface, at true size', onclick: () => flyLow(b.id) }),
    );
  if (!b.sat && !b.craft) out.push(el('button', 'Take the rocket', { onclick: boardHere }));
  // Pages about this world, and the great things to do that begin here
  const tryIt: HTMLElement[] = [];
  for (const [k, name, list] of ABOUT)
    if (list.includes(b.id)) tryIt.push(el('button', name, { onclick: () => showExtra(k, { id: b.id }) }));
  const big = (BIG[b.id] ?? []).flatMap(([name, id]) => {
    const hit = HITS.find((q) => q.id === id);
    return hit ? [el('button', name, { title: hit.sub, onclick: open(hit.run) })] : [];
  });
  for (const n of [...big, ...tryIt, ...out]) {
    n.classList.add('tile');
    n.dataset.i = iconFor(n.textContent!);
  }
  const go2: HTMLElement[] = STEPS[b.id]
    ? [
        el('button', b.id === 'sun' ? 'See the Sun move' : 'See how it moves', {
          title: 'How it turns and travels, with real numbers',
          onclick: () => showMove(b.id),
        }),
        ...(b.id === 'sun'
          ? [
              el('button', 'The solar system in motion', {
                title: 'All planets on their paths',
                onclick: () => showMove('system'),
              }),
            ]
          : []),
      ]
    : [];
  for (const n of go2) {
    n.classList.add('tile');
    n.dataset.i = 'motion';
  }
  const part = (name: string, l: HTMLElement[]) => (l.length ? [el('h3', name), ...l] : []);
  $('#extras').replaceChildren(
    ...part('Motion', go2),
    ...part('Go there', big),
    ...part('Find out', tryIt),
    ...(big.length || tryIt.length ? part('Look and play', out) : out),
  );
}
const ABOUT: [Extra, string, string[]][] = [
  [
    'suit',
    'Without a spacesuit',
    ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'europa', 'titan', 'pluto'],
  ],
  ['sunset', 'Watch the sunset', ['mercury', 'venus', 'earth', 'moon', 'mars', 'titan', 'uranus', 'pluto']],
  [
    'weather',
    'Weather today',
    ['mercury', 'venus', 'earth', 'moon', 'mars', 'jupiter', 'saturn', 'titan', 'uranus', 'neptune'],
  ],
  ['radio', 'Drive a rover by radio', ['moon', 'mars']],
  ['moonmonth', 'The Moon, month by month', ['earth', 'moon']],
];
const BIG: Record<string, [string, string][]> = {
  earth: [
    ['To the Moon and back', 'moonway'],
    ['Fly a plane', 'fly'],
    ['Dive into the sea', 'sea:reef'],
    ['Walk through caves', 'cave:sondoong'],
    ['Stand inside a tornado', 'storm:tornado'],
    ['Total eclipse', 'eclipse:coxs'],
    ['Dock with the space station', 'dock'],
    ['Build your own rocket', 'build'],
    ['Time machine', 'time'],
    ['Shrink into your hand', 'shrink'],
  ],
  moon: [
    ['To the Moon and back', 'moonway'],
    ['Drive the Moon car', 'drive:moon'],
    ['Watch the landing of Apollo 11', 'land:apollo'],
  ],
  mars: [
    ['Drive a rover', 'drive:mars'],
    ['Watch the landing of Perseverance', 'land:rover'],
  ],
  sun: [
    ['Fly between real stars', 'gaia'],
    ['Stand under a supernova', 'nova'],
    ['Time machine', 'time'],
  ],
  jupiter: [['Fall into Jupiter', 'plunge']],
  europa: [['Dive under the ice', 'europasea']],
  titan: [['Watch the landing of Huygens', 'land:huygens']],
};
const LISTEN = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];
let rock = 2;
/** Every click throws a rock at the world in view. */
function throwing(b: Body) {
  const t = solar.toyBox();
  t.armed = !t.armed;
  t.clear();
  body.toggleAttribute('data-throwing', t.armed);
  if (!t.armed) {
    caption('');
    return;
  }
  closeCut();
  sound.start();
  if (!rateChosen) setRate(1, false);
  t.size = ROCKS[rock][1];
  if (b.id !== 'sun') solar.daySide();
  say(`Click ${b.name} to throw a rock at it. Choose the size below.`);
  setTimeout(() => {
    if (t.armed && solar.focus === b) solar.throwAt(innerWidth * (0.5 - solar.lean), innerHeight * 0.46);
  }, 1900);
}
const disarm = () => {
  solar.toys.armed = false;
  delete body.dataset.throwing;
};
ROCKS.forEach(([t], i) => {
  const n = el('button', t, {
    onclick: () => {
      rock = i;
      solar.toys.size = ROCKS[i][1];
      for (const q of $('#rocks').children) q.setAttribute('aria-pressed', String(q === n));
    },
  });
  n.setAttribute('aria-pressed', String(i === rock));
  $('#rocks').append(n);
});
$('#rockDone').onclick = () => {
  solar.toys.clear();
  disarm();
  caption('');
  extras(solar.focus);
};
solar.toys.onHit = (b, size, km) => {
  sound.game('boom');
  mark(`hit:${b.id}`);
  const s = size < 1000 ? `${size} m` : `${size / 1000} km`;
  if (stage !== 'solar') return;
  say(
    b.id === 'sun'
      ? `A rock of ${s} would boil away before it reached the light of the Sun. The Sun would not notice.`
      : ['jupiter', 'saturn', 'uranus', 'neptune'].includes(b.id)
        ? `No crater: ${b.name} has no ground. The rock explodes in the clouds and leaves a dark bruise, as comet Shoemaker-Levy 9 did on Jupiter in 1994. The marks here are drawn larger.`
        : b.id === 'venus' && size < 1000
          ? 'The thick air of Venus breaks up a rock this small before it lands. There are no small craters there.'
          : `A rock of ${s} leaves a crater about ${km < 10 ? km.toFixed(1) : Math.round(km).toLocaleString('en')} km wide here.${b.id === 'earth' ? (size >= 1e5 ? ' The sea would boil and no animal would live.' : size >= 1e4 ? ' One like this ended the age of the dinosaurs.' : size >= 1000 ? ' The whole world would feel it.' : ' A whole region would be destroyed.') : km > b.km * 1.4 ? ' That is almost as wide as the world itself: it could break apart.' : ''}`,
  );
};
const TILT: Record<string, string> = {
  mercury: 'It turns once in 59 days and stands almost upright. From one sunrise to the next takes 176 days.',
  venus: 'It turns backwards, once in 243 days. That is slower than its year, and the Sun rises in the west.',
  earth: 'It turns once in 23 hours 56 minutes, and leans by 23.4°. The lean gives us summer and winter.',
  mars: 'A day lasts 24 hours 37 minutes, and it leans by 25.2°. So Mars has seasons too, twice as long as ours.',
  jupiter:
    'It turns once in 9 hours 56 minutes, faster than any other planet. That makes it bulge in the middle.',
  saturn:
    'It turns once in about 10 hours 33 minutes and leans by 26.7°. That is why we see its rings from above and then from below.',
  uranus: 'It lies on its side, tilted by 98°. Each pole has 42 years of sunlight, then 42 years of night.',
  neptune: 'It turns once in 16 hours, and leans by 28.3°. Each season lasts 40 years.',
};
// --- how it moves -----------------------------------------------------------
let moving: {
    id: string;
    step: Step;
    t0: number;
    ms: number;
    clocks: Map<Body, number>;
    rate: number;
    chosen: boolean;
  } | null = null,
  moveK = 1,
  moveBase = 1,
  moveOwn = false,
  moveAt = 0;
/** Every planet, the Moon, the Sun and the whole solar system in motion, with real numbers. The date runs on while you watch, and goes back afterwards. */
function showMove(id: string, step?: Step) {
  const b = solar.byId.get(id === 'system' ? 'sun' : id)!;
  toBodyClean(b, () => {
    stopMove(false);
    stopTour();
    closeCut();
    if (solar.toys.armed) disarm();
    solar.shapes.on && solar.shapes.toggle(solar.shapes.on);
    moving = {
      id,
      step: STEPS[id][0],
      t0: performance.now(),
      ms: solar.ms,
      clocks: new Map(solar.bodies.map((q) => [q, q.clock])),
      rate: solar.rate,
      chosen: rateChosen,
    };
    body.dataset.moving = '1';
    mark(`move:${id}`);
    caption('');
    $('#moveBar h2').textContent =
      id === 'system'
        ? 'The solar system moves'
        : `How ${id === 'sun' ? 'the Sun' : id === 'moon' ? 'the Moon' : b.name} moves`;
    $('#moveSteps').replaceChildren(
      ...STEPS[id].map((k) => {
        const n = el(
          'button',
          k === 'moons' && id === 'moon'
            ? 'Around Earth'
            : k === 'moons' && id === 'earth'
              ? 'Its Moon'
              : STEP[k],
          { onclick: () => moveTo(k) },
        );
        n.dataset.k = k;
        return n;
      }),
    );
    moveTo(step ?? STEPS[id][0]);
  });
}
function moveTo(k: Step) {
  const m = moving;
  if (!m || next) return;
  m.step = k;
  const b = solar.byId.get(m.id === 'system' ? 'sun' : m.id)!,
    sun = solar.byId.get('sun')!,
    planet = b.id === 'moon' ? solar.byId.get('earth')! : b,
    fly = (to: Body, dist: number) => {
      moveOwn = true;
      solar.go(to, 2.2, dist);
      moveOwn = false;
    };
  solar.axisOn = solar.sunTurns = solar.wobble = false;
  solar.marked = '';
  if (solar.motionGoal) solar.showMotion(false);
  for (const n of $('#moveSteps').children)
    n.setAttribute('aria-pressed', String((n as HTMLElement).dataset.k === k));
  const narrow = innerWidth < innerHeight ? 1.7 : 1,
    days = (p: Body) => 365.25 * p.planet!.el[0] ** 1.5;
  let say2 = '',
    rate = 86400;
  if (k === 'spin') {
    fly(b, b.id === 'sun' ? b.r * 6 * narrow : solar.viewDist(b));
    solar.axisOn = true;
    solar.sunTurns = b.id === 'sun';
    rate = b.id === 'sun' ? (25.38 * 86400) / 16 : spinRate(b) * 2.4;
    say2 = b.id === 'sun' ? TALK.spinsun : (TILT[b.id] ?? '');
  } else if (k === 'orbit') {
    solar.marked = planet.id;
    fly(sun, planet.pos.length() * 2.9 * narrow);
    solar.pitchGoal = 0.85;
    rate = (days(planet) * 86400) / 22;
    say2 = ORBIT[m.id];
  } else if (k === 'moons') {
    const l = solar.byId.get(LEAD[m.id])!;
    fly(planet, solar.viewDist(planet));
    solar.placeAll();
    solar.distTarget = Math.max(l.pos.distanceTo(planet.pos), planet.r * 3) * 3.1 * narrow;
    solar.pitchGoal = m.id === 'uranus' ? 0.35 : 0.6;
    rate = (Math.abs(l.moon!.days) * 86400) / 15;
    say2 = MOONS[m.id];
  } else if (k === 'wobble') {
    solar.wobble = true;
    fly(sun, sun.r * 9 * narrow);
    solar.pitchGoal = 1.2;
    rate = (12 * 365.25 * 86400) / 16;
    say2 = TALK.wobble;
  } else if (k === 'galaxy') {
    solar.showMotion(true);
    rate = 864000 * 2;
    say2 = TALK.galaxy;
  } else {
    const far2 = solar.byId.get(k === 'inner' ? 'mars' : 'neptune')!;
    solar.marked = '*';
    fly(sun, far2.pos.length() * 2.75 * narrow);
    solar.pitchGoal = 0.72;
    rate = k === 'inner' ? 20 * 86400 : k === 'outer' ? 900 * 86400 : 60 * 86400;
    say2 = TALK[k];
  }
  $('#moveText').textContent = say2;
  moveBase = rate;
  setRate(rate * moveK, false);
  moveAt = 0;
  panel.hidden = true;
  const h = $('#moveBar');
  h.classList.remove('new');
  void h.offsetWidth;
  h.classList.add('new');
}
/** Back to the date and the pace from before. `home`: show the world again. */
function stopMove(home = true) {
  const m = moving;
  if (!m) return;
  moving = null;
  delete body.dataset.moving;
  solar.axisOn = solar.sunTurns = solar.wobble = false;
  solar.marked = '';
  if (solar.motionGoal) solar.showMotion(false);
  solar.ms = m.ms + (performance.now() - m.t0);
  for (const [b, c] of m.clocks) b.clock = c + (performance.now() - m.t0);
  rateChosen = m.chosen;
  setRate(m.rate, m.chosen);
  if (home && stage === 'solar' && !next) {
    sunPicked = m.id === 'sun';
    select(solar.byId.get(m.id === 'system' ? 'sun' : m.id)!);
  }
}
function moveHud(now: number) {
  const m = moving;
  if (!m) return;
  if (stage !== 'solar' && next !== 'solar') {
    stopMove(false);
    return;
  }
  if (now - moveAt < 120) return;
  moveAt = now;
  const b = solar.byId.get(m.id === 'system' ? 'sun' : m.id)!,
    p = b.id === 'moon' ? solar.byId.get('earth')! : b,
    s = (now - m.t0) / 1000,
    n0 = (x: number) => Math.round(x).toLocaleString('en'),
    R: [string, string][] = [];
  if (m.step === 'spin') {
    const d = b.id === 'sun' ? 25.38 : 360 / b.planet!.w[1],
      v = (2 * Math.PI * b.km) / (Math.abs(d) * 24);
    R.push(
      ['One turn', spell(d)],
      ['Speed at its middle', `${n0(v)} km/h`],
      ['While you watched', `turned ${((s / 86400 / Math.abs(d)) * 360).toFixed(3)}°`],
    );
  } else if (m.step === 'orbit') {
    const v = pathSpeed(p.au.length(), p.planet!.el[0]);
    R.push(
      ['One lap', spell(365.25 * p.planet!.el[0] ** 1.5)],
      ['Speed here', `${v.toFixed(1)} km/s`],
      ['While you watched', `flew ${n0(pathSpeed(p.planet!.el[0], p.planet!.el[0]) * s)} km`],
    );
  } else if (m.step === 'moons') {
    const l = solar.byId.get(LEAD[m.id])!;
    R.push(
      [`${l.name}, one lap`, spell(l.moon!.days)],
      ['Its speed', `${((2 * Math.PI * l.moon!.a) / Math.abs(l.moon!.days) / 86400).toFixed(2)} km/s`],
    );
  } else if (m.step === 'wobble')
    R.push(['Speed of the Sun', 'about 12 m/s'], ['Pulled by', 'Jupiter most of all']);
  else if (m.step === 'galaxy')
    R.push(['Speed', 'about 230 km/s'], ['While you watched', `flew ${n0(230 * s)} km`]);
  else
    R.push(
      ['Earth', '29.8 km/s'],
      [m.step === 'inner' ? 'Mercury' : 'Neptune', m.step === 'inner' ? '47.4 km/s' : '5.4 km/s'],
    );
  if (m.step !== 'galaxy')
    R.push([
      'Date shown',
      new Date(solar.ms).toLocaleDateString(
        'en-GB',
        m.step === 'spin' || m.step === 'moons'
          ? { day: 'numeric', month: 'short', year: 'numeric' }
          : { month: 'short', year: 'numeric' },
      ),
    ]);
  const box = $('#moveRows');
  if (box.children.length !== R.length * 2) box.replaceChildren(...R.flatMap(() => [el('dt'), el('dd')]));
  R.forEach(([a, c], i) => {
    if (box.children[i * 2].textContent !== a) box.children[i * 2].textContent = a;
    if (box.children[i * 2 + 1].textContent !== c) box.children[i * 2 + 1].textContent = c;
  });
}
for (const [t, k] of [
  ['Slow', 0.25],
  ['Normal', 1],
  ['Fast', 3],
] as [string, number][]) {
  const n = el('button', t, {
    onclick: () => {
      moveK = k;
      setRate(moveBase * k, false);
      for (const q of $('#moveSpeed').children) q.setAttribute('aria-pressed', String(q === n));
    },
  });
  n.setAttribute('aria-pressed', String(k === 1));
  $('#moveSpeed').append(n);
}
$('#moveDone').onclick = () => stopMove();
addEventListener(
  'keydown',
  (e) => {
    if (e.code === 'Escape' && moving && !document.querySelector('dialog[open]')) {
      e.preventDefault();
      e.stopImmediatePropagation();
      stopMove();
    }
  },
  true,
);
function turning(b: Body) {
  solar.axisOn = !solar.axisOn;
  if (!solar.axisOn) {
    caption('');
    return;
  }
  closeCut();
  setRate(spinRate(b), false);
  mark(`turn:${b.id}`);
  say(TILT[b.id] ?? `The arrows show which way ${b.name} turns.`);
}
function beside(b: Body) {
  const t = solar.toyBox();
  if (t.hasTwin) {
    t.setTwin(null);
    caption('');
    solar.distTarget = solar.viewDist(b);
    return;
  }
  const o = solar.byId.get(b.id === 'earth' ? 'moon' : 'earth')!;
  closeCut();
  t.setTwin(b, o);
  mark(`beside:${b.id}`);
  const k = b.km / o.km;
  solar.distTarget = Math.max(solar.viewDist(b) * 1.15, b.r * (1 + t.twinR) * 5);
  if (b.id !== 'sun') solar.daySide();
  say(
    `${o.name} and ${b.name} at true size. ${k >= 1 ? `${b.id === 'earth' ? 'Earth' : b.name} is ${k.toFixed(k < 10 ? 1 : 0)} times wider${k > 2 ? `: about ${Math.round(k ** 3).toLocaleString('en')} of ${b.id === 'earth' ? 'the Moon' : 'Earth'} would fill it` : ''}.` : `Earth is ${(1 / k).toFixed(1)} times wider.`}`,
  );
}
function ringed(b: Body) {
  const t = solar.toyBox();
  if (t.hasRings) {
    t.setRings(null);
    caption('');
    return;
  }
  closeCut();
  t.setRings(b, solar.byId.get('saturn')!.mat.uniforms.tAux.value as import('three').Texture);
  mark(`ringed:${b.id}`);
  solar.distTarget = b.r * 6.4;
  solar.tiltTo(0.34);
  say(
    b.id === 'mars'
      ? 'Mars may really get rings: its moon Phobos comes closer and will be torn apart in about 50 million years.'
      : b.id === 'earth'
        ? 'Rings like Saturn’s, scaled to Earth. They would cross the whole sky and throw a shadow over the winter side.'
        : `What if ${b.name} had the rings of Saturn? Real rings are ice, so close to the Sun they would not last.`,
  );
}
/** Small buttons on the cards of stars, holes and far things. */
function doings(card: string, list: [string, string, () => void][]) {
  let box = document.querySelector<HTMLElement>(`${card} .doings`);
  if (!box) {
    box = el('div', '', { className: 'doings' });
    $(card).append(box);
  }
  box.replaceChildren(
    ...list.map(([t, i, run]) => {
      const n = el('button', t, { onclick: run });
      n.dataset.i = i;
      return n;
    }),
  );
}
/** The invisible parts of the solar system: belts, streams, zones and the Sun's bubble. */
function showShape(id: string) {
  const s = SHAPES.find((x) => x.id === id)!;
  closeCut();
  solar.shapes.toggle(id);
  const on = solar.shapes.on === id;
  for (const n of document.querySelectorAll<HTMLElement>('[data-shape]'))
    n.setAttribute('aria-pressed', String(on && n.dataset.shape === id));
  if (!on) {
    caption('');
    solar.distTarget = solar.viewDist(solar.focus);
    return;
  }
  mark(`shape:${id}`);
  solar.distTarget = Structures.dist(s, solar.real);
  solar.tiltTo(s.pitch);
  say(s.note);
}
function showShield(id: string) {
  const on = solar.shapes.shield !== id;
  solar.shapes.shield = on ? id : null;
  document.querySelector('[data-shield]')?.setAttribute('aria-pressed', String(on));
  const b = solar.byId.get(id)!;
  closeCut();
  if (on) {
    mark(`shield:${id}`);
    solar.distTarget = solar.viewDist(b) * (id === 'saturn' ? 5 : 7.4);
    solar.tiltTo(0.16);
    say(`${SHIELDS[id].note} Real field lines cannot be seen.`);
  } else {
    caption('');
    solar.distTarget = solar.viewDist(b);
  }
}
function openCut() {
  if (solar.showSats) {
    solar.showSats = false;
    extras(solar.focus);
  }
  solar.distTarget = solar.focus.id === 'sun' ? 21 : solar.focus.r * (solar.focus.id === 'saturn' ? 6 : 3.9);
  delete panel.dataset.folded;
  solar.setCut(true);
  const x = INTERIORS[solar.focus.id],
    R0 = x.layers[0][1];
  panel.dataset.cut = '1';
  $('#cut').textContent = 'Close it again';
  $('#cut').setAttribute('aria-pressed', 'true');
  $('#layers').hidden = false;
  $('#layers').replaceChildren(
    ...x.layers.map(([n, , c, note], i) => {
      const p = el('p', note),
        dot = el('i'),
        lo = x.layers[i + 1]?.[1] ?? 0;
      dot.style.background = c;
      const d = R0 - lo,
        top = R0 - x.layers[i][1];
      p.prepend(
        dot,
        el(
          'b',
          `${n}, ${Math.round(top).toLocaleString('en')} to ${Math.round(d).toLocaleString('en')} km down`,
        ),
      );
      return p;
    }),
    el('p', `${x.sure}.`, { className: 'sure' }),
  );
  if (!rateChosen) setRate(1, false);
}
function closeCut(anim = true) {
  if (anim) solar.setCut(false);
  delete panel.dataset.cut;
  $('#layers').hidden = true;
  const c = document.querySelector<HTMLElement>('#cut');
  if (c) {
    c.textContent = 'Look inside';
    c.setAttribute('aria-pressed', 'false');
  }
}

/** A button with a small picture of a world. */
function disc(id: string, name: string, run: () => void) {
  const n = el('button', '', { onclick: run }),
    i = el('i');
  i.style.backgroundImage =
    id === 'venus'
      ? 'linear-gradient(170deg, #f3dfae, #d8ab62 60%, #b98343)'
      : PLAINLOOK[id]
        ? `radial-gradient(circle at 35% 30%, ${PLAINLOOK[id]})`
        : id === 'titan'
          ? 'linear-gradient(#e6b567, #c98b3c)'
          : `url(./textures/${id}.jpg)`;
  n.append(i, el('span', name));
  n.setAttribute('aria-label', name);
  return n;
}
for (const b of solar.bodies.filter((x) => x.planet || x.id === 'sun')) {
  const n = disc(b.id, b.name, () => {
    stopTour();
    sunPicked = b.id === 'sun';
    select(b);
  });
  n.dataset.id = b.id;
  $('#bodies').append(n);
}
$('#bodies').append(el('span', '', { className: 'gap' }));
for (const [t, i, f] of [
  ['Fly the rocket', 'rocket', () => boardHere()],
  ['Tour of all planets', 'tour', () => startTour()],
] as [string, string, () => void][]) {
  const n = el('button', '', { onclick: f });
  n.dataset.i = i;
  n.append(el('span', i === 'rocket' ? 'Rocket' : 'Tour'));
  n.title = t;
  n.setAttribute('aria-label', t);
  $('#bodies').append(n);
}
const RATES: [string, number][] = [
  ['Pause', 0],
  ['Real time', 1],
  ['15 min/s', 900],
  ['1 day/s', 86400],
  ['1 week/s', 604800],
  ['1 month/s', 2629800],
];
function setRate(r: number, chosen = true) {
  solar.rate = r;
  if (chosen) rateChosen = true;
  $('#rateNow').textContent =
    RATES.find((q) => q[1] === r)?.[0]
      .replace('Pause', 'paused')
      .replace('Real time', '') ?? '';
  for (const n of $('#rates').children)
    (n as HTMLElement).setAttribute('aria-pressed', String(Number((n as HTMLElement).dataset.r) === r));
}
for (const [t, r] of RATES) {
  const n = el('button', t, { onclick: () => setRate(r) });
  n.dataset.r = String(r);
  $('#rates').append(n);
}
{
  const d = $<HTMLInputElement>('#goDate'),
    jump = (ms: number) => {
      if (!Number.isFinite(ms)) return;
      dated = true;
      solar.ms = clamp(ms, Date.UTC(1800, 0, 1), Date.UTC(2050, 0, 1));
      for (const b of solar.bodies) b.clock = solar.ms;
      d.value = new Date(solar.ms).toISOString().slice(0, 10);
      mark('done:timejump');
    };
  d.onchange = () => d.value && jump(Date.parse(`${d.value}T12:00:00Z`));
  for (const n of document.querySelectorAll<HTMLElement>('[data-when]'))
    n.onclick = () => {
      jump(Date.parse(`${n.dataset.when}T12:00:00Z`));
      if (n.dataset.body && solar.byId.get(n.dataset.body)) select(solar.byId.get(n.dataset.body)!);
      say(n.dataset.note!);
    };
}
$('#rates').append(
  el('button', 'Now', {
    title: 'Return to the present',
    onclick: () => {
      solar.now();
      setRate(1);
    },
  }),
);
$('#real').onclick = () => {
  const on = solar.realTarget === 0;
  solar.realTarget = on ? 1 : 0;
  $('#real').setAttribute('aria-pressed', String(on));
  if (solar.motionGoal) solar.showMotion(true);
  else solar.distTarget = solar.viewDist(solar.focus);
  if (on)
    say('True sizes and distances. The planets are there, just very small. Use the names to find them.');
  else caption('');
};
$('#drift').onclick = () => {
  solar.drift = !solar.drift;
  $('#drift').setAttribute('aria-pressed', String(solar.drift));
  store.set('drift', solar.drift ? '1' : '0');
};
if (store.get('drift') === '0') {
  solar.drift = false;
  $('#drift').setAttribute('aria-pressed', 'false');
}
$('#motion').onclick = () => {
  if (next || solar.diving) return;
  stopTour();
  const on = !solar.motionGoal;
  if (on) {
    sunPicked = false;
    select(solar.byId.get('sun')!);
  }
  solar.showMotion(on);
  $('#motion').setAttribute('aria-pressed', String(on));
  if (!rateChosen || on) setRate(on ? 864000 : 6 * 86400, false);
  if (on)
    say('The Sun never stands still. As it races around the galaxy, each planet’s path becomes a corkscrew.');
  else {
    solar.distTarget = solar.viewDist(solar.focus);
    caption('');
  }
};

// A gentle tour of every planet.
let tour: string[] | null = null,
  tourAt = 0;
function startTour() {
  tour = [
    'mercury',
    'venus',
    'earth',
    'moon',
    'mars',
    'jupiter',
    'io',
    'saturn',
    'titan',
    'uranus',
    'neptune',
    'pluto',
    'sun',
  ];
  tourAt = 0;
}
function stopTour() {
  tour = null;
}

// --- entering a world -------------------------------------------------------
/** What the arrival screen shows for a world, or one place on it. */
function trip(b: Body, w: World | null, name?: string): Trip {
  const c = new THREE.Color(b.color);
  return {
    body: b.id,
    name: name ?? (w ? w.site : b.name),
    kind: w ? (b.id === 'moon' ? 'The Moon' : b.name) : b.moon ? `Moon of ${b.parent!.name}` : b.facts.kind,
    fact: factOf(b.id),
    tint: [c.r, c.g, c.b].map((v) => Math.round(255 * Math.sqrt(v))).join(' '),
    lat: w?.lat,
    lon: w?.lon,
  };
}
const pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const arrive = new Arrive();
arrive.before = async () => {
  const t = performance.now();
  while (
    performance.now() - t < 4000 &&
    arrive.covers &&
    ((coming ?? next ?? stage) !== ready || (awaited && awaited !== ready))
  )
    await pause(40);
  coming = awaited = null;
};
let target: World | null = null,
  groundReady = true,
  waiting = false;
/** Close view at true size: the way down to a place, and flying low by hand. */
let skimFor: { b: Body; ready: boolean; then: 'land' | 'fall' | 'fly' } | null = null;
function skimReady(b: Body, then: 'land' | 'fall' | 'fly') {
  skimFor = null;
  if (!CLOSE[b.id] || (then === 'fall' && b.id === 'sun')) return;
  const f = { b, ready: false, then };
  skimFor = f;
  void skim.ready(b.id, renderer).then(
    (t) => {
      if (skimFor !== f) return;
      skim.open(b.id, t);
      f.ready = true;
    },
    () => {
      if (skimFor === f) skimFor = null;
    },
  );
}
/** Points the light and the sky of the close view the way they are in the solar system view. */
function skimLight(b: Body, p: ReturnType<Solar['closePose']>) {
  skim.frame(p.sun, p.turn, p.au);
  if (b.parent?.planet) {
    const h = b.parent,
      inv = p.turn.clone().invert(),
      at = h.pos.clone().sub(b.pos).normalize().multiplyScalar(b.moon!.a).applyQuaternion(inv);
    skim.hostAt(
      (h.mat as THREE.ShaderMaterial).uniforms.tMap.value as THREE.Texture,
      at,
      h.km,
      h.mesh.quaternion.clone().invert().multiply(p.turn),
    );
  }
}
/** Where the fall has to begin, so that it ends above the place. */
function before(body: string, prof: string, s: { lat: number; lon: number }, yaw: number) {
  const id = body === 'earth' ? prof : body,
    D = (Descent.far(id) * PROFILES[id].unit) / CLOSE[body].km / RAD;
  fallAt = { lat: s.lat, lon: s.lon };
  return PROFILES[id].floor === 'none'
    ? s
    : {
        lat: clamp(s.lat - Math.cos(yaw) * D, -89, 89),
        lon: s.lon + (Math.sin(yaw) * D) / Math.max(0.05, Math.cos(s.lat * RAD)),
      };
}
/** From the fall, or straight from orbit, to the last few hundred metres: the same height, the same tilt, and the same picture on the ground. */
const touchDown = () => {
  const f = stage === 'descent' && fall.p.floor === 'land';
  if (f || stage === 'skim')
    ground.land(
      f ? clamp((fall.km + fall.rise) * 1000, 700, 1500) : 1500,
      f ? clamp(fall.camera.rotation.x, -0.6, -0.1) : -0.5,
    );
  else ground.land();
  {
    const take = (c: HTMLCanvasElement, la: number, lo: number, m: number) => pics.square(c, la, lo, m);
    if (ground.world.id !== 'apollo15') {
      ground.wear(take);
      ground.surround(hills.on ? (a, b) => hills.at(a, b) : null, CLOSE[ground.world.body]?.km ?? 6371, take);
    }
  }
  ground.inside = ride.inside;
};
let fallAt = { lat: 0, lon: 0 };
/** Hands over from the solar system view, with the same picture, to the close one. */
function skimStart() {
  skimSet();
  goto('skim', 0.9);
}
function skimSet() {
  const f = skimFor!,
    b = f.b,
    w = target,
    p = solar.closePose(b, CLOSE[b.id].km);
  skimLight(b, p);
  skim.shift = p.shift;
  skim.shiftGoal = 0;
  solar.hold = true;
  delete body.dataset.skimfly;
  $('#skimName').textContent = b.name;
  const pose: Pose = p,
    prof = PROFILES[b.id];
  const s = solar.site ?? { lat: 0, lon: 0 };
  skim.steer2 = f.then !== 'fly';
  if (f.then !== 'fly' && w) hills.open(b.id, w.lat, w.lon);
  else hills.open('', 0, 0);
  if (f.then === 'fly') {
    skim.meet(null);
    const h = b.id === 'earth' ? 60 : Math.max(CLOSE[b.id].min * 3, 12);
    const d = p.pos.clone().normalize().addScaledVector(p.sun, 0.35).normalize();
    skim.land(
      pose,
      (Math.asin(d.y) * 180) / Math.PI,
      (Math.atan2(-d.z, d.x) * 180) / Math.PI,
      { h, yaw: 0.8, pitch: skim.horizon(h) * 1.15, fov: 62 },
      8,
    );
  } else if (prof) {
    const e = PROFILES[b.id === 'earth' && w ? 'earthland' : b.id];
    const yaw = w ? ground.approach : 0.6;
    skim.meet(null);
    const q = before(b.id, w ? 'earthland' : b.id, s, yaw);
    skim.land(pose, q.lat, q.lon, { h: e.from, yaw, pitch: PITCH, fov: 62 }, 10);
    fallYaw = yaw;
  } else {
    const m = w!.pal;
    skim.meet([0, 1, 2].map((i) => m.dust[i] * 0.6 + m.soil[i] * 0.4) as [number, number, number]);
    skim.land(pose, w!.lat, w!.lon, { h: 1.7, yaw: ground.approach, pitch: -0.5, fov: 66 }, 12);
  }
  if (w) skim.dayAt(w.lon, clamp(w.hour, 8.4, 16.4));
  else if (f.then === 'fall') skim.dayAt(s.lon, 10.4);
  skim.update(0, time);
}
let fallYaw = 0;
skim.onDone = () => {
  if (skim.mode === 'rise') {
    toOrbitView();
    return;
  }
  if (skimFor?.then === 'fly') skimFly();
};
/** From here on the visitor flies. */
function skimFly() {
  skim.takeOver();
  skimFor = null;
  body.dataset.skimfly = '1';
  mark(`low:${skim.id}`);
  canvas.focus();
  const b = solar.byId.get(skim.id)!,
    c = CLOSE[skim.id],
    H: [string, number][] =
      skim.id === 'earth'
        ? [
            ['Airliner', 12],
            ['Edge of space', 100],
            ['Space station', 415],
            ['Far', 2500],
          ]
        : [
            ['Lowest', c.min],
            ['Low', c.min * 4],
            ['Orbit', Math.max(c.min * 14, c.km * 0.05)],
            ['Far', c.km * 0.45],
          ];
  $('#skimHeights').replaceChildren(
    ...H.map(([n, h]) =>
      el('button', n, {
        onclick: () => {
          skim.hGoal = h;
        },
      }),
    ),
  );
  say(
    `${b.name} at its true size. ${c.look === 2 ? 'These are the tops of its clouds.' : 'Shapes smaller than the map shows are filled in.'}`,
  );
}
/** Opens the low flight over any world, from anywhere. */
function flyLow(id: string) {
  const b = solar.byId.get(id)!;
  if (!CLOSE[id]) return;
  if (stage === 'skim' && skim.id === id) return;
  toBodyClean(b, () => {
    const mine = jumps,
      go = () => {
        if (mine !== jumps || stage !== 'solar' || next || solar.diving || arrive.on || deepBusy) return;
        stopTour();
        caption('');
        closeCut();
        target = null;
        site = null;
        solar.site = null;
        body.dataset.landing = '1';
        skimReady(b, 'fly');
        waitSkim = true;
      };
    if (solar.dist > b.r * 40) setTimeout(go, 2300);
    else go();
  });
}
let waitSkim = false;
function skimHud() {
  if (stage !== 'skim' && next !== 'skim') return;
  const h = skim.h,
    v = skim.speed;
  $('#skimAlt').textContent = `${h < 10 ? h.toFixed(1) : Number(h.toPrecision(3)).toLocaleString('en')} km`;
  $('#skimSpeed').textContent =
    skim.mode === 'fly' ? `${v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en')} km/s` : '';
  $('#skimSpeed').hidden = ($('#skimSpeed').previousElementSibling as HTMLElement).hidden =
    skim.mode !== 'fly';
  $('#skimAt').textContent =
    `${Math.abs(skim.lat).toFixed(1)}° ${skim.lat < 0 ? 'S' : 'N'}, ${Math.abs(skim.lon).toFixed(1)}° ${skim.lon < 0 ? 'W' : 'E'}`;
  if (skim.mode !== 'fly') return;
  const sun = skim.u.uSun.value as THREE.Vector3,
    hr = (((12 + (skim.lon - (Math.atan2(-sun.z, sun.x) * 180) / Math.PI) / 15) % 24) + 24) % 24,
    q = $<HTMLInputElement>('#skimHour');
  if (!q.matches(':active')) q.value = String(hr);
  $('#skimHourOut').textContent =
    `${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.floor((hr % 1) * 60)).padStart(2, '0')}`;
  const list = PINS.filter((p) => p.body === skim.id && p.world)
      .map((p) => {
        const a = p.lat * RAD,
          b = skim.lat * RAD,
          c = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos((p.lon - skim.lon) * RAD);
        return { p, d: Math.acos(clamp(c, -1, 1)) * CLOSE[skim.id].km };
      })
      .sort((x, y) => x.d - y.d)
      .slice(0, 3),
    k = list.map((x) => x.p.world).join();
  const box = $('#skimSites');
  if (box.dataset.k !== k) {
    box.dataset.k = k;
    box.replaceChildren(
      ...list.map(({ p }) => {
        const n = el('button', `Land at ${p.name}`, { onclick: () => landFromSkim(p) });
        n.append(el('small'));
        return n;
      }),
    );
  }
  [...box.children].forEach((n, i) => {
    n.lastChild!.textContent = ` ${Math.round(list[i].d).toLocaleString('en')} km`;
  });
}
$<HTMLInputElement>('#skimHour').oninput = (e) => {
  const sun = skim.u.uSun.value as THREE.Vector3,
    want = Number((e.target as HTMLInputElement).value),
    now = 12 + (skim.lon - Math.atan2(-sun.z, sun.x) / RAD) / 15;
  sun.applyAxisAngle(new THREE.Vector3(0, 1, 0), -(want - now) * 15 * RAD);
};
/** Straight from the low flight down to a place. */
function landFromSkim(p: Pin) {
  if (next || skim.mode !== 'fly') return;
  const w = worldById(p.world!),
    b = solar.byId.get(p.body)!;
  target = w;
  site = p;
  solar.focus = b;
  delete body.dataset.skimfly;
  body.dataset.landing = '1';
  groundReady = false;
  waiting = false;
  lastLayer = null;
  delete body.dataset.free;
  void openWorld(w).then(
    (ok) => {
      if (ok && target === w) groundReady = true;
    },
    () => {
      say('The landing site failed to load.');
      ascend();
    },
  );
  buildSurfaceUi(w);
  skimFor = { b, ready: true, then: PROFILES[b.id] ? 'fall' : 'land' };
  if (PROFILES[b.id]) {
    fall.start(b.id === 'earth' ? 'earthland' : b.id);
    $('#fallName').textContent = b.name;
    $('#altLabel').textContent = 'Height';
  }
  const cam = skim.camera,
    pose: Pose = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov },
    prof = PROFILES[b.id],
    yaw = ground.approach;
  fallYaw = yaw;
  if (prof) {
    skim.meet(null);
    const q = before(b.id, 'earthland', w, yaw);
    skim.steer2 = true;
    skim.land(
      pose,
      q.lat,
      q.lon,
      { h: PROFILES[b.id === 'earth' ? 'earthland' : b.id].from, yaw, pitch: PITCH, fov: 62 },
      11,
    );
    skim.dayAt(w.lon, clamp(w.hour, 8.4, 16.4));
  } else {
    skim.dayAt(w.lon, clamp(w.hour, 8.4, 16.4));
    const m = w.pal;
    skim.meet([0, 1, 2].map((i) => m.dust[i] * 0.6 + m.soil[i] * 0.4) as [number, number, number]);
    skim.land(pose, w.lat, w.lon, { h: 1.7, yaw, pitch: -0.5, fov: 66 }, 12);
  }
}
/** The last step of a climb: the solar system view takes over with the same picture. */
function toOrbitView() {
  const b = solar.byId.get(skim.id)!;
  solar.hold = false;
  solar.distTarget = solar.viewDist(b);
  delete body.dataset.landing;
  delete body.dataset.skimfly;
  goto('solar', 1.1);
  if (solar.focus === b) selectAfter = b;
}
let selectAfter: Body | null = null;
$('#skimLeave').onclick = () => ascend();
$('#skimSkip').onclick = () => {
  if (skim.mode === 'land') skim.t = Math.max(skim.t, 0.985);
};
function enter() {
  if (next || solar.diving || arrive.on) return;
  stopTour();
  sound.start();
  caption('');
  closeCut();
  const b = solar.focus;
  target = site?.world ? worldById(site.world) : null;
  body.dataset.landing = '1';
  solar.realTarget = 0;
  $('#real').setAttribute('aria-pressed', 'false');
  let job: Promise<unknown> | null = null;
  if (target) {
    groundReady = false;
    const w = target;
    job = openWorld(w).then((ok) => {
      if (ok && target === w) groundReady = true;
      return ok;
    });
    buildSurfaceUi(target);
  }
  const lat = target?.lat ?? (b.id === 'jupiter' ? -12 : b.id === 'sun' ? 8 : 14),
    lon = target?.lon ?? 180;
  if (!solar.site || target) solar.visit(lat, lon, target ? clamp(target.hour, 7.6, 16.6) : 10.4);
  mark(target ? `walk:${target.id}` : `sky:${b.id}`);
  if (PROFILES[b.id]) {
    fall.start(b.id === 'earth' && target ? 'earthland' : b.id);
    $('#fallName').textContent = b.name;
    $('#altLabel').textContent = PROFILES[b.id].floor === 'none' ? 'From 1 bar' : 'Height';
  }
  delete body.dataset.free;
  lastLayer = null;
  waiting = false;
  skimReady(b, PROFILES[b.id] ? 'fall' : 'land');
  // Everything loads behind the arrival screen, so that the flight down never stops to wait.
  const w = target,
    f = skimFor;
  const close = async () => {
    while (f && skimFor === f && !f.ready) await pause(60);
  };
  const jobs: [string, Promise<unknown>][] = [
    ['Turning to daylight', pause(1100)],
    ['Rehearsing the landing', rehearse(b, w, job)],
    ...(job ? [['Shaping the ground', job] as [string, Promise<unknown>]] : []),
    [
      b.id === 'sun' ? 'Lighting the flares' : PROFILES[b.id] ? 'Growing the clouds' : 'Mapping the surface',
      close(),
    ],
  ];
  void arrive.run(trip(b, w), jobs).then((ok) => {
    if (target !== w || !('landing' in body.dataset) || !arrive.on) {
      arrive.leave();
      return;
    }
    if (!ok) {
      arrive.leave();
      say('The landing site failed to load.');
      ascend();
      delete body.dataset.landing;
      return;
    }
    solar.dive();
    arrive.leave();
  });
}
/** Plays every part of the way down once, unseen behind the loading picture: the high flight, the fall through the clouds, and the touchdown. So all shaders and pictures are on the card before the real landing begins. */
async function rehearse(b: Body, w: World | null, job: Promise<unknown> | null) {
  const f = skimFor,
    off = () => target !== w || !('landing' in body.dataset) || stage !== 'solar',
    t0 = performance.now();
  try {
    while (!arrive.covers && performance.now() - t0 < 4000) await pause(40);
    if (off()) return;
    setWay(true);
    const unseen = async (s: Stage, step: () => void, ms = 5000) => {
      const t = performance.now();
      step();
      await pause(20);
      while (!off() && performance.now() - t < ms && gentle.place(s, pipe.b, 14, true) > 0) {
        await pause(24);
        step();
      }
      if (off() || !arrive.covers) return;
      pipe.render(s, null, 0, 0.001, time);
      await pause(30);
    };
    while (f && skimFor === f && !f.ready && performance.now() - t0 < 20000) await pause(50);
    if (f?.ready && skimFor === f && !off()) {
      skimSet();
      solar.hold = false;
      await unseen(skim, () => skim.update(0.001, time));
    }
    if (PROFILES[b.id] && !off()) {
      await fall.warmUp(renderer);
      const id = b.id === 'earth' && w ? 'earthland' : b.id;
      await unseen(fall, () => fall.update(0.001, time));
      if (!off()) fall.start(id);
    }
    if (w && job) {
      await job;
      while (!off() && ready !== 'surface' && performance.now() - t0 < 30000) await pause(50);
      if (!off() && ground.world === w) {
        ground.land();
        await unseen(ground, () => ground.update(0.001, time), 4000);
        if (!off()) ground.reset2();
      }
    }
  } catch (e) {
    console.warn('rehearsal', e);
  }
}
/** On the way down the picture is drawn with the dots of the screen and no more, and follows the speed of the card more quickly. */
let wayDown = false,
  wayAt = 0;
function setWay(on: boolean) {
  if (on === wayDown) return;
  wayDown = on;
  if (!on) dyn = Math.min(1, dyn * 1.15);
  resize(true);
  ground.clouds.steps = Math.round(
    { low: 24, medium: 34, high: 46, ultra: 60, max: 72 }[level] *
      pickQ(gfx.cloud, 1, 0.6, 1, 1.35) *
      (on ? 0.62 : 1),
  );
}
$('#land').onclick = enter;
let goUp = false;
function ascend() {
  if (next === 'surface' || next === 'descent' || next === 'sunfly' || next === 'skim') {
    goUp = true;
    return;
  } // leave as soon as we arrive
  if (next || (stage !== 'surface' && stage !== 'descent' && stage !== 'sunfly' && stage !== 'skim')) {
    if (stage === 'solar') {
      solar.diving = 0;
      waitSkim = false;
      skimFor = null;
      delete body.dataset.landing;
    }
    return;
  }
  if (stage === 'surface' && ground.world.system) {
    const w = ground.world;
    showSystem(w.system!, w.body);
    return;
  }
  caption('');
  document.exitPointerLock?.();
  ground.active = false;
  delete body.dataset.landing;
  delete body.dataset.free;
  const b = solar.focus;
  solar.diving = 0;
  solar.hold = false;
  waiting = false;
  // Up again the way we came: the ground falls away until the whole world is in view.
  if ((stage === 'surface' || stage === 'skim') && CLOSE[b.id] && skim.id === b.id && !lite.on) {
    const here = stage === 'surface',
      w = ground.world,
      cam = skim.camera,
      lat = here ? w.lat : skim.lat,
      lon = here ? w.lon : skim.lon;
    delete body.dataset.skimfly;
    body.dataset.landing = '1';
    const go = () => {
      const h = here ? Math.max(CLOSE[b.id].min * 0.5, 2) : skim.h,
        F = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion),
        at = here ? { h, yaw: ground.yaw, pitch: -0.25, fov: 66 } : null;
      solar.over(b, lat, lon, 3.1);
      if (here) {
        solar.setHour(lat, lon, ground.hour);
        solar.over(b, lat, lon, 3.1);
      }
      solar.update(0, time);
      const p = solar.closePose(b, CLOSE[b.id].km);
      skimLight(b, p);
      skim.meet(null);
      skimFor = null;
      solar.hold = true;
      if (at) skim.rise(lat, lon, at, p, 6.5);
      else skim.leave(p, 5);
      void F;
      if (here) goto('skim', 1.3, 0.06);
    };
    go();
    return;
  }
  skimFor = null;
  delete body.dataset.skimfly;
  solar.dist = b.r * 1.3;
  solar.distTarget = solar.viewDist(b);
  goto('solar', 2.4, 0.2);
}
$('#orbit').onclick = ascend;
$('#leave').onclick = ascend;
$('#leaveSun').onclick = ascend;
$('#skipFall').onclick = () => fall.skip();
let lastLayer: string | null = null;
fall.onThunder = (d) => {
  if (stage === 'descent') sound.thunder(d);
};
fall.onEnd = () => {
  if (target) waiting = true;
  else {
    body.dataset.free = '1';
    say(`${fall.p.end}.`);
    canvas.focus();
  }
};
// --- the way down: heights, the storeys of the air, and the two views ------
const rideName = () => {
  const b = $('#rideView');
  b.textContent = ride.inside ? 'Outside view' : 'Cockpit';
};
const rideTurn = () => {
  if (
    (stage !== 'skim' && stage !== 'descent') ||
    !('landing' in body.dataset) ||
    (fall.free && stage === 'descent')
  )
    return;
  ride.inside = !ride.inside;
  store.set('ride', ride.inside ? 'in' : 'out');
  body.toggleAttribute('data-ridein', ride.inside);
  rideName();
  canvas.focus();
};
ride.inside = store.get('ride') === 'in';
body.toggleAttribute('data-ridein', ride.inside);
rideName();
$('#rideView').onclick = rideTurn;
$('#rideSkip').onclick = () => {
  if (stage === 'skim') skim.t = Math.max(skim.t, 0.94);
  else fall.skip();
};
$('#rideUp').onclick = () => ascend();
let airFor = '';
function airHud() {
  if (!('landing' in body.dataset) || (stage !== 'skim' && stage !== 'descent')) return;
  const id = solar.focus.id,
    L = AIRS[id] ?? [],
    km = stage === 'skim' ? skim.h : fall.km;
  if (airFor !== id + (target?.id ?? '')) {
    airFor = id + (target?.id ?? '');
    $('#airTo').textContent = target ? `Landing at ${target.site}` : `Falling into ${the(solar.focus)}`;
    $('#airList').replaceChildren(
      ...L.map(([n, lo, note], i) => {
        const li = el('li', n);
        li.append(
          el(
            'span',
            i === 0
              ? `above ${lo.toLocaleString('en')} km`
              : lo < -200
                ? `below ${L[i - 1][1]} km`
                : `${lo.toLocaleString('en').replace('-', '−')} to ${L[i - 1][1].toLocaleString('en')} km`,
          ),
          el('small', note),
        );
        return li;
      }),
    );
  }
  $('#airKm').textContent =
    `${Math.abs(km) < 10 ? (km < 0 ? '−' : '') + Math.abs(km).toFixed(1) : Number(km.toPrecision(3)).toLocaleString('en').replace('-', '−')} km`;
  const r = stage === 'descent' ? fall.reading : null;
  $('#airData').textContent = r
    ? `${r.bar < 0.001 ? 'Almost no air' : `${r.bar < 0.1 ? r.bar.toFixed(3) : r.bar < 10 ? r.bar.toFixed(2) : Math.round(r.bar)} bar`}, ${Math.round(r.temp)} °C`.replace(
        '-',
        '−',
      )
    : L.length
      ? 'Hardly any air yet'
      : 'No air at all';
  const at = L.findIndex((q) => km >= q[1]);
  [...$('#airList').children].forEach((n, i) => {
    n.classList.toggle('on', i === at);
    const lo = L[i][1],
      hi = i ? L[i - 1][1] : lo * 4;
    (n as HTMLElement).style.setProperty(
      '--f',
      String(i < at ? 1 : i > at ? 0 : clamp((hi - km) / (hi - lo), 0, 1)),
    );
  });
  const c = pics.credit;
  $('#airCredit').textContent = c ? `Ground: ${c}` : '';
}
const flash = () => `${fall.km < 10 && fall.km > -10 ? fall.km.toFixed(1) : Math.round(fall.km)} km`;

// --- other stars ------------------------------------------------------------
const lyText = (n: number) =>
  `${n < 100 ? n.toFixed(n < 12 ? 2 : 1) : Math.round(n).toLocaleString('en')} light years`;
let again = 0;
/** A real star system, seen from close by. */
function showSystem(id: string, planet?: string) {
  clearTimeout(again);
  if (next) {
    again = window.setTimeout(() => showSystem(id, planet), 250);
    return;
  }
  const show = () => {
    stopSong();
    system.open(id);
    if (planet) system.go(planet);
    systemUi();
  };
  tidy();
  mark(`star:${id}`);
  if (stage === 'system') {
    fadeDir = 1;
    onDark = show;
  } else {
    show();
    goto('system', 2, 0.16);
  }
}
let sysTags: { n: HTMLElement; i: Item }[] = [];
let homeTag: HTMLElement | null = null;
function systemUi() {
  const d = system.def;
  for (const t of sysTags) t.n.remove();
  homeTag?.remove();
  homeTag = el('div', 'Our Sun', { className: 'pin' });
  labels.append(homeTag);
  sysTags = system.items.map((i) => {
    const n = el('button', i.name, { className: 'exo', onclick: () => pickExo(i) });
    n.style.opacity = '0';
    labels.append(n);
    return { n, i };
  });
  $('#sysList').replaceChildren(
    ...system.items.map((i) => {
      const n = el('button', '', { onclick: () => pickExo(i) }),
        dot = el('i'),
        s = i.def ? Math.min(24, 6 + 4.6 * Math.sqrt(i.def.r)) : 24;
      dot.style.cssText = `width:${s}px;height:${s}px;background:${i.def ? `radial-gradient(circle at 35% 35%, ${i.def.c[1]}, ${i.def.c[0]} 70%)` : 'radial-gradient(circle, #fff, #ffb46a)'}`;
      n.dataset.id = i.id;
      n.append(
        dot,
        el('span', i.name),
        el(
          'em',
          i.def
            ? i.def.walk
              ? 'You can land'
              : i.def.p < 400
                ? `${i.def.p < 10 ? i.def.p.toFixed(1) : Math.round(i.def.p)}-day year`
                : `${(i.def.p / 365.25).toFixed(0)}-year orbit`
            : 'Star',
        ),
      );
      return n;
    }),
  );
  for (const n of document.querySelectorAll<HTMLElement>('#sysnav button')) {
    const on = n.dataset.id === d.id;
    n.setAttribute('aria-current', String(on));
    if (on)
      $('#sysnav').scrollTo({ left: n.offsetLeft - innerWidth / 2 + n.offsetWidth / 2, behavior: 'smooth' });
  }
  exoCard();
}
function exoCard() {
  const at = system.focus;
  const wide = system.def.ly,
    acts: [string, string, () => void][] = at
      ? [
          [
            system.mate ? 'Take it away' : at.def ? 'Put Earth beside it' : 'Put our Sun beside it',
            'scale',
            () => {
              const on = !system.mate;
              system.setMate(on, earthMap());
              if (on) {
                mark('mate');
                say(
                  at.def
                    ? 'Earth, at its true size next to this planet.'
                    : 'Our own Sun, at its true size next to this star.',
                );
              }
              exoCard();
            },
          ],
        ]
      : [[song.on ? 'Stop the music' : 'Hear the orbits', 'ear', sing]];
  if (at?.def)
    acts.push(
      [
        'The sky over it',
        'star',
        () => {
          mark('done:theirsky');
          page('sky', (p) => theirSky(p, system.def, at.def!));
        },
      ],
      [
        'Watch it dim its star',
        'cut',
        () => {
          const s = system.def.suns[0],
            q = at.def!;
          showExtra('transit', {
            name: q.name,
            k: (q.r * 0.009168) / s.r,
            star: s.t < 3900 ? 0.2 : s.t < 5300 ? 0.7 : 1,
            days: q.p,
          });
        },
      ],
    );
  else
    acts.push(
      ['How planets are found', 'star', () => showExtra('transit')],
      ['How long to get there', 'clock', () => showExtra('travel', { name: system.def.name, ly: wide })],
      ['Find it on the star map', 'compass', () => showAtlas(system.def.name)],
    );
  doings('#sysinfo', acts);
  const d = system.def,
    f = system.focus,
    p = f?.def,
    box = $('#sysinfo'),
    rows: [string, string][] = [];
  const put = (q: string, t: string) => {
    box.querySelector(q)!.textContent = t;
  };
  if (p) {
    const year =
      p.p < 2
        ? `${(p.p * 24).toFixed(0)} hours`
        : p.p < 700
          ? `${p.p < 100 ? p.p.toFixed(1) : Math.round(p.p)} days`
          : `${(p.p / 365.25).toFixed(1)} years`;
    put('h2', p.name);
    put('.kind', p.maybe ? 'Not confirmed yet' : `Planet of ${d.name}`);
    put('.line', p.line);
    rows.push(['Size', `${p.r < 6 ? `${p.r.toFixed(2)} × Earth` : `${(p.r / 11.2).toFixed(2)} × Jupiter`}`]);
    if (p.m) rows.push(['Mass', p.m]);
    rows.push(
      ['A year', year],
      [
        'From its star',
        `${p.a < 1 ? `${(p.a * 149.6).toFixed(1)} million km` : `${p.a.toFixed(1)} × Earth’s distance`}`,
      ],
    );
    if (p.t !== undefined)
      rows.push([p.t > 900 ? 'Heat' : 'Warmth without air', `about ${Math.round(p.t)} °C`]);
    rows.push(['Found', `${p.year}`], ['How', p.how]);
    put(
      '.soft',
      'Size, year and distance are measured. Nobody has seen its face, so colours and clouds follow its heat and weight.',
    );
  } else if (f) {
    const s = d.suns[f.sun!];
    put('h2', s.name);
    put(
      '.kind',
      s.pulsar
        ? 'Neutron star'
        : s.t < 3900
          ? 'Red dwarf star'
          : s.t < 5300
            ? 'Orange dwarf star'
            : s.t < 6000
              ? 'Star like the Sun'
              : 'Hot white star',
    );
    put(
      '.line',
      s.pulsar
        ? 'A ball of about 20 km that weighs more than the Sun.'
        : s.r < 0.3
          ? 'So small and cool that it will shine for trillions of years, long after our Sun is gone.'
          : s.r < 0.95
            ? 'A little smaller and calmer than our Sun.'
            : 'Larger and brighter than our Sun.',
    );
    rows.push(
      ['Size', s.pulsar ? 'about 20 km' : `${s.r} × Sun`],
      ['Mass', `${s.m} × Sun`],
      ['Surface', `${(s.t - 273).toLocaleString('en')} °C`],
    );
    put('.soft', d.truth);
  } else {
    put('h2', d.name);
    put('.kind', d.kind);
    put('.line', d.line);
    const c = new Course(d.ly);
    rows.push(
      ['Distance', lyText(d.ly)],
      ['Planets', String(d.planets.length)],
      ['At one g', `${c.T.toFixed(1)} years on board`],
      [
        'On Earth',
        `${c.earth < 100 ? c.earth.toFixed(1) : Math.round(c.earth).toLocaleString('en')} years pass`,
      ],
      [
        'Our Sun from here',
        system.homeMag < 6 ? (system.homeMag < 1.5 ? 'a bright star' : 'a faint star') : 'too faint to see',
      ],
    );
    put(
      '.soft',
      `${d.truth} Distances here are squeezed and planets are drawn larger.${d.hz && d.id !== 'alphacen' ? ' The green ring is where water could stay liquid.' : ''}`,
    );
  }
  box.querySelector('dl')!.replaceChildren(...rows.flatMap(([a, b]) => [el('dt', a), el('dd', b)]));
  $('#sysBack').hidden = !f;
  $('#sysFly').hidden = !!f;
  $('#sysList').hidden = !!f;
  $('#sysWalk').hidden = !p?.walk;
  for (const n of $('#sysList').children)
    n.setAttribute('aria-pressed', String((n as HTMLElement).dataset.id === f?.id));
  box.scrollTop = 0;
  origin('#sysinfo', ofSystem(d.name, p, !!f && !p));
}
/** Earth, or our Sun, beside what is in view. */
const earthMap = () =>
  (earthTex ??= new THREE.TextureLoader().load('./textures/earth.jpg', (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  }));
let earthTex: THREE.Texture | null = null;
const song = new OrbitSong();
system.onLap = (i) => song.note(i.id);
function stopSong() {
  if (!song.on) return;
  song.stop();
  system.singing = false;
  system.rate = 1;
}
function sing() {
  if (song.on) {
    stopSong();
    exoCard();
    return;
  }
  const d = system.def;
  if (system.focus) system.go(null);
  song.start(d);
  system.singing = true;
  const w = Math.max(...system.items.filter((i) => i.def).map((i) => i.speed));
  system.rate = (2 * Math.PI) / w / (d.planets.length > 1 ? 0.62 : 1.6);
  mark(`song:${d.id}`);
  mark('heard');
  exoCard();
  say(
    d.planets.length > 1
      ? 'Each planet plays a note when it has gone round once. The notes are as far apart as the real years are.'
      : 'One planet, one note for each of its years. Try a system with more planets, such as TRAPPIST-1 or TOI-178.',
  );
}
const page = (kind: 'sky', run: (p: HTMLElement) => () => void) => {
  document.exitPointerLock?.();
  void import('./lib/extras').then((m) => m.openPage(kind, run));
};
const pickExo = (i: Item) => {
  if (stage !== 'system' && next !== 'system') return;
  system.go(i.id);
  if (i.def) mark(`exo:${i.id}`);
  exoCard();
  canvas.focus();
};
system.onPick = pickExo;
$('#sysBack').onclick = () => {
  system.go(null);
  exoCard();
};
$('#sysFly').onclick = () => flyStar(system.def.id);
$('#sysnav').append(el('button', 'Star map', { className: 'lead', onclick: () => showAtlas() }));
$('#sysWalk').onclick = () => {
  const w = system.focus?.def?.walk;
  if (w) walkAlien(w);
};
for (const s of SYSTEMS) {
  const n = el('button', s.name, {
    onclick: () => {
      if (system.def.id !== s.id || system.focus) showSystem(s.id);
    },
  });
  n.dataset.id = s.id;
  $('#sysnav').append(n);
  const m = el('button', s.name, { onclick: () => flyStar(s.id) });
  m.append(el('em', lyText(s.ly)), el('small', s.kind));
  $('#starList').append(m);
}
/** Where the thing in view comes from, for the button at the top. */
function sourcesNow(): [string, SrcRow[]] {
  if (stage === 'solar')
    return solar.pilot || panel.hidden
      ? ['The solar system', ofPage('solar')]
      : [solar.focus.name, ofBody(solar.focus)];
  if (stage === 'deep') {
    const d = DEEP.find((x) => x.name === $('#deepinfo h2').textContent);
    if (d) return [d.name, ofDeep(d)];
  }
  if (stage === 'hole') return [hole.def.name, ofHole(hole.def)];
  if (stage === 'system') {
    const f = system.focus;
    return [f?.def?.name ?? system.def.name, ofSystem(system.def.name, f?.def, !!f && !f.def)];
  }
  if (stage === 'story') return [story.def.name, ofStory(story.def)];
  if (stage === 'time') return [time0.moment.name, ofMoment(time0.moment)];
  if (stage === 'surface' && target)
    return [
      target.site,
      [
        ...(ground.ecl
          ? ([
              [
                'worked',
                'The path of the shadow, its date and its minutes are calculated from the orbits of Earth and Moon. They are good to a few seconds.',
                ['NASA eclipses', 'https://eclipse.gsfc.nasa.gov/'],
              ],
              [
                'drawn',
                'In the wide view, Sun and Moon are twice their true size, or a screen could not show them. Close up they are true. The weather of the day is not known here, so the sky is fair.',
              ],
            ] as SrcRow[])
          : []),
        ...ofWorld(target, ALIENS.includes(target)),
      ],
    ];
  if (stage === 'cosmos')
    return body.dataset.view
      ? ['Our way around the galaxy', ofPage('orbit')]
      : ['The universe', ofPage('cosmos')];
  return [
    (playing(stage)
      ? $('#pHead h2').textContent
      : document.querySelector('#side [aria-current=true]')?.textContent) || 'This page',
    ofPage(stage === 'skim' ? 'descent' : stage),
  ];
}
$('#srcBtn').addEventListener('click', () => {
  const [n, rows] = sourcesNow();
  $('#srcFor').textContent = n;
  $('#srcList').replaceChildren(srcList(rows));
});
$('#srcAll').onclick = () => {
  closePops();
  $('#about').click();
};
/** Lands on imagined ground, on a real planet of another star. */
function walkAlien(id: string) {
  if (arrive.on) return;
  if (next || fadeDir) {
    setTimeout(() => walkAlien(id), 400);
    return;
  }
  const w = worldById(id),
    d = systemById(w.system!),
    p = d.planets.find((q) => q.id === w.body)!,
    c = new THREE.Color(p.c[1]);
  const go = () => {
    ground.active = false;
    caption('');
    void arrive
      .run(
        {
          body: w.body,
          name: w.site,
          kind: `Planet of ${d.name}`,
          fact: p.line,
          tint: [c.r, c.g, c.b].map((v) => Math.round(255 * Math.sqrt(v))).join(' '),
        },
        [['Imagining the ground', pause(500).then(() => openWorld(w))]],
      )
      .then((ok) => {
        if (!arrive.on) return;
        arrive.leave();
        if (!ok) {
          say('That place failed to load.');
          return;
        }
        target = w;
        site = null;
        buildSurfaceUi(w);
        body.dataset.landing = '1';
        touchDown();
        marks2();
        if (stage !== 'surface') goto('surface', 1.8, 0.05);
        say(`${w.caption}.`);
        canvas.focus();
      });
  };
  if (stage === 'system' && system.def.id === d.id) {
    if (system.focus?.id !== p.id) {
      system.go(p.id);
      exoCard();
    }
    go();
  } else {
    showSystem(d.id, p.id);
    after = null;
    setTimeout(go, 2300);
  }
}
/** The rocket leaves for another star. */
let lastMark: Mark | null = null;
function flyStar(id: string) {
  if (next || stage === 'voyage') return;
  tidy();
  solar.readyFlight(renderer);
  void voyage.dress(solar.near3.scene.environment);
  voyage.open(id);
  $('#tView').textContent = 'Outside view';
  lastMark = null;
  $('#tFast').setAttribute('aria-pressed', 'false');
  tripTitle(
    'Leaving the solar system',
    `${voyage.def.name} is ${lyText(voyage.def.ly)} away. The engine pushes at one g, so you feel your normal weight.`,
  );
  mark(`rocket:${id}`);
  goto('voyage', 2.4, 0.3);
  canvas.focus();
  $('#tripBar').replaceChildren(
    el('i'),
    ...voyage.marks.map((m) => {
      const b = el('b');
      b.style.left = `${voyage.markAt(m) * 100}%`;
      b.title = m.name;
      return b;
    }),
  );
}
const tripTitle = (a: string, b: string) => {
  const h = $('#tripHead');
  h.querySelector('h2')!.textContent = a;
  $('#tripNote').textContent = b;
  h.classList.remove('new');
  void h.offsetWidth;
  h.classList.add('new');
};
voyage.onEnd = () => {
  const id = voyage.def.id;
  mark('done:star');
  showSystem(id);
  say(
    `Welcome to ${voyage.def.name}. ${voyage.course.T.toFixed(1)} years older, while ${voyage.course.earth < 100 ? voyage.course.earth.toFixed(1) : Math.round(voyage.course.earth).toLocaleString('en')} years went by on Earth.`,
  );
};
voyage.onTurn = () => {
  if (voyage.inside) tView();
};
const tView = () => {
  voyage.inside = !voyage.inside;
  $('#tView').textContent = voyage.inside ? 'Outside view' : 'Cockpit view';
};
$('#tView').onclick = tView;
$('#tFast').onclick = () => {
  voyage.pace = voyage.pace > 1 ? 1 : 3;
  $('#tFast').setAttribute('aria-pressed', String(voyage.pace > 1));
};
$('#tSkip').onclick = () => voyage.skip();
$('#tLeave').onclick = () => {
  if (!next) toBodyClean(solar.byId.get('earth')!);
};
$('#tHow').onclick = () =>
  tripTitle(
    'What is true here',
    'The stars, their distances, both clocks and the way light bends and changes colour follow real measurements and Einstein’s rules. Such an engine does not exist. The window never shows more than 93% of light speed, or all the stars would shrink into one point ahead.',
  );
const starTags = [0, 1, 2].map(() => {
  const n = el('div', '', { className: 'pin' });
  n.style.opacity = '0';
  $('#labels').append(n);
  return n;
});
const Q3 = new THREE.Vector3(),
  QF = new THREE.Vector3();
function starHud() {
  const on = stage === 'system' && !next && !arrive.on && !body.dataset.quiet;
  for (const { n, i } of sysTags) {
    const s = on ? system.screen(Q3.copy(i.group.position)) : null,
      f = system.focus;
    const c = f && s && f !== i ? system.screen(QF.copy(f.group.position)) : null;
    const ok =
      !!s &&
      (!f ||
        (f !== i &&
          !!c &&
          Math.hypot(s.x - c.x, s.y - c.y) > (f.r / c.d) * innerHeight * 1.45 &&
          s.x > 0 &&
          s.x < innerWidth - 380)) &&
      s.y > 60 &&
      s.y < innerHeight - 80;
    n.style.opacity = ok ? '1' : '0';
    n.style.pointerEvents = ok ? 'auto' : 'none';
    if (ok)
      n.style.transform = `translate(${Math.round(s!.x)}px,${Math.round(s!.y + Math.min(80, (i.r / s!.d) * innerHeight * 1.32) + 5)}px) translateX(-50%)`;
  }
  if (homeTag) {
    const s =
      on && system.homeMag < 6
        ? system.screen(Q3.copy(system.home).multiplyScalar(500).add(system.camera.position))
        : null;
    const ok = !!s && s.x > 0 && s.x < innerWidth - 380 && s.y > 60 && s.y < innerHeight - 80;
    homeTag.style.opacity = ok ? '.85' : '0';
    if (ok) homeTag.style.transform = `translate(${s!.x}px,${s!.y}px)`;
  }
  const v = stage === 'voyage' || next === 'voyage';
  starTags.forEach((n, k) => {
    const q = v ? voyage.seenNow[k] : undefined;
    let ok = false;
    if (q && voyage.sees(q.dir)) {
      Q3.copy(q.dir).transformDirection(voyage.camera.matrixWorldInverse);
      if (Q3.z < -0.05) {
        Q3.applyMatrix4(voyage.camera.projectionMatrix);
        ok = Math.abs(Q3.x) < 0.96 && Math.abs(Q3.y) < 0.9;
        if (ok) {
          n.textContent = `${q.name}, ${q.ly.toFixed(1)} ly`;
          n.style.transform = `translate(${(Q3.x * 0.5 + 0.5) * innerWidth}px,${(0.5 - Q3.y * 0.5) * innerHeight}px)`;
        }
      }
    }
    n.style.opacity = ok ? '1' : '0';
  });
  if (!v) return;
  const L = voyage.now,
    yr = (t: number) =>
      t < 1.5
        ? `${(t * 365.25).toFixed(t < 0.03 ? 1 : 0)} days`
        : `${t < 100 ? t.toFixed(1) : Math.round(t).toLocaleString('en')} years`,
    left = voyage.def.ly - L.x,
    far = (x: number) =>
      x < 0.05
        ? `${Math.round(x * 63241).toLocaleString('en')} AU`
        : `${x < 100 ? x.toFixed(2) : Math.round(x).toLocaleString('en')} ly`;
  $('#tShip').textContent = yr(L.tau);
  $('#tEarth').textContent = yr(L.t);
  $('#tSpeed').textContent =
    L.beta < 0.1
      ? `${Math.round(L.beta * 299792).toLocaleString('en')} km/s`
      : `${(L.beta * 100).toFixed(L.beta > 0.9999 ? 5 : L.beta > 0.99 ? 3 : 1)}% light`;
  $('#tSun').textContent = far(L.x);
  $('#tLeft').textContent = far(left);
  ($('#tripBar i') as HTMLElement).style.width = `${voyage.p * 100}%`;
  const turn = voyage.p > 0.478 && voyage.p < 0.53,
    m: Mark | null = turn
      ? TURN
      : voyage.p > 0.93
        ? { ...COMING, name: `Coming into ${voyage.def.name}` }
        : voyage.mark;
  if (m && m.name !== lastMark?.name) {
    lastMark = m;
    tripTitle(
      m.name,
      m === TURN
        ? `${m.note} Top speed: ${(voyage.course.top * 100).toFixed(voyage.course.top > 0.9999 ? 6 : 2)}% of light. One year on board is now ${Math.cosh(Math.atanh(Math.min(voyage.course.top, 0.99999999999))).toFixed(1)} years on Earth.`
        : m.note,
    );
  }
}
const TURN: Mark = {
    at: 0,
    name: 'Half way: turning round',
    note: 'The rocket flips and fires against its motion, so that it can stop. Its window now looks back, so you watch from outside.',
  },
  COMING: Mark = { at: 0, name: '', note: 'The star ahead grows from a point into a sun.' };

// --- surface ----------------------------------------------------------------
ground.onStep = (f) => sound.step(ground.world.air ? f : f * 0.22); // no air: you feel steps, barely hear them
function buildSurfaceUi(w: World) {
  // Have the way back up ready, also when we came straight here by a link.
  if (!lite.on && CLOSE[w.body] && skim.id !== w.body && !skimFor)
    setTimeout(() => {
      if (skimFor || skim.id === w.body) return;
      void skim.ready(w.body, renderer).then(
        (t) => {
          if (!skimFor && stage !== 'skim' && next !== 'skim') skim.open(w.body, t);
        },
        () => {},
      );
    }, 1500);
  $('#siteName').textContent = w.system
    ? w.site
    : `${w.site}${w.body === 'moon' ? ', the Moon' : w.id.startsWith('olympus') ? ', Mars' : `, ${w.body[0].toUpperCase()}${w.body.slice(1)}`}`;
  $('#weather').replaceChildren(
    ...w.weather.map((x) => {
      const n = el('button', x.name, {
        onclick: () => {
          if (
            x.noon !== undefined ||
            x.at !== undefined ||
            (w.body === 'earth' && ground.sunDir.y < -0.02) ||
            ground.weather.noon !== undefined
          ) {
            fadeDir = 1;
            onDark = () => {
              ground.setWeather(x, true);
              marks2();
              say(x.note);
            };
          } else {
            ground.setWeather(x);
            marks2();
            say(x.note);
          }
        },
      });
      n.dataset.w = x.id;
      return n;
    }),
  );
  $('#launch').textContent = w.build === 'cape' ? 'Launch' : 'Take off';
  mark(`walk:${w.id}`);
  placeRows.clear();
  $('#places').replaceChildren(
    ...w.places.map((p) => {
      const n = el('button', p.name, {
          title: `Go to ${p.name}`,
          onclick: () => (p.to ? switchWorld(p.to) : hopTo(p.x, p.z, p.note, p.low, p.look)),
        }),
        e = el('em');
      n.append(e);
      placeRows.set(p.id, e);
      const li = el('li');
      li.append(n);
      return li;
    }),
  );
  for (const q of placePins) q.remove();
  placePins = w.places
    .filter((p) => p.id !== 'prop' && !p.to)
    .map((p) => {
      const n = pin();
      n.dataset.id = p.id;
      return n;
    });
}
/** Goes straight from one landing site to another, such as up a volcano. */
function switchWorld(id: string) {
  if (fadeDir || next || arrive.on) return;
  const w = worldById(id);
  caption('');
  void arrive
    .run(trip(solar.byId.get(w.body)!, w), [['Shaping the ground', pause(800).then(() => openWorld(w))]])
    .then((ok) => {
      arrive.leave();
      if (!ok) {
        say('That place failed to load.');
        return;
      }
      target = w;
      site = PINS.find((p) => p.world === id) ?? null;
      buildSurfaceUi(w);
      marks2();
      ground.active = true;
      say(`${w.caption}.`);
    });
}
let holdDark = false,
  darkFor = 0,
  waits = false,
  sunUntil = 0;
const marks2 = () => {
  for (const n of document.querySelectorAll<HTMLElement>('#weather button'))
    n.setAttribute('aria-pressed', String(n.dataset.w === ground.weather.id));
};
const SIZES: [string, number, string][] = [
  [
    'Beetle',
    0.0116,
    'About 2 cm. Grass is a forest, and a pebble is a hill. An insect can fall from any height without harm, because the air brakes it.',
  ],
  ['Mouse', 0.045, 'About 8 cm. A mouse lives faster than you: its heart beats 600 times a minute.'],
  ['Cat', 0.18, 'About 30 cm.'],
  ['You', 1, 'Your own size.'],
  ['Giraffe', 3.1, 'About 5 m. The heart of a giraffe has to push blood two metres up to its head.'],
  ['Tallest dinosaur', 7.5, 'About 13 m, like the longest-necked dinosaurs.'],
  [
    'Tallest tree',
    67,
    'About 115 m. A real giant could not stand: ten times taller means a thousand times heavier, but legs only a hundred times stronger.',
  ],
];
const sizeIn = $<HTMLInputElement>('#mySize'),
  tallText = (k: number) => {
    const m = 1.75 * k;
    return m < 1
      ? `${m < 0.1 ? (m * 100).toFixed(1) : Math.round(m * 100)} cm`
      : `${m < 10 ? m.toFixed(m === 1.75 ? 2 : 1) : Math.round(m)} m`;
  };
function setSize(k: number, move = true) {
  ground.size = clamp(k, 0.01, 80);
  if (move) sizeIn.value = String(Math.log10(ground.size));
  $('#mySizeOut').textContent = tallText(ground.size);
  let b = SIZES[0];
  for (const s of SIZES)
    if (Math.abs(Math.log(s[1] / ground.size)) < Math.abs(Math.log(b[1] / ground.size))) b = s;
  $('#mySizeWhy').textContent = b[2];
  for (const e of $('#sizes3').children)
    e.setAttribute('aria-pressed', String((e as HTMLElement).textContent === b[0]));
}
for (const [n, k] of SIZES)
  $('#sizes3').append(
    Object.assign(document.createElement('button'), {
      textContent: n,
      onclick: () => {
        setSize(k);
        mark('done:size');
      },
    }),
  );
sizeIn.oninput = () => setSize(10 ** Number(sizeIn.value), false);
$('#sizeBtn').addEventListener('click', () => setSize(ground.size));
setSize(1);
const hour = $<HTMLInputElement>('#hour');
const setMist = (v: number) => {
  ground.aerial = v;
  store.set('mist', String(v));
  for (const b of document.querySelectorAll<HTMLElement>('[data-mist]'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.mist) === v));
};
for (const b of document.querySelectorAll<HTMLElement>('[data-mist]'))
  b.onclick = () => setMist(Number(b.dataset.mist));
setMist(Number(store.get('mist') ?? 1));
hour.oninput = () => {
  if (ground.ecl) eclipse(false);
  ground.setHour(Number(hour.value) % 24);
};
for (const b of document.querySelectorAll<HTMLElement>('[data-flow]'))
  b.onclick = () => {
    ground.flow = Number(b.dataset.flow);
    flowUi();
  };
const flowUi = () => {
  for (const b of document.querySelectorAll<HTMLElement>('[data-flow]'))
    b.setAttribute('aria-pressed', String(Number(b.dataset.flow) === ground.flow));
};
flowUi();
// --- a total eclipse, seen from the ground ---------------------------------------
let eclSaid = 0;
function eclipse(on = true) {
  ground.eclipse(on);
  const e = ground.ecl;
  body.toggleAttribute('data-eclipse', !!e);
  eclSaid = 0;
  marks2();
  if (!e) {
    $('#eclGlass').setAttribute('aria-pressed', 'false');
    return;
  }
  mark(`eclipse:${e.def.world}`);
  $('#eclName').textContent =
    `Total eclipse, ${e.def.name}, ${new Date(e.max).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  ground.faceSun();
  say(e.def.line);
}
$('#eclGo').onclick = () => {
  closePops();
  eclipse();
};
$('#eclEnd').onclick = () => eclipse(false);
$('#eclSkip').onclick = () => {
  const e = ground.ecl;
  if (e) {
    ground.ms = ground.ms > e.from - 26000 && ground.ms < e.to ? e.to - 6000 : e.from - 26000;
    eclSaid = 1;
  }
};
$('#eclLook').onclick = () => {
  ground.eclNear = !ground.eclNear;
  ground.faceSun(ground.eclNear);
  $('#eclLook').textContent = ground.eclNear ? 'Wide view' : 'Close to the Sun';
};
$('#eclGlass').onclick = () => {
  ground.glasses = !ground.glasses;
  $('#eclGlass').setAttribute('aria-pressed', String(ground.glasses));
};
const minSec = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function eclipseHud() {
  const e = stage === 'surface' ? ground.ecl : null;
  $('#eclHud').hidden = !e;
  {
    const d = stage === 'surface' && ground.ready ? eclipseAt(ground.world.id) : undefined,
      g = $('#eclGo');
    g.hidden = !!e || !d;
    if (d) g.textContent = `Total eclipse of ${d.year}`;
  }
  if (!e) {
    if ('eclipse' in body.dataset) delete body.dataset.eclipse;
    return;
  }
  if (!('eclipse' in body.dataset)) body.dataset.eclipse = '1';
  const t = ground.ms,
    b = $('#eclTime b');
  b.textContent =
    t < e.from
      ? `${minSec((e.from - t) / 1000)} until darkness`
      : t <= e.to
        ? `Totality: ${minSec((e.to - t) / 1000)} left`
        : 'The light is back';
  $('#eclSun').textContent =
    `${e.light <= 0 ? 'The Sun is fully covered' : `${Math.max(1, Math.round((1 - e.light) * 100))}% of the Sun is covered`}. ${Math.round(ground.temperature)} °C.`;
  $('#eclSkip').textContent = t < e.from - 26000 ? 'Shadow comes' : t < e.to ? 'To the end' : 'Again';
  const left = (e.from - t) / 1000;
  if (eclSaid < 1 && left < 420) {
    eclSaid = 1;
    say('The light turns thin and grey, and shadows get sharp edges. It grows cooler.');
  }
  if (eclSaid < 2 && left < 40) {
    eclSaid = 2;
    say('Look to the west: the shadow of the Moon comes over the horizon, faster than sound.');
  }
  if (eclSaid < 3 && left <= 0) {
    eclSaid = 3;
    mark('done:totality');
    say(
      `Now you may look without glasses, for ${e.secs} seconds. The white crown is the corona, the outer gas of the Sun. A ring of sunset lies around you.`,
    );
  }
  if (eclSaid < 4 && t > e.to) {
    eclSaid = 4;
    say(
      'The diamond ring: the first bead of sunlight shines through a valley on the Moon. Glasses on again.',
    );
  }
}
/** Straight to the place and the day of an eclipse. */
function eclipseOn(id: string) {
  const w = worldById(id);
  tidy();
  void arrive
    .run(trip(solar.byId.get('earth')!, w), [
      ['Waiting for the shadow of the Moon', pause(500).then(() => openWorld(w))],
    ])
    .then((ok) => {
      if (!arrive.on) return;
      arrive.leave();
      if (!ok) {
        say('That place failed to load.');
        return;
      }
      target = w;
      site = PINS.find((p) => p.world === id) ?? null;
      buildSurfaceUi(w);
      body.dataset.landing = '1';
      ground.settle();
      ground.active = true;
      marks2();
      solar.focus = solar.byId.get('earth')!;
      if (stage !== 'surface') goto('surface', 1.4, 0.05);
      eclipse();
      canvas.focus();
    });
}
// Keep the keyboard on the walk after a button press, so that Space jumps.
for (const q of ['#surface', '#fall', '#sunhud'])
  $(q).addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) canvas.focus();
  });
const viewMe = () => {
  if (ground.aloft || (ground.landing && !ground.cape)) ground.inside = !ground.inside;
};
const lamp = () => {
  ground.lamp = !ground.lamp;
  $('#lamp').setAttribute('aria-pressed', String(ground.lamp));
};
$('#lamp').onclick = lamp;
const skipUp = () => {
  if (ground.aloft && !fadeDir && !next) {
    fadeDir = 1;
    onDark = () => ground.skipClimb();
  }
};
$('#skipUp').onclick = () => {
  if (ground.aloft) skipUp();
  else ground.skipLanding();
};
$('#swap').onclick = () => viewMe();
const jump = () => {
  ground.jump();
  if (ground.world.body === 'moon' && ground.active) mark('done:moonjump');
};
$('#hop').onclick = jump;
// --- the rover -----------------------------------------------------------------
const drive = (on = !ground.driving) => {
    if (on === ground.driving || !ground.canDrive || !ground.active) return;
    const first = !ground.rover?.group.visible;
    ground.drive(on);
    if (on !== ground.driving) return;
    body.toggleAttribute('data-drive', on);
    $('#drive').setAttribute('aria-pressed', String(on));
    $('#realSpeed').hidden = ground.world.body !== 'mars';
    canvas.focus();
    if (on) {
      mark(`drive:${ground.world.body}`);
      if (first || !drove.has(ground.world.id)) say(ground.rover!.car.note);
      drove.add(ground.world.id);
    }
  },
  drove = new Set<string>(),
  found = new Set<string>();
$('#drive').onclick = () => drive();
$('#driveOut').onclick = () => drive(false);
const viewName = () => {
    $('#driveView').lastChild!.textContent = ground.inSeat
      ? 'From behind'
      : ground.world.body === 'mars'
        ? 'Its camera'
        : 'From the seat';
  },
  driveView = () => {
    ground.inSeat = !ground.inSeat;
    viewName();
  };
$('#driveView').onclick = driveView;
$('#realSpeed').onclick = () => {
  const r = ground.rover!;
  r.real = !r.real;
  $('#realSpeed').setAttribute('aria-pressed', String(r.real));
  say(
    r.real
      ? 'This is as fast as the real rover goes: 0.15 km/h. A person walks 30 times faster.'
      : 'Back to 100 times faster than the real one.',
  );
};
const metres = (d: number) =>
  d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 2 : 1)} km`;
function driveHud() {
  const on = ground.driving && stage === 'surface',
    can = stage === 'surface' && ground.canDrive && ground.active && !ground.aloft && !ground.landing;
  $('#drive').hidden = !can || on;
  $('#driveHud').hidden = !on;
  if ('drive' in body.dataset !== on) {
    body.toggleAttribute('data-drive', on);
    viewName();
  }
  if (!on) return;
  const r = ground.rover!,
    near = ground
      .places()
      .filter((p) => p.id !== 'prop' || p.d > 14)
      .sort((a, b) => a.d - b.d)[0];
  $('#dvSpeed').textContent = r.kmh < 1 && r.kmh > 0.004 ? r.kmh.toFixed(2) : String(Math.round(r.kmh));
  $('#dvDone').textContent = metres(r.driven);
  $('#dvNext').textContent = near ? `${near.name}, ${metres(near.d)}` : '';
  if (near) {
    const p = ground.world.places.find((q) => q.id === near.id)!;
    $('#dvArrow').style.rotate =
      `${(ground.yaw - Math.atan2(-(p.x - ground.pos.x), -(p.z - ground.pos.z))) * 57.2958}deg`;
    if (near.d < 32 && r.driven > 20 && !found.has(`${ground.world.id}:${near.id}`)) {
      found.add(`${ground.world.id}:${near.id}`);
      mark(`drove:${ground.world.id}:${near.id}`);
      say(`${near.name}. ${p.note}`);
    }
  }
}
/** Straight to the wheel, without the flight. */
function driveOn(id: string) {
  const w = worldById(id),
    b = solar.byId.get(w.body)!;
  tidy();
  void arrive
    .run(trip(b, w), [
      [
        'Unfolding the rover',
        pause(500)
          .then(() => openWorld(w))
          .then(async (ok) => {
            if (ok) {
              ground.settle();
              ground.active = true;
              ground.callRover();
              for (let i = 0; i < 50 && !ground.rover?.here; i++) await pause(100);
            }
            return ok;
          }),
      ],
    ])
    .then((ok) => {
      if (!arrive.on) return;
      arrive.leave();
      if (!ok) {
        say('That place failed to load.');
        return;
      }
      target = w;
      site = PINS.find((p) => p.world === id) ?? null;
      buildSurfaceUi(w);
      body.dataset.landing = '1';
      ground.settle();
      ground.active = true;
      ground.callRover();
      marks2();
      if (stage !== 'surface') goto('surface', 1.6, 0.05);
      drive(true);
      canvas.focus();
    });
}
for (const [i, t] of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].entries())
  for (const o of [-720, -360, 0, 360, 720])
    $('#compass div').insertAdjacentHTML(
      'beforeend',
      `<span style="left:${(i * 45 + o) * 2.4}px">${t}</span>`,
    );
const placeRows = new Map<string, HTMLElement>();
let hudAt = 0;
/** The date is only shown after the visitor has asked for one. */ let dated = false;
function hud() {
  if (stage === 'surface')
    $('#compass div').style.transform = `translateX(${(((ground.yaw * 180) / Math.PI) % 360) * 2.4}px)`;
  if (time - hudAt < 0.09) return;
  hudAt = time;
  trail();
  if (stage === 'story' || next === 'story') storyHud();
  storyMarks(stage === 'story' && !next && !('quiet' in body.dataset));
  if (solar.pilot && stage === 'solar') pilotHud();
  if (ground.aloft) {
    const t = Surface.COUNT - ground.flight,
      c = $('#count');
    c.hidden = t < -1.5;
    c.textContent = t > 0 ? String(Math.ceil(t)) : 'Lift-off';
  }
  if (stage === 'solar')
    $('#date').textContent =
      Math.abs(solar.ms - Date.now()) < 5 * 86400000 || !dated
        ? 'Time'
        : new Date(solar.ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  if (body.dataset.view)
    $('#years').textContent = (Math.round(cosmos.years / 1e5) * 1e5).toLocaleString('en');
  if (stage === 'descent' || next === 'descent') {
    const r = fall.reading;
    $('#alt').textContent = flash();
    $('#bar').textContent =
      `${r.bar < 0.001 ? '< 0.001' : r.bar < 0.1 ? r.bar.toFixed(3) : r.bar < 10 ? r.bar.toFixed(2) : Math.round(r.bar)} bar`;
    $('#deg').textContent = `${Math.round(r.temp)} °C`.replace('-', '−');
  }
  airHud();
  if (stage === 'sunfly' || next === 'sunfly')
    $('#sunAlt').textContent = `${Number(sunfly.km.toPrecision(3)).toLocaleString('en')} km`;
  if (stage === 'eva') {
    const d = (v: number, p: string, n: string) =>
      `${Math.abs(Math.round((v * 180) / Math.PI))}° ${v < 0 ? n : p}`;
    $('#evaBelow').textContent = `${d(eva.lat, 'N', 'S')}, ${d(eva.lon, 'E', 'W')}`;
    $('#evaDay').textContent = eva.day > 0.5 ? 'Day' : 'Night';
    $('#evaDrift').textContent = `${eva.speed.toFixed(1)} m/s`;
    $('#evaFar').textContent = `${Math.round(eva.pos.length())} m`;
    if (eva.litter !== litterWas) {
      litterWas = eva.litter;
      if (eva.litter && !eva.indoor) {
        toast(`Space debris: ${eva.litter.toLowerCase()}`);
        mark('litter');
      }
    }
  }
  if (stage === 'hole' && hole.fall >= 0) {
    $('#fallAt').textContent =
      hole.fall > 1
        ? `${(hole.fall - 1).toFixed(hole.fall < 3 ? 2 : 1)} widths above the horizon`
        : 'Inside the horizon';
    while (fellTo < FALLING.length && hole.fall < FALLING[fellTo][0]) say(FALLING[fellTo++][1]);
  }
  $('#ride').hidden = !(stage === 'surface' && !next && (ground.aloft || (ground.landing && !ground.cape)));
  $('#near').hidden = !(
    stage === 'surface' &&
    ground.active &&
    !next &&
    !ground.aloft &&
    !ground.landing &&
    ground.toShip < (ground.cape ? 34 : 9) &&
    !ground.driving
  );
  driveHud();
  moonway.hud();
  eclipseHud();
  if (stage !== 'surface' || !ground.ready) return;
  const h = ground.hour;
  if (!hour.matches(':active')) hour.value = String(h);
  $('#hourOut').textContent =
    `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor((h % 1) * 60)).padStart(2, '0')}`;
  $('#readout').textContent =
    `${ground.world.tempOf} about ${String(Math.round(ground.temperature)).replace('-', '−')} °C  ·  ${ground.world.gravity} m/s²${ground.walked < 1 ? '' : `  ·  ${ground.walked < 1000 ? `${Math.round(ground.walked)} m` : `${(ground.walked / 1000).toFixed(2)} km`} walked`}`;
  for (const p of ground.places()) {
    const e = placeRows.get(p.id);
    if (e) e.textContent = metres(p.d);
  }
}
let fade = 0,
  fadeDir = 0,
  onDark: (() => void) | null = null;
function hopTo(x: number, z: number, note: string, low = false, look?: [number, number]) {
  fadeDir = 1;
  onDark = () => {
    const was = ground.driving;
    if (was) ground.drive(false);
    ground.travel(x, z, low);
    if (was) {
      ground.callRover();
      ground.drive(true);
    }
    if (look) {
      ground.yaw = ground.lookYaw = look[0];
      ground.pitch = ground.lookPitch = look[1];
    }
    say(note);
  };
  canvas.focus();
}

// --- labels -----------------------------------------------------------------
const labels = $('#labels');
const tags = solar.bodies.map((b) => {
  const n = el('button', b.name, {
    tabIndex: -1,
    className: b.sat ? 'sat' : b.small || b.craft ? 'small' : b.parent ? 'moon' : '',
    onclick: () => solar.onPick(b),
  });
  n.style.opacity = '0';
  n.style.pointerEvents = 'none';
  labels.append(n);
  return { b, n, on: false };
});
const spots = PINS.map((p) => {
  const n = el('button', p.name, {
    tabIndex: -1,
    className: p.world ? 'site go' : 'site',
    onclick: () => pick(p),
  });
  n.style.opacity = '0';
  n.style.pointerEvents = 'none';
  labels.append(n);
  return { p, n };
});
function pin() {
  const n = el('div', '', { className: 'pin' });
  n.append(el('span'), el('em'));
  labels.append(n);
  return n;
}
const named = (t: string) => {
  const n = pin();
  n.firstChild!.textContent = t;
  return n;
};
const here = named('You are here'),
  core = named('Sagittarius A*'),
  earthPin = named('Earth'),
  shipPin = named('Your rocket'),
  passing = named('');
core.classList.add('door', 'far');
core.lastChild!.textContent = 'Go there';
core.title = 'The black hole in the middle of our galaxy';
core.onclick = () => showHole('sgra');
here.classList.add('door');
here.lastChild!.textContent = 'Go home';
here.onclick = () => toBodyClean(solar.byId.get('sun')!);
const deepTags = DEEP.filter((d) => d.ly > 0 && d.ly < 2e5).map((d) => {
  const n = el('button', d.name, { tabIndex: -1, className: 'deep', onclick: () => showDeep(d.id) });
  n.style.opacity = '0';
  labels.append(n);
  return { n, p: cosmos.deepPoint(d.l, d.b, d.ly) };
});
const cutTags = [0, 1, 2, 3, 4].map(() => {
  const n = el('div', '', { className: 'cut' });
  n.style.opacity = '0';
  labels.append(n);
  return n;
});
let placePins: HTMLElement[] = [];
const SUNWARD = new THREE.Vector3(),
  V = new THREE.Vector3(),
  W = new THREE.Vector3();

function drawLabels() {
  const boxes: [number, number, number][] = [],
    showing = stage === 'solar' && !next && !solar.diving;
  const f = solar.focus,
    cam = solar.camera,
    k = innerHeight / 2 / Math.tan((cam.fov * Math.PI) / 360),
    cp = solar.center3;
  const fx = (f.screen.x * 0.5 + 0.5) * innerWidth,
    fy = (0.5 - f.screen.y * 0.5) * innerHeight,
    fr = (f.r * k) / Math.max(f.mesh.position.distanceTo(cp), 1e-9);
  const clear = (x: number, y: number, w: number) => {
    for (const q of boxes) if (Math.abs(q[0] - x) < (q[2] + w) / 2 && Math.abs(q[1] - y) < 22) return false;
    boxes.push([x, y, w]);
    return true;
  };
  const inPanel = (x: number) => !panel.hidden && wideUi() && x > innerWidth - 370;
  // Landmarks on the globe in view
  for (const { p, n } of spots) {
    let ok = showing && solar.cut < 0.05 && p.body === f.id && solar.dist < f.r * 9;
    if (ok) {
      solar.siteNormal(p.lat, p.lon, W);
      V.copy(W).multiplyScalar(f.r);
      const toCam = cam.position.clone().sub(V).normalize();
      ok = W.dot(toCam) > 0.12 && W.dot(SUNWARD.copy(f.pos).negate().normalize()) > -0.04;
      if (ok) {
        V.project(cam);
        const x = (V.x * 0.5 + 0.5) * innerWidth,
          y = (0.5 - V.y * 0.5) * innerHeight,
          w = p.name.length * 7.4 + 18;
        ok = !inPanel(x) && y > 60 && y < innerHeight - 90 && clear(x + w / 2, y, w);
        if (ok) n.style.transform = `translate(${x.toFixed(1)}px,${(y - 12).toFixed(1)}px)`;
      }
    }
    n.style.opacity = ok ? '1' : '0';
    n.style.pointerEvents = ok ? 'auto' : 'none';
  }
  const cuts = showing ? solar.cutLabels() : [];
  cutTags.forEach((n, i) => {
    const c = cuts[i];
    n.style.opacity = c ? '1' : '0';
    if (!c) return;
    V.copy(c.at).project(cam);
    n.textContent = c.name;
    n.style.transform = `translate(${((V.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - V.y * 0.5) * innerHeight - 10).toFixed(1)}px)`;
  });
  // Large things first, so that small names give way to them.
  const rankOf = (t: (typeof tags)[number]) =>
    (t.b === f
      ? 0
      : solar.shapes.on === 'bubble' && t.b.id.startsWith('voyager')
        ? 1
        : t.b.planet || t.b.id === 'sun'
          ? 1
          : t.b.moon && !t.b.moon.small
            ? 2
            : t.b.sat
              ? 3
              : t.b.moon
                ? 4
                : 5) - (t.on ? 0.5 : 0);
  const rank = showing
    ? tags.filter((t) => t.on || solar.shows(t.b)).sort((x, y) => rankOf(x) - rankOf(y))
    : tags.filter((t) => t.on);
  let few = solar.pilot ? 9 : f.id === 'sun' ? 5 : 14; // small things share a handful of names
  for (const t of rank) {
    const { b, n } = t,
      x = (b.screen.x * 0.5 + 0.5) * innerWidth,
      y = (0.5 - b.screen.y * 0.5) * innerHeight,
      r = (b.r * k) / Math.max(b.mesh.position.distanceTo(cp), 1e-9);
    const w = b.name.length * 8 + (solar.pilot ? 96 : 16),
      ly = y + Math.min(r, innerHeight) + 6;
    let ok =
      showing &&
      b.screen.z < 1 &&
      b.screen.z > -1 &&
      x > -40 &&
      x < innerWidth + 40 &&
      y > 0 &&
      ly < innerHeight - 90 &&
      !(b === f && f.id !== 'sun' && !solar.pilot) &&
      solar.shows(b) &&
      solar.sees(b.pos) &&
      !(solar.pilot && (b.moon?.small || b.craft)) &&
      (b.planet || x > 210 || innerWidth < 900) &&
      !cuts.length &&
      !inPanel(x);
    if (ok && !solar.pilot && b !== f && f.id !== 'sun' && Math.hypot(x - fx, ly + 10 - fy) < fr + 14)
      ok = false;
    const minor = b !== f && rankOf(t) >= 3;
    if (ok && minor && few <= 0) ok = false;
    if (ok) ok = clear(x, ly + 11, w);
    if (ok && minor) few--;
    if (ok) {
      n.style.transform = `translate(${x.toFixed(1)}px,${ly.toFixed(1)}px) translateX(-50%)`;
      const d = solar.pilot && b !== f ? far(b.pos.distanceTo(solar.pilot.pos)) : '';
      if (n.dataset.d !== d) {
        n.dataset.d = d;
        n.textContent = b.name;
        if (d) n.append(el('small', ` ${d}`));
      }
    }
    n.style.opacity = ok ? '1' : '0';
    n.style.pointerEvents = ok ? 'auto' : 'none';
    t.on = ok;
  }
  const m = solar.pilot && showing ? solar.near3.mark : null;
  const at = (n: HTMLElement, p: THREE.Vector3, on: boolean, o = 1) => {
    on &&= p.z < 1 && p.z > -1;
    n.style.opacity = on ? String(o) : '0';
    if (on)
      n.style.transform = `translate(${((p.x * 0.5 + 0.5) * innerWidth).toFixed(1)}px,${((0.5 - p.y * 0.5) * innerHeight - 56).toFixed(1)}px)`;
  };
  if (m) {
    passing.textContent = m.name;
    V.copy(m.p).project(solar.near3.camera);
  }
  at(passing, V, !!m && Math.abs(V.x) < 0.9 && V.y < 0.8 && V.y > -0.6);
  const c = stage === 'cosmos' && !next,
    orb = cosmos.orbit;
  at(
    here,
    cosmos.sunScreen,
    c && cosmos.t > 0.42 && cosmos.t < 0.95 && cosmos.core < 0.2,
    Math.min(smoothstep(cosmos.t, 0.42, 0.5), 1 - smoothstep(cosmos.t, 0.86, 0.95)),
  );
  for (const t of deepTags) {
    let ok =
      c && cosmos.t > 0.5 && cosmos.t < 0.64 && !body.dataset.view && !cosmos.coreGoal && !body.dataset.intro;
    if (ok) {
      cosmos.galaxy.localToWorld(V.copy(t.p)).project(cosmos.camera);
      const x = (V.x * 0.5 + 0.5) * innerWidth,
        y = (0.5 - V.y * 0.5) * innerHeight,
        w = t.n.textContent!.length * 7.4 + 18;
      ok =
        V.z < 1 &&
        x > 190 &&
        x < innerWidth - w &&
        y > 80 &&
        y < innerHeight - 110 &&
        Math.hypot(
          x - (cosmos.sunScreen.x * 0.5 + 0.5) * innerWidth - 40,
          y + 46 - (0.5 - cosmos.sunScreen.y * 0.5) * innerHeight,
        ) > 34 &&
        clear(x + w / 2, y, w);
      if (ok) t.n.style.transform = `translate(${x.toFixed(1)}px,${(y - 13).toFixed(1)}px)`;
    }
    t.n.style.opacity = ok ? '1' : '0';
    t.n.style.pointerEvents = ok ? 'auto' : 'none';
  }
  at(
    core,
    cosmos.coreScreen,
    c && cosmos.t > 0.46 && cosmos.t < 0.68,
    Math.max(orb, smoothstep(cosmos.t, 0.46, 0.54) * (1 - smoothstep(cosmos.t, 0.61, 0.68))) *
      (1 - smoothstep(cosmos.core, 0.5, 0.8)),
  );
  for (const n of [core, here])
    n.style.pointerEvents =
      Number(n.style.opacity) > 0.35 && !body.dataset.film && !body.dataset.intro ? 'auto' : 'none';
  const walking = stage === 'surface' && !next && ground.ready && !ground.landing && !ground.aloft;
  {
    const c = ground.craft;
    if (walking && !ground.cape) V.set(c.x, c.y + 14.5, c.z).project(ground.camera);
    at(shipPin, V, walking && !ground.cape && ground.toShip > 60);
    if (walking) shipPin.lastChild!.textContent = ` ${Math.round(ground.toShip)} m`;
  }
  const mars = ground.world.body === 'mars';
  if (walking) earthPin.firstChild!.textContent = ground.world.giant?.name ?? 'Earth';
  if (walking)
    at(
      earthPin,
      V.copy(ground.earthDir).multiplyScalar(100).add(ground.camera.position).project(ground.camera),
      (!!ground.world.giant && !ground.ecl && !ground.aloft && ground.earthDir.y > -0.02) ||
        (mars && ground.sunDir.y < -0.12 && ground.now.cover < 0.3 && ground.earthDir.y > 0.05),
    );
  else earthPin.style.opacity = '0';
  const near = walking ? ground.places() : [];
  const used: [number, number][] = [];
  for (const n of placePins) {
    const p = near.find((q) => q.id === n.dataset.id);
    if (!p) {
      n.style.opacity = '0';
      continue;
    }
    V.set(p.x, ground.ground.macro(p.x, p.z) + 3, p.z).project(ground.camera);
    n.firstChild!.textContent = `${p.name} `;
    n.lastChild!.textContent = `${Math.round(p.d)} m`;
    if (V.z < 1) {
      let x = (V.x * 0.5 + 0.5) * innerWidth,
        y = (0.5 - V.y * 0.5) * innerHeight;
      while (used.some(([a, b]) => Math.abs(a - x) < 190 && Math.abs(b - y) < 20)) y -= 21;
      used.push([x, y]);
      V.y = (0.5 - y / innerHeight) * 2;
    }
    at(n, V, p.d > 45, (1 - (mars ? ground.now.cover : 0)) * 0.95);
  }
}

// --- input ------------------------------------------------------------------
const cur = () => stages[next ?? stage];
const locked = () => document.pointerLockElement === canvas;
const pointers = new Map<number, { x: number; y: number }>();
const flying = () =>
  (stage === 'skim' && skim.mode === 'fly') ||
  (stage === 'descent' && fall.free && !target) ||
  stage === 'sunfly' ||
  stage === 'eva';
let moved = 0,
  pinch = 0;
addEventListener(
  'keydown',
  (e) => {
    if (body.dataset.film && !e.repeat) {
      e.stopImmediatePropagation();
      e.preventDefault();
      teller.stop();
      endOpening();
    }
  },
  true,
);
canvas.addEventListener('pointerdown', () => {
  if (body.dataset.film) {
    teller.stop();
    endOpening();
  }
});
canvas.addEventListener('pointerdown', (e) => {
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch {
    /* pointer already gone */
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  moved = 0;
  pinch = 0;
  if (e.button === 2 && solar.pilot) solar.pilot.peek = true;
});
canvas.addEventListener('pointermove', (e) => {
  map3d.mouse.x = e.clientX;
  map3d.mouse.y = e.clientY;
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointermove', (e) => {
  if (locked()) {
    const dx = clamp(e.movementX, -160, 160) * -0.0021,
      dy = clamp(e.movementY, -160, 160) * -0.0021;
    if (stage === 'descent') fall.look(dx, dy);
    else if (stage === 'skim') skim.look(dx, dy);
    else if (stage === 'sunfly') sunfly.look(dx, dy);
    else if (stage === 'eva') eva.look(dx, dy);
    else ground.look(dx, dy);
    return;
  }
  const p = pointers.get(e.pointerId);
  if (!p) return;
  const dx = e.clientX - p.x,
    dy = e.clientY - p.y;
  p.x = e.clientX;
  p.y = e.clientY;
  moved += Math.abs(dx) + Math.abs(dy);
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()],
      d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch) wheel((pinch - d) * 3.2);
    pinch = d;
    return;
  }
  if (moved > 6) stopTour();
  if (stage === 'map3d') {
    map3d.drag(dx, dy, (e.buttons & 6) > 0 || e.shiftKey || e.ctrlKey);
    return;
  }
  if (
    ride.inside &&
    (stage === 'descent' || stage === 'skim') &&
    'landing' in body.dataset &&
    !(stage === 'descent' && fall.free)
  ) {
    ride.turn(dx * 0.004, dy * 0.004);
    return;
  }
  cur().drag(dx, dy);
});
const lift = (e: PointerEvent) => {
  if (!pointers.delete(e.pointerId)) return;
  if (solar.pilot) solar.pilot.peek = false;
  if (e.type === 'pointerup' && moved < 6 && !next && e.button !== 2) tap(e);
};
canvas.addEventListener('pointerup', lift);
canvas.addEventListener('pointercancel', lift);
const lock = () => void Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
function tap(e: PointerEvent) {
  if (coarse && body.hasAttribute('data-quiet')) {
    body.removeAttribute('data-quiet');
    $('#toast').classList.remove('on');
    return;
  }
  if (stage === 'surface') {
    if (ground.aloft || ground.landing) return;
    if (e.pointerType === 'mouse' && !locked()) lock();
  } else if (stage === 'descent' || stage === 'sunfly' || stage === 'eva' || stage === 'skim') {
    if (flying() && e.pointerType === 'mouse' && !locked()) lock();
  } else if (stage === 'watch') watchUi.tap(e.clientX, e.clientY);
  else if (stage === 'map3d') mapUi.tap(e.clientX, e.clientY);
  else if (stage === 'skyview') skyUi.tap(e.clientX, e.clientY);
  else if (!body.dataset.landing) cur().tap?.(e.clientX, e.clientY);
}
function wheel(d: number) {
  if (next || solar.diving) return;
  if (zoomThrough(d)) return;
  stopTour();
  if (stage === 'story' && d > 0 && Math.abs(d) < 1) return;
  if (stage === 'cosmos') {
    if (body.dataset.intro && d > 0) return;
    sound.start();
    intro(false);
    auto = false;
    view(null);
    cosmos.wheel(-d);
  } else stages[stage].wheel(d);
}
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    wheel(clamp(e.deltaY * (e.deltaMode ? 33 : 1), -240, 240));
  },
  { passive: false },
);
addEventListener('keydown', (e) => {
  if (
    (e.target as HTMLElement).matches('input,select') ||
    $<HTMLDialogElement>('#credits').open ||
    $<HTMLDialogElement>('#aboutApp').open ||
    $<HTMLDialogElement>('#gfx').open ||
    $<HTMLDialogElement>('#search').open
  )
    return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '/') {
    e.preventDefault();
    openSearch();
    return;
  }
  if (stage === 'sunfly') {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    sunfly.keys.add(e.code);
  }
  if (stage === 'skim') {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'Space' && skim.mode === 'land' && !e.repeat) $('#skimSkip').click();
    skim.keys.add(e.code);
  }
  if (stage === 'eva') {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'KeyV' && !e.repeat) evaView();
    eva.keys.add(e.code);
  }
  if (stage === 'hole' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft') && hole.fall < 0) {
    const i = HOLES.indexOf(hole.def);
    showHole(HOLES[(i + (e.code === 'ArrowRight' ? 1 : HOLES.length - 1)) % HOLES.length].id);
    return;
  }
  if (stage === 'story') {
    if (e.code === 'Space') {
      e.preventDefault();
      playPause();
    } else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
      story.seek(story.t + (e.code === 'ArrowRight' ? 0.03 : -0.03));
    }
  }
  if (stage === 'sizes' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
    sizes.go(e.code === 'ArrowRight' ? 1 : -1);
    return;
  }
  if (stage === 'solar' && solar.pilot) {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'KeyC' && !e.repeat) cockpit();
    else if (e.code === 'KeyF' && !e.repeat) freeLook();
    else if (e.code === 'KeyL' && !e.repeat) pLand();
    else if (/^(Digit|Numpad)[1-4]$/.test(e.code) && !e.repeat) setGear(Number(e.code.slice(-1)) - 1);
    else if (e.code === 'Escape') {
      if (autoland.left > 0) stayUp();
      else leavePilot();
    }
    solar.keys.add(e.code);
    if (e.code !== 'KeyP' && e.code !== 'KeyH') return;
  }
  if (stage === 'deep' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
    const L = DEEP.filter((d) => groupOf(d) === groupOf(deep.def)),
      i = L.indexOf(deep.def);
    showDeep(L[(i + (e.code === 'ArrowRight' ? 1 : L.length - 1)) % L.length].id);
    return;
  }
  if (e.code === 'KeyG' && !e.repeat)
    setStyle(
      LOOKS[(LOOKS.findIndex((l) => l.id === styleId) + (e.shiftKey ? LOOKS.length - 1 : 1)) % LOOKS.length]
        .id,
    );
  if (stage === 'voyage' && e.code === 'KeyC' && !e.repeat) tView();
  if (e.code === 'KeyC' && !e.repeat) rideTurn();
  if (stage === 'map3d') {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Escape') {
      if (map3d.dive) $('#dStop').click();
      else if (map3d.glide || map3d.orbit) mapUi.calm();
      else mapOut();
      return;
    }
    map3d.keys.add(e.code);
  }
  if (playing(stage)) {
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    const p = PLAYS[stage];
    if (e.code === 'Escape') {
      playUi.api.leave();
      return;
    }
    if (e.target instanceof HTMLButtonElement && (e.code === 'Space' || e.code === 'Enter')) return;
    if (p.key?.(e)) {
      playUi.frame(true);
      return;
    }
    p.keys.add(e.code);
    if (e.code !== 'KeyP' && e.code !== 'KeyH') return;
  }
  if (stage === 'atlas') {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Escape') {
      if (atlas.chosen) atlas.pick(null, false);
      else leaveAtlas();
      return;
    }
    atlas.keys.add(e.code);
  }
  if (stage === 'skyview' || stage === 'odyssey') {
    if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    if (e.code === 'Escape') {
      toBodyClean(solar.byId.get(stage === 'skyview' ? 'earth' : 'sun')!);
      return;
    }
    if (stage === 'odyssey' && e.code === 'Space') {
      $('#yPlay').click();
      return;
    }
    (stage === 'skyview' ? skyview : odyssey).keys.add(e.code);
  }
  if (stage === 'game') {
    gameKey(e);
    if (game.state !== 'menu') return;
  }
  if (
    stage === 'system' &&
    !(e.target instanceof HTMLInputElement) &&
    (e.code === 'ArrowRight' || e.code === 'ArrowLeft')
  ) {
    showSystem(
      SYSTEMS[
        (Math.max(0, SYSTEMS.indexOf(system.def)) + (e.code === 'ArrowRight' ? 1 : SYSTEMS.length - 1)) %
          SYSTEMS.length
      ].id,
    );
    return;
  }
  if (stage === 'system' && e.code === 'Escape' && system.focus) {
    system.go(null);
    exoCard();
  }
  if (
    e.code === 'Escape' &&
    !e.repeat &&
    !next &&
    ['deep', 'hole', 'system'].includes(stage) &&
    !(stage === 'system' && system.focus) &&
    !(stage === 'hole' && hole.fall >= 0) &&
    wayBack.back(true)
  )
    return;
  if (e.code === 'KeyH') body.toggleAttribute('data-quiet');
  if (e.code === 'KeyP' && !e.repeat) wantPhoto = true;
  if (stage === 'surface' || stage === 'descent') {
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat && stage === 'surface') {
        if (ground.aloft) skipUp();
        else if (ground.landing) {
          if (!ground.hand) ground.skipLanding();
        } else jump();
      } else if (!e.repeat && !fall.free) fall.skip();
    }
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'KeyF' && !e.repeat && stage === 'surface') lamp();
    if (e.code === 'KeyR' && !e.repeat && stage === 'surface') drive();
    if (ground.driving && (e.code === 'KeyV' || e.code === 'KeyC') && !e.repeat) driveView();
    if (
      (e.code === 'KeyV' || e.code === 'KeyC') &&
      (ground.aloft || ground.landing) &&
      !e.repeat &&
      stage === 'surface'
    )
      viewMe();
    if (e.code === 'KeyE' && !e.repeat && ground.takeGem()) return;
    if (e.code === 'KeyE' && !e.repeat && !$('#near').hidden) {
      launch();
      return;
    }
    (stage === 'surface' ? ground : fall).keys.add(e.code);
  } else if (stage === 'solar' && e.code === 'Escape' && solar.focus.id !== 'sun' && !body.dataset.landing) {
    stopTour();
    select(solar.focus.parent ?? solar.byId.get('sun')!);
  } else if (e.code === 'Equal' || e.code === 'NumpadAdd') wheel(-120);
  else if (e.code === 'Minus' || e.code === 'NumpadSubtract') wheel(120);
});
addEventListener('keyup', (e) => {
  ground.keys.delete(e.code);
  fall.keys.delete(e.code);
  sunfly.keys.delete(e.code);
  solar.keys.delete(e.code);
  eva.keys.delete(e.code);
  skim.keys.delete(e.code);
  game.keys.delete(e.code);
  map3d.keys.delete(e.code);
  skyview.keys.delete(e.code);
  odyssey.keys.delete(e.code);
  atlas.keys.delete(e.code);
  for (const p of Object.values(PLAYS)) p.keys.delete(e.code);
});
addEventListener('blur', () => {
  for (const s of [
    ground,
    fall,
    sunfly,
    solar,
    eva,
    skim,
    game,
    map3d,
    skyview,
    odyssey,
    atlas,
    ...Object.values(PLAYS),
  ]) {
    s.keys.clear();
    s.stick.x = s.stick.y = 0;
  }
  if (stage === 'game') gamePause(true);
});
const touch = new Touch(
  () => stages[stage] as { keys?: Set<string>; stick?: { x: number; y: number } },
  $('#stick'),
);
/** Which controls the fingers need here. */
function touchPlan(): TouchPlan {
  if (!coarse || next || arrive.on || tutor.on || body.hasAttribute('data-quiet') || body.dataset.film)
    return {};
  const s = stage;
  if (s === 'solar') {
    const p = solar.pilot;
    return p && !p.free
      ? {
          boost: true,
          power: {
            min: 0,
            get: () => p.throttle,
            set: (v) => {
              p.throttle = v;
            },
          },
        }
      : {};
  }
  if (s === 'gaia')
    return starway.trip
      ? {}
      : {
          power: {
            min: -1,
            get: () => starway.throttle,
            set: (v) => {
              starway.throttle = v;
            },
          },
        };
  if (s === 'surface') return ground.landing && !ground.hand ? {} : ground.aloft ? {} : { stick: true };
  if (
    ['eva', 'ocean', 'sea', 'sunfly'].includes(s) ||
    (s === 'skim' && skim.mode === 'fly') ||
    (s === 'descent' && fall.free)
  )
    return { stick: true, lift: true };
  if (
    ['fly', 'cave', 'storm', 'real', 'plunge', 'trip', 'dock'].includes(s) ||
    (s === 'time' && time0.act === wild)
  )
    return { stick: true };
  return {};
}
$('#near').onclick = () => launch();
if (coarse) {
  $('#near').textContent = 'Board your rocket';
  const p = $('#intro p');
  p.textContent = byHand(
    'One minute, from the whole universe down to you. Best with sound. Or skip it and look around.',
  );
}
{
  const f = $('#full'),
    d = document.documentElement;
  if (coarse && typeof d.requestFullscreen === 'function') {
    f.hidden = false;
    f.onclick = () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else
        void d
          .requestFullscreen({ navigationUI: 'hide' })
          .catch(() => toast('This browser has no full screen'));
    };
    document.addEventListener('fullscreenchange', () =>
      f.setAttribute('aria-pressed', String(!!document.fullscreenElement)),
    );
  }
}
smallScreen(coarse, toast);
{
  // Touch stick
  const s = $('#stick'),
    knob = s.firstElementChild as HTMLElement;
  const set = (e: PointerEvent | null) => {
    let x = 0,
      y = 0,
      l = 0;
    if (e) {
      const r = s.getBoundingClientRect();
      x = ((e.clientX - r.left) / r.width) * 2 - 1;
      y = ((e.clientY - r.top) / r.height) * 2 - 1;
      l = Math.hypot(x, y);
      const m = Math.max(1, l);
      x /= m;
      y /= m;
    }
    touch.run(l > 1.12);
    const g = stages[stage] as { stick?: { x: number; y: number } };
    if (g.stick) {
      g.stick.x = x;
      g.stick.y = y;
    }
    knob.style.translate = `${x * 34}px ${y * 34}px`;
    s.classList.toggle('far', l > 1.12);
  };
  s.onpointerdown = (e) => {
    e.preventDefault();
    s.setPointerCapture(e.pointerId);
    set(e);
  };
  s.onpointermove = (e) => {
    if (s.hasPointerCapture(e.pointerId)) set(e);
  };
  s.onpointerup = s.onpointercancel = () => set(null);
}
$('#surr').onclick = () => {
  around.enable(!around.enabled);
  $('#surr').setAttribute('aria-pressed', String(around.enabled));
  try {
    localStorage.setItem('cosmeander.surr', around.enabled ? '1' : '0');
  } catch {
    /* private window */
  }
};
try {
  if (localStorage.getItem('cosmeander.surr') === '0') {
    around.enable(false);
    $('#surr').setAttribute('aria-pressed', 'false');
  }
} catch {
  /* private window */
}
/** Sound on or off, from the menu, from the button beside Explore, or with M. The choice is kept. */
function setSound(on: boolean) {
  if (on) {
    sound.start();
    nature.start();
    around.start();
  }
  sound.toggle(on);
  nature.toggle(on);
  around.toggle(on);
  store.set('sound', on ? '1' : '0');
  for (const q of ['#sound', '#mute']) $(q).setAttribute('aria-pressed', String(on));
  $('#mute').dataset.i = on ? 'sound' : 'mute';
}
/** The low hum of empty space. Real space is silent, so it can be turned off in the settings. */
function setHum(on: boolean, keep = true) {
  sound.hum = on;
  $('#hum').setAttribute('aria-pressed', String(on));
  if (keep) store.set('hum', on ? '1' : '0');
}
$('#hum').onclick = () => setHum(!sound.hum);
setHum(store.get('hum') !== '0', false);
$('#sound').onclick = $('#mute').onclick = () => setSound(!sound.on);
if (store.get('sound') === '0') setSound(false);
addEventListener('keydown', (e) => {
  if (
    e.code === 'KeyN' &&
    !e.repeat &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey &&
    !(e.target as HTMLElement).matches('input, textarea, select')
  )
    setSound(!sound.on);
});
{
  const n = $('#tell');
  teller.on = store.get('tell') !== '0';
  n.setAttribute('aria-pressed', String(teller.on));
  n.onclick = () => {
    teller.on = !teller.on;
    store.set('tell', teller.on ? '1' : '0');
    n.setAttribute('aria-pressed', String(teller.on));
    if (!teller.on) {
      teller.stop();
      if (musing) caption('');
    }
  };
}
$('#about').onclick = () => {
  const d = $<HTMLDialogElement>('#credits');
  d.showModal();
  d.scrollTop = 0;
};
/** Where people send feedback, such as https://github.com/NAME/REPO/issues/new. The button stays hidden while this is empty. */
const FEEDBACK: string = 'https://github.com/konokuzzaman/Cosmeander/issues/new';
$('#feedback').hidden = !FEEDBACK;
$('#feedback').onclick = () => {
  window.open(FEEDBACK, '_blank', 'noopener');
};
/** What Cosmeander is, everything it uses, and the copyright. */
const showAbout = () => {
  const d = $<HTMLDialogElement>('#aboutApp');
  d.showModal();
  d.scrollTop = 0;
};
$('#aboutBtn').onclick = showAbout;
$('#aboutReal').onclick = () => {
  $<HTMLDialogElement>('#aboutApp').close();
  $('#about').click();
};
$('#realCredits').onclick = () => {
  $<HTMLDialogElement>('#credits').close();
  showAbout();
};
let wantPhoto = false;
$('#link').onclick = () => {
  void navigator.clipboard?.writeText(location.href).then(
    () => toast('Link copied. It opens this place.'),
    () => toast(location.href),
  );
};
$('#photo').onclick = () => {
  wantPhoto = true;
};
/** The picture with a white frame, the name of the place and the date, like a card from a holiday. */
function postcard() {
  const c = document.createElement('canvas'),
    q = c.getContext('2d')!,
    W = canvas.width,
    H = canvas.height,
    m = Math.round(Math.min(W, H) * 0.035),
    foot = Math.round(m * 3.4);
  c.width = W + m * 2;
  c.height = H + m + foot;
  q.fillStyle = '#f7f3ea';
  q.fillRect(0, 0, c.width, c.height);
  q.drawImage(canvas, m, m);
  const shown = (s: string) => {
    const n = document.querySelector<HTMLElement>(s);
    return n && n.offsetParent !== null && n.textContent?.trim() ? n.textContent.trim() : '';
  };
  const name =
    (stage === 'surface'
      ? ground.world.site
      : playing(stage)
        ? shown('#pHead h2')
        : stage === 'deep'
          ? deep.def.name
          : stage === 'system'
            ? system.def.name
            : stage === 'solar'
              ? solar.pilot
                ? `Near ${the(solar.pilot.near)}`
                : solar.focus.name
              : '') || 'The universe';
  q.fillStyle = '#1d1a17';
  q.textBaseline = 'middle';
  q.font = `600 ${Math.round(m * 1.35)}px ${getComputedStyle(document.body).fontFamily}`;
  q.fillText(`Greetings from ${name.replace(/^Near/, 'near')}`, m, H + m + foot * 0.48);
  q.font = `400 ${Math.round(m * 0.72)}px ${getComputedStyle(document.body).fontFamily}`;
  q.fillStyle = '#7b7266';
  q.textAlign = 'right';
  q.fillText(
    `Cosmeander, ${new Date().toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    m + W,
    H + m + foot * 0.48,
  );
  return c;
}
function photo() {
  wantPhoto = false;
  (gfx.card ? postcard() : canvas).toBlob((b) => {
    if (!b) return;
    const a = el('a', '', {
      href: URL.createObjectURL(b),
      download: `cosmeander-${stage}-${Date.now()}.png`,
    });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}

// --- the 3D map ------------------------------------------------------------
const mapUi = new MapUi({
  map: map3d,
  say: (t) => say(t),
  seen: (id) => mark(id),
  land: (w) => {
    const p = PINS.find((q) => q.world === w)!;
    mapOut(p);
  },
  leave: () => mapOut(),
  cities: () => true,
  pins: () =>
    PINS.filter((p) => p.world).map((p) => ({
      body: p.body,
      world: p.world!,
      name: p.name,
      lat: p.lat,
      lon: p.lon,
    })),
});
/** Which place of the world in focus faces the camera. */
function facing(b: Body) {
  const p = solar.closePose(b, 1).pos,
    l = p.length();
  return { lat: Math.asin(p.y / l) * 57.29578, lon: Math.atan2(-p.z, p.x) * 57.29578, dist: l - 1 };
}
const MAPPED = Object.keys(MAPS);
function showMap(w: MapWorld, o?: { lat: number; lon: number; dist?: number }, then?: () => void) {
  if (next && next !== 'map3d') return;
  let from = o;
  if (!from && stage === 'solar' && solar.focus.id === w) from = facing(solar.focus);
  if (stage !== 'map3d') {
    tidy();
    if (stage === 'solar') solar.hold = true;
  }
  map3d.city.limit = { low: 4, medium: 6, high: 9, ultra: 12, max: 12 }[level];
  map3d.forest.limit = { low: 0, medium: 6, high: 12, ultra: 20, max: 28 }[level];
  map3d.split = { low: 330, medium: 290, high: 250, ultra: 220, max: 200 }[level];
  map3d.detail = { low: 0.85, medium: 1, high: 1, ultra: 1.1, max: 1.2 }[level];
  map3d.open(w, { lat: 20, lon: w === 'earth' ? 88 : 0, ...from, dist: clamp(from?.dist ?? 2.4, 0.3, 2.6) });
  mark(`map:${w}`);
  mapUi.open();
  if (stage !== 'map3d') goto('map3d', 1.1, 0.12);
  canvas.focus();
  then?.();
}
/** Back up to the turning planet, over the same place. */
function mapOut(land?: Pin) {
  if (next) {
    if (next === 'map3d') setTimeout(() => mapOut(land), 250);
    return;
  }
  if (stage !== 'map3d') return;
  const id = map3d.world,
    la = map3d.lat * 57.29578,
    lo = map3d.lon * 57.29578;
  delete body.dataset.landing;
  solar.hold = false;
  const b = solar.byId.get(id)!;
  select(b);
  solar.over(b, land?.lat ?? la, land?.lon ?? lo, 3.9);
  solar.setHour(land?.lat ?? la, land?.lon ?? lo, 10.4);
  solar.over(b, land?.lat ?? la, land?.lon ?? lo, 3.9);
  solar.site = null;
  solar.distTarget = solar.viewDist(b);
  if (land)
    after = () => {
      select(b);
      pick(land);
      setTimeout(() => {
        if (stage === 'solar' && site === land) enter();
      }, 1200);
    };
  goto('solar', 1.1, 0.12);
}
map3d.onLeave = () => mapOut();
/** Straight to a jump over a place. */
function startDive(lat: number, lon: number, w: MapWorld = 'earth') {
  showMap(w, { lat, lon, dist: 0.02 });
  setTimeout(() => {
    if (stage === 'map3d' || next === 'map3d') {
      map3d.jumpAt([lat, lon]);
      $('#mDive').click();
    }
  }, 1500);
}
// Zooming in on the round globe goes on into the 3D map.
let deepZoom = 0;
const zoomThrough = (d: number) => {
  if (
    stage !== 'solar' ||
    next ||
    solar.pilot ||
    solar.diving ||
    !MAPPED.includes(solar.focus.id) ||
    solar.site
  ) {
    deepZoom = 0;
    return false;
  }
  const r = solar.focus.r,
    near = solar.distTarget < r * 1.75;
  if (!near || d > 0) {
    deepZoom = 0;
    return false;
  }
  deepZoom -= d;
  if (deepZoom > 260) {
    deepZoom = 0;
    showMap(solar.focus.id as MapWorld);
    return true;
  }
  return false;
};

// --- the night sky, and the flights of real spacecraft -----------------------
const STARS: Record<string, string> = {
  'Proxima Centauri': 'proxima',
  'Rigil Kentaurus': 'alphacen',
  "Barnard's Star": 'barnard',
  Ran: 'epseri',
  Copernicus: 'cancri',
};
skyview.tele.ready(renderer);
const skyUi = new SkyUi({
  sky: skyview,
  seen: (id) => mark(id),
  leave: () => toBodyClean(solar.byId.get('earth')!),
  body: (id) => toBodyClean(solar.byId.get(id)!),
  deep: (id) => showDeep(id),
  star: (n) => {
    const id = STARS[n];
    return id && HITS.some((h) => h.id === `star:${id}`) ? () => showSystem(id) : null;
  },
});
function showSky(moment?: number) {
  if (next && next !== 'skyview') return;
  if (stage !== 'skyview') tidy();
  mark('night');
  skyUi.open(moment === undefined ? undefined : MOMENTS[moment]);
  if (stage !== 'skyview') goto('skyview', 1.6, 0.1);
  canvas.focus();
}
const flightUi = new OdysseyUi({
  od: odyssey,
  show: (id) => showFlight(id),
  leave: () => toBodyClean(solar.byId.get('sun')!),
  plan: () => showExtra('plan'),
  seen: (id) => mark(id),
});
const atlasUi = new AtlasUi({
  at: atlas,
  visit: (id) => showSystem(id),
  fly: (id) => flyStar(id),
  leave: () => leaveAtlas(),
  seen: (id) => mark(id),
});
const playUi = new PlayUi({
  seen: (id) => mark(id),
  sound: (k) => sound.game(k),
  thunder: (d) => sound.thunder(d),
  leave: () => {
    if (wayBack.back(true)) return;
    const h =
      stage === 'land'
        ? landing.id === 'apollo'
          ? 'moon'
          : landing.id === 'huygens'
            ? 'titan'
            : 'mars'
        : stage === 'real'
          ? realworld.id === 'mars' || realworld.id === 'moon'
            ? realworld.id
            : 'earth'
          : playing(stage)
            ? HOME[stage]
            : 'earth';
    toBodyClean(solar.byId.get(h)!);
  },
});
const HOME: Record<PlayName, string> = {
  dock: 'earth',
  time: 'sun',
  nova: 'sun',
  plunge: 'jupiter',
  sea: 'europa',
  build: 'earth',
  real: 'earth',
  land: 'moon',
  engine: 'earth',
  fly: 'earth',
  ocean: 'earth',
  cave: 'earth',
  storm: 'earth',
  shrink: 'earth',
  trip: 'earth',
  gaia: 'sun',
};
engines.onBack = () => {
  goBuild();
};
const goBuild = () => showPlay('build');
rocketlab.onInside = (id) => {
  engines.show(id);
  showPlay('engine');
};
/** Watch a famous landing. */
function showLanding(id: LandId) {
  if (stage === 'land') {
    if (id === landing.id) return;
    const d = LANDINGS[id];
    hop(d.name, d.kind, d.note, '210 180 150', 'Building the landing site', () => {
      landing.leave();
      return landing.open(id).then(() => {
        mark(`land:${id}`);
        playUi.open(landing);
      });
    });
    return;
  }
  landing.id = id;
  showPlay('land');
}
/** Straight into one of the real-looking places. */
function showReal(id: string) {
  if (stage === 'real') {
    const p = REAL.find((q) => q.id === id)!;
    hop(p.name, p.kind, p.sub, '200 190 170', 'Building the land', () =>
      realworld.open(id).then(() => {
        mark(`real:${id}`);
        playUi.open(realworld);
      }),
    );
    return;
  }
  realworld.id = id;
  showPlay('real');
}
/** The loading picture inside the time machine. Short waits do not show it. */
let waited = 0;
function tmWait(w: ReturnType<() => TimeMachine['wait']>, dt: number) {
  const n = $('#tmWait');
  waited = w ? waited + dt : 0;
  const on = waited > 0.25;
  if (n.classList.contains('on') !== on) n.classList.toggle('on', on);
  if (!w || !on) return;
  n.style.setProperty('--k', w.k.toFixed(2));
  for (const [q, t] of [
    ['.kind', w.when],
    ['h2', w.name],
    ['.step', `${w.step}…`],
  ]) {
    const e = n.querySelector(q)!;
    if (e.textContent !== t) e.textContent = t;
  }
}
const loadCard = (
  p: Promise<unknown>,
  name: string,
  kind: string,
  fact: string,
  tint: string,
  step: string,
  body = 'earth',
) => {
  void arrive.run({ body, name, kind, fact, tint }, [[step, p]], 1300).then(() => arrive.leave());
  return p;
};
/** From one place straight to another of the same kind, behind a loading picture. The first picture of the new place is drawn before the loading picture goes, so nothing stands still afterwards. */
function hop(
  name: string,
  kind: string,
  fact: string,
  tint: string,
  step: string,
  job: () => Promise<unknown>,
  tries = 40,
): void {
  if (arrive.on || next || fadeDir) {
    if (tries && playing(stage)) setTimeout(() => hop(name, kind, fact, tint, step, job, tries - 1), 200);
    return;
  }
  const at = stage; // a journey that is under way is finished first
  void arrive
    .run(
      { body: 'earth', name, kind, fact, tint },
      [
        [
          step,
          pause(800)
            .then(job)
            .then(async () => {
              if (stage !== at || vr.on) return;
              await renderer.compileAsync(stages[at].scene, stages[at].camera).catch(() => {});
              await pause(60);
              stages[at].update(0.001, time);
              pipe.render(stages[at], null, 0, 0.001, time);
              await pause(60);
            }),
        ],
      ],
      1500,
    )
    .then((ok) => {
      arrive.leave();
      if (!ok) say('This place failed to load.');
      canvas.focus();
    });
}
flyer.onLand = (id) => {
  const L = Flyer.LD[id];
  hop(L.name, 'Another land', L.line, '190 214 240', 'Laying out the land', () => flyer.toLand(id));
};
const realWarm = () => {
  const q = REAL.find((x) => x.id === realworld.id)!;
  return loadCard(
    realworld.open(q.id),
    q.name,
    q.kind,
    q.sub,
    '200 190 170',
    'Building the land',
    q.id === 'moon' || q.id === 'mars' ? q.id : 'earth',
  );
};
const landWarm = () => {
  const d = LANDINGS[landing.id];
  return loadCard(
    landing.open(landing.id),
    d.name,
    d.kind,
    d.note,
    '210 180 150',
    'Building the landing site',
    { apollo: 'moon', huygens: 'titan' }[landing.id as string] ?? 'mars',
  );
};
const oceanWarm = () =>
  loadCard(
    ocean.warm(),
    ocean.place.name,
    ocean.place.where,
    ocean.place.line,
    '70 160 190',
    'Letting the animals out',
  );
/** Dives at one of the famous places, also from one straight to another. */
function showSea(id: Sea) {
  if (stage === 'ocean') {
    ocean.onJump(id);
    return;
  }
  ocean.sea = id;
  showPlay('ocean');
}
ocean.onJump = (k) => {
  if (k === ocean.sea) return;
  const p = SEAS[k];
  hop(p.name, p.where, p.line, '70 160 190', 'Letting the animals out', () => {
    ocean.sea = k;
    return ocean.warm().then(() => ocean.go(k));
  });
};
/** While you walk, the other caves are made ready one by one, so the next one opens quickly. */
let caveNext = 0;
setInterval(() => {
  if (stage !== 'cave' || next || arrive.on || document.hidden) return;
  const l = Object.keys(CAVES) as CaveId[];
  if (caveNext < l.length) void caves.warm(l[caveNext++]);
}, 6000);
const caveWarm = () =>
  loadCard(
    caves.warm(),
    caves.cave.name,
    caves.cave.where,
    caves.cave.line,
    '200 160 110',
    'Letting the water work',
  );
function showCave(id: CaveId) {
  if (stage === 'cave') {
    caves.onJump(id);
    return;
  }
  caves.id = id;
  showPlay('cave');
}
caves.onJump = (k) => {
  if (k === caves.id) return;
  const p = CAVES[k];
  hop(p.name, p.where, p.line, '200 160 110', 'Letting the water work', () =>
    caves.warm(k).then(() => caves.go(k)),
  );
};
caves.onStep = () => {
  if (stage === 'cave') sound.step(0.7);
};
caves.onDrip = (p) => {
  if (stage === 'cave' && !next)
    around.once('drip', p, 0.35 + Math.random() * 0.3, { rate: 0.7 + Math.random() * 0.7, ref: 3 });
};
const starWarm = () =>
  loadCard(
    starway.warm(),
    'Between the stars',
    'A map made of real stars',
    'The Gaia spacecraft measured nearly two thousand million stars. Here are 720,000 of them, each at its true place.',
    '190 205 255',
    'Placing 720,000 stars',
  );
starway.onVisit = (g) => {
  if (g.id === 'sun') toBodyClean(solar.byId.get('sun')!);
  else if (g.kind === 'system') showSystem(g.link!);
  else if (g.kind === 'centre') showHole('sgra');
  else showDeep(g.link!);
};
const shrinkWarm = () =>
  loadCard(
    shrink.warm(),
    'Into your own hand',
    'Shrink and shrink',
    'Nine worlds, one inside the other, down to the smallest thing ever measured.',
    '230 150 130',
    'Finding a fingertip',
  );
shrink.onOut = () => playUi.api.leave();
$('#intoYou').addEventListener('click', () => {
  ($('#popSize') as HTMLElement).hidden = true;
  showPlay('shrink');
});
const stormWarm = () =>
  loadCard(
    tempest.warm(),
    tempest.def.name,
    tempest.def.where,
    tempest.def.line,
    '150 165 170',
    'Letting the warm air rise',
  );
function showStorm(id: StormId) {
  if (stage === 'storm') {
    tempest.onJump(id);
    return;
  }
  tempest.id = id;
  showPlay('storm');
}
tempest.onJump = (k) => {
  if (k === tempest.id) return;
  const p = STORMS[k];
  hop(p.name, p.where, p.line, '150 165 170', 'Letting the warm air rise', () => {
    tempest.id = k;
    return tempest.warm().then(() => tempest.go(k));
  });
};
tempest.onStep = () => {
  if (stage === 'storm') sound.step(0.6);
};
const flyWarm = () => {
  const p = flyer.warm();
  void arrive
    .run(
      {
        body: 'earth',
        name: 'Through the clouds',
        kind: 'A flight',
        fact: 'A cloud the size of a village weighs about 500 tonnes. It floats because its drops are so small.',
        tint: '190 214 240',
      },
      [['Growing the clouds and the land', p]],
      1300,
    )
    .then(() => arrive.leave());
  return p;
};
/** Opens one of the hands-on pages, once it has loaded. */
function showPlay(id: PlayName, tries = 40) {
  if (deepBusy || next) {
    if (tries) setTimeout(() => showPlay(id, tries - 1), 250);
    return;
  }
  if (stage === id) return;
  deepBusy = true;
  awaited = id;
  tidy();
  say(
    {
      dock: 'Flying up to the station.',
      time: 'Winding up the clock.',
      nova: 'Finding an old star.',
      plunge: 'Closing the hatch.',
      sea: 'Lowering the submarine.',
      build: 'Opening the workshop.',
      real: 'Building the land around you.',
      land: 'Getting ready for the descent.',
      engine: 'Sawing an engine in half.',
      fly: 'Rolling the plane onto the runway.',
      ocean: 'Checking your air.',
      cave: 'Tying your boots.',
      storm: 'Reading the weather map.',
      shrink: 'Hold out your hand.',
      trip: 'Closing the hatch.',
      gaia: 'Unrolling the star map.',
    }[id],
  );
  const p = PLAYS[id];
  const warming = id === 'time' ? time0.warm() : null;
  if (warming)
    void arrive
      .run(
        {
          body: 'earth',
          name: 'Time machine',
          kind: 'From the Big Bang to the last black hole',
          fact: 'One slider, 34 stops and 13.8 billion years. At 18 of them you can stand on the ground.',
          tint: '255 178 110',
        },
        [['Winding up the clock', warming]],
        1500,
      )
      .then(() => arrive.leave());
  void (
    id === 'dock'
      ? dock.open()
      : warming
        ? warming
        : id === 'nova'
          ? vista.warm()
          : id === 'sea'
            ? sea.warm()
            : id === 'build'
              ? rocketlab.warm()
              : id === 'real'
                ? realWarm()
                : id === 'land'
                  ? landWarm()
                  : id === 'engine'
                    ? engines.warm()
                    : id === 'fly'
                      ? flyWarm()
                      : id === 'ocean'
                        ? oceanWarm()
                        : id === 'cave'
                          ? caveWarm()
                          : id === 'storm'
                            ? stormWarm()
                            : id === 'shrink'
                              ? shrinkWarm()
                              : id === 'trip'
                                ? moontrip.warm()
                                : id === 'gaia'
                                  ? starWarm()
                                  : Promise.resolve()
  )
    .then(() => (id === 'time' || id === 'real' || id === 'land' ? undefined : pipe.warm(p)))
    .then(
      () => {
        deepBusy = false;
        mark(
          {
            dock: 'dock',
            time: 'time',
            nova: 'nova',
            plunge: 'plunge',
            sea: 'europasea',
            build: 'build',
            real: `real:${realworld.id}`,
            land: `land:${landing.id}`,
            engine: 'engine',
            fly: 'fly',
            ocean: 'ocean',
            cave: 'cave',
            storm: 'storm',
            shrink: 'shrink',
            trip: 'moontrip',
            gaia: 'gaia',
          }[id],
        );
        if (id === 'fly') flyer.enter();
        if (id === 'nova') nova.enter();
        if (id === 'plunge') plunge.enter();
        if (id === 'sea') sea.enter();
        playUi.open(p);
        caption('');
        goto(id, 1.8, 0.1);
        canvas.focus();
      },
      (e) => {
        console.error(e);
        deepBusy = false;
        awaited = null;
        say('This page failed to load.');
      },
    );
}
function showTelescope(tries = 40, planet?: string): void {
  if (next && next !== 'skyview') {
    if (tries) setTimeout(() => showTelescope(tries - 1, planet), 250);
    return;
  }
  showSky();
  void skyview
    .start()
    .then(() => setTimeout(() => (planet ? skyUi.planet(planet) : skyUi.telescope(true)), 300));
  mark('telescope');
  if (planet) mark(`scope:${planet}`);
}
const leaveAtlas = () => toBodyClean(solar.byId.get('sun')!);
atlas.onLeave = () => {
  if (stage === 'atlas' && !next) toMilky();
};
/** The map of all stars with known planets. A name puts that star in the middle. */
function showAtlas(name?: string) {
  if (next && next !== 'atlas') return;
  if (stage !== 'atlas') tidy();
  mark('atlas');
  atlasUi.open();
  if (name)
    void atlas.start().then(() => {
      const d = atlas.dots.find((q) => q.r[0] === name || systemName(q.r) === name);
      if (d) {
        atlas.dG = 40;
        atlas.pick(d);
      }
    });
  if (stage !== 'atlas') goto('atlas', 1.6, 0.12);
  canvas.focus();
}
const systemName = (r: Row) => {
  const id = known(r);
  return id ? systemById(id).name : r[0];
};
odyssey.onLeave = () => toBodyClean(solar.byId.get('sun')!);
function showFlight(id: string, own?: Flight) {
  if (next && next !== 'odyssey') return;
  const show = () => {
    odyssey.open(id, own);
    flightUi.open();
  };
  if (stage !== 'odyssey') tidy();
  if (id !== 'mine') mark(`flight:${id}`);
  if (stage === 'odyssey') {
    fadeDir = 1;
    onDark = show;
  } else {
    show();
    goto('odyssey', 1.7, 0.12);
  }
  canvas.focus();
}

// --- the live Earth ---------------------------------------------------------
const watchUi = new WatchUi({
  watch,
  say: (t) => say(t),
  seen: (id) => mark(id),
  active: () => stage === 'watch' || next === 'watch',
});
function showWatch(view?: string) {
  if (next && next !== 'watch') return;
  if (stage !== 'watch') {
    tidy();
    if (stage === 'solar') solar.hold = false;
  }
  watch.wide = lite.on || level === 'low' ? 1024 : 2048;
  if (view) watch.setView(view);
  watch.open(!lite.on && big8 && ORDER.indexOf(level) >= 2);
  mark('watch');
  watchUi.open();
  if (stage !== 'watch') goto('watch', 1.6, 0.1);
  canvas.focus();
}
$('#wLeave').onclick = () => toBodyClean(solar.byId.get('earth')!);
$('#toWatch').onclick = () => {
  live.close();
  const t0 = performance.now(),
    go = () => {
      if (next && performance.now() - t0 < 15000) setTimeout(go, 100);
      else showWatch();
    };
  go();
};
canvas.addEventListener('pointermove', (e) => {
  if (stage === 'watch' && e.pointerType === 'mouse' && !e.buttons) watchUi.move(e.clientX, e.clientY);
});

// --- the game ---------------------------------------------------------------
const gBest = () => JSON.parse(store.get('game-best') ?? '{}') as Record<string, number>;
let gLevel = (store.get('game-level') ?? 'normal') as GameLevel,
  gTouch = 0,
  gWas = '';
function gameMenu() {
  const p = game.place,
    best = gBest();
  body.dataset.game = 'menu';
  $('#gCard').hidden = true;
  $('#gSay').classList.remove('on');
  $('#gLine').textContent = `${p.name}. ${p.line}.`;
  $('#gTruth').textContent = p.truth;
  $('#gBest').textContent = best[p.id] ? `Your best here: ${best[p.id].toLocaleString('en')}` : '';
  for (const b of document.querySelectorAll<HTMLElement>('#gPlaces button'))
    b.setAttribute('aria-pressed', String(b.dataset.place === p.id));
  for (const b of document.querySelectorAll<HTMLElement>('[data-level]'))
    b.setAttribute('aria-pressed', String(b.dataset.level === gLevel));
}
function showGame(id = 'belt') {
  if (next && next !== 'game') return;
  if (stage !== 'game') {
    tidy();
    if (stage === 'solar') solar.hold = false;
  }
  if (!$('#gPlaces').childElementCount)
    $('#gPlaces').append(
      ...PLACES.map((p) => {
        const b = tile({ name: p.name, sub: p.line, group: '', id: `game:${p.id}`, run: () => {} });
        b.classList.remove('seen');
        b.dataset.place = p.id;
        b.onclick = () => showGame(p.id);
        return b;
      }),
    );
  game.back.size = { low: 384, medium: 640, high: 1024, ultra: 1536, max: 1536 }[level];
  game.back.steps = { low: 20, medium: 30, high: 42, ultra: 56, max: 64 }[level];
  game.detail = { low: 0, medium: 0.5, high: 1, ultra: 1.4, max: 1.8 }[level];
  game.open(id);
  mark(`game:${id}`);
  gameMenu();
  if (stage !== 'game') goto('game', 1.6, 0.2);
  canvas.focus();
}
function gameStart() {
  game.start(gLevel);
  body.dataset.game = 'play';
  $('#gCard').hidden = true;
  $('#gPops').replaceChildren();
  sound.start();
  shields();
  canvas.focus();
  if (document.activeElement instanceof HTMLElement && document.activeElement !== canvas)
    document.activeElement.blur();
}
function shields() {
  $('#gShield').replaceChildren(
    ...Array.from({ length: game.full }, (_, i) => {
      const n = el('i');
      n.className = i < game.shield ? 'on' : '';
      return n;
    }),
  );
  $('#gShield').dataset.low = String(game.shield <= 0);
}
function gameCard(kind: 'pause' | 'over' | 'won') {
  const t = game.tally,
    c = $('#gCard'),
    s = Math.floor(t.score),
    best = gBest(),
    top = s > (best[game.place.id] ?? 0);
  if (kind !== 'pause' && top) {
    best[game.place.id] = s;
    store.set('game-best', JSON.stringify(best));
  }
  body.dataset.game = kind;
  c.hidden = false;
  c.querySelector('h2')!.textContent =
    kind === 'pause' ? 'Paused' : kind === 'won' ? 'You escaped' : 'Your rocket is lost';
  c.querySelector('.line')!.textContent =
    kind === 'pause'
      ? 'The rocks wait for you.'
      : kind === 'won'
        ? `You got away from ${game.place.name}. ${top ? 'That is your best score here.' : ''}`
        : top
          ? 'But that is your best score here.'
          : 'Rolling with Q and E carries you past almost anything.';
  c.querySelector('dl')!.replaceChildren(
    ...(
      [
        ['Points', s.toLocaleString('en')],
        ['Best here', (best[game.place.id] ?? 0).toLocaleString('en')],
        ['Distance', `${(t.far / 1000).toFixed(1)} km`],
        ['Close passes', t.near],
        ['Rocks broken', t.shot],
        ['Gates', t.gates],
        ['Longest chain', `×${t.best}`],
      ] as [string, string | number][]
    ).flatMap(([a, b]) => [el('dt', a), el('dd', String(b))]),
  );
  $('#gAgain').textContent = kind === 'pause' ? 'Continue' : 'Fly again';
  $('#gMore').hidden = kind !== 'won';
  $('#gView').hidden = kind !== 'pause';
  $('#gView').textContent = game.inside ? 'Outside view' : 'Cockpit view';
  ($('#gAgain') as HTMLElement).focus();
}
function gamePause(on: boolean) {
  if (on && game.state === 'play') {
    game.pause(true);
    gameCard('pause');
  } else if (!on && game.state === 'pause') {
    game.pause(false);
    body.dataset.game = 'play';
    $('#gCard').hidden = true;
    canvas.focus();
  }
}
function gameKey(e: KeyboardEvent) {
  const c = e.code;
  if (c === 'Space' || c.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  if (game.state === 'menu') {
    if (c === 'Enter' || c === 'Space') {
      if (!(e.target as HTMLElement).matches('button')) gameStart();
    } else if (c === 'ArrowRight' || c === 'ArrowLeft') {
      const i = PLACES.indexOf(game.place);
      showGame(PLACES[(i + (c === 'ArrowRight' ? 1 : PLACES.length - 1)) % PLACES.length].id);
    }
    return;
  }
  if (c === 'Escape' || c === 'KeyP') gamePause(game.state === 'play');
  else if (c === 'KeyC') {
    game.inside = !game.inside;
  } else if (c === 'KeyQ') game.dodge(-1);
  else if (c === 'KeyE') game.dodge(1);
  else if (c === 'KeyH') body.toggleAttribute('data-quiet');
  game.keys.add(c);
}
$('#gStart').onclick = gameStart;
$('#gLeave').onclick = () => toBodyClean(solar.byId.get('earth')!);
$('#gBack').onclick = () => {
  game.open(game.place.id);
  gameMenu();
};
$('#gMore').onclick = () => {
  game.goOn();
  body.dataset.game = 'play';
  $('#gCard').hidden = true;
  canvas.focus();
};
$('#gAgain').onclick = () => {
  if (game.state === 'pause') gamePause(false);
  else gameStart();
};
$('#gView').onclick = () => {
  game.inside = !game.inside;
  $('#gView').textContent = game.inside ? 'Outside view' : 'Cockpit view';
};
$('#gPause').onclick = () => gamePause(true);
for (const b of document.querySelectorAll<HTMLElement>('[data-level]'))
  b.onclick = () => {
    gLevel = b.dataset.level as GameLevel;
    store.set('game-level', gLevel);
    gameMenu();
  };
{
  const gp = (e: PointerEvent) => {
    if (stage !== 'game' || game.state !== 'play') return;
    const touch = e.pointerType !== 'mouse';
    game.point(
      (e.clientX / innerWidth) * 2 - 1,
      1 - ((e.clientY - (touch ? innerHeight * 0.12 : 0)) / innerHeight) * 2,
    );
  };
  canvas.addEventListener('pointermove', gp);
  canvas.addEventListener('pointerdown', (e) => {
    gp(e);
    if (stage === 'game' && game.state === 'play' && e.pointerType === 'mouse' && e.button === 0)
      game.fire = true;
  });
  addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') game.fire = false;
  });
  const hold = (id: string, f: (on: boolean) => void) => {
    const b = $(id);
    b.onpointerdown = (e) => {
      e.preventDefault();
      f(true);
    };
    b.onpointerup = b.onpointercancel = b.onpointerleave = () => f(false);
  };
  hold('#gFire', (v) => {
    game.fire = v;
  });
  hold('#gBoostB', (v) => {
    game.boost = v;
  });
  $('#gRollL').onclick = () => game.dodge(-1);
  $('#gRollR').onclick = () => game.dodge(1);
}
game.on.say = (a, b) => {
  const n = $('#gSay');
  n.children[0].textContent = a;
  n.children[1].textContent = b;
  n.classList.remove('on');
  void n.offsetWidth;
  n.classList.add('on');
  clearTimeout(gTouch);
  gTouch = window.setTimeout(() => n.classList.remove('on'), 2600);
};
game.on.hit = () => {
  shields();
  if (game.tally.time > 0 && game.state === 'play') {
    const h = $('#gHurt');
    h.classList.remove('on');
    void h.offsetWidth;
    if (game.shield < game.full) h.classList.add('on');
  }
};
game.on.end = (won) => {
  if (won) {
    mark(`won:${game.place.id}`);
    setTimeout(() => {
      if (stage === 'game' && game.state === 'won') gameCard('won');
    }, 2600);
    game.on.say('Jump point reached', 'You made it');
  } else gameCard('over');
};
game.on.sound = (n) => sound.game(n);
game.on.points = (k, t) => {
  if (!t) return;
  const n = el('span', k ? `${t} +${k}` : t);
  $('#gPops').append(n);
  setTimeout(() => n.remove(), 1300);
  while ($('#gPops').childElementCount > 4) $('#gPops').firstElementChild!.remove();
};
function gameHud(dt: number) {
  void dt;
  if (stage !== 'game' && next !== 'game') {
    if (body.dataset.game) {
      delete body.dataset.game;
      game.state = 'menu';
      game.back.leave();
    }
    return;
  }
  const t = game.tally,
    st = game.state;
  if (st === 'menu') return;
  const s = Math.floor(t.score).toLocaleString('en');
  if (s !== gWas) {
    gWas = s;
    $('#gScore output').textContent = s;
  }
  $('#gCombo').textContent = game.combo > 1 ? `×${game.combo}` : '';
  $('#gBoost').style.scale = `${game.charge} 1`;
  $('#gHeat').style.scale = `${game.heat} 1`;
  $('#gHeat').dataset.hot = String(game.heat > 0.8);
  $('#gLeft').textContent = game.endless
    ? `Stage ${t.stage}`
    : `Stage ${t.stage} of 3, ${Math.ceil(game.left)} s to the jump point`;
  const a = $('#gAim');
  a.style.translate = `${((game.aim.x / 1.25) * 0.5 + 0.5) * innerWidth}px ${(0.5 - (game.aim.y / 1.25) * 0.5) * innerHeight}px`;
  body.toggleAttribute('data-slow', game.slowed > 0);
}
void LEVEL;

// --- hands-on pages ---------------------------------------------------------
function showExtra(kind: Extra, topic?: Topic) {
  document.exitPointerLock?.();
  void import('./lib/extras').then(
    (m) =>
      m.openExtra(
        kind,
        {
          story: showStory,
          seen: mark,
          fly: (f) => showFlight('mine', f),
          deep: (id) => (id === 'milkyway' ? toMilky() : showDeep(id)),
        },
        topic,
      ),
    () => toast('This page could not be loaded.'),
  );
}
const EXTRAS: [Extra, string, string][] = [
  ['suit', 'Without a spacesuit', 'What would happen to you on nine worlds, second by second'],
  ['sunset', 'Sunset on other worlds', 'Blue on Mars, turquoise on Uranus, beside our own'],
  ['weather', 'Weather on other worlds', 'Glass that rains sideways, and drops of iron'],
  ['radio', 'Drive by radio', 'A rover that hears you seconds later. Can you reach the flag?'],
  ['moonmonth', 'The Moon, month by month', 'Its true shape on every evening, and the next full moon'],
  ['slit', 'Light through two slits', 'One grain at a time, and still a wave'],
  ['spectrum', 'What is a star made of?', 'Read the lines in starlight, like a fingerprint'],
  ['cannon', 'Newton’s cannon', 'How fast must a ball fly so that it never lands?'],
  ['chaos', 'Chaos', 'Twelve swings that start alike and part for ever'],
  ['elements', 'Where the elements came from', 'All 118, and what you are made of'],
  ['galaxies', 'Galaxy neighbourhood', 'Andromeda and the others, on a map you can turn'],
  ['gravity', 'Gravity playground', 'Throw planets, crash galaxies, feed a black hole'],
  ['crater', 'Make an impact', 'Drop an asteroid on Earth and see what is left'],
  ['you', 'You in space', 'Your weight and age on every planet'],
  ['plan', 'Plan your own mission', 'Choose a planet and a day, then fly the path'],
  ['drop', 'Drop a hammer', 'On two worlds at once, or jump on them'],
  ['listen', 'Listen to space', 'Pulsars, the Sun, black holes and the tunes of the planets'],
  ['light', 'Light beside a black hole', 'Aim a ray and watch it bend'],
  ['transit', 'Find a planet yourself', 'Watch a star get dimmer'],
  ['coming', 'What the sky will do next', 'Eclipses, comets and arrivals, with a countdown'],
];

// --- search -----------------------------------------------------------------
interface Hit {
  name: string;
  sub: string;
  group: string;
  run: () => void;
  hide?: boolean;
  id?: string;
}
const toBody = (b: Body, then?: () => void) => {
  const go = () => {
    sunPicked = b.id === 'sun';
    select(b);
    then?.();
  };
  if (stage === 'solar' && !next) go();
  else {
    after = go;
    if (stage === 'map3d') solar.hold = false;
    if (stage === 'surface' || stage === 'descent' || stage === 'sunfly' || stage === 'skim') {
      const l = solar.focus;
      void l;
      solar.hold = false;
      delete body.dataset.skimfly;
      delete body.dataset.landing;
      if (stage === 'skim') {
        solar.site = null;
        goto('solar', 1.8, 0.12);
      } else ascend();
    } else if (stage !== 'solar') {
      if (b.id === 'sun') toSolar(1.8);
      else {
        auto = false;
        view(null);
        solar.hold = false;
        solar.settle(b);
        goto('solar', 1.8, 0.12);
      }
    }
  }
};
const toBodyClean = (b: Body, then?: () => void) => {
  jumps++;
  const s = stage;
  if (s === 'surface' && ground.aloft) {
    delete body.dataset.launch;
    $('#count').hidden = true;
  }
  if (solar.pilot) {
    solar.leave();
    delete body.dataset.pilot;
    delete body.dataset.seat;
  }
  if (hole.fall >= 0) hole.climbOut();
  delete body.dataset.falling;
  toBody(b, then);
};
let after: (() => void) | null = null;
const journey = () => {
  if (!['cosmos', 'hole', 'deep'].includes(stage)) {
    tidy();
    cosmos.t = 0.02;
    cosmos.to(0.02);
    goto('cosmos', 2, 0.1);
  } else leaveHole(() => cosmos.to(0.02));
  setTimeout(() => {
    if (stage === 'cosmos' || next === 'cosmos') {
      auto = true;
      pace = 0;
    }
  }, 2600);
};
/** How the finished picture is painted: like a photo, an anime, a painting, a sketch. */
let styleId = 'real';
function setStyle(id: string, quiet = false) {
  const l = LOOKS.find((x) => x.id === id) ?? LOOKS[0];
  styleId = l.id;
  pipe.setLook(l.id);
  store.set('look', l.id);
  body.dataset.look = l.id;
  for (const n of document.querySelectorAll<HTMLElement>('#styles button'))
    n.setAttribute('aria-pressed', String(n.dataset.id === l.id));
  if (!quiet) {
    say(`${l.name}. ${l.line}.`);
    if (l.id !== 'real') {
      mark(`done:style-${l.id}`);
      mark('done:style');
    }
  }
}
$('#styles').replaceChildren(
  ...LOOKS.map((l, i) => {
    const n = el('button', l.name, { title: l.line, onclick: () => setStyle(l.id) });
    n.dataset.id = l.id;
    n.dataset.keep = '';
    n.style.setProperty('--x', String(i));
    return n;
  }),
);
setTimeout(() => setStyle(store.get('look') ?? 'real', true), 0);
const HITS: Hit[] = [
  {
    name: 'Tutorial',
    sub: 'How to look, travel, land and find things, in one minute',
    group: 'Do',
    id: 'tutorial',
    run: () => startTutor(),
  },
  ...LOOKS.filter((l) => l.id !== 'real').map((l) => ({
    name: `Style: ${l.name}`,
    sub: l.line,
    group: 'Do',
    run: () => setStyle(l.id),
    hide: true,
  })),
  {
    name: 'From the edge of everything to you',
    sub: 'One minute, from the whole universe down to the Earth',
    group: 'Stories',
    id: 'opening',
    run: () => opening(),
  },
  ...REAL.map((r) => ({
    name: r.name,
    sub: `${r.kind}. ${r.sub}`,
    group: 'Real places',
    id: `real:${r.id}`,
    run: () => showReal(r.id),
  })),
  ...(Object.keys(LANDINGS) as LandId[]).map((id) => ({
    name: LANDINGS[id].name,
    sub: LANDINGS[id].kind,
    group: 'Missions',
    id: `land:${id}`,
    run: () => showLanding(id),
  })),
  {
    name: 'Inside a rocket engine',
    sub: 'Sawn in half while it runs. Eight real engines',
    group: 'Do',
    id: 'engine',
    run: () => showPlay('engine'),
  },
  {
    name: 'Journey from the edge',
    sub: 'From the whole universe down to our Sun',
    group: 'Do',
    id: 'journey',
    run: journey,
  },
  ...STORIES.map((d) => ({
    name: d.name,
    sub: d.line,
    group: 'Stories',
    id: `story:${d.id}`,
    run: () => showStory(d.id),
  })),
  ...Object.keys(STEPS)
    .sort(
      (a, b) => Number(b === 'system') - Number(a === 'system') || Number(b === 'sun') - Number(a === 'sun'),
    )
    .map((id) => ({
      name:
        id === 'system'
          ? 'The solar system in motion'
          : id === 'sun'
            ? 'How the Sun moves'
            : `How ${id === 'moon' ? 'the Moon' : solar.byId.get(id)!.name} moves`,
      sub:
        id === 'system'
          ? 'All planets on their real paths, then the flight through the galaxy'
          : id === 'sun'
            ? 'It turns, it wobbles, and it races around the galaxy'
            : id === 'moon'
              ? 'Around Earth, around the Sun, through the galaxy'
              : 'It turns, circles the Sun and flies through the galaxy, with real numbers',
      group: 'Motion',
      id: `move:${id}`,
      run: () => showMove(id),
    })),
  { name: 'Redshift lab', sub: 'Stretch light yourself', group: 'Do', id: 'lab', run: showLab },
  {
    name: 'Compare sizes',
    sub: 'From a comet to the largest black holes',
    group: 'Do',
    id: 'sizes',
    run: showSizes,
  },
  ...EXTRAS.map(([k, name, sub]) => ({ name, sub, group: 'Do', id: `extra:${k}`, run: () => showExtra(k) })),
  ...Object.keys(WAYS).map((id) => ({
    name: `Inside ${WAYS[id].name.replace('The', 'the')}`,
    sub: 'Cut open, down to the centre',
    group: 'Do',
    id: `inside:${id}`,
    run: () => showCore(id),
  })),
  ...PLACES.map((p) => ({
    name: `Escape: ${p.name}`,
    sub: p.line,
    group: 'Escape the asteroids',
    id: `game:${p.id}`,
    run: () => showGame(p.id),
  })),
  ...(MAPPED as MapWorld[]).map((w) => ({
    name: `3D map of ${MAPS[w].name.replace('The', 'the')}`,
    sub:
      w === 'earth'
        ? 'Satellite pictures, cities in 3D and landmarks'
        : MAPS[w].demTop
          ? 'Zoom from the round globe down to real mountains'
          : 'The best map there is, down from the round globe',
    group: '3D maps',
    id: `map:${w}`,
    run: () => showMap(w),
  })),
  {
    name: 'The sky tonight',
    sub: 'Stars, planets and the Moon over your city, with a telescope',
    group: 'Night sky',
    id: 'night',
    run: () => showSky(),
  },
  ...MOMENTS.map((m, i) => ({
    name: m.name,
    sub: m.note,
    group: 'Night sky',
    id: `moment:${m.at.slice(0, 10)}`,
    run: () => showSky(i),
  })),
  {
    name: 'Everything we sent out',
    sub: 'Fourteen spacecraft on their real paths, on one clock',
    group: 'Famous flights',
    id: 'flight:fleet',
    run: () => showFlight('fleet'),
  },
  ...FLIGHTS.map((f) => ({
    name: f.name,
    sub: f.line,
    group: 'Famous flights',
    id: `flight:${f.id}`,
    run: () => showFlight(f.id),
  })),
  {
    name: 'Fly between real stars',
    sub: 'A galaxy map of 720,000 stars that the Gaia spacecraft measured. Fly to any of them, and on to its planets',
    group: 'Do',
    id: 'gaia',
    run: () => showPlay('gaia'),
  },
  {
    name: 'To the Moon and back',
    sub: 'The whole journey in one go: launch, fly, land by hand, find the Genesis Rock, come home through the fire',
    group: 'Do',
    id: 'moonway',
    run: () => moonway.start(),
  },
  {
    name: 'Launch the rocket',
    sub: 'From the pilot’s seat, into space',
    group: 'Do',
    id: 'rocket',
    run: toPad,
  },
  { name: 'Spacewalk', sub: 'Float beside the space station', group: 'Do', id: 'eva', run: showEva },
  {
    name: 'Inside the space station',
    sub: 'Float through its rooms to the great window',
    group: 'Do',
    id: 'inside',
    run: showInside,
  },
  ...Object.keys(CLOSE).map((id) => ({
    name: `Fly low over ${id === 'moon' ? 'the Moon' : id[0].toUpperCase() + id.slice(1)}`,
    sub: 'Close to the surface, at true size',
    group: 'Do',
    id: `low:${id}`,
    run: () => flyLow(id),
  })),
  {
    name: 'Dive to Earth',
    sub: 'Jump from 39 km up, break the sound barrier and land on a target',
    group: 'Dives',
    id: 'dive:earth',
    run: () => startDive(23.7626, 90.3786),
  },
  {
    name: 'Dive over New York',
    sub: 'Between the towers of Manhattan',
    group: 'Dives',
    id: 'dive-ny',
    run: () => startDive(40.758, -73.9855),
  },
  {
    name: 'Dive to the Great Pyramids',
    sub: 'Land beside the largest of them',
    group: 'Dives',
    id: 'dive-giza',
    run: () => startDive(29.9785, 31.1365),
  },
  {
    name: 'Dive to Mount Everest',
    sub: 'Thin air and a hard target',
    group: 'Dives',
    id: 'dive-everest',
    run: () => startDive(27.9881, 86.925),
  },
  {
    name: 'Dive to the Moon',
    sub: 'No air at all: brake with your engine',
    group: 'Dives',
    id: 'dive:moon',
    run: () => startDive(0.6741, 23.473, 'moon'),
  },
  {
    name: 'Dive to Mars',
    sub: 'Down to Jezero Crater, where Perseverance landed',
    group: 'Dives',
    id: 'dive:mars',
    run: () => startDive(18.44, 77.5, 'mars'),
  },
  {
    name: 'Dive to Mercury',
    sub: 'Into the great Caloris basin',
    group: 'Dives',
    id: 'dive:mercury',
    run: () => startDive(30.5, 162, 'mercury'),
  },
  {
    name: 'Dive to Vesta',
    sub: 'So little gravity that you almost float',
    group: 'Dives',
    id: 'dive:vesta',
    run: () => startDive(-75, -60, 'vesta'),
  },
  {
    name: 'Build your own rocket',
    sub: 'Choose real engines, then see how far real physics lets you go',
    group: 'Do',
    id: 'build',
    run: () => showPlay('build'),
  },
  ...ECLIPSES.map((e) => ({
    name: `Total eclipse, ${e.name} ${e.year}`,
    sub: `${e.past ? 'It happened on' : 'It will come on'} ${new Date(e.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}. Stand in the shadow of the Moon`,
    group: 'Night sky',
    id: `eclipse:${e.world}`,
    run: () => eclipseOn(e.world),
  })),
  {
    name: 'Drive the Moon car of Apollo 15',
    sub: 'Real land, real distances, seven real stops',
    group: 'Do',
    id: 'drive:moon',
    run: () => driveOn('apollo15'),
  },
  {
    name: 'Drive a rover on Mars',
    sub: 'Around Victoria Crater, where Opportunity drove',
    group: 'Do',
    id: 'drive:mars',
    run: () => driveOn('opportunity'),
  },
  {
    name: 'Time machine',
    sub: 'One slider from the Big Bang to the end. Stand among dinosaurs, or under a red giant',
    group: 'Stories',
    id: 'time',
    run: () => showPlay('time'),
  },
  {
    name: 'Dock with the space station',
    sub: 'Fly the capsule by hand, slowly',
    group: 'Do',
    id: 'dock',
    run: () => showPlay('dock'),
  },
  ...(Object.keys(SEAS) as Sea[]).map((k) => ({
    name: k === 'titanic' || k === 'hole' || k === 'whales' ? SEAS[k].name : `Dive: ${SEAS[k].name}`,
    sub: `${SEAS[k].where}. ${SEAS[k].line}`,
    group: 'Seas',
    id: `sea:${k}`,
    run: () => showSea(k),
  })),
  ...(Object.keys(CAVES) as CaveId[]).map((k) => ({
    name:
      k === 'icecave' || k === 'glow' || k === 'cenote'
        ? `${CAVES[k].name}, ${CAVES[k].where.split(', ')[0]}`
        : CAVES[k].name,
    sub: `${CAVES[k].where}. ${CAVES[k].line}`,
    group: 'Caves',
    id: `cave:${k}`,
    run: () => showCave(k),
  })),
  ...(Object.keys(STORMS) as StormId[]).map((k) => ({
    name: STORMS[k].name,
    sub: `${STORMS[k].where}. ${STORMS[k].line}`,
    group: 'Storms',
    id: `storm:${k}`,
    run: () => showStorm(k),
  })),
  {
    name: 'Into your own hand',
    sub: 'Shrink from your fingertip to blood, cells, DNA, atoms and quarks',
    group: 'Shrink and grow',
    id: 'shrink',
    run: () => showPlay('shrink'),
  },
  {
    name: 'Fly a plane through the clouds',
    sub: 'Islands, mountains, rivers and desert, while the day goes by and the weather turns',
    group: 'Do',
    id: 'fly',
    run: () => showPlay('fly'),
  },
  {
    name: 'Fall into Jupiter',
    sub: 'Past the lightning, into the dark, until your ship gives in',
    group: 'Do',
    id: 'plunge',
    run: () => showPlay('plunge'),
  },
  {
    name: 'Under the ice of Europa',
    sub: 'A small submarine in a black sea',
    group: 'Do',
    id: 'europasea',
    run: () => showPlay('sea'),
  },
  {
    name: 'Stand under a supernova',
    sub: 'A star swells, explodes and lights up the night',
    group: 'Do',
    id: 'nova',
    run: () => showPlay('nova'),
  },
  {
    name: 'Telescope',
    sub: 'Your place, this moment, and eight real telescopes',
    group: 'Night sky',
    id: 'telescope',
    run: () => showTelescope(),
  },
  ...(['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'] as const).map((id) => ({
    name: `${solar.byId.get(id)!.name} through a telescope`,
    sub: 'From your own place on Earth, on the next night it is up',
    group: 'Night sky',
    id: `scope:${id}`,
    run: () => showTelescope(40, id),
  })),
  {
    name: 'Star map',
    sub: 'More than 3,700 stars with planets, at their true places',
    group: 'Other stars',
    id: 'atlas',
    run: () => showAtlas(),
  },
  {
    name: 'Hear the orbits of TRAPPIST-1',
    sub: 'Seven planets play music',
    group: 'Other stars',
    id: 'heard',
    run: () => {
      showSystem('trappist');
      setTimeout(() => {
        if (stage === 'system' && !song.on) sing();
      }, 2600);
    },
  },
  ...SYSTEMS.map((s) => ({
    name: s.name,
    sub: `${s.kind}, ${lyText(s.ly)} away`,
    group: 'Other stars',
    id: `star:${s.id}`,
    run: () => showSystem(s.id),
  })),
  ...ALIENS.map((w) => ({
    name: w.site,
    sub: 'Walk on imagined ground',
    group: 'Other stars',
    id: `walk:${w.id}`,
    run: () => walkAlien(w.id),
  })),
  ...SYSTEMS.map((s) => ({
    name: `Fly the rocket to ${s.name}`,
    sub: `${lyText(s.ly)} at the true speed of light`,
    group: 'Do',
    id: `rocket:${s.id}`,
    run: () => flyStar(s.id),
    hide: s.id !== 'proxima' && s.id !== 'trappist',
  })),
  {
    name: 'Surprise me',
    sub: 'Somewhere you have not been yet',
    group: 'Do',
    run: () => {
      const goal = HITS.filter((h) => h.id),
        left = goal.filter((h) => !seen.has(h.id!)),
        a = left.length ? left : goal;
      a[Math.floor(Math.random() * a.length)].run();
    },
  },
  {
    name: 'Fly between the planets',
    sub: 'Take the rocket from where you are',
    group: 'Do',
    run: () => toBodyClean(solar.byId.get('earth')!, boardHere),
  },
  ...HOLES.map((d) => ({
    name: d.name,
    sub: d.kind,
    group: 'Black holes',
    id: `hole:${d.id}`,
    run: () => showHole(d.id),
  })),
  ...PINS.filter((p) => p.world).map((p) => ({
    name: p.name,
    sub: `Walk on ${p.body === 'moon' ? 'the Moon' : solar.byId.get(p.body)!.name}`,
    group: 'Walk here',
    id: `walk:${p.world}`,
    run: () => toBodyClean(solar.byId.get(p.body)!, () => pick(p)),
  })),
  ...SHAPES.map((s) => ({
    name: s.name,
    sub: s.sub,
    group: 'The system itself',
    id: `shape:${s.id}`,
    run: () =>
      toBodyClean(solar.byId.get('sun')!, () => {
        if (solar.shapes.on !== s.id) showShape(s.id);
      }),
  })),
  ...Object.keys(SHIELDS).map((id) => ({
    name: `Magnetic shield of ${solar.byId.get(id)!.name}`,
    sub: 'Field lines and the solar wind',
    group: 'The system itself',
    id: `shield:${id}`,
    run: () =>
      toBodyClean(solar.byId.get(id)!, () => {
        if (solar.shapes.shield !== id) showShield(id);
      }),
  })),
  {
    name: 'Milky Way',
    sub: 'Our own galaxy, from outside',
    group: 'Galaxies',
    id: 'galaxy:milkyway',
    run: () => toMilky(),
  },
  ...DEEP.map((d) => ({
    name: d.name,
    sub: d.kind,
    group: groupOf(d),
    id: `deep:${d.id}`,
    run: () => showDeep(d.id),
  })),
  ...solar.bodies
    .filter((b) => !b.sat && !b.craft)
    .map((b) => ({
      name: b.name,
      sub: b.moon ? `Moon of ${b.parent!.name}` : b.facts.kind,
      group:
        b.id === 'sun' || (b.planet && b.id !== 'pluto')
          ? 'Sun and planets'
          : b.moon
            ? 'Moons'
            : b.facts.kind.startsWith('Dwarf')
              ? 'Dwarf planets'
              : b.facts.kind === 'Spacecraft'
                ? 'Spacecraft'
                : 'Asteroids and comets',
      id: b.moon?.small ? undefined : `body:${b.id}`,
      run: () => toBodyClean(b),
      hide: !!b.moon?.small,
    })),
  ...solar.bodies
    .filter((b) => b.craft)
    .map((b) => ({ name: b.name, sub: b.facts.kind, group: 'Spacecraft', run: () => toBodyClean(b) })),
  ...solar.bodies
    .filter((b) => b.sat)
    .map((b) => ({
      name: b.name,
      sub: b.facts.kind,
      group: 'Satellites of Earth',
      run: () => toBodyClean(b),
    })),
  ...PINS.filter((p) => !p.world).map((p) => ({
    name: p.name,
    sub: `On ${p.body === 'moon' ? 'the Moon' : solar.byId.get(p.body)!.name}`,
    group: 'Landmarks',
    run: () => toBodyClean(solar.byId.get(p.body)!, () => pick(p)),
    hide: true,
  })),
];
const searchBox = $<HTMLDialogElement>('#search'),
  query = $<HTMLInputElement>('#query');
const plain = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[^\p{L}\p{N} ]/gu, '')
    .toLowerCase();
/** Every category of the Explore page, with its parts. What is found under each part is decided here, so that nothing is left out. */
type Part = [string, (h: Hit) => boolean];
const grp =
    (...g: string[]) =>
    (h: Hit) =>
      g.includes(h.group),
  ids = (r: RegExp) => (h: Hit) => !!h.id && r.test(h.id),
  walkOn = (f: (b: string) => boolean) => (h: Hit) =>
    h.group === 'Walk here' && f(PINS.find((p) => `walk:${p.world}` === h.id)?.body ?? '');
/** The kinds, in five groups. */
const SECTIONS: [string, [string, string, string, Part[]][]][] = [
  [
    'Space',
    [
      [
        'Planets and moons',
        'orbit',
        'body:saturn',
        [
          ['Sun and planets', grp('Sun and planets')],
          ['Moons', grp('Moons')],
          ['Dwarf planets', grp('Dwarf planets')],
          ['Asteroids and comets', grp('Asteroids and comets')],
          ['Spacecraft', grp('Spacecraft')],
          ['Satellites of Earth', grp('Satellites of Earth')],
          ['Zones and magnetic shields', grp('The system itself')],
        ],
      ],
      [
        'How everything moves',
        'motion',
        'move:system',
        [['The solar system, the Sun and every planet', grp('Motion')]],
      ],
      [
        'Star systems',
        'star',
        'star:trappist',
        [
          ['Maps', ids(/^(atlas|gaia|heard)$/)],
          ['Star systems', ids(/^star:/)],
          ['Fly the rocket there', ids(/^rocket:/)],
        ],
      ],
      [
        'Nebulae and stars',
        'live',
        'deep:orion',
        [
          [
            'Nebulae and star clusters',
            (h) => h.group === 'Stars and nebulae' && CLOUDY.test(`${h.sub} ${h.name}`),
          ],
          ['Stars', (h) => h.group === 'Stars and nebulae' && !CLOUDY.test(`${h.sub} ${h.name}`)],
          ['Strange things that happen', grp('Phenomena')],
        ],
      ],
      ['Galaxies', 'galaxy', 'deep:andromeda', [['Galaxies', grp('Galaxies')]]],
      ['Black holes', 'core', 'hole:sgra', [['Black holes', grp('Black holes')]]],
      [
        'Night sky',
        'search',
        'night',
        [
          ['Look up', ids(/^(night|telescope|extra:moonmonth|extra:coming)$/)],
          ['Total eclipses, from the ground', ids(/^eclipse:/)],
          ['Planets through a telescope', ids(/^scope:(mer|ven|mar|jup|sat|ura|nep)/)],
          ['Great sights', ids(/^moment:/)],
        ],
      ],
    ],
  ],
  [
    'Earth',
    [
      [
        'Walk on Earth',
        'walk',
        'walk:giza',
        [
          ['Famous places', walkOn((b) => b === 'earth')],
          [
            'Made from scans, now and long ago',
            (h) => h.group === 'Real places' && !/^real:(mars|moon|titan)$/.test(h.id ?? ''),
          ],
        ],
      ],
      [
        'Seas and caves',
        'low',
        'sea:reef',
        [
          ['Under the sea', ids(/^sea:/)],
          ['In the dark of the Earth', ids(/^cave:/)],
        ],
      ],
      [
        'Storms and flying',
        'cloud',
        'storm:tornado',
        [
          ['Fly a plane', ids(/^fly$/)],
          ['Stand inside a storm', ids(/^storm:/)],
        ],
      ],
      [
        '3D maps',
        'scale',
        'map:earth',
        [
          ['Maps you can zoom into', grp('3D maps')],
          ['Jump from the edge of space', grp('Dives')],
        ],
      ],
    ],
  ],
  [
    'Other worlds',
    [
      [
        'Walk on other worlds',
        'walk',
        'walk:jezero',
        [
          [
            'On the Moon',
            (h) => walkOn((b) => b === 'moon')(h) || h.id === 'real:moon' || h.id === 'drive:moon',
          ],
          ['On Mars', (h) => walkOn((b) => b === 'mars')(h) || h.id === 'real:mars' || h.id === 'drive:mars'],
          [
            'On planets and moons farther away',
            (h) => walkOn((b) => !['earth', 'moon', 'mars'].includes(b))(h) || h.id === 'real:titan',
          ],
          ['Around other stars', (h) => h.group === 'Other stars' && /^walk:/.test(h.id ?? '')],
        ],
      ],
      [
        'Fly low and dive in',
        'low',
        'low:moon',
        [
          ['Close to the surface, at true size', ids(/^low:/)],
          ['Dive in', ids(/^(plunge|europasea)$/)],
        ],
      ],
      ['Inside worlds', 'cut', 'inside:earth', [['Cut open, down to the centre', ids(/^inside:/)]]],
    ],
  ],
  [
    'Rocket',
    [
      [
        'Fly and dock',
        'rocket',
        'rocket',
        [
          ['Great journeys', ids(/^(moonway|gaia)$/)],
          ['Fly', (h) => ids(/^rocket(:.*)?$/)(h) || h.name === 'Fly between the planets'],
          ['Space station', ids(/^(eva|inside|dock)$/)],
          ['Build and look inside', ids(/^(build|engine)$/)],
        ],
      ],
      [
        'Missions',
        'flag',
        'land:rover',
        [
          ['Famous landings', grp('Missions')],
          ['Famous flights', grp('Famous flights')],
          ['Your own', ids(/^extra:plan$/)],
        ],
      ],
      ['Game', 'game', 'game:orion', [['Escape the asteroids', grp('Escape the asteroids')]]],
    ],
  ],
  [
    'Learn',
    [
      [
        'Stories and time',
        'book',
        'story:bigbang',
        [
          ['Watch from the beginning', ids(/^(opening|journey|time)$/)],
          ['How Cosmeander works', ids(/^tutorial$/)],
          ['Stories', ids(/^story:/)],
        ],
      ],
      [
        'Experiments',
        'tools',
        'extra:gravity',
        [
          ['Other worlds', ids(/^(sizes|extra:(suit|sunset|weather|radio|you|drop|crater))$/)],
          ['Gravity and black holes', ids(/^extra:(gravity|cannon|light|chaos)$/)],
          [
            'Light, stars and matter',
            ids(/^(shrink|lab|nova|extra:(slit|spectrum|elements|transit|galaxies|listen))$/),
          ],
        ],
      ],
    ],
  ],
];
const CLOUDY = /nebul|cluster|remnant|cloud|pillar|nursery|star-forming|disc|disk/i;
const CATS = SECTIONS.flatMap(([, l]) => l);
const partOf = (p: Part) => HITS.filter((h) => !h.hide && p[1](h));
let cat = 'Start';
for (const [title, list] of [
  [
    '',
    [
      ['Start', 'compass'],
      ['Goals', 'flag'],
    ],
  ],
  ...SECTIONS,
] as [string, [string, string][]][]) {
  if (title) $('#cats').append(el('p', title));
  for (const [n, i] of list) {
    const b = el('button', n, {
      onclick: () => {
        cat = n;
        query.value = '';
        results();
      },
    });
    b.dataset.i = i;
    $('#cats').append(b);
  }
}
/** Small pictures, eight to a row, on a few sheets. */
const PICS = new Map(
  Object.entries(THUMBS).flatMap(([sheet, s]) =>
    s.ids.map((id, i) => [id, { sheet, x: i % 8, y: Math.floor(i / 8), rows: s.rows }] as const),
  ),
);
/** What a press on something in the menu does: close the menu first, then go. */
let menuWait = 0;
const open = (f: () => void) => () => {
  searchBox.close();
  sound.start();
  intro(false);
  auto = false;
  stopTour();
  if (body.dataset.live) live.close();
  clearTimeout(menuWait);
  const t0 = performance.now(); // a journey that is still under way is finished first
  const go = () => {
    if ((next || deepBusy || solar.diving) && performance.now() - t0 < 25000)
      menuWait = window.setTimeout(go, 100);
    else f();
  };
  go();
};
const picOf = (h: Hit) => {
  const k = h.id?.replace(':', '-') ?? '';
  return (
    PICS.get(k) ??
    (k.startsWith('move-')
      ? PICS.get(k === 'move-system' ? 'flight-fleet' : k.replace('move-', 'body-'))
      : undefined)
  );
};
function tile(h: Hit) {
  const n = el('button', '', {
      className: 'pic',
      onclick: () => {
        lately(h.id);
        open(h.run)();
      },
    }),
    p = el('span'),
    t = picOf(h);
  if (t) {
    p.style.backgroundImage = `url(./thumbs/${t.sheet}.webp)`;
    p.style.backgroundSize = `800% ${t.rows * 100}%`;
    p.style.backgroundPosition = `${(t.x / 7) * 100}% ${(t.y / Math.max(1, t.rows - 1)) * 100}%`;
  }
  n.append(p, el('b', h.name), el('small', h.sub));
  if (h.id && seen.has(h.id)) n.classList.add('seen');
  return n;
}
/** The last places that were opened here, for a quick way back. */
function lately(id?: string) {
  if (!id || !byId(id)) return;
  const l = (store.get('lately') ?? '').split(' ').filter((q) => q && q !== id);
  store.set('lately', [id, ...l].slice(0, 8).join(' '));
}
function line(h: Hit) {
  const n = el('button', h.name, {
    onclick: () => {
      lately(h.id);
      open(h.run)();
    },
  });
  n.append(el('small', h.sub));
  if (h.id && seen.has(h.id)) n.classList.add('seen');
  return n;
}
const byId = (id: string) => HITS.find((h) => h.id === id);
function shelf(list: Hit[]) {
  const pics = list.filter((h) => picOf(h)),
    rest = list.filter((h) => !pics.includes(h)),
    out: HTMLElement[] = [];
  if (pics.length) {
    const g = el('div', '', { className: 'grid' });
    g.append(...pics.map(tile));
    out.push(g);
  }
  if (rest.length) {
    const g = el('div', '', { className: 'list' });
    if (pics.length) g.style.marginTop = '12px';
    g.append(...rest.map(line));
    out.push(g);
  }
  return out;
}
function results() {
  const q = plain(query.value.trim()),
    out: HTMLElement[] = [];
  for (const n of $('#cats').children) n.setAttribute('aria-current', String(!q && n.textContent === cat));
  if (q) {
    const hits = HITS.map((h) => {
      const n = plain(h.name),
        i = n.indexOf(q);
      return {
        h,
        s:
          i === 0 ? 0 : i > 0 ? (n[i - 1] === ' ' ? 1 : 2) : plain(`${h.sub} ${h.group}`).includes(q) ? 3 : 9,
      };
    })
      .filter((x) => x.s < 9)
      .sort((a, b) => a.s - b.s);
    const near = hits.filter((x) => x.s < 3),
      more = hits.filter((x) => x.s === 3).slice(0, 40);
    if (near.length) {
      out.push(...shelf(near.map((x) => x.h)));
      const f = out[0].querySelector('button');
      f?.classList.add('first');
      if (more.length) out.push(el('h3', 'Related'));
    }
    out.push(...shelf(more.map((x) => x.h)));
    if (q.length > 1) {
      const L = loaded();
      if (!L)
        void catalogue().then(
          () => {
            if (searchBox.open && plain(query.value.trim()) === q) results();
          },
          () => {},
        );
      else {
        const names = L.filter((r) => !known(r) && plain(r[0]).includes(q))
          .sort((a, b) => plain(a[0]).indexOf(q) - plain(b[0]).indexOf(q) || a[3] - b[3])
          .slice(0, 12);
        if (names.length)
          out.push(
            el('h3', 'From the list of all stars with planets'),
            ...shelf(
              names.map((r) => ({
                name: r[0],
                sub: `${r[7].length} ${r[7].length === 1 ? 'planet' : 'planets'}, ${lyText(r[3])} away`,
                group: 'Other stars',
                run: () => showSystem(systemOf(r)),
              })),
            ),
          );
      }
    }
  } else if (cat === 'Start') {
    const goal = HITS.filter((h) => h.id),
      left = goal.filter((h) => !seen.has(h.id!));
    const { d, today } = dayInSpace(),
      hit = byId(d[3]),
      when = new Date(`2000-${d[0]}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }),
      dayBox = el('button', '', { id: 'today', onclick: hit ? open(hit.run) : null }),
      luck = el('button', 'Surprise me', {
        id: 'luck',
        onclick: open(() => {
          const L = (left.length > 5 ? left : goal).filter((h) => !h.hide);
          L[Math.floor(Math.random() * L.length)].run();
        }),
      });
    dayBox.append(
      el('small', today ? `On this day, ${when} ${d[1]}` : `Not long ago, ${when} ${d[1]}`),
      el('b', `${d[2]}.`),
    );
    luck.dataset.i = 'compass';
    const row = el('div', '', { id: 'topRow' });
    row.append(dayBox, luck);
    out.push(row);
    {
      const was = (store.get('lately') ?? '')
          .split(' ')
          .map(byId)
          .filter((h): h is Hit => !!h)
          .slice(0, 4),
        first = ['walk:fuji', 'rocket', 'sea:reef', 'hole:sgra', 'storm:tornado', 'walk:jezero']
          .map(byId)
          .filter((h): h is Hit => !!h && !was.includes(h))
          .slice(0, 4);
      const help = el('button', '', { id: 'tourCard', onclick: open(() => startTutor()) });
      help.dataset.i = 'help';
      help.append(el('b', 'Tutorial'), el('small', 'New here? See how it works in one minute.'));
      const g2 = (l: Hit[]) => {
        const g = el('div', '', { className: 'grid four' });
        g.append(...l.map(tile));
        return g;
      };
      out.push(help);
      if (was.length) out.push(el('h3', 'Where you were'), g2(was));
      out.push(el('h3', was.length ? 'Try next' : 'Good first trips'), g2(first));
    }
    for (const [title, group] of SECTIONS) {
      const g = el('div', '', { className: 'grid allCats' });
      for (const [name, , face, parts] of group) {
        const n = parts.reduce((k, p) => k + partOf(p).length, 0),
          h = byId(face),
          t = tile({
            name,
            sub: `${n} ${n === 1 ? 'thing' : 'things'}`,
            group: '',
            id: h?.id ?? face,
            run: () => {},
          });
        t.classList.remove('seen');
        t.onclick = () => {
          cat = name;
          results();
        };
        g.append(t);
      }
      out.push(el('h3', title), g);
    }
  } else if (cat === 'Goals') {
    const goal = HITS.filter((h) => h.id),
      done = goal.filter((h) => seen.has(h.id!)).length,
      list = el('div', '', { id: 'missions' });
    for (const m of MISSIONS) {
      const k = Math.min(m.now(), m.of),
        n = el('button', m.name, { onclick: open(m.go) });
      n.append(el('small', m.how));
      if (m.of > 1) {
        const bar = el('i');
        bar.style.setProperty('--p', `${(k / m.of) * 100}%`);
        n.append(bar, el('em', `${k} of ${m.of}`));
      }
      if (k >= m.of) n.classList.add('seen');
      list.append(n);
    }
    out.push(
      el('h3', `${MISSIONS.filter((m) => m.now() >= m.of).length} of ${MISSIONS.length} complete`),
      list,
      el('p', `You have seen ${done} of ${goal.length} things.`, { id: 'seen' }),
    );
  } else
    for (const p of CATS.find((c) => c[0] === cat)![3]) {
      const list = partOf(p);
      if (list.length) out.push(el('h3', p[0]), ...shelf(list));
    }
  $('#results').replaceChildren(
    ...(out.length
      ? out
      : [el('p', 'Nothing by that name here. Try a planet, a moon, or a word such as “comet”.')]),
  );
  $('#results').scrollTop = 0;
}
const live = new LivePanel({
  solar,
  say,
  seen: mark,
  stage: () => stage,
  wide: () => (lite.on ? 2048 : 4096),
  realTime: () => {
    solar.now();
    setRate(1);
  },
  toBody: (id) => toBodyClean(solar.byId.get(id)!),
  toEarth: (then) => {
    if (stage === 'solar' && !next && solar.focus.id === 'earth' && !solar.pilot) then?.();
    else
      toBodyClean(solar.byId.get('earth')!, () => {
        if (then) setTimeout(then, 1200);
      });
  },
});
// --- tutorial, help and the way back ----------------------------------------
/** One minute that shows how everything works. It comes by itself only once on a computer. */
const drags = { turn: 0, zoom: 0 };
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons) drags.turn += Math.abs(e.movementX) + Math.abs(e.movementY);
});
canvas.addEventListener(
  'wheel',
  (e) => {
    drags.zoom += Math.abs(e.deltaY);
  },
  { passive: true },
);
let picked = '';
const homeFor = () => {
    closePops();
    drags.turn = drags.zoom = 0;
  },
  tryRun = (id: string) => open(() => byId(id)!.run());
const tutor = new Tutor(
  [
    {
      title: 'Welcome to Cosmeander',
      text: 'This short tour shows you how to look around, travel and find things. It takes about one minute, and you can skip it at any time.',
      before: homeFor,
    },
    {
      title: 'Look around',
      text: 'Hold the mouse button and drag to turn the view. Scroll to come closer or move away. On a phone, use one finger, then two.',
      keys: [
        ['Drag', 'Turn'],
        ['Scroll', 'Closer or farther'],
      ],
      before: homeFor,
      done: () => drags.turn > 160 && drags.zoom > 100,
    },
    {
      at: '#bodies',
      title: 'Go to a planet',
      text: 'Press any planet here, or its name in the picture. The last two buttons fly the rocket and start a tour of all planets.',
      before: () => {
        picked = solar.focus.id;
      },
      done: () => solar.focus.id !== picked,
    },
    {
      at: '#panel',
      title: 'Get to know it',
      text:
        (small.matches ? 'Tap this bar to open it, and again to make it small. ' : '') +
        'This card tells you about the world. “Places” shows where you can land and walk. “Things to do” cuts it open, flies you low and more. The big button takes you down.',
    },
    {
      at: '#find',
      title: 'Explore',
      text: 'Everything is in here: hundreds of planets, places, stories and experiments, sorted into groups. Type a word to search, for example Titan or Everest.',
    },
    {
      at: '#sideBtn',
      title: 'Quick menu',
      text: 'The shortest way to the best things: walk, dive, fly, drive, and go back out to the Milky Way.',
    },
    ...(small.matches
      ? [
          {
            at: '#hideBtn',
            title: 'Only the picture',
            text: 'The eye hides every button. Tap the picture to bring them back.',
          },
        ]
      : [
          {
            at: '#trail',
            title: 'Where you are',
            text: 'This line shows where you are in the universe. Press any part of it to go back there.',
          },
        ]),
    {
      title: 'On the ground',
      text: 'After you land, you walk. Look for the round compass at the top, and for the bar below with places, weather and your car.',
      keys: [
        ['W A S D', 'Walk'],
        ['Drag', 'Look'],
        ['Shift', 'Run'],
        ['Space', 'Jump'],
        ['E', 'Board your rocket'],
      ],
    },
    {
      at: '#moreBtn',
      title: 'Make it yours',
      text: 'Graphics, light, rain, waves and sound are in here. If the picture is slow, open Graphics and choose “Automatic”.',
    },
    {
      at: small.matches ? '#moreBtn' : '#helpBtn',
      title: 'Lost?',
      text: small.matches
        ? 'In this menu, “Help for this place” shows what your fingers can do where you are, and can start this tutorial again.'
        : 'The question mark always shows the keys for the place where you are, and can start this tutorial again.',
    },
  ],
  [
    { text: 'Walk on the Moon', icon: 'walk', run: () => tryRun('real:moon')() },
    {
      text: 'Fly the rocket',
      icon: 'rocket',
      run: open(() => {
        if (stage === 'solar' && !next) boardHere();
        else toBodyClean(solar.byId.get('earth')!, boardHere);
      }),
    },
    { text: 'Cherry trees at Mount Fuji', icon: 'pin', run: () => tryRun('walk:fuji')() },
    { text: 'Look around on my own', icon: 'compass', run: () => canvas.focus() },
  ],
);
tutor.onEnd = () => {
  store.set('tutored', '1');
  mark('tutorial');
};
/** From anywhere: goes home to Earth first, so that the tour finds its buttons. */
function startTutor() {
  const go = () => {
    let n = 0;
    const t = setInterval(() => {
      if ((stage === 'solar' && !next && !solar.pilot && !panel.hidden) || ++n > 80) {
        clearInterval(t);
        caption('');
        tutor.start();
      }
    }, 150);
  };
  if (stage === 'solar' && !next && !solar.pilot && solar.focus.id !== 'sun') go();
  else {
    toBodyClean(solar.byId.get('earth')!);
    go();
  }
}
/** After the opening, or after it was skipped: once on this computer, and never again by itself. */
function firstTime() {
  if (store.get('tutored') || tutor.on || location.hash === '#manual') return;
  store.set('tutored', '1');
  setTimeout(() => {
    if (stage === 'solar' || next === 'solar') startTutor();
  }, 2600);
}
{
  const kb = (rows: [string, string][]) => {
    const d = el('dl', '', { className: 'kk' });
    for (const [k, t] of rows) {
      const a = el('dt');
      for (const q of k.includes(' ') && k !== 'Right drag' && !k.startsWith('Stick') ? k.split(' ') : [k])
        a.append(el('kbd', q));
      d.append(a, el('dd', t));
    }
    return d;
  };
  for (const q of ['#helpBtn', '#helpMore'])
    $(q).addEventListener(
      'click',
      () => {
        const id =
            stage === 'solar' && solar.pilot
              ? 'pilot'
              : stage === 'surface' && ground.driving
                ? 'drive'
                : stage,
          k = KEYS[id] ?? KEYS.any;
        $('#helpBody').replaceChildren(
          el('h2', k.name),
          kb(byFinger(k.keys)),
          ...(coarse ? [] : [el('p', 'Everywhere', { className: 'cap' }), kb(ALWAYS)]),
        );
      },
      true,
    );
  $('#helpTour').onclick = open(() => startTutor());
}
/** Universe, Milky Way, solar system, world, place: each part takes you back there. */
let trailWas = '';
function trail() {
  const box = $('#trail'),
    U: [string, () => void] = [
      'Universe',
      () => {
        if (stage === 'cosmos') {
          view(null);
          cosmos.to(0.02);
        } else {
          tidy();
          cosmos.t = 0.1;
          cosmos.core = 0;
          cosmos.to(0.02);
          goto('cosmos', 2, 0.1);
        }
      },
    ],
    M: [string, () => void] = [
      'Milky Way',
      () => {
        cosmos.orbitGoal = 0;
        toMilky();
      },
    ],
    S: [string, () => void] = ['Solar system', () => toBodyClean(solar.byId.get('sun')!)],
    world = (id: string): [string, () => void] => {
      const b = solar.byId.get(id);
      return [b ? (id === 'moon' ? 'The Moon' : b.name) : id, () => b && toBodyClean(b)];
    },
    E = world('earth');
  let L: [string, (() => void)?][] = [];
  const s = next ?? stage,
    here = (t: string): [string] => [t];
  if (s === 'cosmos')
    L = cosmos.t < 0.35 ? [here('Universe')] : [U, here(body.dataset.view ? 'Our orbit' : 'Milky Way')];
  else if (s === 'hole') L = [U, M, here(hole.def?.name ?? 'Black hole')];
  else if (s === 'deep') L = [U, here(deep.def.name)];
  else if (s === 'solar')
    L =
      solar.focus.id === 'sun'
        ? [U, M, here('Solar system')]
        : solar.focus.parent && solar.focus.parent.id !== 'sun'
          ? [
              M,
              S,
              world(solar.focus.parent.id),
              here(solar.focus.id === 'moon' ? 'The Moon' : solar.focus.name),
            ]
          : [U, M, S, here(solar.focus.name)];
  else if (s === 'surface' && ground.world)
    L = ground.world.system
      ? [
          M,
          [system.def?.name ?? 'Star system', () => showSystem(ground.world.system!)],
          here(ground.world.site),
        ]
      : [M, S, world(ground.world.body), here(ground.world.site)];
  else if (s === 'system') L = [U, M, here(system.def?.name ?? 'Star system')];
  else if (s === 'atlas') L = [M, here('Star map')];
  else if (['fly', 'ocean', 'cave', 'storm', 'map3d', 'watch', 'skyview', 'real'].includes(s))
    L = [
      M,
      S,
      E,
      here(
        (
          {
            fly: 'Plane',
            ocean: 'Sea',
            cave: 'Cave',
            storm: 'Storm',
            map3d: '3D map',
            watch: 'Live Earth',
            skyview: 'Night sky',
            real: 'On the ground',
          } as Record<string, string>
        )[s],
      ),
    ];
  else L = [M, S];
  const key = L.map((q) => q[0]).join('>');
  if (key === trailWas) return;
  trailWas = key;
  box.replaceChildren(
    ...L.flatMap(([t, f], i) => {
      const n = f ? el('button', t, { onclick: open(f) }) : el('b', t);
      return i ? [el('i', '', { ariaHidden: 'true' }), n] : [n];
    }),
  );
}
/** Where you are now, and how to come back to exactly this. */
function spotNow(): Spot | null {
  if (moving) {
    const m = moving;
    if (next || stage !== 'solar') return null;
    return { key: `move:${m.id}`, name: 'the motion', go: () => showMove(m.id, m.step) };
  }
  if (next || arrive.on || body.dataset.film || body.dataset.intro || solar.diving || body.dataset.landing)
    return null;
  const s = stage,
    one = (key: string, name: string, go: () => void): Spot => ({ key, name, go });
  if (s === 'solar') {
    const p = solar.pilot,
      f = solar.focus;
    if (p) {
      const b = p.near,
        off = p.pos.clone().sub(b.pos),
        q = p.q.clone(),
        seat = p.cockpit,
        goal = p.auto;
      return one('rocket', 'your rocket', () => toRocket(b, off, q, seat, goal));
    }
    return one(`solar:${f.id}`, f.id === 'sun' ? 'the solar system' : the(f), () => toBodyClean(f));
  }
  if (s === 'gaia') {
    const pos = starway.pos.clone(),
      q = starway.q.clone(),
      at = starway.at;
    return one('gaia', 'the stars', () => {
      starway.back = { pos, q, at };
      showPlay('gaia');
    });
  }
  if (s === 'deep') {
    const d = deep.def;
    return one(`deep:${d.id}`, d.name, () => showDeep(d.id));
  }
  if (s === 'hole') {
    const d = hole.def;
    return one(`hole:${d.id}`, d.name, () => showHole(d.id));
  }
  if (s === 'system') {
    const d = system.def,
      f = system.focus?.id;
    return one(`system:${d.id}`, d.name, () => showSystem(d.id, f));
  }
  if (s === 'atlas') return one('atlas', 'the star map', () => showAtlas());
  if (s === 'cosmos') {
    if (cosmos.coreGoal || cosmos.t > 0.8) return null;
    const t = cosmos.t;
    return body.dataset.view
      ? one('cosmos:orbit', 'our orbit', showOrbit)
      : t < 0.35
        ? one('cosmos:all', 'the universe', () => {
            tidy();
            cosmos.t = t;
            cosmos.core = 0;
            cosmos.to(t);
            goto('cosmos', 2, 0.1);
          })
        : one('cosmos:milky', 'the Milky Way', () => toMilky());
  }
  if (s === 'ocean') {
    const k = ocean.sea;
    return one(`ocean:${k}`, 'the sea', () => showSea(k));
  }
  if (s === 'cave') {
    const k = caves.id;
    return one(`cave:${k}`, 'the cave', () => showCave(k));
  }
  if (s === 'storm') {
    const k = tempest.id;
    return one(`storm:${k}`, 'the storm', () => showStorm(k));
  }
  if (s === 'real') {
    const k = realworld.id;
    return one(`real:${k}`, 'the ground', () => showReal(k));
  }
  if (s === 'land') {
    const k = landing.id;
    return one(`land:${k}`, 'the landing', () => showLanding(k));
  }
  if (s === 'map3d') {
    const w = map3d.world,
      lat = map3d.lat * 57.29578,
      lon = map3d.lon * 57.29578;
    return one(`map3d:${w}`, 'the 3D map', () => showMap(w, { lat, lon }));
  }
  if (s === 'surface') {
    const w = ground.world;
    if (!w || ground.aloft || ground.landing) return null;
    const h = byId(`walk:${w.id}`),
      x = ground.pos.x,
      z = ground.pos.z,
      yaw = ground.yaw;
    if (!h) return w.system ? one(`surface:${w.id}`, w.site, () => walkAlien(w.id)) : null;
    return one(`surface:${w.id}`, w.site, () => {
      h.run();
      let n = 0;
      const t = setInterval(() => {
        if (++n > 400) clearInterval(t);
        else if (
          stage === 'surface' &&
          !next &&
          !arrive.on &&
          !ground.landing &&
          !ground.aloft &&
          ground.active &&
          ground.world === w
        ) {
          clearInterval(t);
          if (Math.hypot(ground.pos.x - x, ground.pos.z - z) > 12) {
            ground.travel(x, z);
            ground.yaw = ground.lookYaw = yaw;
          }
        }
      }, 300);
    });
  }
  if (s === 'inside') {
    const k = inside.id;
    return one(`inside:${k}`, 'the inside', () => showCore(k));
  }
  if (s === 'eva') return one('eva', 'the space station', () => (eva.indoor ? showInside() : showEva()));
  if (s === 'story') {
    const k = story.def.id;
    return one(`story:${k}`, 'the story', () => showStory(k));
  }
  if (s === 'skyview') return one('skyview', 'the night sky', () => showSky());
  if (playing(s) && s !== 'trip') return one(s, $('#pHead h2').textContent || 'there', () => showPlay(s));
  return null;
}
const wayBack = new WayBack(spotNow, (f) => open(f)());
wayBack.onChange = (l) => {
  const b = $('#wayBack');
  b.hidden = !l;
  if (l) {
    b.querySelector('b')!.textContent = l.name;
    b.classList.remove('new');
    void b.offsetWidth;
    b.classList.add('new');
  }
};
$('#wayBack').onclick = () => {
  wayBack.back();
};
addEventListener('keydown', (e) => {
  if (
    e.code === 'Backspace' &&
    !e.repeat &&
    !next &&
    !(e.target as HTMLElement).matches?.('input, textarea, select') &&
    !document.querySelector('dialog[open]')
  ) {
    e.preventDefault();
    wayBack.back();
  }
});
/** Short facts about space, while you look around and nothing else is being said. */
const MUSE: Record<string, string[]> = {
  any: [
    'By most estimates, there are more stars in the universe than grains of sand on all the beaches of Earth.',
    'Space is silent. Sound needs air, or something else, to travel through.',
    'Every atom of iron in your blood was made in a star.',
    'Light is the fastest thing there is, and it still needs more than four years to the nearest star.',
  ],
  sun: ['The Sun holds 99.8 percent of all the matter in the solar system.', ...FACTS.sun],
  fly: [
    'A real spacecraft needs about seven months to Mars, and light needs between 3 and 22 minutes.',
    'Between the planets there is almost nothing: a few atoms in every spoonful of space.',
    'If the Sun were a football, Earth would be a peppercorn 24 metres away.',
    'Voyager 1 has been flying since 1977, and is now about one light day away from us.',
    'All the other planets, side by side, would just about fill the gap between Earth and the Moon.',
  ],
  gaia: [
    'Most of the stars you see from Earth are larger and brighter than the Sun. The many small ones are too faint to see.',
    'Three out of four stars are small red dwarfs. Not one of them can be seen with the naked eye.',
    'The Sun needs about 230 million years for one trip around the galaxy.',
    'The stars you see are seen as they were when their light left, years or centuries ago.',
  ],
  deep: [
    'The colours of a nebula tell which gas is glowing: red is often hydrogen, blue-green is often oxygen.',
    'Most nebulae are thinner than the best vacuum made on Earth. They look thick because they are so large.',
    'Stars are being born in our galaxy right now, about one or two each year.',
  ],
  hole: [
    'A black hole does not suck things in like a drain. From far away it pulls just like a star of the same weight.',
    'If the Sun became a black hole, it would be only 6 km wide, and Earth would keep its orbit.',
    'Time runs slower close to a black hole. That is not an illusion, clocks really tick less.',
  ],
  system: [
    'More than 6,000 planets around other stars have been confirmed since the 1990s.',
    'Most planets we know of around other stars were found because they dimmed their star a little.',
  ],
};
let goingOn = false,
  museT = 9,
  musing = false,
  museAt = '';
const told = new Map<string, number>();
function muse(dt: number) {
  const key =
    next ||
    arrive.on ||
    tutor.on ||
    body.dataset.film ||
    body.dataset.intro ||
    body.dataset.landing ||
    solar.diving
      ? ''
      : stage === 'solar'
        ? solar.pilot
          ? 'fly'
          : FACTS[solar.focus.id]
            ? solar.focus.id
            : 'any'
        : ['gaia', 'deep', 'hole', 'system'].includes(stage)
          ? stage
          : '';
  if (musing && !captionUntil) musing = false;
  if (key !== museAt) {
    museAt = key;
    museT = 14;
    return;
  }
  if (!key || !teller.on || captionUntil || searchBox.open) {
    museT = Math.max(museT, 7);
    return;
  }
  if ((museT -= dt) > 0) return;
  museT = 26;
  const L = MUSE[key] ?? FACTS[key] ?? MUSE.any,
    i = told.get(key) ?? 0,
    all = key === 'any' || key === 'fly' ? L : [...L, ...MUSE.any];
  told.set(key, i + 1);
  if (i >= all.length) {
    if (i < all.length + 1) told.set(key, all.length);
    return;
  }
  say(all[i]);
  musing = true;
}
const nowLight = (b: Body) => {
  const e = solar.byId.get('earth')!;
  if (b === e || !(b.planet || b.id === 'sun')) return '';
  const p = (b.id === 'sun' ? e.au.length() : b.au.distanceTo(e.au)) * 499.005;
  return p < 90 ? `${p.toFixed(1)} light seconds` : `${Math.round(p / 60)} light minutes`;
};
const lively = new Lively({
  peek: (id) => {
    const b = solar.byId.get(id);
    if (!b) return null;
    const n = PINS.filter((p) => p.body === id && p.world).length,
      w = b.km / 6371,
      away = nowLight(b);
    return {
      name: b.name,
      line: b.facts.line,
      rows: [
        [
          'Size',
          id === 'earth'
            ? '12,742 km wide'
            : w >= 1
              ? `${w.toFixed(w < 10 ? 1 : 0)} times as wide as Earth`
              : `${Math.round(w * 100)}% of Earth’s width`,
        ],
        ...(away ? [['From Earth', away] as [string, string]] : []),
        ...(n ? [['To walk on', `${n} ${n === 1 ? 'place' : 'places'}`] as [string, string]] : []),
      ],
    };
  },
  aim: (x, y) => {
    if (stage !== 'solar' || next || solar.diving || solar.toys.armed || body.dataset.landing || tutor.on)
      return null;
    const c = solar.center3,
      k = innerHeight / 2 / Math.tan((solar.camera.fov * Math.PI) / 360);
    let best: Body | null = null,
      bd = 1e9,
      bx = 0,
      by = 0,
      br = 0;
    for (const b of solar.bodies) {
      if (
        b.screen.z >= 1 ||
        b.screen.z <= -1 ||
        (b === solar.focus && !solar.pilot && b.id !== 'sun') ||
        !solar.shows(b) ||
        b.sat ||
        (solar.pilot && (b.moon?.small || b.craft))
      )
        continue;
      const X = (b.screen.x * 0.5 + 0.5) * innerWidth,
        Y = (0.5 - b.screen.y * 0.5) * innerHeight,
        r = (b.r * k) / Math.max(b.mesh.position.distanceTo(c), 1e-9),
        d = Math.hypot(X - x, Y - y) - Math.min(r, innerHeight);
      if (d < 16 && d < bd && r < innerHeight * 0.45 && solar.sees(b.pos)) {
        bd = d;
        best = b;
        bx = X;
        by = Y;
        br = r;
      }
    }
    return best
      ? {
          x: bx,
          y: by,
          r: br,
          name: best.name,
          hint: solar.pilot
            ? `${far(best.pos.distanceTo(solar.pilot.pos))}. Click to fly there`
            : 'Click to go there',
        }
      : null;
  },
});
// --- the menu on the left ---------------------------------------------------
const openCat = (c: string) => {
  cat = c;
  openSearch();
};
/** The path of the Sun around the galaxy, from anywhere. */
function showOrbit() {
  const go = () => {
    view('orbit');
    cosmos.watchOrbit();
  };
  if (stage === 'cosmos') {
    go();
    return;
  }
  tidy();
  cosmos.t = 0.6;
  cosmos.core = 0;
  go();
  goto('cosmos', 2, 0.12);
}
const sideMenu = new SideMenu(
  [
    {
      name: 'Go to',
      items: [
        {
          id: 'universe',
          name: 'Universe',
          sub: 'All the galaxies, from far outside',
          icon: 'swarm',
          run: open(() => {
            if (stage === 'cosmos') {
              view(null);
              cosmos.to(0.02);
            } else {
              tidy();
              cosmos.t = 0.1;
              cosmos.core = 0;
              cosmos.to(0.02);
              goto('cosmos', 2, 0.1);
            }
          }),
        },
        {
          id: 'milkyway',
          name: 'Milky Way',
          sub: 'Our own galaxy, from outside',
          icon: 'galaxy',
          run: open(() => {
            cosmos.orbitGoal = 0;
            toMilky();
          }),
        },
        {
          id: 'orbit',
          name: 'Our orbit',
          sub: 'The way of the Sun around the galaxy',
          icon: 'orbit',
          run: open(showOrbit),
        },
        {
          id: 'hole',
          name: 'Black holes',
          sub: 'The one in the middle of our galaxy, and others',
          icon: 'core',
          run: open(() => showHole('sgra')),
        },
        {
          id: 'sun',
          name: 'Solar system',
          sub: 'Every planet where it is today',
          ball: '#ffd9a0,#f08a2c 60%,#a03a08',
          run: open(() => toBodyClean(solar.byId.get('sun')!)),
        },
        {
          id: 'atlas',
          name: 'Star map',
          sub: 'More than 3,700 stars with planets',
          icon: 'star',
          run: open(() => showAtlas()),
        },
        {
          id: 'deep',
          name: 'Deep space',
          sub: 'Galaxies, nebulae and exploding stars',
          icon: 'live',
          run: open(() => showDeep(deep.def.id)),
        },
      ],
    },
    {
      name: 'Worlds',
      items: [
        {
          id: 'earth',
          name: 'Earth',
          ball: '#cfe6ff,#3f7fc8 45%,#0d2348',
          run: open(() => toBodyClean(solar.byId.get('earth')!)),
        },
        {
          id: 'moon',
          name: 'The Moon',
          ball: '#f1eee8,#a19d96 55%,#3d3b38',
          run: open(() => toBodyClean(solar.byId.get('moon')!)),
        },
        {
          id: 'mars',
          name: 'Mars',
          ball: '#ffd0a8,#c4683a 50%,#4d1f10',
          run: open(() => toBodyClean(solar.byId.get('mars')!)),
        },
      ],
    },
    {
      name: 'Do',
      items: [
        { id: 'walk', name: 'Walk on a world', icon: 'walk', run: () => openCat('Walk on other worlds') },
        {
          id: 'move',
          name: 'See everything move',
          sub: 'Every planet, the Sun and the solar system',
          icon: 'motion',
          run: open(() => showMove('system')),
        },
        {
          id: 'ocean',
          name: 'Dive into the sea',
          sub: 'Reef, whales, kelp, ice and the Titanic',
          icon: 'low',
          run: open(() => showSea('reef')),
        },
        {
          id: 'cave',
          name: 'Walk through caves',
          sub: 'Crystals, glowworms, ice and a jungle underground',
          icon: 'cut',
          run: open(() => showCave('sondoong')),
        },
        {
          id: 'gaia',
          name: 'Fly between real stars',
          sub: 'The galaxy map of 720,000 measured stars, and trips to other systems',
          icon: 'galaxy',
          run: open(() => showPlay('gaia')),
        },
        {
          id: 'moonway',
          name: 'To the Moon and back',
          sub: 'One journey: launch, land by hand, find a stone, come home',
          icon: 'rocket',
          run: open(() => moonway.start()),
        },
        {
          id: 'shrink',
          name: 'Shrink into your own hand',
          sub: 'From your fingertip to cells, DNA, atoms and quarks',
          icon: 'search',
          run: open(() => showPlay('shrink')),
        },
        {
          id: 'storm',
          name: 'Walk inside a storm',
          sub: 'A tornado, the eye of a hurricane, a wall of dust',
          icon: 'cloud',
          run: open(() => showStorm('tornado')),
        },
        {
          id: 'fly',
          name: 'Fly a plane',
          sub: 'Through clouds, sunset and storms',
          icon: 'cloud',
          run: open(() => showPlay('fly')),
        },
        {
          id: 'eclipse',
          name: 'Total eclipse',
          sub: 'Cox’s Bazar, 16 February 1980',
          icon: 'star',
          run: open(() => eclipseOn('coxs')),
        },
        {
          id: 'driveMoon',
          name: 'Drive on the Moon',
          sub: 'The road of Apollo 15, at its true size',
          icon: 'car',
          run: open(() => driveOn('apollo15')),
        },
        {
          id: 'driveMars',
          name: 'Drive on Mars',
          sub: 'Around the real Victoria Crater',
          icon: 'car',
          run: open(() => driveOn('opportunity')),
        },
        {
          id: 'fly',
          name: 'Fly the rocket',
          sub: 'Take the seat, near Earth',
          icon: 'rocket',
          run: open(() => toBodyClean(solar.byId.get('earth')!, boardHere)),
        },
        { id: 'map3d', name: '3D map of Earth', icon: 'scale', run: open(() => showMap('earth')) },
        { id: 'skyview', name: 'Sky tonight', icon: 'star', run: open(() => showSky()) },
        {
          id: 'tele',
          name: 'Planets by telescope',
          sub: 'Jupiter, Saturn and the others, seen from Earth',
          icon: 'search',
          run: open(() => showTelescope(40, 'jupiter')),
        },
        { id: 'story', name: 'Stories', icon: 'book', run: () => openCat('Stories and time') },
        { id: 'time', name: 'Time machine', icon: 'clock', run: open(() => showPlay('time')) },
        { id: 'film', name: 'Watch the opening', icon: 'camera', run: open(() => opening()) },
        {
          id: 'tutorial',
          name: 'Tutorial',
          sub: 'One minute that shows how everything works',
          icon: 'help',
          run: open(() => startTutor()),
        },
      ],
    },
  ],
  () =>
    stage === 'cosmos'
      ? body.dataset.view
        ? 'orbit'
        : cosmos.t < 0.35
          ? 'universe'
          : cosmos.t < 0.8
            ? 'milkyway'
            : ''
      : stage === 'solar'
        ? solar.pilot
          ? 'fly'
          : solar.focus.id
        : stage,
);
function showLive() {
  if (stage !== 'solar' || solar.pilot) toBodyClean(solar.byId.get('earth')!);
  live.start();
}
$('#liveBtn').onclick = () => {
  if (live.open && stage === 'solar') live.close();
  else showLive();
};
function openSearch() {
  document.exitPointerLock?.();
  for (const s of [ground, fall, sunfly, solar, eva]) s.keys.clear();
  query.value = '';
  results();
  searchBox.showModal();
  query.focus();
}
$('#find').onclick = $('#open').onclick = () => {
  cat = 'Start';
  openSearch();
};
query.oninput = results;
query.onkeydown = (e) => {
  if (e.key === 'Enter') {
    e.preventDefault();
    ($('#results .first') ?? $('#results button'))?.click();
  }
};
searchBox.onclick = (e) => {
  if (e.target === searchBox) searchBox.close();
};

let dockOut = false,
  idle = 0; // behind the big menu the picture is drawn less often, so the menu stays quick
// --- loop -------------------------------------------------------------------
function frame(dt: number) {
  time += dt;
  if (auto && stage === 'cosmos' && !next) {
    // Slow down where there is something to read. The pace itself is eased.
    const t = cosmos.target,
      want = t < 0.18 ? 0.042 : t > 0.46 && t < 0.62 ? 0.026 : 0.062;
    pace += (want - pace) * (1 - Math.exp(-dt * 1.4));
    cosmos.target = Math.min(1.02, t + pace * dt);
  }
  if (tour && stage === 'solar' && !next && !solar.diving && (tourAt -= dt) < 0) {
    const id = tour.shift();
    if (id) {
      select(solar.byId.get(id)!);
      tourAt = id === 'saturn' || id === 'earth' || id === 'jupiter' ? 10 : 8;
    }
    if (!tour.length) tour = null;
  }

  if (waitSkim && skimFor?.ready && stage === 'solar' && !next) {
    waitSkim = false;
    skimStart();
  }
  if (
    solar.diving > 0.16 &&
    skimFor?.ready &&
    stage === 'solar' &&
    !next &&
    (skimFor.then === 'fall' || groundReady || solar.diving > 0.34)
  )
    skimStart();
  if (
    stage === 'skim' &&
    !next &&
    skim.mode === 'land' &&
    skim.t > (skimFor?.then === 'land' ? 0.97 : 0.95) &&
    skimFor
  ) {
    if (skimFor.then === 'fall') {
      skimFor = null;
      fall.align(
        skim.u.uSun.value as THREE.Vector3,
        skim.camera.position,
        fallYaw,
        target
          ? ([0, 1, 2].map((i) => {
              const g = target!.wild ? 0.94 : (target!.green ?? 0) * 0.62;
              return (
                (target!.pal.dust[i] * 0.55 + target!.pal.soil[i] * 0.45) * (1 - g) +
                (target!.wild ? [0.055, 0.088, 0.03] : [0.13, 0.17, 0.06])[i] * g
              );
            }) as [number, number, number])
          : null,
      );
      if (fall.p.floor === 'land')
        fall.above(skim.id, fallAt.lat, fallAt.lon, fallYaw, skim.u.tMap.value as THREE.Texture | null);
      goto('descent', 1.5, 0);
    } else if (skimFor.then === 'land' && groundReady) {
      skimFor = null;
      touchDown();
      marks2();
      goto('surface', 1.8, 0.02);
      say(`${target!.caption}.`);
    }
  }
  // Orbit -> atmosphere -> ground, one move handing over to the next
  if (solar.diving > 0.62 && stage === 'solar' && !next) {
    if (solar.focus.id === 'sun') {
      sunfly.enter();
      sunUntil = time + 12;
      delete body.dataset.landing;
      goto('sunfly', 2.2, 0.2);
      say(
        'A real ship would melt long before this. Look for dark sunspots, each about as wide as a planet, and loops of glowing gas.',
      );
      canvas.focus();
    } else if (PROFILES[solar.focus.id]) goto('descent', 1.7, 0.3);
    else if (groundReady) {
      touchDown();
      marks2();
      goto('surface', 2, 0.24);
      say(`${target!.caption}.`);
    }
  }
  if (waiting && groundReady && !next && stage === 'descent') {
    waiting = false;
    touchDown();
    marks2();
    goto('surface', 2.6, 0.05);
    say(`${target!.caption}.`);
    canvas.focus();
  }

  if (wayDown && !('landing' in body.dataset) && !ground.landing && !arrive.on && !next && !fadeDir)
    setWay(false);
  pipe.share = !!next && smooth > 1 / 54;
  if (small.matches)
    solar.shiftTarget =
      wideUi() && !panel.hidden && !solar.pilot && panel.dataset.folded === undefined ? 0.18 : 0;
  solar.liftTarget =
    moving && !wideUi() ? 0.24 : !wideUi() && !panel.hidden && panel.dataset.folded === undefined ? 0.2 : 0;
  touch.frame(touchPlan());
  sideMenu.update();
  moveHud(performance.now());
  if (
    'landing' in body.dataset &&
    !next &&
    !['solar', 'skim', 'descent', 'surface', 'sunfly'].includes(stage)
  )
    delete body.dataset.landing;
  moonway.watch();
  closing(dt);
  if (!next && !deepBusy && !fadeDir) wayBack.tick(performance.now());
  muse(dt);
  lively.frame();
  if (goingOn !== !!next) {
    goingOn = !!next;
    $('#wayBack').classList.toggle('off', goingOn);
  }
  stages[stage].update(dt, time);
  if (next) {
    stages[next].update(dt, time);
    if (!gentleWait || (held += dt) > 2.5) mix += dt / mixDur; // the new place is ready before the change begins
    if (mix >= 1) {
      const was = stage;
      stage = next;
      next = null;
      mix = 0;
      setTimeout(() => {
        if (!next && stage !== was)
          keeper.left(stages[was], [stages[stage]], [solar], performance.now()) && gentle.forget();
      }, 2500);
      if (was === 'solar' && stage !== 'cosmos') solar.diving = 0;
      if (stage !== 'skim') solar.hold = false;
      if (stage === 'solar' && selectAfter) {
        const b = selectAfter;
        selectAfter = null;
        solar.site = null;
        select(b);
      }
      if (was === 'surface') ground.settle();
      if (goUp) {
        goUp = false;
        ascend();
      } else if (stage === 'solar' && after) {
        const f = after;
        after = null;
        queued = null;
        f();
      } else if (stage === 'solar' && queued) {
        const q = queued;
        queued = null;
        select(q);
      } else if (stage === 'solar' && was === 'cosmos')
        say('Every planet is where it is today. Choose one, or scroll to zoom.');
    }
  }
  if (stage === 'descent' && !next) {
    const l = fall.layer?.name ?? null;
    if (l !== lastLayer) {
      lastLayer = l;
      if (l) say(`${l}. ${fall.layer!.note}`);
    }
  }

  if (fadeDir) {
    fade = clamp(fade + fadeDir * dt * 3, 0, 1);
    if (fade >= 1 && fadeDir > 0) {
      const f = onDark;
      onDark = null;
      f?.();
      if (!holdDark || (darkFor += dt) > 9) {
        holdDark = false;
        darkFor = 0;
        fadeDir = -1;
      }
    }
    if (fade <= 0 && fadeDir < 0) fadeDir = 0;
    pipe.veil.set(0.02, 0.012, 0.008, fade * fade * (3 - 2 * fade));
  } else pipe.veil.w = 0;
  {
    const w = holdDark && fade >= 1 && darkFor > 0.25;
    if (w !== waits) {
      waits = w;
      $('#wait').classList.toggle('on', w);
    }
  }
  if (launchSoon && !next) {
    launchSoon = false;
    if (stage === 'surface') launch();
  }
  if (stage === 'surface' && !ground.landing && body.dataset.landing && !next) delete body.dataset.landing;
  $('#look').hidden = !(
    ((stage === 'surface' && !ground.landing && !ground.aloft && ground.walked < 1) ||
      (flying() && (stage !== 'sunfly' || time < sunUntil) && (stage !== 'eva' || time < evaUntil))) &&
    !next &&
    !locked() &&
    !coarse &&
    $('#near').hidden &&
    !body.hasAttribute('data-quiet')
  );

  if (stage === 'cosmos' && !next && !cosmos.coreGoal && !body.dataset.view) {
    const c = CAPTIONS.find(([a, b]) => cosmos.t > a && cosmos.t < b);
    if (!body.dataset.intro && !body.dataset.film && c) {
      if ($('#caption').textContent !== c[2] || !$('#caption').classList.contains('on')) caption(c[2]);
    } else if (!captionUntil) caption('');
  }
  if (captionUntil && time > captionUntil) caption('');
  if (next && !captionUntil) caption('');
  const s = next ?? stage;
  if (s !== 'real' && s !== 'time' && s !== 'land') unheard(nature);
  if (s !== 'land' && stage !== 'land' && landing.on) landing.leave();
  if (s !== 'engine' && stage === 'engine') engines.stop();
  skimHud();
  coreHud();
  starHud();
  gameHud(dt);
  if (s === 'watch') watchUi.frame();
  if (s === 'map3d') mapUi.frame();
  if (s === 'atlas') atlasUi.frame();
  if (playing(s)) playUi.frame();
  tmWait(s === 'time' ? time0.wait : null, dt);
  if (s !== 'dock' && dockOut) {
    dockOut = false;
    dock.hide();
  } else if (s === 'dock') dockOut = true;
  {
    const b = s === 'skyview' ? skyview.tele.blur : 0,
      f = b ? `blur(${b.toFixed(1)}px)` : '';
    if (canvas.style.filter !== f) canvas.style.filter = f;
  }
  if (s === 'skyview') skyUi.frame();
  else if (body.dataset.scope !== undefined) delete body.dataset.scope;
  if (s === 'odyssey') flightUi.frame();
  if (s === 'cosmos') ruler(cosmos.scale);
  else if (s === 'solar') ruler(solar.scale);
  else if (s === 'hole') ruler(hole.scale);
  drawLabels();
  hud();
  if (filmPins.length) drawFilmPins();
  {
    const p = stage === 'solar' && !next ? solar.pilot : null;
    if (!p && grand.length) {
      grand = [];
      clearTimeout(grandT);
    }
    outside.update(dt, !!p, p ? p.pos.length() / 100 : 1, !!captionUntil || !!solar.near3.mark);
    pipe.flash = outside.glow;
    if (outside.shake > 0.01) {
      solar.camera.rotateX(outside.shake * 0.006 * Math.sin(time * 90));
      solar.near3.camera.rotateX(outside.shake * 0.006 * Math.sin(time * 90));
    }
    const lift = stage === 'surface' && ground.aloft,
      k = lift
        ? 0.95 *
          (1 - 0.75 * smoothstep(ground.climb, 15000, 60000)) *
          smoothstep(ground.flight, Surface.COUNT - 3, Surface.COUNT + 0.5) *
          (ground.inside ? 0.75 : 1)
        : stage === 'trip'
          ? moontrip.power * 0.6
          : stage === 'surface' && ground.hand && !ground.hand.done
            ? 0.22
            : p
              ? p.throttle * (p.boost ? 0.42 : 0.26) * (p.cockpit ? 1 : 0.6)
              : 0;
    if (k > 0.001 || roaring) {
      nature.start();
      nature.engine(k);
      roaring = k > 0.001;
    }
  }
  const out = stage === 'real' || stage === 'land' || (stage === 'time' && time0.act === wild),
    space = out && !!wild.place?.sound?.breath;
  const air = out
    ? space
      ? 0.3
      : 1
    : stage === 'surface'
      ? ground.world.air
        ? 1
        : 0
      : stage === 'descent'
        ? 1
        : stage === 'skim' && CLOSE[skim.id].air
          ? smoothstep(30, 0, skim.h) * 0.5
          : 0;
  sound.mood(
    {
      jungle: out
        ? (wild.place?.sound?.frogs ?? 0)
        : stage === 'surface' && ground.world.wild && !ground.aloft && !ground.inside
          ? 1
          : 0,
      night: out
        ? 0.8
        : stage === 'surface'
          ? Math.max(1 - smoothstep(ground.sunDir.y, -0.12, 0.05), (ground.ecl?.total ?? 0) * 0.7)
          : 0,
      air,
      gale: stage === 'surface' ? ground.gale : 0,
      fall:
        stage === 'fly'
          ? 0.16 + flyer.rush
          : stage === 'plunge'
            ? plunge.over
              ? 0
              : 0.25 + 0.5 * plunge.damage
            : stage === 'build'
              ? rocketlab.sim && rocketlab.sim.thrust
                ? Math.max(0.08, 1 - rocketlab.sim.h / 60000)
                : 0
              : stage === 'sea'
                ? 0.06
                : stage === 'nova'
                  ? Math.min(0.6, vista.shake * 0.3)
                  : stage === 'map3d' && map3d.dive && !map3d.dive.landed
                    ? Math.min(
                        1,
                        0.1 +
                          (map3d.dive.w.rho * Math.exp(-map3d.dive.h / map3d.dive.w.H) * map3d.dive.v ** 2) /
                            2600,
                      )
                    : ground.aloft
                      ? 0.25 +
                        0.75 *
                          Math.min(1, ground.flight / Surface.COUNT) *
                          (1 - smoothstep(ground.climb, 20000, 45000))
                      : solar.pilot && stage === 'solar'
                        ? solar.pilot.throttle * 0.22 + (solar.pilot.boost ? 0.2 : 0)
                        : stage === 'game'
                          ? game.state === 'pause' || game.state === 'over'
                            ? 0
                            : 0.1 + game.speed * 0.0004
                          : stage === 'voyage'
                            ? voyage.p > 0.478 && voyage.p < 0.522
                              ? 0
                              : 0.2
                            : stage === 'surface' && ground.landing && !ground.cape
                              ? 0.5
                              : stage === 'descent'
                                ? fall.free
                                  ? 0.12
                                  : 0.3 + fall.heat * 0.7
                                : stage === 'hole' && hole.fall >= 0
                                  ? 0.25
                                  : 0,
      breath:
        (stage === 'eva' && !eva.outside && !eva.indoor) ||
        (stage === 'surface' && ground.suited && ground.active && !ground.aloft)
          ? 1
          : 0,
      rain:
        stage === 'descent'
          ? fall.rain
          : stage === 'surface'
            ? ground.now.rate * (ground.world.body === 'titan' ? 0.4 : ground.rain > 0 ? 1 : 0)
            : 0,
    },
    time,
  );

  {
    const l = next ? [] : ((stages[stage] as { sources?: () => Src[] }).sources?.() ?? []);
    if (l.length && navigator.userActivation?.hasBeenActive !== false) around.start();
    around.update(stages[stage].camera, l);
  }
  if (stage === 'story' && story.def.id === 'merger')
    sound.tone(
      clamp(26 * story.chirp, 30, 260),
      story.playing && story.chirp ? clamp(story.chirp * 0.045, 0, 0.32) : 0,
    );
  else if (stage === 'fly' && !next) sound.tone(74 + flyer.rush * 60, 0.035);
  else sound.tone(40, 0);
  const k = mix * mix * mix * (mix * (mix * 6 - 15) + 10),
    bell = next ? Math.sin(Math.PI * mix) : 0;
  pipe.blur =
    blurPeak * 0.5 * bell +
    (stage === 'solar' && solar.diving ? 0.16 * smoothstep(solar.diving, 0.35, 0.8) * (1 - mix) : 0) +
    (stage === 'cosmos' ? 0.18 * smoothstep(cosmos.core, 0.3, 0.9) * (1 - mix) : 0);
  {
    const hid = arrive.covers,
      to = coming ?? next ?? stage;
    gentle.tick(hid ? 40 : 8, hid ? 14 : 4);
    if (!hid) ready = stage;
    if (vr.on) gentleWait = false;
    else if (hid) {
      // behind a loading picture the new place is drawn once, so that nothing has to be made afterwards
      if (to !== ready) {
        if (coming) stages[to].update(0.001, time);
        if (!gentle.place(stages[to], pipe.b, 12, true)) {
          pipe.render(stages[to], null, 0, 0.001, time);
          if (to === 'fly') {
            flyer.inside = !flyer.inside;
            flyer.update(0.001, time);
            gentle.place(flyer, pipe.b, 40);
            pipe.render(flyer, null, 0, 0.001, time);
            flyer.inside = !flyer.inside;
            flyer.update(0.001, time);
          }
          ready = to;
        }
      }
      gentleWait = next === to && ready !== to;
    } else if (next && mix < 0.02 && arrive.rising)
      gentleWait = true; // the loading picture first
    else {
      gentle.place(stages[stage], pipe.b, 4);
      gentleWait = !!next && mix < 0.02 && gentle.place(stages[next], pipe.b, 6, true) > 0;
    }
  }
  pipe.raw = mix;
  if (vr.on)
    vr.draw(
      next && mix > 0.5 ? stages[next] : stages[stage],
      dt,
      next ? 1 - Math.abs(mix * 2 - 1) : pipe.veil.w,
    );
  else if (
    !arrive.covers &&
    (!(searchBox.open || (phone && $<HTMLDialogElement>('#gfx').open)) || ++idle % 4 === 0 || !!next)
  )
    pipe.render(stages[stage], next && !gentleWait ? stages[next] : null, k, dt, time);
  if (wantPhoto) photo();
}

resize();
setRate(6 * 86400, false);
{
  const r = store.get(lite.on ? 'rig-web' : 'rig');
  // Realistic for everyone, until someone picks the classic one
  setRig(r !== 'simple', false);
}
// One mistake in one scene must not stop the whole journey.
let faults = 0;
function safely(dt: number) {
  try {
    frame(dt);
    if (faults) faults = Math.max(0, faults - 0.02);
  } catch (e) {
    console.error(e);
    if (++faults < 3) return;
    faults = 0;
    next = null;
    mix = 0;
    fadeDir = 0;
    fade = 0;
    onDark = null;
    holdDark = false;
    darkFor = 0;
    if (arrive.on) arrive.leave();
    deepBusy = false;
    waiting = false;
    groundReady = true;
    launchSoon = false;
    try {
      tidy();
    } catch (x) {
      console.error(x);
    }
    stage = 'solar';
    body.dataset.stage = 'solar';
    solar.arrive();
    toast('Something went wrong there, so you are back in the solar system.');
  }
}
let rate10 = 1 / 60,
  said = 0;
let last = 0,
  smooth = 1 / 60;
/** On a fast screen, 144 steps a second for example, a picture that is ready after one step and then after two looks uneven, even at 100 pictures a second. In places where the card cannot fill every step, it shows one picture for every two steps. */
let hz = 60,
  tickAt = 0,
  drawn = 0,
  unevenFor = 0;
const gaps: number[] = [],
  halved = new Set<string>();
function even(gap: number) {
  gaps.push(gap);
  if (gaps.length < 90) return;
  const s = [...gaps].sort((a, b) => a - b),
    sum = gaps.reduce((a, b) => a + b, 0),
    step = s[18],
    fps = (drawn * 1000) / sum;
  gaps.length = 0;
  drawn = 0;
  if (step > 3) hz = Math.max(hz, Math.min(240, 1000 / step));
  if (hz < 118 || capMs || next || arrive.on || document.hidden || halved.has(stage)) {
    unevenFor = 0;
    return;
  }
  if (fps > hz * 0.5 && fps < hz * 0.82) {
    if (++unevenFor >= 3) {
      halved.add(stage);
      unevenFor = 0;
    }
  } else unevenFor = 0;
}
const loop = (now: number) => {
  if (tickAt) even(now - tickAt);
  tickAt = now;
  if (capMs && last && now - last < capMs - 2) return;
  if (!capMs && halved.has(stage) && !next && last && now - last < 1500 / hz) return; // two steps of the screen for every picture
  const raw = (now - last) / 1000;
  if ($<HTMLDialogElement>('#gfx').open) {
    rate10 += ((raw || 0) - rate10) * 0.06;
    if (now - said > 500) {
      said = now;
      $('#fps').textContent =
        `Now: ${Math.round(1 / Math.max(rate10, 1e-3))} pictures a second at ${canvas.width} × ${canvas.height}.`;
    }
  }
  if (last) {
    watchSpeed(raw);
    const dt = Math.min(raw, 0.05);
    smooth += (dt - smooth) * (Math.abs(dt - smooth) > 0.012 ? 0.6 : 0.2);
    safely(smooth);
  } // evens out uneven frame times
  last = now;
  drawn++;
};
if (import.meta.env.DEV && location.hash === '#manual')
  Object.assign(window, {
    ff: {
      showMove,
      moveTo,
      stopMove,
      watchSpeed,
      paceOf,
      setQuality,
      spotNow,
      wayBack,
      cabin,
      setCabin,
      keeper,
      hop,
      setSound,
      flyer,
      ocean,
      caves,
      tempest,
      shrink,
      moontrip,
      vr,
      starway,
      moonway,
      around,
      eclipseOn,
      driveOn,
      drive,
      hills,
      pics,
      touchDown,
      postcard,
      outside,
      grandTour,
      gfx,
      engines,
      landing,
      showLanding,
      opening,
      wild,
      realworld,
      showReal,
      teller,
      nature,
      speedTest,
      PLAYS,
      playUi,
      showPlay,
      showTelescope,
      vista,
      dock,
      time0,
      nova,
      plunge,
      sea,
      rocketlab,
      atlas,
      atlasUi,
      showAtlas,
      sing,
      song,
      catalogue,
      exoCard,
      skyview,
      skyUi,
      showSky,
      odyssey,
      flightUi,
      showFlight,
      map3d,
      mapUi,
      showMap,
      zoomThrough,
      wheel,
      watch,
      watchUi,
      showWatch,
      game,
      showGame,
      system,
      voyage,
      showSystem,
      flyStar,
      walkAlien,
      setStyle,
      pickExo,
      arrive,
      HITS,
      inside,
      showCore,
      live,
      showLive,
      showExtra,
      skim,
      flyLow,
      eva,
      showEva,
      showInside,
      setRig,
      showHole,
      MISSIONS,
      seen,
      showStory,
      showLab,
      showSizes,
      toPad,
      launch,
      startPilot,
      flyTo,
      setZ,
      labMode,
      story,
      lab,
      sizes,
      renderer,
      showDeep,
      deep,
      sunfly,
      openCut,
      openSearch,
      frame,
      cosmos,
      solar,
      ground,
      fall,
      hole,
      select,
      pick,
      enter,
      ascend,
      goto,
      CATS,
      partOf,
      pipe,
      intro,
      view,
      worldById,
      buildSurfaceUi,
      PINS,
    },
  });
else renderer.setAnimationLoop(loop);
// Shaders are compiled while the title is on screen, so later scenes start without a stall.
void (async () => {
  await cabin()
    .load(renderer)
    .catch((e) => console.warn('cabin', e));
  for (const s of [solar, fall, hole, sunfly, lab, sizes]) await pipe.warm(s).catch(() => {});
  await pipe
    .warm({
      scene: cabin().scene,
      camera: cabin().camera,
      exposure: 1,
      bloom: 0,
      update() {},
      drag() {},
      wheel() {},
    } as Stage)
    .catch(() => {});
  if (!ground.wanted) await openWorld(worldById('jezero')).catch(() => {});
  if (!lite.on && !slowChip) {
    await pause(1500);
    solar.near3.prepare(noiseVolume(renderer), renderer);
  }
})();
gfxUi();
$('#chip').textContent =
  `Graphics chip in use: ${chip}.${slowChip ? ' This looks like the slower chip that is built into the processor. Does your computer have a separate graphics card too? On Windows, start this site with “start with strong GPU.bat”. Or open Windows Settings, System, Display, Graphics, choose this browser and set it to High performance, then restart the browser.' : ' This is a good one for this site.'}`;
$<HTMLButtonElement>('#begin').disabled = false;
// An address such as #walk:giza or #hole:m87 opens that place.
{
  const id = decodeURIComponent(location.hash.slice(1)),
    h = id && id !== 'manual' ? HITS.find((x) => x.id === id) : undefined;
  if (h)
    setTimeout(() => {
      intro(false);
      auto = false;
      h.run();
    }, 60);
  else if (/^(star|exo):/.test(id)) {
    const own = SYSTEMS.find((s) => s.planets.some((p) => `exo:${p.id}` === id)),
      pl = id.startsWith('exo:') ? id.slice(4) : undefined,
      sys = own?.id ?? (pl ? pl.replace(/-[^-]*$/, '') : id.slice(5));
    void (own ? Promise.resolve(true) : remake(sys)).then((ok) => {
      if (ok) {
        intro(false);
        auto = false;
        showSystem(sys, pl);
      }
    });
  } else if (id === 'watch' || id.startsWith('watch:'))
    setTimeout(() => showWatch(VIEWS.find((v) => `watch:${v.id}` === id)?.id ?? 'live'), 60);
}

$('#haAuto').onclick = () => {
  if (ground.hand) {
    ground.hand.auto = !ground.hand.auto;
    ground.hand.msg = '';
  }
  canvas.focus();
};
$('#goalGet').onclick = () => {
  ground.takeGem();
  canvas.focus();
};
for (const [e, on] of [
  ['pointerdown', 1],
  ['pointerup', 0],
  ['pointercancel', 0],
  ['pointerleave', 0],
] as const)
  $('#haUp').addEventListener(e, () => {
    if (on) ground.keys.add('Space');
    else ground.keys.delete('Space');
  });

let vrOk = false;
void vr.able().then((ok) => {
  vrOk = ok;
});
(navigator as unknown as { xr?: EventTarget }).xr?.addEventListener?.(
  'devicechange',
  () =>
    void vr.able().then((ok) => {
      vrOk = ok;
    }),
);
$('#vrBtn').onclick = () => {
  if (vr.on) {
    vr.stop();
    return;
  }
  if (!vrOk) {
    say(
      'No VR headset found. Open this page in the browser of the headset, or connect the headset to this computer and start its program first (SteamVR, for example).',
    );
    return;
  }
  sound.start();
  void vr
    .start()
    .then((ok) => {
      if (ok) {
        $('#vrBtn').setAttribute('aria-pressed', 'true');
        mark('done:vr');
      }
    })
    .catch(() => say('The headset did not answer.'));
};
vr.onEnd = () => {
  $('#vrBtn').setAttribute('aria-pressed', 'false');
  dispatchEvent(new Event('resize'));
};
