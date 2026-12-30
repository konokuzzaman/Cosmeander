import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Patch = (m: THREE.Material) => void;
const { clamp } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** What is true about each car. Speeds in metres a second. */
export const CARS = {
  moon: {
    name: 'Lunar Roving Vehicle',
    top: 13 / 3.6,
    best: 18 / 3.6,
    real: 13 / 3.6,
    base: 2.29,
    wide: 1.83,
    wheel: 0.41,
    eye: V(-0.46, 1.52, 0.22),
    note: 'The Moon car of Apollo 15, 16 and 17: 210 kg, four wheels of woven wire, a motor in each wheel. Hold Shift for 18 km/h, the record that Gene Cernan set in 1972.',
  },
  mars: {
    name: 'Perseverance',
    top: 15 / 3.6,
    best: 22 / 3.6,
    real: 0.152 / 3.6,
    base: 2.2,
    wide: 2.3,
    wheel: 0.26,
    eye: V(0.35, 2.05, -0.85),
    note: 'A copy of NASA’s rover. The real one moves at 0.15 km/h at most, so here it is 100 times faster. Press “Real speed” to feel the truth.',
  },
};
export type Car = keyof typeof CARS;
export interface Ride {
  height: (x: number, z: number) => number;
  blocked: (x: number, z: number) => boolean;
  rocks: [number, number, number][];
  g: number;
  limit: number;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.BoxGeometry(w, h, d).applyMatrix4(
    new THREE.Matrix4().compose(
      V(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      V(1, 1, 1),
    ),
  );
const tube = (a: THREE.Vector3, b: THREE.Vector3, r: number, n = 8) => {
  const d = b.clone().sub(a),
    l = d.length();
  return new THREE.CylinderGeometry(r, r, l, n).applyMatrix4(
    new THREE.Matrix4().compose(
      a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
      V(1, 1, 1),
    ),
  );
};
const join = (l: THREE.BufferGeometry[]) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)))!;
function paint(w: number, h: number, f: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  f(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The Moon car, front towards -z. */
function moonCar(patch: Patch) {
  const g = new THREE.Group(),
    wheels: THREE.Group[] = [],
    mat = (o: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial({ envMapIntensity: 0.5, ...o });
      patch(m);
      return m;
    },
    add = (l: THREE.BufferGeometry[], m: THREE.Material, to: THREE.Object3D = g) => {
      const o = new THREE.Mesh(join(l), m);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
  const alu = mat({ color: 0xb9bcc0, metalness: 0.55, roughness: 0.42 }),
    white = mat({ color: 0xd9d8d2, roughness: 0.75 }),
    dark = mat({ color: 0x26282b, roughness: 0.7 }),
    gold = mat({ color: 0xc08a34, metalness: 0.75, roughness: 0.34 }),
    web = mat({ color: 0xc9c4b4, roughness: 0.95, side: THREE.DoubleSide }),
    orange = mat({ color: 0xb8581f, roughness: 0.7, side: THREE.DoubleSide });
  const T = 0.5;
  add(
    [
      ...[-0.52, 0.52].map((x) => box(0.05, 0.08, 2.9, x, T, 0)),
      ...[-1.45, -0.62, 0.35, 1.45].map((z) => box(1.06, 0.07, 0.05, 0, T, z)),
      box(1.02, 0.02, 0.9, 0, T + 0.05, -0.1),
      ...[-1.15, 1.15].flatMap((z) =>
        [-1, 1].flatMap((s) => [
          tube(V(s * 0.5, T + 0.03, z - 0.1), V(s * 0.8, 0.45, z), 0.022),
          tube(V(s * 0.5, T - 0.06, z + 0.1), V(s * 0.8, 0.38, z), 0.022),
        ]),
      ),
    ],
    alu,
  );
  add([box(0.94, 0.2, 0.62, 0, T + 0.12, -1.13), box(0.36, 0.22, 0.3, 0.28, T + 0.24, -0.98)], white);
  add([box(0.9, 0.02, 0.56, 0, T + 0.235, -1.13)], mat({ color: 0xe8eef2, metalness: 0.9, roughness: 0.12 }));
  add([box(0.9, 0.012, 0.75, 0, T + 0.07, -0.28)], dark);
  // Two folding seats
  for (const s of [-1, 1]) {
    const x = s * 0.4,
      y = T + 0.42;
    add(
      [
        tube(V(x - 0.27, y, 0.05), V(x - 0.27, y, 0.62), 0.014),
        tube(V(x + 0.27, y, 0.05), V(x + 0.27, y, 0.62), 0.014),
        tube(V(x - 0.27, y, 0.62), V(x - 0.27, y + 0.62, 0.82), 0.014),
        tube(V(x + 0.27, y, 0.62), V(x + 0.27, y + 0.62, 0.82), 0.014),
        tube(V(x - 0.27, y + 0.62, 0.82), V(x + 0.27, y + 0.62, 0.82), 0.014),
        ...[-0.25, 0.25].flatMap((q) => [
          tube(V(x + q, y, 0.1), V(x + q, T, 0.02), 0.012),
          tube(V(x + q, y, 0.58), V(x + q, T, 0.62), 0.012),
        ]),
      ],
      alu,
    );
    add([box(0.5, 0.012, 0.52, x, y + 0.008, 0.33), box(0.5, 0.56, 0.012, x, y + 0.33, 0.73, 0.31)], web);
  }
  // The console between the seats: dials and the T-shaped hand controller
  const face = paint(256, 320, (q) => {
    q.fillStyle = '#3b3f43';
    q.fillRect(0, 0, 256, 320);
    q.fillStyle = '#e9e6da';
    q.font = '700 13px sans-serif';
    q.textAlign = 'center';
    for (const [x, y, r, t] of [
      [66, 70, 44, 'HEADING'],
      [190, 70, 44, 'SPEED KM/H'],
    ] as const) {
      q.fillStyle = '#0d0f11';
      q.beginPath();
      q.arc(x, y, r, 0, 7);
      q.fill();
      q.strokeStyle = '#e9e6da';
      q.lineWidth = 2;
      q.stroke();
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * 6.283;
        q.beginPath();
        q.moveTo(x + Math.cos(a) * r * 0.82, y + Math.sin(a) * r * 0.82);
        q.lineTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
        q.stroke();
      }
      q.fillStyle = '#e9e6da';
      q.fillText(t, x, y + r + 17);
    }
    ['BEARING', 'DISTANCE', 'RANGE'].forEach((t, i) => {
      q.fillStyle = '#0d0f11';
      q.fillRect(22 + i * 76, 150, 60, 24);
      q.fillStyle = '#ffd9a0';
      q.font = '700 17px monospace';
      q.fillText(['208', '03.2', '02.9'][i], 52 + i * 76, 168);
      q.fillStyle = '#e9e6da';
      q.font = '700 10px sans-serif';
      q.fillText(t, 52 + i * 76, 190);
    });
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        q.fillStyle = '#c9ccd0';
        q.beginPath();
        q.arc(30 + i * 39, 222 + j * 34, 6, 0, 7);
        q.fill();
        q.fillStyle = '#17191b';
        q.fillRect(28 + i * 39, 208 + j * 34, 4, 15);
      }
  });
  add([tube(V(0, T, -0.52), V(0, T + 0.52, -0.42), 0.05)], alu);
  add([box(0.36, 0.44, 0.09, 0, T + 0.66, -0.36, -0.5)], dark);
  {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.41), mat({ map: face, roughness: 0.6 }));
    f.position.set(0, T + 0.684, -0.316);
    f.rotation.x = -0.5;
    g.add(f);
  }
  add(
    [
      box(0.09, 0.07, 0.42, 0, T + 0.44, 0.12),
      tube(V(0, T + 0.46, 0.06), V(0, T + 0.62, 0.06), 0.014),
      box(0.15, 0.03, 0.03, 0, T + 0.62, 0.06),
    ],
    dark,
  );
  // Television camera, and the umbrella antenna that has to point at Earth
  add(
    [
      tube(V(0.44, T, -1.38), V(0.44, T + 0.85, -1.42), 0.022),
      tube(V(-0.42, T, -1.38), V(-0.42, T + 1.2, -1.42), 0.022),
    ],
    alu,
  );
  add([box(0.16, 0.16, 0.34, 0.44, T + 0.95, -1.44)], gold);
  add([tube(V(0.44, T + 0.95, -1.6), V(0.44, T + 0.95, -1.7), 0.045, 16)], dark);
  {
    const d = new THREE.SphereGeometry(0.75, 28, 8, 0, 6.2832, 0, 0.72),
      net = paint(256, 128, (q) => {
        q.clearRect(0, 0, 256, 128);
        q.strokeStyle = 'rgba(214,170,92,.9)';
        q.lineWidth = 1;
        for (let i = 0; i < 128; i += 5) {
          q.beginPath();
          q.moveTo(i * 2, 0);
          q.lineTo(i * 2, 128);
          q.stroke();
          q.beginPath();
          q.moveTo(0, i);
          q.lineTo(256, i);
          q.stroke();
        }
      });
    d.translate(0, -0.75, 0);
    const m = new THREE.Mesh(
        d,
        mat({
          map: net,
          transparent: true,
          side: THREE.DoubleSide,
          metalness: 0.7,
          roughness: 0.4,
          depthWrite: false,
        }),
      ),
      a = new THREE.Group();
    a.add(m);
    for (let i = 0; i < 8; i++) {
      const w = i * 0.7854;
      a.add(
        new THREE.Mesh(tube(V(0, 0, 0), V(Math.cos(w) * 0.49, -0.185, Math.sin(w) * 0.49), 0.006, 5), alu),
      );
    }
    a.add(new THREE.Mesh(tube(V(0, 0, 0), V(0, -0.42, 0), 0.014), alu));
    a.position.set(-0.42, T + 1.32, -1.42);
    a.rotation.set(2.45, 0, 0.35);
    g.add(a);
  }
  // Tools and sample bags at the back
  add(
    [
      box(0.9, 0.5, 0.1, 0, T + 0.4, 1.42),
      box(0.34, 0.3, 0.2, -0.26, T + 0.32, 1.55),
      box(0.34, 0.36, 0.2, 0.24, T + 0.35, 1.55),
    ],
    white,
  );
  add(
    [
      tube(V(-0.36, T + 0.2, 1.5), V(-0.36, T + 1.05, 1.58), 0.013),
      tube(V(0.38, T + 0.2, 1.5), V(0.38, T + 1.15, 1.56), 0.013),
    ],
    alu,
  );
  const mesh = paint(512, 128, (q) => {
    q.fillStyle = '#5a5c5f';
    q.fillRect(0, 0, 512, 128);
    q.strokeStyle = '#a8abae';
    q.lineWidth = 1.5;
    for (let i = -128; i < 512; i += 7) {
      q.beginPath();
      q.moveTo(i, 0);
      q.lineTo(i + 128, 128);
      q.moveTo(i + 128, 0);
      q.lineTo(i, 128);
      q.stroke();
    }
    q.strokeStyle = '#cfd2d4';
    q.lineWidth = 9;
    for (let i = 0; i < 512; i += 32) {
      q.beginPath();
      q.moveTo(i, 8);
      q.lineTo(i + 16, 64);
      q.lineTo(i, 120);
      q.stroke();
    }
  });
  mesh.wrapS = THREE.RepeatWrapping;
  mesh.repeat.x = 1;
  const tyre = mat({ map: mesh, metalness: 0.5, roughness: 0.55 }),
    R = 0.41;
  for (const [x, z] of [
    [-0.915, -1.145],
    [0.915, -1.145],
    [-0.915, 1.145],
    [0.915, 1.145],
  ]) {
    const hub = new THREE.Group(),
      spin = new THREE.Group(),
      t = new THREE.CylinderGeometry(R, R, 0.23, 40, 5, true),
      P = t.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const y = P.getY(i) / 0.115,
        k = 1 - 0.1 * y * y;
      P.setX(i, P.getX(i) * k);
      P.setZ(i, P.getZ(i) * k);
    }
    t.rotateZ(Math.PI / 2);
    t.computeVertexNormals();
    const ty = new THREE.Mesh(t, tyre);
    ty.castShadow = true;
    spin.add(ty);
    const disc: THREE.BufferGeometry[] = [
      new THREE.CylinderGeometry(0.26, 0.26, 0.03, 28).rotateZ(Math.PI / 2),
      new THREE.CylinderGeometry(0.09, 0.11, 0.2, 18).rotateZ(Math.PI / 2),
    ];
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628;
      disc.push(
        tube(
          V(0, Math.cos(a) * 0.24, Math.sin(a) * 0.24),
          V(0, Math.cos(a) * 0.38, Math.sin(a) * 0.38),
          0.012,
          5,
        ),
      );
    }
    add(disc, alu, spin);
    hub.add(spin);
    hub.position.set(x, R, z);
    hub.userData.spin = spin;
    hub.userData.at = V(x, R, z);
    g.add(hub);
    wheels.push(hub);
    const f = new THREE.CylinderGeometry(R + 0.09, R + 0.09, 0.3, 18, 1, true, -0.2, 2.4)
      .rotateZ(Math.PI / 2)
      .rotateX(-0.9);
    const fm = new THREE.Mesh(f, orange);
    fm.position.set(x, R, z);
    fm.castShadow = true;
    g.add(fm);
  }
  return { g, wheels };
}

