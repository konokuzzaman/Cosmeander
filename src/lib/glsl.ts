export const NOISE = /* glsl */ `
float hash11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 hash33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
float gnoise(vec3 p){
  vec3 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(mix(dot(hash33(i),f),dot(hash33(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),
                 mix(dot(hash33(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(hash33(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
             mix(mix(dot(hash33(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(hash33(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),
                 mix(dot(hash33(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(hash33(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);
}
float fbm(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
`;

/** Milky Way as seen from inside, for sky spheres. d = direction in galactic axes. */
export const MILKYWAY = /* glsl */ `
vec3 milkyway(vec3 d){
  float lat=asin(clamp(d.y,-1.,1.)), c=d.x*.5+.5;
  float w=mix(.10,.24,pow(c,3.));
  float warp=fbm(d*3.,3)*.10;
  float band=exp(-pow(abs(lat+warp)/w,1.5));
  float cloud=.62+.95*fbm(d*7.+3.,5);
  float dust=smoothstep(.02,.42,fbm(d*vec3(5.,11.,5.)+11.,5)+.34*exp(-pow(lat/.075,2.))-.05);
  float bulge=exp(-dot(vec2(acos(clamp(d.x,-1.,1.)),lat*1.7),vec2(acos(clamp(d.x,-1.,1.)),lat*1.7))*7.);
  vec3 col=mix(vec3(.50,.62,.95),vec3(1.,.80,.58),smoothstep(.35,1.,c));
  vec3 e=col*band*cloud*mix(.35,1.25,c*c)+vec3(1.,.76,.48)*bulge*1.1;
  e*=mix(vec3(1.),vec3(.16,.11,.08),dust*band);
  return max(e,0.)*.045;
}
`;

/** The same smooth noise as in NOISE, read from a small baked volume. Far cheaper per pixel, and quick to compile. */
export const FAST_NOISE = /* glsl */ `
#ifndef NZ_VOLUME
#define NZ_VOLUME
uniform highp sampler3D tNz;
#endif
float hash12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float gnoise(vec3 p){ return textureLod(tNz,p/12.,0.).r; }
float fbm(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*gnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
`;
