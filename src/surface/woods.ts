import * as THREE from 'three';
import { dice, fbm, inView, seeds, sow, type Seed, type Sown } from '../lib/wildkit';
import type { Ground } from './shared';
import { skin, type Planted } from './scans';

type Patch = (m: THREE.Material) => void;
/** One band of trees: which kinds, how many, where they may stand, and how tall they are. */
interface Belt {
  ids: string[];
  n: number;
  at: (r: () => number) => [number, number];
  tall: [number, number];
  /** Lowest and highest ground. */ y?: [number, number];
  steep?: number;
  tint?: number;
  /** Grows in groups; larger numbers mean fewer and tighter ones. */ clump?: number;
  /** So many of the nearest are full scans, and up to this far. */ max?: number;
  R?: number;
}
const ring =
  (a: number, b: number, x = 0, z = 0, p = 0.5) =>
  (r: () => number): [number, number] => {
    const t = r() * 6.2832,
      R = a + (b - a) * r() ** p;
    return [x + Math.cos(t) * R, z + Math.sin(t) * R];
  };
const strip =
  (x0: number, x1: number, z0: number, z1: number) =>
  (r: () => number): [number, number] => [x0 + (x1 - x0) * r(), z0 + (z1 - z0) * r()];
const COXS = (x: number, z: number) => x + 7 * Math.sin(z / 46);
const WOODS: Record<string, Belt[]> = {
  // A belt of casuarina (jhau) behind the beach, coconut palms in front of it, and green hills behind.
  coxs: [
    {
      ids: ['jhau'],
      n: 2600,
      at: (r) => {
        const z = (r() + r() - 1) * 1500;
        return [66 + 100 * r() ** 0.8 - COXS(0, z) * 0.6, z];
      },
      tall: [9, 19],
      max: 90,
      R: 85,
    },
    {
      ids: ['coconut_palm_tree'],
      n: 420,
      at: (r) => {
        const z = (r() + r() - 1) * 1100;
        return [44 + 34 * r() - COXS(0, z) * 0.6, z];
      },
      tall: [8, 14],
      max: 46,
      R: 95,
      clump: 0.6,
    },
    {
      ids: ['coconut_palm_tree', 'tree_small_02', 'island_tree_02'],
      n: 2600,
      at: strip(170, 620, -1700, 1700),
      tall: [8, 15],
      max: 30,
      R: 70,
      clump: 0.4,
    },
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 15000,
      at: strip(480, 3300, -3000, 3000),
      tall: [10, 19],
      max: 0,
      steep: 0.5,
    },
  ],
  machupicchu: [
    {
      ids: ['copse', 'copse', 'island_tree_02'],
      n: 40000,
      at: ring(330, 2300, 0, 0, 0.8),
      tall: [3.5, 8.5],
      max: 0,
      steep: 0.4,
      y: [-900, 420],
    },
  ],
  halong: [
    {
      ids: ['copse', 'island_tree_02'],
      n: 52000,
      at: ring(20, 2300, 0, 0, 0.7),
      tall: [3, 6.5],
      y: [3, 400],
      max: 0,
      steep: 0.24,
    },
  ],
  taj: [
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 3000,
      at: ring(620, 3000),
      tall: [8, 15],
      max: 20,
      R: 80,
      y: [-3, 90],
      clump: 0.3,
    },
  ],
  paris: [
    {
      ids: ['tree_small_02', 'island_tree_02'],
      n: 1800,
      at: ring(560, 2600),
      tall: [9, 15],
      y: [-2, 200],
      max: 20,
      R: 80,
      clump: 0.4,
    },
  ],
  henge: [
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 6500,
      at: ring(480, 3000),
      tall: [11, 18],
      max: 24,
      R: 80,
      clump: 1.2,
    },
  ],
  colosseum: [
    {
      ids: ['island_tree_02', 'tree_small_02'],
      n: 1300,
      at: ring(330, 2300),
      tall: [9, 15],
      max: 20,
      R: 80,
      clump: 0.4,
    },
  ],
  rapanui: [
    {
      ids: ['tree_small_02'],
      n: 900,
      at: ring(500, 3000),
      tall: [7, 12],
      y: [8, 300],
      max: 14,
      R: 80,
      clump: 1.4,
    },
  ],
  cape: [
    {
      ids: ['coconut_palm_tree', 'date_palm_tree'],
      n: 700,
      at: ring(210, 2600),
      tall: [6, 11],
      y: [1.2, 40],
      max: 26,
      R: 90,
      clump: 0.7,
    },
    {
      ids: ['tree_small_02', 'island_tree_01'],
      n: 3200,
      at: ring(420, 3000),
      tall: [5, 10],
      y: [1.2, 40],
      max: 20,
      R: 80,
      clump: 0.6,
    },
  ],
  fuji: [
    { ids: ['fir'], n: 6000, at: ring(1100, 3300), tall: [11, 21], y: [3, 420], max: 40, R: 90, steep: 0.5 },
  ],
  moraine: [
    {
      ids: ['fir'],
      n: 24000,
      at: ring(160, 3300, 0, 0, 0.7),
      tall: [9, 21],
      y: [3, 380],
      max: 40,
      R: 100,
      steep: 0.55,
    },
  ],
  lavender: [
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 3600,
      at: ring(420, 3000),
      tall: [9, 15],
      max: 20,
      R: 80,
      clump: 1.1,
    },
    { ids: ['fir'], n: 5000, at: ring(1300, 3300), tall: [9, 16], y: [60, 900], max: 0, R: 0 },
  ],
  kilauea: [
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 4200,
      at: ring(700, 3200),
      tall: [5, 10],
      max: 14,
      R: 80,
      clump: 0.9,
    },
  ],
  giza: [
    {
      ids: ['date_palm_tree'],
      n: 900,
      at: strip(700, 3200, -2600, 2600),
      tall: [8, 14],
      max: 24,
      R: 90,
      clump: 0.7,
    },
  ],
  greatwall: [
    {
      ids: ['copse', 'copse', 'tree_small_02'],
      n: 11000,
      at: ring(70, 3000),
      tall: [6, 11],
      max: 24,
      R: 80,
      steep: 0.5,
      clump: 0.1,
    },
  ],
};
/** A thick stand of trees that is only ever seen from afar: several scans pushed together, so that their crowns close. */
async function copse(): Promise<Seed[]> {
  const L = (await Promise.all(['tree_small_02', 'island_tree_02', 'tree_small_02'].map(seeds))).map(
      (l) => l[0],
    ),
    out: Seed[] = [];
  for (let k = 0; k < 2; k++) {
    const r = dice(k * 31 + 7),
      parts: Seed['parts'] = [],
      b = new THREE.Box3(),
      tall = 10;
    for (let i = 0; i < 9; i++) {
      const s = L[i % L.length],
        a = i * 2.4 + k,
        R = i ? tall * (0.2 + 0.3 * Math.sqrt(i / 9)) : 0,
        z = (tall / s.height) * (i ? 0.62 + 0.36 * r() : 1),
        m = new THREE.Matrix4().compose(
          new THREE.Vector3(Math.cos(a) * R, -tall * 0.1 * r(), Math.sin(a) * R),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28),
          new THREE.Vector3(z, z, z),
        );
      for (const p of s.parts) {
        const g = p.geo.clone().applyMatrix4(m);
        g.computeBoundingBox();
        b.union(g.boundingBox!);
        parts.push({ geo: g, mat: p.mat });
      }
    }
    out.push({ parts, height: b.max.y, width: 2 * Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) });
  }
  return out;
}
/** Trees put down by the builders of the places, and the scans that take their part. */
const SWAP: Record<string, Pick<Belt, 'ids' | 'max' | 'R'> & { tall: number }> = {
  round: { ids: ['tree_small_02', 'island_tree_02', 'tree_small_02'], tall: 9.6, max: 34, R: 95 },
  pine: { ids: ['fir'], tall: 11.6, max: 150, R: 150 },
};

