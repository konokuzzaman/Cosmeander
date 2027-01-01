import * as THREE from 'three';
import { choose, h, pushes, slider, type Play, type PlayUi } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';
import { billows } from '../surface/clouds';
import { Splash } from '../lib/splash';
import { airplane, Trail, type Airplane } from '../lib/airplane';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Land = 'coast' | 'alps' | 'delta' | 'desert';
type Sky = 'fair' | 'towers' | 'sea' | 'clear' | 'rain' | 'storm';
const LANDS: Record<Land, { name: string; line: string; k: number }> = {
  coast: { name: 'Islands', line: 'Green hills, beaches and a warm sea', k: 0 },
  alps: {
    name: 'High mountains',
    line: 'Peaks of more than 5,000 metres that stand out of the clouds',
    k: 1,
  },
  delta: { name: 'River land', line: 'Rice fields, villages and wide rivers, as in Bengal', k: 2 },
  desert: { name: 'Desert', line: 'Dunes and red table mountains', k: 3 },
};
/** Cover, how high the clouds tower, their lowest and highest point in km, rain, thunder, thin ice clouds above, haze. */
const SKIES: Record<
  Sky,
  { name: string; line: string; v: [number, number, number, number, number, number, number, number] }
> = {
  fair: {
    name: 'Fair weather',
    line: 'Cumulus: warm air rises, cools, and its water turns into droplets.',
    v: [0.44, 0.42, 1.2, 3.3, 0, 0, 0.35, 0.5],
  },
  towers: {
    name: 'Towers',
    line: 'Cumulus congestus. In the middle the air rises at ten metres a second.',
    v: [0.6, 1, 1.0, 6.4, 0, 0, 0.5, 0.6],
  },
  sea: {
    name: 'Sea of clouds',
    line: 'A layer of stratocumulus. From above it looks like snow.',
    v: [0.86, 0.3, 1.1, 2.3, 0, 0, 0.3, 0.4],
  },
  clear: {
    name: 'Clear, with feathers',
    line: 'Cirrus: ice crystals ten kilometres up, combed by the wind.',
    v: [0.1, 0.2, 1.4, 2.6, 0, 0, 1, 0.3],
  },
  rain: {
    name: 'Rain and rainbow',
    line: 'With the Sun behind you, each drop sends its light back at 42 degrees.',
    v: [0.7, 0.7, 0.9, 4.4, 0.75, 0, 0.3, 1],
  },
  storm: {
    name: 'Thunderstorm',
    line: 'Cumulonimbus. Real pilots stay 30 kilometres away from one.',
    v: [0.78, 1, 0.8, 8.2, 1, 1, 0.6, 1.3],
  },
};
const N = 1024,
  SPAN = 96;
