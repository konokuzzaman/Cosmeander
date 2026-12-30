import * as THREE from 'three';
import { QuadStage } from '../lib/quadstage';
import { STORIES, type StoryDef } from '../data/stories';
import { COMMON, MAIN } from './deepsky';
import { AGES, TURNS } from '../data/plates';
import { fromEquatorial } from '../lib/astro';
import { SHADERS2 } from './story2';
import { SHADERS3 } from './story3';
import { gentle } from '../lib/gentle';

const { clamp, smoothstep } = THREE.MathUtils;

/** Animated stories on a timeline that can be paused and scrubbed. */
export class Story extends QuadStage {
  def: StoryDef = STORIES[0];
  t = 0;
  playing = false;
  speed = 1;
  onEnd: () => void = () => {};
  onLeave: () => void = () => {};
  private mats = new Map<string, THREE.ShaderMaterial>();
  private dist = 3;
  private distT = 3;
  private yaw = 0;
  private pitch = 0;
  private yawV = 0;
  private pitchV = 0;
  private stars = new Collision();
  private maps = new Map<string, Promise<THREE.Texture>>();
  private pics = new Map<string, THREE.Texture>();
  private ageWas = NaN;
  /** Use the detailed maps. */
  sharp = false;
  /** A value that changes along the story, read from points of [position, value]. */
  static read(pts: [number, number][], t: number) {
    let i = 0;
    while (i < pts.length - 2 && t > pts[i + 1][0]) i++;
    const [a, x] = pts[i],
      [b, y] = pts[i + 1];
    return x + (y - x) * clamp((t - a) / (b - a), 0, 1);
  }
  /** Turns every block of land to where it was. Million years ago; below zero is the future. */
  private place(age: number) {
    if (age === this.ageWas) return;
    this.ageWas = age;
    let i = 0;
    while (i < AGES.length - 2 && age > AGES[i + 1]) i++;
    const k = clamp((age - AGES[i]) / (AGES[i + 1] - AGES[i]), 0, 1),
      m = new THREE.Matrix4();
    TURNS.forEach((q, n) => {
      QA.set(q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3], q[i * 4]).normalize();
      QB.set(q[i * 4 + 5], q[i * 4 + 6], q[i * 4 + 7], q[i * 4 + 4]).normalize();
      QA.slerp(QB, k);
      if (n === 3)
        this.u.uHit.value
          .set(
            Math.cos(21.3 * D2R) * Math.cos(-89.5 * D2R),
            Math.sin(21.3 * D2R),
            -Math.cos(21.3 * D2R) * Math.sin(-89.5 * D2R),
          )
          .applyQuaternion(QA);
      this.u.uR.value[n].setFromMatrix4(m.makeRotationFromQuaternion(QA.invert()));
    });
    this.u.uNow.value = 1 - smoothstep(Math.abs(age), 4, 45);
  }
  private tourY = 0;
  private tourP = 0;
  /** The camera follows the land, on top of what the visitor does. */
  private follow() {
    const w = this.def.tour;
    if (!w) return;
    const y = Story.read(
        w.map((q) => [q[0], q[1]]),
        this.t,
      ),
      p = Story.read(
        w.map((q) => [q[0], q[2]]),
        this.t,
      );
    this.yaw += y - this.tourY;
    this.pitch = clamp(this.pitch + p - this.tourP, -1.5, 1.5);
    this.tourY = y;
    this.tourP = p;
  }
  /** Where a named thing is on screen, 0..1. */
  spot(at: [number, number, number], out: THREE.Vector3) {
    out.set(...at).project(this.camera);
    out.x = out.x * 0.5 + 0.5 - this.shift;
    out.y = 0.5 - out.y * 0.5;
    return out;
  }
  constructor(noise: THREE.Texture, sky: THREE.CubeTexture) {
    super();
    this.u.tN.value = noise;
    this.u.tSky.value = sky;
    this.u.uPhase = { value: 0 };
    this.u.tMap = { value: null };
    Object.assign(this.u, {
      tAux: { value: null },
      tPl: { value: null },
      tPlL: { value: null },
      uR: { value: Array.from({ length: 20 }, () => new THREE.Matrix3()) },
      uHit: { value: new THREE.Vector3(0, 0, 1) },
      uNow: { value: 1 },
      uSkyM: { value: new THREE.Matrix3() },
      uOri: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, -1, 0)) },
    });
    this.scene.add(this.stars.points);
    this.quad.material = this.mat('bigbang');
  }
  set px(v: number) {
    this.stars.mat.uniforms.uPx.value = v;
  }
  private mat(id: string) {
    let m = this.mats.get(id);
    if (!m)
      this.mats.set(
        id,
        (m = this.material(
          `uniform float uPhase; uniform sampler2D tMap; ${COMMON}${EXTRA}${SHADERS[id] ?? SHADERS2[id] ?? SHADERS3[id]}${MAIN}`,
        )),
      );
    return m;
  }
  async ready(id: string, r: THREE.WebGLRenderer) {
    const d = STORIES.find((q) => q.id === id)!,
      L = new THREE.TextureLoader(),
      name = id === 'earthlife' ? 'earth' : d.map;
    const get = (file: string, srgb: boolean) => {
      let t = this.maps.get(file);
      if (!t)
        this.maps.set(
          file,
          (t = L.loadAsync(`./textures/${file}`).then(async (q) => {
            if (srgb) q.colorSpace = THREE.SRGBColorSpace;
            q.wrapS = THREE.RepeatWrapping;
            q.anisotropy = 8;
            await gentle.send(q);
            return q;
          })),
        );
      return t;
    };
    if (name) this.pics.set(id, await get(this.sharp && !d.ages ? `hd/${name}.webp` : `${name}.jpg`, true));
    if (d.aux) this.u.tAux.value = await get(this.sharp ? 'hd/earth_aux.webp' : 'earth_aux.jpg', false);
    if (d.ages && !this.u.tPl.value) {
      const t = await L.loadAsync('./textures/plates.png');
      t.magFilter = t.minFilter = THREE.NearestFilter;
      t.generateMipmaps = false;
      const l = t.clone();
      l.magFilter = l.minFilter = THREE.LinearFilter;
      l.needsUpdate = true;
      this.u.tPl.value = t;
      this.u.tPlL.value = l;
    }
    if (id === 'betelgeuse') {
      const b = fromEquatorial(88.793, 7.407),
        z = fromEquatorial(88.793, 7.407 + 48.65),
        y = z.clone(),
        s = b.clone().addScaledVector(z, -b.dot(z)).normalize().negate(),
        x = new THREE.Vector3().crossVectors(y, s);
      this.u.uSkyM.value.set(x.x, y.x, s.x, x.y, y.y, s.y, x.z, y.z, s.z);
      ORION.forEach(([ra, de], i) => {
        const q = fromEquatorial(ra, de);
        this.u.uOri.value[i].set(q.dot(x), q.dot(y), q.dot(s));
      });
    }
    const s = new THREE.Scene(),
      q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat(id));
    q.frustumCulled = false;
    s.add(q);
    r.setRenderTarget(this.weave.target);
    const p = r.compileAsync(s, this.camera);
    r.setRenderTarget(null);
    await p.catch(() => {});
  }
  open(id: string) {
    this.def = STORIES.find((d) => d.id === id)!;
    this.quad.material = this.mat(id);
    this.t = 0;
    this.u.tMap.value = this.pics.get(id) ?? null;
    this.camera.fov = (this.def.fov ?? 46) * (this.camera.aspect < 0.8 ? 1.4 : 1);
    if (this.def.ages) this.place(Story.read(this.def.ages, 0));
    this.playing = true;
    this.dist = this.def.dist * 1.25;
    this.distT = this.def.dist;
    this.yaw = this.def.yaw;
    this.pitch = this.def.pitch;
    this.tourY = this.yaw;
    this.tourP = this.pitch;
    this.fresh = true;
    if (id === 'impact') {
      const h = this.u.uHit.value;
      this.yaw = Math.atan2(h.x, h.z) + 0.55;
      this.pitch = Math.asin(h.y) + 0.22;
    }
    if (id === 'collision') this.stars.reset();
  }
  seek(t: number) {
    this.t = clamp(t, 0, 1);
    this.fresh = true;
    if (this.def.id === 'collision') this.stars.seek(this.t);
  }
  get step() {
    let k = 0;
    this.def.steps.forEach((s, i) => {
      if (this.t >= s[0]) k = i;
    });
    return k;
  }
  drag(dx: number, dy: number) {
    this.yawV -= dx * 0.011;
    this.pitchV += dy * 0.009;
  }
  wheel(d: number) {
    this.distT = clamp(this.distT * Math.exp(d * 0.0011), 1.4, 13);
    if (this.distT > 12 && d > 0) {
      this.distT = this.def.dist;
      this.onLeave();
    }
  }
  /** Orbits per second of the black holes, for their sound. */
  chirp = 0;
  update(dt: number, time: number) {
    if (this.playing) {
      this.t += (dt / this.def.secs) * this.speed;
      if (this.t >= 1) {
        this.t = 1;
        this.playing = false;
        this.onEnd();
      }
    }
    const s = this.def.id;
    this.u.uAge.value = this.t;
    this.blend = s === 'merger' || s === 'moonbirth' || s === 'kilonova' || s === 'rings' ? 0.65 : 0.4;
    if (this.def.ages) this.place(Story.read(this.def.ages, this.t));
    if (s === 'merger') {
      const left = Math.max(0, 0.72 - this.t);
      this.u.uPhase.value = -Math.pow(left, 0.625) * 95;
      this.chirp = left > 0 ? Math.pow(left + 0.004, -0.375) : 0;
    } else if (s === 'kilonova') {
      const left = Math.max(0, 0.385 - this.t);
      this.u.uPhase.value = -Math.pow(left, 0.625) * 150;
      this.chirp = left > 0 ? Math.pow(left + 0.004, -0.375) * 1.5 : 0;
    } else this.chirp = 0;
    this.stars.points.visible = s === 'collision';
    if (s === 'collision') this.stars.run(this.t);
    this.dist = Math.exp(
      Math.log(this.dist) + (Math.log(this.distT) - Math.log(this.dist)) * (1 - Math.exp(-dt * 1.5)),
    );
    this.yaw += (this.yawV * 6 + (s === 'earthlife' || s === 'moonbirth' || this.def.still ? 0 : 0.02)) * dt;
    this.pitch = clamp(
      this.pitch + this.pitchV * dt * 6,
      s === 'betelgeuse' ? -1.35 : -1.5,
      s === 'betelgeuse' ? 0.35 : 1.5,
    );
    this.follow();
    this.yawV *= Math.exp(-dt * 4);
    this.pitchV *= Math.exp(-dt * 4);
    const c = this.camera;
    c.position
      .set(
        Math.sin(this.yaw) * Math.cos(this.pitch),
        Math.sin(this.pitch),
        Math.cos(this.yaw) * Math.cos(this.pitch),
      )
      .multiplyScalar(this.dist);
    c.lookAt(0, 0, 0);
    c.near = 0.05;
    c.far = 60;
    c.setViewOffset(innerWidth, innerHeight, 0, 0, innerWidth, innerHeight);
    this.aim(dt, time);
    if (s === 'collision')
      c.setViewOffset(innerWidth, innerHeight, this.shift * innerWidth, 0, innerWidth, innerHeight);
  }
}

