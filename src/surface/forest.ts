import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FAST_NOISE as NOISE } from '../lib/glsl';

type Patch = (m: THREE.Material) => void;
type Height = (x: number, z: number) => number;
export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** How much of the forest is drawn: 1 is the full scene. */
export const lush = { k: 1 };

// --- leaves -----------------------------------------------------------------
const leafMaps = new Map<string, THREE.Texture>();
/** Paints a spray of leaves once; every tree then uses it many times. */
function leafMap(kind: 'broad' | 'fine' | 'needle' | 'blossom') {
  let t = leafMaps.get(kind);
  if (t) return t;
  const S = 512,
    c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!,
    r = rng(kind.length * 31),
    n = kind === 'broad' ? 190 : kind === 'fine' ? 210 : 420;
  g.fillStyle = 'rgba(38,58,20,0)';
  g.fillRect(0, 0, S, S);
  if (kind === 'needle') {
    for (let i = 0; i < 9; i++) {
      g.strokeStyle = '#3b3222';
      g.lineWidth = 2.2;
      g.beginPath();
      g.moveTo(S / 2, S / 2);
      const a = r() * 6.28,
        l = S * (0.2 + r() * 0.22);
      g.quadraticCurveTo(
        S / 2 + Math.cos(a + 0.4) * l * 0.5,
        S / 2 + Math.sin(a + 0.4) * l * 0.5,
        S / 2 + Math.cos(a) * l,
        S / 2 + Math.sin(a) * l,
      );
      g.stroke();
    }
    for (let i = 0; i < n; i++) {
      const a = r() * 6.28,
        d = Math.sqrt(r()) * S * 0.43,
        x = S / 2 + Math.cos(a) * d,
        y = S / 2 + Math.sin(a) * d,
        L = 26 + r() * 22,
        w = 1.7,
        lit = i / n;
      g.save();
      g.translate(x, y);
      g.rotate(a + (r() - 0.5) * 1.9);
      const h = 70 + r() * 34,
        s = 38 + r() * 24,
        v = 13 + lit * 15 + r() * 8;
      const q = g.createLinearGradient(-L / 2, -w, L / 2, w);
      q.addColorStop(0, `hsl(${h} ${s}% ${v * 0.75}%)`);
      q.addColorStop(1, `hsl(${h - 8} ${s}% ${v * 1.25}%)`);
      g.fillStyle = q;
      g.shadowColor = 'rgba(0,0,0,.55)';
      g.shadowBlur = 5;
      g.shadowOffsetY = 2;
      g.beginPath();
      g.moveTo(-L / 2, 0);
      g.quadraticCurveTo(-L * 0.12, -w * 1.25, L / 2, 0);
      g.quadraticCurveTo(-L * 0.12, w * 1.25, -L / 2, 0);
      g.fill();
      g.restore();
    }
  } else {
    // One twig, seen from above, that grows from the lower edge of the picture: thin side shoots, and leaves or flowers with air between them
    const shoots: [number, number, number, number][] = [[S / 2, S, -1.571, S * 0.9]];
    const many = kind === 'broad' ? 7 : kind === 'fine' ? 10 : 9;
    for (let i = 0; i < many; i++) {
      const f = 0.16 + 0.74 * (i / many),
        side = i % 2 ? 1 : -1;
      shoots.push([
        S / 2 + Math.sin(f * 5) * 9,
        S - S * 0.9 * f,
        -1.571 + side * (0.62 + r() * 0.42),
        S * (0.4 - 0.2 * f) * (0.8 + r() * 0.35),
      ]);
    }
    const at = (q: (typeof shoots)[0], f: number): [number, number, number] => {
      const b = q[2] + Math.sin(f * 3 + q[0]) * 0.12;
      return [q[0] + Math.cos(b) * q[3] * f, q[1] + Math.sin(b) * q[3] * f, b];
    };
    g.lineCap = 'round';
    shoots.forEach((q, k) => {
      for (let i = 0; i < 14; i++) {
        const [x, y] = at(q, i / 14),
          [u, v] = at(q, (i + 1) / 14);
        g.strokeStyle = kind === 'blossom' ? '#4a3430' : '#4d4a2a';
        g.lineWidth = (k ? 3.2 : 6) * (1 - i / 15) + 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(u, v);
        g.stroke();
      }
    });
    if (kind === 'blossom') {
      const flower = (x: number, y: number, L: number, v: number) => {
        g.save();
        g.translate(x, y);
        g.rotate(r() * 6.28);
        g.scale(1, 0.62 + r() * 0.38);
        g.shadowColor = 'rgba(110,40,70,.42)';
        g.shadowBlur = 5;
        g.shadowOffsetY = 2;
        for (let k = 0; k < 5; k++) {
          g.save();
          g.rotate((k / 5) * 6.283);
          const q = g.createRadialGradient(0, 0, 0, 0, 0, L);
          q.addColorStop(0, `hsl(340 58% ${v - 9}%)`);
          q.addColorStop(0.4, `hsl(344 52% ${Math.min(96, v + 3)}%)`);
          q.addColorStop(1, `hsl(346 55% ${Math.min(98, v + 7)}%)`);
          g.fillStyle = q;
          g.beginPath();
          g.moveTo(0, 0);
          g.bezierCurveTo(L * 0.3, -L * 0.52, L * 0.88, -L * 0.46, L * 0.97, -L * 0.1);
          g.lineTo(L * 0.86, 0);
          g.lineTo(L * 0.97, L * 0.1);
          g.bezierCurveTo(L * 0.88, L * 0.46, L * 0.3, L * 0.52, 0, 0);
          g.fill();
          g.restore();
        }
        g.shadowBlur = g.shadowOffsetY = 0;
        g.strokeStyle = 'rgba(190,70,110,.75)';
        g.lineWidth = 0.8;
        for (let k = 0; k < 9; k++) {
          const a = k * 0.7,
            d = L * (0.26 + r() * 0.16);
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          g.stroke();
          g.fillStyle = '#d9a13c';
          g.fillRect(Math.cos(a) * d - 1, Math.sin(a) * d - 1, 2, 2);
        }
        g.restore();
      };
      for (const q of shoots) {
        const c = Math.round(q[3] / 34);
        for (let i = 1; i <= c; i++) {
          const [x, y] = at(q, i / c);
          for (let k = 0; k < 7; k++) {
            const a = r() * 6.28,
              d = 6 + r() * 25;
            flower(x + Math.cos(a) * d, y + Math.sin(a) * d, 13 + r() * 6, 84 + r() * 9);
          }
        }
      }
      for (let i = 0; i < 9; i++) {
        const q = shoots[1 + Math.floor(r() * (shoots.length - 1))],
          [x, y, b] = at(q, 0.9);
        g.save();
        g.translate(x, y);
        g.rotate(b + (r() - 0.5));
        g.fillStyle = `hsl(${20 + r() * 40} 42% ${32 + r() * 10}%)`;
        g.beginPath();
        g.ellipse(12, 0, 14, 4.5, 0, 0, 6.29);
        g.fill();
        g.restore();
      }
    } else {
      const big = kind === 'broad',
        leaf = (x: number, y: number, a: number, L: number, k: number) => {
          const w = L * (big ? 0.21 : 0.23) * (0.9 + r() * 0.25),
            h = 74 + r() * 26,
            sa = 36 + r() * 20,
            v = 15 + k * 9 + r() * 8;
          g.save();
          g.translate(x, y);
          g.rotate(a);
          g.scale(1, 0.72 + r() * 0.28);
          g.shadowColor = 'rgba(8,14,2,.50)';
          g.shadowBlur = 6;
          g.shadowOffsetY = 3;
          for (const e of [-1, 1]) {
            const q = g.createLinearGradient(0, 0, 0, e * w);
            q.addColorStop(0, `hsl(${h} ${sa}% ${v * (e < 0 ? 1.18 : 0.86)}%)`);
            q.addColorStop(1, `hsl(${h - 6} ${sa}% ${v * (e < 0 ? 1.45 : 1.05)}%)`);
            g.fillStyle = q;
            g.beginPath();
            g.moveTo(0, 0);
            g.bezierCurveTo(L * 0.22, e * w * 1.25, L * 0.66, e * w * 1.05, L, 0);
            g.lineTo(0, 0);
            g.fill();
            g.shadowBlur = g.shadowOffsetY = 0;
          }
          g.strokeStyle = `hsl(${h - 14} ${sa}% ${v * 1.9}%)`;
          g.lineWidth = big ? 1.7 : 1;
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(L * 0.95, 0);
          g.stroke();
          if (big) {
            g.globalAlpha = 0.45;
            g.lineWidth = 0.8;
            for (let i = 1; i < 7; i++)
              for (const e of [-1, 1]) {
                g.beginPath();
                g.moveTo(L * i * 0.13, 0);
                g.lineTo(L * (i * 0.13 + 0.12), e * w * 0.72);
                g.stroke();
              }
            g.globalAlpha = 1;
          }
          g.restore();
        };
      for (let pass = 0; pass < 2; pass++)
        shoots.forEach((q, si) => {
          const step = big ? 34 : 19,
            c = Math.max(2, Math.round(q[3] / step));
          for (let i = pass; i <= c; i += 2) {
            const f = 0.12 + 0.88 * (i / c);
            if (!si && f < 0.2) continue;
            const [x, y, b] = at(q, f),
              L = (big ? 66 + r() * 34 : 33 + r() * 17) * (1 - 0.2 * f);
            for (const e of [-1, 1]) if (r() < 0.93) leaf(x, y, b + e * (0.55 + r() * 0.5), L, pass);
            if (i >= c - 1) leaf(x, y, b, L, pass);
          }
        });
    }
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  leafMaps.set(kind, t);
  return t;
}
/** Leaves let some light through, and move in the wind. */
export function leafMaterial(
  patch: Patch,
  kind: 'broad' | 'fine' | 'needle' | 'blade' | 'blossom',
  tint = 0xffffff,
) {
  const m = new THREE.MeshStandardMaterial({
    map: kind === 'blade' ? null : leafMap(kind),
    color: tint,
    alphaTest: kind === 'blade' ? 0 : 0.42,
    side: THREE.DoubleSide,
    roughness: 0.62,
    envMapIntensity: 0.35,
  });
  patch(m);
  const first = m.onBeforeCompile.bind(m);
  m.customProgramCacheKey = () => `leaf-${kind}`;
  m.onBeforeCompile = (s, r) => {
    first(s, r);
    s.vertexShader = s.vertexShader
      .replace(
        'void main() {',
        `attribute vec2 sway; attribute float dk; varying float vHue,vDk; ${s.vertexShader.includes('uniform float uTime') ? '' : 'uniform float uTime;'} uniform float uStorm;\nvoid main() {`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>\n#ifdef USE_INSTANCING\n vec3 ip=instanceMatrix[3].xyz; float sc=length(instanceMatrix[0].xyz);\n#else\n vec3 ip=modelMatrix[3].xyz; float sc=1.;\n#endif\n vHue=fract(sin(dot(ip.xz,vec2(12.98,78.23)))*4375.5); vDk=dk; { float w=sway.x*(1.+uStorm*2.5); float q=uTime*1.1+ip.x*.23+ip.z*.17; transformed.xz+=w*vec2(sin(q)+.4*sin(q*2.7+position.y),cos(q*.83)+.4*sin(q*2.1+position.x))*.10/max(sc,.3); transformed.y+=sway.y*sin(uTime*2.6+position.x*2.+position.z*1.7)*.045*(1.+uStorm); }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `varying float vHue,vDk; ${s.fragmentShader.includes('uniform float uWet') ? '' : 'uniform float uWet;'} ${kind === 'blade' ? 'varying vec2 vBl;' : ''}\nvoid main() {`,
      )
      .replace(
        '#include <map_fragment>',
        kind === 'blade'
          ? `{ float rib=1.-smoothstep(.0,.10,abs(vBl.x-.5)), v=.5+.5*sin(vBl.y*70.+abs(vBl.x-.5)*38.); diffuseColor.rgb=diffuse*mix(vec3(.85,.86,.5),vec3(1.45,1.16,.55),vHue)*(.74+.26*v)*(1.+rib*.55)*(.55+.6*vBl.y); }`
          : `vec4 lf=texture2D(map,vMapUv); lf.rgb/=max(lf.a,.12); { vec2 du=dFdx(vMapUv)*512., dv=dFdy(vMapUv)*512.; float lod=max(0.,.5*log2(max(dot(du,du),dot(dv,dv)))); lf.a*=1.+lod*.34; } lf.rgb=min(lf.rgb,vec3(1.)); diffuseColor*=lf;\ndiffuseColor.rgb*=${kind === 'blossom' ? 'mix(vec3(.96,.92,.95),vec3(1.05,1.02,1.03),vHue)' : 'mix(vec3(.80,.88,.55),vec3(1.38,1.16,.62),vHue)'}*(1.-uWet*.12)*(1.-vDk);`,
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        THREE.ShaderChunk.lights_physical_pars_fragment
          .replace(
            'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
            'float rawNL=dot( geometryNormal, directLight.direction ); float back=saturate(-rawNL)*.55+pow(saturate(dot(-geometryViewDir,directLight.direction)),4.)*.5; float dotNL = saturate(rawNL*.8+.2)+back;',
          )
          .replace(
            'vec3 irradiance = dotNL * directLight.color;',
            `vec3 irradiance = dotNL * directLight.color * mix(vec3(1.),${kind === 'blossom' ? 'vec3(1.12,.94,1.)' : 'vec3(1.15,1.25,.45)'},saturate(back*1.4));`,
          ),
      )
      .replace(
        '#include <aomap_fragment>',
        '#include <aomap_fragment>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(.10+uWet*.35)); reflectedLight.indirectSpecular*=.16+uWet*.12;',
      )
      .replace('roughnessFactor = roughness;', 'roughnessFactor = roughness*(1.-uWet*.45);');
    if (kind === 'blade')
      s.vertexShader = s.vertexShader
        .replace('attribute vec2 sway;', 'attribute vec2 sway; varying vec2 vBl;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBl=uv;');
  };
  return m;
}
export function barkMaterial(patch: Patch, color: number, moss = 0.5) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0.15 });
  patch(m);
  const first = m.onBeforeCompile.bind(m);
  m.customProgramCacheKey = () => `bark${moss}`;
  m.onBeforeCompile = (s, r) => {
    first(s, r);
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${s.fragmentShader.includes('float gnoise') ? '' : NOISE}\nvoid main() {`)
      .replace(
        '#include <map_fragment>',
        `{ vec3 q=vWorld*vec3(5.,1.1,5.); float d=distance(vWorld,cameraPosition), n1=1.-smoothstep(12.,60.,d); float a=fbm(q,4), b=fbm(vWorld*.9,3), c=fbm(vWorld*3.1+7.,3); diffuseColor.rgb*=(.78+a*.9*n1+b*.3); float up=smoothstep(.0,.5,b+c*.5*n1+.12)*${moss.toFixed(2)}*smoothstep(26.,2.,vWorld.y-cameraPosition.y+8.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.085,.018)*(1.+c),up); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.32,.34,.28),smoothstep(.28,.42,fbm(vWorld*1.7+3.,3))*.35*n1); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float d=distance(vWorld,cameraPosition), k=1.-smoothstep(8.,34.,d); if(k>0.){ vec3 q=vWorld*vec3(9.,1.8,9.); float e=.08, a=fbm(q,4); vec3 g=vec3(fbm(q+vec3(e,0.,0.),4)-a,fbm(q+vec3(0.,e,0.),4)-a,fbm(q+vec3(0.,0.,e),4)-a)/e; normal=normalize(normal-(viewMatrix*vec4(g,0.)).xyz*.38*k); } }`,
      );
  };
  return m;
}

// --- shapes -----------------------------------------------------------------
class Mesher {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  s: number[] = [];
  i: number[] = [];
  k: number[] = [];
  /** A twig that grows out from a point, bent a little, and lit as part of the whole crown. */
  twig(
    o: THREE.Vector3,
    dir: THREE.Vector3,
    len: number,
    roll: number,
    droop: number,
    mid: THREE.Vector3,
    dark: number,
    sway: number,
  ) {
    const s = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0));
    if (s.lengthSq() < 0.01) s.set(1, 0, 0);
    s.normalize().applyAxisAngle(dir, roll);
    const b = this.p.length / 3,
      v = new THREE.Vector3(),
      m = new THREE.Vector3(),
      up = new THREE.Vector3().crossVectors(s, dir);
    if (up.y < 0) up.negate();
    for (let j = 0; j < 3; j++) {
      const t = j / 2;
      for (const e of [-1, 1]) {
        v.copy(o)
          .addScaledVector(dir, len * t)
          .addScaledVector(s, e * len * 0.5);
        v.y -= droop * len * t * t + 0.06 * len;
        m.copy(v)
          .sub(mid)
          .normalize()
          .multiplyScalar(1.1)
          .addScaledVector(up, 0.55)
          .addScaledVector(s, e * 0.25);
        m.y += 0.3;
        m.normalize();
        this.p.push(v.x, v.y, v.z);
        this.n.push(m.x, m.y, m.z);
        this.u.push(e * 0.5 + 0.5, t);
        this.s.push(sway * (0.7 + t * 0.6), 0.4 + t * 0.6);
        this.k.push(dark * (1 - 0.25 * t));
      }
    }
    this.i.push(b, b + 1, b + 3, b, b + 3, b + 2, b + 2, b + 3, b + 5, b + 2, b + 5, b + 4);
  }
  /** A square of leaves at a point, lit as part of a round crown. */
  card(at: THREE.Vector3, size: number, mid: THREE.Vector3, r: () => number, sway = 1) {
    const q = new THREE.Quaternion().setFromEuler(
        new THREE.Euler((r() - 0.5) * 2.4 - 0.9, r() * 6.28, (r() - 0.5) * 1.6),
      ),
      x = new THREE.Vector3(1, 0, 0).applyQuaternion(q),
      y = new THREE.Vector3(0, 1, 0).applyQuaternion(q),
      o = this.p.length / 3,
      nn = at
        .clone()
        .sub(mid)
        .normalize()
        .add(new THREE.Vector3(0, 0.35, 0));
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      const v = at
          .clone()
          .addScaledVector(x, a * size * 0.5)
          .addScaledVector(y, b * size * 0.5),
        m = nn
          .clone()
          .addScaledVector(x, a * 0.35)
          .addScaledVector(y, b * 0.35)
          .normalize();
      this.p.push(v.x, v.y, v.z);
      this.n.push(m.x, m.y, m.z);
      this.u.push(a * 0.5 + 0.5, b * 0.5 + 0.5);
      this.s.push(sway * (1 + at.y * 0.03), 0.6);
    }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** A bending blade, for fronds and large leaves. */
  blade(
    from: THREE.Vector3,
    yaw: number,
    len: number,
    wide: number,
    up: number,
    droop: number,
    seg = 7,
    fold = 0.35,
  ) {
    const o = this.p.length / 3,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    for (let k = 0; k <= seg; k++) {
      const f = k / seg,
        d = len * f,
        w = wide * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.94 + 0.05)), 0.75) + 0.004,
        x = d * Math.cos(up * (1 - f * 0.4)),
        y = d * Math.sin(up) - droop * d * d;
      for (const [e, t] of [
        [-1, 0],
        [0, 0.5],
        [1, 1],
      ]) {
        this.p.push(
          from.x + c * x - s * e * w,
          from.y + y + Math.abs(e) * w * fold * -1,
          from.z + s * x + c * e * w,
        );
        this.n.push(-c * 0.25 - s * e * 0.4, 0.9, -s * 0.25 + c * e * 0.4);
        this.u.push(t, f);
        this.s.push(f * f * 0.9, f);
      }
      if (k) {
        const a = o + (k - 1) * 3;
        this.i.push(a, a + 3, a + 1, a + 1, a + 3, a + 4, a + 1, a + 4, a + 2, a + 2, a + 4, a + 5);
      }
    }
  }
  get done() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.s, 2));
    g.setAttribute(
      'dk',
      new THREE.Float32BufferAttribute(
        this.k.length === this.p.length / 3 ? this.k : new Float32Array(this.p.length / 3),
        1,
      ),
    );
    g.setIndex(this.i);
    return g;
  }
}
/** A tapering limb along a curve. */
function limb(pts: THREE.Vector3[], r0: number, r1: number, sides: number, seg: number, flare = 0) {
  const c = new THREE.CatmullRomCurve3(pts),
    g = new THREE.TubeGeometry(c, seg, 1, sides),
    p = g.getAttribute('position'),
    v = new THREE.Vector3(),
    a = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    c.getPointAt(i / seg, a);
    const f = i / seg,
      rr = r0 + (r1 - r0) * Math.pow(f, 0.8) + flare * Math.exp(-f * 26);
    for (let k = 0; k <= sides; k++) {
      const j = i * (sides + 1) + k;
      v.fromBufferAttribute(p, j).sub(a).multiplyScalar(rr).add(a);
      p.setXYZ(j, v.x, v.y, v.z);
    }
  }
  return g;
}
export interface TreeShape {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
  r: number;
}
/** Grows a tree. `far` makes a light version for the distance. */
export function tree(
  seed: number,
  o: {
    tall: number;
    crown: number;
    trunk: number;
    from: number;
    flat: number;
    cards: number;
    size: number;
    buttress?: number;
    stilts?: number;
    fine?: boolean;
    cone?: boolean;
    full?: boolean;
  },
  far = false,
): TreeShape {
  const r = rng(seed),
    wood: THREE.BufferGeometry[] = [],
    L = new Mesher(),
    V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z),
    top = o.tall,
    bend = o.trunk * 2.2 + o.tall * 0.045,
    sway = (f: number) => V(Math.sin(f * 3 + seed) * bend * f, top * f, Math.cos(f * 2.3 + seed) * bend * f);
  wood.push(
    limb(
      [0, 0.3, 0.6, 0.85, 1].map((f) => sway(f * 0.94).add(V(0, f ? 0 : -0.6, 0))),
      o.trunk,
      o.trunk * 0.32,
      far ? 5 : 11,
      far ? 5 : 16,
      o.buttress ? o.trunk * 0.5 : o.trunk * 0.3,
    ),
  );
  if (o.buttress && !far)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.28 + r() * 0.6,
        R = o.buttress * (0.7 + r() * 0.6),
        h = R * (1 + r() * 0.5),
        g = new THREE.BufferGeometry(),
        P: number[] = [],
        I: number[] = [],
        n = 7;
      for (let k = 0; k <= n; k++) {
        const f = k / n,
          d = o.trunk * 0.5 + R * f,
          y = h * Math.pow(1 - f, 2.1) * 1.5,
          w = o.trunk * 0.24 * (1 - f * 0.6),
          wig = Math.sin(f * 4 + i) * 0.18 * f * R * 0.4;
        for (const s of [-1, 1]) {
          P.push(
            Math.cos(a) * d - Math.sin(a) * (s * w + wig),
            -0.7,
            Math.sin(a) * d + Math.cos(a) * (s * w + wig),
            Math.cos(a) * d - Math.sin(a) * (s * w * 0.35 + wig),
            y,
            Math.sin(a) * d + Math.cos(a) * (s * w * 0.35 + wig),
          );
        }
        if (k) {
          const b = (k - 1) * 4;
          I.push(
            b,
            b + 4,
            b + 1,
            b + 1,
            b + 4,
            b + 5,
            b + 2,
            b + 3,
            b + 6,
            b + 3,
            b + 7,
            b + 6,
            b + 1,
            b + 5,
            b + 3,
            b + 3,
            b + 5,
            b + 7,
          );
        }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
      g.setIndex(I);
      g.computeVertexNormals();
      wood.push(g);
    }
  if (o.stilts && !far)
    for (let i = 0; i < 9; i++) {
      const a = i * 0.7 + r() * 0.5,
        R = o.stilts * (0.6 + r() * 0.7),
        y = 0.8 + r() * 1.7;
      wood.push(
        limb(
          [
            V(0, y, 0),
            V(Math.cos(a) * R * 0.45, y * 1.05, Math.sin(a) * R * 0.45),
            V(Math.cos(a) * R * 0.85, y * 0.4, Math.sin(a) * R * 0.85),
            V(Math.cos(a) * R, -0.7, Math.sin(a) * R),
          ],
          0.055,
          0.035,
          5,
          8,
        ),
      );
    }
  const mid = sway(o.from + (1 - o.from) * 0.42),
    nb = 0;
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < nb; i++) {
    const f = o.from + (0.93 - o.from) * (i / nb),
      a = i * 2.4 + r(),
      s = sway(f),
      R = o.crown * (0.62 + r() * 0.35) * (1 - 0.35 * (i / nb)),
      e = V(s.x + Math.cos(a) * R, s.y + R * (0.32 + r() * 0.4) * (1 - o.flat * 0.6), s.z + Math.sin(a) * R);
    wood.push(
      limb(
        [
          s,
          s
            .clone()
            .lerp(e, 0.45)
            .add(V(0, -R * 0.05, 0)),
          e,
        ],
        o.trunk * 0.34,
        o.trunk * 0.08,
        6,
        7,
      ),
    );
    tips.push(e, s.clone().lerp(e, 0.62));
  }
  if (!o.cone) {
    // the crown is carried by real branches, and every twig hangs on one of them
    const lines: [THREE.Vector3, THREE.Vector3, number][] = [],
      core = mid.clone().add(V(0, -o.crown * 0.12, 0)),
      N = 9 + Math.round(o.crown * (o.full ? 1.1 : 0.45));
    for (let i = 0; i < N; i++) {
      const q = i / N,
        f = o.from + (0.95 - o.from) * q,
        a = i * 2.4 + r() * 0.7,
        s = sway(f),
        R = o.crown * (0.68 + r() * 0.32) * (1 - 0.45 * q * q) * (0.75 + 0.5 * Math.min(1, q * 3)),
        up = (0.3 + 0.75 * q + r() * 0.25) * (1 - o.flat * 0.55),
        e = V(s.x + Math.cos(a) * R, s.y + R * up, s.z + Math.sin(a) * R),
        c = s
          .clone()
          .lerp(e, 0.5)
          .add(V((r() - 0.5) * R * 0.14, R * 0.07, (r() - 0.5) * R * 0.14));
      if (!far) wood.push(limb([s, c, e], o.trunk * (0.42 - 0.18 * q), o.trunk * 0.05, 6, 8));
      const curve = new THREE.CatmullRomCurve3([s, c, e]);
      lines.push([c, e, 0.5]);
      const M = o.full ? 7 : 5;
      for (let k = 0; k < M; k++) {
        const t = 0.3 + 0.66 * (k / (M - 1)),
          b = curve.getPoint(t),
          d = e
            .clone()
            .sub(s)
            .normalize()
            .applyAxisAngle(V(0, 1, 0), (k % 2 ? 1 : -1) * (0.6 + r() * 0.7));
        d.y += 0.12 + r() * 0.45;
        d.normalize();
        const l = R * (0.62 - 0.3 * t) * (0.8 + r() * 0.4),
          z = b.clone().addScaledVector(d, l);
        if (!far)
          wood.push(
            limb(
              [
                b,
                b
                  .clone()
                  .lerp(z, 0.5)
                  .add(V(0, l * 0.06, 0)),
                z,
              ],
              o.trunk * 0.13,
              o.trunk * 0.025,
              4,
              4,
            ),
          );
        lines.push([b, z, 1]);
      }
    }
    let sum = 0;
    const W = lines.map(([a, b, k]) => (sum += a.distanceTo(b) * k)),
      d = V(0, 0, 0);
    for (let i = 0; i < o.cards; i++) {
      const w = ((i + r()) / o.cards) * sum,
        q = W.findIndex((v) => v >= w),
        [a, b] = lines[Math.max(0, q)],
        t = 0.12 + 0.92 * Math.sqrt(r()),
        J = o.crown * (o.full ? 0.16 : 0.09),
        at = a
          .clone()
          .lerp(b, t)
          .add(V((r() - 0.5) * J, (r() - 0.5) * J, (r() - 0.5) * J));
      d.copy(b)
        .sub(a)
        .normalize()
        .multiplyScalar(0.75)
        .add(V((r() - 0.5) * 1.7, (r() - 0.25) * 1.2, (r() - 0.5) * 1.7))
        .addScaledVector(at.clone().sub(core).normalize(), 0.7)
        .normalize();
      const out = at.distanceTo(core) / o.crown;
      L.twig(
        at,
        d,
        o.size * (0.7 + r() * 0.55),
        (r() - 0.5) * 2.2,
        0.1 + r() * 0.24,
        core,
        Math.max(0, 0.62 - 0.62 * Math.min(1, Math.max(0, (out - 0.25) / 0.6))) + (at.y < core.y ? 0.1 : 0),
        1 + at.y * 0.03,
      );
    }
    return {
      wood: mergeGeometries(wood.map((g) => (g.index ? g.toNonIndexed() : g)))!,
      leaves: L.done,
      r: o.trunk * 1.15 + (o.buttress ?? 0) * 0.35,
    };
  }
  const n = o.cards;
  for (let i = 0; i < n; i++) {
    let at: THREE.Vector3;
    if (o.cone) {
      const f = Math.pow(r(), 0.8),
        a = r() * 6.28,
        R = o.crown * (1 - f) * (0.45 + r() * 0.55);
      at = V(Math.cos(a) * R, top * (o.from + (1 - o.from) * f), Math.sin(a) * R);
    } else if (tips.length && i < n * 0.72)
      at = tips[i % tips.length]
        .clone()
        .add(V((r() - 0.5) * o.crown * 0.62, (r() - 0.3) * o.crown * 0.36, (r() - 0.5) * o.crown * 0.62));
    else {
      const a = r() * 6.28,
        y = r() * 2 - 1,
        q = Math.sqrt(1 - y * y),
        k = 0.72 + r() * 0.3;
      at = mid
        .clone()
        .add(
          V(
            Math.cos(a) * q * o.crown * k,
            (y * 0.5 + 0.22) * o.crown * (1.1 - o.flat * 0.7),
            Math.sin(a) * q * o.crown * k,
          ),
        );
    }
    L.card(at, o.size * (0.75 + r() * 0.5), mid.clone().add(V(0, -o.crown * 0.2, 0)), r);
  }
  return {
    wood: mergeGeometries(wood.map((g) => (g.index ? g.toNonIndexed() : g)))!,
    leaves: L.done,
    r: o.trunk * 1.15 + (o.buttress ?? 0) * 0.35,
  };
}
function plants(kind: 'fern' | 'banana' | 'palm' | 'calathea', seed: number) {
  const r = rng(seed),
    L = new Mesher(),
    O = new THREE.Vector3(0, 0, 0);
  if (kind === 'fern')
    for (let i = 0; i < 11; i++)
      L.blade(O, i * 0.571 + r() * 0.3, 0.8 + r() * 0.5, 0.13, 0.9 + r() * 0.35, 0.42 + r() * 0.2, 7, 0.1);
  if (kind === 'banana')
    for (let i = 0; i < 8; i++)
      L.blade(
        new THREE.Vector3(0, 0.1 + r() * 0.5, 0),
        i * 0.9 + r(),
        1.7 + r() * 1.3,
        0.24 + r() * 0.1,
        1.15 + r() * 0.25,
        0.1 + r() * 0.09,
        9,
        0.35,
      );
  if (kind === 'calathea')
    for (let i = 0; i < 10; i++)
      L.blade(O, r() * 6.28, 0.45 + r() * 0.35, 0.11 + r() * 0.05, 0.85 + r() * 0.5, 0.35, 5, 0.3);
  if (kind === 'palm')
    for (let i = 0; i < 13; i++)
      L.blade(
        new THREE.Vector3(0, 0.2, 0),
        i * 0.483 + r() * 0.3,
        2.6 + r() * 1.3,
        0.36,
        1.0 + r() * 0.35,
        0.15 + r() * 0.05,
        10,
        0.5,
      );
  return L.done;
}
/** Cuts a plain blade into leaflets, as ferns and palms have. */
const feather = (m: THREE.MeshStandardMaterial, n: number, deep: number) => {
  const f = m.onBeforeCompile.bind(m),
    k = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${k}-feather${n}`;
  m.onBeforeCompile = (s, r) => {
    f(s, r);
    s.fragmentShader = s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>')
      .replace(
        'float rib=',
        `float cut=abs(vBl.x-.5)*2.; if(cut>.10&&fract(vBl.y*${n.toFixed(1)}+cut*${deep.toFixed(2)})<.24*cut+.16) discard; float rib=`,
      );
  };
  return m;
};

