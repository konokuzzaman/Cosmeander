import * as THREE from 'three';
import { WILD, inAir, ready } from './wildkit';

/** Big animals from detailed sculptures. Bones, steps and breath are worked out here, so every foot stands still while it carries weight. */
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  Q = () => new THREE.Quaternion(),
  { clamp, lerp } = THREE.MathUtils;
interface Head {
  nv: number;
  ni: number;
  lo: number[];
  hi: number[];
  bones: [string, number, number[], number[]][];
}
interface Leg {
  b: number[];
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  ank: THREE.Vector3;
  ball: THREE.Vector3;
  toe: THREE.Vector3;
  phase: number;
  home: number;
  bend: number;
  l1: number;
  l2: number;
}
interface Kind {
  size: number;
  step: number;
  duty: number;
  lift: number;
  T: number;
  legs: [string, number, number][];
  mid: number;
  bob: number;
  rough: number;
  tint?: number;
}
/** size: metres for one unit of the sculpture. step: length of a step in units. T: seconds for one full walk cycle. */
const KINDS: Record<string, Kind> = {
  brachio: {
    size: 2.75,
    step: 0.95,
    duty: 0.7,
    lift: 0.26,
    T: 3.6,
    legs: [
      ['hL', 0, 1],
      ['fL', 0.22, -1],
      ['hR', 0.5, 1],
      ['fR', 0.72, -1],
    ],
    mid: 0.55,
    bob: 0.018,
    rough: 0.82,
    tint: 0xf4d2a4,
  },
  trex: {
    size: 1.8,
    step: 1.55,
    duty: 0.6,
    lift: 0.3,
    T: 1.9,
    legs: [
      ['hL', 0, 1],
      ['hR', 0.5, 1],
    ],
    mid: 0.35,
    bob: 0.045,
    rough: 0.7,
  },
  trike: {
    size: 1.5,
    step: 0.85,
    duty: 0.68,
    lift: 0.16,
    T: 2.1,
    legs: [
      ['hL', 0, 1],
      ['fL', 0.25, -1],
      ['hR', 0.5, 1],
      ['fR', 0.75, -1],
    ],
    mid: 0.3,
    bob: 0.02,
    rough: 0.8,
  },
  mammoth: {
    size: 1.02,
    step: 0.85,
    duty: 0.68,
    lift: 0.17,
    T: 1.9,
    legs: [
      ['hL', 0, 1],
      ['fL', 0.24, -1],
      ['hR', 0.5, 1],
      ['fR', 0.74, -1],
    ],
    mid: 0,
    bob: 0.02,
    rough: 0.9,
  },
  ptera: { size: 0.95, step: 1, duty: 0.6, lift: 0, T: 1.7, legs: [], mid: 0, bob: 0, rough: 0.75 },
};
let wool: THREE.MeshStandardMaterial | null = null;
const files = new Map<
  string,
  Promise<{ geo: THREE.BufferGeometry; head: Head; mat: THREE.MeshStandardMaterial }>
