import { heat, type Exo, type Skin, type SystemDef } from '../data/systems';
const h = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  o: Partial<HTMLElementTagNameMap[K]> = {},
  ...kids: (Node | string)[]
) => {
  const n = Object.assign(document.createElement(tag), { textContent: text }, o);
  n.append(...kids);
  return n;
};
const GASES = new Set<Skin>([
    'gas',
    'hot',
    'neptune',
    'puff',
    'iron',
    'mirror',
    'sand',
    'ember',
    'dive',
    'steam',
    'cloud',
  ]),
  BARE = new Set<Skin>(['dead', 'metal']);

// --- the sky over a planet of another star ------------------------------------
const VIEW = `precision highp float; uniform vec2 uR; uniform float uT,uHaze,uGas,uBare,uSea,uLava,uSeed,uIce; uniform vec3 uL,uLC,uUp,uLow,uA,uB,uC; uniform vec4 uS[3]; uniform vec3 uSC[3]; uniform vec4 uP[7]; uniform vec3 uPA[7],uPB[7]; uniform int uNS,uNP;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p,int k){ float s=0., a=.5; for(int i=0;i<9;i++){ if(i>=k) break; s+=a*n(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
float H(vec2 p,int k){ p+=uSeed*13.; if(uGas>.5){ vec2 q=p*.055+vec2(uT*.006,0.); float w=fb(q,3); return pow(fb(q*vec2(1.,2.1)+w*1.4,k>6?6:k),1.4)*13.-6.; } float m=fb(p*.021,k), r=1.-abs(2.*fb(p*.034+9.,k)-1.); float far=length(p-uSeed*13.); float y=(m*m*13.+r*r*r*15.*smoothstep(.35,.62,m)-3.9)*(.16+.84*smoothstep(14.,150.,far))*(1.-.55*smoothstep(.75,1.,dot(normalize(p-uSeed*13.+1e-3),normalize(vec2(uL.x,uL.z))))); return y+(uSea>.5?-.9:.9); }
vec3 sky(vec3 d){ float y=max(d.y,0.); vec3 c=mix(uLow,uUp,1.-exp(-y*3.6)); float m=max(dot(d,uL),0.); c+=uLC*(pow(m,6.)*.12+pow(m,60.)*.25)*(1.-uBare)*exp(-y*1.2); if(uGas>.5) c+=uB*uLC*.6*(fb(vec2(d.x/(y+.22)*2.+uT*.01,3./(y+.22)),5)-.4)*.35*exp(-y*2.); else if(uBare<.5){ vec2 q=d.xz/(y+.13); float cl=smoothstep(.52,.86,fb(q*vec2(.9,1.6)+uSeed+uT*.008,6))*smoothstep(.02,.2,y); c=mix(c,(uLow*1.15+uLC*.22+.05),cl*.7); } return c; }
void main(){ vec2 u=(gl_FragCoord.xy-.5*uR)/uR.x; vec3 d=normalize(vec3(u.x,u.y+.115,-.832)), o=vec3(0.,uGas>.5?6.5:3.4+max(H(vec2(0.),4),uSea>.5?0.:-9.),0.); float t=.4, hit=0.; for(int i=0;i<150;i++){ vec3 p=o+d*t; if(t>620.||p.y>26.&&d.y>0.) break; float y=max(H(p.xz,6),uSea>.5?0.:-99.), k=p.y-y; if(k<.0016*t){ hit=1.; break; } t+=k*.42+.002*t; }
 if(hit<.5&&d.y<-.001){ hit=1.; t=min(t,abs(o.y/d.y)); } vec3 c; if(hit>.5){ vec3 p=o+d*t; vec2 e=vec2(max(.02,.0016*t),0.); int K=9; float y=H(p.xz,K); vec3 nn; float sea=uSea>.5&&y<.02?1.:0.; if(sea>.5){ vec2 w=p.xz*1.4+uT*.5; float s=.055/(1.+t*.03); nn=normalize(vec3((fb(w,4)-.47)*s*3.,1.,(fb(w+7.,4)-.47)*s*3.)); vec3 r=reflect(d,nn); r.y=abs(r.y); float fr=.03+.97*pow(max(1.-max(dot(-d,nn),0.),0.),5.); c=uB*.10*uLC+sky(r)*fr; c+=uLC*pow(max(dot(r,uL),0.),340.)*5.+uLC*pow(max(dot(r,uL),0.),30.)*.25; }
 else { nn=normalize(vec3(y-H(p.xz+e.xy,K),e.x,y-H(p.xz+e.yx,K))); float g=fb(p.xz*1.7,5), s=max(dot(nn,uL),0.), sh=1.; vec3 q=p+vec3(0.,.05,0.); float a=.5; for(int i=0;i<22;i++){ float k=q.y+uL.y*a-H(q.xz+uL.xz*a,4); sh=min(sh,k*9./a+.5); if(sh<.02) break; a*=1.33; } sh=clamp(sh,0.,1.); vec3 al=mix(uA,uB,smoothstep(.35,.75,g)*.6*(uSea>.5?.35:1.)); al=mix(al,uC,uSea>.5?smoothstep(4.5,8.,y+g*3.)*smoothstep(.55,.8,nn.y):smoothstep(.8,.5,nn.y)*.6); if(uSea>.5) al=mix(vec3(.42,.34,.25),al,smoothstep(.05,.5,y)); if(uIce>.5) al=mix(al,vec3(.86,.92,.96),smoothstep(.5,.85,nn.y)*.8); if(uGas>.5){ al=mix(uC,uB,smoothstep(-5.,3.,y))*.55; s=s*.7+.25; } else al*=.55+.9*g*g+.35*n(p.xz*9.); c=al*(uLC*s*sh*1.5+mix(uUp,uLow,.5)*.8*(1.-uBare)+.012); if(uLava>.5){ float f=smoothstep(2.1,.2,y)*smoothstep(.55,.38,fb(p.xz*.22,7)); c+=vec3(1.,.24,.04)*f*(1.3+.4*sin(uT*.7+p.x)); } }
 float f=1.-exp(-pow(t*uHaze,1.25)); vec3 fog=mix(uLow,sky(normalize(vec3(d.x,uGas>.5?.004:.03,d.z))),uGas>.5?1.:.6); c=mix(c,fog,f*(1.-uBare)); }
 else { c=sky(d); float px=1./uR.x; vec3 S=vec3(0.); if(uBare>.5){ vec2 q=d.xy/abs(d.z)*170.; vec2 i=floor(q); float r=h(i); if(r>.975){ vec2 v=fract(q)-.5-(vec2(h(i+3.),h(i+5.))-.5)*.6; c+=vec3(1.,.95,.9)*exp(-dot(v,v)*46.)*pow(h(i+9.),3.)*2.2; } }
  for(int i=0;i<7;i++){ if(i>=uNP) break; vec4 P=uP[i]; vec2 v=(u-P.xy)/P.z; float r=length(v), k=P.z/px; if(r>1.6+3./k) continue; vec3 m=vec3(v,sqrt(max(1.-r*r,0.))); vec2 w=normalize(uS[0].xy-P.xy); float ph=P.w; vec3 l=normalize(vec3(w*sin(ph),cos(ph))); float li=smoothstep(-.05,.6,dot(m,l)); vec3 a=mix(uPA[i],uPB[i],smoothstep(.35,.65,fb(m.xy*vec2(1.5,4.)+float(i)*7.,5))); float cov=smoothstep(1.+1./k,1.-1./k,r); if(k<1.6) c+=uPB[i]*exp(-r*r*.7)*.8; else c=mix(c,c*(uBare>.5?0.:1.)*.92+a*li*uLC*1.15,cov); }
  for(int i=0;i<3;i++){ if(i>=uNS) break; vec4 P=uS[i]; vec2 v=u-P.xy; float r=length(v)/P.z, k=P.z/px, mu=sqrt(max(1.-r*r,0.)); float spot=smoothstep(.60,.72,fb(v/P.z*2.2+float(i)*3.+4.,5)); vec3 col=pow(uSC[i],vec3(2.1))*(.35+.75*pow(mu,.6))*(1.-spot*.5)*1.6+.03; c=mix(c,col,smoothstep(1.+1./k,1.-1./k,r)); S+=pow(uSC[i],vec3(1.3))*P.w*(exp(-max(r-1.,0.)*2.4)*.30*step(1.,r)+.0010/(dot(v,v)+.0009))*(uBare>.5?.35:1.); } c+=S; }
 c=c*1.5; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(.4545)); gl_FragColor=vec4(c+(h(gl_FragCoord.xy)-.5)/255.,1.); }`;
