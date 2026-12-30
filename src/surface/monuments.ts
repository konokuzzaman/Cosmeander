import * as THREE from 'three';
import { picture } from '../lib/wildkit';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FAST_NOISE as NOISE } from '../lib/glsl';
import { LANDMARKS } from './landmarks';
import { LANDMARKS2 } from './landmarks2';

/** Things that people built, or that grow, at the places on Earth. */
export interface Site {
  group: THREE.Group;
  /** How far out buildings throw shadows, in metres. */ reach?: number;
  walls: [x: number, z: number, hw: number, hd: number, yaw: number][];
  tick?: (time: number, wind: number, night: number) => void;
  /** Something to stand on above the ground, such as a deck or the top of a wall. */ floor?: (
    x: number,
    z: number,
  ) => number | undefined;
  near?: (x: number, z: number, force?: boolean) => void;
  solids?: [number, number, number][];
  /** Keeps trees away from the rocket. */ clear?: (x: number, z: number) => void;
  light?: (sun: THREE.Vector3, k: number) => void;
}
export type Patch = (m: THREE.Material) => void;
export type Height = (x: number, z: number) => number;
export const rand = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** Stone that gets its grain, joints and weathering from noise. */
export function stone(
  color: number,
  patch: Patch,
  o: {
    course?: number;
    block?: number;
    rough?: number;
    /** Which scanned rock its grain comes from. */ scan?: 'cliff' | 'crag' | 'slab' | 'pale' | 'moss';
    /** Metres covered by one photo. */ tile?: number;
  } = {},
) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, envMapIntensity: 0.25 });
  const scan = o.scan ?? 'cliff',
    k = o.rough ?? 1;
  patch(m);
  const first = m.onBeforeCompile.bind(m),
    maps = {
      tRk: { value: picture(`ground/${scan}.webp`, true) },
      tRn: { value: picture(`ground/${scan}_n.webp`) },
    };
  m.customProgramCacheKey = () => `stone${o.course ?? 0}|${o.block ?? 0}|${k}|${o.tile ?? 2.6}`;
  m.onBeforeCompile = (s, r) => {
    first(s, r);
    Object.assign(s.uniforms, maps);
    s.fragmentShader = s.fragmentShader
      .replace(
        'void main() {',
        `${s.fragmentShader.includes('float gnoise') ? '' : NOISE}
      uniform sampler2D tRk,tRn; vec3 gRw,gRn; vec3 rk(vec2 u,vec2 dx,vec2 dy){ return textureGrad(tRk,u,dx,dy).rgb; }
      /** Real rock from three sides: colour against its own average, and its relief. */
      vec3 rockTri(vec3 q,vec3 n,float sc){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec3 p=q*sc, X=dFdx(p), Y=dFdy(p), av=textureLod(tRk,vec2(.5),12.).rgb; vec3 c=vec3(0.); gRn=vec3(0.);
        if(w.x>.02){ c+=w.x*rk(p.zy,X.zy,Y.zy); vec2 t=textureGrad(tRn,p.zy,X.zy,Y.zy).xy*2.-1.; gRn+=w.x*vec3(0.,t.y,t.x); }
        if(w.y>.02){ c+=w.y*rk(p.xz,X.xz,Y.xz); vec2 t=textureGrad(tRn,p.xz,X.xz,Y.xz).xy*2.-1.; gRn+=w.y*vec3(t.x,0.,t.y); }
        if(w.z>.02){ c+=w.z*rk(p.xy,X.xy,Y.xy); vec2 t=textureGrad(tRn,p.xy,X.xy,Y.xy).xy*2.-1.; gRn+=w.z*vec3(t.x,t.y,0.); }
        return c/max(av,vec3(.01)); }
      void main() {`,
      )
      .replace(
        '#include <map_fragment>',
        `{ vec3 q=vWorld; float dc=distance(vWorld,cameraPosition);
        #ifdef FLAT_SHADED
          vec3 wn=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        #else
          vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix);
        #endif
        gRw=wn; float a=fbm(q*.35,3), c=fbm(q*.05,3); vec3 far=rockTri(q+3.7,wn,${(1 / ((o.tile ?? 2.6) * 7.3)).toFixed(4)}), gn0=gRn; vec3 near=rockTri(q,wn,${(1 / (o.tile ?? 2.6)).toFixed(4)}); float nf=1.-smoothstep(25.,190.,dc); gRn=mix(gn0,gRn,nf);
        vec3 rc=mix(vec3(1.),near,mix(.25,.85,nf)*${Math.min(1.1, 0.35 + 0.65 * k).toFixed(2)})*mix(vec3(1.),far,.45*${Math.min(1.2, k).toFixed(2)}); float rl=dot(rc,vec3(.3,.55,.15)); float sat_=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))-min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)); diffuseColor.rgb*=clamp(mix(vec3(rl),rc,clamp(.15+sat_*2.5,0.,.6)),.18,2.2)*(1.+a*.20*${k.toFixed(2)}+c*.24);
        diffuseColor.rgb*=1.-.20*${k.toFixed(2)}*smoothstep(.05,.5,fbm(vec3(q.x*.7+q.z*.7,q.y*.09,3.),3))*(1.-abs(wn.y)); // stains that rain has drawn down the walls
        ${o.course ? `vec3 gn=normalize(cross(dFdx(vWorld),dFdy(vWorld))); bool flr=abs(gn.y)>.72; float cy=(flr?q.z*.6:q.y)/${o.course.toFixed(3)}; float id=floor(cy); float u=(!flr&&abs(gn.x)>abs(gn.z)?q.z:q.x)/${(o.block ?? 1.4).toFixed(3)}+hash12(vec2(id,3.))*7.; float bi=floor(u); float jd=min(abs(fract(u)-.5),1.)*2., jy=abs(fract(cy)-.5)*2.; float k=1.-smoothstep(60.,420.,dc); float joint=max(smoothstep(${1 - 0.05 / (o.block ?? 1.4)},${1 - 0.014 / (o.block ?? 1.4)},jd),smoothstep(${1 - 0.05 / o.course},${1 - 0.014 / o.course},jy)); diffuseColor.rgb*=(1.-joint*.6*k)*(.78+.44*mix(.5,hash12(vec2(bi,id)),k));` : ''} }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float dc=distance(vWorld,cameraPosition); vec3 wn=inverseTransformDirection(normal,viewMatrix); wn=normalize(wn+gRn*${(0.95 * Math.min(1.15, 0.3 + 0.7 * k)).toFixed(2)}*(1.-smoothstep(120.,700.,dc))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }`,
      );
  };
  return m;
}
export const plain = (
  color: number,
  patch: Patch,
  rough = 0.8,
  metal = 0,
  side: THREE.Side = THREE.FrontSide,
) => {
  const m = new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
    side,
    envMapIntensity: 0.6,
  });
  patch(m);
  return m;
};
export const shade = <T extends THREE.Object3D>(o: T) => {
  o.traverse((m) => {
    if (m instanceof THREE.Mesh) {
      m.castShadow = m.receiveShadow = true;
    }
  });
  return o;
};
export const move = (g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0) => {
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return g;
};

