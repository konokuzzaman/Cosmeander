import * as THREE from 'three';
import { QuadStage } from '../lib/quadstage';

const { clamp } = THREE.MathUtils;

/** Flying low over the Sun: boiling granules, sunspots, spicules and loops of glowing gas. */
export class SunFly extends QuadStage {
  keys = new Set<string>();
  stick = { x: 0, y: 0 };
  alt = 0.9;
  altGoal = 0.13;
  private fwd = new THREE.Vector3(0.26, 0.3, 0).normalize();
  private up = new THREE.Vector3(-0.13, 0.08, 1).normalize();
  private yaw = 0;
  private pitch = -0.2;
  private yawT = 0;
  private pitchT = 0;
  private vel = new THREE.Vector2();
  constructor(noise: THREE.Texture, sky: THREE.CubeTexture) {
    super();
    this.u.tN.value = noise;
    this.u.tSky.value = sky;
    this.exposure = 0.95;
    this.bloom = 0.5;
    this.camera.fov = 58;
    this.quad.material = this.material(FRAG);
  }
  enter() {
    this.up.set(-0.13, 0.08, 1).normalize();
    this.fwd.set(0.26, 0.3, 0).normalize();
    this.vel.set(0, 0);
    this.alt = 0.95;
    this.altGoal = 0.12;
    this.fresh = true;
    this.yaw = this.yawT = 0;
    this.pitchT = 0;
    this.pitch = -1.1;
  }
  drag(dx: number, dy: number) {
    this.look(-dx * 0.003, -dy * 0.003);
  }
  look(y: number, p: number) {
    this.yawT += y;
    this.pitchT = clamp(this.pitchT + p, -1.3, 1.2);
  }
  wheel(d: number) {
    this.altGoal = clamp(this.altGoal * Math.exp(d * 0.0011), 0.012, 1.6);
  }
  /** Height above the visible surface, km. */
  get km() {
    return this.alt * 695700;
  }
  get reading() {
    const k = this.km;
    return { km: k, temp: k > 2100 ? 1.5e6 : 5500 };
  }
  update(dt: number, time: number) {
    const k = this.keys,
      f =
        Number(k.has('KeyW') || k.has('ArrowUp')) -
        Number(k.has('KeyS') || k.has('ArrowDown')) -
        this.stick.y,
      s =
        Number(k.has('KeyD') || k.has('ArrowRight')) -
        Number(k.has('KeyA') || k.has('ArrowLeft')) +
        this.stick.x;
    const lift = Number(k.has('KeyE') || k.has('Space')) - Number(k.has('KeyQ') || k.has('KeyC')),
      run = k.has('ShiftLeft') || k.has('ShiftRight') ? 4 : 1;
    if (lift) this.altGoal = clamp(this.altGoal * Math.exp(lift * dt * 0.9 * run), 0.012, 1.6);
    this.alt = Math.exp(
      Math.log(this.alt) + (Math.log(this.altGoal) - Math.log(this.alt)) * (1 - Math.exp(-dt * 1.1)),
    );
    const e = 1 - Math.exp(-dt * 10);
    this.yaw += (this.yawT - this.yaw) * e;
    const rest = -0.2 - this.alt * 0.75;
    this.pitch += (clamp(rest + this.pitchT, -1.5, 1.4) - this.pitch) * (1 - Math.exp(-dt * 3));
    const sp = (0.02 + this.alt * 0.55) * run;
    this.vel.x += (s * sp - this.vel.x) * (1 - Math.exp(-dt * 2));
    this.vel.y += (f * sp + 0.006 - this.vel.y) * (1 - Math.exp(-dt * 2));
    // Move along the curve of the Sun.
    const q = new THREE.Quaternion(),
      head = this.fwd.clone().applyAxisAngle(this.up, this.yaw),
      right = new THREE.Vector3().crossVectors(head, this.up);
    q.setFromAxisAngle(right, -this.vel.y * dt);
    this.up.applyQuaternion(q).normalize();
    this.fwd.applyQuaternion(q);
    q.setFromAxisAngle(head, this.vel.x * dt);
    this.up.applyQuaternion(q).normalize();
    this.fwd.applyQuaternion(q);
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
    const cam = this.camera;
    cam.position.copy(this.up).multiplyScalar(1 + this.alt);
    const h = this.fwd.clone().applyAxisAngle(this.up, this.yaw),
      r = new THREE.Vector3().crossVectors(h, this.up),
      d = h.clone().applyAxisAngle(r, this.pitch),
      u = this.up.clone().applyAxisAngle(r, this.pitch);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(r, u, d.negate()));
    this.aim(dt, time);
  }
}

