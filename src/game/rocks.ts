import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FAST_NOISE } from '../lib/glsl';

const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** A lumpy rock with craters, about 1 unit in radius. The same seed gives the same shape at any detail. */
export function boulder(seed: number, detail: number) {
  const r = rng(seed * 977),
    g = new THREE.IcosahedronGeometry(1, detail),
    p = g.getAttribute('position'),
    v = new THREE.Vector3(),
    dir = () => new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize();
  const cuts = Array.from({ length: 7 }, () => ({ d: dir(), h: 0.66 + r() * 0.26 })),
    waves = Array.from({ length: 16 }, (_, i) => ({
      d: dir().multiplyScalar(1.4 + i * 0.55),
      a: 0.16 / (1 + i * 0.42),
      f: r() * 6.28,
    })),
    pits = Array.from({ length: 13 }, () => ({ d: dir(), w: 0.13 + r() ** 2 * 0.42 })),
    S = [0.86 + r() * 0.4, 0.68 + r() * 0.28, 0.78 + r() * 0.36];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let h = 1;
    for (const w of waves) h += w.a * Math.sin(v.dot(w.d) * 2.1 + w.f);
    for (const c of cuts) {
      const k = v.dot(c.d);
      if (k > 0.1) {
        const lim = c.h / k;
        h = h > lim ? lim + (h - lim) * 0.16 : h;
      }
    }
    for (const c of pits) {
      const d = Math.acos(THREE.MathUtils.clamp(v.dot(c.d), -1, 1)) / c.w;
      if (d < 1.5) h += c.w * (d < 1 ? -0.34 * (1 - d * d) + 0.1 * d ** 6 : 0.1 * (1 - (d - 1) * 2));
    }
    p.setXYZ(i, v.x * h * S[0], v.y * h * S[1], v.z * h * S[2]);
  }
  // Smooth shading across faces that share a corner
  const N = new Map<string, THREE.Vector3>(),
    key = (i: number) =>
      `${Math.round(p.getX(i) * 4096)},${Math.round(p.getY(i) * 4096)},${Math.round(p.getZ(i) * 4096)}`,
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3(),
    n = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1).sub(a);
    c.fromBufferAttribute(p, i + 2).sub(a);
    b.cross(c);
    for (let k = 0; k < 3; k++) {
      const q = key(i + k),
        m = N.get(q);
      if (m) m.add(b);
      else N.set(q, b.clone());
    }
  }
  for (let i = 0; i < p.count; i++) {
    const m = N.get(key(i))!;
    v.copy(m)
      .normalize()
      .toArray(n, i * 3);
  }
  g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  g.deleteAttribute('uv');
  return g;
}
/** Wreckage of satellites and rockets. */
export function junk(k: number) {
  const L: THREE.BufferGeometry[] = [],
    add = (g: THREE.BufferGeometry, c: [number, number, number]) => {
      const q = g.index ? g.toNonIndexed() : g;
      q.deleteAttribute('uv');
      const n = q.getAttribute('position').count,
        a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set(c, i * 3);
      q.setAttribute('color', new THREE.BufferAttribute(a, 3));
      L.push(q);
    };
  const gold: [number, number, number] = [0.95, 0.62, 0.2],
    blue: [number, number, number] = [0.05, 0.09, 0.26],
    white: [number, number, number] = [0.86, 0.86, 0.84],
    grey: [number, number, number] = [0.34, 0.35, 0.38];
  if (k === 0) {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        if ((i * 3 + j) % 7 !== 5)
          add(
            new THREE.BoxGeometry(0.44, 0.035, 0.4)
              .rotateZ((i - 1.5) * 0.1)
              .translate((i - 1.5) * 0.47, Math.abs(i - 1.5) * 0.05, (j - 1) * 0.43),
            blue,
          );
    add(new THREE.BoxGeometry(2.0, 0.05, 0.05), white);
    add(new THREE.BoxGeometry(0.05, 0.05, 1.4), white);
    add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6).translate(0, -0.4, 0.2).rotateX(0.5), grey);
  }
  if (k === 1) {
    add(new THREE.CylinderGeometry(0.42, 0.42, 1.25, 28, 1), white);
    add(new THREE.SphereGeometry(0.42, 28, 10, 0, 6.2832, 0, 1.57).translate(0, 0.62, 0), white);
    add(new THREE.CylinderGeometry(0.425, 0.425, 0.16, 28, 1).translate(0, 0.28, 0), grey);
    add(new THREE.CylinderGeometry(0.16, 0.36, 0.42, 24, 1, true).translate(0, -0.84, 0), grey);
    add(new THREE.CylinderGeometry(0.34, 0.16, 0.02, 24).translate(0, -0.64, 0), grey);
  }
  if (k === 2) {
    add(new THREE.BoxGeometry(0.72, 0.78, 0.66), gold);
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.02, 32).rotateX(0.5).translate(0.1, 0.72, 0.1), white);
    add(new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6).translate(0.05, 0.9, 0.2), grey);
    add(new THREE.BoxGeometry(1.1, 0.03, 0.5).rotateZ(0.35).translate(0.85, 0.12, 0), blue);
    add(new THREE.BoxGeometry(0.4, 0.03, 0.5).rotateZ(-0.9).translate(-0.52, -0.1, 0), blue);
    add(new THREE.BoxGeometry(0.3, 0.3, 0.12).translate(0, 0, 0.38), grey);
  }
  const g = mergeGeometries(L)!;
  return g;
}
/** Stone, ice, glowing ember or old metal, with fine relief from noise. */
export function skinFor(kind: string, u: Record<string, THREE.IUniform>) {
  const metal = kind === 'junk',
    m = new THREE.MeshStandardMaterial({
      roughness: metal ? 0.42 : kind === 'ice' ? 0.55 : 0.96,
      metalness: metal ? 0.55 : 0,
      vertexColors: metal,
      envMapIntensity: metal ? 1.6 : 0.5,
    });
  m.customProgramCacheKey = () => `game-${kind}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vRk; varying float vSc,vSd; attribute float hurt; varying float vHu;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRk=position; vHu=hurt; vSc=length(instanceMatrix[0].xyz); vSd=fract(dot(instanceMatrix[3].xy,vec2(.0137,.0291)));',
      );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nvarying vec3 vRk; varying float vSc,vSd,vHu; uniform vec3 uRa,uRb,uGl; uniform float uTime; ${FAST_NOISE} float gCr,gH;\nfloat relief(vec3 p){ return fbm(p*2.3,4)*.55+.35*(.5-abs(gnoise(p*3.7+5.))*1.6)+gnoise(p*11.)*.10; }`,
    );
    if (!metal)
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <map_fragment>',
          `{ vec3 p=vRk*1.35; gH=relief(p); float b=gnoise(p*.9+3.); vec3 c=mix(uRb,uRa,clamp(.5+gH*.95+b*.35,0.,1.)); c*=.82+.4*gnoise(p*6.)+.12; ${kind === 'ice' ? 'c=mix(c,uRb*vec3(.62,.60,.62),smoothstep(.12,.5,gnoise(p*1.6+8.))*.75); c+=vec3(.05,.08,.12)*smoothstep(.1,.5,gH);' : ''} ${kind === 'dirt' ? 'c=mix(c,vec3(.62,.70,.74),smoothstep(.26,.42,gnoise(p*2.3+21.))*.6);' : ''} diffuseColor.rgb=max(c,0.); }`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `{ vec3 p=vRk*1.35; float far=clamp(length(vViewPosition)/(vSc*60.),0.,1.); vec3 dp1=dFdx(vViewPosition), dp2=dFdy(vViewPosition); vec3 nn=normal; float hx=dFdx(gH), hy=dFdy(gH); vec3 r1=cross(dp2,nn), r2=cross(nn,dp1); float det=dot(dp1,r1); vec3 g=sign(det)*(hx*r1+hy*r2); normal=normalize(abs(det)*nn-g*vSc*.20*(1.-far)); }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          `{ vec3 p=vRk*1.35; ${kind === 'ember' ? 'float cr=1.-abs(gnoise(p*1.5+4.)+.25*gnoise(p*5.))*9.; float k=pow(clamp(cr,0.,1.),2.2)*(.55+.45*sin(uTime*1.3+vSd*40.)); float hs=smoothstep(.10,.55,gnoise(p*.8+11.)); totalEmissiveRadiance+=uGl*(k*3.4*hs+.10*hs);' : ''} totalEmissiveRadiance+=vec3(1.,.45,.12)*vHu*(1.2+.8*gnoise(p*4.)); }`,
        );
    else
      s.fragmentShader = s.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>\n{ float g=gnoise(vRk*9.)*.25+gnoise(vRk*31.)*.18; diffuseColor.rgb*=.85+g; if(diffuseColor.b>diffuseColor.r*2.2){ vec2 q=abs(fract(vRk.xz*7.)-.5); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.44,.50),step(.455,max(q.x,q.y))); } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02),smoothstep(.12,.42,gnoise(vRk*2.2+7.))*.6); }`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(1.,.45,.12)*vHu*1.6;');
  };
  return m;
}