/** A stepped pyramid of real courses. `cap` keeps smooth casing stones near the top. */
function pyramid(base: number, tall: number, cut: number, patch: Patch, color: number, cap = 0) {
  const g = new THREE.Group(),
    n = Math.round(tall / 1.15),
    step = tall / n,
    list: THREE.BufferGeometry[] = [],
    r = rand(base | 0);
  for (let i = 0; i < n; i++) {
    const y = i * step,
      w = base * (1 - y / tall);
    if (y > cut || (cap && y > cap)) break;
    const b = new THREE.BoxGeometry(w - 0.35 * r(), step, w - 0.35 * r(), 1, 1, 1);
    b.translate((r() - 0.5) * 0.25, y + step / 2, (r() - 0.5) * 0.25);
    list.push(b);
  }
  g.add(new THREE.Mesh(mergeGeometries(list), stone(color, patch, { course: step, block: 1.9 })));
  if (cap) {
    const h = tall - cap,
      w = (base * (1 - cap / tall)) / 2 + 1.1,
      c = new THREE.ConeGeometry(w * Math.SQRT2, h, 4, 1);
    c.rotateY(Math.PI / 4);
    c.translate(0, cap + h / 2, 0);
    g.add(new THREE.Mesh(c.toNonIndexed(), stone(0xd9c39c, patch, { rough: 0.6 })));
    g.children[1] && (g.children[1] as THREE.Mesh).geometry.computeVertexNormals();
  }
  return g;
}