// --- the forest -------------------------------------------------------------
export interface Wood {
  group: THREE.Group;
  near: (x: number, z: number, force?: boolean) => void;
  tick: (time: number, wind: number, night: number) => void;
  light: (sun: THREE.Vector3, k: number) => void;
  solids: [number, number, number][];
}
export interface WoodOptions {
  height: Height;
  patch: Patch;
  water: number;
  free: (x: number, z: number) => boolean;
  kind: 'rain' | 'mangrove';
}
export function forest(o: WoodOptions): Wood {
  const group = new THREE.Group(),
    solids: Wood['solids'] = [],
    rain = o.kind === 'rain',
    K = lush.k;
  const bark = barkMaterial(o.patch, rain ? 0x7a6a55 : 0x5d5146, rain ? 0.75 : 0.25),
    dark = barkMaterial(o.patch, rain ? 0x5a4a3a : 0x6a5c4c, rain ? 0.9 : 0.2),
    broad = leafMaterial(o.patch, 'broad', rain ? 0xe8f0d8 : 0xe6edc4),
    fine = leafMaterial(o.patch, 'fine', rain ? 0xdfeccf : 0xf0eec0);
  const S = rain
    ? [
        { tall: 38, crown: 10.5, trunk: 0.85, from: 0.66, flat: 0.6, cards: 2300, size: 1.2, buttress: 2.6 },
        { tall: 27, crown: 7, trunk: 0.42, from: 0.55, flat: 0.35, cards: 1700, size: 1.0, buttress: 1.1 },
        { tall: 19, crown: 4.6, trunk: 0.24, from: 0.5, flat: 0.2, cards: 1150, size: 0.78 },
        { tall: 9, crown: 2.7, trunk: 0.09, from: 0.4, flat: 0.1, cards: 500, size: 0.52 },
      ]
    : [
        { tall: 12, crown: 4.4, trunk: 0.2, from: 0.34, flat: 0.3, cards: 1700, size: 0.6, stilts: 2.1 },
        { tall: 9, crown: 3.4, trunk: 0.14, from: 0.3, flat: 0.2, cards: 1200, size: 0.54 },
        { tall: 6.5, crown: 2.6, trunk: 0.09, from: 0.25, flat: 0.2, cards: 680, size: 0.5, stilts: 1.3 },
        { tall: 3.6, crown: 1.7, trunk: 0.05, from: 0.2, flat: 0.1, cards: 320, size: 0.42 },
      ];
  const share = rain ? [0.13, 0.3, 0.58, 1] : [0.3, 0.6, 0.82, 1],
    cell = rain ? 5.6 : 3.6,
    RN = Math.round((rain ? 46 : 38) * (0.55 + 0.45 * K)),
    RF = Math.round((rain ? 165 : 130) * (0.5 + 0.5 * K));
  const make = (g: THREE.BufferGeometry, m: THREE.Material, n: number, cast = true) => {
    const q = new THREE.InstancedMesh(g, m, n);
    q.count = 0;
    q.frustumCulled = false;
    q.castShadow = cast;
    q.receiveShadow = true;
    group.add(q);
    return q;
  };
  for (const s of S) s.cards = Math.round(s.cards * (0.4 + 0.6 * K));
  const near = S.flatMap((s, i) =>
    [0, 1].map((v) => {
      const t = tree(i * 17 + v * 5 + 3, s),
        n = Math.ceil(((Math.PI * RN * RN) / (cell * cell)) * (share[i] - (share[i - 1] ?? 0)) * 0.75) + 8;
      return {
        w: make(t.wood, i % 2 ? dark : bark, n),
        l: make(t.leaves, !rain || i > 1 ? fine : broad, n),
        r: t.r,
      };
    }),
  );
  const far = S.map((s, i) => {
    const t = tree(i * 17 + 3, { ...s, cards: Math.round(s.cards * 0.2), size: s.size * 2.2 }, true),
      n = Math.ceil(((Math.PI * RF * RF) / (cell * cell)) * (share[i] - (share[i - 1] ?? 0)) * 1.15) + 8;
    return { w: make(t.wood, bark, n, false), l: make(t.leaves, !rain || i > 1 ? fine : broad, n, false) };
  });
  const blade = (c: number) => leafMaterial(o.patch, 'blade', c),
    UND = rain
      ? [
          make(plants('fern', 1), feather(blade(0x35591c), 24, 1.5), 900),
          make(plants('calathea', 2), blade(0x2c5a22), 900),
          make(plants('banana', 3), blade(0x3f7024), 420),
          make(plants('palm', 4), feather(blade(0x3b5a1c), 46, 2.6), 260),
          make(plants('fern', 9), feather(blade(0x4a6a26), 24, 1.5), 900),
        ]
      : [
          make(plants('calathea', 2), blade(0x5a6a2c), 500),
          make(plants('palm', 4), feather(blade(0x5c7030), 30, 1.8), 300),
        ];
  // Breathing roots stick out of the mud like pencils
  const spikes = rain ? null : make(new THREE.ConeGeometry(0.014, 0.34, 5).translate(0, 0.13, 0), dark, 9000);
  // Hanging vines and fallen trunks
  const vineG = (() => {
    const r = rng(44),
      L: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const a = r() * 6.28,
        d = 0.6 + r() * 1.6;
      L.push(
        limb(
          [0, 0.25, 0.5, 0.75, 1].map(
            (f) =>
              new THREE.Vector3(
                Math.cos(a) * d * (1 - f) * 1.6 + Math.sin(f * 9 + i) * 0.22,
                22 * f - 0.3,
                Math.sin(a) * d * (1 - f) * 1.6 + Math.cos(f * 7 + i) * 0.22,
              ),
          ),
          0.05 + r() * 0.05,
          0.03,
          5,
          26,
        ),
      );
    }
    return mergeGeometries(L.map((g) => g.toNonIndexed()))!;
  })();
  const vines = rain ? make(vineG, dark, 90) : null,
    logs = rain
      ? make(
          limb(
            [new THREE.Vector3(-5, 0, 0), new THREE.Vector3(0, 0.12, 0.2), new THREE.Vector3(5, 0, 0)],
            0.42,
            0.28,
            12,
            14,
          ).rotateY(0),
          bark,
          40,
        )
      : null;
  // The roof of the forest, out to the horizon
  const A = 200,
    B = 64,
    r0 = RF * 0.82,
    r1 = 7600,
    P = new Float32Array((A + 1) * B * 3),
    I: number[] = [],
    shellG = new THREE.BufferGeometry();
  for (let j = 1; j < B; j++)
    for (let i = 0; i < A; i++) {
      const a = (j - 1) * (A + 1) + i,
        b = a + A + 1;
      I.push(a, a + 1, b, b, a + 1, b + 1);
    }
  shellG.setAttribute('position', new THREE.BufferAttribute(P, 3));
  shellG.setAttribute(
    'normal',
    new THREE.BufferAttribute(
      new Float32Array(P.length).map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  shellG.setIndex(I);
  const roof = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    envMapIntensity: 0,
    side: THREE.DoubleSide,
  });
  o.patch(roof);
  const f0 = roof.onBeforeCompile.bind(roof);
  roof.customProgramCacheKey = () => 'roof';
  roof.onBeforeCompile = (s, r) => {
    f0(s, r);
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `${s.fragmentShader.includes('float gnoise') ? '' : NOISE}\nfloat crown(vec2 p){ vec2 i=floor(p); float d=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 c=i+vec2(x,y); float a=hash12(c), b=hash12(c+41.); vec2 q=c+.2+.6*vec2(a,b)-p; d=min(d,dot(q,q)*(1.1+a)); } return 1.-min(d,1.); }\nfloat top(vec2 p){ return crown(p/11.)*.75+crown(p/5.1+7.)*.3; }\nvoid main() {`,
      )
      .replace(
        '#include <map_fragment>',
        `vec3 gn0=normalize(cross(dFdx(vWorld),dFdy(vWorld))); float side=1.-smoothstep(.45,.8,abs(gn0.y)); vec2 tq=mix(vWorld.xz,vec2(vWorld.x+vWorld.z*.9,vWorld.y*1.7),step(.5,side)); float dcR=distance(vWorld,cameraPosition), tp=top(tq); { float h=hash12(floor(vWorld.xz/11.)), a=gnoise(vWorld*.02), b=fbm(vWorld*vec3(1.1,.4,1.1),3)*(1.-smoothstep(150.,900.,dcR)); vec3 c=mix(vec3(.026,.050,.012),vec3(.075,.105,.026),clamp(tp*.9+a*.5+b*.8,0.,1.)); c=mix(c,vec3(.10,.10,.035),step(.93,h)*.5); diffuseColor.rgb=c*(.35+.9*tp)*mix(1.,.92,side); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float e=.9; vec3 g=vec3(top(tq+vec2(e,0.))-tp,0.,top(tq+vec2(0.,e))-tp)/e*5.; vec3 fn=normalize(cameraPosition-vWorld); vec3 nn=side>.5?normalize(fn+vec3(0.,1.7-g.z*.35,0.)-vec3(g.x,0.,g.x)*.4):normalize(vec3(-g.x,1.,-g.z)); normal=normalize((viewMatrix*vec4(nn,0.)).xyz); }`,
      );
  };
  const shell = new THREE.Mesh(shellG, roof);
  shell.frustumCulled = false;
  if (rain) group.add(shell);
  const roofH = rain ? 25 : 8;
  let rx = 1e9,
    rz = 1e9;
  const lump = (x: number, z: number) =>
    Math.sin(x * 0.043) * Math.sin(z * 0.037) * 3 + Math.sin(x * 0.11 + 1) * Math.sin(z * 0.13) * 2;
  function* roofs(cx: number, cz: number): Generator {
    for (let j = 0; j < B; j++) {
      const r = r0 * Math.pow(r1 / r0, j / (B - 1));
      for (let i = 0; i <= A; i++) {
        const a = (i / A) * 6.2832,
          x = cx + Math.cos(a) * r,
          z = cz + Math.sin(a) * r,
          q = Math.max(Math.abs(x), Math.abs(z)),
          k = q > 4000 ? 4000 / q : 1,
          g = o.height(x * k, z * k),
          k3 = (j * (A + 1) + i) * 3;
        P[k3] = x;
        P[k3 + 2] = z;
        P[k3 + 1] =
          g < o.water + 0.6 || !o.free(x, z)
            ? g - 14
            : g + (roofH + lump(x, z)) * Math.min(1, 0.55 + j * 0.12);
      }
      if (j % 8 === 7) yield;
    }
    shellG.getAttribute('position').needsUpdate = true;
  }

  const M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    E = new THREE.Euler(),
    T = new THREE.Vector3(),
    C = new THREE.Vector3(),
    hold = new Map<THREE.InstancedMesh, { a: Float32Array; n: number }>();
  const put = (
    m: THREE.InstancedMesh,
    x: number,
    y: number,
    z: number,
    s: number,
    yaw: number,
    lean = 0,
    tall = s,
  ) => {
    let b = hold.get(m);
    if (!b) hold.set(m, (b = { a: new Float32Array(m.instanceMatrix.array.length), n: 0 }));
    if (b.n >= m.instanceMatrix.count) return;
    M.compose(T.set(x, y, z), Q.setFromEuler(E.set(lean, yaw, lean * 0.6)), C.set(s, tall, s)).toArray(
      b.a,
      b.n++ * 16,
    );
  };
  const swap = (ms: THREE.InstancedMesh[]) => {
    for (const m of ms) {
      const b = hold.get(m);
      m.count = b?.n ?? 0;
      if (b) {
        (m.instanceMatrix.array as Float32Array).set(b.a);
        m.instanceMatrix.clearUpdateRanges();
        m.instanceMatrix.addUpdateRange(0, b.n * 16);
        m.instanceMatrix.needsUpdate = true;
        b.n = 0;
      }
    }
  };
  function* grow(px: number, pz: number): Generator {
    const cx = Math.floor(px / cell),
      cz = Math.floor(pz / cell),
      R = Math.ceil(RF / cell),
      sol: Wood['solids'] = [];
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        const gx = cx + i,
          gz = cz + j,
          h = rng((gx * 73856093) ^ (gz * 19349663)),
          x = (gx + 0.12 + h() * 0.76) * cell,
          z = (gz + 0.12 + h() * 0.76) * cell,
          d = Math.hypot(x - px, z - pz);
        if (d > RF || h() > (rain ? 0.86 : 0.8)) continue;
        const roll = h(),
          k = share.findIndex((q) => roll <= q);
        if (k === 3 && d > RF * 0.45) continue;
        const g = o.height(x, z);
        if (g < o.water + (rain ? 0.7 : -0.12) || !o.free(x, z)) continue;
        const s = 0.8 + h() * 0.45,
          yaw = h() * 6.28,
          lean = (h() - 0.5) * 0.07;
        if (d < RN) {
          const t = near[k * 2 + (h() > 0.5 ? 1 : 0)];
          put(t.w, x, g, z, s, yaw, lean);
          put(t.l, x, g, z, s, yaw, lean);
          if (d < 30) sol.push([x, z, Math.min(t.r * s, 1.7)]);
          if (vines && k < 2 && h() < 0.38)
            put(vines, x + 1.4, g, z + 1.1, s, yaw * 2, 0, s * (k ? 0.85 : 1.15));
        } else {
          const t = far[k];
          put(t.w, x, g, z, s, yaw, lean);
          put(t.l, x, g, z, s, yaw, lean);
        }
        if (logs && d < 60 && h() < 0.03) put(logs, x + 2, g + 0.18, z + 2, 0.7 + h() * 0.7, yaw, 0, 0.8);
      }
      if (j % 3 === 0) yield;
    }
    swap([
      ...near.flatMap((t) => [t.w, t.l]),
      ...far.flatMap((t) => [t.w, t.l]),
      ...(vines ? [vines] : []),
      ...(logs ? [logs] : []),
    ]);
    solids.length = 0;
    solids.push(...sol);
  }
  function* under(px: number, pz: number): Generator {
    const c = rain ? 1.15 : 1.7,
      R = Math.round((26 * (0.45 + 0.55 * K)) / c),
      cx = Math.floor(px / c),
      cz = Math.floor(pz / c);
    for (let j = -R; j <= R; j++) {
      for (let i = -R; i <= R; i++) {
        if (i * i + j * j > R * R) continue;
        const gx = cx + i,
          gz = cz + j,
          h = rng((gx * 83492791) ^ (gz * 29873461));
        const x = (gx + h()) * c,
          z = (gz + h()) * c,
          g = o.height(x, z),
          roll = h();
        if (g < o.water + (rain ? 0.35 : 0.05) || !o.free(x, z)) continue;
        const s = 0.7 + h() * 0.8,
          yaw = h() * 6.28;
        const clump = Math.sin(x * 0.21) * Math.sin(z * 0.19) * 0.25;
        if (rain) {
          if (roll < 0.2 + clump) put(UND[0], x, g, z, s, yaw);
          else if (roll < 0.4 + clump) put(UND[4], x, g, z, s * 0.75, yaw);
          else if (roll < 0.58) put(UND[1], x, g, z, s, yaw);
          else if (roll < 0.635 + clump * 0.2) put(UND[2], x, g, z, s, yaw);
          else if (roll < 0.665) put(UND[3], x, g, z, s, yaw);
        } else {
          if (roll < 0.07) put(UND[0], x, g, z, s, yaw);
          else if (roll < 0.1 && g > o.water + 0.5) put(UND[1], x, g, z, s, yaw);
        }
        if (spikes)
          for (let k = 0; k < 7; k++) {
            const a = x + (h() - 0.5) * c,
              b = z + (h() - 0.5) * c,
              y = o.height(a, b);
            if (y > o.water - 0.15) put(spikes, a, y, b, 0.7 + h() * 0.8, 0, (h() - 0.5) * 0.3);
          }
      }
      if (j % 4 === 0) yield;
    }
    swap([...UND, ...(spikes ? [spikes] : [])]);
  }
  // Life: birds high up, butterflies by day and fireflies by night
  const wing = new THREE.BufferGeometry();
  wing.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [0, 0, -0.5, 0, 0, 0.6, 1, 0, 0.05, 0, 0, -0.5, -1, 0, 0.05, 0, 0, 0.6],
      3,
    ),
  );
  wing.setAttribute(
    'normal',
    new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3),
  );
  const flock = (n: number, size: number, col: number[], beat: number, high: number, low: number) => {
    const c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) new THREE.Color(col[i % col.length]).toArray(c, i * 3);
    const m = new THREE.MeshStandardMaterial({
      side: THREE.DoubleSide,
      roughness: 0.8,
      envMapIntensity: 0.3,
    });
    o.patch(m);
    const f = m.onBeforeCompile.bind(m);
    m.customProgramCacheKey = () => `wing${beat}`;
    m.onBeforeCompile = (s, r) => {
      f(s, r);
      s.vertexShader = s.vertexShader
        .replace(
          'void main() {',
          `${s.vertexShader.includes('uniform float uTime') ? '' : 'uniform float uTime;'}\nvoid main() {`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n transformed.y+=abs(position.x)*sin(uTime*${beat.toFixed(1)}+instanceMatrix[3].x*.3+float(gl_InstanceID)*2.1)*.75;`,
        );
    };
    const q = new THREE.InstancedMesh(wing, m, n);
    q.instanceColor = new THREE.InstancedBufferAttribute(c, 3);
    q.frustumCulled = false;
    group.add(q);
    return { q, size, high, low, n };
  };
  const birds = flock(
      rain ? 16 : 22,
      0.42,
      rain ? [0xc22a1a, 0x1c55b8, 0xc22a1a, 0xe0a020] : [0xf2f2ee, 0xe8e8e2],
      9,
      rain ? 46 : 24,
      rain ? 30 : 12,
    ),
    flies = flock(
      rain ? 26 : 8,
      0.055,
      rain ? [0x1f6fe0, 0x2f86ff, 0xf08a1e, 0xe8e0b0] : [0xf0b030],
      14,
      3.2,
      0.7,
    );
  const glowG = new THREE.BufferGeometry(),
    gn = 460;
  glowG.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      new Float32Array(gn * 3).map(() => Math.random()),
      3,
    ),
  );
  const glowM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uC: { value: new THREE.Vector3() } },
    vertexShader: `uniform float uT,uK; uniform vec3 uC; varying float vA; void main(){ const vec3 B=vec3(44.,5.,44.); vec3 p=position*B+vec3(sin(uT*.23+position.y*40.)*1.6,sin(uT*.31+position.x*50.)*.5,cos(uT*.19+position.z*44.)*1.6); vec3 c=vec3(uC.x,0.,uC.z); p.xz=mod(p.xz-c.xz+22.,44.)-22.+c.xz; p.y+=uC.y-1.; float b=sin(uT*(1.+position.x)+position.z*60.); vA=uK*smoothstep(.55,1.,b); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(90./-q.z,1.5,22.); }`,
    fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.||vA<.01) discard; gl_FragColor=vec4(vec3(.75,1.,.25)*(exp(-r*r*5.)*1.6+smoothstep(.25,0.,r)*3.)*vA,1.); }`,
  });
  const glow = new THREE.Points(glowG, glowM);
  glow.frustumCulled = false;
  group.add(glow);
  // Sunbeams that come down through gaps in the leaves
  const beamG = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.5, 0),
    bn = Math.round(46 * K),
    beamI = new THREE.InstancedBufferGeometry();
  beamI.index = beamG.index;
  beamI.setAttribute('position', beamG.getAttribute('position'));
  beamI.instanceCount = bn;
  beamI.setAttribute(
    'seed',
    new THREE.InstancedBufferAttribute(
      new Float32Array(bn * 4).map(() => Math.random()),
      4,
    ),
  );
  const beamM = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uT: { value: 0 },
      uK: { value: 0 },
      uS: { value: new THREE.Vector3(0, 1, 0) },
      uC: { value: new THREE.Vector3() },
    },
    vertexShader: `attribute vec4 seed; uniform float uT; uniform vec3 uS,uC; varying vec2 vP; varying float vA; void main(){ const float B=64.; vec2 c=mod(seed.xy*B-uC.xz+B*.5,B)-B*.5; vec3 b=vec3(uC.x+c.x,uC.y-1.,uC.z+c.y); vec3 ax=normalize(uS); vec3 p=b+ax*position.y*26.; vec3 s=normalize(cross(ax,cameraPosition-p)); p+=s*position.x*(.35+seed.z*1.5); vP=vec2(position.x*2.,position.y); float d=length(c); vA=(.55+.45*sin(uT*.23+seed.w*40.))*smoothstep(1.5,7.,d)*(1.-smoothstep(22.,31.,d)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vP; varying float vA; uniform float uK; void main(){ float e=1.-vP.x*vP.x; gl_FragColor=vec4(vec3(1.,.93,.70)*e*e*vA*uK*smoothstep(0.,.12,vP.y)*smoothstep(1.,.45,vP.y),1.); }`,
  });
  const beams = new THREE.Mesh(beamI, beamM);
  beams.frustumCulled = false;
  if (rain) group.add(beams);
  let jobT: Generator | null = null,
    jobU: Generator | null = null,
    jobR: Generator | null = null,
    tx = 1e9,
    tz = 1e9,
    ux = 1e9,
    uz = 1e9,
    px = 0,
    pz = 0,
    py = 0;
  return {
    group,
    solids,
    near(x, z, force) {
      px = x;
      pz = z;
      py = o.height(x, z);
      if (!jobT && Math.hypot(x - tx, z - tz) > 7) {
        tx = x;
        tz = z;
        jobT = grow(x, z);
      }
      if (!jobU && Math.hypot(x - ux, z - uz) > 3) {
        ux = x;
        uz = z;
        jobU = under(x, z);
      }
      if (rain && !jobR && Math.hypot(x - rx, z - rz) > 30) {
        rx = x;
        rz = z;
        jobR = roofs(x, z);
      }
      const t = performance.now(),
        b = force ? 1e9 : 2.2;
      while (jobU && performance.now() - t < b) if (jobU.next().done) jobU = null;
      while (jobT && performance.now() - t < b) if (jobT.next().done) jobT = null;
      while (jobR && performance.now() - t < b) if (jobR.next().done) jobR = null;
    },
    light(sun, k) {
      beamM.uniforms.uS.value.copy(sun);
      k *= rain ? THREE.MathUtils.smoothstep(py - o.water, 2, 5) : 0;
      beamM.uniforms.uK.value = k * 0.11;
      beams.visible = k > 0.02;
    },
    tick(time, wind, night) {
      beamM.uniforms.uT.value = time;
      beamM.uniforms.uC.value.set(px, py, pz);
      for (const f of [birds, flies]) {
        const big = f === birds;
        for (let i = 0; i < f.n; i++) {
          const s = i * 1.7,
            R = big ? 38 + (i % 4) * 9 : 2.5 + (i % 7) * 2.1,
            w = big ? 0.13 : 0.35 + (i % 3) * 0.1,
            g = big ? (i % 4) * 0.8 : s * 2.3,
            a = time * w + g + (big ? s * 0.06 : 0),
            cx = big ? px + Math.sin(time * 0.02) * 60 : Math.floor(px / 9) * 9 + Math.sin(s * 9) * 7,
            cz = big ? pz - 40 : Math.floor(pz / 9) * 9 + Math.cos(s * 7) * 7,
            x = cx + Math.cos(a) * R + Math.sin(s) * (big ? 4 : 1),
            z = cz + Math.sin(a * (big ? 1 : 1.3)) * R,
            y =
              (big ? py : o.height(x, z)) +
              f.low +
              (f.high - f.low) * (0.5 + 0.5 * Math.sin(time * (big ? 0.2 : 0.9) + s));
          M.compose(
            T.set(x, Math.max(y, o.water + 0.5), z),
            Q.setFromEuler(E.set(0, -a + (w > 0 ? Math.PI : 0), big ? 0.25 : Math.sin(time * 3 + s) * 0.5)),
            C.setScalar(f.size),
          );
          f.q.setMatrixAt(i, M);
        }
        f.q.instanceMatrix.needsUpdate = true;
        f.q.visible = night < 0.5;
      }
      glowM.uniforms.uT.value = time;
      glowM.uniforms.uK.value = night;
      glowM.uniforms.uC.value.set(px, py, pz);
      glow.visible = night > 0.02;
      void wind;
    },
  };
}
/** A few trees at fixed places. */
export function grove(
  kind: 'cypress' | 'pine' | 'round' | 'cherry',
  list: [x: number, y: number, z: number, s: number][],
  patch: Patch,
) {
  const g = new THREE.Group(),
    t =
      kind === 'cherry'
        ? tree(12, {
            tall: 6.6,
            crown: 4.6,
            trunk: 0.24,
            from: 0.36,
            flat: 0.3,
            cards: 3000,
            size: 0.6,
            full: true,
          })
        : kind === 'round'
          ? tree(5, { tall: 9, crown: 3.8, trunk: 0.22, from: 0.32, flat: 0.1, cards: 900, size: 0.72 })
          : tree(
              8,
              kind === 'cypress'
                ? {
                    tall: 8,
                    crown: 1.25,
                    trunk: 0.14,
                    from: 0.08,
                    flat: 0,
                    cards: 620,
                    size: 0.55,
                    cone: true,
                  }
                : {
                    tall: 11,
                    crown: 3.2,
                    trunk: 0.18,
                    from: 0.22,
                    flat: 0,
                    cards: 420,
                    size: 1.15,
                    cone: true,
                  },
            );
  const w = new THREE.InstancedMesh(t.wood, barkMaterial(patch, 0x6a5743, 0.1), list.length),
    l = new THREE.InstancedMesh(
      t.leaves,
      leafMaterial(
        patch,
        kind === 'cherry' ? 'blossom' : kind === 'round' ? 'fine' : 'needle',
        kind === 'cherry' ? 0xfff4ea : kind === 'cypress' ? 0xb9c8a0 : 0xd8e2c0,
      ),
      list.length,
    ),
    M = new THREE.Matrix4();
  list.forEach(([x, y, z, s], i) => {
    M.compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, i * 2.3, 0)),
      new THREE.Vector3(s, s * (0.9 + ((i * 0.37) % 1) * 0.25), s),
    );
    w.setMatrixAt(i, M);
    l.setMatrixAt(i, M);
  });
  w.castShadow = l.castShadow = w.receiveShadow = l.receiveShadow = true;
  w.frustumCulled = l.frustumCulled = false;
  g.add(w, l);
  g.userData.planted = { kind, list, meshes: [w, l] };
  return g;
}
