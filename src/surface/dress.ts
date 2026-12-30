import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { grove } from './forest';
import { move, plain, rand, shade, stone, type Height, type Patch, type Site } from './monuments';

type Spot = [x: number, y: number, z: number, s: number];
const box = (w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) =>
  move(new THREE.BoxGeometry(w, h, d), x, y, z, ry);
const pole = (r0: number, r1: number, h: number, x: number, y: number, z: number, n = 12) =>
  new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y + h / 2, z);
const flat = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)))!;

/** Street lamps with glass heads. */
function lamps(at: [number, number][], h: Height, patch: Patch, walls: Site['walls']) {
  const iron: THREE.BufferGeometry[] = [],
    glass: THREE.BufferGeometry[] = [];
  for (const [x, z] of at) {
    const y = h(x, z) - 0.05;
    iron.push(
      pole(0.19, 0.24, 0.55, x, y, z),
      pole(0.055, 0.085, 3.4, x, y + 0.5, z),
      pole(0.12, 0.05, 0.14, x, y + 3.85, z),
      new THREE.ConeGeometry(0.27, 0.26, 6).translate(x, y + 4.68, z),
    );
    glass.push(pole(0.21, 0.13, 0.56, x, y + 3.99, z, 6));
    walls.push([x, z, 0.25, 0.25, 0]);
  }
  const g = new THREE.Group();
  g.add(
    shade(new THREE.Mesh(flat(iron), plain(0x1d2320, patch, 0.45, 0.5))),
    new THREE.Mesh(flat(glass), plain(0xf3e8c8, patch, 0.25)),
  );
  return g;
}
/** Park benches: wooden slats on iron legs. */
function benches(at: [number, number, number][], h: Height, patch: Patch, walls: Site['walls']) {
  const wood: THREE.BufferGeometry[] = [],
    iron: THREE.BufferGeometry[] = [];
  for (const [x, z, a] of at) {
    const y = h(x, z),
      W: THREE.BufferGeometry[] = [],
      I: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) W.push(box(1.9, 0.035, 0.1, 0, 0.45, -0.2 + i * 0.125));
    for (let i = 0; i < 3; i++)
      W.push(move(new THREE.BoxGeometry(1.9, 0.1, 0.03), 0, 0.6 + i * 0.13, -0.29 - i * 0.03, 0, -0.2));
    for (const s of [-0.78, 0.78])
      I.push(
        box(0.05, 0.45, 0.05, s, 0.22, 0.16),
        box(0.05, 0.9, 0.05, s, 0.45, -0.28),
        box(0.05, 0.04, 0.5, s, 0.42, -0.05),
      );
    const m = new THREE.Matrix4().makeRotationY(a).setPosition(x, y, z);
    wood.push(...W.map((g) => g.applyMatrix4(m)));
    iron.push(...I.map((g) => g.applyMatrix4(m)));
    walls.push([x, z, 1, 0.4, a]);
  }
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(flat(wood), plain(0x5c7a4a, patch, 0.7)),
    new THREE.Mesh(flat(iron), plain(0x1d2320, patch, 0.5, 0.4)),
  );
  return shade(g);
}
/** Clipped hedges. */
function hedges(
  at: [x: number, z: number, w: number, d: number][],
  h: Height,
  patch: Patch,
  walls: Site['walls'],
) {
  const m = stone(0x2f4a1c, patch, { rough: 1.6, scan: 'moss', tile: 1.1 });
  const l = at.map(([x, z, w, d]) => {
    walls.push([x, z, w / 2, d / 2, 0]);
    return box(w, 1.5, d, x, h(x, z) + 0.55, z);
  });
  return shade(new THREE.Mesh(flat(l), m));
}

