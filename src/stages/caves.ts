import * as THREE from 'three';
import { choose, h, pushes, type Play, type PlayUi } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';
import type { Src } from '../lib/surround';

const { clamp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type V3 = [number, number, number];
export type CaveId = 'sondoong' | 'naica' | 'glow' | 'cenote' | 'icecave';
interface Cave {
  name: string;
  where: string;
  line: string;
  n: number;
  /** The way you walk: points on the ground, in metres. */ way: V3[];
  temp: string;
  lamp: number;
  look: [number, number];
  expo: number;
  steps: number;
  facts: string[];
  drips: number;
}
export const CAVES: Record<CaveId, Cave> = {
  sondoong: {
    name: 'Hang Sơn Đoòng',
    where: 'Vietnam',
    line: 'The largest cave we know. A whole city block of tall houses would fit inside.',
    n: 0,
    way: [
      [0, 0, 40],
      [3, 0, 26],
      [-2, 0, 13],
      [1, 0, 0],
      [6, 0, -12],
      [3, 0, -26],
    ],
    temp: '22 °C',
    lamp: 0.6,
    look: [0, 0.12],
    expo: 1.7,
    steps: 110,
    drips: 1,
    facts: [
      'A farmer, Hồ Khanh, found the entrance in 1990 while hiding from rain, and then could not find it again until 2008.',
      'In two places the roof has fallen in. Sunlight comes through, and a jungle with trees 30 metres tall grows inside the cave.',
      'It is so large that it has weather of its own, with clouds.',
    ],
  },
  naica: {
    name: 'Cave of the Crystals',
    where: 'Naica, Mexico',
    line: 'Crystals of gypsum up to twelve metres long. They needed about half a million years to grow.',
    n: 1,
    way: [
      [0, 0, 13],
      [1.4, 0, 8],
      [-0.6, 0, 3],
      [1.0, 0, -2],
      [-0.8, 0, -7],
    ],
    temp: '58 °C',
    lamp: 0.55,
    look: [0, 0.05],
    expo: 0.36,
    steps: 96,
    drips: 0.2,
    facts: [
      'Two miners found it in 2000, 300 metres under the ground. Hot water had filled it, always just right for crystals to grow slowly.',
      'It is 58 °C hot and almost fully damp. Without a cooled suit, people can stay for about ten minutes.',
      'Mining has stopped and the pumps with it, so the water has come back. The crystals are under water again, and may go on growing.',
    ],
  },
  glow: {
    name: 'Glowworm cave',
    where: 'Waitomo, New Zealand',
    line: 'What looks like a sky full of stars is alive.',
    n: 2,
    way: [
      [0, 0, 18],
      [0.6, 0, 11],
      [-0.7, 0, 4],
      [0.4, 0, -4],
      [0, 0, -12],
    ],
    temp: '14 °C',
    lamp: 0,
    look: [0, 0.42],
    expo: 1.5,
    steps: 90,
    drips: 1.6,
    facts: [
      'Each light is the larva of a small fly, Arachnocampa luminosa, which lives only in New Zealand.',
      'It lets down sticky threads. Insects take the lights for stars, fly up and are caught.',
      'The hungrier a larva is, the brighter it shines.',
    ],
  },
  cenote: {
    name: 'Cenote',
    where: 'Yucatán, Mexico',
    line: 'A sunken cave under the jungle, filled with some of the clearest water on Earth.',
    n: 3,
    way: [
      [0, 0, 15],
      [2.5, 0, 9],
      [-0.5, 0, 4],
      [-4, 0, 0],
      [-5.5, 0, -6],
    ],
    temp: '25 °C',
    lamp: 0.25,
    look: [0, 0.05],
    expo: 1.0,
    steps: 104,
    drips: 1.3,
    facts: [
      'For the Maya, cenotes were wells, and doors to the world below.',
      'Many of them lie on a great circle. It is the edge of the crater left by the asteroid that ended the dinosaurs.',
      'They are linked by hundreds of kilometres of flooded tunnels. Divers have found bones of mammoths and of early people there.',
    ],
  },
  icecave: {
    name: 'Ice cave',
    where: 'Vatnajökull, Iceland',
    line: 'Rivers of melted water carve these halls every summer. In winter they stand empty.',
    n: 4,
    way: [
      [0, 0, 16],
      [1.2, 0, 10],
      [-1.4, 0, 4],
      [0.8, 0, -3],
      [0, 0, -10],
    ],
    temp: '−1 °C',
    lamp: 0.2,
    look: [0, 0.1],
    expo: 1.0,
    steps: 90,
    drips: 0.7,
    facts: [
      'Old ice is blue because it has lost its air bubbles. Light goes deep into it, and ice swallows red first.',
      'The dark bands are ash from volcanoes, some of it hundreds of years old.',
      'Each cave lasts only one winter or two. Then it melts, moves or falls in.',
    ],
  },
};
/** Walk through famous caves. The rock is calculated point by point, so it has no edges anywhere. */
export class Caves extends QuadStage implements Play {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  id: CaveId = 'sondoong';
  overlay = null;
  near = null;
  private at = 0;
  private side = 0;
  private yaw = 0;
  private pitch = 0;
  private yawT = 0;
  private pitchT = 0;
  private lamp = 0;
  private lampOn = true;
  private ui: PlayUi | null = null;
  private open = false;
  private curve = new THREE.CatmullRomCurve3([V(), V(0, 0, 1)]);
  private mats = new Map<CaveId, THREE.ShaderMaterial>();
  private stride = 0;
  private speed = 0;
  private told = 0;
  private fact = 0;
  private drips: { t: number; p: THREE.Vector3 } = { t: 1, p: V() };
  onDrip: (p: THREE.Vector3) => void = () => {};
  onStep: () => void = () => {};
  constructor(
    private r: THREE.WebGLRenderer,
    sky: THREE.CubeTexture,
  ) {
    super();
    this.camera.fov = 68;
    this.bloom = 0.5;
    this.u.tSky.value = sky;
    Object.assign(this.u, { uL: { value: 1 }, uLd: { value: V(0, 0, -1) } });
  }
  get cave() {
    return CAVES[this.id];
  }
  set px(_: number) {
    /* sharp enough at any size */
  }
  protected get focus() {
    return 12;
  }
  async warm(id: CaveId = this.id) {
    this.u.tN.value = noiseVolume(this.r);
    let m = this.mats.get(id);
    if (!m) {
      m = this.material(`#define CAVE ${CAVES[id].n}\nuniform float uL; uniform vec3 uLd;\n${FRAG}`);
      this.mats.set(id, m);
      const s = new THREE.Scene(),
        q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
      q.frustumCulled = false;
      s.add(q);
      await this.r.compileAsync(s, this.camera).catch(() => {});
    }
  }
  go(id: CaveId) {
    this.id = id;
    const c = this.cave;
    this.quad.material = this.mats.get(id)!;
    this.curve = new THREE.CatmullRomCurve3(
      c.way.map((p) => V(...p)),
      false,
      'catmullrom',
      0.5,
    );
    this.at = 0.02;
    this.side = 0;
    const t = this.curve.getTangentAt(0.02);
    this.yaw = this.yawT = Math.atan2(-t.x, -t.z) + c.look[0];
    this.pitch = this.pitchT = c.look[1];
    this.lampOn = c.lamp > 0;
    this.lamp = c.lamp;
    this.exposure = c.expo;
    this.fresh = true;
    this.fact = 0;
    this.told = 6;
    this.ui?.title(c.where, c.name, c.line);
    this.ui?.api.seen(`cave:${id}`);
  }
  set detail(n: number) {
    this.q = n;
  }
  private q = 1;
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.0036;
    this.pitchT = clamp(this.pitchT - dy * 0.0036, -1.3, 1.45);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0006), 28, 78);
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyF') {
      this.lampOn = !this.lampOn;
      return true;
    }
    return false;
  }
  update(dt: number, time: number) {
    const c = this.cave,
      p = pushes(this),
      L = this.curve.getLength(),
      t = this.curve.getTangentAt(clamp(this.at, 0, 1)),
      k = 1 - Math.exp(-dt * 8);
    this.yaw += (this.yawT - this.yaw) * k;
    this.pitch += (this.pitchT - this.pitch) * k;
    const F = V(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)),
      R = V(-F.z, 0, F.x),
      v = p.run ? 3.1 : 1.5,
      w = F.multiplyScalar(p.f).addScaledVector(R, p.s),
      along = w.dot(t),
      S = V(-t.z, 0, t.x),
      wide = this.id === 'sondoong' ? 3.2 : 0.55;
    this.speed += (along * v - this.speed) * (1 - Math.exp(-dt * 6));
    this.at = clamp(this.at + (this.speed * dt) / L, 0.01, 0.99);
    this.side = clamp(this.side + w.dot(S) * v * dt, -wide, wide);
    this.side *= Math.exp(-dt * 0.15);
    const old = Math.floor(this.stride);
    this.stride += Math.abs(this.speed) * dt * 1.35;
    if (Math.floor(this.stride) !== old) this.onStep();
    const q = this.curve.getPointAt(this.at),
      cam = this.camera;
    cam.position.set(
      q.x + S.x * this.side,
      1.62 - Math.abs(Math.sin(this.stride * Math.PI)) * 0.035 * Math.min(1, Math.abs(this.speed)),
      q.z + S.z * this.side,
    );
    cam.rotation.set(this.pitch, this.yaw, Math.sin(this.stride * Math.PI) * 0.004, 'YXZ');
    this.lamp += ((this.lampOn ? Math.max(c.lamp, 0.8) : 0) - this.lamp) * (1 - Math.exp(-dt * 5));
    this.u.uL.value = this.lamp;
    this.u.uSteps.value = Math.round(c.steps * this.q);
    this.aim(dt, time);
    cam.getWorldDirection(this.u.uLd.value);
    if ((this.drips.t -= dt * c.drips) < 0) {
      this.drips.t = 0.4 + Math.random() * 2.2;
      const a = Math.random() * 6.283,
        r = 2 + Math.random() * 9;
      this.drips.p.set(cam.position.x + Math.cos(a) * r, 0.1, cam.position.z + Math.sin(a) * r);
      this.onDrip(this.drips.p);
    }
    if ((this.told -= dt) < 0 && this.fact < c.facts.length) {
      this.told = 19;
      this.ui?.note(c.facts[this.fact++], 13);
    }
  }
  sources(): Src[] {
    const c = this.camera.position;
    switch (this.id) {
      case 'sondoong':
        return [
          { key: 'fall', file: 'water', p: V(-14, 1, -24), vol: 0.9, ref: 7 },
          { key: 'jungle', file: 'cicadas', p: V(4, 18, -20), vol: 0.45, ref: 12 },
          { key: 'air', file: 'wind', p: V(0, 8, 40), vol: 0.25, ref: 14 },
        ];
      case 'glow':
        return [{ key: 'river', file: 'water', p: V(1.5, -0.4, c.z - 3), vol: 0.35, ref: 4 }];
      case 'cenote':
        return [
          { key: 'birds', file: 'birds', p: V(1, 9, -3), vol: 0.5, ref: 7 },
          { key: 'water', file: 'water', p: V(4, 0, -4), vol: 0.25, ref: 4 },
        ];
      case 'icecave':
        return [
          { key: 'wind', file: 'wind', p: V(0, 2, -18), vol: 0.5, ref: 7 },
          { key: 'melt', file: 'water', p: V(1.6, 0, 2), vol: 0.35, ref: 3 },
        ];
      default:
        return [{ key: 'air', file: 'under', p: V(0, 2, -6), vol: 0.35, ref: 6 }];
    }
  }
  onJump: (k: CaveId) => void = (k) => this.go(k);
  private panel() {
    const ui = this.ui!;
    if (!this.open) {
      ui.panel();
      return;
    }
    const c = choose<CaveId>(
      (Object.keys(CAVES) as CaveId[]).map((k) => [k, CAVES[k].name]),
      this.id,
      (k) => this.onJump(k),
    );
    c.box.classList.add('one');
    ui.panel(
      h('p', 'Where to go', { className: 'cap' }),
      c.box,
      ...this.cave.facts.map((f) => h('p', f, { className: 'soft' })),
    );
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.go(this.id);
    ui.note('Walk with W and S, look around by dragging. F is your lamp.', 6);
    ui.dock([
      {
        text: 'Other caves',
        icon: 'pin',
        run: () => {
          this.open = !this.open;
          this.panel();
        },
        on: () => this.open,
      },
      {
        text: 'Lamp',
        icon: 'lamp',
        run: () => {
          this.lampOn = !this.lampOn;
        },
        on: () => this.lampOn,
      },
      {
        text: 'Next cave',
        run: () => {
          const l = Object.keys(CAVES) as CaveId[];
          this.onJump(l[(l.indexOf(this.id) + 1) % l.length]);
        },
      },
    ]);
    this.panel();
  }
  hud(ui: PlayUi) {
    ui.data([
      ['Air', this.cave.temp],
      ['Way walked', `${Math.round(this.at * 100)}%`],
    ]);
    if (this.open) {
      const on = document.querySelector<HTMLElement>('#pSide .seg [aria-pressed=true]');
      if (on && on.dataset.v !== this.id) this.panel();
    }
  }
}
void smoothstep;
const FRAG = /* glsl */ `
float gz(vec3 p){ return N3(p/12.).r; }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float n3(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gz(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
/** Dripstones on a grid, each a little off its place: from the roof (up=1) or from the floor. */
float drips(vec3 p,float cell,float roof,float len,float thick,float seed,float share){ vec2 g=p.xz/cell, ci=floor(g); float d=1e3; for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 o=ci+vec2(i,j)-step(fract(g),vec2(.5)); float r=hash(o+seed); if(r>share) continue; vec2 c=(o+.5+(vec2(hash(o+seed+3.),hash(o+seed+7.))-.5)*.75)*cell; float L=len*(.35+r/share*1.1), y=(roof-p.y)/L; float rad=thick*(.5+r)*mix(1.,.10,clamp(y,0.,1.))*(1.+.045*sin(p.y*7.+r*40.)+.30*gz(p*vec3(1.6,.7,1.6)+r*9.)); d=min(d,max(length(p.xz-c)-rad,p.y>roof-L?-1.:(roof-L-p.y))*.62); } return d; }
float gM; // which material was hit
#if CAVE==0
const float WAT=-90.;
float sky0(vec2 p){ return length((p-vec2(4.,-17.))*vec2(1.,.8)); }
float trees(vec3 p,float g){ float R=sky0(p.xz); if(R>13.||p.y-g>9.5) return max(R-12.,.8); vec2 c=p.xz/3.1, ci=floor(c); float d=1e3; for(int j=0;j<2;j++) for(int i=0;i<2;i++){ vec2 o=ci+vec2(i,j)-step(fract(c),vec2(.5)); float r=hash(o+91.); if(r>.72) continue; vec2 q=(o+.5+(vec2(hash(o+93.),hash(o+97.))-.5)*.7)*3.1; if(sky0(q)>10.5) continue; float H=2.6+r*7.; vec3 u=p-vec3(q.x,g+H,q.y); float cr=(length(u*vec3(1.,1.5,1.))-1.15-r*1.3)-.75*n3(p*1.5+r*9.,3)-.35*gz(p*4.5); float tr=max(length(u.xz+.25*vec2(sin(p.y*.8+r*9.),cos(p.y*.7)))-.10-.10*r,u.y); d=min(d,min(cr*.5,tr*.8)); } return d; }
float map(vec3 p){ float a=gz(p*.10)*5.5+gz(p*.27+5.)*2.2; float w=4.*sin(p.z*.07); vec3 q=vec3((p.x-w)/25.,(p.y-7.)/15.5,0.); float hall=(1.-length(q.xy))*15.+a*.8; hall=min(hall,p.z+62.); float hole=11.5-sky0(p.xz)+gz(p*.16+9.)*4.; float air=smax(hall,min(hole,p.y-6.),3.); if(p.y>21.5) air=min(air,max(hole,-1.)); float d=air*.62; d-=.55*n3(p*.75,3)*smoothstep(-1.,3.,p.y);
  float way=exp(-pow((p.x-w*.35-2.*sin(p.z*.11))/2.6,2.)); float fl=p.y-(gz(vec3(p.xz*.13,2.))*2.6+max(0.,3.4-.16*sky0(p.xz)*1.6)*.9+gz(vec3(p.xz*.6,4.))*.6)*(1.-way)-.12*gz(vec3(p.xz*2.,1.)); gM=fl<d?1.:0.; d=min(d,fl*.8); float s=drips(p,7.5,19.+a*.5,6.,.75,1.,.5); if(sky0(p.xz)>13.) d=smin(d,s,1.2); float sg=drips(vec3(p.x,-p.y,p.z),9.,1.2,5.5,1.7,11.,.42); if(sky0(p.xz)>10.&&way<.3) d=smin(d,sg,1.3); float T=trees(p,p.y-fl); if(T<d){ gM=4.; d=T; } return d; }
#elif CAVE==1
const float WAT=-90.;
float beam(vec3 p,vec3 a,vec3 ax,float L,float r){ vec3 q=p-a; float h=dot(q,ax); vec3 u=normalize(cross(ax,vec3(.31,.2,.93))), v=cross(ax,u); vec2 k=vec2(dot(q,u),dot(q,v)); float b=max(abs(k.x),max(abs(k.x*.5+k.y*.866),abs(-k.x*.5+k.y*.866)))-r; float cap=abs(h)-L+max(abs(k.x),abs(k.y))*.7; return max(b,cap); }
float map(vec3 p){ float a=gz(p*.35)*.9+gz(p*1.1+3.)*.35; float w=.9*sin(p.z*.32); vec3 q=vec3((p.x-w)/5.4,(p.y-2.4)/3.9,(p.z-2.)/15.); float d=(1.-length(q))*3.2+a; float fl=p.y+.10-.35*a*smoothstep(.7,1.8,abs(p.x-w*.9)); d=min(d*.7,fl*.8); gM=0.; float c=1e3; vec3 R=vec3(3.4,99.,3.1); vec2 ci=floor(p.xz/R.xz); for(int j=-1;j<2;j++) for(int i=-1;i<2;i++){ vec2 o=ci+vec2(i,j); for(int k=0;k<2;k++){ float s=float(k)*17.; float r1=hash(o+s),r2=hash(o+s+5.),r3=hash(o+s+9.); vec3 ct=vec3((o.x+r1)*R.x,.6+r3*3.2,(o.y+r2)*R.z); float side=abs(ct.x-.9*sin(ct.z*.32)); if(side<1.5) ct.y+=2.9; vec3 ax=normalize(vec3(r2-.5,(.25+.5*r3)*(k==0?1.:-.7),r1-.5)); c=min(c,beam(p,ct,ax,2.2+3.2*r1,(side<1.5?.10:.13)+(side<1.5?.10:.34)*r2*r2)); } } vec2 g=floor(p.xz/.8); vec2 f=(hash(g)-.5)*vec2(.4,.3); vec3 sc=vec3((g.x+.5)*.8+f.x,-.1,(g.y+.5)*.8+f.y); if(abs(sc.x-.9*sin(sc.z*.32))>1.1){ float h1=hash(g+3.),h2=hash(g+5.); c=min(c,beam(p,sc,normalize(vec3(h1-.5,.7,h2-.5)),.35+.75*h1,.045+.07*h2)); } c*=.72; if(c<d){ gM=2.; return c; } return d; }
#elif CAVE==2
const float WAT=-.55;
float map(vec3 p){ float a=gz(p*.28)*1.5+gz(p*.8+3.)*.55; float w=.7*sin(p.z*.22); vec3 q=vec3((p.x-w)/3.6,(p.y-2.1)/3.7,0.); float d=(1.-length(q.xy))*3.+a; d-=.16*n3(p*2.2,3); float s=drips(p,1.5,5.2+a*.9,1.7,.13,1.,.55); d=smin(d*.7,s,.35); float path=p.y+.02+.05*gz(p*2.)-.0; float isl=max(abs(p.x-w)-.85+.12*gz(vec3(p.z*1.2,1.,2.)),path); float bed=p.y+1.6; gM=0.; float f=min(isl*.8,bed); if(f<d){ gM=1.; d=f; } return d; }
#elif CAVE==3
const float WAT=-.62;
float map(vec3 p){ float a=gz(p*.20)*2.2+gz(p*.62+3.)*.8; float r=length((p.xz-vec2(0.,-1.))*vec2(1.,.92)); vec3 q=vec3(p.x/12.5,(p.y-2.)/7.6,(p.z+1.)/15.5); float d=(1.-length(q))*6.6+a; float hole=3.4-length(p.xz-vec2(2.4,-4.))+gz(p*.4)*1.1; d=smax(d,min(hole,p.y-3.),1.); d-=.22*n3(p*1.7,3); float s=drips(p,2.3,8.6+a*.7-.026*r*r,3.4,.26,2.,.62); if(length(p.xz-vec2(2.4,-4.))>3.8&&length(p.xz-vec2(1.,11.))>4.2) d=smin(d*.68,s,.5); else d*=.68; float w=1.2*sin(p.z*.35+1.); float ledge=smoothstep(3.,.2,min(length(p.xz-vec2(1.,9.))-3.,length(p.xz-vec2(-5.2,-2.5))-3.2)); float fl=p.y-mix(-5.+.5*a,.10*gz(vec3(p.xz*1.6,3.)),ledge); gM=0.; if(fl*.7<d){ gM=1.; d=fl*.7; } float rt=1e3; for(int i=0;i<5;i++){ float f=float(i); vec2 c=vec2(2.4,-4.)+3.1*vec2(cos(f*1.3+.4),sin(f*1.3+.4))+.12*vec2(sin(p.y*1.3+f),cos(p.y*1.1+f*2.)); rt=min(rt,length(p.xz-c)-.05-.012*sin(p.y*7.)); } if(rt*.7<d){ gM=3.; d=rt*.7; } return d; }
#else
const float WAT=-90.;
float map(vec3 p){ float a=gz(p*.22)*1.4; float w=1.1*sin(p.z*.24); vec3 q=vec3((p.x-w)/4.6,(p.y-1.5)/3.5,0.); float d=(1.-length(q.xy))*3.2+a; float mz=smoothstep(-18.,-24.,p.z); d+=mz*2.; vec3 k=p*vec3(1.05,1.25,.62)+vec3(gz(p*.5),gz(p*.5+7.),gz(p*.5+3.))*1.3; float cup=length(vec2(gz(k),gz(k+11.)))*1.0; d+=(.62*cup-.18)*1.25; float st=p.y+.05-.35*smoothstep(1.,3.6,abs(p.x-w))-.10*gz(p*1.4)-.06*gz(p*5.); gM=0.; d*=.60; if(st*.8<d){ gM=1.; d=st*.8; } return d; }
#endif
vec3 nor(vec3 p,float e){ vec2 k=vec2(1.,-1.); return normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e)); }
float march(vec3 o,vec3 d,float far,int n){ float t=.05; for(int i=0;i<n;i++){ float h=map(o+d*t); if(h<.0012*t+.0008||t>far) break; t+=h*.92; } return t; }
float ao(vec3 p,vec3 n,float s){ float o=0.; for(int i=1;i<5;i++){ float h=s*float(i); o+=(h-map(p+n*h))/(h*1.6); } return clamp(1.-o*.32,0.,1.); }
float shade(vec3 p,vec3 l,float far){ float t=.12,r=1.; for(int i=0;i<34;i++){ float h=map(p+l*t); r=min(r,9.*h/t); if(h<.004||t>far) break; t+=clamp(h,.06,2.5); } return clamp(r,0.,1.); }
vec3 bump(vec3 n,vec3 p,float f,float k){ vec3 q=p*f; float a=n3(q,3); return normalize(n-(vec3(n3(q+vec3(.15,0.,0.),3),n3(q+vec3(0.,.15,0.),3),n3(q+vec3(0.,0.,.15),3))-a)*k); }
#if CAVE==0
const vec3 SUN=vec3(-.30,.93,-.20);
vec3 light(vec3 p,vec3 n,vec3 c,vec3 v,float t,float m){ float o=ao(p,n,.5); vec2 g=p.xz-vec2(4.,-17.); float r=length(g); vec3 l=normalize(vec3(4.,30.,-17.)-p); float s=shade(p,l,42.); vec3 k=c*vec3(.62,.80,.74)*max(dot(n,l),0.)*s*3.4*exp(-r*r/900.)*(p.y>21.?.35:1.); vec2 sp=p.xz-SUN.xz/SUN.y*p.y; float su=shade(p,normalize(SUN),40.)*step(sky0(p.xz-SUN.xz/SUN.y*(p.y-26.)),11.); k+=c*vec3(1.,.93,.74)*max(dot(n,normalize(SUN)),0.)*su*6.; k+=c*vec3(.10,.15,.15)*o*(.35+.65*exp(-r*.045))*(.5+.5*n.y+.3); return k; }
#elif CAVE==3
vec3 light(vec3 p,vec3 n,vec3 c,vec3 v,float t,float m){ float o=ao(p,n,.28); vec3 l=normalize(vec3(2.4,12.,-4.)-p); float s=shade(p,l,13.); float r=length(p.xz-vec2(2.4,-4.)); vec3 k=c*vec3(.70,.85,.80)*max(dot(n,l),0.)*s*3.; vec3 L=normalize(vec3(.22,.95,.10)); float su=step(length(p.xz+L.xz/L.y*(8.-p.y)-vec2(2.4,-4.)),2.9)*shade(p,L,12.); k+=c*vec3(1.,.93,.76)*max(dot(n,L),0.)*su*7.; k+=c*vec3(.10,.21,.22)*o*(.6+.6*exp(-r*.15))*(.7-.5*n.y)*1.2; return k; }
#endif
/** The colour of the place where a ray ends. */
vec3 paint(vec3 p,vec3 d,float t,out vec3 n){ n=nor(p,.004+t*.0012); map(p); float m=gM; vec3 c; float det=exp(-t*.10); vec3 e=vec3(0.); float gl=.0;
#if CAVE==0
  float a=n3(p*.42,4), b=n3(p*2.2,3); c=mix(vec3(.16,.135,.11),vec3(.42,.36,.29),smoothstep(-.3,.35,a+b*.4)); c=mix(c,vec3(.10,.10,.095),smoothstep(.0,.3,gz(vec3(p.x*.5,p.y*.07,p.z*.5)))*.6); float r=sky0(p.xz); float gr=smoothstep(.35,.75,n.y+b*.4)*smoothstep(20.,7.,r)*step(p.y,16.)+smoothstep(.2,.6,n.y+.5+b*.5)*step(16.,p.y)*smoothstep(16.,10.,r); c=mix(c,mix(vec3(.035,.085,.015),vec3(.15,.24,.045),smoothstep(-.3,.4,b+gz(p*6.)*.5)),clamp(gr,0.,1.)); if(m>3.5){ float lf=gz(p*9.)+.5*gz(p*21.); c=mix(vec3(.02,.055,.010),vec3(.14,.26,.045),smoothstep(-.4,.5,lf+b*.5)); n=normalize(n+.7*vec3(gz(p*7.),gz(p*7.+4.),gz(p*7.+8.))); } else if(m>.5) c=mix(c,vec3(.30,.25,.18)*(1.+b*.5),(1.-gr)*.6); n=bump(n,p,1.6,1.5); n=bump(n,p,7.,.7*det); vec3 k=light(p,n,c,-d,t,m);
#elif CAVE==1
  vec3 k=vec3(0.); if(m>1.5){ float st=gz(p*vec3(3.,3.,3.)); c=vec3(.86,.83,.74)*(1.+st*.18); n=bump(n,p,3.,.22); gl=1.; } else { float a=n3(p*.8,4); c=mix(vec3(.20,.125,.075),vec3(.42,.30,.19),smoothstep(-.3,.35,a)); n=bump(n,p,2.4,1.6); c=mix(c,vec3(.75,.70,.60),smoothstep(.15,.4,gz(p*2.1+4.))*.35); } float o=ao(p,n,.16); vec3 WK[3]; WK[0]=vec3(-2.6,1.,6.); WK[1]=vec3(2.7,.8,-1.); WK[2]=vec3(-2.,1.2,-9.); for(int i=0;i<3;i++){ vec3 l=WK[i]-p; float q=length(l); l/=q; float s=shade(p,l,q); vec3 lc=mix(vec3(1.,.80,.55),vec3(.70,.86,1.),i==1?1.:0.)*5.2/(1.+q*q*.36); k+=c*lc*(max(dot(n,l),0.)*s+(m>1.5?.22*(.4+s):0.))+gl*lc*pow(max(dot(reflect(d,n),l),0.),60.)*s*2.; } k+=c*vec3(.05,.045,.04)*o*2.; if(m>1.5){ float fr=pow(max(1.-max(dot(n,-d),0.),0.),3.); k+=vec3(.9,.85,.75)*fr*.22*o; }
#elif CAVE==2
  float a=n3(p*.9,4); c=mix(vec3(.13,.11,.09),vec3(.36,.31,.25),smoothstep(-.3,.35,a)); n=bump(n,p,2.6,1.4); if(m>.5) c=mix(c,vec3(.20,.17,.13),.6); vec3 k=c*vec3(.03,.12,.17)*ao(p,n,.2)*(1.3-.6*n.y);
  if(p.y>1.7&&m<.5){ for(int l=0;l<2;l++){ vec3 g=p*(l==0?5.2:8.4), ci=floor(g); vec3 q=h3(ci+float(l)*31.); float on=step(.60,q.x+.55*gz(p*.45+7.)); float r=length(fract(g)-.25-.5*q.zxy); float tw=.75+.25*sin(uTime*(.6+q.y)+q.z*40.); k+=vec3(.10,.72,1.)*on*tw*(exp(-r*r*170.)*3.2+exp(-r*r*16.)*.10)*(.35+q.y); } }
#elif CAVE==3
  float a=n3(p*.7,4), b=n3(p*2.6,3); c=mix(vec3(.25,.215,.165),vec3(.62,.55,.43),smoothstep(-.3,.35,a+b*.3)); c=mix(c,vec3(.12,.13,.085),smoothstep(.0,.3,gz(vec3(p.x,p.y*.12,p.z)*.9))*.55); float r=length(p.xz-vec2(2.4,-4.)); c=mix(c,vec3(.05,.12,.02)*(1.3+b),smoothstep(.0,.5,b+.2)*smoothstep(6.,3.,r)*step(3.,p.y)*.85); if(m>2.5) c=vec3(.20,.13,.075); n=bump(n,p,2.,1.3); vec3 k; if(p.y<WAT){ float dp=WAT-p.y; k=light(p,n,c,-d,t,m); vec2 w=p.xz*1.3; float ca=pow(max(1.-abs(gz(vec3(w+gz(vec3(w*.6,uTime*.2))*1.4,uTime*.25)))*3.4,0.),4.); k*=1.+ca*1.6*exp(-dp*.2); k=k*exp(-vec3(.42,.085,.060)*dp*1.5)+vec3(.004,.10,.125)*(1.-exp(-dp*.45))*(.35+1.7*exp(-r*.16)); } else k=light(p,n,c,-d,t,m);
#else
  vec3 k; if(m>.5){ float b=n3(p*2.6,4); c=mix(vec3(.055,.06,.065),vec3(.20,.21,.22),smoothstep(-.3,.4,b)); float sn=smoothstep(-.05,.3,n3(p*.9+3.,3)+n.y*.3-.2); c=mix(c,vec3(.70,.80,.88),sn*.8); n=bump(n,p,3.5,1.2); k=c*vec3(.16,.34,.50)*1.5*ao(p,n,.2)*(.6+.6*n.y); vec3 l=normalize(vec3(0.,2.2,-26.)-p); k+=c*vec3(.55,.75,1.)*max(dot(n,l),0.)*.9*exp(-max(p.z+20.,0.)*.055); }
  else { float up=.5+.5*n.y; float th=clamp(map(p-n*1.1)*-1.,0.,1.2); float ash=smoothstep(.16,.30,gz(vec3(p.y*2.3+gz(p*.35)*2.2,p.x*.12,p.z*.05))); float b=n3(p*5.,3); vec3 deep=mix(vec3(.004,.10,.30),vec3(.05,.46,.78),smoothstep(-.4,.9,-n.y+gz(p*.4)*.8)); float mouth=exp(-max(p.z+20.,0.)*.060); k=deep*(.55+1.5*mouth+.5*gz(p*.8))*(1.+.35*b)*.95; k*=1.-.75*ash*(1.-.5*mouth); vec3 r=reflect(d,n); float fr=.03+.97*pow(max(1.-max(dot(n,-d),0.),0.),5.); vec3 l=normalize(vec3(0.,2.2,-28.)-p); k+=fr*mix(vec3(.05,.22,.40),vec3(.8,.95,1.1),pow(max(dot(r,l),0.),5.))*.9; k+=vec3(.75,.9,1.)*pow(max(dot(r,l),0.),70.)*.9*mouth; c=vec3(.30,.50,.62); gl=1.; }
#endif
  // Your lamp
  if(uL>.01){ vec3 v=uCam+vec3(0.,.12,0.)-p; float q=length(v); v/=q; float cone=smoothstep(.62,.97,dot(-v,uLd)); vec3 lc=vec3(1.,.94,.84)*uL*(.18+cone*1.5)*3.4/(1.+q*q*.055); k+=c*lc*max(dot(n,v),0.)+gl*lc*pow(max(dot(n,v),0.),40.)*.5; }
  return k+e; }
vec3 back(vec3 d){
#if CAVE==4
  return mix(vec3(.62,.78,.95),vec3(.30,.52,.85),clamp(d.y*2.,0.,1.))*1.7;
#elif CAVE==0
  return mix(vec3(.95,1.,.98),vec3(.55,.75,.95),clamp(d.y*1.2-.4,0.,1.))*1.5;
#elif CAVE==3
  return vec3(.80,.95,.85)*1.6;
#else
  return vec3(0.);
#endif
}
/** Light that hangs in the air. */
vec3 mist(vec3 o,vec3 d,float t){ vec3 s=vec3(0.); float j=ign();
#if CAVE==0
  const int N=22; float L=min(t,64.), ds=L/float(N); vec3 S=normalize(SUN); for(int i=0;i<N;i++){ vec3 p=o+d*(float(i)+j)*ds; vec2 g=p.xz-SUN.xz/SUN.y*(p.y-24.); float in1=smoothstep(12.,9.,sky0(g)+gz(vec3(g*.5,1.))*2.4); float ray=.45+1.1*max(gz(vec3(g*.62,2.))+.25,0.); float n=.75+.7*gz(p*.22+vec3(uTime*.03,0.,uTime*.02)); s+=vec3(1.,.96,.80)*in1*ray*n*ds*.020*smoothstep(28.,20.,p.y); s+=vec3(.42,.60,.58)*exp(-sky0(p.xz)*.085)*ds*.0052*n; }
#elif CAVE==3
  const int N=18; float L=min(t,24.), ds=L/float(N); vec3 S=normalize(vec3(.22,.95,.10)); for(int i=0;i<N;i++){ vec3 p=o+d*(float(i)+j)*ds; if(p.y<WAT) break; vec2 g=p.xz+S.xz/S.y*(8.-p.y)-vec2(2.4,-4.); float in1=smoothstep(3.1,2.3,length(g)+gz(vec3(g*1.2,1.))*.8); float ray=.4+1.3*max(gz(vec3(g*2.,2.))+.2,0.); s+=vec3(1.,.95,.78)*in1*ray*ds*.062; s+=vec3(.30,.50,.48)*exp(-length(p.xz-vec2(2.4,-4.))*.25)*ds*.006; }
#elif CAVE==4
  s=vec3(.55,.78,1.)*(1.-exp(-max(t-3.,0.)*.018))*smoothstep(-.2,.9,-d.z)*.5;
#elif CAVE==1
  s=vec3(.30,.22,.14)*(1.-exp(-t*.02))*.35;
#endif
  return s; }
void main(){ vec3 d=ray(), o=uCam; float far=CAVE==0?120.:44.; float t=march(o,d,far,uSteps); vec3 c, n; float dep=min(t,far); bool wat=false; float tw=1e5; if(d.y<-1e-4) tw=(WAT-o.y)/d.y;
  if(tw<t&&WAT>-50.){ wat=true; vec3 p=o+d*tw; dep=tw; float f=exp(-tw*.08); vec2 w=p.xz*2.2; vec3 N=normalize(vec3((gz(vec3(w,uTime*.25))+.4*gz(vec3(w*2.9,uTime*.4)))*.030*f,1.,(gz(vec3(w+9.,uTime*.25))+.4*gz(vec3(w*2.9+9.,uTime*.4)))*.030*f)); vec3 r=reflect(d,N); r.y=abs(r.y); float t2=march(p+N*.02,r,far,uSteps*2/3); vec3 m; vec3 rc=t2<far?paint(p+N*.02+r*t2,r,t2+tw,m):back(r); rc+=mist(p,r,t2)*.8; vec3 rf=refract(d,N,.752); float t3=march(p-N*.03,rf,16.,uSteps/2); vec3 q=p-N*.03+rf*t3; vec3 bc=paint(q,rf,t3+tw,m); float F=.02+.98*pow(max(1.-max(dot(N,-d),0.),0.),5.);
#if CAVE==2
    bc*=exp(-vec3(.5,.22,.2)*t3); F=max(F,.32);
#else
    bc*=exp(-vec3(.20,.040,.028)*t3);
#endif
    c=mix(bc,rc,F); }
  else if(t>=far) c=back(d); else { c=paint(o+d*t,d,t,n); 
#if CAVE==2
    c*=exp(-t*.012);
#endif
  }
  c+=mist(o,d,min(dep,far));
  gl_FragColor=vec4(max(c,0.),t>=far&&!wat?0.:dep); }`;