/** A car that can be driven over the measured land. */
export class Rover {
  readonly group = new THREE.Group();
  kind: Car = 'moon';
  pos = V();
  yaw = 0;
  v = 0;
  steer = 0;
  driven = 0;
  real = false;
  private bodies = new Map<Car, { g: THREE.Group; wheels: THREE.Group[] }>();
  private vy = 0;
  private tilt = new THREE.Quaternion();
  private marks: THREE.InstancedMesh;
  private markN = 0;
  private markAt = 0;
  private dust: THREE.Points;
  private dp: Float32Array;
  private dv: Float32Array;
  private dl: Float32Array;
  private di = 0;
  private air = 0;
  readonly m = new THREE.Matrix4();
  shake = 0;
  constructor(
    private patch: Patch,
    scene: THREE.Scene,
  ) {
    scene.add(this.group);
    this.group.visible = false;
    const t = paint(64, 64, (q) => {
        q.clearRect(0, 0, 64, 64);
        const b = q.createLinearGradient(0, 0, 64, 0);
        b.addColorStop(0, 'rgba(0,0,0,0)');
        b.addColorStop(0.16, 'rgba(0,0,0,.75)');
        b.addColorStop(0.84, 'rgba(0,0,0,.75)');
        b.addColorStop(1, 'rgba(0,0,0,0)');
        q.fillStyle = b;
        q.fillRect(0, 0, 64, 64);
        q.strokeStyle = 'rgba(255,255,255,.55)';
        q.lineWidth = 5;
        for (let i = -8; i < 72; i += 21) {
          q.beginPath();
          q.moveTo(10, i);
          q.lineTo(32, i + 11);
          q.lineTo(54, i);
          q.stroke();
        }
      }),
      pm = new THREE.MeshStandardMaterial({
        map: t,
        color: 0x8a8580,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        roughness: 1,
        envMapIntensity: 0,
      });
    patch(pm);
    this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.26, 0.46).rotateX(-Math.PI / 2), pm, 6000);
    this.marks.count = 0;
    this.marks.frustumCulled = false;
    this.marks.receiveShadow = true;
    this.marks.renderOrder = 2;
    scene.add(this.marks);
    const n = 1500,
      g = new THREE.BufferGeometry();
    this.dp = new Float32Array(n * 3).fill(-1e5);
    this.dv = new Float32Array(n * 3);
    this.dl = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.dp, 3));
    g.setAttribute('life', new THREE.BufferAttribute(this.dl, 1));
    this.dust = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uC: { value: V(0.3, 0.29, 0.27) }, uS: { value: 1 }, uH: { value: 700 } },
        vertexShader: `attribute float life; varying float vL; uniform float uS,uH; void main(){ float thinOr=uS<.05?9.:46.; vL=life; vec4 q=viewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; gl_PointSize=life<=0.?0.:clamp(uS*uH/max(-q.z,.2),1.,thinOr); }`,
        fragmentShader: `varying float vL; uniform vec3 uC; void main(){ if(vL<=0.) discard; vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; gl_FragColor=vec4(uC,(1.-r)*min(vL*1.6,1.)*.55); }`,
      }),
    );
    this.dust.frustumCulled = false;
    this.dust.renderOrder = 7;
    scene.add(this.dust);
  }
  get car() {
    return CARS[this.kind];
  }
  get kmh() {
    return Math.abs(this.v) * 3.6;
  }
  /** Sets a car down. */
  place(
    kind: Car,
    x: number,
    z: number,
    yaw: number,
    r: Ride,
    colour: [number, number, number],
    power: number,
  ) {
    this.kind = kind;
    let b = this.bodies.get(kind);
    if (!b) {
      if (kind === 'moon') b = moonCar(this.patch);
      else {
        const g = new THREE.Group();
        b = { g, wheels: [] };
        new GLTFLoader()
          .setMeshoptDecoder(MeshoptDecoder)
          .load('./models/perseverance.glb', ({ scene: s }) => {
            const done = new Set<THREE.Material>();
            s.traverse((o) => {
              const m = o as THREE.Mesh;
              if (!m.isMesh) return;
              m.castShadow = m.receiveShadow = true;
              m.frustumCulled = false;
              const q = m.material as THREE.MeshStandardMaterial;
              if (!done.has(q)) {
                done.add(q);
                q.envMapIntensity = 0.5;
                this.patch(q);
                q.needsUpdate = true;
              }
            });
            const q = new THREE.Box3().setFromObject(s),
              z = q.getSize(V()),
              k = 3 / Math.max(z.x, z.z);
            s.scale.multiplyScalar(k);
            s.updateMatrixWorld(true);
            const p = new THREE.Box3().setFromObject(s),
              c = p.getCenter(V());
            s.position.x -= c.x;
            s.position.z -= c.z;
            s.position.y -= p.min.y;
            const h = new THREE.Group();
            h.add(s);
            if (z.x > z.z) h.rotation.y = Math.PI / 2;
            h.rotation.y += this.marsTurn;
            g.add(h);
          });
      }
      this.bodies.set(kind, b);
    }
    this.group.clear();
    this.group.add(b.g);
    this.group.visible = true;
    this.pos.set(x, r.height(x, z), z);
    this.yaw = yaw;
    this.v = this.steer = this.vy = 0;
    this.driven = 0;
    this.markN = 0;
    this.marks.count = 0;
    this.dl.fill(0);
    (this.marks.material as THREE.MeshStandardMaterial).color.setRGB(
      colour[0] * 0.75,
      colour[1] * 0.75,
      colour[2] * 0.75,
    );
    (this.dust.material as THREE.ShaderMaterial).uniforms.uC.value
      .set(...colour)
      .multiplyScalar(power * 0.34);
    this.settle(0, r, true);
  }
  /** The model of the Mars car looks along its own axis; this turns it to the front. */
  marsTurn = 0;
  /** The model has been loaded. */
  get here() {
    const b = this.bodies.get(this.kind);
    return !!b && b.g.children.length > 0;
  }
  hide() {
    this.group.visible = false;
    this.marks.count = 0;
    this.dl.fill(0);
    (this.dust.geometry.attributes.life as THREE.BufferAttribute).needsUpdate = true;
  }
  private settle(dt: number, r: Ride, now = false) {
    const c = this.car,
      s = Math.sin(this.yaw),
      k = Math.cos(this.yaw),
      a = c.base / 2,
      b = c.wide / 2,
      at = (x: number, z: number) => r.height(this.pos.x + x * k + z * s, this.pos.z - x * s + z * k),
      fl = at(-b, -a),
      fr = at(b, -a),
      bl = at(-b, a),
      br = at(b, a),
      mid = (fl + fr + bl + br) / 4;
    if (now) this.pos.y = mid;
    else {
      this.vy -= r.g * dt;
      this.pos.y += this.vy * dt;
      if (this.pos.y <= mid) {
        const hit = Math.max(0, (mid - this.pos.y) / Math.max(dt, 1e-3) - this.vy);
        this.shake = Math.min(1, this.shake + Math.max(0, -this.vy - 0.5) * 0.35 + hit * 0.002);
        this.vy = Math.max(this.vy, clamp((mid - this.pos.y) / Math.max(dt, 1e-3), -4, 3.2)) * 0.92;
        this.pos.y = mid;
        this.air = 0;
      } else this.air += dt;
    }
    const f = V(0, (fl + fr - bl - br) / 2, -c.base),
      q = V(c.wide, (fr + br - fl - bl) / 2, 0),
      up = V().crossVectors(q, f).normalize();
    if (up.y < 0) up.negate();
    const want = new THREE.Quaternion()
      .setFromUnitVectors(V(0, 1, 0), up.applyAxisAngle(V(0, 1, 0), this.yaw))
      .multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw));
    this.tilt.slerp(want, now ? 1 : 1 - Math.exp(-dt * (this.air > 0.1 ? 1.2 : 11)));
    this.group.position.copy(this.pos);
    this.group.quaternion.copy(this.tilt);
    this.group.updateMatrixWorld(true);
    this.m.copy(this.group.matrixWorld);
    const B = this.bodies.get(this.kind);
    if (B)
      B.wheels.forEach((w, i) => {
        const p = w.userData.at as THREE.Vector3,
          gnd = [fl, fr, bl, br][i],
          here = V(p.x, 0, p.z).applyMatrix4(this.m).y;
        w.position.y = p.y + clamp(gnd - here, -0.14, 0.14);
        w.rotation.y = (i < 2 ? 1 : -1) * this.steer * 0.5;
      });
  }
  /** One step of driving. `f` is the pedal, `s` the steering, -1..1. */
  step(dt: number, f: number, s: number, fast: boolean, r: Ride) {
    const c = this.car,
      top = this.real ? c.real : fast ? c.best : c.top,
      on = this.air < 0.15,
      want = f > 0 ? f * top : f * top * 0.45,
      grip = r.g < 2 ? 1.5 : 2.3;
    if (on)
      this.v += clamp(
        want - this.v,
        -dt * grip * (Math.abs(want) < Math.abs(this.v) ? 1.35 : 1) * (this.real ? 0.2 : 1),
        dt * grip * 0.8 * (this.real ? 0.2 : 1),
      );
    this.steer += (s - this.steer) * (1 - Math.exp(-dt * 5));
    const sp = Math.abs(this.v),
      turn = (this.v / Math.max(3.1, 3.1 + sp * sp * (r.g < 2 ? 0.16 : 0.05))) * this.steer;
    if (on) this.yaw -= turn * dt;
    const x0 = this.pos.x,
      z0 = this.pos.z;
    let x = x0 - Math.sin(this.yaw) * this.v * dt,
      z = z0 - Math.cos(this.yaw) * this.v * dt;
    const l = Math.hypot(x, z);
    if (l > r.limit) {
      x *= r.limit / l;
      z *= r.limit / l;
    }
    if (r.blocked(x, z)) {
      x = x0;
      z = z0;
      this.v *= -0.2;
    }
    // Too steep to climb, and stones to bump over
    const rise =
      (r.height(
        x - Math.sin(this.yaw) * Math.sign(this.v) * 1.2,
        z - Math.cos(this.yaw) * Math.sign(this.v) * 1.2,
      ) -
        r.height(x, z)) /
      1.2;
    if (rise > 0.35) this.v *= Math.exp(-dt * (rise - 0.35) * 9);
    if (rise > 0.9) {
      x = x0;
      z = z0;
      this.v = 0;
    }
    for (const [rx, rz, q] of r.rocks) {
      const d = Math.hypot(x - rx, z - rz);
      if (d < q + 0.55 && q > 0.34) {
        this.v *= Math.exp(-dt * 5);
        if (q > 0.6 && d < q + 0.4) {
          const u = (x - rx) / d,
            w = (z - rz) / d;
          x = rx + u * (q + 0.5);
          z = rz + w * (q + 0.5);
        }
        this.shake = Math.min(1, this.shake + dt * 2);
      }
    }
    this.pos.x = x;
    this.pos.z = z;
    const went = Math.hypot(x - x0, z - z0);
    this.driven += went;
    this.shake = Math.max(0, this.shake - dt * 3);
    this.settle(dt, r);
    const B = this.bodies.get(this.kind)!;
    for (const w of B.wheels) (w.userData.spin as THREE.Group).rotation.x -= (this.v * dt) / c.wheel;
    if (on && went > 0) this.track(went, r);
    this.puff(dt, r, on);
    return went;
  }
  /** Leaves two lines in the dust. */
  private track(d: number, r: Ride) {
    this.markAt += d;
    if (this.markAt < 0.44) return;
    this.markAt = 0;
    const c = this.car,
      s = Math.sin(this.yaw),
      k = Math.cos(this.yaw),
      M = new THREE.Matrix4(),
      q = new THREE.Quaternion(),
      y = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), this.yaw);
    for (const e of [-1, 1]) {
      const x = this.pos.x + (e * c.wide * k) / 2 + (s * c.base) / 2,
        z = this.pos.z - (e * c.wide * s) / 2 + (k * c.base) / 2,
        h = r.height(x, z),
        n = V(
          r.height(x - 0.25, z) - r.height(x + 0.25, z),
          0.5,
          r.height(x, z - 0.25) - r.height(x, z + 0.25),
        ).normalize();
      q.setFromUnitVectors(V(0, 1, 0), n).multiply(y);
      M.compose(V(x, h, z).addScaledVector(n, 0.012), q, V(1, 1, 1));
      const i = this.markN++ % 6000;
      this.marks.setMatrixAt(i, M);
      this.marks.instanceMatrix.addUpdateRange(i * 16, 16);
    }
    this.marks.count = Math.min(6000, this.markN);
    this.marks.instanceMatrix.needsUpdate = true;
    if (this.marks.instanceMatrix.updateRanges.length > 64) this.marks.instanceMatrix.clearUpdateRanges();
  }
  /** Dust from the wheels. Without air every grain flies in a clean arc and falls straight back. */
  private puff(dt: number, r: Ride, on: boolean) {
    const n = this.dl.length,
      sp = Math.abs(this.v),
      thin = r.g < 2,
      c = this.car,
      s = Math.sin(this.yaw),
      k = Math.cos(this.yaw),
      U = (this.dust.material as THREE.ShaderMaterial).uniforms;
    U.uS.value = thin ? 0.02 : 0.16;
    U.uH.value = innerHeight;
    if (on && sp > 0.8) {
      const m = Math.min(40, Math.round(sp * (thin ? 420 : 90) * dt + Math.random()));
      for (let i = 0; i < m; i++) {
        const j = this.di++ % n,
          e = Math.random() < 0.5 ? -1 : 1,
          b = (Math.random() < 0.6 ? 1 : -1) * Math.sign(this.v),
          x = this.pos.x + (e * c.wide * k) / 2 + (b * s * c.base) / 2 + (Math.random() - 0.5) * 0.2,
          z = this.pos.z - (e * c.wide * s) / 2 + (b * k * c.base) / 2 + (Math.random() - 0.5) * 0.2;
        this.dp.set([x, r.height(x, z) + 0.06, z], j * 3);
        const q = sp * (0.35 + Math.random() * 0.75) * Math.sign(this.v),
          h = sp * (0.25 + Math.random() * 0.55) * (thin ? 1 : 0.45);
        this.dv.set(
          [
            s * q * 0.55 + (Math.random() - 0.5) * 0.7 - s * this.v * 0.25,
            h,
            k * q * 0.55 + (Math.random() - 0.5) * 0.7 - k * this.v * 0.25,
          ],
          j * 3,
        );
        this.dl[j] = 1;
      }
    }
    for (let j = 0; j < n; j++) {
      if (this.dl[j] <= 0) continue;
      const o = j * 3;
      this.dv[o + 1] -= (thin ? r.g : 0.7) * dt;
      if (!thin) {
        const q = Math.exp(-dt * 1.6);
        this.dv[o] *= q;
        this.dv[o + 2] *= q;
      }
      this.dp[o] += this.dv[o] * dt;
      this.dp[o + 1] += this.dv[o + 1] * dt;
      this.dp[o + 2] += this.dv[o + 2] * dt;
      this.dl[j] -= dt * (thin ? 0.28 : 0.75);
      if (this.dv[o + 1] < 0 && this.dp[o + 1] < r.height(this.dp[o], this.dp[o + 2])) this.dl[j] = 0;
    }
    this.dust.geometry.attributes.position.needsUpdate =
      this.dust.geometry.attributes.life.needsUpdate = true;
  }
  /** Where the driver's eyes are. */
  eye(out: THREE.Vector3) {
    return out.copy(this.car.eye).applyMatrix4(this.m);
  }
  roll() {
    const e = new THREE.Euler().setFromQuaternion(this.tilt, 'YXZ');
    return { pitch: e.x, roll: e.z };
  }
}
