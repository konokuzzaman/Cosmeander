/** Spiral galaxies from one recipe. Lengths are in units of about half the galaxy's width. */
interface Spiral {
  m: number;
  wind: number;
  arm: number;
  sharp?: number;
  bul: number;
  bulR: number;
  bar?: number;
  dust: number;
  hii: number;
  blue: number;
  H?: number;
  flo?: number;
  warp?: number;
  off?: [number, number];
  disc?: number;
  R?: number;
  twist?: number;
}
const f = (x: number) => (Number.isInteger(x) ? `${x}.` : String(x));
const disc = (name: string, s: Spiral) => /* glsl */ `
void ${name}(vec3 p,inout vec3 e,inout float du){
  float r=length(p.xz), a0=atan(p.z,p.x), a=a0+uTime*.012; p.y-=${f(s.warp ?? 0)}*r*r*sin(a0*1.+.6);
  float H=${f(s.H ?? 0.028)}+.018*r, y=abs(p.y), edge=smoothstep(${f(s.R ?? 1.32)},${f((s.R ?? 1.32) * 0.45)},r), lay=exp(-y/H);
  vec2 c0=p.xz-vec2(${f(s.off?.[0] ?? 0)},${f(s.off?.[1] ?? 0)}); float rb=length(vec3(c0.x,p.y*1.4,c0.y)); vec3 gold=vec3(1.,.80,.55);
  e+=gold*exp(-rb*rb/${f(s.bulR * s.bulR)})*${f(s.bul)};
  if(y>${s.bar ? 'max(6.5*H,.3)' : '6.5*H'}||edge<.001) return; // far from the disc there is only the light of the old stars
  vec3 q=vec3(cos(a)*r,p.y,sin(a)*r); float N=N3(q*1.35).r, N2=N3(q*.62+.3).r-.5, F=dt(q*2.4);
  float bl=${f(s.bar ?? 0)}; float ph=${f(s.m)}*a-${f(s.wind * 1.45)}*log(max(r,bl*.92)+.06)+N2*${f((s.flo ?? 0.3) * 4)}+${f(s.twist ?? 0)};
  if(bl>0.){ vec2 u=vec2(q.x,q.z); float w=.055+.03*(1.-abs(u.x)/bl); float k=exp(-pow(u.y/w,2.))*smoothstep(bl*1.12,bl*.8,abs(u.x))*exp(-y/.05); e+=gold*k*(1.6+.9*N); du+=exp(-pow((u.y-sign(u.x)*.035)/.012,2.))*smoothstep(bl,bl*.5,abs(u.x))*smoothstep(.05,.14,r)*exp(-y/.02)*${f(s.dust)}*.6; }
  float in1=smoothstep(max(bl*.86,.05),max(bl*1.05,.2),r); float arm=pow(.5+.5*cos(ph),${f(s.sharp ?? 3)})*in1, lane=pow(.5+.5*cos(ph+.9),7.)*in1; arm=mix(arm,smoothstep(.35,.85,F),${f(s.flo ?? 0.3)});
  vec3 col=mix(gold,vec3(.44,.62,1.),smoothstep(.08,.6,r)*${f(s.blue)}); e+=col*lay*edge*1.9*(${f(s.disc ?? 0.16)}+${f(s.arm)}*arm*(.12+1.6*F*F))*exp(-r*1.15)*3.2;
  e+=vec3(1.,.22,.40)*lay*edge*(arm*.9+.1)*smoothstep(.56,.80,N3(q*3.1+.2).b*.55+F*.5)*${f(s.hii * 3.4)}*exp(-r*.5);
  du+=exp(-y/(H*.55))*(lane*.8+.35*smoothstep(.55,.85,N))*smoothstep(.05,.17,r)*edge*(.3+1.2*N)*${f(s.dust)};
}`;
const frame = (R: number, body: string, steps = 1.4, opa = 30, after = '', thin = false) =>
  /* glsl */ `vec3 draw(vec3 o,vec3 d){ vec3 S=vec3(0.); float T=1.; vec2 sp=sph(o,d,${f(R)}); if(sp.y>0.&&sp.x<1e8){ float t=max(sp.x,0.), n=max(float(uSteps)*${f(steps)}*(sp.y-t)/${f(2 * R)},12.), ds=(sp.y-t)/n; t+=ds*ign(); for(int i=0;i<200;i++){ if(float(i)>=n||T<.02) break; vec3 p=o+d*t; vec3 e=vec3(0.); float du=0.; ${body} ${thin ? 'float dl=ds*mix(.42,1.7,smoothstep(.03,.22,abs(p.y))); if(t>sp.y) break;' : 'float dl=ds;'} S+=T*e*dl; T*=exp(-du*dl*${f(opa)}); t+=dl; } } S*=1.5; ${after} return S+sky(d)*T*.8; }`;
