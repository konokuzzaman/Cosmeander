import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
// @ts-expect-error three brings no types for this file
import { MeshoptSimplifier } from 'three/addons/libs/meshopt_simplifier.module.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Building blocks for places made from scans of real ground, rocks and plants. */
export const WILD = './wild/';
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  pics = new THREE.TextureLoader(),
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Numbers that look random but are the same on every visit. */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
import { fbm, H, noise, ridge } from './plainnoise';
export { fbm, noise, ridge };

/** The air of one place. Every material in it shares these. */
export const air = {
  uTime: { value: 0 },
  uHz: { value: new THREE.Vector4(0.0002, 0.01, 6, 1) },
  uHzY: { value: 0 },
  tHz: { value: null as THREE.Texture | null },
  uSunD: { value: V(0, 1, 0) },
  uSunK: { value: V(1, 1, 1) },
  uWind: { value: 1 },
  uGlow: { value: 1 },
};
export const HAZE = /* glsl */ `
uniform vec4 uHz; uniform float uHzY,uTime,uGlow; uniform sampler2D tHz; uniform vec3 uSunD,uSunK;
vec3 airCol(vec3 d){ float k=max(dot(d,uSunD),0.); vec3 c=texture(tHz,vec2(atan(d.x,-d.z)*.1591549+.5,clamp(d.y*2.,.02,.98))).rgb; return c+uSunK*(pow(k,6.)*.10+pow(k,40.)*.22)*uGlow; }
/** Thin air all the way, and mist that lies low over the ground. */
vec3 haze(vec3 c,vec3 p){ vec3 v=p-cameraPosition; float L=length(v); vec3 d=v/max(L,1e-3); float a=cameraPosition.y-uHzY, k=d.y/uHz.z; float m=uHz.y*exp(-max(a,0.)/uHz.z)*(abs(k*L)<1e-3?L:(1.-exp(-clamp(k*L,-30.,30.)))/k); float t=exp(-(uHz.x*L+max(m,0.))*uHz.w); return mix(airCol(d),c,t); }`;
/** Puts a material into the air of the place. `leaf` bends in the wind and lets sunlight through. */
export function inAir<T extends THREE.Material>(
  m: T,
  o: {
    leaf?: number;
    wind?: number;
    frag?: (s: string) => string;
    vert?: (s: string) => string;
    uni?: Record<string, { value: unknown }>;
    key?: string;
  } = {},
): T {
  const { leaf = 0, wind = 0 } = o;
  m.customProgramCacheKey = () => `air${leaf}|${wind}|${o.key ?? ''}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, o.uni ?? {});
    let v = s.vertexShader.replace(
      '#include <common>',
      `#include <common>\nvarying vec3 vWP; uniform float uWind; ${s.vertexShader.includes('uTime') ? '' : 'uniform float uTime;'}`,
    );
    if (wind)
      v = v.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      { vec3 o0=vec3(0.); float hk=max(transformed.y,0.);
      #ifdef USE_INSTANCING
        o0=instanceMatrix[3].xyz;
      #endif
        float g=.55+.45*sin(uTime*.6+o0.x*.05+o0.z*.04); float a=sin(uTime*1.7+o0.x*.7+o0.z*.5)*.6+sin(uTime*3.9+o0.x+transformed.x*2.+transformed.y)*.25; transformed.xz+=vec2(1.,.4)*a*g*hk*hk*${wind.toFixed(4)}/(1.+hk*.12)*uWind; }`,
      );
    v = v.replace(
      '#include <project_vertex>',
      `#include <project_vertex>
      { vec4 q=vec4(transformed,1.);
      #ifdef USE_BATCHING
        q=batchingMatrix*q;
      #endif
      #ifdef USE_INSTANCING
        q=instanceMatrix*q;
      #endif
        vWP=(modelMatrix*q).xyz; }`,
    );
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${HAZE}`);
    if (leaf)
      f = f.replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
      { vec3 Vv=normalize(vWP-cameraPosition); float th=pow(max(dot(Vv,uSunD),0.),3.); reflectedLight.directDiffuse+=diffuseColor.rgb*uSunK*vec3(1.05,1.,.55)*th*${leaf.toFixed(3)}; }`,
      );
    if (leaf)
      f = f.replace(
        '#include <alphatest_fragment>',
        `\n#ifdef USE_MAP\n{ vec2 q=vec2(textureSize(map,0)); vec2 a=dFdx(vMapUv)*q,b=dFdy(vMapUv)*q; float l=.5*log2(max(max(dot(a,a),dot(b,b)),1.)); diffuseColor.a*=1.+l*.34; }\n#endif\n#include <alphatest_fragment>`,
      );
    f = f.replace(
      '#include <opaque_fragment>',
      `outgoingLight=haze(outgoingLight,vWP);\n#include <opaque_fragment>`,
    );
    s.vertexShader = o.vert ? o.vert(v) : v;
    s.fragmentShader = o.frag ? o.frag(f) : f;
  };
  return m;
}

