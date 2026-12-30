import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { dress, model, skin } from './hardware';

/** What the instruments show. */
export interface Panel {
  mode: 'space' | 'launch' | 'land';
  speed: string;
  unit: string;
  alt: string;
  altName: string;
  throttle: number;
  q: THREE.Quaternion;
  target: string;
  near: string;
  blips: { x: number; y: number; c: string; r: number }[];
  note: string;
  g: number;
}

const rad = THREE.MathUtils.degToRad;
const INK = '#f4ece2',
  DIM = 'rgba(244,236,226,.55)',
  HOT = '#f0a068',
  COOL = '#7fc4dc';

/** The inside of the rocket, seen from the pilot's seat. It is drawn over the finished view, with its own camera. */
export class Cockpit {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, 1, 0.02, 12);
  protected sun = new THREE.DirectionalLight(0xfff4e4, 3);
  protected fill = new THREE.HemisphereLight(0xc4d0e0, 0x8a7f74, 0.5);
  protected glow = new THREE.PointLight(0xffb27a, 0.5, 3, 1.6);
  protected cv = document.createElement('canvas');
  protected tex: THREE.CanvasTexture;
  protected stick: THREE.Object3D = new THREE.Group();
  protected lever: THREE.Object3D = new THREE.Group();
  private lamps: THREE.MeshStandardMaterial[] = [];
  protected drawn = -1;
  private toy = new THREE.Group();
  constructor() {
    this.cv.width = 1536;
    this.cv.height = 400;
    this.tex = new THREE.CanvasTexture(this.cv);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 8;
    this.build();
    this.scene.add(this.sun, this.sun.target, this.fill, this.glow);
    this.glow.position.set(0, 0.35, 0.25);
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(1024, 1024);
    s.camera.left = s.camera.bottom = -1.9;
    s.camera.right = s.camera.top = 1.9;
    s.camera.near = 0.5;
    s.camera.far = 9;
    s.bias = -0.002;
    s.normalBias = 0.012;
    s.radius = 3;
  }
  protected build() {
    const M = (color: number, roughness: number, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const wall = M(0xdcdad3, 0.78),
      dark = M(0x24262a, 0.62, 0.1),
      trim = M(0x46494f, 0.4, 0.5),
      pad = M(0x7c6a58, 0.95),
      orange = M(0xd9722e, 0.5),
      glove = M(0xe9e7e1, 0.85),
      rubber = M(0x3a3d42, 0.8),
      steel = M(0xa8adb4, 0.3, 0.8);
    wall.side = THREE.DoubleSide;
    const add = (
      g: THREE.BufferGeometry,
      m: THREE.Material,
      p?: [number, number, number],
      r?: [number, number, number],
      to: THREE.Object3D = this.scene,
    ) => {
      const o = new THREE.Mesh(g, m);
      if (p) o.position.set(...p);
      if (r) o.rotation.set(...r);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
    /** A thick panel with a rounded window. */
    const frame = (w: number, h: number, hole: [number, number][], round: number) => {
      const s = new THREE.Shape(
          [
            [-w, -h],
            [w, -h],
            [w, h],
            [-w, h],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
        ),
        q = new THREE.Path(),
        n = hole.length;
      const pt = (i: number, k: number) => {
        const a = new THREE.Vector2(...hole[i % n]),
          b = new THREE.Vector2(...hole[(i + 1) % n]);
        return a.lerp(b, k / a.distanceTo(b));
      };
      for (let i = 0; i < n; i++) {
        const L = new THREE.Vector2(...hole[i]).distanceTo(new THREE.Vector2(...hole[(i + 1) % n])),
          a = pt(i, round),
          b = pt(i, L - round),
          c = pt(i + 1, round),
          k = hole[(i + 1) % n];
        if (!i) q.moveTo(a.x, a.y);
        q.lineTo(b.x, b.y);
        q.quadraticCurveTo(k[0], k[1], c.x, c.y);
      }
      s.holes.push(q);
      const g = new THREE.ExtrudeGeometry(s, {
        depth: 0.05,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.014,
        bevelSegments: 3,
        curveSegments: 10,
      });
      // A dark seal and small bolts around the glass.
      const pts = q.getSpacedPoints(90).map((p) => new THREE.Vector3(p.x, p.y, 0.068));
      pts.pop();
      const seal = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.011, 8, true);
      const bolts = q
        .getSpacedPoints(26)
        .map((p) => p.clone().multiplyScalar(1).add(p.clone().normalize().multiplyScalar(0.035)));
      return { g, seal, bolts };
    };
    const window3 = (
      w: number,
      h: number,
      hole: [number, number][],
      p: [number, number, number],
      r: [number, number, number],
    ) => {
      const q = new THREE.Group(),
        f = frame(w, h, hole, 0.09);
      q.position.set(...p);
      q.rotation.set(...r);
      this.scene.add(q);
      add(f.g, wall, undefined, undefined, q);
      add(f.seal, dark, undefined, undefined, q);
      const b = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.007, 0.008, 0.008, 6).rotateX(Math.PI / 2),
        steel,
        f.bolts.length,
      );
      f.bolts.forEach((v, i) => b.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x, v.y, 0.068)));
      q.add(b);
      return q;
    };
    window3(
      0.8,
      0.7,
      [
        [-0.6, -0.36],
        [0.6, -0.36],
        [0.52, 0.44],
        [-0.52, 0.44],
      ],
      [0, 0.1, -1.05],
      [0, 0, 0],
    );
    for (const s of [-1, 1])
      window3(
        0.62,
        0.7,
        [
          [-0.42, -0.3],
          [0.42, -0.36],
          [0.42, 0.42],
          [-0.34, 0.36],
        ]
          .map(([x, y]) => [s > 0 ? -x : x, y] as [number, number])
          .sort(() => 0) as [number, number][],
        [s * 1.12, 0.1, -0.62],
        [0, -s * rad(62), 0],
      );
    // Closed cabin behind the seat, so that sunlight enters only through the glass
    add(new THREE.BoxGeometry(3.4, 0.05, 2.4), wall, [0, 0.8, 0.02]);
    add(new THREE.BoxGeometry(3.4, 0.05, 2.4), dark, [0, -0.95, 0.02]);
    add(new THREE.BoxGeometry(3.4, 1.9, 0.05), pad, [0, 0, 1.1]);
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.05, 1.9, 1.6), pad, [s * 1.42, 0, 0.45]);
    for (const s of [-1, 1]) {
      add(new THREE.CapsuleGeometry(0.035, 1.35, 6, 14), trim, [s * 0.815, 0.12, -1.0], [0, 0, 0]);
      add(new THREE.CapsuleGeometry(0.017, 0.34, 6, 12), orange, [s * 0.745, 0.18, -0.9]);
    }
    // Overhead switches
    const over = new THREE.Group();
    over.position.set(0, 0.66, -0.66);
    over.rotation.x = rad(58);
    this.scene.add(over);
    add(new RoundedBoxGeometry(1.0, 0.34, 0.05, 3, 0.015), dark, undefined, undefined, over);
    const sw = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.006, 0.02, 4, 8), steel, 48);
    for (let i = 0; i < 48; i++)
      sw.setMatrixAt(
        i,
        new THREE.Matrix4()
          .makeRotationX(i % 5 ? 0.9 : 2.1)
          .setPosition(-0.44 + (i % 16) * 0.0587, 0.1 - Math.floor(i / 16) * 0.1, 0.035),
      );
    over.add(sw);
    // Dashboard with three screens
    const dash = new THREE.Group();
    dash.position.set(0, -0.47, -0.8);
    dash.rotation.x = rad(-34);
    this.scene.add(dash);
    add(new RoundedBoxGeometry(1.62, 0.44, 0.1, 4, 0.03), dark, undefined, undefined, dash);
    add(new RoundedBoxGeometry(1.66, 0.05, 0.2, 4, 0.02), pad, [0, 0.225, 0.03], undefined, dash);
    const glass = new THREE.MeshStandardMaterial({
      color: 0x050607,
      roughness: 0.6,
      emissive: 0xffffff,
      emissiveMap: this.tex,
      emissiveIntensity: 0.95,
    });
    for (let i = 0; i < 3; i++) {
      const g = new THREE.PlaneGeometry(0.44, 0.344),
        uv = g.getAttribute('uv');
      for (let k = 0; k < 4; k++) uv.setX(k, (uv.getX(k) + i) / 3);
      add(
        new RoundedBoxGeometry(0.478, 0.382, 0.02, 3, 0.012),
        trim,
        [(i - 1) * 0.505, -0.005, 0.052],
        undefined,
        dash,
      );
      add(g, glass, [(i - 1) * 0.505, -0.005, 0.0635], undefined, dash);
    }
    // Lower console: keys, lamps, throttle and stick
    const con = new THREE.Group();
    con.position.set(0, -0.72, -0.44);
    con.rotation.x = rad(-74);
    this.scene.add(con);
    add(new RoundedBoxGeometry(1.5, 0.42, 0.1, 4, 0.03), trim, undefined, undefined, con);
    add(new RoundedBoxGeometry(0.42, 0.33, 0.03, 3, 0.01), dark, [0, 0, 0.055], undefined, con);
    const key = new THREE.InstancedMesh(new RoundedBoxGeometry(0.042, 0.034, 0.018, 2, 0.005), rubber, 35);
    for (let i = 0; i < 35; i++)
      key.setMatrixAt(
        i,
        new THREE.Matrix4().makeTranslation(
          -0.156 + (i % 7) * 0.052,
          0.11 - Math.floor(i / 7) * 0.052,
          0.078,
        ),
      );
    con.add(key);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.MeshStandardMaterial({
        color: 0x20140c,
        emissive: [0x6fd08a, 0x6fd08a, 0x7fc4dc, 0xf0a068, 0x6fd08a, 0xf0c060][i],
        emissiveIntensity: 0.6,
        roughness: 0.4,
      });
      this.lamps.push(m);
      add(
        new RoundedBoxGeometry(0.05, 0.022, 0.012, 2, 0.004),
        m,
        [-0.6625 + (i % 3) * 0.066, 0.225 - 0 * i, 0.12 + 0],
        undefined,
        dash,
      ).position.set((i < 3 ? -0.66 : 0.53) + (i % 3) * 0.065, 0.246, 0.137);
    }
    // Hands. Each is a glove closed around a grip.
    const hand = (side: number) => {
      const g = new THREE.Group();
      add(
        new THREE.CapsuleGeometry(0.036, 0.045, 8, 16),
        glove,
        [side * 0.012, 0, 0.046],
        [rad(90), 0, 0],
        g,
      );
      for (let i = 0; i < 4; i++) {
        const f = new THREE.Group();
        f.position.set(-side * 0.02, 0.034 - i * 0.0225, 0.022);
        g.add(f);
        add(new THREE.CapsuleGeometry(0.0115, 0.034, 6, 10), glove, [0, 0, -0.02], [rad(90), 0, 0], f);
        add(
          new THREE.CapsuleGeometry(0.0108, 0.026, 6, 10),
          glove,
          [side * 0.017, 0, -0.042],
          [0, 0, rad(90)],
          f,
        );
        add(
          new THREE.CapsuleGeometry(0.0104, 0.014, 6, 10),
          rubber,
          [side * 0.036, 0, -0.028],
          [rad(90), 0, 0],
          f,
        );
      }
      add(
        new THREE.CapsuleGeometry(0.0125, 0.034, 6, 10),
        glove,
        [-side * 0.016, 0.054, 0.012],
        [rad(70), 0, side * 0.4],
        g,
      );
      add(
        new THREE.CylinderGeometry(0.047, 0.047, 0.03, 24),
        orange,
        [side * 0.016, -0.01, 0.106],
        [rad(84), 0, 0],
        g,
      );
      add(new THREE.TorusGeometry(0.046, 0.006, 8, 24), steel, [side * 0.017, -0.012, 0.122], [0, 0, 0], g);
      const arm = add(
        new THREE.CylinderGeometry(0.05, 0.074, 0.42, 24, 8),
        glove,
        [side * 0.05, -0.075, 0.318],
        [rad(72), 0, side * -0.2],
        g,
      );
      const p = arm.geometry.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const k = 1 + 0.045 * Math.sin(p.getY(i) * 95);
        p.setX(i, p.getX(i) * k);
        p.setZ(i, p.getZ(i) * k);
      }
      arm.geometry.computeVertexNormals();
      return g;
    };
    const grip = (to: THREE.Group, side: number) => {
      add(new THREE.CylinderGeometry(0.017, 0.022, 0.15, 16), rubber, [0, 0.12, 0], undefined, to);
      add(new THREE.SphereGeometry(0.024, 20, 14), dark, [0, 0.197, 0], undefined, to);
      add(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 12), orange, [0, 0.218, 0.004], undefined, to);
      add(new THREE.CylinderGeometry(0.03, 0.045, 0.05, 20), rubber, [0, 0.025, 0], undefined, to);
      const h = hand(side);
      h.position.set(side * 0.018, 0.12, 0.022);
      to.add(h);
    };
    this.stick.position.set(0.36, -0.665, -0.42);
    this.lever.position.set(-0.36, -0.665, -0.42);
    this.scene.add(this.stick, this.lever);
    grip(this.stick as THREE.Group, 1);
    grip(this.lever as THREE.Group, -1);
    // A small toy on a string: it floats once you are weightless.
    const cord = add(
      new THREE.CylinderGeometry(0.0012, 0.0012, 0.15, 5).translate(0, -0.075, 0),
      steel,
      undefined,
      undefined,
      this.toy,
    );
    cord.castShadow = false;
    const ball = add(
      new THREE.SphereGeometry(0.022, 24, 16),
      M(0xd9a441, 0.6),
      [0, -0.165, 0],
      undefined,
      this.toy,
    );
    ball.scale.set(1, 0.95, 1);
    add(
      new THREE.TorusGeometry(0.036, 0.0045, 8, 40).scale(1, 1, 0.3),
      M(0xe8d5a6, 0.6),
      [0, -0.165, 0],
      [rad(68), 0.2, 0],
      this.toy,
    );
    this.toy.position.set(0.47, 0.52, -0.92);
    this.scene.add(this.toy);
  }
  /** `sun` points towards the Sun in the pilot's own frame. */
  update(
    dt: number,
    time: number,
    o: {
      /** Where the head is, away from the seat, in metres. */ seat?: THREE.Vector3;
      sun: THREE.Vector3;
      power: number;
      ambient: number;
      exposure: number;
      steer: THREE.Vector2;
      throttle: number;
      shake: number;
      head: THREE.Vector2;
      g: number;
      aspect: number;
    },
    panel: Panel,
  ) {
    const c = this.camera,
      e = 1 - Math.exp(-dt * 8);
    c.aspect = o.aspect;
    c.fov = o.aspect < 1 ? 84 : 67;
    c.updateProjectionMatrix();
    c.position.set(
      Math.sin(time * 41) * 0.0035 * o.shake + o.steer.y * 0.01,
      0.03 + Math.sin(time * 53) * 0.004 * o.shake,
      0.02 + Math.min(o.g, 3) * 0.006,
    );
    if (o.seat) c.position.add(o.seat);
    c.rotation.set(o.head.y - 0.1 + Math.sin(time * 47) * 0.0016 * o.shake, o.head.x, 0, 'YXZ');
    this.sun.position.copy(o.sun).multiplyScalar(4);
    this.sun.intensity = o.power / o.exposure;
    this.fill.intensity = (0.95 + o.ambient * 1.6) / o.exposure;
    this.glow.intensity = 0.9 / o.exposure;
    this.stick.rotation.x += (o.steer.x * 0.28 - this.stick.rotation.x) * e;
    this.stick.rotation.z += (o.steer.y * 0.3 - this.stick.rotation.z) * e;
    this.lever.rotation.x += (0.38 - o.throttle * 0.85 - this.lever.rotation.x) * e;
    const fl = 1 - Math.min(1, o.g);
    this.toy.rotation.z +=
      (Math.sin(time * 1.1) * 0.05 +
        o.steer.y * 0.4 +
        fl * (0.9 + 0.5 * Math.sin(time * 0.31)) -
        this.toy.rotation.z) *
      (1 - Math.exp(-dt * 1.6));
    this.toy.rotation.x +=
      (Math.sin(time * 0.9) * 0.04 -
        o.steer.x * 0.4 +
        fl * (1.3 + 0.6 * Math.sin(time * 0.23)) -
        this.toy.rotation.x) *
      (1 - Math.exp(-dt * 1.6));
    this.lamps.forEach((m, i) => {
      m.emissiveIntensity =
        i === 3
          ? o.throttle > 0.02
            ? 1.8
            : 0.15
          : i === 5
            ? Math.sin(time * 3) > 0.4 && panel.mode !== 'space'
              ? 1.7
              : 0.2
            : 0.9;
    });
    if (time - this.drawn > 0.11 || time < this.drawn) {
      this.drawn = time;
      this.paint(panel, time);
    }
  }
  protected paint(p: Panel, time: number) {
    const x = this.cv.getContext('2d')!,
      S = 512,
      H = 400;
    x.fillStyle = '#0a0d10';
    x.fillRect(0, 0, 1536, H);
    x.textBaseline = 'alphabetic';
    const t = (
      s: string,
      a: number,
      b: number,
      size: number,
      c = INK,
      al: CanvasTextAlign = 'left',
      mono = false,
    ) => {
      x.font = `${mono ? 500 : 560} ${size}px ${mono ? '"Martian Mono Variable", monospace' : '"Hanken Grotesk Variable", sans-serif'}`;
      x.fillStyle = c;
      x.textAlign = al;
      x.fillText(s, a, b);
    };
    // Left: attitude ball and speed
    {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(p.q),
        u = new THREE.Vector3(0, 1, 0).applyQuaternion(p.q),
        r = new THREE.Vector3(1, 0, 0).applyQuaternion(p.q),
        pitch = Math.asin(THREE.MathUtils.clamp(f.y, -1, 1)),
        roll = Math.atan2(r.y, u.y),
        head = ((Math.atan2(f.x, -f.z) * 180) / Math.PI + 360) % 360,
        cx = 176,
        cy = 196,
        R = 132;
      x.save();
      x.beginPath();
      x.arc(cx, cy, R, 0, 7);
      x.clip();
      x.translate(cx, cy);
      x.rotate(roll);
      const k = R / rad(48),
        y = pitch * k;
      x.fillStyle = '#2c6d96';
      x.fillRect(-300, -700 + y, 600, 700);
      x.fillStyle = '#7a4a28';
      x.fillRect(-300, y, 600, 700);
      x.strokeStyle = INK;
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(-300, y);
      x.lineTo(300, y);
      x.stroke();
      x.lineWidth = 2;
      x.textAlign = 'left';
      for (let d = -80; d <= 80; d += 10)
        if (d) {
          const q = y - rad(d) * k,
            w = d % 20 ? 20 : 40;
          x.beginPath();
          x.moveTo(-w, q);
          x.lineTo(w, q);
          x.stroke();
          if (!(d % 20)) t(String(Math.abs(d)), w + 6, q + 7, 18, INK);
        }
      x.restore();
      x.strokeStyle = 'rgba(244,236,226,.35)';
      x.lineWidth = 3;
      x.beginPath();
      x.arc(cx, cy, R + 2, 0, 7);
      x.stroke();
      x.strokeStyle = HOT;
      x.lineWidth = 5;
      x.beginPath();
      x.moveTo(cx - 62, cy);
      x.lineTo(cx - 24, cy);
      x.lineTo(cx, cy + 16);
      x.lineTo(cx + 24, cy);
      x.lineTo(cx + 62, cy);
      x.stroke();
      t('Speed', 334, 74, 21, DIM);
      t(p.speed, 334, 112, p.speed.length > 6 ? 26 : 34, INK, 'left', true);
      t(p.unit, 334, 138, 17, DIM);
      t(p.altName, 334, 190, 21, DIM);
      t(p.alt, 334, 226, p.alt.length > 9 ? 20 : 25, INK, 'left', true);
      t('Heading', 334, 278, 21, DIM);
      t(`${Math.round(head)}°`, 334, 314, 30, INK, 'left', true);
      t(`Load ${p.g.toFixed(1)} g`, cx, 372, 21, p.g > 2.5 ? HOT : DIM, 'center');
    }
    // Middle: map of what lies ahead
    {
      const cx = S + 256,
        cy = 206,
        R = 158;
      x.strokeStyle = 'rgba(127,196,220,.28)';
      x.lineWidth = 2;
      for (const k of [1, 0.66, 0.33]) {
        x.beginPath();
        x.arc(cx, cy, R * k, 0, 7);
        x.stroke();
      }
      x.beginPath();
      x.moveTo(cx - R, cy);
      x.lineTo(cx + R, cy);
      x.moveTo(cx, cy - R);
      x.lineTo(cx, cy + R);
      x.stroke();
      const a = time * 1.1,
        g = x.createConicGradient(a, cx, cy);
      g.addColorStop(0, 'rgba(127,196,220,0)');
      g.addColorStop(0.86, 'rgba(127,196,220,0)');
      g.addColorStop(1, 'rgba(127,196,220,.30)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(cx, cy, R, 0, 7);
      x.fill();
      for (const b of p.blips) {
        x.fillStyle = b.c;
        x.beginPath();
        x.arc(cx + b.x * R, cy + b.y * R, b.r, 0, 7);
        x.fill();
      }
      x.fillStyle = HOT;
      x.beginPath();
      x.moveTo(cx, cy - 12);
      x.lineTo(cx + 9, cy + 10);
      x.lineTo(cx - 9, cy + 10);
      x.fill();
      t(p.near, cx, 30, 23, INK, 'center');
      t(p.target, cx, 390, 21, HOT, 'center');
    }
    // Right: engine and cabin
    {
      const X = S * 2;
      t('Engine', X + 34, 48, 23, INK);
      x.fillStyle = 'rgba(244,236,226,.12)';
      x.fillRect(X + 34, 66, 440, 26);
      const g = x.createLinearGradient(X + 34, 0, X + 474, 0);
      g.addColorStop(0, '#c9622a');
      g.addColorStop(1, '#ffc58f');
      x.fillStyle = g;
      x.fillRect(X + 34, 66, 440 * Math.min(1, p.throttle), 26);
      t(`${Math.round(p.throttle * 100)}%`, X + 474, 48, 23, INK, 'right', true);
      x.strokeStyle = HOT;
      x.lineWidth = 3;
      x.beginPath();
      for (let i = 0; i <= 110; i++) {
        const v =
          p.throttle * (Math.sin(i * 0.9 + time * 9) * 0.5 + Math.sin(i * 0.37 - time * 13) * 0.5) * 22 +
          Math.sin(i * 0.2 + time * 2) * 2;
        if (i) x.lineTo(X + 34 + i * 4, 140 + v);
        else x.moveTo(X + 34, 140 + v);
      }
      x.stroke();
      const rows: [string, string, string][] = [
        ['Cabin air', '101 kPa', COOL],
        ['Cabin', '21 °C', COOL],
        ['Suit oxygen', `${(98.4 - (time % 600) * 0.004).toFixed(1)}%`, COOL],
      ];
      rows.forEach(([a, b, c], i) => {
        t(a, X + 34, 212 + i * 40, 22, DIM);
        t(b, X + 474, 212 + i * 40, 22, c, 'right', true);
      });
      x.fillStyle = 'rgba(240,160,104,.14)';
      x.fillRect(X + 34, 318, 440, 52);
      t(p.note, X + 254, 352, 22, HOT, 'center');
    }
    this.tex.needsUpdate = true;
  }
}

