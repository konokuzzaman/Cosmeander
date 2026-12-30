import * as THREE from 'three';
import { N, SIZE } from './shared';

type Patch = (m: THREE.Material) => void;
interface Living {
  grass?: number;
  /** Colours of the flowers, and how many. */ flowers?: [number, string[]];
  rows?: boolean;
  birds?: number;
  petals?: string;
  flies?: boolean;
  butter?: number;
}
/** What grows and flies at each place on Earth. */
const LIFE: Record<string, Living> = {
  henge: {
    grass: 1,
    flowers: [0.55, ['#f4efe2', '#e9c531', '#d8412f', '#f4efe2']],
    birds: 26,
    flies: true,
    butter: 8,
  },
  paris: {
    grass: 0.8,
    flowers: [0.35, ['#fff6ea', '#f0c93a', '#fff6ea']],
    birds: 14,
    flies: true,
    butter: 5,
  },
  taj: { grass: 0.8, flowers: [0.5, ['#e2574a', '#f2a23a', '#f6e8c8']], birds: 30, flies: true, butter: 7 },
  machupicchu: {
    grass: 1,
    flowers: [0.6, ['#f3c22f', '#c04a9c', '#f7f1e4', '#7a58c8']],
    birds: 9,
    flies: true,
    butter: 9,
  },
  colosseum: {
    grass: 0.7,
    flowers: [0.6, ['#d93a2b', '#d93a2b', '#f3e9d8']],
    birds: 40,
    flies: true,
    butter: 5,
  },
  rapanui: { grass: 1, flowers: [0.25, ['#f0cf45', '#ffffff']], birds: 12, butter: 4 },
  greatwall: { grass: 0.6, flowers: [0.3, ['#c85fa8', '#f0cf45']], birds: 8, butter: 3 },
  cape: { grass: 0.9, flowers: [0.2, ['#f0cf45', '#ffffff']], birds: 11, flies: true },
  canyon: { grass: 0.25, birds: 5 },
  coxs: { birds: 18 },
  giza: { birds: 9 },
  fuji: {
    grass: 1,
    flowers: [0.8, ['#ff9ec4', '#ffd3e2', '#fff4f8', '#f28bb8']],
    birds: 16,
    petals: '#ffc4da',
    butter: 8,
  },
  moraine: { grass: 0.8, flowers: [0.7, ['#d84a8a', '#7a62d8', '#f4cd3a', '#fff']], birds: 7, butter: 6 },
  lavender: { grass: 0.25, flowers: [1, ['#7a55d8']], rows: true, birds: 14, butter: 14, flies: true },
  iceland: { birds: 60 },
  halong: { grass: 0.4, birds: 12 },
};
/** Reads the ground on the graphics card, so that plants stand on it without any work for the processor. */
const LAND = `uniform highp sampler2D tH; uniform sampler2D tMask; float hAt(vec2 p){ vec2 g=(p/${SIZE}.+.5)*${N}.-.5; ivec2 b=ivec2(floor(g)), m=ivec2(${N - 1}); vec2 f=fract(g); return mix(mix(texelFetch(tH,clamp(b,ivec2(0),m),0).r,texelFetch(tH,clamp(b+ivec2(1,0),ivec2(0),m),0).r,f.x),mix(texelFetch(tH,clamp(b+ivec2(0,1),ivec2(0),m),0).r,texelFetch(tH,clamp(b+ivec2(1,1),ivec2(0),m),0).r,f.x),f.y); }`;

