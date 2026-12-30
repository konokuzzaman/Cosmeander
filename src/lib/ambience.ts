import { WILD } from './wildkit';
/** Recordings of nature that fade in and out, and the short texts that tell about a place. */
export class Ambience {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private duck!: GainNode;
  private loops = new Map<string, { g: GainNode; goal: number }>();
  private bufs = new Map<string, Promise<AudioBuffer>>();
  on = true;
  private want: Record<string, number> = {};
  private flash = 0;
  private callT = 4;
  start() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const c = (this.ctx = new AudioContext());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 1 : 0;
    this.duck = c.createGain();
    this.duck.connect(this.out);
    this.out.connect(c.destination);
    this.set(this.want);
  }
  toggle(on: boolean) {
    this.on = on;
    if (this.far) this.far.volume = on ? 0.7 : 0;
    if (this.ctx) this.out.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.15);
  }
  private buf(n: string) {
    let p = this.bufs.get(n);
    if (!p) {
      p = fetch(`${WILD}sound/${n}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx!.decodeAudioData(b));
      this.bufs.set(n, p);
      p.catch(() => this.bufs.delete(n));
    }
    return p;
  }
  set(want: Record<string, number>) {
    this.want = want;
    const c = this.ctx;
    if (!c) return;
    const skip = new Set(['thunder', 'beast', 'breath', 'frogs']);
    for (const [n, v] of Object.entries(want)) {
      if (skip.has(n) || v <= 0) continue;
      const o = this.loops.get(n);
      if (o) {
        o.goal = v;
        o.g.gain.setTargetAtTime(v * 0.5, c.currentTime, 1.4);
        continue;
      }
      const g = c.createGain();
      g.gain.value = 0;
      g.connect(this.duck);
      const q = { g, goal: v };
      this.loops.set(n, q);
      void this.buf(n)
        .then((b) => {
          const s = c.createBufferSource();
          s.buffer = b;
          s.loop = true;
          s.connect(g);
          s.start(0, Math.random() * b.duration);
          g.gain.setTargetAtTime(q.goal * 0.5, c.currentTime, 1.4);
        })
        .catch(() => {});
    }
    for (const [n, o] of this.loops)
      if (!(want[n] > 0)) {
        o.goal = 0;
        o.g.gain.setTargetAtTime(0, c.currentTime, 0.8);
      }
  }
  private far: HTMLAudioElement | null = null;
  /** A recording that is fetched from the web. If it cannot be reached, the sounds on this computer go on alone. */
  distant(url: string | null) {
    this.far?.pause();
    this.far = null;
    if (!url) return;
    const a = (this.far = new Audio(url));
    a.loop = true;
    a.volume = this.on ? 0.7 : 0;
    void a.play().catch(() => {});
  }
  private roar: { g: GainNode; f: BiquadFilterNode } | null = null;
  /** A rocket engine: deep rumble below, tearing hiss above, both rough. */
  engine(k: number) {
    const c = this.ctx;
    if (!c) return;
    if (!this.roar) {
      if (k <= 0) return;
      const n = c.sampleRate * 3,
        b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = b.getChannelData(ch);
        let lo = 0,
          a = 1;
        for (let i = 0; i < n; i++) {
          const w = Math.random() * 2 - 1;
          lo = lo * 0.985 + w * 0.12;
          if (i % 220 === 0) a = 0.55 + Math.random() * 0.9;
          d[i] = (lo * 1.1 + w * 0.1) * a;
        }
      }
      const s = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      s.buffer = b;
      s.loop = true;
      f.type = 'lowpass';
      f.frequency.value = 900;
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.duck);
      s.start();
      this.roar = { g, f };
    }
    this.roar.g.gain.setTargetAtTime(k * 0.75, c.currentTime, k > 0.01 ? 0.25 : 0.12);
    this.roar.f.frequency.setTargetAtTime(260 + 2600 * k * k, c.currentTime, 0.3);
  }
  hush() {
    this.engine(0);
    this.distant(null);
    if (Object.keys(this.want).length) this.set({});
  }
  once(n: string, vol: number, rate = 1, far = 0) {
    const c = this.ctx;
    if (!c || !this.on) return;
    void this.buf(n)
      .then((b) => {
        const s = c.createBufferSource(),
          g = c.createGain(),
          f = c.createBiquadFilter(),
          p = c.createStereoPanner();
        s.buffer = b;
        s.playbackRate.value = rate;
        f.type = 'lowpass';
        f.frequency.value = 9000 * Math.exp(-far * 3) + 160;
        g.gain.value = vol;
        p.pan.value = Math.random() * 0.8 - 0.4;
        s.connect(f).connect(g).connect(p).connect(this.duck);
        s.start();
      })
      .catch(() => {});
  }
  /** Now and then thunder rolls or an animal calls. */
  tick(dt: number, beast: string | null) {
    if (this.want.thunder && (this.flash -= dt) < 0) {
      this.flash = 9 + Math.random() * 16;
      this.once('thunder', 0.7, 0.8 + Math.random() * 0.3, Math.random());
    }
    if (beast && (this.callT -= dt) < 0) {
      this.callT = 11 + Math.random() * 18;
      this.once(beast, 0.42, 0.92 + Math.random() * 0.14, 0.35);
    }
  }
  quiet(on: boolean) {
    if (this.ctx) this.duck.gain.setTargetAtTime(on ? 0.34 : 1, this.ctx.currentTime, 0.35);
  }
}
/** Reads a short text aloud and shows it at the same time. */
export class Teller {
  id = '';
  on = true;
  onWords: (t: string, secs: number) => void = () => {};
  say(id: string) {
    const t = TOLD[id];
    this.stop();
    if (!t) return;
    this.id = id;
    if (this.on) this.onWords(t, Math.max(5, t.length / 13 + 2));
  }
  tell(t: string, secs: number) {
    this.onWords(t, secs);
  }
  stop() {
    this.id = '';
    this.onWords('', 0);
  }
}
/** What is told about each place, in writing. */
export const TOLD: Record<string, string> = {
  fire: '4.5 billion years ago. The Earth is only just born, and the ground beneath you is a thin skin of rock on a sea of lava. Look up. The Moon is young too, and much closer than today.',
  sea: 'The Earth has cooled, and it rains. It rains for a very long time. All the water you have ever drunk was once in clouds and seas like these.',
  life: '3.5 billion years ago. These round stones do not look like much. But they are built by living things, layer upon layer. They are your oldest known relatives.',
  rust: 'For the first time, the sky is blue. Tiny cells in the sea have learned to live on sunlight, and they breathe out oxygen. It rusts the whole land red.',
  snowball:
    'You are standing near the equator. 700 million years ago, ice covered almost the entire planet. And life held on, in the dark water below.',
  bare: 'The sea is full of animals. But here on land there is almost nothing. Just rock, water, and the first thin green of moss.',
  coal: '310 million years ago. The first great forests grow in warm swamps. These trees will sink, and turn to stone. One day, people will dig them up and call them coal.',
  dying:
    '252 million years ago, life almost ended. Volcanoes in Siberia poisoned the air and the sea. Most kinds of animals and plants disappeared for ever.',
  jura: '150 million years ago, on a misty morning. These are Brachiosaurus. Each one weighs as much as several elephants. Listen to their steps. They do not mind you at all.',
  creta:
    'Keep very still. This is Tyrannosaurus rex. It lived closer in time to you than to the giants of the age before. And it has a very good nose.',
  impact:
    '66 million years ago. An hour ago, a rock 10 kilometres wide hit the Earth, far away from here. Now its dust falls back and glows. For the great dinosaurs, this is the last day.',
  ice: '20,000 years ago. So much water is frozen that the sea is 120 metres lower. Woolly mammoths cross the cold grassland, and somewhere, people are painting them on the walls of a cave.',
  today:
    'And this is now. The same Sun, the same Moon, the same water. 4.5 billion years were needed to make this one quiet morning.',
  pangaea2:
    '250 million years from now. The continents have drifted together again. The sea is thousands of kilometres away, and the desert goes on, and on.',
  steam:
    'A billion years from now, the Sun is a little brighter, and that is enough. The seas have gone. Only salt is left, and silence.',
  giant: '7 billion years from now. The Sun has used up the fuel in its heart. It grows, and turns red.',
  swallow:
    'The Sun fills the sky. Mercury and Venus are gone, and the rock around you melts. Whether the Earth itself is swallowed, nobody knows for certain.',
  moon: 'You are standing on the Moon, where Apollo 15 landed in 1971. The mountain in front of you is Hadley Delta, more than three kilometres high. There is no air here, so nothing makes a sound. Only your own breath.',
  mars: 'This is Victoria Crater on Mars. It is 750 metres wide. The rover Opportunity drove around its edge, and then down inside. The shape of the ground is real. It was measured from orbit.',
  he1: 'April 2021. This little machine weighs less than two kilos. The air here is a hundred times thinner than on Earth. Nobody knows if it will fly.',
  he2: '39 seconds. The first flight on another planet. Under one of its solar panels it carries a tiny piece of cloth, from the wings of the first aeroplane on Earth.',
  hy1: 'January 2005. A small probe hangs under a parachute, more than a billion kilometres from home. Below it lies Titan, a moon that nobody has ever seen through its orange haze.',
  hy2: 'The ground is soft, like wet sand. These stones are made of ice, and a river of liquid methane once rounded them. No machine has ever landed farther from Earth.',
  titan:
    'You are standing on Titan, the largest moon of Saturn. It rains here, but not water. The rain is liquid methane, and it falls as slowly as snow.',
  lm1: 'July 1971. Two people stand in a small, thin-walled spacecraft. There are no seats. Outside their windows, mountains rise higher than they are flying.',
  lm2: 'Falcon is on the plain at Hadley. It is very quiet now. Outside, nothing has moved for millions of years.',
  pv1: 'February 2021. A capsule falls through the thin air of Mars. Nobody can steer it from Earth. A radio signal needs 11 minutes to get here, so the machine is on its own.',
  pv2: 'Now it must find a flat place, by itself, with its own cameras. Then it does something that sounds crazy. It lowers the rover on cables, from a hovering crane.',
  pv3: 'Perseverance is on Mars. It has six wheels, 19 cameras, and one great question. Did anything ever live here?',
  bangla:
    'Welcome to the river country. Three great rivers meet the sea here, and built this whole land from mud that they carried down from the Himalaya.',
  alps: 'This valley was carved by ice. The glacier melted long ago, and left a lake behind. The water is so clear because it was snow not long ago.',
  sahara:
    'This desert is almost as large as the United States. 6,000 years ago it was green, with lakes and hippos. One day it may be green again.',
  iceland:
    "The sand is black, because it was once lava. Here two plates of the Earth's crust drift apart, about as fast as your fingernails grow.",
};
