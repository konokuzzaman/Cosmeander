import * as THREE from 'three';
/**
 * Water, the same for seas, rivers and lakes. Sixteen trains of waves run roughly with the wind, from long swell to ripples of a hand's width.
 * A wave that would be smaller than a pixel is not drawn. It only makes the water rougher, so that far water shines softly and never flickers.
 */
export const WATER = /* glsl */ `
float wH(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float wN(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(wH(i),wH(i+vec2(1,0)),f.x),mix(wH(i+vec2(0,1)),wH(i+1.),f.x),f.y); }
/** x: height in metres, yz: slope, w: roughness of the waves too small to see. L: longest wave, k: how steep, px: size of a pixel on the water. */
vec4 waves(vec2 p,float t,float L,float k,float px,int n){ vec3 o=vec3(0.); float lost=0., g=.7+.6*wN(p*.018+t*.02); float a=.9;
  for(int i=0;i<16;i++){ if(i>=n) break; float fi=float(i), w=6.28318/L, an=a+sin(fi*2.4+.6)*(.55+.055*fi), st=.070*k*(i>5?g:1.); vec2 d=vec2(cos(an),sin(an)); float ph=dot(p,d)*w-t*sqrt(9.81*w)+fi*1.7+(i<11?wN(p*(.95/L)+fi*5.3)*3.6:0.), e=exp(sin(ph)-1.), am=st/w, s=e*cos(ph)*st*1.65, see=1.-smoothstep(.16,.55,px/L);
    o.x+=(e-.466)*am*1.65*see; o.yz+=d*s*see; lost+=st*st*.5*(1.-see); p-=d*s*L*.055; L*=.715; }
  return vec4(o,lost); }
/** Foam: a net of bubbles that tears open. */
float wCell(vec2 p){ vec2 i=floor(p),f=p-i; float a=9.,b=9.; for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 o=vec2(x,y), r=o+vec2(wH(i+o),wH(i+o+37.))-f; float d=dot(r,r); if(d<a){ b=a; a=d; } else if(d<b) b=d; } return sqrt(b)-sqrt(a); }
float lace(vec2 p,float t,float much,float px){ vec2 q=p+vec2(wN(p*.55+t*.10),wN(p*.55+7.-t*.08))*1.5+vec2(wN(p*2.3+3.),wN(p*2.3+11.))*.45; float e=1.-min(wCell(q*.75)*1.5,1.), f=1.-min(wCell(q*2.1+4.)*1.5,1.), b=wN(p*7.)*.5+wN(p*17.)*.3+wN(p*37.)*.2, n=e*.42+f*.26+b*.32+(wN(p*.31+t*.04)-.5)*.45; float th=1.-much*.98; return mix(smoothstep(th,th+.26,n+.16)*(.55+.45*b)*1.25,much*much*.8,smoothstep(.15,.9,px)); }
/** Nets of light on the bottom of shallow water. */
float caustic(vec2 p,float t){ vec2 q=p*1.35; float c=0.; for(int i=0;i<2;i++){ q+=vec2(wN(q*.8+t*.35),wN(q*.8+9.-t*.31))*1.1; float e=wCell(q*(1.+float(i)*.7)+t*.13); c+=pow(1.-smoothstep(0.,.42,e),2.6); } return c; }
/** Sunlight thrown back by all the little faces of the water that happen to point the right way. */
float glitter(vec3 n,vec3 V,vec3 S,float m2){ vec3 h=normalize(S-V); float c=max(dot(n,h),.02), c2=c*c, D=exp(-(1.-c2)/(c2*m2))/(3.14159*m2*c2*c2); return D*(.02+.98*pow(max(1.-max(dot(-V,h),0.),0.),5.))/(4.*max(dot(n,-V),.12)); }
`;
/** Round sheet of water: fine near the eye, wide far away. */
export function sheet(far: number, rings = 110, around = 128) {
  const P: number[] = [0, 0, 0],
    I: number[] = [];
  for (let j = 0; j < rings; j++) {
    const t = (j + 1) / rings,
      r = 0.35 + 55 * t * t + (far - 55) * t ** 6.5;
    for (let i = 0; i < around; i++) {
      const a = ((i + (j % 2) * 0.5) / around) * Math.PI * 2;
      P.push(Math.sin(a) * r, 0, Math.cos(a) * r);
    }
  }
  for (let i = 0; i < around; i++) I.push(0, 1 + i, 1 + ((i + 1) % around));
  for (let j = 0; j < rings - 1; j++)
    for (let i = 0; i < around; i++) {
      const o = 1 + j * around + i,
        u = 1 + j * around + ((i + 1) % around),
        n = o + around,
        m = u + around;
      if (j % 2) I.push(o, m, u, o, n, m);
      else I.push(o, n, u, u, n, m);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  return g;
}
const V = () => new THREE.Vector3(),
  PL = new THREE.Plane(),
  Q = new THREE.Vector4(),
  CP = new THREE.Vector4();
/** Points a second camera at the same view from below the surface y, and writes the matrix that finds a place in its picture. */
export function mirrorCamera(
  c: THREE.PerspectiveCamera,
  m: THREE.PerspectiveCamera,
  y: number,
  M: THREE.Matrix4,
) {
  m.position.set(c.position.x, 2 * y - c.position.y, c.position.z);
  const f = V().set(0, 0, -1).applyQuaternion(c.quaternion),
    u = V().set(0, 1, 0).applyQuaternion(c.quaternion);
  f.y = -f.y;
  u.y = -u.y;
  m.up.copy(u);
  m.lookAt(V().copy(m.position).add(f));
  m.fov = c.fov;
  m.aspect = c.aspect;
  m.near = c.near;
  m.far = c.far;
  m.updateProjectionMatrix();
  m.updateMatrixWorld();
  M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    .multiply(m.projectionMatrix)
    .multiply(m.matrixWorldInverse);
  const pl = PL.set(V().set(0, 1, 0), -y + 0.02).applyMatrix4(m.matrixWorldInverse),
    e = m.projectionMatrix.elements;
  CP.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
  Q.set((Math.sign(CP.x) + e[8]) / e[0], (Math.sign(CP.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
  CP.multiplyScalar(2 / CP.dot(Q));
  e[2] = CP.x;
  e[6] = CP.y;
  e[10] = CP.z + 1;
  e[14] = CP.w;
  m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
}
