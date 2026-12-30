import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Play, PlayUi } from '../lib/playui';
import { h, pushes } from '../lib/playui';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { Sky } from '../lib/sky';
import { tube } from '../lib/creatures';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** Metres of ice and of water. Both are estimates: the ice may be 15 to 25 km thick, the sea 60 to 150 km deep. */
const ICE = 20000,
  FLOOR = 110000;
type Zone = 'crack' | 'melt' | 'roof' | 'open' | 'floor';
interface Kind {
  id: string;
  name: string;
  where: string;
  text: string;
}
/** Imagined animals. Each one is built around a real problem of life in the dark. */
export const KINDS: Kind[] = [
  {
    id: 'grazer',
    name: 'Roof walker',
    where: 'under the ice',
    text: 'It walks upside down and eats the thin film of cells that lives where salt water meets the ice. Its feet are hooks. The light at its belly shows it the cracks where food seeps in.',
  },
  {
    id: 'bell',
    name: 'Glow bell',
    where: 'anywhere',
    text: 'It drifts and pumps slowly to save strength. There is so little food that it moves only four times a minute. The light tells others of its kind: here I am.',
  },
  {
    id: 'ribbon',
    name: 'Light ribbon',
    where: 'in the open sea',
    text: 'Forty metres long and as thin as paper. A long body catches the falling crumbs of food in a sea that is mostly empty.',
  },
  {
    id: 'giant',
    name: 'The Old One',
    where: 'in the deep',
    text: 'As large as a blue whale and very slow. In a cold sea with little food, a big body wastes less heat. It may live for a thousand years.',
  },
  {
    id: 'worm',
    name: 'Chimney reed',
    where: 'at the hot springs',
    text: 'It has no mouth. Bacteria inside it make food from the chemicals in the hot water. Animals just like this were found on Earth in 1977.',
  },
  {
    id: 'crab',
    name: 'Lamp crab',
    where: 'on the sea floor',
    text: 'It farms bacteria on its hairy arms and waves them in the warm water. The lamps on its shell warn others off its garden.',
  },
];
const LIGHT = /* glsl */ `
uniform vec3 uFog,uAmb; uniform float uLampK,uT; varying vec3 vP,vN2; varying float vG;
/** The lamps of the submarine: red light dies first in water. */
vec3 lampLit(vec3 p,vec3 n,vec3 c){ vec3 q=p-cameraPosition; float t=length(q); vec3 d=q/t; vec3 f=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); float cone=smoothstep(.72,.95,dot(d,f))+.13; vec3 ab=vec3(.034,.012,.010); vec3 L=vec3(1.,.95,.88)*uLampK*cone*exp(-ab*t*1.7)*150./(34.+t*t*.55); float nl=max(dot(n,-d),0.); return c*(L*(nl*.9+.1)+uAmb); }
vec3 murk(vec3 c,vec3 p){ vec3 q=p-cameraPosition; float t=length(q); vec3 f=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); float cone=smoothstep(.70,1.,dot(q/t,f)); vec3 haze=uFog+vec3(.05,.13,.17)*uLampK*cone*(1.-exp(-t*.05))*.17; return mix(haze,c,exp(-t*vec3(.026,.016,.015))); }`;
const GEO = `varying vec3 vP,vN2; varying float vG; attribute float glow;`;

