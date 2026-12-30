import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type P = [x: number, y: number, z: number, r: number, squash?: number];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
let s = 1;
const R = () => {
  s = (Math.imul(s, 48271) >>> 0) % 2147483647;
  return s / 2147483647;
};
/** A smooth body along a line of points with their own thickness. */
export function tube(pts: P[], ring = 18, along = 6): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
      pts.map((p) => V(p[0], p[1], p[2])),
      false,
      'centripetal',
    ),
    n = (pts.length - 1) * along,
    rad = (t: number, k: 3 | 4) => {
      const f = t * (pts.length - 1),
        i = Math.min(pts.length - 2, Math.floor(f)),
        u = f - i,
        w = u * u * (3 - 2 * u),
        g = (j: number) => pts[j][k] ?? 1;
      return g(i) + (g(i + 1) - g(i)) * w;
    };
  const pos: number[] = [],
    idx: number[] = [],
    side = V(),
    up = V(),
    T = V(),
    c = V();
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    curve.getPoint(t, c);
    curve.getTangent(t, T);
    side.set(0, 0, 1);
    if (Math.abs(T.z) > 0.9) side.set(1, 0, 0);
    up.crossVectors(side, T).normalize();
    side.crossVectors(T, up).normalize();
    const r = rad(t, 3),
      q = rad(t, 4);
    for (let k = 0; k <= ring; k++) {
      const a = (k / ring) * Math.PI * 2,
        x = Math.cos(a) * r,
        y = Math.sin(a) * r * q;
      pos.push(c.x + side.x * x + up.x * y, c.y + side.y * x + up.y * y, c.z + side.z * x + up.z * y);
    }
  }
  for (let i = 0; i < n; i++)
    for (let k = 0; k < ring; k++) {
      const a = i * (ring + 1) + k,
        b = a + ring + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
/** Skin: darker on top, lighter below, with patches. */
function paint(g: THREE.BufferGeometry, top: number, low: number, patch = 0.25) {
  const p = g.attributes.position as THREE.BufferAttribute,
    n = g.attributes.normal as THREE.BufferAttribute,
    c = new Float32Array(p.count * 3),
    a = new THREE.Color(top),
    b = new THREE.Color(low),
    o = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i),
      w =
        Math.sin(x * 2.1 + Math.sin(y * 1.7) * 2) * Math.sin(y * 2.3 + z * 2.9) +
        0.5 * Math.sin(x * 6.3 + z * 5.1) * Math.sin(y * 7.7);
    o.copy(b)
      .lerp(a, Math.min(1, Math.max(0, 0.5 + n.getY(i) * 0.6)))
      .multiplyScalar(1 + w * patch);
    o.toArray(c, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
export const HIDE = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.92,
  side: THREE.DoubleSide,
});
const mesh = (g: THREE.BufferGeometry, m: THREE.Material = HIDE) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = o.receiveShadow = true;
  return o;
};
export interface Beast {
  group: THREE.Group;
  walk: (phase: number, time: number) => void;
}
const limb = (x: number, y: number, z: number, g: THREE.BufferGeometry) => {
  const j = new THREE.Group();
  j.position.set(x, y, z);
  j.add(mesh(g));
  return j;
};
const eye = (g: THREE.Group, x: number, y: number, z: number, r: number) => {
  for (const k of [-1, 1]) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(r, 12, 8),
      new THREE.MeshStandardMaterial({ color: 0x120c06, roughness: 0.1 }),
    );
    m.position.set(x, y, z * k);
    g.add(m);
  }
};

