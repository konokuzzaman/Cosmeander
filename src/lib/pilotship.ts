import * as THREE from 'three';
import { NOISE } from './glsl';

/** The small rocket that you fly between the planets. About 2 units long, nose towards −z. */
export class PilotShip {
  group = new THREE.Group();
  dust: THREE.LineSegments;
  private flame: THREE.ShaderMaterial;
  private dm: THREE.ShaderMaterial;
  private shift = new THREE.Vector3();
  constructor() {
    const white = new THREE.MeshStandardMaterial({ color: 0xf0f0ec, roughness: 0.4, metalness: 0.1 }),
      dark = new THREE.MeshStandardMaterial({ color: 0x202226, roughness: 0.45, metalness: 0.3 }),
      orange = new THREE.MeshStandardMaterial({ color: 0xe8803c, roughness: 0.5 }),
      steel = new THREE.MeshStandardMaterial({
        color: 0x9aa1aa,
        roughness: 0.3,
        metalness: 0.4,
        side: THREE.DoubleSide,
      }),
      glass = new THREE.MeshStandardMaterial({
        color: 0x0b1a2c,
        roughness: 0.08,
        metalness: 0.4,
        emissive: 0x16324a,
        emissiveIntensity: 0.6,
      });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      this.group.add(o);
      return o;
    };
    const hull = [
      [0.001, -1.25],
      [0.07, -1.2],
      [0.16, -1.05],
      [0.25, -0.8],
      [0.31, -0.45],
      [0.33, 0],
      [0.33, 0.5],
      [0.29, 0.72],
      [0.22, 0.82],
    ].map(([r, z]) => new THREE.Vector2(r, z));
    add(new THREE.LatheGeometry(new THREE.SplineCurve(hull).getPoints(40), 40).rotateX(Math.PI / 2), white);
    add(new THREE.CylinderGeometry(0.336, 0.336, 0.07, 40).rotateX(Math.PI / 2), orange, 0, 0, 0.2);
    add(new THREE.CylinderGeometry(0.334, 0.334, 0.2, 40).rotateX(Math.PI / 2), dark, 0, 0, 0.44);
    add(new THREE.SphereGeometry(0.2, 28, 16).scale(0.8, 0.62, 1.5), glass, 0, 0.17, -0.62);
    add(new THREE.CylinderGeometry(0.12, 0.23, 0.28, 28, 1, true).rotateX(-Math.PI / 2), steel, 0, 0, 0.94);
    const wing = new THREE.Shape([
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.62, 0.42),
      new THREE.Vector2(0.62, 0.66),
      new THREE.Vector2(0, 0.62),
    ]);
    for (let i = 0; i < 3; i++) {
      const g = new THREE.ExtrudeGeometry(wing, {
        depth: 0.035,
        bevelEnabled: true,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        bevelSegments: 2,
      });
      g.translate(0.26, 0.12, -0.018);
      g.rotateX(Math.PI / 2);
      g.rotateZ((i / 3) * Math.PI * 2 + Math.PI / 6 + (i === 1 ? 0 : 0));
      add(g, i === 1 ? orange : white);
      const e = add(new THREE.CapsuleGeometry(0.05, 0.42, 6, 14).rotateX(Math.PI / 2), dark),
        a = (i / 3) * Math.PI * 2 + Math.PI / 6;
      e.position.set(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.66);
    }
    const f = new THREE.CylinderGeometry(0.14, 0.02, 1, 24, 24, true)
      .rotateX(-Math.PI / 2)
      .translate(0, 0, 0.5);
    this.flame = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uTime: { value: 0 } },
      vertexShader: `uniform float uK; varying float vZ; varying vec3 vN,vP; void main(){ vZ=position.z; vec3 p=position; p.xy*=1.+sin(p.z*9.)*.12; p.z*=.35+2.1*uK; vN=normalMatrix*vec3(normalize(position.xy+1e-4),0.); vec4 q=modelViewMatrix*vec4(p,1.); vP=q.xyz; gl_Position=projectionMatrix*q; }`,
      fragmentShader: `uniform float uK,uTime; varying float vZ; varying vec3 vN,vP; ${NOISE} void main(){ float f=pow(abs(dot(normalize(vN),normalize(vP))),1.3); float n=.75+.5*gnoise(vec3(vZ*5.-uTime*14.,uTime*2.,1.)); vec3 c=mix(vec3(.75,.88,1.),mix(vec3(.30,.55,1.),vec3(1.,.45,.15),vZ),smoothstep(0.,.45,vZ)); gl_FragColor=vec4(c*f*n*pow(1.-vZ,1.4)*(.15+uK)*5.,1.); }`,
    });
    const fl = add(f, this.flame, 0, 0, 1.06);
    fl.frustumCulled = false;
    const n = 420,
      P = new Float32Array(n * 6),
      E = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const x = Math.random(),
        y = Math.random(),
        z = Math.random();
      P.set([x, y, z, x, y, z], i * 6);
      E[i * 2 + 1] = 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('e', new THREE.BufferAttribute(E, 1));
    this.dm = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uS: { value: this.shift },
        uD: { value: new THREE.Vector3() },
        uR: { value: 1 },
        uK: { value: 0 },
      },
      vertexShader: `attribute float e; uniform vec3 uS,uD; uniform float uR,uK; varying float vA; void main(){ vec3 p=(fract(position-uS)-.5)*2.*uR; float l=length(p)/uR; p+=uD*e; vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; vA=(1.-e*.8)*smoothstep(1.,.5,l)*smoothstep(.04,.14,l)*uK; }`,
      fragmentShader: `varying float vA; void main(){ gl_FragColor=vec4(vec3(.75,.86,1.)*vA,1.); }`,
    });
    this.dust = new THREE.LineSegments(g, this.dm);
    this.dust.frustumCulled = false;
    this.dust.visible = false;
    this.group.visible = false;
  }
  set(power: number, time: number, speed: number, warp: number) {
    this.flame.uniforms.uK.value += (power - this.flame.uniforms.uK.value) * 0.12;
    this.flame.uniforms.uTime.value = time;
    const s = this.group.scale.x,
      R = 46 * s,
      d = new THREE.Vector3(0, 0, -1).applyQuaternion(this.group.quaternion),
      v = Math.min(speed, 95);
    this.shift.addScaledVector(d, ((v / 60) * s) / (2 * R));
    this.shift.set(this.shift.x % 1, this.shift.y % 1, this.shift.z % 1);
    this.dm.uniforms.uR.value = R;
    this.dm.uniforms.uD.value.copy(d).multiplyScalar(s * (0.05 + v * 0.02 + warp * 16));
    this.dm.uniforms.uK.value = Math.min(0.9, 0.12 + v * 0.02);
  }
}

