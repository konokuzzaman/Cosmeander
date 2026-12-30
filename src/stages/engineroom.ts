import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { choose, h, slider } from '../lib/playui';
import { ENGINES, G0, engine } from '../lib/rocketry';
import type { Ambience } from '../lib/ambience';

const { clamp, lerp } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type Cycle = 'gas' | 'staged' | 'full' | 'expander' | 'electric' | 'nuclear';
/** How each engine drives its pumps, and the pressure in its chamber in bar where it is known. */
const HOW: Record<string, [Cycle, number, number]> = {
  merlin: ['gas', 97, 16],
  merlinv: ['gas', 97, 165],
  raptor: ['full', 300, 34],
  raptorv: ['full', 300, 100],
  f1: ['gas', 70, 16],
  j2: ['gas', 53, 27],
  rs25: ['staged', 206, 69],
  rl10: ['expander', 44, 84],
  rutherford: ['electric', 0, 12],
  rutherfordv: ['electric', 0, 100],
  nerva: ['nuclear', 31, 100],
};
const CYCLE: Record<Cycle, [string, string]> = {
  gas: [
    'Gas generator',
    'A small side burner spins the pumps. Its sooty smoke is thrown away beside the nozzle. Simple and strong, but a little fuel is wasted.',
  ],
  staged: [
    'Staged combustion',
    'Fuel burns twice. First a little, to spin the pumps, then all of it in the main chamber. Nothing is thrown away, but the pipes must hold enormous pressure.',
  ],
  full: [
    'Full flow',
    'Both liquids are turned to gas and drive their own pump, and all of it ends in the main chamber. Very hard to build: Raptor was the first of its kind to fly.',
  ],
  expander: [
    'Expander',
    'There is no second fire. Cold hydrogen flows through the hot wall, warms up, swells, and that alone spins the pumps.',
  ],
  electric: [
    'Electric pumps',
    'Batteries and motors drive the pumps. Easy to build and to steer, but empty batteries are dead weight.',
  ],
  nuclear: [
    'Nuclear heat',
    'There is no fire at all. Hydrogen streams through a hot reactor and shoots out, almost twice as fast as from the best burning engine.',
  ],
};
const COL = {
  kerosene: V(1.0, 0.42, 0.1),
  methane: V(0.75, 0.35, 1.0),
  hydrogen: V(1.0, 0.3, 0.45),
  nuclear: V(1.0, 0.3, 0.45),
  oxygen: V(0.18, 0.55, 1.0),
  hot: V(1.0, 0.72, 0.18),
};
interface Tag {
  n: HTMLElement;
  at: THREE.Vector3;
  side: number;
}

