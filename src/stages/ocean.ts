import * as THREE from 'three';
import { choose, h, pushes, type Play, type PlayUi } from '../lib/playui';
import { noiseVolume } from '../lib/noisevolume';
import { FAST_NOISE } from '../lib/glsl';
import { frameSize } from '../lib/upscale';
import {
  coral,
  dye,
  fin,
  fish,
  jelly,
  join,
  kelp,
  loft,
  manta,
  shark,
  turtle,
  whale,
  type Fish,
} from '../lib/seabeasts';
import type { Src } from '../lib/surround';

const { clamp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
type V3 = [number, number, number];
export type Sea = 'reef' | 'whales' | 'kelp' | 'hole' | 'ice' | 'smokers' | 'titanic';
interface Place {
  name: string;
  where: string;
  line: string;
  /** Depth of the surface above the origin, in m. */ top: number;
  start: V3;
  yaw: number;
  low: number;
  /** Colour of the water straight ahead, and the light that is left per metre. */ deep: V3;
  ab: V3;
  thick: number;
  sun: number;
  temp: number;
  dark?: boolean;
  reach: number;
  ice?: boolean;
  facts: [string, string, string][];
}
export const SEAS: Record<Sea, Place> = {
  reef: {
    name: 'Great Barrier Reef',
    where: 'Australia',
    line: 'The largest thing that living creatures have ever built. It is 2,300 km long.',
    top: 14,
    start: [0, -8.5, 16],
    yaw: 0,
    low: 0,
    deep: [0.045, 0.42, 0.6],
    ab: [0.06, 0.018, 0.013],
    thick: 0.034,
    sun: 1.25,
    temp: 27,
    reach: 62,
    facts: [
      [
        'turtle',
        'Green sea turtle',
        'It eats sea grass, and that makes its fat green. A female comes back to the very beach where she hatched to lay her own eggs.',
      ],
      [
        'manta',
        'Manta ray',
        'Up to seven metres wide, and it eats only plankton. The spots on its belly are as personal as a fingerprint.',
      ],
      [
        'shark',
        'Blacktip reef shark',
        'About as long as you are tall, and shy. It must keep swimming to breathe.',
      ],
      [
        'corals',
        'Coral',
        'Not a plant and not a stone: thousands of tiny animals that share one skeleton. When the water gets too warm, they lose their colours and may die.',
      ],
      [
        'clown',
        'Clownfish',
        'They live between the stinging arms of an anemone. All are born male. The largest one becomes the female.',
      ],
    ],
  },
  whales: {
    name: 'With humpback whales',
    where: 'Tonga',
    line: 'From July to October, mothers bring their calves into this warm, clear water.',
    top: 18,
    start: [0, -9, 33],
    yaw: 0,
    low: -400,
    deep: [0.022, 0.26, 0.66],
    ab: [0.085, 0.022, 0.01],
    thick: 0.022,
    sun: 1.2,
    temp: 24,
    reach: 90,
    facts: [
      [
        'whale',
        'Humpback whale',
        'Fourteen metres long and as heavy as five elephants. She does not eat for months here, and gives her calf up to 400 litres of milk a day.',
      ],
      [
        'calf',
        'The calf',
        'It is four metres long at birth. Every few minutes it must rise to breathe, and she often helps it up.',
      ],
      [
        'song',
        'The song',
        'Only males sing. A song lasts up to half an hour, travels for many kilometres, and changes from year to year.',
      ],
    ],
  },
  kelp: {
    name: 'Kelp forest',
    where: 'California',
    line: 'Giant kelp can grow half a metre in one day. Nothing else on Earth grows faster in length.',
    top: 21,
    start: [0, -13, 15],
    yaw: 0,
    low: 0,
    deep: [0.1, 0.4, 0.28],
    ab: [0.06, 0.02, 0.04],
    thick: 0.026,
    sun: 1.2,
    temp: 13,
    reach: 55,
    facts: [
      [
        'kelp',
        'Giant kelp',
        'It is not a plant but an alga, a relative of plankton. Small floats full of gas hold it upright.',
      ],
      [
        'sardine',
        'Pacific sardines',
        'Each one watches its neighbours, so the whole school turns as one. That makes it hard to pick out a single fish.',
      ],
      [
        'garibaldi',
        'Garibaldi',
        'The state fish of California. The male tends a garden of red algae and defends it against everybody, divers too.',
      ],
    ],
  },
  hole: {
    name: 'Great Blue Hole',
    where: 'Belize',
    line: 'A cave from the ice age whose roof fell in. It is 300 metres wide (here only 60) and 125 metres deep.',
    top: 6,
    start: [0, -3, 18],
    yaw: 0,
    low: -100,
    deep: [0.02, 0.2, 0.44],
    ab: [0.075, 0.02, 0.013],
    thick: 0.016,
    sun: 1.25,
    temp: 26,
    reach: 36,
    facts: [
      [
        'stone',
        'Dripstones at 40 metres',
        'Stalactites only grow in air, drop by drop. So this place was a dry cave when so much water was locked in ice that the sea lay 120 metres lower.',
      ],
      [
        'shark',
        'Caribbean reef shark',
        'Often the only animal down here. Below 90 metres there is no oxygen, and nothing lives but bacteria.',
      ],
      [
        'deep',
        'The dark layer',
        'At about 90 metres a cloud of poisonous hydrogen sulphide floats like fog. Two people in a submarine reached the bottom in 2018.',
      ],
    ],
  },
  ice: {
    name: 'Under the ice',
    where: 'McMurdo Sound, Antarctica',
    line: 'The sea is at minus 1.9 °C, and clearer than almost any water on Earth.',
    top: 16,
    start: [0, -8, 14],
    yaw: 0,
    low: 0,
    deep: [0.035, 0.3, 0.46],
    ab: [0.07, 0.016, 0.012],
    thick: 0.02,
    sun: 0.8,
    temp: -1.9,
    reach: 60,
    ice: true,
    facts: [
      [
        'seal',
        'Weddell seal',
        'It can stay under for more than an hour. It keeps its breathing hole open by gnawing at the ice.',
      ],
      [
        'jelly',
        'Jellyfish',
        'They have no brain, no heart and no bones, and have lived in the sea for more than 500 million years.',
      ],
      [
        'ice',
        'Brinicles',
        'Very salty, very cold water sinks from the ice and freezes the sea around it. An icicle grows downwards, and can freeze the starfish on the floor.',
      ],
    ],
  },
  smokers: {
    name: 'Black smokers',
    where: 'East Pacific Rise',
    line: 'Two and a half kilometres down, hot springs at 380 °C feed a world that never needed the Sun.',
    top: 2500,
    start: [0, 3.2, 14],
    yaw: 0,
    low: 0,
    deep: [0.0012, 0.004, 0.008],
    ab: [0.055, 0.028, 0.026],
    thick: 0.022,
    sun: 0,
    temp: 2,
    dark: true,
    reach: 34,
    facts: [
      [
        'smoke',
        'Black smoker',
        'The water is hot enough to melt lead, but the pressure keeps it from boiling. The smoke is metal and sulphur, and it builds the chimney.',
      ],
      [
        'worm',
        'Giant tube worms',
        'Up to two metres tall, with no mouth and no gut. Bacteria inside them make food from the poison in the water.',
      ],
      [
        'found',
        'Found in 1977',
        'Nobody had expected life here. Many researchers think that the first life of all may have begun at such a place.',
      ],
    ],
  },
  titanic: {
    name: 'The wreck of the Titanic',
    where: 'North Atlantic',
    line: 'She has been lying here since 15 April 1912. More than 1,500 people lost their lives.',
    top: 3800,
    start: [15, 9, -31],
    yaw: 2.65,
    low: 0,
    deep: [0.0011, 0.004, 0.0075],
    ab: [0.05, 0.026, 0.024],
    thick: 0.012,
    sun: 0,
    temp: 2,
    dark: true,
    reach: 70,
    facts: [
      [
        'bow',
        'The bow',
        'It ploughed 18 metres deep into the mud, and still looks like a ship. The stern lies 600 metres away, torn apart.',
      ],
      [
        'rust',
        'Rusticles',
        'Bacteria eat the iron and leave these hanging cones. The wreck will fall apart, perhaps within some decades.',
      ],
      [
        'rail',
        'The railing',
        'In 2024 a robot found that a long piece of the famous railing had fallen off. Here it still stands.',
      ],
    ],
  },
};
const VERT = `attribute vec3 col; attribute vec2 sw; varying vec3 vP,vN,vC,vO; uniform float uT,uKind,uBend;
#ifdef USE_INSTANCING
attribute vec4 tint;
#endif
${FAST_NOISE} void main(){ vec3 p=position, n=normal; float ph=0.; vC=col;
#ifdef USE_INSTANCING
  vC=col*tint.rgb; ph=tint.a; mat4 M=modelMatrix*instanceMatrix;
#else
  mat4 M=modelMatrix;
#endif
  float b=sw.x, k=sw.y;
  if(uKind<.5){ if(b>0.){ if(k>9.5){ vec3 o=M[3].xyz; float a=uT*.55+o.x*.13+o.z*.11; p.xz+=(vec2(sin(a+p.y*.18),cos(a*.8+p.y*.15))*1.5+vec2(sin(uT*1.3+p.y*1.1+o.x),0.)*.12)*b; } else { vec3 o=M[3].xyz; float a=uT*1.1+o.x*.6+o.z*.4+p.x*2.; p.xz+=vec2(sin(a),cos(a*.83+p.z*2.))*b*.32; } } }
  else if(uKind<1.5){ p.x+=sin(p.z*5.2-uT*(7.+3.*fract(ph))+ph*6.28)*.085*b*b*1.3; } // a fish beats its tail
  else if(uKind<2.5){ p.x+=sin(p.z*4.6-uT*2.6+ph)*.105*b*b; }
  else if(uKind<3.5){ float s=sin(uT*1.55), c=cos(uT*1.55); if(k>.5&&k<2.5){ p.y+=b*(s*.85+.1); p.z+=b*(.25-c*.5); } else if(k>2.5){ p.x+=b*sin(uT*1.55+1.)*.3; } }
  else if(uKind<4.5){ p.y+=pow(b,1.55)*sin(uT*1.15-b*1.1)*.62; }
  else if(uKind<5.5){ if(k>5.5){ p.y+=b*sin(uT*.62)*.45; p.z+=b*(.12-cos(uT*.62)*.25); } else p.y+=sin(uT*.75-p.z*2.4)*.060*b*b; }
  else if(uKind<6.5){ float w=sin(uT*1.7+ph); if(k<8.5){ p.xz*=1.-.16*b*w-.05*w; p.y+=.05*w; } else { p.xz+=vec2(sin(uT*1.1+p.y*3.+ph),cos(uT*.9+p.y*2.6+ph))*.09*b; p.xz*=1.-.10*w; } }
  else { float a=p.z*2.4-uT*1.6+ph; p.x+=sin(a)*.10*b; }
  vO=p; vec4 w=M*vec4(p,1.); vP=w.xyz; vN=normalize(mat3(M)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;
const WATERY = `varying vec3 vP,vN,vC,vO; uniform float uT,uTop,uSunK,uLamp,uThick,uIce; uniform vec3 uDeep,uAb,uSd,uLd; ${FAST_NOISE}
float web(vec2 p,float t){ float v=0.; for(int i=0;i<2;i++){ float f=float(i); vec2 q=p*(1.+f*.63)+vec2(t*.11*(1.-f*2.),t*.07); vec2 w=vec2(gnoise(vec3(q*.55,t*.13+f*7.)),gnoise(vec3(q*.55+9.,t*.13+f*7.)))*1.7; float n=abs(gnoise(vec3(q*1.15+w,t*.22+f*3.))); v+=pow(max(1.-n*3.4,0.),4.); } return v; }
/** Sunlight at a depth: red goes first. */
vec3 sunAt(float y){ return exp(-uAb*max(uTop-y,0.)*1.15); }
vec3 far(vec3 d){ float u=smoothstep(-.9,1.,d.y); vec3 c=uDeep*mix(.30,2.0,u*u*u+.16*u)*mix(1.,.16,smoothstep(12.,95.,uTop-cameraPosition.y)*step(uTop,200.)); float s=max(dot(d,uSd),0.); return c+uSunK*uDeep*vec3(1.3,1.25,1.)*(pow(s,5.)*.9+pow(s,40.)*1.4)*sunAt(cameraPosition.y).g; }
vec3 lit(vec3 c,vec3 n,float shine){ vec3 v=cameraPosition-vP; float L=length(v); v/=L; vec3 o=vec3(0.);
  if(uSunK>0.){ vec3 s=sunAt(vP.y)*uSunK; float ca=web(vP.xz*.42+vP.y*uSd.xz/uSd.y*-.42,uT); float up=n.y*.5+.5; o+=c*s*(max(dot(n,uSd),0.)*(.40+1.9*ca*exp(-max(uTop-vP.y,0.)*.035)*(1.-uIce*.7))+.34*up)*1.9; o+=c*(uDeep+.10)*(.55+.9*up)*1.5; o+=shine*s*pow(max(dot(reflect(-uSd,n),v),0.),24.)*(.35+ca); }
  float cone=smoothstep(.66,.93,dot(-v,uLd)); vec3 lc=uLamp*vec3(1.,.95,.86)*cone*exp(-uAb*L*1.15)/(1.+L*L*.0042); o+=c*lc*max(dot(n,v),0.)*2.6+shine*lc*pow(max(dot(n,v),0.),30.); return o; }
vec3 murk(vec3 c){ vec3 d=vP-cameraPosition; float L=length(d); d/=L; vec3 t=exp(-(uAb*.55+uThick)*L); vec3 f=far(d); float cone=smoothstep(.70,.96,dot(d,uLd)); f+=uLamp*vec3(.022,.034,.040)*cone*(1.-exp(-L*.10)); return c*t+f*(1.-t); }`;
const spot = (v: THREE.Vector3) => {
  const o = new THREE.Object3D();
  o.position.copy(v);
  return o;
};
interface Mover {
  id: string;
  o: THREE.Object3D;
  far: number;
  move: (t: number, dt: number) => void;
}
interface School {
  m: THREE.InstancedMesh;
  n: number;
  c: (t: number, o: THREE.Vector3) => void;
  off: Float32Array;
  size: number;
  spread: V3;
  speed: number;
  tight: number;
  was: Float32Array;
}
/** Swim at famous places in the sea of the Earth, between animals built after the real ones. */
export class Ocean implements Play {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(66, 1, 0.06, 420);
  exposure = 1;
  bloom = 0.42;
  overlay = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  sea: Sea = 'reef';
  pos = V();
  vel = V();
  yaw = 0;
  pitch = 0;
  private yawT = 0;
  private pitchT = 0;
  lamp = false;
  found = new Set<string>();
  private ui: PlayUi | null = null;
  private rooms = new Map<
    Sea,
    {
      g: THREE.Group;
      movers: Mover[];
      schools: School[];
      floor: (x: number, z: number) => number;
      hits: (p: THREE.Vector3) => void;
    }
  >();
  private near3: Mover | null = null;
  private side = false;
  private u = {
    uT: { value: 0 },
    uTop: { value: 14 },
    uSunK: { value: 1 },
    uLamp: { value: 0 },
    uThick: { value: 0.03 },
    uIce: { value: 0 },
    uDeep: { value: V() },
    uAb: { value: V() },
    uSd: { value: V(0.36, 0.86, -0.36).normalize() },
    uLd: { value: V(0, 0, -1) },
    uBend: { value: 0 },
    tNz: { value: null as THREE.Texture | null },
  };
  private top!: THREE.Mesh;
  private rays!: THREE.InstancedMesh;
  private snow!: THREE.Points;
  private bub!: THREE.Points;
  private bubs: { p: THREE.Vector3; s: number }[] = [];
  private breath = 0;
  private made = false;
  pxl = 1;
  constructor(private r: THREE.WebGLRenderer) {}
  set px(v: number) {
    this.pxl = v;
  }
  get place() {
    return SEAS[this.sea];
  }
  private mat(frag: string, kind = 0, o: THREE.ShaderMaterialParameters & { key?: string } = {}) {
    return new THREE.ShaderMaterial({
      uniforms: { ...this.u, uKind: { value: kind } },
      vertexShader: VERT,
      fragmentShader: `${WATERY} void main(){ vec3 n=normalize(vN); vec3 V0=normalize(cameraPosition-vP); if(dot(n,V0)<0.) n=-n; vec3 c=vC; float sh=.0; vec3 e=vec3(0.); ${frag} gl_FragColor=vec4(max(murk(lit(c,n,sh)+e),0.),1.); }`,
      side: THREE.DoubleSide,
      ...o,
    });
  }
  /** Bumps from noise, so that nothing looks smooth. */
  private static BUMP = (f: string, k: string) =>
    `{ vec3 q=vP*${f}; float a=fbm(q,3); n=normalize(n-(vec3(fbm(q+vec3(.12,0.,0.),3),fbm(q+vec3(0.,.12,0.),3),fbm(q+vec3(0.,0.,.12),3))-a)*${k}); }`;
  async warm() {
    if (!this.made) {
      this.made = true;
      this.u.tNz.value = noiseVolume(this.r);
      this.common();
    }
    this.room(this.sea);
    await this.r.compileAsync(this.scene, this.camera).catch(() => {});
  }
  private common() {
    // The surface from below: a bright round window, and outside of it a mirror
    this.top = new THREE.Mesh(
      new THREE.CircleGeometry(400, 64).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { ...this.u, uKind: { value: 0 } },
        side: THREE.DoubleSide,
        vertexShader:
          'varying vec3 vP,vN,vC,vO; void main(){ vN=vec3(0.,-1.,0.); vC=vO=vec3(1.); vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: `${WATERY} void main(){ vec3 d=normalize(vP-cameraPosition); vec2 q=vP.xz; vec3 c;
      if(uIce>.5){ float a=fbm(vec3(q*.13,1.),5), b=fbm(vec3(q*.9,2.),4), cr=exp(-pow(fbm(vec3(q*.045,7.),5)/.018,2.)), cr2=exp(-pow(fbm(vec3(q*.17+5.,3.),4)/.022,2.)); vec3 N=normalize(vec3(b*.5+a*.4,-1.,fbm(vec3(q*.9+7.,2.),4)*.5)); c=mix(vec3(.10,.34,.44),vec3(.34,.72,.78),smoothstep(-.3,.45,a+b*.35))*(.75+.4*max(dot(N,-d),0.)); c+=vec3(.75,1.,.96)*cr*1.6+vec3(.3,.7,.75)*cr2*.35; float hole=smoothstep(3.4,2.2,length(q-vec2(5.,-13.))+b*1.6); c=mix(c,vec3(1.4,1.7,1.7),hole); c*=uSunK; }
      else { float s=.0; vec2 g=vec2(0.); for(int i=0;i<4;i++){ float f=.10*pow(1.9,float(i)); vec2 p1=q*f+uT*vec2(.16,.10)*(1.+float(i)*.5); g+=vec2(gnoise(vec3(p1,uT*.20+float(i)*5.)),gnoise(vec3(p1+17.,uT*.20+float(i)*5.)))*.36; } vec3 N=normalize(vec3(g.x*.62,-1.,g.y*.62)); float ci=dot(-d,N); vec3 rf=refract(d,N,1.333); float w=length(rf)<.1?0.:smoothstep(.0,.35,abs(dot(rf,N))); vec3 sky=mix(vec3(.62,.86,1.),vec3(.30,.56,.95),clamp(-dot(rf,N),0.,1.))*1.25; float sn=max(dot(rf,normalize(vec3(.46,.77,-.46))),0.); sky+=vec3(1.,.95,.82)*(pow(sn,30.)*1.3+pow(sn,700.)*40.); vec3 mr=far(reflect(d,N))*.9; c=mix(mr,sky*vec3(.75,1.,1.),w)*uSunK*.9; }
      gl_FragColor=vec4(max(murk(c),0.),1.); }`,
      }),
    );
    this.top.frustumCulled = false;
    this.scene.add(this.top);
    {
      const b = new THREE.Mesh(
        new THREE.SphereGeometry(300, 32, 20),
        new THREE.ShaderMaterial({
          uniforms: this.u,
          side: THREE.BackSide,
          depthWrite: false,
          depthTest: false,
          vertexShader:
            'varying vec3 vP,vN,vC,vO; void main(){ vN=vC=vO=vec3(0.); vP=position+cameraPosition; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }',
          fragmentShader: `${WATERY} void main(){ gl_FragColor=vec4(max(murk(vec3(0.)),0.),1.); }`,
        }),
      );
      b.renderOrder = -20;
      b.frustumCulled = false;
      this.scene.add(b);
    }
    // Shafts of light
    {
      const n = 26,
        g = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0),
        m = (this.rays = new THREE.InstancedMesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: this.u,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            vertexShader: `attribute vec4 a; varying vec2 vU; varying float vA,vL; uniform float uTop,uT; uniform vec3 uSd; void main(){ vec2 o=cameraPosition.xz+(fract(a.xy-cameraPosition.xz/56.)-.5)*56.; vec3 dn=-uSd; vec3 top=vec3(o.x,uTop,o.y)-dn*0.; vec3 to=normalize(cameraPosition-top); vec3 s=normalize(cross(dn,cameraPosition-top)); float L=34.; vec3 p=top+dn*(-position.y*L)+s*position.x*(1.2+a.z*3.4); vU=vec2(position.x*2.,-position.y); float D=length(cross(cameraPosition-top,dn)); vA=(.35+.65*sin(uT*(.35+a.w*.5)+a.w*40.))*smoothstep(1.5,6.,D)*smoothstep(28.,15.,D); vL=a.w; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
            fragmentShader: `varying vec2 vU; varying float vA,vL; uniform vec3 uDeep; uniform float uSunK,uT,uIce; ${FAST_NOISE} void main(){ float st=.55+.75*gnoise(vec3(vU.x*2.6+vL*30.,vL*9.,uT*.25)); float a=(1.-vU.x*vU.x)*(1.-vU.x*vU.x)*max(vA,0.)*exp(-vU.y*2.6)*smoothstep(0.,.05,vU.y)*max(st,0.); gl_FragColor=vec4((uDeep*1.2+vec3(.05,.09,.08))*a*uSunK*(1.-uIce*.75)*.62,1.); }`,
          }),
          n,
        ));
      const A = new Float32Array(n * 4);
      for (let i = 0; i < n * 4; i++) A[i] = Math.random();
      g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4));
      m.frustumCulled = false;
      m.renderOrder = 8;
      this.scene.add(m);
    }
    // Specks that drift by, and your own bubbles
    {
      const n = 1300,
        p = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i++) p[i] = Math.random() * 30;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.snow = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uPx: { value: 1 } },
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          vertexShader: `uniform float uT,uPx,uLamp,uSunK; uniform vec3 uLd; varying float vA; void main(){ vec3 q=position+vec3(sin(uT*.13+position.y)*.5,-uT*.05,cos(uT*.11+position.x)*.5); vec3 p=cameraPosition+mod(q-cameraPosition,30.)-15.; vec3 d=p-cameraPosition; float L=length(d); float c=smoothstep(.72,.95,dot(d/L,uLd)); vA=(uSunK*.10+uLamp*c*.5/(1.+L*.25))*smoothstep(15.,7.,L)*smoothstep(.3,1.2,L); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize=uPx*clamp(24./L,1.4,7.); }`,
          fragmentShader: `varying float vA; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; gl_FragColor=vec4(vec3(.75,.95,1.)*vA*(1.-r),1.); }`,
        }),
      );
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
    }
    {
      const n = 90,
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      g.setAttribute('s', new THREE.BufferAttribute(new Float32Array(n), 1));
      for (let i = 0; i < n; i++) this.bubs.push({ p: V(0, 1e4, 0), s: 0 });
      this.bub = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...this.u, uPx: { value: 1 } },
          transparent: true,
          depthWrite: false,
          vertexShader:
            'attribute float s; uniform float uPx; varying float vL; void main(){ vec4 p=viewMatrix*vec4(position,1.); vL=-p.z; gl_Position=projectionMatrix*p; gl_PointSize=clamp(uPx*s*620./max(-p.z,.2),0.,90.); }',
          fragmentShader:
            'varying float vL; uniform vec3 uDeep; uniform float uSunK,uLamp; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.) discard; float rim=smoothstep(.45,1.,r); float hi=smoothstep(.10,.0,length(q-vec2(-.35,-.4)))+.6*smoothstep(.2,.0,length(q-vec2(.3,.45))); vec3 c=uDeep*1.6+vec3(.5,.75,.8)*(rim*.5+hi)*(uSunK*.8+uLamp*.3); gl_FragColor=vec4(c,(rim*.55+hi*.8+.05)*exp(-vL*.05)); }',
        }),
      );
      this.bub.frustumCulled = false;
      this.bub.renderOrder = 9;
      this.scene.add(this.bub);
    }
  }
  /** Sets one shape down many times, each with its own tint. */
  private many(
    g: THREE.BufferGeometry,
    m: THREE.Material,
    at: { p: THREE.Vector3; s: number | V3; r?: V3; c: V3 }[],
  ) {
    const q = g.clone(),
      n = at.length,
      T = new Float32Array(n * 4),
      im = new THREE.InstancedMesh(q, m, n),
      M = new THREE.Matrix4(),
      Q = new THREE.Quaternion(),
      E = new THREE.Euler();
    at.forEach((a, i) => {
      M.compose(
        a.p,
        Q.setFromEuler(E.set(...(a.r ?? [0, i * 2.4, 0]), 'YXZ')),
        typeof a.s === 'number' ? V(a.s, a.s, a.s) : V(...a.s),
      );
      im.setMatrixAt(i, M);
      T.set([...a.c, (i * 0.618) % 1], i * 4);
    });
    q.setAttribute('tint', new THREE.InstancedBufferAttribute(T, 4));
    im.frustumCulled = false;
    return im;
  }
  private school(
    g: THREE.Group,
    k: Fish,
    n: number,
    size: number,
    c: School['c'],
    spread: V3,
    speed = 1,
    tight = 1,
  ): School {
    const off = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283,
        y = Math.random() * 2 - 1,
        q = Math.sqrt(1 - y * y),
        R = Math.cbrt(Math.random());
      off.set([Math.cos(a) * q * R, y * R, Math.sin(a) * q * R, Math.random()], i * 4);
    }
    const m = this.many(
      fish(k),
      this.mat(k === 'sardine' || k === 'jack' ? 'sh=1.6;' : 'sh=.35;', 1),
      Array.from({ length: n }, () => ({
        p: V(),
        s: size,
        c: [0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.3] as V3,
      })),
    );
    g.add(m);
    return { m, n, c, off, size, spread, speed, tight, was: new Float32Array(n * 3).fill(1e6) };
  }
  private swim(s: School, t: number, dt: number) {
    const M = new THREE.Matrix4(),
      P = V(),
      D = V(),
      C = V(),
      Q = new THREE.Quaternion(),
      Z = V(0, 0, 1),
      S = V(s.size, s.size, s.size),
      E = new THREE.Euler();
    for (let i = 0; i < s.n; i++) {
      const o = i * 4,
        lag = (s.off[o] + s.off[o + 2]) * 0.5 * s.tight + s.off[o + 3] * 0.3,
        a = t * (0.25 + s.off[o + 3] * 0.2) * s.speed + s.off[o + 3] * 20;
      s.c(t * s.speed - lag, C);
      P.set(
        C.x + s.off[o] * s.spread[0] + Math.sin(a) * 0.35 * s.spread[0] * 0.3,
        C.y + s.off[o + 1] * s.spread[1] + Math.sin(a * 1.3) * 0.12 * s.spread[1],
        C.z + s.off[o + 2] * s.spread[2] + Math.cos(a) * 0.35 * s.spread[2] * 0.3,
      );
      const f = P.distanceTo(this.pos);
      if (f < 2.6) P.addScaledVector(D.copy(P).sub(this.pos).normalize(), (2.6 - f) * 0.9);
      const w = i * 3;
      D.set(P.x - s.was[w], P.y - s.was[w + 1], P.z - s.was[w + 2]);
      s.was.set([P.x, P.y, P.z], w);
      if (dt <= 0 || D.lengthSq() > 4 || D.lengthSq() < 1e-9) {
        s.c(t * s.speed - lag + 0.05, D);
        D.sub(C);
      }
      D.y *= 0.6;
      Q.setFromEuler(
        E.set(Math.asin(clamp(D.y / (D.length() || 1), -1, 1)), Math.atan2(-D.x, -D.z), 0, 'YXZ'),
      );
      void Z;
      M.compose(P, Q, S);
      s.m.setMatrixAt(i, M);
    }
    s.m.instanceMatrix.needsUpdate = true;
  }
  /** An animal that swims along a closed way. */
  private roam(
    g: THREE.Group,
    id: string,
    geo: THREE.BufferGeometry,
    m: THREE.Material,
    size: number,
    way: (t: number, o: THREE.Vector3) => void,
    far: number,
    bank = 1,
  ): Mover {
    const o = new THREE.Mesh(geo, m);
    o.scale.setScalar(size);
    o.frustumCulled = false;
    g.add(o);
    const a = V(),
      b = V(),
      c = V();
    let roll = 0;
    return {
      id,
      o,
      far,
      move: (t, dt) => {
        way(t, a);
        way(t + 0.25, b);
        way(t + 0.9, c);
        o.position.copy(a);
        const d = b.clone().sub(a),
          y = Math.atan2(-d.x, -d.z),
          e = c.sub(b);
        let tr = Math.atan2(-e.x, -e.z) - y;
        tr -= Math.round(tr / 6.28319) * 6.28319;
        roll += (clamp(tr * 0.9, -0.7, 0.7) * bank - roll) * (1 - Math.exp(-dt * 1.5));
        o.rotation.set(Math.atan2(d.y, Math.hypot(d.x, d.z)), y, roll, 'YXZ');
      },
    };
  }
  private room(id: Sea) {
    let R = this.rooms.get(id);
    if (R) return R;
    const g = new THREE.Group(),
      movers: Mover[] = [],
      schools: School[] = [],
      rnd = (() => {
        let a = 77 + id.length * 31 + id.charCodeAt(0);
        return () => {
          a = (a * 16807) % 2147483647;
          return a / 2147483647;
        };
      })();
    let floor: (x: number, z: number) => number = () => -1e5,
      hits: (p: THREE.Vector3) => void = () => {};
    const n2 = (x: number, z: number) =>
        Math.sin(x * 0.11 + 1.3 * Math.sin(z * 0.07)) * Math.cos(z * 0.1 + 1.1 * Math.sin(x * 0.06 + 1)),
      SAND = `float a=fbm(vP*.5,4), rp=sin(vP.x*5.+fbm(vP*vec3(.5,.0,.5),3)*9.); c=mix(vec3(.62,.54,.40),vec3(.86,.79,.62),smoothstep(-.4,.4,a)); n=normalize(n+vec3(rp*.13,0.,fbm(vP*4.,3)*.25)); c*=.92+.12*rp;`,
      ROCK = `float a=fbm(vP*.7,5), b=fbm(vP*3.3,4); c=mix(vec3(.16,.13,.12),vec3(.42,.36,.29),smoothstep(-.35,.4,a+b*.5)); ${Ocean.BUMP('2.1', '1.6')}`;
    const land = (size: number, seg: number, mat: THREE.Material) => {
      const p = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2),
        P = p.attributes.position;
      for (let i = 0; i < P.count; i++) P.setY(i, floor(P.getX(i), P.getZ(i)));
      p.computeVertexNormals();
      const m = new THREE.Mesh(dye(p, [1, 1, 1]), mat);
      m.frustumCulled = false;
      g.add(m);
      return m;
    };
    const put = (n: number, ok: (x: number, z: number) => boolean, R0: number) => {
      const l: THREE.Vector3[] = [];
      for (let i = 0; i < n * 5 && l.length < n; i++) {
        const a = rnd() * 6.283,
          r = Math.sqrt(rnd()) * R0,
          x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        if (ok(x, z)) l.push(V(x, floor(x, z), z));
      }
      return l;
    };
    if (id === 'reef') {
      // Two walls of coral with a lane of sand between them, and towers here and there
      const lane = (x: number, z: number) => Math.abs(x - 7 * Math.sin(z * 0.06) - 2 * Math.sin(z * 0.17));
      floor = (x, z) => {
        const d = lane(x, z),
          w = smoothstep(d, 4.5, 11),
          tw = Math.max(
            0,
            ...[
              [-3, -14, 3.2, 6.5],
              [9, 4, 2.6, 5],
              [-12, 12, 3, 3],
              [14, -26, 4, 4],
              [2, -38, 3.6, 7],
            ].map(([a, b, r, t]) => t * smoothstep(-Math.hypot(x - a, z - b), -r * 1.7, -r * 0.5)),
          );
        return (
          w * (5.2 + n2(x * 1.6, z * 1.6) * 2.0) +
          tw * (1 - w * 0.6) +
          n2(x * 2.6, z * 2.6) * 0.5 * (0.2 + w) +
          0.22 * Math.sin(x * 1.3) * Math.sin(z * 1.1) * w -
          0.2
        );
      };
      land(
        170,
        260,
        this.mat(
          `float hard=smoothstep(.25,.7,1.-n.y)+smoothstep(.5,1.6,vP.y); hard=clamp(hard,0.,1.); vec3 c0; { ${SAND} c0=c; } vec3 n0=n; { ${ROCK} float al=fbm(vP*1.3+4.,4), pk=fbm(vP*2.3+9.,3); c=mix(c,vec3(.45,.24,.30),smoothstep(.05,.35,al)*.7); c=mix(c,vec3(.52,.42,.16),smoothstep(.1,.4,pk)*.6); c=mix(c,vec3(.16,.30,.20),smoothstep(.15,.45,fbm(vP*.9+20.,3))*.6); } c=mix(c0,c,hard); n=normalize(mix(n0,n,hard)); c=mix(c,pow(max(c,0.),vec3(1.5))*1.3,hard);`,
        ),
      );
      const hard = (x: number, z: number) => floor(x, z) > 1.1,
        C = this.mat(
          `c=pow(max(c,0.),vec3(1.7))*1.25; c*=.82+.5*fbm(vP*5.,3); ${Ocean.BUMP('9.', '.5')} e=c*uDeep*.25;`,
        ),
        PAL: V3[] = [
          [0.85, 0.42, 0.52],
          [0.92, 0.62, 0.22],
          [0.52, 0.42, 0.85],
          [0.35, 0.62, 0.42],
          [0.9, 0.8, 0.52],
          [0.32, 0.45, 0.88],
          [0.95, 0.36, 0.28],
          [0.75, 0.62, 0.5],
        ],
        col = (l: number[]) => {
          const c = PAL[l[Math.floor(rnd() * l.length)]],
            k = 0.8 + rnd() * 0.35;
          return c.map((v) => v * k) as V3;
        };
      const add = (
        k: Parameters<typeof coral>[0],
        n: number,
        a: number,
        b: number,
        pal: number[],
        f: (x: number, z: number) => boolean = hard,
        sink = 0.03,
      ) => {
        for (const s of [1, 2])
          g.add(
            this.many(
              coral(k, s),
              C,
              put(Math.ceil(n / 2), f, 40)
                .map((p) => {
                  p.y -= sink;
                  const e = 0.8,
                    sx = floor(p.x + e, p.z) - floor(p.x - e, p.z),
                    sz = floor(p.x, p.z + e) - floor(p.x, p.z - e);
                  return {
                    p,
                    s: a + (b - a) * rnd() ** 1.6,
                    r: [clamp(-sz * -0.22, -0.6, 0.6), 0, clamp(-sx * 0.22, -0.6, 0.6)] as V3,
                    c: col(pal),
                  };
                })
                .map((o, i) => ({ ...o, r: [o.r[0], i * 2.4, o.r[2]] as V3 })),
            ),
          );
      };
      add('horn', 900, 0.7, 2.0, [1, 2, 4, 5, 7]);
      add('table', 260, 0.8, 2.2, [4, 7, 3, 2], hard, 0.0);
      add('brain', 300, 0.6, 2.2, [3, 4, 7, 1], hard, 0.1);
      add('fan', 200, 1.0, 2.6, [0, 2, 6, 1]);
      add('tubes', 220, 0.7, 1.7, [1, 5, 2, 4]);
      add('finger', 900, 0.5, 1.4, [0, 1, 3, 6, 2]);
      add('anemone', 60, 0.8, 1.5, [4, 0, 7], (x, z) => floor(x, z) > 0.6 && floor(x, z) < 4.6);
      schools.push(
        this.school(
          g,
          'anthias',
          260,
          0.13,
          (t, o) =>
            o.set(
              -3 + Math.sin(t * 0.13) * 1.6,
              7.4 + Math.sin(t * 0.2) * 0.5,
              -13 + Math.cos(t * 0.13) * 1.8,
            ),
          [4.2, 1.7, 4.2],
        ),
        this.school(
          g,
          'anthias',
          160,
          0.12,
          (t, o) => o.set(9 + Math.sin(t * 0.15) * 1.2, 6.0, 4 + Math.cos(t * 0.15) * 1.2),
          [3.2, 1.3, 3.2],
        ),
        this.school(
          g,
          'tang',
          46,
          0.26,
          (t, o) => o.set(Math.sin(t * 0.1) * 9, 5.4 + Math.sin(t * 0.17) * 0.8, -4 + Math.cos(t * 0.1) * 13),
          [2.4, 1.0, 2.4],
        ),
        this.school(
          g,
          'butterfly',
          22,
          0.2,
          (t, o) =>
            o.set(4 + Math.sin(t * 0.08) * 6, 3.6 + Math.sin(t * 0.2) * 0.4, 5 + Math.sin(t * 0.16) * 7),
          [3, 0.8, 3],
        ),
        this.school(
          g,
          'jack',
          150,
          0.42,
          (t, o) => o.set(Math.sin(t * 0.09) * 17, 10.0, -16 + Math.cos(t * 0.09) * 15),
          [3.4, 1.5, 3.4],
          1.2,
        ),
        this.school(
          g,
          'clown',
          7,
          0.1,
          (t, o) => {
            const a = Math.sin(t * 0.9) * 0.3;
            o.set(a, 0, Math.cos(t * 0.7) * 0.3);
          },
          [0.35, 0.18, 0.35],
          1,
        ),
      );
      {
        const an =
          put(
            1,
            (x, z) => floor(x, z) > 1.1 && floor(x, z) < 2.6 && z > 2 && z < 12 && Math.abs(x) < 9,
            12,
          )[0] ?? V(4, floor(4, 8), 8);
        g.add(this.many(coral('anemone', 4), C, [{ p: an, s: 1.7, c: [0.95, 0.75, 0.85] }]));
        const s = schools[schools.length - 1],
          c0 = s.c;
        s.c = (t, o) => {
          c0(t, o);
          o.add(an);
          o.y += 0.72;
        };
        movers.push({ id: 'clown', o: spot(an), far: 3.2, move: () => {} });
      }
      movers.push(
        this.roam(
          g,
          'turtle',
          turtle(),
          this.mat('sh=.25;', 3),
          1.15,
          (t, o) =>
            o.set(3 + Math.sin(t * 0.075) * 8, 6.2 + Math.sin(t * 0.11) * 1.6, 3 + Math.cos(t * 0.075) * 10),
          9,
        ),
        this.roam(
          g,
          'turtle',
          turtle(),
          this.mat('sh=.25;', 3),
          0.8,
          (t, o) =>
            o.set(
              -8 + Math.sin(t * -0.06 + 2) * 13,
              8.6 + Math.sin(t * 0.13) * 1,
              -20 + Math.cos(t * -0.06 + 2) * 12,
            ),
          9,
        ),
        this.roam(
          g,
          'manta',
          manta(),
          this.mat('sh=.3;', 4),
          1.9,
          (t, o) =>
            o.set(Math.sin(t * 0.055) * 20, 9.6 + Math.sin(t * 0.09) * 1.4, -12 + Math.sin(t * 0.11) * 16),
          13,
        ),
        this.roam(
          g,
          'shark',
          shark(),
          this.mat('sh=.5;', 2),
          1.7,
          (t, o) => {
            const a = -t * 0.12;
            o.set(
              Math.sin(a) * 6 + 7 * Math.sin(-12 * 0.06),
              1.9 + Math.sin(t * 0.2) * 0.5,
              -10 + Math.cos(a) * 21,
            );
          },
          10,
        ),
        this.roam(
          g,
          'shark',
          shark(),
          this.mat('sh=.5;', 2),
          1.5,
          (t, o) => {
            const a = t * 0.1 + 3;
            o.set(Math.sin(a) * 15, 7.4, -20 + Math.cos(a) * 14);
          },
          10,
        ),
      );
      movers.push({ id: 'corals', o: spot(V(9, 5, 4)), far: 6, move: () => {} });
    } else if (id === 'whales') {
      const W = whale(),
        m = this.mat('sh=.35; c*=.9+.35*fbm(vO*22.,3);', 5),
        way = (a: number, y: number, r: number) => (t: number, o: THREE.Vector3) =>
          o.set(
            Math.sin(t * 0.032 + a) * r,
            y + Math.sin(t * 0.06 + a) * 2.2,
            -4 + Math.cos(t * 0.032 + a) * r * 0.8,
          );
      movers.push(
        this.roam(g, 'whale', W, m, 14, way(0, 5, 17), 17, 0.5),
        this.roam(
          g,
          'calf',
          W,
          m,
          5.2,
          (t, o) => {
            way(0.02, 0, 17)(t, o);
            o.y = 9 + Math.sin(t * 0.11) * 2.4 + Math.sin(t * 0.06) * 1.6;
            o.x *= 0.86;
            o.z = -4 + (o.z + 4) * 0.84;
          },
          11,
          0.8,
        ),
        this.roam(
          g,
          'song',
          W,
          m,
          13,
          (t, o) =>
            o.set(26 + Math.sin(t * 0.02) * 12, -22 + Math.sin(t * 0.04) * 4, -34 + Math.cos(t * 0.02) * 12),
          30,
          0.4,
        ),
      );
      schools.push(
        this.school(
          g,
          'jack',
          120,
          0.5,
          (t, o) => o.set(-24 + Math.sin(t * 0.1) * 8, 6, -22 + Math.cos(t * 0.1) * 8),
          [4, 2, 4],
          1.1,
        ),
      );
    } else if (id === 'kelp') {
      floor = (x, z) => n2(x * 1.4, z * 1.4) * 1.5 + n2(x * 4, z * 4) * 0.35;
      land(
        150,
        190,
        this.mat(
          `${ROCK} float s=smoothstep(.93,.99,vN.y); vec3 r0=c, rn=n, rs, ns; n=normalize(vN); { ${SAND} rs=c; ns=n; } c=mix(mix(r0,vec3(.34,.16,.17),smoothstep(.0,.3,fbm(vP*1.7+3.,4))*.8),rs*.75,s); n=normalize(mix(rn,ns,s));`,
        ),
      );
      const L = this.mat(
          'sh=.4; { float th=pow(max(dot(-V0,uSd),0.),2.); e=c*sunAt(vP.y)*uSunK*(.25+1.7*th); }',
          0,
        ),
        clear = (x: number, z: number) =>
          Math.hypot(x, z - 15) > 3.4 && Math.abs(x + 3 * Math.sin(z * 0.12)) > 2.6;
      [19, 21.5, 24].forEach((t, i) =>
        g.add(
          this.many(
            kelp(t, i + 3),
            L,
            put(120, clear, 46).map((p) => ({
              p,
              s: [1, (this.place.top + 0.4 - p.y + (i === 2 ? 0 : 0)) / t, 1] as V3,
              c: [0.8 + rnd() * 0.4, 0.85 + rnd() * 0.3, 0.8] as V3,
            })),
          ),
        ),
      );
      const ur: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.28, 12, 8)];
      for (let i = 0; i < 70; i++) {
        const y = 1 - (i / 70) * 1.5,
          a = i * 2.4,
          q = Math.sqrt(1 - y * y),
          c = new THREE.ConeGeometry(0.02, 0.55, 4).translate(0, 0.42, 0);
        c.applyQuaternion(
          new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(Math.cos(a) * q, y, Math.sin(a) * q)),
        );
        ur.push(c);
      }
      const U = join(ur.map((q) => dye(q, [1, 1, 1])));
      g.add(
        this.many(
          U,
          this.mat('sh=.4;'),
          put(120, () => true, 46).map((p) => ({
            p: p.add(V(0, 0.05, 0)),
            s: 0.22 + rnd() * 0.16,
            c: rnd() > 0.4 ? [0.26, 0.05, 0.24] : [0.42, 0.06, 0.05],
          })),
        ),
      );
      g.add(
        this.many(
          coral('anemone', 9),
          this.mat('e=c*uDeep*.2;'),
          put(60, () => true, 46).map((p) => ({
            p,
            s: 0.5 + rnd() * 0.7,
            c: rnd() > 0.5 ? [0.95, 0.9, 0.95] : [0.75, 0.35, 0.2],
          })),
        ),
      );
      schools.push(
        this.school(
          g,
          'sardine',
          640,
          0.24,
          (t, o) =>
            o.set(Math.sin(t * 0.14) * 7, 10.5 + Math.sin(t * 0.11) * 2.2, -6 + Math.cos(t * 0.14) * 8),
          [3.6, 2.6, 3.6],
          1.5,
          4,
        ),
        this.school(
          g,
          'garibaldi',
          12,
          0.32,
          (t, o) => o.set(Math.sin(t * 0.07) * 6, 2.2 + Math.sin(t * 0.2) * 0.5, 6 + Math.cos(t * 0.07) * 6),
          [5, 0.9, 5],
        ),
        this.school(
          g,
          'rock',
          26,
          0.42,
          (t, o) => o.set(Math.sin(t * 0.03) * 5, 3.4, -4 + Math.cos(t * 0.03) * 6),
          [9, 1.8, 9],
          0.5,
        ),
      );
      movers.push(
        { id: 'kelp', o: spot(V(4, 8, 7)), far: 7, move: () => {} },
        {
          id: 'sardine',
          o: new THREE.Object3D(),
          far: 8,
          move(t) {
            this.o.position.set(Math.sin(t * 0.21) * 7, 10.5, -6 + Math.cos(t * 0.21) * 8);
          },
        },
        {
          id: 'garibaldi',
          o: new THREE.Object3D(),
          far: 6,
          move(t) {
            this.o.position.set(Math.sin(t * 0.07) * 6, 2.2, 6 + Math.cos(t * 0.07) * 6);
          },
        },
      );
    } else if (id === 'hole') {
      // A round shaft with a ledge at 40 metres and dripstones under it
      const rad = (y: number, a: number) => {
        const d = -y;
        return (
          25 +
          Math.sin(a * 5) * 1.2 +
          Math.sin(a * 11 + y * 0.1) * 0.8 +
          n2(Math.cos(a) * 60, y * 2.4) * 1.6 +
          11 * smoothstep(d, 34, 40) * (1 - smoothstep(d, 52, 74)) -
          1.5 * smoothstep(d, 26, 33.8) * (1 - smoothstep(d, 34, 36))
        );
      };
      {
        const P: number[] = [],
          I: number[] = [],
          na = 220,
          ny = 170;
        for (let j = 0; j <= ny; j++)
          for (let i = 0; i <= na; i++) {
            const y = 1.5 - (j / ny) * 116,
              a = (i / na) * 6.28319,
              r = rad(y, a);
            P.push(Math.cos(a) * r, y, Math.sin(a) * r);
            if (i && j) {
              const o = j * (na + 1) + i,
                u = o - na - 1;
              I.push(o, o - 1, u, u, o - 1, u - 1);
            }
          }
        const w = new THREE.BufferGeometry();
        w.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        w.setIndex(I);
        w.computeVertexNormals();
        const m = new THREE.Mesh(
          dye(w, [1, 1, 1]),
          this.mat(
            `${ROCK} c*=1.35; c=mix(c,vec3(.30,.42,.22),smoothstep(-26.,2.,vP.y)*smoothstep(-.1,.3,fbm(vP*.9+4.,4))*.8);`,
          ),
        );
        m.frustumCulled = false;
        g.add(m);
      }
      {
        const rim = new THREE.RingGeometry(24, 140, 160, 22).rotateX(-Math.PI / 2),
          P = rim.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const x = P.getX(i),
            z = P.getZ(i),
            r = Math.hypot(x, z);
          P.setY(i, 1.5 + 1.3 * smoothstep(r, 25, 37) + n2(x, z) * 0.6);
        }
        rim.computeVertexNormals();
        const m = new THREE.Mesh(dye(rim, [1, 1, 1]), this.mat(SAND));
        m.frustumCulled = false;
        g.add(m);
      }
      const drip = (() => {
        const g0 = new THREE.LatheGeometry(
          Array.from({ length: 22 }, (_, i) => {
            const f = i / 21;
            return new THREE.Vector2(0.4 * (1 - f) ** 0.7 * (1 + 0.1 * Math.sin(f * 40)) + 0.012, -f * 5);
          }),
          18,
        );
        const P = g0.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i),
            a = Math.atan2(P.getZ(i), P.getX(i)),
            k = 1 + 0.12 * Math.sin(a * 5 + y);
          P.setX(i, P.getX(i) * k);
          P.setZ(i, P.getZ(i) * k);
        }
        g0.computeVertexNormals();
        return dye(g0, [1, 1, 1]);
      })();
      g.add(
        this.many(
          drip,
          this.mat(`${ROCK} c*=1.6;`),
          Array.from({ length: 170 }, () => {
            const a = rnd() * 6.283,
              r = 25 + rnd() * 9,
              s = 0.45 + rnd() ** 2 * 1.9;
            return {
              p: V(Math.cos(a) * r, -36.5 - (r - 25) * 0.32, Math.sin(a) * r),
              s: [s, s * (0.7 + rnd() * 0.9), s] as V3,
              c: [1, 1, 1] as V3,
            };
          }),
        ),
      );
      g.add(
        this.many(
          coral('horn', 1),
          this.mat('c*=.8;'),
          Array.from({ length: 120 }, () => {
            const a = rnd() * 6.283,
              r = 24.5 + rnd() * 9;
            return {
              p: V(Math.cos(a) * r, 1.4 + 1.1 * smoothstep(r, 25, 37), Math.sin(a) * r),
              s: 0.7 + rnd() * 1.2,
              c: [0.75, 0.62, 0.35] as V3,
            };
          }),
        ),
      );
      hits = (p) => {
        const r = Math.hypot(p.x, p.z),
          a = Math.atan2(p.z, p.x),
          R1 = rad(p.y, a) - 1.4;
        if (p.y < 2.2 && r > R1) {
          p.x *= R1 / r;
          p.z *= R1 / r;
        }
      };
      for (let i = 0; i < 3; i++)
        movers.push(
          this.roam(
            g,
            'shark',
            shark(),
            this.mat('sh=.4;', 2),
            2.1,
            (t, o) => {
              const a = t * (0.06 + i * 0.012) + i * 2.2;
              o.set(
                Math.sin(a) * (17 - i * 4),
                [-28, -40, -14][i] + Math.sin(t * 0.09 + i) * 3,
                Math.cos(a) * (17 - i * 4),
              );
            },
            12,
          ),
        );
      movers.push(
        {
          id: 'stone',
          o: new THREE.Object3D(),
          far: 13,
          move: () => {
            movers[3].o.position.set(this.pos.x, -40, this.pos.z).setLength(31);
            movers[3].o.position.y = -40;
          },
        },
        {
          id: 'deep',
          o: new THREE.Object3D(),
          far: 9,
          move: () => {
            movers[4].o.position.set(this.pos.x, -88, this.pos.z);
          },
        },
      );
      schools.push(
        this.school(
          g,
          'jack',
          90,
          0.4,
          (t, o) => o.set(Math.sin(t * 0.1) * 16, -6, Math.cos(t * 0.1) * 16),
          [3, 2, 3],
          1.1,
        ),
      );
      {
        const fog = new THREE.Mesh(
          dye(new THREE.CircleGeometry(60, 40).rotateX(-Math.PI / 2), [1, 1, 1]),
          this.mat('float a=fbm(vec3(vP.xz*.07,uT*.02),4); c=vec3(0.); e=vec3(.10,.17,.16)*(.6+a)*.16;'),
        );
        fog.position.y = -92;
        g.add(fog);
      }
    } else if (id === 'ice') {
      floor = (x, z) => n2(x, z) * 1.6 + n2(x * 3.3, z * 3.3) * 0.3;
      land(170, 180, this.mat(`${ROCK} float s=smoothstep(.90,.99,vN.y); c=mix(c,vec3(.20,.21,.19),s*.8);`));
      const br = (() => {
        const g0 = new THREE.CylinderGeometry(0.07, 0.42, 1, 14, 24, true)
            .rotateX(Math.PI)
            .translate(0, -0.5, 0),
          P = g0.attributes.position;
        for (let i = 0; i < P.count; i++) {
          const y = P.getY(i),
            a = Math.atan2(P.getZ(i), P.getX(i)),
            k = 1 + 0.2 * Math.sin(a * 3 + y * 9) + 0.12 * Math.sin(y * 31 + a * 5);
          P.setX(i, P.getX(i) * k + 0.06 * Math.sin(y * 7));
          P.setZ(i, P.getZ(i) * k);
        }
        g0.computeVertexNormals();
        return dye(g0, [1, 1, 1]);
      })();
      g.add(
        this.many(
          br,
          this.mat(
            `c=vec3(.50,.80,.86); ${Ocean.BUMP('3.', '1.')} e=c*uSunK*(.16+.3*pow(max(1.-abs(dot(n,V0)),0.),2.)); sh=.8;`,
          ),
          Array.from({ length: 34 }, (_, i) => {
            const a = rnd() * 6.283,
              r = 5 + Math.sqrt(rnd()) * 38,
              L = i % 6 ? 1.5 + rnd() * 4 : 8 + rnd() * 5;
            return {
              p: V(Math.cos(a) * r, 16.2, Math.sin(a) * r),
              s: [0.5 + L * 0.1, L, 0.5 + L * 0.1] as V3,
              c: [1, 1, 1] as V3,
            };
          }),
        ),
      );
      const star = (() => {
        const s = new THREE.Shape();
        for (let i = 0; i <= 40; i++) {
          const a = (i / 40) * 6.2832,
            r = 0.14 + 0.36 * Math.abs(Math.cos(a * 2.5)) ** 2.6;
          if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          else s.moveTo(r, 0);
        }
        const q = new THREE.ExtrudeGeometry(s, {
          depth: 0.03,
          bevelEnabled: true,
          bevelSize: 0.03,
          bevelThickness: 0.05,
          bevelSegments: 3,
        }).rotateX(-Math.PI / 2);
        return dye(q, [1, 1, 1]);
      })();
      g.add(
        this.many(
          star,
          this.mat(`${Ocean.BUMP('14.', '.6')}`),
          put(260, () => true, 50).map((p) => ({
            p: p.add(V(0, 0.03, 0)),
            s: 0.35 + rnd() * 0.4,
            c: rnd() > 0.35 ? [0.8, 0.2, 0.08] : [0.85, 0.72, 0.5],
          })),
        ),
      );
      g.add(
        this.many(
          coral('tubes', 3),
          this.mat(''),
          put(90, () => true, 50).map((p) => ({
            p,
            s: 0.6 + rnd() * 1.4,
            c: rnd() > 0.5 ? [0.9, 0.86, 0.62] : [0.85, 0.5, 0.2],
          })),
        ),
      );
      const J = jelly(),
        jm = this.mat(
          'float f=pow(max(1.-abs(dot(n,V0)),0.),1.6); c*=.35; e=vC*(.10+.55*f)*uSunK*vec3(1.,.8,.75);',
          6,
        );
      for (let i = 0; i < 7; i++) {
        const o = new THREE.Mesh(J, jm);
        o.scale.setScalar(0.7 + rnd() * 1.5);
        o.frustumCulled = false;
        g.add(o);
        const a = rnd() * 6.28,
          r = 7 + rnd() * 20,
          y = 5 + rnd() * 7;
        movers.push({
          id: 'jelly',
          o,
          far: 6,
          move: (t) => {
            o.position.set(
              Math.cos(a + t * 0.008) * r,
              y + Math.sin(t * 0.09 + a) * 1.6 + Math.sin(t * 1.7) * 0.06,
              Math.sin(a + t * 0.008) * r,
            );
            o.rotation.set(0.25 * Math.sin(t * 0.2 + a), a, 0.2 * Math.cos(t * 0.17));
          },
        });
      }
      const seal = join([
        dye(
          loft(
            [
              [-0.5, 0.02, 0.02, 0.01],
              [-0.47, 0.055, 0.05, 0.01],
              [-0.4, 0.078, 0.076, 0.01],
              [-0.32, 0.08, 0.078, 0.005],
              [-0.18, 0.135, 0.13, 0],
              [0.02, 0.15, 0.142, 0],
              [0.22, 0.1, 0.095, 0],
              [0.38, 0.045, 0.04, 0],
              [0.44, 0.03, 0.02, 0],
            ],
            24,
            40,
          ),
          (x, y, z) => {
            const s = Math.sin(x * 60 + z * 23) * Math.sin(z * 47 + y * 38);
            const b = 0.28 + 0.3 * smoothstep(-y, -0.02, 0.09) + 0.2 * smoothstep(s, 0.45, 0.75);
            return [b * 0.95, b, b * 1.02];
          },
          (_, __, z) => smoothstep(z, -0.2, 0.5),
        ),
        ...[-1, 1].flatMap((s) => [
          dye(new THREE.SphereGeometry(0.013, 10, 8).translate(s * 0.052, 0.048, -0.455), [0.01, 0.01, 0.01]),
          dye(
            fin(
              [
                [0, 0],
                [0.1, -0.03],
                [0.17, -0.1],
                [0.07, -0.09],
                [0, -0.05],
              ],
              0.01,
              new THREE.Matrix4()
                .makeScale(s, 1, 1)
                .premultiply(
                  new THREE.Matrix4().compose(
                    V(s * 0.11, -0.05, -0.2),
                    new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.4, 0, -s * 0.5)),
                    V(1, 1, 1),
                  ),
                ),
            ),
            [0.22, 0.23, 0.25],
          ),
          dye(
            fin(
              [
                [0, 0],
                [0.05, -0.07],
                [0.09, -0.17],
                [0.02, -0.15],
                [0, -0.03],
              ],
              0.008,
              new THREE.Matrix4()
                .makeScale(s, 1, 1)
                .premultiply(
                  new THREE.Matrix4().compose(
                    V(s * 0.01, 0, 0.42),
                    new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, s * 1.2)),
                    V(1, 1, 1),
                  ),
                ),
            ),
            [0.22, 0.23, 0.25],
            1,
          ),
        ]),
      ]);
      for (const i of [0, 1])
        movers.push(
          this.roam(
            g,
            'seal',
            seal,
            this.mat('sh=.5;', 7),
            2.9,
            (t, o) => {
              const a = t * (0.13 - i * 0.03) + i * 3;
              o.set(Math.sin(a) * (10 + i * 7), 9 + Math.sin(a * 1.7) * 4, -3 + Math.cos(a) * (12 + i * 5));
            },
            9,
            1.4,
          ),
        );
      movers.push({ id: 'ice', o: spot(V(0, 14, -6)), far: 6, move: () => {} });
    } else if (id === 'smokers') {
      const CH: V3[] = [
        [-3, -4, 7],
        [2.2, -7, 9.5],
        [5.5, -3, 5],
        [-7, -11, 8],
        [9, -13, 7],
        [0.5, -15, 11],
      ];
      floor = (x, z) => {
        let y = n2(x * 2, z * 2) * 0.9 + n2(x * 7, z * 7) * 0.18;
        for (const [a, b, t] of CH) y += t * 0.24 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 4.6);
        return y;
      };
      land(
        110,
        260,
        this.mat(
          `${ROCK} c*=.55; float hot=smoothstep(.55,.0,vN.y-.2); c=mix(c,vec3(.62,.38,.12),smoothstep(.05,.4,fbm(vP*1.1+3.,4))*.75); c=mix(c,vec3(.75,.74,.66),smoothstep(.2,.45,fbm(vP*2.1+13.,4))*.5); sh=.3;`,
        ),
      );
      const ch: THREE.BufferGeometry[] = [];
      for (const [x, z, t] of CH)
        for (let j = 0; j < 4; j++) {
          const a = j * 1.9 + x,
            T = t * (j ? 0.35 + 0.15 * j * rnd() : 1),
            ox = j ? Math.cos(a) * 0.9 : 0,
            oz = j ? Math.sin(a) * 0.9 : 0,
            y0 = floor(x + ox, z + oz) - 1,
            q = new THREE.CylinderGeometry(0.2, 0.75 * (j ? 0.6 : 1), T, 22, 46, true).translate(0, T / 2, 0),
            P = q.attributes.position;
          for (let i = 0; i < P.count; i++) {
            const y = P.getY(i),
              b = Math.atan2(P.getZ(i), P.getX(i)),
              k =
                1 +
                0.24 * Math.sin(b * 3 + y * 1.9 + x) +
                0.17 * Math.sin(y * 5 + b * 2) +
                0.12 * Math.sin(b * 7 + y * 7);
            P.setXYZ(
              i,
              P.getX(i) * k + 0.16 * Math.sin(y * 0.9 + x),
              y,
              P.getZ(i) * k + 0.16 * Math.cos(y * 0.8 + z),
            );
          }
          q.computeVertexNormals();
          q.translate(x + ox, y0, z + oz);
          const tY = y0 + T;
          ch.push(dye(q, [1, 1, 1], 0));
          if (j < 3)
            this.vents.push(
              V(x + ox + 0.16 * Math.sin(T * 0.9 + x), tY - 0.05, z + oz + 0.16 * Math.cos(T * 0.8 + z)),
            );
        }
      g.add(
        new THREE.Mesh(
          join(ch),
          this.mat(
            `${ROCK} c=mix(vec3(.10,.085,.075),vec3(.46,.36,.22),smoothstep(-.2,.4,a+b*.6)); c=mix(c,vec3(.75,.36,.08),smoothstep(.08,.38,fbm(vP*.9+4.,4))*.75); c=mix(c,vec3(.8,.8,.74),smoothstep(.2,.45,fbm(vP*1.9+8.,4))*.55); sh=.4;`,
          ),
        ),
      );
      {
        const N = this.vents.length * 70,
          p = new Float32Array(N * 3),
          k = new Float32Array(N * 2);
        for (let i = 0; i < N; i++) {
          this.vents[i % this.vents.length].toArray(p, i * 3);
          k[i * 2] = Math.random();
          k[i * 2 + 1] = Math.random();
        }
        const q = new THREE.BufferGeometry();
        q.setAttribute('position', new THREE.BufferAttribute(p, 3));
        q.setAttribute('k', new THREE.BufferAttribute(k, 2));
        const m = new THREE.Points(
          q,
          new THREE.ShaderMaterial({
            uniforms: { ...this.u, uPx: { value: 1 } },
            transparent: true,
            depthWrite: false,
            vertexShader: `attribute vec2 k; uniform float uT,uPx; varying float vA,vS; varying vec3 vP; ${FAST_NOISE} void main(){ float a=fract(k.x+uT*.075*(.8+.4*k.y)); vec3 q=position+vec3(0.,pow(a,.72)*9.5,0.); vec3 w=vec3(gnoise(vec3(q*.35+k.y*3.)),0.,gnoise(q*.35+20.+k.y*3.)); q.xz+=w.xz*a*4.6; vP=q; vS=k.y; vec4 p=viewMatrix*vec4(q,1.); vA=smoothstep(0.,.03,a)*(1.-a); gl_Position=projectionMatrix*p; gl_PointSize=clamp(uPx*(90.+1500.*a)/max(-p.z,.5),0.,420.); }`,
            fragmentShader: `varying float vA,vS; uniform float uPx; varying vec3 vP; uniform vec3 uLd,uAb; uniform float uLamp,uT; ${FAST_NOISE} void main(){ vec2 q=gl_PointCoord*2.-1.; float r=length(q); if(r>1.) discard; float n=fbm(vec3(q*1.6+vS*20.,uT*.3+vS*9.),4); float a=smoothstep(1.,.15,r+n*.9)*vA*.62; vec3 d=vP-cameraPosition; float L=length(d); float c=smoothstep(.66,.93,dot(d/L,uLd)); vec3 o=vec3(.10,.095,.09)*uLamp*c*exp(-uAb*L*1.9)*(.8+1.4*n-.4*q.y); gl_FragColor=vec4(max(o,0.)+vec3(.0008,.002,.003),a); }`,
          }),
        );
        m.frustumCulled = false;
        m.renderOrder = 6;
        g.add(m);
        this.px3.push(m);
      }
      const wm = join([
        dye(
          new THREE.CylinderGeometry(0.045, 0.036, 1, 10, 6).translate(0, 0.5, 0),
          (_, y) => [0.93 - 0.12 * Math.sin(y * 40) ** 8, 0.92, 0.86],
          (_, y) => y * 0.25,
        ),
        dye(
          new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1.9, 0.75).translate(0, 1.1, 0),
          (x, y) => {
            const s = 0.75 + 0.25 * Math.sin(y * 130 + x * 40);
            return [0.86 * s, 0.035, 0.03];
          },
          0.3,
        ),
      ]);
      const near = CH.flatMap(([x, z]) =>
        Array.from({ length: 7 }, () => [x + (rnd() - 0.5) * 6, z + (rnd() - 0.5) * 6]),
      );
      g.add(
        this.many(
          wm,
          this.mat('sh=.4;'),
          near.flatMap(([x, z]) =>
            Array.from({ length: 17 }, () => {
              const a = rnd() * 6.28,
                r = rnd() * 0.55,
                X = x + Math.cos(a) * r,
                Z = z + Math.sin(a) * r;
              return {
                p: V(X, floor(X, Z) - 0.1, Z),
                s: 0.8 + rnd() * 1.1,
                r: [(rnd() - 0.5) * 0.6 + Math.sin(a) * r * 0.6, a, (rnd() - 0.5) * 0.6] as V3,
                c: [1, 1, 1] as V3,
              };
            }),
          ),
        ),
      );
      const crab = join([
        dye(new THREE.SphereGeometry(0.5, 16, 10).scale(1, 0.42, 0.72), [1, 1, 1]),
        ...[-1, 1].flatMap((s) =>
          [0, 1, 2, 3].map((i) =>
            dye(
              new THREE.TubeGeometry(
                new THREE.CatmullRomCurve3([
                  V(s * 0.4, 0, -0.2 + i * 0.16),
                  V(s * 0.85, 0.22, -0.32 + i * 0.24),
                  V(s * 1.15, -0.28, -0.4 + i * 0.3),
                ]),
                8,
                0.05,
                5,
              ),
              [0.95, 0.95, 0.95],
            ),
          ),
        ),
        ...[-1, 1].map((s) =>
          dye(
            new THREE.SphereGeometry(0.17, 8, 6).scale(0.8, 0.7, 1.5).translate(s * 0.52, 0, -0.62),
            [1, 1, 1],
          ),
        ),
      ]);
      g.add(
        this.many(
          crab,
          this.mat('sh=.4;'),
          near.slice(0, 40).map(([x, z], i) => ({
            p: V(x + 0.5, floor(x + 0.5, z) + 0.05, z),
            s: 0.09 + rnd() * 0.05,
            r: [0, i, 0] as V3,
            c: [0.95, 0.93, 0.88] as V3,
          })),
        ),
      );
      movers.push(
        { id: 'smoke', o: spot(this.vents[4]?.clone() ?? V()), far: 8, move: () => {} },
        {
          id: 'worm',
          o: spot(V(near[8][0], floor(near[8][0], near[8][1]) + 1, near[8][1])),
          far: 6,
          move: () => {},
        },
        { id: 'found', o: spot(V(9, 4, -13)), far: 8, move: () => {} },
      );
      hits = (p) => {
        for (const [x, z, t] of CH) {
          const d = Math.hypot(p.x - x, p.z - z);
          if (p.y < t && d < 1.7) {
            p.x = x + ((p.x - x) / d) * 1.7;
            p.z = z + ((p.z - z) / d) * 1.7;
          }
        }
      };
    } else {
      // The front part of the ship, stuck in the mud and leaning a little
      const L = 62,
        half = (z: number) => 13.9 * Math.pow(smoothstep(z, -0.5, 40), 0.62),
        deck = (z: number) => 14.6 + 1.5 * (1 - smoothstep(z, 0, 34)) ** 2;
      floor = (x, z) => {
        const b = half(z + 30) + 1,
          d = Math.max(0, Math.abs(x) - b),
          ax = z + 30;
        return (
          n2(x * 1.1, z * 1.1) * 0.8 +
          3.4 * Math.exp(-d / 5) * smoothstep(ax, -9, 0) +
          (ax < 0 ? 2.8 * Math.exp(-Math.hypot(x, ax) / 6) : 0)
        );
      };
      land(
        210,
        220,
        this.mat(
          `float a=fbm(vP*.6,5), b=fbm(vP*3.,4); c=mix(vec3(.30,.27,.22),vec3(.52,.48,.40),smoothstep(-.35,.4,a+b*.4)); ${Ocean.BUMP('1.6', '1.3')}`,
        ),
      );
      const ship = new THREE.Group();
      ship.position.set(0, 0, -30);
      ship.rotation.set(0.035, 0, 0.03);
      g.add(ship);
      const P: number[] = [],
        I: number[] = [],
        nz = 130,
        ny = 26;
      for (const s of [1, -1])
        for (let i = 0; i <= nz; i++)
          for (let j = 0; j <= ny; j++) {
            const z = (i / nz) * L,
              v = j / ny,
              y = -2 + v * (deck(z) + 2),
              tight = 0.62 + 0.38 * smoothstep(v, 0.05, 0.75),
              buckle =
                Math.sin(z * 0.9 + y * 0.6) * 0.06 +
                (z > 46 ? Math.sin(z * 1.7) * Math.sin(y * 1.1) * 0.5 * smoothstep(z, 46, 60) : 0);
            P.push(s * (half(z) * tight + buckle), y, z + (1 - v) * 0.7 * (1 - smoothstep(z, 0, 10)));
          }
      for (let q = 0; q < 2; q++)
        for (let i = 0; i < nz; i++)
          for (let j = 0; j < ny; j++) {
            const a = q * (nz + 1) * (ny + 1) + i * (ny + 1) + j,
              b = a + ny + 1;
            if (i > 116 && (i * 7 + j * 13) % 5 < (i - 114) * 0.32) continue;
            I.push(a, b, a + 1, b, b + 1, a + 1);
          }
      const hull = new THREE.BufferGeometry();
      hull.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      hull.setIndex(I);
      hull.computeVertexNormals();
      const RUST = `float a=fbm(vP*.8,5), dr=fbm(vec3(vP.x*1.6,vP.y*.16,vP.z*1.6),5), b=fbm(vP*4.,4); c=mix(vec3(.12,.075,.05),vec3(.44,.21,.085),smoothstep(-.25,.4,dr+b*.4)); c=mix(c,vec3(.62,.36,.15),smoothstep(.18,.45,dr*.8+a*.5)*.8); c=mix(c,vec3(.30,.31,.27),smoothstep(.15,.45,fbm(vP*.35+7.,4))*.5); ${Ocean.BUMP('2.6', '1.5')}`;
      ship.add(
        new THREE.Mesh(
          dye(hull, [1, 1, 1]),
          this.mat(
            `${RUST} { vec2 q=vec2(vO.z/2.1,(vO.y-(8.2+1.2*(1.-smoothstep(0.,34.,vO.z))))/3.1); vec2 ci=floor(q); vec2 f=(fract(q)-.5)*vec2(2.1,3.1); float o=length(f); if(ci.y>=0.&&ci.y<2.&&vO.z>7.&&vO.z<56.&&abs(vN.x)>.3){ c=mix(c,vec3(.004),1.-smoothstep(.24,.28,o)); c*=1.+.5*smoothstep(.10,.0,abs(o-.33)); } } sh=.12;`,
          ),
        ),
      );
      {
        const D: number[] = [],
          K: number[] = [];
        for (let i = 0; i <= 90; i++) {
          const z = (i / 90) * (L - 3),
            w = half(z) - 0.05;
          for (let j = 0; j <= 10; j++) {
            const u = (j / 10) * 2 - 1;
            D.push(u * w, deck(z) - 1.25 + 0.12 * (1 - u * u), z + 0.5);
            if (i && j) {
              const o = i * 11 + j;
              if (i > 78 && (i * 3 + j * 5) % 7 < 3) continue;
              if (i > 40 && i < 50 && j > 3 && j < 8) continue;
              K.push(o, o - 1, o - 11, o - 1, o - 12, o - 11);
            }
          }
        }
        const d = new THREE.BufferGeometry();
        d.setAttribute('position', new THREE.Float32BufferAttribute(D, 3));
        d.setIndex(K);
        d.computeVertexNormals();
        ship.add(
          new THREE.Mesh(
            dye(d, [1, 1, 1]),
            this.mat(
              `${RUST} float pl=abs(fract(vO.x*3.2)-.5); c=mix(c,vec3(.33,.29,.22),.55); c*=mix(.45,1.,smoothstep(.44,.5,.5-abs(pl-.5)+.42)); c=mix(c,vec3(.45,.42,.35),smoothstep(.0,.4,a)*.4);`,
            ),
          ),
        );
      }
      const bits: THREE.BufferGeometry[] = [],
        tube = (p: V3[], r: number, n = 24) =>
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => V(...q))), n, r, 6),
        box = (w: number, t: number, d: number, x: number, y: number, z: number, ry = 0, rz = 0) =>
          new THREE.BoxGeometry(w, t, d, 3, 3, 3).rotateZ(rz).rotateY(ry).translate(x, y, z);
      for (const s of [-1, 1]) {
        for (const k of [0.55, 1.05])
          bits.push(
            tube(
              Array.from({ length: 18 }, (_, i) => {
                const z = i * 2.2;
                return [s * half(z), deck(z) + k, z] as V3;
              }),
              0.045,
              90,
            ),
          );
        for (let i = 0; i < 27; i++) {
          const z = 0.2 + i * 1.4;
          bits.push(
            new THREE.CylinderGeometry(0.035, 0.035, 1.1, 5).translate(s * half(z), deck(z) + 0.5, z),
          );
        }
      }
      bits.push(
        new THREE.CylinderGeometry(0.34, 0.55, 30, 12, 8).rotateX(1.24).translate(0.8, deck(24) + 4.2, 34),
        box(5.5, 2.4, 4.2, 0, deck(9) - 0.6, 9.5),
        box(8, 2.6, 7, 0, deck(40) + 0.2, 45),
        box(17, 3, 8, 0, deck(48) + 0.4, 53, 0.02, 0.05),
        new THREE.CylinderGeometry(0.5, 0.6, 1.1, 14).translate(-2.4, deck(16) - 0.6, 15),
        new THREE.CylinderGeometry(0.5, 0.6, 1.1, 14).translate(2.4, deck(16) - 0.6, 15),
        ...[-1, 1].map((s) =>
          new THREE.TorusGeometry(0.9, 0.22, 8, 16, 3.6)
            .rotateY(s * 1.35)
            .translate(s * 5.7, deck(8) - 3.5, 8.2),
        ),
        ...[-1.1, 1.1].map((x) =>
          tube(
            [
              [x * 1.6, deck(15) - 1.0, 15],
              [x, deck(10) - 1.0, 9],
              [x * 0.7, deck(5) - 1.0, 4.4],
            ],
            0.13,
          ),
        ),
        new THREE.CylinderGeometry(0.16, 0.2, 4.5, 8).rotateX(-0.5).translate(0, deck(1) + 0.9, 2.6),
      );
      ship.add(new THREE.Mesh(join(bits.map((q) => dye(q, [1, 1, 1]))), this.mat(`${RUST} sh=.1;`)));
      const ic = dye(new THREE.ConeGeometry(0.16, 1, 7, 6).rotateX(Math.PI).translate(0, -0.5, 0), [1, 1, 1]);
      const cones: { p: THREE.Vector3; s: V3; c: V3 }[] = [];
      for (let i = 0; i < 950; i++) {
        const s = i % 2 ? 1 : -1,
          z = 0.4 + rnd() * 58,
          up = rnd() < 0.65,
          y = up ? deck(z) + 0.05 - (rnd() < 0.4 ? -0.5 : 0) : 3 + rnd() * 11,
          v = (y + 2) / (deck(z) + 2),
          x = half(z) * (0.62 + 0.38 * smoothstep(v, 0.05, 0.75)) + 0.03;
        cones.push({
          p: V(s * x, y, z),
          s: [0.5 + rnd(), 0.3 + rnd() ** 2 * 2.2, 0.5 + rnd()],
          c: [0.8 + rnd() * 0.5, 0.75 + rnd() * 0.4, 0.8],
        });
      }
      ship.add(this.many(ic, this.mat(`${RUST} c*=vC;`), cones));
      schools.push(
        this.school(
          g,
          'rock',
          6,
          0.55,
          (t, o) => o.set(9 + Math.sin(t * 0.05) * 7, 17.5, -14 + Math.cos(t * 0.05) * 12),
          [6, 1, 6],
          0.35,
        ),
      );
      movers.push(
        { id: 'bow', o: spot(V(0, 10, -31)), far: 17, move: () => {} },
        { id: 'rust', o: spot(V(13, 11, -4)), far: 9, move: () => {} },
        { id: 'rail', o: spot(V(0, 18, -28)), far: 7, move: () => {} },
      );
      hits = (p) => {
        const z = p.z + 30;
        if (z > -1.5 && z < L && p.y < deck(clamp(z, 0, L)) + 0.8) {
          const b = half(Math.max(z, 0)) + 1.4;
          if (Math.abs(p.x) < b) {
            if (p.y > deck(clamp(z, 0, L)) - 0.6) p.y = deck(clamp(z, 0, L)) + 0.8;
            else if (z < 1) p.z = -31.5;
            else p.x = Math.sign(p.x || 1) * b;
          }
        }
      };
    }
    R = { g, movers, schools, floor, hits };
    this.rooms.set(id, R);
    this.scene.add(g);
    return R;
  }
  private vents: THREE.Vector3[] = [];
  private px3: THREE.Points[] = [];
  go(id: Sea) {
    this.sea = id;
    for (const [k, r] of this.rooms) if (k !== id) r.g.visible = false;
    const R = this.room(id),
      p = this.place;
    R.g.visible = true;
    this.pos.set(p.start[0], p.dark ? p.start[1] : p.start[1] + p.top, p.start[2]);
    if (id === 'hole') this.pos.y = p.start[1] + 6;
    this.vel.set(0, 0, 0);
    this.yaw = this.yawT = p.yaw;
    this.pitch = this.pitchT = -0.06;
    this.lamp = !!p.dark;
    const u = this.u;
    u.uTop.value = p.top;
    u.uSunK.value = p.sun;
    u.uThick.value = p.thick;
    u.uIce.value = p.ice ? 1 : 0;
    u.uDeep.value.set(...p.deep);
    u.uAb.value.set(...p.ab);
    this.top.visible = !p.dark;
    this.top.position.y = p.top;
    this.rays.visible = !p.dark;
    this.scene.background = new THREE.Color(...(p.deep.map((v) => v * 0.45) as V3));
    this.near3 = null;
    this.ui?.title(p.where, p.name, p.line);
    this.ui?.api.seen(`sea:${id}`);
    for (const s of R.schools) s.was.fill(1e6);
    this.exposure = {
      reef: 0.66,
      whales: 1,
      kelp: 0.82,
      hole: 1.15,
      ice: 0.95,
      smokers: 0.85,
      titanic: 1.05,
    }[id];
  }
  drag(dx: number, dy: number) {
    this.yawT -= dx * 0.0036;
    this.pitchT = clamp(this.pitchT - dy * 0.0036, -1.45, 1.45);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0006), 26, 78);
    this.camera.updateProjectionMatrix();
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyF') {
      this.lamp = !this.lamp;
      return true;
    }
    return false;
  }
  update(dt: number, time: number) {
    const u = this.u,
      p = this.place,
      R = this.room(this.sea),
      m = pushes(this);
    u.uT.value = time;
    const k = 1 - Math.exp(-dt * 7);
    this.yaw += (this.yawT - this.yaw) * k;
    this.pitch += (this.pitchT - this.pitch) * k;
    const cy = Math.cos(this.yaw),
      sy = Math.sin(this.yaw),
      cp = Math.cos(this.pitch),
      v = m.run ? 5.6 : 2.4,
      F = V(-sy * cp, Math.sin(this.pitch), -cy * cp),
      S = V(cy, 0, -sy),
      goal = F.multiplyScalar(m.f)
        .addScaledVector(S, m.s * 0.8)
        .add(V(0, m.v * 0.8, 0))
        .multiplyScalar(v);
    this.vel.lerp(goal, 1 - Math.exp(-dt * 1.7));
    this.pos.addScaledVector(this.vel, dt);
    const r = Math.hypot(this.pos.x, this.pos.z);
    if (r > p.reach) {
      this.pos.x *= p.reach / r;
      this.pos.z *= p.reach / r;
    }
    this.pos.y = clamp(
      this.pos.y,
      Math.max(
        R.floor(this.pos.x, this.pos.z) + 0.75,
        p.low + (this.sea === 'hole' ? 12 : this.sea === 'whales' ? 360 : 0),
      ),
      p.dark ? 30 : p.top - (p.ice ? 1.2 : 0.35),
    );
    R.hits(this.pos);
    const cam = this.camera;
    cam.position.copy(this.pos);
    cam.position.y += Math.sin(time * 0.7) * 0.05;
    cam.rotation.set(
      this.pitch + Math.sin(time * 0.43) * 0.006,
      this.yaw,
      Math.sin(time * 0.5) * 0.012 - m.s * 0.03,
      'YXZ',
    );
    cam.updateMatrixWorld();
    cam.getWorldDirection(u.uLd.value);
    u.uLamp.value += ((this.lamp ? (p.dark ? 4.6 : 1.5) : 0) - u.uLamp.value) * (1 - Math.exp(-dt * 5));
    for (const s of R.schools) this.swim(s, time, dt);
    for (const q of R.movers) q.move(time, dt);
    const px = frameSize.y / 900;
    (this.snow.material as THREE.ShaderMaterial).uniforms.uPx.value = (
      this.bub.material as THREE.ShaderMaterial
    ).uniforms.uPx.value = Math.max(0.5, px);
    for (const q of this.px3) (q.material as THREE.ShaderMaterial).uniforms.uPx.value = Math.max(0.5, px);
    // Air that you breathe out rises in front of your mask
    this.breath += dt;
    if (!p.dark) {
      if (this.breath > 4.6 && this.breath < 5.7)
        for (let i = 0; i < 2; i++)
          if (Math.random() < dt * 34) {
            const b = this.bubs.find((q) => q.p.y > p.top - 0.2 || q.s === 0);
            if (b) {
              b.p
                .copy(this.pos)
                .addScaledVector(u.uLd.value, 0.45)
                .add(V((Math.random() - 0.5) * 0.35, -0.32, (Math.random() - 0.5) * 0.35));
              b.s = 0.006 + Math.random() ** 2 * 0.026;
            }
          }
      if (this.breath > 6) this.breath = 0;
    }
    const P = this.bub.geometry.attributes.position as THREE.BufferAttribute,
      B = this.bub.geometry.attributes.s as THREE.BufferAttribute;
    this.bubs.forEach((b, i) => {
      if (b.s > 0) {
        b.p.y += dt * (0.55 + b.s * 14);
        b.p.x += Math.sin(time * 5 + i) * dt * 0.1;
        b.p.z += Math.cos(time * 4.3 + i) * dt * 0.1;
        if (b.p.y > p.top) {
          b.s = 0;
          b.p.y = 1e4;
        }
      }
      P.setXYZ(i, b.p.x, b.p.y, b.p.z);
      B.setX(i, b.s);
    });
    P.needsUpdate = B.needsUpdate = true;
    let best: Mover | null = null,
      bd = 9;
    const T = V();
    for (const q of R.movers) {
      T.copy(q.o.position).sub(this.pos);
      const L = T.length();
      if (L > q.far) continue;
      const a = L / q.far - 0.5 * Math.max(0, T.normalize().dot(u.uLd.value));
      if (a < bd && T.dot(u.uLd.value) > (L < 3 ? -1 : 0.35)) {
        bd = a;
        best = q;
      }
    }
    if (best && best.id !== this.near3?.id) {
      const f = p.facts.find((x) => x[0] === best!.id),
        key = `${this.sea}:${best.id}`;
      if (f && !this.found.has(key)) {
        this.found.add(key);
        this.ui?.note(`${f[1]}. ${f[2]}`, 14);
        this.ui?.api.seen(`sealife:${key}`);
        this.ui?.api.sound('gift');
        if (this.side) this.panel();
      }
    }
    this.near3 = best;
  }
  /** Things to hear, each at its own place. */
  sources(): Src[] {
    const l: Src[] = [],
      p = this.place,
      R = this.rooms.get(this.sea);
    if (!R) return l;
    l.push({ key: 'under', file: 'under', p: this.pos, vol: 0.5, ref: 9 });
    if (this.breath > 4.6 && this.breath < 5.8 && !p.dark)
      l.push({ key: 'bubbles', file: 'bubbles', p: this.pos.clone().add(V(0, -0.3, 0)), vol: 0.6, ref: 3 });
    if (this.sea === 'whales')
      l.push({ key: 'song', file: 'whale', p: R.movers[2].o.position, vol: 1.6, ref: 14 });
    if (this.sea === 'reef')
      l.push(
        { key: 'crackle', file: 'crackle', p: V(9, 4, 4), vol: 0.7, ref: 6 },
        { key: 'crackle2', file: 'crackle', p: V(-4, 5, -14), vol: 0.7, ref: 6 },
      );
    if (this.sea === 'smokers')
      this.vents
        .slice(0, 3)
        .forEach((v, i) => l.push({ key: `vent${i}`, file: 'rumble', p: v, vol: 0.9, ref: 3 }));
    if (this.sea === 'titanic') l.push({ key: 'creak', file: 'creak', p: V(0, 9, -5), vol: 0.5, ref: 10 });
    return l;
  }
  private panel() {
    const ui = this.ui!;
    if (!this.side) {
      ui.panel();
      return;
    }
    const p = this.place,
      c = choose<Sea>(
        (Object.keys(SEAS) as Sea[]).map((k) => [k, SEAS[k].name]),
        this.sea,
        (k) => {
          this.jump(k);
        },
      );
    c.box.classList.add('one');
    const n = p.facts.filter((f) => this.found.has(`${this.sea}:${f[0]}`)).length;
    ui.panel(
      h('p', 'Where to dive', { className: 'cap' }),
      c.box,
      h('p', `Found here: ${n} of ${p.facts.length}`, { className: 'cap' }),
      ...p.facts.map((f) =>
        this.found.has(`${this.sea}:${f[0]}`)
          ? h('p', `${f[1]}. ${f[2]}`, { className: 'soft' })
          : h('p', 'Not found yet', { className: 'soft' }),
      ),
    );
  }
  onJump: (k: Sea) => void = (k) => this.go(k);
  private jump(k: Sea) {
    this.onJump(k);
    this.panel();
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.go(this.sea);
    ui.note('Drag to look. W, A, S and D swim, E and Q go up and down, Shift is faster.', 8);
    ui.dock([
      {
        text: 'Other seas',
        icon: 'pin',
        run: () => {
          this.side = !this.side;
          this.panel();
        },
        on: () => this.side,
      },
      {
        text: 'Lamp',
        icon: 'lamp',
        run: () => {
          this.lamp = !this.lamp;
        },
        on: () => this.lamp,
      },
      {
        text: 'Next dive',
        run: () => {
          const l = Object.keys(SEAS) as Sea[];
          this.jump(l[(l.indexOf(this.sea) + 1) % l.length]);
        },
      },
    ]);
    if (this.side) this.panel();
  }
  hud(ui: PlayUi) {
    const p = this.place,
      d = p.top - this.pos.y,
      dep = p.dark ? p.top + (10 - this.pos.y) : d;
    ui.data([
      ['Depth', dep < 100 ? `${Math.max(0, dep).toFixed(1)} m` : `${Math.round(dep).toLocaleString('en')} m`],
      ['Pressure', `${(1 + dep / 10).toFixed(dep < 100 ? 1 : 0)} bar`],
      ['Water', `${p.temp} °C`.replace('-', '−')],
      [
        'Sunlight left',
        p.dark
          ? 'none'
          : `${Math.max(1, Math.round(100 * Math.exp(-p.ab[1] * 1.15 * dep * (p.ice ? 1.6 : 1) - (p.ice ? 2.3 : 0))))}%`,
      ],
      ...(this.near3 && p.facts.find((f) => f[0] === this.near3!.id)
        ? [['Near you', p.facts.find((f) => f[0] === this.near3!.id)![1]] as [string, string]]
        : []),
    ]);
  }
}
