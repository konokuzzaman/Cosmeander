import * as THREE from 'three';
import { FAST_NOISE } from './glsl';
import { dress, model, rig, skin, lite } from './hardware';
import { PilotShip } from './pilotship';
import { wrecks } from './craftshapes';

const { clamp, smoothstep, lerp } = THREE.MathUtils;
/** Sights that the rocket passes on its way. */
export interface Sight {
  id: string;
  name: string;
  text: string;
}
const SIGHTS: Record<
  string,
  {
    zone: [number, number];
    file?: string;
    size: number;
    near: number;
    name: string;
    text: string;
    make?: 'comet' | 'pair' | 'swarm' | 'ice' | 'wreck' | 'dark' | 'ringed' | 'twins' | 'shards';
  }
> = {
  station: {
    zone: [9, 9],
    file: 'iss_real',
    size: 109,
    near: 150,
    name: 'International Space Station',
    text: 'Home to seven people. The solar wings span 109 metres.',
  },
  wreck: {
    zone: [0.95, 1.06],
    size: 34,
    near: 40,
    name: 'Space debris',
    text: 'What is left of an old satellite. Radar follows more than 30,000 pieces like these around Earth.',
    make: 'wreck',
  },
  webb: {
    zone: [0.9, 1.3],
    file: 'webb',
    size: 21,
    near: 42,
    name: 'Webb telescope',
    text: 'Its shield, as large as a tennis court, keeps the mirror at −230 °C.',
  },
  hubble: {
    zone: [0.9, 1.12],
    file: 'hubble',
    size: 13,
    near: 26,
    name: 'Hubble',
    text: 'In space since 1990. Astronauts visited it five times to repair it and give it new eyes.',
  },
  chandra: {
    zone: [0.9, 1.15],
    file: 'chandra',
    size: 19,
    near: 34,
    name: 'Chandra',
    text: 'It sees X-rays. Its mirrors are the smoothest ever made: spread over a whole country, no bump would be higher than a hand.',
  },
  mro: {
    zone: [1.3, 1.75],
    file: 'mro',
    size: 13,
    near: 26,
    name: 'Mars Reconnaissance Orbiter',
    text: 'Its camera can see things as small as a kitchen table on the ground of Mars.',
  },
  viking: {
    zone: [1.25, 1.8],
    file: 'viking',
    size: 9,
    near: 20,
    name: 'Viking',
    text: 'In 1976 two Vikings carried the first landers that worked for years on Mars, and looked for life there.',
  },
  pioneer: {
    zone: [5, 12],
    file: 'pioneer',
    size: 7,
    near: 16,
    name: 'Pioneer',
    text: 'The first machine to fly past Jupiter. It carries a golden plate with a drawing of a man and a woman.',
  },
  parker: {
    zone: [0, 0.8],
    file: 'parker',
    size: 6,
    near: 20,
    name: 'Parker Solar Probe',
    text: 'The fastest thing people ever made: 690,000 km/h past the Sun.',
  },
  pair: {
    zone: [0.7, 2],
    size: 390,
    near: 520,
    name: 'An asteroid with its own moon',
    text: 'About one in six asteroids near Earth has a small companion.',
    make: 'pair',
  },
  rosetta: {
    zone: [1.2, 5],
    file: 'rosetta',
    size: 32,
    near: 40,
    name: 'Rosetta',
    text: 'It chased a comet for ten years, then landed on it.',
  },
  comet: {
    zone: [0.6, 12],
    size: 2600,
    near: 5200,
    name: 'A comet waking up',
    text: 'Sunlight turns its ice to gas. The tail always points away from the Sun.',
    make: 'comet',
  },
  swarm: {
    zone: [1.9, 4.2],
    size: 900,
    near: 300,
    name: 'Pieces of a broken world',
    text: 'Two asteroids collided here long ago. The parts still travel together.',
    make: 'swarm',
  },
  juno: {
    zone: [4, 7],
    file: 'juno',
    size: 20,
    near: 34,
    name: 'Juno',
    text: 'The farthest spacecraft that runs on sunlight alone.',
  },
  cassini: {
    zone: [6, 14],
    file: 'cassini',
    size: 7,
    near: 17,
    name: 'Cassini',
    text: 'It circled Saturn for 13 years, and found geysers on Enceladus.',
  },
  voyager: {
    zone: [14, 90],
    file: 'voyager',
    size: 13,
    near: 24,
    name: 'Voyager',
    text: 'It carries a golden record with greetings in 55 languages.',
  },
  ice: {
    zone: [14, 90],
    size: 1500,
    near: 2300,
    name: 'A frozen leftover',
    text: 'It has not changed since the planets formed, 4.6 billion years ago.',
    make: 'ice',
  },
  dark: {
    zone: [9, 90],
    size: 1400,
    near: 2100,
    name: 'A sleeping comet',
    text: 'Far from the Sun a comet is only dark, frozen dirt. Its tail grows when it comes closer.',
    make: 'dark',
  },
  ringed: {
    zone: [13, 90],
    size: 2400,
    near: 4000,
    name: 'A small world with rings',
    text: 'Not only giant planets have rings. In 2013 two were found around Chariklo, a small icy world beyond Saturn.',
    make: 'ringed',
  },
  twins: {
    zone: [16, 90],
    size: 1500,
    near: 2700,
    name: 'Two icy worlds, one orbit',
    text: 'Many small worlds out here come in pairs that circle each other.',
    make: 'twins',
  },
  shards: {
    zone: [18, 90],
    size: 1000,
    near: 420,
    name: 'Splinters of ice',
    text: 'Two icy worlds hit each other here long ago. The pieces still travel together.',
    make: 'shards',
  },
};
/** Built by people: there is only one of each, so it passes once in a flight. */
const single = (id: string) => !!SIGHTS[id].file;