function giza(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    put = (o: THREE.Object3D, x: number, z: number, y = h(x, z)) => {
      o.position.set(x, y, z);
      group.add(o);
      return o;
    };
  // Real sizes and real positions, measured from the Sphinx.
  put(pyramid(230.3, 146.6, 137.5, patch, 0xc2a273), -399, -440);
  walls.push([-399, -440, 115.6, 115.6, 0]);
  put(pyramid(215.3, 143.5, 136.4, patch, 0xc6a679, 104), -726, -92);
  walls.push([-726, -92, 108, 108, 0]);
  put(pyramid(102.2, 65, 61, patch, 0xbd9d70), -967, 309);
  walls.push([-967, 309, 51.5, 51.5, 0]);
  for (const [x, z] of [
    [-905, 400],
    [-960, 402],
    [-1015, 402],
  ] as const) {
    put(pyramid(38, 24, 19, patch, 0xb99a6e), x, z);
    walls.push([x, z, 19.5, 19.5, 0]);
  }
  for (const [x, z] of [
    [-250, -400],
    [-250, -455],
    [-250, -512],
  ] as const) {
    put(pyramid(46, 29, 13, patch, 0xb5966a), x, z);
    walls.push([x, z, 23.4, 23.4, 0]);
  }
  // Rows of flat tombs beside the Great Pyramid
  const r = rand(5),
    tomb: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 9; j++) {
      const x = -575 - i * 34,
        z = -540 + j * 24,
        a = 20 + r() * 6,
        b = 9 + r() * 3,
        t = 2.4 + r() * 2.2;
      tomb.push(new THREE.BoxGeometry(a, t + 3, b).translate(x, h(x, z) + t / 2 - 1.5, z));
      walls.push([x, z, a / 2 + 0.3, b / 2 + 0.3, 0]);
    }
  group.add(new THREE.Mesh(mergeGeometries(tomb), stone(0xb8986a, patch, { course: 0.9, block: 1.6 })));
  // The Sphinx in its sunken yard, with the remains of its temple in front
  const sx = -75,
    base = h(sx, 0);
  walls.push([sx - 12, 0, 21, 7.4, 0], [sx + 20, 5.4, 17, 2.4, 0], [sx + 20, -5.4, 17, 2.4, 0]);
  void fetch('./data/sphinx.bin')
    .then((q) => q.arrayBuffer())
    .then((b) => {
      const [nv, nf] = new Uint32Array(b, 0, 2),
        p = Float32Array.from(new Int16Array(b, 8, nv * 3), (k) => k / 500),
        g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(b.slice(8 + nv * 6, 8 + nv * 6 + nf * 6)), 1));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, stone(0xc7a679, patch));
      m.position.set(sx, base - 0.2, 0);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
    })
    .catch(() => {});
  const w: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++)
    for (const s of [-1, 1]) {
      const x = sx + 40 + i * 3.4 + r(),
        z = s * (19 + r() * 3),
        t = 0.8 + r() * 1.9;
      w.push(
        new THREE.BoxGeometry(2.4 + r(), t + 1, 2.2 + r())
          .rotateY(r() * 0.3)
          .translate(x, h(x, z) + t / 2 - 0.5, z),
      );
      walls.push([x, z, 1.8, 2, 0]);
    }
  group.add(new THREE.Mesh(mergeGeometries(w), stone(0xac8c60, patch, { course: 1.3, block: 2.2 })));
  return { group: shade(group), walls };
}

