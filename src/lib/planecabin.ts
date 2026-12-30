import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** What the instruments of the plane show. */
export interface CabinState {
  v: number;
  alt: number;
  pitch: number;
  roll: number;
  yaw: number;
  hour: number;
  bank: number;
  climb: number;
  night: number;
  rise: number;
  x: number;
  z: number;
  ground: number;
  sky: string;
  warm: number;
}
const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  PI = Math.PI;
const BELT = 0.7,
  Z0 = -1.5,
  Z1 = 1.15,
  wide = (z: number) => 0.67 - 0.07 * (1 - smoothstep(z, -1.5, -0.6)),
  top = (z: number) => 1.36 - 0.62 * Math.max(0, (-0.45 - z) / 1.05) ** 1.35;
/** A point of the cabin wall: z along the plane, v from the left sill over the roof to the right sill. */
const shell = (z: number, v: number, out = 0) => {
  const a = v * PI,
    c = Math.cos(a),
    s = Math.sin(a),
    W = wide(z) + out;
  return V(-W * Math.sign(c) * Math.abs(c) ** 0.6, BELT + (top(z) - BELT + out) * Math.max(0, s) ** 0.8, z);
};
/** The outlines of the windows, in z and v. */
const OPEN: [number, number][][] = (() => {
  const side: [number, number][] = [
      [-1.2, 0.035],
      [-0.4, 0.235],
      [0.42, 0.235],
      [0.58, 0.035],
    ],
    back: [number, number][] = [
      [0.72, 0.035],
      [0.6, 0.215],
      [0.95, 0.19],
      [1.02, 0.05],
    ],
    f = (p: [number, number][]) => p.map(([z, v]) => [z, 1 - v] as [number, number]);
  return [
    [
      [-1.47, 0.065],
      [-1.47, 0.935],
      [-0.5, 0.715],
      [-0.5, 0.285],
    ],
    side,
    f(side),
    back,
    f(back),
  ];
})();
/** Rounds the corners of an outline. */
function round(p: [number, number][], k: number) {
  const out: [number, number][] = [],
    n = p.length,
    L = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * 2),
    on = (a: [number, number], b: [number, number], d: number): [number, number] => {
      const t = Math.min(0.45, d / L(a, b));
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    };
  for (let i = 0; i < n; i++) {
    const c = p[i],
      a = on(c, p[(i + n - 1) % n], k),
      b = on(c, p[(i + 1) % n], k),
      e = on(p[(i + 1) % n], c, k);
    for (let q = 0; q <= 8; q++) {
      const t = q / 8,
        u = 1 - t;
      out.push([
        u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * c[1] + t * t * b[1],
      ]);
    }
    for (let q = 1; q < 14; q++) out.push([lerp(b[0], e[0], q / 14), lerp(b[1], e[1], q / 14)]);
  }
  return out;
}
const flat = (g: THREE.BufferGeometry) => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes))
      if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    return q;
  },
  join = (...g: THREE.BufferGeometry[]) => mergeGeometries(g.map(flat));
