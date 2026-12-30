import * as THREE from 'three';
import type { SkyView, Target } from '../stages/skyview';
import { RAD, fromEquatorial } from './astro';
import { FAST_NOISE } from './glsl';
import { noiseVolume } from './noisevolume';

const { clamp, smoothstep } = THREE.MathUtils,
  V = () => new THREE.Vector3();
/** Width of the lens or mirror and focal length in mm. */
export interface Scope {
  id: string;
  name: string;
  d: number;
  f: number;
  line: string;
  flip: number;
  fixed?: number;
  field?: number;
  air?: boolean;
}
export const SCOPES: Scope[] = [
  {
    id: 'eye',
    name: 'Your eyes',
    d: 7,
    f: 0,
    fixed: 1,
    field: 60,
    flip: 0,
    line: 'Seven millimetres wide in the dark, and always with you.',
  },
  {
    id: 'bino',
    name: 'Binoculars 10×50',
    d: 50,
    f: 0,
    fixed: 10,
    field: 6.5,
    flip: 0,
    line: 'The best first telescope of all. Wide and easy to hold.',
  },
  {
    id: 'galileo',
    name: 'Galileo, 1610',
    d: 37,
    f: 980,
    fixed: 20,
    field: 0.27,
    flip: 0,
    line: 'With this Galileo found four moons at Jupiter. See how small his view was.',
  },
  {
    id: 'small',
    name: 'Small, 70 mm',
    d: 70,
    f: 700,
    flip: 0,
    line: 'A first telescope. Rings of Saturn, craters, moons.',
  },
  {
    id: 'dob',
    name: 'Large, 200 mm',
    d: 200,
    f: 1200,
    flip: 1,
    line: 'A mirror as wide as a plate. The one that most hobby astronomers love.',
  },
  { id: 'big', name: 'Garden dome, 355 mm', d: 355, f: 3910, flip: 1, line: 'High power for planets.' },
  { id: 'obs', name: 'Observatory, 1 m', d: 1000, f: 8000, flip: 1, line: 'A small research telescope.' },
  {
    id: 'hubble',
    name: 'Hubble',
    d: 2400,
    f: 57600,
    flip: 0,
    air: true,
    line: 'No air in the way, so nothing shimmers. In truth nobody looks through it: it has cameras only.',
  },
];
export const EYEPIECES = [40, 25, 10, 5];
type Look = 'spiral' | 'edge' | 'ball' | 'open' | 'globe' | 'cloud' | 'shell' | 'cloudy';
/** Name, catalogue number, right ascension, declination, size in arcminutes, position angle, brightness, look, one line. */
export const TARGETS: [string, string, number, number, number, number, number, number, Look, string][] = [
  [
    'Andromeda Galaxy',
    'M31',
    10.68,
    41.27,
    178,
    63,
    35,
    3.4,
    'spiral',
    'Its light left when the first humans made stone tools. You can see it without any telescope.',
  ],
  [
    'Triangulum Galaxy',
    'M33',
    23.46,
    30.66,
    71,
    42,
    23,
    5.7,
    'spiral',
    'Large but faint. It needs a dark sky more than a large telescope.',
  ],
  [
    'Orion Nebula',
    'M42',
    83.82,
    -5.39,
    65,
    60,
    0,
    4.0,
    'cloud',
    'A cloud in which stars are being born. Four young ones, the Trapezium, light it up.',
  ],
  ['Pleiades', 'M45', 56.87, 24.12, 110, 110, 0, 1.6, 'open', 'The Seven Sisters. Best in binoculars.'],
  [
    'Beehive Cluster',
    'M44',
    130.1,
    19.67,
    95,
    95,
    0,
    3.7,
    'open',
    'Galileo counted 40 stars in this smudge.',
  ],
  [
    'Hercules Cluster',
    'M13',
    250.42,
    36.46,
    20,
    20,
    0,
    5.8,
    'globe',
    'Hundreds of thousands of old stars in a ball.',
  ],
  [
    'Great Sagittarius Cluster',
    'M22',
    279.1,
    -23.9,
    32,
    32,
    0,
    5.1,
    'globe',
    'One of the nearest balls of stars.',
  ],
  [
    'Messier 5',
    'M5',
    229.64,
    2.08,
    23,
    23,
    0,
    5.6,
    'globe',
    'One of the oldest clusters, about 12 billion years.',
  ],
  [
    'Messier 3',
    'M3',
    205.55,
    28.38,
    18,
    18,
    0,
    6.2,
    'globe',
    'Half a million stars, 34,000 light years away.',
  ],
  [
    'Messier 15',
    'M15',
    322.49,
    12.17,
    18,
    18,
    0,
    6.2,
    'globe',
    'So dense in the middle that a black hole may hide there.',
  ],
  ['Messier 4', 'M4', 245.9, -26.53, 26, 26, 0, 5.6, 'globe', 'Close to red Antares, and easy to find.'],
  ['47 Tucanae', 'NGC 104', 6.02, -72.08, 31, 31, 0, 4.0, 'globe', 'A jewel of the southern sky.'],
  [
    'Omega Centauri',
    'NGC 5139',
    201.69,
    -47.48,
    36,
    36,
    0,
    3.9,
    'globe',
    'Ten million stars, as wide in the sky as the Moon.',
  ],
  [
    'Ring Nebula',
    'M57',
    283.4,
    33.03,
    1.5,
    1.1,
    60,
    8.8,
    'shell',
    'The last breath of a star like the Sun. A tiny smoke ring.',
  ],
  [
    'Dumbbell Nebula',
    'M27',
    299.9,
    22.72,
    8,
    5.7,
    125,
    7.5,
    'shell',
    'Another dead star, larger and brighter.',
  ],
  [
    'Helix Nebula',
    'NGC 7293',
    337.41,
    -20.84,
    25,
    25,
    0,
    7.6,
    'shell',
    'The nearest bright one, but thin and pale.',
  ],
  [
    'Crab Nebula',
    'M1',
    83.63,
    22.01,
    6,
    4,
    125,
    8.4,
    'cloudy',
    'What is left of a star that people saw explode in 1054.',
  ],
  [
    'Lagoon Nebula',
    'M8',
    270.92,
    -24.38,
    90,
    40,
    100,
    5.8,
    'cloud',
    'A nursery of stars that eyes can just see.',
  ],
  ['Trifid Nebula', 'M20', 270.6, -23.03, 28, 28, 0, 6.3, 'cloud', 'Dark lanes split it in three.'],
  ['Swan Nebula', 'M17', 275.2, -16.18, 20, 15, 100, 6.0, 'cloud', 'It looks like a swan on a lake.'],
  ['Eagle Nebula', 'M16', 274.7, -13.8, 35, 28, 0, 6.0, 'cloud', 'The Pillars of Creation stand inside it.'],
  [
    'Carina Nebula',
    'NGC 3372',
    161.26,
    -59.87,
    120,
    120,
    0,
    3.0,
    'cloud',
    'Four times as wide as the Moon. Only southern skies show it.',
  ],
  [
    'Whirlpool Galaxy',
    'M51',
    202.47,
    47.2,
    11,
    7,
    163,
    8.4,
    'spiral',
    'The first galaxy whose arms were seen, in 1845, with a telescope 1.8 metres wide.',
  ],
  [
    'Bode’s Galaxy',
    'M81',
    148.89,
    69.07,
    27,
    14,
    157,
    6.9,
    'spiral',
    'Twelve million light years away, and still easy.',
  ],
  [
    'Cigar Galaxy',
    'M82',
    148.97,
    69.68,
    11,
    4.3,
    65,
    8.4,
    'edge',
    'Next to M81. A burst of new stars lights it up.',
  ],
  ['Pinwheel Galaxy', 'M101', 210.8, 54.35, 29, 27, 0, 7.9, 'spiral', 'Seen exactly from above. Very faint.'],
  ['Sombrero Galaxy', 'M104', 189.99, -11.62, 9, 4, 90, 8.0, 'edge', 'A bright hat with a dark brim.'],
  [
    'Virgo A',
    'M87',
    187.71,
    12.39,
    8,
    7,
    170,
    8.6,
    'ball',
    'In its middle is the first black hole that was ever pictured.',
  ],
  [
    'Sculptor Galaxy',
    'NGC 253',
    11.89,
    -25.29,
    27,
    7,
    52,
    7.1,
    'edge',
    'Long and dusty, a favourite of the south.',
  ],
  [
    'Centaurus A',
    'NGC 5128',
    201.37,
    -43.02,
    26,
    20,
    35,
    6.8,
    'ball',
    'It swallowed another galaxy not long ago.',
  ],
  [
    'Wild Duck Cluster',
    'M11',
    282.77,
    -6.27,
    14,
    14,
    0,
    5.8,
    'open',
    'Almost three thousand stars that belong together.',
  ],
  ['Ptolemy’s Cluster', 'M7', 268.46, -34.79, 80, 80, 0, 3.3, 'open', 'Known for 1,900 years.'],
  ['Butterfly Cluster', 'M6', 265.08, -32.25, 25, 25, 0, 4.2, 'open', 'The stars draw two wings.'],
  ['Messier 35', 'M35', 92.27, 24.33, 28, 28, 0, 5.1, 'open', 'At the feet of the Twins.'],
  ['Messier 37', 'M37', 88.07, 32.55, 24, 24, 0, 5.6, 'open', 'Like gold dust in a small telescope.'],
  [
    'Double Cluster',
    'NGC 869',
    35.1,
    57.13,
    60,
    30,
    90,
    3.7,
    'open',
    'Two clusters side by side, both young and blue.',
  ],
  [
    'Large Magellanic Cloud',
    'LMC',
    80.9,
    -69.76,
    645,
    550,
    170,
    0.9,
    'cloudy',
    'A small galaxy that falls towards ours.',
  ],
  [
    'Small Magellanic Cloud',
    'SMC',
    13.19,
    -72.83,
    320,
    185,
    45,
    2.7,
    'cloudy',
    'It looks like a piece of the Milky Way that broke off.',
  ],
];
/** Double stars: name, right ascension, declination, gap in arcseconds, angle, colour of each. */
export const DOUBLES: [string, number, number, number, number, number, number, string][] = [
  [
    'Albireo',
    292.68,
    27.96,
    34.6,
    54,
    0xffc36a,
    0x8fb8ff,
    'One golden star and one blue star. Many call it the prettiest pair in the sky.',
  ],
  ['Mizar', 200.98, 54.93, 14.4, 153, 0xe8f0ff, 0xe8f0ff, 'The first double star found with a telescope.'],
  ['Almach', 30.97, 42.33, 9.6, 63, 0xffb060, 0x9cc4ff, 'Orange and blue, close together.'],
  ['Castor', 113.65, 31.89, 5.4, 50, 0xf0f4ff, 0xf0f4ff, 'In truth six stars, bound by gravity.'],
  ['Cor Caroli', 194.0, 38.32, 19.3, 229, 0xf0f4ff, 0xfff0d8, 'The heart of King Charles.'],
];
const KIND: Record<Look, number> = {
  spiral: 0,
  edge: 1,
  ball: 2,
  open: 3,
  globe: 4,
  cloud: 5,
  shell: 6,
  cloudy: 7,
};

