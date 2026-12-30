import * as THREE from 'three';
import { NOISE } from '../lib/glsl';
import type { Body } from './solar';

/** Pull at the surface, in metres per second squared. */
export const PULL: Record<string, number> = {
  sun: 274,
  mercury: 3.7,
  venus: 8.87,
  earth: 9.81,
  moon: 1.62,
  mars: 3.72,
  jupiter: 24.8,
  saturn: 10.4,
  uranus: 8.87,
  neptune: 11.15,
  pluto: 0.62,
  ceres: 0.28,
  io: 1.8,
  europa: 1.31,
  ganymede: 1.43,
  callisto: 1.24,
  titan: 1.35,
  triton: 0.78,
  charon: 0.29,
  enceladus: 0.113,
  vesta: 0.25,
  rhea: 0.26,
  iapetus: 0.22,
  dione: 0.23,
  tethys: 0.15,
  titania: 0.37,
  oberon: 0.35,
  eris: 0.82,
  haumea: 0.4,
  makemake: 0.5,
};
const GAS = new Set(['jupiter', 'saturn', 'uranus', 'neptune']);
export const ROCKS: [string, number][] = [
  ['100 m', 100],
  ['1 km', 1000],
  ['10 km', 1e4],
  ['100 km', 1e5],
];
/** Width of the crater in km, from the usual scaling law, for rock on rock at 20 km/s. */
export function craterKm(L: number, g: number) {
  const t = 1.161 * L ** 0.78 * 20000 ** 0.44 * g ** -0.22 * 0.9,
    dc = 3200 * (9.81 / g);
  return (t * 1.25 < dc ? t * 1.25 : (1.17 * t ** 1.13) / dc ** 0.13) / 1000;
}

interface Shot {
  b: Body;
  n: THREE.Vector3;
  from: THREE.Vector3;
  t: number;
  hit: boolean;
  rock: THREE.Mesh;
  tail: THREE.Mesh;
  mark: THREE.Mesh;
  ring: THREE.Mesh;
  size: number;
  w: number;
}
const SPOT = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