function henge(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    r = rand(11),
    list: THREE.BufferGeometry[] = [];
  const block = (x: number, z: number, w: number, t: number, d: number, yaw: number, y = 0, lean = 0) => {
    const g = new THREE.BoxGeometry(w, t, d, 5, 12, 4),
      p = g.getAttribute('position'),
      s = r() * 50,
      v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const e =
          Math.pow(Math.abs(v.y / t) * 2, 6) * 0.13 +
          0.08 * Math.sin(v.y * 1.7 + s) +
          0.05 * Math.sin(v.x * 4 + v.z * 5 + v.y * 2.3 + s),
        c = 1 - 0.11 * Math.pow(Math.abs((v.x / w) * 2 * (v.z / d) * 2), 2);
      p.setXYZ(i, v.x * (1 - e) * c, v.y + 0.05 * Math.sin(v.x * 3 + s), v.z * (1 - e) * c);
    }
    move(g, x, h(x, z) + y + t / 2 - 0.4, z, yaw, lean);
    list.push(g);
    if (y < 0.5) walls.push([x, z, w / 2 + 0.25, d / 2 + 0.25, yaw]);
  };
  // Outer ring: 30 places, 17 stones still standing
  const gone = new Set([8, 9, 11, 12, 13, 14, 15, 17, 18, 19, 20, 24, 25]),
    at = (i: number, R: number) => {
      const a = (i / 30) * 6.2832 - 0.75;
      return [Math.sin(a) * R, -Math.cos(a) * R, -a] as const;
    };
  for (let i = 0; i < 30; i++) {
    const [x, z, a] = at(i, 15.6);
    if (!gone.has(i)) block(x, z, 2.1, 4.5, 1.1, a, 0, (r() - 0.5) * 0.05);
    else if (r() < 0.45) block(x * 1.05, z * 1.05, 2.4, 1.0, 1.4, a + 0.5, 0);
    if ([0, 1, 2, 28, 29, 5].includes(i)) {
      const [x2, z2, a2] = at(i + 0.5, 15.6);
      block(x2, z2, 3.3, 0.85, 1.05, a2, 4.45);
    }
  }
  // Five great pairs in a horseshoe; three stand complete
  [
    [-2.2, 6.0, 1],
    [-1.15, 6.6, 1],
    [0, 7.3, 0],
    [1.15, 6.6, 1],
    [2.2, 6.0, 0],
  ].forEach(([b, t, full]) => {
    const a = b + Math.PI - 0.75,
      R = 7.2,
      x = Math.sin(a) * R,
      z = -Math.cos(a) * R,
      c = Math.cos(-a),
      s = Math.sin(-a);
    for (const k of [-1, 1])
      if (full || k > 0) block(x + c * k * 1.35, z - s * k * 1.35, 1.9, t, 1.15, -a, 0, (r() - 0.5) * 0.06);
    if (full) block(x, z, 4.6, 1.05, 1.15, -a, t - 0.05);
    else block(x * 0.62, z * 0.62, 4.2, 1.1, 1.3, -a + 0.7, 0);
  });
  for (let i = 0; i < 22; i++) {
    const [x, z, a] = at(i * 1.36, 11.8);
    if (r() < 0.62) block(x, z, 0.75, 1.1 + r() * 0.9, 0.55, a);
  }
  block(38, -62, 2.4, 4.7, 2.1, 0.4, 0, 0.35); // Heel Stone, towards midsummer sunrise
  group.add(new THREE.Mesh(mergeGeometries(list), stone(0x8d8c86, patch)));
  return { group: shade(group), walls };
}

