import { QuadStage } from '../lib/quadstage';
import * as THREE from 'three';
import { COMMON, MAIN } from './deepsky';

/** Redshift lab: a wave of light travels from a galaxy to you, and is stretched on the way. */
export type LabMode = 'space' | 'motion' | 'gravity';
export class Lab extends QuadStage {
  mode: LabMode = 'space';
  z = 0.158;
  private zv = 0;
  onLeave: () => void = () => {};
  constructor(noise: THREE.Texture, sky: THREE.CubeTexture) {
    super();
    this.u.tN.value = noise;
    this.u.tSky.value = sky;
    this.u.uZ = { value: 0 };
    this.u.uMode = { value: 0 };
    this.u.uAspect = { value: 1 };
    this.u.uGo = { value: 0 };
    this.blend = 0.7;
    this.camera.position.set(0, 0, 3);
    this.quad.material = this.material(`uniform float uZ,uMode,uAspect,uGo; ${COMMON}${FRAG}${MAIN}`);
  }
  enter() {
    this.zv = 0;
    this.fresh = true;
  }
  drag() {
    /* still picture */
  }
  wheel(d: number) {
    if (d > 200) this.onLeave();
  }
  update(dt: number, time: number) {
    this.zv += (this.z - this.zv) * (1 - Math.exp(-dt * 3));
    this.u.uZ.value = this.zv;
    this.u.uMode.value = { space: 0, motion: 1, gravity: 2 }[this.mode];
    this.u.uAspect.value = this.camera.aspect;
    this.u.uGo.value += dt;
    this.aim(dt, time);
  }
}
/** Colour of a wavelength in nm, as linear RGB. Outside the visible range it fades to a dim tint. */
export function spectrum(nm: number): [number, number, number] {
  let r = 0,
    g = 0,
    b = 0;
  if (nm < 440) {
    r = (440 - nm) / 60;
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = (510 - nm) / 20;
  } else if (nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = (645 - nm) / 65;
  } else r = 1;
  const k =
    nm < 380 || nm > 750
      ? 0
      : nm < 420
        ? 0.3 + (0.7 * (nm - 380)) / 40
        : nm > 700
          ? 0.3 + (0.7 * (750 - nm)) / 50
          : 1;
  return [Math.min(r, 1) * k, g * k, b * k];
}
/** Billions of years that light has travelled, for a flat universe (Planck 2018 values). */
export function lookback(z: number) {
  const H = 67.4 / 977.8,
    m = 0.315,
    r = 9.2e-5,
    n = 600;
  let s = 0;
  const L = Math.log(1 + z);
  for (let i = 0; i < n; i++) {
    const a = Math.exp(-((i + 0.5) / n) * L);
    s += 1 / Math.sqrt(m / a ** 3 + r / a ** 4 + 1 - m - r);
  }
  return ((s / n) * L) / H;
}
/** Distance today, in billions of light-years. */
export function distanceNow(z: number) {
  const H = 67.4 / 977.8,
    m = 0.315,
    r = 9.2e-5,
    n = 600;
  let s = 0;
  const L = Math.log(1 + z);
  for (let i = 0; i < n; i++) {
    const x = Math.exp(((i + 0.5) / n) * L);
    s += x / Math.sqrt(m * x ** 3 + r * x ** 4 + 1 - m - r);
  }
  return ((s / n) * L) / H;
}