const one = (s: Spiral, R = 1.6, steps = 1.4, after = '') =>
  disc('gal', s) + frame(R, 'gal(p,e,du);', steps, 30, after + (s.blue > 0.65 ? KNOTS(s) : ''), true);

/** Bright young clusters strung along the arms. */
const KNOTS = (s: Spiral) =>
  `if(T>.05) for(int i=0;i<54;i++){ vec3 h=h3(vec3(float(i),6.,2.)); float r=.24+h.x*.92, a=(${f(s.wind * 1.45)}*log(max(r,${f((s.bar ?? 0) * 0.92)})+.06)-${f(s.twist ?? 0)}+6.28318*floor(h.y*${f(s.m)})+(h.z-.5)*1.5)/${f(s.m)}-uTime*.012; vec3 q=vec3(cos(a)*r,0.,sin(a)*r); S+=pt(o,d,q,h.z>.72?vec3(1.,.45,.58):vec3(.66,.82,1.),.05+.07*fract(h.y*7.))*T; }`;
const swarmOf = (n: number, R: number, c: string, k: number) =>
  `for(int i=0;i<${n};i++){ vec3 h=h3(vec3(float(i),4.,9.))*2.-1.; S+=pt(o,d,h*${f(R)},${c},${f(k)})*max(T,.3); }`;
const turn = (a: number, b: number) =>
  `mat3(${f(+Math.cos(a).toFixed(4))},${f(+(Math.sin(a) * Math.sin(b)).toFixed(4))},${f(+(-Math.sin(a) * Math.cos(b)).toFixed(4))},0.,${f(+Math.cos(b).toFixed(4))},${f(+Math.sin(b).toFixed(4))},${f(+Math.sin(a).toFixed(4))},${f(+(-Math.cos(a) * Math.sin(b)).toFixed(4))},${f(+(Math.cos(a) * Math.cos(b)).toFixed(4))})`;