/** The realistic rocket, in metres, nose towards −z. */
export const realShip = async () => {
  const [g, s] = await Promise.all([model('ship/ship'), skin('ship/Ship')]);
  dress(g, (n) => (n.endsWith('metal') ? s.metal : s.paint));
  const q = new THREE.Group();
  g.position.y = -7.6;
  g.rotation.y = Math.PI;
  q.add(g);
  q.rotation.order = 'YXZ';
  q.rotation.set(-Math.PI / 2, 0, 0);
  return q;
};
/** The flame behind each engine of the realistic rocket. */
export const plume = (uTime: THREE.IUniform<number>) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uK: { value: 0 }, uTime },
    vertexShader: `uniform float uK; varying float vZ; varying vec3 vN,vP; void main(){ vZ=position.z; vec3 p=position; float r=.42+2.6*pow(vZ,.72)*(.5+.5*uK); p.xy*=r; p.z*=9.+17.*uK; vN=normalMatrix*vec3(normalize(position.xy+1e-4),-.12); vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
    fragmentShader: `uniform float uK,uTime; varying float vZ; varying vec3 vN,vP; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.7); float d=1.+.9*exp(-vZ*9.)*cos(vZ*95.); vec3 c=mix(vec3(.80,.88,1.),vec3(.30,.42,1.),smoothstep(0.,.35,vZ)); c=mix(c,vec3(1.,.70,.42),exp(-vZ*26.)); c+=vec3(1.,.93,.86)*exp(-vZ*34.)*1.0*uK; gl_FragColor=vec4(c*f*d*exp(-vZ*4.8)*(1.-vZ)*uK*2.7*(.94+.06*sin(uTime*70.)),1.); }`,
  });
/** Everything within reach of the rocket, in metres: the rocket itself, dust, drifting rocks and the sights along the way. Drawn over the distant view. */
export class NearSpace {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.3, 90000);
  old = new PilotShip();
  private real: THREE.Group | null = null;
  private plume: THREE.ShaderMaterial;
  private ship = new THREE.Group();
  private sun = new THREE.DirectionalLight(0xfff6ea, 4);
  private shine = new THREE.HemisphereLight(0x8fa4c8, 0x20242c, 0.25);
  private rocks: THREE.InstancedMesh[] = [];
  private at: { p: THREE.Vector3; r: number; ax: THREE.Vector3; w: number; a: number; k: number }[] = [];
  private sight: {
    o: THREE.Object3D;
    id: string;
    t: number;
    side: THREE.Vector3;
    dir: THREE.Vector3;
    spin: number;
  } | null = null;
  private held = new Map<string, Promise<THREE.Object3D>>();
  private met = new Map<string, number>();
  private count = 0;
  private passed = new Set<string>();
  private clock = {
    uTime: { value: 0 },
    uAway: { value: new THREE.Vector3(1, 0, 0) },
    tNz: { value: null as THREE.Texture | null },
  };
  /** 1 = full cruise; near 0 while something is passing close by. */
  ease = 1;
  onSight: (s: Sight) => void = () => {};
  density = 0;
  private flow = 0;
  private asked = false;
  constructor() {
    this.scene.add(this.ship, this.old.group, this.old.dust, this.sun, this.sun.target, this.shine);
    this.old.group.scale.setScalar(5.6);
    const f = new THREE.CylinderGeometry(1, 1, 1, 40, 30, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.plume = plume(this.clock.uTime);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3,
        m = new THREE.Mesh(f, this.plume);
      m.position.set(0.6 * Math.cos(a), 0.6 * Math.sin(a), 6.5);
      m.frustumCulled = false;
      this.ship.add(m);
    }
  }
  /** Loads the realistic rocket and builds the rocks, when someone first takes the seat. */
  prepare(noise: THREE.Texture, renderer: THREE.WebGLRenderer) {
    if (this.asked) return;
    this.asked = true;
    const sky = new THREE.Scene();
    sky.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(5, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec3 v; void main(){ vec3 d=normalize(v); float b=exp(-pow(dot(d,normalize(vec3(.3,.8,.4)))/.16,2.)); gl_FragColor=vec4(vec3(.035,.045,.07)+vec3(.30,.27,.25)*b+vec3(.8,.75,.65)*smoothstep(.86,.97,dot(d,normalize(vec3(-.6,.3,.5)))),1.); }`,
        }),
      ),
    );
    const pm = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pm.fromScene(sky, 0.02, 0.1, 20).texture;
    this.scene.environmentIntensity = 1.1;
    pm.dispose();
    this.clock.tNz.value = noise;
    const mat = rockMaterial(this.clock.tNz);
    for (let k = 0; k < 4; k++) {
      const n = 34,
        m = new THREE.InstancedMesh(rock(k + 1, 24), mat, n);
      m.frustumCulled = false;
      m.count = 0;
      this.rocks.push(m);
      this.scene.add(m);
      for (let i = 0; i < n; i++)
        this.at.push({
          p: new THREE.Vector3(0, 0, 1e9),
          r: 3 + 46 * Math.random() ** 4,
          ax: new THREE.Vector3().randomDirection(),
          w: (Math.random() - 0.5) * 0.5,
          a: Math.random() * 6,
          k,
        });
    }
    void realShip()
      .then((q) => {
        this.ship.add(q);
        this.real = q;
      })
      .catch((e) => {
        console.warn('realistic rocket', e);
      });
  }
  private build(id: string) {
    let p = this.held.get(id);
    if (p) return p;
    const s = SIGHTS[id];
    if (s.file)
      p = model(lite.on && s.file === 'iss_real' ? 'iss' : s.file).then((o) => {
        const g = new THREE.Group(),
          box = new THREE.Box3().setFromObject(o),
          c = box.getCenter(new THREE.Vector3()),
          z = box.getSize(new THREE.Vector3());
        o.position.sub(c);
        g.add(o);
        g.scale.setScalar(s.size / Math.max(z.x, z.y, z.z));
        const w = new THREE.Group();
        w.add(g);
        return w;
      });
    else {
      const g = new THREE.Group(),
        mat = rockMaterial(
          this.clock.tNz,
          s.make === 'ice'
            ? [0.42, 0.24, 0.17]
            : s.make === 'comet'
              ? [0.075, 0.068, 0.062]
              : s.make === 'dark'
                ? [0.1, 0.082, 0.07]
                : s.make === 'ringed'
                  ? [0.3, 0.29, 0.28]
                  : s.make === 'twins'
                    ? [0.4, 0.42, 0.45]
                    : s.make === 'shards'
                      ? [0.52, 0.58, 0.64]
                      : [0.25, 0.22, 0.19],
        ),
        add = (seed: number, r: number, x = 0, y = 0, z = 0, detail = 56) => {
          const m = new THREE.Mesh(rock(seed, detail), mat);
          m.scale.setScalar(r);
          m.position.set(x, y, z);
          m.rotation.set(seed, seed * 2, 0);
          g.add(m);
          return m;
        };
      if (s.make === 'wreck') {
        const L = wrecks();
        for (let i = 0; i < 34; i++) {
          const d = L[i % L.length],
            m = d.mesh.clone(true),
            a = i * 2.39996,
            y = 1 - ((i + 0.5) / 34) * 2,
            r = 5 + 26 * ((i * 0.618) % 1),
            q = Math.sqrt(1 - y * y);
          m.scale.setScalar(d.size * (1 + ((i * 0.37) % 1) * 1.4));
          m.position.set(Math.cos(a) * q * r, y * r * 0.5, Math.sin(a) * q * r);
          m.rotation.set(i, i * 1.7, i * 2.9);
          g.add(m);
        }
      }
      if (s.make === 'pair') {
        add(11, 390);
        add(12, 82, 610, 60, 420, 30);
      }
      if (s.make === 'swarm')
        for (let i = 0; i < 26; i++) {
          const a = i * 2.4,
            r = 130 + i * 34;
          add(
            20 + (i % 6),
            12 + 95 * ((i * 0.377) % 1) ** 2.4,
            Math.cos(a) * r,
            Math.sin(i * 5.1) * 190,
            Math.sin(a) * r,
            22,
          );
        }
      if (s.make === 'ice') {
        add(31, 800, 0, 0, 0, 64);
        add(32, 560, 1130, 60, 0, 56);
      }
      if (s.make === 'dark') {
        add(51, 620, 0, 0, 0, 64).scale.set(1050, 560, 600);
      }
      if (s.make === 'ringed') {
        const m = add(61, 760, 0, 0, 0, 64);
        m.geometry = rounder(m.geometry);
        m.scale.set(860, 740, 860);
        g.add(rings());
      }
      if (s.make === 'twins')
        for (const m of [add(71, 700, -780, 0, 0, 60), add(72, 520, 1060, 90, 260, 56)])
          m.geometry = rounder(m.geometry);
      if (s.make === 'shards')
        for (let i = 0; i < 30; i++) {
          const a = i * 2.4,
            r = 150 + i * 32,
            m = add(80 + (i % 5), 1, Math.cos(a) * r, Math.sin(i * 4.3) * 230, Math.sin(a) * r, 18),
            q = 10 + 80 * ((i * 0.377) % 1) ** 2.2;
          m.scale.set(q * 1.9, q * 0.55, q * 0.8);
          m.rotation.set(i, i * 1.3, i * 2.1);
        }
      if (s.make === 'comet') {
        add(41, 1250, 0, 0, 0, 64);
        add(42, 860, 1500, 120, 0, 56);
        g.add(this.coma());
      }
      p = Promise.resolve(g);
    }
    this.held.set(id, p);
    return p;
  }
  /** Gas and dust around a comet, and its two tails. */
  private coma() {
    const g = new THREE.Group(),
      u = this.clock;
    const puff = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `varying vec2 vP; void main(){ vP=position.xy; vec4 c=modelViewMatrix*vec4(700.,0.,0.,1.); c.xy+=position.xy*9000.; gl_Position=projectionMatrix*c; }`,
        fragmentShader: `varying vec2 vP; uniform vec3 uAway; uniform float uTime; ${FAST_NOISE} void main(){ float r=length(vP); if(r>1.) discard; vec2 sd=-(viewMatrix*vec4(uAway,0.)).xy; float a=atan(vP.y,vP.x); float jet=pow(max(0.,fbm(vec3(cos(a)*3.,sin(a)*3.,r*1.4-uTime*.05),4)*1.7+.28),2.2)*smoothstep(-.7,.8,dot(normalize(vP+1e-4),normalize(sd+1e-4))); float k=.030/(r*r+.03)*(.35+2.4*jet)*pow(1.-r,2.); gl_FragColor=vec4(vec3(.74,.90,.88)*k*.40,1.); }`,
      }),
    );
    puff.frustumCulled = false;
    g.add(puff);
    const cone = new THREE.CylinderGeometry(1, 1, 1, 48, 40, true).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    for (const [L, w, bend, r, gg, b, k] of [
      [70000, 9000, 0.35, 1, 0.86, 0.66, 0.3],
      [82000, 3600, 0, 0.32, 0.62, 1, 0.34],
    ]) {
      const t = new THREE.Mesh(
        cone,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            ...u,
            uL: { value: new THREE.Vector4(L, w, bend, k) },
            uC: { value: new THREE.Vector3(r, gg, b) },
          },
          vertexShader: `uniform vec3 uAway; uniform vec4 uL; varying float vZ,vA; varying vec3 vN,vP; void main(){ vZ=position.z; vA=atan(position.y,position.x); vec3 f=uAway, s=normalize(cross(f,vec3(0.,1.,.01))), t=cross(s,f); float r=uL.y*(.10+.9*pow(vZ,.8)); vec3 n=s*position.x+t*position.y; vec3 p=f*vZ*uL.x+n*r+s*uL.x*uL.z*vZ*vZ; vN=(viewMatrix*vec4(n,0.)).xyz; vec4 q=viewMatrix*vec4(modelMatrix[3].xyz+vec3(700.,0.,0.)+p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
          fragmentShader: `uniform vec4 uL; uniform vec3 uC; uniform float uTime; varying float vZ,vA; varying vec3 vN,vP; ${FAST_NOISE} void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.6); float n=.55+1.2*fbm(vec3(cos(vA)*2.6,sin(vA)*2.6,vZ*(uL.z>.1?1.5:4.)-uTime*.05),5); gl_FragColor=vec4(uC*max(n,0.)*f*exp(-vZ*3.2)*(1.-vZ)*smoothstep(0.,.03,vZ)*uL.w,1.); }`,
        }),
      );
      t.frustumCulled = false;
      g.add(t);
    }
    return g;
  }
  /** Lets one sight drift past. Chooses something that belongs at this distance from the Sun. */
  meet(au: number, dir: THREE.Vector3, id?: string) {
    if (this.sight) return;
    if (!id) {
      const when = (k: string) => this.met.get(k) ?? -9,
        fit = Object.keys(SIGHTS).filter(
          (k) =>
            au >= SIGHTS[k].zone[0] &&
            au <= SIGHTS[k].zone[1] &&
            !(single(k) && this.passed.has(k)) &&
            this.count - when(k) > 2,
        );
      if (!fit.length) return; // better nothing than the same thing again
      const oldest = Math.min(...fit.map(when)),
        pool = fit.filter((k) => when(k) === oldest);
      id = pool[Math.floor(Math.random() * pool.length)]; // what was not seen for the longest time comes next
    }
    const key = id;
    this.met.set(key, ++this.count);
    this.passed.add(key);
    void this.build(key)
      .then((o) => {
        if (this.sight) return;
        const d = dir.clone(),
          up = new THREE.Vector3(0, 1, 0),
          x = new THREE.Vector3().crossVectors(d, up).normalize(),
          y = new THREE.Vector3().crossVectors(x, d),
          a = (Math.random() < 0.5 ? 1 : -1) * (0.15 + Math.random() * 0.5);
        if (SIGHTS[key].make && key !== 'comet') o.scale.setScalar(0.75 + Math.random() * 0.4);
        this.sight = {
          o,
          id: key,
          t: -DWELL,
          side: x
            .multiplyScalar(Math.random() < 0.5 ? -1 : 1)
            .multiplyScalar(Math.cos(a))
            .addScaledVector(y, Math.sin(a)),
          dir: d,
          spin: SIGHTS[key].make ? Math.random() * 300 : 0,
        };
        o.visible = true;
        this.scene.add(o);
        this.onSight({ id: key, name: SIGHTS[key].name, text: SIGHTS[key].text });
      })
      .catch(() => {});
  }
  /** A new flight: every spacecraft can be met again. */
  clear() {
    this.passed.clear();
    if (this.sight) {
      this.scene.remove(this.sight.o);
      this.sight = null;
    }
    this.ease = 1;
    for (const r of this.at) r.p.set(0, 0, 1e9);
  }
  /** Where the sight is, for its name on screen. */
  get mark() {
    const s = this.sight;
    return s && Math.abs(s.t) < DWELL * 0.62 ? { name: SIGHTS[s.id].name, p: s.o.position } : null;
  }

  update(
    dt: number,
    time: number,
    o: {
      cam: THREE.PerspectiveCamera;
      q: THREE.Quaternion;
      turn: THREE.Vector3;
      outside: boolean;
      zoom: number;
      toSun: THREE.Vector3;
      fwd: THREE.Vector3;
      throttle: number;
      boost: boolean;
      warp: number;
      speed: number;
      au: number;
      shine: THREE.Color;
      shineK: number;
      shineDir: THREE.Vector3;
    },
  ) {
    const c = this.camera,
      u = this.clock;
    u.uTime.value = time;
    u.uAway.value.copy(o.toSun).negate();
    const big = this.sight ? SIGHTS[this.sight.id].size : 0;
    c.fov = o.cam.fov;
    c.aspect = o.cam.aspect;
    c.quaternion.copy(o.cam.quaternion);
    c.near = 0.25;
    c.far = big > 1000 ? 160000 : 40000;
    c.clearViewOffset();
    const real = rig.real && !!this.real;
    this.ship.visible = o.outside && real;
    this.old.group.visible = o.outside && !real;
    this.old.dust.visible = !this.sight;
    if (o.outside)
      c.position
        .set(6 + o.turn.y * 4.2, 6.2 - o.turn.x * 2, 23 + o.warp * 8)
        .multiplyScalar(o.zoom)
        .applyQuaternion(c.quaternion);
    else c.position.set(0, 0, 0);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    const bank = Q1.setFromEuler(E1.set(o.turn.x * 0.18, o.turn.y * 0.16, o.turn.y * 0.45));
    this.ship.quaternion.copy(o.q).multiply(bank);
    this.old.group.quaternion.copy(this.ship.quaternion);
    const k = this.plume.uniforms.uK;
    k.value += (o.throttle * (o.boost ? 1.4 : 1) - k.value) * (1 - Math.exp(-dt * 6));
    this.old.set(o.throttle * (o.boost ? 1.5 : 1), time, o.speed * 60, o.warp);
    this.sun.position.copy(o.toSun).multiplyScalar(100);
    this.sun.intensity = 4.6;
    this.shine.position.copy(o.shineDir);
    this.shine.color.copy(o.shine);
    this.shine.groundColor.setRGB(0.03, 0.035, 0.05);
    this.shine.intensity = 0.3 + o.shineK * 1.3;
    this.scene.environmentIntensity = 0.9 + o.shineK;

    // A passing sight comes in fast, almost stops beside the window, and speeds away again.
    let v = Math.min(2600, 30 + o.speed * 2600);
    const s = this.sight;
    if (s) {
      const d = SIGHTS[s.id];
      s.t += dt * (o.throttle > 0.02 ? 1 : 0.35) * (o.boost ? 2.2 : 1);
      const A = d.near * 0.75,
        w = Math.log((2 * (d.size > 1000 ? 90000 : 26000)) / A) / DWELL,
        z = -A * Math.sinh(s.t * w);
      v = A * w * Math.cosh(s.t * w);
      this.ease = clamp(Math.abs(s.t) / DWELL, 0, 1) ** 4;
      s.o.position
        .copy(s.dir)
        .multiplyScalar(z + d.near * 1.25)
        .addScaledVector(s.side, d.near);
      s.spin += dt;
      if (d.file) s.o.rotation.set(0.35 + s.spin * 0.015, 0.8 + s.spin * 0.05, 0.12);
      else s.o.rotation.y = s.spin * (d.make === 'swarm' ? 0.004 : 0.02);
      if (s.t > DWELL) {
        this.scene.remove(s.o);
        this.sight = null;
        this.ease = 1;
      }
    }
    this.flow += (v - this.flow) * (s ? 1 : 1 - Math.exp(-dt * 2));
    // Loose rocks: many in the asteroid belt, few elsewhere.
    const belt = smoothstep(o.au, 1.7, 2.2) * (1 - smoothstep(o.au, 3.6, 4.4));
    this.density +=
      ((s && SIGHTS[s.id].size < 400 ? 0.15 : 0.12 + 0.88 * belt) * (o.shineK > 0.02 ? 0 : 1) -
        this.density) *
      (1 - Math.exp(-dt));
    const show = this.density * this.at.length,
      cnt = [0, 0, 0, 0];
    const X = V1.crossVectors(
        o.fwd,
        Math.abs(o.fwd.y) > 0.95 ? V4.set(1, 0, 0) : V4.set(0, 1, 0),
      ).normalize(),
      Y = V2.crossVectors(X, o.fwd);
    this.at.forEach((r, i) => {
      r.p.addScaledVector(o.fwd, -this.flow * dt * lerp(1, 0.6, (i % 7) / 7));
      const along = r.p.dot(o.fwd);
      if (along < -900 || r.p.lengthSq() > 4e8) {
        if (i > show) return;
        const a = Math.random() * 6.283,
          d = 60 + r.r * 3 + 1700 * Math.random() ** 0.8,
          first = r.p.lengthSq() > 1e16;
        r.p
          .copy(o.fwd)
          .multiplyScalar(first ? -800 + Math.random() * 12000 : 9000 + Math.random() * 5000)
          .addScaledVector(X, Math.cos(a) * d)
          .addScaledVector(Y, Math.sin(a) * d * 0.6);
      }
      r.a += r.w * dt;
      M1.compose(r.p, Q1.setFromAxisAngle(r.ax, r.a), V3.setScalar(r.r));
      const m = this.rocks[r.k];
      m.setMatrixAt(cnt[r.k]++, M1);
    });
    this.rocks.forEach((m, i) => {
      m.count = cnt[i];
      m.instanceMatrix.needsUpdate = true;
    });
  }
}
const DWELL = 13,
  V1 = new THREE.Vector3(),
  V2 = new THREE.Vector3(),
  V3 = new THREE.Vector3(),
  V4 = new THREE.Vector3(),
  Q1 = new THREE.Quaternion(),
  E1 = new THREE.Euler(),
  M1 = new THREE.Matrix4();

/** A stone that is large enough to be nearly round. */
function rounder(from: THREE.BufferGeometry) {
  const g = from.clone(),
    p = g.getAttribute('position'),
    n = g.getAttribute('normal'),
    v = new THREE.Vector3(),
    u = new THREE.Vector3(),
    w = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    u.copy(v).normalize();
    v.lerp(u, 0.74);
    p.setXYZ(i, v.x, v.y, v.z);
    w.fromBufferAttribute(n, i).lerp(u, 0.6).normalize();
    n.setXYZ(i, w.x, w.y, w.z);
  }
  return g;
}
/** Two thin rings of ice around a small world. */
function rings() {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(1320, 1900, 160, 1),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `varying float vR,vA; void main(){ vR=length(position.xy); vA=atan(position.y,position.x); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying float vR,vA; float band(float a,float b){ return smoothstep(a-9.,a+9.,vR)*(1.-smoothstep(b-9.,b+9.,vR)); } void main(){ float g=.82+.10*sin(vR*.045)+.06*sin(vR*.11+1.); float a=band(1390.,1560.)*.80+band(1700.,1770.)*.50; gl_FragColor=vec4(vec3(.62,.62,.64)*g*(.9+.1*sin(vA*3.)),a*g); }`,
    }),
  );
  m.rotation.set(-Math.PI / 2 + 0.38, 0.22, 0);
  return m;
}
/** A cratered, lumpy stone of about radius 1. */
const stones = new Map<string, THREE.BufferGeometry>();
export function rock(seed: number, detail: number) {
  const key = `${seed}:${detail}`;
  let g = stones.get(key);
  if (g) return g;
  g = new THREE.SphereGeometry(1, detail * 2, detail);
  const p = g.getAttribute('position'),
    v = new THREE.Vector3(),
    R = (n: number) => {
      const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
  const waves = Array.from({ length: 26 }, (_, i) => ({
    d: new THREE.Vector3(R(i) - 0.5, R(i + 40) - 0.5, R(i + 80) - 0.5)
      .normalize()
      .multiplyScalar(1.3 * 1.22 ** i),
    h: R(i + 120) * 6.283,
    a: 0.17 / 1.22 ** (i * 0.92),
  }));
  const pits = Array.from({ length: detail > 40 ? 90 : 22 }, (_, i) => ({
      d: new THREE.Vector3(R(i + 200) - 0.5, R(i + 300) - 0.5, R(i + 400) - 0.5).normalize(),
      r: 0.04 + 0.34 * R(i + 500) ** 4,
    })),
    squash = new THREE.Vector3(1.2, 0.78 + 0.2 * R(9), 0.86 + 0.2 * R(10));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1;
    for (const w of waves) r += w.a * Math.sin(v.dot(w.d) * 2 + w.h);
    for (const c of pits) {
      const d = v.distanceTo(c.d) / c.r;
      if (d < 1.5) r += c.r * (d < 1 ? (d * d - 1) * 0.34 + 0.05 : 0.05 * (1.5 - d) * 2);
    }
    p.setXYZ(i, v.x * r * squash.x, v.y * r * squash.y, v.z * r * squash.z);
  }
  g.computeVertexNormals(); // close the seam of the sphere
  const n = g.getAttribute('normal'),
    W = detail * 2;
  for (let j = 0; j <= detail; j++) {
    const a = j * (W + 1),
      b = a + W;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z);
    n.setXYZ(b, v.x, v.y, v.z);
  }
  stones.set(key, g);
  return g;
}
/** Bare rock with grain, small pits and dust, whatever its size. */
export function rockMaterial(
  noise: { value: THREE.Texture | null },
  tint: [number, number, number] = [0.165, 0.15, 0.136],
) {
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...tint), roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    s.uniforms.tNz = noise;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vO; precision highp sampler3D; ${FAST_NOISE} float hgt(vec3 p){ float a=fbm(p*3.,5); float c=0.; for(int i=0;i<3;i++){ vec3 q=p*(5.+float(i)*8.); float n=gnoise(q+float(i)*9.); c-=smoothstep(.22,.42,n)*(.5-.13*float(i)); } return a*1.1+c*.55; }`,
      )
      .replace(
        '#include <map_fragment>',
        `float hh=hgt(vO); diffuseColor.rgb*=clamp(.86+hh*.65+fbm(vO*1.3+4.,3)*.7,.25,1.7); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.16,.97,.80),smoothstep(-.1,.3,fbm(vO*2.+8.,3)));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); float hx=dFdx(hh), hy=dFdy(hh); vec3 r1=cross(sy,normal), r2=cross(normal,sx); float det=dot(sx,r1); float sc=length(sx)/max(length(dFdx(vO)),1e-7)*.055; vec3 g=sign(det)*(hx*r1+hy*r2)*sc; normal=normalize(abs(det)*normal-g); }`,
      );
  };
  m.envMapIntensity = 0.12;
  m.customProgramCacheKey = () => 'rock';
  return m;
}