/** Ground photos as one stack, so that a shader can mix them freely. */
const stacks = new Map<string, Promise<[THREE.DataArrayTexture, THREE.DataArrayTexture]>>();
async function image(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(url);
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}
export function groundStack(ids: string[], size: number) {
  const key = ids.join() + size;
  let p = stacks.get(key);
  if (!p) {
    p = (async () => {
      const c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d', { willReadFrequently: true })!,
        A = new Uint8Array(size * size * 4 * ids.length),
        B = new Uint8Array(A.length);
      for (const [D, end] of [
        [A, ''],
        [B, '_n'],
      ] as const) {
        const im = await Promise.all(ids.map((i) => image(`${WILD}ground/${i}${end}.webp`)));
        im.forEach((b, i) => {
          g.drawImage(b, 0, 0, size, size);
          D.set(g.getImageData(0, 0, size, size).data, i * size * size * 4);
          b.close();
        });
        await new Promise((r) => setTimeout(r));
      }
      const make = (d: Uint8Array, srgb: boolean) => {
        const t = new THREE.DataArrayTexture(d, size, size, ids.length);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 8;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.needsUpdate = true;
        return t;
      };
      const mean = ids.map((_, l) => {
          const s = [0, 0, 0],
            n = size * size,
            o = l * n * 4;
          for (let i = 0; i < n; i += 37) for (let k = 0; k < 3; k++) s[k] += (A[o + i * 4 + k] / 255) ** 2.2;
          return s.map((v) => v / Math.ceil(n / 37));
        }),
        a = make(A, true);
      a.userData = { mean };
      return [a, make(B, false)] as [THREE.DataArrayTexture, THREE.DataArrayTexture];
    })();
    stacks.set(key, p);
    p.catch(() => stacks.delete(key));
    if (stacks.size > 4) {
      const k = stacks.keys().next().value!;
      void stacks.get(k)!.then((t) => t.forEach((x) => x.dispose()));
      stacks.delete(k);
    }
  }
  return p;
}
const texs = new Map<string, THREE.Texture>();
export function picture(file: string, srgb = false) {
  let t = texs.get(file);
  if (!t) {
    t = pics.load(`${WILD}${file}`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texs.set(file, t);
  }
  return t;
}
export async function ready(file: string, srgb = false) {
  const t = picture(file, srgb);
  for (let i = 0; i < 200 && !(t.image as HTMLImageElement | null)?.width; i++)
    await new Promise((r) => setTimeout(r, 50));
  return t;
}

/** One thing that can be set down many times. */
export interface Seed {
  parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[];
  height: number;
  width: number;
}
const kinds = new Map<string, Promise<Seed[]>>();
/** Loads a scan. A scan often holds several plants or stones side by side; each becomes a seed of its own, standing on the origin. */
export function seeds(id: string): Promise<Seed[]> {
  let p = kinds.get(id);
  if (!p) {
    p =
      id.startsWith('fir') ||
      id === 'jhau' ||
      id.startsWith('arau') ||
      id.startsWith('scale') ||
      id === 'stroma' ||
      id === 'blades'
        ? grown(id)
        : split(id);
    p = p.then(async (l) => {
      await thin(l).catch((e) => console.warn('thin', id, e));
      return l;
    });
    kinds.set(id, p);
    p.catch(() => kinds.delete(id));
  }
  return p;
}
/** Simpler copies of heavy stones, each with the largest distance between its surface and the real one. They share the points of the original, so only the list of triangles is new. */
interface Thin {
  geo: THREE.BufferGeometry;
  err: number;
}
async function thin(list: Seed[]) {
  await MeshoptSimplifier.ready;
  for (const s of list)
    for (const p of s.parts) {
      const I = p.geo.index,
        P = p.geo.attributes.position;
      if (!I || I.count < 1500 || p.mat.userData.leafy || p.geo.userData.thin) continue;
      const src = new Uint32Array(I.array),
        pos = P.array as Float32Array,
        sc = MeshoptSimplifier.getScale(pos, 3) as number,
        out: Thin[] = [];
      for (const [k, e] of [
        [0.3, 0.02],
        [0.07, 0.08],
      ]) {
        const goal = Math.floor((I.count * k) / 3) * 3;
        let [ix, er] = MeshoptSimplifier.simplify(src, pos, 3, goal, e, []) as [Uint32Array, number];
        if (ix.length > goal * 1.6)
          [ix, er] = MeshoptSimplifier.simplify(src, pos, 3, goal, e, ['Permissive']) as [
            Uint32Array,
            number,
          ];
        if (ix.length < 30 || ix.length > I.count * 0.7) continue;
        const g = new THREE.BufferGeometry();
        for (const [n, a] of Object.entries(p.geo.attributes)) g.setAttribute(n, a);
        g.setIndex(new THREE.BufferAttribute(ix.slice(), 1));
        out.push({ geo: g, err: Math.max(er, 0.002) * sc });
      }
      p.geo.userData.thin = out;
      await new Promise((q) => setTimeout(q));
    }
}
const LEAFY =
  /leaf|leaves|fern|sorrel|weed|nettle|grass|shrub|celandine|dandelion|gazania|anthurium|calathea|jacaranda_tree_leaves|clump/i;
async function split(id: string): Promise<Seed[]> {
  const { scene } = await loader.loadAsync(`${WILD}plants/${id}.glb`);
  scene.updateMatrixWorld(true);
  const raw: { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const g = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv']) {
      const a = m.geometry.attributes[n];
      if (!a) continue;
      const f = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++)
        for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k);
      g.setAttribute(n, new THREE.BufferAttribute(f, a.itemSize));
    }
    g.setIndex(
      m.geometry.index ? new THREE.BufferAttribute(new Uint32Array(m.geometry.index.array), 1) : null,
    );
    g.applyMatrix4(m.matrixWorld);
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    raw.push({ geo: g, mat: m.material as THREE.MeshStandardMaterial });
  });
  const tree = /tree|palm|cliff|trunk|stump|root|boulder_02|moon_rock/.test(id);
  let groups: { x0: number; x1: number; z0: number; z1: number }[] = [];
  if (!tree) {
    // join pieces whose footprints touch
    const pos = raw.map((r) => r.geo.attributes.position);
    const boxes: typeof groups = [];
    raw.forEach((r, k) => {
      const P = pos[k],
        I = r.geo.index!,
        f = new Int32Array(P.count).map((_, i) => i),
        at = new Map<string, number>(),
        find = (a: number) => {
          while (f[a] !== a) a = f[a] = f[f[a]];
          return a;
        };
      for (let i = 0; i < P.count; i++) {
        const q = `${P.getX(i).toFixed(4)},${P.getY(i).toFixed(4)},${P.getZ(i).toFixed(4)}`,
          o = at.get(q);
        if (o === undefined) at.set(q, i);
        else f[find(i)] = find(o);
      }
      for (let i = 0; i < I.count; i += 3) {
        const a = find(I.getX(i));
        f[find(I.getX(i + 1))] = a;
        f[find(I.getX(i + 2))] = find(a);
      }
      const b = new Map<number, (typeof groups)[0]>();
      for (let i = 0; i < P.count; i++) {
        const a = find(i),
          x = P.getX(i),
          z = P.getZ(i),
          q = b.get(a);
        if (!q) b.set(a, { x0: x, x1: x, z0: z, z1: z });
        else {
          q.x0 = Math.min(q.x0, x);
          q.x1 = Math.max(q.x1, x);
          q.z0 = Math.min(q.z0, z);
          q.z1 = Math.max(q.z1, z);
        }
      }
      boxes.push(...b.values());
    });
    boxes.sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
    for (const b of boxes) {
      const cx = (b.x0 + b.x1) / 2,
        cz = (b.z0 + b.z1) / 2,
        h = groups.find((g) => cx > g.x0 - 0.02 && cx < g.x1 + 0.02 && cz > g.z0 - 0.02 && cz < g.z1 + 0.02);
      if (h) {
        h.x0 = Math.min(h.x0, b.x0);
        h.x1 = Math.max(h.x1, b.x1);
        h.z0 = Math.min(h.z0, b.z0);
        h.z1 = Math.max(h.z1, b.z1);
      } else groups.push({ ...b });
    }
    const big = Math.max(...groups.map((g) => (g.x1 - g.x0) * (g.z1 - g.z0)));
    groups = groups.filter((g) => (g.x1 - g.x0) * (g.z1 - g.z0) > big * 0.06).slice(0, 5);
  }
  if (!groups.length) groups = [{ x0: -1e9, x1: 1e9, z0: -1e9, z1: 1e9 }];
  const mats = new Map<THREE.Material, THREE.Material>();
  const dress = (m: THREE.MeshStandardMaterial) => {
    let q = mats.get(m) as THREE.MeshStandardMaterial | undefined;
    if (q) return q;
    const leafy = LEAFY.test(m.name || id) || m.alphaTest > 0 || m.transparent;
    q = m.clone();
    q.metalness = 0;
    q.metalnessMap = null;
    q.vertexColors = false;
    if (/rock|stone|boulder|cliff/.test(id)) {
      q.roughnessMap = null;
      q.roughness = 0.93;
    }
    if (leafy) {
      q.transparent = false;
      q.alphaTest = 0.42;
      q.side = THREE.DoubleSide;
      q.depthWrite = true;
      q.normalScale?.setScalar(0.6);
    }
    inAir(q, leafy ? { leaf: /tree|palm/.test(id) ? 0.05 : 0.13, wind: /tree/.test(id) ? 0.0022 : 0.1 } : {});
    q.userData.leafy = leafy;
    mats.set(m, q);
    return q;
  };
  return groups.map((g) => {
    const box = new THREE.Box3(),
      parts = raw
        .map((r) => {
          const P = r.geo.attributes.position,
            I = r.geo.index!,
            map = new Map<number, number>(),
            idx: number[] = [],
            keep: number[] = [];
          for (let i = 0; i < I.count; i += 3) {
            const a = I.getX(i),
              b = I.getX(i + 1),
              c = I.getX(i + 2),
              x = (P.getX(a) + P.getX(b) + P.getX(c)) / 3,
              z = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
            if (x < g.x0 - 1e-3 || x > g.x1 + 1e-3 || z < g.z0 - 1e-3 || z > g.z1 + 1e-3) continue;
            for (const v of [a, b, c]) {
              let n = map.get(v);
              if (n === undefined) {
                n = keep.length;
                map.set(v, n);
                keep.push(v);
              }
              idx.push(n);
            }
          }
          const o = new THREE.BufferGeometry();
          for (const [n, a] of Object.entries(r.geo.attributes)) {
            const s = a.itemSize,
              f = new Float32Array(keep.length * s);
            keep.forEach((v, i) => {
              for (let k = 0; k < s; k++) f[i * s + k] = a.getComponent(v, k);
            });
            o.setAttribute(n, new THREE.BufferAttribute(f, s));
          }
          o.setIndex(idx);
          o.computeBoundingBox();
          if (keep.length) box.union(o.boundingBox!);
          return { geo: o, mat: dress(r.mat) as THREE.Material };
        })
        .filter((p) => p.geo.index!.count);
    const c = box.getCenter(V()),
      s = box.getSize(V());
    let cx = c.x,
      cz = c.z;
    if (/tree|palm/.test(id)) {
      cx = cz = 0;
      let n = 0;
      for (const p of parts) {
        const P = p.geo.attributes.position;
        for (let i = 0; i < P.count; i++)
          if (P.getY(i) < box.min.y + s.y * 0.05) {
            cx += P.getX(i);
            cz += P.getZ(i);
            n++;
          }
      }
      cx /= n;
      cz /= n;
    }
    for (const p of parts) {
      p.geo.translate(-cx, -box.min.y, -cz);
      if (p.mat.userData.leafy && s.y > 2) soften(p.geo, V(0, s.y * 0.62, 0));
    }
    return {
      parts,
      height: s.y,
      width: 2 * Math.max(box.max.x - cx, cx - box.min.x, box.max.z - cz, cz - box.min.z),
    };
  });
}
/** Leaves of a crown are lit like the crown as a whole, not one by one. That is what makes a tree look soft. */
function soften(g: THREE.BufferGeometry, c: THREE.Vector3) {
  const P = g.attributes.position,
    N = g.attributes.normal,
    a = V(),
    b = V();
  for (let i = 0; i < P.count; i++) {
    a.fromBufferAttribute(P as THREE.BufferAttribute, i)
      .sub(c)
      .normalize();
    a.y += 0.35;
    b.fromBufferAttribute(N as THREE.BufferAttribute, i);
    if (b.dot(a) < 0) b.negate();
    b.multiplyScalar(0.45).add(a.normalize()).normalize();
    N.setXYZ(i, b.x, b.y, b.z);
  }
}

