import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grove, lush, rng } from './forest';
import { move, plain, rand, shade, stone, type Height, type Patch, type Site } from './monuments';

type Spot = [x: number, y: number, z: number, s: number];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) =>
  move(new THREE.BoxGeometry(w, h, d), x, y, z, ry);
const flat = (l: THREE.BufferGeometry[]) =>
  mergeGeometries(
    l.map((g) => {
      const q = g.index ? g.toNonIndexed() : g;
      for (const k of Object.keys(q.attributes))
        if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
      return q;
    }),
  )!;
/** Trees at random on gentle ground between two heights. */
const scatter = (
  h: Height,
  n: number,
  seed: number,
  at: (r: () => number) => [number, number],
  lo: number,
  hi: number,
  steep: number,
  s0: number,
  s1: number,
  keep = 26,
): Spot[] => {
  const r = rng(seed),
    out: Spot[] = [];
  for (let i = 0; i < n * lush.k; i++) {
    const [x, z] = at(r),
      y = h(x, z);
    if (y < lo || y > hi || Math.hypot(x, z) < keep) continue;
    if (Math.abs(h(x + 5, z) - y) + Math.abs(h(x, z + 5) - y) > steep) continue;
    out.push([x, y - 0.2, z, s0 + r() * (s1 - s0)]);
  }
  return out;
};

function fuji(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rng(8),
    tr: Spot[] = [];
  for (let i = 0; i < 26; i++) {
    const k = i % 2 ? 1 : -1,
      x = k * (15 + r() * 9) + (r() - 0.5) * 6,
      z = -58 + Math.floor(i / 2) * 11.5 + r() * 4;
    if (h(x, z) < 0.35) continue;
    tr.push([x, h(x, z) - 0.1, z, 0.75 + r() * 0.35]);
    walls.push([x, z, 0.35, 0.35, 0]);
  }
  for (let i = 0; i < 110; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (40 + r() * 300),
      z = -66 + r() * 190;
    if (h(x, z) < 0.5) continue;
    tr.push([x, h(x, z) - 0.1, z, 0.7 + r() * 0.5]);
  }
  group.add(
    grove('cherry', tr, patch),
    grove(
      'pine',
      scatter(h, 2600, 5, (q) => [(q() - 0.5) * 3600, -1250 - q() * 1300], 2, 330, 5, 0.7, 1.6),
      patch,
    ),
    grove(
      'pine',
      scatter(h, 260, 6, (q) => [(q() - 0.5) * 900, 90 + q() * 400], 1, 90, 5, 0.6, 1.2),
      patch,
    ),
  );
  // A small red gate by the water, and a stone lantern on each side
  const red = plain(0xb5301c, patch, 0.55),
    dark = plain(0x1d1a19, patch, 0.7),
    gz = -50,
    gy = h(0, gz);
  const post = (x: number) => move(new THREE.CylinderGeometry(0.26, 0.31, 6.4, 18), x, gy + 2.9, gz);
  const top = new THREE.BoxGeometry(9.2, 0.42, 0.62, 24, 1, 1),
    p = top.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.pow(Math.abs(p.getX(i)) / 4.6, 3) * 0.42);
  top.computeVertexNormals();
  const lid = top.clone();
  lid.scale(1.07, 0.55, 1.35);
  group.add(
    new THREE.Mesh(
      flat([
        post(-2.9),
        post(2.9),
        box(7.2, 0.4, 0.34, 0, gy + 4.55, gz),
        box(0.5, 0.95, 0.24, 0, gy + 5.2, gz),
        move(top, 0, gy + 5.95, gz),
      ]),
      red,
    ),
    new THREE.Mesh(
      flat([
        move(lid, 0, gy + 6.28, gz),
        box(0.8, 0.5, 0.8, -2.9, gy + 0.1, gz),
        box(0.8, 0.5, 0.8, 2.9, gy + 0.1, gz),
      ]),
      dark,
    ),
  );
  walls.push([-2.9, gz, 0.5, 0.5, 0], [2.9, gz, 0.5, 0.5, 0]);
  const lamp: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++)
    for (const k of [-1, 1]) {
      const x = k * 6.2,
        z = -40 + i * 13,
        y = h(x, z);
      lamp.push(
        box(0.75, 0.3, 0.75, x, y + 0.1, z),
        move(new THREE.CylinderGeometry(0.15, 0.19, 1.15, 12), x, y + 0.8, z),
        box(0.62, 0.16, 0.62, x, y + 1.42, z),
        box(0.4, 0.4, 0.4, x, y + 1.7, z),
        move(new THREE.ConeGeometry(0.62, 0.42, 6), x, y + 2.1, z),
      );
      walls.push([x, z, 0.4, 0.4, 0]);
    }
  group.add(new THREE.Mesh(flat(lamp), stone(0x8d8b85, patch, { rough: 1 })));
  return { group: shade(group), walls };
}