function coxs(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [];
  // Moon-shaped fishing boats of the Cox's Bazar coast
  const boat = (x: number, z: number, yaw: number, paint: number) => {
    const L = 11,
      S = 30,
      C = 8,
      P: number[] = [],
      I: number[] = [];
    for (let i = 0; i <= S; i++) {
      const f = (i / S) * 2 - 1,
        y0 = 3.3 * Math.pow(Math.abs(f), 2.6),
        w = 1.35 * Math.pow(Math.max(0, 1 - f * f), 0.7) + 0.03;
      for (let k = 0; k <= C; k++) {
        const a = (k / C) * Math.PI;
        P.push(f * L * 0.5, y0 + 1.15 - Math.sin(a) * 1.1 * (1 - 0.35 * f * f), -Math.cos(a) * w);
        if (i && k) {
          const o = i * (C + 1) + k;
          I.push(o, o - 1, o - C - 1, o - 1, o - C - 2, o - C - 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    const b = new THREE.Group();
    b.add(new THREE.Mesh(g, plain(0x2b211b, patch, 0.7, 0, THREE.DoubleSide)));
    for (const s of [0, C]) {
      const c = new THREE.CatmullRomCurve3(
        Array.from({ length: 13 }, (_, i) => {
          const o = Math.round((i / 12) * S) * (C + 1) + s;
          return new THREE.Vector3(P[o * 3], P[o * 3 + 1] + 0.03, P[o * 3 + 2]);
        }),
      );
      b.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.07, 5), plain(paint, patch, 0.6)));
    }
    for (let i = -2; i < 3; i++)
      b.add(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.24, 0.07, 2.3).translate(i * 1.2, 1.1 + 0.05 * i * i, 0),
          plain(0x9a7a52, patch),
        ),
      );
    const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 3.4).translate(-3.6, 3, 0),
        plain(0x8a6d49, patch),
      ),
      flag = new THREE.Mesh(
        new THREE.PlaneGeometry(1.0, 0.6, 6, 2).translate(-3.1, 4.35, 0),
        plain(paint, patch, 0.9, 0, THREE.DoubleSide),
      );
    b.add(pole, flag);
    b.position.set(x, h(x, z) - 0.05, z);
    b.rotation.set(0.05, yaw, 0.04);
    group.add(b);
    walls.push([x, z, 4.6, 1.5, yaw]);
  };
  boat(8, -16, 0.5, 0xc23b2a);
  boat(12, 27, -0.35, 0x2a7ab8);
  boat(4, 48, 0.2, 0xd8a62a);
  boat(15, -52, 0.1, 0x2f8f4e);
  for (let i = 0; i < 9; i++)
    boat(
      20 + 7 * Math.sin(i * 2.3),
      (i < 5 ? 130 : -120) + (i < 5 ? 1 : -1) * (i % 5) * 9.5,
      0.12 * Math.sin(i * 1.9),
      [0xc23b2a, 0x2a7ab8, 0xd8a62a, 0x2f8f4e, 0xd66a2a][i % 5],
    );
  // Loungers under parasols stand in long rows, as they do at Laboni Point
  const wood: THREE.BufferGeometry[] = [],
    cloth: THREE.BufferGeometry[][] = [[], [], [], []],
    pads: THREE.BufferGeometry[] = [],
    r = rand(9),
    put = (g: THREE.BufferGeometry, x: number, z: number, a: number) => g.rotateY(a).translate(x, h(x, z), z);
  for (let i = 0; i < 34; i++)
    for (const row of [0, 1]) {
      if (Math.abs(i * 6 - 100 + row * 2) < 13 || r() < 0.12) continue;
      const z = i * 6 - 100 + row * 2 + r() * 0.6,
        x = -13 + row * 8 + 4 * Math.sin(z / 46) + r() * 0.5,
        a = (r() - 0.5) * 0.12;
      for (const s of [-0.85, 0.85]) {
        wood.push(
          put(
            mergeGeometries([
              new THREE.BoxGeometry(1.5, 0.07, 0.72).translate(0, 0.42, s),
              new THREE.BoxGeometry(0.95, 0.07, 0.72).rotateZ(-0.62).translate(1.07, 0.68, s),
              ...[-0.65, 0.65].flatMap((u) =>
                [-0.3, 0.3].map((v) => new THREE.BoxGeometry(0.07, 0.5, 0.07).translate(u, 0.2, s + v)),
              ),
            ]),
            x,
            z,
            a,
          ),
        );
        pads.push(
          put(
            mergeGeometries([
              new THREE.BoxGeometry(1.42, 0.09, 0.62).translate(-0.02, 0.5, s),
              new THREE.BoxGeometry(0.9, 0.09, 0.62).rotateZ(-0.62).translate(1.03, 0.765, s),
            ]),
            x,
            z,
            a,
          ),
        );
      }
      wood.push(put(new THREE.CylinderGeometry(0.03, 0.035, 2.7, 7).translate(0.35, 1.2, 0), x, z, a));
      const top = new THREE.ConeGeometry(1.55, 0.62, 10, 1, true).translate(0.35, 2.3, 0),
        rim = new THREE.CylinderGeometry(1.55, 1.52, 0.2, 10, 1, true).translate(0.35, 1.9, 0);
      cloth[Math.floor(r() * 4)].push(put(mergeGeometries([top, rim]), x, z, a));
      walls.push([x + 0.3, z, 1.5, 1.25, a]);
    }
  group.add(
    new THREE.Mesh(mergeGeometries(wood), plain(0x8a6238, patch, 0.8)),
    new THREE.Mesh(mergeGeometries(pads), plain(0xd9e0e2, patch, 0.95)),
  );
  cloth.forEach(
    (l, i) =>
      l.length &&
      group.add(
        new THREE.Mesh(
          mergeGeometries(l),
          plain([0xc8402f, 0x2f6fb4, 0xe0a52c, 0x2f8f6a][i], patch, 0.9, 0, THREE.DoubleSide),
        ),
      ),
  );
  return { group: shade(group), walls };
}