/** Fly a small plane over an invented land, through clouds that are calculated in three dimensions, while the day goes by and the weather turns. */
export class Flyer extends QuadStage implements Play {
  static SK = SKIES;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  near: Play['near'];
  rain = 0;
  land: Land = 'coast';
  sky: Sky = 'fair';
  auto = true;
  changing = true;
  clock = 1;
  hour = 16.6;
  inside = false;
  overlay = null;
  private yaw = 0.6;
  private pitch = 0;
  private roll = 0;
  private v = 0.13;
  private pos = V(0, 2.3, 0);
  private look = { x: 0, y: 0 };
  private held = 0;
  private H = new Map<Land, Float32Array>();
  private tH: THREE.DataTexture;
  private now = [...SKIES.fair.v];
  private nextSky = 60;
  private plane!: Airplane;
  private trailL!: Trail;
  private trailR!: Trail;
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private fill = new THREE.HemisphereLight(0xffffff, 0x556044, 1);
  private veil!: THREE.Mesh;
  private bank = 0;
  private climb = 0;
  private flash = 0;
  private bolt = 0;
  private flashAt = 4;
  private evo = 0;
  private wind = new THREE.Vector2();
  private ui: PlayUi | null = null;
  private side = false;
  private seen = new Set<string>();
  private camQ = new THREE.Quaternion();
  private pull = 0;
  private set: ((v: number) => void) | null = null;
  private told = 0;
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.resolution = 0.6;
    this.bloom = 0.28;
    this.camera.fov = 62;
    this.tH = new THREE.DataTexture(new Float32Array(N * N), N, N, THREE.RedFormat, THREE.FloatType);
    this.tH.minFilter = this.tH.magFilter = THREE.LinearFilter;
    this.tH.wrapS = this.tH.wrapT = THREE.MirroredRepeatWrapping;
    Object.assign(this.u, {
      tH: { value: this.tH },
      tCl: { value: null },
      uSun: { value: V(0, 1, 0) },
      uMoon: { value: V(0, -1, 0) },
      uA: { value: new THREE.Vector4() },
      uB: { value: new THREE.Vector4() },
      uWd: { value: V() },
      uFl: { value: new THREE.Vector4() },
      uSc: { value: 0 },
    });
    this.u.tSky.value = sky;
    this.near = { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(62, 1, 0.05, 4000) };
  }
  /** Rush of the air, 0 to about 0.4. */
  get rush() {
    return this.v * 0.9;
  }
  protected get focus() {
    return 60;
  }
  private made = false;
  /** Builds the land and the plane. */
  async warm() {
    if (!this.made) {
      this.made = true;
      this.u.tN.value = noiseVolume(this.r);
      this.u.tCl.value = billows(this.r);
      this.quad.material = this.material(FRAG);
      const s = this.near!.scene;
      this.plane = airplane();
      this.trailL = new Trail();
      this.trailR = new Trail();
      this.sun.shadow.mapSize.set(2048, 2048);
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.radius = 3;
      this.sun.castShadow = true;
      s.add(this.plane.group, this.trailL.mesh, this.trailR.mesh, this.sun, this.fill);
      this.veil = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uNear: { value: 0.02 } },
          transparent: true,
          depthTest: false,
          depthWrite: false,
          vertexShader: 'void main(){ gl_Position=vec4(position.xy,0.,1.); }',
          fragmentShader: `precision highp sampler3D; uniform sampler3D tN,tCl; uniform vec3 uCam,uSun,uWd; uniform vec4 uA,uB; uniform float uTime,uNear; vec4 N3(vec3 p){ return vec4(vec3(textureLod(tN,p,0.).r),1.); } ${CLOUD} void main(){ float k=1.-exp(-dens(uCam,false)*36.*uNear); float day=smoothstep(-.14,.2,uSun.y); vec3 c=mix(vec3(.80,.56,.42),vec3(.80,.86,.93),smoothstep(.0,.3,uSun.y))*day*(1.-.55*uB.x)+vec3(.012,.016,.028); gl_FragColor=vec4(c,k*.92); }`,
        }),
      );
      this.veil.frustumCulled = false;
      this.veil.renderOrder = 50;
      s.add(this.veil);
    }
    await this.shape(this.land);
    await this.r.compileAsync(this.near!.scene, this.near!.camera).catch(() => {});
  }
  private busy = new Map<Land, Promise<Float32Array>>();
  /** The heights are worked out beside the picture, by up to four helpers at once, so nothing stands still. */
  private heights(id: Land) {
    let p = this.busy.get(id);
    if (p) return p;
    const a = new Float32Array(N * N),
      n = clamp((navigator.hardwareConcurrency || 4) - 1, 1, 4);
    let row = 0;
    const step = 64;
    p = Promise.all(
      Array.from(
        { length: n },
        () =>
          new Promise<void>((ok, no) => {
            const w = new Worker(new URL('../lib/land.worker.ts', import.meta.url), { type: 'module' }),
              next = () => {
                if (row >= N) {
                  w.terminate();
                  ok();
                  return;
                }
                w.postMessage({ id, from: row, to: Math.min(N, row + step), n: N, span: SPAN });
                row += step;
              };
            w.onerror = (e) => {
              w.terminate();
              no(e);
            };
            w.onmessage = (e: MessageEvent<{ from: number; a: Float32Array }>) => {
              a.set(e.data.a, e.data.from * N);
              next();
            };
            next();
          }),
      ),
    ).then(() => {
      this.H.set(id, a);
      return a;
    });
    this.busy.set(id, p);
    p.catch(() => this.busy.delete(id));
    return p;
  }
  /** Lays out another land. The page shows a loading picture meanwhile. */
  toLand(id: Land) {
    return this.shape(id).then(() => {
      this.ui?.line(LANDS[id].line);
      this.ui?.note(LANDS[id].line);
      this.ui?.api.seen(`flyland:${id}`);
    });
  }
  static LD = LANDS;
  onLand: (id: Land) => void = (id) => {
    void this.toLand(id);
  };
  /** Heights of a land, in km. */
  private async shape(id: Land) {
    const a = await this.heights(id);
    this.land = id;
    {
      const A = a;
      this.plane.cabin.chart(
        (u, v) => A[Math.min(N - 1, Math.round(v * (N - 1))) * N + Math.min(N - 1, Math.round(u * (N - 1)))],
        LANDS[id].k,
      );
    }
    (this.tH.image as { data: Float32Array }).data.set(a);
    this.tH.needsUpdate = true;
    this.u.uSc.value = LANDS[id].k;
    this.fresh = true;
    this.pos.y = Math.max(this.pos.y, this.floor(this.pos.x, this.pos.z) + 0.8);
  }
  /** Height of the ground in km. */
  private floor(x: number, z: number) {
    const a = this.H.get(this.land);
    if (!a) return 0;
    const f = (v: number) => {
      let u = (v / SPAN + 0.5) % 2;
      if (u < 0) u += 2;
      if (u > 1) u = 2 - u;
      return Math.min(N - 1, Math.floor(u * N));
    };
    return Math.max(0, a[f(z) * N + f(x)]);
  }
  enter() {
    this.fresh = true;
    this.told = 0;
    this.ui?.note('You sit back, and the plane flies by itself. Press W, A, S or D to take over.', 9);
  }
  set px(_: number) {
    /* sharp enough at any size */
  }
  drag(dx: number, dy: number) {
    if (this.fall) {
      this.fall.drag(dx, dy);
      return;
    }
    this.look.x = clamp(this.look.x - dx * 0.005, -3.4, 3.4);
    this.look.y = clamp(this.look.y + dy * 0.004, -0.9, 1.1);
    this.held = 3;
  }
  wheel(d: number) {
    if (this.fall) {
      this.fall.wheel(d);
      return;
    }
    this.v = clamp(this.v * Math.exp(-d * 0.0006), 0.055, 0.3);
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyC') {
      this.inside = !this.inside;
      return true;
    }
    if (e.code === 'KeyP') {
      this.auto = !this.auto;
      return true;
    }
    return false;
  }
  setSky(id: Sky, tell = true) {
    this.sky = id;
    this.nextSky = 70 + Math.random() * 40;
    if (tell) this.ui?.note(SKIES[id].line, 9);
    this.seen.add(id);
    this.ui?.api.seen(`flysky:${id}`);
  }
  update(dt: number, time: number) {
    const u = this.u,
      p = pushes(this);
    if (Math.abs(p.f) + Math.abs(p.s) > 0.1 && this.auto) {
      this.auto = false;
      this.ui?.note(
        'You are flying. W climbs, S sinks, A and D turn, Shift goes faster. Let go, and she levels out by herself.',
        9,
      );
      this.ui?.api.seen('done:pilot');
    }
    // The weather and the hour
    // A whole day takes 24 minutes: one minute is one hour
    this.hour = (this.hour + (dt * this.clock) / 60) % 24;
    if (this.changing && (this.nextSky -= dt) < 0) {
      const l = (Object.keys(SKIES) as Sky[]).filter((s) => s !== this.sky);
      this.setSky(l[Math.floor(Math.random() * l.length)]);
    }
    const goal = SKIES[this.sky].v,
      ease = 1 - Math.exp(-dt * 0.16);
    for (let i = 0; i < 8; i++) this.now[i] += (goal[i] - this.now[i]) * ease;
    const w = this.now;
    u.uA.value.set(w[0], w[1], w[2], w[3]);
    u.uB.value.set(w[4], w[5], w[6], w[7]);
    this.evo += dt;
    this.wind.x += dt * 0.012;
    this.wind.y += dt * 0.005;
    u.uWd.value.set(this.wind.x, this.wind.y, this.evo * 0.011);
    const H = ((this.hour - 12) / 12) * Math.PI,
      la = 0.36,
      s = u.uSun.value as THREE.Vector3;
    s.set(-Math.sin(H), Math.cos(H) * Math.cos(la), Math.cos(H) * Math.sin(la)).normalize();
    (u.uMoon.value as THREE.Vector3).set(Math.sin(H + 0.5), -Math.cos(H + 0.5) * 0.9, 0.35).normalize();
    // Lightning, somewhere inside the clouds ahead
    this.bolt *= Math.exp(-dt * 3.2);
    this.flash += (this.bolt - this.flash) * (1 - Math.exp(-dt * 16));
    if (w[5] > 0.4 && (this.flashAt -= dt) < 0) {
      this.flashAt = 2.5 + Math.random() * 7;
      this.bolt = 1.1;
      const a = this.yaw + (Math.random() - 0.5) * 1.5,
        d = 3 + Math.random() * 9;
      u.uFl.value.set(
        this.pos.x - Math.sin(a) * d,
        lerp(w[2], w[3], 0.15 + Math.random() * 0.35),
        this.pos.z - Math.cos(a) * d,
        0,
      );
      this.ui?.api.thunder((d * 1000) / 343);
    }
    u.uFl.value.w = this.flash;
    if (this.fall) {
      const F = this.fall,
        day = smoothstep(s.y, -0.12, 0.2);
      F.tick(dt, time, day);
      this.pos.y = F.h / 1000;
      this.camera.quaternion.copy(F.cam);
      this.finish(dt, time, F.rig);
      this.rain = 0;
      return;
    }
    // Flying
    let f = p.f,
      b = p.s;
    const under = this.floor(this.pos.x, this.pos.z),
      ahead = Math.max(
        under,
        this.floor(this.pos.x - Math.sin(this.yaw) * 1.4, this.pos.z - Math.cos(this.yaw) * 1.4),
        this.floor(this.pos.x - Math.sin(this.yaw) * 3, this.pos.z - Math.cos(this.yaw) * 3) - 0.3,
      );
    if (this.auto) {
      const mid = lerp(w[2], w[3], 0.3 + 0.34 * Math.sin(time * 0.071)),
        want = Math.max(mid, ahead + (this.land === 'alps' ? 0.95 : 0.5));
      f = clamp((want - this.pos.y) * 1.7, -0.55, 0.65);
      b = Math.sin(time * 0.093) * 0.42 + Math.sin(time * 0.037 + 1) * 0.3;
    }
    const low = this.pos.y - ahead;
    if (low < 0.28) f = Math.max(f, 1 - low / 0.28);
    if (this.pos.y > 11.5) f = Math.min(f, 0);
    this.climb += (f - this.climb) * (1 - Math.exp(-dt * 1.6));
    this.bank += (b - this.bank) * (1 - Math.exp(-dt * 1.9));
    this.pitch += (this.climb * 0.52 - this.pitch) * (1 - Math.exp(-dt * 1.8));
    this.roll += (-this.bank * 1.05 - this.roll) * (1 - Math.exp(-dt * 2.4));
    const fast = p.run ? 0.27 : 0.13,
      v = (this.v +=
        ((this.auto || p.run || this.v > 0.2 ? fast : this.v) - this.v) * (1 - Math.exp(-dt * 0.7)));
    this.yaw += Math.tan(this.roll) * 0.19 * dt;
    const bump = 0.5 * w[5] + 0.18 * w[4] + 0.05,
      jx = (Math.sin(time * 7.1) + Math.sin(time * 11.3 + 1)) * bump * 0.006,
      jy = (Math.sin(time * 8.3 + 2) + Math.sin(time * 13.7)) * bump * 0.005;
    const q = this.plane.group.quaternion.setFromEuler(
        new THREE.Euler(this.pitch + jy, this.yaw, this.roll + jx, 'YXZ'),
      ),
      dir = V(0, 0, -1).applyQuaternion(q);
    this.pos.addScaledVector(dir, v * dt);
    this.pos.y = Math.max(this.pos.y, under + 0.03);
    this.pull += (Math.abs(this.bank) * 0.8 + Math.max(0, f) * 0.5 - this.pull) * (1 - Math.exp(-dt * 2));
    // The camera follows a little late, which shows how she moves
    if ((this.held -= dt) < 0 && !this.inside) {
      const k = Math.exp(-dt * 0.9);
      this.look.x *= k;
      this.look.y *= k;
    }
    const cam = this.camera,
      rig = V();
    if (this.inside) {
      cam.quaternion
        .copy(q)
        .multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(-this.look.y * 0.9 - 0.12, this.look.x, 0, 'YXZ'),
          ),
        );
      rig.copy(this.plane.eye).applyQuaternion(q);
    } else {
      this.camQ.slerp(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(this.pitch * 0.75, this.yaw, this.roll * 0.22, 'YXZ'),
        ),
        1 - Math.exp(-dt * 2.6),
      );
      cam.quaternion
        .copy(this.camQ)
        .multiply(
          new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.1 - this.look.y, this.look.x, 0, 'YXZ')),
        );
      rig.set(0, 1.1, 0).add(V(0, 0, 12 + v * 16).applyQuaternion(cam.quaternion));
      rig.y = Math.max(rig.y, -(this.pos.y - under) * 1000 + 2);
    }
    this.finish(dt, time, rig);
    const day = smoothstep(s.y, -0.12, 0.2);
    this.plane.tick(dt, time, {
      v,
      inside: this.inside,
      night: 1 - day,
      alt: this.pos.y * 1000,
      pitch: this.pitch,
      roll: this.roll,
      yaw: this.yaw,
      hour: this.hour,
      bank: this.bank,
      climb: this.climb,
      rise: Math.sin(this.pitch) * v * 1000,
      x: this.pos.x,
      z: this.pos.z,
      ground: under * 1000,
      sky: SKIES[this.sky].name,
      warm: (this.land === 'alps' ? 8 : 24) - this.pos.y * 6.5,
    });
    const wet = this.pos.y > w[2] && this.pos.y < w[3] ? 1 : 0;
    for (const [t, x] of [
      [this.trailL, -1],
      [this.trailR, 1],
    ] as const)
      t.push(
        V(this.plane.tip.x * x, this.plane.tip.y, this.plane.tip.z).applyQuaternion(q),
        dir.clone().multiplyScalar(v * 1000 * dt),
        clamp(this.pull * 1.1 - 0.35 + wet * 0.25, 0, 1) * (this.inside ? 0.5 : 1),
        dt,
        day,
      );
    this.rain = w[4] * (this.pos.y < w[2] + 0.5 ? 0.8 : 0.12) * (this.inside ? 1 : 0.6);
    if (time - this.told > 9999) this.told = time;
  }
  /** Coming home on parachutes. */
  fall: Splash | null = null;
  splash(on: boolean) {
    if (on === !!this.fall) return;
    if (on) {
      this.fall = this.chutes ??= new Splash();
      this.fall.start();
      this.near!.scene.add(this.fall.group);
      this.plane.group.visible = this.trailL.mesh.visible = this.trailR.mesh.visible = false;
      this.was = { sky: this.sky, hour: this.hour, changing: this.changing, clock: this.clock };
      this.sky = 'fair';
      this.now = [...SKIES.fair.v];
      this.now[0] = 0.5;
      this.changing = false;
      this.clock = 0;
      this.hour = 8.1;
      let b = [0, 0, -9];
      for (let i = 0; i < 900; i++) {
        const a = i * 2.4,
          R = 1.2 * Math.sqrt(i),
          x = Math.cos(a) * R,
          z = Math.sin(a) * R;
        let n = 0;
        for (let k = 0; k < 10; k++)
          for (const d of [0.8, 2, 4, 7])
            if (this.floor(x + Math.cos(k * 0.63) * d, z + Math.sin(k * 0.63) * d) <= 0) n++;
        if (this.floor(x, z) <= 0 && n - R * 0.05 > b[2]) b = [x, z, n - R * 0.05];
      }
      this.pos.set(b[0], 5.2, b[1]);
      this.fresh = true;
    } else {
      this.near!.scene.remove(this.fall!.group);
      this.fall = null;
      this.plane.group.visible = this.trailL.mesh.visible = this.trailR.mesh.visible = true;
      if (this.was) Object.assign(this, this.was);
      this.pos.y = 2.3;
    }
  }
  private chutes: Splash | null = null;
  private was: { sky: Sky; hour: number; changing: boolean; clock: number } | null = null;
  again: () => void = () => {};
  private finish(dt: number, time: number, rig: THREE.Vector3) {
    const cam = this.camera,
      nc = this.near!.camera as THREE.PerspectiveCamera,
      s = this.u.uSun.value as THREE.Vector3,
      w = this.now;
    cam.position.copy(this.pos).addScaledVector(rig, 0.001);
    this.aim(dt, time);
    nc.fov = cam.fov;
    nc.aspect = cam.aspect;
    nc.updateProjectionMatrix();
    nc.position.copy(rig);
    nc.quaternion.copy(cam.quaternion);
    nc.updateMatrixWorld();
    // Light on the plane
    const e = s.y,
      day = smoothstep(e, -0.12, 0.2),
      gold = 1 - smoothstep(e, 0, 0.36),
      shade = 1 - 0.75 * w[4];
    this.sun.position.copy(s).multiplyScalar(12);
    {
      const c = this.sun.shadow.camera,
        b = this.inside ? 1.75 : 6.6;
      if (c.right !== b) {
        c.left = c.bottom = -b;
        c.right = c.top = b;
        c.near = 1;
        c.far = 24;
        c.updateProjectionMatrix();
        this.sun.shadow.normalBias = this.inside ? 0.006 : 0.03;
      }
    }
    this.sun.color.setRGB(1, lerp(0.95, 0.6, gold), lerp(0.88, 0.32, gold));
    this.sun.intensity = 4.2 * smoothstep(e, -0.03, 0.12) * shade;
    this.fill.color.setRGB(lerp(0.62, 0.9, gold), 0.74, lerp(1, 0.86, gold));
    this.fill.groundColor.setRGB(0.34, 0.36, 0.33);
    this.fill.intensity = 0.1 + 1.25 * day;
    this.exposure = lerp(3.6, 1.02, smoothstep(e, -0.16, 0.1));
    (this.veil.material as THREE.ShaderMaterial).uniforms.uNear.value = this.inside
      ? 0.0025
      : rig.length() * 0.001;
  }
  prepare(r: THREE.WebGLRenderer) {
    super.prepare(r);
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    if (this.fall) {
      ui.title('Coming home', 'Under three parachutes', 'Drag to look around');
      ui.panel();
      ui.dock([
        {
          text: 'Skip ahead',
          icon: 'speed',
          run: () => this.fall?.skip(),
          hide: () => !this.fall || this.fall.h < 160,
        },
      ]);
      return;
    }
    ui.title('Fly', 'Through the clouds', LANDS[this.land].line);
    const panel = () => {
      if (!this.side) {
        ui.panel();
        return;
      }
      const land = choose<Land>(
        (Object.keys(LANDS) as Land[]).map((k) => [k, LANDS[k].name]),
        this.land,
        (k) => this.onLand(k),
      );
      const sky = choose<Sky>(
          (Object.keys(SKIES) as Sky[]).map((k) => [k, SKIES[k].name]),
          this.sky,
          (k) => {
            this.changing = false;
            this.setSky(k);
            panel();
          },
        ),
        t = slider(
          'Time of day',
          0,
          23.98,
          0.02,
          this.hour,
          (v) =>
            `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`,
          (v) => {
            this.hour = v;
          },
        );
      this.set = t.set;
      const run = choose<number>(
          [
            [0, 'Stands still'],
            [1, 'A day in 24 minutes'],
            [5, 'A day in 5 minutes'],
          ],
          this.clock,
          (k) => {
            this.clock = k;
          },
        ),
        turn = h('button', 'Weather changes by itself', {
          onclick: () => {
            this.changing = !this.changing;
            turn.setAttribute('aria-pressed', String(this.changing));
          },
        });
      turn.setAttribute('aria-pressed', String(this.changing));
      for (const b of [land.box, sky.box, run.box]) b.classList.add('two');
      ui.panel(
        h('p', 'Land', { className: 'cap' }),
        land.box,
        h('p', 'Sky', { className: 'cap' }),
        sky.box,
        turn,
        t.box,
        run.box,
      );
    };
    panel();
    ui.dock([
      {
        text: 'Flies by itself',
        icon: 'motion',
        run: () => {
          this.auto = !this.auto;
          if (this.auto) ui.note('She flies by herself again.');
        },
        on: () => this.auto,
      },
      {
        text: 'Cockpit',
        icon: 'seat',
        run: () => {
          this.inside = !this.inside;
          this.look.x = this.look.y = 0;
        },
        on: () => this.inside,
      },
      {
        text: 'Sky and land',
        icon: 'cloud',
        run: () => {
          this.side = !this.side;
          panel();
        },
        on: () => this.side,
      },
      {
        text: 'Next weather',
        run: () => {
          const l = Object.keys(SKIES) as Sky[];
          this.setSky(l[(l.indexOf(this.sky) + 1) % l.length]);
          panel();
        },
      },
    ]);
  }
  hud(ui: PlayUi) {
    if (this.fall) {
      const F = this.fall;
      ui.data([
        ['Height', `${Math.round(F.h / 10) * 10} m`],
        ['Falling', F.wet >= 0 ? 'You are swimming' : `${Math.round(F.vy * 3.6)} km/h`],
      ]);
      return;
    }
    if (this.inside) {
      ui.data([]);
      return;
    }
    const km = this.pos.y,
      t = `${String(Math.floor(this.hour)).padStart(2, '0')}:${String(Math.floor((this.hour % 1) * 60)).padStart(2, '0')}`;
    ui.data([
      ['Height', `${(Math.round(km * 100) * 10).toLocaleString('en')} m`],
      ['Flying at', `${Math.round((this.v * 3600) / 5) * 5} km/h`],
      ['Outside', `${Math.round((this.land === 'alps' ? 8 : 24) - km * 6.5)} °C`.replace('-', '−')],
      ['Time', t],
      ['Sky', SKIES[this.sky].name],
    ]);
    if (this.side && document.activeElement?.getAttribute('type') !== 'range') this.set?.(this.hour);
  }
}

