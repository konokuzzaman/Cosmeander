/** Enlarging pictures: a smooth curve through sixteen points instead of straight lines between four, then a careful sharpening. */
export const CUBIC = /* glsl */ `
#ifndef CUBIC_ON
#define CUBIC_ON
vec4 cubw(float f){ vec4 n=vec4(1.,2.,3.,4.)-f, s=n*n*n; float x=s.x,y=s.y-4.*s.x,z=s.z-4.*s.y+6.*s.x; return vec4(x,y,z,6.-x-y-z)/6.; }
vec4 cubic(sampler2D t,vec2 uv){ vec2 s=vec2(textureSize(t,0)); vec2 p=uv*s-.5, f=fract(p), i=floor(p); vec4 x=cubw(f.x), y=cubw(f.y); vec4 c=i.xxyy+vec2(-.5,1.5).xyxy, w=vec4(x.xz+x.yw,y.xz+y.yw), o=(c+vec4(x.yw,y.yw)/w)/s.xxyy; float a=w.x/(w.x+w.y), b=w.z/(w.z+w.w);
  return mix(mix(textureLod(t,o.yw,0.),textureLod(t,o.xw,0.),a),mix(textureLod(t,o.yz,0.),textureLod(t,o.xz,0.),a),b); }
/** Smooth, then as crisp as the picture allows, without halos. */
vec4 crisp(sampler2D t,vec2 uv,float k){ vec2 e=1./vec2(textureSize(t,0)); vec4 c=cubic(t,uv), a=textureLod(t,uv+vec2(e.x,0.),0.), b=textureLod(t,uv-vec2(e.x,0.),0.), g=textureLod(t,uv+vec2(0.,e.y),0.), h=textureLod(t,uv-vec2(0.,e.y),0.), m=textureLod(t,uv,0.); vec4 lo=min(m,min(min(a,b),min(g,h))), hi=max(m,max(max(a,b),max(g,h))); return clamp(c+(c-(a+b+g+h)*.25)*k,lo,hi); }
#endif
`;
