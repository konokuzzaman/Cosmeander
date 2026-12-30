import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PlaneCabin, type CabinState } from './planecabin';

/** A light aeroplane of our own design, built from curves. Metres; the nose looks along -z. */
export interface Airplane {
  group: THREE.Group;
  cabin: PlaneCabin;
  eye: THREE.Vector3;
  tip: THREE.Vector3;
  tick: (dt: number, time: number, s: { v: number; inside: boolean } & CabinState) => void;
}
const V2 = (x: number, y: number) => new THREE.Vector2(x, y);
/** A wing with a real profile. */
function wing(half: number, root: number, tip: number, sweep: number, thick: number, up: number, n = 18) {
  const P: number[] = [],
    I: number[] = [],
    prof: [number, number][] = [];
  for (let i = 0; i <= 14; i++) {
    const x = (1 - Math.cos((i / 14) * Math.PI)) / 2,
      t =
        5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4),
      c = 0.08 * x * (1 - x);
    prof.push([x, c + t]);
  }
  for (let i = 13; i > 0; i--) {
    const x = (1 - Math.cos((i / 14) * Math.PI)) / 2,
      t =
        5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4),
      c = 0.08 * x * (1 - x);
    prof.push([x, c - t]);
  }
  const m = prof.length;
  for (let k = 0; k <= n; k++) {
    const f = k / n,
      r = f > 0.93 ? Math.sqrt(Math.max(0.02, 1 - ((f - 0.93) / 0.07) ** 2)) : 1,
      c = (root + (tip - root) * f) * (0.55 + 0.45 * r),
      z0 = sweep * f + (root + (tip - root) * f - c) * 0.4;
    for (const [x, y] of prof) P.push(half * f, up * f * f * 0.4 + up * f * 0.6 + y * c * r, z0 + x * c);
  }
  for (let k = 0; k < n; k++)
    for (let i = 0; i < m; i++) {
      const a = k * m + i,
        b = k * m + ((i + 1) % m);
      I.push(a, b, a + m, b, b + m, a + m);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const mirror = (g: THREE.BufferGeometry) => {
  const m = g.clone();
  m.scale(-1, 1, 1);
  const i = m.index!.array as Uint16Array | Uint32Array;
  for (let k = 0; k < i.length; k += 3) {
    const t = i[k];
    i[k] = i[k + 1];
    i[k + 1] = t;
  }
  m.computeVertexNormals();
  return m;
};
export function airplane(): Airplane {
  const g = new THREE.Group(),
    std = (o: THREE.MeshStandardMaterialParameters) =>
      new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.05, ...o }),
    white = std({ color: 0xf1f1ec }),
    orange = std({ color: 0xe8702a, roughness: 0.38 }),
    dark = std({ color: 0x1b1d21, roughness: 0.55 }),
    glass = new THREE.MeshPhysicalMaterial({
      color: 0x9fb8c8,
      roughness: 0.16,
      metalness: 0,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      specularIntensity: 1,
    }),
    add = (q: THREE.BufferGeometry, m: THREE.Material) => {
      const o = new THREE.Mesh(q, m);
      g.add(o);
      return o;
    };
  // The body, round in front and slim behind
  const prof = [
      V2(0.001, -3.0),
      V2(0.22, -2.95),
      V2(0.42, -2.75),
      V2(0.53, -2.3),
      V2(0.6, -1.5),
      V2(0.64, -0.5),
      V2(0.62, 0.5),
      V2(0.5, 1.7),
      V2(0.34, 3.0),
      V2(0.19, 4.2),
      V2(0.07, 5.0),
      V2(0.001, 5.1),
    ],
    sp = new THREE.SplineCurve(prof).getPoints(60),
    body = new THREE.LatheGeometry(sp, 40);
  body.rotateX(Math.PI / 2);
  body.scale(1, 1.12, 1);
  {
    const P = body.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const z = P.getZ(i),
        up = z > 0.5 ? (z - 0.5) * 0.075 : 0;
      P.setY(i, P.getY(i) + up);
    }
    body.computeVertexNormals();
  }
  const cutU = { value: 0 };
  white.onBeforeCompile = (s) => {
    s.uniforms.uIn = cutU;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uIn;')
      .replace('#include <color_fragment>', 'if(uIn>.5&&abs(vO.x)<.70&&vO.z<1.6) discard;');
  };
  const bm = std({ color: 0xffffff, side: THREE.DoubleSide });
  bm.onBeforeCompile = (s) => {
    s.uniforms.uIn = cutU;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO; uniform float uIn;')
      .replace(
        '#include <color_fragment>',
        'if(uIn>.5&&vO.z>-1.50&&vO.z<1.3) discard; float ln=vO.y-(-.02+vO.z*.055+smoothstep(1.,5.,vO.z)*.25); float aa=fwidth(ln); float st=smoothstep(-.11-aa,-.11+aa,ln)*(1.-smoothstep(.09-aa,.09+aa,ln)), s2=smoothstep(-.20-aa,-.20+aa,ln)*(1.-smoothstep(-.16-aa,-.16+aa,ln)); diffuseColor.rgb=mix(vec3(.90,.90,.87),vec3(.80,.16,.025),st); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.04,.09),s2); float pn=min(abs(vO.z+1.75),min(abs(vO.z-1.15),abs(vO.z-2.9))); diffuseColor.rgb*=mix(.72,1.,smoothstep(.0,.012,pn)); if(!gl_FrontFacing) diffuseColor.rgb=vec3(.05); if(vO.y>.40&&vO.z>-1.04&&vO.z<1.1&&abs(vO.x)<.525*sqrt(max(0.,1.-(vO.z+.25)*(vO.z+.25)/2.08))) discard;',
      );
  };
  add(body, bm);
  const L = wing(5.6, 1.65, 0.95, 0.32, 0.135, 0.55).translate(0.3, -0.34, -0.95),
    T = wing(1.75, 0.86, 0.56, 0.26, 0.1, 0.02).translate(0.05, 0.36, 4.05),
    fin = wing(1.45, 1.15, 0.6, 0.72, 0.1, 0)
      .rotateZ(Math.PI / 2)
      .translate(0, 0.33, 3.75);
  add(mergeGeometries([L, mirror(L), T, mirror(T)]), white);
  add(fin, orange);
  const cap = wing(0.62, 1.03, 0.92, 0.05, 0.14, 0.04).translate(5.24, 0.13, -0.67);
  add(mergeGeometries([cap, mirror(cap)]), orange);
  // Glass, its frame, seats and the panel
  const dome = new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2)
    .scale(0.53, 0.68, 1.45)
    .translate(0, 0.42, -0.25);
  const glassM = add(dome, glass);
  glassM.renderOrder = 5;
  const shown: THREE.Object3D[] = [glassM];
  const hoop = (z: number, r = 0.017) => {
    const k = Math.sqrt(Math.max(0, 1 - ((z + 0.25) / 1.45) ** 2)),
      c = new THREE.CatmullRomCurve3(
        Array.from({ length: 15 }, (_, i) => {
          const a = (i / 14) * Math.PI;
          return new THREE.Vector3(Math.cos(a) * 0.53 * k, 0.42 + Math.sin(a) * 0.68 * k, z);
        }),
      );
    return new THREE.TubeGeometry(c, 26, r, 7);
  };
  shown.push(
    add(
      mergeGeometries([
        hoop(-0.95),
        hoop(0.45),
        new THREE.TorusGeometry(1, 0.022, 8, 48)
          .rotateX(Math.PI / 2)
          .scale(0.535, 1, 1.46)
          .translate(0, 0.43, -0.25),
      ]),
      dark,
    ),
  );
  const seat = new THREE.BoxGeometry(0.62, 0.75, 0.14).rotateX(0.2).translate(0, 0.42, 0.62),
    panel = new THREE.BoxGeometry(0.86, 0.36, 0.1).rotateX(-0.25).translate(0, 0.45, -1.02),
    hood = new THREE.CylinderGeometry(0.47, 0.47, 0.4, 28, 1, false, -Math.PI / 2, Math.PI)
      .rotateX(Math.PI / 2)
      .scale(1, 0.3, 1)
      .translate(0, 0.665, -1.2);
  shown.push(
    add(
      mergeGeometries([seat, panel, hood].map((q) => (q.index ? q.toNonIndexed() : q))),
      std({ color: 0x191a1d, roughness: 0.92, side: THREE.DoubleSide }),
    ),
  );
  // The propeller
  const hub = new THREE.Group(),
    blades = new THREE.Group();
  hub.position.set(0, 0, -3.0);
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.235, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2)
      .rotateX(-Math.PI / 2)
      .scale(1, 1.1, 1.75),
    orange,
  );
  hub.add(nose);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(
      wing(0.95, 0.17, 0.09, 0.02, 0.12, 0).rotateX(0.7).translate(0.12, 0, -0.1),
      dark,
    );
    b.rotation.z = (i * Math.PI * 2) / 3;
    blades.add(b);
  }
  hub.add(blades);
  g.add(hub);
  const disc = add(
    new THREE.CircleGeometry(1.08, 48).translate(0, 0, -3.12),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { k: { value: 1 } },
      vertexShader:
        'varying vec2 u; void main(){ u=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec2 u; uniform float k; void main(){ float r=length(u); float d=smoothstep(.15,.5,r)*(1.-smoothstep(1.0,1.07,r)); gl_FragColor=vec4(vec3(.09,.09,.10)*k+vec3(.45,.36,.14)*k*smoothstep(.96,1.02,r),(.055+.05*smoothstep(.96,1.02,r))*d); }',
    }),
  );
  disc.renderOrder = 6;
  // Lamps at the tips and the tail
  const lamp = (color: number, p: [number, number, number]) => {
      const m = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glow(),
          color,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          transparent: true,
        }),
      );
      m.position.set(...p);
      m.scale.setScalar(0.5);
      g.add(m);
      return m;
    },
    red = lamp(0xff2a18, [-5.92, 0.24, -0.45]),
    green = lamp(0x28ff62, [5.92, 0.24, -0.45]),
    white2 = lamp(0xffffff, [0, 0.62, 5.12]),
    beacon = lamp(0xff3a22, [0, 1.86, 4.9]);
  const cabin = new PlaneCabin();
  g.add(cabin.flood, cabin.group);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material as THREE.Material).transparent && o.type === 'Mesh')
      o.castShadow = o.receiveShadow = true;
  });
  return {
    group: g,
    cabin,
    eye: cabin.eye,
    tip: new THREE.Vector3(5.9, 0.22, 0.2),
    tick(dt, time, s) {
      hub.rotation.z = time * 41;
      blades.visible = false; // at this speed an eye sees only a soft disc; drawn blades would jump about and flicker
      (disc.material as THREE.ShaderMaterial).uniforms.k.value = 1 - s.night * 0.9;
      const k = 0.25 + s.night * 0.9;
      for (const q of [red, green, white2]) q.scale.setScalar(k * 0.8);
      beacon.scale.setScalar(
        (0.25 + 0.75 * (0.5 + 0.5 * Math.sin(time * 2.4)) ** 3) * (0.15 + 0.45 * s.night),
      ); // a red lamp that swells slowly, no flashes
      for (const q of [red, green, white2, beacon, ...shown]) q.visible = !s.inside;
      cutU.value = s.inside ? 1 : 0;
      cabin.group.visible = s.inside;
      if (s.inside) cabin.tick(dt, s);
      else cabin.flood.intensity = 0;
    },
  };
}
let spot: THREE.Texture | null = null;
function glow() {
  if (spot) return spot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!,
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff');
  r.addColorStop(0.18, 'rgba(255,255,255,.7)');
  r.addColorStop(0.45, 'rgba(255,255,255,.14)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return (spot = new THREE.CanvasTexture(c));
}

/** The white thread that a wing tip draws in damp air. */
export class Trail {
  private n = 160;
  private P = new Float32Array(this.n * 3);
  private K = new Float32Array(this.n);
  private geo = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh;
  private col = { value: 1 };
  constructor() {
    const V = this.n * 2,
      side = new Float32Array(V),
      idx: number[] = [];
    for (let i = 0; i < this.n; i++) {
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      if (i) {
        const a = i * 2;
        idx.push(a - 2, a - 1, a, a - 1, a + 1, a);
      }
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    this.geo.setAttribute('a', new THREE.BufferAttribute(new Float32Array(V), 1));
    this.geo.setAttribute('s', new THREE.BufferAttribute(side, 1));
    this.geo.setAttribute('nx', new THREE.BufferAttribute(new Float32Array(V * 3), 3));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { d: this.col },
        vertexShader:
          'attribute float a,s; attribute vec3 nx; varying float vA,vS; void main(){ vec4 p=modelViewMatrix*vec4(position,1.), q=modelViewMatrix*vec4(nx,1.); vec2 t=normalize(q.xy/-min(q.z,-.1)-p.xy/-min(p.z,-.1)+1e-5); float w=.025+.10*(1.-a*.2)*(-p.z)*.012; p.xy+=vec2(-t.y,t.x)*s*w; vA=a; vS=s; gl_Position=projectionMatrix*p; }',
        fragmentShader:
          'varying float vA,vS; uniform float d; void main(){ gl_FragColor=vec4(vec3(.92,.95,1.)*(.05+.95*d),vA*(1.-vS*vS)*.34); }',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
  }
  /** Adds a point at the tip and moves the older ones back by the way flown. */
  push(tip: THREE.Vector3, move: THREE.Vector3, k: number, dt: number, day: number) {
    this.col.value = day;
    const P = this.P,
      K = this.K,
      n = this.n;
    for (let i = n - 1; i > 0; i--) {
      for (let c = 0; c < 3; c++) P[i * 3 + c] = P[i * 3 - 3 + c] - move.getComponent(c);
      K[i] = K[i - 1] * Math.exp(-dt * 0.9);
    }
    tip.toArray(P, 0);
    K[0] = k;
    const pos = this.geo.attributes.position as THREE.BufferAttribute,
      a = this.geo.attributes.a as THREE.BufferAttribute,
      nx = this.geo.attributes.nx as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      const j = Math.min(n - 1, i + 1);
      for (const e of [0, 1]) {
        pos.setXYZ(i * 2 + e, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
        const g = i === n - 1 ? 2 : 1;
        nx.setXYZ(
          i * 2 + e,
          P[j * 3] * g - (g - 1) * P[(i - 1) * 3],
          P[j * 3 + 1] * g - (g - 1) * P[(i - 1) * 3 + 1],
          P[j * 3 + 2] * g - (g - 1) * P[(i - 1) * 3 + 2],
        );
        a.setX(i * 2 + e, K[i] * (1 - i / n));
      }
    }
    pos.needsUpdate = a.needsUpdate = nx.needsUpdate = true;
  }
}