export type Outside = Parameters<Cockpit['update']>[2];

/** The realistic cabin: a modelled flight deck, lit by its own lamps and by the Sun through real window openings. */
export class FlightDeck extends Cockpit {
  ready = false;
  protected asked?: Promise<void>;
  private skins: THREE.MeshStandardMaterial[] = [];
  private bright: number[] = [];
  private led!: THREE.MeshStandardMaterial;
  private q0!: THREE.Quaternion;
  private q1!: THREE.Quaternion;
  protected lean = new THREE.Vector2();
  protected pull = 0;
  protected look = new THREE.Vector2();
  protected sway = new THREE.Vector3();
  protected sit = new THREE.Vector3();
  private reflect?: THREE.Texture;
  protected build() {
    /* loaded later */
  }
  load(renderer: THREE.WebGLRenderer) {
    return (this.asked ??= (async () => {
      const [root, panels, shell] = await Promise.all([
        model('deck/deck'),
        skin('deck/Panels', DECK_LIGHT.Panels),
        skin('deck/Shell', DECK_LIGHT.Shell),
      ]);
      this.tex.flipY = false;
      this.led = new THREE.MeshStandardMaterial({ color: 0, emissive: 0xffdcb0, emissiveIntensity: 3 });
      const glass = new THREE.MeshStandardMaterial({
        color: 0x050607,
        roughness: 0.16,
        emissive: 0xffffff,
        emissiveMap: this.tex,
        emissiveIntensity: 1.15,
      });
      const loose = new Set<THREE.MeshStandardMaterial>();
      dress(root, (n, old) =>
        n === 'Panels_paint'
          ? panels.paint
          : n === 'Panels_metal'
            ? panels.metal
            : n === 'Shell_paint'
              ? shell.paint
              : n === 'Shell_metal'
                ? shell.metal
                : n.includes('_emit')
                  ? this.led
                  : (loose.add(old), null),
      );
      const screens = root.getObjectByName('Screens') as THREE.Mesh;
      screens.material = glass;
      screens.castShadow = false;
      const uv = screens.geometry.getAttribute('uv1');
      if (uv) screens.geometry.setAttribute('uv', uv);
      (root.getObjectByName('Led') as THREE.Mesh).castShadow = false;
      this.stick = root.getObjectByName('Stick')!;
      this.lever = root.getObjectByName('Lever')!;
      this.q0 = this.stick.quaternion.clone();
      this.q1 = this.lever.quaternion.clone();
      this.skins = [panels.paint, panels.metal, shell.paint, shell.metal, ...loose];
      this.bright = this.skins.map((m) => m.lightMapIntensity);
      this.scene.add(root);
      this.scene.remove(this.glow);
      // The cabin mirrored in its own glass and metal
      const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }),
        cube = new THREE.CubeCamera(0.03, 12, rt);
      cube.position.set(0, 0.1, -0.1);
      this.sun.visible = false;
      this.fill.intensity = 0.4;
      const was = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;
      cube.update(renderer, this.scene);
      renderer.toneMapping = was;
      this.sun.visible = true;
      const pm = new THREE.PMREMGenerator(renderer);
      this.reflect = pm.fromCubemap(rt.texture).texture;
      pm.dispose();
      rt.dispose();
      this.scene.environment = this.reflect;
      this.furnish();
      this.openings(renderer);
      this.ready = true;
    })());
  }
  /** The back of the cabin, seen when you turn round: the hatch, and a small knitted Saturn that floats once you are in space. */
  private plush = new THREE.Group();
  private plushP = new THREE.Vector3(0.42, 0.2, -0.38);
  private plushV = new THREE.Vector3(0.01, 0.006, 0);
  protected furnish() {
    const grey = new THREE.MeshStandardMaterial({ color: 0x8b8f92, roughness: 0.55, metalness: 0.35 }),
      pale = new THREE.MeshStandardMaterial({ color: 0xc9c5ba, roughness: 0.8 }),
      warn = new THREE.MeshStandardMaterial({ color: 0xd98a1c, roughness: 0.6 }),
      dark = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.4 });
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 0, 1));
    this.scene.updateMatrixWorld(true);
    const hit = ray.intersectObjects(this.scene.children, true)[0],
      z = (hit?.distance ?? 1) - 0.005,
      h = new THREE.Group();
    h.position.set(0, 0.05, z);
    h.rotation.y = Math.PI;
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, d = 0) => {
        const q = new THREE.Mesh(g, m);
        q.position.set(x, y, d);
        h.add(q);
        return q;
      },
      turn = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);
    add(new THREE.TorusGeometry(0.4, 0.034, 18, 72), grey);
    add(turn(new THREE.CylinderGeometry(0.385, 0.385, 0.03, 64)), pale);
    add(new THREE.TorusGeometry(0.3, 0.007, 10, 64), grey, 0, 0, 0.018);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.2832;
      add(
        turn(new THREE.CylinderGeometry(0.0115, 0.0115, 0.02, 6)),
        grey,
        Math.cos(a) * 0.4,
        Math.sin(a) * 0.4,
        0.034,
      );
    }
    add(new THREE.TorusGeometry(0.105, 0.0105, 12, 48), warn, 0, 0, 0.075);
    add(turn(new THREE.CylinderGeometry(0.03, 0.036, 0.075, 24)), grey, 0, 0, 0.04);
    for (let i = 0; i < 3; i++) {
      const s = add(new THREE.BoxGeometry(0.2, 0.013, 0.012), grey, 0, 0, 0.075);
      s.rotation.z = (i / 3) * Math.PI;
    }
    add(turn(new THREE.CylinderGeometry(0.052, 0.052, 0.012, 32)), dark, 0, 0.215, 0.02);
    add(new THREE.TorusGeometry(0.054, 0.009, 10, 36), grey, 0, 0.215, 0.026);
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 96;
    const x = cv.getContext('2d')!;
    x.fillStyle = '#c8452b';
    x.fillRect(0, 0, 512, 96);
    x.fillStyle = '#fff';
    x.font = '600 44px sans-serif';
    x.textAlign = 'center';
    x.fillText('AIRLOCK · CHECK PRESSURE', 256, 63, 480);
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    add(
      new THREE.PlaneGeometry(0.3, 0.056),
      new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }),
      0,
      -0.215,
      0.019,
    );
    this.scene.add(h);
    const wool = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 1 }),
      ball = new THREE.SphereGeometry(0.042, 40, 28),
      p = ball.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.03 * Math.abs(Math.sin(i * 1.57)) * Math.sin(p.getY(i) * 900);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    ball.computeVertexNormals();
    this.plush.add(new THREE.Mesh(ball, wool(0xd9b679)));
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.068, 0.0085, 8, 56).scale(1, 1, 0.45),
      wool(0xb7694a),
    );
    ring.rotation.x = 1.25;
    this.plush.add(ring);
    this.plush.traverse((o) => {
      o.castShadow = o.receiveShadow = true;
    });
    this.scene.add(this.plush);
  }
  /** Drifts, and touches the walls of the cabin softly. */
  protected play(dt: number, g: number) {
    const p = this.plushP,
      v = this.plushV,
      d = Math.min(dt, 0.05);
    v.z += g * 0.25 * d;
    v.y -= Math.max(0, g - 0.5) * 2.4 * d;
    v.multiplyScalar(Math.exp(-d * 0.12));
    p.addScaledVector(v, d);
    const L: [number, number][] = [
      [-0.5, 0.5],
      [-0.16, 0.42],
      [-0.5, 0.5],
    ];
    (['x', 'y', 'z'] as const).forEach((k, i) => {
      const [a, b] = L[i];
      if (p[k] < a) {
        p[k] = a;
        v[k] = Math.abs(v[k]) * 0.6;
      }
      if (p[k] > b) {
        p[k] = b;
        v[k] = -Math.abs(v[k]) * 0.6;
      }
    });
    if (g < 0.4 && v.length() < 0.012)
      v.add(V3.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.02));
    const away = V3.copy(p)
        .sub(this.camera.position)
        .setZ(p.z - this.camera.position.z),
      q = away.length();
    if (q < 0.26) v.addScaledVector(away.divideScalar(q || 1), d * 0.5);
    this.plush.position.copy(p);
    this.plush.rotation.x += v.z * d * 5 + d * 0.1;
    this.plush.rotation.y += v.x * d * 6 + d * 0.16;
  }
  // Which way is there a window? Needed so that names are not written on the walls.
  private views: { cam: THREE.PerspectiveCamera; px: Uint8Array }[] = [];
  protected openings(r: THREE.WebGLRenderer) {
    const n = 96,
      rt = new THREE.WebGLRenderTarget(n, n),
      a = r.getClearAlpha();
    r.setClearAlpha(0);
    this.plush.visible = false;
    const dirs: [number, number, number][] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    for (const d of dirs) {
      const cam = new THREE.PerspectiveCamera(90, 1, 0.02, 20);
      cam.position.set(0, 0.17, 0);
      if (d[1]) cam.up.set(0, 0, 1);
      cam.lookAt(d[0], 0.17 + d[1], d[2]);
      cam.updateMatrixWorld();
      r.setRenderTarget(rt);
      r.clear();
      r.render(this.scene, cam);
      const px = new Uint8Array(n * n * 4);
      r.readRenderTargetPixels(rt, 0, 0, n, n, px);
      this.views.push({ cam, px });
    }
    r.setRenderTarget(null);
    r.setClearAlpha(a);
    rt.dispose();
    this.plush.visible = true;
  }
  /** Can the pilot see out in this direction, given as the ship sees it? */
  open(d: THREE.Vector3) {
    for (const { cam, px } of this.views) {
      V3.copy(d).transformDirection(cam.matrixWorldInverse);
      const z = -V3.z;
      if (z <= 0 || Math.abs(V3.x) > z || Math.abs(V3.y) > z) continue;
      const i = Math.min(95, Math.floor(((V3.x / z) * 0.5 + 0.5) * 96)),
        j = Math.min(95, Math.floor(((V3.y / z) * 0.5 + 0.5) * 96));
      return px[(j * 96 + i) * 4 + 3] < 128;
    }
    return true;
  }
  /** The pad above the screens hides their upper edge, so everything sits a little lower. */
  protected paint(p: Panel, time: number) {
    const x = this.cv.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#0a0d10';
    x.fillRect(0, 0, 1536, 400);
    x.setTransform(1, 0, 0, 0.9, 0, 38);
    super.paint(p, time);
  }
  update(dt: number, time: number, o: Outside, panel: Panel) {
    const c = this.camera,
      e = 1 - Math.exp(-dt * 6),
      ex = o.exposure;
    c.aspect = o.aspect;
    c.fov = o.aspect < 1 ? 86 : 70;
    c.updateProjectionMatrix();
    this.lean.lerp(o.steer, e);
    this.pull += (o.throttle - this.pull) * e;
    this.look.lerp(o.head, e);
    // The head moves with the load and with every turn, and the ship trembles.
    const sh = o.shake;
    this.sway.lerp(V3.set(-this.lean.y * 0.022, -Math.min(o.g, 3) * 0.004, Math.min(o.g, 3) * 0.018), e);
    if (o.seat) this.sit.copy(o.seat);
    else this.sit.set(0, 0, 0);
    c.position
      .set(
        Math.sin(time * 41) * 0.0022 * sh + this.sway.x,
        0.17 + Math.sin(time * 53) * 0.0026 * sh + Math.sin(time * 0.9) * 0.0016 + this.sway.y,
        this.sway.z,
      )
      .add(this.sit);
    c.rotation.set(
      this.look.y - 0.24 + Math.sin(time * 47) * 0.0012 * sh - this.lean.x * 0.012,
      this.look.x,
      -this.lean.y * 0.02,
      'YXZ',
    );
    this.sun.position.copy(o.sun).multiplyScalar(4);
    this.sun.intensity = o.power / ex;
    this.fill.intensity = (0.05 + o.ambient * 1.5) / ex;
    this.scene.environmentIntensity = 1.5 / ex;
    this.play(dt, o.g);
    this.skins.forEach((m, i) => {
      m.lightMapIntensity = (this.bright[i] * 2.1) / ex;
    });
    this.led.emissiveIntensity = 3 / ex;
    this.stick.quaternion
      .copy(this.q0)
      .multiply(Q.setFromEuler(E.set(this.lean.x * 0.24, 0, this.lean.y * 0.26)));
    this.lever.quaternion.copy(this.q1).multiply(Q.setFromEuler(E.set(0.42 - this.pull * 0.84, 0, 0)));
    if (time - this.drawn > 0.09 || time < this.drawn) {
      this.drawn = time;
      this.paint(panel, time);
    }
  }
}
const V3 = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  E = new THREE.Euler();
const DECK_LIGHT = { Panels: 1, Shell: 1 };
