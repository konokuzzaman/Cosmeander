import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

/** Loads the modelled rocket, cabin and station rooms. Their wear, dirt and light were worked out ahead of time and stored as pictures. */
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),
  pictures = new THREE.TextureLoader(),
  kept = new Map<string, Promise<THREE.Texture>>();
export const model = (file: string) => gltf.loadAsync(`./models/${file}.glb`).then((g) => g.scene);
export const picture = (file: string, srgb = false, channel = 0) => {
  let p = kept.get(file);
  if (!p)
    kept.set(
      file,
      (p = pictures.loadAsync(`./models/${file}.webp`).then((t) => {
        t.flipY = false;
        t.anisotropy = 8;
        t.channel = channel;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })),
    );
  return p;
};

export interface Skin {
  paint: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
}
/** One set of pictures, used by a painted and a bare-metal material. `light` is the brightness of the stored cabin light. */
export async function skin(name: string, light = 0): Promise<Skin> {
  const [map, orm, normalMap, lightMap] = await Promise.all([
    picture(`${name}_col`, true),
    picture(`${name}_orm`),
    picture(`${name}_nrm`),
    light ? picture(`${name}_lit`, true) : null,
  ]);
  const make = (metalness: number) =>
    new THREE.MeshStandardMaterial({
      map,
      normalMap,
      roughnessMap: orm,
      aoMap: orm,
      roughness: 1,
      metalness,
      aoMapIntensity: light ? 0.55 : 1,
      ...(lightMap ? { lightMap, lightMapIntensity: light * Math.PI } : {}),
    });
  return { paint: make(0), metal: make(1) };
}
/** Gives each part of a model its finished material, by the name it was saved with. */
export function dress(
  root: THREE.Object3D,
  pick: (name: string, old: THREE.MeshStandardMaterial) => THREE.Material | null,
  shadow = true,
) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const old = o.material as THREE.MeshStandardMaterial,
      m = pick(old.name.replace(/^X_/, ''), old);
    if (m) o.material = m;
    o.castShadow = o.receiveShadow = shadow;
  });
}

/** Which rocket is in use: the first, simple one, or the realistic one. */
export const rig = {
  real: true,
  /** Which cabin you sit in: the newest, the older one, or the simple one. */ cabin: 'new' as
    'new' | 'old' | 'simple',
};
/** The light version for any browser: smaller models and maps. */
export const lite = { on: false };