const CELL = 256,
  VIEWS = 8;
interface Stand {
  g: THREE.Group[];
  ks: number[];
  near: Set<number>;
  list: Float32Array;
  from: number;
  n: number;
  max: number;
  R: number;
}
/** All trees of a place. The nearest are full scans; the others are pictures of the same scans from eight sides, lit by the same Sun. */
export class Woods {
  readonly group = new THREE.Group();
  amount = 1;
  /** Share of full scans near the walker; 0 on weak computers. */ scans = 1;
  moved = false;
  ground: Ground | null = null;
  free: (x: number, z: number) => boolean = () => true;
  water = -1e9;
  private key = 0;
  private stands: Stand[] = [];
  private far: THREE.Mesh | null = null;
  private rts: THREE.WebGLRenderTarget[] = [];
  private hidden: THREE.Object3D[] = [];
  private trash: THREE.Material[] = [];
  private at = new THREE.Vector2(1e9, 0);
  private aB: THREE.InstancedBufferAttribute | null = null;
  private uSd = { value: new THREE.Vector3(0, 1, 0) };
  constructor(
    private patch: Patch,
    private renderer: THREE.WebGLRenderer,
  ) {}
  private clear() {
    for (const c of [...this.group.children]) this.group.remove(c);
    for (const s of this.stands)
      for (const g of s.g) for (const m of g.children as THREE.InstancedMesh[]) m.dispose();
    this.far?.geometry.dispose();
    this.rts.forEach((r) => r.dispose());
    this.trash.forEach((m) => m.dispose());
    this.hidden.forEach((o) => (o.visible = true));
    this.hidden = [];
    this.rts = [];
    this.trash = [];
    this.stands = [];
    this.far = null;
    this.aB = null;
    this.at.set(1e9, 0);
  }
  /** Trees do not cast rays, but a walker should not pass through the near ones. */
  solid(x: number, z: number) {
    for (const s of this.stands)
      for (const i of s.near) {
        const o = i * 8;
        if (Math.hypot(s.list[o] - x, s.list[o + 2] - z) < 0.55) return true;
      }
    return false;
  }
  async open(id: string, site: THREE.Object3D | null) {
    const my = ++this.key;
    this.clear();
    const G = this.ground;
    if (!G || this.amount < 0.2) return;
    const belts = WOODS[id] ?? [],
      planted: Planted[] = [];
    site?.traverse((o) => {
      const p = o.userData.planted as Planted | undefined;
      if (p && SWAP[p.kind] && p.list.length) planted.push(p);
    });
    if (!belts.length && !planted.length) return;
    const ids = [...new Set([...belts.flatMap((b) => b.ids), ...planted.flatMap((p) => SWAP[p.kind].ids)])];
    let kinds: Seed[][];
    try {
      kinds = await Promise.all(ids.map((k) => (k === 'copse' ? copse() : seeds(k))));
    } catch (e) {
      console.warn('woods', e);
      return;
    }
    if (my !== this.key) return;
    const all = kinds.flat(),
      base = new Map(ids.map((k, i) => [k, kinds.slice(0, i).reduce((n, q) => n + q.length, 0)])),
      data: number[] = [],
      K = Math.min(1, this.amount);
    const stand = (names: string[], from: number, max: number, R: number) => {
      const list = names.flatMap((k) => {
        const f = base.get(k)!;
        return kinds[ids.indexOf(k)].map((s, i) => ({ s, k: f + i }));
      });
      return { list, from, max: Math.round(max * Math.min(1, this.scans)), R };
    };
    const plans: (ReturnType<typeof stand> & { n: number })[] = [];
    let clock = performance.now();
    const rest = async () => {
      if (performance.now() - clock > 9) {
        await new Promise((r) => setTimeout(r));
        clock = performance.now();
      }
      return my === this.key;
    };
    for (let q = 0; q < belts.length; q++) {
      const b = belts[q],
        r = dice(q * 991 + id.length * 37 + 11),
        p = stand(b.ids, data.length / 8, b.max ?? 24, b.R ?? 80),
        y0 = Math.max(b.y?.[0] ?? -1e9, this.water + 0.7),
        y1 = b.y?.[1] ?? 1e9,
        want = b.n * (0.45 + 0.55 * K);
      let n = 0;
      for (let i = 0; i < want * 2.2 && n < want; i++) {
        if ((i & 63) === 0 && !(await rest())) return;
        const [x, z] = b.at(r),
          v = r(),
          t = r(),
          turn = r() * 6.2832;
        if (Math.abs(x) > 4000 || Math.abs(z) > 4000) continue;
        if (b.clump && fbm(x / 210 + q * 7, z / 210, 3) * 1.6 + 0.25 * (r() - 0.5) < b.clump * 0.22) continue;
        const y = G.macro(x, z);
        if (y < y0 || y > y1) continue;
        const sx = (G.macro(x + 6, z) - y) / 6,
          sz = (G.macro(x, z + 6) - y) / 6;
        if (
          1 / Math.sqrt(1 + sx * sx + sz * sz) < (b.steep ?? 0.68) ||
          (Math.hypot(x, z) < 700 && !this.free(x, z))
        )
          continue;
        const w = p.list[Math.floor(v * p.list.length)];
        data.push(x, y - 0.12, z, (b.tall[0] + (b.tall[1] - b.tall[0]) * t) / w.s.height, w.k, turn, v, 0);
        n++;
      }
      plans.push({ ...p, n });
    }
    for (const q of planted) {
      const T = SWAP[q.kind],
        p = stand(T.ids, data.length / 8, T.max!, T.R!);
      q.list.forEach(([x, y, z, s], i) => {
        const w = p.list[i % p.list.length];
        data.push(
          x,
          y,
          z,
          ((T.tall * s) / w.s.height) * (0.92 + ((i * 0.37) % 1) * 0.2),
          w.k,
          (i * 2.3) % 6.2832,
          (i * 0.618) % 1,
          0,
        );
      });
      plans.push({ ...p, n: q.list.length });
      this.hidden.push(...q.meshes);
    }
    const list = new Float32Array(data),
      far = { value: new THREE.Vector2(1e5, 2e5) },
      dressed = new Map<number, Seed>();
    this.stands = plans.map((p) => ({
      from: p.from,
      n: p.n,
      max: p.max,
      R: p.R,
      list,
      ks: p.list.map((w) => w.k),
      near: new Set<number>(),
      g: p.max
        ? p.list.map((w) => {
            let d = dressed.get(w.k);
            if (!d) {
              d = skin(w.s, this.patch, far);
              dressed.set(w.k, d);
              d.parts.forEach((c) => this.trash.push(c.mat));
            }
            const g = sow(
                d,
                Array.from({ length: p.max }, () => new THREE.Matrix4()),
                { cast: true },
              ),
              q = g.userData.sown as Sown;
            q.n = 0;
            q.near = 44;
            for (const m of g.children as THREE.InstancedMesh[]) m.count = 0;
            this.group.add(g);
            return g;
          })
        : [],
    }));
    if (import.meta.env.DEV) console.debug('woods', id, list.length / 8);
    await this.pictures(all, list, my);
    if (my !== this.key) return;
    this.hidden.forEach((o) => (o.visible = false));
    this.moved = true;
  }
  /** Takes the pictures: one with the plain colours, one with the way each leaf faces, so that the light can be worked out later. */
  private async pictures(all: Seed[], list: Float32Array, my: number) {
    const r = this.renderer,
      W = CELL * VIEWS,
      H = CELL * all.length,
      mk = (type: THREE.TextureDataType) => {
        const t = new THREE.WebGLRenderTarget(W, H, {
          type,
          generateMipmaps: true,
          minFilter: THREE.LinearMipmapLinearFilter,
          anisotropy: 4,
        });
        this.rts.push(t);
        return t;
      },
      col = mk(THREE.HalfFloatType),
      nor = mk(THREE.UnsignedByteType),
      scene = new THREE.Scene(),
      cam = new THREE.OrthographicCamera(),
      tmp: THREE.Material[] = [];
    // One kind of tree at a time, with a pause in between
    const step = (job: () => void) => {
      const old = r.getRenderTarget(),
        cc = r.getClearColor(new THREE.Color()),
        ca = r.getClearAlpha(),
        auto = r.autoClear,
        tone = r.toneMapping;
      r.toneMapping = THREE.NoToneMapping;
      r.setClearColor(0x000000, 0);
      r.autoClear = false;
      job();
      r.toneMapping = tone;
      r.autoClear = auto;
      r.setClearColor(cc, ca);
      r.setRenderTarget(old);
      return new Promise((q) => setTimeout(q, 12));
    };
    for (const [pass, rt] of [
      [0, col],
      [1, nor],
    ] as const) {
      await step(() => {
        r.setRenderTarget(rt);
        r.clear();
      });
      if (my !== this.key) return;
      for (const [j, s] of all.entries()) {
        const last = j === all.length - 1;
        await step(() => {
          rt.texture.generateMipmaps = last;
          const g = new THREE.Group();
          for (const p of s.parts) {
            const m = p.mat as THREE.MeshStandardMaterial,
              leafy = !!m.userData.leafy,
              o = { side: leafy ? THREE.DoubleSide : THREE.FrontSide };
            const q = pass
              ? new THREE.ShaderMaterial({
                  ...o,
                  uniforms: { t: { value: m.map }, k: { value: leafy ? 0.35 : -1 } },
                  vertexShader:
                    'varying vec3 vN; varying vec2 vU; void main(){ vN=normal; vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
                  fragmentShader:
                    'varying vec3 vN; varying vec2 vU; uniform sampler2D t; uniform float k; void main(){ if(k>0.&&texture2D(t,vU).a<k) discard; gl_FragColor=vec4(normalize(vN)*.5+.5,1.); }',
                })
              : new THREE.MeshBasicMaterial({
                  ...o,
                  map: m.map,
                  color: m.color,
                  alphaTest: leafy ? 0.35 : 0,
                });
            tmp.push(q);
            g.add(new THREE.Mesh(p.geo, q));
          }
          scene.add(g);
          const w = Math.max(s.width * 0.52, s.height * 0.25);
          cam.left = -w;
          cam.right = w;
          cam.bottom = -s.height * 0.02;
          cam.top = s.height * 1.02;
          cam.near = 0.1;
          cam.far = 400;
          cam.updateProjectionMatrix();
          for (let i = 0; i < VIEWS; i++) {
            const a = (i / VIEWS) * 6.2832;
            cam.position.set(-Math.sin(a) * 200, 0, Math.cos(a) * 200);
            cam.rotation.set(0, -a, 0);
            cam.updateMatrixWorld();
            rt.viewport.set(i * CELL, j * CELL, CELL, CELL);
            rt.scissor.copy(rt.viewport);
            rt.scissorTest = true;
            r.setRenderTarget(rt);
            r.render(scene, cam);
          }
          scene.remove(g);
          if (!last) return;
          rt.scissorTest = false;
          rt.viewport.set(0, 0, W, H);
          rt.scissor.set(0, 0, W, H);
          r.setRenderTarget(rt);
          r.setRenderTarget(null);
        });
        if (my !== this.key) return;
      }
    }
    tmp.forEach((m) => m.dispose());
    const n = list.length / 8,
      A = new Float32Array(n * 4),
      B = new Float32Array(n * 4),
      C = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 8,
        s = all[list[o + 4]],
        k = list[o + 3];
      A.set([list[o], list[o + 1], list[o + 2], list[o + 4]], i * 4);
      B.set(
        [Math.max(s.width * 0.52, s.height * 0.25) * k, s.height * 1.04 * k, s.height * 0.02 * k, 1],
        i * 4,
      );
      C.set([list[o + 5], list[o + 6], 0, 0], i * 4);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4));
    g.setAttribute('aB', (this.aB = new THREE.InstancedBufferAttribute(B, 4)));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(C, 4));
    g.instanceCount = n;
    this.aB.setUsage(THREE.DynamicDrawUsage);
    const uni = {
        tWc: { value: col.texture },
        tWn: { value: nor.texture },
        uWn: { value: all.length },
        uSd: this.uSd,
      },
      vert = (v: string, shade: boolean) =>
        v
          .replace(
            'void main() {',
            'attribute vec4 aA,aB,aC; varying vec3 vWu; varying vec2 vWt; uniform float uWn; uniform vec3 uSd;\nvoid main() {',
          )
          .replace(
            '#include <begin_vertex>',
            `vec3 wd=${shade ? 'uSd*-1.' : 'aA.xyz-cameraPosition'}; float wa=atan(wd.x,-wd.z); vec2 ws=vec2(cos(wa),sin(wa)); vec3 transformed=aA.xyz+vec3(ws.x*position.x*aB.x,position.y*aB.y-aB.z,ws.y*position.x*aB.x); if(aB.w<.5) transformed=vec3(0.,-9e4,0.);
      float wc=mod(floor((wa+aC.x)/6.28318*8.+.5)+16.,8.); vWu=vec3((wc+mix(.004,.996,uv.x))/8.,(aA.w+mix(.004,.996,uv.y))/uWn,.80+.36*aC.y); vWt=vec2(cos(aC.x),sin(aC.x));`,
          ),
      cut = 'vec4 wq=texture2D(tWc,vWu.xy);';
    const mat = new THREE.MeshStandardMaterial({
      roughness: 1,
      metalness: 0,
      side: THREE.DoubleSide,
      envMapIntensity: 0,
    });
    this.patch(mat);
    const first = mat.onBeforeCompile.bind(mat);
    mat.customProgramCacheKey = () => 'woods';
    mat.onBeforeCompile = (s, q) => {
      first(s, q);
      Object.assign(s.uniforms, uni);
      s.vertexShader = vert(s.vertexShader, false);
      s.fragmentShader = s.fragmentShader
        .replace(
          'void main() {',
          'varying vec3 vWu; varying vec2 vWt; uniform float uWn; uniform sampler2D tWc,tWn;\nvoid main() {',
        )
        .replace(
          '#include <map_fragment>',
          `{ ${cut} if(wq.a<.34) discard; vec3 wk=wq.rgb/wq.a; float lo=fract(vWu.y*uWn); diffuseColor.rgb*=wk*vWu.z*mix(.34,.80,smoothstep(.05,.85,lo))*vec3(1.14,1.12,.78)*mix(vec3(1.),vec3(1.12,1.02,.72),max(vWu.z-1.,0.)*2.); }`,
        )
        .replace(
          '#include <normal_fragment_begin>',
          'float faceDirection=1.; vec4 wn=texture2D(tWn,vWu.xy); vec3 wm=wn.xyz/max(wn.a,.05)*2.-1.; wm=vec3(wm.x*vWt.x+wm.z*vWt.y,wm.y,wm.z*vWt.x-wm.x*vWt.y); vec3 normal=normalize(mat3(viewMatrix)*wm); vec3 nonPerturbedNormal=normal;',
        )
        .replace('#include <normal_fragment_maps>', '')
        .replace(
          '#include <lights_fragment_end>',
          '#include <lights_fragment_end>\n{ reflectedLight.directSpecular*=0.; float th=pow(max(dot(normalize(vWorld-cameraPosition),uSun),0.),3.); reflectedLight.directDiffuse+=reflectedLight.directDiffuse*th*.9+diffuseColor.rgb*uSunC*vec3(1.05,1.,.5)*th*.10*smoothstep(0.,.12,uSun.y); }',
        );
    };
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.customProgramCacheKey = () => 'woodsD';
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = vert(s.vertexShader, true);
      s.fragmentShader = s.fragmentShader
        .replace('void main() {', 'varying vec3 vWu; varying vec2 vWt; uniform sampler2D tWc;\nvoid main() {')
        .replace('#include <map_fragment>', `{ ${cut} if(wq.a<.34) discard; }`);
    };
    this.trash.push(mat, depth);
    const m = (this.far = new THREE.Mesh(g, mat));
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = depth;
    this.group.add(m);
  }
  update(p: THREE.Vector3, cam: THREE.PerspectiveCamera, sun: THREE.Vector3) {
    if (!this.group.visible || !this.far) return;
    this.uSd.value.set(sun.x, 0, sun.z).normalize();
    if (Math.hypot(p.x - this.at.x, p.z - this.at.y) > 8) {
      this.at.set(p.x, p.z);
      for (const s of this.stands) this.plant(s, p);
      this.aB!.needsUpdate = true;
      this.moved = true;
    }
    for (const s of this.stands) for (const g of s.g) inView(g, cam);
  }
  private plant(s: Stand, p: THREE.Vector3) {
    if (!s.g.length) return;
    const B = this.aB!.array as Float32Array;
    for (const i of s.near) B[i * 4 + 3] = 1;
    s.near.clear();
    const L = s.list,
      c: [number, number][] = [];
    for (let i = s.from; i < s.from + s.n; i++) {
      const d = Math.hypot(L[i * 8] - p.x, L[i * 8 + 2] - p.z);
      if (d < s.R) c.push([i, d]);
    }
    c.sort((a, b) => a[1] - b[1]);
    const n = s.g.map(() => 0),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      e = new THREE.Euler(),
      a = new THREE.Vector3(),
      z = new THREE.Vector3();
    for (const [i] of c.slice(0, s.max)) {
      const o = i * 8,
        k = s.ks.indexOf(L[o + 4]);
      M.compose(
        a.set(L[o], L[o + 1], L[o + 2]),
        q.setFromEuler(e.set(0, L[o + 5], 0)),
        z.setScalar(L[o + 3]),
      );
      (s.g[k].userData.sown as Sown).all.set(M.elements, n[k]++ * 16);
      B[i * 4 + 3] = 0;
      s.near.add(i);
    }
    s.g.forEach((g, i) => {
      const w = g.userData.sown as Sown;
      w.n = n[i];
      w.was = -1;
    });
  }
}