function everest(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    cols = [0x2a5bd0, 0xf2f2f2, 0xd0342a, 0x2f9a4a, 0xf0c22e],
    y = h(0, 0);
  const flags: THREE.Mesh[] = [],
    line = (a: THREE.Vector3, b: THREE.Vector3, n: number) => {
      const c = new THREE.QuadraticBezierCurve3(
        a,
        a
          .clone()
          .add(b)
          .multiplyScalar(0.5)
          .add(new THREE.Vector3(0, -0.35, 0)),
        b,
      );
      group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 16, 0.008, 4), plain(0xdddddd, patch)));
      for (let i = 1; i < n; i++) {
        const p = c.getPoint(i / n),
          t = c.getTangent(i / n),
          f = new THREE.Mesh(
            new THREE.PlaneGeometry(0.22, 0.26, 3, 3).translate(0, -0.14, 0),
            plain(cols[i % 5], patch, 0.9, 0, THREE.DoubleSide),
          );
        f.position.copy(p);
        f.rotation.y = Math.atan2(-t.z, t.x);
        flags.push(f);
        group.add(f);
      }
    };
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 2.2, 8).translate(0, 1, 0),
    plain(0xb9bec6, patch, 0.35, 0.7),
  );
  pole.position.set(-1.4, y, -2.4);
  group.add(pole);
  const top = new THREE.Vector3(-1.4, y + 2.05, -2.4);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3,
      x = -1.4 + Math.cos(a) * 4,
      z = -2.4 + Math.sin(a) * 4;
    line(top, new THREE.Vector3(x, h(x, z) + 0.1, z), 14);
  }
  return {
    group: shade(group),
    walls: [[-1.4, -2.4, 0.3, 0.3, 0]],
    tick: (t, w) =>
      flags.forEach((f, i) => {
        f.rotation.x = Math.sin(t * (5 + w * 0.5) + i * 1.7) * 0.35 + Math.min(1.2, w * 0.07);
        f.rotation.z = Math.sin(t * 7 + i) * 0.12;
      }),
  };
}

