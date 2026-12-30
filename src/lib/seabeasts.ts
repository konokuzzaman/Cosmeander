import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Shapes of sea animals and corals, made from curves. The nose looks along -z. Every vertex carries `col` (its colour) and `sw` (how much it bends, and which part it belongs to). */
type V3 = [number, number, number];
type Geo = THREE.BufferGeometry;
export function dye(
  g: Geo,
  col: V3 | ((x: number, y: number, z: number) => V3),
  sw: number | ((x: number, y: number, z: number) => number) = 0,
  part = 0,
): Geo {
  const P = g.attributes.position,
    n = P.count,
    C = new Float32Array(n * 3),
    S = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i),
      c = typeof col === 'function' ? col(x, y, z) : col;
    C.set(c, i * 3);
    S[i * 2] = typeof sw === 'function' ? sw(x, y, z) : sw;
    S[i * 2 + 1] = part;
  }
  const o = g.index ? g.toNonIndexed() : g;
  if (o !== g) {
    const I = g.index!,
      m = I.count,
      c2 = new Float32Array(m * 3),
      s2 = new Float32Array(m * 2);
    for (let i = 0; i < m; i++) {
      const k = I.getX(i);
      c2.set(C.subarray(k * 3, k * 3 + 3), i * 3);
      s2.set(S.subarray(k * 2, k * 2 + 2), i * 2);
    }
    o.setAttribute('col', new THREE.BufferAttribute(c2, 3));
    o.setAttribute('sw', new THREE.BufferAttribute(s2, 2));
  } else {
    o.setAttribute('col', new THREE.BufferAttribute(C, 3));
    o.setAttribute('sw', new THREE.BufferAttribute(S, 2));
  }
  for (const k of Object.keys(o.attributes))
    if (!['position', 'normal', 'col', 'sw'].includes(k)) o.deleteAttribute(k);
  return o;
}
export const join = (l: Geo[]) => mergeGeometries(l)!;
/** A body from cross-sections: z, half width, half height, height of the middle. */
export function loft(S: [number, number, number, number][], around = 20, along = 40, square = 1): Geo {
  const curve = (k: number) => {
      const f = k * (S.length - 1),
        i = Math.min(S.length - 2, Math.floor(f)),
        t = f - i,
        a = S[Math.max(0, i - 1)],
        b = S[i],
        c = S[i + 1],
        d = S[Math.min(S.length - 1, i + 2)];
      return b.map(
        (_, j) =>
          0.5 *
          (2 * b[j] +
            (c[j] - a[j]) * t +
            (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t +
            (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3),
      );
    },
    P: number[] = [],
    I: number[] = [];
  for (let k = 0; k <= along; k++) {
    const [z, w, h, y] = curve(k / along);
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * 6.28319,
        c = Math.cos(a),
        s = Math.sin(a),
        q =
          square === 1
            ? 1
            : 1 / Math.pow(Math.abs(c) ** (2 * square) + Math.abs(s) ** (2 * square), 1 / (2 * square));
      P.push(c * Math.max(w, 0.001) * q, y + s * Math.max(h, 0.001) * q, z);
      if (k && i) {
        const o = k * (around + 1) + i,
          u = o - around - 1;
        I.push(o, u, o - 1, u, u - 1, o - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
/** A flat fin through the given outline points, thin and slightly rounded. */
export function fin(pts: [number, number][], thick: number, place: THREE.Matrix4): Geo {
  const s = new THREE.Shape();
  s.moveTo(...pts[0]);
  s.splineThru(pts.slice(1).map((p) => new THREE.Vector2(...p)));
  const g = new THREE.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: true,
    bevelThickness: thick * 0.6,
    bevelSize: thick * 0.5,
    bevelSegments: 2,
    curveSegments: 10,
  });
  g.translate(0, 0, -thick / 2);
  g.applyMatrix4(place);
  return g;
}
const M = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, s = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(s, s, s),
    ),
  side = -Math.PI / 2;
const mix = (a: V3, b: V3, k: number): V3 => [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ],
  ss = THREE.MathUtils.smoothstep;
export type Fish = 'anthias' | 'tang' | 'butterfly' | 'clown' | 'sardine' | 'rock' | 'garibaldi' | 'jack';
/** One small fish, a metre long; its size is set where it is used. */
export function fish(k: Fish): Geo {
  const tall = {
      anthias: 0.17,
      tang: 0.27,
      butterfly: 0.36,
      clown: 0.2,
      sardine: 0.105,
      rock: 0.2,
      garibaldi: 0.27,
      jack: 0.17,
    }[k],
    w = tall * (k === 'sardine' ? 0.62 : k === 'rock' ? 0.55 : 0.36);
  const col = (_: number, y: number, z: number): V3 => {
    const u = z + 0.5,
      v = y / tall;
    switch (k) {
      case 'anthias':
        return mix([1.0, 0.36, 0.1], [1.0, 0.42, 0.55], ss(-v, -0.2, 0.9));
      case 'tang':
        return u > 0.84
          ? [1, 0.8, 0.05]
          : Math.abs(v - 0.25 - 0.5 * Math.sin(u * 5)) < 0.22 && u > 0.2 && u < 0.8
            ? [0.01, 0.02, 0.06]
            : [0.03, 0.16, 0.9];
      case 'butterfly':
        return u > 0.14 && u < 0.2
          ? [0.03, 0.02, 0.02]
          : u > 0.82
            ? [1, 0.98, 0.9]
            : mix([1, 0.82, 0.08], [1, 0.97, 0.86], ss(Math.sin(u * 46 + v * 5), 0.3, 0.7) * 0.7);
      case 'clown':
        return Math.abs(u - 0.24) < 0.035 || Math.abs(u - 0.5) < 0.045 || Math.abs(u - 0.78) < 0.025
          ? [1, 1, 1]
          : Math.abs(u - 0.24) < 0.055 || Math.abs(u - 0.5) < 0.065 || Math.abs(u - 0.78) < 0.045
            ? [0.02, 0.01, 0.01]
            : [1, 0.3, 0.02];
      case 'sardine':
        return mix([0.82, 0.88, 0.92], [0.05, 0.16, 0.24], ss(v, 0.1, 0.6));
      case 'jack':
        return mix([0.8, 0.86, 0.9], [0.28, 0.4, 0.46], ss(v, 0, 0.8));
      case 'garibaldi':
        return [1.0, 0.24, 0.01];
      default:
        return mix(
          [0.42, 0.27, 0.17],
          [0.16, 0.1, 0.07],
          ss(Math.sin(u * 21 + v * 4) + Math.sin(u * 9 - v * 7), -0.2, 0.9),
        );
    }
  };
  const wag = (_: number, __: number, z: number) => ss(z, -0.35, 0.65),
    body = loft(
      [
        [-0.5, 0.01, 0.012, 0],
        [-0.44, w * 0.55, tall * 0.42, 0],
        [-0.26, w, tall * 0.88, 0],
        [-0.04, w * 0.95, tall, 0],
        [0.18, w * 0.62, tall * 0.7, 0],
        [0.33, w * 0.26, tall * 0.3, 0],
        [0.4, w * 0.12, tall * 0.24, 0],
      ],
      14,
      22,
    ),
    th = 0.006;
  const tail = fin(
      k === 'sardine' || k === 'jack' || k === 'anthias'
        ? [
            [0, 0],
            [0.18, 0.2],
            [0.12, 0.04],
            [0.11, 0],
            [0.12, -0.04],
            [0.18, -0.2],
            [0, 0],
          ]
        : [
            [0, 0.02],
            [0.14, 0.15],
            [0.17, 0],
            [0.14, -0.15],
            [0, -0.02],
          ],
      th,
      M(0, 0, 0.38, 0, side),
    ),
    up = fin(
      [
        [0, 0],
        [0.09, 0.1],
        [0.3, 0.085],
        [0.4, 0.03],
        [0.42, -0.03],
        [0, 0],
      ],
      th,
      M(0, tall * 0.82, -0.18, 0, side),
    ),
    dn = fin(
      [
        [0, 0],
        [0.05, -0.08],
        [0.2, -0.07],
        [0.24, 0],
        [0, 0],
      ],
      th,
      M(0, -tall * 0.72, 0.03, 0, side),
    ),
    pec = [-1, 1].map((s) =>
      fin(
        [
          [0, 0],
          [0.1, 0.045],
          [0.13, -0.02],
          [0, -0.03],
        ],
        th,
        M(s * w * 0.92, -tall * 0.12, -0.2, 0, side + s * 0.7),
      ),
    );
  const eye = [-1, 1].map((s) =>
    dye(
      new THREE.SphereGeometry(0.022, 8, 6).translate(s * w * 0.72, tall * 0.18, -0.385),
      [0.01, 0.01, 0.012],
      0,
    ),
  );
  return join([
    dye(body, col, wag),
    dye(
      tail,
      (x, y) =>
        k === 'tang'
          ? [1, 0.8, 0.05]
          : k === 'butterfly'
            ? [1, 0.95, 0.7]
            : k === 'clown'
              ? Math.abs(y) > 0.11
                ? [0.02, 0.01, 0.01]
                : [1, 0.3, 0.02]
              : col(x, y, 0.2),
      wag,
    ),
    dye(up, (x, y, z) => mix(col(x, 0.05, z), [0.9, 0.7, 0.5], 0.15), wag),
    dye(dn, (x, y, z) => col(x, -0.05, z), wag),
    ...pec.map((p) => dye(p, col(0, 0, -0.2), 0)),
    ...eye,
  ]);
}
/** A reef shark, a metre long here. */
export function shark(): Geo {
  const col = (_: number, y: number): V3 => mix([0.72, 0.74, 0.74], [0.2, 0.23, 0.25], ss(y, -0.012, 0.022)),
    wag = (_: number, __: number, z: number) => ss(z, -0.3, 0.6) * 0.8,
    tip =
      (l: number) =>
      (x: number, y: number, z: number): V3 =>
        y > l || Math.abs(x) > 0.215 ? [0.03, 0.03, 0.035] : col(x, y + 0.03 + z * 0);
  const B = loft(
    [
      [-0.5, 0.012, 0.008, 0.004],
      [-0.46, 0.046, 0.026, 0.004],
      [-0.36, 0.068, 0.054, 0.002],
      [-0.18, 0.074, 0.078, 0],
      [0.02, 0.062, 0.07, 0],
      [0.22, 0.034, 0.04, 0.004],
      [0.36, 0.015, 0.02, 0.008],
      [0.42, 0.008, 0.014, 0.01],
    ],
    18,
    34,
  );
  return join([
    dye(B, col, wag),
    dye(
      fin(
        [
          [0, 0],
          [0.05, 0.075],
          [0.105, 0.115],
          [0.1, 0.05],
          [0.125, 0],
          [0, 0],
        ],
        0.007,
        M(0, 0.068, -0.13, 0, side),
      ),
      tip(0.15),
      wag,
    ),
    dye(
      fin(
        [
          [0, 0],
          [0.02, 0.022],
          [0.045, 0.028],
          [0.045, 0],
          [0, 0],
        ],
        0.004,
        M(0, 0.036, 0.2, 0, side),
      ),
      tip(9),
      wag,
    ),
    dye(
      fin(
        [
          [0, 0],
          [0.07, 0.11],
          [0.125, 0.155],
          [0.085, 0.045],
          [0.075, 0.01],
          [0.1, -0.055],
          [0.02, -0.03],
          [0, 0],
        ],
        0.006,
        M(0, 0.01, 0.4, 0, side),
      ),
      tip(0.13),
      wag,
    ),
    ...[-1, 1].map((s) =>
      dye(
        fin(
          [
            [0, 0],
            [0.1, -0.075],
            [0.19, -0.135],
            [0.13, -0.135],
            [0.02, -0.11],
            [0, 0],
          ],
          0.006,
          new THREE.Matrix4()
            .makeScale(s, 1, 1)
            .premultiply(M(s * 0.055, -0.028, -0.21, -Math.PI / 2, 0, -s * 0.28)),
        ),
        tip(9),
        0,
      ),
    ),
    ...[-1, 1].map((s) =>
      dye(new THREE.SphereGeometry(0.007, 8, 6).translate(s * 0.047, 0.017, -0.432), [0.01, 0.01, 0.01]),
    ),
  ]);
}
/** A green sea turtle, a metre long. Parts 1 and 2 are the front flippers, 3 the rear ones. */
export function turtle(): Geo {
  const sh = new THREE.SphereGeometry(1, 34, 22),
    P = sh.attributes.position;
  for (let i = 0; i < P.count; i++) {
    let x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    const t = 1 - 0.24 * Math.max(0, z);
    x *= 0.36 * t;
    z *= 0.46;
    y = y > 0 ? y * 0.19 : y * 0.085;
    P.setXYZ(i, x, y, z);
  }
  sh.computeVertexNormals();
  const shell = (x: number, y: number, z: number): V3 => {
      if (y < -0.005) return [0.82, 0.74, 0.5];
      const a = Math.atan2(x, z),
        r = Math.hypot(x / 0.36, z / 0.46),
        line = Math.min(
          Math.abs(Math.sin(a * 4)) * r + (r < 0.45 ? 1 : 0),
          Math.abs(r - 0.45) * 7,
          Math.abs(r - 0.82) * 7,
          r < 0.45 ? Math.abs(Math.sin(z * 15)) * 1.6 : 9,
        );
      return mix(
        [0.72, 0.56, 0.24],
        mix([0.24, 0.17, 0.07], [0.42, 0.24, 0.08], 0.5 + 0.5 * Math.sin(a * 23 + r * 17)),
        ss(line, 0.04, 0.2),
      );
    },
    skin = (x: number, _: number, z: number): V3 =>
      mix([0.2, 0.17, 0.09], [0.66, 0.58, 0.34], ss(Math.sin(x * 74) * Math.sin(z * 81), 0.42, 0.7));
  return join([
    dye(sh, shell),
    dye(
      loft(
        [
          [-0.66, 0.02, 0.02, -0.01],
          [-0.63, 0.058, 0.058, 0],
          [-0.55, 0.075, 0.072, 0.01],
          [-0.46, 0.058, 0.055, 0.005],
          [-0.36, 0.07, 0.06, 0],
        ],
        16,
        16,
      ),
      skin,
    ),
    ...[-1, 1].map((s) =>
      dye(new THREE.SphereGeometry(0.014, 8, 8).translate(s * 0.066, 0.022, -0.6), [0.01, 0.01, 0.01]),
    ),
    ...[-1, 1].map((s) =>
      dye(
        fin(
          [
            [0, 0.02],
            [0.2, 0.13],
            [0.42, 0.06],
            [0.53, -0.12],
            [0.4, -0.05],
            [0.18, -0.03],
            [0, -0.09],
          ],
          0.016,
          new THREE.Matrix4().makeScale(s, 1, 1).premultiply(M(s * 0.24, -0.02, -0.27, -Math.PI / 2)),
        ),
        skin,
        (x) => Math.max(0, Math.abs(x) - 0.24),
        s > 0 ? 1 : 2,
      ),
    ),
    ...[-1, 1].map((s) =>
      dye(
        fin(
          [
            [0, 0],
            [0.12, -0.05],
            [0.19, -0.18],
            [0.1, -0.19],
            [0, -0.1],
          ],
          0.014,
          new THREE.Matrix4().makeScale(s, 1, 1).premultiply(M(s * 0.16, -0.02, 0.32, -Math.PI / 2)),
        ),
        skin,
        (x) => Math.max(0, Math.abs(x) - 0.16),
        s > 0 ? 3 : 4,
      ),
    ),
  ]);
}
/** A manta ray, two metres from tip to tip. Part 5: the wings. */
export function manta(): Geo {
  const P: number[] = [],
    I: number[] = [],
    nx = 46,
    nz = 22;
  const shape = (u: number) => {
    const a = Math.abs(u);
    return [
      -0.4 + 0.34 * a ** 1.5 + 0.1 * a ** 6 - (a < 0.16 ? 0.02 : 0),
      0.42 - 0.62 * a ** 0.75 + 0.36 * a ** 3 - 0.02,
    ];
  };
  for (const top of [1, -1])
    for (let i = 0; i <= nx; i++) {
      const u = (i / nx) * 2 - 1,
        [f, b] = shape(u);
      for (let j = 0; j <= nz; j++) {
        const v = j / nz,
          z = f + (Math.max(b, f + 0.015) - f) * v,
          th =
            (top > 0 ? 0.105 : 0.06) *
              Math.exp(-((Math.abs(u) / 0.3) ** 1.5)) *
              Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.06)) ** 0.7 +
            0.004;
        P.push(u, top * th, z);
      }
    }
  const m = nz + 1,
    off = (nx + 1) * m;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      const a = i * m + j,
        b = a + m;
      I.push(a, a + 1, b, b, a + 1, b + 1, off + a, off + b, off + a + 1, off + b, off + b + 1, off + a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  const col = (x: number, y: number, z: number): V3 =>
      y < 0
        ? mix(
            [0.88, 0.9, 0.92],
            [0.12, 0.13, 0.15],
            ss(Math.abs(x), 0.62, 0.98) +
              (Math.abs(x) < 0.3 && Math.hypot((x * 6) % 1, (z * 5) % 1) < 0.28 && z > -0.1 ? 0.8 : 0),
          )
        : mix(
            [0.035, 0.042, 0.055],
            [0.7, 0.74, 0.78],
            ss(0.05 - Math.abs(z + 0.23 - Math.abs(x) * 0.32), 0, 0.04) *
              ss(Math.abs(x), 0.1, 0.2) *
              (1 - ss(Math.abs(x), 0.4, 0.55)),
          ),
    flap = (x: number) => Math.max(0, Math.abs(x) - 0.1);
  return join([
    dye(g, col, flap, 5),
    dye(
      new THREE.CylinderGeometry(0.004, 0.012, 0.75, 6).rotateX(Math.PI / 2).translate(0, 0.02, 0.72),
      [0.04, 0.045, 0.06],
    ),
    ...[-1, 1].map((s) =>
      dye(
        fin(
          [
            [0, 0],
            [0.035, 0.15],
            [0.085, 0.16],
            [0.075, 0],
          ],
          0.012,
          M(s * 0.13 - 0.035, 0.005, -0.36, -Math.PI / 2 + 0.25, 0, -s * 0.2),
        ),
        [0.05, 0.055, 0.07],
        flap,
        5,
      ),
    ),
  ]);
}
/** A humpback whale, one unit long; about 14 metres in life. Parts 6 and 7: the long flippers. */
export function whale(): Geo {
  const B = loft(
      [
        [-0.5, 0.012, 0.012, 0.004],
        [-0.47, 0.05, 0.03, 0.0],
        [-0.4, 0.08, 0.058, -0.004],
        [-0.28, 0.104, 0.088, -0.01],
        [-0.12, 0.112, 0.108, -0.008],
        [0.05, 0.092, 0.094, 0],
        [0.22, 0.056, 0.064, 0.01],
        [0.36, 0.024, 0.036, 0.016],
        [0.44, 0.011, 0.02, 0.018],
      ],
      40,
      70,
    ),
    P = B.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i),
      y = P.getY(i),
      z = P.getZ(i);
    if (y < -0.012 && z < 0.06 && z > -0.47) {
      const k = ss(-y, 0.012, 0.05) * ss(0.06 - z, 0, 0.12);
      P.setY(i, y + Math.sin(Math.atan2(x, -y) * 42) * 0.0026 * k);
    }
  }
  B.computeVertexNormals();
  const col = (x: number, y: number, z: number): V3 => {
      const n = Math.sin(x * 91 + z * 37) * Math.sin(z * 53 - y * 61);
      return mix([0.62, 0.65, 0.66], [0.052, 0.062, 0.075], ss(y + n * 0.012, -0.075, -0.035));
    },
    bend = (_: number, __: number, z: number) => ss(z, -0.25, 0.55),
    flk = (s: number) =>
      fin(
        [
          [0, -0.02],
          [0.07, -0.045],
          [0.145, 0.015],
          [0.105, 0.012],
          [0.05, 0.035],
          [0.008, 0.028],
        ],
        0.005,
        new THREE.Matrix4().makeScale(s, 1, 1).premultiply(M(0, 0.018, 0.455, Math.PI / 2)),
      );
  const bumps = Array.from({ length: 34 }, (_, i) => {
    const s = i % 2 ? 1 : -1,
      r = Math.floor(i / 2),
      z = -0.48 + (r % 9) * 0.021,
      a = [0.45, 1.05][Math.floor(r / 9) % 2],
      k = ss(z, -0.52, -0.3);
    return dye(
      new THREE.SphereGeometry(0.0042, 7, 6).translate(
        s * Math.cos(a) * (0.04 + k * 0.058),
        Math.sin(a) * (0.026 + k * 0.066) - 0.002,
        z,
      ),
      [0.1, 0.11, 0.12],
    );
  });
  return join([
    dye(B, col, bend),
    dye(
      fin(
        [
          [0, 0],
          [0.028, 0.02],
          [0.058, 0.03],
          [0.062, 0.006],
          [0.078, 0],
        ],
        0.006,
        M(0, 0.068, 0.14, 0, side),
      ),
      [0.05, 0.06, 0.07],
      bend,
    ),
    dye(flk(1), (x, y) => (y < 0.018 ? [0.6, 0.62, 0.64] : [0.05, 0.06, 0.07]), bend),
    dye(flk(-1), (x, y) => (y < 0.018 ? [0.6, 0.62, 0.64] : [0.05, 0.06, 0.07]), bend),
    ...[-1, 1].map((s) =>
      dye(
        fin(
          [
            [0, 0.025],
            [0.1, 0.03],
            [0.2, 0.008],
            [0.3, -0.05],
            [0.21, -0.04],
            [0.1, -0.03],
            [0, -0.03],
          ],
          0.009,
          new THREE.Matrix4()
            .makeScale(s, 1, 1)
            .premultiply(M(s * 0.088, -0.045, -0.225, -Math.PI / 2 + 0.2, 0, -s * 0.35)),
        ),
        (x, y) => mix([0.7, 0.72, 0.73], [0.08, 0.09, 0.1], ss(Math.sin(x * 71) + y * 9, 0.4, 0.9)),
        (x) => Math.max(0, Math.abs(x) - 0.09),
        s > 0 ? 6 : 7,
      ),
    ),
    ...[-1, 1].map((s) =>
      dye(new THREE.SphereGeometry(0.0055, 9, 8).translate(s * 0.093, -0.02, -0.345), [0.01, 0.01, 0.01]),
    ),
    ...bumps,
  ]);
}
/** A jellyfish. Part 8: the bell beats. */
export function jelly(): Geo {
  const bell = new THREE.SphereGeometry(0.5, 28, 14, 0, 6.2832, 0, 1.75).scale(1, 0.8, 1),
    l: Geo[] = [
      dye(
        bell,
        (x, y, z) => mix([1, 0.72, 0.62], [1, 0.9, 0.82], ss(Math.sin(Math.atan2(x, z) * 16), 0.2, 0.9)),
        (x, y) => ss(-y, -0.25, 0.1),
        8,
      ),
    ];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * 6.2832,
      R = 0.45,
      n = 12,
      len = 1.5 + 0.9 * Math.sin(i * 7.3);
    const c = new THREE.CatmullRomCurve3(
      Array.from(
        { length: n },
        (_, k) =>
          new THREE.Vector3(
            Math.cos(a) * R * (1 - (k / n) * 0.3) + 0.05 * Math.sin(k + i),
            -0.08 - (k / (n - 1)) * len,
            Math.sin(a) * R * (1 - (k / n) * 0.3) + 0.05 * Math.cos(k * 1.3 + i),
          ),
      ),
    );
    l.push(dye(new THREE.TubeGeometry(c, 16, 0.006, 4), [1, 0.62, 0.55], (_, y) => -y, 9));
  }
  for (let i = 0; i < 4; i++) {
    const a = i * 1.57 + 0.4,
      c = new THREE.CatmullRomCurve3(
        Array.from(
          { length: 10 },
          (_, k) =>
            new THREE.Vector3(Math.cos(a + k * 0.6) * 0.1, -0.05 - k * 0.12, Math.sin(a + k * 0.6) * 0.1),
        ),
      );
    l.push(dye(new THREE.TubeGeometry(c, 24, 0.05, 6), [1, 0.86, 0.8], (_, y) => -y, 9));
  }
  return join(l);
}

