import * as THREE from 'three';
import type { Play, PlayUi } from '../lib/playui';
import { choose, h, pushes } from '../lib/playui';
import { Descent } from './descent';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
/** Depth in km under the 1 bar level, pressure in bar and temperature in kelvin. Down to 132 km it was measured by the Galileo probe in 1995; below that it comes from models. */
const T: [number, number, number][] = [
  [-170, 0.001, 165],
  [-100, 0.01, 152],
  [-50, 0.1, 110],
  [0, 1, 165],
  [50, 4.6, 264],
  [100, 13, 364],
  [132, 22, 426],
  [250, 100, 670],
  [400, 330, 970],
  [620, 1100, 1390],
  [1000, 4000, 2000],
  [2000, 22000, 2900],
  [4000, 180000, 3900],
  [7000, 800000, 4800],
  [10000, 2000000, 5700],
];
function air(d: number) {
  let i = 0;
  while (i < T.length - 2 && d > T[i + 1][0]) i++;
  const [a, p, t] = T[i],
    [b, q, u] = T[i + 1],
    k = clamp((d - a) / (b - a), 0, 1);
  return { bar: Math.exp(lerp(Math.log(p), Math.log(q), k)), k: lerp(t, u, k) };
}
export const HULLS = {
  probe: {
    name: 'Galileo probe',
    bar: 23,
    k: 460,
    sub: 'The real one, of titanium. It sent data for 58 minutes in 1995, then went silent.',
  },
  deep: {
    name: 'Deep sea sphere',
    bar: 1100,
    k: 1450,
    sub: 'Strong enough for the deepest place in the sea on Earth. Here that is not deep at all.',
  },
  dream: {
    name: 'Dream ship',
    bar: 2e6,
    k: 1e9,
    sub: 'It cannot exist. It lasts until hydrogen itself turns into liquid metal.',
  },
} as const;
type Hull = keyof typeof HULLS;
const LAYERS: [number, string, string][] = [
  [
    -170,
    'Above the clouds',
    'The Sun is small out here and gives 27 times less light than at home. Jupiter pulls you two and a half times as hard as the Earth.',
  ],
  [
    -26,
    'White clouds of ammonia',
    'Ice crystals of ammonia. If you could smell them, they would smell like window cleaner.',
  ],
  [
    -1,
    'Clear, brown air',
    'One bar, like at the sea at home, and minus 108 °C. There is no ground here and there will be none.',
  ],
  [12, 'Brown clouds', 'Ammonia and sulphur. Nobody is quite sure what gives Jupiter its colours.'],
  [
    40,
    'Thunderstorms',
    'Clouds of real water, 60 km thick. Lightning here is as strong as the strongest at home.',
  ],
  [
    70,
    'The last daylight',
    'Warm rain falls and dries up again before it lands, because there is nothing to land on.',
  ],
  [
    135,
    'Deeper than anything ever sent',
    'The Galileo probe fell silent about here, at 22 bar and 153 °C. From now on, only computer models know the way.',
  ],
  [230, 'Total darkness', 'No light from the Sun reaches this place. Nothing has ever been seen here.'],
  [
    420,
    'The dark begins to glow',
    'The gas is as hot as a flame now and shines by itself, dull red, from all sides.',
  ],
  [
    800,
    'Between gas and liquid',
    'The hydrogen gets thicker and thicker. There is no surface. You never notice when it stops being a gas.',
  ],
  [
    2500,
    'Hydrogen like a hot sea',
    'The gas shines orange and then yellow. Helium drips through it like rain.',
  ],
  [
    6500,
    'Hydrogen turns to metal',
    'It is pressed so hard that it conducts electricity. This sea of metal makes the huge magnetic field of Jupiter.',
  ],
];
/** What the falling ship says when it ends. */
const R0 = 71492;

