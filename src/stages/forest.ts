import * as THREE from 'three';

type V = [number, number, number];
interface Plot {
  x: number;
  y: number;
  key: string;
  c: V;
  g: THREE.InstancedBufferGeometry | null;
  draw: THREE.Mesh | null;
  state: 0 | 1 | 2 | 3;
  seen: number;
  age: number;
  h: number;
}
const Z = 16,
  PI = Math.PI,
  clamp = THREE.MathUtils.clamp;
const VERT = /* glsl */ `attribute vec4 at4; attribute vec4 col; attribute float lo; uniform vec3 uUp; uniform float uEx,uGrow; varying vec3 vN,vV,vC,vQ; varying float vT; void main(){ vec3 e=normalize(cross(vec3(0.,1.,0.),uUp)), n=cross(uUp,e); float r=at4.w, a=col.a*6.28; vec3 q=position; q.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xz; q*=1.+.16*sin(q.x*5.+a*3.)*sin(q.z*4.+a*7.); float tall=.85+.75*fract(col.a*7.3); vec3 o=e*q.x+uUp*(q.y+.86)*tall-n*q.z; vN=normalize(e*q.x+uUp*(q.y+.25)-n*q.z); vT=q.y*.5+.5; vQ=q+at4.xyz*0.+col.a*37.; vC=col.rgb; vec3 p=at4.xyz+uUp*(lo*uEx/6371000.)+o*r*uGrow; vec4 w=modelMatrix*vec4(p,1.); vV=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const FRAG = /* glsl */ `uniform vec3 uSun,uUp,uAir,uHaze; uniform float uAlt,uTone; varying vec3 vN,vV,vC,vQ; varying float vT; float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float vn(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){ vec3 n=normalize(vN); float near=smoothstep(.0009,.0001,length(vV)), a=vn(vQ*3.4), b=vn(vQ*9.), rim=abs(dot(n,normalize(vV))); if(near>.02&&rim<.62*(a*.55+b*.45)*near) discard; n=normalize(n+(vec3(vn(vQ*4.+9.),vn(vQ*4.+19.),vn(vQ*4.+29.))-.5)*1.5*near); float mu=dot(uUp,uSun), day=smoothstep(-.10,.14,mu), s=max(dot(n,uSun)*.75+.25,0.); vec3 c=pow(vC,vec3(2.2))*uTone*(.24+.82*s)*mix(.40,1.08,smoothstep(.05,.85,vT))*mix(1.,.45+1.05*(a*.6+b*.4),near); c*=.04+.96*day; float km=length(vV)*6371.; float hz=1.-exp(-pow(km/(55.+uAlt*7.),1.25)); c=mix(c,uHaze*(.06+.94*day)*vec3(.86,.93,1.),clamp(hz*exp(-uAlt/28.)*.92,0.,.95)); gl_FragColor=vec4(c,1.); }`;

/** A place on the round Earth, raised by its height in metres. */
export const lifted = (c: V, m: number): V => {
  const k = 1 + m / 6371000;
  return [c[0] * k, c[1] * k, c[2] * k];
};
/** Trees in 3D. Nobody has a list of all trees, so they are found in the satellite picture itself: dark, green and rough means a crown. */
export class Forest {
  on = true;
  limit = 12;
  group = new THREE.Group();
  drawn = 0;
  private plots = new Map<string, Plot>();
  private busy = 0;
  private frame = 0;
  private crown: THREE.BufferGeometry;
  private cv = document.createElement('canvas');
  constructor(
    private u: Record<string, { value: unknown }>,
    private grab: (url: string) => Promise<ImageBitmap | null>,
    private img: (z: number, x: number, y: number) => string,
    private ground: (z: number, x: number, y: number) => Promise<Float32Array | null>,
    private pick: (H: Float32Array, x: number, y: number) => number,
  ) {
    this.crown = new THREE.SphereGeometry(1, 7, 5);
    this.cv.width = this.cv.height = 256;
  }
  private async build(p: Plot) {
    p.state = 1;
    this.busy++;
    try {
      const [b, H] = await Promise.all([
        this.grab(this.img(Z, p.x, p.y)),
        this.ground(13, p.x >> 3, p.y >> 3),
      ]);
      if (!b) {
        p.state = 3;
        return;
      }
      const q = this.cv.getContext('2d', { willReadFrequently: true })!;
      q.drawImage(b, 0, 0, 256, 256);
      b.close();
      const D = q.getImageData(0, 0, 256, 256).data;
      p.state = 2;
      if (!this.plots.has(p.key)) return;
      const L = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) L[i] = 0.3 * D[i * 4] + 0.55 * D[i * 4 + 1] + 0.15 * D[i * 4 + 2];
      const n2 = 2 ** Z,
        lat = (v: number) => Math.atan(Math.sinh(PI * (1 - (2 * v) / n2))),
        la0 = lat(p.y + 0.5),
        c = Math.cos(la0),
        lo0 = ((p.x + 0.5) / n2) * 2 * PI - PI,
        up: V = [c * Math.sin(lo0), Math.sin(la0), c * Math.cos(lo0)];
      p.c = up;
      const m = ((2 * PI) / n2 / 256) * c,
        metre = 1 / 6371000,
        px = m / metre,
        step = Math.max(2.6, 6.4 / px),
        P: number[] = [],
        C: number[] = [],
        E: number[] = [];
      const e: V = [Math.cos(lo0), 0, -Math.sin(lo0)],
        no: V = [-Math.sin(la0) * Math.sin(lo0), c, -Math.sin(la0) * Math.cos(lo0)];
      let s = (p.x * 73856093) ^ (p.y * 19349663);
      const rnd = () => {
        s = Math.imul(s ^ (s >>> 15), 2246822519);
        s = Math.imul(s ^ (s >>> 13), 3266489917);
        return ((s ^= s >>> 16) >>> 0) / 4294967296;
      };
      const found: [number, number, number][] = [];
      for (let y = step; y < 254; y += step)
        for (let x = step; x < 254; x += step) {
          const X = clamp(Math.round(x + (rnd() - 0.5) * step), 2, 253),
            Y = clamp(Math.round(y + (rnd() - 0.5) * step), 2, 253),
            i = Y * 256 + X,
            r = D[i * 4],
            g = D[i * 4 + 1],
            bl = D[i * 4 + 2];
          if (g < r * 1.02 || g < bl * 1.06 || L[i] > 104 || L[i] < 12) continue;
          let mn = 255,
            mx = 0;
          for (let v = -2; v < 3; v += 2)
            for (let w = -2; w < 3; w += 2) {
              const k = L[i + v * 256 + w];
              mn = Math.min(mn, k);
              mx = Math.max(mx, k);
            }
          if (mx - mn < 9 + L[i] * 0.1) continue;
          found.push([X, Y, i]);
        }
      const MAX = 2400,
        keep = Math.min(1, MAX / Math.max(1, found.length));
      for (const [X, Y, i] of found) {
        if (rnd() > keep) continue;
        const dx = (X + rnd() - 128.5) * m,
          dy = -(Y + rnd() - 128.5) * m,
          r = (2.1 + 2.3 * rnd() ** 1.5) * Math.min(1.5, 1 / Math.sqrt(keep)),
          k = 1.18 + rnd() * 0.35;
        P.push(e[0] * dx + no[0] * dy, e[1] * dx + no[1] * dy, e[2] * dx + no[2] * dy, r * metre);
        C.push(
          Math.min(1, (D[i * 4] / 255) * k),
          Math.min(1, (D[i * 4 + 1] / 255) * k),
          Math.min(1, (D[i * 4 + 2] / 255) * k),
          rnd(),
        );
        E.push(H ? this.pick(H, ((p.x & 7) + X / 256) * 32, ((p.y & 7) + Y / 256) * 32) : 0);
      }
      if (E.length < 6) return;
      const g = new THREE.InstancedBufferGeometry();
      g.index = this.crown.index;
      g.setAttribute('position', this.crown.getAttribute('position'));
      g.setAttribute('at4', new THREE.InstancedBufferAttribute(new Float32Array(P), 4));
      g.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(C), 4));
      g.setAttribute('lo', new THREE.InstancedBufferAttribute(new Float32Array(E), 1));
      g.instanceCount = E.length;
      p.h = E.reduce((a, b) => a + b, 0) / E.length;
      p.g = g;
      p.draw = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          vertexShader: VERT,
          fragmentShader: FRAG,
          uniforms: { ...this.u, uUp: { value: new THREE.Vector3(...up) }, uGrow: { value: 0 } },
        }),
      );
      p.draw.frustumCulled = false;
      p.age = 0;
      this.group.add(p.draw);
    } finally {
      this.busy--;
    }
  }
  private drop(p: Plot) {
    if (p.draw) {
      this.group.remove(p.draw);
      p.g!.deleteAttribute('position');
      p.g!.index = null;
      p.g!.dispose();
      (p.draw.material as THREE.Material).dispose();
    }
    this.plots.delete(p.key);
  }
  clear() {
    for (const p of [...this.plots.values()]) this.drop(p);
  }
  /** X and Y are the place we look at, as parts of the whole map. */
  update(dt: number, X: number, Y: number, cam: V, km: number, see: (c: V, r: number) => boolean) {
    this.frame++;
    const show = this.on && this.limit > 0 && km < 6;
    this.group.visible = show;
    if (!show) {
      if (km > 25 && this.plots.size) this.clear();
      return;
    }
    if (this.frame % 8 === 3) {
      const S = 2 ** Z,
        cx = X * S,
        cy = Y * S,
        L: [number, number, number][] = [],
        r = 3;
      for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++)
        for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++)
          L.push([x, y, Math.hypot(x + 0.5 - cx, y + 0.5 - cy)]);
      L.sort((a, b) => a[2] - b[2]);
      for (const [x, y] of L.slice(0, this.limit)) {
        const k = `${x}/${y}`;
        let p = this.plots.get(k);
        if (!p) {
          p = { x, y, key: k, c: [0, 0, 0], g: null, draw: null, state: 0, seen: 0, age: 0, h: 0 };
          this.plots.set(k, p);
        }
        p.seen = this.frame;
        if (p.state === 0 && this.busy < 2) void this.build(p);
      }
      if (this.plots.size > this.limit + 6)
        for (const p of [...this.plots.values()]
          .filter((q) => q.state !== 1 && q.seen < this.frame - 90)
          .slice(0, this.plots.size - this.limit - 6))
          this.drop(p);
    }
    this.drawn = 0;
    for (const p of this.plots.values())
      if (p.draw) {
        p.draw.visible = see(lifted(p.c, p.h * (this.u.uEx.value as number)), 0.00011);
        if (!p.draw.visible) continue;
        this.drawn++;
        p.draw.position.set(p.c[0] - cam[0], p.c[1] - cam[1], p.c[2] - cam[2]);
        p.age = Math.min(1, p.age + dt * 0.8);
        (p.draw.material as THREE.ShaderMaterial).uniforms.uGrow.value = 1 - (1 - p.age) ** 3;
      }
  }
}
