import * as THREE from 'three';
import type { MapWorld } from '../data/mapplaces';

const RAD = Math.PI / 180,
  clamp = THREE.MathUtils.clamp,
  lerp = THREE.MathUtils.lerp,
  smooth = THREE.MathUtils.smoothstep;

// --- the dive ----------------------------------------------------------------
/** Air at the ground in kg/m³, how fast it thins out, gravity, speed of sound, and where the jump begins. */
export const DIVES: Partial<
  Record<
    MapWorld,
    {
      rho: number;
      H: number;
      g: number;
      sound: number;
      from: number;
      engine: boolean;
      km: number;
      name: string;
    }
  >
> = {
  earth: {
    rho: 1.225,
    H: 7400,
    g: 9.81,
    sound: 300,
    from: 39000,
    engine: false,
    km: 6371,
    name: 'the edge of space',
  },
  moon: {
    rho: 0,
    H: 1,
    g: 1.62,
    sound: 0,
    from: 16000,
    engine: true,
    km: 1737.4,
    name: '16 km above the Moon',
  },
  mars: {
    rho: 0.02,
    H: 11100,
    g: 3.71,
    sound: 240,
    from: 45000,
    engine: true,
    km: 3389.5,
    name: '45 km above Mars',
  },
  mercury: {
    rho: 0,
    H: 1,
    g: 3.7,
    sound: 0,
    from: 20000,
    engine: true,
    km: 2439.7,
    name: '20 km above Mercury',
  },
  vesta: { rho: 0, H: 1, g: 0.25, sound: 0, from: 9000, engine: true, km: 262.7, name: '9 km above Vesta' },
};
export class Dive {
  h: number;
  v = 0;
  t = 0;
  chute = 0;
  open = false;
  fuel = 1;
  burning = false;
  landed = false;
  top = 0;
  warp = 1;
  east = 0;
  north = 0;
  ve = 0;
  vn = 0;
  pitch = 0.05;
  head: number;
  best = 0;
  private sway = 0;
  readonly w;
  readonly k: number;
  constructor(
    readonly world: MapWorld,
    readonly lat: number,
    readonly lon: number,
    head: number,
  ) {
    this.w = DIVES[world]!;
    this.h = this.w.from;
    this.head = head;
    this.k = 9.81 / (55 * 55 * 1.225);
    /* a person falling flat reaches 55 m/s near the ground */ const a = Math.random() * 6.28,
      off = this.w.from * 0.05;
    this.east = Math.cos(a) * off;
    this.north = Math.sin(a) * off;
  }
  /** Temperature of the air in °C, by the standard atmosphere. */
  get temp() {
    const k = this.h / 1000;
    return k < 11
      ? 15 - 6.5 * k
      : k < 20
        ? -56.5
        : k < 32
          ? -56.5 + (k - 20)
          : k < 47
            ? -44.5 + 2.8 * (k - 32)
            : -2.5;
  }
  get mach() {
    return this.w.sound
      ? this.v / (this.world === 'earth' ? 20.05 * Math.sqrt(this.temp + 273) : this.w.sound)
      : 0;
  }
  get off() {
    return Math.hypot(this.east, this.north);
  }
  pull() {
    if (!this.w.engine && !this.open && this.h < 12000) this.open = true;
  }
  step(dt: number, x: number, y: number, agl: number, fast: boolean) {
    if (this.landed) return;
    const w = this.w,
      high = this.open ? 1 : clamp(agl / (w.engine ? 2600 : 2200), 1, w.engine ? 5 : 6);
    this.warp += (high * (fast ? 2 : 1) - this.warp) * Math.min(1, dt * 2);
    const n = Math.max(1, Math.ceil((dt * this.warp) / 0.05)),
      s = (dt * this.warp) / n;
    if (!w.engine && !this.open && agl < 1500) this.open = true;
    if (this.open) this.chute = Math.min(1, this.chute + (dt * this.warp) / 3.2);
    for (let i = 0; i < n; i++) {
      const g = w.g * ((w.km * 1000) / (w.km * 1000 + this.h)) ** 2,
        rho = w.rho * Math.exp(-Math.max(this.h, 0) / w.H),
        k = this.k * (1 + this.chute * this.chute * 95) * rho;
      let a = g - k * this.v * Math.abs(this.v);
      if (w.engine && this.burning && this.fuel > 0) {
        a -= w.g * 3.4;
        this.fuel = Math.max(0, this.fuel - s / 62);
      }
      this.v = Math.max(w.engine ? -40 : 0, this.v + a * s);
      this.h -= this.v * s;
      this.t += s;
      // Leaning into the wind moves you sideways, and only where there is wind; a small engine does it elsewhere
      const push = w.engine
          ? 2.2 * w.g
          : Math.min(9, k * this.v * this.v * 0.55) * (this.chute > 0.5 ? 0.35 : 1),
        c = Math.cos(this.head),
        q = Math.sin(this.head),
        ax = (x * c + y * q) * push,
        ay = (-x * q + y * c) * push,
        dr = w.engine ? 0.1 : 0.16 + this.chute * 0.25;
      this.ve += (ax - this.ve * dr) * s;
      this.vn += (ay - this.vn * dr) * s;
      this.east += this.ve * s;
      this.north += this.vn * s;
    }
    this.top = Math.max(this.top, this.v);
    this.best = Math.max(this.best, this.mach);
    this.sway += dt * (this.open ? 1.3 : 6);
    this.pitch +=
      (lerp(0.3, this.open ? 0.86 : 0.62, smooth(this.h, 9000, 600)) + y * 0.16 - this.pitch) *
      Math.min(1, dt * 1.4);
  }
  /** Small movements of the head: shaking in the wind, swinging under the parachute. */
  shake() {
    const q = this.w.engine
      ? this.burning && this.fuel > 0
        ? 0.002
        : 0
      : this.open
        ? 0
        : Math.min(0.004, (this.w.rho * Math.exp(-this.h / this.w.H) * this.v * this.v) / 9e5);
    return {
      a: (Math.random() - 0.5) * q + (this.open ? Math.sin(this.sway) * 0.05 * this.chute : 0),
      b: (Math.random() - 0.5) * q + (this.open ? Math.cos(this.sway * 0.8) * 0.03 * this.chute : 0),
    };
  }
}

