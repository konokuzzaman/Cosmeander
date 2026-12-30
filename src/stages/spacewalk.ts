import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { FAST_NOISE } from '../lib/glsl';
import { noiseVolume } from '../lib/noisevolume';
import { Sky } from '../lib/sky';
import { Astronaut, Helmet } from '../lib/astronaut';
import { dress, model, picture, lite } from '../lib/hardware';
import { wrecks } from '../lib/craftshapes';

const { clamp, smoothstep, lerp, degToRad: rad } = THREE.MathUtils;
/** Earth is drawn at a tenth of a metre per kilometre, around the walker, so that distances look right. */
const K = 0.1,
  R = 6371 * K,
  H = 420 * K,
  TILT = rad(51.6);

/** Floating outside the space station, 420 km up. One metre is one unit. The station flies towards +x, and Earth is below. */
export class Spacewalk implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(66, 1, 0.08, 1500);
  exposure = 1;
  bloom = 0.35;
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  /** Orbits per second. The real one takes 92 minutes. */
  rate = 1 / 260;
  angle = 0.62;
  outside = false;
  ready = false;
  lat = 0;
  lon = 0;
  day = 1;
  pos = new THREE.Vector3(-21, 6, 40);
  vel = new THREE.Vector3();
  overlay: Stage['overlay'] = null;
  private yaw = -0.5;
  private pitch = -0.12;
  private yawT = -0.5;
  private pitchT = -0.12;
  private jet = 0;
  private back = 1;
  private tick = 0;
  private spin = 0.6;
  private me = new Astronaut(() => {}, true);
  private friend = new Astronaut(() => {}, true);
  private helmet = new Helmet();
  private solid: THREE.Mesh[] = [];
  private ray = new THREE.Raycaster();
  private earth: THREE.Mesh;
  private air: THREE.Mesh;
  private glare: THREE.Mesh;
  private sky = new Sky();
  private sun = new THREE.DirectionalLight(0xffffff, 4);
  private bounce = new THREE.HemisphereLight(0x000000, 0x8fb4e8, 0.6);
  private soft = new THREE.AmbientLight(0x8fa4c8, 0.12);
  private u = {
    uSun: { value: new THREE.Vector3(1, 0.5, 0) },
    uSunL: { value: new THREE.Vector3() },
    uTime: { value: 0 },
    tNz: { value: null as THREE.Texture | null },
    tDay: { value: null as THREE.Texture | null },
    tAux: { value: null as THREE.Texture | null },
    uC: { value: new THREE.Vector3() },
    uVis: { value: 1 },
  };

  constructor(renderer: THREE.WebGLRenderer) {
    const u = this.u;
    u.tNz.value = noiseVolume(renderer);
    this.earth = new THREE.Mesh(
      new THREE.SphereGeometry(R, 256, 160),
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: u,
        vertexShader: `varying vec3 vN,vW; void main(){ vN=normalize(position); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `varying vec3 vN,vW; uniform vec3 uSun,uSunL,uC; uniform float uTime; uniform sampler2D tDay,tAux; ${FAST_NOISE}
        float cover(vec3 n,float b){ vec3 w=vec3(fbm(n*11.,3),fbm(n*11.+5.,3),fbm(n*11.+9.,3))*.10; vec3 q=n+w; float big=fbm(q*7.,4)*.95+b*1.25-.20; float cells=fbm(q*46.,5)*.95+fbm(q*230.,4)*.42; return smoothstep(.02,.55,big+cells*(.55+.45*smoothstep(-.3,.3,big))); }
        void main(){ vec3 n=normalize(vN), N=normalize(vW-uC), V=normalize(cameraPosition-vW); vec2 uv=vec2(atan(-n.z,n.x)/6.2831853+.5,asin(clamp(n.y,-1.,1.))/3.14159265+.5);
          float d1=fbm(n*70.,4), d2=fbm(n*420.,4), d3=gnoise(n*1900.); vec2 ju=vec2(d1,fbm(n*70.+7.,3))*.0016; vec3 g=textureGrad(tDay,uv+ju,vec2(.0004,0.),vec2(0.,.0004)).rgb, a=textureGrad(tAux,uv+ju*1.4,vec2(.0004,0.),vec2(0.,.0004)).rgb;
          float sea=smoothstep(.42,.58,a.g), l=dot(n,uSunL), day=smoothstep(-.10,.22,l), mu=max(dot(N,V),0.);
          vec3 land=pow(g,vec3(1.08))*(1.+d1*.55+d2*.75+d3*.22)*1.15; vec3 water=mix(vec3(.006,.026,.075),vec3(.012,.06,.12),smoothstep(.2,.9,a.g+d1*.3)*.4)+g*.22; vec3 c=mix(land,water,sea);
          float cl=cover(n,a.b); vec3 off=normalize(uSunL-n*l+1e-4)*.0011/max(l+.12,.12); float sh=cover(n+off,a.b)*(1.-cl); float cl2=cover(n+off*.45,a.b);
          vec3 warm=mix(vec3(1.,.42,.16),vec3(1.,.97,.92),smoothstep(-.02,.30,l)); vec3 lit=c*warm*(max(l,0.)*1.5+.05*day)*(1.-sh*.62);
          vec3 hv=normalize(V+uSun); float ns=max(dot(N,hv),0.); lit+=warm*sea*(1.-cl)*(pow(ns,900.)*2.+pow(ns,60.)*.42)*day*(.7+.6*d2);
          float thick=clamp(1.05+(cl-cl2)*1.5+d2*.35,.35,1.6); vec3 cc=warm*thick*(max(l,0.)*1.15+.06*day)*1.05; lit=mix(lit,cc,cl*.96);
          float nite=smoothstep(.06,-.14,l); float town=a.r*a.r*(1.-sea*.8); float dots=smoothstep(.10,.55,d2+d3*.7+town*.9); lit+=vec3(1.,.64,.28)*town*dots*nite*(1.-cl*.72)*9.; float storm=step(.985,fract(sin(dot(floor(n.xz*46.)+floor(uTime*3.),vec2(12.9,78.2)))*43758.5))*step(.55,cl)*nite; lit+=vec3(.6,.68,1.)*storm*.35*smoothstep(.3,.9,cl);
          lit+=mix(vec3(.004,.008,.018),vec3(.030,.038,.055)*thick,cl)*nite; float hz=pow(1.-mu,2.4); lit=mix(lit,vec3(.24,.48,.98)*warm*(.02+day*.95),clamp(hz*.72+.07,0.,.88)*(.12+.88*day)); gl_FragColor=vec4(max(lit,0.),1.); }`,
      }),
    );
    this.air = new THREE.Mesh(
      new THREE.SphereGeometry(R + 130 * K, 192, 128),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `varying vec3 vW; uniform vec3 uSun,uC; void main(){ vec3 d=normalize(vW-cameraPosition), o=cameraPosition-uC; float t=-dot(o,d); vec3 q=o+d*t; float h=(length(q)-${R.toFixed(2)})/${K.toFixed(1)}; vec3 n=normalize(q); float l=dot(n,uSun), day=smoothstep(-.26,.16,l); float a=exp(-max(h,0.)/9.)*smoothstep(-6.,1.,h), b=exp(-max(h,0.)/26.)*smoothstep(-6.,1.,h);
        float toS=pow(max(dot(d,uSun),0.),6.); vec3 low=mix(vec3(1.,.36,.08),vec3(.55,.78,1.),smoothstep(-.12,.16,l)); vec3 c=(low*a*1.1+vec3(.10,.30,1.)*b*.85)*day; c+=vec3(1.,.42,.12)*a*toS*smoothstep(-.35,-.05,l)*smoothstep(.25,-.02,l)*2.6;
        c+=vec3(.20,.85,.36)*exp(-pow((h-96.)/4.5,2.))*.055*(1.-day*.9)+vec3(.9,.2,.15)*exp(-pow((h-104.)/14.,2.))*.012*(1.-day); gl_FragColor=vec4(c,1.); }`,
      }),
    );
    this.glare = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: u,
        vertexShader: `varying vec2 vP; uniform vec3 uSun; void main(){ vP=position.xy; vec4 c=viewMatrix*vec4(cameraPosition+uSun*900.,1.); c.xy+=position.xy*260.; gl_Position=projectionMatrix*c; }`,
        fragmentShader: `varying vec2 vP; uniform float uVis; void main(){ float r=length(vP); float a=atan(vP.y,vP.x); vec3 c=vec3(1.,.97,.9)*(smoothstep(.0185,.0155,r)*40.+.012/(r*r+.0009)*.12*smoothstep(1.,.5,r)+pow(abs(cos(a*3.)),60.)*.012/(r+.03)*smoothstep(1.,.2,r)); gl_FragColor=vec4(c*uVis,1.); }`,
      }),
    );
    this.earth.renderOrder = -10;
    this.air.renderOrder = -9;
    this.glare.renderOrder = 3;
    for (const m of [this.earth, this.air, this.glare]) m.frustumCulled = false;
    this.sky.uniforms.uGain.value = 1;
    this.sky.scale.setScalar(0.5);
    const s = this.sun.shadow;
    this.sun.castShadow = true;
    s.mapSize.set(2048, 2048);
    s.camera.left = s.camera.bottom = -62;
    s.camera.right = s.camera.top = 62;
    s.camera.near = 20;
    s.camera.far = 320;
    s.bias = -0.0006;
    s.normalBias = 0.05;
    for (const [x, y, z] of [
      [-14, -7, 7],
      [16, 7, -9],
      [2, 8, 26],
      [2, 8, -30],
    ]) {
      const l = new THREE.PointLight(0xffd9a4, 0, 46, 1.5);
      l.position.set(x, y, z);
      this.lamps.push(l);
      this.scene.add(l);
    }
    this.scene.add(this.torch, this.torch.target);
    this.friend.group.position.set(-26, 6, 13);
    this.scene.add(
      this.sky,
      this.earth,
      this.air,
      this.glare,
      this.sun,
      this.sun.target,
      this.bounce,
      this.soft,
      this.me.group,
      this.friend.group,
    );
    const room = new THREE.Scene();
    room.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(5, 32, 24),
        new THREE.ShaderMaterial({
          side: THREE.BackSide,
          vertexShader: `varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
          fragmentShader: `varying vec3 v; void main(){ vec3 d=normalize(v); float e=smoothstep(-.30,-.40,d.y); vec3 c=mix(vec3(.006,.007,.012),mix(vec3(.10,.24,.55),vec3(.55,.66,.80),smoothstep(-.45,-1.,d.y)),e)+vec3(.25,.5,1.)*exp(-pow((d.y+.34)/.03,2.)); gl_FragColor=vec4(c,1.); }`,
        }),
      ),
    );
    this.scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0, 0.1, 20).texture;
  }
  set px(v: number) {
    this.sky.uniforms.uPx.value = v;
  }
  setShadow(size: number) {
    const s = this.sun.shadow;
    if (!size) {
      this.sun.castShadow = false;
      return;
    }
    this.sun.castShadow = true;
    if (s.mapSize.x !== size) {
      s.mapSize.set(size, size);
      s.map?.dispose();
      s.map = null;
      s.needsUpdate = true;
    }
  }

  private lamps: THREE.PointLight[] = [];
  private torch = new THREE.SpotLight(0xfff0da, 0, 60, 0.6, 0.7, 1.2);
  /** Lost things that share this orbit. They drift slowly past, because they fly almost the same way. */
  private junk: {
    o: THREE.Object3D;
    at: THREE.Vector3;
    v: THREE.Vector3;
    ax: THREE.Vector3;
    w: number;
    text: string;
    size: number;
  }[] = [];
  litter = '';
  private litterOn = true;
  private addJunk() {
    const L = wrecks(),
      n = lite.on ? 8 : 26;
    for (let i = 0; i < n; i++) {
      const d = L[i % L.length],
        o = new THREE.Group(),
        m = d.mesh.clone(true),
        s = d.size * (0.7 + ((i * 0.37) % 1) * 0.7);
      m.scale.setScalar(s);
      o.add(m);
      const a = i * 2.39996,
        y = 1 - ((i + 0.5) / n) * 2,
        r = 30 + ((i * 0.618) % 1) * 95,
        q = Math.sqrt(1 - y * y);
      const at = new THREE.Vector3(Math.cos(a) * q * r, y * r * 0.55, Math.sin(a) * q * r);
      if (i < 3) at.set([-33, -12, -30][i], [9, 11, 2][i], [38, 47, 27][i]);
      this.junk.push({
        o,
        at,
        v: new THREE.Vector3(Math.sin(i * 7.1), Math.sin(i * 3.3) * 0.5, Math.cos(i * 5.7)).multiplyScalar(
          0.06 + ((i * 0.27) % 1) * 0.16,
        ),
        ax: new THREE.Vector3(Math.sin(i), Math.cos(i * 2.2), Math.sin(i * 3.1)).normalize(),
        w: 0.15 + ((i * 0.43) % 1) * 0.7,
        text: d.text,
        size: s,
      });
      this.scene.add(o);
    }
  }
  private drift(dt: number, time: number) {
    if (!this.junk.length) this.addJunk();
    const show = !this.indoor;
    if (show !== this.litterOn) {
      this.litterOn = show;
      for (const j of this.junk) j.o.visible = show;
    }
    this.litter = '';
    if (!show) return;
    let best = 14;
    for (const j of this.junk) {
      j.at.addScaledVector(j.v, dt);
      if (j.at.length() > 135) j.at.multiplyScalar(-0.98);
      else if (j.at.length() < 24 && j.at.dot(j.v) < 0) j.v.negate();
      j.o.position.copy(j.at);
      j.o.quaternion.setFromAxisAngle(j.ax, time * j.w);
      const d = j.at.distanceTo(this.pos) - j.size;
      if (d < best) {
        best = d;
        this.litter = j.text;
      }
    }
  }
  private plain = false;
  private asked?: Promise<void>;
  private station: THREE.Object3D | null = null;
  // --- inside ----------------------------------------------------------------
  /** Floating through the rooms instead of outside. */
  indoor = false;
  room = '';
  onRoom: (name: string, text: string) => void = () => {};
  private inner: THREE.Group | null = null;
  private innerAsked?: Promise<void>;
  private window = new THREE.PointLight(0xa8c8ff, 0, 5, 1.4);
  private bits: { o: THREE.Object3D; p: THREE.Vector3; v: THREE.Vector3; w: THREE.Vector3 }[] = [];
  private envOut: THREE.Texture | null = null;
  private envIn: THREE.Texture | null = null;
  /** Loads the rooms: Harmony, Destiny, Unity, Tranquility and the Cupola. */
  openInside(renderer: THREE.WebGLRenderer) {
    return (this.innerAsked ??= (async () => {
      const [g, lit, ink] = await Promise.all([
          model('iss/inside'),
          picture('iss/inside_lit', true, 1),
          picture('iss/print', true),
        ]),
        box = new THREE.Group(),
        lightMapIntensity = INSIDE_LIGHT * Math.PI;
      const made = new Map<string, THREE.Material>();
      dress(g, (n, old) => {
        let m = made.get(n);
        if (m) return m;
        const f = n.replace(/\.\d+$/, '');
        m = f.startsWith('glow')
          ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.86).multiplyScalar(3.4) })
          : f === 'screen'
            ? new THREE.MeshStandardMaterial({
                color: 0x050607,
                roughness: 0.25,
                emissive: 0xffffff,
                emissiveMap: ink,
                emissiveIntensity: 1.5,
              })
            : new THREE.MeshStandardMaterial({
                color: f === 'print' ? 0xffffff : old.color,
                map: f === 'print' ? ink : null,
                roughness: old.roughness,
                metalness: old.metalness,
                lightMap: lit,
                lightMapIntensity,
              });
        if (m instanceof THREE.MeshStandardMaterial && f !== 'screen')
          grain(m, this.u.tNz, f.startsWith('bag') || f === 'velc');
        made.set(n, m);
        return m;
      });
      box.add(g);
      this.window.position.set(CUP.x, -2.6, CUP.z);
      box.add(this.window);
      this.inner = box;
      // A few things nobody tied down
      const add = (o: THREE.Object3D, x: number, y: number, z: number) => {
        o.position.set(x, y, z);
        o.traverse((c) => {
          c.castShadow = c.receiveShadow = false;
        });
        box.add(o);
        this.bits.push({
          o,
          p: o.position.clone(),
          v: new THREE.Vector3().randomDirection().multiplyScalar(0.012),
          w: new THREE.Vector3().randomDirection().multiplyScalar(0.12),
        });
      };
      const M = (color: number, roughness: number) =>
          new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 2.4 }),
        pen = new THREE.Group();
      pen.add(
        new THREE.Mesh(new THREE.CapsuleGeometry(0.005, 0.12, 6, 12), M(0x24344e, 0.35)),
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.0056, 0.0056, 0.02, 12).translate(0, 0.04, 0),
          M(0xc8ccd2, 0.2),
        ),
      );
      const pad = new THREE.Group();
      pad.add(
        new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.26, 0.008), M(0x17181b, 0.4)),
        new THREE.Mesh(
          new THREE.PlaneGeometry(0.17, 0.235).translate(0, 0, 0.0045),
          new THREE.MeshBasicMaterial({ color: 0x5f8fae }),
        ),
      );
      const drop = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 48, 32),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.02,
          metalness: 0,
          transparent: true,
          opacity: 0.3,
          envMapIntensity: 7,
        }),
      );
      add(drop, -0.3, 0.12, -8.3);
      add(pen, 0.34, 0.1, -7.2);
      add(pad, -0.42, -0.28, -12.4);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.036, 32, 24), M(0xa32a1c, 0.35)), 0.25, 0.3, -16.2);
      this.scene.add(box);
      const hide = this.hush(),
        rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType }),
        cube = new THREE.CubeCamera(0.05, 40, rt),
        env = this.scene.environment;
      cube.position.set(0, 0.1, -9);
      this.scene.add(cube);
      this.scene.environment = null;
      cube.update(renderer, this.scene);
      this.scene.environment = env;
      this.scene.remove(cube);
      hide();
      const pm = new THREE.PMREMGenerator(renderer);
      this.envIn = pm.fromCubemap(rt.texture).texture;
      pm.dispose();
      rt.dispose();
      box.visible = this.indoor;
    })());
  }
  /** Hides everything but the rooms for a moment. */
  private hush() {
    const on = this.scene.children.filter((o) => o.visible && o !== this.inner);
    for (const o of on) o.visible = false;
    this.inner!.visible = true;
    return () => {
      for (const o of on) o.visible = true;
    };
  }
  /** Goes in through the hatch, or out again. */
  goInside(on: boolean) {
    this.indoor = on;
    this.room = '';
    this.outside = false;
    if (this.inner) this.inner.visible = on;
    if (this.station) this.station.visible = !on;
    this.friend.group.visible = this.me.group.visible = !on;
    this.envOut ??= this.scene.environment;
    this.scene.environment = on ? this.envIn : this.envOut;
    const c = this.sun.shadow.camera,
      w = on ? 12 : 62;
    c.left = c.bottom = -w;
    c.right = c.top = w;
    c.updateProjectionMatrix();
    this.sun.shadow.normalBias = on ? 0.01 : 0.05;
    this.sun.shadow.bias = on ? -0.0004 : -0.0006;
    this.camera.near = on ? 0.03 : 0.08;
    this.camera.fov = on ? 72 : 66;
    this.camera.updateProjectionMatrix();
    this.sun.shadow.autoUpdate = !on;
    this.sun.shadow.needsUpdate = true;
    if (on) {
      this.pos.set(0, 0.05, -1.2);
      this.vel.set(0, 0, -0.3);
      this.yaw = this.yawT = 0;
      this.pitch = this.pitchT = 0;
    } else this.enter();
  }
  /** Keeps you off the walls: the rooms are boxes, joined by hatches. */
  private hold(dt: number) {
    let best = 1e9,
      at = 0;
    for (let i = 0; i < ROOMS.length; i++) {
      const [x0, x1, y0, y1, z0, z1] = ROOMS[i].b;
      A.set(clamp(this.pos.x, x0, x1), clamp(this.pos.y, y0, y1), clamp(this.pos.z, z0, z1));
      const d = A.distanceToSquared(this.pos);
      if (d < best) {
        best = d;
        at = i;
        B.copy(A);
      }
    }
    if (best > 0) {
      N.subVectors(B, this.pos);
      const l = N.length();
      if (l > 1e-6) {
        N.divideScalar(l);
        const into = this.vel.dot(N);
        if (into < 0) this.vel.addScaledVector(N, -into * 1.15);
      }
      this.pos.lerp(B, 1 - Math.exp(-dt * 30));
    }
    const r = ROOMS[at];
    if (r.name && r.name !== this.room) {
      this.room = r.name;
      this.onRoom(r.name, r.text!);
    }
    for (const b of this.bits) {
      b.p.addScaledVector(b.v, dt);
      if (b.p.distanceToSquared(b.o.position) > 1) b.p.copy(b.o.position);
      for (const [k, lim] of [
        ['x', 0.75],
        ['y', 0.7],
      ] as const)
        if (Math.abs(b.p[k]) > lim) {
          b.p[k] = Math.sign(b.p[k]) * lim;
          b.v[k] *= -1;
        }
      const d = A.subVectors(b.p, this.pos),
        l = d.length();
      if (l < 0.42) {
        b.v.addScaledVector(d.divideScalar(Math.max(l, 0.05)), dt * (0.5 + this.vel.length()));
        b.v.clampLength(0, 0.25);
      } else if (b.v.length() > 0.02) b.v.multiplyScalar(Math.exp(-dt * 0.2));
      if (b.p.z < -17.6 || b.p.z > -0.6) b.v.z *= -1;
      b.o.position.copy(b.p);
      b.o.rotation.x += b.w.x * dt;
      b.o.rotation.y += b.w.y * dt;
      b.o.rotation.z += b.w.z * dt;
    }
  }
  /** Loads the station and Earth's maps when they are first needed. */
  open(real = !lite.on) {
    if (real && this.plain) {
      this.plain = false;
      this.asked = undefined;
      this.solid = [];
      if (this.station) this.scene.remove(this.station);
      this.ready = false;
    } // docking needs the detailed station, with its port
    return (this.asked ??= (async () => {
      this.plain = !real;
      const T = new THREE.TextureLoader(),
        [a, b] = await Promise.all([
          T.loadAsync('./textures/earth.jpg'),
          T.loadAsync('./textures/earth_aux.jpg'),
        ]);
      a.colorSpace = THREE.SRGBColorSpace;
      for (const t of [a, b]) {
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
      }
      this.u.tDay.value = a;
      this.u.tAux.value = b;
      // NASA's own model of the station, 109 metres wide
      const scene = await model(real ? 'iss_real' : 'iss'),
        g = new THREE.Group(),
        done = new Set<THREE.Material>();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = o.receiveShadow = true;
        this.solid.push(o);
        for (const m of (Array.isArray(o.material)
          ? o.material
          : [o.material]) as THREE.MeshStandardMaterial[]) {
          if (done.has(m)) continue;
          done.add(m);
          m.envMapIntensity = 0.9;
          m.metalness = Math.min(m.metalness, 0.6);
          if (m.map) m.map.anisotropy = 8;
        }
      });
      const box = new THREE.Box3().setFromObject(scene);
      scene.position.sub(box.getCenter(new THREE.Vector3()));
      g.add(scene);
      g.scale.setScalar(
        109 /
          (!real
            ? Math.max(...box.getSize(new THREE.Vector3()).toArray())
            : box.getSize(new THREE.Vector3()).z),
      );
      g.updateMatrixWorld(true);
      this.scene.add(g);
      this.station = g;
      g.visible = !this.indoor;
      this.ready = true;
    })());
  }
  enter() {
    if (this.indoor) {
      this.goInside(false);
      return;
    }
    this.pos.set(-40, 7, 24);
    this.vel.set(0.35, 0, -0.2);
    this.yaw = this.yawT = -1.05;
    this.pitch = this.pitchT = -0.1;
    this.angle = 0.62;
    this.outside = false;
  }
  drag(dx: number, dy: number) {
    this.look(-dx * 0.0032, -dy * 0.0032);
  }
  look(y: number, p: number) {
    this.yawT += y;
    this.pitchT = clamp(this.pitchT + p, -1.5, 1.5);
  }
  wheel(d: number) {
    this.camera.fov = clamp(this.camera.fov * Math.exp(d * 0.0008), 14, 78);
    this.camera.updateProjectionMatrix();
  }
  get speed() {
    return this.vel.length();
  }

  /** Turns the Earth, the sky and the light. */
  private heavens(dt: number, time: number) {
    this.angle += dt * this.rate * Math.PI * 2;
    const a = this.angle,
      node = 0.55 - time * this.rate * 0.4;
    const cu = Math.cos(a),
      su = Math.sin(a),
      up = U.set(cu, su * Math.sin(TILT), -su * Math.cos(TILT)).applyAxisAngle(Y, node),
      go = W.set(-su, cu * Math.sin(TILT), -cu * Math.cos(TILT)).applyAxisAngle(Y, node);
    this.lat = Math.asin(up.y);
    this.lon = Math.atan2(-up.z, up.x);
    M.makeBasis(go, up, A.crossVectors(go, up)).transpose();
    this.earth.quaternion.setFromRotationMatrix(M);
    const sa = 1.05 - a + 0.62,
      sun = this.u.uSun.value.set(Math.cos(sa) * 0.93, Math.sin(sa) * 0.93, 0.37).normalize();
    this.u.uSunL.value.copy(sun).applyMatrix4(M.transpose());
    this.sky.rotation.z = -a;
    const el = Math.asin(sun.y) + rad(20),
      vis = smoothstep(el, -0.012, 0.03),
      gold = 1 - smoothstep(el, 0.0, 0.16);
    this.day = vis;
    this.u.uVis.value = vis;
    const under = smoothstep(sun.y, -0.25, 0.5);
    this.sun.color.setRGB(1, lerp(0.97, 0.5, gold), lerp(0.93, 0.22, gold));
    this.sun.intensity = 4.6 * vis;
    this.bounce.groundColor.setRGB(0.5, 0.68, 1);
    this.bounce.intensity = 0.05 + 1.5 * under;
    this.soft.intensity = 0.34 - 0.19 * vis;
    const dark = 1 - vis;
    for (const l of this.lamps) l.intensity = 52 * dark;
    this.scene.environmentIntensity = 0.05 + 0.75 * under;
    this.exposure = lerp(1.9, 1, smoothstep(vis + under, 0, 0.8));
    this.sun.position.copy(sun).multiplyScalar(170);
    this.sky.uniforms.uGain.value = lerp(1.5, 0.45, vis);
    return { sun, vis, under };
  }
  /** The same station and Earth, seen from another craft. */
  world(dt: number, time: number, cam: THREE.PerspectiveCamera) {
    this.heavens(dt, time);
    this.drift(dt, time);
    this.me.group.visible = this.friend.group.visible = false;
    this.sun.target.position.set(0, 0, 0);
    this.sun.target.updateMatrixWorld();
    this.torch.intensity = 0;
    cam.updateMatrixWorld();
    const c = this.u.uC.value.set(cam.position.x, cam.position.y - R - H, cam.position.z);
    this.earth.position.copy(c);
    this.air.position.copy(c);
    this.sky.position.copy(cam.position);
    this.u.uTime.value = time;
  }
  /** Whether the station is hit within a distance. */
  touches(at: THREE.Vector3, dir: THREE.Vector3, far: number) {
    this.ray.set(at, dir);
    this.ray.far = far;
    return this.ray.intersectObjects(this.solid, false)[0]?.distance ?? null;
  }
  update(dt: number, time: number) {
    const k = this.keys,
      has = (...c: string[]) => (c.some((x) => k.has(x)) ? 1 : 0),
      e = 1 - Math.exp(-dt * 9),
      cam = this.camera;
    this.yaw += (this.yawT - this.yaw) * e;
    this.pitch += (this.pitchT - this.pitch) * e;
    // Small gas jets push; nothing slows you down except the suit's own brakes.
    const f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') - this.stick.y,
      s = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + this.stick.x,
      v = has('KeyE', 'Space') - has('KeyQ', 'KeyC'),
      run = has('ShiftLeft', 'ShiftRight') ? 3 : 1;
    Q.setFromEuler(E.set(this.pitch, this.yaw, 0, 'YXZ'));
    A.set(s, 0, -f).applyQuaternion(Q);
    A.y += v;
    const calm = this.indoor;
    const push = Math.min(1, A.length());
    if (push > 0.01) this.vel.addScaledVector(A.normalize(), dt * (calm ? 1.7 : 2.4) * run * push);
    this.jet += (push - this.jet) * (1 - Math.exp(-dt * 10));
    this.vel.multiplyScalar(Math.exp(-dt * (calm ? (push > 0.01 ? 1.2 : 1.5) : push > 0.01 ? 0.25 : 0.55)));
    this.vel.clampLength(0, 3.2 * run);
    if (this.ready && !this.indoor && this.vel.lengthSq() > 4e-4 && ++this.tick % 5 === 0) {
      B.copy(this.vel).normalize();
      this.ray.set(this.pos, B);
      this.ray.far = 1 + this.vel.length() * 0.12;
      const hit = this.ray.intersectObjects(this.solid, false)[0];
      if (hit) {
        N.copy(hit.face!.normal).transformDirection(hit.object.matrixWorld);
        if (N.dot(B) > 0) N.negate();
        this.vel.addScaledVector(N, -1.35 * this.vel.dot(N));
      }
    }
    this.pos.addScaledVector(this.vel, dt);
    if (this.indoor) this.hold(dt);
    else if (this.pos.length() > 260) {
      this.pos.setLength(260);
      this.vel.multiplyScalar(0.5);
    }

    const { sun, vis, under } = this.heavens(dt, time);
    this.drift(dt, time);
    if (this.indoor) {
      this.exposure = 1;
      this.scene.environmentIntensity = 0.5;
      this.bounce.intensity = 0;
      this.soft.intensity = 0.02;
      for (const l of this.lamps) l.intensity = 0;
      this.torch.intensity = 0;
      this.window.intensity = 2.6 * under + 0.05;
      this.sun.intensity = 5 * vis;
      this.sun.target.position.set(-2.5, 0, -10);
      this.sun.position.add(this.sun.target.position);
      this.sun.target.updateMatrixWorld();
      if (++this.tick % 5 === 0) this.sun.shadow.needsUpdate = true;
      cam.quaternion.copy(Q);
      cam.position.copy(this.pos);
      cam.position.y += Math.sin(time * 0.7) * 0.012;
      cam.position.x += Math.sin(time * 0.43) * 0.008;
      cam.updateMatrixWorld();
      const c = this.u.uC.value.set(cam.position.x, cam.position.y - R - H, cam.position.z);
      this.earth.position.copy(c);
      this.air.position.copy(c);
      this.sky.position.copy(cam.position);
      this.u.uTime.value = time;
      this.overlay = null;
      this.sky.uniforms.uGain.value = 0.5 * (1 - vis) + 0.1;
      return;
    }
    this.sun.target.position.set(0, 0, 0);
    this.sun.target.updateMatrixWorld();
    // You, a colleague, and the camera
    const eye = this.me;
    eye.group.visible = this.friend.group.visible = true;
    eye.inside(!this.outside);
    eye.pose(dt, time, {
      phase: 0,
      speed: 0,
      hop: 1,
      g: 0,
      float: true,
      look: this.outside ? 0 : this.pitch * 0.3,
      jet: this.jet,
    });
    this.spin += dt * 0.05;
    eye.group.quaternion.setFromEuler(
      E.set(this.pitch * (this.outside ? 0.55 : 0.25) - 0.12 * this.jet, this.yaw, 0, 'YXZ'),
    );
    C.set(0, 1.665, -0.02).applyQuaternion(eye.group.quaternion);
    eye.group.position.copy(this.pos).sub(C);
    if (!this.outside) eye.group.position.add(C.set(0, 0, 0.13).applyQuaternion(Q));
    this.friend.pose(dt, time + 4, { phase: 0, speed: 0, hop: 1, g: 0, float: true, jet: 0 });
    this.friend.group.rotation.set(
      0.5 + 0.12 * Math.sin(time * 0.21),
      2.4 + 0.2 * Math.sin(time * 0.13),
      0.35,
    );
    this.friend.group.position.y = 6 + 0.15 * Math.sin(time * 0.3);
    cam.quaternion.copy(Q);
    cam.position.copy(this.pos);
    if (this.outside) {
      this.back += (4.6 - this.back) * (1 - Math.exp(-dt * 4));
      cam.position.add(C.set(0.5, 0.35, this.back).applyQuaternion(Q));
    } else this.back = 1;
    cam.position.y += Math.sin(time * 0.6) * 0.012;
    cam.updateMatrixWorld();
    this.torch.intensity = 90 * (1 - this.day);
    this.torch.position.copy(this.pos);
    this.torch.target.position.copy(this.pos).add(C.set(0, 0, -10).applyQuaternion(Q));
    this.torch.target.updateMatrixWorld();
    const c = this.u.uC.value.set(cam.position.x, cam.position.y - R - H, cam.position.z);
    this.earth.position.copy(c);
    this.air.position.copy(c);
    this.sky.position.copy(cam.position);
    this.u.uTime.value = time;
    if (this.outside) this.overlay = null;
    else {
      C.copy(sun).applyQuaternion(Q.invert());
      C.z = -C.z;
      this.helmet.update(time, cam.aspect, C, 1.1 * vis + 0.12, 0.35, clamp(-this.pitch, 0, 1));
      this.overlay = this.helmet;
    }
  }
}
const Q = new THREE.Quaternion(),
  E = new THREE.Euler(),
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  N = new THREE.Vector3(),
  U = new THREE.Vector3(),
  W = new THREE.Vector3(),
  Y = new THREE.Vector3(0, 1, 0),
  M = new THREE.Matrix4();