const FRAG = /* glsl */ `
/** Distance to the nearest two cell centres on a 3D grid: granules are the cells, lanes the gaps. */
vec3 cells(vec3 p,float t){ vec3 i=floor(p); float a=9.,b=9.,id=0.; for(int x=-1;x<2;x++) for(int y=-1;y<2;y++) for(int z=-1;z<2;z++){ vec3 c=i+vec3(x,y,z), h=h3(c), o=c+.5+.36*sin(t+6.283*h)-p; float d=dot(o,o); if(d<a){ b=a; a=d; id=h.x; } else if(d<b) b=d; } return vec3(sqrt(a),sqrt(b),id); }
// Sunspot groups near the flight path: direction and size.
const int NS=7;
vec4 spot(int i){ if(i==0) return vec4(normalize(vec3(.06,.30,.93)),.030); if(i==1) return vec4(normalize(vec3(.135,.335,.92)),.018); if(i==2) return vec4(normalize(vec3(-.22,.16,.93)),.022); if(i==3) return vec4(normalize(vec3(.42,-.2,.8)),.034); if(i==4) return vec4(normalize(vec3(-.6,.28,.5)),.03); if(i==5) return vec4(normalize(vec3(.3,.35,-.8)),.032); return vec4(normalize(vec3(-.5,-.3,-.7)),.028); }
vec3 surf(vec3 p,vec3 rd,float dist){
  float mu=clamp(-dot(rd,p),0.,1.), px=dist*uTan.y*.0022/max(mu,.12);
  vec3 w=p+.004*(vec3(N3(p*9.).r,N3(p*9.+.4).r,N3(p*9.+.7).r)-.5);
  float near=1.-smoothstep(.0008,.0045,px), gr=.5; if(near>0.){ vec3 c=cells(w*230.,uTime*.55); gr=smoothstep(.0,.55,c.y-c.x)*(.62+.6*c.z)+.10; vec3 c2=cells(w*720.+3.,uTime*.9); float n2=1.-smoothstep(.0003,.0014,px); gr*=mix(1.,.62+.6*smoothstep(0.,.5,c2.y-c2.x),n2); }
  gr=mix(.52,gr,near); float mid=fb(p*5.+vec3(0.,uTime*.004,0.)), big=fb(p*1.3+4.), fila=exp(-pow((N3(p*1.6+vec3(0.,uTime*.0015,0.)).r-.5)/.016,2.))*smoothstep(.5,.62,N3(p*.9+.4).g);
  float lum=gr*(.30+1.25*mid*mid*1.6)*(1.-.6*fila)*(.75+.5*big), umb=0., pen=0., pl=0.;
  for(int i=0;i<NS;i++){ vec4 s=spot(i); vec3 q=p-s.xyz; float d=length(q); if(d>s.w*5.) continue; vec3 t=normalize(cross(s.xyz,vec3(0.,1.,.1))), b=cross(s.xyz,t); float a=atan(dot(q,b),dot(q,t)), rr=d/s.w*(1.+.35*(N3(p*22.).r-.5));
    float fil=N3(vec3(cos(a)*2.6,sin(a)*2.6,rr*.12-uTime*.012)).r*.6+N3(vec3(cos(a)*7.,sin(a)*7.,rr*.2-uTime*.02)).b*.5; umb=max(umb,1.-smoothstep(.40,.52,rr+.1*(fil-.5))); pen=max(pen,(1.-smoothstep(.92,1.12,rr+.22*(fil-.5)))); if(rr<1.2) lum=mix(lum,.18+.62*fil*smoothstep(.35,1.05,rr),1.-smoothstep(.95,1.12,rr)); pl=max(pl,exp(-pow((rr-1.9)/1.3,2.))*smoothstep(.45,.7,mid)); }
  lum*=1.-umb*.86; lum+=pl*.5*(1.-pen);
  float limb=.34+.66*pow(mu,.55);
  vec3 hot=mix(vec3(.55,.045,.004),mix(vec3(1.,.24,.022),vec3(1.,.66,.24),smoothstep(.45,1.25,lum)),smoothstep(.05,.6,lum));
  return hot*(.10+lum*1.25)*limb*1.15;
}
/** Loops of gas held up by magnetism, standing on the spot groups. */
float loops(vec3 p,out float hue){ float s=0.; hue=0.; for(int i=0;i<NS;i++){ vec4 sp=spot(i); vec3 q=p-sp.xyz*1.; float R=sp.w*3.2; if(dot(q,q)>R*R*9.) continue; vec3 t=normalize(cross(sp.xyz,vec3(.2,1.,.1))), b=cross(sp.xyz,t); vec3 l=vec3(dot(q,t),dot(q,sp.xyz),dot(q,b))/R;
    for(int k=0;k<4;k++){ float f=float(k), h=h1(f+float(i)*7.), sz=.55+.5*h+.18*f; vec3 m=l; m.xz=rot(h*1.6-.4)*m.xz; m.z-=(h-.5)*.8; m.x-=(f-1.5)*.16; m.y*=.82; float r=length(m.xy), d=length(vec2(r-sz,m.z)), th=atan(m.y,m.x); float n=N3(vec3(th*.55-uTime*.03*(h+.4),d*1.2,f*.3+h)).r; float str=.35+.9*pow(N3(vec3(l.xy*.7,l.z*5.+f*.4)).r,2.)*2., g=str*exp(-pow(d/(.022+.028*n),2.))*smoothstep(.35,.62,n)*step(-.05,m.y); s+=g; hue+=g*h; } } return s; }
void main(){
  vec3 o=uCam, d=ray(); vec2 a=sph(o,d,1.); float t1=a.x>0.&&a.x<1e8?a.x:1e9; vec3 col;
  float b=length(o-d*dot(o,d)); bool hit=t1<1e8;
  if(hit){ vec3 p=o+d*t1; col=surf(normalize(p),d,t1); float mu=max(-dot(d,normalize(p)),0.); col=mix(col,vec3(1.,.16,.035)*.8,pow(1.-mu,12.)*.85); } else { col=sky(d)*.25; }
  // Chromosphere: a thin red skin of spicules at the edge
  float tc=max(-dot(o,d),0.); vec3 pc=o+d*tc, nc=normalize(pc); float h=length(pc)-1.; if(!hit||a.x>tc-.02){ float ax=N3(nc*24.+vec3(0.,uTime*.02,0.)).r+.6*N3(nc*70.+uTime*.03).r; float top=.0035+.013*pow(clamp(ax-.35,0.,1.),2.); if(h>-.002) col+=vec3(1.,.13,.03)*exp(-max(h,0.)/top)*.9; }
  // Corona
  if(!hit) col+=vec3(1.,.42,.15)*(.035*exp(-h*3.5)+.13*exp(-h*22.))*(.3+1.3*fb(nc*2.+vec3(h*1.5-uTime*.004)));
  // Loops
  vec2 c=sph(o,d,1.26); float t0=max(c.x,0.), te=min(c.y,t1); if(te>t0){ float jit=ign(), n=float(uSteps), ds=min((te-t0)/n,.02); te=min(te,t0+ds*n+.0); vec3 S=vec3(0.); float t=t0+ds*jit; if(uCam.x*uCam.x>=0.) for(int i=0;i<uSteps;i++){ if(t>te) break; vec3 p=o+d*t; float hue; float g=loops(p,hue); if(g>.001){ float u=hue/g; S+=mix(vec3(1.,.13,.02),vec3(1.,.48,.16),u)*g*ds*34.; } t+=ds; } col+=S; }
  // A flare now and then
  float ft=mod(uTime,23.), fl=smoothstep(0.,.7,ft)*exp(-ft*.55); vec4 s0=spot(0); vec3 q=s0.xyz*1.012; vec3 v=q-o; float tq=dot(v,d); if(tq>0.&&tq<t1+.05) col+=vec3(1.,.9,.75)*fl*exp(-dot(v-d*tq,v-d*tq)/(.00018+.0012*fl))*3.5;
  gl_FragColor=vec4(max(col,0.),hit?t1:0.);
}`;
