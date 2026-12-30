import * as THREE from 'three';
import type { Stage } from '../lib/pipeline';
import { noiseVolume } from '../lib/noisevolume';
import { Sky } from '../lib/sky';
import { GroundPics, PICS_GLSL } from '../lib/groundpics';
import {
  KINDS,
  WORLD,
  newest,
  paint,
  station,
  sunAt,
  viewById,
  type Box,
  type Happening,
  type Kind,
  type Sheet,
  type View,
} from '../lib/earthnow';

const RAD = Math.PI / 180,
  PI = Math.PI,
  clamp = THREE.MathUtils.clamp,
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)),
  smooth = THREE.MathUtils.smoothstep;
/** Turns a place on Earth into a point in front of us, on the globe or on the flat map, and anywhere between the two. */
const PLACE = /* glsl */ `uniform vec2 uAt; uniform float uFlat;
vec3 place(float u,float la,float r){ float c=cos(la); vec3 s=vec3(c*sin(u),sin(la),c*cos(u)); float a=cos(uAt.x), b=sin(uAt.x); s=vec3(s.x,s.y*a-s.z*b,s.y*b+s.z*a)*r; vec3 f=vec3(u,la-uAt.x,r); return mix(s,f,uFlat); }
float rel(float lo){ return mod(lo-uAt.y+3.14159265,6.2831853)-3.14159265; }`;
let borders: Promise<ArrayBuffer> | null = null;
export interface Shown {
  view: View;
  time: number;
  loading: boolean;
  missing: number;
  ok: boolean;
}
export interface Spot {
  x: number;
  y: number;
  on: boolean;
}

