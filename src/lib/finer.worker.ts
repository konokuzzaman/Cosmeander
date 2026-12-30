/** Makes a small photo four times finer with a small neural network, on the graphics card and away from the page.
 *  The network is realesr-animevideov3 of Real-ESRGAN by Xintao Wang and others (BSD 3-Clause), here packed as half floats and run by our own shaders. */
const PAD = 12,
  S = 256 + PAD * 2,
  MID = 16,
  V =
    '#version 300 es\nvoid main(){ gl_Position=vec4(vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.),0.,1.); }',
  H =
    '#version 300 es\nprecision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2D;\n';
const post = (m: unknown, t: Transferable[] = []) => (self as unknown as Worker).postMessage(m, t);
let gl: WebGL2RenderingContext,
  cv: OffscreenCanvas,
  G = 4,
  W: Float32Array;
interface Net {
  size: number;
  a: WebGLTexture[];
  fa: WebGLFramebuffer[][];
}
const progs = new Map<string, WebGLProgram>(),
  bufs: WebGLBuffer[][] = [];
function prog(k: string, f: () => string) {
  let p = progs.get(k);
  if (p) return p;
  p = gl.createProgram()!;
  for (const [t, s] of [
    [gl.VERTEX_SHADER, V],
    [gl.FRAGMENT_SHADER, H + f()],
  ] as const) {
    const q = gl.createShader(t)!;
    gl.shaderSource(q, s);
    gl.compileShader(q);
    gl.attachShader(p, q);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'shader');
  progs.set(k, p);
  return p;
}
/** One layer of the network: `ins` pictures of four numbers in, `outs` out. */
const conv = (
  ins: number,
  outs: number,
  first: boolean,
) => `struct B{ mat4 m[${ins * 9}]; vec4 b; vec4 s; }; layout(std140) uniform K{ B k[${outs}]; }; uniform ${first ? 'sampler2D' : 'sampler2DArray'} T; ${Array.from({ length: outs }, (_, i) => `layout(location=${i}) out vec4 o${i};`).join('')}
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), M=ivec2(textureSize(T,0).xy)-1; vec4 v; ${Array.from({ length: outs }, (_, i) => `vec4 a${i}=k[${i}].b;`).join('')}
${Array.from({ length: ins }, (_, l) => Array.from({ length: 9 }, (_, t) => `v=texelFetch(T,${first ? '' : 'ivec3('}clamp(p+ivec2(${(t % 3) - 1},${Math.floor(t / 3) - 1}),ivec2(0),M)${first ? '' : `,${l})`},0);${first ? 'v.a=0.;' : ''}${Array.from({ length: outs }, (_, i) => `a${i}+=k[${i}].m[${l * 9 + t}]*v;`).join('')}`).join('\n')).join('\n')}
${Array.from({ length: outs }, (_, i) => `o${i}=mix(a${i},a${i}*k[${i}].s,vec4(lessThan(a${i},vec4(0.))));`).join('')} }`;
const LAST = `uniform sampler2DArray T; uniform sampler2D P; uniform int uPad,uTop; uniform float uMix; out vec4 o;
vec4 w(float t){ return vec4(-.5*t+t*t-.5*t*t*t,1.-2.5*t*t+1.5*t*t*t,.5*t+2.*t*t-1.5*t*t*t,-.5*t*t+.5*t*t*t); }
void main(){ ivec2 q=ivec2(int(gl_FragCoord.x),uTop-int(gl_FragCoord.y)), c=q/4+uPad, r=q-(q/4)*4; int n=r.y*4+r.x; vec3 a; for(int k=0;k<3;k++){ int i=k*16+n; a[k]=texelFetch(T,ivec3(c,i/4),0)[i-(i/4)*4]; } a+=texelFetch(P,c,0).rgb;
 vec2 g=(vec2(q)+.5)/4.-.5, f=fract(g); ivec2 b=ivec2(floor(g))+uPad, M=textureSize(P,0)-1; vec4 wx=w(f.x), wy=w(f.y); vec3 s=vec3(0.); for(int y=0;y<4;y++) for(int x=0;x<4;x++) s+=texelFetch(P,clamp(b+ivec2(x-1,y-1),ivec2(0),M),0).rgb*wx[x]*wy[y];
 o=vec4(clamp(mix(s,a,uMix),0.,1.),1.); }`;
