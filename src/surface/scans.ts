import * as THREE from 'three';
import { inView, seeds, sow, type Seed, type Sown } from '../lib/wildkit';
import type { Ground } from './shared';

type Patch = (m: THREE.Material) => void;
const { smoothstep } = THREE.MathUtils;
/** One kind of scanned plant or stone that is spread around the walker. */
interface Item {
  id: string;
  /** Metres between two of them. */ gap: number;
  /** How far they are drawn. */ R: number;
  size: [number, number];
  /** Where it grows: on grass, on bare ground, anywhere, or in a band above the water. */ on:
    'grass' | 'bare' | 'any' | 'shore';
  tint?: number;
  cast?: boolean;
  sink?: number;
  /** Grows in groups. */ clump?: number;
}
const I = (
  id: string,
  gap: number,
  R: number,
  a: number,
  b: number,
  on: Item['on'],
  o: Partial<Item> = {},
): Item => ({ id, gap, R, size: [a, b], on, ...o });
const LAWN = [
  I('blades', 0.44, 13, 0.24, 0.42, 'grass', { tint: 0xe9f0c8 }),
  I('grass_medium_02', 1.7, 32, 0.7, 1.25, 'grass'),
];
/** What really grows and lies at each place, from the scans at hand. */
const SPREAD: Record<string, Item[]> = {
  giza: [
    I('namaqualand_boulder_02', 11, 90, 0.12, 0.5, 'bare', { cast: true, tint: 0xf0dcc0, sink: 0.12 }),
    I('rock_07', 5, 45, 0.3, 1.1, 'bare', { tint: 0xf2dfc2 }),
    I('dry_branches_medium_01', 19, 60, 0.35, 0.7, 'bare', { tint: 0xe8d8bc }),
  ],
  sahara: [I('dry_branches_medium_01', 26, 60, 0.3, 0.7, 'bare', { tint: 0xe8d8bc })],
  canyon: [
    I('shrub_04', 7, 80, 2.1, 5.0, 'any', { cast: true, tint: 0xd8d2a8, clump: 1 }),
    I('grass_medium_02', 3.4, 36, 0.5, 1, 'any', { tint: 0xffe0a0, clump: 1 }),
    I('dead_tree_trunk_02', 34, 100, 0.6, 1, 'any', { cast: true }),
    I('namaqualand_boulder_02', 12, 100, 0.25, 0.9, 'any', { cast: true, tint: 0xf0c0a0, sink: 0.15 }),
  ],
  taj: [
    ...LAWN,
    I('flower_gazania', 1.7, 34, 0.9, 1.7, 'grass', { clump: 1 }),
    I('shrub_04', 17, 90, 2.5, 4.6, 'grass', { cast: true }),
  ],
  henge: [
    ...LAWN,
    I('dandelion_01', 1.5, 24, 1.0, 1.9, 'grass', { clump: 1 }),
    I('celandine_01', 1.4, 22, 1.2, 2.1, 'grass', { clump: 1 }),
    I('weed_plant_02', 3.3, 36, 0.9, 1.8, 'grass', { clump: 1 }),
  ],
  paris: [
    ...LAWN,
    I('dandelion_01', 1.7, 24, 1.0, 1.9, 'grass', { clump: 1 }),
    I('celandine_01', 2.0, 22, 1.2, 1.9, 'grass', { clump: 1 }),
  ],
  machupicchu: [
    ...LAWN,
    I('fern_02', 7, 60, 0.6, 1.2, 'grass', { cast: true, clump: 1 }),
    I('weed_plant_02', 2.8, 36, 1.0, 2.1, 'grass', { clump: 1 }),
    I('shrub_04', 13, 90, 2.1, 4.2, 'grass', { cast: true }),
    I('rock_moss_set_01', 18, 90, 0.4, 1, 'grass', { cast: true, sink: 0.1 }),
  ],
  colosseum: [
    ...LAWN,
    I('weed_plant_02', 2.2, 36, 1.0, 2.1, 'grass', { clump: 1 }),
    I('shrub_04', 14, 90, 2.1, 4.2, 'grass', { cast: true }),
    I('flower_gazania', 2.5, 30, 0.8, 1.5, 'grass', { clump: 1 }),
  ],
  rapanui: [
    ...LAWN,
    I('rock_07', 8, 70, 0.5, 1.8, 'grass', { cast: true, tint: 0x9a8c84 }),
    I('grass_medium_02', 3.2, 40, 0.8, 1.3, 'grass', { tint: 0xffeeb0 }),
  ],
  greatwall: [
    I('shrub_04', 6, 80, 2.1, 5.5, 'any', { cast: true, clump: 1 }),
    I('weed_plant_02', 2.4, 36, 1.3, 2.3, 'any', { clump: 1 }),
    I('grass_medium_02', 2.7, 34, 0.7, 1.2, 'any'),
    I('nettle_plant', 7, 40, 0.5, 0.9, 'any', { clump: 1 }),
  ],
  cape: [
    ...LAWN,
    I('shrub_04', 11, 90, 1.7, 3.8, 'grass', { cast: true, clump: 1 }),
    I('weed_plant_02', 3.3, 36, 1.0, 2.1, 'grass'),
  ],
  fuji: [
    ...LAWN,
    I('celandine_01', 1.5, 24, 1.2, 2.1, 'grass', { clump: 1 }),
    I('rock_moss_set_01', 21, 90, 0.4, 0.9, 'grass', { cast: true, sink: 0.1 }),
    I('fern_02', 14, 60, 0.4, 0.8, 'grass', { clump: 1 }),
  ],
  moraine: [
    ...LAWN,
    I('rock_moss_set_01', 10, 100, 0.5, 1.7, 'any', { cast: true, sink: 0.1 }),
    I('fern_02', 9, 60, 0.5, 1, 'grass', { clump: 1 }),
    I('dead_tree_trunk_02', 32, 100, 0.8, 1.3, 'any', { cast: true }),
    I('tree_stump_01', 40, 90, 0.7, 1.1, 'grass', { cast: true }),
  ],
  lavender: [
    I('grass_medium_02', 4.2, 36, 0.4, 0.8, 'bare', { tint: 0xf4e6b0, clump: 1 }),
    I('weed_plant_02', 3.3, 34, 0.8, 1.6, 'bare', { clump: 1 }),
  ],
  iceland: [
    I('coast_rocks_05', 24, 140, 0.5, 1.6, 'shore', { cast: true, tint: 0x4a5058, sink: 0.12 }),
    I('rock_07', 4.5, 50, 0.3, 1.1, 'any', { tint: 0x5c5c60 }),
    I('grass_medium_02', 3.4, 36, 0.5, 1, 'grass'),
  ],
  halong: [
    I('coast_rocks_05', 26, 130, 0.4, 1.3, 'shore', { cast: true, sink: 0.12 }),
    I('dry_branches_medium_01', 14, 50, 0.4, 0.8, 'shore'),
    I('fern_02', 7, 60, 0.6, 1.3, 'grass', { cast: true, clump: 1 }),
    I('shrub_04', 9, 80, 2.5, 5.0, 'grass', { cast: true }),
  ],
  coxs: [
    ...LAWN,
    I('dry_branches_medium_01', 13, 50, 0.4, 0.9, 'shore'),
    I('weed_plant_02', 2.3, 40, 1.2, 2.4, 'grass', { clump: 1 }),
    I('shrub_04', 9, 95, 2.2, 5.2, 'grass', { cast: true, clump: 1 }),
    I('fern_02', 7, 55, 0.6, 1.2, 'grass', { cast: true, clump: 1 }),
  ],
  amazon: [
    I('fern_02', 3.6, 44, 0.8, 1.7, 'any', { cast: true, clump: 1 }),
    I('nettle_plant', 5, 40, 0.8, 1.5, 'any', { clump: 1 }),
    I('weed_plant_02', 2.6, 30, 1.6, 2.8, 'any'),
    I('root_cluster_01', 19, 60, 0.6, 1.1, 'any', { cast: true, tint: 0x86908a }),
    I('dead_tree_trunk_02', 26, 70, 0.9, 1.6, 'any', { cast: true }),
  ],
  sundarbans: [
    I('root_cluster_01', 15, 60, 0.4, 0.8, 'any', { cast: true, tint: 0x6f7a72 }),
    I('dry_branches_medium_01', 11, 50, 0.5, 1, 'any'),
    I('fern_02', 8, 44, 0.7, 1.4, 'any', { clump: 1 }),
  ],
  kilauea: [
    I('rock_07', 5, 60, 0.4, 1.5, 'any', { cast: true, tint: 0x504c4c }),
    I('fern_02', 24, 60, 0.4, 0.8, 'any', { clump: 1 }),
  ],
};
const hash = (x: number, z: number, s: number) => {
  let n = (Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n ^= n >>> 16;
  return () => {
    n = Math.imul(n ^ (n >>> 15), 2246822519) + 0x9e3779b9;
    const q = n ^ (n >>> 13);
    return (q >>> 0) / 4294967296;
  };
};

/** Dresses a scan for the older places: their air, their shadows, and wind in the leaves. */
export function skin(seed: Seed, patch: Patch, uFar: { value: THREE.Vector2 }, tint?: number): Seed {
  return {
    ...seed,
    parts: seed.parts.map((p) => {
      const old = p.mat as THREE.MeshStandardMaterial,
        leafy = !!old.userData.leafy,
        m = old.clone();
      m.envMapIntensity = leafy ? 0 : 0.2;
      if (leafy) {
        m.roughness = 1;
        m.roughnessMap = null;
      }
      if (tint !== undefined) m.color.multiply(new THREE.Color(tint));
      patch(m);
      const first = m.onBeforeCompile.bind(m);
      m.customProgramCacheKey = () => `scan${leafy}`;
      m.onBeforeCompile = (s, r) => {
        first(s, r);
        s.uniforms.uFar = uFar;
        s.vertexShader = s.vertexShader
          .replace(
            'void main() {',
            `uniform vec2 uFar; ${s.vertexShader.includes('uniform float uTime') ? '' : 'uniform float uTime;'}\nvoid main() {`,
          )
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
        { vec3 o0=vec3(0.); float z0=1.;
        #ifdef USE_INSTANCING
          o0=instanceMatrix[3].xyz; z0=length(instanceMatrix[0].xyz);
        #endif
          transformed*=1.-smoothstep(uFar.x,uFar.y,distance(o0.xz,cameraPosition.xz)); ${leafy ? 'float hk=min(max(transformed.y,0.)*z0,9.); float a=sin(uTime*1.7+o0.x*.7+o0.z*.5)*.6+sin(uTime*3.9+o0.x+transformed.x*2.+transformed.y)*.25; transformed.xz+=vec2(1.,.4)*a*hk*hk*.045/(1.+hk*hk*.55)/z0;' : ''} }`,
          );
        if (leafy)
          s.fragmentShader = s.fragmentShader
            .replace(
              '#include <alphatest_fragment>',
              `\n#ifdef USE_MAP\n{ vec2 q=vec2(textureSize(map,0)); vec2 a=dFdx(vMapUv)*q,b=dFdy(vMapUv)*q; float l=.5*log2(max(max(dot(a,a),dot(b,b)),1.)); diffuseColor.a*=1.+l*.34; }\n#endif\n#include <alphatest_fragment>`,
            )
            .replace(
              '#include <lights_fragment_end>',
              `#include <lights_fragment_end>\n{ reflectedLight.directSpecular*=.15; float th=pow(max(dot(normalize(vWorld-cameraPosition),uSun),0.),3.); reflectedLight.directDiffuse+=reflectedLight.directDiffuse*th*.9+diffuseColor.rgb*uSunC*vec3(1.05,1.,.5)*th*.10*smoothstep(0.,.12,uSun.y); }`,
            );
      };
      return { geo: p.geo, mat: m };
    }),
  };
}
/** A row of trees that was put down by a builder; the ones near you become scans. */
export interface Planted {
  kind: string;
  list: [number, number, number, number][];
  meshes: THREE.InstancedMesh[];
}