/** The same rocket standing on its legs, 13 m tall. Origin on the ground, nose up. */
export const LANDED = { scale: 5.6, foot: 1.34, eye: 11.2 };
export function landedShip(patch: (m: THREE.Material) => void) {
  const g = new THREE.Group(),
    q = new PilotShip().group,
    steel = new THREE.MeshStandardMaterial({ color: 0x9aa1aa, roughness: 0.35, metalness: 0.5 }),
    dark = new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.6 });
  q.visible = true;
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, a.distanceTo(b), 14), m);
    o.position.copy(a).add(b).multiplyScalar(0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    q.add(o);
  };
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6 + Math.PI / 3,
      c = Math.cos(a),
      s = Math.sin(a),
      P = (r: number, z: number) => new THREE.Vector3(c * r, s * r, z);
    rod(P(0.29, 0.42), P(0.66, 1.28), 0.022, steel);
    rod(P(0.27, 0.74), P(0.6, 1.14), 0.014, dark);
    const f = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 0.04, 24).rotateX(-Math.PI / 2), steel);
    f.position.copy(P(0.665, 1.31));
    q.add(f);
  }
  for (const x of [-0.045, 0.045])
    rod(new THREE.Vector3(x, 0.36, -0.42), new THREE.Vector3(x, 0.52, 1.32), 0.006, steel);
  for (let i = 0; i < 22; i++) {
    const t = (i + 0.5) / 22;
    rod(
      new THREE.Vector3(-0.045, 0.36 + 0.16 * t, -0.42 + 1.74 * t),
      new THREE.Vector3(0.045, 0.36 + 0.16 * t, -0.42 + 1.74 * t),
      0.005,
      steel,
    );
  }
  const done = new Set<THREE.Material>();
  const flames: THREE.Object3D[] = [];
  q.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.material instanceof THREE.ShaderMaterial) flames.push(o);
    else {
      o.castShadow = o.receiveShadow = true;
      const m = o.material as THREE.MeshStandardMaterial;
      if (!done.has(m)) {
        done.add(m);
        m.color.multiplyScalar(0.6);
        patch(m);
      }
    }
  });
  for (const f of flames) f.removeFromParent();
  q.rotation.x = Math.PI / 2;
  q.scale.setScalar(LANDED.scale);
  q.position.y = LANDED.foot * LANDED.scale;
  g.add(q);
  return g;
}
