import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FlightDeck, type Outside, type Panel } from './cockpit';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  PI = Math.PI,
  RAD = PI / 180;
type P2 = [number, number];
/** The room is a rounded shell around this point. */
const MID = V(0, 0.08, 0.12),
  SIZE = [1.32, 0.98, 1.55],
  SQ = 2.7;
const wall = (az: number, el: number, out = 0) => {
  const x = Math.sin(az * RAD) * Math.cos(el * RAD),
    y = Math.sin(el * RAD),
    z = -Math.cos(az * RAD) * Math.cos(el * RAD),
    k =
      (Math.abs(x / SIZE[0]) ** SQ + Math.abs(y / SIZE[1]) ** SQ + Math.abs(z / SIZE[2]) ** SQ) ** (-1 / SQ) +
      out;
  return V(x * k, y * k, z * k).add(MID);
};
/** Windows, as corners in degrees to the side and up. */
const PANES: P2[][] = [
  [
    [-31, -9],
    [31, -9],
    [27, 31],
    [-27, 31],
  ],
  [
    [35.5, -9],
    [84, -7],
    [78, 27],
    [31.5, 31],
  ],
  [
    [-84, -7],
    [-35.5, -9],
    [-31.5, 31],
    [-78, 27],
  ],
  [
    [-34, 40],
    [34, 40],
    [46, 62],
    [-46, 62],
  ],
];
function soft(p: P2[], k: number): P2[] {
  const out: P2[] = [],
    n = p.length,
    on = (a: P2, b: P2): P2 => {
      const L = Math.hypot(a[0] - b[0], a[1] - b[1]),
        t = Math.min(0.45, k / L);
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    };
  for (let i = 0; i < n; i++) {
    const c = p[i],
      a = on(c, p[(i + n - 1) % n]),
      b = on(c, p[(i + 1) % n]),
      e = on(p[(i + 1) % n], c);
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
function sheet(f: (u: number, v: number) => THREE.Vector3, nu: number, nv: number) {
  const P: number[] = [],
    U: number[] = [],
    I: number[] = [];
  for (let j = 0; j <= nv; j++)
    for (let i = 0; i <= nu; i++) {
      const p = f(i / nu, j / nv);
      P.push(p.x, p.y, p.z);
      U.push(i / nu, 1 - j / nv);
      if (i && j) {
        const a = j * (nu + 1) + i,
          b = a - nu - 1;
        I.push(b - 1, a, b, b - 1, a - 1, a);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
/** The desk in front of you goes around in an arc. a: degrees to the side, r: how far away, y: height. */
const arc = (a: number, r: number, y: number) =>
  V(Math.sin(a * RAD) * r * 1.02, y, 0.1 - Math.cos(a * RAD) * r);
const INK = '#eef3f6',
  DIM = 'rgba(214,226,234,.62)',
  HOT = '#ffab5e',
  COOL = '#6fd6ff',
  GOOD = '#6ee7a4';
const SW = 768,
  SH = 448;

/** The newest cabin: wide windows around you, white walls with bands of light, three curved screens and a pane of glass that shows the way. */
export class StarDeck extends FlightDeck {
  private hud = document.createElement('canvas');
  private hudT!: THREE.CanvasTexture;
  private pane!: THREE.Mesh;
  private bands: THREE.MeshBasicMaterial[] = [];
  private scr: THREE.MeshBasicMaterial[] = [];
  private cvs: HTMLCanvasElement[] = [];
  private texs: THREE.CanvasTexture[] = [];
  private turnOf = 0;
  private lampA = new THREE.PointLight(0xffe6c8, 1, 5, 1.6);
  private lampB = new THREE.PointLight(0xbfe0ff, 0.6, 4, 1.7);
  private hold = new THREE.Group();
  private pushL = new THREE.Group();
  private hist: number[] = [];
  private sayAt = '';
  load(r: THREE.WebGLRenderer) {
    return (this.asked ??= (async () => {
      this.room();
      await new Promise((q) => setTimeout(q));
      this.furnish();
      this.openings(r);
      this.ready = true;
    })());
  }
  private room() {
    const S = this.scene;
    this.cv.width = this.cv.height = 1;
    this.tex.dispose();
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      c.width = SW;
      c.height = SH;
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      this.cvs.push(c);
      this.texs.push(t);
      this.scr.push(new THREE.MeshBasicMaterial({ map: t }));
    } // every screen has its own picture, so only one is sent at a time
    S.remove(this.glow);
    const shade = (m: THREE.MeshStandardMaterial) => {
      m.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoom;')
          .replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvRoom=(modelMatrix*vec4(position,1.)).xyz;',
          );
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRoom;')
          .replace(
            '#include <aomap_fragment>',
            '#include <aomap_fragment>\nreflectedLight.indirectDiffuse*=mix(.35,1.15,smoothstep(-.8,.6,vRoom.y));',
          );
      };
      return m;
    };
    const mat = (color: number, rough: number, metal = 0) =>
        shade(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal })),
      dark = mat(0x3c4047, 0.6, 0.05),
      black = mat(0x101215, 0.42),
      grey = mat(0x7f868d, 0.42, 0.55),
      white = mat(0xd4d3ce, 0.6),
      pad = mat(0x5a5e65, 0.9),
      orange = mat(0xd9702c, 0.55),
      rubber = mat(0x43474d, 0.85);
    const add = (g: THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D = S, cast = true) => {
      const o = new THREE.Mesh(g, m);
      o.castShadow = cast;
      o.receiveShadow = true;
      to.add(o);
      return o;
    };
    // The shell: one painted picture gives the panels, their seams, and the holes for the windows
    const outs = PANES.map((p) => soft(p, 6)),
      skin = this.paintWall(outs),
      inner = shade(
        new THREE.MeshStandardMaterial({
          map: skin.map,
          bumpMap: skin.bump,
          bumpScale: 2.2,
          alphaTest: 0.5,
          roughness: 0.62,
          side: THREE.DoubleSide,
        }),
      ),
      outer = shade(
        new THREE.MeshStandardMaterial({
          map: skin.map,
          alphaTest: 0.5,
          color: 0x50545a,
          roughness: 0.7,
          side: THREE.DoubleSide,
        }),
      );
    const shell = (o: number) => sheet((u, v) => wall(-180 + u * 360, 89.9 - v * 179.8, o), 160, 80);
    add(shell(0), inner);
    add(shell(0.055), outer);
    const rim = (o: number, r: number) =>
      join(
        ...outs.map(
          (l) =>
            new THREE.TubeGeometry(
              new THREE.CatmullRomCurve3(
                l.map(([a, e]) => wall(a, e, o)),
                true,
              ),
              170,
              r,
              8,
              true,
            ),
        ),
      );
    add(rim(0.002, 0.015), dark);
    add(rim(0.03, 0.012), black);
    add(rim(0.055, 0.012), black);
    // Bolts beside the big windows
    {
      const pos: THREE.Vector3[] = [];
      for (const l of outs.slice(0, 3)) {
        const c = l.reduce((a, q) => [a[0] + q[0] / l.length, a[1] + q[1] / l.length] as P2, [0, 0] as P2);
        for (let i = 0; i < l.length; i += 5) {
          const d = Math.hypot(l[i][0] - c[0], l[i][1] - c[1]),
            k = 1 + 1.75 / d;
          pos.push(wall(c[0] + (l[i][0] - c[0]) * k, c[1] + (l[i][1] - c[1]) * k, -0.004));
        }
      }
      const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0055, 10, 6), grey, pos.length),
        M = new THREE.Matrix4();
      pos.forEach((p, i) => m.setMatrixAt(i, M.makeTranslation(p.x, p.y, p.z)));
      S.add(m);
    }
    // Bands of light along the ceiling, and a thin one under the desk
    const band = (c: number, pts: THREE.Vector3[], r: number) => {
      const m = new THREE.MeshBasicMaterial({ color: c });
      m.userData.c = new THREE.Color(c);
      this.bands.push(m);
      const o = add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, r, 8), m, S, false);
      o.receiveShadow = false;
      return o;
    };
    for (const s of [-1, 1]) {
      const at = (o: number) =>
        Array.from({ length: 26 }, (_, i) => wall(s * (54 + i * 4.6), 49 - Math.max(0, i - 6) * 0.35, o));
      band(0xffe2bd, at(-0.01), 0.0085);
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at(0.004)), 90, 0.021, 8), dark);
    }
    // Rails to hold on to when there is no weight
    for (const s of [-1, 1]) {
      const l = [
        [33.2, -4],
        [33.2, 2],
        [32.2, 14],
        [31, 25],
        [31, 28],
      ].map(([a, e], i) => wall(s * (a + 0.4), e, i === 0 || i === 4 ? 0 : -0.045));
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 50, 0.0105, 12), orange);
      for (const [a, e] of [
        [33.4, -4],
        [31.2, 28],
      ] as P2[]) {
        const q = box(0.036, 0.036, 0.018, 0.008),
          p = wall(s * a, e, -0.004);
        q.lookAt(MID.clone().sub(p));
        add(q.translate(p.x, p.y, p.z), dark);
      }
    }
    // The desk: a soft hood, a dark body, and three curved screens
    const hood = new THREE.CatmullRomCurve3([
      V(1.36, -0.175, 0),
      V(1.24, -0.15, 0),
      V(1.1, -0.15, 0),
      V(1.022, -0.17, 0),
      V(1.008, -0.192, 0),
      V(1.03, -0.208, 0),
      V(1.1, -0.212, 0),
    ]);
    add(
      sheet(
        (u, v) => {
          const p = hood.getPoint(v),
            a = lerp(-76, 76, u);
          return arc(a, p.x, p.y - 0.035 * Math.abs(a / 76) ** 5);
        },
        110,
        34,
      ),
      Object.assign(pad, { side: THREE.DoubleSide }),
    );
    {
      const st = new THREE.InstancedMesh(
          new THREE.CapsuleGeometry(0.0013, 0.008, 3, 6).rotateZ(PI / 2),
          orange,
          220,
        ),
        M = new THREE.Matrix4();
      for (let i = 0; i < 220; i++) {
        const a = -74 + (148 * i) / 219,
          p = arc(a, 1.072, -0.1525 - 0.035 * Math.abs(a / 76) ** 5);
        M.makeRotationY(-a * RAD).setPosition(p);
        st.setMatrixAt(i, M);
      }
      S.add(st);
    }
    const lean = (a: number, v: number, o = 0) =>
      arc(a, lerp(1.03, 0.85, v) - o * 0.86, lerp(-0.215, -0.525, v) + o * 0.5);
    add(
      sheet((u, v) => lean(lerp(-78, 78, u), v), 110, 10),
      Object.assign(dark, { side: THREE.DoubleSide }),
    );
    add(
      sheet((u, v) => arc(lerp(-78, 78, u), lerp(0.85, 0.8, v), lerp(-0.525, -0.95, v)), 80, 4),
      Object.assign(white, { side: THREE.DoubleSide }),
    );
    const W: P2[] = [
      [-49.5, -18],
      [-15.8, 15.8],
      [18, 49.5],
    ];
    W.forEach(([a, b], i) => {
      const g = sheet((u, v) => lean(lerp(a, b, u), lerp(0.075, 0.8, v), 0.012), 40, 6);
      add(g, this.scr[i], S, false);
      add(
        sheet((u, v) => lean(lerp(a - 0.8, b + 0.8, u), lerp(0.055, 0.82, v), 0.007), 40, 6),
        black,
      );
      const e = [
          [a - 0.8, 0.055],
          [b + 0.8, 0.055],
          [b + 0.8, 0.82],
          [a - 0.8, 0.82],
        ] as P2[],
        l: THREE.Vector3[] = [];
      e.forEach((c, k) => {
        const n = e[(k + 1) % 4];
        for (let q = 0; q < 16; q++) l.push(lean(lerp(c[0], n[0], q / 16), lerp(c[1], n[1], q / 16), 0.011));
      });
      add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l, true), 200, 0.0042, 8, true), grey);
    });
    band(
      0xff9a4a,
      Array.from({ length: 40 }, (_, i) => arc(-76 + (152 * i) / 39, 0.862, -0.528)),
      0.0036,
    );
    // A row of keys and small lamps under the screens
    {
      const key = new THREE.InstancedMesh(box(0.024, 0.012, 0.008, 0.003), rubber, 54),
        knob = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.0085, 0.0105, 0.014, 20).rotateX(PI / 2),
          grey,
          6,
        ),
        lit = new THREE.InstancedMesh(box(0.012, 0.0035, 0.003, 0.0012), new THREE.MeshBasicMaterial(), 54),
        M = new THREE.Matrix4(),
        C = new THREE.Color();
      this.bands.push(lit.material as THREE.MeshBasicMaterial);
      (lit.material as THREE.MeshBasicMaterial).userData.c = new THREE.Color(0xffffff);
      let k = 0;
      for (const [a, b] of W)
        for (let i = 0; i < 18; i++) {
          const x = lerp(a + 1.5, b - 1.5, i / 17),
            p = lean(x, 0.885, 0.006),
            R = new THREE.Euler(-0.9, -x * RAD, 0, 'YXZ');
          key.setMatrixAt(k, M.makeRotationFromEuler(R).setPosition(p));
          const q = lean(x, 0.94, 0.008);
          lit.setMatrixAt(k, M.makeRotationFromEuler(R).setPosition(q));
          lit.setColorAt(k, C.set(i % 7 === 3 ? 0xff9a4a : i % 5 === 1 ? 0x57e08f : 0x2f6f8c));
          k++;
        }
      [-52.5, 52.5, -16.9, 16.9, -52.5, 52.5].forEach((x, i) =>
        knob.setMatrixAt(
          i,
          M.makeRotationFromEuler(new THREE.Euler(-0.9, -x * RAD, 0, 'YXZ')).setPosition(
            lean(x, i > 3 ? 0.62 : 0.28, 0.012),
          ),
        ),
      );
      S.add(key, knob, lit);
    }
    // Panels with switches at your sides
    for (const s of [-1, 1]) {
      const q = new THREE.Group();
      q.position.set(s * 0.86, -0.36, -0.06);
      q.rotation.set(-0.9, -s * 1.12, 0, 'YXZ');
      S.add(q);
      add(box(0.46, 0.3, 0.05, 0.02), white, q);
      add(box(0.42, 0.26, 0.012, 0.008).translate(0, 0, 0.026), dark, q);
      const a: THREE.BufferGeometry[] = [],
        r: THREE.BufferGeometry[] = [];
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 9; i++) {
          const x = -0.18 + i * 0.045,
            y = 0.095 - j * 0.063;
          if (j === 2) {
            if (i % 2) continue;
            a.push(new THREE.CylinderGeometry(0.011, 0.0135, 0.02, 22).rotateX(PI / 2).translate(x, y, 0.04));
            continue;
          }
          const on = (i * 7 + j * 3) % 4 > 0;
          a.push(
            new THREE.CylinderGeometry(0.0072, 0.008, 0.006, 14).rotateX(PI / 2).translate(x, y, 0.034),
            new THREE.CapsuleGeometry(0.0032, 0.017, 4, 10)
              .rotateX(on ? 1.05 : 2.05)
              .translate(x, y + (on ? 0.007 : -0.007), 0.044),
          );
          if (i === 4 && j !== 1) r.push(box(0.022, 0.034, 0.014, 0.004).translate(x, y, 0.058));
        }
      add(join(...a), grey, q);
      add(join(...r), orange, q);
    }
    // Stick and lever, each on an arm rest
    const post = (g: THREE.Group, x: number) => {
      g.position.set(x, -0.5, -0.42);
      S.add(g);
      add(box(0.13, 0.05, 0.4, 0.02).translate(x, -0.54, -0.28), white);
      add(box(0.105, 0.03, 0.26, 0.014).translate(x, -0.51, -0.22), pad);
      add(new THREE.CylinderGeometry(0.038, 0.047, 0.03, 32).translate(x, -0.51, -0.42), dark);
    };
    this.stick = this.hold;
    this.lever = this.pushL;
    post(this.hold, 0.36);
    post(this.pushL, -0.36);
    add(
      join(
        new THREE.CylinderGeometry(0.015, 0.024, 0.045, 20).translate(0, 0.022, 0),
        new THREE.CapsuleGeometry(0.0215, 0.085, 10, 24)
          .scale(1, 1, 1.18)
          .rotateX(-0.14)
          .translate(0, 0.098, 0.004),
        box(0.05, 0.024, 0.046, 0.01).rotateX(0.25).translate(0, 0.158, -0.004),
      ),
      rubber,
      this.hold,
    );
    add(
      join(
        new THREE.CylinderGeometry(0.0062, 0.0062, 0.008, 16).translate(-0.011, 0.173, -0.002),
        box(0.012, 0.024, 0.012, 0.004).translate(0, 0.118, -0.03),
      ),
      orange,
      this.hold,
    );
    add(
      join(
        new THREE.CylinderGeometry(0.011, 0.015, 0.1, 18).translate(0, 0.05, 0),
        box(0.088, 0.04, 0.046, 0.017).translate(0, 0.112, 0),
      ),
      rubber,
      this.pushL,
    );
    add(box(0.06, 0.006, 0.012, 0.0025).translate(0, 0.133, 0), orange, this.pushL);
    // The glass above the desk that shows speed and the way
    this.hud.width = 640;
    this.hud.height = 256;
    this.hudT = new THREE.CanvasTexture(this.hud);
    this.hudT.colorSpace = THREE.SRGBColorSpace;
    this.pane = new THREE.Mesh(
      sheet((u, v) => arc(lerp(-14, 14, u), lerp(1.16, 1.12, v), lerp(0.072, -0.135, v)), 24, 2),
      new THREE.MeshBasicMaterial({
        map: this.hudT,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.pane.renderOrder = 9;
    S.add(this.pane);
    add(
      join(
        ...[-14.3, 14.3].map((a) => {
          const p = arc(a, 1.12, -0.146),
            q = arc(a, 1.145, 0.0);
          return new THREE.TubeGeometry(new THREE.LineCurve3(p, q), 1, 0.0035, 8);
        }),
      ),
      grey,
    );
    // Two seats behind yours
    for (const s of [-1, 1])
      add(
        join(
          box(0.46, 0.13, 0.46, 0.05).translate(s * 0.62, -0.52, 0.82),
          box(0.46, 0.72, 0.13, 0.05)
            .rotateX(0.18)
            .translate(s * 0.62, -0.18, 1.06),
          box(0.28, 0.18, 0.1, 0.045)
            .rotateX(0.18)
            .translate(s * 0.62, 0.26, 1.13),
        ),
        pad,
      );
    add(new THREE.CircleGeometry(1.35, 48).rotateX(-PI / 2).translate(0, -0.86, 0.12), dark);
    this.lampA.position.set(0, 0.72, 0.55);
    this.lampB.position.set(0, -0.28, -0.42);
    S.add(this.lampA, this.lampB);
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.camera.left = sh.camera.bottom = -2;
    sh.camera.right = sh.camera.top = 2;
    sh.camera.updateProjectionMatrix();
  }
  /** White panels with thin seams, a grey lower half, small signs, and the openings of the windows. */
  private paintWall(outs: P2[][]) {
    const W = 2048,
      H = 1024,
      X = (a: number) => ((a + 180) / 360) * W,
      Y = (e: number) => ((89.9 - e) / 179.8) * H,
      make = () => {
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        return c;
      },
      A = make(),
      B = make(),
      g = A.getContext('2d')!,
      b = B.getContext('2d')!;
    g.fillStyle = '#d6d5d0';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#8c9198';
    g.fillRect(0, Y(-24), W, H);
    g.fillStyle = '#c9632a';
    g.fillRect(0, Y(-22.6), W, 5);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, W, H);
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 900; i++) {
      const v = r() > 0.5 ? 255 : 90;
      g.fillStyle = `rgba(${v},${v},${v},${0.018 + r() * 0.02})`;
      g.beginPath();
      g.ellipse(r() * W, r() * H, 20 + r() * 90, 6 + r() * 30, r() * 3, 0, 7);
      g.fill();
    }
    const seam = (pts: P2[]) => {
      for (const [q, c, w] of [
        [g, 'rgba(30,32,36,.72)', 2.4],
        [b, '#101010', 5],
      ] as [CanvasRenderingContext2D, string, number][]) {
        q.strokeStyle = c;
        q.lineWidth = w;
        q.lineJoin = 'round';
        q.beginPath();
        pts.forEach(([a, e], i) => (i ? q.lineTo(X(a), Y(e)) : q.moveTo(X(a), Y(e))));
        q.stroke();
      }
    };
    for (const a of [-168, -140, -112, -90, 90, 112, 140, 168])
      seam([
        [a, 78],
        [a, 34],
        [a > 0 ? a - 5 : a + 5, 28],
        [a > 0 ? a - 5 : a + 5, -24],
        [a, -30],
        [a, -80],
      ]);
    for (const e of [78, 35, -24, -52])
      seam([
        [-180, e],
        [180, e],
      ]);
    seam([
      [-50, 35],
      [-50, 78],
    ]);
    seam([
      [50, 35],
      [50, 78],
    ]);
    for (let i = 0; i < 120; i++) {
      const a = -178 + i * 3,
        e = -20.5;
      g.fillStyle = 'rgba(40,42,46,.7)';
      g.beginPath();
      g.arc(X(a), Y(e), 2, 0, 7);
      g.fill();
      b.fillStyle = '#c0c0c0';
      b.beginPath();
      b.arc(X(a), Y(e), 3, 0, 7);
      b.fill();
    }
    for (let e = -30; e > -80; e -= 6)
      for (let a = -180; a < 180; a += 7) {
        const q = b.createRadialGradient(X(a + 3.5), Y(e - 3), 2, X(a + 3.5), Y(e - 3), 24);
        q.addColorStop(0, 'rgba(255,255,255,.55)');
        q.addColorStop(1, 'rgba(0,0,0,.35)');
        b.fillStyle = q;
        b.fillRect(X(a), Y(e), (7 / 360) * W, (6 / 179.8) * H);
      }
    g.fillStyle = 'rgba(38,41,46,.85)';
    g.textAlign = 'center';
    g.font = '700 15px sans-serif';
    for (const [t, a, e] of [
      ['COSMEANDER', 97, 18],
      ['COSMEANDER', -97, 18],
      ['OXYGEN', 101, -14],
      ['WATER', 125, -14],
      ['FIRE', -125, -14],
      ['FIRST AID', -101, -14],
    ] as [string, number, number][])
      g.fillText(t, X(a), Y(e));
    g.fillStyle = '#c8402a';
    g.fillRect(X(-125) - 26, Y(-14) + 8, 52, 6);
    g.fillStyle = '#2f9a5a';
    g.fillRect(X(-101) - 34, Y(-14) + 8, 68, 6);
    g.fillStyle = '#2f7fc4';
    g.fillRect(X(125) - 26, Y(-14) + 8, 52, 6);
    const path = (q: CanvasRenderingContext2D, o: P2[]) => {
      q.beginPath();
      o.forEach(([a, e], i) => (i ? q.lineTo(X(a), Y(e)) : q.moveTo(X(a), Y(e))));
      q.closePath();
    };
    for (const o of outs) {
      path(g, o);
      g.lineWidth = 25;
      g.strokeStyle = '#a9adb0';
      g.stroke();
      g.lineWidth = 12;
      g.strokeStyle = '#2a2d32';
      g.stroke();
      path(b, o);
      b.lineWidth = 25;
      b.strokeStyle = '#d0d0d0';
      b.stroke();
    }
    g.globalCompositeOperation = 'destination-out';
    g.fillStyle = '#000';
    for (const o of outs) {
      path(g, o);
      g.fill();
    }
    const T = (c: HTMLCanvasElement, srgb: boolean) => {
      const t = new THREE.CanvasTexture(c);
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      t.generateMipmaps = false;
      t.minFilter = THREE.LinearFilter;
      t.wrapS = THREE.RepeatWrapping;
      return t;
    };
    return { map: T(A, true), bump: T(B, false) };
  }
  update(dt: number, time: number, o: Outside, panel: Panel) {
    const c = this.camera,
      e = 1 - Math.exp(-dt * 6),
      ex = o.exposure;
    c.aspect = o.aspect;
    c.fov = o.aspect < 1 ? 86 : 70;
    c.updateProjectionMatrix();
    this.lean.lerp(o.steer, e);
    this.pull += (o.throttle - this.pull) * e;
    this.look.lerp(o.head, e);
    const sh = o.shake;
    this.sway.lerp(T1.set(-this.lean.y * 0.022, -Math.min(o.g, 3) * 0.004, Math.min(o.g, 3) * 0.018), e);
    if (o.seat) this.sit.copy(o.seat);
    else this.sit.set(0, 0, 0);
    c.position
      .set(
        Math.sin(time * 41) * 0.0022 * sh + this.sway.x,
        0.17 + Math.sin(time * 53) * 0.0026 * sh + Math.sin(time * 0.9) * 0.0016 + this.sway.y,
        this.sway.z,
      )
      .add(this.sit);
    c.rotation.set(
      this.look.y - 0.2 + Math.sin(time * 47) * 0.0012 * sh - this.lean.x * 0.012,
      this.look.x,
      -this.lean.y * 0.02,
      'YXZ',
    );
    this.sun.position.copy(o.sun).multiplyScalar(4);
    this.sun.intensity = o.power / ex;
    this.fill.intensity = (1.15 + o.ambient * 1.3) / ex;
    this.lampA.intensity = 1.9 / ex;
    this.lampB.intensity = 0.5 / ex;
    for (const m of this.bands) m.color.copy(m.userData.c as THREE.Color).multiplyScalar(0.8 / ex);
    for (const m of this.scr) m.color.setScalar(0.92 / ex);
    (this.pane.material as THREE.MeshBasicMaterial).color.setScalar(0.85 / ex);
    this.play(dt, o.g);
    this.hold.rotation.set(-this.lean.x * 0.24, 0, -this.lean.y * 0.26);
    this.pushL.rotation.set(0.42 - this.pull * 0.84, 0, 0);
    if (time - this.drawn > 0.038 || time < this.drawn) {
      const first = !this.turnOf;
      this.drawn = time;
      do {
        this.paint(panel, time);
        this.turnOf++;
      } while (first && this.turnOf < 3);
      if (this.turnOf % 6 === 0) this.glassy(panel);
    }
  }
  /** Three screens: how you fly, where you are, and how the ship is. */
  protected paint(p: Panel, time: number) {
    if (!Number.isFinite(p.throttle) || !Number.isFinite(p.q.x + p.q.w) || !Number.isFinite(p.g)) return;
    const n = this.turnOf < 3 ? this.turnOf : [0, 1, 0, 2][this.turnOf % 4],
      x = this.cvs[n].getContext('2d')!;
    x.setTransform(1, 0, 0, 1, -n * SW, 0);
    const bg = x.createLinearGradient(0, 0, 0, SH);
    bg.addColorStop(0, '#0b1118');
    bg.addColorStop(1, '#070a0e');
    x.fillStyle = bg;
    x.fillRect(0, 0, SW * 3, SH);
    x.textBaseline = 'alphabetic';
    const t = (
        s: string,
        a: number,
        b: number,
        size: number,
        c = INK,
        al: CanvasTextAlign = 'left',
        bold = 600,
      ) => {
        x.font = `${bold} ${size}px "Hanken Grotesk Variable", sans-serif`;
        x.fillStyle = c;
        x.textAlign = al;
        x.fillText(s, a, b);
      },
      card = (a: number, b: number, w: number, h: number, c = 'rgba(130,180,215,.085)') => {
        x.fillStyle = c;
        x.beginPath();
        x.roundRect(a, b, w, h, 14);
        x.fill();
      };
    if (n === 0) {
      // How you fly
      const f = T1.set(0, 0, -1).applyQuaternion(p.q),
        pitch = Math.asin(clamp(f.y, -1, 1)),
        head = ((Math.atan2(f.x, -f.z) * 180) / PI + 360) % 360,
        u = T2.set(0, 1, 0).applyQuaternion(p.q),
        r = T3.set(1, 0, 0).applyQuaternion(p.q),
        roll = Math.atan2(r.y, u.y),
        cx = 384,
        cy = 206,
        R = 150;
      x.save();
      x.beginPath();
      x.arc(cx, cy, R, 0, 7);
      x.clip();
      x.translate(cx, cy);
      x.rotate(roll);
      const k = R / (46 * RAD),
        y = pitch * k;
      let q = x.createLinearGradient(0, y - 320, 0, y);
      q.addColorStop(0, '#0c3e78');
      q.addColorStop(1, '#3f94cf');
      x.fillStyle = q;
      x.fillRect(-300, y - 900, 600, 900);
      q = x.createLinearGradient(0, y, 0, y + 320);
      q.addColorStop(0, '#8d5a30');
      q.addColorStop(1, '#3d2513');
      x.fillStyle = q;
      x.fillRect(-300, y, 600, 900);
      x.fillStyle = '#fff';
      x.fillRect(-300, y - 1.5, 600, 3);
      for (let d = -80; d <= 80; d += 10)
        if (d) {
          const v = y - d * RAD * k,
            w = d % 20 ? 24 : 48;
          x.fillRect(-w, v - 1, w * 2, 2);
          if (d % 20 === 0) {
            t(String(Math.abs(d)), w + 8, v + 6, 17);
            t(String(Math.abs(d)), -w - 8, v + 6, 17, INK, 'right');
          }
        }
      x.restore();
      x.strokeStyle = 'rgba(214,226,234,.55)';
      x.lineWidth = 3;
      x.beginPath();
      x.arc(cx, cy, R + 2, 0, 7);
      x.stroke();
      x.strokeStyle = HOT;
      x.lineWidth = 5;
      x.lineJoin = 'round';
      x.beginPath();
      x.moveTo(cx - 74, cy);
      x.lineTo(cx - 28, cy);
      x.lineTo(cx, cy + 18);
      x.lineTo(cx + 28, cy);
      x.lineTo(cx + 74, cy);
      x.stroke();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 2 * PI + roll;
        x.strokeStyle = i % 6 ? DIM : INK;
        x.lineWidth = i % 6 ? 1.5 : 3;
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * (R + 8), cy + Math.sin(a) * (R + 8));
        x.lineTo(cx + Math.cos(a) * (R + (i % 6 ? 15 : 21)), cy + Math.sin(a) * (R + (i % 6 ? 15 : 21)));
        x.stroke();
      }
      card(24, 52, 176, 118);
      t('Speed', 42, 84, 20, DIM);
      t(p.speed, 42, 128, p.speed.length > 7 ? 30 : 40, INK, 'left', 700);
      t(p.unit, 42, 154, 17, DIM);
      card(568, 52, 176, 118);
      t(p.altName, 586, 84, 20, DIM);
      t(p.alt, 586, 128, p.alt.length > 9 ? 24 : 32, INK, 'left', 700);
      card(24, 190, 176, 92);
      t('Heading', 42, 222, 20, DIM);
      t(`${String(Math.round(head) % 360).padStart(3, '0')}°`, 42, 262, 34, COOL, 'left', 700);
      card(568, 190, 176, 92);
      t('Weight', 586, 222, 20, DIM);
      t(`${p.g.toFixed(1)} g`, 586, 262, 34, p.g > 2.5 ? HOT : COOL, 'left', 700);
      x.save();
      x.beginPath();
      x.rect(24, 384, 720, 50);
      x.clip();
      x.fillStyle = 'rgba(130,180,215,.085)';
      x.fillRect(24, 384, 720, 50);
      for (let d = -60; d <= 60; d++) {
        const a = Math.round(head) + d,
          X = 384 + (a - head) * 7;
        if (a % 5) continue;
        x.fillStyle = a % 15 ? DIM : INK;
        x.fillRect(X - 1, 384, 2, a % 15 ? 9 : 15);
        if (a % 15 === 0) {
          const n = ((a % 360) + 360) % 360;
          t(n % 90 ? String(n) : 'NESW'[n / 90], X, 422, 19, n % 90 ? INK : HOT, 'center');
        }
      }
      x.restore();
      x.fillStyle = HOT;
      x.beginPath();
      x.moveTo(384, 396);
      x.lineTo(376, 382);
      x.lineTo(392, 382);
      x.fill();
    }
    if (n === 1) {
      // Where you are
      const X = SW,
        cx = X + 384,
        cy = 236,
        R = 178;
      x.save();
      x.beginPath();
      x.rect(X, 0, SW, SH);
      x.clip();
      const g = x.createRadialGradient(cx, cy, 10, cx, cy, R * 1.6);
      g.addColorStop(0, 'rgba(60,140,190,.22)');
      g.addColorStop(1, 'rgba(60,140,190,0)');
      x.fillStyle = g;
      x.fillRect(X, 0, SW, SH);
      x.lineWidth = 1.5;
      for (const k of [0.25, 0.5, 0.75, 1]) {
        x.strokeStyle = k === 1 ? 'rgba(111,214,255,.55)' : 'rgba(111,214,255,.20)';
        x.beginPath();
        x.arc(cx, cy, R * k, 0, 7);
        x.stroke();
      }
      for (let i = 0; i < 72; i++) {
        const a = (i / 72) * 2 * PI;
        x.strokeStyle = i % 6 ? 'rgba(111,214,255,.28)' : 'rgba(111,214,255,.7)';
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
        x.lineTo(cx + Math.cos(a) * (R + (i % 6 ? 6 : 12)), cy + Math.sin(a) * (R + (i % 6 ? 6 : 12)));
        x.stroke();
      }
      x.fillStyle = 'rgba(111,214,255,.10)';
      x.beginPath();
      x.moveTo(cx, cy);
      x.arc(cx, cy, R, -PI / 2 - 0.61, -PI / 2 + 0.61);
      x.fill();
      const w = (time * 0.5) % 1;
      x.strokeStyle = `rgba(111,214,255,${0.4 * (1 - w)})`;
      x.lineWidth = 2.5;
      x.beginPath();
      x.arc(cx, cy, R * w, 0, 7);
      x.stroke();
      for (const b of p.blips) {
        const a = cx + b.x * R,
          c = cy + b.y * R,
          goal = b.c === '#f0a068';
        x.fillStyle = b.c;
        x.shadowColor = b.c;
        x.shadowBlur = 12;
        x.beginPath();
        x.arc(a, c, b.r, 0, 7);
        x.fill();
        x.shadowBlur = 0;
        if (goal) {
          x.strokeStyle = HOT;
          x.lineWidth = 2;
          x.setLineDash([7, 6]);
          x.beginPath();
          x.moveTo(cx, cy);
          x.lineTo(a, c);
          x.stroke();
          x.setLineDash([]);
          x.beginPath();
          x.arc(a, c, b.r + 7 + 2 * Math.sin(time * 4), 0, 7);
          x.stroke();
        }
      }
      x.fillStyle = '#fff';
      x.beginPath();
      x.moveTo(cx, cy - 15);
      x.lineTo(cx + 10, cy + 12);
      x.lineTo(cx, cy + 6);
      x.lineTo(cx - 10, cy + 12);
      x.fill();
      t('Where', X + 24, 44, 21, DIM);
      t(p.near, X + 24, 74, p.near.length > 16 ? 21 : 27, INK, 'left', 700);
      t('Course', X + 744, 404, 21, DIM, 'right');
      t(p.target, X + 744, 434, p.target.length > 18 ? 21 : 26, HOT, 'right', 700);
      t('Ahead', cx, cy - R + 24, 15, DIM, 'center');
      x.restore();
    }
    if (n === 2) {
      // How the ship is
      const X = SW * 2;
      this.hist.push(p.throttle);
      if (this.hist.length > 90) this.hist.shift();
      card(X + 24, 22, 440, 178);
      t('Engine', X + 44, 56, 21, DIM);
      t(`${Math.round(p.throttle * 100)}%`, X + 444, 62, 36, p.throttle > 0.02 ? HOT : INK, 'right', 700);
      x.strokeStyle = HOT;
      x.lineWidth = 3;
      x.beginPath();
      this.hist.forEach((v, i) => {
        const a = X + 44 + (i / 89) * 400,
          b = 182 - v * 96 - Math.sin(i * 0.9 + time * 9) * 3 * v;
        if (i) x.lineTo(a, b);
        else x.moveTo(a, b);
      });
      x.stroke();
      if (this.hist.length > 1) {
        x.lineTo(X + 44 + ((this.hist.length - 1) / 89) * 400, 188);
        x.lineTo(X + 44, 188);
        x.closePath();
        const g = x.createLinearGradient(0, 80, 0, 188);
        g.addColorStop(0, 'rgba(255,171,94,.42)');
        g.addColorStop(1, 'rgba(255,171,94,0)');
        x.fillStyle = g;
        x.fill();
      }
      const rows: [string, string, number][] = [
        ['Cabin air', '101 kPa', 0.8],
        ['Cabin', '21 °C', 0.55],
        ['Oxygen', `${(98.4 - (time % 600) * 0.004).toFixed(1)}%`, 0.98],
        ['Power', `${(96 - p.throttle * 14).toFixed(0)}%`, 0.96 - p.throttle * 0.14],
      ];
      rows.forEach(([a, b, k], i) => {
        const Y = 222 + i * 40;
        t(a, X + 44, Y + 20, 20, DIM);
        x.fillStyle = 'rgba(214,226,234,.14)';
        x.fillRect(X + 164, Y + 9, 176, 8);
        x.fillStyle = GOOD;
        x.fillRect(X + 164, Y + 9, 176 * k, 8);
        t(b, X + 460, Y + 20, 21, INK, 'right', 700);
      });
      card(X + 24, 388, 720, 44, 'rgba(255,171,94,.14)');
      t(p.note, X + 384, 418, 23, HOT, 'center', 700);
      // The ship from the side, with its tanks
      x.save();
      x.translate(X + 614, 208);
      x.strokeStyle = 'rgba(214,226,234,.75)';
      x.lineWidth = 2.5;
      x.beginPath();
      x.moveTo(0, -168);
      x.bezierCurveTo(44, -118, 46, -60, 46, 0);
      x.lineTo(46, 96);
      x.lineTo(34, 116);
      x.lineTo(-34, 116);
      x.lineTo(-46, 96);
      x.lineTo(-46, 0);
      x.bezierCurveTo(-46, -60, -44, -118, 0, -168);
      x.stroke();
      for (const s of [-1, 1]) {
        x.beginPath();
        x.moveTo(s * 46, 40);
        x.lineTo(s * 92, 104);
        x.lineTo(s * 92, 134);
        x.lineTo(s * 46, 108);
        x.stroke();
      }
      x.fillStyle = 'rgba(111,214,255,.75)';
      x.beginPath();
      x.ellipse(0, -96, 17, 26, 0, 0, 7);
      x.fill();
      const tank = (y: number, h: number, k: number, c: string) => {
        x.fillStyle = 'rgba(214,226,234,.12)';
        x.beginPath();
        x.roundRect(-32, y, 64, h, 10);
        x.fill();
        x.save();
        x.beginPath();
        x.roundRect(-32, y, 64, h, 10);
        x.clip();
        x.fillStyle = c;
        x.fillRect(-32, y + h * (1 - k), 64, h * k);
        x.restore();
      };
      tank(-54, 66, 0.84, 'rgba(111,214,255,.55)');
      tank(20, 70, 0.78, 'rgba(110,231,164,.5)');
      if (p.throttle > 0.01) {
        const L = 26 + p.throttle * 34 + Math.sin(time * 31) * 5,
          g = x.createLinearGradient(0, 116, 0, 116 + L);
        g.addColorStop(0, 'rgba(255,240,215,.95)');
        g.addColorStop(1, 'rgba(255,130,50,0)');
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(-24, 118);
        x.quadraticCurveTo(0, 116 + L * 1.6, 24, 118);
        x.fill();
      }
      x.restore();
    }
    this.texs[n].needsUpdate = true;
  }
  /** The pane of glass: only what a pilot needs with the eyes outside. */
  private glassy(p: Panel) {
    const g = this.hud.getContext('2d')!,
      key = `${p.speed}|${p.alt}|${p.target}`;
    if (key === this.sayAt) return;
    this.sayAt = key;
    g.fillStyle = '#000';
    g.fillRect(0, 0, 640, 256);
    const t = (s: string, x: number, y: number, z: number, a: CanvasTextAlign, w = 600) => {
      g.font = `${w} ${z}px "Hanken Grotesk Variable", sans-serif`;
      g.textAlign = a;
      g.fillText(s, x, y);
    };
    g.fillStyle = g.strokeStyle = '#7dffc0';
    g.lineWidth = 3;
    g.shadowColor = '#7dffc0';
    g.shadowBlur = 6;
    t(p.speed, 8, 122, 44, 'left', 700);
    t(p.unit, 8, 152, 21, 'left');
    t(p.alt, 632, 122, p.alt.length > 7 ? 30 : 38, 'right', 700);
    t(p.altName, 632, 152, 21, 'right');
    t(p.target, 320, 226, 24, 'center');
    g.beginPath();
    g.arc(320, 104, 15, 0, 7);
    g.moveTo(335, 104);
    g.lineTo(366, 104);
    g.moveTo(305, 104);
    g.lineTo(274, 104);
    g.moveTo(320, 89);
    g.lineTo(320, 72);
    g.stroke();
    g.globalAlpha = 0.5;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(320 + s * 150, 40);
      g.lineTo(320 + s * 162, 40);
      g.lineTo(320 + s * 162, 180);
      g.lineTo(320 + s * 150, 180);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.shadowBlur = 0;
    this.hudT.needsUpdate = true;
  }
}
const T1 = V(),
  T2 = V(),
  T3 = V();
void smoothstep;