function moraine(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rand(3);
  group.add(
    grove(
      'pine',
      scatter(
        h,
        5200,
        21,
        (q) => {
          const k = q() < 0.5 ? -1 : 1;
          return [k * (150 + q() ** 1.5 * 620), 200 - q() * 2500];
        },
        1.2,
        330,
        7.5,
        0.9,
        2.1,
        40,
      ),
      patch,
    ),
    grove(
      'pine',
      scatter(h, 300, 22, (q) => [(q() - 0.5) * 420, 60 + q() * 260], 1, 200, 6, 0.8, 1.7, 34),
      patch,
    ),
  );
  // The rock pile that dams the lake, and a red canoe on the shore
  const g = new THREE.IcosahedronGeometry(1, 2),
    p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i),
      q = 0.72 + 0.3 * Math.sin(v.x * 3.1 + v.z * 2.3) * Math.cos(v.y * 2.7);
    p.setXYZ(i, v.x * q, v.y * q * 0.8, v.z * q);
  }
  g.computeVertexNormals();
  const n = 210,
    m = new THREE.InstancedMesh(g, stone(0x8a7f70, patch, { rough: 1.1 }), n),
    M = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const x = 34 + r() * 74,
      z = -34 + r() * 52 - x * 0.12,
      s = 0.5 + r() ** 3 * 3.2;
    M.compose(
      new THREE.Vector3(x, h(x, z) + s * 0.25 + 4.5 * Math.exp(-(((x - 72) / 24) ** 2)) * r(), z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)),
      new THREE.Vector3(s, s, s),
    );
    m.setMatrixAt(i, M);
    if (s > 1.2) walls.push([x, z, s * 0.75, s * 0.75, 0]);
  }
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  group.add(m);
  const boat = (x: number, z: number, a: number, c: number) => {
    const b = new THREE.SphereGeometry(1, 36, 14, 0, 6.2832, Math.PI / 2, Math.PI / 2);
    b.scale(0.44, 0.46, 2.5);
    const k = new THREE.Mesh(b, plain(c, patch, 0.4));
    (k.material as THREE.Material).side = THREE.DoubleSide;
    k.position.set(x, Math.max(h(x, z), 0) + 0.42, z);
    k.rotation.set(0, a, 0.05);
    group.add(k);
  };
  boat(-9, -42, 0.4, 0xa8241b);
  boat(-12.5, -40, 0.62, 0xa8241b);
  boat(-16, -38.5, 0.8, 0xc9902a);
  return { group: shade(group), walls };
}