export const GALAXY_GLSL: Record<string, string> = {
  triangulum: one(
    {
      m: 2,
      wind: 4.2,
      arm: 2.2,
      bul: 1.1,
      bulR: 0.085,
      dust: 0.45,
      hii: 9,
      blue: 1.15,
      flo: 0.55,
      disc: 0.14,
      sharp: 2,
    },
    1.6,
    1.4,
    `S+=pt(o,d,vec3(.62,.0,-.55),vec3(1.,.35,.5),.5)*T;`,
  ),
  m83: one({
    m: 2,
    wind: 4.6,
    arm: 2.9,
    bul: 2.4,
    bulR: 0.11,
    bar: 0.3,
    dust: 1.0,
    hii: 9,
    blue: 1.0,
    flo: 0.16,
    sharp: 5,
    disc: 0.12,
  }),
  ngc891: one(
    {
      m: 2,
      wind: 5.5,
      arm: 1.3,
      bul: 2.8,
      bulR: 0.2,
      dust: 3.2,
      hii: 2,
      blue: 0.5,
      H: 0.022,
      flo: 0.4,
      disc: 0.55,
      R: 1.5,
      warp: 0.004,
    },
    1.6,
    1.9,
  ),
  m106: one({
    m: 2,
    wind: 5.8,
    arm: 2.2,
    bul: 3.0,
    bulR: 0.17,
    dust: 1.3,
    hii: 6,
    blue: 0.9,
    flo: 0.22,
    sharp: 4,
    disc: 0.2,
  }),
  phantom: one({
    m: 2,
    wind: 5.6,
    arm: 3.0,
    bul: 1.7,
    bulR: 0.1,
    dust: 0.8,
    hii: 8,
    blue: 1.15,
    flo: 0.08,
    sharp: 7,
    disc: 0.08,
  }),
  fireworks: one({
    m: 4,
    wind: 4.8,
    arm: 2.7,
    bul: 1.3,
    bulR: 0.08,
    dust: 0.7,
    hii: 12,
    blue: 1.1,
    flo: 0.4,
    disc: 0.1,
    off: [0.03, 0.02],
  }),
  greatbar: one({
    m: 2,
    wind: 3.6,
    arm: 3.4,
    bul: 3.2,
    bulR: 0.11,
    bar: 0.6,
    dust: 1.2,
    hii: 6,
    blue: 1.05,
    flo: 0.08,
    sharp: 7,
    disc: 0.06,
  }),
  sunflower: one({
    m: 6,
    wind: 7.5,
    arm: 1.5,
    bul: 2.9,
    bulR: 0.16,
    dust: 1.1,
    hii: 4,
    blue: 0.85,
    flo: 0.75,
    disc: 0.28,
  }),
  m100: one({
    m: 2,
    wind: 5.2,
    arm: 2.6,
    bul: 2.6,
    bulR: 0.13,
    bar: 0.18,
    dust: 0.9,
    hii: 5,
    blue: 1.0,
    flo: 0.18,
    sharp: 5,
    disc: 0.14,
  }),
  bode: one({
    m: 2,
    wind: 6.4,
    arm: 2.3,
    bul: 3.2,
    bulR: 0.23,
    dust: 0.9,
    hii: 3.4,
    blue: 0.95,
    flo: 0.12,
    sharp: 5,
    disc: 0.12,
  }),
  m101: one(
    {
      m: 4,
      wind: 5.2,
      arm: 2.6,
      bul: 1.7,
      bulR: 0.1,
      dust: 0.65,
      hii: 8,
      blue: 1.1,
      flo: 0.35,
      disc: 0.1,
      off: [0.05, -0.03],
      R: 1.42,
    },
    1.7,
  ),
  barred: one({
    m: 2,
    wind: 4.4,
    arm: 3.4,
    bul: 3.0,
    bulR: 0.1,
    bar: 0.52,
    dust: 1.0,
    hii: 5,
    blue: 1.05,
    flo: 0.1,
    sharp: 7,
    disc: 0.07,
  }),
  blackeye:
    disc('gal', {
      m: 2,
      wind: 8,
      arm: 0.7,
      bul: 3.6,
      bulR: 0.22,
      dust: 0.25,
      hii: 1.2,
      blue: 0.45,
      flo: 0.25,
      disc: 0.42,
    }) +
    frame(
      1.6,
      `gal(p,e,du); { float r=length(p.xz), a=atan(p.z,p.x); vec3 q=vec3(p.x*1.6,p.y*4.,p.z*1.6); float k=exp(-abs(p.y)/.035)*smoothstep(.08,.16,r)*smoothstep(.46,.30,r)*(.35+.65*smoothstep(-.6,.5,cos(a-1.45))); du+=k*smoothstep(.30,.62,N3(q).r+.18*dt(q*2.))*3.6; }`,
    ),
  needle: one(
    {
      m: 2,
      wind: 6,
      arm: 1.2,
      bul: 2.6,
      bulR: 0.17,
      dust: 2.3,
      hii: 1.6,
      blue: 0.6,
      H: 0.016,
      flo: 0.3,
      disc: 0.55,
      R: 1.6,
      warp: 0.012,
    },
    1.65,
    1.9,
  ),
  sculptor: one(
    {
      m: 2,
      wind: 5.6,
      arm: 1.7,
      bul: 2.4,
      bulR: 0.12,
      bar: 0.24,
      dust: 1.7,
      hii: 5,
      blue: 0.75,
      flo: 0.55,
      disc: 0.32,
    },
    1.6,
    1.6,
  ),
  lmc:
    disc('gal', {
      m: 1,
      wind: 2.6,
      arm: 1.1,
      bul: 0,
      bulR: 0.2,
      dust: 0.25,
      hii: 7,
      blue: 1.2,
      flo: 0.8,
      disc: 0.16,
      R: 1.35,
    }) +
    frame(
      1.6,
      `gal(p,e,du); { vec2 u=mat2(.88,-.47,.47,.88)*(p.xz-vec2(.12,-.06)); float b=exp(-pow(u.y/.13,2.))*smoothstep(.72,.35,abs(u.x))*exp(-abs(p.y)/.05); e+=vec3(1.,.88,.72)*b*(.5+1.1*dt(vec3(u.x*1.6,p.y,u.y*1.6))); vec3 t=p-vec3(-.52,.02,-.44); float g=length(t), w=N3(p*3.2).r; e+=vec3(1.,.28,.42)*smoothstep(.17+.22*(w-.5),.01,g)*(.3+3.*rdg(p*2.4,.10))*2.4; e+=vec3(.8,.9,1.)*exp(-g*g*2600.)*18.; }`,
      1.4,
      30,
      `for(int i=0;i<26;i++){ vec3 h=h3(vec3(float(i),2.,5.))*2.-1.; S+=pt(o,d,vec3(h.x,h.y*.05,h.z)*.95,vec3(.7,.84,1.),.10)*T; }`,
    ),
  smc: frame(
    1.6,
    `{ vec3 q=p; q.xz=mat2(.8,-.6,.6,.8)*q.xz; float w=N3(p*.7+.2).r-.5; vec3 u=q*vec3(.72,2.6,1.7)+vec3(w*.35,0.,w*.5+.12*q.x); float r=length(u), F=dt(p*2.2), k=exp(-r*r*3.6); e+=mix(vec3(1.,.86,.70),vec3(.5,.68,1.),smoothstep(.1,.7,r+w))*k*(.22+1.9*F*F)*2.1; e+=vec3(1.,.26,.4)*smoothstep(.70,.9,N3(p*3.+.6).b*.55+F*.52)*k*7.; du+=k*smoothstep(.62,.9,N3(p*1.7+.5).r)*.12; }`,
    1.4,
    30,
    `S+=pt(o,d,vec3(.95,.55,.62),vec3(1.,.86,.62),.55); for(int i=0;i<22;i++){ vec3 h=h3(vec3(float(i),7.,3.))*2.-1.; S+=pt(o,d,h*vec3(.9,.25,.6),vec3(.72,.85,1.),.09)*T; }`,
  ),
  cena: frame(
    1.75,
    `{ float r=length(p*vec3(1.,1.12,1.)); e+=vec3(1.,.84,.62)*(exp(-r*4.2)*1.15+exp(-r*r*26.)*1.6); vec3 q=p; q.xy=mat2(.94,-.34,.34,.94)*q.xy; float a=atan(q.z,q.x), rr=length(q.xz); q.y-=.075*sin(a*1.+rr*5.)*smoothstep(.1,.7,rr); float n=N3(vec3(q.x*1.5,q.y*4.,q.z*1.5)).r, F=dt(vec3(q.x*2.2,q.y*3.5,q.z*2.2)); float k=exp(-pow(q.y/(.035+.05*rr),2.))*smoothstep(.12,.3,rr)*smoothstep(1.02,.72,rr+.2*(n-.5)); du+=k*(.10+2.*smoothstep(.42,.80,n*.6+F*.5))*.55; e+=(vec3(.42,.6,1.)*smoothstep(.55,.9,F)+vec3(1.,.25,.38)*smoothstep(.72,.92,N3(q*3.4).b*.6+F*.45)*1.6)*k*2.2; vec3 j=normalize(vec3(-.55,.82,.16)); float l=dot(p,j), b=length(p-j*l); float jw=.012+.055*abs(l); e+=vec3(.42,.5,1.)*exp(-pow(b/jw,2.))*smoothstep(.10,.25,abs(l))*exp(-abs(l)*1.1)*(.35+.9*N3(p*2.6-j*sign(l)*uTime*.05).r)*(l>0.?1.:.45)*1.3; float lob=length((p-j*sign(l)*1.22)*vec3(1.,1.,1.)); e+=vec3(.36,.36,.95)*smoothstep(.42,.05,lob+.25*(N3(p*1.6).r-.5))*.34*N3(p*3.).b; }`,
    1.6,
    34,
    swarmOf(24, 1.2, 'vec3(1.,.85,.66)', 0.06),
  ),
  antennae:
    `
float tail(vec3 p,vec2 c,float R,float a0,float a1,out float u){ vec2 q=p.xz-c; float a=atan(q.y,q.x); float m=.5*(a0+a1); a=m+mod(a-m+3.14159,6.28318)-3.14159; u=clamp((a-a0)/(a1-a0),0.,1.); float x=mix(a0,a1,u); vec3 k=vec3(c.x+R*cos(x),.25*u*u,c.y+R*sin(x)); return length(p-k); }
` +
    frame(
      2.2,
      `{ float w=N3(p*.8).r-.5, F=dt(p*2.3), N=N3(p*1.5+.2).r; for(int k=0;k<2;k++){ vec3 c=k==0?vec3(-.20,.02,-.16):vec3(.22,-.02,.18); vec3 q=p-c; q.y+=(k==0?.35:-.30)*q.x; float r=length(q*vec3(1.,3.2,1.)), a=atan(q.z,q.x); float arm=pow(.5+.5*cos(2.*a-5.*log(r+.07)*(k==0?1.:-1.)+w*5.+uTime*.02),3.); e+=vec3(1.,.78,.52)*exp(-dot(q,q)*170.)*5.; e+=mix(vec3(1.,.76,.52),vec3(.5,.66,1.),smoothstep(.1,.42,r))*exp(-r*4.6)*(.4+3.4*arm*F)*1.6; e+=vec3(1.,.22,.36)*exp(-r*4.)*smoothstep(.62,.88,N3(p*3.4+.4).b*.6+F*.5)*9.; du+=exp(-r*4.4)*smoothstep(.40,.75,N)*2.4; } float br=length(p*vec3(1.,2.6,1.)-vec3(.02,0.,.03)); du+=exp(-br*br*22.)*smoothstep(.35,.7,N)*2.4; float u; float b=tail(p,vec2(-.92,-.62),.78,.35,3.9,u); float th=.045+.10*u; e+=vec3(.62,.70,.95)*exp(-b*b/(th*th))*(1.-u*.75)*(.25+1.*F)*2.; b=tail(p,vec2(.92,.62),.80,-2.8,1.0,u); th=.045+.11*u; e+=vec3(.66,.72,.95)*exp(-b*b/(th*th))*(1.-u*.75)*(.25+1.*F)*2.; }`,
      1.7,
      26,
    ),
  quintet:
    disc('ga', {
      m: 2,
      wind: 5,
      arm: 2.0,
      bul: 2.8,
      bulR: 0.2,
      dust: 0.8,
      hii: 3,
      blue: 0.7,
      flo: 0.3,
      disc: 0.24,
    }) +
    disc('gb', {
      m: 2,
      wind: 4.2,
      arm: 2.2,
      bul: 2.6,
      bulR: 0.17,
      bar: 0.4,
      dust: 0.7,
      hii: 3,
      blue: 0.75,
      flo: 0.2,
      sharp: 5,
      disc: 0.16,
    }) +
    disc('gc', {
      m: 3,
      wind: 4,
      arm: 2.2,
      bul: 1.0,
      bulR: 0.1,
      dust: 0.3,
      hii: 7,
      blue: 1.3,
      flo: 0.7,
      disc: 0.14,
    }) +
    `
const mat3 MA=${turn(0.4, 0.9)}, MB=${turn(-0.7, 1.1)}, MC=${turn(0.2, 0.7)};
` +
    frame(
      2.0,
      `{ vec3 a=MA*(p-vec3(.30,.34,.05)); if(dot(a,a)<.55) { vec3 x=vec3(0.); float y=0.; ga(a*2.1,x,y); e+=x*1.5; du+=y; } a=MB*(p-vec3(-.34,.40,-.1)); if(dot(a,a)<.5){ vec3 x=vec3(0.); float y=0.; gb(a*2.2,x,y); e+=x*1.6; du+=y; } a=MC*(p-vec3(-.62,-.52,.75)); if(dot(a,a)<.45){ vec3 x=vec3(0.); float y=0.; gc(a*2.3,x,y); e+=x*1.4; du+=y*.6; } vec3 q=p-vec3(.52,-.42,-.2); float r=length(q*vec3(1.,1.2,1.)); e+=vec3(1.,.82,.60)*(exp(-r*9.)*2.2+exp(-r*r*240.)*5.); q=p-vec3(.06,.18,-.02); r=length(q*vec3(1.1,1.,1.)); e+=vec3(1.,.80,.56)*(exp(-r*12.)*2.+exp(-r*r*300.)*5.); float k=length(vec2(p.x-.12-.25*(p.y-.1)*(p.y-.1),p.z)); e+=vec3(.95,.42,.36)*exp(-k*k*260.)*smoothstep(.75,.1,abs(p.y-.15))*dt(p*2.4)*1.3; float s=length(vec2(p.y-.74+.5*(p.x+.1)*(p.x+.1),p.z)); e+=vec3(.55,.66,.95)*exp(-s*s*170.)*smoothstep(1.2,.1,abs(p.x+.1))*(.1+.6*dt(p*2.))*.9; }`,
      1.7,
      26,
      swarmOf(18, 1.7, 'vec3(1.,.8,.6)', 0.08),
    ),
  ic1101: frame(
    2.4,
    `{ float r=length(p*vec3(1.,1.28,1.)); e+=vec3(1.,.80,.55)*(exp(-r*3.1)*.85+exp(-r*r*34.)*2.2+.10*exp(-r*1.4)); }`,
    1.0,
    1,
    `for(int i=0;i<70;i++){ vec3 h=h3(vec3(float(i),3.,11.))*2.-1.; h*=(.35+1.6*float(i)/70.)/max(length(h),.3); vec3 q=o-h; float b=length((q-d*dot(q,d))*vec3(1.,1.+.8*fract(float(i)*.37),1.)), s=.010+.028*fract(float(i)*.618); S+=mix(vec3(1.,.78,.54),vec3(.62,.76,1.),step(.82,fract(float(i)*.71)))*(exp(-b/s*1.6)*.75+exp(-b*b/(s*s)*9.)*1.2); }`,
  ),
};
