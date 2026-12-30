import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/** Ways to paint the finished picture. The world, its light and its sizes stay true underneath. */
export interface Look {
  id: string;
  name: string;
  line: string;
}
export const LOOKS: Look[] = [
  { id: 'real', name: 'Real', line: 'As a camera would see it' },
  { id: 'anime', name: 'Anime', line: 'Clean colours, soft lines and big skies' },
  { id: 'oil', name: 'Oil painting', line: 'Thick brush strokes on canvas' },
  { id: 'water', name: 'Watercolour', line: 'Light washes on rough paper' },
  { id: 'swirl', name: 'Swirls', line: 'Rushing strokes, after the painters of the 1880s' },
  { id: 'sketch', name: 'Pencil sketch', line: 'Drawn by hand on white paper' },
  { id: 'ink', name: 'Ink', line: 'Pen lines and shading on old paper' },
  { id: 'neon', name: 'Neon', line: 'Glowing edges in the dark' },
  { id: 'pixel', name: 'Pixel', line: 'Like a game from 1992' },
];
const VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = /* glsl */ `varying vec2 vUv; uniform sampler2D tC,tT,tK; uniform highp sampler2D tD; uniform vec2 uR,uNF,uDrift; uniform float uTime,uS,uHasD;
float h1(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h2(vec2 p){ return vec2(h1(p),h1(p+37.7)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.03+7.)*.27+vn(p*4.1+3.)*.15+vn(p*8.3+1.)*.08; }
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
float Z(vec2 u){ if(uHasD<.5) return 1e5; float d=textureLod(tD,u,0.).r; return d>.9999985?1e5:uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
vec3 sat(vec3 c,float k){ return max(mix(vec3(lum(c)),c,k),0.); }
/** Direction of the brush here, along the edges, and how clear it is. */
vec3 flow(vec2 u){ vec3 t=textureLod(tT,u,0.).xyz; float E=t.x,G=t.y,F=t.z, q=sqrt((E-G)*(E-G)+4.*F*F), l1=.5*(E+G+q), l2=.5*(E+G-q); vec2 v=vec2(l1-E,-F); float n=length(v); v=n>1e-7?v/n:vec2(0.,1.); return vec3(v,l1+l2>1e-7?(l1-l2)/(l1+l2):0.); }
/** Outlines: where the distance jumps, and where colours meet. */
float lineD(vec2 u,vec2 w){ if(uHasD<.5) return 0.; float z=Z(u); if(z>2e4&&Z(u+w)>2e4&&Z(u-w)>2e4) return 0.; float q=1./z,a=1./Z(u+vec2(w.x,0.)),b=1./Z(u-vec2(w.x,0.)),c=1./Z(u+vec2(0.,w.y)),d=1./Z(u-vec2(0.,w.y)); float e=max(abs(a+b-2.*q),abs(c+d-2.*q))/q; return smoothstep(.07,.26,e)*smoothstep(2.,16.,z)*(1.-.75*smoothstep(600.,4000.,z)); } // one over the distance is straight across flat ground, so only true edges are drawn
float lineC(vec2 u,vec2 w,float k){ vec3 t=textureLod(tT,u,0.).xyz; vec2 n=normalize(vec2(t.x-t.y+1e-6+sqrt((t.x-t.y)*(t.x-t.y)+4.*t.z*t.z),2.*t.z)); float a=0.,b=0.,wa=0.,wb=0.; for(int i=-5;i<=5;i++){ float x=float(i), l=lum(textureLod(tC,u+n*w*x*.8,0.).rgb), g=exp(-x*x*.5), h=exp(-x*x*.15); a+=l*g; wa+=g; b+=l*h; wb+=h; } float d=a/wa-.985*b/wb; return 1.-smoothstep(-k,0.,d-.0) ; }
`;
const TENSOR = /* glsl */ `void main(){ vec2 d=1./uR*uS; vec3 a=textureLod(tC,vUv+vec2(-d.x,-d.y),0.).rgb,b=textureLod(tC,vUv+vec2(0.,-d.y),0.).rgb,c=textureLod(tC,vUv+vec2(d.x,-d.y),0.).rgb,e=textureLod(tC,vUv+vec2(-d.x,0.),0.).rgb,f=textureLod(tC,vUv+vec2(d.x,0.),0.).rgb,g=textureLod(tC,vUv+vec2(-d.x,d.y),0.).rgb,h=textureLod(tC,vUv+vec2(0.,d.y),0.).rgb,i=textureLod(tC,vUv+vec2(d.x,d.y),0.).rgb; vec3 X=(c+2.*f+i-a-2.*e-g)*.25, Y=(g+2.*h+i-a-2.*b-c)*.25; gl_FragColor=vec4(dot(X,X),dot(Y,Y),dot(X,Y),1.); }`;
const SMOOTH = /* glsl */ `void main(){ vec2 d=2.2/uR*uS; vec4 s=vec4(0.); float w=0.; for(int y=-3;y<=3;y++) for(int x=-3;x<=3;x++){ float k=exp(-float(x*x+y*y)*.16); s+=textureLod(tK,vUv+vec2(float(x),float(y))*d,0.)*k; w+=k; } gl_FragColor=s/w; }`;
/** Anisotropic Kuwahara filter: flattens areas into strokes that follow the shapes, and keeps edges sharp. */
const BRUSH = /* glsl */ `uniform float uRad; void main(){ vec3 fl=flow(vUv); float A=fl.z, R=uRad, a=R*clamp((1.+A)/1.,.5,2.), b=R*clamp(1./(1.+A),.5,2.); vec2 v=fl.xy; float c=v.x,s=v.y; mat2 S=mat2(c/a,-s/b,s/a,c/b); vec4 m[8]; vec3 q[8]; for(int i=0;i<8;i++){ m[i]=vec4(0.); q[i]=vec3(0.); }
  int mx=int(ceil(sqrt(a*a*c*c+b*b*s*s))), my=int(ceil(sqrt(a*a*s*s+b*b*c*c))); mx=min(mx,11); my=min(my,11); vec2 px=1./uR; const float ze=.33, et=.62;
  for(int y=-my;y<=my;y++) for(int x=-mx;x<=mx;x++){ vec2 o=vec2(float(x),float(y)), u=S*o; float r2=dot(u,u); if(r2>1.) continue; vec3 C=textureLod(tC,vUv+o*px,0.).rgb; float w[8], sum=0., z, vx, vy; vec2 p=u*2.; vx=ze-et*p.x*p.x; vy=ze-et*p.y*p.y; z=max(0.,p.y+vx); w[0]=z*z; z=max(0.,-p.x+vy); w[2]=z*z; z=max(0.,-p.y+vx); w[4]=z*z; z=max(0.,p.x+vy); w[6]=z*z; p=.70711*vec2(p.x-p.y,p.x+p.y); vx=ze-et*p.x*p.x; vy=ze-et*p.y*p.y; z=max(0.,p.y+vx); w[1]=z*z; z=max(0.,-p.x+vy); w[3]=z*z; z=max(0.,-p.y+vx); w[5]=z*z; z=max(0.,p.x+vy); w[7]=z*z; for(int k=0;k<8;k++) sum+=w[k]; float g=exp(-3.1*r2)/max(sum,1e-5); for(int k=0;k<8;k++){ float ww=w[k]*g; m[k]+=vec4(C*ww,ww); q[k]+=C*C*ww; } }
  vec4 o=vec4(0.); for(int k=0;k<8;k++){ vec3 M=m[k].rgb/max(m[k].w,1e-5); vec3 V=abs(q[k]/max(m[k].w,1e-5)-M*M); float w=1./(1.+pow(900.*(V.r+V.g+V.b),4.)); o+=vec4(M*w,w); } gl_FragColor=vec4(o.rgb/max(o.w,1e-9),1.); }`;