function iceland(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rand(12);
  // Six-sided columns of basalt, as lava cracks when it cools slowly
  const col = new THREE.CylinderGeometry(0.58, 0.58, 1, 6),
    n = 1100,
    m = new THREE.InstancedMesh(col, stone(0x34312f, patch, { rough: 0.9 }), n),
    M = new THREE.Matrix4(),
    C = new THREE.Color();
  let i = 0;
  for (let b = 0; b < 40 && i < n; b++)
    for (let a = 0; a < 60 && i < n; a++) {
      const x = -92 + a * 1.01 * 1.02 + (b % 2) * 0.51,
        z = 34 + b * 0.89,
        wall = Math.sin(a * 0.11) * 4 + 3,
        d = b - wall;
      if (d < 0) continue;
      const top =
        Math.min(26, 0.5 + d * d * 0.12 + d * 0.9 + r() * 1.8 + 4 * Math.sin(a * 0.23)) *
        (0.35 + 0.65 * Math.sin((a / 60) * Math.PI));
      if (top < 0.4 || (b > 24 && r() < 0.35)) continue;
      const y = h(x, z),
        H = top + 3;
      M.compose(
        new THREE.Vector3(x, y - 3 + H / 2, z),
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler((r() - 0.5) * 0.02, r() < 0.5 ? 0 : 1.047, (r() - 0.5) * 0.02),
        ),
        new THREE.Vector3(1, H, 1),
      );
      m.setMatrixAt(i, M);
      m.setColorAt(i, C.setScalar(0.75 + r() * 0.5));
      i++;
    }
  m.count = i;
  m.castShadow = m.receiveShadow = true;
  m.frustumCulled = false;
  group.add(m);
  walls.push([-62, 58, 30, 19, 0]);
  // Sea stacks: the trolls that did not get home before sunrise
  const stack = (x: number, z: number, w: number, H: number, s: number) => {
    const g = new THREE.CylinderGeometry(0.12, 1, 1, 30, 26),
      p = g.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) + 0.5,
        a = Math.atan2(p.getZ(k), p.getX(k)),
        q =
          1 +
          0.24 * Math.sin(a * 3 + s + y * 4) +
          0.13 * Math.sin(a * 7 + s * 2 - y * 9) +
          0.1 * Math.sin(y * 26 + a * 2);
      p.setXYZ(k, p.getX(k) * w * q + y * y * w * 0.25 * Math.sin(s), y * H - 8, p.getZ(k) * w * q);
    }
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, stone(0x2d2b2a, patch, { rough: 1.3 }));
    o.position.set(x, 0, z);
    group.add(o);
  };
  stack(150, -330, 24, 66, 1);
  stack(204, -352, 17, 58, 2.4);
  stack(238, -340, 10, 34, 4);
  stack(118, -345, 8, 22, 5.2);
  return { group: shade(group), walls };
}

function lavender(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    tr: Spot[] = [],
    cy: Spot[] = [],
    r = rng(5);
  const fx = 62,
    fz = -190,
    fy = h(fx, fz) - 0.4;
  // An old stone farm with a tiled roof
  const wall = stone(0xc9b290, patch, { course: 0.34, block: 0.7 }),
    roof = plain(0x9b4f33, patch, 0.95),
    wood = plain(0x55748f, patch, 0.7);
  const W: THREE.BufferGeometry[] = [],
    R: THREE.BufferGeometry[] = [],
    D: THREE.BufferGeometry[] = [];
  for (const [x, z, w, d, H] of [
    [0, 0, 18, 8.5, 6.6],
    [13.5, 1.2, 10, 7, 4.4],
    [-12.6, -1, 7.5, 6.4, 3.6],
  ] as const) {
    W.push(box(w, H + 1, d, fx + x, fy + H / 2 - 0.5, fz + z));
    const s = new THREE.Shape();
    s.moveTo(-d / 2 - 0.5, 0);
    s.lineTo(0, d * 0.24);
    s.lineTo(d / 2 + 0.5, 0);
    s.lineTo(d / 2 + 0.5, 0.22);
    s.lineTo(0, d * 0.24 + 0.24);
    s.lineTo(-d / 2 - 0.5, 0.22);
    const g = new THREE.ExtrudeGeometry(s, { depth: w + 0.8, bevelEnabled: false });
    g.translate(0, 0, -(w + 0.8) / 2);
    g.rotateY(Math.PI / 2);
    R.push(move(g, fx + x, fy + H, fz + z));
    const t = new THREE.Shape();
    t.moveTo(-d / 2, 0);
    t.lineTo(0, d * 0.24);
    t.lineTo(d / 2, 0);
    const q = new THREE.ExtrudeGeometry(t, { depth: w, bevelEnabled: false });
    q.translate(0, 0, -w / 2);
    q.rotateY(Math.PI / 2);
    W.push(move(q, fx + x, fy + H, fz + z));
    for (let k = 0; k < Math.floor(w / 4); k++)
      for (const y of H > 5 ? [1.6, 4.6] : [1.6]) {
        const wx = fx + x - w / 2 + 2 + k * 4;
        D.push(
          box(0.55, 1.35, 0.1, wx - 0.75, fy + y, fz + z + d / 2 + 0.04),
          box(0.55, 1.35, 0.1, wx + 0.75, fy + y, fz + z + d / 2 + 0.04),
        );
      }
    walls.push([fx + x, fz + z, w / 2, d / 2, 0]);
  }
  group.add(new THREE.Mesh(flat(W), wall), new THREE.Mesh(flat(R), roof), new THREE.Mesh(flat(D), wood));
  for (let i = 0; i < 9; i++)
    cy.push([fx - 27 + i * 6.4, h(fx - 27 + i * 6.4, fz + 11) - 0.1, fz + 11 + r(), 0.75 + r() * 0.35]);
  for (let i = 0; i < 9; i++) {
    const x = fx - 26 + r() * 60,
      z = fz - 12 - r() * 26;
    tr.push([x, h(x, z) - 0.1, z, 0.9 + r() * 0.5]);
  }
  tr.push([-34, h(-34, -96) - 0.1, -96, 1.3]);
  group.add(
    grove('cypress', cy, patch),
    grove(
      'round',
      [
        ...tr,
        ...scatter(
          h,
          1900,
          9,
          (q) => {
            const a = q() * 6.28,
              R0 = 620 + q() * 1700;
            return [Math.cos(a) * R0, Math.sin(a) * R0];
          },
          -90,
          900,
          6,
          0.8,
          1.6,
        ),
      ],
      patch,
    ),
  );
  return { group: shade(group), walls };
}

