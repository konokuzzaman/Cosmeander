import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { NOISE } from '../lib/glsl';
import { Sky } from '../lib/sky';

const { lerp, clamp } = THREE.MathUtils;
/** kind: map = real photo map, rock, star or hole. r in metres. */
interface Item {
  name: string;
  r: number;
  kind: 'map' | 'rock' | 'star' | 'hole';
  tex?: string;
  c: [number, number, number];
  note: string;
}
export const ITEMS: Item[] = [
  {
    name: 'Comet 67P',
    r: 2000,
    kind: 'rock',
    c: [0.3, 0.28, 0.26],
    note: 'About 4 km wide. You could walk around it in an afternoon.',
  },
  {
    name: 'Neutron star',
    r: 11000,
    kind: 'star',
    c: [0.6, 0.78, 1],
    note: 'As wide as a city, but heavier than the Sun.',
  },
  {
    name: 'Ceres',
    r: 473000,
    kind: 'rock',
    c: [0.42, 0.41, 0.4],
    note: 'The largest object in the asteroid belt. It would fit inside France.',
  },
  {
    name: 'The Moon',
    r: 1.7374e6,
    kind: 'map',
    tex: 'moon',
    c: [1, 1, 1],
    note: 'A quarter as wide as Earth.',
  },
  {
    name: 'Mercury',
    r: 2.4397e6,
    kind: 'map',
    tex: 'mercury',
    c: [1, 1, 1],
    note: 'The smallest planet, not much larger than our Moon.',
  },
  { name: 'Mars', r: 3.3895e6, kind: 'map', tex: 'mars', c: [1, 1, 1], note: 'Half as wide as Earth.' },
  {
    name: 'Earth',
    r: 6.371e6,
    kind: 'map',
    tex: 'earth',
    c: [1, 1, 1],
    note: '12,742 km wide. Everyone you have ever heard of lived here.',
  },
  {
    name: 'Neptune',
    r: 2.4622e7,
    kind: 'map',
    tex: 'neptune',
    c: [1, 1, 1],
    note: 'Almost four Earths across.',
  },
  {
    name: 'Jupiter',
    r: 6.9911e7,
    kind: 'map',
    tex: 'jupiter',
    c: [1, 1, 1],
    note: 'Eleven Earths across. All the other planets would fit inside.',
  },
  {
    name: 'TRAPPIST-1',
    r: 8.3e7,
    kind: 'star',
    c: [1, 0.3, 0.1],
    note: 'A real star, yet barely wider than Jupiter.',
  },
  {
    name: 'The Sun',
    r: 6.957e8,
    kind: 'star',
    c: [1, 0.72, 0.36],
    note: '109 Earths across. It holds 99.8% of everything in the solar system.',
  },
  {
    name: 'Sirius A',
    r: 1.19e9,
    kind: 'star',
    c: [0.72, 0.84, 1],
    note: 'The brightest star in our night sky.',
  },
  {
    name: 'Sagittarius A*',
    r: 1.27e10,
    kind: 'hole',
    c: [1, 0.6, 0.25],
    note: 'The black hole at the centre of our galaxy, 18 Suns across. It would fit inside Mercury’s orbit.',
  },
  {
    name: 'Rigel',
    r: 5.2e10,
    kind: 'star',
    c: [0.6, 0.76, 1],
    note: 'Orion’s blue foot, about 75 Suns across.',
  },
  {
    name: 'Betelgeuse',
    r: 5.3e11,
    kind: 'star',
    c: [1, 0.36, 0.13],
    note: 'About 760 Suns across. It would reach beyond the orbit of Mars.',
  },
  {
    name: 'VY Canis Majoris',
    r: 9.9e11,
    kind: 'star',
    c: [1, 0.27, 0.1],
    note: 'About 1,400 Suns across, one of the largest stars known. A jet would need around 800 years to fly once around it.',
  },
  {
    name: 'M87*',
    r: 1.92e13,
    kind: 'hole',
    c: [1, 0.55, 0.2],
    note: 'The first black hole ever photographed. Our whole planetary system out to Pluto would fit inside, several times over.',
  },
  {
    name: 'TON 618',
    r: 1.2e14,
    kind: 'hole',
    c: [1, 0.7, 0.4],
    note: 'One of the heaviest black holes known, tens of billions of Suns. Light needs over nine days to cross it.',
  },
];
/** Everything side by side at true relative size. */
export class Sizes implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 1, 0.01, 4000);
  exposure = 1;
  bloom = 0.4;
  shiftGoal = 0;
  private shift = 0;
  at = 6;
  private pos = 4;
  private sky = new Sky();
  private items: { m: THREE.Mesh; x: number; u: Record<string, THREE.IUniform>; ring?: THREE.Mesh }[] = [];
  private yaw = 0;
  private yawV = 0;
  private pitch = 0.05;
  private pitchV = 0;
  onLeave: () => void = () => {};
  onPick: () => void = () => {};
  private owe = 0;
  constructor() {
    this.scene.add(this.sky);
    this.sky.uniforms.uGain.value = 0.75;
    const g = new THREE.SphereGeometry(1, 96, 64);
    let x = 0;
    ITEMS.forEach((it, i) => {
      if (i) x += ITEMS[i - 1].r + it.r + 0.22 * it.r;
      const u = {
        tM: { value: null as THREE.Texture | null },
        uC: { value: new THREE.Vector3(...it.c) },
        uT: { value: 0 },
        uS: { value: i * 7.1 },
        uG: { value: 1 },
      };
      const m = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: u,
          vertexShader: `varying vec2 vU; varying vec3 vN,vP,vL; void main(){ vU=uv; vL=position; vN=normalMatrix*normal; vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*p; }`,
          fragmentShader: `varying vec2 vU; varying vec3 vN,vP,vL; uniform sampler2D tM; uniform vec3 uC; uniform float uT,uS; ${NOISE} void main(){ vec3 N=normalize(vN),V=normalize(-vP); float mu=max(dot(N,V),0.); vec3 L=normalize(vec3(-.65,.42,.72)); float l=max(dot(N,L),0.); vec3 c;
          ${it.kind === 'star' ? 'float f=fbm(normalize(vL)*(4.)+uS+vec3(0.,uT*.05,0.),6), g=fbm(normalize(vL)*13.+uS+uT*.08,4); c=uC*(.55+.8*smoothstep(-.4,.6,f+g*.5))*(.35+.65*sqrt(mu))*1.75; c=mix(c,vec3(1.,.95,.85),smoothstep(.35,.8,f+g*.4)*.35);' : it.kind === 'hole' ? 'c=vec3(0.);' : it.kind === 'map' ? 'c=texture2D(tM,vU).rgb*(l*1.55+.012);' : 'float f=fbm(normalize(vL)*3.+uS,6); vec3 q=normalize(vL); float e=.02; vec3 gr=vec3(fbm((q+vec3(e,0.,0.))*6.+uS,4),fbm((q+vec3(0.,e,0.))*6.+uS,4),fbm((q+vec3(0.,0.,e))*6.+uS,4))-fbm(q*6.+uS,4); l=max(dot(normalize(N-normalize(vN+gr*30.)*.35+N*.35),L),0.); c=uC*(1.+f*.7)*(l*1.7+.012);'}
          gl_FragColor=vec4(max(c,0.),1.); }`,
        }),
      );
      this.scene.add(m);
      const o: (typeof this.items)[number] = { m, x, u };
      if (it.kind === 'hole' || it.kind === 'star') {
        const ring = new THREE.Mesh(
          new THREE.PlaneGeometry(2, 2),
          new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: u,
            vertexShader: `varying vec2 vP; void main(){ vP=position.xy*2.2; float s=length(modelMatrix[0].xyz); vec4 c=modelViewMatrix*vec4(0.,0.,0.,1.); gl_Position=projectionMatrix*(c+vec4(position.xy*2.2*s,0.,0.)); }`,
            fragmentShader: `varying vec2 vP; uniform vec3 uC; uniform float uT,uS,uG; ${NOISE} void main(){ float r=length(vP), a=atan(vP.y,vP.x), e=smoothstep(2.2,1.5,r); ${it.kind === 'star' ? 'float g=r>.985?exp(-(r-1.)*5.)*.6+exp(-(r-1.)*1.8)*.12:0.; gl_FragColor=vec4(uC*g*e*uG,1.);' : 'float n=.6+.7*fbm(vec3(cos(a)*3.,sin(a)*3.,r*5.-uT*.15),4); float b=1.+.65*cos(a+2.6); float g=exp(-pow((r-1.10)/.05,2.))*1.6+smoothstep(1.02,1.12,r)*exp(-(r-1.1)*3.6)*n; gl_FragColor=vec4(uC*g*b*e*1.5*uG*smoothstep(1.,1.03,r),1.);'} }`,
          }),
        );
        ring.frustumCulled = false;
        this.scene.add(ring);
        o.ring = ring;
      }
      this.items.push(o);
    });
  }
  set px(v: number) {
    this.sky.uniforms.uPx.value = v;
  }
  /** Loads the planet maps on the first visit. */
  enter(i = 6) {
    this.at = i;
    this.pos = Math.max(0, i - 1.6);
    ITEMS.forEach((it, k) => {
      const u = this.items[k].u;
      if (it.tex && !u.tM.value) {
        const t = new THREE.TextureLoader().load(`./textures/${it.tex}.jpg`);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        u.tM.value = t;
      }
    });
  }
  go(d: number) {
    this.at = clamp(this.at + d, 0, ITEMS.length - 1);
    this.onPick();
  }
  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.006;
    this.pitchV += dy * 0.004;
  }
  wheel(d: number) {
    this.owe += d;
    if (Math.abs(this.owe) > 90) {
      this.go(Math.sign(this.owe));
      this.owe = 0;
    }
  }
  /** log10 of the width of the view, m. */
  get scale() {
    return Math.log10(this.unit * 4.2);
  }
  private unit = 1;
  update(dt: number, time: number) {
    this.pos += (this.at - this.pos) * (1 - Math.exp(-dt * 1.7));
    const i = Math.floor(clamp(this.pos, 0, ITEMS.length - 1.001)),
      f = this.pos - i,
      a = ITEMS[i],
      b = ITEMS[i + 1] ?? a;
    const r = (this.unit = Math.exp(lerp(Math.log(a.r), Math.log(b.r), f)));
    // Slide in the units of the larger neighbour, so that the camera path stays smooth.
    const xa = this.items[i].x,
      xb = this.items[Math.min(i + 1, ITEMS.length - 1)].x,
      k = b.r === a.r ? f : (r - a.r) / (b.r - a.r),
      cx = lerp(xa, xb, k),
      cy = r;
    this.items.forEach((o, n) => {
      const R = ITEMS[n].r / r,
        y = (ITEMS[n].r - cy) / r;
      o.m.position.set((o.x - cx) / r, y, 0);
      o.m.scale.setScalar(R);
      o.m.visible = R > 0.0006 && Math.abs(o.m.position.x) < 60 + R * 1.5;
      o.m.rotation.set(0.18, time * 0.07 + n, 0);
      o.u.uT.value = time;
      if (o.ring) {
        o.ring.position.copy(o.m.position);
        o.ring.scale.setScalar(R);
        o.ring.visible = o.m.visible;
        o.u.uG.value = R > 1.25 ? Math.max(0.03, Math.exp(-(R - 1.25) * 1.6)) : 1;
      }
    });
    this.yaw = clamp(this.yaw + this.yawV * dt * 6, -0.9, 0.9);
    this.pitch = clamp(this.pitch + this.pitchV * dt * 6, -0.3, 0.7);
    this.yawV *= Math.exp(-dt * 4);
    this.pitchV *= Math.exp(-dt * 4);
    this.yaw *= Math.exp(-dt * 0.05);
    const c = this.camera,
      D = 6.4 / Math.min(1, c.aspect * 0.8);
    c.position.set(Math.sin(this.yaw) * D - 0.5, Math.sin(this.pitch) * D + 0.15, Math.cos(this.yaw) * D);
    c.lookAt(-0.35, 0, 0);
    c.near = 0.02;
    c.far = 4000;
    this.shift += (this.shiftGoal - this.shift) * (1 - Math.exp(-dt * 2));
    c.setViewOffset(innerWidth, innerHeight, this.shift * innerWidth, 0, innerWidth, innerHeight);
    c.updateMatrixWorld();
    this.sky.position.copy(c.position);
    this.sky.scale.setScalar(1);
    this.sky.updateMatrixWorld();
  }
}