// --- an impact ----------------------------------------------------------------
export interface Hit {
  size: number;
  mt: number;
  burst: number;
  crater: number;
  fire: number;
  heavy: number;
  glass: number;
  every: string;
}
/** What a stony asteroid would do, by simple scaling laws (Collins and others, 2005; weapon tests for the blast). Sizes in metres, reach in km. */
export function impact(size: number, g = 9.81, air = true): Hit {
  const v = 19000,
    rho = 3000,
    m = rho * (Math.PI / 6) * size ** 3,
    E = 0.5 * m * v * v,
    mt = E / 4.184e15,
    burst = air && size < 150 ? clamp(38 - 11.5 * Math.log(size / 10), 0, 60) : 0,
    tr =
      1.161 * (rho / 2500) ** (1 / 3) * size ** 0.78 * v ** 0.44 * g ** -0.22 * Math.sin(45 * RAD) ** (1 / 3),
    crater = burst > 2 ? 0 : tr < 2560 ? (tr * 1.25) / 1000 : (1.17 * (tr / 1000) ** 1.13) / 3.2 ** 0.13,
    kt = mt * 1000,
    cut = (r: number) => Math.sqrt(Math.max(0, r * r - burst * burst)),
    c = kt ** (1 / 3);
  return {
    size,
    mt,
    burst,
    crater,
    fire: air ? Math.min(2500, cut((burst > 2 ? 0.22 : 0.075) * kt ** 0.41)) : 0,
    heavy: air ? Math.min(2500, cut(0.71 * c)) : 0,
    glass: air ? Math.min(6000, cut(4.6 * c)) : 0,
    every:
      size < 15
        ? 'every few years'
        : size < 30
          ? 'about once in 50 to 100 years'
          : size < 70
            ? 'about once in 1,000 years'
            : size < 200
              ? 'about once in 10,000 to 20,000 years'
              : size < 700
                ? 'about once in 100,000 years'
                : size < 3000
                  ? 'about once in a million years'
                  : 'about once in 100 million years',
  };
}