/** Earth as public satellites see it now, with everything that is happening on it. */
export class Watch implements Stage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1, 0.002, 60);
  exposure = 1;
  bloom = 0.22;
  tone = 0.35;
  overlay = null;
  lat = 18 * RAD;
  lon = 90 * RAD;
  h = 2.3;
  private go: { lat: number; lon: number; h: number } | null = null;
  private vLat = 0;
  private vLon = 0;
  private hGo = 2.3;
  flat = 0;
  flatGo = 0;
  private tilt = 0;
  tiltGo = 0;
  private lastDrag = 0;
  view: View = viewById('live');
  times: number[] = [];
  index = 0;
  playing = false;
  private playT = 0;
  night = false;
  lines = true;
  names = false;
  wide = 2048;
  px = 1;
  onChange: () => void = () => {};
  onStation: () => void = () => {};
  shown: Shown = { view: this.view, time: 0, loading: false, missing: 0, ok: false };
  list: Happening[] = [];
  hidden = new Set<Kind>(['fire', 'ice']);
  picked: Happening | null = null;
  iss: { lat: number; lon: number; km: number; kmh: number; light: boolean } | null = null;
  follow = false;
  private issAt = 0;
  private issV = { lat: 0, lon: 0 };
  private issT = 0;
  private sky = new Sky();
  private ready = false;
  private ask = 0;
  private made = new Map<string, { s: Sheet; a: THREE.Texture | null; c: THREE.Texture | null }>();
  private patchKey = '';
  private still = 0;
  private patchOf: Box | null = null;
  private lineAsk = '';
  private blank = (() => {
    const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    t.needsUpdate = true;
    return t;
  })();
  private u = {
    uAt: { value: new THREE.Vector2(18 * RAD, 90 * RAD) },
    uFlat: { value: 0 },
    uTime: { value: 0 },
    uPx: { value: 1 },
    tNz: { value: null as THREE.Texture | null },
    uCamZ: { value: 3 },
    tBase: { value: null as THREE.Texture | null },
    tAux: { value: null as THREE.Texture | null },
    tA: { value: this.blank as THREE.Texture },
    tB: { value: this.blank as THREE.Texture },
    cA: { value: this.blank as THREE.Texture },
    cB: { value: this.blank as THREE.Texture },
    uX: { value: 1 },
    tP: { value: this.blank as THREE.Texture },
    cP: { value: this.blank as THREE.Texture },
    uBox: { value: new THREE.Vector4() },
    uP: { value: 0 },
    tL: { value: this.blank as THREE.Texture },
    tLP: { value: this.blank as THREE.Texture },
    uLB: { value: new THREE.Vector4() },
    uL: { value: new THREE.Vector2(0, 0) },
    uSun: { value: new THREE.Vector3(1, 0, 0) },
    uNight: { value: 1 },
    uDark: { value: 0 },
    uShow: { value: 0 },
    uDet: { value: 0 },
    uRes: { value: 1.2 },
  };
  readonly pics = new GroundPics(6);
  private marks!: THREE.Points;
  private tracks!: THREE.LineSegments;
  private craft!: THREE.Points;
  constructor(renderer: THREE.WebGLRenderer) {
    this.u.tNz.value = noiseVolume(renderer);
    Object.assign(this.u, this.pics.u);
    this.pics.open('earth');
    this.scene.add(this.sky);
    this.sky.scale.setScalar(20);
    this.sky.uniforms.uGain.value = 0.8;
    const N = 256,
      H = 128,
      P = new Float32Array((N + 1) * (H + 1) * 3),
      I: number[] = [];
    for (let j = 0; j <= H; j++)
      for (let i = 0; i <= N; i++) {
        const k = (j * (N + 1) + i) * 3;
        P[k] = (i / N - 0.5) * 2 * PI * 0.99999;
        P[k + 1] = (j / H - 0.5) * PI;
        if (i < N && j < H) {
          const a = j * (N + 1) + i;
          I.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1);
        }
      }
    // Denser in the middle, where we look when we are close
    for (let k = 0; k < P.length; k += 3) {
      const f = (v: number, R: number) => {
        const t = v / R;
        return R * (0.1 * t + 0.9 * t * t * t);
      };
      P[k] = f(P[k], PI);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setIndex(I);
    const globe = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.u,
        side: THREE.DoubleSide,
        vertexShader: `${PLACE} varying float vU,vLa; varying vec3 vP,vN; void main(){ vU=position.x; float q=position.y; float lo=-1.5707963-uAt.x, hi=1.5707963-uAt.x; float t=q/1.5707963; float s=.10*t+.90*t*t*t; vLa=uAt.x+(s<0.?-s*lo:s*hi); vec3 p=place(vU,vLa,1.); vP=p; vN=mix(normalize(p),vec3(0.,0.,1.),uFlat); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader: `varying float vU,vLa; varying vec3 vP,vN; uniform vec2 uAt; uniform float uFlat,uTime,uX,uP,uNight,uDark,uShow,uCamZ; uniform vec2 uL; uniform sampler2D tBase,tAux,tA,tB,cA,cB,tP,cP,tL,tLP; uniform vec4 uBox,uLB; uniform vec3 uSun; uniform float uDet,uRes;
        ${PICS_GLSL}
        /* Pictures are enlarged along a smooth curve, then made crisp again */
        vec4 sharp(sampler2D t,vec2 q,vec2 ex,vec2 ey){ vec2 z=vec2(textureSize(t,0)); return max(length(ex*z),length(ey*z))<.85?crisp(t,q,.8):textureGrad(t,q,ex,ey); }
        float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }
        void main(){ float lo=uAt.y+vU, la=vLa; vec2 uv=vec2(lo/6.2831853+.5,la/3.14159265+.5); vec2 dx=vec2(dFdx(vU)/6.2831853,dFdx(vLa)/3.14159265), dy=vec2(dFdy(vU)/6.2831853,dFdy(vLa)/3.14159265); uv.x=fract(uv.x);
          vec3 n=vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)); float mu=dot(n,uSun), day=mix(1.,smoothstep(-.12,.16,mu),uNight), near=smoothstep(.75,.10,uCamZ-1.);
          vec2 X=vec2(uv.x,.5-log(tan(.7853982+clamp(la,-1.48,1.48)*.5))/6.2831853), mx=vec2(dx.x,-dx.y*.5/max(cos(la),.05)), my=vec2(dy.x,-dy.y*.5/max(cos(la),.05)); vec3 own=sharp(tBase,uv,dx,dy).rgb; vec4 pc=pics(X,mx,my,own); vec3 base=mix(own,pc.rgb,pc.a);
          vec3 aux=textureGrad(tAux,uv,dx,dy).rgb;  vec3 land=base*1.05*mix(mix(.05,.72,near),1.,day)*mix(vec3(1.),mix(vec3(.72,.86,1.25),vec3(1.),day),near)+vec3(1.,.70,.36)*pow(aux.r,1.5)*(1.-day)*1.2*(1.-near); float g=dot(base,vec3(.3,.5,.2)); land=mix(land,vec3(g*.26+.012,g*.29+.016,g*.35+.026)*.75,uDark);
          vec4 a=mix(textureGrad(tB,uv,dx,dy),textureGrad(tA,uv,dx,dy),uX); float c=mix(textureGrad(cB,uv,dx,dy).r,textureGrad(cA,uv,dx,dy).r,uX);
          // A sharper piece for the part we look at
          if(uP>0.){ float x=mod(lo-uBox.x,6.2831853)/(uBox.z), y=(la-uBox.y)/uBox.w; if(x>0.&&x<1.&&y>0.&&y<1.){ vec2 q=vec2(x,y); vec2 ex=vec2(dFdx(vU)/uBox.z,dFdx(vLa)/uBox.w), ey=vec2(dFdy(vU)/uBox.z,dFdy(vLa)/uBox.w); vec2 m=min(q,1.-q); float k=smoothstep(0.,.05,min(m.x,m.y))*uP; a=mix(a,sharp(tP,q,ex,ey),k); c=mix(c,sharp(cP,q,ex,ey).r,k); } }
          a.rgb/=max(a.a,.004);
          // Weather satellites see a kilometre or so per dot. The fine lines of the ground come from sharp map pictures of the same place, wherever no cloud hides it.
          if(uDet>.01&&pc.a>.01){ float at=max(length(vec2(dx.x*cos(la)*2.,dx.y)),length(vec2(dy.x*cos(la)*2.,dy.y)))*20015.; float grow=max(1.,uRes/max(at,1e-4)); vec4 far=pics(X,mx*grow*1.4,my*grow*1.4,own); float cl=smoothstep(.30,.62,min(a.r,min(a.g,a.b))); float dt=clamp((lum(base)+.05)/(lum(far.rgb)+.05),.45,2.1); float w=uDet*pc.a*(1.-cl); a.rgb=mix(a.rgb,mix(a.rgb*dt,base*1.05,.45*smoothstep(.10,.02,uCamZ-1.)),w); } if(uDark<.5) land=mix(land,vec3(.95,.97,1.)*mix(mix(.24,.80,near),1.,day),smoothstep(.30,.72,c)*.96); vec3 col=mix(land,a.rgb*mix(1.,.92,uDark),clamp(a.a,0.,1.)*uShow);
          vec4 L=textureGrad(tL,uv,dx,dy)*uL.x; if(uL.y>0.){ float x=mod(lo-uLB.x,6.2831853)/uLB.z, y=(la-uLB.y)/uLB.w; if(x>0.&&x<1.&&y>0.&&y<1.) L=mix(L,textureGrad(tLP,vec2(x,y),vec2(dFdx(vU)/uLB.z,dFdx(vLa)/uLB.w),vec2(dFdy(vU)/uLB.z,dFdy(vLa)/uLB.w)),uL.y); } L.rgb/=max(L.a,.004); col=mix(col,mix(vec3(1.,.93,.70),L.rgb,.35),clamp(L.a,0.,1.)*.56);
          float v=max(dot(normalize(vN),normalize(cameraPosition-vP)),0.); col=mix(col,vec3(.30,.55,1.)*(.10+.75*day),pow(1.-v,3.)*.62*(1.-uFlat)*(1.-uDark*.6));
          gl_FragColor=vec4(col,1.); }`,
      }),
    );
    globe.frustumCulled = false;
    this.scene.add(globe);
    const air = new THREE.Mesh(
      new THREE.SphereGeometry(1.022, 128, 96),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: this.u,
        vertexShader: `varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
        fragmentShader: `varying vec3 vP; uniform vec2 uAt; uniform float uFlat,uNight,uDark; uniform vec3 uSun; void main(){ vec3 d=normalize(vP-cameraPosition); float b=dot(-cameraPosition,d); vec3 q=cameraPosition+d*b; float h=(length(q)-1.)/.022; if(b<0.) discard; float a=exp(-max(h,0.)*3.4)*smoothstep(1.,.75,h); vec3 n=normalize(q); float c=cos(uAt.x), s=sin(uAt.x); vec3 g=vec3(n.x,n.y*c+n.z*s,-n.y*s+n.z*c); float la=asin(clamp(g.y,-1.,1.)), lo=atan(g.x,g.z)+uAt.y; float mu=dot(vec3(cos(la)*cos(lo),sin(la),cos(la)*sin(lo)),uSun); float day=mix(1.,smoothstep(-.28,.12,mu),uNight); vec3 col=mix(vec3(1.,.42,.18),vec3(.26,.54,1.),smoothstep(-.12,.20,mix(1.,mu,uNight))); gl_FragColor=vec4(col*a*day*1.15*(1.-uFlat)*(1.-uDark*.45),1.); }`,
      }),
    );
    air.frustumCulled = false;
    this.scene.add(air);
    const pm = (frag: string) =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: this.u,
        vertexShader: `${PLACE} attribute vec4 pin; attribute vec4 col; uniform float uPx,uCamZ; varying vec4 vC; varying float vK; void main(){ vec3 p=place(rel(pin.y),pin.x,1.002); vC=col; vK=pin.w; float see=mix(smoothstep(.98/uCamZ-.02,.98/uCamZ+.05,normalize(p).z),1.,uFlat); vec4 q=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*q; gl_PointSize=(18.+34.*pin.z+24.*pin.w)*uPx; vC.a*=see; if(see<.01) gl_Position=vec4(9.); }`,
        fragmentShader: frag,
      });
    this.marks = new THREE.Points(
      new THREE.BufferGeometry(),
      pm(
        `varying vec4 vC; varying float vK; uniform float uTime; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; float w=fwidth(r)*1.4, f=fract(uTime*.45+vC.r*3.1+vC.g*1.7); float dot1=1.-smoothstep(.20,.20+w,r), rim=smoothstep(.20,.20+w,r)*(1.-smoothstep(.29,.29+w,r)); float ring=(1.-smoothstep(0.,.055+w,abs(r-(.28+.68*f))))*(1.-f); float sel=(1.-smoothstep(0.,.05+w,abs(r-.62)))*vK; float a=max(max(dot1,rim*.75),max(ring*.85,sel)); vec3 c=mix(vC.rgb,vec3(1.),sel); c=mix(c,vec3(.02),rim*(1.-dot1)); gl_FragColor=vec4(c*1.25,a*vC.a); }`,
      ),
    );
    this.marks.frustumCulled = false;
    this.marks.renderOrder = 6;
    this.scene.add(this.marks);
    this.craft = new THREE.Points(
      new THREE.BufferGeometry(),
      pm(
        `varying vec4 vC; varying float vK; void main(){ vec2 q=gl_PointCoord-.5; float a=0.; a=max(a,step(abs(q.x),.07)*step(abs(q.y),.17)); a=max(a,step(abs(q.y),.025)*step(abs(q.x),.40)); for(float s=-1.;s<2.;s+=2.) for(float t=0.;t<2.;t++) a=max(a,step(abs(q.x-s*(.20+.15*t)),.045)*step(abs(q.y),.30)); if(a<.5) discard; gl_FragColor=vec4(vec3(1.),vC.a); }`,
      ),
    );
    this.craft.frustumCulled = false;
    this.craft.renderOrder = 7;
    this.craft.visible = false;
    this.scene.add(this.craft);
    this.tracks = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: false,
        uniforms: this.u,
        vertexShader: `${PLACE} attribute vec2 at; attribute vec4 col; uniform float uCamZ; varying vec4 vC; void main(){ vec3 p=place(rel(at.y),at.x,1.0015); vC=col; vC.a*=mix(smoothstep(.98/uCamZ-.02,.98/uCamZ+.05,normalize(p).z),1.,uFlat); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader: `varying vec4 vC; void main(){ gl_FragColor=vec4(vC.rgb*1.4,vC.a); }`,
      }),
    );
    this.tracks.frustumCulled = false;
    this.tracks.renderOrder = 5;
    this.scene.add(this.tracks);
  }
  /** Loads our own map of Earth, which lies under the live pictures. */
  open(fine: boolean) {
    if (!this.ready) {
      this.ready = true;
      const L = new THREE.TextureLoader(),
        get = (f: string, srgb: boolean) => {
          const t = L.load(f);
          if (srgb) t.colorSpace = THREE.SRGBColorSpace;
          t.wrapS = THREE.RepeatWrapping;
          t.anisotropy = 8;
          return t;
        };
      this.u.tBase.value = get(fine ? './textures/hd/earth.webp' : './textures/earth.jpg', true);
      this.u.tAux.value = get(fine ? './textures/hd/earth_aux.webp' : './textures/earth_aux.jpg', false);
    }
    this.setView(this.view.id);
    this.setLines();
    this.reach();
  }
  private tex(c: HTMLCanvasElement | null, world: boolean) {
    if (!c) return null;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = world ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.anisotropy = 8;
    t.premultiplyAlpha = true;
    return t;
  }
  setView(id: string, at?: number) {
    const v = viewById(id);
    this.view = v;
    const n = newest(v);
    this.times = Array.from({ length: v.frames }, (_, k) => n - (v.frames - 1 - k) * v.step * 6e4);
    if (at !== undefined) {
      const day = Math.floor(at / 864e5) * 864e5;
      if (day < this.times[0]) this.times.unshift(day);
      this.index = this.times.reduce(
        (b, t, i) => (Math.abs(t - at) < Math.abs(this.times[b] - at) ? i : b),
        0,
      );
    } else this.index = this.times.length - 1;
    this.playing = false;
    this.u.uP.value = 0;
    this.patchKey = '';
    this.stopPatch();
    this.busy = false;
    this.show();
  }
  setIndex(i: number) {
    this.index = clamp(Math.round(i), 0, this.times.length - 1);
    this.show();
  }
  private stop: () => void = () => {};
  private stopPatch: () => void = () => {};
  /** Brings one moment onto the globe, and fades from the one before. */
  private show(small = false) {
    this.stop();
    const id = ++this.ask,
      v = this.view,
      t = this.times[this.index],
      w = small ? 1280 : this.wide,
      key = `${v.id}|${t}`,
      u = this.u;
    this.shown = { view: v, time: t, loading: true, missing: 0, ok: this.shown.ok && this.shown.view === v };
    this.onChange();
    let begun = false;
    const put = (m: { a: THREE.Texture | null; c: THREE.Texture | null }) => {
      if (!begun) {
        begun = true;
        if (u.uX.value > 0.5) {
          u.tB.value = u.tA.value;
          u.cB.value = u.cA.value;
        }
        u.uX.value = 0;
      }
      u.tA.value = m.a ?? this.blank;
      u.cA.value = m.c ?? this.blank;
    };
    const had = this.made.get(key);
    if (had && (small || had.s.picture?.width === w || had.s.clouds?.width === w)) {
      put(had);
      this.shown = { view: v, time: had.s.time, loading: false, missing: had.s.missing, ok: true };
      this.patchKey = '';
      this.onChange();
      return;
    }
    this.stop = paint(v, WORLD, w, w / 2, t, small, (s, left) => {
      if (id !== this.ask) return;
      const ok = !!(s.picture || s.clouds);
      if (ok) {
        const m = { s, a: this.tex(s.picture, true), c: this.tex(s.clouds, true) },
          old = this.made.get(key);
        put(m);
        this.made.delete(key);
        this.made.set(key, m);
        if (old)
          setTimeout(() => {
            old.a?.dispose();
            old.c?.dispose();
          }, 100);
        while (this.made.size > 18) {
          const [k, o] = this.made.entries().next().value!;
          this.made.delete(k);
          if (o !== m)
            setTimeout(() => {
              if (u.tB.value !== o.a) o.a?.dispose();
              if (u.cB.value !== o.c) o.c?.dispose();
            }, 6000);
        }
      }
      this.shown = { view: v, time: s.time, loading: left > 0, missing: s.missing, ok: ok || this.shown.ok };
      if (!left) this.patchKey = '';
      this.onChange();
    });
  }
  get box(): Box {
    const c = this.camera,
      k = Math.tan((c.fov * RAD) / 2) * this.h * (this.follow ? 3 : 1.25),
      hh = Math.min(80 * RAD, k),
      ww = Math.min(PI * 0.98, (k * c.aspect) / Math.max(0.12, Math.cos(this.lat)));
    const s = clamp(this.lat - hh, -PI / 2, PI / 2),
      n = clamp(this.lat + hh, -PI / 2, PI / 2),
      r = (x: number) => Math.round((x / RAD) * 1000) / 1000;
    return { w: r(this.lon - ww), e: r(this.lon + ww), s: r(s), n: r(n) };
  }
  /** A sharper picture of just the part that we look at. */
  private patch() {
    if (this.h > 0.95 || this.playing || !this.shown.ok) return;
    const b = this.box;
    let w = b.w,
      e = b.e;
    if (e - w > 200) return;
    if (w < -180) {
      w += 360;
      e += 360;
    }
    if (e > 180) {
      const over = e - 180;
      if (over > (e - w) * 0.5) {
        w -= 360;
        e -= 360;
        if (w < -180) w = -180;
      } else e = 180;
    }
    const box = { ...b, w, e },
      key = `${this.view.id}|${this.times[this.index]}|${box.w.toFixed(1)}|${box.s.toFixed(1)}|${box.e.toFixed(1)}|${box.n.toFixed(1)}`;
    if (key === this.patchKey) return;
    this.patchKey = key;
    this.stopPatch();
    const v = this.view,
      ar = (box.e - box.w) / (box.n - box.s),
      M = Math.min(2048, this.wide),
      W = Math.round(ar > 1 ? M : M * ar),
      H = Math.round(ar > 1 ? M / ar : M),
      u = this.u;
    this.busy = true;
    this.onChange();
    this.stopPatch = paint(v, box, W, H, this.times[this.index], false, (s, left) => {
      if (this.patchKey !== key) return;
      this.busy = left > 0;
      this.onChange();
      if (!s.picture && !s.clouds) return;
      for (const k of ['tP', 'cP'] as const) if (u[k].value !== this.blank) u[k].value.dispose();
      u.tP.value = this.tex(s.picture, false) ?? this.blank;
      u.cP.value = this.tex(s.clouds, false) ?? this.blank;
      u.uBox.value.set(box.w * RAD, box.s * RAD, (box.e - box.w) * RAD, (box.n - box.s) * RAD);
      if (u.uP.value === 0) u.uP.value = 0.01;
    });
  }
  busy = false;
  /** Coastlines and borders from Natural Earth, drawn here, so they stay sharp at any height. */
  private async draw(b: Box, w: number, h: number) {
    const buf = await (borders ??= fetch('./data/borders.bin').then((r) => r.arrayBuffer())),
      n = new DataView(buf).getUint32(0, true),
      H = new Uint16Array(buf, 4, n),
      P = new Int16Array(buf, 4 + n * 2),
      c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!,
      sx = w / (b.e - b.w),
      sy = h / (b.n - b.s);
    g.lineJoin = 'round';
    for (const pass of this.names ? [1, 0] : [0]) {
      g.beginPath();
      let o = 0;
      for (let i = 0; i < n; i++) {
        const m = H[i] & 0x7fff,
          border = H[i] >> 15;
        if (border === pass)
          for (let k = 0; k < m; k++) {
            const x = ((P[o + k * 2] / 32767) * 180 - b.w) * sx,
              y = (b.n - (P[o + k * 2 + 1] / 32767) * 90) * sy;
            if (k && Math.abs(P[o + k * 2] - P[o + k * 2 - 2]) < 32000) g.lineTo(x, y);
            else g.moveTo(x, y);
          }
        o += m * 2;
      }
      g.strokeStyle = pass ? 'rgba(255,255,255,.62)' : 'rgba(255,236,170,.95)';
      g.lineWidth = b.e - b.w > 300 ? (pass ? 1 : 1.3) : pass ? 1.2 : 1.7;
      g.stroke();
    }
    return c;
  }
  setLines() {
    const key = `${this.lines}|${this.names}`;
    this.lineAsk = key;
    const u = this.u;
    if (!this.lines) {
      u.uL.value.set(0, 0);
      return;
    }
    void this.draw(WORLD, 4096, 2048).then((c) => {
      if (this.lineAsk !== key) return;
      if (u.tL.value !== this.blank) u.tL.value.dispose();
      u.tL.value = this.tex(c, true)!;
      u.uL.value.x = 1;
    });
    u.uL.value.y = 0;
    this.patchOf = null;
    this.still = 0;
  }
  private async linePatch() {
    if (!this.lines || this.h > 0.95) {
      this.u.uL.value.y = 0;
      this.patchOf = null;
      return;
    }
    const b = this.box;
    if (b.e - b.w > 200 || b.w < -180 || b.e > 180) {
      this.u.uL.value.y = 0;
      return;
    }
    const o = this.patchOf;
    if (o && Math.abs(o.w - b.w) + Math.abs(o.e - b.e) + Math.abs(o.n - b.n) < (b.e - b.w) * 0.02) return;
    this.patchOf = b;
    const ar = (b.e - b.w) / (b.n - b.s),
      W = Math.round(ar > 1 ? 2048 : 2048 * ar),
      H = Math.round(ar > 1 ? 2048 / ar : 2048),
      c = await this.draw(b, W, H);
    if (this.patchOf !== b) return;
    const u = this.u;
    if (u.tLP.value !== this.blank) u.tLP.value.dispose();
    u.tLP.value = this.tex(c, false)!;
    u.uLB.value.set(b.w * RAD, b.s * RAD, (b.e - b.w) * RAD, (b.n - b.s) * RAD);
    u.uL.value.y = 1;
  }
  // --- moving --------------------------------------------------------------
  /** Flies to a place. Height is in Earth radii. */
  fly(lat: number, lon: number, h = this.hGo) {
    this.follow = false;
    this.tiltGo = 0;
    this.go = { lat: clamp(lat, -88, 88) * RAD, lon: lon * RAD, h };
    this.hGo = h;
    this.vLat = this.vLon = 0;
  }
  drag(dx: number, dy: number) {
    this.go = null;
    if (this.follow) {
      this.follow = false;
      this.tiltGo = 0;
      this.hGo = Math.max(this.hGo, 0.12);
      this.onStation();
    }
    const k =
      ((2 * Math.tan((this.camera.fov * RAD) / 2) * Math.min(this.h, 2.2)) / innerHeight) *
      (this.flat > 0.5 ? 1 : 0.92);
    const a = (-dx * k) / Math.max(this.flat > 0.5 ? 1 : 0.25, this.flat > 0.5 ? 1 : Math.cos(this.lat)),
      b = dy * k;
    this.lon += a;
    this.lat = clamp(this.lat + b, -88 * RAD, 88 * RAD);
    this.vLon = a * 40;
    this.vLat = b * 40;
    this.lastDrag = performance.now();
    this.still = 0;
  }
  wheel(d: number) {
    if (this.go) {
      this.hGo = this.h;
      this.go = null;
    }
    this.hGo = clamp(this.hGo * Math.exp(d * 0.0013), 0.006, 3.4);
  }
  /** The place under a point on the screen. */
  under(x: number, y: number): { lat: number; lon: number } | null {
    const c = this.camera,
      o = c.position,
      d = new THREE.Vector3((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5)
        .unproject(c)
        .sub(o)
        .normalize();
    if (this.flat > 0.5) {
      const t = (1 - o.z) / d.z,
        u = o.x + d.x * t,
        la = o.y + d.y * t + this.lat;
      return Math.abs(la) < PI / 2 && Math.abs(u) < PI
        ? { lat: la / RAD, lon: wrap(this.lon + u) / RAD }
        : null;
    }
    const b = o.dot(d),
      q = b * b - (o.lengthSq() - 1);
    if (q < 0) return null;
    const p = o.clone().addScaledVector(d, -b - Math.sqrt(q)),
      a = Math.cos(this.lat),
      s = Math.sin(this.lat),
      yy = p.y * a + p.z * s,
      zz = -p.y * s + p.z * a;
    return { lat: Math.asin(clamp(yy, -1, 1)) / RAD, lon: wrap(this.lon + Math.atan2(p.x, zz)) / RAD };
  }
  private put(lat: number, lon: number, out: THREE.Vector3, r = 1) {
    const la = lat * RAD,
      u = wrap(lon * RAD - this.lon),
      c = Math.cos(la),
      x = c * Math.sin(u),
      y = Math.sin(la),
      z = c * Math.cos(u),
      a = Math.cos(this.lat),
      s = Math.sin(this.lat);
    return out
      .set(x, y * a - z * s, y * s + z * a)
      .multiplyScalar(r)
      .lerp(V.set(u, la - this.lat, r), this.flat);
  }
  /** Where a place is on the screen. */
  spot(lat: number, lon: number): Spot {
    const p = this.put(lat, lon, V2),
      see = this.flat > 0.5 || p.z > 0.99 / (1 + this.h);
    p.project(this.camera);
    return {
      x: (p.x * 0.5 + 0.5) * innerWidth,
      y: (0.5 - p.y * 0.5) * innerHeight,
      on: see && Math.abs(p.x) < 1 && Math.abs(p.y) < 1,
    };
  }
  get seen() {
    return this.list.filter((q) => !this.hidden.has(q.kind));
  }
  hit(x: number, y: number): Happening | null {
    let b: Happening | null = null,
      d = 22;
    for (const q of this.seen) {
      const s = this.spot(q.lat, q.lon);
      if (!s.on) continue;
      const e = Math.hypot(s.x - x, s.y - y) - q.size * 6;
      if (e < d) {
        d = e;
        b = q;
      }
    }
    return b;
  }
  setMarks() {
    const L = this.seen,
      n = L.length,
      p = new Float32Array(n * 4),
      c = new Float32Array(n * 4),
      C = new THREE.Color();
    L.forEach((q, i) => {
      p.set([q.lat * RAD, q.lon * RAD, q.size, q === this.picked ? 1 : 0], i * 4);
      C.set(KINDS[q.kind].c);
      c.set([C.r, C.g, C.b, 1], i * 4);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('pin', new THREE.BufferAttribute(p, 4));
    g.setAttribute('col', new THREE.BufferAttribute(c, 4));
    this.marks.geometry.dispose();
    this.marks.geometry = g;
    this.marks.visible = n > 0;
    const A: number[] = [],
      D: number[] = [];
    for (const q of L)
      if (q.track)
        for (let i = 1; i < q.track.length; i++) {
          const [a, b, w] = q.track[i - 1],
            [e, f] = q.track[i];
          C.set(
            q.kind === 'storm'
              ? w >= 96
                ? '#ff5a4a'
                : w >= 64
                  ? '#ffb04a'
                  : w >= 34
                    ? '#ffe98a'
                    : '#7fd8ff'
              : KINDS[q.kind].c,
          );
          const o = i / q.track.length;
          for (const [la, lo] of [
            [a, b],
            [e, f],
          ]) {
            A.push(la * RAD, lo * RAD);
            D.push(C.r, C.g, C.b, 0.35 + 0.65 * o);
          }
        }
    const t = new THREE.BufferGeometry();
    t.setAttribute('position', new THREE.BufferAttribute(new Float32Array((A.length / 2) * 3), 3));
    t.setAttribute('at', new THREE.Float32BufferAttribute(A, 2));
    t.setAttribute('col', new THREE.Float32BufferAttribute(D, 4));
    this.tracks.geometry.dispose();
    this.tracks.geometry = t;
    this.tracks.visible = A.length > 0;
  }
  // --- the space station -----------------------------------------------------
  private async reach() {
    if (performance.now() - this.issAt < 4500) return;
    this.issAt = performance.now();
    try {
      const s = (await station()).data,
        now = performance.now();
      if (this.iss) {
        const dt = (now - this.issT) / 1000;
        if (dt > 1 && dt < 30) this.issV = { lat: this.rate(s.lat, 'lat'), lon: this.rate(s.lon, 'lon') };
      }
      this.raw = { lat: s.lat, lon: s.lon, t: now };
      if (
        !this.iss ||
        Math.abs(s.lat - this.iss.lat) > 3 ||
        Math.abs(wrap((s.lon - this.iss.lon) * RAD)) > 3 * RAD
      )
        this.iss = { ...s };
      else Object.assign(this.iss, { km: s.km, kmh: s.kmh, light: s.light });
      this.issT = now;
      this.craft.visible = true;
    } catch {
      /* the next try comes by itself */
    }
  }
  private raw: { lat: number; lon: number; t: number } | null = null;
  private rate(v: number, k: 'lat' | 'lon') {
    const r = this.raw;
    if (!r) return 0;
    const dt = (performance.now() - r.t) / 1000,
      d = k === 'lon' ? wrap((v - r.lon) * RAD) / RAD : v - r.lat;
    return dt > 1 ? d / dt : this.issV[k];
  }
  ride() {
    if (!this.iss) return false;
    this.go = null;
    this.follow = true;
    this.flatGo = 0;
    this.hGo = 0.0665;
    this.tiltGo = 0.98;
    return true;
  }
  update(dt: number, time: number) {
    const e = 1 - Math.exp(-dt * 4),
      u = this.u;
    if (this.go) {
      const g = this.go,
        k = 1 - Math.exp(-dt * 2.6),
        far = Math.hypot(wrap(g.lon - this.lon) * Math.cos(this.lat), g.lat - this.lat);
      this.lat += (g.lat - this.lat) * k;
      this.lon += wrap(g.lon - this.lon) * k;
      const up = Math.max(g.h, Math.min(2, far * 1.1));
      this.h += (up - this.h) * k;
      this.hGo = g.h;
      if (far < 0.002 + g.h * 0.01 && Math.abs(this.h - g.h) < g.h * 0.04) this.go = null;
      this.still = 0;
    } else {
      if (Math.abs(this.hGo - this.h) > this.h * 0.004) this.still = 0;
      this.h += (this.hGo - this.h) * e;
      if (performance.now() - this.lastDrag > 30) {
        this.lon += this.vLon * dt;
        this.lat = clamp(this.lat + this.vLat * dt, -88 * RAD, 88 * RAD);
        if (Math.hypot(this.vLon, this.vLat) > 0.002 * this.h) this.still = 0;
      }
      const f = Math.exp(-dt * 4.5);
      this.vLon *= f;
      this.vLat *= f;
    }
    if (this.iss) {
      this.iss.lat += this.issV.lat * dt;
      this.iss.lon += this.issV.lon * dt;
      if (this.raw) {
        const a = (performance.now() - this.raw.t) / 1000,
          k = 1 - Math.exp(-dt * 0.8);
        this.iss.lat += (this.raw.lat + this.issV.lat * a - this.iss.lat) * k;
        this.iss.lon += (wrap((this.raw.lon + this.issV.lon * a - this.iss.lon) * RAD) / RAD) * k;
      }
      if (this.follow) {
        this.lat += (this.iss.lat * RAD - this.lat) * e;
        this.lon += wrap(this.iss.lon * RAD - this.lon) * e;
        this.stillF += dt;
        if (this.stillF > 9) {
          this.stillF = 0;
          this.still = 1;
        }
      }
      const g = this.craft.geometry;
      if (!g.getAttribute('pin')) {
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
        g.setAttribute('pin', new THREE.BufferAttribute(new Float32Array(4), 4));
        g.setAttribute('col', new THREE.BufferAttribute(new Float32Array([1, 1, 1, 1]), 4));
      }
      const p = g.getAttribute('pin') as THREE.BufferAttribute;
      p.setXYZW(0, this.iss.lat * RAD, this.iss.lon * RAD, 0.45, 0);
      p.needsUpdate = true;
      this.craft.visible = !this.follow;
    }
    {
      const h = Math.max(this.h, 0.004);
      if (h < 1.1)
        this.pics.aim(
          this.lat,
          this.lon,
          Math.log2(
            (6.2832 * Math.max(0.2, Math.cos(this.lat))) /
              (256 * ((h * 0.728) / (innerHeight * Math.min(this.px, 1.6)))),
          ) + 0.45,
        );
      this.pics.update(dt);
      const want = ['live', 'day', 'air'].includes(this.view.id) ? smooth(h, 0.7, 0.25) : 0;
      u.uRes.value = this.view.id === 'day' ? 0.4 : 1.6;
      u.uDet.value += (want - u.uDet.value) * (1 - Math.exp(-dt * 3));
    }
    void this.reach();
    this.flat += (this.flatGo - this.flat) * (1 - Math.exp(-dt * 3));
    if (Math.abs(this.flat - this.flatGo) < 0.002) this.flat = this.flatGo;
    this.tilt += (this.tiltGo - this.tilt) * (1 - Math.exp(-dt * 2));
    this.sideNow += (this.side - this.sideNow) * (1 - Math.exp(-dt * 3));
    const c = this.camera;
    c.fov = 40 + 24 * smooth(this.tilt, 0, 0.9);
    const tall = c.aspect < 0.9 ? 1.5 : 1,
      h = this.h * tall;
    this.lon = wrap(this.lon);
    c.near = Math.max(0.0003, h * 0.05);
    c.far = 60;
    if (this.tilt > 0.002) {
      c.position.set(0, 0, 1 + h);
      c.rotation.set(this.tilt, 0, 0);
      if (this.issV.lon || this.issV.lat)
        c.rotation.set(
          this.tilt,
          0,
          -Math.atan2(this.issV.lon * Math.cos(this.lat), this.issV.lat || 1e-6) * smooth(this.tilt, 0, 0.9),
          'ZXY',
        );
    } else {
      c.position.set(0, 0, 1 + h);
      c.rotation.set(0, 0, 0);
    }
    {
      const X = innerWidth,
        Y = innerHeight,
        s = this.follow ? 0 : 1;
      if (X > 900) c.setViewOffset(X, Y, -this.sideNow * s, this.lift * s, X, Y);
      else c.setViewOffset(X, Y, 0, 0, X, Y);
    }
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    // Time: the Sun belongs to the moment of the picture
    const s = sunAt(this.view.step >= 1440 ? Date.now() : this.shown.time || Date.now());
    u.uSun.value.set(Math.cos(s.lat) * Math.cos(s.lon), Math.sin(s.lat), Math.cos(s.lat) * Math.sin(s.lon));
    u.uAt.value.set(this.lat, this.lon);
    u.uFlat.value = this.flat;
    u.uTime.value = time;
    u.uPx.value = this.px;
    u.uCamZ.value = 1 + h;
    this.sky.uniforms.uPx.value = this.px;
    this.sky.rotation.set(-this.lat, 0, 0);
    this.sky.rotateY(-this.lon);
    this.sky.position.copy(c.position);
    this.sky.visible = this.flat < 0.9;
    const k = 1 - Math.exp(-dt * 2.4);
    u.uNight.value += ((this.night && this.view.step < 1440 && !this.view.dark ? 1 : 0) - u.uNight.value) * k;
    u.uDark.value += ((this.view.dark ? 1 : 0) - u.uDark.value) * k;
    u.uShow.value += ((this.shown.ok ? 1 : 0) - u.uShow.value) * k;
    u.uX.value = Math.min(1, u.uX.value + dt / (this.playing ? 0.35 : 0.7));
    if (u.uP.value > 0) u.uP.value = Math.min(1, u.uP.value + dt * 2);
    this.still += dt;
    if (this.still > 0.45 && this.still - dt <= 0.45) {
      this.patch();
      void this.linePatch();
    } else if (this.still > 0.45 && !this.patchKey && !this.shown.loading && this.shown.ok) this.patch();
    if (this.playing && !this.shown.loading && u.uX.value >= 1 && (this.playT -= dt) < 0) {
      this.playT = this.index >= this.times.length - 2 ? 1.1 : 0.18;
      this.index = (this.index + 1) % this.times.length;
      this.show(true);
    }
  }
  /** How far the middle of the picture moves aside for the panels, in pixels. */
  side = 0;
  private sideNow = 0;
  lift = 18;
  private stillF = 0;
  play(on: boolean) {
    this.playing = on;
    this.playT = 0;
    if (on) {
      this.u.uP.value = 0;
      if (this.index >= this.times.length - 1) this.index = -1;
    } else {
      this.index = Math.max(0, this.index);
      this.show();
    }
  }
}
const V = new THREE.Vector3(),
  V2 = new THREE.Vector3();
