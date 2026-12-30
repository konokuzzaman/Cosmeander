import * as THREE from 'three';
import { FAST_NOISE } from './glsl';
import { galacticFrame } from './astro';
import { noiseVolume } from './noisevolume';

/** Glowing clouds, clusters and galaxies at their true places: galactic longitude, latitude, radius in degrees, colour, strength, kind.
 *  Kinds: 0 glowing gas, 1 thin shell, 2 blue dust around stars, 3 galaxy, 4 torn filaments. */
const CLOUDS: [number, number, number, [number, number, number], number, number][] = [
  [209, -19.4, 1.5, [1, 0.42, 0.55], 3.2, 0],
  [206.5, -17.5, 7.5, [1, 0.16, 0.14], 0.55, 1],
  [195, -12, 4, [1, 0.17, 0.15], 0.45, 0],
  [206.5, -16.5, 0.9, [1, 0.3, 0.22], 1.6, 0], // Orion
  [287.6, -0.7, 1.9, [1, 0.34, 0.36], 2.8, 0],
  [289, -0.4, 4.2, [1, 0.24, 0.2], 0.6, 0],
  [6, -1.2, 1.1, [1, 0.32, 0.4], 2.4, 0],
  [7, -0.2, 0.5, [0.7, 0.5, 1], 1.8, 0],
  [17, 0.8, 0.8, [1, 0.32, 0.25], 1.8, 0],
  [15, -0.7, 0.7, [1, 0.4, 0.38], 2.2, 0],
  [84.8, -0.8, 2.1, [1, 0.2, 0.2], 1.5, 0],
  [78.5, 1.4, 5.5, [1, 0.19, 0.16], 0.6, 0],
  [206.3, -2.1, 1.1, [1, 0.24, 0.28], 1.9, 0],
  [160.2, -12.4, 1.6, [1, 0.17, 0.15], 1.1, 0],
  [134.8, 0.9, 1.4, [1, 0.22, 0.18], 1.3, 0],
  [137.6, 1.4, 1.4, [1, 0.22, 0.18], 1.1, 0],
  [258, -2, 17, [1, 0.17, 0.13], 0.17, 1],
  [353.2, 16.8, 3.6, [1, 0.62, 0.34], 0.7, 2],
  [354.6, 18.4, 2, [0.42, 0.6, 1], 0.9, 2],
  [263.8, -3.2, 4, [0.55, 0.75, 1], 0.7, 4],
  [74, -8.6, 1.9, [0.5, 0.9, 1], 1.1, 4],
  [166.6, -23.5, 1.2, [0.42, 0.6, 1], 1.7, 2],
  [280.5, -32.9, 4.6, [0.78, 0.82, 1], 0.95, 3],
  [279.4, -31.7, 0.6, [1, 0.4, 0.5], 2.2, 0],
  [302.8, -44.3, 2.1, [0.72, 0.8, 1], 0.8, 3],
  [121.2, -21.6, 1.7, [1, 0.86, 0.7], 1.5, 3],
  [133.6, -31.3, 0.6, [0.8, 0.86, 1], 0.7, 3],
  [336.5, -1.5, 1.6, [1, 0.24, 0.2], 1.2, 0],
  [351, 0.6, 1, [1, 0.26, 0.24], 1.6, 0],
  [305.3, 0.1, 1.2, [1, 0.24, 0.2], 1.1, 0],
  [111, -0.8, 1.2, [1, 0.2, 0.18], 0.9, 0],
];