function half(h: number) {
  const s = h & 0x8000 ? -1 : 1,
    e = (h >> 10) & 31,
    f = h & 1023;
  return e === 0 ? s * f * 2 ** -24 : s * (1 + f / 1024) * 2 ** (e - 15);
}
function net(size: number): Net {
  const a: WebGLTexture[] = [],
    fa: WebGLFramebuffer[][] = [];
  for (let i = 0; i < 2; i++) {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, size, size, 16);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    a.push(t);
    fa.push(
      Array.from({ length: 16 / G }, (_, k) => {
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        for (let j = 0; j < G; j++)
          gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + j, t, 0, k * G + j);
        gl.drawBuffers(Array.from({ length: G }, (_, j) => gl.COLOR_ATTACHMENT0 + j));
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
          throw new Error('no float pictures');
        return f;
      }),
    );
  }
  return { size, a, fa };
}
let photo: WebGLTexture, big: Net;
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits until the card has done what it was given, so that the map itself never has to wait long. */
async function done() {
  const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)!;
  gl.flush();
  for (let i = 0; i < 4000; i++) {
    const r = gl.clientWaitSync(s, 0, 0);
    if (r === gl.ALREADY_SIGNALED || r === gl.CONDITION_SATISFIED) break;
    if (r === gl.WAIT_FAILED) throw new Error('lost');
    await rest(1);
  }
  gl.deleteSync(s);
}
async function run(n: Net, src: TexImageSource, pad: number, out: number, calm: boolean) {
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, photo);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src);
  gl.viewport(0, 0, n.size, n.size);
  for (let l = 0; l < MID + 2; l++) {
    const first = l === 0,
      ins = first ? 1 : 16,
      outs = l === MID + 1 ? 12 : 16,
      p = prog(`${ins}/${G}`, () => conv(ins, G, first));
    gl.useProgram(p);
    gl.uniform1i(gl.getUniformLocation(p, 'T'), 0);
    gl.bindTexture(first ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY, first ? photo : n.a[(l + 1) % 2]);
    for (let k = 0; k < outs / G; k++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, n.fa[l % 2][k]);
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, bufs[l][k]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (calm && l % 3 === 2) await done();
  }
  if (cv.width !== out) cv.width = cv.height = out;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, out, out);
  const p = prog('last', () => LAST);
  gl.useProgram(p);
  const u = (s: string) => gl.getUniformLocation(p, s);
  gl.uniform1i(u('T'), 1);
  gl.uniform1i(u('P'), 0);
  gl.uniform1i(u('uPad'), pad);
  gl.uniform1i(u('uTop'), out - 1);
  gl.uniform1f(u('uMix'), 0.7);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, photo);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, n.a[(MID + 1) % 2]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  gl.activeTexture(gl.TEXTURE0);
}
async function start(url: string, force: boolean) {
  cv = new OffscreenCanvas(64, 64);
  const c = cv.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: 'high-performance',
  }) as WebGL2RenderingContext | null;
  if (!c || !c.getExtension('EXT_color_buffer_float')) return -1;
  gl = c;
  const room = gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) as number;
  G = room >= 4 * (16 * 9 * 64 + 32) ? 4 : 1;
  if (room < 16 * 9 * 64 + 32) return -1;
  const r = await fetch(url);
  if (!r.ok) return -1;
  const h = new Uint16Array(await r.arrayBuffer());
  W = Float32Array.from(h, half);
  let at = 0;
  for (let l = 0; l < MID + 2; l++) {
    const len = (l === 0 ? 1 : 16) * 9 * 16 + 8,
      outs = l === MID + 1 ? 12 : 16;
    bufs.push(
      Array.from({ length: outs / G }, () => {
        const b = gl.createBuffer()!;
        gl.bindBuffer(gl.UNIFORM_BUFFER, b);
        gl.bufferData(gl.UNIFORM_BUFFER, W.subarray(at, at + len * G), gl.STATIC_DRAW);
        at += len * G;
        return b;
      }),
    );
  }
  photo = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, photo);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  // A tiny picture first: it tells how long a real one would take.
  const s = 64,
    small = net(s),
    px = new Uint8Array(4),
    t = new ImageData(s, s);
  let ms = 0;
  for (let i = 0; i < 2; i++) {
    const a = performance.now();
    await run(small, t as unknown as TexImageSource, 0, 64, false);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    ms = performance.now() - a;
  }
  for (const x of small.a) gl.deleteTexture(x);
  for (const f of small.fa.flat()) gl.deleteFramebuffer(f);
  ms *= (S / s) ** 2;
  if (ms > 2600 && !force) return -1;
  big = net(S);
  return ms;
}
let line: Promise<unknown> = Promise.resolve();
self.onmessage = (e: MessageEvent<{ url?: string; force?: boolean; id?: number; pic?: ImageBitmap }>) => {
  const m = e.data;
  line = line.then(async () => {
    if (m.url) {
      let ms = -1;
      try {
        ms = await start(m.url, !!m.force);
      } catch (x) {
        console.warn('Photos stay as they are:', x);
      }
      post({ ms });
      if (ms < 0) gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return;
    }
    try {
      await run(big, m.pic!, PAD, 1024, true);
      m.pic!.close();
      const b = cv.transferToImageBitmap();
      post({ id: m.id, pic: b }, [b]);
      await done();
    } catch {
      post({ id: m.id, pic: null });
    }
  });
};