/** A long-necked plant eater, about 24 metres. */
export function sauropod(k = 1): Beast {
  const g = new THREE.Group(),
    T = 0x5a5040,
    L = 0x9c8d70,
    body = new THREE.Group(),
    nk = new THREE.Group(),
    tl = new THREE.Group();
  body.add(
    mesh(
      paint(
        tube(
          [
            [-3.4, 4.6, 0, 1.0, 1.1],
            [-1.8, 4.5, 0, 1.75, 1.15],
            [0.2, 4.55, 0, 2.0, 1.2],
            [2.2, 5.1, 0, 1.7, 1.2],
            [3.6, 5.9, 0, 1.0, 1.15],
          ],
          26,
          8,
        ),
        T,
        L,
      ),
    ),
  );
  nk.position.set(3.2, 5.7, 0);
  nk.add(
    mesh(
      paint(
        mergeGeometries([
          tube(
            [
              [-0.5, -0.2, 0, 1.15, 1.15],
              [1.0, 1.1, 0, 0.78],
              [2.5, 3.0, 0, 0.55],
              [3.9, 5.0, 0, 0.42],
              [5.0, 6.6, 0, 0.36],
              [5.7, 7.3, 0, 0.34],
              [6.3, 7.3, 0, 0.4, 0.95],
              [6.9, 7.05, 0, 0.33, 0.7],
              [7.35, 6.85, 0, 0.2, 0.6],
            ],
            20,
            7,
          ),
        ])!,
        T,
        L,
      ),
    ),
  );
  eye(nk, 6.35, 7.45, 0.33, 0.055);
  tl.position.set(-3.0, 4.6, 0);
  tl.add(
    mesh(
      paint(
        tube(
          [
            [0.4, 0, 0, 1.15, 1.1],
            [-1.8, -0.4, 0, 0.72],
            [-4.4, -1.1, 0, 0.4],
            [-7.4, -1.4, 0, 0.18],
            [-10.8, -1.1, 0, 0.04],
          ],
          16,
          7,
        ),
        T,
        L,
      ),
    ),
  );
  const leg = (front: boolean) =>
    paint(
      tube(
        front
          ? [
              [0, 0.8, 0, 0.75],
              [0.05, -1.2, 0, 0.56],
              [-0.05, -2.5, 0, 0.4],
              [0.05, -4.2, 0, 0.36],
              [0.08, -4.75, 0, 0.47],
              [0.1, -4.95, 0, 0.44],
            ]
          : [
              [0, 0.8, 0, 0.85],
              [0.15, -1.0, 0, 0.68],
              [0.0, -2.3, 0, 0.42],
              [-0.08, -3.8, 0, 0.38],
              [0.05, -4.25, 0, 0.5],
              [0.08, -4.42, 0, 0.46],
            ],
        16,
        5,
      ),
      T,
      L,
    );
  const legs = [
    limb(2.4, 4.95, 1.05, leg(true)),
    limb(2.4, 4.95, -1.05, leg(true)),
    limb(-2.1, 4.42, 1.1, leg(false)),
    limb(-2.1, 4.42, -1.1, leg(false)),
  ];
  body.add(nk, tl);
  g.add(body, ...legs);
  g.scale.setScalar(k);
  return {
    group: g,
    walk: (p, t) => {
      [0, Math.PI, Math.PI * 0.55, Math.PI * 1.55].forEach((o, i) => {
        legs[i].rotation.z = Math.sin(p + o) * 0.26;
      });
      body.position.y = Math.abs(Math.sin(p)) * 0.08;
      nk.rotation.z = Math.sin(t * 0.23) * 0.1 - 0.05;
      nk.rotation.y = Math.sin(t * 0.17) * 0.25;
      tl.rotation.y = Math.sin(p * 0.5 + 1) * 0.18;
    },
  };
}
/** Tyrannosaurus, 12 metres. */
export function rex(k = 1): Beast {
  const g = new THREE.Group(),
    T = 0x4a3d2c,
    L = 0xa0865f,
    body = new THREE.Group(),
    hd = new THREE.Group(),
    jaw = new THREE.Group(),
    tl = new THREE.Group();
  body.position.y = 3.5;
  body.add(
    mesh(
      paint(
        tube(
          [
            [-1.4, 0.05, 0, 0.72, 1.15],
            [0, 0, 0, 1.02, 1.2],
            [1.5, -0.1, 0, 1.05, 1.25],
            [2.6, 0.3, 0, 0.72, 1.2],
            [3.2, 0.95, 0, 0.52, 1.15],
            [3.7, 1.45, 0, 0.46, 1.1],
          ],
          22,
          8,
        ),
        T,
        L,
      ),
    ),
  );
  hd.position.set(3.55, 1.45, 0);
  hd.add(
    mesh(
      paint(
        tube(
          [
            [-0.2, 0, 0, 0.44],
            [0.35, 0.22, 0, 0.5, 0.95],
            [0.9, 0.15, 0, 0.4, 0.85],
            [1.45, 0.02, 0, 0.3, 0.85],
            [1.75, -0.05, 0, 0.17, 0.9],
          ],
          18,
          7,
        ),
        T,
        L,
      ),
    ),
  );
  jaw.position.set(0.15, -0.12, 0);
  jaw.add(
    mesh(
      paint(
        tube(
          [
            [0, 0, 0, 0.3, 0.6],
            [0.7, -0.22, 0, 0.26, 0.5],
            [1.4, -0.22, 0, 0.17, 0.5],
          ],
          14,
          6,
        ),
        T,
        L,
      ),
    ),
  );
  const teeth: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++)
    for (const q of [-1, 1])
      teeth.push(
        new THREE.ConeGeometry(0.03, 0.17, 6)
          .rotateX(Math.PI)
          .translate(0.65 + i * 0.09, -0.2 + i * 0.004, q * (0.3 - i * 0.013)),
      );
  hd.add(
    new THREE.Mesh(
      mergeGeometries(teeth)!,
      new THREE.MeshStandardMaterial({ color: 0xe9e0c8, roughness: 0.4 }),
    ),
    jaw,
  );
  eye(hd, 0.5, 0.42, 0.38, 0.06);
  tl.position.set(-1.2, 0.05, 0);
  tl.add(
    mesh(
      paint(
        tube(
          [
            [0.3, 0, 0, 0.8, 1.1],
            [-1.4, 0.12, 0, 0.52],
            [-3.2, 0.3, 0, 0.3],
            [-5.0, 0.35, 0, 0.13],
            [-6.2, 0.3, 0, 0.03],
          ],
          16,
          6,
        ),
        T,
        L,
      ),
    ),
  );
  body.add(hd, tl);
  for (const q of [-1, 1]) {
    const a = mesh(
      paint(
        tube(
          [
            [2.5, -0.35, q * 0.55, 0.13],
            [2.75, -0.75, q * 0.62, 0.09],
            [3.05, -0.72, q * 0.6, 0.05],
          ],
          8,
          4,
        ),
        T,
        L,
      ),
    );
    body.add(a);
  }
  const leg = () =>
    paint(
      mergeGeometries([
        tube(
          [
            [0, 0.2, 0, 0.62, 1.3],
            [0.45, -0.9, 0, 0.46],
            [0.55, -1.45, 0, 0.27],
            [-0.25, -2.45, 0, 0.17],
            [-0.05, -3.25, 0, 0.17],
            [0.25, -3.4, 0, 0.18],
          ],
          14,
          6,
        ),
        ...[-0.35, 0, 0.35].map((a) =>
          tube(
            [
              [0.05, -3.36, 0, 0.15],
              [0.45, -3.42, a * 0.7, 0.11],
              [0.85, -3.46, a * 1.2, 0.04],
            ],
            8,
            3,
          ),
        ),
      ])!,
      T,
      L,
    );
  const legs = [limb(0, 3.5, 0.62, leg()), limb(0, 3.5, -0.62, leg())];
  g.add(body, ...legs);
  g.scale.setScalar(k);
  return {
    group: g,
    walk: (p, t) => {
      legs[0].rotation.z = Math.sin(p) * 0.42;
      legs[1].rotation.z = -Math.sin(p) * 0.42;
      body.position.y = 3.5 + Math.abs(Math.cos(p)) * 0.12;
      hd.rotation.z = Math.sin(p * 2) * 0.03 + Math.sin(t * 0.3) * 0.08;
      hd.rotation.y = Math.sin(t * 0.37) * 0.3;
      jaw.rotation.z = -0.1 - 0.35 * Math.max(0, Math.sin(t * 0.6)) ** 6;
      tl.rotation.y = Math.sin(p) * 0.14;
    },
  };
}
/** Woolly mammoth, 3.4 metres at the shoulder. */
export function mammoth(k = 1): Beast {
  const g = new THREE.Group(),
    T = 0x3a2415,
    L = 0x5a3c26,
    body = new THREE.Group(),
    hd = new THREE.Group(),
    coat = tube(
      [
        [-1.75, 1.75, 0, 0.55, 1.2],
        [-1.2, 2.05, 0, 1.0, 1.05],
        [0, 2.25, 0, 1.12, 1.12],
        [1.0, 2.65, 0, 1.0, 1.05],
        [1.6, 2.6, 0, 0.6, 1.2],
      ],
      26,
      9,
    ),
    q = coat.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < q.count; i++) {
    const y = q.getY(i);
    if (y < 1.9) q.setY(i, y - (0.12 + 0.24 * Math.abs((Math.sin(i * 12.9898) * 43758.5) % 1)) * (1.9 - y));
  }
  coat.computeVertexNormals();
  body.add(mesh(paint(coat, T, L, 0.35)));
  hd.position.set(1.65, 2.75, 0);
  const trunk = new THREE.Group();
  hd.add(
    mesh(
      paint(
        mergeGeometries([
          tube(
            [
              [-0.35, 0.05, 0, 0.62, 1.15],
              [0.15, 0.42, 0, 0.6, 1.05],
              [0.55, 0.1, 0, 0.46, 1.1],
              [0.72, -0.3, 0, 0.3],
            ],
            20,
            7,
          ),
          tube(
            [
              [-0.05, 0.25, 0.5, 0.05, 3],
              [-0.18, 0.1, 0.72, 0.05, 5],
              [-0.2, -0.1, 0.8, 0.03, 3],
            ],
            10,
            4,
          ),
          tube(
            [
              [-0.05, 0.25, -0.5, 0.05, 3],
              [-0.18, 0.1, -0.72, 0.05, 5],
              [-0.2, -0.1, -0.8, 0.03, 3],
            ],
            10,
            4,
          ),
        ])!,
        T,
        L,
        0.35,
      ),
    ),
    trunk,
  );
  trunk.position.set(0.7, -0.22, 0);
  trunk.add(
    mesh(
      paint(
        tube(
          [
            [0, 0.05, 0, 0.27],
            [0.18, -0.6, 0, 0.2],
            [0.16, -1.25, 0, 0.145],
            [0.32, -1.75, 0, 0.1],
            [0.55, -1.8, 0, 0.07],
          ],
          14,
          6,
        ),
        T,
        L,
        0.2,
      ),
    ),
  );
  const ivory = new THREE.MeshStandardMaterial({ color: 0xe6d8ba, roughness: 0.35 });
  for (const z of [-1, 1])
    hd.add(
      mesh(
        tube(
          [
            [0.6, -0.35, z * 0.22, 0.09],
            [0.95, -1.0, z * 0.42, 0.085],
            [1.55, -1.35, z * 0.62, 0.075],
            [2.15, -1.05, z * 0.55, 0.055],
            [2.35, -0.45, z * 0.28, 0.012],
          ],
          12,
          7,
        ),
        ivory,
      ),
    );
  eye(hd, 0.42, 0.22, 0.47, 0.04);
  body.add(hd);
  const leg = () =>
      paint(
        tube(
          [
            [0, 0.5, 0, 0.44],
            [0, -0.5, 0, 0.36],
            [0, -1.35, 0, 0.27],
            [0.03, -1.75, 0, 0.29],
            [0.04, -1.88, 0, 0.27],
          ],
          14,
          4,
        ),
        T,
        L,
        0.35,
      ),
    legs = [
      limb(1.0, 1.88, 0.52, leg()),
      limb(1.0, 1.88, -0.52, leg()),
      limb(-1.05, 1.88, 0.5, leg()),
      limb(-1.05, 1.88, -0.5, leg()),
    ];
  g.add(body, ...legs);
  g.scale.setScalar(k);
  return {
    group: g,
    walk: (p, t) => {
      [0, Math.PI, Math.PI * 0.5, Math.PI * 1.5].forEach((o, i) => {
        legs[i].rotation.z = Math.sin(p + o) * 0.3;
      });
      body.position.y = Math.abs(Math.sin(p)) * 0.04;
      hd.rotation.z = Math.sin(t * 0.4) * 0.06;
      trunk.rotation.z = Math.sin(t * 0.7) * 0.25;
    },
  };
}
/** A flying reptile with wings of skin, 6 metres wide. */
export function flyer(k = 1): Beast {
  const g = new THREE.Group(),
    skin = new THREE.MeshStandardMaterial({ color: 0x6b4d38, roughness: 0.8, side: THREE.DoubleSide }),
    wing = (z: number) => {
      const j = new THREE.Group(),
        sh = new THREE.BufferGeometry(),
        P: number[] = [],
        q: [number, number][] = [
          [0.45, 0],
          [0.75, 1.0],
          [0.35, 3.1],
          [-0.25, 2.1],
          [-0.55, 1.1],
          [-0.9, 0],
        ];
      for (let i = 1; i < q.length - 1; i++)
        for (const w of [q[0], q[i], q[i + 1]]) P.push(w[0], 0.04 * w[1], w[1] * z);
      sh.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      sh.computeVertexNormals();
      j.add(
        new THREE.Mesh(sh, skin),
        mesh(
          tube(
            [
              [0.42, 0, 0, 0.06],
              [0.75, 0.05, 1.0 * z, 0.045],
              [0.35, 0.12, 3.1 * z, 0.01],
            ],
            6,
            4,
          ),
          skin,
        ),
      );
      return j;
    },
    a = wing(1),
    b = wing(-1);
  g.add(
    mesh(
      paint(
        tube(
          [
            [-1.1, 0, 0, 0.03],
            [-0.5, 0, 0, 0.16],
            [0.3, 0, 0, 0.2],
            [0.8, 0.12, 0, 0.09],
            [1.2, 0.2, 0, 0.14],
            [1.6, 0.12, 0, 0.07],
            [2.3, 0, 0, 0.01],
          ],
          12,
          5,
        ),
        0x5a4030,
        0xb09070,
      ),
    ),
    mesh(
      tube(
        [
          [1.15, 0.28, 0, 0.05, 2],
          [0.7, 0.55, 0, 0.03, 2],
          [0.4, 0.7, 0, 0.01],
        ],
        8,
        4,
      ),
      skin,
    ),
    a,
    b,
  );
  g.scale.setScalar(k);
  return {
    group: g,
    walk: (p) => {
      const f = Math.sin(p) * 0.45 * (0.4 + 0.6 * Math.max(0, Math.sin(p * 0.13))) + 0.1;
      a.rotation.x = -f;
      b.rotation.x = f;
    },
  };
}
let leafT: THREE.CanvasTexture | null = null;
/** One feathered leaf. */
function leaf() {
  if (leafT) return leafT;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const x = c.getContext('2d')!;
  x.strokeStyle = '#fff';
  x.fillStyle = '#fff';
  x.lineWidth = 5;
  x.beginPath();
  x.moveTo(0, 96);
  x.lineTo(508, 96);
  x.stroke();
  for (let i = 0; i < 46; i++) {
    const p = 8 + i * 10.8,
      l = 86 * Math.sin(Math.min(1, (i + 3) / 15) * Math.PI * 0.5) * (1 - (i / 47) ** 2.2);
    for (const q of [-1, 1]) {
      x.beginPath();
      x.moveTo(p, 96);
      x.quadraticCurveTo(p + 10, 96 + q * l * 0.5, p + 24, 96 + q * l);
      x.quadraticCurveTo(p + 16, 96 + q * l * 0.4, p + 9, 96);
      x.fill();
    }
  }
  leafT = new THREE.CanvasTexture(c);
  leafT.anisotropy = 4;
  return leafT;
}
function frond(len: number, wide: number, droop: number, turn: number, lift: number) {
  const g = new THREE.PlaneGeometry(len, wide, 10, 2).translate(len / 2, 0, 0).rotateX(-Math.PI / 2),
    p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / len,
      z = p.getZ(i);
    p.setXYZ(
      i,
      len * (Math.sin(x * 1.2) / 1.2),
      lift * x * len - droop * x * x * len - Math.abs(z) * 0.35,
      z,
    );
  }
  g.computeVertexNormals();
  return g.rotateY(turn);
}
export type Plant = 'grass' | 'fern' | 'conifer' | 'scale' | 'low' | 'tree' | 'dead';
/** A plant as two parts: wood and leaves. */
export function plant(
  kind: Plant,
  seed: number,
): { wood: THREE.BufferGeometry; leaves: THREE.BufferGeometry | null; cut: boolean } {
  s = seed * 7919 + 13;
  R();
  const b = (R() - 0.5) * 0.8;
  if (kind === 'fern') {
    const H = 3 + R() * 4,
      f: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 17; i++)
      f.push(frond(2.6 + R(), 1.0, 0.75 + R() * 0.35, i * 2.399, 0.5 + R() * 0.5).translate(b, H, 0));
    return {
      wood: tube(
        [
          [0, -0.3, 0, 0.28],
          [b * 0.4, H * 0.5, 0, 0.18],
          [b, H, 0, 0.17],
        ],
        9,
        4,
      ),
      leaves: mergeGeometries(f)!,
      cut: true,
    };
  }
  if (kind === 'grass') {
    const p: number[] = [],
      n: number[] = [];
    for (let i = 0; i < 46; i++) {
      const a = R() * 6.283,
        d = R() * 0.42,
        x = Math.cos(a) * d,
        z = Math.sin(a) * d,
        H = 0.22 + R() * 0.38,
        t = R() * 6.283,
        w = 0.009 + R() * 0.007,
        bx = Math.cos(t) * H * 0.45,
        bz = Math.sin(t) * H * 0.45,
        ox = -Math.sin(t) * w,
        oz = Math.cos(t) * w;
      p.push(
        x - ox,
        0,
        z - oz,
        x + ox,
        0,
        z + oz,
        x + bx * 0.35,
        H * 0.62,
        z + bz * 0.35,
        x + ox,
        0,
        z + oz,
        x + bx,
        H,
        z + bz,
        x + bx * 0.35,
        H * 0.62,
        z + bz * 0.35,
      );
      for (let k = 0; k < 6; k++) n.push(bx * 0.4, 1, bz * 0.4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((p.length / 3) * 2).fill(0.5), 2));
    return {
      wood: tube(
        [
          [0, -0.2, 0, 0.01],
          [0, -0.1, 0, 0.01],
        ],
        3,
        1,
      ),
      leaves: g,
      cut: false,
    };
  }
  if (kind === 'low') {
    const f: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) f.push(frond(0.9 + R() * 0.7, 0.42, 0.9, i * 2.399, 0.9 + R() * 0.5));
    return {
      wood: tube(
        [
          [0, -0.1, 0, 0.05],
          [0, 0.05, 0, 0.05],
        ],
        5,
        1,
      ),
      leaves: mergeGeometries(f)!,
      cut: true,
    };
  }
  if (kind === 'scale') {
    const H = 18 + R() * 10,
      f: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 26; i++)
      f.push(
        frond(2.2 + R() * 1.6, 1.1, 0.8, i * 2.399, 1.3 - (i % 5) * 0.35).translate(
          b * 2,
          H + (R() - 0.4) * 2.2,
          0,
        ),
      );
    return {
      wood: tube(
        [
          [0, -0.4, 0, 0.85],
          [0, 1.2, 0, 0.5],
          [b, H * 0.6, 0, 0.36],
          [b * 2, H, 0, 0.24],
        ],
        12,
        5,
      ),
      leaves: mergeGeometries(f)!,
      cut: true,
    };
  }
  if (kind === 'conifer') {
    const H = 13 + R() * 11,
      f: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 46; i++) {
      const k = i / 46,
        l = (1 - k) ** 0.8 * H * 0.24 + 0.5;
      f.push(
        frond(l, l * 0.62, 0.5, i * 2.399, 0.05 - (1 - k) * 0.25).translate(0, H * (0.17 + 0.83 * k), 0),
      );
    }
    return {
      wood: tube(
        [
          [0, -0.4, 0, 0.42],
          [0, H * 0.5, 0, 0.25],
          [0, H, 0, 0.03],
        ],
        9,
        4,
      ),
      leaves: mergeGeometries(f)!,
      cut: true,
    };
  }
  const H = 6 + R() * 6,
    w: THREE.BufferGeometry[] = [
      tube(
        [
          [0, -0.4, 0, 0.42],
          [b * 0.4, H * 0.35, 0, 0.27],
          [b, H * 0.75, 0.2, 0.13],
          [b * 1.3, H * 1.05, 0, 0.03],
        ],
        9,
        4,
      ),
    ],
    l: THREE.BufferGeometry[] = [],
    n = 9;
  for (let i = 0; i < n; i++) {
    const a = i * 2.399,
      y = H * (0.36 + 0.55 * (i / n)),
      q = H * (0.42 - 0.2 * (i / n)) * (0.8 + R() * 0.4),
      ex = Math.cos(a) * q,
      ez = Math.sin(a) * q;
    w.push(
      tube(
        [
          [b * 0.6, y, 0, 0.12],
          [ex * 0.5, y + q * 0.34, ez * 0.5, 0.07],
          [ex, y + q * 0.55, ez, 0.015],
        ],
        6,
        3,
      ),
    );
    if (kind === 'tree')
      for (let j = 0; j < 9; j++)
        l.push(
          frond(1.7 + R(), 1.5, 0.45, R() * 6.28, R() - 0.2).translate(
            ex * (0.55 + R() * 0.5) + (R() - 0.5) * 1.6,
            y + q * 0.5 + (R() - 0.5) * 1.8,
            ez * (0.55 + R() * 0.5) + (R() - 0.5) * 1.6,
          ),
        );
  }
  return { wood: mergeGeometries(w)!, leaves: l.length ? mergeGeometries(l)! : null, cut: true };
}
/** Many copies of a few plants, standing in a clearing. */
export function grove(
  kind: Plant,
  n: number,
  near: number,
  far: number,
  bark: number,
  green: number,
  wind: { value: number },
  open = 0.62,
) {
  const g = new THREE.Group(),
    wood = new THREE.MeshStandardMaterial({ color: bark, roughness: 0.95 }),
    leafM = new THREE.MeshStandardMaterial({
      color: green,
      roughness: 0.75,
      side: THREE.DoubleSide,
      alphaMap: kind === 'grass' ? null : leaf(),
      alphaTest: kind === 'grass' ? 0 : 0.4,
    });
  leafM.onBeforeCompile = (q) => {
    q.uniforms.uW = wind;
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uW;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n{ vec4 w=instanceMatrix*vec4(position,1.); transformed.xz+=sin(uW*1.3+w.xz*.35+position.y*.4)*.035*length(position.xz); transformed.y+=sin(uW*2.1+w.x*.5+position.x)*.02*length(position.xz); }',
      );
  };
  const kinds = 4,
    m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    c = new THREE.Color();
  for (let k = 0; k < kinds; k++) {
    const p = plant(kind, k + 1 + kind.length),
      cnt = Math.ceil(n / kinds),
      a = new THREE.InstancedMesh(p.wood, wood, cnt),
      b = p.leaves ? new THREE.InstancedMesh(p.leaves, leafM, cnt) : null;
    s = 97 + k * 131 + kind.length * 17;
    for (let i = 0; i < cnt; i++) {
      let az = 0;
      for (let t = 0; t < 9; t++) {
        az = R() * Math.PI * 2 - Math.PI;
        if (Math.abs(az) > open || R() < 0.05) break;
      }
      const d = near + (far - near) * R() ** 0.7,
        z = 0.75 + R() * 0.55;
      m.compose(
        V(Math.sin(az) * d, 2.7, -Math.cos(az) * d),
        q.setFromAxisAngle(V(0, 1, 0), R() * 6.28),
        V(z, z * (0.9 + R() * 0.25), z),
      );
      a.setMatrixAt(i, m);
      b?.setMatrixAt(i, m);
      b?.setColorAt(
        i,
        c
          .setHSL(0.02 * (R() - 0.5), 0, 0.7 + R() * 0.5)
          .setRGB(0.75 + R() * 0.4, 0.8 + R() * 0.35, 0.7 + R() * 0.3),
      );
    }
    a.castShadow = true;
    a.receiveShadow = true;
    a.frustumCulled = false;
    g.add(a);
    if (b) {
      b.castShadow = true;
      b.frustumCulled = false;
      g.add(b);
    }
  }
  return g;
}