function pole(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    y = h(0, -9);
  // A small research hut, tents and flags
  const hut = new THREE.Group();
  hut.add(
    new THREE.Mesh(new THREE.BoxGeometry(9, 3, 4.6).translate(0, 2.6, 0), plain(0xb4372a, patch, 0.6)),
    new THREE.Mesh(new THREE.BoxGeometry(9.4, 0.22, 5).translate(0, 4.2, 0), plain(0xe9edf2, patch, 0.8)),
  );
  for (const x of [-3.6, 0, 3.6])
    for (const z of [-1.8, 1.8])
      hut.add(
        new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.1, 1.6).translate(x, 0.6, z),
          plain(0x555b63, patch, 0.5, 0.6),
        ),
      );
  for (const x of [-2.8, 0, 2.8])
    hut.add(
      new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.8, 0.1).translate(x, 2.9, 2.32),
        new THREE.MeshBasicMaterial({ color: 0xffc877 }),
      ),
    );
  hut.position.set(16, h(16, -22), -22);
  hut.rotation.y = -0.5;
  group.add(hut);
  walls.push([16, -22, 4.9, 2.7, -0.5]);
  const barber = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 1.3, 10).translate(0, 0.6, 0),
      plain(0xc93a30, patch),
    ),
    ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 24, 16).translate(0, 1.4, 0),
      plain(0xffffff, patch, 0.08, 1),
    );
  barber.position.set(0, y, -9);
  ball.position.copy(barber.position);
  group.add(barber, ball);
  const cols = [0xd0342a, 0x2a5bd0, 0x2f9a4a, 0xf0c22e, 0xf2f2f2, 0x006a4e, 0xe07a2a, 0x7a3fb0];
  const flags: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI + Math.PI,
      x = Math.cos(a) * 5,
      z = -9 + Math.sin(a) * 5,
      yy = h(x, z);
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 3, 6).translate(0, 1.4, 0),
      plain(0xd7dbe0, patch, 0.4, 0.6),
    );
    p.position.set(x, yy, z);
    const f = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 0.68, 6, 3).translate(0.57, 2.5, 0),
      plain(cols[i % 8], patch, 0.9, 0, THREE.DoubleSide),
    );
    f.position.copy(p.position);
    flags.push(f);
    group.add(p, f);
  }
  return {
    group: shade(group),
    walls,
    tick: (t, w) =>
      flags.forEach((f, i) => {
        f.rotation.y = 0.5 + Math.sin(t * (2 + w * 0.2) + i) * (0.1 + 0.02 * w);
      }),
  };
}

/** A tall two-stage rocket, 68 m. Origin at the base. */
export function rocket(patch: Patch = () => {}) {
  const g = new THREE.Group(),
    white = plain(0xf1f1ee, patch, 0.42, 0.05),
    black = plain(0x17181b, patch, 0.5, 0.2),
    steel = plain(0x9aa0a8, patch, 0.3, 0.8),
    hot = plain(0xe8803c, patch, 0.5);
  const cyl = (r1: number, r2: number, t: number, y: number, m: THREE.Material, s = 40) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, t, s), m);
    c.position.y = y + t / 2;
    g.add(c);
    return c;
  };
  cyl(1.85, 1.85, 40, 2.4, white);
  cyl(1.87, 1.87, 0.9, 6, black);
  cyl(1.87, 1.87, 5.6, 42.4, black);
  cyl(1.85, 1.85, 9, 48, white);
  cyl(1.87, 1.87, 0.5, 30, hot);
  cyl(2.25, 1.85, 1.4, 57, white);
  cyl(2.25, 2.25, 5, 58.4, white);
  const nose = new THREE.Mesh(
    new THREE.LatheGeometry(
      Array.from({ length: 18 }, (_, i) => {
        const f = i / 17;
        return new THREE.Vector2(2.25 * Math.pow(1 - f * f, 0.62) + 0.001, f * 5.6);
      }),
      40,
    ),
    white,
  );
  nose.position.y = 63.4;
  g.add(nose);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 0.12), steel);
    f.position.set(Math.cos(i * 1.571 + 0.785) * 2.5, 41, Math.sin(i * 1.571 + 0.785) * 2.5);
    f.rotation.y = -i * 1.571 - 0.785;
    g.add(f);
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 1.1), black);
    leg.position.set(Math.cos(i * 1.571) * 1.95, 8, Math.sin(i * 1.571) * 1.95);
    leg.rotation.y = -i * 1.571;
    g.add(leg);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * 6.2832,
      r = i === 8 ? 0 : 1.2,
      n = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.5, 1.5, 16, 1, true), steel);
    (n.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    n.position.set(Math.cos(a) * r, 1.5, Math.sin(a) * r);
    g.add(n);
  }
  // Eight orange stripes down the side make the roll easy to see.
  for (const a of [0.4, 0.4 + Math.PI]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 24, 0.55), hot);
    s.position.set(Math.cos(a) * 1.86, 21, Math.sin(a) * 1.86);
    s.rotation.y = -a;
    g.add(s);
  }
  return shade(g);
}

