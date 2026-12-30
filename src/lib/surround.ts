import type * as THREE from 'three';
import { WILD } from './wildkit';

/** Something that can be heard from one spot. `file` is a recording, or one of the sounds made here. */
export interface Src {
  key: string;
  file: string;
  p: THREE.Vector3;
  vol: number;
  /** From this near on it is no louder, in metres. */ ref?: number;
  rate?: number;
}
/** Sound that comes from where things are. With headphones you can tell left from right, front from back, and near from far. */
export class Surround {
  private c: AudioContext | null = null;
  private out!: GainNode;
  private bufs = new Map<string, Promise<AudioBuffer>>();
  private live = new Map<
    string,
    { g: GainNode; p: PannerNode; s: AudioBufferSourceNode | null; goal: number; gone: number }
  >();
  on = true;
  enabled = true;
  start() {
    if (this.c) {
      void this.c.resume();
      return;
    }
    const c = (this.c = new AudioContext());
    this.out = c.createGain();
    this.out.gain.value = this.on ? 0.9 : 0;
    const lim = c.createDynamicsCompressor();
    this.out.connect(lim).connect(c.destination);
  }
  toggle(on: boolean) {
    this.on = on;
    if (this.c) this.out.gain.setTargetAtTime(on && this.enabled ? 0.9 : 0, this.c.currentTime, 0.15);
  }
  enable(on: boolean) {
    this.enabled = on;
    this.toggle(this.on);
  }
  private buf(f: string) {
    let b = this.bufs.get(f);
    if (!b) {
      const c = this.c!;
      b = MADE[f]
        ? Promise.resolve(made(c, MADE[f]))
        : fetch(`${WILD}sound/${f}.mp3`)
            .then((r) => r.arrayBuffer())
            .then((a) => c.decodeAudioData(a))
            .then((a) => mono(c, a));
      this.bufs.set(f, b);
      b.catch(() => this.bufs.delete(f));
    }
    return b;
  }
  private place(p: PannerNode, v: THREE.Vector3, t: number) {
    if (p.positionX) {
      p.positionX.setTargetAtTime(v.x, t, 0.06);
      p.positionY.setTargetAtTime(v.y, t, 0.06);
      p.positionZ.setTargetAtTime(v.z, t, 0.06);
    } else p.setPosition(v.x, v.y, v.z);
  }
  private panner(ref: number) {
    const p = this.c!.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = 1.15;
    p.maxDistance = 1e5;
    return p;
  }
  /** The ear is the camera. Sounds that are no longer in the list fade away. */
  update(cam: THREE.Camera, list: Src[]) {
    const c = this.c;
    if (!c || !this.on || !this.enabled) {
      if (this.live.size && c) this.clear();
      return;
    }
    const t = c.currentTime,
      e = cam.matrixWorld.elements,
      L = c.listener;
    if (L.positionX) {
      L.positionX.setTargetAtTime(e[12], t, 0.04);
      L.positionY.setTargetAtTime(e[13], t, 0.04);
      L.positionZ.setTargetAtTime(e[14], t, 0.04);
      L.forwardX.setTargetAtTime(-e[8], t, 0.04);
      L.forwardY.setTargetAtTime(-e[9], t, 0.04);
      L.forwardZ.setTargetAtTime(-e[10], t, 0.04);
      L.upX.setTargetAtTime(e[4], t, 0.04);
      L.upY.setTargetAtTime(e[5], t, 0.04);
      L.upZ.setTargetAtTime(e[6], t, 0.04);
    } else {
      L.setPosition(e[12], e[13], e[14]);
      L.setOrientation(-e[8], -e[9], -e[10], e[4], e[5], e[6]);
    }
    const seen = new Set<string>();
    for (const s of list) {
      const k = `${s.key}|${s.file}`;
      seen.add(k);
      let q = this.live.get(k);
      if (!q) {
        const g = c.createGain(),
          p = this.panner(s.ref ?? 4);
        g.gain.value = 0;
        g.connect(p).connect(this.out);
        q = { g, p, s: null, goal: 0, gone: 0 };
        this.live.set(k, q);
        const me = q;
        void this.buf(s.file)
          .then((b) => {
            if (this.live.get(k) !== me) return;
            const n = c.createBufferSource();
            n.buffer = b;
            n.loop = true;
            n.playbackRate.value = s.rate ?? 1;
            n.connect(g);
            n.start(0, Math.random() * b.duration);
            me.s = n;
          })
          .catch(() => {});
        if (p.positionX) {
          p.positionX.value = s.p.x;
          p.positionY.value = s.p.y;
          p.positionZ.value = s.p.z;
        }
      }
      q.gone = 0;
      this.place(q.p, s.p, t);
      if (Math.abs(q.goal - s.vol) > 0.01) {
        q.goal = s.vol;
        q.g.gain.setTargetAtTime(s.vol, t, 0.35);
      }
      if (s.rate !== undefined && q.s) q.s.playbackRate.setTargetAtTime(s.rate, t, 0.1);
    }
    for (const [k, q] of this.live)
      if (!seen.has(k)) {
        if (!q.gone) {
          q.gone = t;
          q.goal = 0;
          q.g.gain.setTargetAtTime(0, t, 0.35);
        } else if (t - q.gone > 2.5) this.drop(k, q);
      }
  }
  private drop(k: string, q: { g: GainNode; p: PannerNode; s: AudioBufferSourceNode | null }) {
    try {
      q.s?.stop();
    } catch {
      /* it had not begun */
    }
    q.g.disconnect();
    q.p.disconnect();
    this.live.delete(k);
  }
  private clear() {
    for (const [k, q] of [...this.live]) this.drop(k, q);
  }
  /** One short sound at one spot, after a moment if it is far away. */
  once(file: string, p: THREE.Vector3, vol: number, o: { rate?: number; ref?: number; wait?: number } = {}) {
    const c = this.c;
    if (!c || !this.on || !this.enabled) return;
    const at = p.clone();
    void this.buf(file)
      .then((b) => {
        const n = c.createBufferSource(),
          g = c.createGain(),
          q = this.panner(o.ref ?? 4),
          t = c.currentTime + (o.wait ?? 0);
        n.buffer = b;
        n.playbackRate.value = o.rate ?? 1;
        g.gain.value = vol;
        if (q.positionX) {
          q.positionX.value = at.x;
          q.positionY.value = at.y;
          q.positionZ.value = at.z;
        } else q.setPosition(at.x, at.y, at.z);
        n.connect(g).connect(q).connect(this.out);
        n.start(t);
        n.onended = () => q.disconnect();
      })
      .catch(() => {});
  }
}
/** Only a sound with one channel can be put at a place. */
function mono(c: AudioContext, a: AudioBuffer) {
  if (a.numberOfChannels === 1) return a;
  const m = c.createBuffer(1, a.length, a.sampleRate),
    d = m.getChannelData(0);
  for (let k = 0; k < a.numberOfChannels; k++) {
    const q = a.getChannelData(k);
    for (let i = 0; i < d.length; i++) d[i] += q[i] / a.numberOfChannels;
  }
  return m;
}
type Make = { secs: number; f: (d: Float32Array, sr: number) => void };
function made(c: AudioContext, m: Make) {
  const b = c.createBuffer(1, Math.round(m.secs * c.sampleRate), c.sampleRate),
    d = b.getChannelData(0);
  m.f(d, c.sampleRate);
  const n = Math.min(4000, d.length >> 3);
  for (let i = 0; i < n; i++) {
    const k = i / n;
    d[i] *= k;
    d[d.length - 1 - i] *= k;
  }
  return b;
}
/** A short tone that slides, with a soft start and end. */
const chirp = (
  d: Float32Array,
  sr: number,
  at: number,
  len: number,
  f0: number,
  f1: number,
  v: number,
  rough = 0,
) => {
  let ph = 0;
  const o = Math.round(at * sr),
    n = Math.round(len * sr);
  for (let i = 0; i < n && o + i < d.length; i++) {
    const k = i / n,
      f = f0 * (f1 / f0) ** k;
    ph += (f / sr) * 6.28318;
    const e = Math.sin(Math.PI * k) ** 0.7;
    d[o + i] +=
      (Math.sin(ph) + rough * Math.sin(ph * 2.01) * 0.5 + rough * Math.sin(ph * 3.02) * 0.33) * e * v;
  }
};
const wash = (d: Float32Array, a: number, v: number, m: (i: number) => number = () => 1) => {
  let y = 0;
  for (let i = 0; i < d.length; i++) {
    y += (Math.random() * 2 - 1 - y) * a;
    d[i] += y * v * m(i);
  }
};
const MADE: Record<string, Make> = {
  under: {
    secs: 6,
    f: (d, sr) => {
      wash(d, 0.012, 2.6, (i) => 0.7 + 0.3 * Math.sin((i / sr) * 1.05));
    },
  },
  bubbles: {
    secs: 2.2,
    f: (d, sr) => {
      for (let i = 0; i < 70; i++) {
        const f = 320 + Math.random() ** 2 * 1500;
        chirp(
          d,
          sr,
          Math.random() * 2,
          0.03 + Math.random() * 0.06,
          f,
          f * (1.2 + Math.random() * 0.5),
          0.13,
        );
      }
      wash(d, 0.05, 0.5);
    },
  },
  whale: {
    secs: 26,
    f: (d, sr) => {
      const L: [number, number, number, number, number][] = [
        [0.4, 2.6, 190, 430, 0.5],
        [3.4, 1.8, 420, 250, 0.7],
        [5.6, 0.5, 700, 1250, 0.2],
        [6.3, 0.5, 700, 1300, 0.2],
        [7.0, 0.5, 720, 1350, 0.2],
        [8.6, 3.4, 130, 95, 1],
        [12.6, 2.2, 260, 560, 0.4],
        [15.2, 1.6, 560, 300, 0.6],
        [17.2, 0.35, 900, 1500, 0.1],
        [17.7, 0.35, 900, 1560, 0.1],
        [18.2, 0.35, 900, 1620, 0.1],
        [19.6, 3.2, 170, 330, 0.8],
        [23.2, 2, 330, 150, 0.8],
      ];
      for (const [a, l, f, g, r] of L)
        for (const [w, v] of [
          [0, 0.34],
          [0.42, 0.12],
          [0.95, 0.06],
        ])
          chirp(d, sr, a + w, l, f, g, v, r);
    },
  },
  crackle: {
    secs: 4,
    f: (d, sr) => {
      for (let k = 0; k < 190; k++) {
        const o = Math.floor(Math.random() * (d.length - 400)),
          v = 0.1 + Math.random() ** 3 * 0.55;
        for (let i = 0; i < 90; i++) d[o + i] += (Math.random() * 2 - 1) * v * Math.exp(-i / 14);
      }
      void sr;
    },
  },
  creak: {
    secs: 14,
    f: (d, sr) => {
      for (const [a, l, f, g] of [
        [1, 1.7, 88, 64],
        [5.2, 0.9, 140, 170],
        [8.8, 2.4, 72, 58],
      ])
        chirp(d, sr, a, l, f, g, 0.42, 1.4);
    },
  },
  drip: {
    secs: 0.35,
    f: (d, sr) => {
      chirp(d, sr, 0, 0.05, 1500, 2300, 0.5);
      chirp(d, sr, 0.035, 0.16, 900, 1500, 0.35);
    },
  },
  wingbeat: {
    secs: 3,
    f: (d, sr) => {
      wash(
        d,
        0.2,
        0.7,
        (i) =>
          Math.max(0, Math.sin((i / sr) * 75)) ** 4 * (0.4 + 0.6 * Math.max(0, Math.sin((i / sr) * 2.1))),
      );
    },
  },
  roar: {
    secs: 7,
    f: (d, sr) => {
      let y = 0,
        z = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        y += (w - y) * 0.02;
        z += (w - z) * 0.09;
        const t = i / sr;
        d[i] =
          (y * 4.2 * (0.75 + 0.25 * Math.sin(t * 8.1) * Math.sin(t * 1.8)) +
            z * 0.9 * (0.6 + 0.4 * Math.sin(t * 3.59))) *
          0.8;
      }
    },
  },
  hail: {
    secs: 3,
    f: (d) => {
      for (let k = 0; k < 420; k++) {
        const o = Math.floor(Math.random() * (d.length - 700)),
          v = 0.08 + Math.random() ** 3 * 0.6,
          q = 10 + Math.random() * 30;
        for (let i = 0; i < 400; i++)
          d[o + i] +=
            Math.sin(i / (q * 0.35)) * v * Math.exp(-i / (q * 1.6)) * 0.6 +
            (Math.random() * 2 - 1) * v * Math.exp(-i / 9);
      }
    },
  },
  windmill: {
    secs: 4.2,
    f: (d, sr) => {
      for (const [a, f] of [
        [0.4, 620],
        [1.45, 560],
        [2.5, 640],
        [3.5, 540],
      ])
        chirp(d, sr, a, 0.42, f, f * 1.25, 0.16, 1.2);
    },
  },
  hum: {
    secs: 4,
    f: (d, sr) => {
      for (const f of [48, 96, 144]) {
        let ph = 0;
        for (let i = 0; i < d.length; i++) {
          ph += (f / sr) * 6.28318;
          d[i] += Math.sin(ph) * 0.16;
        }
      }
    },
  },
};