/** Things to play with around a world: thrown rocks, a second world beside it, borrowed rings. */
export class Toys {
  group = new THREE.Group();
  armed = false;
  size = 1e4;
  onHit: (b: Body, size: number, km: number) => void = () => {};
  private shots: Shot[] = [];
  private disc = new THREE.CircleGeometry(1, 48);
  private stone = new THREE.IcosahedronGeometry(1, 3);
  private tail = new THREE.ConeGeometry(1, 1, 24, 1, true);
  twin: THREE.Mesh | null = null;
  private twinOf: Body | null = null;
  twinR = 0;
  private rings: THREE.Mesh | null = null;
  private ringOf: Body | null = null;
  private k = 0;
  private rk = 0;
  constructor() {
    const p = this.stone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        s = 1 + 0.18 * Math.sin(x * 3.1 + y * 5.2) + 0.12 * Math.sin(z * 7.3 - x * 4.1);
      p.setXYZ(i, x * s * 1.25, y * s, z * s * 0.9);
    }
    this.stone.computeVertexNormals();
    this.tail.translate(0, 0.5, 0);
  }
  /** Throws one rock along a line of sight; true when it is going to hit. */
  aim(b: Body, eye: THREE.Vector3, dir: THREE.Vector3) {
    const o = eye.clone().sub(b.pos),
      q = o.dot(dir),
      d = q * q - (o.lengthSq() - b.r * b.r);
    if (d < 0) return false;
    const at = o.clone().addScaledVector(dir, -q - Math.sqrt(d)),
      inv = b.mesh.quaternion.clone().invert(),
      n = at.clone().normalize(),
      side = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(),
      from = n
        .clone()
        .multiplyScalar(b.r * 2.6)
        .addScaledVector(side, -b.r * 1.7)
        .addScaledVector(new THREE.Vector3(0, 1, 0), b.r * 1.1);
    const km = b.id === 'sun' ? 0 : craterKm(this.size, PULL[b.id] ?? 0.3),
      gas = GAS.has(b.id),
      w = Math.min(
        0.5,
        Math.max(0.012, gas ? 0.09 * (this.size / 1e4) ** 0.35 : b.id === 'sun' ? 0.03 : km / 2 / b.km),
      );
    const rock = new THREE.Mesh(
      this.stone,
      new THREE.ShaderMaterial({
        uniforms: { uH: { value: 0 }, uL: { value: b.pos.clone().negate().normalize() } },
        vertexShader: `varying vec3 vN,vQ; void main(){ vN=normalize(mat3(modelMatrix)*normal); vQ=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vN,vQ; uniform vec3 uL; uniform float uH; ${NOISE} void main(){ float g=.6+.5*gnoise(vQ*4.)+.3*gnoise(vQ*11.); vec3 c=vec3(.36,.30,.26)*g*(max(dot(normalize(vN),uL),0.)*1.6+.05); gl_FragColor=vec4(c+vec3(2.6,.9,.25)*uH*(.6+.4*g),1.); }`,
      }),
    );
    rock.scale.setScalar(b.r * Math.max(0.011, Math.min(0.09, this.size / 1000 / b.km / 2)));
    const tail = new THREE.Mesh(
      this.tail,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uK: { value: 0 } },
        vertexShader: `varying float vY; void main(){ vY=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying float vY; uniform float uK; void main(){ float a=pow(vY,2.2); gl_FragColor=vec4(mix(vec3(1.,.35,.08),vec3(1.,.85,.6),a)*a*uK*1.6,1.); }`,
      }),
    );
    const mark = new THREE.Mesh(
      this.disc,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -8,
        uniforms: {
          uT: { value: 0 },
          uGas: { value: gas ? 1 : b.id === 'sun' ? 2 : 0 },
          uS: { value: Math.random() * 40 },
          uLit: { value: 1 },
        },
        vertexShader: SPOT,
        fragmentShader: `varying vec2 vP; uniform float uT,uGas,uS,uLit; ${NOISE} void main(){ float r=length(vP); if(r>1.) discard; float a=atan(vP.y,vP.x), n=fbm(vec3(vP*3.5,uS),4), hot=exp(-uT*.16); vec3 c; float o;
      if(uGas>1.5){ float q=smoothstep(1.,.0,r)*exp(-uT*.9); gl_FragColor=vec4(vec3(3.,2.2,1.4),q); return; }
      if(uGas>.5){ float e=r+n*.32; o=smoothstep(.80,.25,e)*.93; float cr=smoothstep(.10,.0,abs(e-.72))*step(-.2,vP.y)*.45; c=vec3(.10,.06,.045)+vec3(3.2,1.1,.3)*exp(-uT*.8)*smoothstep(.6,.0,r); gl_FragColor=vec4(c*uLit+vec3(1.6,.5,.12)*exp(-uT*.9)*smoothstep(.7,.0,r),max(o,cr)*(1.-exp(-uT*2.))); return; }
      float e=r*2.+n*.10; float bowl=smoothstep(1.,.75,e), rim=smoothstep(.16,.0,abs(e-1.)), rays=smoothstep(.35,.9,gnoise(vec3(a*5.,uS,e*.4))*.5+.5)*smoothstep(2.,.95,e)*step(.95,e); float crack=pow(max(1.-abs(gnoise(vec3(vP*13.,uS))),0.),7.);
      c=mix(vec3(.42,.38,.34),vec3(.07,.055,.05),bowl)*uLit+rim*vec3(.30,.27,.24)*uLit; vec3 glow=vec3(3.4,.95,.18)*hot*(bowl*(.25+crack*1.7)+rim*.5+rays*.10*hot); o=max(max(bowl*.94,rim*.8),rays*.42)*smoothstep(0.,.5,uT); gl_FragColor=vec4(c+glow,clamp(o+hot*bowl,0.,1.)); }`,
      }),
    );
    const ring = new THREE.Mesh(
      this.disc,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 } },
        vertexShader: SPOT,
        fragmentShader: `varying vec2 vP; uniform float uT; void main(){ float r=length(vP); if(r>1.) discard; float q=1.-exp(-uT*1.5); float w=exp(-pow((r-q*.9)*16.,2.))*exp(-uT*1.1); float f=exp(-r*r*30./(1.+uT*5.))*exp(-uT*3.2)*4.; float s=pow(max(1.-r,0.),2.)*exp(-uT*4.)*1.3; gl_FragColor=vec4(vec3(1.,.62,.32)*w*.9+vec3(1.,.88,.72)*f+vec3(1.,.5,.2)*s,1.); }`,
      }),
    );
    mark.visible = ring.visible = false;
    mark.renderOrder = 1;
    ring.renderOrder = 5;
    this.group.add(rock, tail, mark, ring);
    this.shots.push({
      b,
      n: n.applyQuaternion(inv),
      from: from.applyQuaternion(inv),
      t: 0,
      hit: false,
      rock,
      tail,
      mark,
      ring,
      size: this.size,
      w: w * 2,
    });
    if (this.shots.length > 24) this.drop(this.shots.shift()!);
    return true;
  }
  private drop(s: Shot) {
    for (const m of [s.rock, s.tail, s.mark, s.ring]) {
      this.group.remove(m);
      (m.material as THREE.Material).dispose();
    }
  }
  get scars() {
    return this.shots.length;
  }
  clear() {
    this.shots.forEach((s) => this.drop(s));
    this.shots = [];
  }
  setTwin(b: Body | null, other?: Body) {
    this.twinOf = b;
    if (this.twin) {
      this.group.remove(this.twin);
      (this.twin.material as THREE.Material).dispose();
      this.twin = null;
    }
    if (!b || !other) return;
    const map = other.mat.uniforms.tMap.value as THREE.Texture;
    this.twinR = other.km / b.km;
    this.twin = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 64),
      new THREE.ShaderMaterial({
        uniforms: { tM: { value: map }, uL: { value: new THREE.Vector3() } },
        vertexShader: `varying vec2 vU; varying vec3 vN; void main(){ vU=uv; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec2 vU; varying vec3 vN; uniform sampler2D tM; uniform vec3 uL; void main(){ float l=dot(normalize(vN),uL); gl_FragColor=vec4(texture2D(tM,vU).rgb*(smoothstep(-.05,.9,l)*2.3+.015),1.); }`,
      }),
    );
    this.k = 0;
    this.group.add(this.twin);
  }
  setRings(b: Body | null, tex?: THREE.Texture) {
    this.ringOf = b;
    this.rk = 0;
    if (this.rings) {
      this.group.remove(this.rings);
      (this.rings.material as THREE.Material).dispose();
      this.rings.geometry.dispose();
      this.rings = null;
    }
    if (!b || !tex) return;
    const g = new THREE.RingGeometry(1.24, 2.27, 256, 1);
    g.rotateX(-Math.PI / 2);
    this.rings = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        transparent: true,
        depthWrite: false,
        uniforms: { tR: { value: tex }, uL: { value: new THREE.Vector3() }, uK: { value: 0 } },
        vertexShader: `varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vL; uniform sampler2D tR; uniform vec3 uL; uniform float uK; void main(){ float r=length(vL.xz), u=(r-1.24)/1.03; vec4 t=texture2D(tR,vec2(u,.5)); float b=dot(vL,uL), d=length(vL-uL*b), sh=b<0.?smoothstep(.985,1.02,d):1.; float a=atan(vL.z,vL.x)/6.2832+.5; gl_FragColor=vec4(t.rgb*vec3(1.05,.98,.88)*(sh*1.4+.015),t.a*.95*smoothstep(0.,.08,uK*1.1-a)); }`,
      }),
    );
    this.rings.renderOrder = 2;
    this.group.add(this.rings);
  }
  get hasTwin() {
    return !!this.twin;
  }
  get hasRings() {
    return !!this.rings;
  }
  update(dt: number, focus: Body, right: THREE.Vector3, up: THREE.Vector3) {
    if (this.twinOf && this.twinOf !== focus) this.setTwin(null);
    if (this.ringOf && this.ringOf !== focus) this.setRings(null);
    if (this.shots.length && this.shots[0].b !== focus) this.clear();
    this.group.position.set(0, 0, 0);
    const sun = focus.pos.clone().negate();
    if (sun.lengthSq() < 1e-12) sun.set(0, 0, 0);
    else sun.normalize();
    if (this.twin) {
      this.k += (1 - this.k) * (1 - Math.exp(-dt * 2.6));
      const r = focus.r * this.twinR;
      this.twin.scale.setScalar(r * this.k);
      this.twin.position.copy(focus.pos).addScaledVector(right, (focus.r * 1.14 + r) * this.k);
      this.twin.rotation.y += dt * 0.12;
      (this.twin.material as THREE.ShaderMaterial).uniforms.uL.value.copy(
        focus.id === 'sun' ? right.clone().multiplyScalar(-0.5).addScaledVector(up, 0.3).normalize() : sun,
      );
    }
    if (this.rings) {
      this.rk = Math.min(1, this.rk + dt * 0.45);
      this.rings.position.copy(focus.pos);
      this.rings.scale.setScalar(focus.r);
      this.rings.quaternion.copy(focus.mesh.quaternion);
      const u = (this.rings.material as THREE.ShaderMaterial).uniforms;
      u.uK.value = this.rk;
      u.uL.value.copy(sun).applyQuaternion(focus.mesh.quaternion.clone().invert());
    }
    for (const s of this.shots) {
      s.t += dt;
      const b = s.b,
        q = b.mesh.quaternion,
        n = s.n.clone().applyQuaternion(q),
        at = n.clone().multiplyScalar(b.r).add(b.pos),
        from = s.from.clone().applyQuaternion(q).add(b.pos),
        k = Math.min(1, s.t / 1.15);
      if (!s.hit) {
        const e = k * k * (0.55 + 0.45 * k),
          p = from.clone().lerp(at, e);
        s.rock.position.copy(p);
        s.rock.rotation.set(s.t * 2.1, s.t * 1.3, 0);
        const h = THREE.MathUtils.smoothstep(e, 0.86, 1);
        (s.rock.material as THREE.ShaderMaterial).uniforms.uH.value = h;
        const back = from.clone().sub(at).normalize(),
          R = s.rock.scale.x;
        s.tail.position.copy(p);
        s.tail.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), back.clone().negate());
        s.tail.scale.set(R * 1.5, -R * (6 + 16 * h), R * 1.5);
        (s.tail.material as THREE.ShaderMaterial).uniforms.uK.value = 0.12 + h;
        s.tail.position.addScaledVector(back, R * (6 + 16 * h));
        if (k >= 1) {
          s.hit = true;
          s.t = 0;
          s.rock.visible = s.tail.visible = false;
          s.mark.visible = s.ring.visible = true;
          this.onHit(b, s.size, b.id === 'sun' ? 0 : craterKm(s.size, PULL[b.id] ?? 0.3));
        }
      } else {
        const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n),
          w = s.w * b.r;
        s.mark.position.copy(at).addScaledVector(n, b.r * Math.max(0.0015, s.w * s.w * 0.52));
        s.mark.quaternion.copy(face);
        s.mark.scale.setScalar(w);
        const u = (s.mark.material as THREE.ShaderMaterial).uniforms;
        u.uT.value = s.t;
        u.uLit.value = b.id === 'sun' ? 1 : Math.max(0, n.dot(sun)) * 1.5 + 0.02;
        const big = b.r * Math.min(0.75, 0.16 + s.w * 3.2);
        s.ring.position.copy(at).addScaledVector(n, b.r * 0.02);
        s.ring.quaternion.copy(face);
        s.ring.scale.setScalar(big);
        (s.ring.material as THREE.ShaderMaterial).uniforms.uT.value = s.t;
        s.ring.visible = s.t < 5;
      }
    }
  }
}
