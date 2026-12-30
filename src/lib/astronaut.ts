import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { lerp } = THREE.MathUtils;
type Limb = { root: THREE.Group; mid: THREE.Group; end: THREE.Group };

/** A person in a space suit, 1.9 m tall with the helmet. Feet at the origin, facing −z. Built by code. */
export class Astronaut {
  group = new THREE.Group();
  private hips = new THREE.Group();
  private chest = new THREE.Group();
  private head = new THREE.Group();
  private arms: Limb[] = [];
  private legs: Limb[] = [];
  private own: THREE.Material[] = [];
  private jets: THREE.Mesh[] = [];
  private swing = 0;
  private air = 0;
  private headMats: THREE.Material[] = [];
  visorMat!: THREE.MeshStandardMaterial;
  constructor(patch: (m: THREE.Material) => void = () => {}, jetpack = false) {
    const M = (color: number, roughness: number, metalness = 0, head = false) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: 0.55 });
      patch(m);
      (head ? this.headMats : this.own).push(m);
      return m;
    };
    const cloth = M(0xe6e3dc, 0.92),
      grey = M(0x8f949a, 0.7),
      dark = M(0x2b2e33, 0.75),
      red = M(0xb5382a, 0.7),
      metal = M(0xb9bec5, 0.3, 0.8),
      blue = M(0x2f5f94, 0.6),
      shell = M(0xeeece6, 0.45, 0, true),
      rim = M(0x9aa0a7, 0.35, 0.6, true),
      gold = M(0xffb23e, 0.07, 1, true);
    gold.envMapIntensity = 1.5;
    this.visorMat = gold;
    const add = (
      to: THREE.Object3D,
      g: THREE.BufferGeometry,
      m: THREE.Material,
      x = 0,
      y = 0,
      z = 0,
      rx = 0,
      ry = 0,
      rz = 0,
    ) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz);
      o.castShadow = o.receiveShadow = true;
      to.add(o);
      return o;
    };
    /** A soft sleeve: a tube whose radius changes along its length, with folds of cloth. */
    const sleeve = (r0: number, r1: number, len: number, folds: number, depth: number, seed = 0, zs = 1) => {
      const g = new THREE.CylinderGeometry(r0, r1, len, 26, 30, true),
        p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const X = p.getX(i),
          Y = p.getY(i),
          Z = p.getZ(i),
          a = Math.atan2(Z, X),
          t = Y / len + 0.5,
          end = Math.max(0, Math.sin(Math.PI * t)) ** 0.4,
          k =
            1 +
            end * depth * Math.sin((Y * folds * 6.28) / len + Math.sin(a * 2 + seed) * 1.3) +
            0.03 * end * Math.sin(a * 3 + Y * 20 + seed);
        p.setXYZ(i, X * k, Y, Z * k * zs);
      }
      g.computeVertexNormals();
      g.translate(0, -len / 2, 0);
      return g;
    };
    const ball = (r: number) => new THREE.SphereGeometry(r, 22, 16),
      ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 10, 32).rotateX(Math.PI / 2);
    this.group.add(this.hips);
    this.hips.position.y = 0.94;
    this.hips.add(this.chest);
    this.chest.position.y = 0.06;
    add(this.hips, new THREE.SphereGeometry(0.185, 26, 18).scale(1.04, 0.72, 0.88), cloth, 0, 0, 0);
    add(this.hips, ring(0.178, 0.018), metal, 0, 0.09, 0);
    // Torso: a hard shell under cloth
    const T = [
      [0.17, 0],
      [0.186, 0.06],
      [0.212, 0.18],
      [0.226, 0.3],
      [0.216, 0.4],
      [0.172, 0.475],
      [0.13, 0.505],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    add(
      this.chest,
      new THREE.LatheGeometry(new THREE.SplineCurve(T).getPoints(26), 36).scale(1.08, 1, 0.8),
      cloth,
      0,
      0.02,
      0,
    );
    add(this.chest, new RoundedBoxGeometry(0.25, 0.17, 0.09, 4, 0.02), grey, 0, 0.235, -0.195);
    for (let i = 0; i < 4; i++)
      add(
        this.chest,
        new THREE.CylinderGeometry(0.011, 0.011, 0.02, 12).rotateX(Math.PI / 2),
        i % 2 ? red : dark,
        -0.08 + i * 0.053,
        0.275,
        -0.245,
      );
    add(this.chest, new RoundedBoxGeometry(0.12, 0.05, 0.01, 2, 0.004), dark, 0.03, 0.205, -0.242);
    add(
      this.chest,
      new RoundedBoxGeometry(0.075, 0.045, 0.012, 2, 0.004),
      blue,
      -0.125,
      0.385,
      -0.158,
      -0.35,
      0.3,
    );
    for (const s of [-1, 1]) {
      const c = new THREE.CatmullRomCurve3([
        new THREE.Vector3(s * 0.09, 0.17, -0.225),
        new THREE.Vector3(s * 0.19, 0.1, -0.22),
        new THREE.Vector3(s * 0.25, 0.2, -0.06),
        new THREE.Vector3(s * 0.19, 0.27, 0.15),
      ]);
      add(this.chest, new THREE.TubeGeometry(c, 26, 0.013, 9), s > 0 ? blue : red);
    }
    // Backpack with oxygen, power and cooling
    add(this.chest, new RoundedBoxGeometry(0.43, 0.62, 0.21, 5, 0.045), cloth, 0, 0.27, 0.265);
    add(this.chest, new RoundedBoxGeometry(0.34, 0.1, 0.17, 4, 0.03), grey, 0, 0.615, 0.25);
    add(this.chest, new RoundedBoxGeometry(0.29, 0.16, 0.02, 3, 0.008), grey, 0, 0.36, 0.373);
    add(this.chest, new RoundedBoxGeometry(0.436, 0.03, 0.216, 3, 0.012), red, 0, 0.11, 0.265);
    for (const s of [-1, 1])
      add(this.chest, new THREE.CapsuleGeometry(0.028, 0.1, 6, 14), metal, s * 0.12, 0.66, 0.25);
    if (jetpack)
      for (const s of [-1, 1]) {
        add(this.chest, new RoundedBoxGeometry(0.09, 0.56, 0.22, 4, 0.03), grey, s * 0.28, 0.2, 0.25);
        const arm = add(
          this.chest,
          new RoundedBoxGeometry(0.05, 0.05, 0.42, 3, 0.015),
          grey,
          s * 0.285,
          0.05,
          -0.05,
        );
        arm.castShadow = false;
        for (const y of [0.45, -0.05]) {
          const j = new THREE.Mesh(
            new THREE.ConeGeometry(0.03, 0.34, 14, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 0.17),
            new THREE.MeshBasicMaterial({
              color: 0xbfd4ee,
              transparent: true,
              opacity: 0,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              side: THREE.DoubleSide,
            }),
          );
          j.position.set(s * 0.28, y, 0.36);
          this.chest.add(j);
          this.jets.push(j);
        }
      }
    // Helmet
    add(
      this.chest,
      new THREE.SphereGeometry(0.139, 28, 10, 0, 6.2832, 0, 1.3).scale(1, 0.22, 0.95),
      dark,
      0,
      0.497,
      0,
    );
    this.chest.add(this.head);
    this.head.position.set(0, 0.665, -0.015);
    add(this.head, ring(0.142, 0.021), rim, 0, -0.145, 0.005);
    add(this.head, new THREE.SphereGeometry(0.182, 40, 30).scale(0.98, 1.04, 1.04), shell);
    add(
      this.head,
      new THREE.SphereGeometry(0.187, 40, 30, Math.PI * 1.5 - 1.12, 2.24, 0.88, 1.18).scale(0.99, 1.04, 1.05),
      gold,
    );
    const a = 1.14,
      R = 0.188,
      P: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) {
      const q = (i / 40) * 6.2832,
        u = Math.cos(q) * a,
        v = Math.sin(q) * 0.61 - 0.1,
        k = 1;
      P.push(
        new THREE.Vector3(
          Math.sin(u) * Math.cos(v) * R * 0.99 * k,
          Math.sin(v) * R * 1.04,
          -Math.cos(u) * Math.cos(v) * R * 1.05,
        ),
      );
    }
    add(this.head, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, true), 90, 0.0095, 8, true), rim);
    for (const s of [-1, 1])
      add(this.head, new RoundedBoxGeometry(0.045, 0.055, 0.09, 3, 0.012), rim, s * 0.183, 0.08, -0.035);
    // Arms and legs
    const limb = (to: THREE.Object3D, x: number, y: number, z: number, l1: number): Limb => {
      const root = new THREE.Group(),
        mid = new THREE.Group(),
        end = new THREE.Group();
      root.position.set(x, y, z);
      mid.position.y = -l1;
      root.add(mid);
      mid.add(end);
      to.add(root);
      return { root, mid, end };
    };
    for (const s of [-1, 1]) {
      const A = limb(this.chest, s * 0.255, 0.395, 0, 0.285);
      add(A.root, ball(0.098), cloth);
      add(A.root, sleeve(0.09, 0.068, 0.29, 5, 0.045, s), cloth);
      add(A.root, ring(0.081, 0.009), red, 0, -0.115, 0);
      add(A.mid, ball(0.07), cloth);
      add(A.mid, sleeve(0.069, 0.054, 0.225, 5, 0.04, s + 3), cloth);
      A.end.position.y = -0.235;
      add(A.end, ring(0.052, 0.012), metal);
      add(A.mid, new RoundedBoxGeometry(0.018, 0.1, 0.075, 3, 0.006), dark, s * 0.058, -0.13, 0);
      add(A.end, new THREE.SphereGeometry(0.05, 20, 14).scale(0.72, 1.12, 1), grey, 0, -0.055, 0);
      for (let i = 0; i < 4; i++) {
        add(
          A.end,
          new THREE.CapsuleGeometry(0.0125, 0.035, 5, 10),
          grey,
          0,
          -0.112,
          -0.034 + i * 0.0225,
          0,
          0,
          s * 0.18,
        );
        add(
          A.end,
          new THREE.CapsuleGeometry(0.0118, 0.026, 5, 10),
          dark,
          -s * 0.014,
          -0.146,
          -0.034 + i * 0.0225,
          0,
          0,
          -s * 0.6,
        );
      }
      add(
        A.end,
        new THREE.CapsuleGeometry(0.014, 0.034, 5, 10),
        grey,
        -s * 0.012,
        -0.062,
        -0.054,
        0.75,
        0,
        0,
      );
      this.arms.push(A);
      const L = limb(this.hips, s * 0.105, -0.04, 0, 0.41);
      add(L.root, ball(0.116), cloth, 0, 0.01, 0);
      add(L.root, sleeve(0.116, 0.084, 0.42, 6, 0.04, s + 6), cloth);
      add(L.root, ring(0.099, 0.0095), red, 0, -0.23, 0);
      add(L.root, new RoundedBoxGeometry(0.03, 0.15, 0.11, 4, 0.012), cloth, s * 0.105, -0.17, 0);
      add(L.mid, ball(0.086), cloth);
      add(L.mid, new THREE.SphereGeometry(0.066, 18, 12).scale(1, 1.15, 0.5), grey, 0, 0, -0.068);
      add(L.mid, sleeve(0.085, 0.074, 0.36, 6, 0.045, s + 9), cloth);
      L.end.position.y = -0.385;
      add(L.end, new THREE.CylinderGeometry(0.078, 0.084, 0.13, 26), grey, 0, 0.01, 0.0);
      add(L.end, new RoundedBoxGeometry(0.135, 0.085, 0.29, 5, 0.035), grey, 0, -0.065, -0.05);
      add(L.end, new RoundedBoxGeometry(0.145, 0.035, 0.31, 4, 0.012), dark, 0, -0.105, -0.05);
      for (let i = 0; i < 5; i++)
        add(
          L.end,
          new RoundedBoxGeometry(0.147, 0.012, 0.022, 2, 0.004),
          dark,
          0,
          -0.124,
          -0.165 + i * 0.056,
        );
      this.legs.push(L);
    }
  }
  /** Hides the head from the eyes inside it, while it still throws a shadow. */
  inside(on: boolean) {
    for (const m of this.headMats) {
      m.colorWrite = !on;
      m.depthWrite = !on;
    }
  }
  /** `phase` counts strides, `speed` is in m/s, `hop` is the height above the ground, `g` is gravity in m/s². */
  pose(
    dt: number,
    time: number,
    o: { phase: number; speed: number; hop: number; g: number; float?: boolean; look?: number; jet?: number },
  ) {
    const e = 1 - Math.exp(-dt * 7),
      want = o.float ? 0 : Math.min(1, o.speed / 2.2);
    this.swing += (want - this.swing) * e;
    this.air += ((o.hop > 0.05 || o.float ? 1 : 0) - this.air) * e;
    const w = this.swing * (1 - this.air),
      run = THREE.MathUtils.smoothstep(o.speed, 3, 7),
      low = o.g < 6 ? 1 : 0,
      p = o.phase * Math.PI * 2,
      idle = Math.sin(time * 1.5) * 0.02;
    this.legs.forEach((L, i) => {
      const q = p + i * Math.PI,
        sn = Math.sin(q),
        up = Math.max(0, Math.cos(q));
      L.root.rotation.x =
        lerp(0.02, 0, w) +
        sn * lerp(0.42, 0.85, run) * w +
        this.air * (o.float ? 0.28 + 0.1 * Math.sin(time * 0.4 + i * 2) : 0.3 + i * 0.16);
      L.mid.rotation.x =
        -(0.05 + low * 0.12 + up * lerp(0.75, 1.5, run) * w) -
        this.air * (o.float ? 0.62 + 0.12 * Math.sin(time * 0.33 + i) : 0.62);
      L.end.rotation.x = -(L.root.rotation.x + L.mid.rotation.x) * 0.72;
      L.root.rotation.z = (i ? 1 : -1) * (0.045 + this.air * 0.06);
    });
    this.arms.forEach((A, i) => {
      const q = p + i * Math.PI + Math.PI,
        sn = Math.sin(q);
      A.root.rotation.x = 0.16 + sn * lerp(0.38, 0.8, run) * w + this.air * (o.float ? 0.42 : 0.5);
      A.root.rotation.z = (i ? 1 : -1) * (0.17 + idle + this.air * 0.26 + low * 0.06);
      A.mid.rotation.x = 0.42 + low * 0.25 + run * 0.55 * w + this.air * (o.float ? 0.75 : 0.3);
    });
    this.chest.rotation.x = -(0.05 + 0.1 * low + run * 0.2 * w) + idle * 0.5;
    this.chest.rotation.y = Math.sin(p) * 0.09 * w;
    this.hips.position.y = 0.94 - 0.016 * low - Math.abs(Math.sin(p)) * 0.03 * w;
    this.head.rotation.x = THREE.MathUtils.clamp(o.look ?? 0, -0.6, 0.5) - this.chest.rotation.x * 0.8;
    for (const j of this.jets)
      (j.material as THREE.MeshBasicMaterial).opacity = (o.jet ?? 0) * (0.3 + 0.2 * Math.random());
  }
}

