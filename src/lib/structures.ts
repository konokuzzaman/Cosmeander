import * as THREE from 'three';
import { fromElements } from './astro';

/** Things that shape the solar system but are not worlds: zones, swarms, streams and shields. */
export interface Shape {
  id: string;
  name: string;
  sub: string;
  note: string;
  au: number;
  pitch: number;
}
export const SHAPES: Shape[] = [
  {
    id: 'zone',
    name: 'Habitable zone',
    sub: 'Where water can stay liquid',
    au: 1.9,
    pitch: 0.75,
    note: 'Between the green lines a planet like Earth can keep liquid water on its surface. Earth sits near the warm inner edge. Venus is just outside, Mars is inside but too small to hold on to its air. The blue line is the frost line, where ice could last while the planets formed.',
  },
  {
    id: 'trojans',
    name: 'Jupiter’s Trojans',
    sub: 'Asteroids that share an orbit',
    au: 6.4,
    pitch: 0.85,
    note: 'Two swarms of asteroids share Jupiter’s path, one ahead of the planet and one behind. The gravity of Jupiter and the Sun keeps them there. NASA’s Lucy spacecraft will reach the first of them in August 2027.',
  },
  {
    id: 'streams',
    name: 'Shooting star streams',
    sub: 'Dust trails left by comets',
    au: 7,
    pitch: 0.5,
    note: 'Comets leave trails of dust along their paths. When Earth crosses one, we see shooting stars. Gold: the Perseids in August. Blue: the Leonids in November. Green: the Geminids in December, from the asteroid Phaethon. Pink: the Orionids and Eta Aquariids, from Halley’s Comet.',
  },
  {
    id: 'kuiper',
    name: 'Kuiper Belt',
    sub: 'Icy leftovers beyond Neptune',
    au: 62,
    pitch: 0.6,
    note: 'A wide ring of icy bodies beyond Neptune, 30 to 50 times as far from the Sun as Earth. Pluto lives here, with perhaps 100,000 others wider than 100 km.',
  },
  {
    id: 'bubble',
    name: 'The Sun’s bubble',
    sub: 'The heliosphere, and the Voyagers outside it',
    au: 175,
    pitch: 0.25,
    note: 'The solar wind blows a bubble around all the planets and shields us from much of the radiation between the stars. Only Voyager 1 and 2 have crossed its edge, in 2012 and 2018. Its true shape is still debated: a comet, a ball or a croissant.',
  },
  {
    id: 'oort',
    name: 'Oort Cloud',
    sub: 'The far edge of the Sun’s kingdom',
    au: 700,
    pitch: 0.3,
    note: 'A huge shell of icy bodies, perhaps a trillion, reaching maybe a third of the way to the nearest star. Nobody has ever seen it. We know of it because long comets fall in from every side. It is drawn far closer than it is: Voyager 1 would need about 300 years to reach it.',
  },
];
/** Worlds with a magnetic field worth drawing: tilt of the magnet in degrees, colour, and what to say. */
export const SHIELDS: Record<string, { tilt: number; c: string; note: string; name?: string }> = {
  earth: {
    tilt: 11,
    c: '#6fb8ff',
    note: 'Molten iron deep inside makes this magnet. It turns the solar wind aside, and guides some of it to the poles, where it lights the auroras. On the night side the field is drawn out into a tail longer than the way to the Moon.',
  },
  jupiter: {
    tilt: 10,
    c: '#c08bff',
    note: 'The strongest magnetic field of any planet. If we could see it, it would look larger than the full Moon in our sky. Its trapped radiation would kill an unprotected person near Io within hours.',
  },
  saturn: {
    tilt: 0,
    c: '#ffd58a',
    note: 'Saturn’s magnet is lined up almost perfectly with its spin. By the usual theory such a field should fade away, so this is still a puzzle.',
  },
  uranus: {
    tilt: 59,
    c: '#8fe8e0',
    note: 'The magnet of Uranus is tilted by 59 degrees and is not even at its centre. It tumbles like a badly thrown ball.',
  },
  neptune: {
    tilt: 47,
    c: '#7f9dff',
    note: 'Neptune’s magnet is tilted by 47 degrees. Its field may come from a salty, moving layer half-way down, not from the core.',
  },
  mercury: {
    tilt: 0,
    c: '#d8c8b8',
    note: 'A weak field, about one hundredth of Earth’s. The solar wind often reaches the ground.',
  },
  ganymede: {
    tilt: 4,
    c: '#9fd0ff',
    note: 'The only moon known to make its own magnetic field. It sits like a small bubble inside the huge field of Jupiter.',
  },
};
const PLACE =
  'vec3 place(vec3 a){ float d=max(length(a),1e-5); return a*(mix(38.*pow(d,.6),100.*d,uReal)/d); }';