const BODY: Record<string, string> = {
  anime: `void main(){ vec2 w=1.15*uS/uR; vec3 k=textureLod(tK,vUv,0.).rgb, c=k; float z=Z(vUv), sky=uHasD>.5?step(5e4,z):0., l=lum(c); float n=3., q=l*n, b=(floor(q)+smoothstep(.32,.68,fract(q)))/n; b=mix(b,l,.35+.35*sky); c*=mix(1.,(b+.02)/(l+.02),.85); c=sat(c,1.55+.15*sky); float sh=1.-smoothstep(.12,.46,b); c=mix(c,c*vec3(.74,.80,1.22)+vec3(.012,.018,.05),sh*.75); c=mix(c,c*vec3(1.08,1.03,.90)+vec3(.03,.02,.0),smoothstep(.55,.95,b)*.6); c=pow(max(c,0.),vec3(.80));
    if(sky>.5){ float wh=1.-smoothstep(.10,.34,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b))); wh*=smoothstep(.35,.7,l); c=mix(c,mix(vec3(.70,.74,.93),vec3(1.,.985,.96),smoothstep(.62,.74,l)),wh*.80); }
    float ln=max(lineD(vUv,w),lineC(vUv,w,.10)*.55*(1.-sky*.9)); c=mix(c,c*vec3(.26,.20,.30),ln*.85); vec3 gl=vec3(0.); for(int i=0;i<12;i++){ float a=float(i)*2.4, r=sqrt(float(i)+.5)*9.*uS; vec3 s=textureLod(tK,vUv+vec2(cos(a),sin(a))*r/uR,0.).rgb; gl+=max(s-.62,0.); } c=1.-(1.-c)*(1.-gl/12.*.7); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  oil: `void main(){ vec3 f=flow(vUv); vec2 d=f.xy/uR, g=vec2(-f.y,f.x); vec2 gp=vUv*uR/uS; float hh=0.,hx=0.; for(int j=0;j<2;j++){ float s=0.; vec2 o=j==0?vec2(0.):g*1.4*uS/uR; vec2 a=vUv+o,b=a; float ww=0.; for(int i=0;i<12;i++){ float w=exp(-float(i*i)*.018); s+=w*(vn(a*uR/uS/2.3)+vn(b*uR/uS/2.3)); ww+=2.*w; a+=flow(a).xy/uR*2.6*uS; b-=flow(b).xy/uR*2.6*uS; } if(j==0) hh=s/ww; else hx=s/ww; }
    vec3 c=textureLod(tK,vUv+g*(hh-.5)*13.*uS/uR,0.).rgb; vec3 src=textureLod(tC,vUv,0.).rgb, base=textureLod(tK,vUv,0.).rgb; float hard=max(lineC(vUv,1.2*uS/uR,.08),lineD(vUv,1.2*uS/uR)); c=mix(c,base,smoothstep(.0,.5,hard)*.8); c+=clamp(src-base,-.22,.22)*.62; float l=lum(c); c=sat(c,1.30); c=mix(c,c*c*(3.-2.*c),.32); hh=clamp((hh-.5)*2.6+.5,0.,1.); hx=clamp((hx-.5)*2.6+.5,0.,1.); c*=1.+(hh-.5)*.34; float re=(hx-hh)*2.2; c+=vec3(1.,.96,.88)*max(re,0.)*(.10+.30*l)-vec3(.8,.9,1.)*max(-re,0.)*.13; vec2 cv=gp*.52; float we=sin(cv.x*3.1416)*sin(cv.y*3.1416); c*=1.+we*.028+(vn(gp*.5)-.5)*.05; c=mix(c,c*vec3(1.05,1.,.92),.6); c*=1.-hard*.34; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  water: `void main(){ vec2 gp=vUv*uR/uS; vec2 wb=(vec2(fb(gp*.018),fb(gp*.018+40.))-.5)*7.*uS/uR; vec2 u=vUv+wb; vec3 k=textureLod(tK,u,0.).rgb; k+=clamp(textureLod(tC,u,0.).rgb-k,-.2,.2)*.45; vec2 e=2.4*uS/uR; vec3 gx=textureLod(tK,u+vec2(e.x,0.),0.).rgb-textureLod(tK,u-vec2(e.x,0.),0.).rgb, gy=textureLod(tK,u+vec2(0.,e.y),0.).rgb-textureLod(tK,u-vec2(0.,e.y),0.).rgb; float ed=smoothstep(.05,.42,sqrt(dot(gx,gx)+dot(gy,gy))); float l=lum(k); vec3 c=sat(k,1.30); c=mix(c,floor(c*7.+.5)/7.,.30); c=pow(max(c,0.),vec3(.72)); float wash=fb(gp*.010+3.)*.6+fb(gp*.045)*.4, gr=vn(gp*.62)*.5+vn(gp*1.31)*.5; float den=1.+(wash-.5)*.75+ed*.62+(gr-.5)*.20*(1.-l); vec3 paper=vec3(.985,.968,.93)*(.955+.06*gr); c=paper*pow(clamp(c,.02,1.),vec3(max(den,.2)));
    vec2 q=abs(vUv-.5)*2.; float m=max(q.x,q.y)+(fb(gp*.013+9.)-.5)*.20+(fb(gp*.06)-.5)*.05; c=mix(c,paper,smoothstep(.93,.975,m)); c*=1.-.16*exp(-pow((m-.93)/.016,2.)); float ln=max(lineC(u,1.1*uS/uR,.07),lineD(u,1.1*uS/uR))*(.42+.30*vn(gp*.05)); c=mix(c,vec3(.23,.20,.24),ln*(1.-smoothstep(.90,.95,m))); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  swirl: `vec2 dirAt(vec2 u){ vec2 p=u*vec2(uR.x/uR.y,1.); vec3 f=flow(u); float sky=uHasD>.5?step(5e4,Z(u)):.6; vec2 w=vec2(0.); for(int i=0;i<7;i++){ vec2 c=(vec2(float(i)*.317+.12,.62+.30*fract(float(i)*.618))); c.x=mod(c.x+uDrift.x,2.1)-.1; vec2 d=p-c; float r=length(d), R=.10+.09*fract(float(i)*.37); w+=vec2(-d.y,d.x)/max(r,.01)*exp(-r*r/(R*R))*(mod(float(i),2.)<.5?1.:-1.)*1.5; } vec2 cu=vec2(vn(p*2.6+vec2(0.,9.))-.5,vn(p*2.6+vec2(17.,0.))-.5)*1.5+vec2(1.,.12); vec2 s=normalize(w+cu*.6); vec2 t=f.xy; if(dot(t,s)<0.) t=-t; float k=clamp(f.z*1.5-sky*.9,0.,1.); return normalize(mix(s,t,k)+1e-4); }
    void main(){ vec2 a=vUv,b=vUv; vec3 c=textureLod(tK,vUv,0.).rgb; float obj=uHasD>.5?1.-step(5e4,Z(vUv)):0.; float w=1., st=mix(2.6,1.25,obj)*uS, n=h1(floor(vUv*uR/uS/3.2)); vec2 g0=dirAt(vUv); for(int i=1;i<13;i++){ vec2 d=dirAt(a); a+=d*st/uR; d=dirAt(b); b-=d*st/uR; float k=exp(-float(i*i)*.012); c+=k*.5*(textureLod(tK,a,0.).rgb+textureLod(tK,b,0.).rgb); n+=k*.5*(h1(floor(a*uR/uS/3.2))+h1(floor(b*uR/uS/3.2))); w+=k; } c/=w; n/=w; float s=clamp((n-.5)*4.6+.5,0.,1.); float l=lum(c); c=sat(c,1.75); c=pow(max(c,0.),vec3(.88)); vec3 hi=mix(c*1.45+vec3(.05,.045,.0),vec3(1.,.93,.55)*max(l*1.7,.2),.30*smoothstep(.45,.8,l)), lo=c*vec3(.44,.52,.80); c=mix(lo,hi,s); if(obj>.5){ vec3 K=textureLod(tK,vUv,0.).rgb; K+=clamp(textureLod(tC,vUv,0.).rgb-K,-.25,.25)*.7; K=pow(max(sat(K,1.6),0.),vec3(.88))*(.80+.40*s); c=mix(c,K,.62); c*=1.-.62*max(lineC(vUv,1.2*uS/uR,.07),lineD(vUv,1.2*uS/uR)); } vec2 gg=vec2(-g0.y,g0.x)*1.2*uS/uR; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  sketch: `float grain(vec2 g){ return vn(g*.95)*.55+vn(g*2.1)*.45; } float strokes(vec2 g,float a,float w){ vec2 n=vec2(cos(a),sin(a)), q=vec2(dot(g,n)*.055,dot(g,vec2(-n.y,n.x))/w); q.y+=vn(vec2(q.x*1.7,floor(q.y*.12)))*1.1; float k=abs(fract(q.y)-.5)*2.; return smoothstep(.10,.75,k)*(.55+.45*vn(vec2(q.x*2.2,floor(q.y)*7.3))); }
    void main(){ vec2 gp=vUv*uR/uS, wb=(vec2(vn(gp*.05),vn(gp*.05+20.))-.5)*1.5*uS/uR, u=vUv+wb; vec3 k=mix(textureLod(tK,u,0.).rgb,textureLod(tC,u,0.).rgb,.35); float sky=uHasD>.5?step(5e4,Z(vUv)):0., l=pow(lum(k),.70); float g=grain(gp); vec3 paper=vec3(.972,.966,.95)*(.955+.05*g);
      float t=1.-l, p=0.; p+=strokes(gp,.85,3.1)*smoothstep(.18,.62,t)*.62; p+=strokes(gp+9.,2.25,3.3)*smoothstep(.40,.80,t)*.60; p+=strokes(gp+30.,.12,2.7)*smoothstep(.60,.95,t)*.62; p+=t*t*.34; p*=mix(1.,.50,sky); p*=.52+.75*smoothstep(.22,.72,g);
      vec2 w=1.1*uS/uR; float ln=max(lineC(u,w,.055),lineD(u,w)), l2=max(lineC(u+wb*1.6+vec2(1.6,-1.1)*uS/uR,w,.09),lineD(u+wb*1.6+vec2(1.6,-1.1)*uS/uR,w))*.45; float line=max(ln,l2)*(.62+.5*smoothstep(.15,.7,g))*(1.-sky*.45); float a=clamp(max(p,line*.92)+line*.15,0.,.95); vec3 lead=mix(vec3(.17,.17,.19),sat(k,1.2)*.45,.12); vec3 c=mix(paper,lead,a);
      vec2 e=abs(vUv-.5)*2.; float m=max(e.x,e.y)+(vn(gp*.045)-.5)*.10+(strokes(gp,.85,5.)-.5)*.05; c=mix(c,paper,smoothstep(.90,.99,m)); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  ink: `float hatch(vec2 g,float a,float s){ vec2 n=vec2(-sin(a),cos(a)); float w=vn(g*.05)*3.; return abs(fract(dot(g,n)/s+w*.12)-.5)*2.; } void main(){ vec2 gp=vUv*uR/uS, wb=(vec2(vn(gp*.09),vn(gp*.09+20.))-.5)*1.8*uS/uR, u=vUv+wb; vec3 k=textureLod(tK,u,0.).rgb; float l=pow(lum(k),.78); vec3 paper=vec3(.955,.915,.83)*(.94+.05*fb(gp*.02)+.05*vn(gp*.9)); float ink=0., br=.35+.65*vn(gp*.35); ink=max(ink,smoothstep(.62,.95,hatch(gp,.78,5.2))*smoothstep(.62,.46,l)); ink=max(ink,smoothstep(.60,.95,hatch(gp,2.36,5.2))*smoothstep(.42,.28,l)); ink=max(ink,smoothstep(.55,.92,hatch(gp,.05,4.2))*smoothstep(.26,.14,l)); ink=max(ink*br,smoothstep(.14,.04,l)*.9); float ln=max(lineC(u,1.05*uS/uR,.045),lineD(u,1.1*uS/uR)); ink=max(ink*.72,ln*(.75+.25*br)); vec3 c=paper*mix(vec3(1.),pow(clamp(sat(k,1.1)*1.25,0.,1.),vec3(.6)),.42); c=mix(c,vec3(.13,.10,.12),ink); vec2 q=abs(vUv-.5)*2.; c*=1.-.22*pow(max(q.x,q.y),6.); gl_FragColor=vec4(c,1.); }`,
  neon: `void main(){ vec3 k=textureLod(tK,vUv,0.).rgb, f=flow(vUv); float l=lum(k); vec3 g=vec3(0.); float e0=0.; for(int i=0;i<13;i++){ float a=float(i)*2.4, r=i==0?0.:sqrt(float(i))*3.4*uS; vec2 u=vUv+vec2(cos(a),sin(a))*r/uR; float e=max(lineC(u,1.15*uS/uR,.07),lineD(u,1.15*uS/uR)); if(i==0) e0=e; g+=e*exp(-r*r/(80.*uS*uS))*(.5+.5*cos(6.283*(vec3(.92,.42,.18)+atan(textureLod(tT,u,0.).z,textureLod(tT,u,0.).x-textureLod(tT,u,0.).y)*.16+vUv.x*.45+vUv.y*.3))); } vec3 hu=.55+.45*cos(6.283*(vec3(.92,.42,.18)+vUv.x*.45+vUv.y*.3)); vec3 c=vec3(.020,.012,.055)+sat(k,1.8)*vec3(.20,.14,.42)*(.35+l*1.1)+g*.17+e0*mix(hu,vec3(1.),.5); c*=.94+.06*sin(vUv.y*uR.y*1.5708/uS); gl_FragColor=vec4(clamp(c,0.,1.),1.); }`,
  pixel: `void main(){ float s=max(3.,floor(uR.y/216.)); vec2 id=floor(vUv*uR/s), u=(id+.5)*s/uR; vec3 c=textureLod(tC,u,0.).rgb*.4+(textureLod(tC,u+vec2(s*.25)/uR,0.).rgb+textureLod(tC,u-vec2(s*.25)/uR,0.).rgb)*.3; ivec2 b=ivec2(mod(id,4.)); int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); float d=(float(m[b.y*4+b.x])+.5)/16.-.5; c=sat(c,1.35); c=pow(c,vec3(.92)); c=floor(clamp(c+d*.115,0.,1.)*8.+.5)/8.; vec2 q=fract(vUv*uR/s); c*=1.-.07*step(s*.0+.86,max(q.x,q.y)); gl_FragColor=vec4(c,1.); }`,
};
const RAD: Record<string, number> = {
  anime: 4.2,
  oil: 6.2,
  water: 4.6,
  swirl: 3.0,
  sketch: 3,
  ink: 3.2,
  neon: 3.4,
  pixel: 0,
};

export class Art {
  look = 'real';
  private quad = new FullScreenQuad();
  private mats = new Map<string, THREE.ShaderMaterial>();
  private T = this.rt();
  private T2 = this.rt();
  private K = this.rt(false);
  private out = this.rt(false);
  private drift = 0;
  private was = 0;
  private u = {
    tC: { value: null as THREE.Texture | null },
    tT: { value: null as THREE.Texture | null },
    tK: { value: null as THREE.Texture | null },
    tD: { value: null as THREE.Texture | null },
    uR: { value: new THREE.Vector2() },
    uNF: { value: new THREE.Vector2(0.1, 100) },
    uDrift: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uS: { value: 1 },
    uHasD: { value: 0 },
    uRad: { value: 5 },
  };
  private rt(half = true) {
    return new THREE.WebGLRenderTarget(4, 4, {
      depthBuffer: false,
      type: half ? THREE.HalfFloatType : THREE.UnsignedByteType,
    });
  }
  get on() {
    return this.look !== 'real';
  }
  private mat(id: string, body: string) {
    let m = this.mats.get(id);
    if (!m)
      this.mats.set(
        id,
        (m = new THREE.ShaderMaterial({
          uniforms: this.u,
          vertexShader: VERT,
          fragmentShader: HEAD + body,
          depthTest: false,
          depthWrite: false,
        })),
      );
    return m;
  }
  private pass(r: THREE.WebGLRenderer, id: string, body: string, to: THREE.WebGLRenderTarget) {
    this.quad.material = this.mat(id, body);
    r.setRenderTarget(to);
    this.quad.render(r);
  }
  /** Paints t. Returns the new picture. */
  render(
    r: THREE.WebGLRenderer,
    t: THREE.WebGLRenderTarget,
    depth: THREE.Texture | null,
    cam: THREE.PerspectiveCamera,
    time: number,
  ): THREE.Texture {
    const w = t.width,
      h = t.height,
      k = Math.min(1, 1080 / h),
      u = this.u,
      W = Math.round(w * k),
      H = Math.round(h * k);
    if (this.K.width !== W || this.K.height !== H) {
      this.K.setSize(W, H);
      this.T.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
      this.T2.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
    }
    if (this.out.width !== w || this.out.height !== h) this.out.setSize(w, h);
    u.tC.value = t.texture;
    u.tD.value = depth;
    u.uHasD.value = depth ? 1 : 0;
    u.uNF.value.set(cam.near, cam.far);
    this.drift += (time - this.was) * 0.012;
    this.was = time;
    u.uDrift.value.x = this.drift;
    u.uTime.value = time;
    const s = h / 900;
    if (this.look !== 'pixel') {
      u.uR.value.set(w, h);
      u.uS.value = s;
      this.pass(r, 'tensor', TENSOR, this.T);
      u.tK.value = this.T.texture;
      this.pass(r, 'smooth', SMOOTH, this.T2);
      u.tT.value = this.T2.texture;
      u.uR.value.set(W, H);
      u.uRad.value = Math.max(2, RAD[this.look] * (H / 900));
      this.pass(r, 'brush', BRUSH, this.K);
      u.tK.value = this.K.texture;
    }
    u.uR.value.set(w, h);
    u.uS.value = s;
    this.pass(r, this.look, BODY[this.look], this.out);
    return this.out.texture;
  }
}