/** Density of the clouds at a point. All lengths in km. */
const CLOUD = /* glsl */ `
float gz(vec3 p){ return N3(p/12.).r; }
float cov(vec2 p){ p+=uWd.xy; float n=gz(vec3(p/7.4,uWd.z+3.))*1.15+.55*gz(vec3(p/2.7,uWd.z*1.7+7.)); float th=mix(.42,-.95,uA.x); return smoothstep(th,th+.42,n); }
float dens(vec3 p,bool fine){ float hh=(p.y-uA.z)/(uA.w-uA.z); if(hh<=0.||hh>=1.) return 0.; float c=cov(p.xz); if(c<.01) return 0.; float tall=mix(.30,1.,c*c)*mix(.55,1.,uA.y*(.55+.8*max(gz(vec3((p.xz+uWd.xy)/11.,2.)),0.)+.35)); tall=min(tall,1.); float pr=smoothstep(0.,.06,hh)*(1.-smoothstep(tall*.5,tall,hh)); float m=c*pr; if(m<.02) return 0.;
  vec3 q=p; q.xz+=uWd.xy; float s=textureLod(tCl,q/3.6,0.).r; float d=max(0.,s-(1.-m*.95))/max(m*.95,.05); if(d<=0.) return 0.; if(fine){ vec3 w=q+vec3(uWd.z*.5,-uWd.z*.4,0.); float e=textureLod(tCl,w/.92,0.).g*.60+textureLod(tCl,w/.27,0.).b*.40; e=mix(1.-e,e,clamp(hh*6.,0.,1.)); d=max(0.,d-(1.-e)*.62*(1.-d*.72)); } return d*d*.6+d*.4; }`;
