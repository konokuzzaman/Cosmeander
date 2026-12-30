import * as THREE from 'three';
import { lifted } from './forest';
import type { CityData, CityName } from '../lib/city.worker';

type V = [number, number, number];
/** A piece of the map that is on the screen, for painting the picture that lies on the roofs. */
export interface Flat {
  z: number;
  x: number;
  y: number;
  tex: THREE.Texture | null;
  far: number;
}
interface Block {
  x: number;
  y: number;
  key: string;
  c: V;
  mesh: THREE.Mesh | null;
  state: 0 | 1 | 2 | 3;
  seen: number;
  names: CityName[];
  age: number;
  mat: THREE.ShaderMaterial | null;
  h?: number;
}

const VERT = /* glsl */ `attribute vec2 mp; attribute float hi; attribute float lo; attribute vec2 wl; attribute vec4 nr; attribute vec4 cl; uniform vec3 uUp; uniform float uEx,uGrow,uHitD; uniform vec3 uHit; uniform vec4 uHitR,uA,uB; varying vec3 vN,vV; varying vec2 vW,vA,vB; varying vec4 vC; varying float vK,vH;
void main(){ float h=hi>0.?hi*uGrow:hi; if(uHitR.z>0.){ float z=length(uUp+position-uHit); h*=mix(.06,1.,smoothstep(uHitR.z*.85,uHitR.z*1.25,z)); if(uHitR.x>0.&&z<uHitR.x*1.5) h=-400.; } vec3 p=position+uUp*((lo*uEx+h)/6371000.); vec4 w=modelMatrix*vec4(p,1.); vV=w.xyz; vN=normalize(nr.xyz); vK=nr.w*3.175; vW=wl; vH=hi; vC=cl; vA=mp*uA.xy+uA.zw; vB=mp*uB.xy+uB.zw; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = /* glsl */ `uniform sampler2D tA,tB; uniform vec3 uSun,uUp,uAir,uHaze; uniform float uAlt,uTone,uFade; varying vec3 vN,vV; varying vec2 vW,vA,vB; varying vec4 vC; varying float vK,vH;
float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 photo(float l){ vec2 e=abs(vA-.5); float k=smoothstep(.49,.44,max(e.x,e.y)); vec3 b=textureLod(tB,vB,l*.5).rgb, a=l>0.?textureLod(tA,vA,l).rgb:texture2D(tA,vA).rgb; vec3 c=mix(b,a,k); return c*c; }
float win(float x,float w){ float f=fwidth(x), t=abs(fract(x)-.5); return 1.-smoothstep(w-f,w+f,t); }
void main(){ vec3 n=normalize(vN); float roof=step(.5,-vW.x), mu=dot(uUp,uSun), day=smoothstep(-.10,.14,mu), s=max(dot(n,uSun),0.); vec3 V=normalize(-vV); vec3 c, em=vec3(0.);
  if(roof>.5){ c=photo(0.)*uTone; c*=mix(1.,.85+.35*s,.5); }
  else { vec3 own=pow(vC.rgb,vec3(2.2)), ph=photo(5.)*uTone; c=mix(own*.92,ph*1.3+.03,.34); float glass=step(1.5,vK), has=step(.5,vK); vec2 g=vec2(vW.x/mix(3.1,2.2,glass),vW.y/mix(3.2,3.7,glass)); float far=max(fwidth(g.x),fwidth(g.y)); vec2 id=floor(g); float m=win(g.x,mix(.24,.43,glass))*win(g.y,mix(.27,.36,glass)); m*=has*step(.6,vW.y); float avg=mix(.24,.6,glass)*has; float k=mix(m,avg,smoothstep(.35,1.1,far)); vec3 r=reflect(-V,n); float up=max(dot(r,uUp),0.), fr=.10+.75*pow(max(1.-max(dot(n,V),0.),0.),3.); vec3 sky=mix(uHaze*.55,uAir*.55,up); vec3 gl=mix(vec3(.03,.045,.06),sky,clamp(fr+.25*glass,0.,1.)); gl+=vec3(1.,.9,.7)*pow(max(dot(r,uSun),0.),220.)*3.*day; float rn=hs(id+vC.a*91.); c=mix(c*(.93+.14*rn*(1.-smoothstep(.3,.9,far))),gl*(.75+.4*rn),k);
    c*=.50+.95*s*day+.22*max(dot(n,uUp)+.5,0.); c*=mix(.62,1.,smoothstep(-1.,11.,vW.y)); float lit=step(mix(.74,.66,glass),hs(id*1.7+vC.a*37.))*(.25+.75*hs(id*3.1+vC.a)); em=mix(vec3(1.,.72,.36),vec3(.85,.92,1.),step(.82,rn))*mix(m*lit,avg*.16,smoothstep(.35,1.1,far))*(1.-day)*1.1; }
  c*=.05+.95*day; c+=em; float km=length(vV)*6371.; float hz=1.-exp(-pow(km/(55.+uAlt*7.),1.25)); c=mix(c,uHaze*(.06+.94*day)*vec3(.86,.93,1.),clamp(hz*exp(-uAlt/28.)*.92,0.,.95)); gl_FragColor=vec4(c,1.); }`;

/** Cities in 3D: houses from the open street map, with the satellite picture on their roofs. */
export class City {
  on = true;
  limit = 9;
  labels: CityName[] = [];
  busy = 0;
  url = '';
  private asked = false;
  private worker: Worker | null = null;
  private blocks = new Map<string, Block>();
  private wait = new Map<number, (d: CityData) => void>();
  private n = 0;
  private frame = 0;
  group = new THREE.Group();
  drawn = 0;
  private near: THREE.WebGLRenderTarget;
  private wide: THREE.WebGLRenderTarget;
  private pic = new THREE.Scene();
  private eye = new THREE.OrthographicCamera(0, 1, 0, 1, -1, 1);
  private quads: THREE.Mesh[] = [];
  private mid = { x: 0, y: 0, r: 0 };
  private stamp = '';
  private uA = { x: 0, y: 0, r: 1 };
  private uB = { x: 0, y: 0, r: 1 };
  constructor(
    private gl: THREE.WebGLRenderer,
    private u: Record<string, { value: unknown }>,
    private ground: (z: number, x: number, y: number) => Promise<Float32Array | null>,
    private pick: (H: Float32Array, x: number, y: number) => number,
  ) {
    const rt = (s: number) => {
      const t = new THREE.WebGLRenderTarget(s, s, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
      t.texture.anisotropy = 8;
      return t;
    };
    this.near = rt(2048);
    this.wide = rt(2048);
  }
  private ask(url: string, x: number, y: number) {
    this.worker ??= (() => {
      const w = new Worker(new URL('../lib/city.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<CityData>) => {
        const f = this.wait.get(e.data.id);
        this.wait.delete(e.data.id);
        f?.(e.data);
      };
      return w;
    })();
    const id = ++this.n;
    return new Promise<CityData>((ok) => {
      this.wait.set(id, ok);
      this.worker!.postMessage({ id, url, z: 14, x, y, low: this.limit < 6 });
    });
  }
  private async build(b: Block) {
    b.state = 1;
    this.busy++;
    try {
      const [d, H] = await Promise.all([
        this.ask(
          this.url.replace('{z}', '14').replace('{x}', String(b.x)).replace('{y}', String(b.y)),
          b.x,
          b.y,
        ),
        this.ground(13, b.x >> 1, b.y >> 1),
      ]);
      b.names = d.names;
      if (!d.ok) {
        b.state = 3;
        return;
      }
      b.state = 2;
      if (!this.blocks.has(b.key) || !d.idx?.length) return;
      b.c = d.c;
      const n = d.high.length,
        lo = new Float32Array(n),
        ox = (b.x & 1) * 128,
        oy = (b.y & 1) * 128;
      for (let i = 0; i < d.start.length; i++) {
        const g = H ? this.pick(H, ox + d.at[i * 2] * 128, oy + d.at[i * 2 + 1] * 128) : 0;
        b.h = (b.h ?? 0) + g / d.start.length;
        lo.fill(g, d.start[i], i + 1 < d.start.length ? d.start[i + 1] : n);
      }
      const g = new THREE.BufferGeometry();
      g.setIndex(new THREE.BufferAttribute(d.idx, 1));
      g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
      g.setAttribute('mp', new THREE.BufferAttribute(d.map, 2));
      g.setAttribute('hi', new THREE.BufferAttribute(d.high, 1));
      g.setAttribute('lo', new THREE.BufferAttribute(lo, 1));
      g.setAttribute('wl', new THREE.BufferAttribute(d.wall, 2));
      g.setAttribute('nr', new THREE.BufferAttribute(d.nor, 4, true));
      g.setAttribute('cl', new THREE.BufferAttribute(d.col, 4, true));
      b.mat = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          ...this.u,
          uUp: { value: new THREE.Vector3(...d.c) },
          uGrow: { value: 0 },
          uFade: { value: 1 },
          tA: { value: this.near.texture },
          tB: { value: this.wide.texture },
          uA: { value: new THREE.Vector4() },
          uB: { value: new THREE.Vector4() },
        },
      });
      b.mesh = new THREE.Mesh(g, b.mat);
      b.mesh.frustumCulled = false;
      b.age = 0;
      this.group.add(b.mesh);
    } finally {
      this.busy--;
    }
  }
  private drop(b: Block) {
    if (b.mesh) {
      this.group.remove(b.mesh);
      b.mesh.geometry.dispose();
      b.mat!.dispose();
    }
    this.blocks.delete(b.key);
  }
  clear() {
    for (const b of [...this.blocks.values()]) this.drop(b);
    this.labels = [];
    this.stamp = '';
  }
  /** Called for every picture: X and Y are the place we look at, as parts of the whole map. */
  update(
    dt: number,
    X: number,
    Y: number,
    lat: number,
    cam: V,
    km: number,
    tilt: number,
    flats: () => Flat[],
    see: (c: V, r: number) => boolean,
  ) {
    this.frame++;
    const show = this.on && km < 11;
    this.group.visible = show;
    if (!show) {
      if (km > 40 && this.blocks.size) this.clear();
      return;
    }
    if (!this.url) {
      if (!this.asked) {
        this.asked = true;
        void fetch('https://tiles.openfreemap.org/planet')
          .then((r) => r.json())
          .then((j: { tiles: string[] }) => {
            this.url = j.tiles[0];
          })
          .catch(() => {
            setTimeout(() => {
              this.asked = false;
            }, 15000);
          });
      }
      return;
    }
    // Which squares: the nearest ones to a point a little in front of us
    if (this.frame % 6 === 1) {
      const S = 16384,
        cx = X * S,
        cy = Y * S,
        L: [number, number, number][] = [],
        r = km > 5 ? 1 : 2;
      for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++)
        for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++)
          L.push([x, y, Math.hypot(x + 0.5 - cx, y + 0.5 - cy)]);
      L.sort((a, b) => a[2] - b[2]);
      for (const [x, y] of L.slice(0, this.limit)) {
        const k = `${x}/${y}`;
        let b = this.blocks.get(k);
        if (!b) {
          b = { x, y, key: k, c: [0, 0, 0], mesh: null, state: 0, seen: 0, names: [], age: 0, mat: null };
          this.blocks.set(k, b);
        }
        b.seen = this.frame;
        if (b.state === 0 && this.busy < 3) void this.build(b);
      }
      if (this.blocks.size > this.limit + 5) {
        const old = [...this.blocks.values()]
          .filter((b) => b.state !== 1 && b.seen < this.frame - 60)
          .sort((a, b) => a.seen - b.seen);
        for (const b of old.slice(0, this.blocks.size - this.limit - 5)) this.drop(b);
      }
      this.labels = [...this.blocks.values()].flatMap((b) => (this.frame - b.seen < 12 ? b.names : []));
    }
    if (this.frame % 5 === 0) this.paint(X, Y, lat, km, tilt, flats());
    this.drawn = 0;
    for (const b of this.blocks.values())
      if (b.mesh) {
        b.mesh.visible = see(lifted(b.c, (b.h ?? 0) * (this.u.uEx.value as number)), 0.00035);
        if (!b.mesh.visible) continue;
        this.drawn++;
        b.mesh.position.set(b.c[0] - cam[0], b.c[1] - cam[1], b.c[2] - cam[2]);
        b.age = Math.min(1, b.age + dt * 0.8);
        const u = b.mat!.uniforms;
        u.uGrow.value = 1 - (1 - b.age) ** 3;
        const set = (v: THREE.Vector4, q: { x: number; y: number; r: number }) => {
          const s = 1 / 16384 / (2 * q.r);
          v.set(s, s, (b.x / 16384 - q.x + q.r) / (2 * q.r), (b.y / 16384 - q.y + q.r) / (2 * q.r));
        };
        set(u.uA.value as THREE.Vector4, this.uA);
        set(u.uB.value as THREE.Vector4, this.uB);
      }
  }
  /** Paints the ground as seen from straight above, once sharp and once wide. */
  private paint(X: number, Y: number, lat: number, km: number, _tilt: number, F: Flat[]) {
    const world = 40030 * Math.cos(lat),
      r = Math.min(3, Math.max(0.35, km * 0.75)) / world,
      key = F.map((f) => `${f.z}.${f.x}.${f.y}`).join(),
      far = Math.max(Math.abs(X - this.mid.x), Math.abs(Y - this.mid.y)) / r;
    if (key === this.stamp && far < 0.25 && Math.abs(Math.log(r / (this.mid.r || r))) < 0.25) return;
    this.stamp = key;
    this.mid = { x: X, y: Y, r };
    const L = F.filter((f) => f.tex).sort((a, b) => a.z - b.z);
    while (this.quads.length < L.length) {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0),
        new THREE.ShaderMaterial({
          depthTest: false,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: { t: { value: null }, q: { value: new THREE.Vector4() } },
          vertexShader: `uniform vec4 q; varying vec2 v; void main(){ v=uv; gl_Position=vec4((q.xy+uv*q.zw)*2.-1.,0.,1.); }`,
          fragmentShader: `uniform sampler2D t; varying vec2 v; void main(){ gl_FragColor=vec4(sqrt(texture2D(t,v).rgb),1.); }`,
        }),
      );
      m.frustumCulled = false;
      this.quads.push(m);
      this.pic.add(m);
    }
    const was = this.gl.getRenderTarget(),
      auto = this.gl.autoClear;
    this.gl.autoClear = true;
    for (const [rt, q, k] of [
      [this.near, this.uA, 1],
      [this.wide, this.uB, 5],
    ] as const) {
      q.x = X;
      q.y = Y;
      q.r = r * k;
      this.quads.forEach((m, i) => {
        const f = L[i];
        m.visible = !!f;
        if (!f) return;
        const s = 1 / 2 ** f.z,
          u = (m.material as THREE.ShaderMaterial).uniforms;
        u.t.value = f.tex;
        m.renderOrder = i;
        (u.q.value as THREE.Vector4).set(
          (f.x * s - X + q.r) / (2 * q.r),
          (f.y * s - Y + q.r) / (2 * q.r),
          s / (2 * q.r),
          s / (2 * q.r),
        );
      });
      this.gl.setRenderTarget(rt);
      this.gl.render(this.pic, this.eye);
    }
    this.gl.setRenderTarget(was);
    this.gl.autoClear = auto;
  }
}