/** Two galaxies of test stars, pulled by two heavy centres that spiral together. */
class Collision {
  private n = 60000;
  private p = new Float32Array(this.n * 3);
  private v = new Float32Array(this.n * 3);
  private c = new Float32Array(this.n * 4);
  private g = new THREE.BufferGeometry();
  private k = 0;
  private a = { p: new THREE.Vector3(), v: new THREE.Vector3() };
  private b = { p: new THREE.Vector3(), v: new THREE.Vector3() };
  mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: 1 } },
    vertexShader: `attribute vec4 c; uniform float uPx; varying vec3 vC; void main(){ vec4 q=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*q; float s=(6.5+13.*c.w)/max(-q.z,.2); gl_PointSize=clamp(s,1.6,5.)*uPx; vC=c.rgb*(.20+1.1*c.w)*clamp(5./max(-q.z,1.5),.5,1.5); }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-r*r*3.5),1.); }`,
  });
  points = new THREE.Points(this.g, this.mat);
  private static STEPS = 1500;
  constructor() {
    this.g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    this.g.setAttribute('c', new THREE.BufferAttribute(this.c, 4));
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.reset();
  }
  reset() {
    let s = 7;
    const R = () => {
      s = (Math.imul(s, 48271) >>> 0) % 2147483647;
      return s / 2147483647;
    };
    this.k = 0;
    this.a.p.set(-1.9, 0.15, -0.55);
    this.a.v.set(0.52, -0.02, 0.1);
    this.b.p.set(1.9, -0.15, 0.55);
    this.b.v.set(-0.52, 0.02, -0.1);
    const tilt = [
        new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0.25)),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0.4, 0.3)),
      ],
      q = new THREE.Vector3(),
      w = new THREE.Vector3();
    for (let i = 0; i < this.n; i++) {
      const g = i % 2,
        core = R() < 0.24,
        r = core ? 0.02 + 0.13 * Math.sqrt(-Math.log(1 - R() * 0.98)) : 0.1 + 0.95 * Math.pow(R(), 0.72),
        arm = R() < 0.72 && !core;
      const th = arm
          ? Math.log(r / 0.1) * 2.6 + (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 0.75
          : R() * 6.2832,
        y = (R() - 0.5) * (core ? 0.12 : 0.025);
      q.set(Math.cos(th) * r, y, Math.sin(th) * r);
      const sp = Math.sqrt(((r * r * 1.55) / Math.pow(r * r + 0.03, 1.5)) * 0.62 + (0.18 * r) / (r + 0.25));
      w.set(-Math.sin(th), 0, Math.cos(th)).multiplyScalar(sp * 0.8);
      q.applyQuaternion(tilt[g]).add(g ? this.b.p : this.a.p);
      w.applyQuaternion(tilt[g]).add(g ? this.b.v : this.a.v);
      q.toArray(this.p, i * 3);
      w.toArray(this.v, i * 3);
      const m = Math.pow(R(), 9),
        hot = arm && R() < 0.45;
      this.c.set(
        core
          ? [1, 0.76, 0.48, m * 0.5]
          : hot
            ? g
              ? [0.55, 0.72, 1, m]
              : [0.62, 0.7, 1, m]
            : R() < 0.05
              ? [1, 0.35, 0.5, m + 0.05]
              : [1, 0.86, 0.7, m * 0.7],
        i * 4,
      );
    }
    this.g.getAttribute('c').needsUpdate = this.g.getAttribute('position').needsUpdate = true;
  }
  seek(t: number) {
    if (t * Collision.STEPS < this.k) this.reset();
    this.run(t, 1e9);
  }
  run(t: number, max = 4) {
    const goal = Math.floor(t * Collision.STEPS),
      h = 0.0115,
      d = new THREE.Vector3(),
      { a, b } = this;
    let n = 0;
    while (this.k < goal && n++ < max) {
      this.k++;
      d.subVectors(b.p, a.p);
      const r2 = d.lengthSq() + 0.09,
        f = (0.62 * 1.55) / (r2 * Math.sqrt(r2)) + 0.18 / (r2 + 0.25);
      a.v.addScaledVector(d, f * h);
      b.v.addScaledVector(d, -f * h);
      // Drag from the dark matter that surrounds them.
      const near = 0.42 / (1 + r2 * 1.1),
        rel = d.subVectors(b.v, a.v).multiplyScalar(near * h * 0.5);
      a.v.add(rel);
      b.v.sub(rel);
      a.p.addScaledVector(a.v, h);
      b.p.addScaledVector(b.v, h);
      const { p, v } = this,
        ax = a.p.x,
        ay = a.p.y,
        az = a.p.z,
        bx = b.p.x,
        by = b.p.y,
        bz = b.p.z;
      for (let i = 0, j = 0; i < this.n; i++, j += 3) {
        const x = p[j],
          y = p[j + 1],
          z = p[j + 2];
        let X = ax - x,
          Y = ay - y,
          Z = az - z,
          q = X * X + Y * Y + Z * Z + 0.03,
          m = (0.62 / (q * Math.sqrt(q)) + 0.18 / (q + 0.25)) * h,
          vx = v[j] + X * m,
          vy = v[j + 1] + Y * m,
          vz = v[j + 2] + Z * m;
        X = bx - x;
        Y = by - y;
        Z = bz - z;
        q = X * X + Y * Y + Z * Z + 0.03;
        m = (0.62 / (q * Math.sqrt(q)) + 0.18 / (q + 0.25)) * h;
        vx += X * m;
        vy += Y * m;
        vz += Z * m;
        v[j] = vx;
        v[j + 1] = vy;
        v[j + 2] = vz;
        p[j] = x + vx * h;
        p[j + 1] = y + vy * h;
        p[j + 2] = z + vz * h;
      }
    }
    if (n) this.g.getAttribute('position').needsUpdate = true;
  }
}
export const ease = smoothstep;
/** Betelgeuse, Bellatrix, the belt, Saiph, Rigel, Meissa. */
const ORION = [
  [88.793, 7.407],
  [81.283, 6.35],
  [85.19, -1.943],
  [84.053, -1.202],
  [83.002, -0.299],
  [86.939, -9.67],
  [78.634, -8.202],
  [83.784, 9.934],
];
const QA = new THREE.Quaternion(),
  QB = new THREE.Quaternion(),
  D2R = Math.PI / 180;