const rnd = (() => {
    let s = 7;
    return () => (s = (s * 48271) % 2147483647) / 2147483647;
  })(),
  bell = () => (rnd() + rnd() + rnd()) / 1.5 - 1;

export class Structures {
  readonly group = new THREE.Group();
  on: string | null = null;
  shield: string | null = null;
  private sets = new Map<string, { g: THREE.Group; k: number; mats: THREE.ShaderMaterial[] }>();
  private real = { value: 0 };
  private time = { value: 0 };
  private px = { value: 1 };
  private jup = { value: 0 };
  private field!: { m: THREE.LineSegments; shell: THREE.Mesh; k: number; id: string };
  /** Where the camera should stand, in scene units. */
  static dist(s: Shape, real: number) {
    return THREE.MathUtils.lerp(38 * Math.pow(s.au, 0.6), 100 * s.au, real) * (s.id === 'oort' ? 1 : 2.5);
  }
  toggle(id: string | null) {
    this.on = this.on === id ? null : id;
    if (this.on && !this.sets.has(this.on)) this.build(this.on);
  }
  private mat(o: Partial<THREE.ShaderMaterialParameters>) {
    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      ...o,
      uniforms: {
        uReal: this.real,
        uT: this.time,
        uPx: this.px,
        uJ: this.jup,
        uK: { value: 0 },
        ...o.uniforms,
      },
    });
  }
  private points(
    n: number,
    f: (i: number) => [number, number, number, number, number, number, number],
    move = '',
  ) {
    const p = new Float32Array(n * 3),
      c = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const v = f(i);
      p.set(v.slice(0, 3), i * 3);
      c.set(v.slice(3), i * 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('c', new THREE.BufferAttribute(c, 4));
    const m = this.mat({
      vertexShader: `attribute vec4 c; uniform float uReal,uT,uPx,uK,uJ; varying vec3 vC; ${PLACE} void main(){ vec3 p=position; ${move} vec4 q=modelViewMatrix*vec4(place(p),1.); gl_Position=projectionMatrix*q; float s=c.a*mix(1.,2.6,uReal)*900./-q.z; gl_PointSize=clamp(s,1.2,7.)*uPx; vC=c.rgb*clamp(s/1.2,.15,1.)*uK; }`,
      fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vC*exp(-r*r*3.),1.); }`,
    });
    const o = new THREE.Points(g, m);
    o.frustumCulled = false;
    return { o, m };
  }
  /** A flat ring between two distances, with soft edges. */
  private ring(a: number, b: number, col: string, edge: string) {
    const g = new THREE.RingGeometry(0.0001, 1, 160, 1);
    const m = this.mat({
      uniforms: {
        uA: { value: new THREE.Vector2(a, b) },
        uC: { value: new THREE.Color(col) },
        uE: { value: new THREE.Color(edge) },
      },
      vertexShader: `uniform float uReal; varying vec2 vP; uniform vec2 uA; void main(){ float R=mix(38.*pow(uA.y,.6),100.*uA.y,uReal)*1.06; vP=position.xy*R; gl_Position=projectionMatrix*modelViewMatrix*vec4(vP.x,0.,vP.y,1.); }`,
      fragmentShader: `uniform vec2 uA; uniform vec3 uC,uE; uniform float uK,uReal,uT; varying vec2 vP; float R(float a){ return mix(38.*pow(a,.6),100.*a,uReal); } void main(){ float r=length(vP), a=R(uA.x), b=R(uA.y), w=(b-a); float in1=smoothstep(a,a+w*.12,r)*(1.-smoothstep(b-w*.12,b,r)); float e=exp(-pow((r-a)/(.010*b),2.))+exp(-pow((r-b)/(.010*b),2.)); float sw=.75+.25*sin(atan(vP.y,vP.x)*3.-uT*.5); gl_FragColor=vec4((uC*in1*.13*sw+uE*e*.55)*uK,1.); }`,
    });
    const o = new THREE.Mesh(g, m);
    o.frustumCulled = false;
    return { o, m };
  }
  private build(id: string) {
    const g = new THREE.Group(),
      mats: THREE.ShaderMaterial[] = [],
      add = (x: { o: THREE.Object3D; m: THREE.ShaderMaterial }) => {
        g.add(x.o);
        mats.push(x.m);
      };
    const C = new THREE.Color();
    if (id === 'zone') {
      add(this.ring(0.95, 1.67, '#36c46a', '#7af0a2'));
      add(this.ring(2.68, 2.72, '#6fb8ff', '#8fccff'));
    }
    if (id === 'trojans')
      add(
        this.points(
          5200,
          (i) => {
            const lead = i % 5 < 3 ? 1 : -1,
              a = lead * (Math.PI / 3 + bell() * 0.42 + Math.abs(bell()) * 0.12),
              r = 5.2 + bell() * (0.42 - 0.2 * Math.abs(bell()));
            return [
              r * Math.cos(a),
              bell() * 0.75,
              r * Math.sin(a),
              lead > 0 ? 1 : 0.55,
              0.72,
              lead > 0 ? 0.42 : 1,
              0.45 + rnd() ** 4 * 1.2,
            ];
          },
          'float J=uJ; p.xz=mat2(cos(J),-sin(J),sin(J),cos(J))*vec2(p.x,-p.z);',
        ),
      );
    if (id === 'streams') {
      const v = new THREE.Vector3();
      for (const [a, e, i, node, peri, col] of [
        [26.09, 0.9632, 113.45, 139.38, 152.98, '#ffc45e'],
        [10.34, 0.9055, 162.49, 235.27, 172.5, '#6fb0ff'],
        [1.271, 0.8898, 22.26, 265.2, 322.2, '#7af09a'],
        [17.83, 0.967, 162.26, 58.42, 111.33, '#ff86b0'],
      ] as const) {
        C.set(col);
        const A = [C.r, C.g, C.b] as const;
        add(
          this.points(3400, () => {
            let M = (rnd() * 2 - 1) * Math.PI;
            if (rnd() < 0.72) M *= rnd() ** 2.4;
            fromElements(a, e, i, peri, node, M, v);
            const s = 0.012 + v.length() * 0.012;
            return [v.x + bell() * s, v.y + bell() * s, v.z + bell() * s, ...A, 0.32 + rnd() ** 5 * 1.1];
          }),
        );
      }
    }
    if (id === 'kuiper')
      add(
        this.points(9000, (i) => {
          const wild = i % 4 === 0,
            r = wild ? 36 + rnd() ** 2 * 40 : 39.2 + rnd() * 8.4,
            a = rnd() * 6.283,
            h = bell() * (wild ? 0.42 : 0.07);
          return [r * Math.cos(a), r * h, r * Math.sin(a), 0.5, 0.68, 0.95, 0.5 + rnd() ** 6 * 2.6];
        }),
      );
    if (id === 'bubble') {
      const geo = new THREE.SphereGeometry(1, 96, 64);
      for (const [au, c, k] of [
        [90, '#ffb066', 0.5],
        [121, '#6fa8ff', 1],
      ] as const) {
        const m = this.mat({
          uniforms: { uAu: { value: au }, uC: { value: new THREE.Color(c) }, uQ: { value: k } },
          vertexShader: `uniform float uReal,uAu,uT; varying vec3 vN,vV,vP; ${PLACE} void main(){ vec3 n=normalize(position); float back=max(-n.x,0.); vec3 a=n*uAu*(1.+back*back*.75); vP=a/uAu; vec3 p=place(a); vN=normalize(normalMatrix*n); vec4 q=modelViewMatrix*vec4(p,1.); vV=normalize(q.xyz); gl_Position=projectionMatrix*q; }`,
          fragmentShader: `uniform vec3 uC; uniform float uK,uQ,uT; varying vec3 vN,vV,vP; void main(){ float f=1.-abs(dot(normalize(vN),vV)); float w=.6+.4*sin(vP.y*9.+vP.x*14.+uT*.7+2.*sin(vP.z*7.-uT*.4)); gl_FragColor=vec4(uC*(pow(f,3.2)*.75+pow(f,1.4)*.05*w)*uK*uQ,1.); }`,
        });
        const o = new THREE.Mesh(geo, m);
        o.frustumCulled = false;
        add({ o, m });
      }
      add(
        this.points(
          3000,
          () => {
            const y = bell() * 190,
              z = bell() * 190,
              x = 330 * rnd() - 130;
            return [x, y, z, 0.55, 0.68, 1, 0.8];
          },
          'float X=mod(p.x+130.-uT*22.,330.)-130.; p.x=-X; float d=length(p), push=smoothstep(170.,105.,d); p.yz*=1.+push*(130./max(length(p.yz),20.)-.0)*step(length(p.yz),130.)*.9;',
        ),
      );
    }
    if (id === 'oort')
      add(
        this.points(24000, (i) => {
          const inner = i % 4 === 0,
            z = 2 * rnd() - 1,
            a = rnd() * 6.283,
            q = Math.sqrt(1 - z * z),
            r = inner ? 330 + rnd() * 260 : 560 + rnd() ** 0.7 * 560;
          return [
            r * q * Math.cos(a),
            r * z * (inner ? 0.35 : 1),
            r * q * Math.sin(a),
            0.62,
            0.76,
            1,
            3.4 + rnd() ** 6 * 9,
          ];
        }),
      );
    this.sets.set(id, { g, k: 0, mats });
    this.group.add(g);
  }
  private makeField() {
    const P: number[] = [],
      U: number[] = [];
    for (const L of [1.7, 2.4, 3.3, 4.5, 6, 8, 10.5])
      for (let j = 0; j < 14; j++) {
        const ph = (j / 14) * 6.2832 + L,
          m = Math.acos(Math.sqrt(1 / L));
        let was: number[] | null = null;
        for (let i = 0; i <= 56; i++) {
          const la = -m + (2 * m * i) / 56,
            r = L * Math.cos(la) ** 2,
            p = [r * Math.cos(la) * Math.cos(ph), r * Math.sin(la), r * Math.cos(la) * Math.sin(ph)];
          if (was) {
            P.push(...was, ...p);
            U.push((i - 1) / 56, L, i / 56, L);
          }
          was = p;
        }
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('u', new THREE.Float32BufferAttribute(U, 2));
    const uni = { uS: { value: new THREE.Vector3(1, 0, 0) }, uC: { value: new THREE.Color() } },
      bend =
        'vec3 bend(vec3 p){ float d=dot(p,uS), l=length(p); vec3 q=p-uS*d; float k=l/10.; return d>0.?p-uS*d*min(.42*k,.5):p+uS*d*(1.5*k*k+.25*k)-q*.22*k*smoothstep(0.,8.,-d); }';
    const m = new THREE.LineSegments(
      g,
      this.mat({
        uniforms: uni,
        vertexShader: `attribute vec2 u; uniform vec3 uS; varying vec2 vU; ${bend} void main(){ vU=u; gl_Position=projectionMatrix*modelViewMatrix*vec4(bend(position),1.); }`,
        fragmentShader: `uniform vec3 uC; uniform float uK,uT; varying vec2 vU; void main(){ float f=fract(vU.x*1.-uT*.13+vU.y*.37), g=exp(-f*9.); gl_FragColor=vec4(uC*(.16+.9*g)*uK*(1.15-vU.y*.055),1.); }`,
      }),
    );
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(1, 64, 48),
      this.mat({
        uniforms: uni,
        vertexShader: `uniform vec3 uS; varying vec3 vN,vV; varying float vD; void main(){ vec3 n=normalize(position); float c=dot(n,uS); float r=10.4*pow(2./(1.+max(c,-.86)),.58); vec3 p=n*r; vD=c; vN=normalize(normalMatrix*normalize(n+uS*.35)); vec4 q=modelViewMatrix*vec4(p,1.); vV=normalize(q.xyz); gl_Position=projectionMatrix*q; }`,
        fragmentShader: `uniform vec3 uC; uniform float uK; varying vec3 vN,vV; varying float vD; void main(){ float f=1.-abs(dot(normalize(vN),vV)); gl_FragColor=vec4(mix(uC,vec3(1.,.75,.5),.35)*pow(f,2.6)*.34*uK*smoothstep(-.88,-.35,vD),1.); }`,
      }),
    );
    m.frustumCulled = shell.frustumCulled = false;
    this.field = { m, shell, k: 0, id: '' };
    this.group.add(m, shell);
  }
  /** `at` gives a world's place, size and turning; `jupiter` is the angle of Jupiter around the Sun. */
  update(
    dt: number,
    time: number,
    o: {
      real: number;
      px: number;
      jupiter: number;
      show: boolean;
      at: (id: string) => { pos: THREE.Vector3; r: number; q: THREE.Quaternion } | null;
    },
  ) {
    this.time.value = time;
    this.real.value = o.real;
    this.px.value = o.px;
    this.jup.value = o.jupiter;
    const e = 1 - Math.exp(-dt * 2.4);
    for (const [id, s] of this.sets) {
      s.k += ((o.show && this.on === id ? 1 : 0) - s.k) * e;
      s.g.visible = s.k > 0.004;
      for (const m of s.mats) m.uniforms.uK.value = s.k;
    }
    if (this.shield && !this.field) this.makeField();
    const f = this.field;
    if (!f) return;
    const w = this.shield ? o.at(this.shield) : null,
      want = w ? 1 : 0;
    if (this.shield && f.id !== this.shield && f.k < 0.05) f.id = this.shield;
    const live = f.id === this.shield && !!w;
    f.k += ((live ? want : 0) - f.k) * (live ? e : 1 - Math.exp(-dt * 6));
    const b = f.id ? o.at(f.id) : null;
    f.m.visible = f.shell.visible = f.k > 0.004 && !!b;
    if (!b || !f.m.visible) return;
    const s = SHIELDS[f.id],
      q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (s.tilt * Math.PI) / 180);
    for (const x of [f.m, f.shell]) {
      x.position.copy(b.pos);
      x.scale.setScalar(b.r);
    }
    f.m.quaternion.copy(b.q).multiply(q);
    f.shell.quaternion.identity();
    for (const x of [f.m, f.shell]) {
      const u = (x.material as THREE.ShaderMaterial).uniforms;
      u.uK.value = f.k;
      u.uC.value.set(s.c);
    }
    const sun = b.pos.clone().negate().normalize();
    (f.m.material as THREE.ShaderMaterial).uniforms.uS = {
      value: sun.clone().applyQuaternion(f.m.quaternion.clone().invert()),
    };
    (f.shell.material as THREE.ShaderMaterial).uniforms.uS = { value: sun };
  }
}