const INSIDE_LIGHT = 1.6,
  CUP = { x: -5.237, z: -16.54 };
/** Where your head can be: x, y and z limits in metres. */
const ROOMS: { name?: string; text?: string; b: [number, number, number, number, number, number] }[] = [
  {
    name: 'Harmony',
    text: 'Four crew members sleep here, in cabins as big as a phone booth, strapped to the wall.',
    b: [-0.78, 0.78, -0.74, 0.74, -5.0, -0.35],
  },
  { b: [-0.36, 0.36, -0.36, 0.36, -6.2, -4.6] },
  {
    name: 'Destiny',
    text: 'The American laboratory. There is no up or down, so every wall, floor and ceiling is a workbench.',
    b: [-0.78, 0.78, -0.74, 0.74, -13.7, -5.95],
  },
  { b: [-0.36, 0.36, -0.36, 0.36, -15.0, -13.4] },
  {
    name: 'Unity',
    text: 'The crossroads, and the dining table. The crew eats here together.',
    b: [-0.78, 0.78, -0.74, 0.74, -18.2, -14.75],
  },
  { b: [-2.1, -0.4, -0.36, 0.36, -16.9, -16.18] },
  {
    name: 'Tranquility',
    text: 'Here the station makes oxygen, cleans its water and keeps the crew fit. They exercise two hours a day.',
    b: [-7.35, -1.95, -0.74, 0.74, -17.3, -15.78],
  },
  {
    name: 'Cupola',
    text: 'Seven windows, looking down on Earth. Astronauts say that this is the best place on board.',
    b: [CUP.x - 0.45, CUP.x + 0.45, -1.72, -0.5, CUP.z - 0.45, CUP.z + 0.45],
  },
];
/** Fine grain, smudges and cloth, so that plain surfaces do not look like plastic. */
function grain(m: THREE.MeshStandardMaterial, noise: { value: THREE.Texture | null }, cloth: boolean) {
  m.customProgramCacheKey = () => `grain${cloth}`;
  m.onBeforeCompile = (s) => {
    s.uniforms.tNz = noise;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vO; ${FAST_NOISE}`)
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>\n float gk=1.-smoothstep(1.5,7.,distance(vO,cameraPosition)); float g1=fbm(vO*5.,5), g2=gnoise(vO*190.)*gk; diffuseColor.rgb*=1.+g1*.13+g2*${cloth ? '.34' : '.10'};`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\n roughnessFactor=clamp(roughnessFactor+g1*.25,.08,1.);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float k=gk*${cloth ? '.22' : '.05'}; float a=gnoise(vO*${cloth ? '60.' : '260.'}); vec3 g=vec3(gnoise(vO*${cloth ? '60.' : '260.'}+vec3(.2,0.,0.))-a,gnoise(vO*${cloth ? '60.' : '260.'}+vec3(0.,.2,0.))-a,gnoise(vO*${cloth ? '60.' : '260.'}+vec3(0.,0.,.2))-a)*5.; normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*k); }`,
      );
  };
}