const FRAG = /* glsl */ `
vec3 hue(float nm){ vec3 c; if(nm<440.) c=vec3((440.-nm)/60.,0.,1.); else if(nm<490.) c=vec3(0.,(nm-440.)/50.,1.); else if(nm<510.) c=vec3(0.,1.,(510.-nm)/20.); else if(nm<580.) c=vec3((nm-510.)/70.,1.,0.); else if(nm<645.) c=vec3(1.,(645.-nm)/65.,0.); else c=vec3(1.,0.,0.); c=clamp(c,0.,1.); float k=smoothstep(330.,410.,nm)*mix(1.,.16,smoothstep(690.,900.,nm)); return c*max(k,.10)+vec3(.05,.0,.0)*step(750.,nm); }
vec3 draw(vec3 o,vec3 d){
  vec2 q=(vUv*2.-1.)*vec2(uAspect,1.); q.y-=.20; vec3 S=sky(normalize(vec3(q*.7,-1.6)))*.75; float X0=-uAspect*.70, X1=uAspect*.62; float zc=sign(uZ)*pow(abs(uZ),uZ>1.?.55:.8); zc=min(zc,5.);
  float mv=uMode==1.?sin(uGo*.0)*0.:0.;
  // Space itself, drawn as a grid that stretches
  if(uMode<.5){ float s=(q.x-X0)/(X1-X0); float gx=log(1.+max(s,0.)*2.2)*7.-uGo*.10*(1.+zc); float ln=smoothstep(.06,.0,abs(fract(gx)-.5)/fwidth(gx)*.06*1.4); S+=vec3(.12,.20,.42)*ln*.35*smoothstep(1.1,.0,abs(q.y))*step(0.,s); float gy=q.y*3.6/(.45+max(s,0.)*1.0); S+=vec3(.12,.20,.42)*smoothstep(.05,0.,abs(fract(gy)-.5)/max(fwidth(gy),1e-4)*.05*1.4)*.22*step(0.,s)*smoothstep(1.1,.0,abs(q.y)); }
  // The source
  vec2 g=q-vec2(X0,0.); float obs=500.*(1.+uZ);
  if(uMode<1.5){ vec2 e=rot(.45)*g; e.y*=2.3; float r=length(e)/.30, a=atan(e.y,e.x)+uGo*.05; float arm=pow(.5+.5*cos(a*2.-log(r+.06)*4.4),2.2); vec3 c=vec3(1.,.85,.62)*exp(-r*r*8.)*1.5+vec3(.50,.68,1.)*(.18+arm*(.5+N3(vec3(e*3.,.3)).r))*exp(-r*1.9)*.9; S+=c; if(uMode>.5){ float dir=uZ>=0.?-1.:1.; for(int i=1;i<5;i++){ vec2 t=g+vec2(dir*float(i)*.10*(1.+abs(zc)),0.); S+=vec3(.35,.5,.9)*exp(-dot(t,t)*50.)*.10/float(i); } } }
  else { float r=length(g); vec3 n=vec3(g/.17,sqrt(max(1.-r*r/.0289,0.))); if(r<.17) S=vec3(.62,.80,1.)*(.4+.9*dt(n*.8+uGo*.004))*(.35+.65*n.z)*1.7; S+=vec3(.4,.6,1.)*(.010/(max(r-.13,.0)*max(r-.13,.0)+.02))*.5; for(int i=1;i<6;i++){ float R=.17+.11*float(i)*float(i)*.42+.06; S+=vec3(.25,.4,.8)*smoothstep(.006,.0,abs(r-R))*.35/float(i); } }
  // The wave
  float s=(q.x-X0-.18)/(X1-X0-.18); if(s>0.&&s<1.){ float f=uMode<.5?s:uMode<1.5?1.:1.-exp(-s*5.); float l0=.085; float ph; if(uMode<.5){ float k=log(1.+max(zc,-.6)); ph=abs(k)<1e-3?s/l0:(1.-exp(-k*s))/(l0*k); } else if(uMode<1.5) ph=s/(l0*(1.+zc)); else ph=log(max((1.+zc)*exp(5.*s)-zc,1e-4))/(5.*(1.+zc)*l0);
      float nm=500.*(1.+uZ*f); float amp=.13*mix(1.,.72,s*min(abs(zc),1.)); float y=amp*sin(6.28318*(ph*1.35)-uGo*4.2); float w=fwidth(q.y)*1.5; float slope=abs(dFdx(y))/max(fwidth(q.x),1e-5); float dd=abs(q.y-y)/sqrt(1.+slope*slope); vec3 c=hue(nm); float inv=smoothstep(760.,1000.,nm); float pulse=.75+.6*pow(.5+.5*sin(s*9.-uGo*1.8),6.); S+=c*(smoothstep(w*2.6,w*.4,dd)*2.6+exp(-dd*42.)*.62)*pulse*mix(1.,1.25,inv); }
  // The eye of the telescope
  vec2 t=q-vec2(X1+.09,0.); float rr=length(t*vec2(2.6,1.)); vec3 c=hue(obs); S+=vec3(.55,.62,.7)*smoothstep(.012,.0,abs(rr-.24))*.9; S=mix(S,c*.55+vec3(.02),smoothstep(.235,.225,rr)*.85); S+=c*exp(-rr*rr*9.)*.5;
  return S; }`;