export class Life {
  readonly group = new THREE.Group();
  private meadow: THREE.Mesh;
  private flowers: THREE.Mesh;
  private spikes: THREE.Mesh;
  private birds: THREE.Mesh;
  private butter: THREE.Mesh;
  private motes: THREE.Points;
  private on: Living | null = null;
  private k = {
    uEye: { value: new THREE.Vector3() },
    uGrow: { value: 1 },
    uBloom: { value: 1 },
    uPal: { value: [0, 1, 2, 3].map(() => new THREE.Color()) },
    uNight: { value: 0 },
    uFly: { value: 0 },
    uPet: { value: new THREE.Vector4() },
    uPx: { value: 1 },
    uLiq: { value: -1e9 },
    uGround: { value: 0 },
  };
  /** 0..1, how much of it is drawn. */
  amount = 1;
  constructor(
    patch: Patch,
    u: Record<string, THREE.IUniform>,
    land: { tH: THREE.IUniform; tMask: THREE.IUniform },
  ) {
    const r = (() => {
      let s = 77;
      return () => (s = (s * 48271) % 2147483647) / 2147483647;
    })();
    const seeds = (g: THREE.BufferGeometry, n: number) => {
      const q = new THREE.InstancedBufferGeometry();
      q.index = g.index;
      for (const k of Object.keys(g.attributes)) q.setAttribute(k, g.getAttribute(k));
      q.setAttribute(
        'seed',
        new THREE.InstancedBufferAttribute(
          new Float32Array(n * 4).map(() => r()),
          4,
        ),
      );
      q.instanceCount = n;
      q.userData.n = n;
      return q;
    };
    /** R: half the size of the patch that travels with the walker. gate: where it may grow. */
    const grow = (
      g: THREE.BufferGeometry,
      n: number,
      R: number,
      key: string,
      gate: string,
      shape: string,
      colour: string,
      extra = '',
    ) => {
      const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0 });
      patch(m);
      const first = m.onBeforeCompile.bind(m);
      m.customProgramCacheKey = () => `life-${key}`;
      m.onBeforeCompile = (s, x) => {
        first(s, x);
        Object.assign(s.uniforms, this.k, land);
        const has = (q: string) => s.vertexShader.includes(q);
        s.vertexShader = s.vertexShader
          .replace(
            'void main() {',
            `attribute vec4 seed; attribute vec2 part; uniform vec3 uEye; uniform float uGrow,uBloom,uLiq; ${has('uniform float uTime') ? '' : 'uniform float uTime;'} ${LAND} varying vec2 vPart; varying vec4 vSeed; varying float vFar;\nvoid main() {`,
          )
          .replace(
            '#include <beginnormal_vertex>',
            'vec3 objectNormal=normalize(vec3(sin(seed.w*40.)*.25,1.,cos(seed.w*40.)*.25));',
          )
          .replace(
            '#include <begin_vertex>',
            `vPart=part; vSeed=seed; vec2 c=seed.xy*${(R * 2).toFixed(1)}; ${extra} c+=floor((uEye.xz-c)/${(R * 2).toFixed(1)}+.5)*${(R * 2).toFixed(1)}; float d=distance(c,uEye.xz); vFar=d; float y=hAt(c), sx=hAt(c+vec2(3.,0.))-y, sz=hAt(c+vec2(0.,3.))-y; vec4 mk=textureLod(tMask,c/${SIZE}.+.5,0.); float live=${gate}; live*=step(length(vec2(sx,sz)),2.6)*step(uLiq+.25,y); float s=live*(1.-smoothstep(${(R * 0.8).toFixed(1)},${R.toFixed(1)},d)); float an=seed.z*6.283; mat2 rt=mat2(cos(an),-sin(an),sin(an),cos(an)); vec3 v=position; ${shape} v.xz=rt*v.xz; vec3 transformed=vec3(c.x,y-.03,c.y)+v*s; transformed.y+=(sx*v.x+sz*v.z)/3.*s; if(s<.02) transformed=vec3(0.,-9999.,0.);`,
          );
        s.fragmentShader = s.fragmentShader
          .replace(
            'void main() {',
            'varying vec2 vPart; varying vec4 vSeed; varying float vFar; uniform vec3 uPal[4];\nvoid main() {',
          )
          .replace('#include <map_fragment>', colour)
          .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n');
      };
      const o = new THREE.Mesh(seeds(g, n), m);
      o.frustumCulled = false;
      o.receiveShadow = true;
      this.group.add(o);
      return o;
    };
    // Tufts for the middle distance
    {
      const P: number[] = [],
        A: number[] = [],
        I: number[] = [];
      for (let b = 0; b < 13; b++) {
        const a = r() * 6.28,
          x = (r() - 0.5) * 0.95,
          z = (r() - 0.5) * 0.95,
          t = 0.15 + r() * 0.22,
          l = 0.05 + r() * 0.16,
          w = 0.017,
          dx = Math.cos(a),
          dz = Math.sin(a),
          o = P.length / 3;
        for (let k = 0; k < 2; k++) {
          const f = k / 2,
            q = l * f * f;
          P.push(
            x + dx * q - dz * w * (1 - f * 0.6),
            t * f,
            z + dz * q + dx * w * (1 - f * 0.6),
            x + dx * q + dz * w * (1 - f * 0.6),
            t * f,
            z + dz * q - dx * w * (1 - f * 0.6),
          );
          A.push(f, b / 13, f, b / 13);
        }
        P.push(x + dx * l, t, z + dz * l);
        A.push(1, b / 13);
        I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('part', new THREE.Float32BufferAttribute(A, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
      g.setIndex(I);
      this.meadow = grow(
        g,
        15000,
        62,
        'grass',
        'step(seed.w,smoothstep(.52,.80,mk.a)*uGrow)*smoothstep(8.,17.,d)',
        'v*=(.8+.6*seed.z)*(1.+d*.013); v.x+=part.x*part.x*(.07*sin(uTime*1.9+c.x*.35+c.y*.22)+.03*sin(uTime*4.3+c.y*1.7));',
        `{ float n=fract(vSeed.w*7.31), t=vPart.x; vec3 lo=vec3(.030,.056,.011), hi=mix(vec3(.13,.195,.038),mix(vec3(.21,.235,.060),vec3(.30,.27,.095),step(.86,n)),smoothstep(.35,1.,fract(vSeed.z*3.7))); diffuseColor.rgb=mix(lo,hi,t)*(.8+.4*n); }`,
      );
    }
    // A flower: a stem and a head with five petals, drawn on a small tilted card
    {
      const P: number[] = [],
        A: number[] = [],
        add = (q: number[][], a: number[][]) => {
          P.push(...q.flat());
          A.push(...a.flat());
        },
        w = 0.006,
        h = 0.3,
        s = 0.052;
      add(
        [
          [-w, 0, 0],
          [w, 0, 0],
          [w, h, 0],
          [-w, 0, 0],
          [w, h, 0],
          [-w, h, 0],
        ],
        [
          [9, 0],
          [9, 0],
          [9, 1],
          [9, 0],
          [9, 1],
          [9, 1],
        ],
      );
      for (const [tx, tz, hh] of [
        [0.35, 0.2, h],
        [-0.55, 0.4, h * 0.72],
      ]) {
        const c = (x: number, z: number) => [
          x * s + (hh === h ? 0 : 0.07),
          hh + x * s * tx + z * s * tz,
          z * s + (hh === h ? 0 : 0.05),
        ];
        add(
          [c(-1, -1), c(1, -1), c(1, 1), c(-1, -1), c(1, 1), c(-1, 1)],
          [
            [-1, -1],
            [1, -1],
            [1, 1],
            [-1, -1],
            [1, 1],
            [-1, 1],
          ],
        );
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('part', new THREE.Float32BufferAttribute(A, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
      this.flowers = grow(
        g,
        5200,
        34,
        'flower',
        'step(seed.w,smoothstep(.55,.80,mk.a)*uBloom)*step(.36,fract(sin(dot(floor(c/7.),vec2(12.9,78.2)))*437.5)+.25*seed.z)',
        'v*=(.75+.7*fract(seed.z*5.3))*(1.+d*.018); v.x+=v.y*(.16*sin(uTime*2.1+c.x*.6+c.y*.4));',
        `{ vec2 q=vPart; if(q.x>5.){ diffuseColor.rgb=vec3(.05,.10,.02); } else { float r=length(q), a=atan(q.y,q.x), pe=.62+.34*pow(abs(cos(a*2.5+vSeed.z*9.)),.6); if(r>pe) discard; vec3 pc=uPal[int(floor(fract(vSeed.w*57.3)*3.999))]; diffuseColor.rgb=pc*pc*(.55+.5*r)*(.9+.25*cos(a*5.)); diffuseColor.rgb=mix(vec3(.75,.42,.03),diffuseColor.rgb,smoothstep(.16,.24,r)); } }`,
      );
    }
    // Lavender: round bushes in long rows
    {
      const P: number[] = [],
        A: number[] = [],
        I: number[] = [];
      for (let b = 0; b < 84; b++) {
        const a = r() * 6.28,
          e = Math.sqrt(r()) * 1.12,
          L = 0.4 + r() * 0.17,
          dx = Math.cos(a) * Math.sin(e),
          dz = Math.sin(a) * Math.sin(e),
          dy = Math.cos(e),
          o = P.length / 3,
          w = 0.0052,
          hx = -Math.sin(a),
          hz = Math.cos(a);
        [
          [0, w * 0.4, 0],
          [0.55, w * 0.7, 0.3],
          [0.74, w * 2.5, 0.7],
          [1, w * 0.2, 1],
        ].forEach(([f, ww, k]) => {
          P.push(
            dx * L * f - hx * ww,
            dy * L * f,
            dz * L * f - hz * ww,
            dx * L * f + hx * ww,
            dy * L * f,
            dz * L * f + hz * ww,
          );
          A.push(k, b / 84, k, b / 84);
        });
        for (let k = 0; k < 3; k++)
          I.push(o + k * 2, o + k * 2 + 1, o + k * 2 + 2, o + k * 2 + 1, o + k * 2 + 3, o + k * 2 + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('part', new THREE.Float32BufferAttribute(A, 2));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(P.length).fill(1), 3));
      g.setIndex(I);
      this.spikes = grow(
        g,
        4600,
        42,
        'spike',
        'smoothstep(.42,.55,mk.g)',
        'v*=(1.05+.35*seed.w)*(1.+d*.006); v.x+=v.y*(.07*sin(uTime*1.7+c.x*.5+c.y*.3));',
        `{ vec3 st=mix(vec3(.035,.055,.022),vec3(.10,.13,.06),vPart.x*3.), pu=mix(vec3(.135,.058,.21),vec3(.40,.25,.58),fract(vPart.y*7.1+vSeed.w)*.7+.3*vPart.x); diffuseColor.rgb=mix(st,pu,smoothstep(.2,.45,vPart.x)); }`,
        'c.x=(floor(c.x/1.75)+.5)*1.75+(seed.z-.5)*.16;',
      );
    }
    // Birds, far up; they beat their wings and glide by turns
    {
      const g = new THREE.BufferGeometry(),
        P = [
          0, 0, -0.42, 0.09, 0, 0.05, -0.09, 0, 0.05, 0.09, 0, 0.05, 0, 0, 0.5, -0.09, 0, 0.05, 0.05, 0,
          -0.14, 0.62, 0, -0.1, 0.05, 0, 0.12, 0.62, 0, -0.1, 1.25, 0, 0.14, 0.05, 0, 0.12, -0.05, 0, -0.14,
          -0.05, 0, 0.12, -0.62, 0, -0.1, -0.62, 0, -0.1, -0.05, 0, 0.12, -1.25, 0, 0.14,
        ];
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      const fly = (n: number, near: boolean) => {
        const q = seeds(g, n),
          m = new THREE.ShaderMaterial({
            side: THREE.DoubleSide,
            uniforms: { ...u, ...this.k, ...land },
            vertexShader: `attribute vec4 seed; uniform vec3 uEye; uniform float uTime,uGround; varying vec4 vS; varying float vX; ${near ? LAND : ''} void main(){ vS=seed; vX=abs(position.x); vec3 p=position; float T=uTime*${near ? '.55' : '.055'}, a=${near ? 'seed.x*6.28+T*(.6+seed.y)' : 'T+(seed.x-.5)*.35'}; vec3 c,f; ${near ? `vec2 o=vec2(sin(a+seed.z*9.)*(4.+9.*seed.y)+3.*sin(a*2.7),cos(a*1.3+seed.w*7.)*(4.+9.*seed.x)+2.*cos(a*3.1)); vec2 w=(seed.xy-.5)*22.; w+=floor((uEye.xz-w)/22.+.5)*22.; c=vec3(w.x,0.,w.y); c.xz+=o*.35; c.y=hAt(c.xz)+.55+.35*sin(uTime*2.3+seed.z*30.)+.25*sin(uTime*5.1+seed.w*9.); f=normalize(vec3(cos(a+seed.z*9.),0.,-sin(a*1.3+seed.w*7.))); float fl=sin(uTime*21.+seed.w*50.); p*=.052; p.z*=1.5; p.y+=abs(p.x)*fl*1.3;` : `float R=210.+90.*sin(T*.7); c=vec3(sin(a)*R,58.+22.*sin(T*1.3)+(seed.y-.5)*16.+3.*sin(uTime*.6+seed.z*20.),cos(a*1.0)*R*.8-40.)+vec3((seed.z-.5)*26.,0.,(seed.w-.5)*26.); c.xz+=floor(uEye.xz/600.+.5)*600.; c.y+=uGround; f=normalize(vec3(cos(a)*R,0.,-sin(a)*R*.8)); float g2=smoothstep(-.2,.5,sin(uTime*.5+seed.w*20.)), fl=sin(uTime*(7.+2.*seed.y)+seed.z*30.)*g2+.25*(1.-g2); p*=1.15; p.y+=abs(p.x)*fl*.75;`} vec3 rt=normalize(cross(vec3(0.,1.,0.),-f)); vec3 w2=c+rt*p.x+vec3(0.,p.y,0.)-f*p.z; gl_Position=projectionMatrix*viewMatrix*vec4(w2,1.); }`,
            fragmentShader: near
              ? `varying vec4 vS; varying float vX; uniform vec3 uPal[4]; uniform float uNight; void main(){ if(uNight>.6) discard; vec3 c=uPal[int(floor(vS.w*3.999))]; c*=c; gl_FragColor=vec4(mix(c*1.2,vec3(.02),smoothstep(.75,1.15,vX))*(1.-uNight),1.); }`
              : `varying vec4 vS; varying float vX; uniform float uNight; void main(){ if(uNight>.7) discard; gl_FragColor=vec4(mix(vec3(.035,.038,.045),vec3(.20,.21,.23),smoothstep(.2,1.1,vX)*vS.y)*(1.-uNight*.8),1.); }`,
          }),
          o = new THREE.Mesh(q, m);
        o.frustumCulled = false;
        this.group.add(o);
        return o;
      };
      this.birds = fly(60, false);
      this.butter = fly(14, true);
    }
    // Specks that shine in the sunlight, petals, and fireflies after dark
    {
      const n = 1500,
        g = new THREE.BufferGeometry();
      g.setAttribute(
        'position',
        new THREE.BufferAttribute(
          new Float32Array(n * 3).map(() => r()),
          3,
        ),
      );
      g.setAttribute(
        'q',
        new THREE.BufferAttribute(
          new Float32Array(n * 2).map(() => r()),
          2,
        ),
      );
      this.motes = new THREE.Points(
        g,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { ...u, ...this.k, ...land },
          vertexShader: `attribute vec2 q; uniform vec3 uEye,uSun; uniform vec4 uPet; uniform float uTime,uPx,uNight,uFly; varying vec4 vC; varying float vK,vA; ${LAND} void main(){ float petal=step(q.x,uPet.w); vec3 B=petal>.5?vec3(34.,13.,34.):vec3(18.,6.,18.); vec3 p=position*B; if(petal>.5) p+=vec3(uTime*.55+sin(uTime*1.3+q.y*20.)*.6,-uTime*(.55+.4*q.y),sin(uTime+q.y*9.)*.5); else p+=vec3(sin(uTime*.21+q.y*30.),sin(uTime*.33+q.x*40.),cos(uTime*.18+q.y*17.))*(1.+uNight)+vec3(uTime*.16,0.,0.); p=mod(p-uEye+B*.5,B)-B*.5+uEye; float gy=hAt(p.xz); if(petal<.5&&uNight>.5) p.y=gy+.3+position.y*2.1; vec4 v=viewMatrix*vec4(p,1.); float d=max(-v.z,.01); gl_Position=projectionMatrix*v; vK=petal; vA=uTime*2.4+q.y*30.;
        vec3 dr=normalize(p-uEye); float fw=pow(max(dot(dr,uSun),0.),5.); float bl=pow(max(sin(uTime*(.7+q.x)+q.y*40.),0.),6.); vC=petal>.5?vec4(uPet.rgb*(.25+.9*smoothstep(-.1,.25,uSun.y)),1.):mix(vec4(vec3(1.,.93,.74)*(.10+1.5*fw),.55*smoothstep(0.,.2,uSun.y)),vec4(vec3(.75,1.,.22)*7.*bl,uFly*bl),step(.5,uNight)); vC.a*=smoothstep(.4,1.6,d)*(1.-smoothstep(B.x*.36,B.x*.48,d))*step(gy,p.y); gl_PointSize=clamp((petal>.5?34.:mix(5.,26.,step(.5,uNight)))/d,1.,40.)*uPx*step(.001,vC.a); }`,
          fragmentShader: `varying vec4 vC; varying float vK,vA; void main(){ vec2 p=gl_PointCoord*2.-1.; if(vK>.5){ p=mat2(cos(vA*.4),-sin(vA*.4),sin(vA*.4),cos(vA*.4))*p; p.y/=.25+.75*abs(cos(vA)); float r=length(p); if(r>.8+.2*p.x) discard; gl_FragColor=vec4(vC.rgb*(.8+.3*p.x),vC.a); return; } float r=length(p); if(r>1.) discard; gl_FragColor=vec4(vC.rgb,vC.a*exp(-r*r*4.)); }`,
        }),
      );
      this.motes.frustumCulled = false;
      this.motes.renderOrder = 9;
      this.group.add(this.motes);
    }
    this.group.visible = false;
  }
  open(id: string, liquid?: number) {
    const L = (this.on = LIFE[id] ?? null);
    this.group.visible = !!L;
    if (!L) return;
    const k = this.k,
      C = L.flowers?.[1] ?? ['#ffffff'];
    k.uPal.value.forEach((c, i) => c.set(C[i % C.length]));
    k.uGrow.value = L.grass ?? 0;
    k.uBloom.value = L.rows ? 0 : (L.flowers?.[0] ?? 0);
    k.uFly.value = L.flies ? 1 : 0;
    k.uLiq.value = liquid ?? -1e9;
    const p = new THREE.Color(L.petals ?? '#fff');
    k.uPet.value.set(p.r, p.g, p.b, L.petals ? 0.62 : 0);
    this.meadow.visible = !!L.grass;
    this.flowers.visible = k.uBloom.value > 0;
    this.spikes.visible = !!L.rows;
    this.birds.visible = !!L.birds;
    this.butter.visible = !!L.butter;
    (this.birds.geometry as THREE.InstancedBufferGeometry).instanceCount = L.birds ?? 0;
    (this.butter.geometry as THREE.InstancedBufferGeometry).instanceCount = L.butter ?? 0;
  }
  update(eye: THREE.Vector3, night: number, px: number, frost: number, ground: number, hidden: boolean) {
    if (!this.on) return;
    this.group.visible = !hidden;
    const k = this.k;
    k.uEye.value.copy(eye);
    k.uNight.value = night;
    k.uPx.value = px;
    k.uGround.value = ground;
    for (const m of [this.meadow, this.flowers, this.spikes]) {
      const g = m.geometry as THREE.InstancedBufferGeometry;
      g.instanceCount = Math.round(g.userData.n * this.amount);
    }
    this.flowers.visible = k.uBloom.value > 0 && frost < 0.4;
    this.butter.visible = !!this.on.butter && frost < 0.3;
    this.meadow.visible = !!this.on.grass && frost < 0.6;
  }
}