>();
function load(id: string) {
  let p = files.get(id);
  if (!p) {
    p = (async () => {
      const buf = await (await fetch(`${WILD}beasts/${id}.bin`)).arrayBuffer(),
        n = new DataView(buf).getUint32(0, true),
        head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Head,
        { nv, ni, lo, hi } = head,
        g = new THREE.BufferGeometry();
      let o = 4 + n;
      const cut = (len: number) => {
        const b = buf.slice(o, o + len);
        o += len;
        return b;
      };
      const q = new Uint16Array(cut(nv * 6)),
        P = new Float32Array(nv * 3);
      for (let i = 0; i < P.length; i++) P[i] = lo[i % 3] + (q[i] / 65535) * (hi[i % 3] - lo[i % 3]);
      g.setAttribute('position', new THREE.BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(cut(nv * 4)), 2, true));
      g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(cut(nv * 3)), 3, true));
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(cut(nv * 4)), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(cut(nv * 4)), 4, true));
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(cut(ni * 4)), 1));
      if (id === 'mammoth') return { geo: g, head, mat: woolly(0) };
      const [map, nor] = await Promise.all([ready(`beasts/${id}.webp`, true), ready(`beasts/${id}_n.webp`)]);
      for (const t of [map, nor]) {
        t.flipY = false;
        t.anisotropy = 8;
        t.needsUpdate = true;
      }
      const mat = inAir(
        new THREE.MeshStandardMaterial({
          map,
          normalMap: nor,
          roughness: KINDS[id].rough,
          color: KINDS[id].tint ?? 0xffffff,
          side: id === 'ptera' ? THREE.DoubleSide : THREE.FrontSide,
        }),
        { key: 'beast' },
      );
      return { geo: g, head, mat };
    })();
    files.set(id, p);
    p.catch(() => files.delete(id));
  }
  return p;
}
const SHELLS = 20;
/** Fur in layers: every layer shows a slice through the same hairs, thinner towards the tip. `layered` 0 is the skin below. */
function woolly(layered: number) {
  const m = inAir(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }), {
    key: `wool${layered}`,
    vert: (s) =>
      s
        .replace(
          '#include <common>',
          `#include <common>
      varying vec3 vRest; varying float vSh,vLen; float vn3(vec3 p){ return sin(p.x*5.1+p.y*3.3)*sin(p.y*4.7+p.z*6.1+1.)*sin(p.z*5.3+p.x*2.9+2.); }
      float furLen(vec3 p){ float trunk=smoothstep(2.05,2.25,p.x)*smoothstep(2.3,1.9,p.y), leg=smoothstep(1.15,.75,p.y)*(1.-trunk), belly=smoothstep(1.75,1.25,p.y)*(1.-leg)*step(p.x,1.6), foot=smoothstep(.32,.16,p.y), dome=smoothstep(2.85,3.15,p.y), face=smoothstep(1.86,2.06,p.x)*(1.-dome); float L=.17+.22*belly+.09*leg+.06*dome+.08*smoothstep(.4,.8,p.x)*smoothstep(1.4,1.,p.x)*smoothstep(2.2,2.6,p.y); L=mix(L,.05,trunk); L=mix(L,.06,face*.8); return L*(1.-.9*foot)*(.8+.35*vn3(p)); }`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
      vRest=position; vLen=furLen(position); vSh=${layered ? `(float(gl_InstanceID)+1.)/${SHELLS}.` : '0.'}; { vec3 nn=normalize(normal); vec3 dn=vec3(-.35,-1.,0.); dn-=nn*dot(dn,nn); transformed+=(nn*vSh*.62+dn*vSh*vSh*.75)*vLen; }`,
        ),
    frag: (s) =>
      s
        .replace(
          '#include <common>',
          `#include <common>
      varying vec3 vRest; varying float vSh,vLen; vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }`,
        )
        .replace(
          '#include <map_fragment>',
          `
      { vec3 q=vRest; vec3 c1=floor(q*9.), r1=h33(c1); float hue=mix(h33(floor(q*21.)).x,r1.x,.5); vec3 root=vec3(.035,.018,.010), tip=mix(vec3(.17,.075,.030),vec3(.30,.155,.068),hue); ${layered ? `float lod=length(fwidth(q))*62.; vec3 g=q*62., i=floor(g), f=fract(g)-.5, h=h33(i); float tall=.35+.65*h.z, d=length(f-(h-.5)*.5); vec3 g2=q*17.; tall*=.72+.28*h33(floor(g2)).x; if(vLen<.012) discard; if(lod<1.2&&(vSh>tall||d>.62*(1.-vSh/tall)+.12)) discard; if(lod>=1.2&&h.x*.92<vSh) discard;` : ''} diffuseColor.rgb=mix(root,tip,pow(vSh,.8)*1.1+.10)*mix(1.,.7,smoothstep(1.2,.3,vRest.y)); if(vLen<.03) diffuseColor.rgb=vec3(.055,.040,.032); }`,
        ),
  });
  if (layered) m.alphaToCoverage = false;
  return m;
}
/** Two long tusks, curling out and back in. */
function tusks() {
  const g = new THREE.Group(),
    m = inAir(new THREE.MeshStandardMaterial({ color: 0xd9c49a, roughness: 0.35 })),
    eye = inAir(new THREE.MeshStandardMaterial({ color: 0x0c0705, roughness: 0.12 }));
  for (const s of [1, -1]) {
    const c = new THREE.CatmullRomCurve3(
        [
          [1.98, 2.08, 0.17],
          [2.18, 1.72, 0.3],
          [2.5, 1.32, 0.52],
          [2.98, 1.15, 0.62],
          [3.38, 1.38, 0.5],
          [3.5, 1.78, 0.28],
          [3.38, 2.06, 0.12],
        ].map(([x, y, z]) => new THREE.Vector3(x, y, z * s)),
      ),
      t = new THREE.TubeGeometry(c, 40, 0.092, 12),
      P = t.attributes.position,
      q = new THREE.Vector3();
    for (let i = 0; i <= 40; i++) {
      const o = c.getPointAt(i / 40),
        k = Math.pow(1 - i / 41, 0.55);
      for (let j = 0; j <= 12; j++) {
        const n = i * 13 + j;
        q.fromBufferAttribute(P as THREE.BufferAttribute, n)
          .sub(o)
          .multiplyScalar(k)
          .add(o);
        P.setXYZ(n, q.x, q.y, q.z);
      }
    }
    t.computeVertexNormals();
    const w = new THREE.Mesh(t, m);
    w.castShadow = w.receiveShadow = true;
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), eye);
    e.position.set(1.985, 2.52, 0.325 * s);
    g.add(w, e);
  }
  return g;
}
const X = V(1, 0, 0),
  Y = V(0, 1, 0),
  Z = V(0, 0, 1),
  a = V(),
  b = V(),
  c = V(),
  d = V(),
  q0 = Q(),
  q1 = Q(),
  q2 = Q();

export class Beast {
  group = new THREE.Group();
  private bones: THREE.Bone[] = [];
  private ix = new Map<string, number>();
  private par: number[] = [];
  private at: THREE.Vector3[] = [];
  private world: THREE.Quaternion[] = [];
  private pos: THREE.Vector3[] = [];
  private legs: Leg[] = [];
  private k: Kind;
  private hinge = V();
  private seed: number;
  mesh!: THREE.SkinnedMesh;
  phase = 0;
  look = 0;
  lookY = 0;
  roar = 0;
  private lookNow = 0;
  private lookYNow = 0;
  private still = 0;
  graze = 0;
  private grazeNow = 0;
  steps: ((p: THREE.Vector3) => void) | null = null;
  private down: boolean[] = [];
  constructor(
    public id: string,
    public scale = 1,
    seed = 0,
  ) {
    this.k = KINDS[id];
    this.seed = seed;
    this.group.scale.setScalar(this.k.size * scale);
  }
  async ready() {
    const { geo, head, mat } = await load(this.id);
    head.bones.forEach(([n, p, h], i) => {
      const bn = new THREE.Bone();
      bn.name = n;
      this.bones.push(bn);
      this.ix.set(n, i);
      this.par.push(p);
      this.at.push(V(...(h as [number, number, number])));
      this.world.push(Q());
      this.pos.push(V());
    });
    this.bones.forEach((bn, i) => {
      const p = this.par[i];
      bn.position.copy(this.at[i]);
      if (p >= 0) {
        bn.position.sub(this.at[p]);
        this.bones[p].add(bn);
      }
    });
    this.mesh = new THREE.SkinnedMesh(geo, mat);
    this.mesh.add(this.bones[0]);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(this.bones));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.hinge.set(this.k.mid, 0, 0);
    if (this.id === 'mammoth') {
      const f = new THREE.InstancedBufferGeometry();
      for (const [n, a] of Object.entries(geo.attributes)) f.setAttribute(n, a);
      f.setIndex(geo.index);
      f.instanceCount = SHELLS;
      wool ??= woolly(1);
      const s = new THREE.SkinnedMesh(f, wool);
      s.bind(this.mesh.skeleton, new THREE.Matrix4());
      s.frustumCulled = false;
      s.receiveShadow = true;
      this.group.add(s);
      const t = tusks(),
        hi = this.ix.get('head')!;
      t.position.copy(this.at[hi]).negate();
      this.bones[hi].add(t);
    }
    const seg = (n: string) => head.bones[this.ix.get(n)!];
    for (const [n, ph, bend] of this.k.legs) {
      const s = [0, 1, 2, 3].map((i) => seg(n + i)),
        v = (t: number[]) => V(t[0], t[1], t[2]),
        L: Leg = {
          b: [0, 1, 2, 3].map((i) => this.ix.get(n + i)!),
          hip: v(s[0][2]),
          knee: v(s[1][2]),
          ank: v(s[2][2]),
          ball: v(s[3][2]),
          toe: v(s[3][3]),
          phase: ph,
          home: 0,
          bend,
          l1: 0,
          l2: 0,
        };
      L.l1 = L.hip.distanceTo(L.knee);
      L.l2 = L.knee.distanceTo(L.ank);
      L.home =
        this.id === 'mammoth' ? L.ball.x : L.hip.x + (this.id === 'trex' ? 0.12 : bend > 0 ? -0.1 : 0.04);
      this.legs.push(L);
      this.down.push(true);
    }
    this.pose(0, 0);
    return this;
  }
  /** Metres that one full walk cycle covers. */
  get reach() {
    return (this.k.step / this.k.duty) * this.k.size * this.scale;
  }
  get pace() {
    return this.reach / (this.k.T * Math.sqrt(this.scale));
  }
  /** Moves the joints. `go` is 0 standing, 1 walking. `floor` gives the height of the ground below a point, in units above the feet. */
  private turn(i: number, w: THREE.Quaternion) {
    const p = this.par[i],
      B = this.bones[i];
    this.world[i].copy(w);
    if (p < 0) B.quaternion.copy(w);
    else B.quaternion.copy(this.world[p]).invert().multiply(w);
  }
  private place(i: number) {
    const p = this.par[i];
    if (p < 0) return;
    this.pos[i].copy(this.at[i]).sub(this.at[p]).applyQuaternion(this.world[p]).add(this.pos[p]);
  }
  pose(time: number, go: number, floor?: (x: number, z: number) => number) {
    const k = this.k,
      ph = this.phase,
      w = 6.28318,
      s = this.seed * 7.3;
    this.still += (1 - go - this.still) * 0.05;
    const e = 0.06;
    this.lookNow += (this.look - this.lookNow) * e;
    this.lookYNow += (this.lookY - this.lookYNow) * e;
    this.grazeNow += (this.graze - this.grazeNow) * 0.03;
    if (this.id === 'ptera') {
      this.fly(time);
      return;
    }
    const quad = this.legs.length === 4,
      breath = Math.sin(time * (quad ? 1.1 : 1.5) + s);
    // the body rides on the legs: down when a foot lands, towards the side that carries it
    const bob = -Math.cos(ph * w * 2 + 0.6) * k.bob * go,
      sway = Math.sin(ph * w) * (quad ? 0.022 : 0.05) * go,
      roll = Math.sin(ph * w + 0.4) * (quad ? 0.018 : 0.045) * go,
      yaw = Math.cos(ph * w) * (quad ? 0.02 : 0.06) * go,
      pitch = Math.sin(ph * w * 2) * 0.012 * go + (this.id === 'trex' ? -0.02 : 0);
    q0.setFromEuler(new THREE.Euler(roll, yaw, pitch));
    this.pos[0].copy(this.at[0]).sub(this.hinge).applyQuaternion(q0).add(this.hinge);
    this.pos[0].y += bob + breath * 0.004;
    this.pos[0].z += sway;
    this.bones[0].position.copy(this.pos[0]);
    this.turn(0, q0);
    for (let i = 1; i < this.bones.length; i++) {
      const n = this.bones[i].name;
      if (/^[hf][LR]\d$/.test(n)) continue;
      this.place(i);
      q1.copy(this.world[this.par[i]]);
      const j = Number(n.at(-1)) || 0;
      if (n.startsWith('tail')) {
        const am = (0.035 + j * 0.018) * (0.45 + go * 0.55);
        q1.multiply(
          q2.setFromAxisAngle(Y, Math.sin(ph * w * go + time * 0.55 * (1 - go) - j * 0.75 + s) * am),
        ).multiply(
          q2.setFromAxisAngle(Z, Math.sin(ph * w * 2 * go + time * 0.7 * (1 - go) - j * 0.6 + 1) * am * 0.35),
        );
      } else if (n.startsWith('trunk'))
        q1.multiply(
          q2.setFromAxisAngle(
            Y,
            Math.sin(time * 0.5 + s - j * 0.5) * 0.07 + Math.sin(ph * w - j * 0.7) * 0.05 * go,
          ),
        ).multiply(
          q2.setFromAxisAngle(
            Z,
            (Math.sin(time * 0.37 + s * 2 - j * 0.45) * 0.1 + Math.sin(ph * w * 2 - j * 0.6) * 0.03 * go) *
              (1 + j * 0.25),
          ),
        );
      else if (n.startsWith('neck')) {
        const m = this.id === 'brachio' ? 5 : 1;
        q1.multiply(
          q2.setFromAxisAngle(
            Y,
            (this.lookNow * 0.75) / m + Math.sin(time * 0.33 + s + j * 0.35) * 0.028 - (yaw * 0.8) / m,
          ),
        ).multiply(
          q2.setFromAxisAngle(
            Z,
            (this.lookYNow * 0.8) / m +
              Math.sin(ph * w * 2 - j * 0.5) * 0.01 * go +
              Math.sin(time * 0.41 + s) * 0.008 -
              (this.grazeNow * 0.42) / (m > 1 ? 2.2 : 1),
          ),
        );
      } else if (n === 'head')
        q1.multiply(
          q2.setFromAxisAngle(Y, this.lookNow * 0.35 - yaw * 0.3 + Math.sin(time * 0.5 + s * 2) * 0.03),
        ).multiply(
          q2.setFromAxisAngle(
            Z,
            this.lookYNow * 0.3 - pitch - Math.sin(ph * w * 2 - 0.8) * 0.02 * go + this.roar * 0.22,
          ),
        );
      else if (n === 'jaw')
        q1.multiply(
          q2.setFromAxisAngle(Z, 0.44 * (1 - this.roar) + Math.sin(time * 1.5 + s) * 0.02 * (1 - this.roar)),
        );
      this.turn(i, q1);
    }
    // the legs
    const G = this.group,
      inv = 1 / G.scale.y;
    this.legs.forEach((L, li) => {
      const t = (((ph + L.phase) % 1) + 1) % 1,
        D = k.duty,
        st = t < D,
        u = st ? t / D : (t - D) / (1 - D),
        sm = u * u * (3 - 2 * u);
      let fx = st ? lerp(0.5, -0.5, u) : lerp(-0.5, 0.5, sm),
        up = st ? 0 : Math.sin(Math.PI * Math.pow(u, 0.8)) * k.lift,
        roll2 = st
          ? Math.max(0, (u - 0.62) / 0.38) ** 2 * 0.55
          : lerp(0.55, -0.12, sm) + Math.sin(Math.PI * u) * 0.35,
        curl = st ? 0 : Math.sin(Math.PI * Math.min(1, u * 1.15)) * 0.75;
      if (st && u < 0.12) roll2 = -0.12 * (1 - u / 0.12);
      fx *= k.step * go;
      up *= go;
      roll2 *= go;
      curl *= go;
      if (st !== this.down[li]) {
        this.down[li] = st;
        if (st && go > 0.6 && this.steps) this.steps(G.localToWorld(d.set(L.home + fx, 0, L.ball.z)));
      }
      const base = L.home + (go < 1 ? (L.ball.x - L.home) * (1 - go) * 0.6 : 0);
      let gy = 0;
      if (floor) {
        d.set(base + fx, 0, L.ball.z)
          .applyQuaternion(G.quaternion)
          .multiplyScalar(G.scale.x)
          .add(G.position);
        gy = (floor(d.x, d.z) - G.position.y) * inv;
      }
      // toes stay flat, the foot above them rolls
      const ball = c.set(base + fx, L.ball.y + up + gy, L.ball.z * 0.94),
        meta = b.copy(L.ank).sub(L.ball),
        quadFoot = quad ? 0.5 : 1;
      q1.setFromAxisAngle(Z, -roll2 * quadFoot);
      meta.applyQuaternion(q1);
      const ank = V().copy(ball).add(meta);
      const hip = this.pos[L.b[0]]
        .copy(L.hip)
        .sub(this.at[0])
        .applyQuaternion(this.world[0])
        .add(this.pos[0]);
      a.copy(ank).sub(hip);
      let l = a.length();
      const mx = (L.l1 + L.l2) * 0.995;
      if (l > mx) {
        a.multiplyScalar(mx / l);
        l = mx;
        ank.copy(hip).add(a);
      }
      const cs = clamp((L.l1 * L.l1 + l * l - L.l2 * L.l2) / (2 * L.l1 * l), -1, 1),
        al = Math.acos(cs),
        dir = a.normalize(),
        axis = V(0, 0, 1),
        knee = V()
          .copy(dir)
          .applyAxisAngle(axis, al * L.bend)
          .multiplyScalar(L.l1)
          .add(hip);
      // from the rest pose to the new one, bone by bone
      const from = (p: THREE.Vector3, r: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3) =>
        q1.setFromUnitVectors(a.copy(r).sub(p).normalize(), b.copy(y).sub(x).normalize());
      this.turn(L.b[0], from(L.hip, L.knee, hip, knee));
      this.turn(L.b[1], from(L.knee, L.ank, knee, ank));
      this.turn(L.b[2], q1.setFromAxisAngle(Z, -roll2 * quadFoot));
      this.turn(L.b[3], q1.setFromAxisAngle(Z, st ? 0 : -curl * 0.8 * quadFoot));
    });
  }
  private fly(time: number) {
    const s = this.seed * 1.7,
      beat = clamp(Math.sin(time * 0.22 + s) * 2.2 + 0.4, 0.12, 1),
      f = Math.sin(time * 3.4 + s) * beat,
      g = Math.sin(time * 3.4 + s - 0.9) * beat;
    q0.identity();
    this.pos[0].copy(this.at[0]);
    this.pos[0].y -= f * 0.1;
    this.bones[0].position.copy(this.pos[0]);
    this.turn(0, q0);
    const set = (n: string, ax: THREE.Vector3, r: number, more?: THREE.Quaternion) => {
      const i = this.ix.get(n)!;
      this.place(i);
      q1.copy(this.world[this.par[i]]);
      if (more) q1.multiply(more);
      q1.multiply(q2.setFromAxisAngle(ax, r));
      this.turn(i, q1);
    };
    set('head', Y, 0.28);
    set('wL0', X, 0.52 - f * 0.42);
    set('wL1', X, -0.12 - g * 0.34);
    set('wR0', X, -0.52 + f * 0.42);
    set('wR1', X, 0.12 + g * 0.34);
    set('hL0', Z, -1.0);
    set('hR0', Z, -1.0);
  }
}