export function theirSky(page: HTMLElement, d: SystemDef, first: Exo) {
  let p = first,
    raf = 0;
  const wrap = h('div', '', { className: 'skybox' }),
    cv = h('canvas', '', { className: 'play sky' }),
    us = h('i'),
    tags = h('div'),
    note = h('p'),
    row = h('div', '', { className: 'row' });
  cv.setAttribute('aria-label', 'The sky over this planet');
  wrap.append(cv, h('span', '', {}, us, 'Our Sun, as we see it'), tags);
  const g = cv.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
  let U: (n: string) => WebGLUniformLocation | null = () => null;
  if (g) {
    const sh = (k: number, s: string) => {
        const o = g.createShader(k)!;
        g.shaderSource(o, s);
        g.compileShader(o);
        if (!g.getShaderParameter(o, g.COMPILE_STATUS)) console.error(g.getShaderInfoLog(o));
        return o;
      },
      pr = g.createProgram()!;
    g.attachShader(pr, sh(g.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }'));
    g.attachShader(pr, sh(g.FRAGMENT_SHADER, VIEW));
    g.linkProgram(pr);
    g.useProgram(pr);
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0);
    g.bindAttribLocation(pr, 0, 'a');
    g.vertexAttribPointer(g.getAttribLocation(pr, 'a'), 2, g.FLOAT, false, 0, 0);
    U = (n) => g.getUniformLocation(pr, n);
  }
  const deg = (r: number, a: number) => 2 * Math.asin(Math.min(0.98, (r * 0.00465) / a)) * 57.2958,
    WIDE = 62,
    lin = (c: string) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);
  let sun = [0.12, 0.05];
  const set = () => {
    const S = d.suns[0],
      gas = GASES.has(p.skin),
      bare = BARE.has(p.skin) || (p.r < 0.7 && !gas),
      raw = heat(S.t),
      top = Math.max(...raw),
      light = raw.map((v) => v / top),
      L2 = light.map((v) => 0.35 + 0.65 * v),
      q = p.c.map(lin),
      lum = (S.r * S.r * (S.t / 5772) ** 4) / (p.a * p.a),
      day = 0.35 + 0.65 * Math.min(1, lum ** 0.3),
      mul = (a: number[], b: number[], k: number) => a.map((v, i) => v * b[i] * k),
      size = deg(S.r, p.a) / WIDE / 2,
      sy = Math.min(0.085, 0.12 - size * 0.2);
    sun = [0.13, sy];
    const suns: number[][] = [[...sun, Math.max(size, 0.0012), size < 0.0012 ? 0.6 : 1]],
      sc = [light];
    if (d.suns[1]) {
      const s = d.suns[1],
        pair = !d.apart && d.id !== 'alphacen';
      suns.push(
        pair
          ? [
              sun[0] - Math.min(0.3, ((((s.a ?? 0.1) + (S.a ?? 0)) / p.a) * 57.3) / WIDE),
              sun[1] + 0.012,
              Math.max(0.0012, deg(s.r, p.a) / WIDE / 2),
              0.6,
            ]
          : [-0.2, 0.13, 0.0012, 0.16],
      );
      const c = heat(s.t),
        m = Math.max(...c);
      sc.push(c.map((v) => v / m));
      if (d.suns[2]) {
        suns.push([-0.17, 0.142, 0.0011, 0.12]);
        sc.push(sc[1]);
      }
    }
    const near = d.planets
      .filter((o) => o !== p)
      .map((o, i) => {
        const gap = Math.abs(o.a - p.a),
          w = (2 * Math.atan((o.r * 6371) / (gap * 1.496e8)) * 57.3) / WIDE / 2;
        return {
          o,
          x: -0.43 + ((i * 0.137 + 0.04) % 0.46),
          y: 0.02 + ((i * 0.061 + 0.03) % 0.13),
          w: Math.max(w, 0.0008),
          ph: o.a < p.a ? 2.1 : 0.7,
        };
      })
      .slice(0, 7);
    tags.replaceChildren(
      ...near
        .filter((o) => o.w > 0.0012)
        .map(({ o, x, y, w }) => {
          const n = h('span', o.name.replace(d.name, '').trim() || o.name);
          n.style.cssText = `left:calc(${(x + 0.5 + w) * 100}% + 5px);top:calc(50% - ${(y * 100).toFixed(2)}cqw - 9px)`;
          return n;
        }),
    );
    if (!g) return;
    const f = (n: string, v: number) => g.uniform1f(U(n), v),
      v3 = (n: string, v: number[]) => g.uniform3f(U(n), v[0], v[1], v[2]),
      hot = p.skin === 'lava',
      haze = gas
        ? mul(q[1], L2, 0.24 * day)
        : hot
          ? [0.16, 0.05, 0.022]
          : mul([0.62, 0.68, 0.78], L2, 0.34 * day),
      up = gas
        ? mul(q[2], L2, 0.3 * day)
        : hot
          ? [0.05, 0.018, 0.012]
          : mul([0.05, 0.16, 0.5], L2, 0.6 * day);
    f('uGas', gas ? 1 : 0);
    f('uBare', bare ? 1 : 0);
    f('uSea', p.skin === 'ocean' || p.skin === 'eye' ? 1 : 0);
    f('uLava', hot ? 1 : 0);
    f('uIce', p.skin === 'ice' ? 1 : 0);
    f('uSeed', (p.a * 3.7 + p.r * 1.31 + d.ly * 0.013) % 7);
    f('uHaze', gas ? 0.019 : hot ? 0.006 : 0.0048);
    v3(
      'uLC',
      L2.map((v) => v * (0.55 + 0.6 * day)),
    );
    v3('uUp', bare ? [0, 0, 0] : up);
    v3('uLow', bare ? [0, 0, 0] : haze);
    const mix = q[0].map((v, i) => v * 0.7 + 0.3 * ((q[0][0] + q[0][1] + q[0][2]) / 3) * (i === 0 ? 1.1 : 1));
    v3('uA', mix);
    v3('uB', q[1]);
    v3('uC', q[2]);
    const l = [sun[0], Math.max(0.06, sun[1] + 0.115), -0.832],
      ln = Math.hypot(...l);
    v3(
      'uL',
      l.map((v) => v / ln),
    );
    g.uniform1i(U('uNS'), suns.length);
    g.uniform4fv(
      U('uS'),
      new Float32Array(12).map((_, i) => suns[i >> 2]?.[i % 4] ?? 0),
    );
    g.uniform3fv(
      U('uSC'),
      new Float32Array(9).map((_, i) => sc[Math.floor(i / 3)]?.[i % 3] ?? 0),
    );
    g.uniform1i(U('uNP'), near.length);
    g.uniform4fv(
      U('uP'),
      new Float32Array(28).map((_, i) => {
        const o = near[i >> 2];
        return o ? [o.x, o.y, o.w, o.ph][i % 4] : 0;
      }),
    );
    for (const [n, k] of [
      ['uPA', 0],
      ['uPB', 1],
    ] as const)
      g.uniform3fv(
        U(n),
        new Float32Array(21).map((_, i) => {
          const o = near[Math.floor(i / 3)];
          return o ? lin(o.o.c[k])[i % 3] : 0;
        }),
      );
  };
  let ms = 0,
    scale = 1,
    was = 0;
  const draw = (now: number) => {
    raf = requestAnimationFrame(draw);
    if (!g || now - was < 30) return;
    ms = ms * 0.9 + Math.min(200, now - was) * 0.1;
    was = now;
    if (ms > 60 && scale > 0.5) {
      scale -= 0.1;
      ms = 34;
    }
    const b = cv.getBoundingClientRect(),
      pr = Math.min(devicePixelRatio, 1.5) * scale,
      W = Math.round(b.width * pr),
      H = Math.round(b.height * pr);
    if (!W) return;
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
      g.viewport(0, 0, W, H);
    }
    g.uniform2f(U('uR'), W, H);
    g.uniform1f(U('uT'), now / 1000);
    g.drawArrays(g.TRIANGLES, 0, 3);
    us.style.width = us.style.height = `${(0.533 / WIDE) * b.width}px`;
  };
  const say = () => {
    const k = deg(d.suns[0].r, p.a) / 0.533,
      lum = (d.suns[0].r ** 2 * (d.suns[0].t / 5772) ** 4) / p.a ** 2,
      l = `${k > 1.15 ? `The sun looks ${k > 10 ? Math.round(k) : k.toFixed(1)} times wider than ours` : k < 0.85 ? `The sun looks ${k < 0.1 ? 'like a bright point' : `${(1 / k).toFixed(1)} times smaller than ours`}` : 'The sun looks about as wide as ours'}, and brings ${lum > 1.15 ? `${lum > 10 ? Math.round(lum).toLocaleString('en') : lum.toFixed(1)} times as much light and heat` : lum < 0.85 ? `${Math.max(1, Math.round(lum * 100))}% of the light and heat` : 'about the same light and heat'}.`;
    note.textContent =
      `${l} ${p.p < 60 ? 'This world probably always turns the same side to it, so it never sets here.' : ''} ${GASES.has(p.skin) ? 'There may be no ground. This is a view from between the clouds.' : BARE.has(p.skin) ? 'With hardly any air, stars are out by day.' : ''}`
        .replace(/\s+/g, ' ')
        .trim();
    page.querySelector('h2')!.textContent = `The sky over ${p.name}`;
    for (const n of row.children)
      n.setAttribute('aria-pressed', String((n as HTMLElement).dataset.p === p.id));
    set();
  };
  for (const o of d.planets) {
    const n = h(
      'button',
      o.name.startsWith(d.name) && o.name.length > d.name.length
        ? o.name.slice(d.name.length).trim()
        : o.name,
      {
        onclick: () => {
          p = o;
          say();
        },
      },
    );
    n.dataset.p = o.id;
    row.append(n);
  }
  if (d.planets.length < 2) row.hidden = true;
  page.append(
    h('h2', 'The sky'),
    row,
    wrap,
    note,
    h(
      'p',
      'The suns and planets have their true size in this sky, and we see the other planets at their closest. Ground, clouds and the colour of the air are imagined.',
      { className: 'soft' },
    ),
  );
  say();
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    g?.getExtension('WEBGL_lose_context')?.loseContext();
  };
}

