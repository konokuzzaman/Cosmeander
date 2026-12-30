import * as THREE from 'three';
import { h, pushes, slider, type Play, type PlayUi } from '../lib/playui';
import { QuadStage } from '../lib/quadstage';
import { noiseVolume } from '../lib/noisevolume';

const { clamp, smoothstep } = THREE.MathUtils;
interface Level {
  name: string;
  kind: string;
  text: string;
  /** Width of the view on arrival, in metres. */ w: number;
  /** Camera distance on arrival and before the next step. */ far: number;
  near: number;
  mist: [number, number, number];
  look: [number, number];
  how: string;
  expo?: number;
}
/** From the skin of your hand down to the smallest thing anyone has measured. */
export const LEVELS: Level[] = [
  {
    name: 'Your fingertip',
    kind: '1 centimetre',
    text: 'These ridges formed before you were born and never change. The small holes are sweat pores. Each fingertip has hundreds of them.',
    w: 1.2e-2,
    far: 15,
    near: 1.2,
    mist: [0.42, 0.13, 0.08],
    look: [0.5, 0.62],
    how: 'Real shape and size. Colour as in a photo through a magnifying glass.',
  },
  {
    name: 'Inside a small blood vessel',
    kind: '50 thousandths of a millimetre',
    text: 'Red blood cells carry oxygen. You have about 25 million million of them, and each one goes once around your body in a minute. The big pale one is a white blood cell, on the hunt for germs.',
    w: 7e-5,
    far: 34,
    near: 8.6,
    mist: [0.36, 0.1, 0.1],
    look: [0.4, 0.12],
    how: 'Real shapes and sizes. In reality it is more crowded and too murky to see far.',
  },
  {
    name: 'Inside a cell',
    kind: '1 hundredth of a millimetre',
    text: 'The large ball is the nucleus, where your plan is kept. The orange beans are mitochondria. They turn food into power. Long ago they were free-living bacteria.',
    w: 1.1e-5,
    far: 11,
    near: 3.75,
    mist: [0.05, 0.17, 0.22],
    look: [0.6, 0.25],
    how: 'Real parts and sizes, in false colours. A real cell is packed far more tightly.',
  },
  {
    name: 'In the nucleus',
    kind: '1 thousandth of a millimetre',
    text: 'Here lies your DNA. Two metres of it, folded into a ball far too small to see. If you laid out all the DNA in your body, it would reach to the Sun and back many times.',
    w: 9e-7,
    far: 13,
    near: 3.2,
    mist: [0.09, 0.07, 0.24],
    look: [0.2, 0.15],
    how: 'The way the threads are folded is still being studied. This is a simple model.',
  },
  {
    name: 'DNA on its spools',
    kind: '30 millionths of a millimetre',
    text: 'DNA is wound around little balls of protein, like thread on a spool. Each spool holds 147 steps of it. Tight thread is switched off, loose thread can be read.',
    w: 5e-8,
    far: 34,
    near: 13,
    mist: [0.05, 0.13, 0.22],
    look: [0.7, 0.3],
    how: 'Shape and size from X-ray pictures of crystals. The colours are invented, since things this small have none.',
  },
  {
    name: 'The double helix',
    kind: '2 millionths of a millimetre',
    text: 'Every ball is one atom. White-grey is carbon, blue nitrogen, red oxygen and orange phosphorus. The steps in the middle are the letters A, T, G and C. You have 3 thousand million of them, twice.',
    w: 5.5e-9,
    far: 5.6,
    near: 2.0,
    mist: [0.03, 0.08, 0.17],
    look: [0.3, 0.12],
    how: 'The size, the turn and the steps are right. The atoms are placed in a simplified way, and hydrogen is left out.',
  },
  {
    name: 'A carbon atom',
    kind: '1 ten-millionth of a millimetre',
    text: 'An atom has no surface. The cloud shows where its six electrons can be found: the brighter, the more often. Almost all the rest is empty. This atom was made inside a star.',
    w: 3.6e-10,
    far: 8.2,
    near: 0.22,
    mist: [0.02, 0.04, 0.12],
    look: [0.5, 0.3],
    how: 'The cloud is calculated from quantum physics. The bright grain in the middle is drawn thousands of times too large, or you could not see it.',
  },
  {
    name: 'The nucleus of the atom',
    kind: '1 million-millionth of a centimetre',
    text: 'Six protons and six neutrons. If the atom were as large as a football stadium, this would be a pea in the middle. And yet it holds 99.97 percent of all the weight.',
    w: 1.4e-14,
    far: 9.5,
    near: 2.7,
    mist: [0.17, 0.06, 0.03],
    look: [0.4, 0.2],
    how: 'Number and sizes are right. Real protons and neutrons are fuzzy and overlap, and the colours are only marks.',
  },
  {
    name: 'Inside a proton',
    kind: '1 million-millionth of a millimetre',
    text: 'Three quarks, held together by a force that grows when you pull. Around them, pairs of particles appear and vanish without end. This energy is 99 percent of your weight. Quarks themselves have no size that anyone could measure.',
    w: 2.6e-15,
    far: 4.4,
    near: 1.5,
    mist: [0.05, 0.02, 0.1],
    look: [0.3, 0.25],
    how: 'Nobody can see this. It is a picture of what the theory says, and the theory has been tested very well.',
  },
];
/** A trip into your own hand, forty million million times smaller. */
export class Shrink extends QuadStage implements Play {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  level = 0;
  f = 0;
  private goal = 0;
  auto = true;
  private yaw = 0.5;
  private pitch = 0.5;
  private yawT = 0.5;
  private pitchT = 0.5;
  private ui: PlayUi | null = null;
  private mats: THREE.ShaderMaterial[] = [];
  private set: ((v: number) => void) | null = null;
  private hold = 0;
  private made = false;
  constructor(private r: THREE.WebGLRenderer) {
    super();
    this.camera.fov = 50;
    this.bloom = 0.5;
    Object.assign(this.u, { uF: { value: 0 }, uHaze: { value: new THREE.Vector4() } });
  }
  protected get focus() {
    return this.camera.position.length() * 0.8;
  }
  async warm() {
    if (this.made) return;
    this.made = true;
    this.u.tN.value = noiseVolume(this.r);
    this.mats = LEVELS.map((_, i) => this.material(`#define LV ${i}\n${FRAG}`));
    this.quad.material = this.mats[0];
    const s = new THREE.Scene(),
      g = new THREE.PlaneGeometry(2, 2);
    for (const m of this.mats) {
      const q = new THREE.Mesh(g, m);
      q.frustumCulled = false;
      s.add(q);
    }
    await this.r.compileAsync(s, this.camera).catch(() => {});
  }
  /** All the way as one number: 2.5 is half through the third step. */
  get way() {
    return this.level + this.f;
  }
  jump(v: number, say = true) {
    v = clamp(v, 0, LEVELS.length - 0.001);
    const l = Math.floor(v),
      was = this.level;
    this.level = l;
    this.f = v - l;
    this.goal = v;
    if (l !== was || say) this.enter();
    this.hold = 0;
  }
  private enter() {
    const L = LEVELS[this.level];
    this.quad.material = this.mats[this.level] ?? this.quad.material;
    this.fresh = true;
    this.yaw = this.yawT = L.look[0];
    this.pitch = this.pitchT = L.look[1];
    this.exposure = L.expo ?? 1;
    this.ui?.title(L.kind, L.name, L.how);
    this.ui?.note(L.text, 16);
    this.hold = 0;
    if (this.level === LEVELS.length - 1) this.ui?.api.seen('done:shrink');
    this.ui?.api.sound('gate');
  }
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.005;
    this.pitchT = clamp(this.pitchT + dy * 0.005, this.level ? -1.35 : 0.22, 1.4);
  }
  wheel(d: number) {
    this.auto = false;
    this.goal = clamp(this.goal - d * 0.0009, 0, LEVELS.length - 0.001);
  }
  update(dt: number, time: number) {
    const m = pushes(this),
      N = LEVELS.length;
    if (m.f || m.s) {
      this.goal = clamp(this.goal + m.f * dt * 0.35, 0, N - 0.001);
      this.yawT -= m.s * dt;
      if (m.f) this.auto = false;
    }
    this.hold += dt;
    if (this.auto && !(this.level === N - 1 && this.f > 0.5)) {
      const f = this.f,
        sp = f < 0.12 ? 0.035 : f < 0.7 ? 0.05 : 0.16;
      if (this.hold > 0.5) this.goal = Math.min(N - 0.45, Math.max(this.goal, this.way) + dt * sp);
    }
    let v = this.way + (this.goal - this.way) * (1 - Math.exp(-dt * 3.5));
    v = clamp(v, this.way - dt * 0.9, this.way + dt * 0.9);
    const l = clamp(Math.floor(v), 0, N - 1);
    this.f = v - l;
    if (l !== this.level) {
      this.level = l;
      this.enter();
    }
    const L = LEVELS[this.level],
      k = 1 - Math.exp(-dt * 7);
    this.yawT += dt * 0.035;
    this.yaw += (this.yawT - this.yaw) * k;
    this.pitch += (this.pitchT - this.pitch) * k;
    const e = smoothstep(this.f, 0, 1) * 0.35 + this.f * 0.65,
      D = L.far * (L.near / L.far) ** e,
      c = Math.cos(this.pitch);
    this.camera.position.set(
      Math.sin(this.yaw) * c * D,
      Math.sin(this.pitch) * D,
      Math.cos(this.yaw) * c * D,
    );
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(0, 0, 0);
    // Mist hides the step from one world to the next
    const up = this.level ? 1 - smoothstep(this.f, 0, 0.1) : 0,
      dn = this.level < N - 1 ? smoothstep(this.f, 0.88, 1) : 0,
      M = LEVELS[Math.min(N - 1, this.level + (dn > 0 ? 1 : 0))].mist;
    (this.u.uHaze.value as THREE.Vector4).set(M[0], M[1], M[2], Math.max(up, dn));
    this.u.uF.value = this.f;
    this.aim(dt, time);
  }
  /** Width of what you see, in metres. */
  get width() {
    const a = LEVELS[this.level].w,
      b = LEVELS[this.level + 1]?.w ?? 6e-16;
    return a * (b / a) ** this.f;
  }
  onOut: () => void = () => {};
  mount(ui: PlayUi) {
    this.ui = ui;
    this.level = -1;
    this.jump(this.goal);
    this.auto = true;
    const s = slider(
      'How far in',
      0,
      LEVELS.length - 0.01,
      0.005,
      this.way,
      (v) => LEVELS[Math.floor(v)].name,
      (v) => {
        this.auto = false;
        this.goal = v;
        if (Math.abs(v - this.way) > 0.9) this.jump(v);
      },
    );
    this.set = s.set;
    const list = h(
      'div',
      '',
      { className: 'steps' },
      ...LEVELS.map((l, i) =>
        h('button', l.name, {
          onclick: () => {
            this.auto = true;
            this.jump(i ? i + 0.02 : 0);
          },
        }),
      ),
    );
    ui.panel(s.box, list);
    ui.dock([
      {
        text: 'Shrink by itself',
        icon: 'play',
        run: () => {
          this.auto = !this.auto;
        },
        on: () => this.auto,
      },
      {
        text: 'Smaller',
        icon: 'plus',
        main: true,
        run: () => {
          this.auto = false;
          this.goal = Math.min(LEVELS.length - 0.45, Math.floor(this.goal + 0.98) + 0.35);
        },
        hide: () => this.goal > LEVELS.length - 1,
      },
      {
        text: 'Bigger',
        icon: 'minus',
        run: () => {
          this.auto = false;
          if (this.goal < 0.5) this.onOut();
          else this.goal = Math.max(0, Math.ceil(this.goal - 0.98) - 0.65);
        },
      },
    ]);
  }
  hud(ui: PlayUi) {
    const w = this.width,
      n = 1.75 / w,
      e = Math.floor(Math.log10(n)),
      sm =
        w > 1e-3
          ? `${(w * 1e3).toFixed(1)} mm`
          : w > 1e-6
            ? `${(w * 1e6).toPrecision(2)} micrometres`
            : w > 1e-9
              ? `${(w * 1e9).toPrecision(2)} nanometres`
              : w > 1e-12
                ? `${(w * 1e12).toPrecision(2)} picometres`
                : `${(w * 1e15).toPrecision(2)} femtometres`;
    const words =
      n < 1e3
        ? `${Math.round(n / 10) * 10} times`
        : n < 1e6
          ? `${Math.round(n / 1e3)} thousand times`
          : n < 1e9
            ? `${Math.round(n / 1e6)} million times`
            : n < 1e12
              ? `${Math.round(n / 1e9)} thousand million times`
              : `1 with ${e} zeros`;
    ui.data([
      ['You see', `${sm} across`],
      ['Smaller than you', words],
    ]);
    if (document.activeElement?.getAttribute('type') !== 'range') this.set?.(this.way);
    document
      .querySelectorAll('#pSide .steps button')
      .forEach((b, i) => b.setAttribute('aria-pressed', String(i === this.level)));
  }
}
const FRAG = /* glsl */ `
uniform float uF; uniform vec4 uHaze;
float gz(vec3 p){ return N3(p/12.).r; }
float n3(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gz(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float sdCap(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,c=b-a; float h=clamp(dot(q,c)/dot(c,c),0.,1.); return length(q-c*h)-r; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec3 turn(vec3 p,vec3 r){ p.xy*=rot(r.x); p.yz*=rot(r.y); p.zx*=rot(r.z); return p; }
float M; vec3 Q; // what was hit, and where on it
void put(inout float d,float e,float m){ if(e<d){ d=e; M=m; } }
#if LV==0
float ridge(vec2 q){ vec2 w=vec2(gz(vec3(q*.16,1.)),gz(vec3(q*.16,5.)))*1.9; vec2 c=q-vec2(.6,-.8)+w; float r=length(c*vec2(1.,.82)); return r*12.4+atan(c.y,c.x)*1.+gz(vec3(q*.5,8.))*1.6; }
float hgt(vec2 q){ float ph=ridge(q); float s=.5+.5*sin(ph); float h=.17*pow(s,.62); float cr=smoothstep(.80,1.,s); vec2 g=q*1.75; vec2 i=floor(g), f=fract(g)-.5; vec3 k=h3(vec3(i,3.)); vec2 o=(k.xy-.5)*.35; float po=length(f-o)/1.75; h-=.13*smoothstep(.085,.035,po)*smoothstep(.55,.8,s)*step(.3,k.z); vec2 v=vec2(gz(vec3(q*3.,1.)),gz(vec3(q*3.,4.))); h+=.020*n3(vec3(q*5.,2.),3)-.016*smoothstep(.07,.0,abs(gz(vec3((q+v*.3)*1.7,7.)))); h-=dot(q,q)*.008; return h; }
float map(vec3 p){ float d=(p.y-hgt(p.xz))*.55; M=1.; vec2 g=p.xz*.40, i=floor(g), f=(fract(g)-.5)/.40; vec3 k=h3(vec3(i,9.)); if(k.z>.52){ vec2 o=(k.xy-.5)*1.1; float r=.10+.16*k.x; vec2 c=(i+.5)/.40+o; float e=length((p-vec3(c.x,hgt(c)+r*.35,c.y))*vec3(1.,1.25,1.))-r; put(d,e*.8,2.); } return d; }
#elif LV==1
float rbc(vec3 p){ float r=length(p.xz); float t=mix(.45,1.15,smoothstep(.4,2.7,r)); vec2 q=vec2(r-min(r,2.75),p.y); float d=length(vec2(max(r-2.75,0.),p.y))-t; return d*.8; }
float map(vec3 p){ float R=length(p.xy-vec2(0.,0.)); M=1.; float d=(27.+3.*n3(vec3(atan(p.y,p.x)*2.2,p.z*.06,1.)*1.3,3)+1.2*sin(atan(p.y,p.x)*3.+p.z*.03)-R)*.8; vec3 q=p; float w=length(p)-6.4; if(w<3.) w=length(p)-5.9-.75*n3(p*.85+uTime*.05,3)-.42*abs(gz(p*1.7+3.)); put(d,w*.7,3.); if(R<25.){ q.z+=uTime*5.; const float C=11.5; vec3 i=floor(q/C); vec3 k=h3(i+7.); vec3 c=(i+.5)*C; vec3 o=(k-.5)*4.6; vec3 l=q-c-o; vec3 cw=vec3(c.xy+o.xy,c.z+o.z-uTime*5.); float gone=step(length(cw.xy),20.)*step(8.8+3.*k.x,length(cw)); float b=length(l)-4.0; float e; if(gone<.5) e=max(C*.5-max(abs(l.x+o.x),max(abs(l.y+o.y),abs(l.z+o.z))),0.)+1.2; else if(b>1.2) e=min(b,max(C*.5-max(abs(l.x+o.x),max(abs(l.y+o.y),abs(l.z+o.z))),0.)+1.); else { float u=clamp(dot(cw,uCam)/dot(uCam,uCam),0.,1.1); float z=max(smoothstep(5.,12.5,length(cw-uCam*u)),.02); l=turn(l,k*6.28+uTime*(k.zxy-.5)*.7); e=rbc(l/z)*z; } put(d,e,2.); } return d; }
#elif LV==2
float map(vec3 p){ M=1.; float nu=length(p)-3.; float d=nu; if(nu<.4){ vec3 u=normalize(p); vec3 g=u*9.; vec3 i=floor(g), f=fract(g)-.5; vec3 k=h3(i); float po=length(f-(k-.5)*.4)-.20; d=nu+.030*smoothstep(.10,-.02,abs(po)-.02)*-1.+.07*smoothstep(.03,-.06,po)+.03*n3(p*2.,2); d*=.8; }
  { float s=1e9; float r=length(p); float w=.34*gz(p*.55)+.12*gz(p*1.3); float band=smoothstep(3.1,3.35,r)*smoothstep(5.2,4.5,r+gz(p*.35)*2.); if(band>.0){ float x=(r-3.38+w)/.34; float k=(abs(fract(x)-.5)-.5)*-.34; s=abs(k-.0)-.035; float open=gz(p*.42+4.); s=max(s,(.02-open)*2.); s=max(s,abs(r-4.05)-.62); s=max(s,(dot(p,vec3(.547,.247,.80))/r-.30+.25*gz(p*.6))*3.); put(d,s*.55,2.); } else put(d,.22,9.); }
  { const float C=3.1; vec3 q=p+vec3(.4,.9,.2); vec3 i=floor(q/C); vec3 k=h3(i+3.); vec3 l=q-(i+.5)*C-(k-.5)*.9; float R=length((i+.5)*C); float e; float edge=max(C*.5-max(abs(q.x-(i.x+.5)*C),max(abs(q.y-(i.y+.5)*C),abs(q.z-(i.z+.5)*C))),0.)+.25; if(R<4.4||R>11.) e=edge; else { l=turn(l,k*6.28); l.y+=.22*sin(l.x*1.6+k.x*6.); e=sdCap(l,vec3(-.72,0.,0.),vec3(.72,0.,0.),.30); if(e<.2){ e+=.009*sin(l.x*26.+3.*sin(l.z*6.))*smoothstep(-.2,.1,l.y+.3); Q=l; } e=min(e*.8,max(e,edge)); } put(d,e,3.); }
  { const float C=1.7; vec3 q=p*1.+vec3(.2,.5,.1); vec3 i=floor(q/C); vec3 k=h3(i+13.); vec3 l=q-(i+.5)*C-(k-.5)*.8; float r=.07+.16*k.x*k.x; float R=length((i+.5)*C); float e=length(l)-r; if(k.y<.35||R<4.2) e=.55; put(d,min(e,.55),4.); }
  { vec3 q=p; q.xz*=rot(.5); vec2 g=vec2(atan(q.y,q.z)*3.,acos(clamp(q.x/max(length(q),.01),-1.,1.))*3.); vec2 f=(fract(g+.25*gz(p*.3))-.5)/3.*length(p); float e=length(f)-.028; put(d,length(p)>3.6?e*.5:.5,5.); }
  return d; }
#elif LV==3
float map(vec3 p){ M=1.; vec3 w=p+1.5*vec3(gz(p*.33),gz(p*.33+7.),gz(p*.33+13.))+.45*vec3(gz(p*.95),gz(p*.95+4.),gz(p*.95+9.)); float d=1e9; for(int a=0;a<3;a++){ vec3 q=a==0?w:a==1?w.yzx+vec3(.9,.4,.2):w.zxy+vec3(.3,1.2,.7); const float C=2.7; vec2 i=floor(q.xy/C); vec3 k=h3(vec3(i,float(a)*5.)); vec2 l=q.xy-(i+.5)*C-(k.xy-.5)*1.1; float tw=q.z*2.1+k.z*6.; l+=.13*vec2(cos(tw),sin(tw)); float e=length(l)-.125; float be=.022*sin(q.z*21.+atan(l.y,l.x)*2.); put(d,(e+be)*.42,1.+float(a)); } float n=length(p-vec3(-4.4,-2.2,-4.))-2.3-.35*n3(p*1.2,3); put(d,n*.7,4.); return d; }
#elif LV==4
float bead(vec3 p){ float d=1e9; for(int i=0;i<4;i++){ float a=float(i)*1.5708+.4; for(int s=0;s<2;s++){ vec3 c=vec3(cos(a+float(s)*.5)*1.75,(float(s)-.5)*2.4,sin(a+float(s)*.5)*1.75); d=smin(d,length(p-c)-1.62,.7); } } return d-.22*gz(p*1.7); }
float coil(vec3 p){ float a=atan(p.z,p.x), r=length(p.xz); float d=1e9; for(int k=-1;k<=1;k++){ float t=(a+6.28318*float(k)); if(abs(t)>5.4) continue; float y=t*.44; vec2 c=vec2(r-4.25,p.y-y); float tw=t*12.5; vec2 o=vec2(cos(tw),sin(tw))*.62; d=min(d,min(length(c-o),length(c+o))-.52); d=min(d,max(length(c)-.55,-1.)); } return d; }
float map(vec3 p){ M=1.; float d=1e9; const float C=12.5; float j=floor(p.x/C+.5); for(int s=-1;s<=1;s++){ float i=j+float(s); vec3 k=h3(vec3(i,2.,5.)); vec3 c=vec3(i*C,sin(i*2.1)*4.6,cos(i*2.1)*4.6); vec3 l=p-c; float b=length(l)-6.6; if(b>1.5){ put(d,b,1.); } else { l=turn(l,vec3(1.2+k.x*.6,k.y*3.,k.z*.6)); put(d,bead(l)*.85,1.); put(d,coil(l)*.55,2.); vec3 q=l; float tl=1e9; for(int t=0;t<3;t++){ float a=float(t)*2.1+k.x*6.; vec3 e=vec3(cos(a),.3*sin(a*3.),sin(a)); tl=min(tl,sdCap(q+.5*vec3(gz(q*.6),gz(q*.6+4.),gz(q*.6+8.)),e*3.,e*8.,.20)); } put(d,tl*.6,3.); } vec3 n=vec3((i+1.)*C,sin((i+1.)*2.1)*4.6,cos((i+1.)*2.1)*4.6); vec3 a0=c+vec3(4.2,0.,0.), b0=n-vec3(4.2,0.,0.); vec3 ax=normalize(b0-a0); vec3 v=p-a0; float t=clamp(dot(v,ax),0.,distance(a0,b0)); vec3 r=v-ax*t; vec3 u=normalize(cross(ax,vec3(0.,1.,0.))), w=cross(ax,u); float tw=t*1.85; float al=abs(dot(r,ax)); vec2 c2=vec2(dot(r,u),dot(r,w)), o=vec2(cos(tw),sin(tw))*.62; put(d,max(min(min(length(c2-o),length(c2+o))-.50,length(c2)-.45)*.6,al-.3),2.); } return d; }
#elif LV==5
const float RI=.34, TW=.5984;
void at(inout float d,vec3 p,vec3 c,float r,float m){ put(d,length(p-c)-r,m); }
vec3 cyl(float r,float a,float y){ return vec3(cos(a)*r,y,sin(a)*r); }
float map(vec3 p){ M=1.; float d=length(p.xz)-1.32; if(d>.25) return d; d=.4; p.y+=uTime*.12; float i=floor(p.y/RI+.5); for(int s=-1;s<=1;s++){ float n=i+float(s); vec3 q=p; q.y-=n*RI; q.xz*=rot(n*TW); float ty=h1(n+31.); 
  for(int e=0;e<2;e++){ vec3 w=q; float g=1.; if(e==1){ w.xz*=rot(2.35); w.y=-w.y; } 
    at(d,w,cyl(.93,.0,.0),.175,4.); at(d,w,cyl(1.06,.09,.09),.135,3.); at(d,w,cyl(1.04,-.13,-.02),.135,3.); at(d,w,cyl(.84,-.14,.12),.13,3.); at(d,w,cyl(.80,.17,-.10),.13,3.); at(d,w,cyl(.74,.34,-.05),.145,1.); at(d,w,cyl(.62,.42,-.09),.145,1.); at(d,w,cyl(.60,.62,.02),.130,3.); at(d,w,cyl(.52,.36,.03),.145,1.); }
  vec2 a=cyl(1.,.42,0.).xz, b=cyl(1.,-2.35+.0-.42+.0,0.).xz; vec2 x=normalize(vec2(.62,.42)); vec2 A=cyl(.42,.42,0.).xz, B=cyl(.42,-2.77,0.).xz; vec2 m=(A+B)*.5, u=normalize(A-B), v=vec2(-u.y,u.x); vec2 l=vec2(dot(q.xz-m,u),dot(q.xz-m,v)); vec3 z=vec3(l.x,q.y,l.y); float sg=ty<.5?1.:-1.; if(ty*4.-floor(ty*4.)<.5) z.x=-z.x; 
  for(int k=0;k<6;k++){ float t=float(k)*1.0472; vec2 h=vec2(cos(t),sin(t))*.14; at(d,z,vec3(.30+h.x,0.,h.y),.118,(k==1||k==3||k==5)?2.:1.); if(k<6) at(d,z,vec3(-.24+h.x,0.,h.y),.118,(k==0||k==2)?2.:1.); } at(d,z,vec3(-.46,0.,.12),.118,1.); at(d,z,vec3(-.47,0.,-.11),.118,2.); at(d,z,vec3(.03,0.,.24),.115,ty<.5?3.:2.); at(d,z,vec3(.04,0.,-.24),.115,ty<.5?2.:3.); } return d; }
#elif LV==7
float map(vec3 p){ M=1.; float d=1e9; for(int i=0;i<12;i++){ float k=float(i); float y=1.-2.*(k+.5)/12., a=k*2.39996; float r=i<4?1.02:1.95; vec3 c; if(i<4) c=vec3(i==0||i==3?1.:-1.,i<2?1.:-1.,i==0||i==2?1.:-1.)*.52; else { float kk=k-4.; float yy=1.-2.*(kk+.5)/8.; c=vec3(sqrt(1.-yy*yy)*cos(kk*2.4),yy,sqrt(1.-yy*yy)*sin(kk*2.4))*1.42; } c+=.16*vec3(sin(uTime*3.1+k*2.),sin(uTime*2.7+k*3.1),sin(uTime*3.5+k*1.3)); float s=length(p-c)-.86-.05*gz(p*2.2+uTime+k); if(s<d){ Q=p-c; } float m=mod(k,2.)<.5?1.:2.; put(d,s,m); } return d; }
#endif
#if LV!=6&&LV!=8
vec3 nrm(vec3 p,float e){ vec2 k=vec2(1.,-1.); float m=M; vec3 n=normalize(k.xyy*map(p+k.xyy*e)+k.yyx*map(p+k.yyx*e)+k.yxy*map(p+k.yxy*e)+k.xxx*map(p+k.xxx*e)); M=m; return n; }
float ao(vec3 p,vec3 n,float s){ float o=0.,m=M; for(int i=1;i<=4;i++){ float h=s*float(i); o+=(h-map(p+n*h))/pow(1.7,float(i)); } M=m; return clamp(1.-o*.55/s,0.,1.); }
#endif
void main(){ vec3 d=ray(), o=uCam, c; float dep=0.; vec3 fog; float fk; vec3 L=normalize(vec3(.55,.75,.35));
#if LV==0
  fog=vec3(.30,.085,.055); fk=.012; float mx=60., ep=.0012;
#elif LV==1
  fog=vec3(.44,.13,.115); fk=.021; float mx=130., ep=.012;
#elif LV==2
  fog=vec3(.030,.105,.140); fk=.095; float mx=24., ep=.003;
#elif LV==3
  fog=vec3(.060,.042,.17); fk=.075; float mx=30., ep=.004;
#elif LV==4
  fog=vec3(.022,.068,.13); fk=.017; float mx=95., ep=.012;
#elif LV==5
  fog=vec3(.012,.036,.085); fk=.10; float mx=20., ep=.0012;
#elif LV==7
  fog=vec3(.055,.018,.012); fk=.03; float mx=30., ep=.004;
#else
  fog=vec3(.004,.006,.02); fk=0.; float mx=20., ep=.01;
#endif
  vec3 bg=fog*(.75+.5*n3(d*2.3+vec3(0.,0.,uTime*.02),3)+.35*d.y);
#if LV!=6&&LV!=8
  float t=.02, D=0.; bool hit=false; float glow=0.;
#if LV==0
  t=max((.35-o.y)/min(d.y,-1e-3),0.); if(d.y>=0.) t=mx;
#endif
#if LV==7
  { vec2 b=sph(o,d,3.4); t=b.x<1e8?max(b.x,0.):mx; }
#endif
  int S=max(uSteps*3/2,70); for(int i=0;i<S;i++){ if(t>mx) break; D=map(o+d*t); glow+=exp(-max(D,0.)*2.2); if(D<ep*(1.+t*.25)){ hit=true; break; } t+=D; }
  if(hit){ vec3 p=o+d*t; float m=M; vec3 n=nrm(p,ep*2.+t*.0006); float nl=max(dot(n,L),0.), wr=max(dot(n,L)*.5+.5,0.), rim=pow(max(1.-max(dot(n,-d),0.),0.),3.); vec3 hv=normalize(L-d); float sp=pow(max(dot(n,hv),0.),60.); vec3 a;
#if LV==0
    float A=ao(p,n,.06); float s=.5+.5*sin(ridge(p.xz)); a=mix(vec3(.62,.24,.16),vec3(.86,.55,.42),smoothstep(.1,.8,s)); a*=.92+.25*n3(vec3(p.xz*2.,1.),3); a=mix(a,vec3(.80,.36,.27),.35*smoothstep(-.1,.4,n3(vec3(p.xz*.35,2.),2))); float sh=1.; { float q=.06; for(int i=0;i<14;i++){ float e=map(p+L*q); sh=min(sh,9.*e/q); q+=clamp(e,.03,.4); } sh=clamp(sh,0.,1.); } vec3 red=vec3(1.,.30,.17); c=a*(vec3(1.25,1.13,1.)*nl*mix(vec3(.55,.12,.08),vec3(1.),sh)+red*.30*(wr-nl*.6)+vec3(.24,.27,.33)*(.5+.5*n.y))*mix(vec3(.55,.30,.25),vec3(1.),A); float g=N3(p*3.).r; c+=pow(max(dot(normalize(n+g*.4),hv),0.),26.)*.30*sh*vec3(1.,.95,.9); if(m>1.5){ vec3 r=reflect(d,n); float F=.03+.97*pow(max(1.-max(dot(n,-d),0.),0.),5.); c=a*.55*(nl*.6+.5)+vec3(.8,.88,1.)*F*.7*smoothstep(-.1,.8,r.y)+vec3(1.)*pow(max(dot(r,L),0.),240.)*4.+vec3(1.,.8,.7)*pow(max(dot(-r,vec3(L.x,-L.y,L.z)),0.),5.)*.22; }
#elif LV==1
    float A=ao(p,n,.5); if(m<1.5){ a=mix(vec3(.62,.16,.13),vec3(.86,.38,.30),.5+n3(p*.16,3)); float cell=abs(gz(vec3(atan(p.y,p.x)*5.,p.z*.11,3.))); a*=.8+.3*smoothstep(0.,.08,cell); } else if(m<2.5) a=vec3(.70,.045,.035); else a=mix(vec3(.80,.76,.86),vec3(.66,.58,.80),.5+n3(p*.6,3)); vec3 L2=normalize(vec3(.3,.6,.7)); float w2=dot(n,L2)*.5+.5; c=a*(vec3(1.15,.98,.9)*w2*w2*1.25+vec3(.5,.12,.10)*(1.-w2)*.8)*mix(.35,1.,A)+a*rim*1.1+vec3(1.,.85,.8)*pow(max(dot(n,normalize(L2-d)),0.),34.)*(m<1.5?.12:.42); if(m>2.5) c+=vec3(.42,.35,.62)*rim*.5;
#elif LV==2
    float A=ao(p,n,.10); a=m<1.5?mix(vec3(.17,.20,.62),vec3(.34,.28,.80),.5+n3(p*1.4,3)):m<2.5?vec3(.10,.52,.50):m<3.5?mix(vec3(.95,.36,.08),vec3(.80,.18,.06),.5+.5*sin(p.x*3.)*.4):m<4.5?mix(vec3(.90,.75,.25),vec3(.35,.80,.45),step(.5,h1(floor(p.x*.6)+floor(p.y*.6)*7.))):vec3(.55,.75,.85); c=a*(vec3(1.1,1.,.92)*wr*wr*1.4+fog*2.2)*mix(.3,1.,A)+a*rim*1.3+vec3(1.)*sp*.35; if(m>1.5&&m<2.5){ float rb=smoothstep(.12,.05,length(fract(p*7.)-.5)-.12); c+=vec3(.3,.5,.4)*rb*.25; }
#elif LV==3
    float A=ao(p,n,.16); a=m<1.5?vec3(.62,.30,.88):m<2.5?vec3(.22,.46,.95):m<3.5?vec3(.92,.34,.58):vec3(.32,.22,.55); c=a*(vec3(1.05,1.,1.)*wr*wr*1.35+fog*2.)*mix(.25,1.,A)+a*rim*1.4+vec3(1.)*sp*.3;
#elif LV==4
    float A=ao(p,n,.5); a=m<1.5?mix(vec3(.88,.62,.34),vec3(.70,.36,.26),.5+n3(p*.35,2)*1.4):m<2.5?vec3(.16,.50,.92):vec3(.92,.80,.55); c=a*(vec3(1.1,1.02,.94)*wr*wr*1.35+fog*2.2)*mix(.28,1.,A)+a*rim*1.0+vec3(1.)*sp*.35;
#elif LV==5
    float A=ao(p,n,.06); a=m<1.5?vec3(.52,.55,.60):m<2.5?vec3(.12,.27,.95):m<3.5?vec3(.92,.10,.08):vec3(1.,.50,.06); c=a*(vec3(1.12,1.05,.96)*wr*wr*1.35+vec3(.10,.17,.30))*mix(.28,1.,A)+a*rim*.7+vec3(1.)*pow(max(dot(n,hv),0.),90.)*.8+vec3(.2,.4,.8)*rim*.35;
#elif LV==7
    a=m<1.5?vec3(1.,.20,.08):vec3(.16,.42,1.); float g=.5+n3(Q*2.4+vec3(0.,uTime*.5,m*4.),3)*1.6; float A=ao(p,n,.16); c=a*(wr*.75+.25)*(.45+g*.9)*mix(.35,1.,A)+a*pow(rim,.8)*1.7+mix(a,vec3(1.),.6)*sp*.6;
#endif
    dep=t; c=mix(bg,c,exp(-t*fk)); } else c=bg;
#if LV==7
  c+=vec3(1.,.42,.16)*glow*.0045+vec3(.5,.16,.06)*pow(max(1.-length(cross(o,d))/6.,0.),3.)*.25;
#elif LV>=2
  { float t2=length(o); for(int k=0;k<3;k++){ float z=t2*(.35+.4*float(k)); if(hit&&z>t) break; vec3 p=o+d*z; float C=t2*.09; vec3 q=p/C+uTime*.05*float(k+1); vec3 i=floor(q), f=fract(q)-.5; vec3 h=h3(i+float(k)*9.); float r=length(f-(h-.5)*.6); c+=(fog*2.+.08)*smoothstep(.07,.0,r)*step(.72,h.x)*.8; } }
#endif
#elif LV==6
  // Where the electrons are: an inner shell, and four outer ones in 2s and 2p
  { vec3 b=bg; float z0=length(o); float ds=.115, t=max(length(o)-3.2,0.)+ds*ign(), Tr=1.; vec3 S=vec3(0.); for(int i=0;i<58;i++){ vec3 p=o+d*t; float r=length(p); if(r>3.4&&dot(p,d)>0.) break; float in1=exp(-r*11.)*4.*min(z0*z0*.12,1.); float s2=pow(r*1.9*exp(-r*1.65),2.); vec3 u=p; u.xy*=rot(uTime*.05); float pz=pow(u.y*2.3*exp(-r*1.62),2.), px=pow(u.x*2.3*exp(-r*1.62),2.); float gr=.55+.9*smoothstep(-.25,.45,n3(p*3.2+vec3(0.,uTime*.25,0.),3))+.5*step(.90,h1(dot(floor(p*26.),vec3(1.,57.,113.))+floor(uTime*9.)))*1.4; vec3 e=vec3(.18,.42,1.)*s2*1.0+vec3(.10,.85,.85)*pz*1.3+vec3(.75,.28,1.)*px*1.3; S+=Tr*(e*gr+vec3(.75,.85,1.)*in1)*ds*1.15; Tr*=exp(-(s2+pz+px)*ds*.35); t+=ds; } c=b*Tr+S; float a=length(cross(o,d)); float z=length(o); c+=vec3(1.,.72,.38)*(exp(-a*a/(z*z*.00002+.00006))*5.+.0022/(a*a/(z*z)*40.+.004)*.35); }
#elif LV==8
  { vec3 b=bg; vec3 A[3]; for(int k=0;k<3;k++){ float a=float(k)*2.0944+uTime*.7; float r=.62+.13*sin(uTime*2.3+float(k)*2.); A[k]=vec3(cos(a)*r,.30*sin(uTime*1.7+float(k)*2.4),sin(a)*r); } vec3 col[3]; col[0]=vec3(1.,.12,.08); col[1]=vec3(.12,1.,.25); col[2]=vec3(.16,.32,1.); vec3 J=(A[0]+A[1]+A[2])/3.; float ds=.055, t=max(length(o)-1.6,0.)+ds*ign(), Tr=1.; vec3 S=vec3(0.); for(int i=0;i<64;i++){ vec3 p=o+d*t; float r=length(p); if(r>1.7&&dot(p,d)>0.) break; vec3 q=p+.17*vec3(gz(p*3.+uTime*1.1),gz(p*3.+4.-uTime),gz(p*3.+8.+uTime*.8)); float sea=max(n3(q*3.4+vec3(0.,uTime*.9,0.),4),0.)*exp(-r*r*1.05); S+=Tr*mix(vec3(.55,.20,1.),vec3(1.,.45,.25),smoothstep(-.3,.3,gz(q*2.+2.)))*(sea*sea*52.+sea*1.3)*ds; for(int k=0;k<3;k++){ float f=sdCap(q,A[k],J,0.); S+=Tr*mix(vec3(1.,.82,.55),col[k],.45)*exp(-f*f*170.)*2.3*ds; } vec3 g=p*5.; vec3 id=floor(g); vec3 h=h3(id+floor(uTime*1.3+h3(id).x*7.)); float ph=fract(uTime*1.3+h3(id).x*7.); float dd=.16*sin(ph*3.14); vec3 f=fract(g)-.5; vec3 ax=normalize(h-.5); float w=exp(-dot(f-ax*dd,f-ax*dd)*160.), v=exp(-dot(f+ax*dd,f+ax*dd)*160.); if(h.y>.72) S+=Tr*(vec3(.4,.9,1.)*w+vec3(1.,.5,.8)*v)*sin(ph*3.14)*3.*ds*exp(-r*r*.9)*2.; S+=Tr*vec3(.30,.16,.75)*exp(-pow((r-1.18+.12*gz(p*2.+uTime*.4))*6.,2.))*.35*ds; t+=ds; } c=b+S; for(int k=0;k<3;k++){ float a=length(cross(o-A[k],d)); c+=col[k]*(exp(-a*a*900.)*4.+.0035/(a*a+.006))+vec3(1.)*exp(-a*a*2600.)*5.; } }
#endif
  c=mix(c,uHaze.rgb*(1.+.35*n3(d*2.5+uTime*.1,3)),uHaze.w*uHaze.w*(3.-2.*uHaze.w)); gl_FragColor=vec4(max(c,0.),dep); }`;