function sahara(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    cloth = plain(0x5a2f20, patch, 0.95),
    pole = plain(0x3a2a1c, patch, 0.9),
    rug = plain(0x8e2b22, patch, 1),
    glow = new THREE.MeshBasicMaterial({ color: 0xffa040 }),
    lamps: THREE.Mesh[] = [];
  (cloth as THREE.Material).side = THREE.DoubleSide;
  // Tents of a desert camp, low and open to one side
  [
    [-18, -26, 0.5],
    [-6, -36, 0.1],
    [9, -37, -0.2],
  ].forEach(([x, z, a]) => {
    const y = h(x, z),
      g = new THREE.PlaneGeometry(8.4, 6.4, 36, 28),
      p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 4.2,
        v = p.getY(i) / 3.2;
      let q = 0;
      for (const c of [-0.55, 0, 0.55])
        q = Math.max(q, 2.5 * Math.exp(-Math.abs(u - c) * 1.9) * Math.exp(-Math.abs(v) * 0.75));
      p.setXYZ(
        i,
        p.getX(i),
        Math.max(
          0.05,
          q * (1 - 0.6 * Math.pow(Math.abs(v), 3)) +
            0.35 -
            0.55 * Math.pow(Math.max(Math.abs(u), v < 0 ? 0 : v), 6),
        ),
        p.getY(i),
      );
    }
    g.computeVertexNormals();
    const t = new THREE.Group();
    t.add(
      new THREE.Mesh(g, cloth),
      new THREE.Mesh(
        flat([-2.3, 0, 2.3].map((c) => move(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 8), c, 1.4, 0))),
        pole,
      ),
      new THREE.Mesh(box(5.6, 0.04, 3.6, 0, 0.05, -0.2), rug),
    );
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), glow);
    l.position.set(0, 1.75, -1.6);
    lamps.push(l);
    t.add(l);
    t.position.set(x, y, z);
    t.rotation.y = a + Math.PI;
    group.add(t);
    walls.push([x, z, 3.4, 2.2, a]);
  });
  const fire = new THREE.PointLight(0xff8a30, 0, 40, 1.6);
  fire.position.set(-4, h(-4, -24) + 0.8, -24);
  group.add(fire);
  const logs = new THREE.Mesh(
      flat(
        [0, 1, 2, 3, 4].map((i) => {
          const g = new THREE.CylinderGeometry(0.06, 0.07, 1, 7);
          g.rotateX(1.2);
          g.rotateY(i * 1.256);
          return move(g, -4, h(-4, -24) + 0.18, -24);
        }),
      ),
      pole,
    ),
    ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 8).scale(1.6, 0.6, 1.6).translate(-4, h(-4, -24) + 0.1, -24),
      glow,
    );
  group.add(logs, ember);
  const g0 = shade(group);
  for (const l of [...lamps, ember]) l.castShadow = false;
  return {
    group: g0,
    walls,
    tick: (t, _w, night) => {
      fire.intensity = night * (34 + 9 * Math.sin(t * 11) + 6 * Math.sin(t * 17.3));
      glow.color.setRGB(0.35 + night * 6, 0.18 + night * 2.6, 0.06 + night * 0.6);
    },
  };
}