// --- things put over the ground at true size ------------------------------------
export interface Guest {
  id: string;
  name: string;
  km: number;
  note: string;
  shape: [number, number, number];
  look: 'rock' | 'ice' | 'red' | 'star' | 'hole' | 'moon';
}
export const GUESTS: Guest[] = [
  {
    id: 'dimorphos',
    name: 'Dimorphos',
    km: 0.151,
    note: 'The little moon of an asteroid that the DART probe hit in 2022, to see if we could push one away. It worked.',
    shape: [1.12, 0.73, 1.1],
    look: 'rock',
  },
  {
    id: 'bennu',
    name: 'Asteroid Bennu',
    km: 0.49,
    note: 'OSIRIS-REx brought 122 grams of it home in 2023.',
    shape: [1, 0.9, 1],
    look: 'rock',
  },
  {
    id: 'comet67p',
    name: 'Comet 67P',
    km: 4.1,
    note: 'The probe Philae landed on this lump of ice and dust in 2014.',
    shape: [1, 0.62, 0.72],
    look: 'ice',
  },
  {
    id: 'killer',
    name: 'The dinosaur asteroid',
    km: 11,
    note: 'About as wide as Mount Everest is high. It ended the age of the dinosaurs 66 million years ago.',
    shape: [1, 0.9, 0.95],
    look: 'rock',
  },
  {
    id: 'deimos',
    name: 'Deimos, a moon of Mars',
    km: 12.4,
    note: 'The smaller moon of Mars. You could throw a ball off it.',
    shape: [1.2, 0.82, 0.98],
    look: 'moon',
  },
  {
    id: 'neutron',
    name: 'A neutron star',
    km: 23,
    note: 'It holds more than the whole Sun. If it really hung here, nothing of Earth would be left.',
    shape: [1, 1, 1],
    look: 'star',
  },
  {
    id: 'phobos',
    name: 'Phobos, a moon of Mars',
    km: 22.5,
    note: 'It falls towards Mars and will break into a ring in about 50 million years.',
    shape: [1.2, 0.81, 1],
    look: 'red',
  },
  {
    id: 'hole',
    name: 'A black hole of 5 Suns',
    km: 30,
    note: 'Everything inside this ball is lost. A black hole as heavy as Earth would be the size of a cherry.',
    shape: [1, 1, 1],
    look: 'hole',
  },
];
const NOISE = `float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); } float fb(vec3 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
float bowl(vec3 p){ vec3 i=floor(p); float s=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 c=i+vec3(x,y,z); float h=h3(c+3.); float r=.16+.42*h*h, d=length(p-c-.5-.35*(vec3(h,h3(c+9.),h3(c+17.))-.5))/r; if(d<1.6) s+=r*(d<1.?(d*d-1.)*.5+.16*smoothstep(.6,1.,d):.16*exp(-(d-1.)*5.)); } return s; }`;
/** One such thing, as a mesh of radius 1. */
export function guestMesh(g: Guest, sun: { value: THREE.Vector3 }): THREE.Mesh {
  const K = { rock: 0, ice: 1, red: 2, moon: 3, star: 4, hole: 5 }[g.look],
    smoothBall = K > 3;
  const m = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, smoothBall ? 24 : 60),
    new THREE.ShaderMaterial({
      uniforms: {
        uSun: sun,
        uTime: { value: 0 },
        uK: { value: K },
        uS: { value: new THREE.Vector3(...g.shape) },
      },
      vertexShader: `uniform float uK; uniform vec3 uS; varying vec3 vP,vN,vV; ${NOISE} float relief(vec3 p){ return (fb(p*1.6+uK*7.)-.5)*.42+bowl(p*1.7+uK)*.30+bowl(p*4.1)*.12; } void main(){ vP=position; vec3 p=position; if(uK<3.5) p*=1.+relief(p); p*=uS; vec4 w=modelMatrix*vec4(p,1.); vV=w.xyz; vN=normalize(mat3(modelMatrix)*(position/uS)); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `uniform float uK,uTime; uniform vec3 uSun; varying vec3 vP,vN,vV; ${NOISE} float relief(vec3 p){ return (fb(p*1.6+uK*7.)-.5)*.42+bowl(p*1.7+uK)*.30+bowl(p*4.1)*.12+bowl(p*11.)*.045+bowl(p*27.)*.016+(fb(p*19.)-.5)*.03; } void main(){ vec3 V=normalize(-vV), N=normalize(vN), P=normalize(vP); if(uK>4.5){ float mu=max(dot(N,V),0.); gl_FragColor=vec4(vec3(1.,.72,.42)*pow(1.-mu,9.)*2.6,1.); return; } if(uK>3.5){ float mu=max(dot(N,V),0.), f=fb(P*4.+uTime*.05); gl_FragColor=vec4(vec3(.62,.80,1.)*(1.1+1.5*f)*(.5+.5*mu)+vec3(.6,.8,1.)*pow(1.-mu,2.)*1.4,1.); return; }
      float e=.004, h0=relief(P); vec3 g=vec3(relief(P+vec3(e,0.,0.))-h0,relief(P+vec3(0.,e,0.))-h0,relief(P+vec3(0.,0.,e))-h0)/e; g-=P*dot(P,g); vec3 n=normalize(N-g*.9); float l=max(dot(n,uSun),0.)*smoothstep(-.1,.15,dot(N,uSun)); vec3 c=uK<.5?vec3(.24,.22,.205):uK<1.5?vec3(.20,.19,.185):uK<2.5?vec3(.30,.235,.19):vec3(.38,.33,.28); c*=.75+.7*fb(P*7.)+clamp(h0,-.2,.2); gl_FragColor=vec4(c*(l*2.2+.10+.10*max(-n.y,0.)),1.); }`,
    }),
  );
  m.frustumCulled = false;
  return m;
}