const box = (w: number, h: number, d: number, r = 0.012) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
/** A bent sheet from a function of two numbers. */
function sheet(f: (u: number, v: number) => THREE.Vector3, nu: number, nv: number) {
  const P: number[] = [],
    U: number[] = [],
    I: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv);
      P.push(p.x, p.y, p.z);
      U.push(i / nu, j / nv);
      if (i && j) {
        const a = j * (nu + 1) + i,
          b = a - nu - 1;
        I.push(b - 1, b, a, b - 1, a, a - 1);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
/** Fine grain, for leather and plastic. */
function grain(kind: 'leather' | 'cloth') {
  const S = 256,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  let a = 7;
  const r = () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
  if (kind === 'cloth') {
    for (let y = 0; y < S; y += 4)
      for (let x = 0; x < S; x += 4) {
        const k = ((x + y) / 4) % 2 ? 150 : 100,
          n = k + r() * 26 - 13;
        g.fillStyle = `rgb(${n},${n},${n})`;
        g.fillRect(x, y, 4, 3);
      }
  } else
    for (let i = 0; i < 2600; i++) {
      const x = r() * S,
        y = r() * S,
        q = 2 + r() * 3.4;
      for (const [dx, dy] of [
        [0, 0],
        [S, 0],
        [0, S],
        [-S, 0],
        [0, -S],
      ]) {
        g.beginPath();
        g.ellipse(x + dx, y + dy, q, q * (0.6 + r() * 0.5), r() * 3, 0, 7);
        g.fillStyle = 'rgba(190,190,190,.28)';
        g.fill();
        g.lineWidth = 0.8;
        g.strokeStyle = 'rgba(20,20,20,.55)';
        g.stroke();
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
const INK = '#f3eee4',
  HOT = '#ffb347',
  SKYB = ['#0f4fae', '#4f97e0'],
  SOIL = ['#8a5a2c', '#5b3818'];

/** The inside of the small plane: two seats, two glass screens, three round gauges, yokes and levers. */
export class PlaneCabin {
  group = new THREE.Group();
  eye = V(-0.26, 0.9, -0.02);
  private yokes: THREE.Group[] = [];
  private levers: THREE.Object3D[] = [];
  private ball!: THREE.Mesh;
  readonly flood = new THREE.PointLight(0xffc890, 0, 2.2, 1.7);
  private cs = document.createElement('canvas');
  private cm = document.createElement('canvas');
  private tm: THREE.CanvasTexture;
  private scrM: THREE.MeshBasicMaterial;
  private cg = document.createElement('canvas');
  private ts: THREE.CanvasTexture;
  private tg: THREE.CanvasTexture;
  private scr: THREE.MeshBasicMaterial;
  private gau: THREE.MeshStandardMaterial;
  private age = 9;
  private n = 0;
  private map: HTMLCanvasElement | null = null;
  private face: HTMLCanvasElement;
  private thr = 0.6;
  private lamps: THREE.MeshBasicMaterial;
  constructor() {
    const g = this.group,
      S = this.cs,
      G = this.cg;
    S.width = this.cm.width = 768;
    S.height = this.cm.height = 512;
    G.width = 768;
    G.height = 256;
    const tex = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      return t;
    };
    this.ts = tex(S);
    this.tm = tex(this.cm);
    this.tg = tex(G);
    const lea = grain('leather'),
      clo = grain('cloth');
    /** Light of the sky reaches the upper part of the cabin more than the floor. */
    const mat = (color: number, rough: number, metal = 0, bump?: THREE.Texture, k = 1, rep = 6) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
      if (bump) {
        const b = bump.clone();
        b.repeat.set(rep, rep);
        b.needsUpdate = true;
        m.bumpMap = b;
        m.bumpScale = k;
      }
      this.shade(m);
      return m;
    };
    const pad = mat(0x3d3732, 0.82, 0, lea, 1.4, 9),
      cream = mat(0xb9a88e, 0.9, 0, clo, 0.5, 14),
      dark = mat(0x33353a, 0.62, 0, lea, 0.4, 7),
      black = mat(0x191a1c, 0.5),
      steel = mat(0xb9bdc2, 0.34, 0.85),
      tan = mat(0xa9622f, 0.72, 0, lea, 1.6, 5),
      floor = mat(0x26272a, 0.98, 0, clo, 1, 10),
      carbon = mat(0x5a5e64, 0.55, 0.1, lea, 0.5, 12);
    const add = (q: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = g) => {
      const o = new THREE.Mesh(q, m);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
    // The wall with its windows, twice, so that the frames have a thickness
    const outs = OPEN.map((p) => round(p, 0.09));
    const skin = this.skin(outs);
    const wall = new THREE.MeshStandardMaterial({
      map: skin,
      alphaTest: 0.5,
      roughness: 0.92,
      side: THREE.DoubleSide,
      bumpMap: (() => {
        const b = clo.clone();
        b.repeat.set(20, 24);
        b.needsUpdate = true;
        return b;
      })(),
      bumpScale: 0.4,
    });
    this.shade(wall);
    const outer = new THREE.MeshStandardMaterial({
      map: skin,
      alphaTest: 0.5,
      roughness: 0.6,
      color: 0x4a4540,
      side: THREE.DoubleSide,
    });
    this.shade(outer);
    const S1 = (o: number) => sheet((u, v) => shell(lerp(Z0, Z1, u), v, o), 90, 90);
    add(S1(0), wall);
    add(S1(0.035), outer);
    // A soft frame around every window
    const tube = (o: number, r: number) =>
      join(
        ...outs.map(
          (l) =>
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3(
                l.map(([z, v]) => shell(z, v, o)),
                true,
              ),
              150,
              r,
              8,
              true,
            ),
        ),
      );
    add(tube(0.004, 0.0125), black);
    add(tube(0.034, 0.01), black);
    // Below the windows: doors with armrests, handles and pockets
    for (const s of [-1, 1]) {
      const door = sheet(
        (u, v) => {
          const z = lerp(-1.02, Z1, u),
            y = lerp(BELT + 0.002, -0.25, v);
          return V(s * (wide(z) - 0.03 * smoothstep(v, 0.02, 0.14) + 0.03 * smoothstep(v, 0.55, 1)), y, z);
        },
        30,
        16,
      );
      add(door, Object.assign(cream, { side: THREE.DoubleSide }));
      const x = (d: number) => s * (0.64 - d);
      add(
        join(
          box(0.075, 0.05, 0.62, 0.022).translate(x(0.045), 0.4, 0.06),
          box(0.026, 0.02, 1.4, 0.009).translate(x(0.004), BELT - 0.018, 0.02),
        ),
        pad,
      );
      add(box(0.02, 0.2, 0.74, 0.01).translate(x(0.02), 0.2, 0.06), tan);
      add(
        join(
          new THREE.CapsuleGeometry(0.008, 0.11, 6, 12).rotateX(PI / 2).translate(x(0.06), 0.53, -0.2),
          new THREE.CylinderGeometry(0.026, 0.026, 0.02, 24).rotateZ(PI / 2).translate(x(0.035), 0.53, -0.14),
        ),
        steel,
      );
    }
    // The top of the panel, with a stitched lip against reflections
    const prof = new THREE.CatmullRomCurve3([
        V(0, 0.728, -1.5),
        V(0, 0.742, -1.25),
        V(0, 0.738, -1.02),
        V(0, 0.722, -0.9),
        V(0, 0.7, -0.868),
        V(0, 0.676, -0.88),
        V(0, 0.668, -0.96),
      ]),
      lip = (x: number) => 0.055 * (1 - (x / 0.62) ** 2),
      hood = (u: number, v: number, up = 0) => {
        const p = prof.getPoint(v),
          x = lerp(-0.645, 0.645, u) * lerp(0.95, 1, v),
          e = Math.abs(x) / 0.645;
        return V(x, p.y + up - 0.05 * e ** 5, p.z + lip(x) * smoothstep(v, 0.2, 0.6));
      };
    add(
      sheet((u, v) => hood(u, v), 70, 40),
      Object.assign(pad, { side: THREE.DoubleSide }),
    );
    {
      const st = new THREE.InstancedMesh(
        new THREE.CapsuleGeometry(0.0012, 0.006, 3, 6).rotateZ(PI / 2),
        mat(0xd9762f, 0.7),
        176,
      );
      const q = new THREE.Matrix4();
      for (let i = 0; i < 176; i++) {
        const r = i % 2;
        q.makeTranslation(hood(0.012 + (0.976 * (i >> 1)) / 87, r ? 0.595 : 0.565, 0.0012));
        st.setMatrixAt(i, q);
      }
      g.add(st);
    }
    // The panel itself. It leans a little towards you.
    const dash = new THREE.Group();
    dash.position.set(0, 0.47, -0.895);
    dash.rotation.x = -0.2;
    g.add(dash);
    add(
      sheet(
        (u, v) => {
          const x = lerp(-0.635, 0.635, u);
          return V(x, lerp(0.225, -0.3, v), lip(x) - 0.012);
        },
        40,
        6,
      ),
      Object.assign(carbon, { side: THREE.DoubleSide }),
      dash,
    );
    this.scr = new THREE.MeshBasicMaterial({ map: this.ts });
    this.scrM = new THREE.MeshBasicMaterial({ map: this.tm });
    this.gau = new THREE.MeshStandardMaterial({
      color: 0x0c0c0c,
      roughness: 0.35,
      emissive: 0xffffff,
      emissiveMap: this.tg,
      emissiveIntensity: 1,
    });
    const SX = [-0.285, 0.215],
      SW = 0.375,
      SH = 0.25;
    SX.forEach((x, i) => {
      const z = lip(x) + 0.004,
        r = -x * 0.12,
        at = (q: THREE.BufferGeometry, d = 0) => q.translate(0, 0, d).rotateY(r).translate(x, 0.045, z);
      add(at(box(SW + 0.04, SH + 0.052, 0.022, 0.012)), black, dash);
      add(at(box(SW + 0.014, SH + 0.014, 0.008, 0.005), 0.0105), dark, dash);
      const p = new THREE.PlaneGeometry(SW, SH);
      add(at(p, 0.0156), i ? this.scrM : this.scr, dash).castShadow = false;
      const kn: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1])
        for (const y of [0.075, -0.075])
          kn.push(
            at(
              new THREE.CylinderGeometry(0.0085, 0.0105, 0.018, 20)
                .rotateX(PI / 2)
                .translate(s * (SW / 2 + 0.0115), y, 0),
              0.02,
            ),
          );
      for (let k = 0; k < 7; k++)
        kn.push(at(box(0.026, 0.0085, 0.006, 0.003).translate((k - 3) * 0.048, -SH / 2 - 0.0165, 0), 0.013));
      add(join(...kn), dark, dash);
    });
    // Three round gauges between the screens, as a reserve
    for (let i = 0; i < 3; i++) {
      const y = 0.142 - i * 0.097,
        x = -0.035,
        z = lip(x) + 0.002,
        c = new THREE.CircleGeometry(0.0385, 48),
        uv = c.getAttribute('uv');
      for (let k = 0; k < uv.count; k++) uv.setX(k, (uv.getX(k) + i) / 3);
      add(c.translate(x, y, z + 0.004), this.gau, dash);
      add(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.0375, 0.0),
            new THREE.Vector2(0.0385, 0.01),
            new THREE.Vector2(0.0425, 0.013),
            new THREE.Vector2(0.0465, 0.01),
            new THREE.Vector2(0.0475, 0),
          ],
          56,
        )
          .rotateX(PI / 2)
          .translate(x, y, z),
        black,
        dash,
      );
      const sc: THREE.BufferGeometry[] = [];
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        sc.push(
          new THREE.CylinderGeometry(0.0032, 0.0032, 0.004, 10)
            .rotateX(PI / 2)
            .translate(x + a * 0.0405, y + b * 0.0405, z + 0.002),
        );
      add(join(...sc), steel, dash);
    }
    // Switches with small guards, knobs and lamps in a row
    {
      const a: THREE.BufferGeometry[] = [],
        b: THREE.BufferGeometry[] = [],
        r: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 9; i++) {
        const x = -0.56 + i * 0.033,
          z = lip(x);
        a.push(
          new THREE.CylinderGeometry(0.0062, 0.0068, 0.005, 14).rotateX(PI / 2).translate(x, -0.165, z),
          new THREE.CapsuleGeometry(0.0026, 0.015, 4, 10)
            .rotateX(i % 4 === 1 ? 1.9 : 1.1)
            .translate(x, i % 4 === 1 ? -0.171 : -0.159, z + 0.01),
        );
        if (i % 4 === 1) r.push(box(0.018, 0.026, 0.012, 0.004).translate(x, -0.159, z + 0.022));
      }
      for (let i = 0; i < 6; i++) {
        const x = 0.17 + i * 0.055;
        b.push(
          new THREE.CylinderGeometry(0.0125, 0.0145, 0.022, 26)
            .rotateX(PI / 2)
            .translate(x, -0.165, lip(x) + 0.008),
          new THREE.CylinderGeometry(0.0175, 0.0175, 0.004, 26).rotateX(PI / 2).translate(x, -0.165, lip(x)),
        );
      }
      add(join(...a), steel, dash);
      add(join(...b), black, dash);
      add(join(...r), mat(0xc23a1c, 0.5), dash);
      this.lamps = new THREE.MeshBasicMaterial({ color: 0x57d07a });
      const l: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 4; i++)
        l.push(box(0.018, 0.007, 0.004, 0.002).translate(-0.075 + i * 0.026, 0.205, lip(-0.03) - 0.002));
      add(join(...l), this.lamps, dash);
    }
    {
      const v = new THREE.TorusGeometry(0.026, 0.004, 8, 32);
      add(join(...[-0.585, 0.585].map((x) => v.clone().translate(x, 0.1, lip(x)))), steel, dash);
      const fins: THREE.BufferGeometry[] = [];
      for (const x of [-0.585, 0.585])
        for (let i = -2; i < 3; i++)
          fins.push(
            new THREE.BoxGeometry(2 * Math.sqrt(0.024 ** 2 - (i * 0.0092) ** 2), 0.0022, 0.01)
              .rotateX(0.5)
              .translate(x, 0.1 + i * 0.0092, lip(x)),
          );
      add(join(...fins), black, dash);
    }
    // Two yokes. They move with the plane.
    const bow = (() => {
        const p = [
          V(-0.135, 0.075, 0.02),
          V(-0.142, 0.035, 0.012),
          V(-0.138, -0.01, 0.004),
          V(-0.105, -0.04, 0),
          V(-0.05, -0.038, 0),
          V(0, -0.03, 0),
          V(0.05, -0.038, 0),
          V(0.105, -0.04, 0),
          V(0.138, -0.01, 0.004),
          V(0.142, 0.035, 0.012),
          V(0.135, 0.075, 0.02),
        ];
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 80, 0.0145, 14);
      })(),
      grip = (s: number) =>
        new THREE.CapsuleGeometry(0.0185, 0.058, 8, 18)
          .rotateZ(s * 0.03)
          .rotateX(-0.2)
          .translate(s * 0.139, 0.042, 0.013);
    for (const s of [-1, 1]) {
      const y = new THREE.Group();
      y.position.set(s * 0.275 - (s > 0 ? -0.02 : 0.01), 0.375, -0.585);
      add(join(bow, box(0.085, 0.052, 0.034, 0.012).translate(0, -0.028, 0)), black, y);
      add(join(grip(-1), grip(1)), tan, y);
      add(
        join(
          new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 14)
            .rotateX(PI / 2)
            .translate(-0.139, 0.082, 0.03),
          new THREE.CylinderGeometry(0.0055, 0.0055, 0.006, 14).rotateX(PI / 2).translate(0.139, 0.082, 0.03),
        ),
        mat(0xd9531f, 0.5),
        y,
      );
      const arm = add(
        new THREE.CylinderGeometry(0.0125, 0.0125, 0.42, 20).rotateX(PI / 2).translate(0, -0.028, -0.21),
        steel,
        y,
      );
      arm.receiveShadow = true;
      g.add(y);
      this.yokes.push(y);
    }
    // Between the seats: throttle, propeller and mixture
    add(
      join(
        box(0.2, 0.44, 0.3, 0.03).rotateX(-0.42).translate(0, 0.03, -0.7),
        box(0.19, 0.2, 0.72, 0.03).translate(0, -0.08, -0.16),
      ),
      dark,
    );
    add(box(0.17, 0.1, 0.008, 0.02).rotateX(-1.0).translate(0, 0.235, -0.6), carbon);
    [
      [-0.045, 0x17181a],
      [0, 0x2458b8],
      [0.045, 0xc22b1c],
    ].forEach(([x, c]) => {
      const l = new THREE.Group();
      l.position.set(x, 0.2, -0.62);
      add(new THREE.BoxGeometry(0.008, 0.13, 0.014).translate(0, 0.065, 0), steel, l);
      add(
        new THREE.CapsuleGeometry(0.016, 0.014, 8, 18).rotateZ(PI / 2).translate(0, 0.14, 0),
        mat(c, 0.42),
        l,
      );
      g.add(l);
      this.levers.push(l);
    });
    // Seats, floor and the wall behind
    for (const s of [-1, 1]) {
      const x = s * 0.3;
      add(
        join(
          box(0.44, 0.13, 0.48, 0.05).rotateX(0.1).translate(x, 0.1, 0.08),
          box(0.09, 0.15, 0.46, 0.04)
            .rotateX(0.1)
            .translate(x - 0.2, 0.13, 0.09),
          box(0.09, 0.15, 0.46, 0.04)
            .rotateX(0.1)
            .translate(x + 0.2, 0.13, 0.09),
          box(0.44, 0.66, 0.13, 0.05).rotateX(0.24).translate(x, 0.48, 0.44),
          box(0.26, 0.17, 0.09, 0.04).rotateX(0.16).translate(x, 0.9, 0.55),
        ),
        tan,
      );
    }
    {
      const f = (w: number, d: number) => new THREE.PlaneGeometry(w, d);
      add(
        f(1.36, 2.6)
          .rotateX(-PI / 2)
          .translate(0, -0.25, -0.2),
        Object.assign(floor, { side: THREE.DoubleSide }),
      );
      add(f(1.36, 0.98).translate(0, 0.22, -1.03), dark);
      add(
        f(1.36, 1.7)
          .rotateY(PI)
          .translate(0, 0.55, Z1 - 0.01),
        cream,
      );
    }
    // A compass in liquid under the roof, and two sun visors
    {
      const c = new THREE.Group();
      c.position.set(0, 1.185, -0.6);
      add(
        join(
          box(0.062, 0.054, 0.05, 0.016),
          new THREE.CylinderGeometry(0.005, 0.005, 0.1, 10).translate(0, 0.06, 0),
        ),
        black,
        c,
      );
      this.face = document.createElement('canvas');
      this.face.width = 1024;
      this.face.height = 64;
      const x = this.face.getContext('2d')!;
      x.fillStyle = '#14161a';
      x.fillRect(0, 0, 1024, 64);
      x.fillStyle = x.strokeStyle = INK;
      x.font = '700 40px sans-serif';
      x.textAlign = 'center';
      for (let i = 0; i < 36; i++) {
        const X = (i / 36) * 1024;
        x.fillRect(X - 1.5, 0, 3, i % 3 ? 9 : 16);
        if (i % 3 === 0)
          for (const o of [0, 1024])
            x.fillText(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][i / 3], X + o, 56);
      }
      const t = tex(this.face);
      t.wrapS = THREE.RepeatWrapping;
      t.repeat.x = 0.26;
      this.ball = add(
        new THREE.PlaneGeometry(0.046, 0.022).translate(0, 0.002, 0.0265),
        new THREE.MeshBasicMaterial({ map: t }),
        c,
      );
      add(new THREE.BoxGeometry(0.0012, 0.024, 0.001).translate(0, 0.002, 0.0275), mat(0xff6a1f, 0.5), c);
      g.add(c);
      for (const s of [-1, 1])
        add(
          box(0.36, 0.115, 0.012, 0.006)
            .rotateX(1.25)
            .translate(s * 0.25, 1.275, -0.4),
          pad,
        );
    }
    this.flood.position.set(0, 1.2, -0.35);
    g.visible = false;
  }
  private shade(m: THREE.MeshStandardMaterial) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCab;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCab=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vCab;')
        .replace(
          '#include <aomap_fragment>',
          '#include <aomap_fragment>\nfloat cabAo=mix(.75,1.9,smoothstep(-.1,.85,vCab.y)); reflectedLight.indirectDiffuse*=cabAo; reflectedLight.indirectSpecular*=cabAo;',
        );
    };
  }
  /** The cloth of the wall, with seams, and holes where the windows are. */
  private skin(outs: [number, number][][]) {
    const c = document.createElement('canvas'),
      W = (c.width = 1024),
      H = (c.height = 1024),
      g = c.getContext('2d')!;
    const X = (z: number) => ((z - Z0) / (Z1 - Z0)) * W,
      Y = (v: number) => (1 - v) * H;
    g.fillStyle = '#b5a48b';
    g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, 'rgba(60,45,30,.35)');
    gr.addColorStop(0.28, 'rgba(255,240,215,.10)');
    gr.addColorStop(0.72, 'rgba(255,240,215,.10)');
    gr.addColorStop(1, 'rgba(60,45,30,.35)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(40,28,18,.55)';
    g.lineWidth = 2;
    for (const z of [-0.46, 0.1, 0.62]) {
      g.beginPath();
      g.moveTo(X(z), Y(0.76));
      g.lineTo(X(z), Y(0.24));
      g.stroke();
    }
    for (const v of [0.262, 0.738]) {
      g.beginPath();
      g.moveTo(X(-0.46), Y(v));
      g.lineTo(W, Y(v));
      g.stroke();
    }
    const path = (o: [number, number][]) => {
      g.beginPath();
      o.forEach(([z, v], i) => (i ? g.lineTo(X(z), Y(v)) : g.moveTo(X(z), Y(v))));
      g.closePath();
    };
    for (const o of outs) {
      path(o);
      g.lineWidth = 34;
      g.strokeStyle = '#2a2623';
      g.stroke();
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (const o of outs) {
      path(o);
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
    return t;
  }
  /** Draws the land from above once, for the moving map. `h` gives heights in km, mirrored at every edge. */
  chart(h: (u: number, v: number) => number, kind: number) {
    const N = 320,
      c = document.createElement('canvas');
    c.width = c.height = N * 2;
    const g = c.getContext('2d')!,
      I = g.createImageData(N * 2, N * 2),
      D = I.data,
      top3 = [1.3, 5, 0.7, 1.2][kind];
    const stops: [number, number[]][] =
      kind === 3
        ? [
            [0, [120, 88, 52]],
            [0.5, [160, 118, 70]],
            [1, [196, 156, 104]],
          ]
        : [
            [0, [38, 78, 44]],
            [0.35, [92, 112, 56]],
            [0.65, [128, 104, 72]],
            [1, [214, 214, 214]],
          ];
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++) {
        const a = h(i / N, j / N),
          k = clamp(a / top3, 0, 1);
        let r = 24,
          gg = 62,
          b = 104;
        if (a > 0.0005 || kind === 1 || kind === 3) {
          let q = 1;
          while (q < stops.length - 1 && stops[q][0] < k) q++;
          const [t0, c0] = stops[q - 1],
            [t1, c1] = stops[q],
            f = (k - t0) / (t1 - t0),
            sh = clamp(
              1 +
                (h(Math.min(1, (i + 1) / N), j / N) - h(Math.max(0, (i - 1) / N), j / N)) *
                  (kind === 2 ? 5 : 1.5),
              0.5,
              1.5,
            );
          r = lerp(c0[0], c1[0], f) * sh;
          gg = lerp(c0[1], c1[1], f) * sh;
          b = lerp(c0[2], c1[2], f) * sh;
        }
        for (const [x, y] of [
          [i, j],
          [2 * N - 1 - i, j],
          [i, 2 * N - 1 - j],
          [2 * N - 1 - i, 2 * N - 1 - j],
        ]) {
          const o = (y * N * 2 + x) * 4;
          D[o] = r;
          D[o + 1] = gg;
          D[o + 2] = b;
          D[o + 3] = 255;
        }
      }
    g.putImageData(I, 0, 0);
    this.map = c;
  }
  tick(dt: number, s: CabinState) {
    const run = clamp(0.35 + s.v * 2.2, 0, 1);
    this.thr += (run - this.thr) * (1 - Math.exp(-dt * 2));
    for (const y of this.yokes) {
      y.rotation.z = -s.bank * 0.75;
      y.position.z = -0.585 + s.climb * 0.045;
    }
    this.levers.forEach((l, i) => {
      l.rotation.x = 0.45 - (i ? 0.8 : this.thr * 1.1);
    });
    {
      const t = (this.ball.material as THREE.MeshBasicMaterial).map!;
      t.offset.x = ((((-s.yaw / (2 * PI)) % 1) + 1) % 1) - 0.13;
    }
    this.flood.intensity = s.night * 0.035;
    const k = lerp(1, 0.16, s.night);
    this.scr.color.setScalar(k);
    this.scrM.color.setScalar(k);
    this.gau.emissiveIntensity = lerp(0.85, 0.16, s.night);
    this.lamps.color.setRGB(0.2 * k, 0.85 * k, 0.4 * k);
    (this.ball.material as THREE.MeshBasicMaterial).color.setScalar(lerp(0.8, 0.12, s.night));
    if ((this.age += dt) < 0.032) return;
    this.age = 0;
    this.n++;
    const q = this.n < 3 ? this.n : this.n % 2 ? 1 : this.n % 4 ? 2 : 0;
    if (q === 1) {
      this.pfd(s);
      this.ts.needsUpdate = true;
    } else if (q === 2) {
      this.mfd(s);
      this.tm.needsUpdate = true;
    } else {
      this.gauges(s);
      this.tg.needsUpdate = true;
    }
  }
  /** Left screen: attitude, speed, height, rate of climb and compass. */
  private pfd(s: CabinState) {
    const g = this.cs.getContext('2d')!,
      W = 768,
      H = 512,
      cx = W / 2,
      cy = 214,
      px = 520;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.save();
    g.translate(cx, cy);
    g.rotate(s.roll);
    g.translate(0, s.pitch * px);
    let q = g.createLinearGradient(0, -520, 0, 0);
    q.addColorStop(0, SKYB[0]);
    q.addColorStop(1, SKYB[1]);
    g.fillStyle = q;
    g.fillRect(-900, -1500, 1800, 1500);
    q = g.createLinearGradient(0, 0, 0, 420);
    q.addColorStop(0, SOIL[0]);
    q.addColorStop(1, SOIL[1]);
    g.fillStyle = q;
    g.fillRect(-900, 0, 1800, 1500);
    g.fillStyle = '#fff';
    g.fillRect(-900, -1.5, 1800, 3);
    g.font = '600 17px sans-serif';
    g.textAlign = 'center';
    for (let d = -30; d <= 30; d += 5)
      if (d) {
        const y = -((d * PI) / 180) * px,
          w = d % 10 ? 34 : 74;
        g.fillRect(-w, y - 1, w * 2, 2);
        if (d % 10 === 0) for (const e of [-1, 1]) g.fillText(String(Math.abs(d)), e * (w + 20), y + 6);
      }
    g.restore();
    // Bank scale and the small plane
    g.save();
    g.translate(cx, cy);
    g.strokeStyle = g.fillStyle = '#fff';
    g.lineWidth = 2.5;
    for (const d of [-60, -45, -30, -20, -10, 10, 20, 30, 45, 60]) {
      const a = (d * PI) / 180 - PI / 2,
        L = d % 30 ? 10 : 20;
      g.beginPath();
      g.moveTo(Math.cos(a) * 168, Math.sin(a) * 168);
      g.lineTo(Math.cos(a) * (168 + L), Math.sin(a) * (168 + L));
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, 168, -PI * 0.835, -PI * 0.165);
    g.stroke();
    g.save();
    g.rotate(s.roll);
    g.beginPath();
    g.moveTo(0, -166);
    g.lineTo(-10, -148);
    g.lineTo(10, -148);
    g.fill();
    g.restore();
    g.strokeStyle = '#111';
    g.fillStyle = HOT;
    g.lineWidth = 2;
    for (const e of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(e * 96, 32);
      g.lineTo(e * 58, 32);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillRect(e > 0 ? 128 : -172, -4, 44, 8);
    }
    g.restore();
    const tape = (
      x: number,
      w: number,
      val: number,
      step: number,
      sub: number,
      k: number,
      right: boolean,
      col: (v: number) => string | null,
    ) => {
      g.fillStyle = 'rgba(12,14,18,.62)';
      g.fillRect(x, 44, w, 340);
      g.save();
      g.beginPath();
      g.rect(x, 44, w, 340);
      g.clip();
      const lo = Math.floor((val - 170 / k) / sub) * sub;
      for (let v = lo; v < val + 172 / k; v += sub) {
        const y = cy - (v - val) * k,
          big = Math.abs(v / step - Math.round(v / step)) < 1e-6;
        if (v < 0) continue;
        const c = col(v);
        if (c) {
          g.fillStyle = c;
          g.fillRect(right ? x : x + w - 7, y - sub * k, 7, sub * k + 1);
        }
        g.fillStyle = INK;
        g.fillRect(right ? x : x + w - (big ? 20 : 11), y - 1, big ? 20 : 11, 2);
        if (big) {
          g.font = '600 20px sans-serif';
          g.textAlign = right ? 'left' : 'right';
          g.fillText(v.toLocaleString('en'), right ? x + 26 : x + w - 26, y + 7);
        }
      }
      g.restore();
      g.fillStyle = '#07080a';
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.beginPath();
      g.rect(x - (right ? 0 : 4), cy - 24, w + 4, 48);
      g.fill();
      g.stroke();
      g.fillStyle = '#fff';
      g.font = '700 30px sans-serif';
      g.textAlign = 'center';
    };
    const kmh = Math.round(s.v * 3600),
      alt = Math.round(s.alt);
    tape(14, 104, kmh, 50, 10, 1.7, false, (v) =>
      v < 240 ? '#d8432b' : v < 700 ? '#3fbf62' : v < 900 ? '#e8b93a' : '#d8432b',
    );
    g.fillText(String(kmh), 64, cy + 11);
    tape(W - 134, 104, alt, 100, 20, 0.62, true, () => null);
    g.fillText(alt.toLocaleString('en'), W - 82, cy + 11);
    g.fillStyle = 'rgba(12,14,18,.62)';
    g.fillRect(W - 28, 84, 24, 260);
    g.fillStyle = '#5fe08a';
    const vs = clamp(s.rise / 30, -1, 1) * 122;
    g.fillRect(W - 26, vs > 0 ? cy - vs : cy, 20, Math.abs(vs));
    g.fillStyle = INK;
    for (let i = -2; i <= 2; i++) g.fillRect(W - 28, cy - i * 61 - 1, 9, 2);
    g.font = '600 15px sans-serif';
    g.textAlign = 'left';
    g.fillText('km/h', 16, 38);
    g.textAlign = 'right';
    g.fillText('metres', W - 32, 38);
    // Compass along the bottom
    g.save();
    g.translate(cx, 566);
    g.fillStyle = 'rgba(8,10,13,.86)';
    g.beginPath();
    g.arc(0, 0, 176, 0, 7);
    g.fill();
    g.strokeStyle = '#c9c5bb';
    g.lineWidth = 2;
    g.stroke();
    g.rotate(s.yaw);
    for (let i = 0; i < 72; i++) {
      g.save();
      g.rotate((i * PI) / 36);
      g.fillStyle = INK;
      g.fillRect(-1, -174, 2, i % 6 ? 9 : 17);
      if (i % 6 === 0) {
        g.font = '700 23px sans-serif';
        g.textAlign = 'center';
        g.fillText(['N', '3', '6', 'E', '12', '15', 'S', '21', '24', 'W', '30', '33'][i / 6], 0, -133);
      }
      g.restore();
    }
    g.restore();
    g.fillStyle = HOT;
    g.beginPath();
    g.moveTo(cx, 396);
    g.lineTo(cx - 9, 380);
    g.lineTo(cx + 9, 380);
    g.fill();
    const deg = Math.round(((((-s.yaw / PI) * 180) % 360) + 360) % 360);
    g.fillStyle = 'rgba(8,10,13,.86)';
    g.fillRect(14, 440, 150, 58);
    g.fillRect(W - 164, 440, 150, 58);
    g.fillStyle = '#aeb4ba';
    g.font = '600 15px sans-serif';
    g.textAlign = 'left';
    g.fillText('Heading', 26, 462);
    g.fillText('Above ground', W - 152, 462);
    g.fillStyle = '#7fe3ff';
    g.font = '700 24px sans-serif';
    g.fillText(`${String(deg).padStart(3, '0')}°`, 26, 488);
    const ag = Math.max(0, s.alt - s.ground);
    g.fillStyle = ag < 250 ? '#ff7a4a' : '#7fe3ff';
    g.fillText(`${(Math.round(ag / 10) * 10).toLocaleString('en')} m`, W - 152, 488);
    if (ag < 180) {
      g.fillStyle = '#d8331c';
      g.fillRect(cx - 88, 268, 176, 40);
      g.fillStyle = '#fff';
      g.font = '700 25px sans-serif';
      g.textAlign = 'center';
      g.fillText('PULL UP', cx, 297);
    }
    g.restore();
  }
  /** Right screen: a moving map of the land below, and the engine. */
  private mfd(s: CabinState) {
    const g = this.cm.getContext('2d')!,
      W = 768,
      H = 512;
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    g.fillStyle = '#0a0d11';
    g.fillRect(0, 0, W, H);
    const mw = 572,
      cx = W - mw / 2,
      cy = 330;
    g.save();
    g.beginPath();
    g.rect(W - mw, 0, mw, H);
    g.clip();
    g.translate(cx, cy);
    g.rotate(s.yaw);
    if (this.map) {
      const k = 640 / 192,
        z = 22 / k,
        P = 640,
        mod = (v: number) => (((v / 96 + 0.5) % 2) + 2) % 2,
        u = (mod(s.x) / 2) * P,
        v = (mod(s.z) / 2) * P;
      g.scale(z, z);
      g.imageSmoothingQuality = 'high';
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) g.drawImage(this.map, a * P - u, b * P - v);
    }
    g.restore();
    g.save();
    g.beginPath();
    g.rect(W - mw, 0, mw, H);
    g.clip();
    g.translate(cx, cy);
    g.strokeStyle = 'rgba(255,255,255,.55)';
    g.lineWidth = 1.5;
    g.fillStyle = '#fff';
    g.font = '600 16px sans-serif';
    g.textAlign = 'center';
    for (const r of [5, 10]) {
      g.beginPath();
      g.arc(0, 0, r * 22, 0, 7);
      g.stroke();
      g.fillText(`${r} km`, 0, -r * 22 - 7);
    }
    g.setLineDash([9, 8]);
    g.strokeStyle = '#ff6ad5';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -20);
    g.lineTo(0, -320);
    g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#fff';
    g.strokeStyle = '#111';
    g.lineWidth = 2;
    g.beginPath();
    for (const [i, [x, y]] of [
      [0, -20],
      [4, -8],
      [23, 3],
      [23, 8],
      [4, 4],
      [3, 14],
      [9, 19],
      [-9, 19],
      [-3, 14],
      [-4, 4],
      [-23, 8],
      [-23, 3],
      [-4, -8],
    ].entries())
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    g.closePath();
    g.fill();
    g.stroke();
    g.save();
    g.translate(mw / 2 - 40, -cy + 44);
    g.rotate(s.yaw);
    g.fillStyle = '#ff5a3c';
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(-8, 0);
    g.lineTo(8, 0);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.moveTo(0, 24);
    g.lineTo(-8, 0);
    g.lineTo(8, 0);
    g.fill();
    g.restore();
    g.restore();
    g.fillStyle = '#10141a';
    g.fillRect(0, 0, W - mw, H);
    g.fillStyle = '#2a3038';
    g.fillRect(W - mw - 2, 0, 2, H);
    const bar = (y: number, name: string, k: number, val: string) => {
      g.fillStyle = '#aeb4ba';
      g.font = '600 16px sans-serif';
      g.textAlign = 'left';
      g.fillText(name, 16, y);
      g.fillStyle = '#fff';
      g.font = '700 21px sans-serif';
      g.textAlign = 'right';
      g.fillText(val, 178, y + 25);
      g.fillStyle = '#2a3038';
      g.fillRect(16, y + 33, 162, 8);
      g.fillStyle = k > 0.92 ? '#e8b93a' : '#3fbf62';
      g.fillRect(16, y + 33, 162 * clamp(k, 0, 1), 8);
    };
    const rpm = 1500 + this.thr * 1000;
    bar(30, 'Engine', rpm / 2700, `${Math.round(rpm / 10) * 10} rpm`);
    bar(106, 'Oil', 0.66, '86 °C');
    bar(182, 'Air outside', clamp((s.warm + 50) / 90, 0, 1), `${Math.round(s.warm)} °C`.replace('-', '−'));
    bar(258, 'Battery', 0.78, '28.1 V');
    g.fillStyle = '#aeb4ba';
    g.font = '600 16px sans-serif';
    g.textAlign = 'left';
    g.fillText('Weather', 16, 356);
    g.fillText('Time', 16, 430);
    g.fillStyle = '#7fe3ff';
    g.font = '700 19px sans-serif';
    const w = s.sky.split(' '),
      a = w.slice(0, 2).join(' ');
    g.fillText(a, 16, 380);
    if (w[2]) g.fillText(w.slice(2).join(' '), 16, 402);
    g.font = '700 27px sans-serif';
    g.fillStyle = '#fff';
    g.fillText(
      `${String(Math.floor(s.hour)).padStart(2, '0')}:${String(Math.floor((s.hour % 1) * 60)).padStart(2, '0')}`,
      16,
      462,
    );
    g.restore();
  }
  /** The reserve: speed, horizon and height, as pilots had them for a hundred years. */
  private gauges(s: CabinState) {
    const g = this.cg.getContext('2d')!;
    g.fillStyle = '#060607';
    g.fillRect(0, 0, 768, 256);
    const dial = (i: number, n: number, name: string, a: number, short?: number) => {
      g.save();
      g.translate(128 + i * 256, 128);
      g.fillStyle = g.strokeStyle = INK;
      g.textAlign = 'center';
      g.font = '700 27px sans-serif';
      for (let k = 0; k < n * 2; k++) {
        g.save();
        g.rotate((k / (n * 2)) * 2 * PI);
        g.fillRect(-2, -118, 4, k % 2 ? 11 : 20);
        g.restore();
        if (k % 2 === 0) {
          const q = (k / (n * 2)) * 2 * PI;
          g.fillText(String(k / 2), Math.sin(q) * 80, -Math.cos(q) * 80 + 10);
        }
      }
      g.font = '600 18px sans-serif';
      g.fillStyle = '#b7b1a5';
      g.fillText(name, 0, 46);
      const hand = (r: number, L: number, w: number) => {
        g.save();
        g.rotate(r);
        g.fillStyle = INK;
        g.beginPath();
        g.moveTo(-w, 16);
        g.lineTo(-w * 0.4, -L);
        g.lineTo(w * 0.4, -L);
        g.lineTo(w, 16);
        g.fill();
        g.restore();
      };
      if (short !== undefined) hand(short, 56, 9);
      hand(a, 100, 6);
      g.fillStyle = '#2b2d31';
      g.beginPath();
      g.arc(0, 0, 13, 0, 7);
      g.fill();
      g.restore();
    };
    dial(0, 10, '100 km/h', ((s.v * 3600) / 1000) * 2 * PI);
    dial(2, 10, '100 m', ((s.alt % 1000) / 1000) * 2 * PI, ((s.alt % 10000) / 10000) * 2 * PI);
    g.save();
    g.translate(384, 128);
    g.beginPath();
    g.arc(0, 0, 122, 0, 7);
    g.clip();
    g.save();
    g.rotate(s.roll);
    g.translate(0, s.pitch * 190);
    g.fillStyle = '#2f77c4';
    g.fillRect(-300, -500, 600, 500);
    g.fillStyle = '#6e4522';
    g.fillRect(-300, 0, 600, 500);
    g.fillStyle = '#fff';
    g.fillRect(-300, -2, 600, 4);
    for (const d of [-2, -1, 1, 2]) g.fillRect(-(d % 2 ? 22 : 40), d * 33 - 1.5, d % 2 ? 44 : 80, 3);
    g.restore();
    g.fillStyle = HOT;
    g.fillRect(-82, -4, 52, 8);
    g.fillRect(30, -4, 52, 8);
    g.fillRect(-5, -5, 10, 10);
    g.restore();
  }
}
