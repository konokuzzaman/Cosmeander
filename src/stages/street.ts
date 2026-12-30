import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { choose, h, pushes, slider, type Play, type PlayUi } from '../lib/playui';
import { noiseVolume } from '../lib/noisevolume';
import type { StreetData } from '../lib/street.worker';
import type { Src } from '../lib/surround';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  RAD = Math.PI / 180,
  Z = 14,
  S = 2 ** Z;
export interface City {
  id: string;
  name: string;
  land: string;
  lat: number;
  lon: number;
  yaw: number;
  /** 0 red brick and stone, 1 Paris stone, 2 South Asia, 3 East Asia, 4 desert */ style: number;
  left?: boolean;
  line: string;
  hour?: number;
}
export const CITIES3: City[] = [
  {
    id: 'newyork',
    name: 'New York',
    land: 'United States',
    lat: 40.758,
    lon: -73.9855,
    yaw: 0.5,
    style: 0,
    line: 'Times Square, in the middle of Manhattan. The island stands on hard rock, and that is why it can carry so many towers.',
  },
  {
    id: 'dhaka',
    name: 'Dhaka',
    land: 'Bangladesh',
    lat: 23.733,
    lon: 90.4172,
    yaw: 0,
    style: 2,
    left: true,
    line: 'Motijheel, the old business heart of the city. More people live on each square kilometre here than almost anywhere else.',
  },
  {
    id: 'paris',
    name: 'Paris',
    land: 'France',
    lat: 48.8698,
    lon: 2.3078,
    yaw: 1.1,
    style: 1,
    line: 'The Champs-Élysées. In the 1850s and 1860s, Baron Haussmann cut these wide, straight streets through the old city.',
  },
  {
    id: 'london',
    name: 'London',
    land: 'United Kingdom',
    lat: 51.508,
    lon: -0.1275,
    yaw: -2.4,
    style: 0,
    left: true,
    line: 'Trafalgar Square. Distances to London are still measured from a spot just south of here.',
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    land: 'Japan',
    lat: 35.6905,
    lon: 139.6995,
    yaw: 0.6,
    style: 3,
    left: true,
    line: 'Shinjuku. More than three million people pass through its railway station every day, more than anywhere else.',
  },
  {
    id: 'dubai',
    name: 'Dubai',
    land: 'United Arab Emirates',
    lat: 25.1935,
    lon: 55.277,
    yaw: 1.2,
    style: 4,
    line: 'Downtown. The Burj Khalifa is 828 metres high, the tallest building ever made.',
  },
  {
    id: 'hongkong',
    name: 'Hong Kong',
    land: 'China',
    lat: 22.2819,
    lon: 114.158,
    yaw: 0.2,
    style: 3,
    left: true,
    line: 'Central. No other city has so many towers of more than 150 metres.',
  },
  {
    id: 'singapore',
    name: 'Singapore',
    land: 'Singapore',
    lat: 1.284,
    lon: 103.8515,
    yaw: 2.2,
    style: 3,
    left: true,
    line: 'The business district at Marina Bay. A good part of this land was sea a hundred years ago.',
  },
  {
    id: 'chicago',
    name: 'Chicago',
    land: 'United States',
    lat: 41.8826,
    lon: -87.6278,
    yaw: 0,
    style: 0,
    line: 'The Loop. The first skyscraper was built here in 1885, ten floors high.',
  },
  {
    id: 'kolkata',
    name: 'Kolkata',
    land: 'India',
    lat: 22.5645,
    lon: 88.351,
    yaw: 0,
    style: 2,
    left: true,
    line: 'Around Esplanade. Trams have been running here since 1873, the oldest network in Asia.',
  },
  {
    id: 'chattogram',
    name: 'Chattogram',
    land: 'Bangladesh',
    lat: 22.327,
    lon: 91.812,
    yaw: 0,
    style: 2,
    left: true,
    line: 'Agrabad, near the largest port of Bangladesh.',
  },
  {
    id: 'coxsbazar',
    name: 'Cox’s Bazar',
    land: 'Bangladesh',
    lat: 21.4255,
    lon: 91.976,
    yaw: 1.5,
    style: 2,
    left: true,
    line: 'The hotel streets behind the longest natural sea beach in the world.',
  },
  {
    id: 'istanbul',
    name: 'Istanbul',
    land: 'Türkiye',
    lat: 41.0098,
    lon: 28.9735,
    yaw: 0,
    style: 1,
    line: 'The old city. Istanbul lies on two continents, with the Bosporus in between.',
  },
  {
    id: 'rome',
    name: 'Rome',
    land: 'Italy',
    lat: 41.8957,
    lon: 12.4823,
    yaw: 0,
    style: 1,
    line: 'Piazza Venezia. Beneath many of these streets lie the streets of ancient Rome, up to ten metres down.',
  },
  {
    id: 'sydney',
    name: 'Sydney',
    land: 'Australia',
    lat: -33.8635,
    lon: 151.2095,
    yaw: 0,
    style: 0,
    left: true,
    line: 'The centre, a short walk from the harbour and the opera house.',
  },
];
/** Light of the sky in one direction, the same for windows, water, haze and the dome itself. */
const SKY = /* glsl */ `uniform vec3 uSun; uniform float uNight;
vec3 skyc(vec3 d){ float y=max(d.y,0.), e=uSun.y, day=smoothstep(-.12,.16,e), low=1.-smoothstep(.02,.34,e), mu=max(dot(d,uSun),0.); vec3 zn=mix(vec3(.010,.014,.030),vec3(.115,.27,.60),day), hz=mix(vec3(.050,.045,.060),vec3(.62,.75,.90),day); vec3 wm=mix(vec3(.30,.20,.34),vec3(1.05,.46,.16),pow(dot(normalize(d.xz+1e-4),normalize(uSun.xz+1e-4))*.5+.5,2.))*smoothstep(-.18,-.02,e); hz=mix(hz,wm,low*smoothstep(-.2,0.,e)*.85); zn=mix(zn,vec3(.13,.17,.36)*smoothstep(-.2,.05,e),low*.6*smoothstep(-.2,0.,e)); vec3 c=mix(hz,zn,1.-exp(-y*3.4)); c+=mix(vec3(1.,.92,.78),vec3(1.,.50,.20),low)*(pow(mu,6.)*.16+pow(mu,70.)*.42)*smoothstep(-.12,.05,e); return c; }`;
const PLACE = `#include <common>\nvarying vec3 vW9; varying vec2 vF; varying vec4 vQ; varying vec4 vC9;`;
const HAZE = `#include <opaque_fragment>\n { vec3 v9=vW9-cameraPosition; float L9=length(v9); v9/=L9; gl_FragColor.rgb=mix(skyc(normalize(vec3(v9.x,max(v9.y,.02)*.6,v9.z)))*.95,gl_FragColor.rgb,exp(-pow(L9*.00030,1.25))); }`;
const NZ = `uniform highp sampler3D tN; float gz(vec3 p){ return textureLod(tN,p/12.,0.).r; } float hs(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }`;
interface Tile {
  key: string;
  x: number;
  y: number;
  far: boolean;
  state: 0 | 1 | 2;
  g: THREE.Group;
  d: StreetData | null;
  seen: number;
}
/** Walk or fly through a real city: every house stands where it stands, as wide and as high as the open street map says. */
export class Street implements Play {
  readonly steady = true;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(68, 1, 0.12, 9000);
  exposure = 1;
  bloom = 0.3;
  tone = 0.6;
  overlay = null;
  near = null;
  fx: Play['fx'] = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  city: City = CITIES3[0];
  pos = V(0, 1.7, 0);
  yaw = 0;
  pitch = 0;
  private yawT = 0;
  private pitchT = 0;
  fly = false;
  hour = 10.5;
  clock = 0;
  private ui: PlayUi | null = null;
  private open = true;
  private worker: Worker | null = null;
  private url = '';
  private tiles = new Map<string, Tile>();
  private n = 0;
  private ox = 0;
  private oy = 0;
  private metre = 1;
  private look = 0;
  private landed = false;
  private stride = 0;
  private vel = V();
  onStep: () => void = () => {};
  failed = '';
  private made = false;
  private hs!: THREE.MeshStandardMaterial;
  private fl: THREE.MeshStandardMaterial[] = [];
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x665f58, 1);
  private u = {
    uSun: { value: V(0.5, 0.6, 0.4).normalize() },
    uNight: { value: 0 },
    tN: { value: null as THREE.Texture | null },
    uT: { value: 0 },
  };
  private dome!: THREE.Mesh;
  private trees!: { a: THREE.InstancedMesh; b: THREE.InstancedMesh };
  private lamps!: THREE.InstancedMesh;
  private bulbs!: THREE.InstancedMesh;
  private cars!: THREE.InstancedMesh;
  private drive: {
    l: Float32Array;
    i: number;
    d: number;
    v: number;
    dir: number;
    off: number;
    x: number;
    z: number;
    a: number;
  }[] = [];
  private treeAt = V(1e9);
  private set: ((v: number) => void) | null = null;
  private road = '';
  private houses = 0;
  private tags: HTMLElement[] = [];
  private tagBox = h('div', '', { className: 'starTags' });
  private say = 0;
  private jobs = 0;
  private base!: THREE.Mesh;
  constructor(private r: THREE.WebGLRenderer) {}
  private patch(m: THREE.MeshStandardMaterial, color: string, extra: string, o: { inst?: boolean } = {}) {
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `${PLACE}\n${o.inst ? '' : 'attribute vec2 aF; attribute vec2 aK;'}\n${o.inst === false ? 'attribute vec4 aC;' : ''}`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>\n${o.inst ? 'vW9=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz; vF=vec2(0.); vQ=vec4(0.); vC9=vec4(0.);' : 'vW9=(modelMatrix*vec4(transformed,1.)).xyz; vF=aF; vQ=vec4(aK,0.,0.);'}${o.inst === false ? 'vC9=aC;' : o.inst ? '' : 'vC9=vec4(0.);'}`,
        );
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <common>',
          `${PLACE}\n${SKY}\n${NZ}\nuniform float uT; float gl9=0.; vec3 em9=vec3(0.);\n${extra}`,
        )
        .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.12,gl9);',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance+=em9;',
        )
        .replace('#include <opaque_fragment>', HAZE);
    };
    return m;
  }
  async warm() {
    if (this.made) return;
    this.made = true;
    this.u.tN.value = noiseVolume(this.r);
    const s = this.scene;
    // House fronts: windows, shops, frames and sills are worked out from the size of the wall
    this.hs = this.patch(
      new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }),
      `facade(diffuseColor.rgb);`,
      `
      float bar(float x,float w,float f){ return 1.-smoothstep(w-f,w+f,abs(x)); }
      void facade(inout vec3 col){ vec3 base=pow(vC9.rgb,vec3(2.2)); float sd=vC9.a, top=vQ.x, k=vQ.y, u=vF.x, v=vF.y; vec3 V=normalize(cameraPosition-vW9); float D=distance(cameraPosition,vW9);
        if(k<.5||k>7.5){ float n=gz(vec3(vW9.xz*.7,sd*9.)), n2=gz(vec3(vW9.xz*4.,3.)); col=base*(k<.5?.72:.9)*(1.+n*.5+n2*.35); if(k<.5){ vec2 g=abs(fract(vW9.xz/vec2(6.2,9.4)+sd)-.5); col*=1.-.18*smoothstep(.49,.498,max(g.x,g.y)); } return; }
        float small=1.-step(7.,top), g0=small>.5?0.:4.2, fh=small>.5?3.2:(top-4.2)/max(1.,floor((top-4.2)/3.3+.5)); vec2 fw=max(fwidth(vec2(u,v)),1e-4); float far=smoothstep(.25,1.1,max(fw.x,fw.y));
        float grime=gz(vec3(u*.18,v*.10,sd*20.))*.34+gz(vec3(u*1.3,v*.35,sd*9.))*.20*(1.-far); col=base*(1.+grime)*(1.-.25*smoothstep(3.,0.,v)); float brick=step(.50,sd)*step(base.b*1.45,base.r); if(brick>.5&&far<1.){ vec2 b=vec2(u/.24,v/.075); b.x+=.5*mod(floor(b.y),2.); vec2 e=abs(fract(b)-.5); vec2 fb=fw/vec2(.24,.075); float m=max(smoothstep(.44-fb.x,.44+fb.x,e.x),smoothstep(.36-fb.y,.36+fb.y,e.y)); float vis=1.-smoothstep(.2,.7,max(fb.x,fb.y)); col*=1.+vis*((hs(floor(b))-.5)*.34+m*.22-.06); }
        vec3 wn=normalize(cross(dFdx(vW9),dFdy(vW9))); if(dot(wn,V)<0.) wn=-wn; vec3 R=reflect(-V,wn); vec3 sk=skyc(vec3(R.x,abs(R.y),R.z)); if(R.y<.25){ float tw=smoothstep(.25,.0,R.y+.10*gz(vec3(R.xz*9.,sd*30.))); sk=mix(sk,vec3(.10,.11,.12)*(.15+.85*smoothstep(-.1,.2,uSun.y)),tw*.7); } float F=.05+.95*pow(max(1.-max(dot(wn,V),0.),0.),5.);
        if(v>top-.05){ col*=.92; return; }
        if(g0>0.&&v<g0){ // the ground floor: shops, doors and signs
          float bw=mix(4.2,6.4,fract(sd*7.)); float c=floor(u/bw), x=(fract(u/bw)-.5)*bw; float h1=hs(vec2(c,sd*91.)); vec3 sg=.5+.5*cos(6.283*(h1*vec3(1.,1.3,1.7)+vec3(0.,.33,.67))); sg=mix(sg*sg*.8,vec3(dot(sg*sg,vec3(.4))),.38); sg=mix(sg,vec3(.05),step(.62,fract(h1*7.))); float sign=bar(v-3.35,.38,fw.y)*bar(x,bw*.46,fw.x); float gl=bar(v-1.55,1.25,fw.y)*bar(x,bw*.43,fw.x); float mu=bar(abs(x)-bw*.145,.035,fw.x)+bar(v-2.35,.03,fw.y); gl*=1.-clamp(mu,0.,1.)*.9; float shut=step(.82,fract(h1*13.)); vec3 room=mix(vec3(.10,.085,.065),vec3(.34,.27,.18),hs(vec2(floor(u*1.4),c)))*(.35+.65*smoothstep(0.,2.6,v)); float on=.28+uNight*(shut>.5?.0:1.3); vec3 sh=mix(vec3(.30,.31,.33)*(.8+.2*step(.5,fract(v*9.))),room*.25,1.-shut); col=mix(col*.86,sh,gl); em9+=gl*(1.-shut)*(room*on+sk*F*1.2+sk*.05); gl9=gl*(1.-shut); col=mix(col,sg*.7+.02,sign*.92); em9+=sign*sg*uNight*.9*step(.25,h1); return; }
        float w=v-g0, fi=floor(w/fh), y=(fract(w/fh)-.5)*fh; float bw=k>2.5?1.5:k>1.5?3.:mix(2.5,3.7,fract(sd*13.)); float ci=floor(u/bw), x=(fract(u/bw)-.5)*bw; float cor=smoothstep(top-1.05-fw.y,top-1.05+fw.y,v); if(cor>.5){ col*=1.12-.25*bar(v-(top-1.0),.05,fw.y); return; }
        float ww=k>2.5?.70:k>1.5?1.44:mix(.52,.78,fract(sd*29.)), wh=k>2.5?fh*.36:k>1.5?.82:mix(.80,1.05,fract(sd*37.)), yo=k>2.5?.25:.12; float win=bar(x,ww,fw.x)*bar(y-yo,wh,fw.y); float avg=(ww*2./bw)*(wh*2./fh); win=mix(win,avg,far); float fr=bar(x,ww+.09,fw.x)*bar(y-yo,wh+.09,fw.y)-win; float mul=k>2.5?0.:max(bar(x,.028,fw.x),bar(y-yo-wh*.35,.024,fw.y))*win; float sill=k<1.5?bar(x,ww+.16,fw.x)*bar(y-yo+wh+.11,.055,fw.y):0.;
        float id=hs(vec2(ci+sd*77.,fi+sd*31.)), lit=step(mix(.62,.52,step(1.5,k)),id)*mix(.35,1.,fract(id*17.)); vec3 warm=mix(vec3(1.,.66,.32),vec3(.80,.90,1.),step(.78,fract(id*31.))); float cur=smoothstep(.0,.15,abs(x)/ww-.55-.3*fract(id*5.))*step(.4,fract(id*9.)); vec3 inn=mix(vec3(.030,.034,.040),vec3(.30,.27,.23),cur*.6)*(k>2.5?.6:1.);
        vec3 wl=col; if(k<1.5){ wl=mix(wl,wl*1.22+.02,clamp(fr,0.,1.)*(1.-far)*.8); wl=mix(wl,wl*1.25+.03,sill*(1.-far)); wl*=1.-.35*bar(x,ww+.12,fw.x)*bar(y-yo+wh+.26,.10,fw.y)*(1.-far); wl*=1.-.10*bar(fract(w/fh+.5)-.5,.03,fw.y/fh); if(fract(sd*53.)>.55){ float bal=bar(y-yo+wh*.62,wh*.36,fw.y)*bar(x,ww+.30,fw.x)*step(.5,hs(vec2(ci,sd*3.)))*(1.-far); float rail=max(bar(fract(u/.13)-.5,.16,fw.x/.13),bar(y-yo+wh*.28,.03,fw.y)); wl=mix(wl,vec3(.05),bal*rail*.8*(1.-win)); } } else if(k>2.5) wl=mix(base*.42,vec3(.06,.07,.08),.35);
        col=mix(wl,inn,win); col=mix(col,wl*1.1+.03,clamp(mul,0.,1.)*(1.-far)); float gg=win*(1.-clamp(mul,0.,1.)); gl9=gg; vec2 wob=vec2(gz(vec3(ci*3.1,fi*1.7,sd*40.)),gz(vec3(fi*2.3,ci*.7,sd*20.)))*.10; vec3 R2=normalize(R+vec3(wob.x,wob.y*.6,wob.x)); vec3 s2=skyc(vec3(R2.x,abs(R2.y),R2.z)); if(R2.y<.3) s2=mix(s2,vec3(.13,.14,.15)*(.1+.9*smoothstep(-.1,.2,uSun.y)),smoothstep(.3,.0,R2.y)*.75); vec3 tint=k>2.5?mix(vec3(1.),base*2.1,.55):vec3(1.); em9+=gg*s2*tint*(k>2.5?max(F,.34):max(F,.13))*.95; em9+=gg*lit*uNight*warm*mix(.55,.95,fract(id*3.))*(k>1.5?.62:.8)*(.6+.4*smoothstep(-wh,wh,y)); }`,
      { inst: false },
    );
    this.hs.side = THREE.FrontSide;
    // The ground, layer by layer
    const G = [
      `diffuseColor.rgb=vec3(.17,.24,.07)*(1.+gz(vec3(vW9.xz*.12,1.))*.9+gz(vec3(vW9.xz*1.9,2.))*.55+gz(vec3(vW9.xz*9.,2.))*.5*exp(-distance(cameraPosition,vW9)*.05));`,
      `diffuseColor.rgb=vec3(.10,.145,.05)*(1.+gz(vec3(vW9.xz*.2,1.))*.8+gz(vec3(vW9.xz*2.6,2.))*.7);`,
      `{ vec3 v=normalize(vW9-cameraPosition); float t=distance(vW9,cameraPosition), f=exp(-t*.012); vec2 p=vW9.xz; vec2 w=vec2(gz(vec3(p*.35,uT*.5)),gz(vec3(p*.35+9.,uT*.5)))+.6*vec2(gz(vec3(p*1.2,uT*.9)),gz(vec3(p*1.2+9.,uT*.9)))*f; vec3 N=normalize(vec3(w.x*.24,1.,w.y*.24)); float F=.03+.97*pow(max(1.-max(dot(N,-v),0.),0.),5.); vec3 r=reflect(v,N); r.y=abs(r.y); em9=skyc(r)*min(F,.62)*vec3(.62,.74,.86)+vec3(1.,.8,.5)*pow(max(dot(r,uSun),0.),220.)*5.*smoothstep(-.02,.1,uSun.y); diffuseColor.rgb=vec3(.018,.040,.048); }`,
      `{ float t=distance(cameraPosition,vW9); vec2 q=vW9.xz/.6; vec2 e=abs(fract(q)-.5); float fw=max(fwidth(q.x),fwidth(q.y)); float j=smoothstep(.47-fw,.47+fw,max(e.x,e.y))*(1.-smoothstep(.15,.6,fw)); diffuseColor.rgb=vec3(.31,.30,.285)*(1.+gz(vec3(vW9.xz*.4,4.))*.35+(hs(floor(q))-.5)*.16*(1.-smoothstep(.15,.6,fw)))*(1.-j*.35); float ed=abs(vF.x), hw=vQ.y; hw=0.; void(ed); }`.replace(
        'void(ed);',
        '',
      ),
      `diffuseColor.rgb=vec3(.36,.335,.295)*(1.+gz(vec3(vW9.xz*.8,4.))*.4+gz(vec3(vW9.xz*6.,4.))*.25);`,
      'ROAD(0.)',
      'ROAD(1.)',
      `{ float a=abs(vF.x); float r=smoothstep(.10,.06,abs(a-.72)); float sl=smoothstep(.36,.30,abs(fract(vF.y/.62)-.5))*smoothstep(1.35,1.25,a); diffuseColor.rgb=mix(vec3(.17,.155,.14)*(1.+gz(vec3(vW9.xz*7.,1.))*.9),vec3(.10,.085,.07),sl); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.38,.34),r); gl9=r*.6; }`,
    ];
    const road = `{ float t=distance(cameraPosition,vW9), k=mod(vQ.x,10.), one=step(9.,vQ.x), all=vQ.y; float n=gz(vec3(vW9.xz*.25,1.)), f=gz(vec3(vW9.xz*7.,2.))*exp(-t*.06); vec3 c=vec3(.082,.083,.087)*(1.+n*.5+f*.6); float fw=max(fwidth(vF.x),1e-4), x=vF.x, y=vF.y; float cr=smoothstep(.02,.0,abs(gz(vec3(vW9.xz*.35,9.))))*step(.1,gz(vec3(vW9.xz*.05,7.))); c*=1.-.35*cr*exp(-t*.05); float end=smoothstep(7.,9.,min(y,all-y))*step(24.,all); float ln=0.; if(k>.5){ float da=step(.45,fract(y/7.5)); ln=max(ln,(1.-smoothstep(.07,.07+fw,abs(x)))*(k>1.5&&one<.5?1.:da)*(1.-one)); if(k>1.5){ ln=max(ln,(1.-smoothstep(.06,.06+fw,abs(abs(x)-3.3)))*da); } } if(LARGE>.5){ float z=min(y,all-y); float zb=step(1.8,z)*step(z,4.6)*step(24.,all)*smoothstep(.25,.25-fw,abs(fract(x/.95)-.5)); ln=max(ln,zb); } ln*=mix(1.,.25,smoothstep(.1,.6,fw)); c=mix(c,vec3(.62,.61,.56)*(.8+f*.5),ln*max(end,LARGE>.5?step(min(y,all-y),5.):0.)*(.75+n*.5)); diffuseColor.rgb=c; }`;
    const lampLight = ` { float d9=abs(fract(vF.y/30.)-.5)*30.; em9+=diffuseColor.rgb*vec3(1.,.70,.38)*uNight*1.7*exp(-d9*d9*.013); }`;
    this.fl = G.map((c, i) => {
      const src = c.startsWith('ROAD')
        ? road.replaceAll('LARGE', i === 6 ? '1.' : '0.') + lampLight
        : i === 3
          ? c + ' em9+=diffuseColor.rgb*vec3(1.,.72,.42)*uNight*.16;'
          : c;
      const m = this.patch(new THREE.MeshStandardMaterial({ roughness: i === 2 ? 0.2 : 0.95 }), src, '');
      m.customProgramCacheKey = () => `flat${i}`;
      m.depthTest = false;
      m.depthWrite = false;
      return m;
    });
    this.hs.customProgramCacheKey = () => 'house';
    const base = this.patch(
      new THREE.MeshStandardMaterial({ roughness: 1 }),
      `diffuseColor.rgb=mix(vec3(.23,.215,.195),vec3(.16,.155,.10),smoothstep(-.1,.3,gz(vec3(vW9.xz*.02,1.))))*(1.+gz(vec3(vW9.xz*.6,1.))*.4+gz(vec3(vW9.xz*4.,1.))*.3); em9+=diffuseColor.rgb*vec3(1.,.72,.42)*uNight*.05;`,
      '',
    );
    base.customProgramCacheKey = () => 'base';
    const bg = new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2),
      n4 = bg.attributes.position.count;
    bg.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(n4 * 2), 2));
    bg.setAttribute('aK', new THREE.BufferAttribute(new Float32Array(n4 * 2), 2));
    this.base = new THREE.Mesh(bg, base);
    this.base.renderOrder = -20;
    this.base.receiveShadow = true;
    s.add(this.base);
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(8000, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: this.u,
        vertexShader:
          'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 v; ${SKY} ${NZ} uniform float uT; float cl(vec2 p){ float a=.5,s=0.; vec3 q=vec3(p,uT*.006); for(int i=0;i<6;i++){ s+=a*gz(q); q=q*2.03+vec3(1.7,9.2,.3); a*=.5; } return s; } void main(){ vec3 d=normalize(v); vec3 c=skyc(d); if(d.y>.02){ vec2 p=d.xz/(d.y+.10)*1.5+vec2(uT*.004,uT*.002); float n=cl(p), n2=cl(p+uSun.xz*.09); float m=smoothstep(.02,.22,n+.03)*smoothstep(.02,.20,d.y); float l=clamp(.72+(n-n2)*4.5,.25,1.25); float day=smoothstep(-.12,.16,uSun.y), low=1.-smoothstep(.02,.34,uSun.y); vec3 cc=mix(vec3(.030,.032,.045),mix(vec3(.98,.98,1.),vec3(1.15,.55,.30),low)*l,max(day,.0)); c=mix(c,cc,m*.82); } c+=vec3(1.,.95,.86)*smoothstep(.99992,.99997,dot(d,uSun))*18.*step(0.,uSun.y); if(uNight>.2){ vec3 g=floor(d*260.); float h=hs(g.xy+g.z*7.); c+=vec3(.8,.85,1.)*step(.9988,h)*uNight*.5*smoothstep(.05,.4,d.y); } gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.dome.renderOrder = -30;
    this.dome.frustumCulled = false;
    s.add(this.dome);
    this.sun.castShadow = true;
    const sh = this.sun.shadow;
    sh.mapSize.set(2048, 2048);
    sh.camera.left = sh.camera.bottom = -190;
    sh.camera.right = sh.camera.top = 190;
    sh.camera.near = 10;
    sh.camera.far = 1900;
    sh.bias = -0.0004;
    sh.normalBias = 0.35;
    s.add(this.sun, this.sun.target, this.hemi);
    this.props();
    await this.r.compileAsync(s, this.camera).catch(() => {});
  }
  private props() {
    const s = this.scene,
      rnd = (() => {
        let a = 11;
        return () => (a = (a * 16807) % 2147483647) / 2147483647;
      })();
    {
      // One tree: a trunk with branches, and a crown of many leaves
      const T: THREE.BufferGeometry[] = [],
        limb = (a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number) => {
          const d = b.clone().sub(a),
            g = new THREE.CylinderGeometry(r1, r0, d.length(), 6, 1);
          g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
          g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
          T.push(g);
        };
      limb(V(), V(0.02, 0.36, 0), 0.03, 0.02);
      const P: number[] = [],
        N: number[] = [],
        U: number[] = [],
        I: number[] = [];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4,
          e = V(
            Math.cos(a) * (0.12 + rnd() * 0.18),
            0.52 + rnd() * 0.32,
            Math.sin(a) * (0.12 + rnd() * 0.18),
          );
        limb(V(0.015, 0.26 + rnd() * 0.12, 0), e, 0.012, 0.004);
        for (let k = 0; k < 46; k++) {
          const u = rnd() * 2 - 1,
            b = rnd() * 6.283,
            q = Math.sqrt(1 - u * u),
            n = V(q * Math.cos(b), u, q * Math.sin(b)),
            c = e.clone().addScaledVector(n, 0.17 * Math.cbrt(rnd())),
            out = c
              .clone()
              .sub(V(0, 0.6, 0))
              .normalize(),
            t = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
            w = V().crossVectors(out, t).normalize(),
            z = V().crossVectors(w, out).normalize(),
            sz = 0.03 + rnd() * 0.022,
            o = P.length / 3;
          for (const [x, y] of [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, 1],
          ]) {
            const p = c
              .clone()
              .addScaledVector(w, x * sz)
              .addScaledVector(z, y * sz)
              .addScaledVector(out, (rnd() - 0.5) * sz);
            P.push(p.x, p.y, p.z);
            N.push(out.x, out.y, out.z);
            U.push(x, y);
          }
          I.push(o, o + 1, o + 2, o, o + 2, o + 3);
        }
      }
      const L = new THREE.BufferGeometry();
      L.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      L.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      L.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      L.setIndex(I);
      const bark = this.patch(new THREE.MeshStandardMaterial({ color: 0x4c4034, roughness: 1 }), '', '', {
        inst: true,
      });
      bark.customProgramCacheKey = () => 'bark';
      const leaf = this.patch(
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide }),
        `{ vec2 q=vLf; float a=atan(q.y,q.x), r=length(q); float lf=.62+.38*abs(sin(a*3.5+vLs*20.)); if(r>lf) discard; diffuseColor.rgb=mix(vec3(.045,.085,.018),vec3(.135,.185,.042),vLs)*(.75+.5*(1.-r)); em9+=diffuseColor.rgb*.25*smoothstep(-.05,.2,uSun.y); }`,
        'varying vec2 vLf; varying float vLs;',
        { inst: true },
      );
      {
        const f = leaf.onBeforeCompile;
        leaf.onBeforeCompile = (q, r) => {
          f.call(leaf, q, r);
          q.vertexShader = q.vertexShader
            .replace(
              '#include <common>',
              '#include <common>\nvarying vec2 vLf; varying float vLs; uniform float uT;',
            )
            .replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\nvLf=uv; vLs=fract(sin(dot(floor(position.xz*40.),vec2(12.9,78.2)))*437.5); { vec3 o=instanceMatrix[3].xyz; transformed+=vec3(sin(uT*1.3+o.x+position.y*6.),0.,cos(uT*1.1+o.z+position.x*7.))*.008*position.y; }',
            );
        };
      }
      leaf.customProgramCacheKey = () => 'leaf';
      const M = 420;
      this.trees = {
        a: new THREE.InstancedMesh(mergeGeometries(T)!, bark, M),
        b: new THREE.InstancedMesh(L, leaf, M),
      };
      for (const m of [this.trees.a, this.trees.b]) {
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        m.count = 0;
        s.add(m);
      }
    }
    {
      const g = mergeGeometries(
          [
            new THREE.CylinderGeometry(0.05, 0.09, 7.4, 8).translate(0, 3.7, 0),
            new THREE.CylinderGeometry(0.035, 0.045, 2, 6).rotateZ(1.35).translate(-0.9, 7.55, 0),
            new THREE.BoxGeometry(0.7, 0.09, 0.24).translate(-1.95, 7.72, 0),
          ].map((q) => q.toNonIndexed()),
        )!,
        m = this.patch(
          new THREE.MeshStandardMaterial({ color: 0x3c4045, roughness: 0.6, metalness: 0.4 }),
          '',
          '',
          { inst: true },
        );
      m.customProgramCacheKey = () => 'post';
      this.lamps = new THREE.InstancedMesh(g, m, 220);
      this.bulbs = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.6, 0.2).rotateX(Math.PI / 2).translate(-1.95, 7.66, 0),
        new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide }),
        220,
      );
      for (const q of [this.lamps, this.bulbs]) {
        q.frustumCulled = false;
        q.count = 0;
        s.add(q);
      }
      this.lamps.castShadow = true;
    }
    {
      // One car, 4.4 metres long: body, glass, wheels and lights in one piece, told apart by a number
      const parts: THREE.BufferGeometry[] = [],
        add = (g: THREE.BufferGeometry, k: number) => {
          const q = g.index ? g.toNonIndexed() : g;
          q.deleteAttribute('uv');
          q.setAttribute(
            'part',
            new THREE.Float32BufferAttribute(new Float32Array(q.attributes.position.count).fill(k), 1),
          );
          parts.push(q);
        },
        side = (P: [number, number][], w: number, b: number) => {
          const sp = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y))),
            g = new THREE.ExtrudeGeometry(sp, {
              depth: w - 2 * b,
              bevelEnabled: true,
              bevelSize: b,
              bevelThickness: b,
              bevelSegments: 2,
              curveSegments: 6,
            });
          g.translate(0, 0, -(w - 2 * b) / 2);
          return g;
        };
      add(
        side(
          [
            [-2.1, 0.36],
            [2.1, 0.36],
            [2.16, 0.62],
            [2.02, 0.8],
            [1.05, 0.92],
            [-1.5, 0.95],
            [-2.1, 0.88],
            [-2.16, 0.6],
          ],
          1.78,
          0.06,
        ),
        0,
      );
      add(
        side(
          [
            [-1.62, 0.93],
            [0.98, 0.93],
            [0.36, 1.38],
            [-1.0, 1.4],
          ],
          1.56,
          0.05,
        ),
        1,
      );
      add(
        side(
          [
            [-1.02, 1.38],
            [0.34, 1.37],
            [0.26, 1.435],
            [-0.92, 1.455],
          ],
          1.44,
          0.03,
        ),
        0,
      );
      for (const x of [-1.34, 1.36])
        for (const z of [-0.8, 0.8]) {
          add(new THREE.CylinderGeometry(0.33, 0.33, 0.22, 18).rotateX(Math.PI / 2).translate(x, 0.33, z), 2);
          add(
            new THREE.CylinderGeometry(0.19, 0.19, 0.235, 10).rotateX(Math.PI / 2).translate(x, 0.33, z),
            5,
          );
        }
      for (const z of [-0.64, 0.64]) {
        add(new THREE.BoxGeometry(0.06, 0.12, 0.34).translate(2.13, 0.67, z), 3);
        add(new THREE.BoxGeometry(0.06, 0.12, 0.34).translate(-2.15, 0.74, z), 4);
      }
      const m = this.patch(
        new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.25 }),
        `{ int k=int(vPt+.5); vec3 v=normalize(vW9-cameraPosition), n=normalize(cross(dFdx(vW9),dFdy(vW9))); if(dot(n,v)>0.) n=-n; vec3 r=reflect(v,n); vec3 sk=skyc(vec3(r.x,abs(r.y),r.z)); float F=.05+.95*pow(max(1.-max(dot(n,-v),0.),0.),5.); if(k==0){ em9+=sk*F*.55; } else if(k==1){ diffuseColor.rgb=vec3(.012); em9+=sk*max(F,.12)*.8; } else if(k==2) diffuseColor.rgb=vec3(.018); else if(k==5) diffuseColor.rgb=vec3(.35); else if(k==3){ diffuseColor.rgb=vec3(.7); em9+=vec3(1.,.95,.82)*(uNight*5.+.05); } else { diffuseColor.rgb=vec3(.35,.02,.02); em9+=vec3(1.,.05,.03)*(uNight*2.4+.04); } }`,
        'varying float vPt;',
        { inst: true },
      );
      {
        const f = m.onBeforeCompile;
        m.onBeforeCompile = (q, r) => {
          f.call(m, q, r);
          q.vertexShader = q.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float part; varying float vPt;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPt=part;');
        };
      }
      m.customProgramCacheKey = () => 'car';
      this.cars = new THREE.InstancedMesh(mergeGeometries(parts)!, m, 170);
      this.cars.castShadow = this.cars.receiveShadow = true;
      this.cars.frustumCulled = false;
      this.cars.count = 0;
      const P = [
        0xe8e8e6, 0xe8e8e6, 0x1b1d20, 0x8b9096, 0x8b9096, 0x3a3f46, 0x7c1c1a, 0x1f3a5f, 0xb9b2a2, 0xd9a21c,
        0x2f4a3c,
      ];
      for (let i = 0; i < 170; i++) this.cars.setColorAt(i, new THREE.Color(P[Math.floor(rnd() * P.length)]));
      s.add(this.cars);
    }
  }
  private ask(x: number, y: number, far: boolean) {
    this.worker ??= (() => {
      const w = new Worker(new URL('../lib/street.worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e: MessageEvent<StreetData>) => {
        const f = this.wait.get(e.data.id);
        this.wait.delete(e.data.id);
        f?.(e.data);
      };
      return w;
    })();
    const id = ++this.n;
    return new Promise<StreetData>((ok) => {
      this.wait.set(id, ok);
      this.worker!.postMessage({
        id,
        url: this.url.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y)),
        x,
        y,
        ox: this.ox,
        oy: this.oy,
        scale: this.metre,
        far,
        style: this.city.style,
      });
    });
  }
  private wait = new Map<number, (d: StreetData) => void>();
  private epoch = 0;
  /** Goes to a city. Resolves when the first streets stand. */
  async go(c: City) {
    this.city = c;
    this.epoch++;
    this.failed = '';
    for (const t of this.tiles.values()) this.drop(t);
    this.tiles.clear();
    this.drive = [];
    this.treeAt.set(1e9, 0, 0);
    const la = c.lat * RAD;
    this.ox = ((c.lon + 180) / 360) * S;
    this.oy = ((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * S;
    this.metre = (2 * Math.PI * 6378137 * Math.cos(la)) / S;
    this.pos.set(0, 1.7, 0);
    this.vel.set(0, 0, 0);
    this.yaw = this.yawT = c.yaw;
    this.pitch = this.pitchT = 0.1;
    this.landed = false;
    this.fly = false;
    this.hour = c.hour ?? 10.2;
    this.road = '';
    this.houses = 0;
    try {
      if (!this.url)
        this.url = (
          (await fetch('https://tiles.openfreemap.org/planet').then((r) => r.json())) as { tiles: string[] }
        ).tiles[0];
    } catch {
      this.failed = 'The street map could not be reached. This place needs the internet.';
    }
    if (!this.failed) {
      const e = this.epoch;
      this.stream(true);
      await Promise.race([
        new Promise<void>((ok) => {
          const t = setInterval(() => {
            if (e !== this.epoch || this.landed || this.failed) {
              clearInterval(t);
              ok();
            }
          }, 80);
        }),
        new Promise((r) => setTimeout(r, 25000)),
      ]);
    }
    this.tell();
  }
  private tell() {
    const c = this.city;
    this.ui?.title(c.land, c.name, this.failed || c.line);
    this.ui?.api.seen(`city:${c.id}`);
    if (this.failed) this.ui?.note(this.failed, 12);
  }
  private drop(t: Tile) {
    this.scene.remove(t.g);
    t.g.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
  }
  private stream(first = false) {
    const px = this.ox + this.pos.x / this.metre,
      py = this.oy + this.pos.z / this.metre,
      R = 640 / this.metre,
      RF = (this.fly ? 4300 : 3300) / this.metre,
      want = new Map<string, { x: number; y: number; far: boolean; d: number }>();
    for (let x = Math.floor(px - RF); x <= Math.floor(px + RF); x++)
      for (let y = Math.floor(py - RF); y <= Math.floor(py + RF); y++) {
        const dx = Math.max(x - px, 0, px - x - 1),
          dy = Math.max(y - py, 0, py - y - 1),
          d = Math.hypot(dx, dy);
        if (d > RF) continue;
        const far = d > R;
        want.set(`${x}/${y}/${far ? 1 : 0}`, { x, y, far, d });
      }
    for (const [k, t] of this.tiles)
      if (!want.has(k)) {
        const twin = this.tiles.get(`${t.x}/${t.y}/${t.far ? 0 : 1}`);
        const other = [...want.values()].some((w) => w.x === t.x && w.y === t.y);
        if (!other || (twin && twin.state === 2)) {
          this.drop(t);
          this.tiles.delete(k);
        }
      }
    const L = [...want].filter(([k]) => !this.tiles.has(k)).sort((a, b) => a[1].d - b[1].d);
    for (const [k, w] of L) {
      if (this.jobs >= (first ? 4 : 2)) break;
      this.load(k, w.x, w.y, w.far);
    }
  }
  private load(key: string, x: number, y: number, far: boolean) {
    const t: Tile = { key, x, y, far, state: 1, g: new THREE.Group(), d: null, seen: 0 },
      e = this.epoch;
    this.tiles.set(key, t);
    this.jobs++;
    void this.ask(x, y, far).then((d) => {
      this.jobs--;
      if (e !== this.epoch || this.tiles.get(key) !== t) return;
      if (!d.ok) {
        this.tiles.delete(key);
        if (!far && !this.landed)
          this.failed = 'The street map could not be reached. This place needs the internet.';
        return;
      }
      t.d = d;
      t.state = 2;
      const H = d.houses;
      if (H) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(H.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(H.nor, 4, true));
        g.setAttribute('aF', new THREE.BufferAttribute(H.uv, 2));
        g.setAttribute('aC', new THREE.BufferAttribute(H.col, 4, true));
        g.setAttribute('aK', new THREE.BufferAttribute(H.ex, 2));
        g.setIndex(new THREE.BufferAttribute(H.idx, 1));
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, this.hs);
        m.castShadow = !far;
        m.receiveShadow = !far;
        t.g.add(m);
      }
      if (d.flat && d.flat.idx.length) {
        const g = new THREE.BufferGeometry(),
          n = d.flat.pos.length / 3,
          nn = new Int8Array(n * 4);
        for (let i = 0; i < n; i++) nn[i * 4 + 1] = 127;
        g.setAttribute('position', new THREE.BufferAttribute(d.flat.pos, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(nn, 4, true));
        g.setAttribute('aF', new THREE.BufferAttribute(d.flat.uv, 2));
        g.setAttribute('aK', new THREE.BufferAttribute(d.flat.k, 2));
        g.setIndex(new THREE.BufferAttribute(d.flat.idx, 1));
        g.computeBoundingSphere();
        for (const [a, c, l] of d.flat.groups) {
          const q = new THREE.BufferGeometry();
          for (const k of ['position', 'normal', 'aF', 'aK']) q.setAttribute(k, g.attributes[k]);
          q.setIndex(g.index);
          q.setDrawRange(a, c);
          q.boundingSphere = g.boundingSphere;
          const m = new THREE.Mesh(q, this.fl[l]);
          m.renderOrder = -19 + l;
          m.receiveShadow = !far;
          (m.material as THREE.Material).side = THREE.DoubleSide;
          t.g.add(m);
        }
      }
      this.scene.add(t.g);
      this.houses += far ? 0 : d.count;
      const twin = this.tiles.get(`${x}/${y}/${far ? 0 : 1}`);
      if (twin) {
        this.drop(twin);
        this.tiles.delete(twin.key);
      }
      this.treeAt.set(1e9, 0, 0);
      this.scene.updateMatrixWorld();
      if (!far && !this.landed) this.land();
    });
  }
  /** Puts you on the nearest pavement, looking along the street. */
  private land() {
    let best = 1e9,
      at = V(),
      a = this.city.yaw;
    for (const t of this.tiles.values())
      for (const l of t.d?.lines ?? []) {
        const P = l.p;
        for (let i = 2; i < P.length; i += 2) {
          const ax = P[i - 2],
            az = P[i - 1],
            dx = P[i] - ax,
            dz = P[i + 1] - az,
            n = dx * dx + dz * dz,
            k = clamp((-ax * dx - az * dz) / Math.max(n, 1e-3), 0, 1),
            x = ax + dx * k,
            z = az + dz * k,
            d = Math.hypot(x, z) * (l.major > 1 ? 0.7 : 1);
          if (d < best) {
            best = d;
            const L = Math.sqrt(n) || 1,
              s = l.w / 2 + 1.5;
            at = V(x - (dz / L) * s, 1.7, z + (dx / L) * s);
            const y1 = Math.atan2(-dx, -dz),
              y2 = y1 + Math.PI,
              df = (u: number) =>
                Math.abs(Math.atan2(Math.sin(u - this.city.yaw), Math.cos(u - this.city.yaw)));
            a = df(y1) < df(y2) ? y1 : y2;
          }
        }
      }
    if (best > 5000) return;
    this.landed = true;
    this.pos.copy(at);
    this.yaw = this.yawT = a;
    this.tell();
  }
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.0036;
    this.pitchT = clamp(this.pitchT - dy * 0.0036, -1.45, 1.45);
  }
  wheel(d: number) {
    if (this.fly) this.vel.y -= d * 0.02 * (1 + this.pos.y * 0.02);
    else {
      this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0006), 26, 80);
      this.camera.updateProjectionMatrix();
    }
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyF' && !e.repeat) {
      this.lift();
      return true;
    }
    return false;
  }
  private lift() {
    this.fly = !this.fly;
    if (this.fly) {
      this.vel.y = 22;
      this.ui?.note(
        'You are flying. W A S D to move, Space up, Shift faster, Q or C down. Press F to go back to the street.',
        9,
      );
    } else this.down = true;
  }
  private down = false;
  update(dt: number, time: number) {
    const m = pushes(this),
      K = this.keys,
      u = this.u;
    u.uT.value = time;
    this.hour = (this.hour + dt * this.clock) % 24;
    const k = 1 - Math.exp(-dt * 11);
    this.yaw += (this.yawT - this.yaw) * k;
    this.pitch += (this.pitchT - this.pitch) * k;
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      P = this.pos;
    if (this.fly) {
      const v = (14 + P.y * 0.55) * (m.run ? 2.8 : 1),
        up = (K.has('Space') ? 1 : 0) - (K.has('KeyQ') || K.has('KeyC') ? 1 : 0),
        cp = Math.cos(this.pitch),
        e = 1 - Math.exp(-dt * 2.2);
      this.vel.x += ((-s * m.f * cp + c * m.s) * v - this.vel.x) * e;
      this.vel.z += ((-c * m.f * cp - s * m.s) * v - this.vel.z) * e;
      this.vel.y += ((Math.sin(this.pitch) * m.f + up * 0.8) * v - this.vel.y) * e;
      P.addScaledVector(this.vel, dt);
      P.y = clamp(P.y, 2.2, 1500);
    } else {
      if (this.down) {
        P.y += (1.7 - P.y) * (1 - Math.exp(-dt * 2.4));
        if (P.y < 1.76) {
          P.y = 1.7;
          this.down = false;
        }
      }
      const v = m.run ? 7 : 2.1,
        e = 1 - Math.exp(-dt * 8);
      this.vel.x += ((-s * m.f + c * m.s) * v - this.vel.x) * e;
      this.vel.z += ((-c * m.f - s * m.s) * v - this.vel.z) * e;
      const sp = Math.hypot(this.vel.x, this.vel.z);
      P.x += this.vel.x * dt;
      P.z += this.vel.z * dt;
      if (P.y < 4)
        for (const t of this.tiles.values()) {
          const E = t.d?.edges;
          if (!E || t.far) continue;
          for (let i = 0; i < E.length; i += 4) {
            const ax = E[i],
              az = E[i + 1];
            if (Math.abs(ax - P.x) > 90 || Math.abs(az - P.z) > 90) continue;
            const dx = E[i + 2] - ax,
              dz = E[i + 3] - az,
              q = clamp(((P.x - ax) * dx + (P.z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1),
              nx = P.x - ax - dx * q,
              nz = P.z - az - dz * q,
              d = Math.hypot(nx, nz);
            if (d < 0.5 && d > 1e-4) {
              P.x += (nx / d) * (0.5 - d);
              P.z += (nz / d) * (0.5 - d);
            }
          }
        }
      const o = Math.floor(this.stride);
      this.stride += (sp * dt) / 1.5;
      if (Math.floor(this.stride) !== o && sp > 0.4) this.onStep();
    }
    if ((this.look -= dt) < 0) {
      this.look = 0.4;
      if (this.url && !this.failed) this.stream();
      this.where();
    }
    // The Sun, for this place at this hour
    const H = ((this.hour - 12) / 12) * Math.PI,
      la = this.city.lat * RAD,
      de = 0.18,
      S3 = u.uSun.value;
    S3.set(
      -Math.cos(de) * Math.sin(H),
      Math.sin(la) * Math.sin(de) + Math.cos(la) * Math.cos(de) * Math.cos(H),
      0,
    );
    S3.z = -(Math.sin(de) - S3.y * Math.sin(la)) / Math.max(Math.cos(la), 0.1);
    S3.normalize();
    const e = S3.y,
      day = smoothstep(e, -0.1, 0.14),
      low = 1 - smoothstep(e, 0.03, 0.36);
    u.uNight.value = 1 - smoothstep(e, -0.07, 0.1);
    this.sun.color.setRGB(1, lerp(0.95, 0.56, low), lerp(0.87, 0.28, low));
    this.sun.intensity = 3.5 * smoothstep(e, -0.01, 0.13);
    this.hemi.color.setRGB(lerp(0.66, 0.95, low), 0.76, lerp(1, 0.86, low));
    this.hemi.groundColor.setRGB(0.36, 0.33, 0.3);
    this.hemi.intensity = 0.075 + 2.3 * day;
    this.exposure = lerp(1.9, 1.08, smoothstep(e, -0.14, 0.12));
    this.fx = { sun: S3, air: 0.1 * day };
    const g = 380 / 2048,
      cx = Math.round((P.x - s * 60) / (g * 8)) * g * 8,
      cz = Math.round((P.z - c * 60) / (g * 8)) * g * 8;
    this.sun.target.position.set(cx, 0, cz);
    this.sun.position.set(cx, 0, cz).addScaledVector(S3, 900);
    this.sun.target.updateMatrixWorld();
    this.dome.position.copy(P);
    this.base.position.set(P.x, 0, P.z);
    const bob = this.fly
      ? 0
      : -Math.abs(Math.sin(this.stride * Math.PI)) *
        0.035 *
        clamp(Math.hypot(this.vel.x, this.vel.z) / 2, 0, 1);
    this.camera.position.set(P.x, P.y + bob, P.z);
    this.camera.rotation.set(this.pitch, this.yaw, this.fly ? clamp(-m.s * 0.05, -0.05, 0.05) : 0, 'YXZ');
    this.camera.near = this.fly ? 0.6 : 0.12;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (Math.hypot(P.x - this.treeAt.x, P.z - this.treeAt.z) > 25) this.dress();
    this.traffic(dt);
    (this.bulbs.material as THREE.MeshBasicMaterial).color
      .setRGB(1, 0.8, 0.52)
      .multiplyScalar(0.25 + 5 * u.uNight.value);
    this.names(dt);
  }
  /** Trees and street lamps near you. */
  private dress() {
    const P = this.pos;
    this.treeAt.copy(P);
    const L: [number, number, number, number, number][] = [];
    for (const t of this.tiles.values()) {
      const T = t.d?.trees;
      if (!T || t.far) continue;
      for (let i = 0; i < T.length; i += 4) {
        const d = Math.hypot(T[i] - P.x, T[i + 1] - P.z);
        if (d < 420) L.push([d, T[i], T[i + 1], T[i + 2], T[i + 3]]);
      }
    }
    L.sort((a, b) => a[0] - b[0]);
    const M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      n = Math.min(L.length, this.trees.a.instanceMatrix.count);
    for (let i = 0; i < n; i++) {
      const [, x, z, hh, sd] = L[i],
        w = hh * (0.92 + 0.3 * (sd % 1));
      M.compose(V(x, 0, z), Q.setFromAxisAngle(V(0, 1, 0), sd * 40), V(w, hh * 1.12, w));
      this.trees.a.setMatrixAt(i, M);
      this.trees.b.setMatrixAt(i, M);
    }
    this.trees.a.count = this.trees.b.count = n;
    this.trees.a.instanceMatrix.needsUpdate = this.trees.b.instanceMatrix.needsUpdate = true;
    let k = 0;
    for (const t of this.tiles.values()) {
      if (t.far) continue;
      for (const l of t.d?.lines ?? []) {
        let run = 0;
        for (let i = 2; i < l.p.length && k < 220; i += 2) {
          const ax = l.p[i - 2],
            az = l.p[i - 1],
            dx = l.p[i] - ax,
            dz = l.p[i + 1] - az,
            len = Math.hypot(dx, dz);
          if (Math.abs(ax - P.x) < 300 && Math.abs(az - P.z) < 300)
            for (let d = Math.ceil((run - 15) / 30) * 30 + 15 - run; d < len && k < 220; d += 30) {
              if (d < 0) continue;
              const side = Math.round((run + d) / 30) % 2 ? 1 : -1,
                x = ax + (dx / len) * d - (dz / len) * side * (l.w / 2 + 0.6),
                z = az + (dz / len) * d + (dx / len) * side * (l.w / 2 + 0.6);
              if (Math.hypot(x - P.x, z - P.z) > 230) continue;
              M.compose(
                V(x, 0, z),
                Q.setFromAxisAngle(
                  V(0, 1, 0),
                  Math.atan2(-dz, dx) + (side > 0 ? -Math.PI / 2 : Math.PI / 2) + Math.PI,
                ),
                V(1, 1, 1),
              );
              this.lamps.setMatrixAt(k, M);
              this.bulbs.setMatrixAt(k++, M);
            }
          run += len;
        }
      }
    }
    this.lamps.count = this.bulbs.count = k;
    this.lamps.instanceMatrix.needsUpdate = this.bulbs.instanceMatrix.needsUpdate = true;
  }
  /** Cars that follow the real streets, on the side where people drive there. */
  private traffic(dt: number) {
    const P = this.pos,
      lines: { l: Float32Array; w: number; major: number }[] = [];
    if (this.drive.length < 170 || Math.random() < 0.02) {
      for (const t of this.tiles.values())
        if (!t.far)
          for (const q of t.d?.lines ?? []) {
            const m = Math.floor(q.p.length / 4) * 2;
            if (Math.hypot(q.p[m] - P.x, q.p[m + 1] - P.z) < 420)
              for (let k = 0; k < q.major; k++) lines.push({ l: q.p, w: q.w, major: q.major });
          }
    }
    const spawn = () => {
      const q = lines[Math.floor(Math.random() * lines.length)],
        dir = Math.random() < 0.5 ? 1 : -1,
        i = Math.floor(Math.random() * (q.l.length / 2 - 1));
      return {
        l: q.l,
        i,
        d: 0,
        v: 5 + Math.random() * 6 + q.major * 1.5,
        dir,
        off:
          (this.city.left ? -1 : 1) *
          Math.min(q.w * 0.25 + (q.major > 2 && Math.random() < 0.5 ? 1.7 : 0), q.w / 2 - 1.1),
        x: 0,
        z: 0,
        a: NaN,
      };
    };
    while (lines.length && this.drive.length < 170) this.drive.push(spawn());
    const M = new THREE.Matrix4(),
      Q = new THREE.Quaternion();
    let n = 0;
    for (let j = 0; j < this.drive.length; j++) {
      const c = this.drive[j],
        N = c.l.length / 2;
      let a = c.dir > 0 ? c.i : c.i + 1,
        b = c.dir > 0 ? c.i + 1 : c.i;
      const seg = () => Math.hypot(c.l[b * 2] - c.l[a * 2], c.l[b * 2 + 1] - c.l[a * 2 + 1]);
      let L = seg(),
        slow = 1;
      const fx = Math.cos(c.a),
        fz = Math.sin(c.a);
      for (let q = 0; q < this.drive.length; q += 1) {
        if (q === j) continue;
        const o = this.drive[q],
          dx = o.x - c.x,
          dz = o.z - c.z;
        if (dx * dx + dz * dz > 170) continue;
        const ah = dx * fx + dz * fz,
          sd = Math.abs(-dx * fz + dz * fx);
        if (ah > 0.5 && ah < 11 && sd < 1.6) slow = Math.min(slow, clamp((ah - 6) / 5, 0, 1));
      }
      {
        const dx = P.x - c.x,
          dz = P.z - c.z,
          ah = dx * fx + dz * fz,
          sd = Math.abs(-dx * fz + dz * fx);
        if (P.y < 3 && ah > 0 && ah < 9 && sd < 1.7) slow = Math.min(slow, clamp((ah - 4) / 5, 0, 1));
      }
      c.d += c.v * slow * dt;
      while (c.d > L) {
        c.d -= L;
        c.i += c.dir;
        if (c.i < 0 || c.i > N - 2) {
          if (lines.length) Object.assign(c, spawn());
          else {
            c.dir = -c.dir;
            c.i = clamp(c.i, 0, N - 2);
            c.a = NaN;
          }
          c.d = 0;
        }
        a = c.dir > 0 ? c.i : c.i + 1;
        b = c.dir > 0 ? c.i + 1 : c.i;
        L = Math.max(seg(), 0.1);
      }
      const dx = (c.l[b * 2] - c.l[a * 2]) / L,
        dz = (c.l[b * 2 + 1] - c.l[a * 2 + 1]) / L;
      c.x = c.l[a * 2] + dx * c.d - dz * c.off;
      c.z = c.l[a * 2 + 1] + dz * c.d + dx * c.off;
      const an = Math.atan2(dz, dx);
      if (Number.isNaN(c.a)) c.a = an;
      else c.a += Math.atan2(Math.sin(an - c.a), Math.cos(an - c.a)) * (1 - Math.exp(-dt * 4));
      if (Math.hypot(c.x - P.x, c.z - P.z) > 480 && lines.length) {
        Object.assign(c, spawn());
        continue;
      }
      M.compose(V(c.x, 0, c.z), Q.setFromAxisAngle(V(0, 1, 0), -c.a), V(1, 1, 1));
      this.cars.setMatrixAt(n++, M);
    }
    this.cars.count = n;
    this.cars.instanceMatrix.needsUpdate = true;
  }
  private where() {
    let b = 70;
    let n = '';
    for (const t of this.tiles.values())
      for (const q of t.d?.names ?? [])
        if (q.kind === 'road') {
          const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
          if (d < b) {
            b = d;
            n = q.name;
          }
        }
    this.road = n;
  }
  private names(dt: number) {
    const spot = (x: number, z: number) => {
      const v = V(x, 9, z).project(this.camera);
      return v.z > 1 || Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.9
        ? null
        : { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight };
    };
    if ((this.say -= dt) < 0) {
      this.say = 0.7;
      const L: { n: string; x: number; z: number; q: number }[] = [];
      for (const t of this.tiles.values())
        for (const q of t.d?.names ?? []) {
          if (q.kind !== 'poi') continue;
          const d = Math.hypot(q.x - this.pos.x, q.z - this.pos.z);
          if (d < (this.fly ? 900 : 260) && spot(q.x, q.z))
            L.push({ n: q.name, x: q.x, z: q.z, q: d * (0.4 + q.rank * 0.02) });
        }
      L.sort((a, b) => a.q - b.q);
      const used: { x: number; y: number }[] = [];
      let i = 0;
      for (const q of L) {
        const s = spot(q.x, q.z)!;
        if (used.some((o) => Math.abs(o.x - s.x) < 170 && Math.abs(o.y - s.y) < 26)) continue;
        used.push(s);
        let n = this.tags[i];
        if (!n) {
          n = h('button', '', { tabIndex: -1 });
          n.style.pointerEvents = 'none';
          this.tagBox.append(n);
          this.tags.push(n);
        }
        n.hidden = false;
        if (n.textContent !== q.n) n.textContent = q.n;
        n.dataset.x = String(q.x);
        n.dataset.z = String(q.z);
        if (++i > 6) break;
      }
      for (; i < this.tags.length; i++) this.tags[i].hidden = true;
    }
    for (const n of this.tags) {
      if (n.hidden) continue;
      const s = spot(Number(n.dataset.x), Number(n.dataset.z));
      n.style.opacity = s ? '1' : '0';
      if (s) n.style.transform = `translate(${s.x}px, ${s.y}px)`;
    }
  }
  onJump: (c: City) => void = (c) => void this.go(c);
  private panel() {
    const ui = this.ui!;
    if (!this.open) {
      ui.panel();
      return;
    }
    const c = choose<string>(
      CITIES3.map((q) => [q.id, q.name]),
      this.city.id,
      (id) => {
        const q = CITIES3.find((x) => x.id === id)!;
        this.onJump(q);
      },
    );
    const inp = h('input', '', {
        type: 'search',
        placeholder: 'Any city or street in the world',
        ariaLabel: 'Find a city or street',
      }),
      out = h('div', '', { className: 'steps' });
    let t = 0;
    inp.onkeydown = (e: KeyboardEvent) => e.stopPropagation();
    inp.oninput = () => {
      clearTimeout(t);
      const q = inp.value.trim();
      if (q.length < 3) {
        out.replaceChildren();
        return;
      }
      t = window.setTimeout(() => {
        void fetch(`https://photon.komoot.io/api/?limit=6&lang=en&q=${encodeURIComponent(q)}`)
          .then((r) => r.json())
          .then(
            (j: {
              features: {
                geometry: { coordinates: [number, number] };
                properties: { name?: string; country?: string; city?: string };
              }[];
            }) => {
              out.replaceChildren(
                ...j.features
                  .filter((f) => f.properties.name)
                  .map((f) =>
                    h(
                      'button',
                      [f.properties.name, f.properties.city, f.properties.country].filter(Boolean).join(', '),
                      {
                        onclick: () => {
                          const [lon, lat] = f.geometry.coordinates,
                            S5 = /Bangladesh|India|Pakistan|Nepal|Sri Lanka/,
                            E =
                              /Japan|China|Korea|Taiwan|Singapore|Thailand|Vietnam|Malaysia|Indonesia|Philippines/,
                            W = /Emirates|Saudi|Qatar|Egypt|Oman|Kuwait|Iran|Iraq|Jordan|Morocco/,
                            F5 = /France|Italy|Spain|Portugal|Greece|Türkiye|Turkey|Austria|Belgium/,
                            k = f.properties.country ?? '';
                          this.onJump({
                            id: 'own',
                            name: f.properties.name!,
                            land: k,
                            lat,
                            lon,
                            yaw: 0,
                            style: S5.test(k) ? 2 : E.test(k) ? 3 : W.test(k) ? 4 : F5.test(k) ? 1 : 0,
                            left: /Kingdom|Ireland|Japan|India|Bangladesh|Pakistan|Nepal|Sri Lanka|Singapore|Thailand|Malaysia|Indonesia|Australia|New Zealand|South Africa|Kenya|Hong Kong/.test(
                              k,
                            ),
                            line: 'Every house stands where it really stands, as far as the open street map knows it.',
                          });
                        },
                      },
                    ),
                  ),
              );
            },
          )
          .catch(() => out.replaceChildren(h('p', 'The search could not be reached.')));
      }, 350);
    };
    const s = slider(
      'Time of day',
      0,
      23.98,
      0.02,
      this.hour,
      (v) => `${String(Math.floor(v)).padStart(2, '0')}:${String(Math.floor((v % 1) * 60)).padStart(2, '0')}`,
      (v) => {
        this.hour = v;
      },
    );
    this.set = s.set;
    const w = choose<number>(
      [
        [0, 'Time stands still'],
        [0.12, 'A day in three minutes'],
      ],
      this.clock,
      (v) => {
        this.clock = v;
      },
    );
    ui.panel(h('p', 'City', { className: 'cap' }), c.box, inp, out, s.box, w.box);
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.open = innerWidth > 900;
    ui.mid.append(this.tagBox);
    this.tell();
    ui.dock([
      {
        text: 'Cities and time',
        icon: 'pin',
        run: () => {
          this.open = !this.open;
          this.panel();
        },
        on: () => this.open,
      },
      { text: 'Fly', icon: 'low', run: () => this.lift(), on: () => this.fly },
      {
        text: 'Night',
        icon: 'star',
        run: () => {
          this.hour = this.hour > 6 && this.hour < 18.4 ? 20.2 : 10.2;
          this.set?.(this.hour);
        },
        on: () => this.hour < 5.5 || this.hour > 18.6,
      },
    ]);
    this.panel();
  }
  hud(ui: PlayUi) {
    ui.data([
      ['Street', this.road || '-'],
      ['Houses near you', this.houses.toLocaleString('en')],
      ...(this.fly ? [['Height', `${Math.round(this.pos.y)} m`] as [string, string]] : []),
    ]);
    if (this.open && document.activeElement?.getAttribute('type') !== 'range') this.set?.(this.hour);
  }
  sources(): Src[] {
    if (this.fly)
      return [{ key: 'air', file: 'wind', p: this.pos.clone().add(V(-6, 2, -4)), vol: 0.25, ref: 6 }];
    const l: Src[] = [];
    const near = this.drive
      .map((c) => ({ c, d: Math.hypot(c.x - this.pos.x, c.z - this.pos.z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    near.forEach((q, i) =>
      l.push({
        key: `car${i}`,
        file: 'hum',
        p: V(q.c.x, 0.6, q.c.z),
        vol: 0.5,
        ref: 3,
        rate: 0.7 + q.c.v * 0.05,
      }),
    );
    return l;
  }
}
