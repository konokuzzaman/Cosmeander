import * as THREE from 'three';
import type { Stage } from './pipeline';

/** Pictures that a place needs, found in its materials. Pictures drawn by the graphics chip itself are left out, because they cannot be sent again. */
function pictures(s: Stage) {
  const out = new Set<THREE.Texture>(),
    take = (v: unknown) => {
      const t = v as THREE.Texture | null;
      if (
        t?.isTexture &&
        !t.isRenderTargetTexture &&
        !(t as THREE.VideoTexture).isVideoTexture &&
        t.image &&
        t.version > 0
      )
        out.add(t);
    };
  const look = (m: THREE.Material) => {
    for (const v of Object.values(m)) take(v);
    const u = (m as THREE.ShaderMaterial).uniforms;
    if (u) for (const v of Object.values(u)) take(v?.value);
  };
  const u = (s as { u?: Record<string, THREE.IUniform> }).u;
  if (u) for (const v of Object.values(u)) take(v?.value);
  for (const q of [s.scene, s.near?.scene, s.overlay?.scene])
    q?.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (Array.isArray(m)) m.forEach(look);
      else if (m) look(m);
    });
  return out;
}
/** About how much memory a picture takes on the graphics card, in MB. */
const size = (t: THREE.Texture) => {
  const i = t.image as { width?: number; height?: number; depth?: number; data?: ArrayBufferView };
  if (i?.data) return (i.data.byteLength * (t.generateMipmaps ? 1.33 : 1)) / 1e6;
  return ((i?.width ?? 0) * (i?.height ?? 0) * 4 * (t.generateMipmaps ? 1.33 : 1)) / 1e6;
};

/** Keeps the graphics card from filling up. When the pictures of all places visited are more than it should hold, those of the place left longest ago are put away. They stay in normal memory and come back by themselves. */
export class Keeper {
  private past = new Map<Stage, { t: number; pics: Set<THREE.Texture> }>();
  budget = 1100;
  freed = 0;
  /** Call when a place has been left. `live` are the places on the screen now, `always` one that is needed all the time. */
  left(s: Stage, live: Stage[], always: Stage[], now: number) {
    this.past.delete(s);
    this.past.set(s, { t: now, pics: pictures(s) });
    const hold = new Set<THREE.Texture>();
    for (const q of [...live, ...always]) for (const t of pictures(q)) hold.add(t);
    const all = new Set(hold);
    for (const p of this.past.values()) for (const t of p.pics) all.add(t);
    let sum = 0;
    for (const t of all) sum += size(t);
    if (sum < this.budget) return false;
    const was = this.freed;
    for (const [q, p] of this.past) {
      if (sum < this.budget * 0.8) break;
      if (live.includes(q) || always.includes(q)) continue;
      for (const t of p.pics)
        if (!hold.has(t)) {
          sum -= size(t);
          this.freed++;
          t.dispose();
        }
      this.past.delete(q);
    }
    return this.freed > was;
  }
}