/** A real rocket engine, sawn in half while it runs. */
export class EngineRoom implements Play {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  exposure = 1;
  bloom = 0.34;
  tone = 0.3;
  overlay = null;
  near = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  id = 'rs25';
  fire = 0;
  goal = 0;
  private g = new THREE.Group();
  private spin: { o: THREE.Object3D; k: number }[] = [];
  private flows: THREE.ShaderMaterial[] = [];
  private flame: THREE.ShaderMaterial | null = null;
  private tags: Tag[] = [];
  private yaw = 0.35;
  private yawT = 0.35;
  private pit = 0.12;
  private pitT = 0.12;
  private far = 24;
  private farT = 17;
  private ui: PlayUi | null = null;
  private rpm = 0;
  private names = true;
  private hotM: THREE.MeshStandardMaterial | null = null;
  onBack: () => void = () => {};
  constructor(
    private r: THREE.WebGLRenderer,
    private am: Ambience,
  ) {}
  private ready = false;
  async warm() {
    if (!this.ready) {
      this.ready = true;
      const room = new THREE.Scene(),
        add = (c: number, k: number, s: [number, number, number], p: [number, number, number]) => {
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(...s),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) }),
          );
          m.position.set(...p);
          room.add(m);
        };
      room.background = new THREE.Color(0x05060a);
      add(0xbfd4ff, 7, [6, 0.1, 3], [-3, 6, 2]);
      add(0xffd9b0, 6, [0.1, 5, 3], [7, 1, 1]);
      add(0x7f9cff, 2.5, [0.1, 4, 6], [-8, 0, -2]);
      add(0xffffff, 1.6, [8, 3, 0.1], [0, 2, 9]);
      add(0x202431, 1, [20, 0.1, 20], [0, -6, 0]);
      const p = new THREE.PMREMGenerator(this.r);
      this.scene.environment = p.fromScene(room, 0.03).texture;
      p.dispose();
      this.scene.background = new THREE.Color(0x07080c);
      const s = new THREE.SpotLight(0xfff0dd, 260, 60, 0.6, 0.7);
      s.position.set(6, 11, 9);
      s.castShadow = true;
      s.shadow.mapSize.set(2048, 2048);
      s.shadow.bias = -0.0004;
      s.shadow.normalBias = 0.02;
      const s2 = new THREE.DirectionalLight(0x8fb0ff, 0.7);
      s2.position.set(-7, 4, 3);
      const fl = new THREE.Mesh(
        new THREE.CircleGeometry(40, 64).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.55, metalness: 0.1 }),
      );
      fl.position.y = -7.4;
      fl.receiveShadow = true;
      this.scene.add(s, s.target, s2, fl, this.g);
      this.scene.fog = new THREE.Fog(0x07080c, 18, 46);
    }
    this.build();
    await this.r.compileAsync(this.scene, this.camera).catch(() => {});
  }
  show(id: string) {
    this.id = id;
    if (this.ready) {
      this.build();
      if (this.ui) {
        const c = CYCLE[HOW[id][0]];
        this.ui.title('Inside a rocket engine', engine(id).name, `${c[0]}. ${c[1]}`);
        this.panel();
        this.label();
      }
    }
  }
  private tube(p: [number, number, number][], r: number, c: THREE.Vector3, speed: number, cut = false) {
    const cv = new THREE.CatmullRomCurve3(
        p.map((q) => V(...q)),
        false,
        'catmullrom',
        0.25,
      ),
      g = new THREE.TubeGeometry(cv, 90, r, 18),
      m = new THREE.ShaderMaterial({
        uniforms: {
          uC: { value: c },
          uT: { value: 0 },
          uK: { value: 0 },
          uL: { value: cv.getLength() / r },
          uS: { value: speed },
        },
        vertexShader:
          'varying vec2 u; varying vec3 n,v; void main(){ u=uv; vec4 q=modelViewMatrix*vec4(position,1.); n=normalize(normalMatrix*normal); v=normalize(q.xyz); gl_Position=projectionMatrix*q; }',
        fragmentShader: `varying vec2 u; varying vec3 n,v; uniform vec3 uC; uniform float uT,uK,uL,uS; float h(float x){ return fract(sin(x*91.7)*4375.5); } void main(){ float x=u.x*uL*.5-uT*uS*7., s=0.; for(int i=0;i<3;i++){ float f=float(i), q=x*(.6+.5*f)+f*7., a=floor(q), l=u.y*6.2832+f*2.; s+=smoothstep(.55,1.,h(a+f*13.))*sin(3.1416*fract(q))*(.5+.5*cos(l*2.+h(a)*6.28)); } float fr=pow(max(1.-abs(dot(n,v)),0.),2.4), sp=pow(max(dot(reflect(v,n),normalize(vec3(.4,.8,.5))),0.),60.); vec3 c=uC*(.10+.16*max(n.y,0.)+uK*(.35+1.0*s))+vec3(fr)*.16+vec3(sp)*.9; gl_FragColor=vec4(c,1.); }`,
      });
    const o = new THREE.Mesh(g, m);
    o.castShadow = !cut;
    this.flows.push(m);
    this.g.add(o);
    return cv;
  }
  private pump(x: number, y: number, c: THREE.Vector3, size: number, turbine: boolean) {
    const G = new THREE.Group();
    G.position.set(x, y, 0);
    this.g.add(G);
    const steel = new THREE.MeshStandardMaterial({
        color: 0xa7abb3,
        metalness: 0.92,
        roughness: 0.3,
        side: THREE.DoubleSide,
      }),
      dark = new THREE.MeshStandardMaterial({
        color: 0x4d5058,
        metalness: 0.85,
        roughness: 0.42,
        side: THREE.DoubleSide,
      }),
      wheel = new THREE.MeshStandardMaterial({
        color: new THREE.Color(c.x, c.y, c.z).lerp(new THREE.Color(0.8, 0.8, 0.85), 0.55),
        metalness: 0.8,
        roughness: 0.25,
        side: THREE.DoubleSide,
      });
    // housing, back half only
    const pr = [
      [0.16, 1.05],
      [0.42, 1.05],
      [0.42, 0.75],
      [0.78, 0.55],
      [0.88, 0.25],
      [0.78, -0.05],
      [0.5, -0.2],
      [0.5, -0.45],
      [0.74, -0.55],
      [0.74, -0.95],
      [0.3, -1.05],
    ].map(([a, b]) => new THREE.Vector2(a * size, b * size));
    const sh = new THREE.Mesh(new THREE.LatheGeometry(pr, 48, Math.PI / 2, Math.PI), dark);
    sh.castShadow = sh.receiveShadow = true;
    G.add(sh);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(0.8 * size, 0.09 * size, 14, 40, Math.PI).rotateX(Math.PI / 2).rotateY(Math.PI),
      steel,
    );
    rim.position.y = 0.25 * size;
    G.add(rim);
    const R = new THREE.Group();
    G.add(R);
    R.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075 * size, 0.075 * size, 2.2 * size, 20), steel));
    const imp = new THREE.Group();
    imp.position.y = 0.22 * size;
    R.add(imp);
    imp.add(
      new THREE.Mesh(new THREE.ConeGeometry(0.62 * size, 0.42 * size, 40).translate(0, 0.1 * size, 0), wheel),
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.2832,
        pts: number[] = [],
        ix: number[] = [];
      for (let j = 0; j <= 10; j++) {
        const t = j / 10,
          r = lerp(0.12, 0.66, t) * size,
          b = a + t * 1.1,
          y0 = lerp(0.24, -0.1, t) * size,
          y1 = y0 + lerp(0.3, 0.13, t) * size;
        pts.push(Math.cos(b) * r, y0, Math.sin(b) * r, Math.cos(b) * r, y1, Math.sin(b) * r);
        if (j < 10) {
          const q = j * 2;
          ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.setIndex(ix);
      g.computeVertexNormals();
      imp.add(new THREE.Mesh(g, wheel));
    }
    if (turbine) {
      const hot = new THREE.MeshStandardMaterial({
        color: 0xb88a5a,
        metalness: 0.9,
        roughness: 0.3,
        side: THREE.DoubleSide,
      });
      for (const y0 of [-0.66, -0.82]) {
        R.add(
          new THREE.Mesh(
            new THREE.CylinderGeometry(0.42 * size, 0.42 * size, 0.09 * size, 40).translate(0, y0 * size, 0),
            hot,
          ),
        );
        for (let i = 0; i < 34; i++) {
          const b = new THREE.Mesh(new THREE.BoxGeometry(0.2 * size, 0.1 * size, 0.02 * size), hot),
            a = (i / 34) * 6.2832;
          b.position.set(Math.cos(a) * 0.53 * size, y0 * size, Math.sin(a) * 0.53 * size);
          b.rotation.set(0.7, -a, 0, 'YXZ');
          R.add(b);
        }
      }
    } else {
      const coil = new THREE.MeshStandardMaterial({ color: 0xc8713a, metalness: 0.9, roughness: 0.35 });
      for (let i = 0; i < 10; i++) {
        const a = Math.PI + (i / 9) * Math.PI,
          m = new THREE.Mesh(new THREE.CapsuleGeometry(0.06 * size, 0.26 * size, 6, 12), coil);
        m.position.set(Math.cos(a) * 0.56 * size, -0.74 * size, Math.sin(a) * 0.56 * size);
        G.add(m);
      }
      R.add(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.36 * size, 0.36 * size, 0.4 * size, 32).translate(0, -0.74 * size, 0),
          steel,
        ),
      );
    }
    this.spin.push({ o: R, k: turbine ? 1 : 0.8 });
    return G;
  }
  private build() {
    const e = engine(this.id),
      [cy, , ratio] = HOW[this.id],
      G = this.g;
    G.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.geometry.dispose();
    });
    G.clear();
    this.spin = [];
    this.flows = [];
    const fuel = COL[e.fuel as 'kerosene'],
      nuke = cy === 'nuclear',
      long = clamp(3.0 + Math.sqrt(ratio) * 0.26, 3.9, 5.7),
      rt = 0.42,
      re = clamp(rt * Math.sqrt(ratio) * 0.62, 1.15, 2.5),
      rc = nuke ? 0.98 : 0.86;
    // the inner wall, from the injector down to the end of the bell
    const inner: THREE.Vector2[] = [],
      push = (r: number, y: number) => inner.push(new THREE.Vector2(r, y));
    for (let i = 0; i <= 8; i++) push(rc, 1.9 - (nuke ? 1.5 : 1.0) * (i / 8));
    const y0 = nuke ? 0.4 : 0.9;
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      push(rt + (rc - rt) * (0.5 + 0.5 * Math.cos(Math.PI * t)), y0 - (y0 + 0.05) * t);
    }
    for (let i = 1; i <= 40; i++) {
      const t = i / 40;
      push(rt + (re - rt) * (1 - Math.pow(1 - t, 1.9)) * 1.0, -0.05 - long * Math.pow(t, 1.12));
    }
    const wall = (y: number) => lerp(0.075, 0.15, clamp((y + 1.6) / 2.2, 0, 1)),
      outer = inner.map((p) => new THREE.Vector2(p.x + wall(p.y), p.y));
    const metal = new THREE.MeshStandardMaterial({
        color: 0x8b8e95,
        metalness: 0.9,
        roughness: 0.34,
        side: THREE.DoubleSide,
      }),
      copper = (this.hotM = new THREE.MeshStandardMaterial({
        color: 0xb8734a,
        metalness: 0.95,
        roughness: 0.32,
        side: THREE.DoubleSide,
        emissive: 0xff5a1a,
        emissiveIntensity: 0,
      }));
    // fine cooling channels run down the wall
    copper.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vQ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vQ;')
        .replace(
          '#include <emissivemap_fragment>',
          `float ch=sin(atan(vQ.z,vQ.x)*150.); diffuseColor.rgb*=.72+.28*ch; totalEmissiveRadiance*=exp(-pow((vQ.y+.05)*1.1,2.))+.22*smoothstep(-3.,1.,vQ.y);`,
        );
    };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, y = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.y = y;
      o.castShadow = o.receiveShadow = true;
      G.add(o);
      return o;
    };
    add(new THREE.LatheGeometry(inner, 120, Math.PI / 2, Math.PI), copper);
    add(new THREE.LatheGeometry(outer, 120, Math.PI / 2, Math.PI), metal);
    // the sawn edges
    for (const s of [1, -1]) {
      const sh = new THREE.Shape();
      inner.forEach((p, i) => (i ? sh.lineTo(p.x * s, p.y) : sh.moveTo(p.x * s, p.y)));
      [...outer].reverse().forEach((p) => sh.lineTo(p.x * s, p.y));
      add(
        new THREE.ShapeGeometry(sh),
        new THREE.MeshStandardMaterial({
          color: 0xd9b48e,
          metalness: 0.7,
          roughness: 0.4,
          side: THREE.DoubleSide,
        }),
      );
      for (let i = 3; i < inner.length - 4; i += 2) {
        const p = inner[i],
          o = new THREE.Mesh(
            new THREE.CircleGeometry(wall(p.y) * 0.26, 10),
            new THREE.MeshBasicMaterial({
              color: new THREE.Color(fuel.x, fuel.y, fuel.z).multiplyScalar(0.9),
            }),
          );
        o.position.set((p.x + wall(p.y) / 2) * s, p.y, 0.006);
        G.add(o);
      }
    }
    for (let i = 0; i < 7; i++) {
      const t = (i + 1) / 8,
        p = outer[23 + Math.floor(t * 39)],
        o = new THREE.Mesh(
          new THREE.TorusGeometry(p.x + 0.02, 0.035, 10, 70, Math.PI).rotateX(-Math.PI / 2),
          metal,
        );
      o.position.y = p.y;
      o.castShadow = true;
      G.add(o);
    }
    // injector: a plate full of small jets, or a reactor
    if (nuke) {
      const rod = new THREE.MeshStandardMaterial({
        color: 0x35373d,
        metalness: 0.5,
        roughness: 0.5,
        emissive: 0xff7a2a,
        emissiveIntensity: 0,
      });
      this.hotM = rod;
      for (let i = -7; i <= 7; i++)
        for (let j = 0; j < 7; j++) {
          const x = i * 0.118 + (j % 2) * 0.059,
            z = -j * 0.105;
          if (x * x + z * z > 0.82) continue;
          const o = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), rod);
          o.position.set(x, 1.15, z - 0.03);
          G.add(o);
        }
    } else {
      const jets = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.022, 0.03, 0.14, 10),
          new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 0.9, roughness: 0.25 }),
          260,
        ),
        M = new THREE.Matrix4();
      let n = 0;
      for (let r = 1; r <= 8; r++)
        for (let i = 0; i < r * 7 && n < 260; i++) {
          const a = Math.PI + (i / (r * 7 - 1)) * Math.PI;
          jets.setMatrixAt(n++, M.makeTranslation(Math.cos(a) * r * 0.1, 1.86, Math.sin(a) * r * 0.1));
        }
      jets.count = n;
      G.add(jets);
    }
    const dome = [
      [0.0, 2.75],
      [0.45, 2.68],
      [0.8, 2.45],
      [rc + 0.14, 2.12],
      [rc + 0.14, 1.86],
    ].map(([a, b]) => new THREE.Vector2(a, b));
    add(new THREE.LatheGeometry(dome, 64, Math.PI / 2, Math.PI), metal);
    add(
      new THREE.CylinderGeometry(rc + 0.1, rc + 0.1, 0.09, 64, 1, false, Math.PI / 2, Math.PI),
      metal,
      1.98,
    );
    add(new THREE.CylinderGeometry(rc + 0.1, rc + 0.1, 0.09, 64, 1, false, Math.PI / 2, Math.PI), metal, 2.2);
    // flame: the gas on the sawn plane, and the plume below it
    const end = -0.05 - long,
      N = 64,
      P: number[] = [],
      U: number[] = [],
      I: number[] = [],
      prof = (y: number) => {
        for (let i = 1; i < inner.length; i++)
          if (inner[i].y <= y) {
            const a = inner[i - 1],
              b = inner[i],
              t = (y - a.y) / (b.y - a.y || 1);
            return a.x + (b.x - a.x) * t;
          }
        return re;
      };
    for (let i = 0; i <= N; i++) {
      const t = i / N,
        y = lerp(1.78, end - 3.3, t),
        r = y > end ? prof(y) * 0.985 : re * (1 + (end - y) * 0.03);
      for (let j = 0; j <= 12; j++) {
        const s = j / 6 - 1;
        P.push(s * r, y, 0);
        U.push(s, y);
      }
      if (i < N)
        for (let j = 0; j < 12; j++) {
          const a = i * 13 + j;
          I.push(a, a + 13, a + 1, a + 13, a + 14, a + 1);
        }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    fg.setIndex(I);
    this.flame = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uT: { value: 0 },
        uK: { value: 0 },
        uE: { value: end },
        uH: { value: e.fuel === 'kerosene' ? 0 : e.fuel === 'methane' ? 0.75 : 1 },
        uN: { value: nuke ? 1 : 0 },
      },
      vertexShader:
        'varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 u; uniform float uT,uK,uE,uH,uN; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
      void main(){ float x=u.x,y=u.y, e=1.-x*x; float v=mix(2.,26.,smoothstep(1.2,-1.8,y)); float a=n(vec2(x*7.,y*mix(3.,.8,smoothstep(1.,-1.,y))+uT*v)), b=n(vec2(x*17.+4.,y*mix(7.,1.6,smoothstep(1.,-1.,y))+uT*v*1.3)); float hot=smoothstep(uE-1.,.6,y); vec3 k=mix(vec3(1.,.42,.10),vec3(1.,.80,.45),hot), hy=mix(vec3(.45,.55,1.),vec3(1.,.82,.72),hot); vec3 c=mix(k,hy,uH); float br=mix(.55,2.4,pow(hot,1.6))*(.65+.45*a+.35*b);
        float jets=smoothstep(1.78,1.2,y); br*=mix(.35+.9*step(.45,fract(x*8.)),1.,jets); float p=1.; if(y<uE){ float d=uE-y; p=exp(-d*.42); float dm=abs(fract(d*.62+.12)-.5)*2., tri=smoothstep(.0,.25,(1.-abs(x)*1.25)-abs(dm-.12)*1.3); c=mix(c,vec3(1.,.86,.70),tri*.7); br=br*.8+tri*1.6*exp(-d*.35); e*=smoothstep(1.,.55,abs(x)+d*.02); } if(uN>.5){ c=mix(vec3(.55,.60,1.),vec3(1.,.75,.6),hot); br*=.5*smoothstep(1.5,.2,y); }
        gl_FragColor=vec4(c*br*p*uK*(.35+.65*e)*.40,1.); }`,
    });
    const fm = new THREE.Mesh(fg, this.flame);
    fm.position.z = -0.01;
    fm.renderOrder = 5;
    fm.frustumCulled = false;
    G.add(fm);
    const glow = new THREE.PointLight(e.fuel === 'kerosene' ? 0xffa050 : 0xffc8a0, 0, 16, 1.6);
    glow.position.set(0, -0.4, 1.2);
    glow.name = 'glow';
    G.add(glow);
    // pumps, pipes and burners
    const tb = cy !== 'electric',
      L = -2.35,
      Rr = 2.35;
    this.pump(L, 2.2, fuel, 0.95, tb);
    if (!nuke) this.pump(Rr, 2.2, COL.oxygen, 0.95, tb);
    this.tube(
      [
        [L, 5.6, 0],
        [L, 4.6, 0],
        [L, 3.3, 0],
      ],
      0.24,
      fuel,
      0.5,
    );
    if (!nuke)
      this.tube(
        [
          [Rr, 5.6, 0],
          [Rr, 4.6, 0],
          [Rr, 3.3, 0],
        ],
        0.24,
        COL.oxygen,
        0.5,
      );
    const yb = -0.05 - long * 0.62,
      rb = prof(yb) + 0.16;
    this.tube(
      [
        [L - 0.75, 2.4, 0],
        [L - 1.0, 1.4, 0],
        [L - 0.95, -1.4, 0],
        [-rb - 0.7, yb + 0.1, -0.05],
        [-rb - 0.02, yb, -0.1],
      ],
      0.17,
      fuel,
      0.9,
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(rb + 0.03, 0.12, 16, 70, Math.PI).rotateX(-Math.PI / 2),
      metal,
    );
    ring.position.y = yb;
    ring.castShadow = true;
    G.add(ring);
    if (!nuke)
      this.tube(
        [
          [Rr - 0.7, 2.45, 0],
          [1.4, 3.0, 0],
          [0.75, 3.35, 0],
          [0.12, 3.2, 0],
          [0, 2.75, 0],
        ],
        0.18,
        COL.oxygen,
        0.9,
      );
    if (cy === 'gas') {
      this.burner(0.0, 4.35, 0.42);
      this.tube(
        [
          [L + 0.65, 2.9, 0],
          [-1.2, 4.0, 0],
          [-0.35, 4.5, 0],
        ],
        0.08,
        fuel,
        1.2,
      );
      this.tube(
        [
          [Rr - 0.6, 2.9, 0],
          [1.2, 4.0, 0],
          [0.35, 4.5, 0],
        ],
        0.08,
        COL.oxygen,
        1.2,
      );
      this.tube(
        [
          [-0.3, 4.15, -0.2],
          [-1.0, 3.3, -0.4],
          [L + 0.75, 1.55, -0.1],
        ],
        0.12,
        COL.hot,
        1.5,
      );
      this.tube(
        [
          [0.3, 4.15, -0.2],
          [1.0, 3.3, -0.4],
          [Rr - 0.75, 1.55, -0.1],
        ],
        0.12,
        COL.hot,
        1.5,
      );
      this.tube(
        [
          [Rr + 0.1, 1.1, 0],
          [Rr + 0.3, 0.2, 0],
          [Rr + 0.25, -2.0, 0],
          [Rr + 0.1, end + 0.6, 0],
        ],
        0.2,
        COL.hot,
        1.4,
      );
    }
    if (cy === 'staged' || cy === 'full') {
      this.burner(L, 0.35, 0.42);
      this.burner(Rr, 0.35, 0.42);
      this.tube(
        [
          [L, 0.8, 0],
          [L, 1.0, 0],
          [L, 1.25, 0],
        ],
        0.2,
        COL.hot,
        1.4,
      );
      this.tube(
        [
          [Rr, 0.8, 0],
          [Rr, 1.0, 0],
          [Rr, 1.25, 0],
        ],
        0.2,
        COL.hot,
        1.4,
      );
      this.tube(
        [
          [L + 0.7, 1.55, -0.1],
          [-1.5, 2.1, -0.1],
          [-1.0, 2.35, -0.1],
        ],
        0.2,
        COL.hot,
        1.5,
      );
      this.tube(
        [
          [Rr - 0.7, 1.55, -0.1],
          [1.5, 2.1, -0.1],
          [1.0, 2.35, -0.1],
        ],
        0.2,
        COL.hot,
        1.5,
      );
      this.tube(
        [
          [rb, yb, -0.1],
          [rb + 1.2, yb + 0.5, -0.3],
          [Rr + 0.2, -0.8, 0],
          [Rr, -0.1, 0],
        ],
        0.1,
        fuel,
        1.1,
      );
      this.tube(
        [
          [L - 0.6, 1.0, 0.1],
          [L - 0.5, 0.4, 0.15],
          [L - 0.35, 0.35, 0.1],
        ],
        0.09,
        fuel,
        1.1,
      );
    }
    if (cy === 'expander' || nuke) {
      this.tube(
        [
          [-rc - 0.15, 1.5, 0],
          [-1.35, 1.6, 0],
          [L + 0.72, 1.6, 0],
        ],
        0.15,
        V(1, 0.5, 0.35),
        1.3,
      );
      this.tube(
        [
          [L + 0.6, 1.2, -0.2],
          [-1.35, 2.5, -0.3],
          [-0.6, 3.1, -0.1],
          [0, 2.75, 0],
        ],
        0.15,
        V(1, 0.5, 0.35),
        1.3,
      );
      if (!nuke)
        this.tube(
          [
            [L, 1.15, 0.0],
            [L + 0.5, 0.3, 0.35],
            [0, 0.35, 1.0],
            [Rr - 0.5, 0.3, 0.35],
            [Rr, 1.15, 0],
          ],
          0.1,
          V(1, 0.5, 0.35),
          1.2,
        );
    }
    if (cy === 'electric') {
      const bat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.5, metalness: 0.4 });
      for (const x of [L, Rr]) {
        add(new THREE.BoxGeometry(0.9, 0.7, 0.6), bat, 0.2).position.x = x;
        this.tube(
          [
            [x, 0.55, 0.1],
            [x + 0.25, 0.85, 0.2],
            [x, 1.2, 0.05],
          ],
          0.05,
          V(1, 0.85, 0.3),
          2.2,
        );
      }
    }
    G.position.y = (long - 4.5) * 0.45;
    this.label();
    this.farT = 17;
  }
  private burner(x: number, y: number, s: number) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(s, 40, 28, 0, Math.PI),
      new THREE.MeshStandardMaterial({
        color: 0x9a9da4,
        metalness: 0.9,
        roughness: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    m.rotation.y = Math.PI;
    m.position.set(x, y, 0);
    m.castShadow = true;
    const f = new THREE.Mesh(
      new THREE.CircleGeometry(s * 0.9, 40),
      new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        uniforms: {
          uT: { value: 0 },
          uK: { value: 0 },
          uC: { value: COL.hot },
          uS: { value: 1 },
          uL: { value: 1 },
        },
        vertexShader:
          'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'varying vec2 u; uniform float uT,uK; void main(){ float d=length(u), a=atan(u.y,u.x), f=.7+.3*sin(a*5.+uT*9.+d*9.)*sin(a*3.-uT*7.); gl_FragColor=vec4(mix(vec3(1.,.35,.06),vec3(1.,.8,.4),1.-d)*f*(1.-d*d)*uK*2.2,1.); }',
      }),
    );
    f.position.set(x, y, 0.01);
    this.flows.push(f.material as THREE.ShaderMaterial);
    this.g.add(m, f);
  }
  /** Small signs at the parts. */
  private label() {
    if (!this.ui) return;
    const e = engine(this.id),
      [cy, bar, ratio] = HOW[this.id],
      end = -0.05 - clamp(3.0 + Math.sqrt(ratio) * 0.26, 3.9, 5.7),
      F = e.fuel === 'nuclear' ? 'Hydrogen' : e.fuel[0].toUpperCase() + e.fuel.slice(1),
      T: [string, string, number, number, number][] = [
        [`${F}`, 'from the tank', -2.35, 5.2, -1],
        [
          cy === 'nuclear' ? 'Turbopump' : 'Fuel pump',
          cy === 'electric' ? 'driven by a motor' : 'driven by the wheel below it',
          -2.9,
          2.5,
          -1,
        ],
        ...(cy === 'nuclear'
          ? ([['Reactor', 'about 2,000 °C', 0.7, 1.2, 1]] as [string, string, number, number, number][])
          : ([
              ['Oxygen', 'liquid, −183 °C', 2.35, 5.2, 1],
              ['Oxygen pump', '', 2.9, 2.5, 1],
              ['Injector', 'hundreds of small jets', 0.75, 1.9, 1],
              [
                'Combustion chamber',
                bar ? `${bar} times the pressure of air` : 'about 3,300 °C',
                0.7,
                1.1,
                1,
              ],
            ] as [string, string, number, number, number][])),
        ['Throat', 'here the gas passes the speed of sound', 0.45, -0.05, 1],
        ['Cooling', `cold ${F.toLowerCase()} flows inside the wall`, -1.0, -1.6, -1],
        ['Nozzle', 'the gas spreads, cools and speeds up', 1.0, end + 1.2, 1],
      ];
    if (cy === 'gas')
      T.push(
        ['Side burner', 'spins both pumps', 0.3, 4.5, 1],
        ['Its smoke', 'is thrown away here', 2.6, -2.4, 1],
      );
    if (cy === 'staged' || cy === 'full')
      T.push(
        ['First burner', 'a little fire for the pumps', -2.6, 0.3, -1],
        [cy === 'full' ? 'Second burner' : 'First burner', 'for the oxygen side', 2.6, 0.3, 1],
      );
    if (cy === 'electric') T.push(['Battery', '', -2.7, 0.2, -1]);
    this.ui.mid.replaceChildren();
    this.tags = T.map(([a, b, x, y, s]) => {
      const n = h('div', '', { className: `etag ${s < 0 ? 'l' : 'r'}` }, h('b', a), h('small', b));
      this.ui!.mid.append(n);
      return { n, at: V(x, y, 0), side: s };
    });
  }
  drag(dx: number, dy: number) {
    this.yawT = clamp(this.yawT - dx * 0.005, -1.15, 1.15);
    this.pitT = clamp(this.pitT + dy * 0.004, -0.35, 0.9);
  }
  wheel(d: number) {
    this.farT = clamp(this.farT * Math.exp(d * 0.001), 4, 22);
  }
  key(e: KeyboardEvent) {
    if (e.code === 'Space' && !e.repeat) {
      this.goal = this.goal > 0.01 ? 0 : 1;
      this.panel();
      return true;
    }
    return false;
  }
  update(dt: number, time: number) {
    this.fire += clamp(this.goal - this.fire, -dt * 0.9, dt * 0.55);
    const k = this.fire,
      e = 1 - Math.exp(-dt * 6);
    this.rpm += (k - this.rpm) * (1 - Math.exp(-dt * 1.6));
    for (const s of this.spin) s.o.rotation.y += dt * 26 * this.rpm * s.k;
    for (const m of this.flows) {
      m.uniforms.uT.value += dt * this.rpm;
      m.uniforms.uK.value = clamp(this.rpm * 1.3, 0, 1);
    }
    if (this.flame) {
      this.flame.uniforms.uT.value = time;
      this.flame.uniforms.uK.value = Math.pow(k, 1.3) * (0.96 + 0.04 * Math.sin(time * 51));
    }
    if (this.hotM) this.hotM.emissiveIntensity = this.rpm * k * (HOW[this.id][0] === 'nuclear' ? 2.6 : 0.7);
    const gl = this.g.getObjectByName('glow') as THREE.PointLight | undefined;
    if (gl) gl.intensity = k * 34 * (0.94 + 0.06 * Math.sin(time * 37));
    this.yaw += (this.yawT - this.yaw) * e;
    this.pit += (this.pitT - this.pit) * e;
    this.far += (this.farT - this.far) * e;
    const c = this.camera,
      wide = clamp(1.6 / c.aspect, 1, 2.4),
      sh = k * 0.006,
      r = this.far * wide;
    c.position.set(
      Math.sin(this.yaw + Math.sin(time * 0.12) * 0.05) * Math.cos(this.pit) * r,
      Math.sin(this.pit) * r - 0.2 + Math.sin(time * 47) * sh,
      Math.cos(this.yaw) * Math.cos(this.pit) * r,
    );
    c.lookAt(Math.sin(time * 61) * sh, -0.5, 0);
    if (innerWidth > 900)
      c.setViewOffset(
        innerWidth,
        innerHeight,
        innerWidth * 0.015,
        innerHeight * 0.02,
        innerWidth,
        innerHeight,
      );
    else c.clearViewOffset();
    c.updateMatrixWorld();
    this.am.engine(k * 0.55);
  }
  stop() {
    this.am.engine(0);
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    const e = engine(this.id);
    ui.title('Inside a rocket engine', e.name, `${CYCLE[HOW[this.id][0]][0]}. ${CYCLE[HOW[this.id][0]][1]}`);
    ui.dock([
      {
        text: 'Fire',
        icon: 'rocket',
        main: true,
        run: () => {
          this.goal = this.goal > 0.01 ? 0 : 1;
          this.panel();
        },
        on: () => this.goal > 0.01,
      },
      {
        text: 'Names',
        icon: 'info',
        run: () => {
          this.names = !this.names;
        },
        on: () => this.names,
      },
      { text: 'To the rocket builder', icon: 'tools', run: () => this.onBack() },
    ]);
    if (!this.fire) this.goal = 1;
    this.label();
    this.panel();
    ui.note('Drag to turn, scroll to come closer.', 6);
  }
  private panel() {
    const ui = this.ui;
    if (!ui) return;
    const e = engine(this.id),
      pick = choose(
        ENGINES.filter((q) => !/v$/.test(q.id)).map(
          (q) => [q.id, q.name.replace(/ (1D|2)$/, '')] as [string, string],
        ),
        this.id.replace(/v$/, '') === this.id ? this.id : this.id.slice(0, -1),
        (id) => this.show(id),
      );
    const F = e.sl || e.vac,
      isp = e.ispSl || e.isp,
      flow = F / (isp * G0);
    const s = slider(
      'Power',
      0,
      100,
      1,
      Math.round(this.goal * 100),
      (v) => `${v} %`,
      (v) => {
        this.goal = v / 100;
      },
    );
    ui.panel(
      h('p', 'Choose an engine', { className: 'kind' }),
      pick.box,
      s.box,
      h(
        'p',
        `At full power it swallows ${flow >= 100 ? Math.round(flow).toLocaleString('en') : flow.toFixed(1)} kg every second. The gas leaves at ${((isp * G0) / 1000).toFixed(1)} km/s and pushes with ${Math.round(F / G0 / 1000).toLocaleString('en')} tonnes${F / G0 < 5000 ? '' : `, about ${Math.max(1, Math.round(F / G0 / 1000 / 1.4)).toLocaleString('en')} cars`}.`,
        { className: 'soft' },
      ),
      h('p', e.note, { className: 'soft' }),
      h(
        'p',
        'Simplified so that you can see how it works. Real pumps sit much closer and turn up to 600 times a second.',
        { className: 'soft' },
      ),
    );
  }
  each() {
    const c = this.camera,
      w = innerWidth,
      hh = innerHeight,
      q = V();
    for (const t of this.tags) {
      q.copy(t.at).add(this.g.position).project(c);
      const px = (q.x * 0.5 + 0.5) * w,
        py = (0.5 - q.y * 0.5) * hh,
        on =
          this.names &&
          q.z < 1 &&
          w > 760 &&
          !(t.side < 0 ? px - 190 < 300 && py < 210 : px + 130 > w - 345 && py < 440);
      t.n.style.opacity = on ? '1' : '0';
      t.n.style.transform = `translate(${(q.x * 0.5 + 0.5) * w}px, ${(0.5 - q.y * 0.5) * hh}px)`;
    }
  }
}