const FRAG = /* glsl */ `
uniform sampler2D tH; uniform sampler3D tCl; uniform vec3 uSun,uMoon,uWd; uniform vec4 uA,uB,uFl; uniform float uSc;
${CLOUD}
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float H(vec2 p){ return textureLod(tH,p/96.+.5,0.).r; }
float day,low;
vec3 skyc(vec3 d){ float y=max(d.y,0.), mu=max(dot(d,uSun),0.), side=dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4))*.5+.5; vec3 zn=mix(vec3(.105,.255,.60),vec3(.13,.17,.40),low)*mix(1.,.45,clamp(uCam.y/13.,0.,1.)), hz=mix(vec3(.60,.75,.93),mix(vec3(.62,.44,.52),vec3(1.28,.52,.17),pow(side,1.6)),low); vec3 c=mix(hz,zn,1.-exp(-y*mix(3.4,4.6,low))); c+=mix(vec3(1.,.93,.82),vec3(1.,.50,.18),low)*(pow(mu,8.)*.12+pow(mu,90.)*.30+pow(mu,700.)*.5)*(1.-uB.y*.7); c=mix(c,vec3(dot(c,vec3(.3,.5,.2)))*vec3(.72,.78,.86)*.72,uB.x*.62); return c*day+vec3(.0045,.0062,.0125)*(1.+1.5*exp(-y*5.))*(1.+max(uMoon.y,0.)); }
vec3 ground(vec3 p,float t,vec3 d,out float wet){
  float g=H(p.xz); wet=0.; float e=max(.05,t*.004); vec3 n=normalize(vec3(H(p.xz-vec2(e,0.))-H(p.xz+vec2(e,0.)),2.*e,H(p.xz-vec2(0.,e))-H(p.xz+vec2(0.,e))));
  float n1=gz(vec3(p.xz*5.,1.))+.5*gz(vec3(p.xz*13.,2.)), n2=gz(vec3(p.xz*1.1,4.)), fd=exp(-t*.10); float cs=mix(1.,1.-.72*smoothstep(.0,.5,cov(p.xz+uSun.xz/max(uSun.y,.16)*(uA.z+.4-p.y))),smoothstep(.0,.12,uSun.y));
  vec3 sunc=mix(vec3(1.,.95,.86),vec3(1.,.50,.20),low)*smoothstep(-.03,.14,uSun.y)*2.5*cs*(1.-uB.x*.8), amb=skyc(vec3(0.,1.,0.))*1.15+skyc(vec3(uSun.x,.1,uSun.z))*.25;
  if(uSc<2.5&&uSc!=1.&&g<=0.0005){ // water
    wet=1.; float q=t*.02+.01; vec2 wp=p.xz*mix(26.,7.,smoothstep(1.,14.,t)); vec2 w=vec2(gz(vec3(wp,uTime*.35)),gz(vec3(wp+31.,uTime*.35)))+.5*vec2(gz(vec3(wp*2.7,uTime*.6)),gz(vec3(wp*2.7+9.,uTime*.6))); if(t<.5){ float k1=1.-smoothstep(.10,.5,t), k2=1.-smoothstep(.015,.09,t); vec2 z=p.xz*170.+w*.5; w=w*(1.-.45*k1)+k1*(1.3*vec2(gz(vec3(z,uTime*.7)),gz(vec3(z+17.,uTime*.7)))+.7*vec2(gz(vec3(z*2.9+4.,uTime*1.1)),gz(vec3(z*2.9+23.,uTime*1.1))))+k2*.8*vec2(gz(vec3(z*8.3,uTime*1.7)),gz(vec3(z*8.3+9.,uTime*1.7))); } vec3 N=normalize(vec3(w.x*.16,1.,w.y*.16)); float F=.02+.98*pow(max(1.-max(dot(N,-d),0.),0.),5.); vec3 r=reflect(d,N); r.y=abs(r.y);
    float dp=clamp(-g/.09,0.,1.); vec3 body=uSc<.5?mix(vec3(.06,.42,.42),vec3(.008,.055,.12),pow(dp,.55)):mix(vec3(.23,.21,.13),vec3(.085,.115,.095),dp); body*=(day*.85*(.35+.65*cs)+.004); vec3 c=mix(body,skyc(r),min(F,.75)); float gl=pow(max(dot(r,uSun),0.),mix(500.,90.,smoothstep(.5,20.,t))); c+=sunc*gl*mix(3.4,1.5,low); float foam=smoothstep(.012,.0,-g)*smoothstep(-.1,.25,gz(vec3(p.xz*17.,uTime*.12)))*step(uSc,.5); c=mix(c,vec3(.85)*(sunc*.35+amb*.5),foam*.7*fd); return c; }
  float sl=1.-n.y; vec3 a; n=normalize(n+vec3(gz(vec3(p.xz*7.,3.)),0.,gz(vec3(p.xz*7.,8.)))*mix(.55,.1,smoothstep(1.,16.,t)));
  float nf=0.; if(t<9.){ float f1=1.-smoothstep(3.,9.,t), f2=1.-smoothstep(.8,3.,t); vec3 q1=vec3(p.xz*41.,p.y*41.), q2=q1.yxz*3.7; float a1=gz(q1),a2=gz(q2)*f2; nf=a1*f1+a2*.7; n=normalize(n+vec3(gz(q1+vec3(.35,0.,0.))-a1+(gz(q2+vec3(0.,.35,0.))*f2-a2),0.,gz(q1+vec3(0.,.35,0.))-a1+(gz(q2+vec3(.35,0.,0.))*f2-a2))*f1*1.5); n1+=nf*.5; }
  if(uSc<.5){ a=mix(vec3(.040,.085,.022),vec3(.105,.145,.045),smoothstep(-.4,.5,n2+n1*.5)); a=mix(a,vec3(.028,.058,.018),smoothstep(-.1,.3,n1)*.6); a=mix(a,vec3(.20,.17,.13),smoothstep(.30,.55,sl+n1*.1)); a=mix(vec3(.72,.60,.40),a,smoothstep(.006,.020,g+n1*.004)); }
  else if(uSc<1.5){ float tr=smoothstep(2.0,1.4,g+n1*.25); a=mix(vec3(.17,.155,.14),vec3(.27,.25,.23),smoothstep(-.4,.4,n1+gz(vec3(p.y*9.,p.xz*.7))*.8)); a=mix(a,mix(vec3(.028,.050,.022),vec3(.10,.125,.045),smoothstep(-.1,.4,n2-g*.25+.25)),tr*smoothstep(.62,.35,sl)); float sn=smoothstep(2.35,3.0,g+n1*.35+n2*.3-sl*1.3); a=mix(a,vec3(.86,.90,.96),sn); }
  else if(uSc<2.5){ vec2 q=mat2(.92,.39,-.39,.92)*p.xz*vec2(3.1,4.6)+vec2(n2*.6,0.); vec2 ci=floor(q), cf=abs(fract(q)-.5); float k=hash(ci), edge=smoothstep(.44,.49,max(cf.x,cf.y)); a=mix(vec3(.085,.17,.030),vec3(.20,.24,.055),k); a=mix(a,vec3(.36,.30,.13),step(.80,k)); float fl=step(.62,hash(ci+7.))*step(k,.5); a=mix(a,vec3(.05,.085,.035),edge*fd); float vil=smoothstep(.18,.34,gz(vec3(p.xz*.62,6.))+.35*gz(vec3(p.xz*2.7,6.))); a=mix(a,vec3(.022,.052,.016)*(1.+n1),vil); if(fl>.5&&vil<.4){ vec3 r=reflect(d,vec3(0.,1.,0.)); a=mix(a,vec3(.05,.07,.05),.6); return mix(a*(sunc*.5+amb),skyc(vec3(r.x,abs(r.y),r.z)),.30+.4*pow(max(1.-max(-d.y,0.),0.),4.))+sunc*pow(max(dot(vec3(r.x,abs(r.y),r.z),uSun),0.),600.)*2.; } }
  else { a=mix(vec3(.62,.40,.21),vec3(.74,.53,.31),smoothstep(-.4,.4,n2+n1*.3)); float ck=smoothstep(.12,.42,sl); a=mix(a,mix(vec3(.36,.15,.08),vec3(.56,.30,.17),smoothstep(-.35,.35,gz(vec3(p.y*34.,p.xz*.35)))),ck); }
  a*=1.+nf*.55; float dif=max(dot(n,uSun),0.); vec3 c=a*(sunc*dif*1.05+amb*(.55+.45*n.y)); c+=uFl.w*a*vec3(.6,.7,1.)*1.2*exp(-distance(p.xz,uFl.xz)*.25);
  if(day<.6&&uSc<2.5&&t<40.){ vec2 q=p.xz*9., ci=floor(q); float v=uSc<.5?smoothstep(.10,.30,gz(vec3(p.xz*.5,3.)))*smoothstep(.35,.12,g):uSc<1.5?smoothstep(.15,.3,gz(vec3(p.xz*.5,3.)))*smoothstep(1.1,.7,g):smoothstep(.06,.34,gz(vec3(p.xz*.62,6.))); float on=step(.80-.25*v,hash(ci+3.))*v; float r=length(fract(q)-.2-.6*vec2(hash(ci),hash(ci+9.))); c+=vec3(1.,.66,.30)*on*(exp(-r*r*90.)*1.8+.012)*(1.-day*1.6)*exp(-t*.03); }
  return c; }
void main(){
  vec3 d=ray(), o=uCam; day=smoothstep(-.17,.12,uSun.y); low=1.-smoothstep(.02,.36,uSun.y); float mu=dot(d,uSun);
  // The land
  float tg=1e4; const float R2=12742.; float topg=uSc<.5?1.6:uSc<1.5?6.2:uSc<2.5?1.2:1.6; float ts=0.; if(o.y>topg&&d.y<-1e-4) ts=(o.y-topg)/-d.y*.98; else if(o.y>topg) ts=1e4;
  if(ts<150.){ float t=max(ts,.01), was=t; bool hit=false; for(int i=0;i<96;i++){ vec3 p=o+d*t; float y=p.y+t*t/R2, g=max(H(p.xz),0.), dy=y-g; if(dy<.0006*t){ hit=true; break; } if(t>150.||(d.y>0.&&y>topg)) break; was=t; t+=max(dy*.62,.004+t*.0035); }
    if(hit){ for(int i=0;i<6;i++){ float m=(was+t)*.5; vec3 p=o+d*m; if(p.y+m*m/R2-max(H(p.xz),0.)<0.) t=m; else was=m; } tg=t; } }
  vec3 bg=skyc(d); if(tg>9e3){ vec3 st=sky(d); bg+=st*(1.-day)*smoothstep(0.,.12,d.y)*1.3; float sa=acos(clamp(mu,-1.,1.)); bg+=mix(vec3(1.,.95,.86),vec3(1.,.50,.18),low)*(1.-smoothstep(.0042,.0056,sa))*38.*step(-.06,uSun.y)*(1.-uB.y); float ma=acos(clamp(dot(d,uMoon),-1.,1.)); if(uMoon.y>-.05){ bg+=vec3(.9,.92,1.)*((1.-smoothstep(.0105,.0115,ma))*(.72+.5*gz(d*160.))*(.25+1.6*(1.-day))+.05*exp(-ma*16.)*(1.-day)); }
    if(uB.z>.02&&d.y>.01&&o.y<10.){ float t=(10.-o.y)/(d.y+.03); vec2 q=(o.xz+d.xz*t)/15.+uWd.xy*.4; q=mat2(.92,-.39,.39,.92)*q; vec2 w=vec2(gz(vec3(q*.9,1.)),gz(vec3(q*.9+7.,1.)))*1.2; vec3 r=vec3((q+w)*vec2(.8,3.4),3.); float f=gz(r)+.5*gz(r*2.1)+.28*gz(r*4.7)+.16*gz(r*9.7); float k=smoothstep(-.05,.75,f)*uB.z*smoothstep(.01,.14,d.y); vec3 cc=mix(vec3(.95,.97,1.),mix(vec3(.95,.48,.42),vec3(1.2,.62,.28),pow(mu*.5+.5,3.)),low)*(.62+.8*pow(max(mu,0.),7.))*day+.004; bg=mix(bg,cc,k*.75); } }
  float dep=0.; vec3 col=bg; if(tg<9e3){ vec3 p=o+d*tg; p.y+=tg*tg/R2; float wet; col=ground(p,tg,d,wet); dep=tg; }
  // Air between here and there
  float hzk=.017+.020*uB.w+.05*uB.x; float airh=max(o.y+.5*min(tg,60.)*d.y,0.); vec3 far3=skyc(normalize(vec3(d.x,max(d.y,.03),d.z))); if(tg<9e3) col=mix(far3,col,exp(-tg*hzk*exp(-airh*.42)));
  // The clouds
  float B=uA.z,T=uA.w,t0=0.,t1=min(tg,75.); if(o.y<B){ if(d.y<=.0) t1=-1.; else { t0=(B-o.y)/d.y; t1=min(t1,(T-o.y)/d.y); } } else if(o.y>T){ if(d.y>=0.) t1=-1.; else { t0=(T-o.y)/d.y; t1=min(t1,(B-o.y)/d.y); } } else t1=min(t1,(d.y>0.?(T-o.y):(B-o.y))/(abs(d.y)<1e-4?1e-4*sign(d.y+1e-9):d.y));
  if(t1>t0&&t0<75.){ float t=t0, q=90./float(uSteps), Tr=1., dsum=0., ws=0.; vec3 S=vec3(0.); float phb=mix(mix(.42,1.9,pow(max(mu,0.),9.)),.55,.0); float p0=mix(1.,3.6,pow(max(mu,0.),14.))*.30+.10*pow(max(-mu,0.),3.);
    vec3 sc=mix(vec3(1.,.965,.92),vec3(1.12,.46,.15),low)*smoothstep(-.09,.13,uSun.y)*(1.-uB.y*.45)*3.0, up=skyc(vec3(0.,1.,0.))*1.25+vec3(.10,.10,.11)*day, dn=far3*.42; float jit=ign(); t+=jit*max(.05,t*.03)*q;
    for(int i=0;i<140;i++){ if(t>t1||Tr<.015) break; float ds=max(.050,t*.030)*q; vec3 p=o+d*t; float de=dens(p,t<16.);
      if(de>.003){ float hh=(p.y-B)/(T-B), od=0., st=.055, l=st*.5; for(int k=0;k<5;k++){ vec3 s=p+uSun*l; od+=dens(s,k<1&&t<9.)*st; st*=1.85; l+=st*.75; } od*=30.; float x=de*34.*ds, a=1.-exp(-x); float L=exp(-od)*p0*1.6+exp(-od*.26)*.34+exp(-od*.07)*.13; vec3 c=sc*L*(1.-.42*exp(-de*8.)*(1.-max(mu,0.)))+mix(dn,up,smoothstep(0.,.8,hh))*(.26+.42*hh); vec3 fv=p-uFl.xyz; c+=uFl.w*vec3(.62,.72,1.)*5.*exp(-dot(fv,fv)*.55);
        float hz=exp(-t*hzk*.62*exp(-max(p.y,0.)*.25)); c=mix(far3,c,hz); S+=Tr*a*c; dsum+=Tr*a*t; ws+=Tr*a; Tr*=1.-a; }
      t+=de>.003?ds:ds*1.6; }
    if(ws>.001){ float D=dsum/ws; if(ws>.45) dep=D; else if(tg>9e3&&ws>.12) dep=D; vec3 gc=vec3(0.); float an=acos(clamp(-mu,-1.,1.)); if(uSun.y>.03&&an<.24&&D<9.){ float r=an/.052; gc=vec3(.5+.5*cos((r-1.00)*3.0),.5+.5*cos((r-.86)*3.0),.5+.5*cos((r-.70)*3.0))*exp(-r*.75)*.30*ws*smoothstep(9.,3.,D); } col=col*Tr+S*(1.+gc); } }
  // Rain, and the bow in it
  if(uB.x>.02&&o.y<B+.6){ float tr2=min(tg,14.); float n=gz(vec3(atan(d.x,-d.z)*30.,d.y*1.2,uTime*.5))+.6*gz(vec3(atan(d.x,-d.z)*90.,d.y*2.,uTime*.9)); float k=uB.x*(1.-exp(-tr2*.085))*(.75+.6*n)*smoothstep(.35,-.05,d.y); col=mix(col,far3*vec3(.74,.80,.86)*.72,clamp(k,0.,.85)); }
  if(uB.x>.12&&uSun.y>.0){ float an=acos(clamp(-mu,-1.,1.))/.01745; float vis=smoothstep(.12,.5,uB.x)*(1.-uB.y*.75)*smoothstep(0.,.08,uSun.y)*smoothstep(B+1.2,B-.2,o.y)*(1.-exp(-min(tg,20.)*.35)); vec3 bow=vec3(exp(-pow((an-42.2)/.62,2.)),exp(-pow((an-41.5)/.62,2.)),exp(-pow((an-40.8)/.62,2.)))+.34*vec3(exp(-pow((an-50.6)/1.,2.)),exp(-pow((an-51.7)/1.,2.)),exp(-pow((an-52.8)/1.,2.)))+.10*step(an,41.); col+=bow*vis*mix(vec3(1.),vec3(1.1,.62,.40),low)*.34*day; }
  gl_FragColor=vec4(max(col,0.),dep); }`;