function cape(h: Height, patch: Patch): Site {
  const group = new THREE.Group(),
    walls: Site['walls'] = [],
    px = 0,
    pz = -150,
    y = h(px, pz),
    steel = plain(0x8c4a35, patch, 0.7, 0.3),
    grey = plain(0x9da3a8, patch, 0.6, 0.4),
    concrete = stone(0x9b9a94, patch);
  const box = (w: number, t: number, d: number, x: number, yy: number, z: number, m: THREE.Material) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m);
    b.position.set(x, yy, z);
    group.add(b);
  };
  box(74, 5, 60, px, y + 1.6, pz, concrete);
  walls.push([px, pz, 37.4, 30.4, 0]);
  // Service tower: a lattice of beams
  const beams: THREE.BufferGeometry[] = [],
    T = 78,
    s = 5;
  for (let k = 0; k <= 13; k++) {
    const yy = (k / 13) * T;
    for (const [x, z, w, d] of [
      [0, -s, 2 * s, 0.35],
      [0, s, 2 * s, 0.35],
      [-s, 0, 0.35, 2 * s],
      [s, 0, 0.35, 2 * s],
    ])
      beams.push(new THREE.BoxGeometry(w, 0.4, d).translate(x, yy, z));
    if (k < 13)
      for (const [x, z, ry] of [
        [0, -s, 0],
        [0, s, 0],
        [-s, 0, 1.571],
        [s, 0, 1.571],
      ])
        beams.push(move(new THREE.BoxGeometry(0.28, 11.6, 0.28), x, yy + 3, z, ry, 0, k % 2 ? 1.03 : -1.03));
  }
  for (const [x, z] of [
    [-s, -s],
    [s, -s],
    [-s, s],
    [s, s],
  ])
    beams.push(new THREE.BoxGeometry(0.6, T, 0.6).translate(x, T / 2, z));
  for (const yy of [24, 46, 58]) beams.push(new THREE.BoxGeometry(9, 1.2, 1.4).translate(9, yy, 0));
  const tower = new THREE.Mesh(mergeGeometries(beams), steel);
  tower.position.set(px - 15.8, y + 4, pz);
  group.add(tower);
  for (const [x, z] of [
    [-60, -200],
    [60, -205],
    [0, -95],
  ]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.4, 105, 8), grey);
    m.position.set(x === 0 ? 66 : x, h(x, z) + 52, x === 0 ? -100 : z);
    group.add(m);
  }
  const tank = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 24), plain(0xf3f3f1, patch, 0.5));
  tank.position.set(118, h(118, -190) + 12, -190);
  group.add(tank);
  box(1.2, 12, 1.2, 112, h(118, -190) + 5, -190, grey);
  box(1.2, 12, 1.2, 124, h(118, -190) + 5, -190, grey);
  box(158, 160, 218, -1050, h(-1050, 900) + 78, 900, plain(0xd6d8d6, patch, 0.8));
  box(60, 100, 1, -1050, h(-1050, 900) + 60, 790.4, plain(0x7f868c, patch));
  walls.push([-1050, 900, 80, 110, 0]);
  return { group: shade(group), walls };
}

export const PAD = { x: 0, z: -150, y: 4.1 };
export const SITES: Record<string, (h: Height, patch: Patch) => Site> = {
  giza,
  henge,
  coxs,
  everest,
  pole,
  cape,
  ...LANDMARKS,
  ...LANDMARKS2,
};