/** The sky as a camera on a long exposure records it: star clouds, dark dust and glowing gas in their real directions. Painted once into a cube. */
/** One side at a time, so the picture never has to wait for it. */
let making: Promise<THREE.Texture> | null = null;
export function deepField(renderer: THREE.WebGLRenderer, size = 1024): Promise<THREE.Texture> {
  return (making ??= paint(renderer, size));
}
async function paint(renderer: THREE.WebGLRenderer, size: number): Promise<THREE.Texture> {
  const rt = new THREE.WebGLCubeRenderTarget(size, {
      type: THREE.HalfFloatType,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    }),
    rad = Math.PI / 180;
  const dirs = CLOUDS.map(
      ([l, b, r]) =>
        new THREE.Vector4(
          Math.cos(b * rad) * Math.cos(l * rad),
          Math.sin(b * rad),
          -Math.cos(b * rad) * Math.sin(l * rad),
          r * rad,
        ),
    ),
    cols = CLOUDS.map(
      (c) => new THREE.Vector4(...(c[3].map((v) => v * c[4]) as [number, number, number]), c[5]),
    );
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      tNz: { value: noiseVolume(renderer) },
      uD: { value: dirs },
      uC: { value: cols },
      uGal: { value: new THREE.Matrix3().setFromMatrix4(galacticFrame()).transpose() },
    },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform vec4 uD[${CLOUDS.length}],uC[${CLOUDS.length}]; uniform mat3 uGal; ${FAST_NOISE}
      vec3 h3(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
      float ridge(vec3 p,int o){ float a=.5,s=0.; for(int i=0;i<o;i++){ s+=a*(1.-abs(gnoise(p))*2.6); p=p*2.07+vec3(3.1,1.7,5.3); a*=.5; } return s; }
      /** Faint stars, too many to list: fine grains that crowd along the band. */
      vec3 grains(vec3 d,float n,float keep){ vec3 p=d*n, i=floor(p), f=fract(p)-.5, h=h3(i); float on=step(h.x,keep); vec3 o=(h3(i+7.)-.5)*.6; float r=length(f-o); float b=pow(h.y,7.)*3.+.10; return mix(vec3(1.,.72,.5),vec3(.66,.8,1.),h.z)*exp(-r*r*70.)*b*on; }
      void main(){ vec3 d=normalize(uGal*normalize(vec3(vD))); float lat=asin(clamp(d.y,-1.,1.)), toC=acos(clamp(d.x,-1.,1.)), c=.5+.5*d.x;
        vec3 w=vec3(fbm(d*4.,4),fbm(d*4.+7.,4),fbm(d*4.+13.,4)); vec3 q=d+w*.10; float l2=lat+w.x*.07;
        float wide=mix(.085,.20,pow(c,2.5)), band=exp(-pow(abs(l2)/wide,1.35)), halo=exp(-abs(l2)/.42)*.16;
        float bulge=exp(-(pow(toC/.34,2.)+pow(l2/.17,2.)));
        float mott=.55+1.25*fbm(q*9.,6)+.7*fbm(q*31.,5);
        // Dark lanes of dust, thickest just above the middle line, with torn edges
        float lane=ridge(q*vec3(4.2,9.,4.2)+2.,7), wisp=ridge(q*vec3(13.,20.,13.)+w*2.+6.,6), rift=exp(-pow((l2-.012+w.y*.17+fbm(q*8.+3.,4)*.10)/.046,2.));
        float dust=smoothstep(.40,1.02,lane*.50+wisp*.26+rift*.42*mix(.5,1.05,c)+fbm(q*21.,5)*.6-.06)*exp(-pow(abs(l2)/.24,2.)); dust=clamp(dust*1.08,0.,1.);
        vec3 star=mix(vec3(.46,.62,1.),vec3(1.,.77,.50),smoothstep(.30,.97,c+w.z*.5)); star=mix(star,vec3(.62,.72,1.),smoothstep(.10,.32,fbm(q*6.+21.,4))*.55); vec3 e=star*(band*mix(.42,1.25,c*c)*mott+halo)+vec3(1.,.74,.46)*bulge*1.7*(.8+.5*mott);
        e=max(e,0.)*mix(vec3(1.),vec3(.055,.034,.030),dust); e+=vec3(.30,.13,.06)*dust*band*.10;
        // Thin red haze of hydrogen along the band
        e+=vec3(1.,.16,.13)*smoothstep(.35,.95,ridge(q*7.+9.,5))*exp(-pow(abs(l2)/.11,2.))*.30*(1.-dust*.6); e+=vec3(.30,.36,1.)*smoothstep(.45,1.05,ridge(q*5.+17.,5))*exp(-pow(abs(l2)/.16,2.))*.12;
        for(int i=0;i<${CLOUDS.length};i++){ vec4 D=uD[i], C=uC[i]; vec3 v=d-D.xyz; float r=length(v)/D.w; if(r>2.4||dot(d,D.xyz)<0.) continue; vec3 p=d/D.w; float seed=float(i)*3.7; vec3 g=vec3(0.); float k=C.w;
          float n1=fbm(p*1.6+seed,6), n2=ridge(p*2.3+seed+n1,6);
          if(k<.5){ float body=smoothstep(1.35,.05,r+n1*1.5), dark=smoothstep(.50,.95,n2+fbm(p*5.+seed,4)*.5); g=C.rgb*body*body*(.35+1.5*pow(max(n2,0.),2.2))*(1.-dark*.55); g+=vec3(.45,.85,1.)*dot(C.rgb,vec3(.10))*pow(max(0.,1.-r*1.8),2.)*1.4; g+=vec3(1.,.93,.85)*pow(max(0.,1.-r*2.6),4.)*length(C.rgb)*.7; }
          else if(k<1.5){ float s=exp(-pow((r-.92+n1*.45)/.13,2.)), side=.04+.96*smoothstep(-.55,.5,dot(normalize(v),normalize(cross(D.xyz,vec3(.2,1.,.4))))); g=C.rgb*(s*side*(.4+1.3*pow(max(n2,0.),2.))+.18*smoothstep(1.,.2,r)*(.6+n1)); }
          else if(k<2.5){ float b=smoothstep(1.25,.0,r+n1*.9); g=C.rgb*b*b*(.5+1.1*max(n2,0.)); for(int s=0;s<5;s++){ vec3 o=(h3(vec3(float(s)+seed))-.5)*D.w*1.1; float a=length(d-normalize(D.xyz+o))/D.w; g+=C.rgb*(.010/(a*a+.012))*.35; } }
          else if(k<3.5){ vec3 ax=normalize(cross(D.xyz,vec3(.3,.8,.5))), ay=cross(D.xyz,ax); float fl=i==${CLOUDS.findIndex((c) => c[0] === 121.2)}?3.4:1.5; vec2 u=vec2(dot(v,ax),dot(v,ay)*fl)/D.w; float a=length(u), t=atan(u.y,u.x); float arm=.6+.4*sin(2.*t+log(a+.05)*5.5+n1*3.); g=C.rgb*(exp(-a*3.2)*(.55+.9*arm*(.6+n1*1.4))+exp(-a*a*60.)*1.4*vec3(1.,.85,.65)); }
          else { float s=pow(max(ridge(p*3.2+seed,6),0.),7.)*smoothstep(1.25,.75,r)*smoothstep(.2,.9,r+n1*.6); g=mix(vec3(1.,.25,.2),C.rgb,step(0.,gnoise(p*2.+seed)))*s*4.; g+=C.rgb*.05*smoothstep(1.2,.2,r); }
          e+=max(g,0.)*(1.-dust*.35)*.55; }
        float crowd=band*(1.-dust*.85); e+=(grains(d,150.,.16+.5*crowd)*2.6+grains(d+.3,300.,.20+.75*crowd)*1.5+grains(d+.7,60.,.12)*9.)*(.22+.8*crowd);
        gl_FragColor=vec4(max(e,0.)*.52,1.); }`,
  });
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), m));
  const cube = new THREE.CubeCamera(0.1, 10, rt);
  cube.coordinateSystem = renderer.coordinateSystem;
  cube.updateCoordinateSystem();
  cube.updateMatrixWorld();
  const eyes = cube.children as THREE.PerspectiveCamera[],
    pause = () => new Promise((q) => setTimeout(q, 30));
  {
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(rt, 0);
    const p = renderer.compileAsync(s, eyes[0]);
    renderer.setRenderTarget(was);
    await p.catch(() => {});
  }
  for (let i = 0; i < 6; i++) {
    const was = renderer.getRenderTarget(),
      tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    rt.texture.generateMipmaps = i === 5;
    renderer.setRenderTarget(rt, i);
    renderer.render(s, eyes[i]);
    renderer.setRenderTarget(was);
    renderer.toneMapping = tone;
    await pause();
  }
  rt.texture.needsPMREMUpdate = true;
  m.dispose();
  return rt.texture;
}

/** Draws that sky around the camera, very far away. */
export class DeepSkyBox extends THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial> {
  constructor() {
    super(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          t: { value: null },
          uK: { value: 0 },
          uSun: { value: new THREE.Vector3(1, 0, 0) },
          uZ: { value: 0 },
        },
        vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        // The faint light along the planets' plane is sunlight on dust.
        fragmentShader: `varying vec3 vD; uniform samplerCube t; uniform float uK,uZ; uniform vec3 uSun; void main(){ vec3 d=normalize(vD); vec3 c=textureCube(t,d).rgb; float a=acos(clamp(dot(d,uSun),-1.,1.)), h=abs(d.y)/(.10+.16*a); c+=vec3(1.,.86,.68)*exp(-h*1.4)*exp(-a*2.1)*.16*uZ; gl_FragColor=vec4(c*uK,1.); }`,
      }),
    );
    this.renderOrder = -21;
    this.frustumCulled = false;
    this.visible = false;
  }
}