const QUAD = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
/** The view from inside a helmet: the padded rim, light sliding over the curved glass, and breath in the cold. */
export class Helmet {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera();
  private u = {
    uAspect: { value: 1 },
    uTime: { value: 0 },
    uSun: { value: new THREE.Vector3() },
    uLit: { value: 1 },
    uFog: { value: 0 },
    uDip: { value: 0 },
    uHead: { value: new THREE.Vector2() },
  };
  constructor() {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        uniforms: this.u,
        vertexShader: QUAD,
        fragmentShader: `varying vec2 vUv; uniform float uAspect,uTime,uLit,uFog,uDip; uniform vec3 uSun; uniform vec2 uHead;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float a=min(uAspect,2.1)/uAspect; vec2 p=(vUv*2.-1.)/vec2(1.,1.); p.x/=1.; p+=uHead*vec2(.05,.05); vec2 q=p*vec2(.93,.92)+vec2(0.,-.02-uDip*.05); float r=pow(pow(abs(q.x),3.6)+pow(abs(q.y),3.0),1./3.3);
        vec4 c=vec4(0.); // premultiplied
        float rim=smoothstep(.945,.985,r); float e=(r-.965)/.2; vec2 n=normalize(q+1e-4); float side=dot(n,normalize(uSun.xy+1e-4))*smoothstep(-.3,.5,uSun.z);
        vec3 pad=mix(vec3(.030,.031,.035),vec3(.006),smoothstep(.0,.5,e))+vec3(.20,.19,.17)*exp(-pow((r-.985)/.012,2.))*(.10+.9*max(-side,0.))*uLit; pad*=.9+.2*vn(q*90.); c=vec4(pad,1.)*rim;
        float glass=1.-rim; float arc=exp(-pow((r-.90-.02*sin(q.x*3.))/.030,2.))*smoothstep(.2,1.,max(side,0.)); vec3 g=vec3(1.,.93,.80)*arc*.16*uLit; vec2 s=uSun.xy/max(abs(uSun.z),.25)*.6; float front=smoothstep(-.1,.6,uSun.z); g+=vec3(1.,.95,.85)*front*uLit*(.030*exp(-length(p-s*.0-uSun.xy)*2.6)+.012*exp(-pow((length((p+uSun.xy*.7)*vec2(1.,1.15))-.34)/.05,2.)));
        g+=vec3(.55,.7,1.)*.010*smoothstep(.6,.95,r); c.rgb+=g*glass; float b=.5+.5*sin(uTime*1.35); float f=uFog*smoothstep(.25,1.,b)*exp(-pow(length((p-vec2(0.,-.95))*vec2(.9,1.5)),2.)*2.2)*(.6+.6*vn(p*5.+uTime*.05)); c.rgb=mix(c.rgb,vec3(.55,.60,.66)*max(uLit,.12),f*glass*.34); c.a=max(c.a,f*glass*.34); gl_FragColor=c; }`,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      }),
    );
    m.frustumCulled = false;
    this.scene.add(m);
  }
  /** `sun` is the direction of the Sun in the eye's frame, with z pointing forward. */
  update(time: number, aspect: number, sun: THREE.Vector3, lit: number, cold: number, dip: number) {
    const u = this.u;
    u.uTime.value = time;
    u.uAspect.value = aspect;
    u.uSun.value.copy(sun);
    u.uLit.value = lit;
    u.uFog.value = cold;
    u.uDip.value = dip;
  }
}