const rng = (a: number) => () => {
  a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Corals and sponges, about one unit in size, white where the tint of each one takes over. */
export function coral(
  kind: 'horn' | 'table' | 'brain' | 'fan' | 'tubes' | 'anemone' | 'finger',
  seed: number,
): Geo {
  const r = rng(seed * 71 + kind.length * 13),
    l: Geo[] = [],
    V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
    limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, n = 6) => {
      const d = b.clone().sub(a),
        L = d.length(),
        g = new THREE.CylinderGeometry(r1, r0, L, n, 1);
      g.translate(0, L / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
      g.translate(a.x, a.y, a.z);
      return g;
    };
  if (kind === 'horn') {
    const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, th: number, n: number) => {
      const q = p.clone().addScaledVector(d, len);
      l.push(
        dye(
          limb(p, q, th, th * 0.72),
          n ? [0.72, 0.72, 0.72] : (_, y) => (y > q.y - 0.05 ? [1.25, 1.25, 1.3] : [0.85, 0.85, 0.85]),
        ),
      );
      if (!n) return;
      const m = 2 + (r() > 0.55 ? 1 : 0);
      for (let i = 0; i < m; i++)
        grow(
          q,
          d
            .clone()
            .add(V((r() - 0.5) * 1.7, r() * 0.45, (r() - 0.5) * 1.7))
            .normalize(),
          len * (0.72 + r() * 0.2),
          th * 0.7,
          n - 1,
        );
    };
    for (let i = 0; i < 6; i++)
      grow(
        V((r() - 0.5) * 0.3, -0.05, (r() - 0.5) * 0.3),
        V((r() - 0.5) * 1.6, 1, (r() - 0.5) * 1.6).normalize(),
        0.24,
        0.036,
        3,
      );
  } else if (kind === 'table') {
    const g = new THREE.CylinderGeometry(1, 0.9, 0.06, 46, 3),
      P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        z = P.getZ(i),
        R = Math.hypot(x, z),
        a = Math.atan2(z, x),
        k =
          0.82 + 0.11 * Math.sin(a * 3 + seed) + 0.06 * Math.sin(a * 7 + seed * 2) + 0.03 * Math.sin(a * 19);
      P.setXYZ(
        i,
        x * k,
        P.getY(i) + 0.42 + R * R * 0.07 + 0.012 * Math.sin(x * 27) * Math.sin(z * 25),
        z * k,
      );
    }
    g.computeVertexNormals();
    l.push(
      dye(g, (x, y, z) => {
        const R = Math.hypot(x, z);
        return mix([0.62, 0.62, 0.62], [1.2, 1.2, 1.15], ss(R, 0.6, 0.95));
      }),
      dye(new THREE.CylinderGeometry(0.42, 0.16, 0.44, 12).translate(0, 0.2, 0), [0.5, 0.5, 0.5]),
    );
  } else if (kind === 'brain') {
    const g = new THREE.SphereGeometry(0.5, 72, 40, 0, 6.2832, 0, 1.75),
      P = g.attributes.position,
      wig = (x: number, y: number, z: number) =>
        Math.sin(x * 26 + 4 * Math.sin(y * 9 + z * 7 + seed)) * Math.sin(z * 24 + 4 * Math.sin(x * 8 + seed));
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i),
        y = P.getY(i),
        z = P.getZ(i),
        k = 1 + 0.024 * wig(x, y, z) + 0.05 * Math.sin(x * 5 + seed) * Math.sin(z * 4);
      P.setXYZ(i, x * k, y * k * 0.78, z * k);
    }
    g.computeVertexNormals();
    l.push(
      dye(g, (x, y, z) => mix([0.42, 0.42, 0.42], [1.05, 1.05, 1.0], ss(wig(x, y / 0.78, z), -0.35, 0.4))),
    );
  } else if (kind === 'fan') {
    const grow = (x: number, y: number, a: number, len: number, th: number, n: number) => {
      const u = x + Math.sin(a) * len,
        v = y + Math.cos(a) * len;
      l.push(
        dye(
          limb(V(x, y, 0.05 * Math.sin(x * 4)), V(u, v, 0.05 * Math.sin(u * 4)), th, th * 0.75, 4),
          [1, 1, 1],
          (_, q) => q * 0.35,
        ),
      );
      if (n && Math.hypot(u, v - 0.6) < 0.75) {
        const s = 0.3 + r() * 0.2;
        grow(u, v, a - s, len * 0.86, th * 0.76, n - 1);
        grow(u, v, a + s * 0.9, len * 0.84, th * 0.76, n - 1);
        if (r() > 0.6) grow(u, v, a, len * 0.7, th * 0.6, n - 2 < 0 ? 0 : n - 2);
      }
    };
    grow(0, -0.05, -0.35, 0.22, 0.022, 7);
    grow(0, -0.05, 0.3, 0.22, 0.022, 7);
    grow(0, -0.05, 0, 0.2, 0.024, 6);
  } else if (kind === 'tubes')
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28,
        R = 0.05 + r() * 0.2,
        H = 0.4 + r() * 0.6,
        w = 0.055 + r() * 0.04,
        g = new THREE.LatheGeometry(
          [
            [w * 0.6, 0],
            [w, H * 0.4],
            [w * 1.12, H * 0.9],
            [w * 1.05, H],
            [w * 0.72, H * 0.98],
            [w * 0.55, H * 0.6],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          14,
        );
      g.rotateZ((r() - 0.5) * 0.4);
      g.rotateX((r() - 0.5) * 0.4);
      g.translate(Math.cos(a) * R, 0, Math.sin(a) * R);
      l.push(
        dye(g, (x, y, z) =>
          Math.hypot(x - Math.cos(a) * R, z - Math.sin(a) * R) < w * 0.8 && y > H * 0.55
            ? [0.12, 0.1, 0.12]
            : [1, 1, 1],
        ),
      );
    }
  else if (kind === 'anemone') {
    l.push(dye(new THREE.CylinderGeometry(0.3, 0.2, 0.16, 20).translate(0, 0.06, 0), [0.5, 0.4, 0.42]));
    for (let i = 0; i < 130; i++) {
      const a = i * 2.4,
        R = 0.3 * Math.sqrt(i / 130),
        H = 0.3 + r() * 0.12,
        o = V(Math.cos(a) * R, 0.12, Math.sin(a) * R),
        e = o.clone().add(V(Math.cos(a) * R * 0.9, H, Math.sin(a) * R * 0.9)),
        c = new THREE.CatmullRomCurve3([
          o,
          o
            .clone()
            .lerp(e, 0.5)
            .add(V(0, 0.05, 0)),
          e,
        ]);
      l.push(
        dye(
          new THREE.TubeGeometry(c, 5, 0.013, 5),
          (_, y) => (y > e.y - 0.05 ? [1.3, 0.75, 1.1] : [0.95, 0.85, 0.7]),
          (_, y) => Math.max(0, y - 0.12) * 1.1,
        ),
      );
      l.push(
        dye(
          new THREE.SphereGeometry(0.018, 6, 5).translate(e.x, e.y, e.z),
          [1.4, 0.7, 1.2],
          (e.y - 0.12) * 1.1,
        ),
      );
    }
  } else
    for (let i = 0; i < 11; i++) {
      const a = r() * 6.28,
        R = r() * 0.28,
        H = 0.25 + r() * 0.5,
        g = new THREE.CapsuleGeometry(0.055 + r() * 0.025, H, 5, 9);
      g.translate(0, H / 2, 0);
      g.rotateZ((r() - 0.5) * 0.7);
      g.rotateX((r() - 0.5) * 0.7);
      g.translate(Math.cos(a) * R, 0, Math.sin(a) * R);
      l.push(dye(g, (_, y) => mix([0.55, 0.55, 0.55], [1.15, 1.15, 1.1], ss(y, 0, 0.6))));
    }
  return join(l);
}
/** One plant of giant kelp, `tall` metres high. */
export function kelp(tall: number, seed: number): Geo {
  const r = rng(seed),
    l: Geo[] = [];
  for (let s = 0; s < 3; s++) {
    const a = s * 2.1 + seed,
      bx = Math.cos(a) * 0.25,
      bz = Math.sin(a) * 0.25,
      at = (k: number) =>
        new THREE.Vector3(bx + Math.sin(k * 5 + s) * 0.35 * k, k * tall, bz + Math.cos(k * 4 + s) * 0.35 * k);
    l.push(
      dye(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3([0, 0.2, 0.4, 0.6, 0.8, 1].map(at)), 24, 0.022, 5),
        [0.42, 0.34, 0.1],
        (_, y) => y / tall,
        10,
      ),
    );
    const n = Math.round(tall * 1.9);
    for (let i = 2; i < n; i++) {
      const k = i / n,
        o = at(k),
        d = i * 2.4 + r(),
        L = 0.65 + r() * 0.4,
        w = 0.1 + r() * 0.03,
        P: number[] = [],
        I: number[] = [],
        c = Math.cos(d),
        q = Math.sin(d);
      for (let j = 0; j <= 7; j++) {
        const t = j / 7,
          u = 0.1 + t * L,
          ww = w * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)) ** 0.8,
          y = o.y + 0.12 * Math.sin(t * 2.4) - 0.32 * t * t + 0.03 * Math.sin(t * 17 + i);
        P.push(
          o.x + c * u - q * ww,
          y + 0.02 * Math.sin(t * 21),
          o.z + q * u + c * ww,
          o.x + c * u + q * ww,
          y - 0.02 * Math.sin(t * 21),
          o.z + q * u - c * ww,
        );
        if (j) {
          const b = (j - 1) * 2;
          I.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setIndex(I);
      g.computeVertexNormals();
      l.push(dye(g, [0.62 + r() * 0.2, 0.46 + r() * 0.12, 0.1], () => k, 10));
      l.push(
        dye(
          new THREE.SphereGeometry(0.035, 6, 5)
            .scale(1, 1.5, 1)
            .translate(o.x + c * 0.07, o.y, o.z + q * 0.07),
          [0.7, 0.56, 0.18],
          k,
          10,
        ),
      );
    }
  }
  return join(l);
}
