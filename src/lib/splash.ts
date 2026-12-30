import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** The cabin on its three parachutes, from high above the clouds into the sea. Lengths in metres; the cabin hangs at the origin. */
export class Splash {
  group = new THREE.Group();
  h = 5200;
  t = 0;
  wet = -1;
  cam = new THREE.Quaternion();
  rig = V();
  q = new THREE.Quaternion();
  vy = 0;
  yaw = 0;
  pitch = 0;
  private look = { x: 0.6, y: 0.1 };
  private goal = { x: 0.6, y: 0.1 };
  private chutes: THREE.Group[] = [];
  private u = { uT: { value: 0 }, uSea: { value: -1e4 }, uOpen: { value: 0 } };
  private spray: THREE.Points;
  private foam: THREE.Mesh;
  private lines: THREE.LineSegments;
  private dist = 26;
  inside = false;
  onWet: () => void = () => {};
  onOpen: () => void = () => {};
  private opened = false;
  private ball: THREE.Group[] = [];
  constructor() {
    const cut = (m: THREE.MeshStandardMaterial) => {
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uSea: this.u.uSea });
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying float vWy;')
          .replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nvWy=(modelMatrix*vec4(transformed,1.)).y;',
          );
        s.fragmentShader = s.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vWy; uniform float uSea;')
          .replace('void main() {', 'void main() { if(vWy<uSea) discard;');
      };
      return m;
    };
    // The cabin: a blunt cone, scorched from below, with silver tiles above
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const g = c.getContext('2d')!;
    g.fillStyle = '#c9c5bb';
    g.fillRect(0, 0, 1024, 512);
    for (let y = 0; y < 16; y++)
      for (let x = 0; x < 48; x++) {
        const k = 176 + Math.random() * 40;
        g.fillStyle = `rgb(${k},${k - 4},${k - 12})`;
        g.fillRect(x * 21.33 + 1, y * 32 + 1, 19.5, 30);
      }
    for (const [x, y, w] of [
      [130, 160, 60],
      [390, 160, 60],
      [642, 160, 60],
      [898, 160, 60],
    ]) {
      g.fillStyle = '#6d6a63';
      g.beginPath();
      g.roundRect(x - 6, y - 6, w + 12, 82, 16);
      g.fill();
      g.fillStyle = '#0a0d12';
      g.beginPath();
      g.roundRect(x, y, w, 70, 12);
      g.fill();
    }
    const s = g.createLinearGradient(0, 512, 0, 90);
    s.addColorStop(0, 'rgba(24,16,10,.96)');
    s.addColorStop(0.35, 'rgba(70,46,28,.66)');
    s.addColorStop(1, 'rgba(90,66,46,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 1024,
        l = 80 + Math.random() * 330;
      const q = g.createLinearGradient(0, 512, 0, 512 - l);
      q.addColorStop(0, `rgba(18,11,7,${0.25 + Math.random() * 0.3})`);
      q.addColorStop(1, 'rgba(18,11,7,0)');
      g.fillStyle = q;
      g.fillRect(x, 512 - l, 2 + Math.random() * 9, l);
    }
    const skin = new THREE.CanvasTexture(c);
    skin.colorSpace = THREE.SRGBColorSpace;
    skin.anisotropy = 8;
    const body = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 2.48, 2.9, 96, 1, true),
      cut(
        new THREE.MeshStandardMaterial({
          map: skin,
          roughness: 0.5,
          metalness: 0.35,
          side: THREE.DoubleSide,
        }),
      ),
    );
    cone.position.y = 1.75;
    const dark = cut(new THREE.MeshStandardMaterial({ color: 0x1c1410, roughness: 0.95 })),
      steel = cut(new THREE.MeshStandardMaterial({ color: 0x8f8d88, roughness: 0.45, metalness: 0.5 }));
    const shield = new THREE.Mesh(
        new THREE.LatheGeometry(
          [
            [0, -0.42],
            [0.8, -0.38],
            [1.6, -0.22],
            [2.25, 0.02],
            [2.5, 0.2],
            [2.48, 0.32],
          ].map(([x, y]) => new THREE.Vector2(x, y)),
          96,
        ),
        dark,
      ),
      top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.95, 0.55, 48), steel),
      cap = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 10, 40).rotateX(Math.PI / 2), steel);
    top.position.y = 3.45;
    cap.position.y = 3.74;
    body.add(cone, shield, top, cap);
    this.group.add(body);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Group(),
        a = (i / 3) * 6.283 + 0.6,
        m = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 32, 20),
          cut(new THREE.MeshStandardMaterial({ color: 0xe8762c, roughness: 0.6 })),
        );
      b.add(m);
      b.position.set(Math.cos(a) * 0.95, 3.9, Math.sin(a) * 0.95);
      b.scale.setScalar(0.001);
      body.add(b);
      this.ball.push(b);
    }
    // Three parachutes, each 35 metres wide, sewn from rings of cloth in orange and white
    const N = 80,
      R = 17,
      P: number[] = [],
      K: number[] = [],
      I: number[] = [],
      rows = 26;
    for (let j = 0; j <= rows; j++) {
      const f = j / rows,
        a = 0.1 + f * 1.36;
      for (let i = 0; i <= N; i++) {
        const b = (i / N) * 6.28318,
          gore = 1 - 0.045 * Math.abs(Math.sin(b * 20)) * f;
        P.push(
          Math.sin(a) * R * Math.cos(b) * gore,
          Math.cos(a) * R * 0.74,
          Math.sin(a) * R * Math.sin(b) * gore,
        );
        K.push(f, i / N);
        if (j && i) {
          const o = j * (N + 1) + i;
          I.push(o - N - 2, o - 1, o - N - 1, o - N - 1, o - 1, o);
        }
      }
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    cg.setAttribute('uv', new THREE.Float32BufferAttribute(K, 2));
    cg.setIndex(I);
    cg.computeVertexNormals();
    const silk = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.85 });
    silk.onBeforeCompile = (s2) => {
      Object.assign(s2.uniforms, { uT: this.u.uT });
      s2.vertexShader = s2.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uT; varying vec2 vK;')
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nvK=uv; float w=sin(uv.y*37.7+uT*2.3)*.35+sin(uv.y*12.6-uT*1.4)*.5; transformed.xz*=1.+w*.045*uv.x*uv.x; transformed.y+=w*.5*uv.x*uv.x;',
        );
      s2.fragmentShader = s2.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vK;')
        .replace(
          '#include <color_fragment>',
          '#include <color_fragment>\n float gr=floor(vK.y*40.); float band=step(.62,vK.x)*step(vK.x,.88); vec3 or=vec3(.86,.25,.05), wh=vec3(.90,.88,.84); diffuseColor.rgb=mix(or,wh,mod(floor(gr/2.),2.)*(1.-band)+band*step(.5,mod(floor(gr/4.),2.))*.0+band*.0); float seam=smoothstep(.06,.0,abs(fract(vK.y*40.)-.5)-.42)+smoothstep(.10,.0,abs(fract(vK.x*13.)-.5)-.40)*.6; diffuseColor.rgb*=.80+.20*min(seam,1.); if(vK.x>.40&&vK.x<.425) discard;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          '#include <emissivemap_fragment>\n totalEmissiveRadiance+=diffuseColor.rgb*.16;',
        );
    };
    for (let i = 0; i < 3; i++) {
      const q = new THREE.Group();
      q.add(new THREE.Mesh(cg, silk));
      this.group.add(q);
      this.chutes.push(q);
    }
    const L = new THREE.BufferGeometry();
    L.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 20 * 6), 3));
    this.lines = new THREE.LineSegments(
      L,
      new THREE.LineBasicMaterial({ color: 0xcfc8ba, transparent: true, opacity: 0.55 }),
    );
    this.lines.frustumCulled = false;
    this.group.add(this.lines);
    const n = 2600,
      A = new Float32Array(n * 3).map(() => Math.random()),
      pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(A, 3));
    this.spray = new THREE.Points(
      pg,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.u, uA: { value: -1 }, uH: { value: 800 }, uL: { value: 1 } },
        vertexShader:
          'uniform float uA,uSea,uH; varying float vA; void main(){ float a=position.x*6.283, v=5.+13.*position.y*position.y, up=(6.+17.*position.z*(1.-position.y*.6)); float t=uA; vec3 p=vec3(cos(a),0.,sin(a))*(2.3+v*.62*t*exp(-t*.25)); p.y=uSea+up*t-4.9*t*t; vA=step(0.,t)*step(uSea-.2,p.y)*smoothstep(4.2,1.,t)*(.25+.5*position.z); vec4 q=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=clamp(uH*(.05+.22*t*(.4+position.z))/-q.z,1.,60.); }',
        fragmentShader:
          'varying float vA; uniform float uL; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=vA*smoothstep(1.,.1,r)*.5; if(a<.004) discard; gl_FragColor=vec4(vec3(.92,.96,1.)*uL,a); }',
      }),
    );
    this.spray.frustumCulled = false;
    this.group.add(this.spray);
    this.foam = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 26, 96, 12).rotateX(-Math.PI / 2),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { ...this.u, uA: { value: -1 }, uL: { value: 1 } },
        vertexShader:
          'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader:
          'varying vec2 p; uniform float uA,uT,uL; float h(vec2 q){ return fract(sin(dot(q,vec2(12.98,78.23)))*43758.5); } float n(vec2 q){ vec2 i=floor(q),f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); } void main(){ if(uA<0.) discard; float r=length(p); float ring=exp(-pow((r-2.3-uA*3.4)*.55,2.))*exp(-uA*.5)*1.2; float near=smoothstep(3.6,2.3,r)*.55; float slick=smoothstep(4.+min(uA*2.4,14.),2.,r)*exp(-uA*.10)*.8; float q=n(p*1.3+uT*.15)*.45+n(p*3.7-uT*.2)*.3+n(p*11.+uT*.3)*.25; slick*=.55; float a=clamp((ring+near+slick)*smoothstep(.34,.72,q+.25*ring),0.,.9)*smoothstep(26.,16.,r); gl_FragColor=vec4(vec3(.90,.95,.97)*uL,a); }',
      }),
    );
    this.foam.frustumCulled = false;
    this.group.add(this.foam);
  }
  drag(dx: number, dy: number) {
    this.goal.x -= dx * 0.005;
    this.goal.y = clamp(this.goal.y + dy * 0.004, -0.75, 1.2);
  }
  wheel(d: number) {
    this.dist = clamp(this.dist * Math.exp(d * 0.001), 9, 120);
  }
  start() {
    this.h = 5200;
    this.t = 0;
    this.wet = -1;
    this.opened = false;
    this.goal = { x: 0.6, y: 0.16 };
    this.look = { ...this.goal };
    this.dist = 72;
  }
  skip() {
    if (this.h > 160) this.h = 160;
  }
  /** `sea` waves lift the cabin once it swims. `light` is how bright the day is. */
  tick(dt: number, time: number, light: number) {
    this.t += dt;
    const open = smoothstep(this.t, 1.2, 4.6);
    if (this.t > 1.2 && !this.opened) {
      this.opened = true;
      this.onOpen();
    }
    const slow = 9.5,
      want =
        this.wet >= 0 ? 0 : lerp(210, this.h > 900 ? 118 : this.h > 260 ? 62 : slow + this.h * 0.1, open);
    this.vy += (want - this.vy) * (1 - Math.exp(-dt * 1.4));
    this.h = Math.max(0, this.h - this.vy * dt);
    if (this.h <= 0.05 && this.wet < 0) {
      this.wet = 0;
      this.onWet();
    }
    if (this.wet >= 0) this.wet += dt;
    const w = this.wet,
      bob =
        w < 0
          ? 0
          : 0.55 * Math.sin(time * 0.95) +
            0.25 * Math.sin(time * 1.7 + 1) -
            2.6 * Math.exp(-w * 1.1) * Math.cos(w * 2.1),
      sw = w < 0 ? 1 : 0;
    this.u.uT.value = time;
    const sea = w < 0 ? -this.h - 0.4 : 0.72 - bob;
    this.u.uSea.value = this.h > 60 ? -1e4 : sea;
    this.q.setFromEuler(
      new THREE.Euler(
        sw * 0.1 * Math.sin(time * 0.62) +
          (w >= 0 ? 0.12 * Math.sin(time * 0.9) + 0.35 * Math.exp(-w * 0.8) * Math.sin(w * 3) : 0),
        time * 0.05 * sw,
        sw * 0.12 * Math.sin(time * 0.47 + 1) + (w >= 0 ? 0.1 * Math.sin(time * 1.1 + 2) : 0),
        'XYZ',
      ),
    );
    const body = this.group.children[0];
    body.quaternion.copy(this.q);
    this.ball.forEach((b) => b.scale.setScalar(Math.max(0.001, smoothstep(w, 2.5, 4))));
    const drop = w < 0 ? 0 : smoothstep(w, 0.6, 5.5),
      a = this.lines.geometry.attributes.position as THREE.BufferAttribute;
    let k = 0;
    const hook = V(0, 3.7, 0).applyQuaternion(this.q);
    this.chutes.forEach((c, i) => {
      const b = (i / 3) * 6.283 + time * 0.03,
        sway = 0.1 * Math.sin(time * 0.6 + i * 2),
        up = lerp(20, 47, open),
        out = 15.5 * open;
      c.position.set(
        Math.cos(b) * (out + drop * 22) + drop * 34,
        lerp(up, sea + 0.4, drop ** 1.5),
        Math.sin(b) * (out + drop * 22) + drop * 8,
      );
      c.scale.set(
        lerp(0.07, 1, open) * (1 + 0.03 * Math.sin(time * 2.2 + i)),
        lerp(1.3, 1, open) * (1 - drop * 0.96),
        lerp(0.07, 1, open) * (1 + 0.03 * Math.sin(time * 2.2 + i)),
      );
      c.rotation.set(0, 0, 0);
      c.quaternion.setFromUnitVectors(
        V(0, 1, 0),
        V(c.position.x - drop * 34, 42, c.position.z)
          .normalize()
          .lerp(V(0, 1, 0), drop)
          .normalize(),
      );
      c.rotateY(sway);
      c.updateMatrixWorld();
      for (let j = 0; j < 20; j++) {
        const g = (j / 20) * 6.283,
          v = V(Math.cos(g) * 16.9, 1.35, Math.sin(g) * 16.9).applyMatrix4(c.matrix);
        a.setXYZ(k++, hook.x, hook.y, hook.z);
        a.setXYZ(k++, v.x, v.y, v.z);
      }
    });
    a.needsUpdate = true;
    this.lines.visible = w < 1.2;
    const m = this.spray.material as THREE.ShaderMaterial,
      f = this.foam.material as THREE.ShaderMaterial;
    m.uniforms.uA.value = w;
    f.uniforms.uA.value = w;
    m.uniforms.uL.value = f.uniforms.uL.value = 0.12 + light;
    m.uniforms.uH.value = innerHeight;
    this.foam.position.y = sea + 0.02;
    this.foam.visible = w >= 0;
    // The eye circles the cabin. High up it looks at the clouds below, near the sea it stays above the waves.
    const e = 1 - Math.exp(-dt * 5);
    this.look.x += (this.goal.x - this.look.x) * e;
    this.look.y += (this.goal.y - this.look.y) * e;
    this.goal.x += dt * 0.035;
    const near = smoothstep(240 - this.h, 0, 220),
      D = this.dist * lerp(1, 0.42, near) + (w >= 0 ? -8 * smoothstep(w, 2, 8) : 0),
      c = Math.cos(this.look.y);
    this.rig.set(Math.sin(this.look.x) * c * D, Math.sin(this.look.y) * D + 3, Math.cos(this.look.x) * c * D);
    const low = -this.h + 2.2;
    if (this.h < 60) this.rig.y = Math.max(this.rig.y, low);
    const aim = V(0, lerp(lerp(27, 10, near), 2.4, w < 0 ? 0 : smoothstep(w, 0.5, 5)), 0);
    this.cam.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.rig, aim, V(0, 1, 0)));
  }
}
