import * as THREE from 'three';
import { mirrorCamera, sheet, WATER } from '../lib/water';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import type { Stage } from '../lib/pipeline';
import {
  HAZE,
  Pictures,
  WILD,
  air,
  dice,
  fbm,
  groundStack,
  inAir,
  noise,
  ridge,
  seeds,
  sow,
  inView,
  type Seed,
} from '../lib/wildkit';
import { Beast } from '../lib/beasts';
import type { Place } from '../data/places';

const { clamp, lerp, degToRad: rad, smoothstep: SS } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const step = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const wildQ = { tex: 1024, shadow: 4096, plants: 1, mirror: 0.5, rings: 230 };

/** Measured heights of real places. `size` is the width of the square in metres, `at` where you stand in it (0..1). */
const DEM = new Map<string, Float32Array>(),
  DN = 640;
async function measured(d: NonNullable<Place['land']['dem']>) {
  if (DEM.has(d.file)) return;
  const a = new Uint16Array(await (await fetch(`${WILD}dem/${d.file}.bin`)).arrayBuffer()),
    f = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) f[i] = (a[i] / 65535) * d.high;
  DEM.set(d.file, f);
}
const cub = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
function demAt(f: Float32Array, u: number, v: number) {
  u = clamp(u, 0, 1) * (DN - 1);
  v = clamp(v, 0, 1) * (DN - 1);
  const i = Math.floor(u),
    j = Math.floor(v),
    s = u - i,
    t = v - j,
    g = (a: number, b: number) => f[clamp(j + b, 0, DN - 1) * DN + clamp(i + a, 0, DN - 1)],
    r = (b: number) => cub(g(-1, b), g(0, b), g(1, b), g(2, b), s);
  return cub(r(-1), r(0), r(1), r(2), t);
}
/** The shape of the land, the same for the ground, the plants and the animals. */
export function landOf(p: Place) {
  const L = p.land,
    s = L.seed * 17.3,
    w = L.water,
    dm = L.dem,
    dem = dm ? DEM.get(dm.file)! : null,
    d0 = dm ? demAt(dem!, dm.at[0], dm.at[1]) : 0;
  return (x: number, z: number) => {
    const r = Math.hypot(x, z),
      q = 9 + s;
    let h = fbm(x / 7 + q, z / 7, 3) * L.bumps + fbm(x / 34 + q, z / 34 + 5, 3) * L.bumps * 2.2;
    if (dm) {
      const u = x / dm.size + dm.at[0],
        v = z / dm.size + dm.at[1];
      h += demAt(dem!, u, v) - d0;
      if (dm.size > 9000) {
        const k = step(300, 2500, r);
        h +=
          k *
          (fbm(x / 420 + q, z / 420, 5) * 34 +
            (ridge(x / 900 + q, z / 900, 5) - 0.4) * 60 * step(20, 600, demAt(dem!, u, v) - d0));
      }
    }
    const far = step(40, 300, r);
    h += (fbm(x / 210 + q, z / 210 + 2, 4) + 0.12) * L.roll * far;
    if (L.dunes) {
      const n = fbm(x / 160 + q, z / 160, 2),
        t = (x * 0.35 + z) / 62 + n * 2.2,
        f = t - Math.floor(t);
      h +=
        (f < 0.72 ? step(0, 0.72, f) : 1 - step(0.72, 1, f)) *
        L.dunes *
        (0.45 + 0.55 * step(20, 200, r)) *
        (0.6 + n) *
        (0.25 + 0.75 * step(8, 70, r));
    }
    if (L.pits)
      for (const [cx, cz, cr, cd] of L.pits) {
        const d = Math.hypot(x - cx, z - cz) / cr;
        if (d < 2.4)
          h += d < 1 ? -cd * (1 - d * d) + cd * 0.24 * d * d * d : cd * 0.24 * Math.exp(-(d - 1) * 3.2);
      }
    const m = L.mount;
    if (m) {
      const k =
        step(m.from, m.to, r) *
        (m.gap === undefined
          ? 1
          : 1 -
            (1 - (m.low ?? 0.2)) *
              Math.exp(-(((((Math.atan2(x, -z) * 57.3 - m.gap + 540) % 360) - 180) / (m.wide ?? 26)) ** 2)));
      if (k > 0) {
        let e =
          m.kind === 'mesa'
            ? (() => {
                const n = fbm(x / m.scale + q, z / m.scale, 5) * 1.35 + 0.42,
                  t = clamp(n, 0, 1) * 3,
                  f = Math.floor(t),
                  g = t - f;
                return (f + step(0.62, 0.86, g) + g * 0.1) / 3;
              })()
            : m.kind === 'dome'
              ? Math.max(0, fbm(x / m.scale + q, z / m.scale, 4) + 0.35)
              : ridge(x / m.scale + q, z / m.scale, 7) ** 1.35;
        if (m.kind === 'ridge')
          e +=
            (ridge(x / (m.scale * 0.21) + q, z / (m.scale * 0.21) + 7, 5) - 0.45) *
            0.3 *
            Math.min(1, e * 1.6);
        e += fbm(x / 60, z / 60, 3) * 0.02;
        h += e * m.amp * k;
      }
    }
    if (w) {
      let k: number;
      if (w.sea !== undefined) {
        const a = rad(w.sea),
          u = x * Math.sin(a) - z * Math.cos(a),
          t = x * Math.cos(a) + z * Math.sin(a);
        k = (u - w.edge! + fbm(t / 46 + q, u / 90, 3) * 16) / 26;
      } else {
        const u = (x - w.x!) / w.rx!,
          t = (z - w.z!) / w.rz!;
        k = (1 - Math.hypot(u, t) + fbm(x / 26 + q, z / 26, 4) * 0.42 * (1 + 0.0 * r)) * 2.6;
      }
      const y = w.level;
      h = lerp(h, y + 0.55 + fbm(x / 11, z / 11, 3) * 0.35, step(-2.4, -0.2, k) * (1 - step(0.4, 1, k)));
      h = Math.min(
        h,
        lerp(h, y - w.depth * step(0, 2.4, k) + 0.5 * (1 - step(0, 0.45, k)), step(-0.25, 0.35, k)),
      );
    }
    if (L.pools) {
      const n = fbm(x / 13 + q * 3, z / 13, 3);
      h = lerp(
        h,
        w!.level - 0.35,
        step(0.1, 0.26, n) * (1 - step(120, 260, r)) * L.pools * step(4.5, 9, Math.hypot(x, z)),
      );
    }
    return h;
  };
}
interface Walker {
  b: Beast;
  from: THREE.Vector3;
  to: THREE.Vector3;
  d: number;
  fly: number;
  v: number;
  go: number;
  follow: boolean;
}