let jhauMat: THREE.MeshStandardMaterial | null = null,
  firMat: THREE.MeshStandardMaterial | null = null,
  barkMat: THREE.MeshStandardMaterial | null = null,
  palmMat: THREE.MeshStandardMaterial | null = null;
/** Trees that are grown here, from photos of real bark and real twigs. */
async function grown(id: string): Promise<Seed[]> {
  if (id === 'blades') {
    // a patch of single blades of grass
    const mat = inAir(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          vertexColors: true,
          side: THREE.DoubleSide,
          roughness: 0.7,
        }),
        { leaf: 0.22, wind: 0.55 },
      ),
      out: Seed[] = [];
    mat.userData.leafy = true;
    for (let k = 0; k < 4; k++) {
      const r = dice(k + 71),
        P: number[] = [],
        N: number[] = [],
        C: number[] = [],
        I: number[] = [];
      for (let b = 0; b < 58; b++) {
        const a = r() * 6.2832,
          d = Math.sqrt(r()) * 0.52,
          x = Math.cos(a) * d,
          z = Math.sin(a) * d,
          h = (0.45 + 0.55 * r()) * (1 - d * 0.5),
          w = 0.008 + 0.006 * r(),
          y = r() * 6.2832,
          lean = (0.12 + 0.4 * r()) * h,
          dx = Math.cos(y),
          dz = Math.sin(y),
          t = r(),
          o = P.length / 3;
        for (let i = 0; i <= 3; i++) {
          const s = i / 3,
            q = w * (1 - s * s * 0.92),
            cx = x - dz * lean * s * s,
            cz = z + dx * lean * s * s,
            cy = h * (s - 0.12 * s * s),
            l = 0.22 + 0.78 * s,
            dry = t > 0.82 ? 1 : t * 0.5;
          for (const e of [-1, 1]) {
            P.push(cx + dx * q * e, cy, cz + dz * q * e);
            N.push(dx * e * 0.35 - dz * 0.25, 0.9, dz * e * 0.35 + dx * 0.25);
            C.push((0.17 + 0.26 * dry) * l, (0.27 + 0.13 * dry) * l, (0.05 + 0.055 * dry) * l);
          }
        }
        for (let i = 0; i < 3; i++) {
          const q = o + i * 2;
          I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
      g.setIndex(I);
      out.push({ parts: [{ geo: g, mat }], height: 1, width: 1.2 });
    }
    return out;
  }
  if (id === 'stroma') {
    await Promise.all([ready('ground/slab.webp', true), ready('ground/slab_n.webp')]);
    const mat = inAir(
        new THREE.MeshStandardMaterial({
          map: picture('ground/slab.webp', true),
          color: 0xd8b48c,
          roughness: 0.8,
        }),
      ),
      out: Seed[] = [];
    for (let k = 0; k < 4; k++) {
      const g = new THREE.SphereGeometry(1, 40, 28, 0, 6.2832, 0, 1.9),
        P = g.attributes.position,
        U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        const x = P.getX(i),
          y = P.getY(i),
          z = P.getZ(i),
          a = Math.atan2(z, x),
          n = fbm(Math.cos(a) * 1.4 + k * 9, Math.sin(a) * 1.4 + y * 0.8, 3),
          c = 1 + n * 0.45 + 0.03 * Math.sin(y * 42 + n * 9) + 0.04 * noise(x * 6 + k, z * 6 + y * 5),
          f = y < 0 ? 0.86 : Math.pow(1 - y * y, 0.33) / Math.max(1e-3, Math.sqrt(1 - y * y));
        P.setXYZ(
          i,
          x * c * Math.min(f, 2.2),
          (y + 0.32) * (0.8 + n * 0.3) + 0.03 * noise(x * 5, z * 5 + k),
          z * c * Math.min(f, 2.2),
        );
        U.setXY(i, U.getX(i) * 3, y * 0.8);
      }
      g.computeVertexNormals();
      g.computeBoundingBox();
      const b = g.boundingBox!;
      out.push({ parts: [{ geo: g, mat }], height: b.max.y, width: 2 * Math.max(b.max.x, b.max.z) });
    }
    return out;
  }
  await Promise.all([
    ready('plants/branch.webp', true),
    ready('plants/bark.webp', true),
    ready('plants/palm.webp', true),
  ]);
  firMat ??= inAir(
    new THREE.MeshStandardMaterial({
      map: picture('plants/branch.webp', true),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 1,
      color: 0x93a07a,
    }),
    { leaf: 0.018, wind: 0.0016 },
  );
  firMat.userData.leafy = true;
  jhauMat ??= inAir(
    new THREE.MeshStandardMaterial({
      map: picture('plants/branch.webp', true),
      alphaTest: 0.46,
      side: THREE.DoubleSide,
      roughness: 1,
      color: new THREE.Color(3.3, 2.75, 1.7),
    }),
    { leaf: 0.05, wind: 0.0026 },
  );
  jhauMat.userData.leafy = true;
  barkMat ??= inAir(
    new THREE.MeshStandardMaterial({
      map: picture('plants/bark.webp', true),
      normalMap: picture('plants/bark_n.webp'),
      roughness: 0.95,
    }),
    { wind: 0.0016 },
  );
  palmMat ??= inAir(
    new THREE.MeshStandardMaterial({
      map: picture('plants/palm.webp', true),
      normalMap: picture('plants/palm_n.webp'),
      roughness: 0.95,
      color: 0xb8ab98,
    }),
    { wind: 0.0016 },
  );
  const out: Seed[] = [],
    dry = id === 'firdead';
  for (let k = 0; k < 3; k++) {
    const r = dice(k * 77 + id.length * 13 + 5),
      P: number[] = [],
      U: number[] = [],
      I: number[] = [],
      h =
        id === 'jhau'
          ? 14 + r() * 4
          : id === 'arau'
            ? 24 + r() * 7
            : id === 'scale'
              ? 22 + r() * 7
              : 15 + r() * 6,
      wide = id === 'arau' ? 5.4 : id === 'scale' ? 3.6 : 3.1 + r() * 0.5,
      R = h * (id === 'arau' ? 0.021 : id === 'scale' ? 0.024 : id === 'jhau' ? 0.0085 : 0.016);
    // the trunk
    const T: number[] = [],
      TU: number[] = [],
      TI: number[] = [],
      rows = 14,
      cols = 12,
      bend = V((r() - 0.5) * 0.05 * h, 0, (r() - 0.5) * 0.05 * h),
      at = (t: number) => V(bend.x * t * t, t * h, bend.z * t * t);
    for (let j = 0; j <= rows; j++) {
      const t = j / rows,
        c = at(t),
        q = R * (1 - t * 0.86) * (1 + 0.9 * Math.exp(-t * h * 0.9));
      for (let i = 0; i <= cols; i++) {
        const a = (i / cols) * 6.2832,
          w = q * (1 + (t < 0.08 ? 0.16 * Math.sin(a * 5 + k) * (1 - t / 0.08) : 0));
        T.push(c.x + Math.cos(a) * w, c.y - (j ? 0 : 0.5), c.z + Math.sin(a) * w);
        TU.push((i / cols) * 2, t * h * 0.35);
      }
    }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i,
          b = a + cols + 1;
        TI.push(a, b, a + 1, b, b + 1, a + 1);
      }
    // branches: a card that bends down under its own weight
    const card = (
      o: THREE.Vector3,
      dir: number,
      len: number,
      w: number,
      rise: number,
      droop: number,
      roll: number,
    ) => {
      const b0 = P.length / 3,
        n = 4,
        f = V(Math.cos(dir), 0, Math.sin(dir)),
        s = V(-f.z, 0, f.x),
        up = V(0, 1, 0);
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          c = o
            .clone()
            .addScaledVector(f, len * t * Math.cos(rise))
            .addScaledVector(up, len * (t * Math.sin(rise) - droop * t * t)),
          e = s.clone().multiplyScalar(Math.cos(roll)).addScaledVector(up, Math.sin(roll));
        for (const q of [-1, 0, 1]) {
          const p = c.clone().addScaledVector(e, q * w * 0.5);
          p.y -= Math.abs(q) * w * 0.11;
          P.push(p.x, p.y, p.z);
          U.push(0.5 + q * 0.42, 0.03 + t * 0.95);
        }
      }
      for (let i = 0; i < n; i++)
        for (let q = 0; q < 2; q++) {
          const a = b0 + i * 3 + q;
          I.push(a, a + 3, a + 1, a + 3, a + 4, a + 1);
        }
    };
    if (id === 'jhau') {
      for (let i = 0; i < 210; i++) {
        const s = i / 210,
          t = 0.16 + 0.83 * s,
          a = i * 2.399 + r() * 0.6,
          wd = 2.9 * Math.sin(Math.PI * Math.min(1, 0.3 + t * 0.7)) ** 0.7 * (0.45 + r() * 0.65) + 0.35,
          o = at(t),
          up = 0.55 + r() * 0.35;
        card(o, a, wd, wd * 0.36 + 0.3, up + 0.12, 0.34 + 0.2 * r(), (r() - 0.5) * 1.4);
        if (i % 2) {
          const f = 0.55 + r() * 0.4,
            e = V(o.x + Math.cos(a) * wd * f * 0.75, o.y + wd * f * 0.42, o.z + Math.sin(a) * wd * f * 0.8);
          card(e, a + (r() - 0.5) * 1.8, 1.0 + r() * 0.9, 0.42, -0.7 - r() * 0.6, 0.35, (r() - 0.5) * 2);
        }
      }
    } else if (!dry) {
      const N = id === 'fir' ? 84 : id === 'arau' ? 92 : 46;
      for (let i = 0; i < N; i++) {
        const s = i / N;
        if (id === 'fir') {
          const t = 0.1 + 0.88 * Math.pow(s, 0.82),
            len = wide * (1 - t) ** 0.72 * (0.75 + r() * 0.4) + 0.5;
          card(
            at(t),
            i * 2.399 + r() * 0.5,
            len,
            len * 0.8 + 0.3,
            0.34 - 0.5 * (1 - t),
            0.14 + 0.1 * r(),
            (r() - 0.5) * 0.7,
          );
        } else if (id === 'arau') {
          const t = 0.58 + 0.42 * s,
            len = wide * Math.sqrt(Math.max(0.05, 1 - ((t - 0.7) / 0.32) ** 2)) * (0.75 + r() * 0.4);
          card(
            at(t),
            i * 2.399 + r() * 0.4,
            len,
            len * 0.62 + 0.4,
            0.25 + 0.5 * (t - 0.6),
            0.02 + 0.1 * (1 - t),
            (r() - 0.5) * 1.1,
          );
        } else {
          const t = 0.86 + 0.14 * s;
          card(
            at(t),
            i * 2.399 + r(),
            wide * (0.7 + r() * 0.5),
            1.5,
            0.9 - 1.0 * (1 - s),
            0.5 + 0.3 * r(),
            (r() - 0.5) * 1.6,
          );
        }
      }
    } else
      for (let i = 0; i < 22; i++) {
        const t = 0.35 + 0.6 * (i / 22),
          a = i * 2.4,
          o = at(t),
          l = 2.2 * (1 - t) + 0.5,
          b = T.length / 3,
          q = R * 0.22 * (1.2 - t);
        for (let e = 0; e < 2; e++)
          for (let c = 0; c < 4; c++) {
            const an = c * 1.571;
            T.push(
              o.x + Math.cos(a) * l * e - Math.sin(a) * Math.cos(an) * q * (1 - e * 0.8),
              o.y + l * e * (0.2 - 0.5 * r()) + Math.sin(an) * q * (1 - e * 0.8),
              o.z + Math.sin(a) * l * e + Math.cos(a) * Math.cos(an) * q * (1 - e * 0.8),
            );
            TU.push(c / 4, e);
          }
        for (let c = 0; c < 4; c++) {
          const d = (c + 1) % 4;
          TI.push(b + c, b + d, b + c + 4, b + d, b + d + 4, b + c + 4);
        }
      }
    const geo = (p: number[], u: number[], i: number[]) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
        g.setIndex(i);
        g.computeVertexNormals();
        return g;
      },
      parts: Seed['parts'] = [
        { geo: geo(T, TU, TI), mat: id === 'scale' || id === 'jhau' ? palmMat : barkMat },
      ];
    if (P.length) {
      const g = geo(P, U, I);
      soften(g, V(0, h * (id === 'fir' ? 0.35 : id === 'jhau' ? 0.5 : 0.8), 0));
      parts.push({ geo: g, mat: id === 'jhau' ? jhauMat! : firMat });
    }
    {
      const b = new THREE.Box3();
      for (const q of parts) {
        q.geo.computeBoundingBox();
        b.union(q.geo.boundingBox!);
      }
      out.push({ parts, height: b.max.y, width: 2 * Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) });
    }
  }
  return out;
}
/** Sets a seed down at many places. */
export function sow(
  s: Seed,
  at: THREE.Matrix4[],
  o: { cast?: boolean; receive?: boolean; tint?: (i: number) => THREE.Color | null } = {},
) {
  const g = new THREE.Group(),
    n = at.length,
    all = new Float32Array(n * 16),
    cols = o.tint ? new Float32Array(n * 3).fill(1) : null;
  at.forEach((q, i) => {
    all.set(q.elements, i * 16);
    const c = o.tint?.(i);
    if (c) cols!.set([c.r, c.g, c.b], i * 3);
  });
  const kinds2 = s.parts.map((p) => (p.geo.userData.thin as Thin[] | undefined) ?? []),
    steps = Math.max(0, ...kinds2.map((l) => l.length)),
    errs = Array.from({ length: steps }, (_, i) =>
      Math.max(...kinds2.map((l) => l[Math.min(i, l.length - 1)]?.err ?? 0)),
    );
  for (let lod = 0; lod <= steps; lod++)
    for (const [pi, p] of s.parts.entries()) {
      const t = kinds2[pi],
        m = new THREE.InstancedMesh(lod && t.length ? t[Math.min(lod, t.length) - 1].geo : p.geo, p.mat, n);
      m.userData.lod = lod;
      if (lod) m.count = 0;
      (m.instanceMatrix.array as Float32Array).set(all);
      if (cols) m.instanceColor = new THREE.InstancedBufferAttribute(cols.slice(), 3);
      m.castShadow = !!o.cast;
      m.receiveShadow = o.receive ?? true;
      m.frustumCulled = false;
      g.add(m);
    }
  g.userData.sown = {
    n,
    all,
    cols,
    r: Math.max(s.width, s.height * 0.5) + 0.5,
    near: o.cast ? Math.min(60, 8 + s.height * 2.5) : 3,
    order: new Uint32Array(n),
    dist: new Float32Array(n),
    was: -1,
    errs,
    part: new Uint8Array(n),
  } satisfies Sown;
  return g;
}
export interface Sown {
  n: number;
  all: Float32Array;
  cols: Float32Array | null;
  r: number;
  near: number;
  order: Uint32Array;
  dist: Float32Array;
  was: number;
  errs: number[];
  part: Uint8Array;
}
/** How many dots high the picture is. A stone is drawn simpler only where the difference is smaller than one dot. */
export const dots = { h: 1080 };
/** Hands the graphics chip only the plants and stones that can be seen (or whose shadow can), the nearest first. */
export function inView(g: THREE.Object3D, cam: THREE.PerspectiveCamera) {
  const s = g.userData.sown as Sown | undefined;
  if (!s || !g.visible) return;
  const e = cam.matrixWorld.elements,
    x = e[12],
    z = e[14];
  let fx = -e[8],
    fz = -e[10];
  const l = Math.hypot(fx, fz),
    tan = Math.tan((cam.fov * Math.PI) / 360),
    half = Math.atan(tan * Math.hypot(cam.aspect, 1)) + 0.06,
    sharp = (dots.h / (2 * tan)) * 1.25,
    L = s.errs.length;
  let k = 0;
  const steep = l < 0.75,
    cs = Math.cos(half),
    sn = Math.sin(half);
  fx /= l || 1;
  fz /= l || 1;
  for (let i = 0; i < s.n; i++) {
    const o = i * 16,
      dx = s.all[o + 12] - x,
      dz = s.all[o + 14] - z,
      d2 = dx * dx + dz * dz,
      sc = Math.hypot(s.all[o], s.all[o + 1], s.all[o + 2]),
      r = s.r * sc;
    if (!steep && d2 > (s.near + r) ** 2) {
      const a = dx * fx + dz * fz,
        b = Math.abs(dx * fz - dz * fx);
      if (b * cs - a * sn > r) continue;
    }
    s.dist[i] = d2;
    if (L) {
      const d = Math.max(0, Math.sqrt(d2) - r);
      let q = 0;
      while (q < L && d > s.errs[q] * sc * sharp) q++;
      s.part[i] = q;
    }
    s.order[k++] = i;
  }
  const list = s.order.subarray(0, k).sort((a, b) => s.dist[a] - s.dist[b]);
  let sum = k;
  for (let i = 0; i < k; i++) sum = (sum * 31 + list[i] * 4 + s.part[list[i]]) | 0;
  if (sum === s.was) return;
  s.was = sum;
  for (const c of g.children as THREE.InstancedMesh[]) {
    const M = c.instanceMatrix.array as Float32Array,
      C = c.instanceColor?.array as Float32Array | undefined,
      lod = c.userData.lod as number;
    let n = 0;
    for (let i = 0; i < k; i++) {
      if (s.part[list[i]] !== lod) continue;
      const q = list[i] * 16;
      for (let j = 0; j < 16; j++) M[n * 16 + j] = s.all[q + j];
      if (C && s.cols) for (let j = 0; j < 3; j++) C[n * 3 + j] = s.cols[list[i] * 3 + j];
      n++;
    }
    c.count = n;
    c.visible = n > 0;
    if (!n) continue;
    c.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.clearUpdateRanges();
    c.instanceMatrix.addUpdateRange(0, n * 16);
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
  }
}