/** Scanned plants, stones and trees for the older places, spread around the walker as they go. */
export class Scans {
  readonly group = new THREE.Group();
  amount = 1;
  private key = 0;
  private sets: {
    it: Item;
    far: { value: THREE.Vector2 };
    g: THREE.Group[];
    cap: number;
    at: THREE.Vector2;
  }[] = [];
  private trash: THREE.Material[] = [];
  ground: Ground | null = null;
  free: (x: number, z: number) => boolean = () => true;
  water = -1e9;
  private M = new THREE.Matrix4();
  /** Something that throws a shadow was moved. */
  moved = false;
  constructor(private patch: Patch) {}
  private clear() {
    for (const c of [...this.group.children]) {
      this.group.remove(c);
      for (const m of c.children as THREE.InstancedMesh[]) m.dispose();
    }
    this.trash.forEach((m) => m.dispose());
    this.trash = [];
    this.sets = [];
  }
  async open(id: string) {
    const my = ++this.key;
    this.clear();
    if (this.amount < 0.35) return;
    const list = SPREAD[id] ?? [];
    const add = (s: Seed, n: number, cast: boolean) => {
      const g = sow(
        s,
        Array.from({ length: n }, () => new THREE.Matrix4()),
        { cast },
      );
      const q = g.userData.sown as Sown;
      q.n = 0;
      if (cast) q.near = 44;
      for (const m of g.children as THREE.InstancedMesh[]) {
        m.count = 0;
        this.trash.push(m.material as THREE.Material);
      }
      this.group.add(g);
      return g;
    };
    for (const it of list) {
      try {
        const L = await seeds(it.id);
        if (my !== this.key) return;
        const far = { value: new THREE.Vector2(it.R * 0.82, it.R) },
          cap = Math.ceil((3.3 * (it.R / it.gap) ** 2) / L.length) + 8;
        this.sets.push({
          it,
          far,
          cap,
          at: new THREE.Vector2(1e9, 0),
          g: L.map((s) => add(skin(s, this.patch, far, it.tint), cap, !!it.cast)),
        });
      } catch (e) {
        console.warn('scan', it.id, e);
      }
    }
  }
  private fill(g: THREE.Group, n: number) {
    const q = g.userData.sown as Sown;
    q.n = n;
    q.was = -1;
  }
  update(p: THREE.Vector3, cam: THREE.PerspectiveCamera) {
    const G = this.ground;
    if (!G || !this.group.visible) return;
    let work = 0;
    for (const s of this.sets)
      if (work < 1 && Math.hypot(p.x - s.at.x, p.z - s.at.y) > Math.min(5, s.it.R * 0.12)) {
        s.at.set(p.x, p.z);
        this.spread(s, p, G);
        work++;
      }
    for (const g of this.group.children) inView(g, cam);
  }
  private spread(s: (typeof this.sets)[number], p: THREE.Vector3, G: Ground) {
    const { it } = s,
      gap = it.gap / Math.sqrt(Math.min(1, this.amount)),
      n = s.g.map(() => 0),
      R = Math.ceil(it.R / gap),
      cx = Math.floor(p.x / gap),
      cz = Math.floor(p.z / gap),
      id = it.id.length * 31 + it.id.charCodeAt(0) + it.id.charCodeAt(3) * 7,
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      at = new THREE.Vector3(),
      z3 = new THREE.Vector3(),
      up = new THREE.Vector3(0, 1, 0),
      nn = new THREE.Vector3(),
      q2 = new THREE.Quaternion();
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        if (i * i + j * j > R * R) continue;
        const r = hash(cx + i, cz + j, id),
          x = (cx + i + r()) * gap,
          z = (cz + j + r()) * gap,
          roll = r(),
          v = Math.floor(r() * s.g.length),
          k = it.size[0] + (it.size[1] - it.size[0]) * r() ** 1.6,
          turn = r() * 6.283;
        if (n[v] >= s.cap) continue;
        if (it.clump) {
          const c =
            Math.sin(x * 0.11 + id) * Math.sin(z * 0.13 + id * 2) + 0.6 * Math.sin(x * 0.31 + z * 0.27 + id);
          if (c < 0.05) continue;
        }
        const green = G.mask(x, z, 3),
          grass = smoothstep(green, 0.52, 0.72),
          ok = it.on === 'grass' ? grass : it.on === 'bare' ? 1 - grass : 1;
        if (roll > ok * 0.9) continue;
        const y = G.height(x, z);
        if (y < this.water + 0.12 || (it.on === 'shore' && y > this.water + 5)) continue;
        if (!this.free(x, z)) continue;
        const N = G.normal(x, z, 0.6);
        if (N[1] < 0.72) continue;
        q.setFromUnitVectors(up, nn.set(N[0], N[1], N[2]));
        q.multiply(q2.setFromEuler(e.set(0, turn, 0)));
        this.M.compose(at.set(x, y - (it.sink ?? 0.02) * k, z), q, z3.setScalar(k));
        (s.g[v].userData.sown as Sown).all.set(this.M.elements, n[v]++ * 16);
      }
    s.g.forEach((g, i) => this.fill(g, n[i]));
    if (it.cast) this.moved = true;
  }
}