/** Fills in what stands around a famous building, so that its square is not an empty field. */
export function dress(id: string, site: Site, h: Height, patch: Patch) {
  const { group, walls } = site,
    r = rand(41),
    trees = (kind: 'round' | 'cypress' | 'pine', at: [number, number, number][]) => {
      const l: Spot[] = at.map(([x, z, s]) => {
        walls.push([x, z, 0.4, 0.4, 0]);
        return [x, h(x, z) - 0.12, z, s];
      });
      group.add(grove(kind, l, patch));
    };
  if (id === 'eiffel') {
    const rows: [number, number, number][] = [];
    for (let z = 30; z < 330; z += 11)
      for (const x of [-37, -27, 27, 37])
        rows.push([x + (r() - 0.5) * 0.7, z + (r() - 0.5), 1.0 + r() * 0.28]);
    trees('round', rows);
    const L: [number, number][] = [],
      B: [number, number, number][] = [],
      H: [number, number, number, number][] = [];
    for (let z = 28; z < 330; z += 22)
      for (const s of [-1, 1]) {
        L.push([s * 19, z]);
        B.push([s * 20.5, z + 9, s > 0 ? -Math.PI / 2 : Math.PI / 2]);
        H.push([s * 23.2, z + 6, 1.1, 15]);
      }
    group.add(lamps(L, h, patch, walls), benches(B, h, patch, walls), hedges(H, h, patch, walls));
    site.reach = 420;
  } else if (id === 'rome') {
    const t: [number, number, number][] = [
      [-46, 4, 1.5],
      [-55, -12, 1.35],
      [-62, 22, 1.55],
      [27, 12, 1.4],
      [38, -2, 1.6],
      [50, 16, 1.45],
      [44, 34, 1.3],
      [-36, 44, 1.4],
      [16, 56, 1.5],
      [66, -18, 1.4],
      [-78, 40, 1.5],
    ];
    trees('round', t);
    trees('cypress', [
      [60, 2, 0.9],
      [64, 5, 0.8],
      [68, 8, 0.95],
      [-72, 6, 0.9],
      [-75, 11, 0.85],
    ]);
    const L: [number, number][] = [],
      B: [number, number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = 0.35 + i * 0.165,
        x = Math.cos(a) * 122,
        z = -130 + Math.sin(a) * 108;
      if (Math.hypot(x + 96, z + 18) > 22) {
        L.push([x, z]);
        if (i % 2) B.push([x * 1.03, z + 4, Math.PI + 0.1 * (i - 8)]);
      }
    }
    group.add(lamps(L, h, patch, walls), benches(B, h, patch, walls));
    // Granite columns of the Temple of Venus and Rome, some whole and some broken
    const C: THREE.BufferGeometry[] = [],
      base: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const x = -118 + i * 1.2,
        z = -64 + i * 9.4,
        y = h(x, z),
        k = [1, 1, 0.45, 1, 0.25, 1, 1, 0.6, 1][i],
        t = 9.2 * k;
      C.push(pole(0.66, 0.78, t, x, y + 0.5, z, 22));
      base.push(box(2.1, 0.6, 2.1, x, y + 0.25, z));
      if (k === 1)
        base.push(
          box(1.9, 0.35, 1.9, x, y + t + 0.68, z),
          pole(0.95, 0.66, 0.9, x, y + t + 0.4 - 0.45, z, 16),
        );
      walls.push([x, z, 1.05, 1.05, 0]);
    }
    group.add(
      shade(new THREE.Mesh(flat(C), stone(0x9a938c, patch, { rough: 0.7 }))),
      shade(new THREE.Mesh(flat(base), stone(0xcdb893, patch, { rough: 1 }))),
    );
    site.reach = 320;
  } else if (id === 'giza') {
    // The eastern cemetery: flat stone tombs in streets, and heaps of fallen blocks
    const T: THREE.BufferGeometry[] = [],
      D: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 6; j++) {
        const x = -150 - i * 21 + (j % 2) * 3,
          z = -300 + j * 27,
          a = 13 + r() * 5,
          b = 20 + r() * 4,
          t = 2.6 + r() * 2,
          y = h(x, z);
        if (Math.hypot(x + 250, z + 400) < 60) continue;
        T.push(box(a, t + 3, b, x, y + t / 2 - 1.5, z), box(a * 0.86, 0.5, b * 0.9, x, y + t + 0.2, z));
        walls.push([x, z, a / 2 + 0.3, b / 2 + 0.3, 0]);
      }
    for (let i = 0; i < 120; i++) {
      const a = r() * 6.28,
        R = 26 + r() ** 0.7 * 190,
        x = -30 + Math.cos(a) * R,
        z = Math.sin(a) * R,
        s = 0.5 + r() ** 2 * 1.3;
      if (Math.abs(x + 82) < 58 && Math.abs(z) < 20) continue;
      if (Math.hypot(x, z) < 12) continue;
      const g = new THREE.BoxGeometry(s * 1.7, s, s * 1.1, 3, 2, 3),
        p = g.getAttribute('position');
      for (let k = 0; k < p.count; k++) {
        const u = Math.sin(p.getX(k) * 9 + i) * Math.sin(p.getZ(k) * 8 + i * 2) * 0.05 * s;
        p.setXYZ(k, p.getX(k) * (1 + u), p.getY(k) + u, p.getZ(k) * (1 - u));
      }
      D.push(move(g, x, h(x, z) + s * 0.28, z, r() * 3, (r() - 0.5) * 0.3));
      if (s > 0.8) walls.push([x, z, s * 0.8, s * 0.6, 0]);
    }
    const m = stone(0xc4a676, patch, { course: 0.7, block: 1.4 });
    group.add(
      shade(new THREE.Mesh(flat(T), m)),
      shade(new THREE.Mesh(flat(D), stone(0xbfa070, patch, { rough: 1.2 }))),
    );
    site.reach = 620;
  } else if (id === 'taj') {
    site.reach = 380;
  }
}