function halong(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    wood = plain(0x4a2f1f, patch, 0.8),
    sail = plain(0xa85a2c, patch, 0.9),
    boats: THREE.Group[] = [];
  (sail as THREE.Material).side = THREE.DoubleSide;
  group.add(
    grove(
      'round',
      scatter(
        h,
        9000,
        31,
        (q) => {
          const a = q() * 6.28,
            R = 30 + Math.sqrt(q()) * 1900;
          return [Math.cos(a) * R, Math.sin(a) * R];
        },
        2,
        400,
        46,
        0.7,
        1.7,
        30,
      ),
      patch,
    ),
  );
  // Junks with ribbed sails
  const make = (x: number, z: number, a: number, s: number) => {
    const b = new THREE.Group(),
      hull = new THREE.BoxGeometry(5.4, 2.6, 19, 6, 3, 24),
      p = hull.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 1.3,
        w = p.getZ(i) / 9.5,
        k = (1 - 0.62 * Math.pow(Math.abs(w), 3)) * (0.72 + 0.28 * (y * 0.5 + 0.5));
      p.setXYZ(
        i,
        p.getX(i) * k,
        p.getY(i) + Math.pow(Math.abs(w), 2.4) * 1.5 * (y * 0.5 + 0.5) + 0.7,
        p.getZ(i),
      );
    }
    hull.computeVertexNormals();
    b.add(
      new THREE.Mesh(
        flat([
          hull,
          box(3.4, 2.1, 7.4, 0, 3, 3.6),
          box(3.9, 0.18, 8.2, 0, 4.15, 3.6),
          move(new THREE.CylinderGeometry(0.11, 0.16, 15, 10), 0, 9, -2),
          move(new THREE.CylinderGeometry(0.09, 0.12, 10, 10), 0, 6.6, -7.4),
        ]),
        wood,
      ),
    );
    for (const [z0, y0, H, W] of [
      [-2, 4.6, 10.4, 6.6],
      [-7.4, 3.6, 7, 4.4],
    ]) {
      const g = new THREE.PlaneGeometry(1, 1, 12, 42),
        q = g.getAttribute('position');
      for (let i = 0; i < q.count; i++) {
        const u = q.getX(i) + 0.5,
          v = q.getY(i) + 0.5,
          wd = W * (0.62 + 0.55 * Math.sin(v * 2.6 + 0.25) - 0.35 * v),
          rib = Math.abs(((v * 7) % 1) - 0.5);
        q.setXYZ(
          i,
          0.55 * Math.sin(u * 3.14) * (0.8 + rib * 0.7),
          y0 + v * H + u * 0.9 * (1 - v),
          z0 - W * 0.22 + u * wd,
        );
      }
      g.computeVertexNormals();
      b.add(new THREE.Mesh(g, sail));
    }
    b.position.set(x, -0.2, z);
    b.rotation.y = a;
    b.scale.setScalar(s);
    b.userData.a = a;
    group.add(b);
    boats.push(b);
  };
  make(46, -150, 1.9, 1);
  make(-120, -330, -1.2, 1.1);
  make(210, -470, 0.7, 1);
  return {
    group: shade(group),
    walls,
    tick: (t) =>
      boats.forEach((b, i) => {
        b.rotation.set(Math.sin(t * 0.6 + i) * 0.012, b.userData.a, Math.sin(t * 0.8 + i * 2) * 0.03);
        b.position.y = -0.2 + Math.sin(t * 0.7 + i) * 0.12;
      }),
  };
}
function kilauea(h: Height): Site {
  const group = new THREE.Group(),
    l = new THREE.PointLight(0xff5a1c, 0, 900, 0.9);
  l.position.set(110, h(110, -640) + 60, -640);
  group.add(l);
  return {
    group,
    walls: [],
    tick: (t, _w, night) => {
      l.intensity = (0.25 + night * 1.6) * (150 + 14 * Math.sin(t * 1.7) + 9 * Math.sin(t * 4.1));
    },
  };
}
export const LANDMARKS2: Record<string, (h: Height, patch: Patch) => Site> = {
  kilauea,
  fuji,
  moraine,
  iceland,
  lavender,
  sahara,
  halong,
};
