import * as THREE from 'three';
import CAT from '../data/catalogue.json';
import { carry, drift, type Orbit } from './live';

const RAD = Math.PI / 180;
/** 0 Starlink, 1 navigation, 2 high ring, 3 other satellites, 4 rocket stages and wrecks, 5 broken pieces */
export type Lot = 0 | 1 | 2 | 3 | 4 | 5;
type Item = Pick<Orbit, 'ep' | 'i' | 'node' | 'e' | 'peri' | 'M' | 'n'> & { k: Lot };
export const lot = (o: Orbit): Lot => {
  const n = o.name;
  return n.startsWith('STARLINK')
    ? 0
    : /R\/B/.test(n)
      ? 4
      : / DEB/.test(n)
        ? 5
        : /^(GPS|NAVSTAR|GSAT0|BEIDOU|COSMOS 2[45]\d\d|IRNSS|NVS|QZS)/.test(n) && o.n < 3
          ? 1
          : o.n > 0.9 && o.n < 1.1
            ? 2
            : 3;
};
const known = (): Item[] => {
  const c = CAT as unknown as { ep: number; rows: number[][] };
  return c.rows.map((r) => ({
    k: r[0] as Lot,
    ep: c.ep,
    i: r[1],
    node: r[2],
    e: r[3],
    peri: r[4],
    M: r[5],
    n: r[6],
  }));
};
/** Stand-in debris: pieces placed at random, but at the heights and tilts where radar finds them. */
function model(count: number): Item[] {
  let s = 20261;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646,
    g = () => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2832 * r()),
    out: Item[] = [];
  const B: [number, number, number, number[]][] = [
    [0.2, 820, 60, [98.7, 98.9, 74, 86.4]],
    [0.17, 760, 90, [74, 86.4, 98.6]],
    [0.18, 860, 110, [98.8, 99.2, 71, 65]],
    [0.12, 970, 60, [83, 82.9, 99.6]],
    [0.13, 1450, 70, [82.6, 74, 101.5]],
    [0.08, 560, 70, [97.6, 53, 65]],
    [0.06, 1150, 180, [99, 65, 82.9]],
    [0.06, 0, 0, [28, 7, 63.4, 51.6]],
  ];
  while (out.length < count) {
    let u = r(),
      b = B[7];
    for (const q of B) {
      if ((u -= q[0]) < 0) {
        b = q;
        break;
      }
    }
    let a: number, e: number;
    if (b[1]) {
      a = 6371 + Math.max(330, b[1] + g() * b[2]);
      e = Math.min(0.06, Math.abs(g()) * 0.011);
    } else {
      const lo = 6371 + 250 + r() * 900,
        hi = 6371 + 2000 + r() * 34000;
      a = (lo + hi) / 2;
      e = (hi - lo) / (hi + lo);
    }
    if (a * (1 - e) < 6630) continue;
    const T = b[3];
    out.push({
      k: r() < 0.06 ? 4 : 5,
      ep: (CAT as unknown as { ep: number }).ep,
      i: T[(r() * T.length) | 0] + g() * 0.5,
      node: r() * 360,
      e,
      peri: r() * 360,
      M: r() * 360,
      n: (86400 / (2 * Math.PI)) * Math.sqrt(398600.44 / a ** 3),
    });
  }
  return out;
}
/** Thousands of real orbits at once. The graphics chip works out where each one is. */
export class Swarm {
  points: THREE.Points;
  mat: THREE.ShaderMaterial;
  private items: Item[] = [];
  private ref = NaN;
  private geo = new THREE.BufferGeometry();
  private pieces: Item[] = [];
  show = [1, 1, 1, 1, 1, 1];
  live = false;
  liveDebris = false;
  private k = 0;
  on = false;
  wrecks = false;
  private built = false;
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uD: { value: 0 },
        uPx: { value: 1 },
        uK: { value: 0 },
        uShow: { value: new Float32Array(6) },
        uNear: { value: 1 },
        uSun: { value: new THREE.Vector3(1, 0, 0) },
      },
      vertexShader: `attribute vec4 position1; attribute vec4 el; attribute float rate; uniform float uD,uPx,uK,uNear,uShow[6]; uniform vec3 uSun; varying vec4 vC;
        void main(){ float a=position1.x,e=position1.y,ci=cos(position1.z),si=sin(position1.z); int k=int(position1.w+.5); float M=el.z+rate*uD, E=M+e*sin(M); for(int i=0;i<4;i++) E-=(E-e*sin(E)-M)/(1.-e*cos(E)); vec2 q=a*vec2(cos(E)-e,sqrt(max(0.,1.-e*e))*sin(E)); float w=el.y,O=el.x; float cw=cos(w),sw=sin(w),cO=cos(O),sO=sin(O);
        vec3 p=vec3((cw*cO-sw*sO*ci)*q.x+(-sw*cO-cw*sO*ci)*q.y, sw*si*q.x+cw*si*q.y, -((cw*sO+sw*cO*ci)*q.x+(-sw*sO+cw*cO*ci)*q.y));
        vec3 c=k==0?vec3(.55,.80,1.):k==1?vec3(.45,1.,.62):k==2?vec3(1.,.72,.40):k==3?vec3(1.,.96,.88):k==4?vec3(1.,.42,.36):vec3(1.,.30,.22);
        float along=dot(p,uSun), off=length(p-uSun*along), lit=along<0.&&off<1.?.5:1.; vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float s=k>=4?(k==4?3.4:2.7):k==0?2.3:3.; gl_PointSize=max(1.,s*uPx*clamp(uNear/ -v.z,.75,2.4)); vC=vec4(c*lit,uShow[k]*uK*(k>=4?1.25:1.)); if(uShow[k]<.01) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `varying vec4 vC; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(vC.rgb*vC.a*(exp(-r*r*3.)*1.15),1.); }`,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
  get size() {
    return this.items.length;
  }
  count(k: Lot) {
    return this.items.reduce((n, o) => n + (o.k === k ? 1 : 0), 0);
  }
  /** Shows or hides the lots: working satellites, and what is left of old ones. */
  set(on: boolean, wrecks = this.wrecks) {
    this.on = on;
    this.wrecks = wrecks;
    if (on && !this.built) {
      this.built = true;
      this.items = known();
      if (!this.pieces.length) this.pieces = model(9000);
      this.items.push(...this.pieces);
      this.fill();
    }
    const u = this.mat.uniforms.uShow.value as Float32Array;
    for (let i = 0; i < 6; i++) u[i] = wrecks ? (i >= 4 ? 1 : 0.0) : i >= 4 ? 0 : this.show[i];
  }
  use(sats: Orbit[] | null, wrecks: Orbit[] | null) {
    this.set(this.on, this.wrecks);
    if (!this.built) {
      this.built = true;
      this.items = known();
      this.pieces = model(9000);
      this.items.push(...this.pieces);
    }
    if (sats) {
      this.items = [...sats.map((o) => ({ ...o, k: lot(o) })), ...this.items.filter((o) => o.k >= 4)];
      this.live = true;
    }
    if (wrecks) {
      this.items = [
        ...this.items.filter((o) => o.k < 4),
        ...known().filter((o) => o.k === 4),
        ...wrecks.map((o) => ({ ...o, k: 5 as Lot })),
        ...this.pieces.filter((_, i) => i % 9 >= 4),
      ];
      this.liveDebris = true;
    }
    this.fill();
  }
  private fill() {
    const n = this.items.length;
    this.geo.dispose();
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('position1', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    this.geo.setAttribute('el', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    this.geo.setAttribute('rate', new THREE.BufferAttribute(new Float32Array(n), 1));
    this.points.geometry = this.geo;
    this.ref = NaN;
  }
  /** Small numbers stay exact on the graphics chip, so every orbit is moved up to today now and then. */
  private rebase(day: number) {
    this.ref = day;
    const A = this.geo.getAttribute('position1') as THREE.BufferAttribute,
      B = this.geo.getAttribute('el') as THREE.BufferAttribute,
      R = this.geo.getAttribute('rate') as THREE.BufferAttribute;
    this.items.forEach((o, i) => {
      const q = carry(o, day),
        d = drift(o);
      A.setXYZW(i, d.a / 6371, o.e, o.i * RAD, o.k);
      B.setXYZW(i, q.node * RAD, q.peri * RAD, q.M * RAD, 0);
      R.setX(i, (o.n * 360 + d.M) * RAD);
    });
    A.needsUpdate = B.needsUpdate = R.needsUpdate = true;
  }
  update(dt: number, day: number, near: number, sun: THREE.Vector3) {
    this.k += ((this.on ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 3));
    this.points.visible = this.k > 0.01;
    if (!this.points.visible) return;
    if (!(Math.abs(day - this.ref) < 0.4)) this.rebase(day);
    this.mat.uniforms.uD.value = day - this.ref;
    this.mat.uniforms.uK.value = this.k;
    this.mat.uniforms.uNear.value = near;
    (this.mat.uniforms.uSun.value as THREE.Vector3).copy(sun);
  }
}