/** Falling into Jupiter until the ship gives in. */
export class Plunge extends Descent implements Play {
  hull: Hull = 'deep';
  damage = 0;
  over = false;
  speed = 1;
  deep = -170;
  stickKeys = 0;
  near: Play['near'] = null;
  private ui: PlayUi | null = null;
  private at = -1;
  private bits: THREE.Points;
  private room = new THREE.Scene();
  private eye = new THREE.PerspectiveCamera(62, 1, 0.1, 80);
  private lamp = true;
  private done = 0;
  private creak = 3;
  private cracks: SVGPathElement[] = [];
  private jolt = 0;
  private v = 0;
  private glow = new THREE.Vector3();
  constructor(r: THREE.WebGLRenderer, noise: THREE.WebGL3DRenderTarget) {
    super(r, noise);
    this.exposure = 1;
    Object.assign(this.u, { uGl: { value: this.glow }, uFall: { value: 0 }, uLampK: { value: 0 } });
    const n = 2600,
      p = new Float32Array(n * 3),
      k = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      p.set([(Math.random() - 0.5) * 30, Math.random() * 40 - 20, (Math.random() - 0.5) * 30], i * 3);
      k[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('k', new THREE.BufferAttribute(k, 1));
    this.bits = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uY: { value: 0 }, uPx: { value: 1 }, uC: { value: new THREE.Vector3(1, 0.9, 0.75) } },
        vertexShader: `attribute float k; uniform float uY,uPx; varying float vA; void main(){ vec3 p=position; p.y=mod(p.y+uY*(.7+.6*k)+20.,40.)-20.; p.xz+=sin(uY*.3+k*30.)*.4; vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp((14.+30.*k*k)/max(-q.z,.6),1.,9.)*uPx; vA=smoothstep(17.,3.,-q.z)*smoothstep(.5,1.6,-q.z); }`,
        fragmentShader: `uniform vec3 uC; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*vA*smoothstep(1.,.2,r),1.); }`,
      }),
    );
    this.bits.frustumCulled = false;
    this.room.add(this.bits);
  }
  /** The same clouds, and below them hot gas that shines by itself. */
  protected shader() {
    return super
      .shader()
      .replace('uniform vec3 uTint;', 'uniform vec3 uTint,uGl; uniform float uFall,uLampK;')
      .replace(
        'gl_FragColor=done(max(S+bg*T,0.),',
        `vec3 qp=d*2.2+vec3(0.,-uFall,0.); float n=N3(qp*.21+vec3(uTime*.004)).r*.6+N3(qp*.55+.3).r*.4, n2=N3(vec3(d.x*1.1,d.y*.5-uFall*1.6,d.z*1.1)).b; vec3 gl=uGl*(.30+1.1*smoothstep(.25,.8,n)+.35*n2)*(1.1-.35*d.y); bg+=gl; float spot=pow(max(dot(d,normalize(uInv*vec3(0.,-.12,-1.))),0.),26.); bg+=vec3(1.,.86,.66)*uLampK*spot*(.03+.16*smoothstep(.3,.8,n2*.5+n*.5)); gl_FragColor=done(max(S+bg*T,0.),`,
      );
  }
  enter() {
    this.start('jupiter');
    {
      const L = this.u.uL.value[2],
        F = this.u.uF.value;
      L.z = 1.5;
      L.w = 0.4;
      F.z = 0.062;
    }
    this.free = false;
    this.deep = -170;
    this.damage = 0;
    this.over = false;
    this.at = -1;
    this.done = 0;
    this.speed = 1;
    this.v = 0;
    this.dpitch = -0.1;
    this.exposure = 1;
    this.jolt = 0;
    this.ui?.end(null);
    this.draw();
  }
  update(dt: number, time: number) {
    const u = this.u,
      cam = this.camera,
      k = pushes(this);
    if (!this.over) {
      this.speed = clamp(this.speed + -k.f * dt * 1.2, 0, 3);
    }
    // The ship falls about as fast as the story needs. The true fall would take hours.
    const d0 = this.deep,
      pace = d0 < -20 ? 16 : d0 < 80 ? 4.4 : d0 < 230 ? 8 : d0 < 1000 ? 17 : 17 + (d0 - 1000) * 0.075;
    this.v += (pace * this.speed * (this.over ? 0.15 : 1) - this.v) * (1 - Math.exp(-dt * 1.5));
    this.deep = Math.min(10400, this.deep + this.v * dt);
    const d = this.deep,
      a = air(d);
    this.gas = a;
    const H = HULLS[this.hull];
    if (!this.over) {
      const worn = Math.max(Math.log(a.bar + 1) / Math.log(H.bar + 1), 0),
        heat = a.k / H.k;
      this.damage = clamp((Math.max(worn, heat) - 0.62) / 0.38, 0, 1);
      if (this.damage > 0.05 && (this.creak -= dt) < 0) {
        this.creak = lerp(6, 0.7, this.damage) * (0.6 + Math.random());
        this.jolt = 0.3 + this.damage;
        this.ui?.api.sound('hit');
        this.draw();
      }
      if (this.damage >= 1) this.crush(a, d);
    }
    this.km = -d;
    const s = 1 / this.p.unit,
      low = smoothstep(d, 60, 105),
      pit = smoothstep(d, 60, 210);
    u.uY.value = Math.max(this.km, -88) * s;
    u.uTop.value = 26 * s;
    u.uSky.value.set(0.42, 0.46, 0.55).multiplyScalar(1 - low);
    u.uDeep.value.set(0.16, 0.075, 0.035).multiplyScalar(1 - smoothstep(d, 20, 130));
    u.uLow.value.set(0.5, 0.3, 0.17).multiplyScalar((1 - pit) ** 2);
    u.uHaze.value.set(0.8 * (1 - pit), 0.62 * (1 - pit), 0.44 * (1 - pit), 0.006 * this.p.unit);
    u.uSun.value.set(0.62, 0.36, -0.7).normalize();
    u.uGlare.value = 0.22 * (1 - low);
    const g = smoothstep(a.k, 850, 2100),
      b = smoothstep(a.k, 2100, 5200);
    this.u.uN.value = d > 175 ? 0 : 3;
    this.glow
      .set(0.02 + 0.55 * g + 1.0 * b, 0.02 * g + 0.16 * g * g + 0.8 * b, 0.02 * g * g + 0.42 * b)
      .multiplyScalar(smoothstep(a.k, 760, 1300) * (1 - 0.62 * b));
    (u as Record<string, THREE.IUniform>).uFall.value +=
      ((this.v * dt * 0.012) / Math.max(1, this.v / 40)) * 6;
    (u as Record<string, THREE.IUniform>).uLampK.value = this.lamp ? pit * (1 - g * 0.8) : 0;
    this.flash *= Math.exp(-dt * 7);
    if (d > 5 && d < 120 && (this.nextFlash -= dt) < 0) {
      this.nextFlash = Math.random() < 0.5 ? 0.09 : 1.1 + Math.random() * 3.4;
      const an = this.yaw + (Math.random() - 0.5) * 1.6,
        r = 5 + Math.random() * 14;
      if (this.flash < 0.25) {
        u.uFlash.value.set(-Math.sin(an) * r, (-46 - Math.random() * 18) * s, -Math.cos(an) * r, 0);
        this.ui?.api.thunder(0.3 + r * 0.08);
      }
      this.flash = (0.7 + Math.random() * 0.9) * (d > 85 ? 0.4 : 1);
    }
    u.uFlash.value.w = this.flash;
    const e = 1 - Math.exp(-dt * 8);
    this.pitch += (clamp(-0.32 + this.dpitch, -1.4, 1.4) - this.pitch) * e;
    this.yaw += (this.dyaw - this.yaw) * e;
    this.dyaw -= k.s * dt * 0.7;
    this.jolt *= Math.exp(-dt * 3.2);
    const q = 0.0016 + 0.004 * smoothstep(d, 30, 60) * (1 - low) + this.jolt * 0.006 + this.damage * 0.0025;
    cam.rotation.set(
      this.pitch + Math.sin(time * 23) * q,
      this.yaw + Math.sin(time * 19.3) * q,
      Math.sin(time * 0.6) * 0.02 + Math.sin(time * 17) * q,
      'YXZ',
    );
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    this.off.z -= dt * 0.5;
    u.uInv.value.setFromMatrix4(cam.matrixWorld);
    const hh = Math.tan((cam.fov * Math.PI) / 360);
    u.uTan.value.set(hh * cam.aspect, hh);
    u.uOff.value.copy(this.off);
    u.uTime.value = time;
    u.uFrame.value = (u.uFrame.value + 1) % 64;
    this.eye.fov = cam.fov;
    this.eye.aspect = cam.aspect;
    this.eye.updateProjectionMatrix();
    this.eye.quaternion.copy(cam.quaternion);
    const bm = (this.bits.material as THREE.ShaderMaterial).uniforms;
    bm.uY.value += dt * (3 + Math.min(this.v, 40) * 0.55);
    const rain = smoothstep(d, 44, 60) * (1 - low),
      lit = this.lamp ? 1 : 0.12;
    bm.uC.value
      .set(1, 0.9, 0.75)
      .multiplyScalar(Math.max(rain * 0.3, pit * 0.34 * lit * (1 - g * 0.6)) + this.glow.x * 0.12);
    this.near = bm.uC.value.x > 0.004 ? { scene: this.room, camera: this.eye } : null;
    if (this.over) {
      this.done += dt;
      this.exposure = Math.max(0, 1 - this.done * 2.2) + (this.done < 0.12 ? 3 : 0);
    }
  }
  gas = { bar: 0.001, k: 165 };
  set px(v: number) {
    (this.bits.material as THREE.ShaderMaterial).uniforms.uPx.value = v;
  }
  private crush(a: { bar: number; k: number }, d: number) {
    this.over = true;
    this.done = 0;
    const ui = this.ui;
    ui?.api.sound('boom');
    ui?.api.seen('done:crushed');
    if (this.hull === 'dream') ui?.api.seen('done:metal');
    const n = (v: number) => Math.round(v).toLocaleString('en');
    setTimeout(() => {
      if (!this.over) return;
      ui?.end(
        this.hull === 'dream' ? 'Even the dream ship ends here' : 'Your ship is crushed',
        `You were ${n(d)} km under the clouds, at ${n(a.bar)} bar and ${n(a.k - 273)} °C. That is ${((d / R0) * 100).toFixed(1)}% of the way to the centre.\n${this.hull === 'probe' ? 'The real probe ended the same way. Its metal melted, then turned into gas. It is a part of Jupiter now.' : this.hull === 'deep' ? 'It went in less than a hundredth of a second. The gas around it is hotter than lava, so nothing will be left.' : 'Around you is a sea of liquid metal, larger than 100 Earths. It goes on for another 60,000 km.'}`,
        [
          { text: 'Fall again', main: true, run: () => this.enter() },
          ...(this.hull !== 'dream'
            ? [
                {
                  text: 'With a stronger ship',
                  run: () => {
                    this.hull = this.hull === 'probe' ? 'deep' : 'dream';
                    this.enter();
                    this.ui && this.mount(this.ui);
                  },
                },
              ]
            : []),
        ],
      );
    }, 1500);
  }
  /** The frame of the window, with cracks that grow. */
  private draw() {
    this.cracks.forEach((c, i) => {
      const k = clamp(this.damage * this.cracks.length * 1.15 - i, 0, 1);
      c.style.opacity = String(k * 0.85);
    });
  }
  key(e: KeyboardEvent) {
    if (e.code === 'KeyF' && !e.repeat) {
      this.lamp = !this.lamp;
      return true;
    }
    return false;
  }
  mount(ui: PlayUi) {
    this.ui = ui;
    this.at = -1;
    let s = 5;
    const R = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    let paths = '';
    const N = 13;
    for (let i = 0; i < N; i++) {
      const a = R() * 6.28,
        cx = Math.cos(a) * (330 + R() * 90),
        cy = Math.sin(a) * (300 + R() * 90);
      let d = '';
      for (let b = 0; b < 5 + R() * 4; b++) {
        let x = cx,
          y = cy,
          w = Math.atan2(-cy, -cx) + (R() - 0.5) * 2.4;
        d += `M${x.toFixed(0)} ${y.toFixed(0)}`;
        for (let j = 0; j < 5 + R() * 6; j++) {
          w += (R() - 0.5) * 0.8;
          const l = 12 + R() * 34;
          x += Math.cos(w) * l;
          y += Math.sin(w) * l;
          d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
        }
      }
      paths += `<path d="${d}"/>`;
    }
    let bolts = '';
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 6.2832;
      bolts += `<g transform="translate(${(Math.cos(a) * 508).toFixed(1)} ${(Math.sin(a) * 508).toFixed(1)}) rotate(${i * 37})"><circle r="15" fill="url(#pb)"/><path d="M-7 0H7" stroke="#17191c" stroke-width="3"/></g>`;
    }
    const box = h('div', '', { className: 'porthole' });
    box.innerHTML = `<svg viewBox="-600 -600 1200 1200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id="pg" gradientUnits="userSpaceOnUse" r="900"><stop offset=".49" stop-color="#0a0b0d"/><stop offset=".505" stop-color="#5b6066"/><stop offset=".53" stop-color="#2b2e33"/><stop offset=".60" stop-color="#1d2024"/><stop offset=".62" stop-color="#0c0d0f"/><stop offset="1" stop-color="#050506"/></radialGradient><radialGradient id="pb" cx=".35" cy=".3"><stop offset="0" stop-color="#8d949c"/><stop offset="1" stop-color="#2a2d31"/></radialGradient></defs><path fill="url(#pg)" fill-rule="evenodd" d="M-3000 -3000H3000V3000H-3000Z M448 0A448 448 0 1 0 -448 0A448 448 0 1 0 448 0Z"/>${bolts}<g class="cracks">${paths}</g></svg>`;
    ui.mid.replaceChildren(box);
    this.cracks = [...box.querySelectorAll<SVGPathElement>('.cracks path')];
    this.draw();
    const note = h('p', HULLS[this.hull].sub, { className: 'soft' }),
      c = choose(
        (Object.keys(HULLS) as Hull[]).map((k) => [k, HULLS[k].name] as [Hull, string]),
        this.hull,
        (k) => {
          this.hull = k;
          note.textContent = HULLS[k].sub;
          if (this.deep > -40) this.enter();
        },
      );
    ui.panel(h('p', 'Your ship', { className: 'cap' }), c.box, note);
    ui.dock([
      {
        text: 'Slower',
        run: () => {
          this.speed = Math.max(0, this.speed - 0.5);
        },
      },
      {
        text: 'Hang on the parachute',
        icon: 'chute',
        run: () => {
          this.speed = this.speed ? 0 : 1;
        },
        on: () => this.speed === 0,
      },
      {
        text: 'Faster',
        icon: 'speed',
        run: () => {
          this.speed = Math.min(3, this.speed + 0.5);
        },
      },
      {
        text: 'Lamp',
        icon: 'star',
        run: () => {
          this.lamp = !this.lamp;
        },
        on: () => this.lamp,
      },
      { text: 'From the top', run: () => this.enter() },
    ]);
  }
  hud(ui: PlayUi) {
    this.draw();
    const { bar, k } = this.gas,
      d = this.deep,
      n = (v: number) =>
        v < 1 ? v.toPrecision(1) : v < 10 ? v.toFixed(1) : Math.round(v).toLocaleString('en'),
      i = LAYERS.reduce((a, l, j) => (d >= l[0] ? j : a), 0);
    if (i !== this.at) {
      this.at = i;
      ui.title('Falling into Jupiter', LAYERS[i][1], LAYERS[i][2]);
    }
    ui.data([
      [d < 0 ? 'Above 1 bar' : 'Depth', `${n(Math.abs(d))} km`],
      [
        'Pressure',
        bar < 1e5 ? `${n(bar)} × Earth` : `${(bar / 1e6).toFixed(2)} million × Earth`,
        this.damage > 0.6 ? 'bad' : this.damage > 0.05 ? 'so' : 'ok',
      ],
      ['Outside', `${Math.round(k - 273).toLocaleString('en')} °C`, k > 700 ? 'bad' : ''],
      [
        'Daylight',
        d < 0 ? 'full' : d < 210 ? `${Math.max(0, Math.round((1 - smoothstep(d, 0, 210)) * 100))}%` : 'none',
      ],
      [
        'Hull',
        this.over ? 'gone' : `${Math.round((1 - this.damage) * 100)}%`,
        this.damage > 0.6 ? 'bad' : this.damage > 0.05 ? 'so' : 'ok',
      ],
      ['To the centre', `${Math.round(R0 - d).toLocaleString('en')} km`],
    ]);
  }
}
