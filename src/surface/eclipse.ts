import * as THREE from 'three';
import { Observer } from '../lib/ephem';

/** Total eclipses of the Sun that really cross places you can stand in here. Found by calculating every new Moon from 1950 to 2101 for each of them. */
export interface Eclipse {
  world: string;
  at: string;
  year: number;
  name: string;
  line: string;
  past: boolean;
}
export const ECLIPSES: Eclipse[] = [
  {
    world: 'coxs',
    at: '1980-02-16T10:30:00Z',
    year: 1980,
    name: 'Cox’s Bazar',
    line: 'On 16 February 1980 the shadow of the Moon crossed the Bay of Bengal and came ashore here, late in the afternoon.',
    past: true,
  },
  {
    world: 'rapanui',
    at: '2010-07-11T20:11:00Z',
    year: 2010,
    name: 'Easter Island',
    line: 'On 11 July 2010 almost the only land under the shadow was this island. Thousands of people came to stand beside the statues.',
    past: true,
  },
  {
    world: 'kilauea',
    at: '1991-07-11T17:30:00Z',
    year: 1991,
    name: 'Hawaii',
    line: 'On 11 July 1991 the shadow reached Hawaii just after breakfast. Clouds hid it from many. Here the sky is clear.',
    past: true,
  },
  {
    world: 'lavender',
    at: '1961-02-15T07:31:00Z',
    year: 1961,
    name: 'Provence',
    line: 'On 15 February 1961 the Sun went dark over the south of France, soon after it had risen. (It was winter then. The lavender only blooms like this in July.)',
    past: true,
  },
  {
    world: 'greatwall',
    at: '2035-09-02T00:35:00Z',
    year: 2035,
    name: 'Great Wall of China',
    line: 'On 2 September 2035 the shadow will pass over Beijing and the Great Wall, in the morning.',
    past: false,
  },
  {
    world: 'cape',
    at: '2045-08-12T17:35:00Z',
    year: 2045,
    name: 'Cape Canaveral',
    line: 'On 12 August 2045 the longest eclipse that the United States have had for centuries will cross the launch pads of Florida.',
    past: false,
  },
  {
    world: 'paris',
    at: '2081-09-03T07:39:00Z',
    year: 2081,
    name: 'Paris',
    line: 'On 3 September 2081 Paris will lie under the shadow, on a late summer morning.',
    past: false,
  },
];
export const eclipseAt = (world: string) => ECLIPSES.find((e) => e.world === world);

const RAD = Math.PI / 180,
  clamp = THREE.MathUtils.clamp,
  smoothstep = THREE.MathUtils.smoothstep;
/** Sun and Moon as they really stood, or will stand, over one place, and what is left of the light. */
export class Shadow {
  readonly sun = new THREE.Vector3();
  readonly moon = new THREE.Vector3();
  sunR = 0.00465;
  moonR = 0.00465;
  /** Part of the Sun that still shines, 0 to 1. */ light = 1;
  /** 1 while the Sun is fully covered. */ total = 0;
  max = 0;
  from = 0;
  to = 0;
  private o = new Observer();
  constructor(
    readonly def: Eclipse,
    lat: number,
    lon: number,
  ) {
    this.o.lat = lat * RAD;
    this.o.lon = lon * RAD;
    const t0 = Date.parse(def.at);
    let best = 9;
    for (let s = -900; s <= 900; s += 2) {
      this.at(t0 + s * 1000);
      const a = this.sun.angleTo(this.moon);
      if (a < best) {
        best = a;
        this.max = t0 + s * 1000;
      }
    }
    this.from = this.to = this.max;
    for (let s = 0; s < 420; s++) {
      this.at(this.max - s * 1000);
      if (this.light > 0) break;
      this.from = this.max - s * 1000;
    }
    for (let s = 0; s < 420; s++) {
      this.at(this.max + s * 1000);
      if (this.light > 0) break;
      this.to = this.max + s * 1000;
    }
  }
  get secs() {
    return Math.round((this.to - this.from) / 1000);
  }
  /** Directions with x to the east, y up and z to the south. */
  at(ms: number) {
    const o = this.o.at(ms),
      s = o.see('sun'),
      m = o.see('moon'),
      put = (d: THREE.Vector3, v: THREE.Vector3) =>
        v.set(d.dot(o.east), d.dot(o.up), -d.dot(o.north)).normalize();
    put(s.dir as THREE.Vector3, this.sun);
    put(m.dir as THREE.Vector3, this.moon);
    const R = (this.sunR = 695700 / s.km),
      r = (this.moonR = 1737.4 / m.km),
      d = this.sun.distanceTo(this.moon);
    let cover = 0;
    if (d < Math.abs(R - r)) cover = r >= R ? 1 : (r / R) ** 2;
    else if (d < R + r) {
      const a = Math.acos(clamp((d * d + R * R - r * r) / (2 * d * R), -1, 1)),
        b = Math.acos(clamp((d * d + r * r - R * R) / (2 * d * r), -1, 1));
      cover = (R * R * (a - Math.sin(2 * a) / 2) + r * r * (b - Math.sin(2 * b) / 2)) / (Math.PI * R * R);
    }
    this.light = 1 - cover;
    this.total = 1 - smoothstep(this.light, 0, 0.004);
    return this;
  }
  /** How fast the clock runs: quickly through the long partial phase, slowly through the minutes that matter. */
  pace(ms: number) {
    const e = ms < this.from ? (this.from - ms) / 1000 : ms > this.to ? (ms - this.to) / 1000 : 0;
    return e > 200 ? 60 : e > 60 ? 20 : e > 14 ? 6 : 2.5;
  }
}
