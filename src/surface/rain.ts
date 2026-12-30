import * as THREE from 'three';

/** Rain that hangs in the scene: drops near you as thin streaks, sheets of it farther away, and little crowns where it hits the ground. */
export interface Wet {
  amount: number;
  wind: THREE.Vector3;
  light: THREE.Vector3;
  px: number;
}
const DROPS = 7200,
  HITS = 240;
export class Rain {
  readonly group = new THREE.Group();
  private u = {
    uT: { value: 0 },
    uFall: { value: new THREE.Vector3() },
    uV: { value: new THREE.Vector3(0, -9, 0) },
    uC: { value: new THREE.Vector3() },
    uA: { value: 0 },
    uL: { value: new THREE.Vector3(1, 1, 1) },
    uPx: { value: 0.001 },
  };
  private drops: THREE.Mesh;
  private hit: THREE.InstancedBufferAttribute;
  private hits: THREE.Mesh;
  private life = new Float32Array(HITS);
  private next = 0;
  private sheets: THREE.Mesh[] = [];
  /** Height of the ground, or of a roof, where a drop lands. */
  floor: (x: number, z: number) => number = () => 0;
  /** Share of all drops, lower on weak computers. */
  share = 1;
  constructor() {
    const quad = (n: number, name: string, size: number) => {
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute(
          'position',
          new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3),
        );
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size);
        g.setAttribute(name, a);
        g.instanceCount = n;
        return [g, a] as const;
      },
      add = (
        g: THREE.BufferGeometry,
        v: string,
        f: string,
        order: number,
        side: THREE.Side = THREE.DoubleSide,
      ) => {
        const m = new THREE.Mesh(
          g,
          new THREE.ShaderMaterial({
            uniforms: this.u,
            transparent: true,
            depthWrite: false,
            side,
            vertexShader: v,
            fragmentShader: f,
          }),
        );
        m.frustumCulled = false;
        m.renderOrder = order;
        this.group.add(m);
        return m;
      };
    const [g, a] = quad(DROPS, 'a', 4);
    for (let i = 0; i < DROPS * 4; i++) a.array[i] = Math.random();
    this.drops = add(
      g,
      `attribute vec4 a; uniform vec3 uFall,uV,uC; uniform float uPx; varying vec2 vU; varying float vA; void main(){ vec3 B=vec3(22.,13.,22.), sp=uFall*(1.+a.w*.22); vec3 p=mod(a.xyz*B+sp-uC,B)-B*.5; float d=length(p); vec3 ax=normalize(uV); vec3 s=normalize(cross(ax,p)); float w0=.0011+.0010*a.w, w=max(w0,d*uPx*.55); vA=(w0/w)*smoothstep(.35,1.1,d)*smoothstep(10.8,6.5,d); p+=ax*(position.y-.5)*(.16+.22*a.w)+s*position.x*w; vU=vec2(position.x,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p+uC,1.); }`,
      `varying vec2 vU; varying float vA; uniform vec3 uL; uniform float uA; void main(){ float k=(1.-vU.x*vU.x)*smoothstep(0.,.25,vU.y)*smoothstep(1.,.55,vU.y); gl_FragColor=vec4(uL*1.25,k*vA*uA*.95); }`,
      12,
    );
    for (const [R, dense, soft] of [
      [15, 9, 0.12],
      [34, 5, 0.13],
      [80, 2.4, 0.18],
    ]) {
      // sheets of rain, each farther and finer than the one before
      const c = new THREE.CylinderGeometry(R, R, R * 1.5, 48, 1, true);
      this.sheets.push(
        add(
          c,
          `uniform vec3 uC; varying vec3 vL; void main(){ vL=position; gl_Position=projectionMatrix*viewMatrix*vec4(position+uC+vec3(0.,${(R * 0.22).toFixed(1)},0.),1.); }`,
          `varying vec3 vL; uniform vec3 uL,uV; uniform float uT,uA; float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        void main(){ float an=atan(vL.z,vL.x), R=${R.toFixed(1)}; vec2 tg=vec2(-sin(an),cos(an)); float lean=dot(uV.xz,tg)/max(-uV.y,1.); float x=(an*R+vL.y*lean)*${dense.toFixed(1)}, fw=min(fwidth(x),fwidth(abs(an)*R*${dense.toFixed(1)})+fwidth(vL.y*lean)); float s=0.; for(int i=0;i<2;i++){ float q=x*(1.+float(i)*.73)+float(i)*31., c=floor(q), y=(vL.y-uT*uV.y*(1.+.15*h(vec2(c,3.))))*(.42-.12*float(i))+h(vec2(c,7.))*40., r=floor(y), f=y-r; float on=step(.62,h(vec2(c,r))); float e=1.-smoothstep(.10,.5,abs(fract(q)-.5)); s+=on*e*smoothstep(0.,.3,f)*smoothstep(1.,.4,f); }
          s=mix(s,.45,smoothstep(.5,1.6,fw)); float gust=.65+.35*sin(an*3.+uT*.7)*sin(an*5.-uT*.43+2.); float v=smoothstep(-.75,-.30,vL.y/R)*smoothstep(.75,.35,vL.y/R); gl_FragColor=vec4(uL*1.05,s*v*gust*uA*${soft.toFixed(2)}); }`,
          11,
          THREE.BackSide,
        ),
      );
    }
    const [hg, ha] = quad(HITS, 'b', 4);
    this.hit = ha;
    ha.setUsage(THREE.DynamicDrawUsage);
    this.life.fill(9);
    this.hits = add(
      hg,
      `attribute vec4 b; uniform vec3 uC; varying vec2 vU; varying float vT; void main(){ vT=b.w; vec3 p=b.xyz; float s=.045+.05*fract(p.x*17.3); vec3 r=normalize(vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0])); vU=vec2(position.x,position.y); p+=r*position.x*s+vec3(0.,position.y*s*1.25,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      `varying vec2 vU; varying float vT; uniform vec3 uL; uniform float uA; void main(){ if(vT>=1.) discard; float t=vT, a=0.; for(int i=0;i<6;i++){ float f=(float(i)-2.5)/2.5, sp=.75-.35*abs(f); vec2 c=vec2(f*t*.95,sp*t*2.6-2.9*t*t+.03); float d=length((vU-c)*vec2(1.,1.)); a+=smoothstep(.10*(1.-t*.5),.02,d); } float e=length(vec2(vU.x,(vU.y-.02)*4.2)); a+=.55*smoothstep(.12,.0,abs(e-t*.9))*(1.-t); gl_FragColor=vec4(uL*1.35,min(a,1.)*(1.-t)*uA*.62); }`,
      10,
    );
    this.group.visible = false;
  }
  update(dt: number, cam: THREE.Vector3, w: Wet) {
    const on = w.amount > 0.02;
    this.group.visible = on;
    if (!on) return;
    const u = this.u;
    u.uT.value += dt;
    u.uV.value.set(w.wind.x * 0.55, -9.2, w.wind.z * 0.55);
    u.uFall.value.addScaledVector(u.uV.value, dt);
    u.uC.value.copy(cam);
    u.uA.value = Math.min(1, w.amount);
    u.uL.value.copy(w.light);
    u.uPx.value = w.px;
    (this.drops.geometry as THREE.InstancedBufferGeometry).instanceCount = Math.round(
      DROPS * this.share * Math.min(1, 0.15 + w.amount),
    );
    this.sheets[2].visible = this.share > 0.5;
    const A = this.hit.array as Float32Array,
      L = this.life;
    for (let i = 0; i < HITS; i++) {
      if (L[i] < 1) {
        L[i] += dt / 0.24;
        A[i * 4 + 3] = L[i];
      }
    }
    let n = Math.min(26, Math.round(HITS * 3.6 * dt * w.amount * this.share + Math.random()));
    while (n-- > 0) {
      const i = this.next++ % HITS;
      if (L[i] < 1) continue;
      const a = Math.random() * 6.2832,
        r = 0.6 + 8.5 * Math.sqrt(Math.random()),
        x = cam.x + Math.cos(a) * r,
        z = cam.z + Math.sin(a) * r;
      A.set([x, this.floor(x, z) + 0.004, z, 0], i * 4);
      L[i] = 0;
    }
    this.hit.needsUpdate = true;
    this.hits.visible = cam.y - this.floor(cam.x, cam.z) < 14;
  }
}