// --- the music of the orbits --------------------------------------------------
/** One note for each turn of a planet. The notes keep the real ratios of the years. */
export class OrbitSong {
  private c: AudioContext | null = null;
  private out: GainNode | null = null;
  on = false;
  private f = new Map<string, number>();
  start(d: SystemDef) {
    this.on = true;
    this.c ??= new AudioContext();
    void this.c.resume();
    if (!this.out) {
      const c = this.c,
        g = (this.out = c.createGain()),
        dl = c.createDelay(1),
        fb = c.createGain(),
        lp = c.createBiquadFilter();
      g.gain.value = 0.5;
      dl.delayTime.value = 0.34;
      fb.gain.value = 0.42;
      lp.frequency.value = 2600;
      g.connect(lp).connect(c.destination);
      g.connect(dl).connect(fb).connect(dl);
      fb.connect(lp);
    }
    const long = Math.max(...d.planets.map((p) => p.p));
    this.f = new Map(
      d.planets.map((p) => {
        let f = (130.8 * long) / p.p;
        while (f > 1100) f /= 2;
        return [p.id, f];
      }),
    );
  }
  note(id: string) {
    const c = this.c,
      f = this.f.get(id);
    if (!this.on || !c || !f) return;
    const t = c.currentTime,
      g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.34, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 2.4);
    g.connect(this.out!);
    for (const [m, v] of [
      [1, 1],
      [2, 0.32],
      [3.01, 0.14],
      [5.02, 0.05],
    ]) {
      const o = c.createOscillator(),
        q = c.createGain();
      o.frequency.value = f * m;
      q.gain.value = v;
      o.connect(q).connect(g);
      o.start(t);
      o.stop(t + 2.5);
    }
  }
  stop() {
    this.on = false;
  }
}