/** A small submarine under the ice of Europa. */
export class EuropaSea implements Play {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(68, 1, 0.06, 700);
  exposure = 1;
  bloom = 0.6;
  overlay = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  zone: Zone = 'crack';
  depth = 0;
  pos = V(0, 0, 0);
  vel = V();
  yaw = 0;
  pitch = -0.2;
  private yawT = 0;
  private pitchT = -0.2;
  found = new Set<string>();
  ready = false;
  private ui: PlayUi | null = null;
  private lamp = true;
  private zoneT = 0;
  private was: Zone | '' = '';
  private made = false;
  private u = {
    uFog: { value: V(0.0005, 0.002, 0.004) },
    uAmb: { value: V() },
    uLampK: { value: 1 },
    uT: { value: 0 },
    tNz: { value: null as THREE.Texture | null },
    uScroll: { value: 0 },
    uSky: { value: V() },
    uSlit: { value: 0 },
  };
  private shaft!: THREE.Group;
  private roof!: THREE.Group;
  private open!: THREE.Group;
  private floor!: THREE.Group;
  private snow!: THREE.Points;
  private sky = new Sky();
  private jup!: THREE.Mesh;
  private hgt!: (x: number, z: number) => number;
  private beasts: {
    id: string;
    o: THREE.Object3D;
    zone: Zone;
    at: THREE.Vector3;
    step: (t: number, dt: number) => void;
    far: number;
  }[] = [];
  private vents: THREE.Vector3[] = [];
  private smoke!: THREE.Points;
  private speed2 = 0;
  private near2: Kind | null = null;
  private pin!: HTMLElement;
  private flash = 0;
  constructor(private r: THREE.WebGLRenderer) {}
  set px(v: number) {
    this.pxl = v;
  }
  private pxl = 1;
  open0() {
    if (this.made) return;
    this.made = true;
    this.u.tNz.value = noiseVolume(this.r);
    this.build();
  }
  async warm() {
    this.open0();
    for (const g of [this.shaft, this.roof, this.open, this.floor]) g.visible = true;
    await this.r.compileAsync(this.scene, this.camera).catch(() => {});
  }
  private mat(colour: string, extra = '', vert = '', more: object = {}) {
    return new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `${GEO} uniform float uT,uScroll; ${FAST_NOISE} void main(){ vec3 p=position,n=normal; vG=glow; mat4 M=modelMatrix;\n#ifdef USE_INSTANCING\nM=modelMatrix*instanceMatrix;\n#endif\n${vert} vec4 w=M*vec4(p,1.); vP=w.xyz; vN2=normalize(mat3(M)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
      fragmentShader: `${LIGHT} uniform float uScroll,uSlit; uniform vec3 uSky; ${FAST_NOISE} vec3 bump(vec3 n,vec3 p,float f,float k){ float a=gnoise(p*f); vec3 g=vec3(gnoise(p*f+vec3(.07,0.,0.))-a,gnoise(p*f+vec3(0.,.07,0.))-a,gnoise(p*f+vec3(0.,0.,.07))-a)/.07; return normalize(n-g*k); }
    void main(){ vec3 n=normalize(vN2); vec3 V=normalize(cameraPosition-vP); if(dot(n,V)<0.&&!gl_FrontFacing) n=-n; float t=length(cameraPosition-vP); vec3 e=vec3(0.); vec3 c=vec3(.5); ${colour} vec3 o=lampLit(vP,n,c); ${extra} o+=e; gl_FragColor=vec4(max(murk(o,vP),0.),1.); }`,
      ...more,
    });
  }
  private plain(g: THREE.BufferGeometry) {
    if (!g.attributes.glow)
      g.setAttribute('glow', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
    return g;
  }
  private build() {
    const ICEC = `float a=fbm(vP*vec3(.35,.35,.35)+vec3(0.,uScroll*.35,0.),5), b=fbm(vP*2.3+vec3(0.,uScroll*2.3,0.),4); float vein=exp(-pow(fbm(vP*.55+vec3(3.,uScroll*.55,0.),4)/.035,2.)); c=mix(vec3(.38,.60,.70),vec3(.82,.92,.96),smoothstep(-.25,.35,a+b*.4)); c=mix(c,vec3(.46,.23,.13),vein*.75); n=bump(n,vP+vec3(0.,uScroll,0.),1.7,.35); float fr=pow(max(1.-max(dot(n,V),0.),0.),3.);`;
    // The crack: two walls that slide past
    const S = (this.shaft = new THREE.Group()),
      wall = (x: number) => {
        const g = new THREE.PlaneGeometry(70, 90, 70, 90)
          .rotateY(x < 0 ? Math.PI / 2 : -Math.PI / 2)
          .translate(x, 0, 0);
        return new THREE.Mesh(
          this.plain(g),
          this.mat(
            ICEC,
            'e+=c*uSky*exp(-max(uSlit-vP.y,0.)*.055)*(.25+.75*max(n.y*.5+.5,0.)); o+=c*fr*.05*uLampK;',
            `float k=fbm(vec3(p.x*.1,(p.y+uScroll)*.12,p.z*.12),4)*3.4+fbm(vec3(p.x,(p.y+uScroll)*.7,p.z*.7),3)*.9; p.x+=k*${x < 0 ? '1.' : '-1.'};`,
            { side: THREE.DoubleSide },
          ),
        );
      };
    const w1 = wall(-4.4),
      w2 = wall(4.4);
    for (const w of [w1, w2]) w.frustumCulled = false;
    S.add(w1, w2);
    this.jup = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 48),
      new THREE.ShaderMaterial({
        uniforms: { t: { value: null }, uK: { value: 1 } },
        vertexShader:
          'varying vec2 vU; varying vec3 vM; void main(){ vU=uv; vM=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'varying vec2 vU; varying vec3 vM; uniform sampler2D t; uniform float uK; void main(){ float l=smoothstep(-.12,.9,dot(normalize(vM),normalize(vec3(.75,.35,.35)))); gl_FragColor=vec4(texture2D(t,vU).rgb*l*1.5*uK,1.); }',
        depthTest: true,
      }),
    );
    new THREE.TextureLoader().load('./textures/jupiter.jpg', (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      (this.jup.material as THREE.ShaderMaterial).uniforms.t.value = t;
    });
    this.jup.scale.setScalar(60);
    this.sky.scale.setScalar(0.5);
    S.add(this.jup, this.sky);
    // The underside of the ice
    const R = (this.roof = new THREE.Group()),
      rg = new THREE.PlaneGeometry(420, 420, 210, 210).rotateX(Math.PI / 2);
    const rh = (x: number, z: number) => {
      const a = Math.sin(x * 0.031 + Math.sin(z * 0.021) * 2) * Math.cos(z * 0.027 + Math.sin(x * 0.017) * 2),
        b = Math.sin(x * 0.11 + z * 0.07) * Math.sin(z * 0.13 - x * 0.05),
        d = Math.hypot(x, z),
        hole = Math.exp(-((Math.abs(x) / 5) ** 2));
      return (
        a * 5 +
        b * 1.6 -
        Math.max(0, Math.sin(x * 0.19) * Math.sin(z * 0.17)) ** 6 * 14 * smoothstep(d, 14, 40) +
        hole * 9
      );
    };
    {
      const p = rg.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setY(i, rh(p.getX(i), p.getZ(i)));
      rg.computeVertexNormals();
    }
    this.rh = rh;
    const rm = new THREE.Mesh(
      this.plain(rg),
      this.mat(
        ICEC.replace(/uScroll/g, '0.'),
        'float mat2x=smoothstep(.05,.3,fbm(vP*.22+4.,4)); vec3 film=vec3(.05,.42,.30)*mat2x*pow(max(gnoise(vP*3.)+.5,0.),3.); e+=film*.10*exp(-t*.02); o+=c*fr*.09*uLampK*exp(-t*.03);',
        '',
        { side: THREE.DoubleSide },
      ),
    );
    R.add(rm);
    // The sea floor
    const F = (this.floor = new THREE.Group()),
      hg = (x: number, z: number) => {
        const d = Math.hypot(x, z);
        return (
          Math.sin(x * 0.021 + Math.sin(z * 0.013) * 2.2) *
            Math.cos(z * 0.019 + Math.sin(x * 0.011) * 2) *
            9 +
          Math.sin(x * 0.083 + z * 0.041) * Math.sin(z * 0.071 - x * 0.037) * 2.2 +
          Math.abs(Math.sin(x * 0.043 + z * 0.029)) * 4 * smoothstep(d, 60, 160) +
          smoothstep(d, 170, 330) * 46
        );
      };
    this.hgt = hg;
    const fg = new THREE.PlaneGeometry(760, 760, 300, 300).rotateX(-Math.PI / 2),
      vent: [number, number, number][] = [
        [0, -46, 13],
        [-15, -58, 9],
        [12, -64, 17],
        [34, -40, 7],
        [-42, -28, 11],
        [-58, -44, 15],
        [58, 30, 12],
        [70, 16, 8],
        [-30, 66, 14],
        [-18, 78, 9],
        [6, 118, 16],
        [100, -70, 13],
      ];
    {
      const p = fg.attributes.position as THREE.BufferAttribute,
        gl = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i);
        let y = hg(x, z),
          w = 0;
        for (const [a, b, q] of vent) {
          const d2 = (x - a) ** 2 + (z - b) ** 2;
          y += Math.exp(-d2 / 70) * q * 0.28;
          w = Math.max(w, Math.exp(-d2 / 170));
        }
        p.setY(i, y);
        gl[i] = w;
      }
      fg.setAttribute('glow', new THREE.BufferAttribute(gl, 1));
      fg.computeVertexNormals();
    }
    const ROCK = `float a=fbm(vP*.6,5), b=fbm(vP*3.1,4); c=mix(vec3(.10,.10,.105),vec3(.30,.28,.25),smoothstep(-.3,.4,a+b*.6)); n=bump(n,vP,2.6,.45); float w=vG; vec3 mt=mix(vec3(.78,.72,.52),vec3(.80,.36,.10),smoothstep(-.2,.3,b)); c=mix(c,mt,smoothstep(.12,.7,w+a*.7)*.8); c=mix(c,vec3(.62,.60,.55),smoothstep(.55,.95,n.y)*.35*(1.-w));`;
    F.add(
      new THREE.Mesh(
        fg,
        this.mat(
          ROCK,
          'float cr=exp(-pow(fbm(vP*.9+7.,4)/.02,2.)); e+=vec3(1.,.24,.05)*cr*smoothstep(.72,1.,vG)*.8;',
        ),
      ),
    );
    const chim: THREE.BufferGeometry[] = [];
    for (const [x, z, q] of vent) {
      const y = hg(x, z) + q * 0.28 - 1;
      for (let j = 0; j < 3; j++) {
        const a = j * 2.2 + x,
          l = q * (j ? 0.45 : 1),
          ox = j ? Math.cos(a) * 2.1 : 0,
          oz = j ? Math.sin(a) * 2.1 : 0,
          g = tube(
            [
              [x + ox, y - 1, z + oz, q * (j ? 0.1 : 0.17)],
              [x + ox + Math.sin(a) * 0.5, y + l * 0.3, z + oz, q * (j ? 0.07 : 0.115)],
              [x + ox + Math.cos(a) * 0.8, y + l * 0.62, z + oz + 0.3, q * (j ? 0.075 : 0.1)],
              [x + ox + Math.cos(a), y + l * 0.86, z + oz + 0.5, q * (j ? 0.05 : 0.065)],
              [x + ox + Math.cos(a) * 1.1, y + l, z + oz + 0.5, q * (j ? 0.045 : 0.052)],
            ],
            22,
            12,
          ),
          p = g.attributes.position as THREE.BufferAttribute,
          G = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) {
          const Y = p.getY(i),
            k = 1 + 0.16 * Math.sin(Y * 3.1 + i) + 0.12 * Math.sin(Y * 7 + p.getX(i) * 5);
          p.setX(i, x + ox + (p.getX(i) - x - ox) * k);
          p.setZ(i, z + oz + (p.getZ(i) - z - oz) * k);
          G[i] = Math.max(0, (Y - (y + l * 0.9)) / (l * 0.1));
        }
        g.computeVertexNormals();
        g.setAttribute('glow', new THREE.BufferAttribute(G, 1));
        chim.push(g);
        const top = V(x + ox + Math.cos(a) * 1.1, y + l, z + oz + 0.5);
        this.vents.push(top);
      }
    }
    F.add(
      new THREE.Mesh(
        mergeGeometries(chim)!,
        this.mat(
          `float a=fbm(vP*1.3,5), b=fbm(vP*6.,3); c=mix(vec3(.13,.11,.09),vec3(.42,.34,.24),smoothstep(-.2,.4,a+b*.5)); c=mix(c,vec3(.72,.38,.10),smoothstep(.1,.4,fbm(vP*.8+3.,4))*.7); n=bump(n,vP,4.,.5);`,
          'e+=vec3(1.,.36,.08)*pow(clamp(vG,0.,1.),2.)*2.2;',
          '',
          { side: THREE.DoubleSide },
        ),
      ),
    );
    // Smoke of the hot springs, and slow snow everywhere
    {
      const n = this.vents.length * 60,
        p = new Float32Array(n * 3),
        k = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        this.vents[i % this.vents.length].toArray(p, i * 3);
        k[i * 2] = Math.random();
        k[i * 2 + 1] = Math.random();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setAttribute('k', new THREE.BufferAttribute(k, 2));
      this.smoke = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uPx: { value: 1 } },
          transparent: true,
          depthWrite: false,
          vertexShader: `attribute vec2 k; uniform float uT,uPx; varying float vA,vH; varying vec3 vP; void main(){ float a=fract(k.x+uT*.075); vec3 p=position; p.y+=a*17.; p.x+=sin(k.y*40.+a*5.+uT*.3)*(.15+a*1.9); p.z+=cos(k.y*70.+a*4.+uT*.25)*(.15+a*1.9); vP=p; vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=min((60.+900.*a)*uPx/max(-q.z,1.),420.); vA=smoothstep(0.,.05,a)*pow(1.-a,1.4); vH=1.-a; }`,
          fragmentShader: `uniform vec3 uFog; uniform float uLampK; varying float vA,vH; varying vec3 vP; void main(){ vec2 q=gl_PointCoord-.5; float r=length(q)*2.; float t=length(vP-cameraPosition); vec3 f=-vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]); float cone=smoothstep(.72,.96,dot(normalize(vP-cameraPosition),f))+.1; vec3 c=vec3(.10,.10,.11)*uLampK*cone*80./(30.+t*t*.5)+vec3(1.,.3,.06)*pow(vH,14.)*.5; float a=exp(-r*r*3.2)*vA*.24*exp(-t*.03); gl_FragColor=vec4(c,a); }`,
        }),
      );
      this.smoke.frustumCulled = false;
      F.add(this.smoke);
    }
    {
      const n = 1500,
        p = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 26 - 13;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.snow = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uPx: { value: 1 }, uMove: { value: V() } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `uniform float uT,uPx; uniform vec3 uMove; varying float vA; void main(){ vec3 p=mod(position-uMove+13.+vec3(sin(uT*.2+position.y)*.3,-uT*.07,cos(uT*.17+position.x)*.3),26.)-13.; vec4 q=viewMatrix*vec4(p+cameraPosition,1.); gl_Position=projectionMatrix*q; float s=fract(position.x*7.3); gl_PointSize=clamp((5.+16.*s*s)/max(-q.z,.5),1.,7.)*uPx; vec2 e=q.xy/max(-q.z,.1); vA=smoothstep(13.,4.,-q.z)*smoothstep(.3,1.,-q.z)*(.12+exp(-dot(e,e)*3.)); }`,
          fragmentShader: `uniform float uLampK; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(.72,.86,.90)*vA*uLampK*.36*smoothstep(1.,.1,r),1.); }`,
        }),
      );
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
    }
    this.open = new THREE.Group();
    this.life(rh, hg, vent);
    this.scene.add(S, R, this.open, F);
    this.ready = true;
  }
  private rh!: (x: number, z: number) => number;
  /** Fills the sea with imagined animals. */
  private life(
    rh: (x: number, z: number) => number,
    hg: (x: number, z: number) => number,
    vent: [number, number, number][],
  ) {
    const skin = (col: string, light: string, vert = '', more: object = {}) =>
        this.mat(`c=${col}; float fr=pow(max(1.-abs(dot(n,V)),0.),2.);`, `e+=${light};`, vert, {
          side: THREE.DoubleSide,
          ...more,
        }),
      glowG = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => number) => {
        const p = g.attributes.position as THREE.BufferAttribute,
          a = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) a[i] = f(p.getX(i), p.getY(i), p.getZ(i));
        g.setAttribute('glow', new THREE.BufferAttribute(a, 1));
        return g;
      };
    // Bells
    const prof = Array.from({ length: 15 }, (_, i) => {
        const a = (i / 14) * 1.9;
        return new THREE.Vector2(Math.sin(a) * (0.9 + 0.1 * a), Math.cos(a) * 0.8);
      }),
      dome = new THREE.LatheGeometry(prof, 32),
      arms: THREE.BufferGeometry[] = [
        glowG(
          dome,
          (x, y, z) =>
            Math.max(0, Math.cos(Math.atan2(z, x) * 8)) ** 6 * smoothstep(0.75 - y, 0, 0.7) +
            smoothstep(0.02 - y, 0, 0.24),
        ),
      ];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283,
        x = Math.cos(a) * 0.85,
        z = Math.sin(a) * 0.85,
        L = i % 3 ? 2.2 : 4.2;
      arms.push(
        glowG(
          tube(
            [
              [x, -0.15, z, 0.03],
              [x * 0.95, -L * 0.35, z * 0.95, 0.022],
              [x * 0.85, -L * 0.7, z * 0.85, 0.014],
              [x * 0.8, -L, z * 0.8, 0.004],
            ],
            6,
            6,
          ),
          (_x, y) => (Math.sin(y * 9) > 0.82 ? 1 : 0.06),
        ),
      );
    }
    const bg = mergeGeometries(
        arms.map((g) => {
          g.deleteAttribute('uv');
          return g;
        }),
      )!,
      hues = ['vec3(.12,.62,1.)', 'vec3(.55,.30,1.)', 'vec3(.10,1.,.62)'],
      bm = hues.map((q) =>
        skin(
          'vec3(.20,.26,.34)',
          `${q}*(vG*1.5+fr*.45)*(.55+.45*sin(uT*1.1+vP.x*.4+vP.z*.3))*exp(-t*.008)`,
          'float k=sin(uT*1.6+M[3].x*3.); if(p.y>-.18){ p.xz*=1.-.16*k*smoothstep(.8,-.2,p.y); p.y+=.06*k; } else { float d=-p.y; p.x+=sin(uT*.9+d*1.3+M[3].z)*.10*d; p.z+=cos(uT*.7+d*1.1+M[3].x)*.10*d; }',
        ),
      );
    const bells = (z: Zone, n: number, to: THREE.Group, at: (i: number) => THREE.Vector3) => {
      for (let i = 0; i < n; i++) {
        const m = new THREE.Mesh(bg, bm[i % 3]),
          a = at(i),
          s = 0.35 + ((i * 0.618) % 1) * 0.8;
        m.scale.setScalar(s);
        m.frustumCulled = false;
        to.add(m);
        const b = {
          id: 'bell',
          o: m as THREE.Object3D,
          zone: z,
          at: a,
          far: 13,
          step: (t: number) => {
            m.position.set(
              a.x + Math.sin(t * 0.05 + i) * 4,
              a.y + Math.sin(t * 0.11 + i * 2) * 2.4,
              a.z + Math.cos(t * 0.043 + i * 1.7) * 4,
            );
            m.rotation.set(Math.sin(t * 0.2 + i) * 0.25, i, Math.cos(t * 0.17 + i) * 0.25);
          },
        };
        this.beasts.push(b);
      }
    };
    bells('roof', 16, this.roof, (i) => {
      const a = i * 2.4,
        d = 14 + i * 5.5;
      return V(Math.cos(a) * d, -14 - ((i * 7) % 17), Math.sin(a) * d);
    });
    bells('floor', 26, this.floor, (i) => {
      const v = vent[i % vent.length],
        a = i * 2.4,
        x = v[0] + Math.cos(a) * (7 + i * 0.5),
        z = v[1] + Math.sin(a) * (7 + i * 0.5);
      return V(x, hg(x, z) + 7 + (i % 6) * 2.4, z);
    });
    // Ribbons swim in waves
    const rb = glowG(
        new THREE.PlaneGeometry(22, 0.9, 160, 3),
        (x, y) => (Math.abs(y) > 0.4 ? 1 : 0.12) * (0.5 + 0.5 * Math.cos((x / 22) * 3.1)),
      ),
      rbm = skin(
        'vec3(.16,.20,.26)',
        'mix(vec3(.10,.55,1.),vec3(1.,.25,.55),smoothstep(-.3,.3,sin(vP.x*.3+uT*.4)))*vG*(.35+1.5*pow(.5+.5*sin(uT*2.4-vP.x*1.2-vP.z*1.2),6.))',
        'float k=p.x; p.y+=sin(k*.55-uT*1.5)*1.15*smoothstep(12.,-9.,k); p.z+=sin(k*.31-uT*.9)*1.7*smoothstep(13.,-9.,k); float tw=sin(k*.4-uT)*.8; p.z+=position.y*sin(tw); ',
      ),
      rib = (z: Zone, to: THREE.Group, i: number, c: THREE.Vector3, r: number) => {
        const m = new THREE.Mesh(rb, rbm);
        m.frustumCulled = false;
        to.add(m);
        this.beasts.push({
          id: 'ribbon',
          o: m,
          zone: z,
          at: c,
          far: 26,
          step: (t) => {
            const a = t * 0.05 + i * 1.9;
            m.position.set(c.x + Math.cos(a) * r, c.y + Math.sin(t * 0.07 + i) * 4, c.z + Math.sin(a) * r);
            m.rotation.y = -a - Math.PI / 2;
          },
        });
      };
    rib('roof', this.roof, 0, V(-20, -26, -40), 34);
    rib('open', this.open, 1, V(4, 1, -26), 12);
    rib('open', this.open, 2, V(-14, -9, -34), 14);
    rib('floor', this.floor, 3, V(20, 30, -30), 44);
    bells('open', 9, this.open, (i) => V(Math.cos(i * 2.4) * (12 + i * 2), ((i * 5) % 18) - 9, -18 - i * 4));
    // The giant: a slow body with wings and rows of lights
    {
      const body = tube(
          [
            [-17, 0, 0, 0.1],
            [-11, 0.2, 0, 1.0, 0.7],
            [-3, 0.5, 0, 2.9, 0.75],
            [5, 0.5, 0, 3.4, 0.8],
            [11, 0.2, 0, 2.3, 0.7],
            [14, 0, 0, 0.5, 0.6],
          ],
          40,
          14,
        ),
        wing = (s: number) => {
          const g = new THREE.PlaneGeometry(1, 1, 24, 12),
            p = g.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < p.count; i++) {
            const v = p.getX(i) + 0.5,
              w = p.getY(i) + 0.5;
            p.setXYZ(i, 6 - v * 5.5 - w * lerp(9, 1.4, v), 0.4 - v * v * 1.2, s * (2.2 + v * 15));
          }
          g.computeVertexNormals();
          return g;
        };
      for (const g of [body])
        glowG(g, (x, y, z) =>
          Math.abs(y - 0.4) < 0.36 && Math.sin(x * 2.4) > 0.72 && Math.abs(z) > 0.6 ? 1 : 0,
        );
      const w = [1, -1].map((s) =>
        glowG(wing(s), (x, _y, z) => (Math.sin(Math.abs(z) * 1.9) > 0.86 && Math.sin(x * 2.2) > 0.4 ? 1 : 0)),
      );
      for (const g of [body, ...w]) {
        g.deleteAttribute('uv');
        if (!g.index) continue;
      }
      const G = mergeGeometries([body, ...w])!,
        m = new THREE.Mesh(
          G,
          skin(
            'mix(vec3(.10,.13,.18),vec3(.30,.33,.36),smoothstep(-.2,.3,fbm(vP*.4,4)))',
            'vec3(.20,.75,1.)*vG*(.35+.9*pow(.5+.5*sin(uT*.8-vP.x*.25),3.))',
            'float z=abs(p.z); p.y+=sin(uT*.42-z*.10)*z*z*.012; p.z+=sin(uT*.42+p.x*.12)*smoothstep(0.,-17.,p.x)*2.2;',
          ),
        );
      m.frustumCulled = false;
      this.open.add(m);
      this.beasts.push({
        id: 'giant',
        o: m,
        zone: 'open',
        at: V(),
        far: 60,
        step: (t) => {
          const k = ((t * 0.018) % 1) * 2 - 1;
          m.position.set(k * 70, -7 + Math.sin(t * 0.08) * 2, -34);
          m.rotation.set(0.12, 0.12, Math.sin(t * 0.1) * 0.05);
        },
      });
    }
    // Walkers under the ice, and crabs on the floor
    const bug = (legs: number, len: number, bodyR: number, lampC: string) => {
      const L: THREE.BufferGeometry[] = [
        glowG(new THREE.SphereGeometry(bodyR, 28, 18).scale(1.35, 0.55, 1), (x, y, z) =>
          y < -bodyR * 0.28 ? 0.8 : Math.sin(x * 17) * Math.sin(z * 17) > 0.75 ? 1 : 0,
        ),
      ];
      for (let i = 0; i < legs; i++)
        for (const s of [-1, 1]) {
          const a = ((i + 0.5) / legs - 0.5) * 2.2,
            x = Math.sin(a) * bodyR * 1.2,
            z = s * Math.cos(a) * bodyR * 0.9,
            dx = Math.sin(a) * len,
            dz = s * Math.cos(a) * len;
          L.push(
            glowG(
              tube(
                [
                  [x, 0, z, 0.1 * bodyR],
                  [x + dx * 0.4, len * 0.42, z + dz * 0.4, 0.075 * bodyR],
                  [x + dx * 0.8, len * 0.1, z + dz * 0.8, 0.05 * bodyR],
                  [x + dx, -len * 0.5, z + dz, 0.012 * bodyR],
                ],
                7,
                5,
              ),
              () => 0,
            ),
          );
        }
      for (const g of L) g.deleteAttribute('uv');
      return new THREE.InstancedMesh(
        mergeGeometries(L)!,
        skin(
          'mix(vec3(.55,.42,.36),vec3(.85,.76,.66),smoothstep(-.2,.3,fbm(vP*4.,3)))',
          `${lampC}*vG*(.5+.8*pow(.5+.5*sin(uT*1.7+vP.x*2.),3.))`,
          `float q=length(p.xz); p.y+=sin(uT*3.+atan(p.z,p.x)*5.+M[3].x*9.)*.06*smoothstep(${(bodyR * 1.3).toFixed(2)},${len.toFixed(2)},q);`,
        ),
        legs > 4 ? 26 : 34,
      );
    };
    const place = (
      I: THREE.InstancedMesh,
      to: THREE.Group,
      z: Zone,
      id: string,
      f: (i: number, t: number) => [THREE.Vector3, THREE.Quaternion, number],
    ) => {
      I.frustumCulled = false;
      to.add(I);
      const M = new THREE.Matrix4(),
        S = V(),
        spots = Array.from({ length: I.count }, () => V());
      const o = new THREE.Object3D();
      this.beasts.push({
        id,
        o,
        zone: z,
        at: V(),
        far: 9,
        step: (t) => {
          let best = 1e9;
          for (let i = 0; i < I.count; i++) {
            const [p, q, s] = f(i, t);
            spots[i].copy(p);
            M.compose(p, q, S.setScalar(s));
            I.setMatrixAt(i, M);
            const d = p.distanceToSquared(this.pos);
            if (d < best) {
              best = d;
              o.position.copy(p);
            }
          }
          I.instanceMatrix.needsUpdate = true;
        },
      });
    };
    const q = new THREE.Quaternion(),
      qx = new THREE.Quaternion(),
      p = V();
    place(bug(4, 1.1, 0.42, 'vec3(.15,1.,.55)'), this.roof, 'roof', 'grazer', (i, t) => {
      const a = i * 2.4,
        d = 5 + i * 1.9,
        x = Math.cos(a) * d + Math.sin(t * 0.04 + i) * 5,
        z = Math.sin(a) * d - 8 + Math.cos(t * 0.05 + i * 2) * 5;
      return [
        p.set(x, rh(x, z) - 0.62, z),
        q.setFromAxisAngle(V(0, 1, 0), t * 0.05 + i).multiply(qx.setFromAxisAngle(V(1, 0, 0), Math.PI)),
        0.8 + (i % 4) * 0.25,
      ];
    });
    place(bug(5, 0.9, 0.36, 'vec3(1.,.55,.12)'), this.floor, 'floor', 'crab', (i, t) => {
      const v = vent[i % vent.length],
        a = i * 2.4 + Math.sin(t * 0.03 + i) * 0.5,
        d = 6.5 + (i % 5) * 1.6,
        x = v[0] + Math.cos(a) * d,
        z = v[1] + Math.sin(a) * d;
      return [
        p.set(x, this.ground(x, z) + 0.45, z),
        q.setFromAxisAngle(V(0, 1, 0), a + t * 0.03),
        0.8 + (i % 3) * 0.3,
      ];
    });
    // Reeds around the chimneys
    {
      const g = glowG(
          mergeGeometries([
            tube(
              [
                [0, -0.3, 0, 0.055],
                [0.05, 0.7, 0, 0.05],
                [0, 1.5, 0, 0.055],
                [0.04, 1.9, 0, 0.06],
              ],
              8,
              5,
            ),
            ...Array.from({ length: 9 }, (_, i) => {
              const a = (i / 9) * 6.283;
              return tube(
                [
                  [0.04, 1.86, 0, 0.03],
                  [0.04 + Math.cos(a) * 0.12, 2.1, Math.sin(a) * 0.12, 0.03],
                  [0.04 + Math.cos(a) * 0.24, 2.22, Math.sin(a) * 0.24, 0.006],
                ],
                5,
                3,
              );
            }),
          ])!,
          (_x, y) => smoothstep(y, 1.8, 1.95),
        ),
        n = 620,
        I = new THREE.InstancedMesh(
          g,
          skin(
            'mix(vec3(.80,.78,.70),vec3(.95,.10,.06),vG)',
            'vec3(1.,.10,.05)*vG*.16',
            'p.x+=sin(uT*1.1+M[3].x*2.+p.y)*.06*p.y; p.z+=cos(uT*.9+M[3].z*2.+p.y)*.06*p.y;',
          ),
          n,
        ),
        M = new THREE.Matrix4(),
        S = V(),
        E = new THREE.Euler();
      I.frustumCulled = false;
      for (let i = 0; i < n; i++) {
        const v = vent[i % vent.length],
          c = i % 7,
          ca = (Math.floor(i / vent.length) % 5) * 1.26 + v[0],
          a = i * 2.4,
          d = 0.12 * Math.sqrt((i * 13) % 97),
          x = v[0] + Math.cos(ca) * 4.4 + Math.cos(a) * d,
          z = v[1] + Math.sin(ca) * 4.4 + Math.sin(a) * d;
        M.compose(
          V(x, this.ground(x, z, vent) - 0.1, z),
          q.setFromEuler(E.set(Math.sin(a) * 0.25, a, Math.cos(a) * 0.25)),
          S.setScalar(0.65 + c * 0.13),
        );
        I.setMatrixAt(i, M);
      }
      this.floor.add(I);
      for (const v of vent) {
        const o = new THREE.Object3D(),
          ca = v[0];
        o.position.set(
          v[0] + Math.cos(ca) * 4.4,
          this.ground(v[0], v[1], vent) + 1,
          v[1] + Math.sin(ca) * 4.4,
        );
        this.beasts.push({ id: 'worm', o, zone: 'floor', at: o.position, far: 9, step: () => {} });
      }
    }
    this.ventAt = vent;
  }
  private ventAt: [number, number, number][] = [];
  private ground(x: number, z: number, vent = this.ventAt) {
    let y = this.hgt(x, z);
    for (const [a, b, q] of vent) y += Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 70) * q * 0.28;
    return y;
  }
  enter() {
    this.open0();
    this.set('crack');
    this.depth = 0;
    this.pos.set(0, 0, 0);
    this.vel.set(0, 0, 0);
    this.yaw = this.yawT = 0;
    this.pitch = 0.9;
    this.pitchT = 0.75;
    this.u.uScroll.value = 0;
    this.lamp = true;
  }
  set(z: Zone) {
    this.zone = z;
    this.zoneT = 0;
    if (z === 'roof') {
      this.pos.set(0, -9, 6);
      this.vel.set(0, -1.5, 0);
      this.pitchT = 0.45;
    }
    if (z === 'open') {
      this.pos.set(0, 0, 0);
      this.pitchT = -0.12;
    }
    if (z === 'floor') {
      this.pos.set(3, 21, -6);
      this.vel.set(0, -3, -2);
      this.pitchT = -0.42;
      this.yawT = 0;
    }
  }
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.0035;
    this.pitchT = clamp(this.pitchT - dy * 0.0035, -1.5, 1.5);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov + d * 0.02, 25, 82);
    this.camera.updateProjectionMatrix();
  }
  /** The way down to the next place. */
  next() {
    if (this.zone === 'crack' || this.zone === 'melt') {
      this.set('roof');
      this.flash = 1;
    } else if (this.zone === 'roof') this.set('open');
    else if (this.zone === 'open') {
      this.set('floor');
      this.flash = 1;
    } else this.set('roof');
  }
  key(e: KeyboardEvent) {
    if (e.repeat) return false;
    if (e.code === 'KeyF') {
      this.lamp = !this.lamp;
      return true;
    }
    if (e.code === 'KeyG' || e.code === 'Enter') {
      this.scan();
      return true;
    }
    if (e.code === 'KeyN') {
      this.next();
      return true;
    }
    return false;
  }
  update(dt: number, time: number) {
    this.open0();
    const u = this.u,
      c = this.camera,
      k = pushes(this),
      z = this.zone;
    this.zoneT += dt;
    u.uT.value = time;
    const e = 1 - Math.exp(-dt * 6);
    this.yaw += (this.yawT - this.yaw) * e;
    this.pitch += (this.pitchT - this.pitch) * e;
    this.shaft.visible = z === 'crack' || z === 'melt';
    this.roof.visible = z === 'roof';
    this.open.visible = z === 'open';
    this.floor.visible = z === 'floor';
    E1.set(this.pitch, this.yaw, 0, 'YXZ');
    QQ.setFromEuler(E1);
    const free = z === 'roof' || z === 'floor' || z === 'open';
    if (free) {
      AA.set(k.s, 0, -k.f).applyQuaternion(QQ);
      AA.y += k.v;
      if (AA.lengthSq() > 1) AA.normalize();
      this.vel.addScaledVector(AA, dt * (k.run ? 16 : 7));
      this.vel.multiplyScalar(Math.exp(-dt * 0.95));
      this.pos.addScaledVector(this.vel, dt);
    }
    if (z === 'crack') {
      const v = 1.2 + this.zoneT * 1.1;
      this.depth += v * dt;
      u.uScroll.value -= v * dt;
      if (this.depth > 105) this.set('melt');
      if (this.zoneT > 4) this.pitchT = Math.max(this.pitchT - dt * 0.12, -0.12);
    } else if (z === 'melt') {
      const v = Math.min(3200, 12 * Math.exp(this.zoneT * 0.75));
      this.depth = Math.min(ICE, this.depth + v * dt);
      u.uScroll.value -= Math.min(v, 34) * dt;
      if (this.depth >= ICE) {
        this.set('roof');
        this.flash = 1;
      }
    } else if (z === 'roof') {
      const top = this.rh(this.pos.x, this.pos.z) - 1.6;
      if (this.pos.y > top) {
        this.pos.y = top;
        this.vel.y = Math.min(0, this.vel.y);
      }
      if (this.pos.y < -62) this.set('open');
      this.keep(170);
      this.depth = ICE - this.pos.y;
    } else if (z === 'open') {
      const v =
        Math.min(5200, 60 * Math.exp(this.zoneT * 0.42)) *
        (this.zoneT > 5 ? smoothstep(this.zoneT, 5, 11) * 0.9 + 0.1 : 1);
      this.depth = Math.min(FLOOR - 60, Math.max(this.depth, ICE + 60) + (this.zoneT < 5 ? 60 : v) * dt);
      this.pos.clampLength(0, 40);
      if (this.depth >= FLOOR - 60) {
        this.set('floor');
        this.flash = 1;
      }
    } else {
      const g = this.ground(this.pos.x, this.pos.z) + 1.7;
      if (this.pos.y < g) {
        this.pos.y = g;
        this.vel.y = Math.max(0, this.vel.y);
      }
      if (this.pos.y > 60) {
        this.pos.y = 60;
        this.vel.y = 0;
      }
      for (const v of this.vents) {
        const dx = this.pos.x - v.x,
          dz = this.pos.z - v.z,
          d = Math.hypot(dx, dz);
        if (d < 2.1 && this.pos.y < v.y + 0.5) {
          this.pos.x = v.x + (dx / (d || 1)) * 2.1;
          this.pos.z = v.z + (dz / (d || 1)) * 2.1;
        }
      }
      this.keep(200);
      this.depth = FLOOR - this.pos.y;
    }
    this.speed2 = z === 'open' ? 6 + Math.min(40, this.zoneT * 3) : z === 'melt' ? 0 : 0;
    const mv = (this.snow.material as THREE.ShaderMaterial).uniforms;
    mv.uMove.value.add(AA.copy(this.vel).multiplyScalar(dt));
    mv.uMove.value.y -= this.speed2 * dt;
    mv.uPx.value = (this.smoke.material as THREE.ShaderMaterial).uniforms.uPx.value = this.pxl;
    this.snow.visible = z !== 'crack' && z !== 'melt';
    c.position.copy(this.pos);
    if (z === 'crack' || z === 'melt') {
      c.position.set(0, 0, 0);
      if (z === 'melt') c.position.x += Math.sin(time * 31) * 0.012;
    } else {
      c.position.y += Math.sin(time * 0.5) * 0.1;
      c.position.x += Math.sin(time * 0.37) * 0.06;
    }
    c.rotation.set(
      this.pitch,
      this.yaw,
      Math.sin(time * 0.43) * 0.02 -
        clamp(this.vel.dot(BB.set(1, 0, 0).applyQuaternion(QQ)) * 0.012, -0.1, 0.1),
    );
    c.updateMatrixWorld();
    // Up in the crack a strip of sky is left, with Jupiter in it. It closes above you.
    const up = z === 'crack' ? Math.exp(-this.depth / 34) : 0;
    u.uSlit.value = 42;
    u.uSky.value.set(0.2, 0.22, 0.26).multiplyScalar(up * 1.4);
    this.jup.visible = this.sky.visible = z === 'crack';
    if (z === 'crack') {
      this.jup.position.set(-6, 250 + this.depth * 2, -170 - this.depth);
      this.jup.scale.setScalar(52 * Math.max(0.35, 1 - this.depth / 160));
      this.jup.rotation.set(0.1, time * 0.01, 0.05);
      (this.jup.material as THREE.ShaderMaterial).uniforms.uK.value = clamp(1.2 - this.depth / 110, 0, 1);
      this.sky.position.copy(c.position);
      this.sky.uniforms.uGain.value = 0.8 * clamp(1.2 - this.depth / 90, 0, 1);
    }
    u.uLampK.value += ((this.lamp ? 1 : 0) - u.uLampK.value) * (1 - Math.exp(-dt * 8));
    u.uFog.value.set(0.0004, 0.0016, 0.003).multiplyScalar(z === 'crack' || z === 'melt' ? 0.4 : 1);
    u.uAmb.value.set(0.004, 0.01, 0.014);
    this.flash = Math.max(0, this.flash - dt * 0.9);
    this.exposure = (this.lamp ? 1.15 : 1.9) * (1 - this.flash * 0.98);
    let near: { id: string; d: number; o: THREE.Object3D } | null = null;
    for (const b of this.beasts) {
      if (b.zone !== z) continue;
      b.step(time, dt);
      const d = b.o.getWorldPosition(BB).distanceTo(c.position);
      if (
        d < b.far &&
        BB.sub(c.position)
          .normalize()
          .dot(AA.set(0, 0, -1).applyQuaternion(c.quaternion)) > 0.72
      ) {
        const w = d / b.far - (this.found.has(b.id) ? 0 : 1);
        if (!near || w < near.d) near = { id: b.id, d: w, o: b.o };
      }
    }
    this.near2 = near ? KINDS.find((q) => q.id === near!.id)! : null;
    if (near && this.pin) {
      near.o.getWorldPosition(BB).project(c);
      this.pin.style.translate = `${((BB.x * 0.5 + 0.5) * innerWidth).toFixed(0)}px ${((0.5 - BB.y * 0.5) * innerHeight).toFixed(0)}px`;
    }
    if (z !== this.was) {
      this.was = z;
      this.told();
    }
  }
  private keep(r: number) {
    const d = Math.hypot(this.pos.x, this.pos.z);
    if (d > r) {
      this.pos.x *= r / d;
      this.pos.z *= r / d;
    }
  }
  private told() {
    const ui = this.ui;
    if (!ui) return;
    const t: Record<Zone, [string, string]> = {
      crack: [
        'Into the crack',
        'Tides from Jupiter pull the ice open and shut every three and a half days. Through a crack like this you go down.',
      ],
      melt: [
        'Through 20 km of ice',
        'The hot nose of the ship melts its way. This would take months, so time runs faster here.',
      ],
      roof: [
        'The sea under the ice',
        'Two times more water than in all seas of the Earth. The pressure is about 240 bar and the water is near freezing.',
      ],
      open: ['The long way down', 'Ninety kilometres of black water. The deepest place on Earth has eleven.'],
      floor: [
        'The sea floor',
        'Hot springs like these may exist here. On Earth they are full of life that never saw the Sun.',
      ],
    };
    ui.title('Europa, a moon of Jupiter', ...t[this.zone]);
    if (this.zone === 'roof') {
      ui.api.seen('done:europasea');
      ui.note('From here on everything alive is imagined. Nobody knows if anything lives in this sea.', 12);
    }
    if (this.zone === 'floor') ui.api.seen('done:europafloor');
  }
  /** Takes a close look at the nearest animal. */
  scan() {
    const k = this.near2,
      ui = this.ui;
    if (!k || !ui) return;
    if (!this.found.has(k.id)) {
      this.found.add(k.id);
      ui.api.sound('gift');
      ui.api.seen(`alien:${k.id}`);
    }
    ui.panel(
      h('p', 'Imagined', { className: 'kind' }),
      h('h2', k.name),
      h('p', k.text),
      h('p', `${this.found.size} of ${KINDS.length} found`, { className: 'soft' }),
      h('button', 'Close', { onclick: () => ui.panel() }),
    );
    if (this.found.size === KINDS.length)
      ui.note(
        'You have met all six animals. If a real ship finds just one living cell here, it will be the greatest discovery of all time.',
        12,
      );
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.was = '';
    this.pin = h('button', '', { className: 'spy', onclick: () => this.scan() });
    ui.mid.replaceChildren(this.pin);
    ui.dock([
      { text: 'Look closer', icon: 'search', main: true, run: () => this.scan(), hide: () => !this.near2 },
      {
        text: 'Lamps',
        icon: 'star',
        run: () => {
          this.lamp = !this.lamp;
        },
        on: () => this.lamp,
      },
      { text: 'Go deeper', icon: 'down', run: () => this.next(), hide: () => this.zone === 'floor' },
      { text: 'Up to the ice', icon: 'up', run: () => this.set('roof'), hide: () => this.zone !== 'floor' },
      { text: 'From the top', run: () => this.enter() },
    ]);
  }
  each() {
    const k = this.near2;
    this.pin.hidden = !k;
    if (k) {
      const t = this.found.has(k.id) ? k.name : 'What is that?';
      if (this.pin.textContent !== t) this.pin.textContent = t;
    }
  }
  hud(ui: PlayUi) {
    const d = this.depth,
      inIce = d < ICE,
      bar = inIce ? (920 * 1.314 * d) / 1e5 : (920 * 1.314 * ICE + 1030 * 1.314 * (d - ICE)) / 1e5,
      t = inIce
        ? lerp(-160, -3, d / ICE)
        : this.zone === 'floor'
          ? Math.max(1, 40 * Math.exp(-Math.min(...this.vents.map((v) => v.distanceTo(this.pos))) / 3))
          : -2;
    ui.data([
      ['Depth', d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`],
      ['Pressure', `${bar < 10 ? bar.toFixed(1) : Math.round(bar).toLocaleString('en')} × Earth`],
      ['Outside', `${Math.round(t)} °C`, t > 15 ? 'so' : ''],
      ['Animals found', `${this.found.size} of ${KINDS.length}`],
    ]);
  }
}
const AA = V(),
  BB = V(),
  QQ = new THREE.Quaternion(),
  E1 = new THREE.Euler();
