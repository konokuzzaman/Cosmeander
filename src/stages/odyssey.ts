import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { Sky } from '../lib/sky';
import { bodyRotation, daysSinceJ2000, planetPosition } from '../lib/astro';
import { PLANETS } from '../data/bodies';
import { FLIGHTS, type Flight, type Leg } from '../data/flights';
import { KMS, fall } from '../lib/orbits';

const { clamp, lerp } = THREE.MathUtils,
  V = () => new THREE.Vector3(),
  J0 = Date.UTC(2000, 0, 1, 12);
export const dayOf = (s: string) => daysSinceJ2000(Date.parse(s.length > 10 ? s : `${s}T12:00:00Z`)),
  msOf = (d: number) => J0 + d * 864e5;
const LINE_V = /* glsl */ `attribute vec3 q; attribute float side,t; uniform vec3 uCam; uniform float uW,uAsp; varying float vT,vS; void main(){ vT=t; vS=side; vec4 a=projectionMatrix*viewMatrix*vec4(position-uCam,1.), b=projectionMatrix*viewMatrix*vec4(q-uCam,1.); vec2 d=b.xy/max(abs(b.w),1e-6)*sign(b.w)-a.xy/max(abs(a.w),1e-6)*sign(a.w); d.x*=uAsp; d=length(d)>1e-7?normalize(d):vec2(1.,0.); vec2 n=vec2(-d.y/uAsp,d.x); a.xy+=n*side*uW*a.w; gl_Position=a; }`;
interface Track {
  f: Flight;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  from: number;
  to: number;
  dot: THREE.Vector3;
}

