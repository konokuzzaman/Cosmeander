import type * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { h } from '../lib/playui';
import type { Wild } from './wild';
import type { Ambience, Teller } from '../lib/ambience';

/** Places that can be entered straight from the menu, with a line of honest background for each. */
export const REAL: { id: string; name: string; kind: string; sub: string; note: string }[] = [
  {
    id: 'jura',
    name: 'Among the dinosaurs',
    kind: '150 million years ago',
    sub: 'Brachiosaurus on a misty morning',
    note: 'Bones tell us the size and the way they walked. The colours and the voices are a guess. The trees are today’s relatives of the plants of that time.',
  },
  {
    id: 'creta',
    name: 'Meet a T. rex',
    kind: '66.1 million years ago',
    sub: 'Tyrannosaurus and Triceratops',
    note: 'Size and shape follow the bones. The colours and the deep voice are a guess: large relatives such as crocodiles call with a closed mouth.',
  },
  {
    id: 'ice',
    name: 'Mammoths on the steppe',
    kind: '20,000 years ago',
    sub: 'A herd in the last ice age',
    note: 'Frozen mammoths with their fur still on have been found in Siberia, so we know quite well how they looked.',
  },
  {
    id: 'coal',
    name: 'The coal swamp',
    kind: '310 million years ago',
    sub: 'The first great forests',
    note: 'The scale trees grew up to 30 metres high, with leaves only at the top. Their trunks are the coal of today.',
  },
  {
    id: 'moon',
    name: 'Stand on the Moon',
    kind: 'Hadley Rille, Moon',
    sub: 'Where Apollo 15 landed',
    note: 'The mountains have their real shape, from a NASA model of the landing site, about 56 km wide. Stones and small craters close to you are added.',
  },
  {
    id: 'mars',
    name: 'Stand on Mars',
    kind: 'Victoria Crater, Mars',
    sub: 'At the rim, as the rover Opportunity saw it',
    note: 'The crater has its real shape, about 750 metres wide and 70 metres deep, measured from orbit by NASA. The stones close to you are added.',
  },
  {
    id: 'titan',
    name: 'Stand on Titan',
    kind: 'Titan, moon of Saturn',
    sub: 'Stones of ice under an orange sky',
    note: 'After the one photo from the ground, taken by the probe Huygens in 2005. The stones are ice, as hard as rock at −179 °C.',
  },
  {
    id: 'bangla',
    name: 'Green river land',
    kind: 'Bangladesh, Earth',
    sub: 'Palms, wet grass and a slow river',
    note: 'After the river country of Bangladesh. The place itself is invented, built from scans of real ground and plants.',
  },
  {
    id: 'alps',
    name: 'Mountain lake',
    kind: 'The Alps, Earth',
    sub: 'Fir trees and snow in still water',
    note: 'After the lakes of the Alps. The place itself is invented, built from scans of real ground, trees and stones.',
  },
  {
    id: 'sahara',
    name: 'Sea of sand',
    kind: 'Sahara, Earth',
    sub: 'Dunes in the last light',
    note: 'After the great dunes of the Sahara. Some of the real ones are taller than a skyscraper of 60 floors.',
  },
  {
    id: 'iceland',
    name: 'Black beach',
    kind: 'Iceland, Earth',
    sub: 'Lava sand and a cold sea',
    note: 'After the south coast of Iceland. The sand is black because it is ground-up lava.',
  },
  {
    id: 'fire',
    name: 'The newborn Earth',
    kind: '4.45 billion years ago',
    sub: 'A thin skin of rock on a sea of lava',
    note: 'Nobody saw this, and no rock from this time is left. It is our best idea.',
  },
  {
    id: 'today',
    name: 'A quiet meadow',
    kind: 'Now',
    sub: 'Mountains, a lake, birds',
    note: 'An invented valley, made from scans of real ground, plants and stones.',
  },
];
/** One real-looking place at a time: walk, look around, or watch it as a film. */
export class RealWorld implements Play {
  readonly steady = true;
  id = 'jura';
  overlay = null;
  near = null;
  keys: Set<string>;
  stick: { x: number; y: number };
  private ui: PlayUi | null = null;
  private seenAt = 0;
  constructor(
    public w: Wild,
    private am: Ambience,
    private tell: Teller,
    private change: (id: string) => void,
  ) {
    this.keys = w.keys;
    this.stick = w.stick;
    w.onStep = (k) => this.am.once('step', Math.min(0.9, k * 1.5), 0.85 + Math.random() * 0.2, 1 - k);
  }
  get scene() {
    return this.w.scene;
  }
  get camera() {
    return this.w.camera;
  }
  get exposure() {
    return this.w.exposure;
  }
  get bloom() {
    return this.w.bloom;
  }
  get tone() {
    return this.w.tone;
  }
  get fx() {
    return this.w.fx;
  }
  get sharpAt() {
    return this.w.sharpAt;
  }
  prepare(r: THREE.WebGLRenderer) {
    this.w.prepare(r);
  }
  drag(dx: number, dy: number) {
    this.w.drag(dx, dy);
  }
  wheel(d: number) {
    this.w.wheel(d);
  }
  async open(id: string) {
    this.id = id;
    await this.w.load(id);
    this.w.owner = 'real';
    this.w.enter(id);
    this.w.startFilm(false);
  }
  update(dt: number, time: number) {
    if (this.w.owner !== 'land' && !this.w.is(this.id) && this.w.done(this.id)) this.w.enter(this.id);
    this.w.update(dt, time);
    hear(this.am, this.w, dt);
    this.seenAt += dt;
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyF' && !e.repeat) {
      this.film();
      return true;
    }
    if (e.code === 'KeyL' && !e.repeat) {
      this.tell.say(this.id);
      return true;
    }
    return false;
  }
  film(on = !this.w.film) {
    this.w.startFilm(on);
    if (on) {
      this.tell.say(this.id);
      this.ui?.note('Drag to stop the film and look around yourself.', 5);
    }
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    const r = REAL.find((q) => q.id === this.id)!;
    ui.title(r.kind, r.name, r.note);
    ui.dock([
      { text: 'Film', icon: 'camera', run: () => this.film(), on: () => this.w.film, main: true },
      { text: 'Tell me', icon: 'book', run: () => this.tell.say(this.id) },
      {
        text: 'Other places',
        icon: 'compass',
        run: () => {
          if (!ui.side.hidden) ui.panel();
          else
            ui.panel(
              h('h3', 'Real places'),
              h(
                'div',
                '',
                { className: 'pick' },
                ...REAL.map((q) =>
                  h(
                    'button',
                    q.name,
                    {
                      ariaPressed: String(q.id === this.id),
                      onclick: () => {
                        ui.panel();
                        this.change(q.id);
                      },
                    },
                    h('small', q.sub),
                  ),
                ),
              ),
            );
        },
        on: () => !ui.side.hidden,
      },
    ]);
    ui.note('Drag to look. W A S D to walk, Shift to run, scroll to zoom.', 7);
    this.film(true);
  }
}
/** The microphone of NASA’s rover Perseverance, February 2021, from Wikimedia Commons (public domain). */
const MARS_WIND =
  'https://commons.wikimedia.org/wiki/Special:FilePath/NASA%27s_Perseverance_Rover_Microphone_Captures_Sounds_from_Mars_without_rover_noise.ogg';
/** Sets the sounds of the place that is on screen. */
let heard = '';
export function hear(am: Ambience, w: Wild, dt: number) {
  const p = w.place;
  if (!p) return;
  if (heard !== p.id) {
    heard = p.id;
    am.set(p.sound ?? {});
    am.distant(p.id === 'mars' ? MARS_WIND : null);
  }
  const b = p.beasts.find((q) => !q.fly)?.id;
  am.tick(dt, b === 'trike' ? null : (b ?? null));
}
export const unheard = (am: Ambience) => {
  if (heard) {
    heard = '';
    am.hush();
  }
};
