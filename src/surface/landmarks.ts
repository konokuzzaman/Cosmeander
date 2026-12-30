import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { forest, grove, leafMaterial, lush, rng } from './forest';
import { move, plain, rand, shade, stone, type Height, type Patch, type Site } from './monuments';
import { amazonRiver, wallZ } from './shared';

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
/** A slab with openings that end in an arch. Origin at the foot, in the middle. */
function arcade(
  w: number,
  h: number,
  depth: number,
  holes: { x: number; y: number; w: number; h: number; point?: boolean }[],
) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.lineTo(-w / 2, h);
  s.closePath();
  for (const o of holes) {
    const p = new THREE.Path(),
      r = o.w / 2,
      y0 = o.y + 0.001,
      ys = o.y + o.h - (o.point ? r * 1.15 : r);
    p.moveTo(o.x - r, y0);
    p.lineTo(o.x + r, y0);
    p.lineTo(o.x + r, ys);
    if (o.point) {
      p.bezierCurveTo(o.x + r, ys + r * 0.62, o.x + r * 0.45, ys + r * 0.95, o.x, ys + r * 1.15);
      p.bezierCurveTo(o.x - r * 0.45, ys + r * 0.95, o.x - r, ys + r * 0.62, o.x - r, ys);
    } else p.absarc(o.x, ys, r, 0, Math.PI, false);
    p.closePath();
    s.holes.push(p);
  }
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }).translate(
    0,
    0,
    -depth / 2,
  );
}
/** Still water that mirrors what stands beside it. */
function mirror(w: number, d: number) {
  const g = new THREE.PlaneGeometry(w, d);
  if (lush.k < 0.9) {
    const m = new THREE.Mesh(
      g,
      new THREE.MeshStandardMaterial({
        color: 0x2a3d44,
        roughness: 0.06,
        metalness: 0.7,
        envMapIntensity: 1.4,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    return m;
  }
  const m = new Reflector(g, {
    textureWidth: 1024,
    textureHeight: 1024,
    clipBias: 0.02,
    multisample: 0,
    shader: {
      name: 'pool',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uT: { value: 0 },
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; void main(){ vUv=textureMatrix*vec4(position,1.); vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; varying vec4 vUv; varying vec3 vW; void main(){ vec2 n=vec2(sin(vW.x*3.1+uT*.9)+sin(vW.z*2.3-uT*.7+vW.x),sin(vW.z*3.7+uT*.8)+sin(vW.x*2.9+vW.z*1.3))*.0011; vec3 V=normalize(cameraPosition-vW); float F=.04+.96*pow(max(1.-max(V.y,0.),0.),4.); vec3 c=texture2D(tDiffuse,vUv.xy/vUv.w+n).rgb; gl_FragColor=vec4(mix(vec3(.012,.035,.034),c,clamp(F+.12,0.,.94)),1.); }`,
    },
  });
  (m.material as THREE.ShaderMaterial).toneMapped = false;
  m.getRenderTarget().texture.type = THREE.HalfFloatType;
  m.rotation.x = -Math.PI / 2;
  return m;
}

// --- forests ----------------------------------------------------------------
/** A wooden tower to climb above the trees, with a deck. */
function tower(x: number, z: number, y0: number, tall: number, half: number, patch: Patch) {
  const L: THREE.BufferGeometry[] = [],
    n = Math.round(tall / 4);
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    L.push(box(0.32, tall + 1, 0.32, a * half * 0.86, tall / 2 - 0.5, b * half * 0.86));
  for (let k = 0; k < n; k++) {
    const y = (k + 0.5) * (tall / n);
    for (let i = 0; i < 4; i++) {
      L.push(
        move(
          new THREE.BoxGeometry(half * 2.4, 0.14, 0.14),
          Math.sin(i * 1.571) * half * 0.86,
          y,
          Math.cos(i * 1.571) * half * 0.86,
          i * 1.571,
          0,
          (k % 2 ? 1 : -1) * 0.95,
        ),
        box(
          half * 1.8,
          0.2,
          0.16,
          Math.sin(i * 1.571) * half * 0.86,
          y - tall / n / 2,
          Math.cos(i * 1.571) * half * 0.86,
          i * 1.571,
        ),
      );
    }
  }
  for (let i = -5; i <= 5; i++) L.push(box((half * 2) / 11.4, 0.1, half * 2, (i / 5.5) * half, tall, 0));
  for (let i = 0; i < 4; i++)
    for (const h of [0.55, 1.08])
      L.push(
        box(
          half * 2,
          0.07,
          0.07,
          Math.sin(i * 1.571) * half,
          tall + h,
          Math.cos(i * 1.571) * half,
          i * 1.571,
        ),
      );
  for (let i = 0; i < 24; i++) {
    const a = Math.floor(i / 6),
      f = (i % 6) / 3 - 1;
    L.push(
      box(
        0.07,
        1.1,
        0.07,
        Math.sin(a * 1.571) * half + Math.cos(a * 1.571) * f * half,
        tall + 0.55,
        Math.cos(a * 1.571) * half - Math.sin(a * 1.571) * f * half,
      ),
    );
  }
  const roofG = new THREE.ConeGeometry(half * 1.75, 1.6, 4).rotateY(0.785).translate(0, tall + 3.4, 0);
  for (const [a, b] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ])
    L.push(box(0.12, 2.8, 0.12, a * half * 0.95, tall + 1.3, b * half * 0.95));
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(flat(L), plain(0x6d5238, patch, 0.95)),
    new THREE.Mesh(roofG, plain(0x5d4a2b, patch, 1)),
  );
  g.position.set(x, y0, z);
  return g;
}
function canoe(patch: Patch, len = 7) {
  const P: number[] = [],
    I: number[] = [],
    S = 24,
    C = 8;
  for (let i = 0; i <= S; i++) {
    const f = (i / S) * 2 - 1,
      w = 0.52 * Math.pow(Math.max(0, 1 - f * f), 0.55) + 0.02;
    for (let k = 0; k <= C; k++) {
      const a = (k / C) * Math.PI;
      P.push(f * len * 0.5, 0.45 + 0.35 * f ** 4 - Math.sin(a) * 0.52, -Math.cos(a) * w);
      if (i && k) {
        const o = i * (C + 1) + k;
        I.push(o, o - 1, o - C - 1, o - 1, o - C - 2, o - C - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return new THREE.Mesh(g, plain(0x4c3522, patch, 0.9, 0, THREE.DoubleSide));
}
function amazon(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    TX = -46,
    TZ = -52,
    TY = h(TX, TZ),
    TH = 41,
    half = 2.6;
  group.add(tower(TX, TZ, TY, TH, half, patch));
  walls.push([TX, TZ, half * 0.95, half * 0.95, 0]);
  // A round house of poles and palm leaves in the clearing
  const hx = 17,
    hz = -13,
    hy = h(hx, hz),
    posts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 6.283;
    posts.push(
      new THREE.CylinderGeometry(0.11, 0.13, 3, 7).translate(Math.cos(a) * 4.1, 1.4, Math.sin(a) * 4.1),
    );
  }
  posts.push(new THREE.CylinderGeometry(0.15, 0.17, 6.6, 8).translate(0, 3.2, 0));
  const house = new THREE.Group();
  const thatch = stone(0x7a6238, patch, { course: 0.32, block: 0.13 });
  house.add(
    new THREE.Mesh(flat(posts), plain(0x5e4830, patch, 1)),
    new THREE.Mesh(new THREE.ConeGeometry(5.6, 4.4, 28, 6, true).translate(0, 4.6, 0), thatch),
  );
  (thatch as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  house.position.set(hx, hy, hz);
  group.add(house);
  walls.push([hx, hz, 0.4, 0.4, 0]);
  const c = canoe(patch);
  const cz = -183 - 70 * Math.sin(-20 / 300) - 26 * Math.sin(-20 / 95 + 1);
  c.position.set(-20, Math.max(h(-20, cz), -1.35) + 0.1, cz);
  c.rotation.set(0.04, 0.5, 0.03);
  group.add(c);
  // Giant water lilies near the bank
  const pads: THREE.BufferGeometry[] = [],
    r = rand(7);
  for (let i = 0; i < 260 && pads.length < 60; i++) {
    const x = -90 + r() * 120,
      z = -205 - r() * 40 - 70 * Math.sin(x / 300) - 26 * Math.sin(x / 95 + 1) + 25,
      R = 0.5 + r() * 0.8;
    if (h(x, z) > -1.7) continue;
    pads.push(new THREE.CylinderGeometry(R, R * 0.96, 0.1, 20, 1, false, 0.1, 6.0).translate(x, -1.17, z));
  }
  if (pads.length) group.add(new THREE.Mesh(flat(pads), plain(0x47702c, patch, 0.6)));
  const trail = (x: number, z: number) => {
      const t = THREE.MathUtils.clamp((4 - z) / 200, 0, 1);
      return Math.abs(x + 26 * Math.sin(t * 5) * t + 8 * t) < 1.5 && z < 6 && z > -190;
    },
    path2 = (x: number, z: number) => {
      const t = THREE.MathUtils.clamp(-x / 46, 0, 1);
      return x < 2 && x > -48 && Math.abs(z + 52 * t + 5 * Math.sin(t * 6)) < 1.3;
    };
  const free = (x: number, z: number) => {
    const d = Math.hypot(x, z - 2);
    return (
      d > 13 + 3 * Math.sin(Math.atan2(z, x) * 5) &&
      Math.hypot(x - hx, z - hz) > 7.5 &&
      Math.hypot(x - TX, z - TZ) > 9.5 &&
      !trail(x, z) &&
      !path2(x, z) &&
      !clearOf(x, z) &&
      amazonRiver(x, z)[0] > amazonRiver(x, z)[1] + 5
    );
  };
  let clearOf = (_x: number, _z: number) => false;
  const w = forest({ height: h, patch, water: -1.2, free, kind: 'rain' });
  clearOf = (x, z) => ships.some(([a, b]) => Math.hypot(x - a, z - b) < 11);
  group.add(w.group);
  const ships: [number, number][] = [];
  const s: Site = {
    group: shade2(group, w.group),
    walls,
    solids: w.solids,
    near: w.near,
    tick: w.tick,
    light: w.light,
    floor: (x, z) =>
      Math.abs(x - TX) < half - 0.25 && Math.abs(z - TZ) < half - 0.25 ? TY + TH + 0.05 : undefined,
  };
  s.clear = (x, z) => {
    ships.length = 0;
    ships.push([x, z]);
  };
  return s;
}
/** Shadows for the things built, but not for the forest, which has its own rules. */
const shade2 = (g: THREE.Group, skip: THREE.Object3D) => {
  for (const c of g.children) if (c !== skip) shade(c);
  return g;
};
function sundarban(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    TX = 30,
    TZ = -44,
    TY = h(TX, TZ),
    TH = 15,
    half = 2.2,
    L: THREE.BufferGeometry[] = [];
  group.add(tower(TX, TZ, TY, TH, half, patch));
  walls.push([TX, TZ, half, half, 0]);
  // A plank path on stilts from the clearing to the river
  const way = (t: number): [number, number] => [-6 - 14 * Math.sin(t * 4) - 18 * t, -8 - 92 * t],
    N = 74,
    top = 2.6;
  for (let i = 0; i < N; i++) {
    const [x, z] = way(i / N),
      [x2, z2] = way((i + 1) / N),
      a = Math.atan2(x2 - x, z2 - z);
    L.push(box(1.7, 0.09, 1.16, x, top, z, a));
    if (i % 3 === 0)
      for (const s of [-0.8, 0.8])
        L.push(
          box(0.13, 5.6, 0.13, x + Math.cos(a) * s, top - 1.6, z - Math.sin(a) * s),
          box(
            0.06,
            0.06,
            3.9,
            x + Math.cos(a) * s + Math.sin(a) * 1.7,
            top + 1.0,
            z - Math.sin(a) * s + Math.cos(a) * 1.7,
            a,
          ),
        );
  }
  for (let i = 0; i < 7; i++) L.push(box(1.7, 0.1, 0.5, -6, (top * (i + 0.5)) / 7, -8 + 3.1 * (1 - i / 7)));
  group.add(new THREE.Mesh(flat(L), plain(0x7a664c, patch, 0.95)));
  const boat = canoe(patch, 9);
  const [ex, ez] = way(1);
  boat.position.set(ex + 3, 0.05, ez - 4);
  boat.rotation.y = 0.4;
  group.add(boat);
  const onWay = (x: number, z: number) => {
    const t = THREE.MathUtils.clamp((-8 - z) / 92, 0, 1),
      [a, b] = way(t);
    return Math.hypot(x - a, z - b);
  };
  const ships: [number, number][] = [],
    w = forest({
      height: h,
      patch,
      water: 0,
      kind: 'mangrove',
      free: (x, z) =>
        Math.hypot(x, z - 2) > 11 &&
        onWay(x, z) > 1.7 &&
        Math.hypot(x - TX, z - TZ) > 3.6 &&
        !ships.some(([a, b]) => Math.hypot(x - a, z - b) < 10),
    });
  group.add(w.group);
  const s: Site = {
    group: shade2(group, w.group),
    walls,
    solids: w.solids,
    near: w.near,
    tick: (t, k, n) => {
      w.tick(t, k, n);
      boat.rotation.x = Math.sin(t * 0.9) * 0.03;
      boat.position.y = 0.05 + Math.sin(t * 0.7) * 0.03;
    },
    floor: (x, z) => {
      if (Math.abs(x - TX) < half - 0.25 && Math.abs(z - TZ) < half - 0.25) return TY + TH + 0.05;
      if (z < -4.6 && z > -100.4 && onWay(x, z) < 0.85) return top + 0.05;
      if (Math.abs(x + 6) < 0.8 && z >= -8 && z < -4.8) return Math.max(h(x, z), top * (1 - (z + 8) / 3.2));
      return undefined;
    },
  };
  s.clear = (x, z) => {
    ships.length = 0;
    ships.push([x, z]);
  };
  return s;
}

// --- buildings --------------------------------------------------------------
function taj(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    cz = -190,
    y0 = h(0, cz),
    white = stone(0xb9b3a8, patch, { course: 1.6, block: 3.4, rough: 0.15 }),
    red = stone(0x8a5443, patch, { course: 0.7, block: 1.5 }),
    inlay = plain(0x5c5148, patch, 0.6),
    dim = plain(0x8d877f, patch, 0.9),
    gold = plain(0xd9a93c, patch, 0.3, 0.9);
  const W: THREE.BufferGeometry[] = [],
    I: THREE.BufferGeometry[] = [],
    D: THREE.BufferGeometry[] = [],
    P = 6.7,
    top = 33;
  group.add(new THREE.Mesh(box(300, 1.4, 118, 0, y0 + 0.2, cz), red));
  W.push(box(95.4, P, 95.4, 0, P / 2 + 0.9, 0));
  const b = P + 0.9;
  // Eight fronts: four wide ones with a great portal, four narrow ones across the corners
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      s = Math.sin(a),
      c = Math.cos(a),
      at = (g: THREE.BufferGeometry, d: number, y = b, r = a) =>
        move(g, Math.sin(r) * d, y, Math.cos(r) * d, r);
    W.push(at(arcade(21, top + 6.5, 4.2, [{ x: 0, y: 0, w: 14, h: 26, point: true }]), 27.6));
    D.push(at(new THREE.BoxGeometry(14.4, 27, 0.6).translate(0, 13.5, 0), 21.5));
    W.push(
      at(
        arcade(14, 26, 0.8, [
          { x: 0, y: 0, w: 3.4, h: 8, point: true },
          { x: 0, y: 11, w: 4.2, h: 7.6, point: true },
        ]),
        22.3,
      ),
    );
    for (const k of [-1, 1])
      W.push(
        at(
          arcade(9.6, top, 2.4, [
            { x: 0, y: 1, w: 5.6, h: 12.5, point: true },
            { x: 0, y: 17, w: 5.6, h: 12.5, point: true },
          ]).translate(k * 15.2, 0, 0),
          27,
        ),
      );
    D.push(at(new THREE.BoxGeometry(40, top - 1, 0.5).translate(0, top / 2 - 0.5, 0), 24.6));
    const r = a + Math.PI / 4;
    W.push(
      at(
        arcade(12.2, top, 2.4, [
          { x: 0, y: 1, w: 6.4, h: 12.8, point: true },
          { x: 0, y: 17, w: 6.4, h: 12.8, point: true },
        ]),
        32.6,
        b,
        r,
      ),
    );
    D.push(at(new THREE.BoxGeometry(11.6, top - 1, 0.5).translate(0, top / 2 - 0.5, 0), 30.6, b, r));
    for (const [w0, h0, x0, yy] of [
      [19.6, 0.5, 0, top + 4.6],
      [0.5, top + 3, -9.2, (top + 3) / 2 + 1.4],
      [0.5, top + 3, 9.2, (top + 3) / 2 + 1.4],
    ])
      I.push(at(new THREE.BoxGeometry(w0, h0, 0.12).translate(x0, 0, 0), 29.74, b + yy));
    void s;
    void c;
  }
  const oct = new THREE.Shape();
  [
    [-20, 28.4],
    [20, 28.4],
    [28.4, 20],
    [28.4, -20],
    [20, -28.4],
    [-20, -28.4],
    [-28.4, -20],
    [-28.4, 20],
  ].forEach(([x, z], i) => (i ? oct.lineTo(x, z) : oct.moveTo(x, z)));
  W.push(
    new THREE.ExtrudeGeometry(oct, { depth: 1.6, bevelEnabled: false })
      .rotateX(-Math.PI / 2)
      .translate(0, b + top - 1.4, 0),
  );
  const onion = (R: number, y: number, x = 0, z = 0) => {
    const p: THREE.Vector2[] = [];
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      if (f < 0.8) {
        const a = -0.5 + (f / 0.8) * 1.72;
        p.push(new THREE.Vector2(R * Math.cos(a), R * 0.91 * (Math.sin(a) + 0.479)));
      } else {
        const t = (f - 0.8) / 0.2,
          r0 = Math.cos(1.22),
          y0 = Math.sin(1.22) + 0.479;
        p.push(
          new THREE.Vector2(
            Math.max(0.01, R * r0 * Math.pow(1 - t, 1.35)),
            R * 0.91 * (y0 + 0.255 * Math.pow(t, 0.85)),
          ),
        );
      }
    }
    return new THREE.LatheGeometry(p, 56).translate(x, y, z);
  };
  W.push(
    new THREE.CylinderGeometry(14.4, 14.8, 9.5, 56).translate(0, b + top + 4.6, 0),
    onion(14.2, b + top + 9.2),
  );
  const F: THREE.BufferGeometry[] = [
    new THREE.CylinderGeometry(0.16, 0.7, 7.5, 10).translate(0, b + top + 9.2 + 21.6 + 3, 0),
    new THREE.SphereGeometry(0.9, 14, 10).translate(0, b + top + 33, 0),
  ];
  const kiosk = (x: number, z: number, y: number, R: number, t: number) => {
    for (let i = 0; i < 8; i++) {
      const a = i * 0.7854;
      W.push(
        new THREE.CylinderGeometry(R * 0.09, R * 0.09, t, 7).translate(
          x + Math.cos(a) * R * 0.86,
          y + t / 2,
          z + Math.sin(a) * R * 0.86,
        ),
      );
    }
    W.push(
      new THREE.CylinderGeometry(R * 1.22, R * 1.02, t * 0.12, 24).translate(x, y + t * 1.05, z),
      onion(R * 0.92, y + t * 1.1, x, z),
    );
    F.push(new THREE.CylinderGeometry(0.05, 0.16, R * 0.9, 7).translate(x, y + t * 1.1 + R * 1.75, z));
  };
  for (const [x, z] of [
    [-17.5, -17.5],
    [17.5, -17.5],
    [-17.5, 17.5],
    [17.5, 17.5],
  ])
    kiosk(x, z, b + top, 4.6, 6);
  for (const [x, z] of [
    [-44, -44],
    [44, -44],
    [-44, 44],
    [44, 44],
  ]) {
    W.push(new THREE.CylinderGeometry(1.9, 2.9, 35, 28).translate(x, b + 17.5, z));
    for (const y of [11.5, 23, 34.6])
      W.push(new THREE.CylinderGeometry(3.4, 2.4, 0.9, 28).translate(x, b + y, z));
    kiosk(x, z, b + 35, 2.1, 3.4);
    I.push(
      ...[6, 17, 29].map((y) =>
        new THREE.TorusGeometry(2.72 - y * 0.027, 0.09, 6, 28).rotateX(1.571).translate(x, b + y, z),
      ),
    );
  }
  const tomb = new THREE.Group();
  tomb.add(
    new THREE.Mesh(flat(W), white),
    new THREE.Mesh(flat(I), inlay),
    new THREE.Mesh(flat(D), dim),
    new THREE.Mesh(flat(F), gold),
  );
  tomb.position.set(0, y0, cz);
  group.add(tomb);
  walls.push([0, cz, 48, 48, 0]);
  // Mosque and its twin, in red sandstone
  for (const s of [-1, 1]) {
    const g: THREE.BufferGeometry[] = [
        arcade(46, 19, 14, [
          { x: 0, y: 0, w: 11, h: 15.5, point: true },
          { x: -15.5, y: 0, w: 7, h: 11, point: true },
          { x: 15.5, y: 0, w: 7, h: 11, point: true },
        ]),
      ],
      m: THREE.BufferGeometry[] = [onion(6.4, 20.5), onion(4.6, 19.5, -15), onion(4.6, 19.5, 15)];
    const q = new THREE.Group();
    q.add(
      new THREE.Mesh(
        flat([...g, box(46, 18, 1, 0, 9, -5), new THREE.CylinderGeometry(6, 6, 3, 30).translate(0, 20, 0)]),
        red,
      ),
      new THREE.Mesh(flat(m), white),
    );
    q.position.set(s * 122, y0 + 0.9, cz);
    q.rotation.y = (-s * Math.PI) / 2;
    group.add(q);
    walls.push([s * 122, cz, 8, 24, 0]);
  }
  // Pools, rims, cypress rows, lawns' trees
  const rims: THREE.BufferGeometry[] = [],
    pools: THREE.Object3D[] = [];
  for (const [z, d] of [
    [-54, 116],
    [76, 112],
  ]) {
    const m = mirror(7.2, d);
    m.position.set(0, h(0, z) + 0.34, z);
    group.add(m);
    pools.push(m);
    for (const k of [-1, 1])
      rims.push(
        box(0.9, 0.7, d + 1.8, k * 4.05, h(0, z) + 0.16, z),
        box(9, 0.7, 0.9, 0, h(0, z) + 0.16, z + k * (d / 2 + 0.45)),
      );
    walls.push([0, z, 4.4, d / 2 + 0.8, 0]);
  }
  rims.push(box(17, 1.3, 17, 0, h(0, 12) + 0.35, 12));
  const sq = mirror(12, 12);
  sq.position.set(0, h(0, 12) + 1.08, 12);
  group.add(sq);
  pools.push(sq);
  walls.push([0, 12, 8.6, 8.6, 0]);
  group.add(new THREE.Mesh(flat(rims), stone(0xa99d8c, patch, { rough: 0.4 })));
  const cy: [number, number, number, number][] = [],
    ro: typeof cy = [],
    r = rand(4);
  for (let z = -108; z < 134; z += 7.6) {
    if (Math.abs(z - 12) < 12) continue;
    for (const k of [-1, 1]) cy.push([k * 10.6, h(k * 10.6, z) - 0.1, z, 0.72 + r() * 0.12]);
  }
  for (let i = 0; i < 90; i++) {
    const x = (r() < 0.5 ? -1 : 1) * (52 + r() * 92),
      z = -100 + r() * 240;
    ro.push([x, h(x, z) - 0.1, z, 0.8 + r() * 0.6]);
  }
  group.add(grove('cypress', cy, patch), grove('round', ro, patch));
  // The great gate behind you
  const gate = new THREE.Group();
  gate.add(
    new THREE.Mesh(
      flat([
        arcade(41, 26, 20, [
          { x: 0, y: 0, w: 12.5, h: 20, point: true },
          { x: -15, y: 0, w: 5.4, h: 10, point: true },
          { x: 15, y: 0, w: 5.4, h: 10, point: true },
          { x: -15, y: 12.6, w: 5.4, h: 9.4, point: true },
          { x: 15, y: 12.6, w: 5.4, h: 9.4, point: true },
        ]),
      ]),
      red,
    ),
    new THREE.Mesh(flat(Array.from({ length: 11 }, (_, i) => onion(0.95, 26.6, (i - 5) * 1.95, -8))), white),
  );
  gate.position.set(0, h(0, 176), 176);
  group.add(gate);
  walls.push([-13.6, 176, 7, 10, 0], [13.6, 176, 7, 10, 0]);
  for (const k of [-1, 1]) {
    group.add(
      new THREE.Mesh(box(130, 9, 1.4, k * 85, h(0, 176) + 4, 176), red),
      new THREE.Mesh(box(1.4, 9, 290, k * 150, h(0, 40) + 4, 32), red),
    );
    walls.push([k * 85, 176, 65, 1, 0], [k * 150, 32, 1, 145, 0]);
  }
  group.traverse((m) => {
    if (m instanceof THREE.Mesh && !pools.includes(m)) {
      m.castShadow = m.receiveShadow = true;
    }
  });
  return {
    group,
    walls,
    tick: (t) => {
      for (const p of pools) {
        const u = ((p as THREE.Mesh).material as THREE.ShaderMaterial).uniforms;
        if (u?.uT) u.uT.value = t;
      }
    },
  };
}

function eiffel(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    cz = -60,
    y0 = h(0, cz),
    M4 = new THREE.Matrix4(),
    beams: THREE.Matrix4[] = [],
    beam = (a: THREE.Vector3, b: THREE.Vector3, w: number) => {
      const d = b.clone().sub(a),
        l = d.length(),
        up = Math.abs(d.y / l) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0),
        q = new THREE.Quaternion().setFromRotationMatrix(M4.lookAt(new THREE.Vector3(), d, up));
      beams.push(
        new THREE.Matrix4().compose(
          a.clone().add(b).multiplyScalar(0.5),
          q,
          new THREE.Vector3(w, w, l + w * 0.5),
        ),
      );
    };
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
    out = (y: number) => 60.4 * Math.exp(-y / 94) + 2.1,
    leg = (y: number) =>
      y > 182 ? 0 : 25.5 * Math.exp(-y / 128) * Math.sqrt(Math.max(0, 1 - y / 184)) + 0.0;
  const face = (c: THREE.Vector3[], d: THREE.Vector3[], w: number, fine: number) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      beam(c[i], d[i], w);
      beam(c[i], c[j], w * 0.5);
      beam(c[i], d[j], w * 0.42);
      beam(c[j], d[i], w * 0.42);
      if (fine) {
        const m = c[i].clone().add(c[j]).multiplyScalar(0.5),
          n = d[i].clone().add(d[j]).multiplyScalar(0.5),
          p = c[i].clone().add(d[i]).multiplyScalar(0.5),
          q = c[j].clone().add(d[j]).multiplyScalar(0.5);
        beam(m, p, w * 0.24);
        beam(m, q, w * 0.24);
        beam(n, p, w * 0.24);
        beam(n, q, w * 0.24);
        beam(p, q, w * 0.24);
      }
    }
  };
  const levels: number[] = [];
  for (let y = 0; y < 182; y += Math.max(6.5, 15 - y * 0.05)) levels.push(y);
  levels.push(182);
  for (let k = 0; k + 1 < levels.length; k++) {
    const a = levels[k],
      b = levels[k + 1];
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const q = (y: number) => {
        const o = out(y),
          i = o - Math.max(leg(y), 1.2);
        return [V(sx * o, y, sz * o), V(sx * i, y, sz * o), V(sx * i, y, sz * i), V(sx * o, y, sz * i)];
      };
      face(q(a), q(b), 1.25 - a * 0.0035, lush.k > 0.7 ? 1 : 0);
    }
  }
  for (let y = 182, s = 6.6; y < 274; y += s) {
    const q = (v: number) => {
      const o = out(v);
      return [V(-o, v, -o), V(o, v, -o), V(o, v, o), V(-o, v, o)];
    };
    face(q(y), q(Math.min(276, y + s)), 0.6, 1);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a),
      pt = (f: number, r: number) => {
        const t = Math.PI * f,
          x = -Math.cos(t) * r,
          y = 6 + Math.sin(t) * r * 1.02,
          z = out(y) - 0.4;
        return V(x * c + z * s, y, -x * s + z * c);
      };
    for (let k = 0; k < 26; k++) {
      const f = k / 26,
        g = (k + 1) / 26;
      beam(pt(f, 38), pt(g, 38), 0.7);
      beam(pt(f, 34.5), pt(g, 34.5), 0.6);
      beam(pt(f, 38), pt(g, 34.5), 0.28);
      beam(pt(f, 34.5), pt(g, 38), 0.28);
    }
  }
  const night = { value: 0 },
    iron = plain(0x6b523c, patch, 0.7, 0.25);
  {
    const f = iron.onBeforeCompile.bind(iron);
    iron.customProgramCacheKey = () => 'iron';
    iron.onBeforeCompile = (s, r) => {
      f(s, r);
      s.uniforms.uLit = night;
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform float uLit;\nvoid main() {')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>\n{ float up=vWorld.y; totalEmissiveRadiance+=vec3(1.,.55,.16)*uLit*(.30+.35*exp(-mod(up,57.)/26.))*(.7+.5*max(-normalize(vNormal).y,0.)); }`,
        );
    };
  }
  const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), iron, beams.length);
  beams.forEach((m, i) => inst.setMatrixAt(i, m));
  inst.frustumCulled = false;
  const T = new THREE.Group();
  T.add(inst);
  const S: THREE.BufferGeometry[] = [],
    ringed = (y: number, o: number, i: number, t: number) => {
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2,
          w = (o + i) / 2;
        S.push(move(new THREE.BoxGeometry(o * 2, t, o - i), Math.sin(a) * w, y, Math.cos(a) * w, a));
      }
    };
  ringed(57.6, 36.5, 14, 2.4);
  ringed(61, 35, 26, 4.2);
  ringed(115.7, 21.5, 5, 2);
  ringed(118.6, 19, 13, 3.6);
  S.push(
    box(17, 1.4, 17, 0, 276, 0),
    box(9.5, 6.4, 9.5, 0, 280.4, 0),
    new THREE.CylinderGeometry(3.6, 4.6, 6, 16).translate(0, 286, 0),
    new THREE.CylinderGeometry(0.5, 1.6, 40, 10).translate(0, 309, 0),
  );
  for (let k = 0; k < 4; k++)
    for (const q of [0.5, 1.15])
      S.push(
        move(
          new THREE.BoxGeometry(17, 0.08, 0.08),
          Math.sin(k * 1.571) * 8.4,
          276.7 + q,
          Math.cos(k * 1.571) * 8.4,
          k * 1.571,
        ),
      );
  T.add(new THREE.Mesh(flat(S), iron));
  const feet: THREE.BufferGeometry[] = [];
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    feet.push(new THREE.BoxGeometry(29, 5, 29).translate(sx * 50, 1, sz * 50));
    walls.push([sx * 50, cz + sz * 50, 14.6, 14.6, 0]);
  }
  T.add(new THREE.Mesh(flat(feet), stone(0xb9ab93, patch, { course: 0.8, block: 1.6 })));
  T.position.set(0, y0, cz);
  group.add(shade(T));
  // Sparkling lights after dark
  const sp: number[] = [],
    r = rand(9),
    D = new THREE.Vector3();
  for (let i = 0; i < 1500; i++) {
    D.setFromMatrixPosition(beams[(r() * beams.length) | 0]);
    sp.push(D.x + (r() - 0.5), D.y, D.z + (r() - 0.5));
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  const pm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uK: night },
    vertexShader: `uniform float uT,uK; varying float vA; void main(){ float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5); vA=uK*step(.93,fract(sin(s*91.+floor(uT*9.+s*7.))*437.5)); vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(900./-q.z,2.,14.); }`,
    fragmentShader: `varying float vA; void main(){ if(vA<.01) discard; float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(1.,.95,.85)*vA*(exp(-d*d*7.)*5.),1.); }`,
  });
  const pts = new THREE.Points(pg, pm);
  pts.position.copy(T.position);
  pts.frustumCulled = false;
  group.add(pts);
  const beacon = new THREE.Mesh(
    new THREE.ConeGeometry(26, 900, 24, 1, true).translate(0, -450, 0).rotateX(Math.PI / 2 - 0.02),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: night },
      vertexShader: `varying float vD,vE; void main(){ vD=length(position)/900.; vec4 q=modelViewMatrix*vec4(position,1.); vE=abs(dot(normalize(normalMatrix*normal),normalize(q.xyz))); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `uniform float uK; varying float vD,vE; void main(){ gl_FragColor=vec4(vec3(.75,.85,1.)*.07*uK*pow(1.-vD,2.5)*vE*vE,1.); }`,
    }),
  );
  beacon.position.set(0, y0 + 292, cz);
  group.add(beacon);
  // Streets of stone houses with grey roofs, and windows that light up
  const city = stone(0xa89a80, patch, { rough: 0.5 });
  {
    const f = city.onBeforeCompile.bind(city);
    city.customProgramCacheKey = () => 'paris';
    city.onBeforeCompile = (s, q) => {
      f(s, q);
      s.uniforms.uLit = night;
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'uniform float uLit; float gWin;\nvoid main() {')
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>\n{ vec3 gn=normalize(cross(dFdx(vWorld),dFdy(vWorld))); float u=(abs(gn.x)>abs(gn.z)?vWorld.z:vWorld.x)/3.1, v=(vWorld.y-1.)/3.5; vec2 f=abs(fract(vec2(u,v))-.5); float k=1.-smoothstep(600.,1500.,distance(vWorld,cameraPosition)); if(abs(gn.y)<.3) diffuseColor.rgb*=mix(.74,1.,k)*(.82+.36*hash12(floor(vWorld.xz/40.))); gWin=abs(gn.y)<.3?step(f.x,.17)*step(f.y,.31)*k:0.; float bal=step(.44,abs(fract(v)-.5))*step(abs(gn.y),.3); diffuseColor.rgb*=1.-bal*.25*k; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.05,.06),gWin*.85); gWin*=step(.52,hash12(floor(vec2(u,v))+floor(vWorld.xz/40.))); }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=vec3(1.,.62,.26)*gWin*uLit*1.1;',
        );
    };
  }
  const blocks: THREE.BufferGeometry[] = [],
    roofs: THREE.BufferGeometry[] = [];
  for (let i = -16; i <= 16; i++)
    for (let j = -14; j <= 16; j++) {
      const x = i * 84 + (j % 2) * 18,
        z = j * 78 - 30,
        w = 58 + r() * 16,
        d = 50 + r() * 16,
        t = 17 + r() * 6;
      if (
        (Math.abs(x) < 175 && z > -190 && z < 960) ||
        Math.abs(z + 252 + x * 0.22) < 118 ||
        Math.hypot(x, z) < 210
      )
        continue;
      const y = h(Math.max(-3900, Math.min(3900, x)), z);
      for (const [ox, oz, bw, bd] of [
        [0, -d / 2 + 6, w, 12],
        [0, d / 2 - 6, w, 12],
        [-w / 2 + 6, 0, 12, d - 24],
        [w / 2 - 6, 0, 12, d - 24],
      ]) {
        blocks.push(box(bw, t + 3, bd, x + ox, y + t / 2 - 1.5, z + oz));
        const g = new THREE.CylinderGeometry(0.72, 1, 5, 4, 1)
          .rotateY(Math.PI / 4)
          .scale(bw * 0.7071, 1, bd * 0.7071)
          .translate(x + ox, y + t + 2.5, z + oz);
        roofs.push(g);
      }
      if (Math.hypot(x, z) < 700) walls.push([x, z, w / 2, d / 2, 0]);
    }
  const cm = new THREE.Mesh(flat(blocks), city),
    rm = new THREE.Mesh(flat(roofs), plain(0x5d656e, patch, 0.7));
  cm.receiveShadow = rm.receiveShadow = true;
  group.add(cm, rm);
  const tr: [number, number, number, number][] = [];
  for (let z = 70; z < 640; z += 9.5)
    for (const x of [-120, -108, -96, -84, 84, 96, 108, 120])
      if (lush.k > 0.6 || z < 300) tr.push([x + r() * 2, h(x, z) - 0.1, z + r() * 2, 0.95 + r() * 0.35]);
  group.add(grove('round', tr, patch));
  const bridge = new THREE.Group();
  bridge.add(
    new THREE.Mesh(
      flat([
        arcade(
          170,
          9,
          26,
          [-64, -32, 0, 32, 64].map((x) => ({ x, y: 0, w: 27, h: 7.4 })),
        ).rotateY(Math.PI / 2),
        box(28, 1, 172, 0, 9, 0),
      ]),
      stone(0xc9bda6, patch, { course: 0.7, block: 1.5 }),
    ),
  );
  bridge.position.set(0, -7.5, -252);
  group.add(shade(bridge));
  return {
    group,
    walls,
    floor: (x, z) => {
      const X = Math.abs(x),
        Z = Math.abs(z - cz),
        m = Math.max(X, Z);
      if (m < 8.2 && m > 5.1) return y0 + 276.75;
      return X < 13.4 && Math.abs(z + 252) < 86 ? 2.05 : undefined;
    },
    tick: (t, _w, n) => {
      night.value = n;
      pm.uniforms.uT.value = t;
      beacon.rotation.y = t * 0.35;
      beacon.visible = pts.visible = n > 0.02;
    },
  };
}

function greatWall(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    brick = stone(0x9b8d79, patch, { course: 0.22, block: 0.75, rough: 0.8 }),
    walls: Site['walls'] = [],
    X0 = -1300,
    X1 = 1300,
    HW = 2.5,
    TALL = 7,
    topAt = (x: number) => {
      let m = 0;
      for (const d of [-9, 0, 9]) m += h(x + d, wallZ(x + d));
      return m / 3 + TALL;
    },
    tops: number[] = [];
  for (let x = X0; x <= X1; x += 2) tops.push(topAt(x));
  const top = (x: number) => {
    const f = THREE.MathUtils.clamp((x - X0) / 2, 0, tops.length - 1.001),
      i = Math.floor(f);
    return tops[i] + (tops[i + 1] - tops[i]) * (f - i);
  };
  const P: number[] = [],
    I: number[] = [],
    prof: [number, number][] = [
      [-HW - 1.0, -16],
      [-HW - 0.45, 0.35],
      [-HW - 0.45, 1.05],
      [-HW, 1.05],
      [-HW, 0],
      [HW, 0],
      [HW, 1.05],
      [HW + 0.45, 1.05],
      [HW + 0.45, 0.35],
      [HW + 1.0, -16],
    ],
    n = Math.round((X1 - X0) / 2),
    dir = (x: number) => {
      const d = wallZ(x + 1) - wallZ(x - 1),
        l = Math.hypot(2, d);
      return [2 / l, d / l];
    };
  for (let s = 0; s + 1 < prof.length; s++) {
    const o = P.length / 3;
    for (let i = 0; i <= n; i++) {
      const x = X0 + i * 2,
        z = wallZ(x),
        y = top(x),
        [c, d] = dir(x);
      for (const [a, b] of [prof[s], prof[s + 1]]) P.push(x - d * a, y + b, z + c * a);
      if (i) {
        const q = o + i * 2;
        I.push(q - 2, q - 1, q, q, q - 1, q + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  brick.side = THREE.DoubleSide;
  group.add(new THREE.Mesh(g, brick));
  const teeth: THREE.Matrix4[] = [],
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    UP = new THREE.Vector3(0, 1, 0);
  for (let x = X0 + 2; x < X1 - 2; x += 2.05) {
    const [c, d] = dir(x),
      z = wallZ(x);
    for (const s of [-1, 1]) {
      const a = s * (HW + 0.225);
      teeth.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x - d * a, top(x) + 1.42, z + c * a),
          Q.setFromAxisAngle(UP, -Math.atan2(d, c)).clone(),
          new THREE.Vector3(1.35, 0.8, 0.45),
        ),
      );
    }
  }
  const crest = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), brick, teeth.length);
  teeth.forEach((m, i) => crest.setMatrixAt(i, m));
  crest.frustumCulled = false;
  group.add(crest);
  void M;
  // Watchtowers that the path runs through
  const T: THREE.BufferGeometry[] = [];
  const at: number[] = [];
  for (let x = -1240; x <= 1240; x += 155) {
    const X = x + 40 * Math.sin(x);
    at.push(X);
    const [c, d] = dir(X),
      a = -Math.atan2(d, c),
      y = top(X),
      z = wallZ(X),
      L: THREE.BufferGeometry[] = [box(11, 22, 10.4, 0, -11.3, 0)];
    for (const s of [-1, 1]) {
      L.push(
        arcade(10.4, 6.6, 1, [{ x: 0, y: 0.02, w: 3, h: 3.6 }])
          .rotateY(Math.PI / 2)
          .translate(s * 5, 0, 0),
        arcade(
          11,
          6.6,
          1,
          [-3.4, 0, 3.4].map((q) => ({ x: q, y: 1.5, w: 1.25, h: 2.2 })),
        ).translate(0, 0, s * 4.7),
      );
      for (let q = -4.6; q <= 4.7; q += 1.84)
        L.push(box(1, 0.9, 0.45, q, 7.9, s * 5), box(0.45, 0.9, 1, s * 5.2, 7.9, q));
    }
    L.push(box(11.6, 0.8, 11, 0, 7, 0));
    for (const q of L)
      T.push(q.applyMatrix4(new THREE.Matrix4().makeRotationY(a).setPosition(X, y - 0.02, z)));
  }
  group.add(new THREE.Mesh(flat(T), brick));
  shade(group);
  const pines: [number, number, number, number][] = [],
    r = rng(3);
  for (let i = 0; i < 2600 * lush.k; i++) {
    const x = (r() - 0.5) * 1500,
      z = wallZ(x) + (r() < 0.5 ? -1 : 1) * (9 + r() ** 1.6 * 300);
    if (Math.hypot(x, z) < 44) continue;
    pines.push([x, h(x, z) - 0.2, z, 0.35 + r() * 0.5]);
  }
  group.add(
    grove(
      'pine',
      pines.filter((_, i) => i % 3 === 0),
      patch,
    ),
    grove(
      'round',
      pines.filter((_, i) => i % 3),
      patch,
    ),
  );
  return {
    group,
    walls,
    floor: (x, z) => {
      if (x < X0 + 4 || x > X1 - 4) return undefined;
      const [c] = dir(x),
        d = Math.abs(z - wallZ(x)) * c;
      if (d < HW - 0.3) return top(x);
      return undefined;
    },
  };
}

function machu(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rand(31),
    W: THREE.BufferGeometry[] = [],
    roofs: THREE.BufferGeometry[] = [],
    granite = stone(0x7d776a, patch, { course: 0.42, block: 0.62, rough: 1 });
  // Terrace walls along the slopes
  for (const s of [-1, 1])
    for (let k = 0; k < 15; k++)
      for (let z = -230; z < 235; z += 7.4) {
        const x0 = -40 * Math.sin(z / 210),
          x =
            x0 +
            s * (92 + 60 * THREE.MathUtils.smoothstep(-z, -200, 200) + k * 8.2 + 3 * Math.sin(z / 31 + k)),
          a = h(x - s * 3.4, z),
          b = h(x + s * 3.4, z),
          t = a - b;
        if (t < 0.7) continue;
        W.push(
          box(
            0.85,
            Math.min(t, 5.5) + 1.2,
            7.8,
            x,
            b + Math.min(t, 5.5) / 2 - 0.3,
            z + r() * 0.4,
            0.02 * (r() - 0.5),
          ),
        );
      }
  // Houses without roofs, their gables still standing; a few have thatch again
  const house = (x: number, z: number, w: number, d: number, yaw: number, thatch: boolean) => {
    const y = h(x, z) - 0.4,
      t = 2.7 + r() * 0.5,
      L: THREE.BufferGeometry[] = [],
      gable = (s: number) => {
        const q = new THREE.Shape();
        q.moveTo(-d / 2, 0);
        q.lineTo(d / 2, 0);
        q.lineTo(d / 2, t);
        q.lineTo(0, t + d * 0.45);
        q.lineTo(-d / 2, t);
        q.closePath();
        const o = new THREE.Path();
        o.moveTo(-0.3, 1.2);
        o.lineTo(0.3, 1.2);
        o.lineTo(0.24, 2);
        o.lineTo(-0.24, 2);
        o.closePath();
        q.holes.push(o);
        return new THREE.ExtrudeGeometry(q, { depth: 0.65, bevelEnabled: false })
          .rotateY(Math.PI / 2)
          .translate(s * (w / 2) - (s > 0 ? 0.65 : 0), 0, 0);
      };
    L.push(gable(-1), gable(1), box(w, t, 0.65, 0, t / 2, -d / 2 + 0.32));
    const door = 1.15;
    for (const s of [-1, 1]) L.push(box((w - door) / 2, t, 0.65, (s * (w + door)) / 4, t / 2, d / 2 - 0.32));
    L.push(box(door + 0.8, 0.45, 0.7, 0, t - 0.22, d / 2 - 0.32));
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    for (const g of L) W.push(g.applyMatrix4(m));
    if (thatch)
      for (const s of [-1, 1])
        roofs.push(
          new THREE.BoxGeometry(w + 1.1, 0.4, d * 0.78)
            .rotateX(s * 0.735)
            .translate(0, t + d * 0.24 + 0.1, s * d * 0.29)
            .applyMatrix4(m),
        );
    const c = Math.cos(yaw),
      n = Math.sin(yaw),
      wall = (lx: number, lz: number, hw: number, hd: number) =>
        walls.push([x + lx * c + lz * n, z - lx * n + lz * c, hw, hd, yaw]);
    wall(0, -d / 2 + 0.3, w / 2, 0.4);
    wall(-w / 2 + 0.3, 0, 0.4, d / 2);
    wall(w / 2 - 0.3, 0, 0.4, d / 2);
    wall(-(w + door) / 4, d / 2 - 0.3, (w - door) / 4, 0.4);
    wall((w + door) / 4, d / 2 - 0.3, (w - door) / 4, 0.4);
  };
  for (let i = 0; i < 13; i++)
    for (let j = 0; j < 6; j++) {
      const z = -48 - i * 13.5,
        x = -40 * Math.sin(z / 210) + (j < 3 ? -78 + j * 15 : 28 + (j - 3) * 15),
        w = 8 + r() * 5,
        d = 5.6 + r() * 1.8;
      if (r() < 0.12 || Math.hypot(x, z) < 46) continue;
      house(x, z + r() * 3, w, d, (r() - 0.5) * 0.12 + (j < 3 ? Math.PI / 2 : -Math.PI / 2), r() < 0.2);
    }
  for (const [x, z] of [
    [-46, 28],
    [-60, 48],
    [48, 40],
  ] as const)
    house(x, z, 9, 6, 0.2, true);
  // Sun temple: a curved wall, and the stone that watches the Sun
  const ring: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const a = i * 0.24 - 0.4;
    ring.push(
      box(
        1.15,
        3.4,
        0.75,
        -58 + Math.cos(a) * 4.6,
        h(-58, -34) + 1.3,
        -34 + Math.sin(a) * 4.6,
        -a + Math.PI / 2,
      ),
    );
  }
  W.push(...ring);
  walls.push([-58, -34, 4.6, 4.6, 0]);
  const iy = h(-70, -150);
  W.push(box(3.2, 1.1, 2.4, -88, iy + 0.5, -196, 0.3), box(0.7, 1.7, 0.75, -88, iy + 1.7, -196, 0.3));
  group.add(new THREE.Mesh(flat(W), granite));
  if (roofs.length)
    group.add(new THREE.Mesh(flat(roofs), stone(0x8a7142, patch, { course: 0.25, block: 0.12 })));
  // Llamas
  const wool = [plain(0xe9e2d2, patch, 1), plain(0x8a6243, patch, 1), plain(0x4c3a2e, patch, 1)],
    herd: THREE.Group[] = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group(),
      m = wool[i % 3],
      add = (q: THREE.BufferGeometry) => g.add(new THREE.Mesh(q, m));
    add(new THREE.SphereGeometry(0.36, 14, 10).scale(1.75, 1, 0.95).translate(0, 1.02, 0));
    add(new THREE.CylinderGeometry(0.13, 0.19, 0.85, 9).rotateZ(-0.22).translate(0.62, 1.5, 0));
    add(new THREE.SphereGeometry(0.15, 10, 8).scale(1.6, 0.95, 0.9).translate(0.82, 1.93, 0));
    for (const s of [-1, 1]) add(new THREE.ConeGeometry(0.035, 0.2, 5).translate(0.68, 2.12, s * 0.07));
    for (const [x, z] of [
      [-0.42, -0.17],
      [-0.42, 0.17],
      [0.4, -0.17],
      [0.4, 0.17],
    ])
      add(new THREE.CylinderGeometry(0.06, 0.05, 0.85, 7).translate(x, 0.42, z));
    const x = -18 + r() * 40,
      z = -26 - r() * 60;
    g.position.set(x, h(x, z), z);
    g.rotation.y = r() * 6.28;
    herd.push(g);
    group.add(g);
  }
  const tr: [number, number, number, number][] = [];
  for (let i = 0; i < 1500 * lush.k; i++) {
    const a = r() * 6.28,
      R = 190 + r() * 700,
      x = Math.cos(a) * R,
      z = Math.sin(a) * R,
      y = h(x, z);
    if (Math.abs(x) < 175 && Math.abs(z) < 240) continue;
    const s = Math.abs(h(x + 6, z) - y) + Math.abs(h(x, z + 6) - y);
    if (s < 13) tr.push([x, y - 0.4, z, 0.5 + r() * 0.6]);
  }
  group.add(grove('round', tr, patch));
  return {
    group: shade(group),
    walls,
    tick: (t) =>
      herd.forEach((g, i) => {
        g.children[1].rotation.z = g.children[2].rotation.z = Math.max(0, Math.sin(t * 0.15 + i * 2)) * -0.12;
      }),
  };
}

function rome(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    cz = -130,
    y0 = h(0, cz),
    trav = stone(0xcdb893, patch, { course: 0.85, block: 1.8, rough: 1 }),
    brick = stone(0xa87a58, patch, { course: 0.3, block: 0.9 }),
    A = 94,
    B = 78,
    N = 80,
    r = rand(12),
    M: THREE.Matrix4[][] = [[], [], [], [], []];
  const spot = (i: number, ax: number, bz: number) => {
    const a = ((i + 0.5) / N) * 6.28319,
      x = Math.cos(a) * ax,
      z = Math.sin(a) * bz,
      t = Math.atan2(Math.cos(a) * bz, -Math.sin(a) * ax);
    return {
      x,
      z,
      yaw: Math.atan2(Math.cos(a) / ax, Math.sin(a) / bz),
      len: Math.hypot(Math.sin(a) * ax, Math.cos(a) * bz) * (6.28319 / N),
      t,
    };
  };
  const tall = (i: number) => {
    const f = i / N;
    return f > 0.52 && f < 0.94 ? 4 : f > 0.94 || f < 0.02 ? 3 : 2;
  };
  // Outside: 80 arches a floor. Only one side still has all four floors
  for (let i = 0; i < N; i++) {
    const n = tall(i),
      out = n > 2,
      p = spot(i, out ? A : A - 13, out ? B : B - 13),
      q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.yaw);
    for (let k = 0; k < n; k++)
      M[k].push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(p.x, y0 + [0, 11.6, 23.4, 35][k], p.z),
          q,
          new THREE.Vector3(p.len / 6.8, 1, 1),
        ),
      );
    const inn = spot(i, A - 27, B - 27),
      qi = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), inn.yaw);
    M[4].push(
      new THREE.Matrix4().compose(
        new THREE.Vector3(inn.x, y0, inn.z),
        qi,
        new THREE.Vector3(inn.len / 6.8, 1, 1),
      ),
    );
    const entry = i % 20 === 0 || i % 20 === 19;
    if (!entry) walls.push([p.x, cz + p.z, p.len / 2, 2, p.yaw]);
  }
  const half = (H: number, w: number, a: number) => {
    const g: THREE.BufferGeometry[] = [arcade(6.8, H, 2.6, [{ x: 0, y: 0.01, w, h: a }])];
    for (const s of [-1, 1])
      g.push(new THREE.CylinderGeometry(0.42, 0.46, H - 1.7, 10).translate(s * 3.1, (H - 1.7) / 2, 1.4));
    g.push(box(6.9, 0.5, 3.6, 0, H - 1.3, 0.1), box(6.9, 0.35, 4, 0, H - 0.3, 0.15));
    return flat(g);
  };
  const G = [
    half(11.6, 4.3, 8.2),
    half(11.8, 4.2, 7.6),
    half(11.6, 4.2, 7.4),
    flat([
      arcade(6.8, 13.4, 2.4, [{ x: 0, y: 5, w: 1.3, h: 2 }]),
      box(0.7, 12, 0.4, 3.1, 6, 1.3),
      box(7, 0.8, 3.4, 0, 12.6, 0.2),
    ]),
    flat([arcade(6.8, 13, 2, [{ x: 0, y: 0.01, w: 3.4, h: 6.6 }])]),
  ];
  const T = new THREE.Group();
  G.forEach((g, k) => {
    const m = new THREE.InstancedMesh(g, k === 4 ? brick : trav, M[k].length);
    M[k].forEach((x, i) => m.setMatrixAt(i, x));
    m.frustumCulled = false;
    T.add(m);
  });
  // Rows of seats, broken away here and there, on brick vaults
  const P: number[] = [],
    I: number[] = [],
    S = 240,
    rows: [number, number][] = [
      [44, 3.4],
      [50, 6],
      [50.6, 7.2],
      [60, 13],
      [60.6, 14.6],
      [69, 20],
      [69.5, 22],
      [77, 27],
    ];
  rows.forEach(([w, y], k) => {
    for (let i = 0; i <= S; i++) {
      const a = (i / S) * 6.28319,
        cut = tall(Math.min(N - 1, Math.floor((i / S) * N))) > 2 ? 1 : 0.62 + 0.1 * Math.sin(a * 9),
        lim = 77 * cut,
        ww = Math.min(w, lim) + 0.5 * Math.sin(a * 31 + k),
        yy = Math.min(y, 27 * cut * cut) + 0.4 * Math.sin(a * 47 + k * 2);
      P.push(Math.cos(a) * (ww + 15) * 0.98, yy, Math.sin(a) * ww * 0.98);
      if (k && i) {
        const o = k * (S + 1) + i,
          p = o - S - 1;
        I.push(p - 1, p, o - 1, o - 1, p, o);
      }
    }
  });
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  sg.setIndex(I);
  sg.computeVertexNormals();
  brick.side = trav.side = THREE.DoubleSide;
  T.add(new THREE.Mesh(sg, brick));
  // The arena, half floored; below it the walls of the cellars
  const H: THREE.BufferGeometry[] = [];
  for (let i = -7; i <= 7; i++) {
    const x = i * 5.2,
      d = Math.sqrt(Math.max(0, 1 - (x / 42) ** 2)) * 25;
    H.push(box(1.1, 3.6 + r(), Math.max(4, d * 2 - 4), x, 1.4, 0));
  }
  void H;
  const ring = new THREE.CylinderGeometry(1, 1, 3.4, 120, 1, true)
    .scale(59 * 0.98, 1, 44 * 0.98)
    .translate(0, 1.7, 0);
  T.add(new THREE.Mesh(ring, trav));
  const sand = new THREE.Mesh(
    new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2).scale(57.6, 1, 43),
    stone(0xcbb084, patch, { rough: 0.6 }),
  );
  sand.position.y = 0.32;
  T.add(sand);
  const ex: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 40; i++) {
    const a = r() * 6.28,
      R = 1.12 + r() * 0.5;
    const s = 0.6 + r() * 1.4;
    ex.push(box(s * 1.6, s, s, Math.cos(a) * A * R, s / 2 - 0.1, Math.sin(a) * B * R, r() * 3));
  }
  T.add(new THREE.Mesh(flat(ex), trav));
  T.position.set(0, 0, cz);
  T.children.forEach((c) => {
    if (!(c instanceof THREE.InstancedMesh)) c.position.y += y0;
  });
  group.add(shade(T));
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * 6.28319,
      x = Math.cos(a) * 58,
      z = Math.sin(a) * 43.4;
    if (i % 16 === 0) continue;
    walls.push([x, cz + z, 2.8, 1.1, Math.atan2(Math.cos(a) / 58, Math.sin(a) / 43.4)]);
  }
  // Arch of Constantine, pines
  const arch = new THREE.Mesh(
    flat([
      arcade(25.7, 21, 7.4, [
        { x: 0, y: 0, w: 6.5, h: 11.5 },
        { x: -8, y: 0, w: 3.4, h: 7.4 },
        { x: 8, y: 0, w: 3.4, h: 7.4 },
      ]),
      box(26.6, 0.8, 8.4, 0, 14.6, 0),
      box(26.6, 0.7, 8.4, 0, 20.8, 0),
    ]),
    trav,
  );
  arch.position.set(-96, h(-96, -18), -18);
  arch.rotation.y = 0.7;
  group.add(shade(arch));
  walls.push([-96, -18, 12.8, 3.8, 0.7]);
  const tr: [number, number, number, number][] = [];
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.28,
      R = 135 + r() * 330,
      x = Math.cos(a) * R,
      z = cz + Math.sin(a) * R;
    if (Math.hypot(x, z) < 50 || Math.hypot(x + 96, z + 18) < 24) continue;
    tr.push([x, h(x, z) - 0.1, z, 0.9 + r() * 0.7]);
  }
  group.add(grove('round', tr.slice(0, 90), patch), grove('cypress', tr.slice(90), patch));
  const homes: THREE.BufferGeometry[] = [],
    tiles: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 150; i++) {
    const a = r() * 6.28,
      R = 420 + r() * 1100,
      x = Math.cos(a) * R,
      z = cz + Math.sin(a) * R,
      w = 18 + r() * 18,
      t = 12 + r() * 9,
      y = h(x, z);
    homes.push(box(w, t + 3, w * 0.8, x, y + t / 2 - 1.5, z));
    tiles.push(
      new THREE.CylinderGeometry(0.02, 1, 3.4, 4)
        .rotateY(Math.PI / 4)
        .scale(w * 0.75, 1, w * 0.6)
        .translate(x, y + t + 1.7, z),
    );
  }
  group.add(
    new THREE.Mesh(flat(homes), stone(0xc99a68, patch)),
    new THREE.Mesh(flat(tiles), plain(0x9c5a3c, patch, 0.95)),
  );
  return { group, walls };
}

function moai(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rand(77),
    tuff = stone(0x7d7466, patch, { rough: 1.1 }),
    basalt = stone(0x5d5852, patch, { course: 0.8, block: 1.3 }),
    az = -62,
    L = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b),
    bump = (x: number, c: number, w: number) => Math.exp(-(((x - c) / w) ** 2));
  const statue = (seed: number) => {
    const g = new THREE.BoxGeometry(1, 1, 1, 22, 74, 16),
      p = g.getAttribute('position'),
      k = rng(seed),
      slim = 0.92 + k() * 0.16,
      nose = 0.9 + k() * 0.3;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) * 2,
        y = p.getY(i) + 0.5,
        w = p.getZ(i) * 2,
        head = L(0.46, 0.5, y);
      const wide =
        (1.55 * (1 - 0.18 * L(0, 0.3, y)) * (1 - head) +
          head *
            (0.98 +
              0.12 * bump(y, 0.84, 0.05) -
              0.14 * bump(y, 0.7, 0.07) +
              0.1 * bump(y, 0.54, 0.03) -
              0.2 * L(0.95, 1, y))) *
        slim *
        (1 - 0.35 * bump(y, 0.475, 0.022));
      let deep = (1.05 + 0.16 * bump(y, 0.2, 0.14)) * (1 - head) + head * (0.92 - 0.1 * L(0.92, 1, y));
      const rr = 1 - 0.3 * Math.pow(Math.abs(u), 4);
      let z = w * deep * 0.5 * rr,
        x = u * wide * 0.5 * (1 - 0.24 * Math.pow(Math.abs(w), 5));
      if (w > 0.2 && head > 0.3) {
        const f = (w - 0.2) / 0.8,
          au = Math.abs(u);
        z +=
          f *
          (0.2 * bump(y, 0.865, 0.022) * (1 - au * 0.35) -
            0.15 * bump(y, 0.815, 0.024) * bump(au, 0.44, 0.24) +
            nose *
              0.36 *
              bump(u, 0, 0.17 + 0.12 * L(0.76, 0.69, y)) *
              L(0.665, 0.69, y) *
              (1 - L(0.7, 0.85, y) * 0.75) *
              (1 - L(0.84, 0.87, y)) +
            0.1 * bump(y, 0.632, 0.013) * bump(u, 0, 0.5) +
            0.1 * bump(y, 0.603, 0.012) * bump(u, 0, 0.46) +
            0.2 * bump(y, 0.55, 0.026) * bump(u, 0, 0.7));
      }
      if (Math.abs(u) > 0.9 && y > 0.62 && y < 0.88 && w < 0.2 && w > -0.55) x += Math.sign(u) * 0.1;
      if (w > 0.3 && y < 0.2 && y > 0.12) z += 0.06 * bump(y, 0.16, 0.02);
      const er = 0.025 * Math.sin(y * 31 + seed) * Math.sin(u * 7 + seed * 2);
      p.setXYZ(i, x + er, y * 5.6, z + er);
    }
    g.computeVertexNormals();
    return g;
  };
  const base = h(0, az);
  const ahu: THREE.BufferGeometry[] = [box(106, 2.6, 6.6, 0, base + 0.5, az)];
  for (let i = 0; i < 70; i++)
    ahu.push(box(1 + r() * 1.4, 0.8, 1 + r(), -52 + r() * 104, base + 0.4, az + 4.6 + r() * 5, r() * 3));
  group.add(new THREE.Mesh(flat(ahu), basalt));
  walls.push([0, az, 53, 3.6, 0]);
  const hats: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 15; i++) {
    const s = 0.85 + r() * 0.62,
      m = new THREE.Mesh(statue(i * 7 + 1), tuff),
      x = -46 + i * 6.6;
    m.scale.setScalar(s);
    m.position.set(x, base + 1.75, az);
    m.rotation.set(0.02, (r() - 0.5) * 0.08, 0);
    group.add(m);
    if (i === 1 || i === 8)
      hats.push(
        new THREE.CylinderGeometry(0.85, 0.95, 1.5, 20).translate(x, base + 1.75 + 5.6 * s + 0.6, az),
      );
  }
  group.add(new THREE.Mesh(flat(hats), stone(0x6f4438, patch)));
  // Half-buried heads below the quarry
  for (let i = 0; i < 26; i++) {
    const a = -0.9 + r() * 1.9,
      R = 400 + r() * 190,
      x = -900 + Math.cos(a) * R,
      z = 700 - Math.sin(a) * R,
      s = 1.0 + r() * 0.8,
      m = new THREE.Mesh(statue(100 + i), tuff);
    m.scale.setScalar(s);
    m.position.set(x, h(x, z) - (2.6 + r() * 0.5) * s, z);
    m.rotation.set((r() - 0.5) * 0.3 + 0.08, 0.6 + (r() - 0.5) * 1.2, (r() - 0.5) * 0.24);
    group.add(m);
    walls.push([x, z, 0.8 * s, 0.7 * s, 0]);
  }
  void leafMaterial;
  return { group: shade(group), walls };
}
export const LANDMARKS: Record<string, (h: Height, patch: Patch) => Site> = {
  amazon,
  sundarban,
  taj,
  eiffel,
  wall: greatWall,
  machu,
  rome,
  moai,
};