/** Follows real spacecraft along their real paths. */
export class Odyssey implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, 1, 0.001, 900);
  exposure = 1;
  bloom = 0.5;
  tone = 0.2;
  overlay = null;
  px = 1;
  flight: Flight = FLIGHTS[1];
  fleet = false;
  day = 0;
  playing = true;
  speed = 1;
  s = 0;
  onLeave: () => void = () => {};
  onMark: (i: number) => void = () => {};
  mine: Flight | null = null;
  at = V();
  vel = 0;
  toSun = 0;
  toEarth = 0;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  from = 0;
  to = 1;
  graph: number[] = [];
  markAt: number[] = [];
  private sky = new Sky();
  private yaw = 0.6;
  private pitch = 0.75;
  private zoom = 1;
  private zoomT = 1;
  private yawV = 0;
  private pitchV = 0;
  private tracks: Track[] = [];
  private balls: {
    id: string;
    mesh: THREE.Mesh;
    pos: THREE.Vector3;
    mat: THREE.ShaderMaterial;
    ring?: THREE.Mesh;
  }[] = [];
  private orbits: { id: string; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  private sun: THREE.Mesh;
  private craft: THREE.Mesh;
  private table: number[] = [];
  private cam = V();
  private seenMark = -1;
  private center = V();
  private wide = 0;
  private loaded = false;
  private trail: THREE.Points;
  constructor() {
    this.scene.add(this.sky);
    this.sky.scale.setScalar(400);
    this.sky.uniforms.uGain.value = 0.75;
    const bill = (frag: string, u: Record<string, THREE.IUniform> = {}) =>
      new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uT: { value: 0 }, ...u },
          vertexShader: `varying vec2 vP; void main(){ vP=position.xy; vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); gl_Position=projectionMatrix*(c+vec4(position.xy*length(modelMatrix[0].xyz),0.,0.)); }`,
          fragmentShader: `varying vec2 vP; uniform float uT; ${frag}`,
        }),
      );
    this.sun = bill(
      `void main(){ float r=length(vP)*9.; if(r>9.) discard; vec3 c=vec3(1.,.86,.62)*(smoothstep(1.08,.92,r)*5.+exp(-(r-.6)*1.2)*.9+.05/(r*.12+.05)*smoothstep(9.,3.,r)*.35); gl_FragColor=vec4(c,1.); }`,
    );
    this.craft = bill(
      `uniform vec3 uC; void main(){ float r=length(vP); if(r>1.) discard; float w=fract(uT*.7); float ring=exp(-pow((r-w)*18.,2.))*(1.-w)*.8, cross=max(exp(-abs(vP.x)*70.)*exp(-abs(vP.y)*5.),exp(-abs(vP.y)*70.)*exp(-abs(vP.x)*5.)); gl_FragColor=vec4(uC*(ring+cross*.7)+vec3(1.)*exp(-r*r*160.)*5.,1.); }`,
      { uC: { value: new THREE.Color('#fff') } },
    );
    this.sun.frustumCulled = this.craft.frustumCulled = false;
    this.craft.renderOrder = 8;
    this.scene.add(this.sun, this.craft);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(60), 3));
    this.trail = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uPx: { value: 1 } },
        vertexShader: `attribute vec3 color; varying vec3 vC; uniform float uPx; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_PointSize=15.*uPx; }`,
        fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4((vC*exp(-r*3.)+vec3(1.)*exp(-r*r*40.)*2.)*step(r,1.),1.); }`,
      }),
    );
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 9;
    this.scene.add(this.trail);
  }
  private line(pts: { p: THREE.Vector3; t: number }[], color: string, w: number) {
    const n = pts.length,
      P = new Float32Array(n * 6),
      Q = new Float32Array(n * 6),
      S = new Float32Array(n * 2),
      T = new Float32Array(n * 2),
      I: number[] = [];
    for (let i = 0; i < n; i++) {
      const a = pts[i].p,
        b =
          i < n - 1
            ? pts[i + 1].p
            : a
                .clone()
                .multiplyScalar(2)
                .sub(pts[i - 1].p);
      for (let k = 0; k < 2; k++) {
        P.set([a.x, a.y, a.z], (i * 2 + k) * 3);
        Q.set([b.x, b.y, b.z], (i * 2 + k) * 3);
        S[i * 2 + k] = k * 2 - 1;
        T[i * 2 + k] = pts[i].t;
      }
      if (i < n - 1) {
        const o = i * 2;
        I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('q', new THREE.BufferAttribute(Q, 3));
    g.setAttribute('side', new THREE.BufferAttribute(S, 1));
    g.setAttribute('t', new THREE.BufferAttribute(T, 1));
    g.setIndex(I);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCam: { value: this.cam },
        uW: { value: w },
        uAsp: { value: 1 },
        uC: { value: new THREE.Color(color) },
        uNow: { value: 0 },
        uK: { value: 1 },
        uAhead: { value: 0.28 },
      },
      vertexShader: LINE_V,
      fragmentShader: `varying float vT,vS; uniform vec3 uC; uniform float uNow,uK,uAhead; void main(){ float e=exp(-vS*vS*4.); float past=step(vT,uNow); gl_FragColor=vec4(uC*e*uK*mix(uAhead,1.35,past),1.); }`,
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    this.scene.add(m);
    return { mesh: m, mat };
  }
  private build() {
    // planets with their real faces
    if (this.loaded) return;
    this.loaded = true;
    const T = new THREE.TextureLoader(),
      ball = new THREE.SphereGeometry(1, 48, 32);
    for (const p of PLANETS) {
      const t = p.tex ? T.load(`./textures/${p.tex}.jpg`) : null;
      if (t) t.colorSpace = THREE.SRGBColorSpace;
      const mat = new THREE.ShaderMaterial({
          uniforms: { t: { value: t }, uV: { value: t ? 0 : 1 }, uL: { value: V() } },
          vertexShader: `varying vec2 vU; varying vec3 vN; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec2 vU; varying vec3 vN; uniform sampler2D t; uniform vec3 uL; uniform float uV; void main(){ vec3 c=uV>.5?vec3(.95,.82,.55):texture2D(t,vU).rgb; gl_FragColor=vec4(c*(.10+1.7*smoothstep(-.1,1.,dot(normalize(vN),uL))),1.); }`,
        }),
        mesh = new THREE.Mesh(ball, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      this.scene.add(mesh);
      let ring: THREE.Mesh | undefined;
      if (p.id === 'saturn') {
        const g = new THREE.RingGeometry(1.24, 2.27, 96, 1);
        g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position,
          uv = g.attributes.uv;
        for (let i = 0; i < pos.count; i++)
          uv.setXY(i, (Math.hypot(pos.getX(i), pos.getZ(i)) - 1.24) / 1.03, 0.5);
        const rt = T.load('./textures/saturn_ring.png');
        rt.colorSpace = THREE.SRGBColorSpace;
        ring = new THREE.Mesh(
          g,
          new THREE.MeshBasicMaterial({
            map: rt,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.frustumCulled = false;
        ring.renderOrder = 5;
        this.scene.add(ring);
      }
      this.balls.push({ id: p.id, mesh, pos: V(), mat, ring });
    }
  }
  static path(f: Flight, d: number) {
    let L: Leg = f.legs[0];
    for (const l of f.legs) if (l[0] <= d) L = l;
    const q = fall([L[1] / 1e4, L[2] / 1e4, L[3] / 1e4], [L[4] / 1e6, L[5] / 1e6, L[6] / 1e6], d - L[0]);
    return {
      p: new THREE.Vector3(q.r[0], q.r[2], -q.r[1]),
      v: Math.hypot(...q.v) * KMS,
      r: Math.hypot(...q.r),
    };
  }
  open(id: string, own?: Flight) {
    this.build();
    for (const t of this.tracks) {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
      t.mat.dispose();
    }
    for (const o of this.orbits) {
      this.scene.remove(o.mesh);
      o.mesh.geometry.dispose();
      o.mat.dispose();
    }
    this.tracks = [];
    this.orbits = [];
    if (own) this.mine = own;
    this.fleet = id === 'fleet';
    this.flight = this.fleet
      ? FLIGHTS[1]
      : id === 'mine' && this.mine
        ? this.mine
        : FLIGHTS.find((f) => f.id === id)!;
    for (const f of this.fleet ? FLIGHTS : [this.flight]) {
      const a = dayOf(f.marks[0][0]),
        b = dayOf(f.end),
        pts: { p: THREE.Vector3; t: number }[] = [];
      let d = a;
      for (let i = 0; i < 6000 && d < b; i++) {
        const q = Odyssey.path(f, d);
        pts.push({ p: q.p, t: d });
        let n = d + clamp(1.7 * q.r ** 1.5, 0.25, 60);
        for (const l of f.legs) if (l[0] > d + 0.01 && l[0] < n) n = l[0];
        d = n;
      }
      pts.push({ p: Odyssey.path(f, b).p, t: b });
      this.tracks.push({ f, ...this.line(pts, f.color, 0.0042), from: a, to: b, dot: V() });
    }
    this.from = this.fleet ? dayOf('1972-03-01') : this.tracks[0].from;
    this.to = this.fleet ? dayOf('2027-01-01') : this.tracks[0].to;
    const far = this.fleet
      ? 40
      : Math.max(...this.flight.marks.map((m) => Odyssey.path(this.flight, dayOf(m[0])).r));
    for (const p of PLANETS) {
      const n = 360,
        T = 365.25 * p.el[0] ** 1.5;
      if (p.el[0] > far * 2.2 + 0.8) continue;
      const pts = Array.from({ length: n + 1 }, (_, i) => ({
        p: planetPosition(p.el, [0, 0, 0, (36525 / T) * 360, 0, 0], J0 + (i / n) * T * 864e5, V()),
        t: -1e9,
      }));
      this.orbits.push({ id: p.id, ...this.line(pts, p.color, 0.0016) });
    }
    // The clock runs faster far from the Sun, where little happens
    this.table = [0];
    this.graph = [];
    const N = 600;
    for (let i = 0; i <= N; i++) {
      const d = lerp(this.from, this.to, i / N),
        q = this.fleet ? { r: 5, v: 0 } : Odyssey.path(this.flight, d);
      this.graph.push(q.v);
      if (i) this.table.push(this.table[i - 1] + 1 / (1.2 + q.r) ** 0.9);
    }
    const top = this.table[N];
    this.table = this.table.map((x) => x / top);
    this.markAt = this.fleet ? [] : this.flight.marks.map((m) => this.sOf(dayOf(m[0])));
    this.s = 0;
    this.seenMark = -1;
    this.playing = true;
    this.zoom = 2.4;
    this.zoomT = 1;
    this.wide = this.fleet ? 1 : 0;
    this.pitch = this.fleet ? 1 : 0.75;
    (this.craft.material as THREE.ShaderMaterial).uniforms.uC.value.set(this.flight.color);
    this.step(0);
  }
  private sOf(d: number) {
    const x = clamp((d - this.from) / (this.to - this.from), 0, 1) * 600,
      i = Math.min(599, Math.floor(x));
    return lerp(this.table[i], this.table[i + 1], x - i);
  }
  private dOf(s: number) {
    let lo = 0,
      hi = 600;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (this.table[m] <= s) lo = m;
      else hi = m;
    }
    return lerp(
      this.from,
      this.to,
      (lo + (s - this.table[lo]) / (this.table[hi] - this.table[lo] || 1)) / 600,
    );
  }
  seek(s: number) {
    this.s = clamp(s, 0, 1);
    this.seenMark = -2;
    this.step(0);
  }
  toMark(i: number) {
    this.s = clamp(this.markAt[i] + 0.0005, 0, 1);
    this.seenMark = i - 1;
    this.step(0);
  }
  toggleWide() {
    this.wide = this.wide > 0.5 ? 0 : 1;
    return this.wide;
  }
  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.0011;
    this.pitchV += dy * 0.0009;
  }
  wheel(d: number) {
    this.zoomT = clamp(this.zoomT * Math.exp(d * 0.0011), 0.02, 5);
    if (this.zoomT > 4.9 && d > 0) {
      this.zoomT = 4;
      this.onLeave();
    }
  }
  private step(dt: number) {
    if (this.playing) {
      let k = 1;
      for (const m of this.markAt) k = Math.min(k, 0.22 + Math.abs(this.s - m) * 34);
      const before = this.s;
      this.s = Math.min(1, this.s + (dt / (this.fleet ? 60 : 62)) * k * this.speed);
      if (this.s >= 1 && before < 1) this.playing = false;
    }
    this.day = this.dOf(this.s);
    let i = -1;
    this.markAt.forEach((m, j) => {
      if (this.s >= m - 1e-5) i = j;
    });
    if (i !== this.seenMark) {
      this.seenMark = i;
      if (i >= 0) this.onMark(i);
    }
    const q = Odyssey.path(this.flight, this.day);
    this.at.copy(q.p);
    this.vel = q.v;
    this.toSun = q.r;
    for (const b of this.balls) {
      const p = PLANETS.find((x) => x.id === b.id)!;
      planetPosition(p.el, p.rate, msOf(this.day), b.pos);
    }
    this.toEarth = this.balls.find((b) => b.id === 'earth')!.pos.distanceTo(this.at);
  }
  update(dt: number, time: number) {
    this.step(dt);
    const has = (c: string) => (this.keys.has(c) ? 1 : 0);
    this.yawV += (has('KeyA') - has('KeyD') - this.stick.x) * dt * 0.05;
    this.pitchV += (has('KeyW') - has('KeyS') - this.stick.y) * dt * 0.04;
    this.yaw += this.yawV * 6 * dt * 60 * 0.16 + dt * 0.018;
    this.pitch = clamp(this.pitch + this.pitchV * dt * 60, -1.45, 1.45);
    const damp = Math.exp(-dt * 5);
    this.yawV *= damp;
    this.pitchV *= damp;
    this.zoom = Math.exp(lerp(Math.log(this.zoom), Math.log(this.zoomT), 1 - Math.exp(-dt * 2.4)));
    const w = this.wide,
      reach = this.fleet ? 34 : Math.max(this.toSun, 0.9),
      dist = reach * lerp(1.5, 2.3, w) * this.zoom,
      want = this.at.clone().multiplyScalar((1 - w) * clamp(1.15 - this.zoom * 0.45, 0, 1));
    this.center.lerp(want, 1 - Math.exp(-dt * 6));
    if (dt === 0 || this.center.distanceTo(want) > reach * 3) this.center.copy(want);
    this.cam
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .multiplyScalar(dist)
      .add(this.center);
    const c = this.camera;
    c.position.set(0, 0, 0);
    c.lookAt(this.center.clone().sub(this.cam));
    c.near = dist * 0.004;
    c.far = Math.max(dist * 12, 900);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.sky.uniforms.uPx.value = this.px;
    const place = (o: THREE.Object3D, p: THREE.Vector3) => o.position.copy(p).sub(this.cam);
    place(this.sun, V());
    const sd = this.cam.length();
    this.sun.scale.setScalar(clamp(sd * 0.012, 0.004, 9) * 9);
    const S: Record<string, number> = {
      mercury: 0.6,
      venus: 0.85,
      earth: 0.9,
      mars: 0.7,
      jupiter: 1.7,
      saturn: 1.4,
      uranus: 1.15,
      neptune: 1.15,
      pluto: 0.5,
    };
    for (const b of this.balls) {
      const d = b.pos.distanceTo(this.cam),
        p = PLANETS.find((x) => x.id === b.id)!,
        r = Math.min(d * 0.0085, p.el[0] * 0.05) * S[b.id],
        o = this.orbits.some((q) => q.id === b.id);
      b.mesh.visible = o;
      if (b.ring) b.ring.visible = o;
      place(b.mesh, b.pos);
      b.mesh.scale.setScalar(r);
      b.mesh.quaternion.setFromRotationMatrix(bodyRotation(p.pole, [p.w[0], 0], 0, new THREE.Matrix4()));
      b.mesh.rotateY(time * 0.25);
      b.mat.uniforms.uL.value.copy(b.pos).negate().normalize();
      if (b.ring) {
        place(b.ring, b.pos);
        b.ring.scale.setScalar(r);
        b.ring.quaternion.copy(b.mesh.quaternion);
      }
    }
    for (const l of [...this.orbits, ...this.tracks]) {
      l.mat.uniforms.uAsp.value = c.aspect;
    }
    for (const o of this.orbits) {
      o.mat.uniforms.uNow.value = 1;
      o.mat.uniforms.uK.value = 0.34;
    }
    place(this.craft, this.at);
    this.craft.visible = !this.fleet;
    this.craft.scale.setScalar(this.at.distanceTo(this.cam) * 0.045);
    (this.craft.material as THREE.ShaderMaterial).uniforms.uT.value = time;
    const pos = this.trail.geometry.attributes.position as THREE.BufferAttribute,
      col = this.trail.geometry.attributes.color as THREE.BufferAttribute,
      C = new THREE.Color();
    this.trail.visible = this.fleet;
    for (let i = 0; i < 20; i++) col.setXYZ(i, 0, 0, 0);
    this.tracks.forEach((t, i) => {
      t.mat.uniforms.uNow.value = this.day;
      t.mat.uniforms.uAhead.value = this.fleet ? 0 : 0.26;
      t.mat.uniforms.uK.value = this.fleet ? 0.8 : 1;
      if (!this.fleet) return;
      const on = this.day >= t.from;
      t.dot.copy(Odyssey.path(t.f, Math.min(this.day, t.to)).p);
      pos.setXYZ(i, t.dot.x - this.cam.x, t.dot.y - this.cam.y, t.dot.z - this.cam.z);
      C.set(t.f.color);
      if (on) col.setXYZ(i, C.r, C.g, C.b);
    });
    pos.needsUpdate = col.needsUpdate = true;
    (this.trail.material as THREE.ShaderMaterial).uniforms.uPx.value = this.px;
  }
  /** Names to write on the screen. */
  tags(): { id: string; text: string; x: number; y: number; on: boolean; color?: string }[] {
    const out: ReturnType<Odyssey['tags']> = [],
      put = (id: string, text: string, p: THREE.Vector3, on: boolean, color?: string) => {
        const v = p.clone().sub(this.cam).project(this.camera);
        out.push({
          id,
          text,
          x: (v.x * 0.5 + 0.5) * innerWidth,
          y: (0.5 - v.y * 0.5) * innerHeight,
          on: on && v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1,
          color,
        });
      };
    for (const b of this.balls) {
      const near = b.id !== 'earth' && b.pos.length() < this.cam.distanceTo(this.center) * 0.05;
      put(b.id, PLANETS.find((p) => p.id === b.id)!.name, b.pos, b.mesh.visible && !near);
    }
    if (this.fleet) for (const t of this.tracks) put(t.f.id, t.f.name, t.dot, this.day >= t.from, t.f.color);
    else put('craft', this.flight.name, this.at, true, this.flight.color);
    return out;
  }
}