const CELL = 384;
/** Distant trees are flat pictures of the near ones, taken from eight sides in the light of this place, so that thousands fit in. */
export class Pictures {
  private rt: THREE.WebGLRenderTarget;
  mat: THREE.MeshBasicMaterial;
  geo: THREE.InstancedBufferGeometry;
  constructor(
    r: THREE.WebGLRenderer,
    scene: THREE.Scene,
    list: Seed[],
    at: { p: THREE.Vector3; s: number; k: number }[],
  ) {
    const n = list.length,
      W = CELL * 8,
      HH = CELL * n;
    this.rt = new THREE.WebGLRenderTarget(W, HH, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      anisotropy: 4,
    });
    const cam = new THREE.OrthographicCamera(),
      keep = air.uHz.value.w,
      old = scene.children.map((c) => c.visible),
      bg = scene.background,
      wind = air.uWind.value;
    scene.background = null;
    scene.children.forEach((c) => (c.visible = (c as THREE.Light).isLight === true));
    air.uHz.value.w = 0;
    air.uWind.value = 0;
    const lights = scene.children.filter(
        (c) => (c as THREE.DirectionalLight).isDirectionalLight,
      ) as THREE.DirectionalLight[],
      sh = lights.map((l) => l.castShadow);
    lights.forEach((l) => (l.castShadow = false));
    const cc = r.getClearColor(new THREE.Color()),
      ca = r.getClearAlpha();
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.rt);
    r.clear();
    list.forEach((s, j) => {
      const g = new THREE.Group();
      for (const p of s.parts) g.add(new THREE.Mesh(p.geo, p.mat));
      scene.add(g);
      const w = Math.max(s.width * 0.52, s.height * 0.25);
      cam.left = -w;
      cam.right = w;
      cam.bottom = -s.height * 0.02;
      cam.top = s.height * 1.02;
      cam.near = 0.1;
      cam.far = 400;
      cam.updateProjectionMatrix();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.2832;
        cam.position.set(-Math.sin(a) * 200, 0, Math.cos(a) * 200);
        cam.rotation.set(0, -a, 0);
        cam.updateMatrixWorld();
        this.rt.viewport.set(i * CELL, j * CELL, CELL, CELL);
        this.rt.scissor.copy(this.rt.viewport);
        this.rt.scissorTest = true;
        r.setRenderTarget(this.rt);
        r.autoClear = false;
        r.render(scene, cam);
      }
      scene.remove(g);
    });
    this.rt.scissorTest = false;
    this.rt.viewport.set(0, 0, W, HH);
    this.rt.scissor.set(0, 0, W, HH);
    r.setRenderTarget(this.rt);
    r.setRenderTarget(null);
    r.autoClear = true;
    r.setClearColor(cc, ca);
    scene.children.forEach((c, i) => (c.visible = old[i] ?? true));
    scene.background = bg;
    air.uHz.value.w = keep;
    air.uWind.value = wind;
    lights.forEach((l, i) => (l.castShadow = sh[i]));
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const A = new Float32Array(at.length * 4),
      B = new Float32Array(at.length * 4);
    at.forEach((q, i) => {
      const s = list[q.k];
      A.set([q.p.x, q.p.y, q.p.z, q.k], i * 4);
      B.set(
        [
          Math.max(s.width * 0.52, s.height * 0.25) * q.s,
          s.height * 1.04 * q.s,
          s.height * 0.02 * q.s,
          H(i, 7),
        ],
        i * 4,
      );
    });
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(A, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(B, 4));
    g.instanceCount = at.length;
    this.mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    this.mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, air, { tI: { value: this.rt.texture }, uN: { value: n } });
      s.vertexShader = `attribute vec4 aA,aB; varying vec2 vU; varying vec3 vWP; varying float vS; uniform float uN; void main(){ vec3 d=aA.xyz-cameraPosition; float a=atan(d.x,-d.z); vec2 sd=vec2(cos(a),sin(a)); vWP=aA.xyz+vec3(sd.x*position.x*aB.x,position.y*aB.y-aB.z,sd.y*position.x*aB.x); float c=mod(floor(a/6.28318*8.+.5),8.); vU=vec2((c+mix(.004,.996,uv.x))/8.,(aA.w+mix(.004,.996,uv.y))/uN); vS=.82+.36*aB.w; gl_Position=projectionMatrix*viewMatrix*vec4(vWP,1.); }`;
      s.fragmentShader = `varying vec2 vU; varying vec3 vWP; varying float vS; uniform sampler2D tI; ${HAZE} void main(){ vec4 c=texture(tI,vU); if(c.a<.38) discard; gl_FragColor=vec4(haze(c.rgb/max(c.a,.38)*vS,vWP),1.); }`;
    };
  }
  mesh() {
    const m = new THREE.Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    return m;
  }
  dispose() {
    this.rt.dispose();
    this.mat.dispose();
    this.geo.dispose();
  }
}