const EXTRA = /* glsl */ `
#define A uAge
float S01(float a,float b){ return smoothstep(a,b,A); }
float W(float a,float b,float c,float d){ return smoothstep(a,b,A)*(1.-smoothstep(c,d,A)); }
/** Lava crust: x = glow, y = crust shade. */
vec2 magma(vec3 n,float h){ float f=dt(n*.55+uTime*.0025), g=rdg(n*.75+vec3(0.,uTime*.003,0.),.05)+.7*rdg(n*1.7+.4,.05); return vec2(smoothstep(1.02-h*.62,1.55-h*.50,f+g*.42*h+h*.10),f); }
vec3 lava(float g){ return mix(vec3(.75,.035,.003),mix(vec3(1.,.17,.015),vec3(1.,.55,.16),smoothstep(.55,1.,g)),smoothstep(.1,.6,g))*g*1.15; }
`;
const SHADERS: Record<string, string> = {
  bigbang: `vec3 temp(float k){ return mix(mix(vec3(.75,.06,.01),vec3(1.,.42,.10),smoothstep(0.,.35,k)),mix(vec3(1.,.86,.58),vec3(.72,.84,1.),smoothstep(.6,1.,k)),smoothstep(.3,.7,k)); }
    float web(vec3 p){ float a=rdg(p*.17,.050), b=rdg(p*.17+vec3(.37,.11,.71),.055); return pow(a*b,1.25)*1.7+pow(a,4.)*.025; }
    vec3 draw(vec3 o,vec3 d){ vec3 S=vec3(0.); float grow=exp(A*2.2);
      // Hot fog, then the glow of the first free light
      float fog=1.-S01(.34,.46); if(fog>0.){ float k=mix(1.,0.,pow(S01(.0,.42),.62)); float z=mix(3.4,.8,S01(.0,.34)); vec3 q=d*z*.55+vec3(0.,0.,-A*3.); float f=dt(q+.12*(vec3(N3(q*1.3).r,N3(q*1.3+.3).r,N3(q*1.3+.6).r)-.5)), g=dt(q*2.3+1.7); float clump=mix(f*f*1.3+g*.35,.72+.5*(f-.5)+.3*(g-.5),S01(.28,.34)); float st=pow(max(dt(vec3(d*5.)+vec3(0.,0.,-uTime*.35)),0.),6.)*(1.-S01(.12,.26)); S+=temp(k+(f-.5)*.3)*(clump*mix(1.55,.85,S01(.05,.32))+st*.9)*fog*mix(1.,.42,S01(.36,.45)); }
      S+=vec3(1.,.97,.93)*9.*exp(-A*70.);
      // Threads of gas, the first stars, then galaxies along the web
      float w=S01(.38,.5); if(w>0.){ float jit=ign(), t=.05+.09*jit; vec3 G=vec3(0.); float sc=2.6/ (1.+ (grow-2.3)*.32), fl=S01(.52,.62), gl=S01(.62,.78); for(int i=0;i<uSteps;i++){ vec3 p=(o+d*t)*sc; float e=exp(-t*.24), den=web(p); vec3 c=mix(vec3(.10,.045,.03),mix(vec3(.06,.14,.62),vec3(.48,.14,.50),smoothstep(.35,.65,N3(p*.3).g)),fl)*den; c+=vec3(.35,.55,1.)*pow(den,2.)*fl*(1.-gl*.5)*1.6; G+=c*e*.11; t+=.105; } S+=G*w*mix(.55,.34,S01(.7,1.));
        for(int l=0;l<2;l++){ float g=l==0?1.15:2.1; vec3 p=o*sc*g+float(l)*19.7, dd=d, i=floor(p), inv=1./dd, sg=sign(dd), nx=(i+.5+sg*.5-p)*inv; float last=0.; for(int k=0;k<34;k++){ vec3 h=h3(i+3.1); vec3 c=(i+.2+.6*h-float(l)*19.7)/g; float den=web(c); float born=mix(.52,.80,h.x)+(1.-min(den*3.,1.))*.12; float on=smoothstep(born,born+.03,A)*step(h.y,.25+den*4.); if(on>0.){ vec3 v=c-o*sc; float tt=dot(v,d); if(tt>.15){ vec3 q=v-d*tt; float r=length(q)/tt; float early=1.-smoothstep(.66,.78,A); vec3 col=mix(mix(vec3(1.,.78,.52),vec3(.62,.76,1.),h.z),vec3(.55,.72,1.),early); float at=exp(-tt*.16); S+=col*on*at*(.0000045/(r*r+.0000022))*mix(.55,1.3,early);
              // Up close, galaxies show their shape.
              vec3 n=normalize(h3(i+9.)*2.-1.); float R=.11*(.5+h.x); float tp=dot(c-o*sc,n)/dot(d,n); vec3 e=o*sc+d*tp-c; float rr=length(e)/R; if(tp>0.&&rr<1.6&&early<.95){ vec3 u=normalize(cross(n,vec3(.31,.9,.2))), v2=cross(n,u); float a=atan(dot(e,v2),dot(e,u)); float arm=pow(.5+.5*cos(a*2.-log(rr+.06)*4.5+h.y*6.),2.5); S+=(vec3(1.,.8,.55)*exp(-rr*rr*30.)*1.1+col*(.18+arm)*exp(-rr*2.7)*.5)*(1.-early)*on*at; } } }
              if(nx.x<nx.y&&nx.x<nx.z){ nx.x+=abs(inv.x); i.x+=sg.x; } else if(nx.y<nx.z){ nx.y+=abs(inv.y); i.y+=sg.y; } else { nx.z+=abs(inv.z); i.z+=sg.z; } } } }
      return S; }`,
  sunbirth: `const float PR[8]=float[8](.20,.27,.35,.44,.70,.93,1.15,1.34); const float PZ[8]=float[8](.016,.022,.023,.018,.062,.052,.036,.035);
    vec3 PC(int i){ return i==0?vec3(.55,.5,.46):i==1?vec3(.95,.78,.5):i==2?vec3(.28,.48,.85):i==3?vec3(.85,.40,.22):i==4?vec3(.86,.70,.54):i==5?vec3(.92,.80,.55):i==6?vec3(.58,.84,.88):vec3(.25,.42,.95); }
    vec3 PP(int i){ float a=uTime*.16*pow(.35/PR[i],1.5)+float(i)*2.2; return vec3(cos(a),0.,-sin(a))*PR[i]; }
    vec4 map(vec3 p){ float f=S01(.06,.30), r=length(p), rho=length(p.xz), sun=S01(.12,.62); vec3 e=vec3(0.); float a=0.;
      float cl=1.-S01(.22,.42); if(cl>0.){ float R=mix(1.55,.75,S01(0.,.3)); vec3 q=p*vec3(1.,mix(1.,2.4,f),1.)/max(R/1.4,.3); q.xz=rot(f*2.2/(.35+rho))*q.xz; float n=dt(q*.50+.2), g=smoothstep(R,R*.35,length(p*vec3(1.,mix(1.,2.2,f),1.))+(n-.5)*.7); float den=pow(n,1.6)*g; vec3 c=mix(vec3(.10,.13,.26),vec3(.42,.22,.18),n)+vec3(1.,.42,.12)*exp(-r*3.2)*(.3+2.4*S01(.08,.25)); e+=c*den*1.6*cl; a+=den*2.3*cl; }
      float dk=S01(.14,.32)*(1.-S01(.72,.92)*.985); if(dk>0.&&rho<1.6){ float H=.022+.075*rho*(1.-S01(.3,.7)*.55); float v=exp(-pow(p.y/H,2.)); if(v>.004){ float th=atan(p.z,p.x), n=0.; for(int k=0;k<2;k++){ float ph=fract(uTime*.02+float(k)*.5), ww=1.-abs(ph*2.-1.), b=th+ph*5.5/pow(rho+.12,1.5); n+=ww*(N3(vec3(cos(b)*rho*.75,p.y*.8,sin(b)*rho*.75)+float(k)*.37).r*.65+N3(vec3(cos(b)*rho*2.1,p.y,sin(b)*rho*2.1)).r*.45); }
          float gap=1.; for(int i=0;i<8;i++){ float o1=S01(i>3&&i<6?.42:.56,i>3&&i<6?.58:.80); gap*=1.-o1*exp(-pow((rho-PR[i])/(PZ[i]*1.0+.018),2.))*.95; } float ring=.62+.5*sin(rho*46.+n*2.)*S01(.36,.5); float den=v*pow(n,2.2)*2.4*gap*ring*smoothstep(1.58,1.0,rho)*smoothstep(.05,.15,rho); float lit=.05/(rho*rho+.03); vec3 c=mix(vec3(.62,.30,.13),vec3(1.,.70,.38),clamp(lit*.8,0.,1.))*(.10+lit*sun*.85); e+=c*den*dk*mix(13.,8.,S01(.45,.7)); a+=den*4.5*dk; }
          float belt=S01(.8,.95)*exp(-pow((rho-.56)/.045,2.))*exp(-pow(p.y/.015,2.)); e+=vec3(.6,.5,.4)*belt*step(.60,N3(vec3(p*9.)).b)*.9; }
      float jet=W(.26,.33,.52,.64); if(jet>0.){ float x=rho/(.022+.07*abs(p.y)); float n=N3(vec3(p.xz*2.,p.y*1.1-sign(p.y)*uTime*.35)).r; e+=vec3(.45,.6,1.)*exp(-x*x)*smoothstep(1.45,.2,abs(p.y))*smoothstep(.04,.12,abs(p.y))*(.3+n*1.4)*2.2*jet; }
      return vec4(e,a); }
    vec3 draw(vec3 o,vec3 d){ float ts=1e9; vec3 C=vec3(0.); int id=-1; for(int i=0;i<8;i++){ float on=S01(i>3&&i<6?.46:i>5?.56:.62+.04*float(i),i>3&&i<6?.60:i>5?.7:.80+.02*float(i)); if(on<=0.) continue; float t=sph(o-PP(i),d,PZ[i]*on).x; if(t>0.&&t<ts){ ts=t; id=i; } }
      vec2 sp=sph(o,d,1.65); vec3 S=vec3(0.); float T=1.; float R=mix(.03,.085,S01(.2,.62)); float tsun=sph(o,d,R).x; if(tsun>1e8||A<.16) tsun=-1.; float b=length(o-d*dot(o,d)); vec3 kc=mix(vec3(1.,.24,.06),vec3(1.,.84,.55),S01(.4,.68)); float tb=min(ts,tsun>0.?tsun:1e9);
      if(sp.y>0.&&sp.x<1e8){ float t=max(sp.x,0.), n=max(float(uSteps)*1.35*(sp.y-t)/(2.*1.65),12.), ds=(sp.y-t)/n; t+=ds*ign(); for(int i=0;i<200;i++){ if(float(i)>=n||T<.02||t>tb) break; vec4 m=map(o+d*t); S+=T*m.rgb*ds; T*=exp(-m.a*ds); t+=ds; } }
      if(id>=0&&ts<=tb){ vec3 p=o+d*ts, n=normalize(p-PP(id)); float l=max(dot(n,normalize(-p)),0.); float ho=(1.-S01(.84,.95))*(id<4?1.:.25); float f=fb(n*vec3(.6,id>3?2.4:.6,.6)+float(id)); C=PC(id)*(.5+1.0*f)*(l*1.7+.02); if(id==4) C*=.8+.35*sin(n.y*24.+f*3.); C+=lava(magma(n,ho).x)*ho*.6; S+=C*T; T=0.; }
      if(tsun>0.&&tsun<=tb&&S01(.15,.3)>0.){ vec3 n=normalize(o+d*tsun); S+=T*kc*(.7+.9*fb(n*1.4+uTime*.005))*mix(.6,2.2,S01(.3,.66)); T=0.; }
      float od=S01(.80,.95), tq=-o.y/d.y; if(od>0.&&tq>0.&&tq<tb){ float r=length((o+d*tq).xz); for(int i=0;i<8;i++) S+=PC(i)*exp(-pow((r-PR[i])/(.0016*tq),2.))*.20*od*T; }
      float gl=S01(.12,.66); S+=kc*(.0035/(b*b+.003)*.55+.10*exp(-b*3.6))*gl*(.25+.75*T)+vec3(1.,.9,.7)*W(.63,.65,.65,.70)*exp(-b*2.5)*.9;
      vec3 bg=sky(d); return S+bg*T; }`,
  moonbirth: `float smin(float a,float b,float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
    const float TI=.215; vec3 theia(){ float x=(TI-A)/TI; return vec3(.44,.24,.0)+vec3(2.6,.35,.9)*x; }
    vec3 moon(){ float a=uTime*.12+1.2; float r=mix(1.05,1.42,S01(.70,1.)); return vec3(cos(a),.06*sin(a),-sin(a))*r; }
    float body(vec3 p){ float w=(N3(p*.6+uTime*.004).r-.5)*.22*W(.205,.24,.34,.5); float e=length(p)-.52+w; if(A<.33){ float m=S01(TI,.32); float r=.27*(1.-m); vec3 c=A<TI?theia():mix(vec3(.44,.24,0.),vec3(-.10,-.05,.0),m); if(r>.005) e=smin(e,length(p-c)-r-w,.02+.26*S01(TI-.012,.26)); } return e; }
    vec4 map(vec3 p){ float rho=length(p.xz), r=length(p); vec3 e=vec3(0.); float a=0.; float on=W(.215,.33,.60,.78); if(on>0.){ vec3 q=p; q.y-=.05*q.x; float H=.03+.05*rho+.35*(1.-S01(.24,.40)); float v=exp(-pow(q.y/H,2.)); float th=atan(q.z,q.x)+uTime*.5/pow(rho+.2,1.5); float n=N3(vec3(cos(th)*rho*.8,q.y*1.2,sin(th)*rho*.8)).r, n2=N3(vec3(cos(th)*rho*2.6,q.y*2.,sin(th)*rho*2.6)).b; float ex=mix(.2,1.65,S01(TI,.36)); float ga=S01(.52,.74), rm=length(moon().xz); float den=v*pow(n,2.)*(.35+1.4*n2)*smoothstep(ex,ex*.55,rho)*smoothstep(.5,.66,r)*mix(1.,exp(-pow((rho-rm)/.10,2.))*.8,ga); float hot=1.-S01(.34,.62); vec3 c=mix(vec3(.32,.22,.17),mix(vec3(1.,.20,.03),vec3(1.,.70,.35),n2),hot*.9+.08); e=c*den*on*7.; a=den*on*5.; }
      float sp=W(.21,.232,.27,.36); if(sp>0.){ vec3 q=p-vec3(.45,.24,0.); float l=length(q), dr=dot(normalize(q),normalize(vec3(.75,.62,-.15))); float ex=S01(.21,.36)*1.9; float f=smoothstep(.15,1.,dr)*smoothstep(ex,ex*.4,l)*pow(N3(q*1.1/(ex+.3)).r,2.)*(.4+1.6*N3(q*3./(ex+.3)).b); e+=mix(vec3(1.,.25,.04),vec3(1.,.85,.55),exp(-l*2.))*f*sp*9.; a+=f*sp*3.; }
      return vec4(e,a); }
    vec3 draw(vec3 o,vec3 d){ vec3 L=normalize(vec3(-.55,.42,.75)); vec2 b=sph(o,d,3.2); float t=max(b.x,0.); bool hit=false; vec3 p; if(b.x<1e8) for(int i=0;i<90;i++){ p=o+d*t; float s=body(p); if(s<.0015){ hit=true; break; } t+=s*.8; if(t>b.y) break; } float th=hit?t:1e9;
      vec3 mp=moon(); float mr=.145*S01(.50,.74); vec2 m=sph(o-mp,d,max(mr,.0001)); bool mh=mr>.01&&m.x>0.&&m.x<th; if(mh) th=m.x;
      vec3 S=vec3(0.); float T=1.; vec2 sp=sph(o,d,1.9); if(A>.2&&A<.8&&sp.y>0.&&sp.x<1e8){ float tt=max(sp.x,0.), n=float(uSteps)*1.2, ds=(sp.y-tt)/n; tt+=ds*ign(); for(int i=0;i<180;i++){ if(float(i)>=n||T<.02||tt>th) break; vec4 v=map(o+d*tt); S+=T*v.rgb*ds; T*=exp(-v.a*ds); tt+=ds; } }
      vec3 C=sky(d); if(mh){ vec3 n=normalize(o+d*th-mp); float l=max(dot(n,L),0.), ho=1.-S01(.70,.90); vec2 g=magma(n*1.6,ho); float cr=dt(n*1.1+4.), ma=smoothstep(.5,.64,N3(n*.42+.2).g); vec3 c=vec3(.42,.41,.39)*(.55+.7*cr)*mix(1.,.48,ma*(1.-ho)); C=c*l*1.5+lava(g.x)*ho*1.2; }
      else if(hit){ vec2 e=vec2(.004,0.); vec3 n=normalize(vec3(body(p+e.xyy)-body(p-e.xyy),body(p+e.yxy)-body(p-e.yxy),body(p+e.yyx)-body(p-e.yyx))); float l=max(dot(n,L),0.); bool th2=A<TI&&length(p-theia())<.30; vec3 q=th2?p-theia()+7.:p; float near=exp(-length(p-vec3(.44,.24,0.))*3.)*W(TI-.01,TI+.01,.25,.4); float ho=.30; if(A>TI) ho=max(1.-S01(.36,.86),0.); vec3 qr=q; qr.xz=rot(uTime*.05)*qr.xz; vec2 g=magma(qr*1.5,ho); float f=dt(qr*1.1); vec3 rock=mix(th2?vec3(.36,.20,.14):vec3(.22,.17,.15),th2?vec3(.55,.36,.26):vec3(.40,.32,.27),f); float bl=S01(.80,.93); float land=smoothstep(.50,.56,N3(qr*.55+.35).r+.12*(f-.5)); vec3 now=mix(vec3(.02,.07,.20),mix(vec3(.10,.22,.07),vec3(.42,.34,.20),f),land); now=mix(now,vec3(.9),smoothstep(.55,.75,dt(qr*vec3(.7,1.3,.7)+vec3(uTime*.002)))*.85); rock=mix(rock,now,bl); C=rock*(l*1.5+.015)+lava(g.x)*ho*1.15+vec3(1.,.75,.4)*near*5.; float rim=pow(max(1.-max(dot(n,-d),0.),0.),3.); C+=vec3(.25,.5,1.)*rim*bl*(l+.05)*1.3+vec3(1.,.25,.05)*rim*ho*.8; }
      float fl=W(TI-.004,TI+.008,TI+.012,.30); vec3 v=vec3(.46,.25,0.)-o; float bb=length(v-d*dot(v,d)); S+=vec3(1.,.85,.6)*fl*(.05/(bb*bb+.02)+.5*exp(-bb*2.)); return S+C*T; }`,
  earthlife: `vec3 draw(vec3 o,vec3 d){ vec3 L=normalize(vec3(-.16,.38,.90)); float t=sph(o,d,1.).x, b=length(o-d*dot(o,d)); vec3 S=sky(d); vec3 hz=mix(mix(mix(vec3(1.,.35,.12),vec3(.85,.80,.72),S01(.10,.16)),vec3(1.,.52,.22),S01(.22,.30)),vec3(.28,.55,1.),S01(.38,.48)); float ak=mix(.9,1.5,W(.24,.30,.38,.48));
      float imp=.775; vec3 hitp=normalize(vec3(.32,.36,.88)); float cy=.0;
      if(t>0.&&t<1e8){ vec3 n=o+d*t; float l=dot(n,L); vec3 q=n; q.xz=rot(A*3.-2.04)*q.xz; float f=dt(q*.95), f2=dt(q*2.4+.3);
        float ho=1.-S01(.02,.17); vec2 g=magma(q,ho); vec3 c=mix(vec3(.10,.08,.075),vec3(.24,.19,.16),f); float sea=S01(.14,.22);
        // Land: islands first, then growing continents, one supercontinent, today's map
        float sd=mix(.0,.6,S01(.25,.5)); float base=N3(q*.34+sd).r*.62+N3(q*.8+sd+.3).r*.28+f*.16; float pang=1.05-1.15*length((q-normalize(vec3(.75,.05,.55)))*vec3(1.,.72,1.))+(f-.5)*.38+(N3(q*.5).r-.5)*.5; float lv=mix(.72,.575,S01(.22,.48)); float h=mix(base-lv,pang*.45,S01(.56,.64)); float land=smoothstep(-.004,.012,h);
        vec3 wat=mix(mix(vec3(.05,.10,.09),vec3(.035,.16,.12),S01(.24,.32)),vec3(.012,.055,.17),S01(.38,.47)); wat+=vec3(.0,.10,.11)*smoothstep(-.07,.0,h); float green=S01(.585,.65); vec3 ground=mix(mix(vec3(.17,.13,.11),vec3(.46,.22,.12),S01(.36,.46)*(.5+f)),mix(vec3(.09,.19,.05),vec3(.55,.40,.22),smoothstep(.42,.70,f+.5*(1.-abs(q.y)*1.6)-.25)),green)*(.55+.8*f2);
        c=mix(c,mix(wat,ground,land),sea); float ic=W(.475,.525,.565,.60); float cap=smoothstep(mix(1.02,-.05,ic),mix(1.10,.05,ic),abs(q.y)+(f-.5)*.22+.12*step(.6,A)*(1.-W(.6,.62,.72,.74))); c=mix(c,vec3(.80,.87,.94)*(.7+.4*f2),cap*S01(.36,.5));
        float now=S01(.85,.90); if(now>0.){ vec2 uv=vec2(atan(-q.z,q.x)/6.28318+.5,asin(clamp(q.y,-1.,1.))/PI+.5); c=mix(c,textureLod(tMap,uv,1.).rgb*1.05,now); }
        c+=0.; float day=smoothstep(-.10,.22,l); vec3 H=normalize(L-d); float sp=pow(max(dot(n,H),0.),160.)*(1.-land)*sea*(1.-cap)*(1.-now*.4); vec3 col=c*day*(.12+.95*max(l,0.))*1.5+vec3(1.,.9,.75)*sp*.55*day+lava(g.x)*ho*1.2;
        vec3 w=q+.10*vec3(N3(q*.7).r,N3(q*.7+.4).r,N3(q*.7+.7).r); float cn=dt(w*vec3(.75,1.5,.75)+vec3(uTime*.0016,0.,A*2.)); float steam=W(.07,.13,.19,.25); float cl=mix(smoothstep(.54,.80,cn)*.85*S01(.18,.26),smoothstep(.12,.42,cn),steam); col=mix(col,mix(vec3(.96),vec3(.80,.72,.64),steam)*(day*(.1+.95*max(l,0.))+.012)*1.35,cl); float fz=floor(uTime*3.); vec3 lp=normalize(h3(vec3(fz,2.,9.))*2.-1.); col+=vec3(.7,.8,1.)*steam*exp(-pow(length(n-lp)*7.,2.))*step(.45,h1(fz))*fract(-uTime*3.)*1.6*cl;
        float hz2=W(.23,.29,.38,.47); col=mix(col,vec3(.88,.46,.20)*day*(.2+max(l,0.)),hz2*(.42+.3*cn)); float fr=pow(max(1.-max(dot(n,-d),0.),0.),2.6); col=mix(col,hz*day*1.1,fr*.62*ak);
        // The impact, seen from space
        float it=(A-imp)*85.; if(it>0.&&it<9.){ float r=acos(clamp(dot(n,hitp),-1.,1.)); col+=vec3(1.,.72,.38)*exp(-r*r/(.004+.02*it))*7.*exp(-it*.8)+vec3(1.,.35,.08)*exp(-pow((r-it*.22)/.05,2.))*1.6*exp(-it*.45); col=mix(col,vec3(.10,.075,.06)*(day+.05),smoothstep(it*.55,it*.25,r+.25*(f-.5))*smoothstep(0.,1.5,it)*(1.-smoothstep(5.,9.,it))*.9); }
        S=col; } else { float h=max(b-1.,0.); vec3 n=normalize(o-d*dot(o,d)); float l=smoothstep(-.25,.5,dot(n,L)); S+=hz*l*(exp(-h*34.)*.95+exp(-h*9.)*.14)*ak*(-dot(o,d)>0.?1.:0.); }
      // The asteroid on its way in
      float ap=clamp((imp-A)/.05,0.,1.); if(A>imp-.05&&A<imp){ vec3 ps=hitp+(vec3(.45,.42,.35))*ap*3.; vec3 v=ps-o; float tt=dot(v,d); if(tt<(t>0.?t:1e9)){ float r=length(v-d*tt); S+=vec3(.9,.8,.7)*smoothstep(.028,.018,r)*.6; vec3 tl=normalize(vec3(.45,.42,.35)); } }
      return S; }`,
  starlife: `vec4 map(vec3 p){ float r=length(p); vec3 e=vec3(0.); float a=0.; float nb=1.-S01(.12,.30); if(nb>0.){ float n=dt(p*.6+.4), hole=smoothstep(.1+S01(.06,.2)*1.5,.5+S01(.06,.2)*1.5,r); float den=pow(n,2.4)*smoothstep(1.6,.6,r)*hole; e+=mix(vec3(.9,.28,.36),vec3(.28,.5,.9),smoothstep(.9,.2,r))*den*1.5*nb*(.3+S01(.0,.1)); a+=den*1.8*nb; }
      float x=S01(.625,1.); if(A>.62){ float ex=.12+1.5*pow(x,.55); vec3 q=p/ex; float w=fb(q*.6)-.5, rr=length(q)+w*.35; float sh=smoothstep(1.02,.86,rr)*smoothstep(.45,.85,rr); float f=(rdg(q*.8+w*.4,.03)+.8*rdg(q*1.7+.3,.035))*sh+exp(-pow((rr-.93)/.03,2.))*.35; float hue=N3(q*.5+.2).g; vec3 c=mix(mix(vec3(1.,.25,.10),vec3(1.,.70,.28),smoothstep(.4,.55,hue)),vec3(.20,.62,1.),smoothstep(.52,.66,hue)); float br=mix(6.,1.5,x); e+=c*f*br*mix(1.,.8,x)+vec3(1.,.8,.55)*exp(-rr*rr*5.)*2.4*pow(1.-x,6.); a+=f*.8; } return vec4(e,a); }
    vec3 draw(vec3 o,vec3 d){ vec2 sp=sph(o,d,1.7); vec3 S=vec3(0.); float T=1.; float R=mix(mix(.05,.30,S01(.08,.2)),1.02,S01(.34,.50)); R*=1.+.02*sin(uTime*1.3)*S01(.5,.55); R*=1.-.6*S01(.595,.62); float al=1.-step(.621,A); float ts=al>0.?sph(o,d,R).x:-1.; float b=length(o-d*dot(o,d)); float tb=ts>0.&&ts<1e8?ts:1e9; if(sp.y>0.&&sp.x<1e8){ float t=max(sp.x,0.), n=max(float(uSteps)*1.25*(sp.y-t)/(2.*1.7),12.), ds=(sp.y-t)/n; t+=ds*ign(); for(int i=0;i<200;i++){ if(float(i)>=n||T<.02||t>tb) break; vec4 m=map(o+d*t); S+=T*m.rgb*ds; T*=exp(-m.a*ds); t+=ds; } }
      float red=S01(.34,.48); vec3 k=mix(vec3(.50,.70,1.),vec3(1.,.27,.07),red); if(tb<1e8){ vec3 n=normalize(o+d*tb); float mu=max(dot(n,-d),0.); float f=dt(n*mix(1.4,.55,red)+vec3(uTime*.004)); S+=T*k*(.35+1.3*f*f)*(.35+.65*mu)*mix(1.9,1.6,red)*(1.+3.*S01(.57,.62)); if(red>.5) S+=T*vec3(1.,.75,.4)*pow(f,4.)*.9*mu; T=0.; }
      S+=k*al*S01(.04,.12)*(.05*R/(max(b-R*.95,0.)+.06))*exp(-max(b-R,0.)*1.6);
      float fl=W(.618,.63,.635,.76); S+=vec3(1.,.95,.88)*fl*(.10/(b*b+.02)+.9*exp(-b*1.4)); float ns=S01(.76,.84); S+=pt(o,d,vec3(0.),vec3(.7,.86,1.),2.2*ns*(.5+.5*pow(.5+.5*sin(uTime*8.),4.)))*max(T,.5); return S+sky(d)*T; }`,
  sunfuture: `vec4 map(vec3 p){ float x=S01(.58,1.); vec3 e=vec3(0.); float a=0.; if(x>0.){ float ex=.35+1.25*pow(x,.7); vec3 q=p/ex; float rho=length(q.xz), w=fb(q*.7)-.5; float R=length(q*vec3(1.,.72,1.))+w*.3; float n=dt(q*.8+.2); float sh=exp(-pow((R-.72)/.14,2.))*(.2+1.5*n*n); float inn=exp(-R*R*3.5)*.25; vec3 c=mix(vec3(.10,.42,1.),mix(vec3(.15,.85,.6),vec3(1.,.30,.12),smoothstep(.66,.88,R)),smoothstep(.45,.68,R)); e=(c*sh*1.6+vec3(.15,.4,1.)*inn)*S01(.60,.72)*(1.-.35*S01(.9,1.)); a=sh*.3; } return vec4(e,a); }
    vec3 draw(vec3 o,vec3 d){ vec3 S=vec3(0.); float T=1.; float R=mix(.075,.092,S01(.0,.30)); R=mix(R,.985,pow(S01(.32,.53),1.6)); R*=1.+.05*sin(A*150.)*W(.50,.53,.58,.62); R=mix(R,.022,S01(.60,.70)); float red=S01(.32,.46)*(1.-S01(.60,.70)); vec3 k=mix(mix(vec3(1.,.82,.52),vec3(1.,.32,.09),red),vec3(.72,.86,1.),S01(.62,.72)); float ts=sph(o,d,R).x, b=length(o-d*dot(o,d)); if(ts<0.) ts=1e9;
      vec3 PRv=vec3(.387,.723,1.); float best=1e9; int id=-1; for(int i=0;i<4;i++){ float r=i==0?.387:i==1?.723:i==2?mix(1.,1.12,S01(.35,.6)):1.52; float gone=i<2?1.-smoothstep(r*.9,r,R):1.; if(gone<.05||(i<2&&A>.5)) continue; float a=uTime*.35*pow(r,-1.5)+float(i)*2.1; vec3 c=vec3(cos(a),0.,-sin(a))*r; float z=(i==0?.022:i==1?.032:i==2?.034:.026); float t=sph(o-c,d,z).x; if(t>0.&&t<best){ best=t; id=i; } float tp=-o.y/d.y; if(tp>0.&&tp<ts){ float rr=length((o+d*tp).xz); S+=vec3(.5,.6,.8)*exp(-pow((rr-r)/(.0022*tp),2.))*.13*gone; } }
      float tb=min(ts,best); vec2 sp=sph(o,d,1.75); if(A>.57&&sp.y>0.&&sp.x<1e8){ float t=max(sp.x,0.), n=max(float(uSteps)*1.25*(sp.y-t)/(2.*1.75),12.), ds=(sp.y-t)/n; t+=ds*ign(); for(int i=0;i<200;i++){ if(float(i)>=n||t>tb) break; vec4 m=map(o+d*t); S+=T*m.rgb*ds; T*=exp(-m.a*ds); t+=ds; } }
      if(id>=0&&best<ts){ float r=id==0?.387:id==1?.723:id==2?mix(1.,1.12,S01(.35,.6)):1.52; float a=uTime*.35*pow(r,-1.5)+float(id)*2.1; vec3 c=vec3(cos(a),0.,-sin(a))*r, p=o+d*best, n=normalize(p-c); float l=max(dot(n,normalize(-p)),0.), f=fb(n*.8); vec3 q=id==0?vec3(.5,.46,.42):id==1?vec3(.95,.8,.55):id==3?vec3(.8,.38,.2):mix(mix(vec3(.05,.2,.55),vec3(.25,.45,.2),smoothstep(.48,.56,f)),mix(vec3(.45,.34,.22),vec3(.25,.12,.08),S01(.36,.5)),S01(.12,.26)); S+=T*(q*(.6+.8*f)*l*2.+lava(magma(n,S01(.36,.5)*(1.-S01(.62,.8))).x)*S01(.36,.48)*(1.-S01(.6,.75))*(id==2?1.:0.)*.8); T=0.; }
      else if(ts<1e8){ vec3 n=normalize(o+d*ts); float mu=max(dot(n,-d),0.), f=dt(n*mix(1.5,.6,red)+uTime*.004); S+=T*k*(.40+1.1*f*f)*(.35+.65*mu)*mix(2.1,1.4,red); T=0.; }
      S+=k*(.05*sqrt(R)/(max(b-R*.96,0.)+.05))*exp(-max(b-R,0.)*2.)*mix(1.,1.6,S01(.7,.8))*max(T,.2); return S+sky(d)*T; }`,
  merger: `vec3 draw(vec3 o,vec3 d){ float left=max(.72-A,0.), sep=1.05*pow(left/.72,.25)+.0, one=step(.72,A), ph=uPhase; if(one>.5) sep=0.; vec3 a=vec3(cos(ph),0.,-sin(ph))*sep*.45, b=-vec3(cos(ph),0.,-sin(ph))*sep*.55; float ra=.125, rb=.105; if(one>.5){ ra=.165; rb=0.; } float ring=A-.72;
      vec3 p=o; float cap=0.; vec3 S=vec3(0.); vec2 s=sph(o,d,3.4); if(s.x<1e8) p+=d*max(s.x,0.); float mn=1e9; vec3 prev=p; float grid=0.; vec3 G=vec3(0.);
      for(int i=0;i<110;i++){ vec3 u=p-a, v=p-b; float da=length(u), db=length(v); if(da<ra||(rb>0.&&db<rb)){ cap=1.; break; } mn=min(mn,min(da/ra,rb>0.?db/rb:1e9)); float ds=clamp(min(da-ra*.8,rb>0.?db-rb*.8:1e9)*.22,.016,.16); d=normalize(d-(u*ra/(da*da*da)+(rb>0.?v*rb/(db*db*db):vec3(0.)))*ds*.95*(1.+.25*ra/da)); prev=p; p+=d*ds;
        // A sheet that shows how space is stretched
        float r=length(p.xz), w0=length(prev.xz); float th=atan(-p.z,p.x); float amp=.05*(one>.5?exp(-max(ring*38.-r*2.2,0.)*.9)*smoothstep(0.,.25,ring*38.-r*.9+1.2)*1.6:.35+.9*pow(1.-left/.72,2.)); float k=11.; float wave=amp*sin(2.*(th-ph)+r*k*(one>.5?1.2:.75+.6*(1.-left/.72))-(one>.5?ring*420.:0.))*smoothstep(.3,.9,r)/(.55+r*.55); float well=-.12*(ra/(length(p.xz-a.xz)+.10)+(rb>0.?rb/(length(p.xz-b.xz)+.10):0.)); float y=-.62+wave*2.2+well*1.2; if((prev.y-y)*(p.y-y)<0.&&r<3.2){ vec2 gp=mix(prev.xz,p.xz,clamp((prev.y-y)/(prev.y-p.y),0.,1.)); vec2 g=abs(fract(gp*5.)-.5); float dist=length(p-o); float aa=.010+.006*dist; float ln=smoothstep(.5-aa*2.2,.5-aa*.3,max(g.x,g.y)); vec3 c=mix(vec3(.12,.30,.75),vec3(.65,.85,1.),smoothstep(-.05,.10,wave*2.2)); G+=c*(ln*.75+.035+max(wave,0.)*2.4)*smoothstep(3.2,1.6,r)*(1.-grid); grid=min(grid+.35,1.); }
        if(length(p)>3.5&&dot(p,d)>0.) break; }
      float gl=exp(-pow((mn-1.42)/.16,2.)); if(cap<.5) S+=sky(d)*1.8+vec3(1.,.72,.42)*gl*.55; S+=G; float fl=exp(-ring*60.)*one; float bb=length(o-ray()*dot(o,ray())); S+=vec3(.6,.75,1.)*fl*.25*exp(-bb*1.5)*(1.-cap); return S; }`,
  collision: `vec3 draw(vec3 o,vec3 d){ return sky(d)*.55; }`,
};