/** A telescope with real optics on top of the night sky: power, field, faintest star, sharpness and shaking air. */
export class Telescope {
  on = false;
  scope = SCOPES[4];
  eyepiece = 25;
  motor = true;
  flip = true;
  camera = false;
  expose = 30;
  seeing = 1.8;
  group = new THREE.Group();
  hold: THREE.Vector3 | null = null;
  blur = 0;
  private meshes: { t: (typeof TARGETS)[number]; dir: THREE.Vector3; m: THREE.Mesh }[] = [];
  private field: THREE.Points;
  private cell = '';
  private pairs: THREE.Points;
  private made = false;
  private shot = 0;
  constructor(private s: SkyView) {
    const pts = (n: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('c', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
      const p = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          transparent: true,
          blending: THREE.AdditiveBlending,
          uniforms: { uPx: { value: 1 }, uK: { value: 1 } },
          vertexShader:
            'attribute vec4 c; varying vec3 vC; uniform float uPx,uK; void main(){ vC=c.rgb*uK; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=c.a*uPx; }',
          fragmentShader:
            'varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*(exp(-r*r*12.)*2.2+exp(-r*4.)*.2)*step(r,1.),1.); }',
        }),
      );
      p.frustumCulled = false;
      p.renderOrder = -14;
      p.visible = false;
      this.group.add(p);
      return p;
    };
    this.field = pts(1400);
    this.pairs = pts(DOUBLES.length * 2);
    DOUBLES.forEach((d, i) => {
      const a = fromEquatorial(d[1], d[2]),
        n = fromEquatorial(d[1], d[2] + 0.01)
          .sub(a)
          .normalize(),
        e = new THREE.Vector3().crossVectors(n, a).normalize().negate(),
        g = (d[3] / 3600) * RAD,
        b = a
          .clone()
          .addScaledVector(n, Math.cos(d[4] * RAD) * g)
          .addScaledVector(e, Math.sin(d[4] * RAD) * g);
      const p = this.pairs.geometry.attributes.position as THREE.BufferAttribute,
        c = this.pairs.geometry.attributes.c as THREE.BufferAttribute,
        k = new THREE.Color(d[5]),
        q = new THREE.Color(d[6]);
      p.setXYZ(i * 2, a.x, a.y, a.z);
      p.setXYZ(i * 2 + 1, b.x, b.y, b.z);
      c.setXYZW(i * 2, k.r, k.g, k.b, 26);
      c.setXYZW(i * 2 + 1, q.r * 0.6, q.g * 0.6, q.b * 0.6, 19);
    });
  }
  private nz: THREE.Texture | null = null;
  ready(r: THREE.WebGLRenderer) {
    this.nz ??= noiseVolume(r);
  }
  private make() {
    if (this.made || !this.nz) return;
    this.made = true;
    for (const t of TARGETS) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          transparent: true,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            tNz: { value: this.nz },
            uKind: { value: KIND[t[8]] },
            uSeed: { value: (t[2] * 7.3) % 10 },
            uK: { value: 0 },
            uCol: { value: 0 },
            uAr: { value: t[5] / t[4] },
            uSharp: { value: 1 },
          },
          vertexShader:
            'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: NEB,
        }),
      );
      m.renderOrder = -13;
      m.frustumCulled = false;
      m.visible = false;
      this.group.add(m);
      const dir = fromEquatorial(t[2], t[3]),
        n = fromEquatorial(t[2], t[3] + 0.05)
          .sub(dir)
          .normalize(),
        e = V().crossVectors(n, dir).negate().normalize(),
        a = t[6] * RAD,
        y = n.clone().multiplyScalar(Math.cos(a)).addScaledVector(e, Math.sin(a)),
        z = dir.clone().negate(),
        x = V().crossVectors(y, z);
      m.position.copy(dir);
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      const w = Math.tan((t[4] / 120) * RAD) * (t[8] === 'open' || t[8] === 'globe' ? 1.1 : 1.35),
        h = (w * t[5]) / t[4];
      m.scale.set(h * (t[8] === 'cloud' ? 1.3 : 1.2), w * 1.2, 1);
      this.meshes.push({ t, dir, m });
    }
  }
  get power() {
    return this.scope.fixed ?? this.scope.f / this.eyepiece;
  }
  /** How much sky is in the round view, in degrees. */
  get wide() {
    return this.scope.field ?? 52 / this.power;
  }
  /** The faintest star, for this mirror and this sky. */
  get faintest() {
    const d = this.scope.id === 'eye' ? 6.3 : 2.4 + 5 * Math.log10(this.scope.d);
    return (
      d +
      (this.camera ? Math.min(5.5, 1.1 * Math.log2(1 + this.expose / 4)) * 0.8 : 0) -
      this.s.city * 2.6 * (this.scope.air ? 0 : 1)
    );
  }
  /** Smallest detail in arcseconds: the air or the size of the lens, whichever is worse. */
  get sharp() {
    const lens = 116 / this.scope.d;
    return this.scope.id === 'eye' ? 60 : Math.hypot(lens, this.scope.air ? 0 : this.seeing);
  }
  get text() {
    const p = this.power,
      w = this.wide;
    return `${this.scope.name}${this.scope.fixed ? '' : `, ${this.eyepiece} mm eyepiece`}. ${p < 10 ? p.toFixed(0) : Math.round(p)}×, ${w >= 1 ? `${w.toFixed(1)}°` : `${(w * 60).toFixed(0)}′`} of sky, stars down to ${this.faintest.toFixed(1)}`;
  }
  start(on: boolean) {
    this.on = on;
    this.shot = 0;
    this.hold = null;
    if (!on) {
      this.group.visible = false;
      this.blur = 0;
    }
  }
  /** Whether a thing can be seen with this telescope under this sky. */
  visible(t: (typeof TARGETS)[number]) {
    return this.glow(t) > 0.05;
  }
  private glow(t: (typeof TARGETS)[number]) {
    const sb =
        t[7] +
        2.5 * Math.log10(Math.max(0.5, t[4] * t[5])) +
        8.9 -
        (t[8] === 'open' ? 3 : t[8] === 'globe' ? 1.6 : 0),
      pupil = clamp(this.scope.d / this.power / 6, 0.12, 1),
      sky = 21.8 - this.s.city * 4.4 * (this.scope.air ? 0 : 1),
      seen = clamp((sky + 2.6 - sb) / 5, 0, 1) * (0.45 + 0.55 * pupil),
      reach = smoothstep(this.faintest - t[7], 1.2, 4.6);
    return seen * reach;
  }
  /** Called by the sky before it is drawn. Returns the width of view that the telescope wants. */
  update(dt: number, px: number) {
    if (!this.on) return;
    this.make();
    const s = this.s,
      g = this.group;
    g.visible = true;
    if (this.camera) this.shot = Math.min(1, this.shot + dt / 5);
    else this.shot = Math.max(0, this.shot - dt * 2);
    const cam = this.camera ? this.shot : 0,
      dark = 1 - s.day,
      half = this.wide * 0.6 * RAD,
      fwd = s.forward;
    for (const q of this.meshes) {
      const near = q.dir.angleTo(fwd) < half + (q.t[4] / 60) * RAD,
        k = near ? this.glow(q.t) : 0,
        m = q.m,
        u = (m.material as THREE.ShaderMaterial).uniforms,
        up = s.obs.up.dot(q.dir) > -0.01 || !s.ground;
      m.visible = near && up && (k > 0.004 || cam > 0) && dark > 0.05;
      if (!m.visible) continue;
      const e =
        Math.min(1.4, 0.22 * Math.log2(1 + this.expose)) *
        0.55 *
        cam *
        smoothstep(this.faintest + 3 - q.t[7], 0, 4);
      u.uK.value = (k * 0.55 + e * 0.9) * dark * (q.t[8] === 'open' && q.t[4] > 70 ? 0.28 : 1);
      u.uCol.value = Math.max(cam, q.t[8] === 'open' || q.t[8] === 'globe' ? 0.6 : 0.06);
      u.uSharp.value = clamp(this.scope.d / 160, 0.25, 1);
    }
    // Faint stars that the star list does not hold are filled in by number, not by place.
    const show = dark > 0.1 && this.wide < 8;
    this.field.visible = show;
    if (show) this.fill(fwd);
    const fu = (this.field.material as THREE.ShaderMaterial).uniforms;
    fu.uPx.value = px;
    fu.uK.value = dark;
    this.pairs.visible = this.wide < 2 && dark > 0.1;
    (this.pairs.material as THREE.ShaderMaterial).uniforms.uPx.value = px;
    const perPx = (s.scope * 3600) / innerHeight,
      wob = this.scope.air || this.scope.id === 'eye' ? 0 : 1;
    this.blur =
      this.scope.id === 'eye'
        ? 0
        : clamp(
            (this.sharp / perPx) *
              0.42 *
              (1 + 0.22 * wob * Math.sin(s.ms * 0.0071) * Math.sin(s.ms * 0.0113)),
            0,
            16,
          );
    if (this.blur < 0.5) this.blur = 0;
  }
  count = 0;
  private fill(f: THREE.Vector3) {
    const w = this.wide,
      lim = this.faintest,
      size = Math.max(0.06, w * 0.7),
      dec = Math.asin(clamp(f.y, -1, 1)) / RAD,
      ra = (Math.atan2(-f.z, f.x) / RAD + 360) % 360,
      key = `${Math.round((dec / size) * 2)}|${Math.round(((ra * Math.cos(dec * RAD)) / size) * 2)}|${size.toFixed(2)}|${lim.toFixed(1)}`;
    if (key === this.cell) return;
    this.cell = key;
    const p = this.field.geometry.attributes.position as THREE.BufferAttribute,
      c = this.field.geometry.attributes.c as THREE.BufferAttribute;
    let n = 0;
    const x = V(),
      G = 0.25,
      cd = Math.max(0.05, Math.cos(dec * RAD));
    // Same cells always give the same stars
    for (let i = Math.floor((dec - w) / G); i <= (dec + w) / G && n < 1390; i++)
      for (let j = Math.floor((ra - w / cd) / (G / cd)); j <= (ra + w / cd) / (G / cd) && n < 1390; j++) {
        let s = ((((i * 73856093) ^ (j * 19349663)) >>> 0) % 2147483646) + 1;
        const R = () => {
          s = (s * 16807) % 2147483647;
          return s / 2147483647;
        };
        R();
        const cnt = 10 ** (0.47 * Math.min(lim, 16.5) - 4.25) * G * G,
          k = Math.floor(cnt) + (R() < cnt % 1 ? 1 : 0);
        for (let q = 0; q < k && n < 1390; q++) {
          const m = lim + Math.log10(R() + 1e-4) / 0.47,
            b = clamp(10 ** (-0.17 * (m - lim + 5.5)) * 3.4, 0.12, 2.4),
            h = R();
          fromEquatorial((j + R()) * (G / cd), (i + R()) * G, x);
          if (m < 7.2) continue;
          p.setXYZ(n, x.x, x.y, x.z);
          c.setXYZW(n, b * (0.8 + h * 0.25), b * 0.9, b * (1.15 - h * 0.45), 5 + b * 7);
          n++;
        }
      }
    this.field.geometry.setDrawRange(0, n);
    this.count = n;
    p.needsUpdate = c.needsUpdate = true;
  }
  /** What is worth a look now, best first. */
  best(): { t: Target; alt: number; line: string; k: number }[] {
    const s = this.s,
      o = s.obs,
      L: { t: Target; alt: number; line: string; k: number }[] = [];
    for (const [id, name] of [
      ['moon', 'Moon'],
      ['jupiter', 'Jupiter'],
      ['saturn', 'Saturn'],
      ['venus', 'Venus'],
      ['mars', 'Mars'],
      ['mercury', 'Mercury'],
      ['uranus', 'Uranus'],
      ['neptune', 'Neptune'],
    ]) {
      const a = o.where(o.see(id).dir).alt;
      if (a > 6) L.push({ t: { kind: id === 'moon' ? 'moon' : 'planet', id, name }, alt: a, line: '', k: 3 });
    }
    if (s.day < 0.7) {
      for (const t of TARGETS) {
        const a = o.where(fromEquatorial(t[2], t[3])).alt;
        if (a > 12 && this.visible(t))
          L.push({
            t: { kind: 'tele', id: t[1], name: t[0] } as Target,
            alt: a,
            line: t[9],
            k: this.glow(t) + a / 200,
          });
      }
      if (this.power > 12)
        for (const d of DOUBLES) {
          const a = o.where(fromEquatorial(d[1], d[2])).alt;
          if (a > 12 && d[3] > this.sharp * 1.6)
            L.push({
              t: { kind: 'tele', id: d[0], name: d[0] } as Target,
              alt: a,
              line: d[7],
              k: 0.5 + a / 200,
            });
        }
    }
    return L.sort((a, b) => b.k - a.k);
  }
}
/** Direction of a thing from the telescope lists. */
export const teleDir = (id: string) => {
  const t = TARGETS.find((q) => q[1] === id);
  if (t) return fromEquatorial(t[2], t[3]);
  const d = DOUBLES.find((q) => q[0] === id);
  return d ? fromEquatorial(d[1], d[2]) : null;
};
export const teleOf = (id: string) => {
  const t = TARGETS.find((q) => q[1] === id);
  if (t)
    return {
      name: t[0],
      kind: `${{ spiral: 'Galaxy', edge: 'Galaxy', ball: 'Galaxy', open: 'Star cluster', globe: 'Ball of old stars', cloud: 'Cloud where stars are born', shell: 'Shell of a dead star', cloudy: t[1] === 'M1' ? 'Wreck of a star' : 'Small galaxy' }[t[8]]}, ${t[1]}`,
      line: t[9],
      mag: t[7],
      size: t[4],
    };
  const d = DOUBLES.find((q) => q[0] === id);
  return d ? { name: d[0], kind: 'Double star', line: d[7], mag: 0, size: d[3] / 60 } : null;
};
const NEB = `varying vec2 vP; uniform float uKind,uSeed,uK,uCol,uAr,uSharp; ${FAST_NOISE}
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031+uSeed*.01); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 stars(vec2 p,float n,float conc){ vec3 s=vec3(0.); for(int l=0;l<3;l++){ float f=n*(1.+float(l)*.9); vec2 g=p*f, i=floor(g); for(int a=-1;a<2;a++) for(int b=-1;b<2;b++){ vec2 c=i+vec2(a,b); vec2 o=vec2(h2(c+float(l)*17.),h2(c+31.7+float(l)*9.)); vec2 w=(c+o)/f; float r=length(w); float den=pow(max(1.-r,0.),conc); float on=step(h2(c+77.+float(l)*3.),den); float m=pow(h2(c+5.1),5.)+.08; vec2 q=g-c-o; s+=on*m*exp(-dot(q,q)*90.)*mix(vec3(.65,.78,1.),vec3(1.,.72,.45),step(.72,h2(c+2.2))); } } return s; }
void main(){ vec2 p=vP*1.0; float r=length(p); float edge=smoothstep(1.,.72,r); vec3 c=vec3(0.); float n=fbm(vec3(p*2.4,uSeed),5), a=atan(p.y,p.x);
  if(uKind<.5){ float arm=mix(.5,.5+.5*cos(a*2.-log(r+.04)*5.+uSeed),smoothstep(.06,.24,r)); float d=exp(-r*3.1)*(.35+.9*arm*arm*uSharp)*(1.+n*1.2); c=vec3(1.,.80,.55)*exp(-r*r*70.)*1.5+vec3(1.,.86,.7)*exp(-r*7.)*.6+mix(vec3(.9,.85,.8),vec3(.55,.70,1.),smoothstep(.1,.6,r))*d*.75+vec3(1.,.3,.45)*smoothstep(.35,.6,n+arm*.3)*exp(-r*3.)*.5*uCol; c*=1.-.6*smoothstep(.1,.4,fbm(vec3(p*5.,uSeed+3.),4)+arm*.2-.2)*smoothstep(.05,.25,r)*uSharp; }
  else if(uKind<1.5){ float d=exp(-r*3.4)*(1.+n*.5); c=vec3(1.,.85,.66)*d+vec3(1.,.8,.55)*exp(-r*r*40.); float lane=exp(-pow((p.x-.10)/.09,2.)); c*=1.-.75*lane*smoothstep(1.,.2,abs(p.y))*uSharp; }
  else if(uKind<2.5){ c=vec3(1.,.86,.66)*(exp(-r*4.5)*.8+exp(-r*r*60.)*1.2); if(uSeed>9.||uSeed<.0) c*=1.; }
  else if(uKind<3.5){ c=stars(p,5.,1.1)*2.6+(uSeed<5.5&&uSeed>4.9?vec3(.25,.45,1.)*smoothstep(-.1,.5,n)*exp(-r*2.)*.35*uCol:vec3(0.)); }
  else if(uKind<4.5){ c=vec3(1.,.86,.66)*(exp(-r*8.)*.75+exp(-r*3.8)*.14)+stars(p,15.,3.4)*1.6*uSharp+stars(p,7.,4.2)*1.3; }
  else if(uKind<5.5){ vec2 q=p+vec2(n,fbm(vec3(p*2.4+7.,uSeed),4))*.35; float f=fbm(vec3(q*3.2,uSeed+2.),5); float d=smoothstep(-.28,.55,f+.45-r*1.15)*(1.-r*.6); float dk=smoothstep(.05,.3,fbm(vec3(q*2.1,uSeed+8.),4)); c=mix(vec3(1.,.28,.36),vec3(.35,.62,1.),smoothstep(-.1,.4,fbm(vec3(p*1.3,uSeed+5.),3)))*d*(1.-dk*.75)*1.2+vec3(.9,1.,.85)*exp(-r*6.)*.6; c+=stars(p,4.,1.6)*1.4; }
  else if(uKind<6.5){ float q=exp(-pow((r-.62)/.15,2.)); c=mix(vec3(.2,.85,.85),vec3(1.,.35,.22),smoothstep(.50,.80,r))*q*(1.+n*.9)+vec3(.25,.6,.75)*exp(-r*2.6)*.35; c*=.7+.5*abs(sin(a+.4)); c+=vec3(1.)*exp(-r*r*2500.)*.6; }
  else { float f=fbm(vec3(p*3.,uSeed),5), fil=exp(-pow(fbm(vec3(p*4.+n,uSeed+4.),4)/.06,2.)); c=(vec3(.70,.78,1.)*exp(-r*2.4)*(.6+f)+vec3(1.,.45,.25)*fil*exp(-r*2.)*.7*uCol)*1.1; if(uKind>6.5&&uAr>.5) c+=stars(p,12.,1.9)*.5; }
  c*=edge*uK; float g=dot(c,vec3(.35,.5,.15)); c=mix(vec3(g*.85,g*.98,g*.94),c,uCol); gl_FragColor=vec4(max(c,0.),1.); }`;