/** Light, land, plants, water and animals of one place. */
class Build {
  scene = new THREE.Scene();
  sun = new THREE.DirectionalLight(0xffffff, 1);
  sunDir = V();
  height: (x: number, z: number) => number;
  walkers: Walker[] = [];
  private junk: { dispose(): void }[] = [];
  water: THREE.Mesh | null = null;
  sky!: THREE.Mesh;
  motes: THREE.Points | null = null;
  mirror: THREE.WebGLRenderTarget | null = null;
  strip!: THREE.DataTexture;
  hide: THREE.Object3D[] = [];
  sown: THREE.Object3D[] = [];
  mats: THREE.ShaderMaterial[] = [];
  uni: Record<string, { value: unknown }> = {};
  constructor(public p: Place) {
    this.height = () => 0;
  }
  private keep<T extends { dispose(): void }>(x: T) {
    this.junk.push(x);
    return x;
  }
  dispose() {
    for (const j of this.junk) j.dispose();
    this.scene.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
    });
  }
  private async skyData() {
    const p = this.p,
      S = p.sky,
      W = 1024,
      H = 264;
    let d: Float32Array;
    if (S.photo) {
      const t = await new HDRLoader().setDataType(THREE.FloatType).loadAsync(`${WILD}sky/${S.photo}.hdr`);
      d = t.image.data as Float32Array;
      if (t.flipY) {
        const n = new Float32Array(d.length),
          row = W * 4;
        for (let y = 0; y < H; y++) n.set(d.subarray(y * row, (y + 1) * row), (H - 1 - y) * row);
        d = n;
      }
      t.dispose();
    } else {
      d = new Float32Array(W * H * 4);
      const T = S.top!,
        B = S.low!,
        G = S.glow ?? [0, 0, 0];
      for (let y = 0; y < H; y++) {
        const alt = Math.max(0, (Math.PI / 2) * (1 - y / 256)),
          k = Math.pow(1 - Math.sin(alt), S.curve ?? 3);
        for (let x = 0; x < W; x++) {
          const az = ((x + 0.5) / W - 0.5) * 6.28318,
            c =
              Math.cos(alt) * Math.cos(rad(p.sunAlt)) * Math.cos(az) +
              Math.sin(alt) * Math.sin(rad(p.sunAlt)),
            g = Math.pow(Math.max(c, 0), S.halo ?? 60);
          for (let i = 0; i < 3; i++) d[(y * W + x) * 4 + i] = T[i] + (B[i] - T[i]) * k + G[i] * g;
        }
      }
    }
    const sat = S.sat ?? 1,
      tint = S.tint ?? [1, 1, 1],
      gain = S.gain ?? 1,
      half = new Uint16Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const o = i * 4,
        l = d[o] * 0.2126 + d[o + 1] * 0.7152 + d[o + 2] * 0.0722;
      for (let k = 0; k < 3; k++) {
        d[o + k] = Math.max(0, l + (d[o + k] - l) * sat) * tint[k] * gain;
        half[o + k] = THREE.DataUtils.toHalfFloat(Math.min(d[o + k], 60));
      }
      half[o + 3] = 15360;
    }
    const tex = this.keep(new THREE.DataTexture(half, W, H, THREE.RGBAFormat, THREE.HalfFloatType));
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.needsUpdate = true;
    // the colour of far air: the sky low over the horizon, smoothed
    const n = 64,
      m = 8,
      out = new Float32Array(n * m * 4),
      ht = p.haze.tint ?? [1, 1, 1],
      shift = p.sunAz - (S.at ?? 0);
    for (let j = 0; j < m; j++)
      for (let i = 0; i < n; i++) {
        const alt = Math.asin(Math.min(1, ((j + 0.5) / m) * 0.5)) * 57.3 + 3,
          az = ((i + 0.5) / n) * 360 - 180 - shift,
          c = [0, 0, 0];
        let w = 0;
        for (let a = -4; a <= 4; a++)
          for (let b = -1; b <= 1; b++) {
            const x = Math.floor((((az + a * 5) / 360 + 0.5 + 4) % 1) * W),
              y = clamp(Math.round(((90 - alt - b * 2) / 180) * 512), 0, H - 1),
              g = Math.exp(-a * a * 0.12);
            for (let k = 0; k < 3; k++) c[k] += Math.min(d[(y * W + x) * 4 + k], 6) * g;
            w += g;
          }
        for (let k = 0; k < 3; k++) out[(j * n + i) * 4 + k] = (c[k] / w) * ht[k];
        out[(j * n + i) * 4 + 3] = 1;
      }
    const hd = new Uint16Array(out.length);
    for (let i = 0; i < out.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(out[i]);
    this.strip = this.keep(new THREE.DataTexture(hd, n, m, THREE.RGBAFormat, THREE.HalfFloatType));
    this.strip.minFilter = this.strip.magFilter = THREE.LinearFilter;
    this.strip.wrapS = THREE.RepeatWrapping;
    this.strip.needsUpdate = true;
    return tex;
  }
  /** Sets the shared air to this place. */
  breathe() {
    const p = this.p,
      h = p.haze;
    air.tHz.value = this.strip;
    air.uSunD.value.copy(this.sunDir);
    air.uSunK.value.set(...p.sun).multiplyScalar(p.sunK);
    air.uHz.value.set(h.air, h.mist ?? 0, h.top ?? 6, 1);
    air.uHzY.value = h.base ?? 0;
    air.uWind.value = p.wind ?? 1;
    air.uGlow.value = h.glow ?? 1;
  }
  async make(r: THREE.WebGLRenderer, tick: (k: number) => void) {
    const p = this.p,
      Q = wildQ,
      a = rad(p.sunAz),
      e = rad(p.sunAlt);
    this.sunDir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    if (p.land.dem) await measured(p.land.dem);
    this.height = landOf(p);
    const [skyT, stack] = await Promise.all([this.skyData(), groundStack(p.ground, Q.tex)]);
    tick(0.3);
    this.breathe();
    // sky
    const skyM = this.keep(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: true,
        uniforms: {
          ...air,
          tS: { value: skyT },
          uAz: { value: rad(p.sunAz - (p.sky.at ?? 0)) },
          uSun: { value: V(p.sky.disc ?? 0, p.sky.stars ?? 0, p.sky.photo ? 1 : 0) },
          uMoon: {
            value: p.sky.moon
              ? new THREE.Vector4(rad(p.sky.moon[0]), rad(p.sky.moon[1]), rad(p.sky.moon[2]), p.sky.moon[3])
              : new THREE.Vector4(0, 0, 0, 0),
          },
          uLow: { value: p.haze.sky ?? 1 },
          uEnv: { value: 0 },
          uBlue: { value: p.sky.earth ? 1 : 0 },
          uFl: { value: V(...p.bounce) },
        },
        vertexShader:
          'varying vec3 vD; void main(){ vD=position; vec4 q=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=q.xyww; }',
        fragmentShader: `varying vec3 vD; uniform sampler2D tS; uniform float uAz,uLow,uEnv,uBlue; uniform vec3 uSun,uFl; uniform vec4 uMoon; ${HAZE}
      float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); } float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
      void main(){ vec3 d=normalize(vD); float alt=asin(clamp(d.y,-1.,1.)), az=atan(d.x,-d.z)-uAz; vec2 uv=vec2(az*.1591549+.5,clamp((1.5707963-alt)/3.14159265*512./264.,.002,.985)); vec2 dx=dFdx(uv), dy=dFdy(uv); if(abs(dx.x)>.5) dx.x=0.; if(abs(dy.x)>.5) dy.x=0.; vec3 c;
        if(uSun.z>.5){ vec2 P=d.xz/(max(d.y,0.)+.16)*3.; vec2 w=vec2(fb(P*2.4+uTime*.004),fb(P*2.4+17.-uTime*.003))-.48; vec2 w2=vec2(fb(P*9.+3.),fb(P*9.+29.))-.48; vec2 f=(w+w2*.8)*vec2(.0052/max(cos(alt),.2),.010)*smoothstep(-.02,.2,d.y); c=textureGrad(tS,uv+f,dx,dy).rgb; vec3 s=textureLod(tS,uv+f*3.+vec2(.004,.004),0.).rgb; float l=max(c.r,max(c.g,c.b)), wh=1.-(l-min(c.r,min(c.g,c.b)))/max(l,1e-3); c*=1.+(fb(P*3.6+uTime*.008)-.47)*.34*smoothstep(.35,.9,wh)*smoothstep(.02,.30,d.y); } else c=textureGrad(tS,uv,dx,dy).rgb;
        if(uSun.y>0.){ vec3 q=d*190., i=floor(q); float s=h1(i.xy+i.z*37.17); vec3 f=fract(q)-.5; if(s>.986) c+=vec3(.9,.95,1.)*exp(-dot(f,f)*46.)*pow((s-.986)/.014,3.)*3.*uSun.y; }
        if(uSun.x>12.){ float R=radians(uSun.x*.265), a=acos(clamp(dot(d,uSunD),-1.,1.))/R; if(a<1.){ vec3 rt=normalize(cross(uSunD,vec3(0.,1.,.001))), up=cross(rt,uSunD); vec2 q=vec2(dot(d,rt),dot(d,up))*4./R*.6; float g=fb(q*1.6+uTime*.004)*.6+fb(q*6.-uTime*.01)*.4; c=mix(vec3(1.,.15,.025),vec3(1.,.40,.11),smoothstep(.25,.75,g))*mix(.45,1.1,sqrt(max(1.-a*a,0.)))*mix(1.15,.42,smoothstep(60.,180.,uSun.x)); } else c+=vec3(1.,.2,.05)*exp(-(a-1.)*3.2)*.3; }
        if(uMoon.w>0.){ vec3 m=vec3(sin(uMoon.x)*cos(uMoon.y),sin(uMoon.y),-cos(uMoon.x)*cos(uMoon.y)); vec3 rt=normalize(cross(m,vec3(0,1,0))), up=cross(rt,m); vec2 q=vec2(dot(d,rt),dot(d,up))/sin(uMoon.z); float k=length(q); if(k<1.&&dot(d,m)>0.){ vec3 n=rt*q.x+up*q.y-m*sqrt(1.-k*k); float sh=clamp(dot(n,uSunD)*1.4+.02,0.,1.), t=fb(q*2.4+4.)*.6+fb(q*9.)*.4; if(uBlue>.5){ float cl=smoothstep(.45,.75,fb(q*vec2(2.6,4.2)+1.7)); vec3 e=mix(mix(vec3(.02,.09,.30),vec3(.16,.17,.07),smoothstep(.52,.60,t)),vec3(1.),cl)*(.6+.4*sqrt(1.-k*k))+vec3(.12,.3,.8)*pow(k,6.)*.5; c+=e*sh*uMoon.w*smoothstep(1.,.985,k); } else c+=vec3(1.,.97,.9)*sh*(.45+.75*smoothstep(.3,.62,t))*uMoon.w*smoothstep(1.,.97,k); } }
        float k=dot(d,uSunD); c+=uSunK*(smoothstep(cos(.0085*max(uSun.x,1.)),cos(.0062*max(uSun.x,1.)),k)*(uEnv>.5?0.:14.)*step(.01,uSun.x)*step(uSun.x,12.)+pow(max(k,0.),900.)*.8*step(.01,uSun.x)*step(uSun.x,12.));
        vec3 A=airCol(normalize(vec3(d.x,max(d.y,0.),d.z))); c=mix(c,A,uLow*exp(-max(d.y,0.)*11.)); if(d.y<0.) c=mix(A,uFl,uEnv>.5?smoothstep(0.,-.25,d.y):0.);
        gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.sky = new THREE.Mesh(this.keep(new THREE.SphereGeometry(1, 48, 32)), skyM);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 5;
    this.scene.add(this.sky);
    {
      const s = new THREE.Scene(),
        m = new THREE.Mesh(this.sky.geometry, skyM),
        g = new THREE.PMREMGenerator(r);
      skyM.uniforms.uEnv.value = 1;
      skyM.vertexShader = skyM.vertexShader;
      s.add(m);
      m.frustumCulled = false;
      const t = this.keep(g.fromScene(s, 0.012, 0.1, 100));
      skyM.uniforms.uEnv.value = 0;
      g.dispose();
      this.scene.environment = t.texture;
      this.scene.environmentIntensity = p.env;
    }
    // the Sun
    const L = this.sun;
    L.color.setRGB(...p.sun);
    L.intensity = p.sunK * Math.PI;
    L.castShadow = true;
    L.shadow.mapSize.set(Q.shadow, Q.shadow);
    const sc = L.shadow.camera,
      W = p.shade ?? 62;
    sc.left = sc.bottom = -W;
    sc.right = sc.top = W;
    sc.near = 1;
    sc.far = 420;
    L.shadow.bias = -0.0006;
    L.shadow.normalBias = 0.05;
    L.shadow.radius = 2.2;
    L.shadow.autoUpdate = false;
    L.shadow.needsUpdate = true;
    this.scene.add(L, L.target);
    await this.ground(stack);
    tick(0.45);
    await this.plants(r, tick);
    this.pond();
    this.dust();
    await Promise.all(
      p.beasts.map(async (o, i) => {
        const b = await new Beast(o.id, o.size ?? 1, i + 1).ready();
        this.scene.add(b.group);
        const f = V(o.from[0], 0, o.from[1]),
          t = V(o.to[0], 0, o.to[1]),
          len = f.distanceTo(t);
        b.phase = i * 0.37;
        if (o.roar === undefined) b.roar = 0;
        this.walkers.push({
          b,
          from: f,
          to: t,
          d: (o.off ?? 0) * len,
          fly: o.fly ?? 0,
          v: o.fly ? (o.speed ?? 9) : b.pace * (o.speed ?? 1),
          go: o.stand ? 0 : 1,
          follow: !o.fly,
        });
      }),
    );
    tick(0.95);
    this.move(0, 0);
    L.target.position.set(0, this.height(0, -W * 0.45), -W * 0.45);
    L.position.copy(L.target.position).addScaledVector(this.sunDir, 210);
    L.target.updateMatrixWorld();
  }
  private async ground(stack: [THREE.DataArrayTexture, THREE.DataArrayTexture]) {
    const p = this.p,
      H = this.height,
      L = p.land,
      R = Math.round(wildQ.rings * (p.fine ?? 1)),
      C = Math.round(R * 1.6),
      r1 = p.reach ?? 5200,
      P = new Float32Array((R * C + 1) * 3),
      N = new Float32Array(P.length),
      W = new Float32Array((R * C + 1) * 4),
      I: number[] = [],
      rr = (j: number) => {
        const t = j / (R - 1);
        return 0.5 + 60 * t * t * 0.9 + (r1 - 60) * Math.pow(t, p.curve ?? 6.2);
      };
    P[1] = H(0, 0);
    N[1] = 1;
    const lvl = L.water?.level ?? -999,
      s = L.seed * 5.1;
    for (let j = 0; j < R; j++)
      for (let i = 0; i < C; i++) {
        const a = ((i + (j % 2) * 0.5) / C) * 6.28318,
          x = Math.sin(a) * rr(j),
          z = Math.cos(a) * rr(j),
          o = 1 + j * C + i;
        P.set([x, H(x, z), z], o * 3);
        if (j < R - 1) {
          const u = 1 + j * C + ((i + 1) % C),
            n = o + C,
            m = u + C;
          if (j % 2) I.push(o, m, u, o, n, m);
          else I.push(o, n, u, u, n, m);
        } else 0;
      }
    for (let i = 0; i < C; i++) I.push(0, 1 + i, 1 + ((i + 1) % C));
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    g.attributes.normal.needsUpdate = true;
    const nn = g.attributes.normal;
    if (nn.getY(60) < 0) {
      for (let i = 0; i < I.length; i += 3) {
        const t = I[i + 1];
        I[i + 1] = I[i + 2];
        I[i + 2] = t;
      }
      g.setIndex(I);
      g.computeVertexNormals();
    }
    const M = g.attributes.normal,
      [k1, k2, k3] = L.mix ?? [0, 0, 0];
    for (let i = 0; i < W.length / 4; i++) {
      const x = P[i * 3],
        y = P[i * 3 + 1],
        z = P[i * 3 + 2],
        sl = 1 - M.getY(i),
        r = Math.hypot(x, z),
        rock = clamp(step(k2 * 0.55, k2 * 1.25, sl + noise(x / 23, z / 23) * 0.05), 0, 1),
        top = L.cap
          ? step(L.cap[0], L.cap[1], y + fbm(x / 90, z / 90, 3) * L.cap[2]) * (1 - step(0.32, 0.6, sl))
          : 0,
        shore =
          lvl > -900 && L.beach !== 0
            ? 1 - step(lvl + 0.35, lvl + (L.beach ?? 1.1), y + noise(x / 5, z / 5) * 0.3)
            : 0,
        b =
          step(
            -0.12,
            0.28,
            fbm(x / 15 + s, z / 15, 3) * (1 - 0.85 * step(70, 260, r)) +
              fbm(x / 120 + s, z / 120, 2) * 0.6 +
              k1,
          ) * (r < 1e4 ? 1 : 0),
        sp = Math.max(
          top,
          shore,
          step(0.62 - k3, 0.8 - k3, noise(x / 9 + 40, z / 9) * 0.5 * (1 - step(70, 260, r)) + 0.5),
        );
      W[i * 4 + 2] = rock * (1 - shore);
      const l = (1 - rock) * (1 - sp);
      W[i * 4 + 3] = sp * (1 - rock * (1 - shore));
      W[i * 4] = l * (1 - b);
      W[i * 4 + 1] = l * b;
    }
    g.setAttribute('aW', new THREE.BufferAttribute(W, 4));
    const shT = (this.uni.tSh = { value: null as THREE.Texture | null }),
      tint = p.groundTint ?? [
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
        [1, 1, 1],
      ];
    const mat = this.keep(
      inAir(new THREE.MeshStandardMaterial({ roughness: 1 }), {
        key: `ground${p.wet ? 1 : 0}`,
        uni: {
          tC: { value: stack[0] },
          tN: { value: stack[1] },
          tSh: shT,
          uTile: { value: new THREE.Vector4(...(p.tile ?? [2.4, 2.4, 6, 2.6])) },
          uTint: { value: tint.map((c) => V(...(c as [number, number, number]))) },
          uLvl: { value: lvl },
          uWet: { value: p.wet ?? 0 },
          uRelief: { value: p.relief ?? 1 },
          uLava: { value: p.lava ?? 0 },
          uWoods: { value: new THREE.Vector4(...(p.woods ?? [0, 0, 0]), p.woods ? 1 : 0) },
        },
        vert: (s) =>
          s
            .replace(
              '#include <common>',
              '#include <common>\nattribute vec4 aW; varying vec4 vW; varying vec3 vGN;',
            )
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=aW; vGN=normal;'),
        frag: (s) =>
          s
            .replace(
              '#include <common>',
              `#include <common>
        precision highp sampler2DArray; uniform sampler2DArray tC,tN; uniform sampler2D tSh; uniform vec4 uTile; uniform vec3 uTint[4]; uniform vec4 uWoods; uniform float uLava; vec3 gE=vec3(0.); uniform float uLvl,uWet,uRelief; float gS; varying vec4 vW; varying vec3 vGN; vec3 gN; float gR;
        float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+1.),f.x),f.y); }
        /** Shifts the photo from patch to patch, so that it never visibly repeats. */
        void pick(vec2 uv,float l,out vec3 c,out vec3 n){ vec2 dx=dFdx(uv)*1.25,dy=dFdy(uv)*1.25; float k=vn(uv*.42)*8., ia=floor(k), f=k-ia; vec2 a=sin(vec2(3.,7.)*ia)*.5, b=sin(vec2(3.,7.)*(ia+1.))*.5; vec3 ca=textureGrad(tC,vec3(uv+a,l),dx,dy).rgb, cb=textureGrad(tC,vec3(uv+b,l),dx,dy).rgb; float m=smoothstep(.2,.8,f-.3*dot(ca-cb,vec3(1.))); c=mix(ca,cb,m); n=mix(textureGrad(tN,vec3(uv+a,l),dx,dy).rgb,textureGrad(tN,vec3(uv+b,l),dx,dy).rgb,m); }`,
            )
            .replace(
              '#include <map_fragment>',
              `
        { vec3 N0=normalize(vGN); vec4 w=vW; float D=length(vWP-cameraPosition); vec3 col=vec3(0.), dn=vec3(0.); float ro=0., sum=0.; vec3 C[4]; vec3 T[4]; float hh[4]; float best=0.;
          for(int i=0;i<4;i++){ C[i]=vec3(0.); T[i]=vec3(.5,.5,.9); hh[i]=0.; if(w[i]<.004) continue; float t=uTile[i]; vec2 uv=vWP.xz/t; if(i==2){ vec3 q=abs(N0); if(max(q.x,q.z)>.42) uv=(q.x>q.z?vWP.zy:vWP.xy)/t; } vec3 c,n; pick(uv,float(i),c,n); float far=smoothstep(t*7.,t*60.,D); if(far>.01){ vec3 c2,n2; pick(uv*.137+.31,float(i),c2,n2); c=mix(c,c2,far*.62); n=mix(n,n2,far*.7); if(D>t*150.){ pick(uv*.021+.7,float(i),c2,n2); float f2=smoothstep(t*150.,t*600.,D)*.55; c=mix(c,c2,f2); n=mix(n,n2,f2); } } C[i]=c*uTint[i]; T[i]=n; hh[i]=w[i]*(.35+dot(c,vec3(.5,.9,.3))*1.6)+w[i]*.6; best=max(best,hh[i]); }
          for(int i=0;i<4;i++){ float k=max(hh[i]-best+.16,0.)*step(.004,w[i]); vec2 nx=T[i].xy*2.-1.; vec3 d=vec3(nx.x,0.,-nx.y); if(i==2){ vec3 q=abs(N0); if(max(q.x,q.z)>.42) d=q.x>q.z?vec3(0.,-nx.y,nx.x):vec3(nx.x,-nx.y,0.); } col+=C[i]*k; dn+=d*k; ro+=T[i].z*k; sum+=k; } sum=max(sum,1e-4); col/=sum; dn/=sum; ro/=sum;
          float big=vn(vWP.xz*.045)*.6+vn(vWP.xz*.23+9.)*.4; col*=.78+.44*big; vec2 su=vWP.xz/900.+.5; float sh=1.; if(D>40.&&su.x>0.&&su.x<1.&&su.y>0.&&su.y<1.) sh=mix(1.,texture2D(tSh,su).r,smoothstep(40.,70.,D)); col*=sh;
          if(uWoods.w>0.&&D>180.){ float q=vn(vWP.xz*.16)*.5+vn(vWP.xz*.42)*.5, z=vn(vWP.xz*.006+3.)*.65+vn(vWP.xz*.021)*.35, k=smoothstep(180.,460.,D)*smoothstep(.36,.50,z+(N0.y-.86)*.9)*smoothstep(.60,.74,N0.y); float lod=smoothstep(1700.,350.,D); col=mix(col,uWoods.rgb*mix(1.,.45+1.1*q,lod)*(.8+.5*z),k); vec2 e=vec2(vn(vWP.xz*.3)-.5,vn(vWP.xz*.3+31.)-.5); dn+=vec3(e.x,0.,e.y)*2.6*k*lod; }
          float wet=clamp((uLvl+.42-vWP.y)*2.6,0.,1.), pud=0.; if(uWet>0.){ float q=vn(vWP.xz*.33+3.)*.6+vn(vWP.xz*1.1)*.3+vn(vWP.xz*4.)*.1; pud=smoothstep(.62-.16*uWet,.68-.16*uWet,q)*smoothstep(.985,.997,N0.y)*smoothstep(140.,30.,D); wet=max(wet,max(pud,uWet*.55)); } col*=mix(1.,.42,wet); ro=mix(ro,1.,.62); ro=mix(ro,.30,wet*.8); ro=mix(ro,.045,pud); dn*=1.-pud*.96;
          if(uLava>0.){ vec2 q=vWP.xz*.16; q+=vec2(vn(q*2.3),vn(q*2.3+7.))*.9; float c1=abs(vn(q)-.5), c2=abs(vn(q*2.7+5.)-.5)*1.6, pt=smoothstep(.42,.72,vn(vWP.xz*.028+2.)+.16*uLava)*smoothstep(.80,.97,N0.y); float cr=smoothstep(.085,.0,min(c1,c2))*pt; float hot=cr*(.75+.25*sin(uTime*.8+vn(vWP.xz*.3)*12.)); gE=mix(vec3(1.,.10,.01),vec3(1.,.52,.12),hot*hot)*hot*hot*9.*uLava; col*=1.-.6*smoothstep(.2,.0,min(c1,c2))*pt; }
          diffuseColor.rgb=col; gN=normalize(N0+dn*uRelief*mix(1.,.55,smoothstep(20.,400.,D))); gR=clamp(ro,.04,1.); gS=mix(.10,1.,wet); }`,
            )
            .replace(
              '#include <lights_fragment_end>',
              '#include <lights_fragment_end>\ntotalEmissiveRadiance+=gE; reflectedLight.directSpecular=min(reflectedLight.directSpecular*gS,vec3(1.1));',
            )
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=gR;')
            .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);'),
      }),
    );
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    m.castShadow = false;
    m.frustumCulled = false;
    this.scene.add(m);
  }
  private async plants(r: THREE.WebGLRenderer, tick: (k: number) => void) {
    const p = this.p,
      H = this.height,
      lvl = p.land.water?.level ?? -999,
      list = p.plants,
      all = await Promise.all(list.map((q) => seeds(q.id))),
      far: { p: THREE.Vector3; s: number; k: number }[] = [],
      farS: Seed[] = [],
      shade = document.createElement('canvas'),
      S = 1024,
      g = ((shade.width = shade.height = S), shade.getContext('2d')!),
      up = V(0, 1, 0);
    g.fillStyle = '#fff';
    g.fillRect(0, 0, S, S);
    const px = (x: number) => (x / 900 + 0.5) * S,
      dir = V(-this.sunDir.x, 0, -this.sunDir.z).divideScalar(Math.max(this.sunDir.y, 0.12));
    const lens = (p.shots ?? []).flatMap((s) =>
      [0, 0.25, 0.5, 0.75, 1].map((k) => [lerp(s.a[0], s.b[0], k), lerp(s.a[2], s.b[2], k)]),
    );
    list.forEach((q, qi) => {
      const sd = all[qi],
        rnd = dice(qi * 911 + p.land.seed * 7 + 3),
        n = Math.round(q.n * (q.small ? wildQ.plants : 1)),
        sets = sd.map(() => [] as THREE.Matrix4[]),
        f0 = farS.length,
        limit = q.near ?? 95;
      if (q.far) farS.push(...sd);
      let made = 0;
      for (let t = 0; t < n * 14 && made < n; t++) {
        const c = q.clump ?? 0,
          a = rnd() * 6.28318,
          d = Math.sqrt(lerp(q.r[0] ** 2, q.r[1] ** 2, Math.pow(rnd(), 1 / (q.dense ?? 1))));
        let x = Math.sin(a) * d,
          z = -Math.cos(a) * d;
        if (q.at) {
          const o = q.at[made % q.at.length];
          x = o[0];
          z = o[1];
        } else {
          if (c && fbm(x / c + qi * 3.1, z / c, 3) < 0.04) continue;
          if (p.clear && p.clear.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr) && !q.small)
            continue;
          if (q.small && lens.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 1.5)) continue;
          if (p.path && !q.small && Math.abs(Math.atan2(x, -z) * 57.3) < 48 && d > p.path[0] && d < p.path[1])
            continue;
        }
        const y = H(x, z),
          sl = Math.hypot(H(x + 0.6, z) - y, H(x, z + 0.6) - y) / 0.6;
        if (!q.at) {
          if (
            y < lvl + (q.shore ?? 0.35) ||
            sl > (q.steep ?? 0.75) ||
            (q.edge && y > lvl + q.edge) ||
            (q.max && y > q.max)
          )
            continue;
        }
        const v = Math.floor(rnd() * sd.length),
          k = lerp(q.s[0], q.s[1], rnd()) / (q.tall ? sd[v].height : 1),
          yaw = rnd() * 6.28318;
        made++;
        if (q.far) {
          g.fillStyle = 'rgba(0,0,0,.5)';
          const h = sd[v].height * k * 0.5,
            w = sd[v].width * k * 0.42;
          const cx = px(x + dir.x * h),
            cy = px(z + dir.z * h);
          g.filter = 'blur(1.5px)';
          g.beginPath();
          g.ellipse(cx, cy, ((w + h * 0.7) / 900) * S, (w / 900) * S, Math.atan2(dir.z, dir.x), 0, 6.3);
          g.fill();
        }
        if (q.far && Math.hypot(x, z + 12) > limit) {
          far.push({ p: V(x, y - 0.1, z), s: k, k: f0 + v });
          continue;
        }
        const e =
            q.small || q.lie
              ? V(H(x - 0.3, z) - H(x + 0.3, z), 0.6, H(x, z - 0.3) - H(x, z + 0.3)).normalize()
              : up,
          rot = new THREE.Quaternion()
            .setFromUnitVectors(up, e)
            .multiply(
              new THREE.Quaternion().setFromEuler(
                new THREE.Euler((rnd() - 0.5) * (q.lean ?? 0.06), yaw, (rnd() - 0.5) * (q.lean ?? 0.06)),
              ),
            );
        sets[v].push(
          new THREE.Matrix4().compose(
            V(x, y - (q.sink ?? 0.04) * k * (q.small ? sd[v].height : sd[v].height * 0.25 + 0.2), z),
            rot,
            V(k, k * (0.9 + rnd() * 0.2), k),
          ),
        );
      }
      sd.forEach((s, v) => {
        if (!sets[v].length) return;
        const m = sow(s, sets[v], {
          cast: q.cast ?? !q.small,
          tint: q.tint
            ? (i) => {
                const h = ((i * 0.618) % 1) - 0.5,
                  c = q.tint!;
                return new THREE.Color(c[0] * (1 + h * 0.35), c[1] * (1 + h * 0.22), c[2] * (1 + h * 0.3));
              }
            : undefined,
        });
        this.scene.add(m);
        this.sown.push(m);
        if (q.small) this.hide.push(m);
      });
    });
    const T = this.keep(new THREE.CanvasTexture(shade));
    T.flipY = false;
    T.generateMipmaps = true;
    T.minFilter = THREE.LinearMipmapLinearFilter;
    this.uni.tSh.value = T;
    tick(0.7);
    if (far.length) {
      await new Promise((q) => setTimeout(q));
      await waitPics(farS);
      const pic = this.keep(new Pictures(r, this.scene, farS, far));
      this.scene.add(pic.mesh());
    }
  }
  private pond() {
    const p = this.p,
      w = p.land.water;
    if (!w) return;
    const N = 384,
      R = 420,
      d = new Float32Array(N * N);
    for (let j = 0; j < N; j++)
      for (let i = 0; i < N; i++)
        d[j * N + i] = this.height(((i + 0.5) / N - 0.5) * 2 * R, ((j + 0.5) / N - 0.5) * 2 * R) - w.level;
    const hd = new Uint16Array(N * N);
    for (let i = 0; i < hd.length; i++) hd[i] = THREE.DataUtils.toHalfFloat(d[i]);
    const t = this.keep(new THREE.DataTexture(hd, N, N, THREE.RedFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.mirror = this.keep(
      new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, generateMipmaps: false, samples: 0 }),
    );
    let S = 0,
      n = 0;
    for (let j = 2; j < N - 2; j++)
      for (let i = 2; i < N - 2; i++) {
        const h = d[j * N + i];
        if (h > -1.3 && h < 0) {
          S +=
            Math.hypot(d[j * N + i + 1] - d[j * N + i - 1], d[(j + 1) * N + i] - d[(j - 1) * N + i]) /
            ((4 * R) / N);
          n++;
        }
      }
    const sea = !!w.sea,
      wv = w.wave ?? 0.5,
      swell = sea ? 14 + wv * 9 : 0.9 + wv * 2.6,
      steep = sea ? 0.55 + wv * 0.28 : 0.16 + wv * 0.55;
    const m = this.keep(
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          ...air,
          tR: { value: this.mirror.texture },
          tD: { value: t },
          uM: { value: new THREE.Matrix4() },
          uC: { value: V(...w.color) },
          uSwell: { value: new THREE.Vector2(swell, steep * (1 - 0.85 * (w.ice ?? 0))) },
          uSlope: { value: clamp(n ? S / n : 0.08, 0.02, 0.4) },
          uSea: { value: sea ? 1 : 0 },
          uIce: { value: w.ice ?? 0 },
          uDk: { value: w.clear ?? 0.9 },
          uLv: { value: w.lava ?? 0 },
        },
        vertexShader: `uniform mat4 uM; varying vec3 vWP; varying float vLift; uniform float uTime,uSea,uLv; uniform vec2 uSwell; uniform sampler2D tD; ${WATER} void main(){ vec4 q=modelMatrix*vec4(position,1.); float D=distance(q.xyz,cameraPosition); vLift=0.; if(uSea>.5&&uLv<.01&&D<900.){ float d=max(abs(q.x),abs(q.z))>415.?6.:-textureLod(tD,q.xz/840.+.5,0.).r, k=smoothstep(0.,2.6,d); vLift=waves(q.xz,uTime,uSwell.x,uSwell.y*(.3+.7*k),D*.035,7).x*(1.-smoothstep(500.,900.,D))*k*k+(1.-k)*.06*uSwell.y*sin(uTime*.62+wN(q.xz*.03)*4.); } q.y+=vLift; vWP=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }`,
        fragmentShader: `varying vec3 vWP; varying float vLift; uniform sampler2D tR,tD; uniform mat4 uM; uniform vec3 uC; uniform vec2 uSwell; uniform float uIce,uDk,uLv,uSea,uSlope; ${HAZE} ${WATER}
      vec3 nd(vec2 p){ vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.),v=30.*f*f*(f*(f-2.)+1.); float a=wH(i),b=wH(i+vec2(1,0)),c=wH(i+vec2(0,1)),d=wH(i+1.); return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y,v*(vec2(b-a,c-a)+(a-b-c+d)*u.yx)); }
      void main(){ vec3 V=vWP-cameraPosition; float D=length(V); V/=D; vec2 p=vWP.xz; float y0=vWP.y-vLift, dp=max(abs(p.x),abs(p.y))>415.?6.:max(-texture(tD,p/840.+.5).r,0.);
        if(uLv>0.){ vec2 q=p*.12+vec2(uTime*.01,0.); q+=vec2(nd(q*1.7).x,nd(q*1.7+9.).x)*1.3; float a1=abs(nd(q).x-.5), a2=abs(nd(q*2.6+3.).x-.5)*1.5, m=min(a1,a2), e=smoothstep(.13,.0,m); vec3 L=mix(vec3(.018,.012,.011),mix(vec3(1.3,.13,.01),vec3(4.5,2.1,.5),e),smoothstep(.0,.55,e))+vec3(.5,.05,.004)*smoothstep(.30,.1,m)*.5; gl_FragColor=vec4(haze(L*(1.+.2*sin(uTime+q.x*3.)),vWP),smoothstep(0.,.06,dp)); return; }
        float px=max(length(dFdx(p)),length(dFdy(p))), calm=mix(1.,smoothstep(-.1,2.2,dp),uSea); vec4 w=waves(p,uTime,uSwell.x,uSwell.y*(.35+.65*calm),px,16); vec2 g=w.yz; float sl=sqrt(w.w); vec3 n=normalize(vec3(-g.x,1.,-g.y));
        float foam=0.; if(D<1400.){ float far=1.-smoothstep(450.,1400.,D), o1=dp/uSlope; float ph=o1/15.+uTime*.135+wN(p*.021)*1.7+wN(p*.09)*.30, f=fract(ph), id=floor(ph), bk=f*15., b1=wN(vec2(id*3.7,dot(p,vec2(.7,-.7))*.03)), band=uSea*smoothstep(2.3,1.2,dp)*smoothstep(1.,5.,o1)*smoothstep(.12,.55,b1); float front=band*smoothstep(0.,.25,bk)*exp(-bk*bk/(1.1+1.6*b1)), brk=band*smoothstep(0.,.3,bk)*exp(-bk/(2.6+3.*b1)), edge=exp(-o1/mix(.12,1.5,uSea))*mix(.35,1.,uSea)*(1.-uIce); float cap=uSea*smoothstep(.55,1.15,w.x*3.2/(uSwell.x*.07*uSwell.y)*.5+wN(p*.05+uTime*.05)*.8-.35); float much=clamp(max(brk*.80,edge*.62)+cap*.24,0.,1.); if(much>.01) foam=lace(p,uTime,much,px)*smoothstep(0.,.2,much)*far; foam=max(foam,smoothstep(.15,.8,front*(.55+.75*wN(p*2.6)*(.6+.8*wN(p*11.))))*.95*far); }
        vec4 r=uM*vec4(p.x,y0,p.y,1.); vec2 uv=r.xy/r.w+vec2(-g.x*.7,abs(g.y)*.9+sl*.10)*(.10+.10*clamp(D/60.,0.,1.)); vec3 rf=texture(tR,clamp(uv,.003,.997)).rgb; if(sl>.02){ float s=clamp(sl*.05,0.,.02); rf=rf*.4+.3*(texture(tR,clamp(uv+vec2(0.,s),.003,.997)).rgb+texture(tR,clamp(uv-vec2(0.,s),.003,.997)).rgb); }
        float cs=max(dot(-V,n),0.)+sl*.42, F=.02+.98*pow(1.-min(cs,1.),5.); vec3 light=.35*airCol(vec3(0.,.6,0.))+.9*max(uSunD.y,.12)*uSunK; float path=dp*(1.+1./max(.35-V.y,.35)); float al=1.-exp(-path*uDk*.62); al=clamp(al,0.,1.)*smoothstep(0.,.07,dp);
        vec3 body=uC*(light+uC*0.)+uC*light*vec3(.9,1.5,1.2)*uSea*clamp(w.x/(uSwell.x*.05*uSwell.y),0.,1.)*pow(max(dot(V,uSunD)*.5+.5,0.),3.)*.7; body=mix(body*mix(vec3(1.35,1.6,1.45),vec3(1.),smoothstep(0.,2.6,dp)),body,smoothstep(0.,4.,dp));
        if(uIce>0.){ float q=nd(p*.21).x*.5+nd(p*.9).x*.3+nd(p*3.7).x*.2, cr=smoothstep(.035,.0,abs(nd(p*.13+4.).x-.5))+smoothstep(.02,.0,abs(nd(p*.34).x-.52))*.5; vec3 ic=mix(vec3(.30,.42,.50),vec3(.78,.84,.90),smoothstep(.35,.7,q))*(max(uSunD.y,0.)*uSunK+airCol(vec3(0.,.8,0.))*.8); ic+=cr*.10; body=mix(body,ic,uIce); F*=mix(1.,.55,uIce); al=mix(al,smoothstep(0.,.05,dp),uIce); foam*=1.-uIce; }
        float gl=min(glitter(n,V,uSunD,.0011+w.w*2.),26.); vec3 c=mix(body,rf,F)+uSunK*gl*.10*(1.-.7*uIce); float A=max(al,F*smoothstep(0.,.05,dp));
        if(dp<3.&&px<.35&&uIce<.5){ float ca=caustic(p+V.xz*dp*.7,uTime)*exp(-dp*.8)*smoothstep(0.,.3,dp)*max(uSunD.y,0.); c+=uSunK*vec3(.09,.12,.09)*ca*(1.-F)/max(A,.12)*(1.-al*.6); }
        c=mix(c,vec3(.90,.93,.95)*light*.62,clamp(foam,0.,.94)); A=max(A,foam*smoothstep(0.,.05,dp+vLift*.6)); gl_FragColor=vec4(haze(c,vWP),A); }`,
      }),
    );
    this.mats.push(m);
    const g = this.keep(sheet(p.reach ?? 5200));
    this.water = new THREE.Mesh(g, m);
    this.water.position.y = w.level;
    this.water.renderOrder = 6;
    this.water.frustumCulled = false;
    this.scene.add(this.water);
  }
  /** Dust, seeds, ash, embers or snow that hangs in the air close to you. */
  private dust() {
    const p = this.p,
      k = p.float;
    if (!k) return;
    const n = Math.round(k.n * wildQ.plants),
      P = new Float32Array(n * 3),
      S = new Float32Array(n),
      r = dice(5);
    for (let i = 0; i < n; i++) {
      P.set([r(), r(), r()], i * 3);
      S[i] = r();
    }
    const g = this.keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('aS', new THREE.BufferAttribute(S, 1));
    const m = this.keep(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: k.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: {
          ...air,
          uB: { value: new THREE.Vector4(k.box, k.fall, k.size, k.drift) },
          uC: { value: V(...k.color) },
          uG: { value: k.glow ? 1 : 0 },
          uH: { value: 800 },
        },
        vertexShader: `attribute float aS; uniform vec4 uB; uniform float uTime,uH; varying float vA,vS; void main(){ vec3 c=cameraPosition, q=position*uB.x; q.y-=uTime*uB.y*(.6+.8*aS); q.xz+=vec2(sin(uTime*.31+aS*40.),cos(uTime*.27+aS*70.))*uB.w+vec2(uTime*uB.w*.6,0.); q=mod(q-c+uB.x*.5,uB.x)-uB.x*.5; float d=length(q); vS=aS; vA=smoothstep(uB.x*.5,uB.x*.3,d)*smoothstep(.5,1.4,d); vec4 v=viewMatrix*vec4(q+c,1.); gl_Position=projectionMatrix*v; float z=uB.z*(.5+aS)*uH/-v.z; vA*=min(1.,z*z/2.5); gl_PointSize=max(z,1.6); }`,
        fragmentShader: `varying float vA,vS; uniform vec3 uC; uniform float uG,uTime; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; gl_FragColor=vec4(uC*(uG>.5?.6+.6*sin(uTime*3.+vS*50.):1.),vA*(1.-d)*(1.-d)*(uG>.5?.8:.5)); }`,
      }),
    );
    this.mats.push(m);
    this.motes = new THREE.Points(g, m);
    this.motes.frustumCulled = false;
    this.motes.renderOrder = 8;
    this.scene.add(this.motes);
    this.hide.push(this.motes);
  }
  move(dt: number, time: number) {
    for (const w of this.walkers) {
      const G = w.b.group,
        len = w.from.distanceTo(w.to);
      if (w.go || w.fly) {
        w.d += dt * w.v;
        if (w.d > len) w.d -= len;
      }
      const k = w.d / len;
      G.position.lerpVectors(w.from, w.to, k);
      G.rotation.y = -Math.atan2(w.to.z - w.from.z, w.to.x - w.from.x);
      if (w.fly) {
        G.position.y = this.height(0, -60) + w.fly + Math.sin(time * 0.3 + w.v) * 1.5;
        w.b.pose(time, 1);
        continue;
      }
      const c = Math.cos(G.rotation.y),
        s = -Math.sin(G.rotation.y),
        q = G.scale.x * 1.2,
        y0 = this.height(G.position.x - c * q * 0.5, G.position.z - s * q * 0.5),
        y1 = this.height(G.position.x + c * q * 0.9, G.position.z + s * q * 0.9);
      G.position.y = Math.max(lerp(y0, y1, 0.42), this.p.land.water ? this.p.land.water.level - 0.5 : -1e9);
      w.b.phase += (dt * w.v * w.go) / w.b.reach;
      w.b.pose(time, w.go, this.height);
    }
  }
}
async function waitPics(list: Seed[]) {
  const t = new Set<THREE.Texture>();
  for (const s of list)
    for (const p of s.parts) {
      const m = p.mat as THREE.MeshStandardMaterial;
      for (const q of [m.map, m.normalMap]) if (q) t.add(q);
    }
  for (const q of t)
    for (let i = 0; i < 100 && !(q.image as { width?: number } | null)?.width; i++)
      await new Promise((r) => setTimeout(r, 40));
}

/** Standing in a real-looking place: walk a little, look around, or let the camera make a film of it. */
export class Wild implements Stage {
  private empty = new THREE.Scene();
  private now: Build | null = null;
  private cache = new Map<string, Build>();
  private busy = new Map<string, Promise<Build>>();
  camera = new THREE.PerspectiveCamera(58, 1, 0.12, 9000);
  exposure = 1;
  bloom = 0.32;
  tone = 0.35;
  overlay = null;
  near = null;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  yaw = 0;
  pitch = 0.03;
  private yawT = 0;
  private pitchT = 0.03;
  private fovT = 58;
  pos = V();
  private vel = V();
  film = false;
  private shot = 0;
  private shotT = 0;
  progress = 0;
  fx: Stage['fx'] = null;
  sharpAt: { d: number; k: number } | null = null;
  shake = 0;
  onStep: (near: number) => void = () => {};
  private bobT = 0;
  reach = 55;
  onShot: (i: number) => void = () => {};
  private aim = V();
  private hold = 0;
  walked = 0;
  constructor(
    private r: THREE.WebGLRenderer,
    private places: Record<string, Place>,
  ) {}
  get scene() {
    return this.now?.scene ?? this.empty;
  }
  get place() {
    return this.now?.p ?? null;
  }
  get sunDir() {
    return this.now?.sunDir ?? V(0, 1, 0);
  }
  has(id: string | undefined) {
    return !!id && id in this.places;
  }
  is(id: string | undefined) {
    return !!id && this.now?.p.id === id;
  }
  done(id: string | undefined) {
    return !!id && this.cache.has(id);
  }
  async load(id: string) {
    let b = this.busy.get(id);
    if (!b) {
      b = (async () => {
        const q = new Build(this.places[id]);
        this.progress = 0.05;
        await q.make(this.r, (k) => (this.progress = k));
        await waitForMaterials(q.scene);
        this.now && this.now.breathe();
        q.breathe();
        await this.r.compileAsync(q.scene, this.camera).catch(() => {});
        this.now?.breathe();
        this.cache.set(id, q);
        this.progress = 1;
        return q;
      })();
      this.busy.set(id, b);
      b.catch((e) => {
        console.warn('place', id, e);
        this.busy.delete(id);
      });
    }
    return b;
  }
  /** Drops places that have not been visited for a while. */
  private tidy(keep: string) {
    while (this.cache.size > 2) {
      const k = [...this.cache.keys()].find((x) => x !== keep)!;
      this.cache.get(k)!.dispose();
      this.cache.delete(k);
      this.busy.delete(k);
    }
  }
  forget() {
    for (const [k, b] of this.cache)
      if (b !== this.now) {
        b.dispose();
        this.cache.delete(k);
        this.busy.delete(k);
      }
  }
  /** Who chose the land last, a walk or a landing. */
  owner: 'real' | 'land' = 'real';
  enter(id: string) {
    const b = this.cache.get(id);
    if (!b || b === this.now) return !!b;
    this.cache.delete(id);
    this.cache.set(id, b);
    this.now = b;
    this.tidy(id);
    b.breathe();
    const p = b.p;
    this.pos.set(0, 0, 0);
    this.vel.set(0, 0, 0);
    this.yaw = this.yawT = rad(-(p.face?.[0] ?? 0));
    this.pitch = this.pitchT = rad(p.face?.[1] ?? 2);
    this.fovT = this.camera.fov = p.fov ?? 58;
    this.exposure = p.exposure ?? 1;
    this.camera.far = (p.reach ?? 5200) * 1.7;
    this.shot = 0;
    this.shotT = 0;
    this.fx =
      (p.sky.disc ?? 0) > 12
        ? { sun: V(0, -1, 0), air: 0, haze: p.heat ?? 0 }
        : { sun: b.sunDir, air: p.haze.beams ?? 0.5, haze: p.heat ?? 0 };
    this.reach = p.roam ?? 55;
    for (const w of b.walkers)
      w.b.steps = (at) => {
        const d = at.distanceTo(this.camera.position);
        if (d < 60) {
          const k = (1 - d / 60) * w.b.scale;
          this.shake = Math.max(this.shake, k * k * 0.9);
          this.onStep(k);
        }
      };
    return true;
  }
  drag(dx: number, dy: number) {
    const k = (this.camera.fov / innerHeight) * 0.0175;
    this.yawT += dx * k;
    this.pitchT = clamp(this.pitchT + dy * k, -1.35, 1.45);
    if (this.film) {
      this.film = false;
    }
    this.hold = 0;
  }
  wheel(d: number) {
    this.fovT = clamp(this.fovT * Math.exp(d * 0.0009), 14, 78);
  }
  startFilm(on = !this.film) {
    this.film = on;
    this.shot = 0;
    this.shotT = 0;
    if (on) this.onShot(0);
    else {
      this.fovT = this.now?.p.fov ?? 58;
      this.yawT = this.yaw;
    }
  }
  /** Height of the ground. */
  ground(x: number, z: number) {
    return this.now?.height(x, z) ?? 0;
  }
  /** Keeps the air and the animals going while something else holds the camera. */
  still(dt: number, time: number) {
    const b = this.now;
    if (!b) return;
    air.uTime.value = time;
    b.breathe();
    b.move(Math.min(dt, 0.1), time);
    if (b.motes)
      (b.motes.material as THREE.ShaderMaterial).uniforms.uH.value =
        innerHeight / (2 * Math.tan(rad(this.camera.fov / 2)));
    this.lightAt(this.camera.position);
  }
  /** Moves the sharp shadows to where the camera is. */
  private lightAt(p: THREE.Vector3) {
    const b = this.now!,
      L = b.sun,
      W = L.shadow.camera.right;
    const f = V(0, 0, -1).applyQuaternion(this.camera.quaternion).setY(0).normalize(),
      x = p.x + f.x * W * 0.55,
      z = p.z + f.z * W * 0.55,
      s = (W * 2) / L.shadow.mapSize.x;
    L.target.position.set(
      Math.round(x / (s * 64)) * s * 64,
      b.height(x, z),
      Math.round(z / (s * 64)) * s * 64,
    );
    L.position.copy(L.target.position).addScaledVector(b.sunDir, 210);
    L.target.updateMatrixWorld();
    for (const g of b.sown) inView(g, this.camera);
    this.beat++;
    if ((this.beat & 1) === 0 || b !== this.lit) {
      L.shadow.needsUpdate = true;
      this.lit = b;
    }
  }
  /** Shadows and mirrors are drawn on alternate frames: nobody sees the difference, and both are heavy. */
  private beat = 0;
  private lit: Build | null = null;
  beast(i: number) {
    return this.now?.walkers[i];
  }
  update(dt: number, time: number) {
    const b = this.now,
      c = this.camera;
    if (!b) return;
    air.uTime.value = time;
    b.breathe();
    b.move(Math.min(dt, 0.1), time);
    this.shake *= Math.exp(-dt * 3.5);
    if (this.film && b.p.shots?.length) {
      const S = b.p.shots,
        s = S[this.shot % S.length];
      this.shotT += dt;
      const k = clamp(this.shotT / s.secs, 0, 1),
        e = k * k * (3 - 2 * k) * 0.6 + k * 0.4,
        at = V(lerp(s.a[0], s.b[0], e), 0, lerp(s.a[2], s.b[2], e));
      at.y = b.height(at.x, at.z) + lerp(s.a[1], s.b[1], e);
      if (b.p.land.water) at.y = Math.max(at.y, b.p.land.water.level + 0.35);
      c.position.copy(at);
      const w = s.follow !== undefined ? b.walkers[s.follow] : null;
      if (w) this.aim.copy(w.b.group.position).add(V(...(s.look ?? [0, 3, 0])));
      else
        this.aim.set(
          lerp(s.look![0], (s.look2 ?? s.look!)[0], e),
          lerp(s.look![1], (s.look2 ?? s.look!)[1], e),
          lerp(s.look![2], (s.look2 ?? s.look!)[2], e),
        );
      if (w && this.shotT < dt * 1.5) this.hold = 0;
      c.lookAt(this.aim);
      this.yaw = this.yawT = Math.atan2(-(this.aim.x - at.x), -(this.aim.z - at.z));
      this.pitch = this.pitchT = Math.asin(
        clamp((this.aim.y - at.y) / Math.max(at.distanceTo(this.aim), 0.1), -1, 1),
      );
      c.fov = lerp(s.fov ?? 42, s.fov2 ?? s.fov ?? 42, e);
      this.sharpAt = { d: s.focus ?? at.distanceTo(this.aim), k: s.blur ?? 1 };
      this.pos.set(at.x, 0, at.z);
      if (this.shotT > s.secs) {
        this.shotT = 0;
        this.shot++;
        this.onShot(this.shot % S.length);
      }
      c.rotateZ(Math.sin(time * 0.6) * 0.0015);
      c.rotateX(Math.sin(time * 41) * this.shake * 0.0035);
    } else {
      const f =
          (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
          (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
          this.stick.y,
        s = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0) + this.stick.x,
        sp = this.keys.has('ShiftLeft') ? 4.6 : 2.1,
        e = 1 - Math.exp(-dt * 9);
      this.yaw += (this.yawT - this.yaw) * e;
      this.pitch += (this.pitchT - this.pitch) * e;
      const sy = Math.sin(this.yaw),
        cy = Math.cos(this.yaw),
        tx = (-sy * f + cy * s) * sp,
        tz = (-cy * f - sy * s) * sp;
      this.vel.x += (tx - this.vel.x) * (1 - Math.exp(-dt * 6));
      this.vel.z += (tz - this.vel.z) * (1 - Math.exp(-dt * 6));
      const nx = this.pos.x + this.vel.x * dt,
        nz = this.pos.z + this.vel.z * dt,
        w = b.p.land.water;
      if (Math.hypot(nx, nz) < this.reach && (!w || b.height(nx, nz) > w.level - 0.45)) {
        this.walked += Math.hypot(nx - this.pos.x, nz - this.pos.z);
        this.pos.x = nx;
        this.pos.z = nz;
      } else this.vel.multiplyScalar(0.3);
      const v = Math.hypot(this.vel.x, this.vel.z);
      this.bobT += v * dt * 3.6;
      const y =
        b.height(this.pos.x, this.pos.z) +
        (b.p.eye ?? 1.75) +
        Math.sin(this.bobT) * 0.028 * Math.min(1, v / 2);
      c.position.set(this.pos.x, w ? Math.max(y, w.level + 1.2) : y, this.pos.z);
      this.hold += dt;
      const idle = SS(this.hold, 4, 12);
      c.rotation.set(
        this.pitch + Math.sin(time * 0.23) * 0.006 * idle + Math.sin(time * 41) * this.shake * 0.004,
        this.yaw + Math.sin(time * 0.17) * 0.012 * idle + Math.sin(time * 37) * this.shake * 0.003,
        0,
        'YXZ',
      );
      c.fov += (this.fovT - c.fov) * e;
      this.sharpAt = null;
    }
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.lightAt(c.position);
    if (b.motes)
      (b.motes.material as THREE.ShaderMaterial).uniforms.uH.value =
        innerHeight / (2 * Math.tan(rad(c.fov / 2)));
    // the animals notice you when they are close
    for (const w of b.walkers)
      if (w.follow) {
        const d = V().copy(c.position).sub(w.b.group.position),
          l = d.length();
        d.applyAxisAngle(V(0, 1, 0), -w.b.group.rotation.y);
        const an = Math.atan2(-d.z, d.x),
          q = SS(Math.sin(time * 0.13 + w.v * 9), 0.1, 0.5) * (l < 70 ? 1 : 0);
        w.b.look = clamp(an, -0.9, 0.9) * q * (Math.abs(an) < 1.9 ? 1 : 0);
        if (w.b.id === 'trex') w.b.roar = Math.max(0, SS(Math.sin(time * 0.21 + 1.2), 0.93, 0.985));
      }
  }
  private mc = new THREE.PerspectiveCamera();
  private mirrored: Build | null = null;
  prepare(r: THREE.WebGLRenderer) {
    const b = this.now;
    if (b?.water) {
      b.water.position.x = this.camera.position.x;
      b.water.position.z = this.camera.position.z;
    }
    if (!b?.water || !b.mirror) return;
    if ((this.beat & 1) === 0 && this.mirrored === b && b.mirror.width > 8) return;
    this.mirrored = b;
    const c = this.camera,
      y = b.water.position.y,
      m = this.mc,
      sz = r.getDrawingBufferSize(new THREE.Vector2()),
      W = Math.max(64, Math.round(sz.x * wildQ.mirror)),
      H = Math.max(64, Math.round(sz.y * wildQ.mirror));
    if (b.mirror.width !== W || b.mirror.height !== H) b.mirror.setSize(W, H);
    // the same view from below the surface
    mirrorCamera(c, m, y, (b.water.material as THREE.ShaderMaterial).uniforms.uM.value as THREE.Matrix4);
    b.water.visible = false;
    const vis = b.hide.map((o) => o.visible);
    b.hide.forEach((o) => (o.visible = false));
    const su = r.shadowMap.autoUpdate;
    r.setRenderTarget(b.mirror);
    r.clear();
    r.render(b.scene, m);
    r.shadowMap.autoUpdate = su;
    b.hide.forEach((o, i) => (o.visible = vis[i]));
    b.water.visible = true;
    r.setRenderTarget(null);
  }
}
async function waitForMaterials(s: THREE.Scene) {
  const list: Seed[] = [];
  s.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material;
    if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial)
      list.push({ parts: [{ geo: null as never, mat: m }], height: 0, width: 0 });
  });
  await waitPics(list);
}
