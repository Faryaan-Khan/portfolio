import { FULLSCREEN } from './shaders';
import type { Frame, Program } from './engine';
import type { Mat } from './math';

/**
 * The cloth behind the rice. A small fluid simulation runs across the screen; the wax pattern and the dye are
 * carried by it, so the pattern drifts by itself, bends away from the pointer and slowly settles again.
 */
/** The fluid reaches past the screen, so its walls are never seen. */
export const INSET = 0.84;

const HEAD = `#version 300 es
precision highp float;
uniform float uAspect;
in vec2 uv;
`;

export const CLOTH_VS = FULLSCREEN.replace('void main(){', 'out vec2 uv; void main(){').replace(/}\s*$/, ' uv = p; }');

// Velocity is in screen heights per second.
const FLOW = `${HEAD}
uniform sampler2D uVel; uniform float uDt, uTime, uStir;
uniform vec4 uHand;  // where the pointer is, and how fast it moves
uniform vec4 uDrop;  // where a click landed, its age, its strength
out vec4 o;
void main(){
  vec2 a = vec2(uAspect,1.);
  vec2 v = texture(uVel, uv - texture(uVel,uv).xy*uDt/a).xy * exp(-uDt*1.5);
  vec2 p = uv*a;
  float t = uTime*.23;
  vec2 f = vec2(
    cos(p.y*5.1+t*1.3)*sin(p.x*2.3-t) + .6*cos(p.y*9.7-t*2.1+p.x*3.),
    -cos(p.x*4.3-t*1.1)*sin(p.y*3.1+t*.7) - .6*cos(p.x*8.9+t*1.7-p.y*2.));
  v += f*uDt*uStir;
  vec2 d = p - uHand.xy*a;
  v += (uHand.zw - v)*min(1.,uDt*14.)*exp(-dot(d,d)*130.)*step(1e-4,dot(uHand.zw,uHand.zw));
  vec2 e = p - uDrop.xy*a; float r = length(e);
  v += e/max(r,1e-3)*exp(-pow((r-uDrop.z*.55)*11.,2.))*uDrop.w*exp(-uDrop.z*3.)*uDt;
  v *= min(1., 1.6/max(length(v),1e-3));
  vec2 b = smoothstep(vec2(0.),vec2(.03),uv)*smoothstep(vec2(0.),vec2(.03),1.-uv);
  o = vec4(v*b.x*b.y,0.,1.);
}`;

const PRESSURE = `${HEAD}
uniform sampler2D uVel, uPre; out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(uVel,0)-1;
  ivec2 l=ivec2(max(c.x-1,0),c.y), r=ivec2(min(c.x+1,m.x),c.y), b=ivec2(c.x,max(c.y-1,0)), t=ivec2(c.x,min(c.y+1,m.y));
  float div = .5*(texelFetch(uVel,r,0).x-texelFetch(uVel,l,0).x+texelFetch(uVel,t,0).y-texelFetch(uVel,b,0).y);
  o = vec4((texelFetch(uPre,l,0).x+texelFetch(uPre,r,0).x+texelFetch(uPre,b,0).x+texelFetch(uPre,t,0).x-div)*.25,0.,0.,1.);
}`;

const PROJECT = `${HEAD}
uniform sampler2D uVel, uPre; out vec4 o;
void main(){
  ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(uVel,0)-1;
  vec2 g = .5*vec2(
    texelFetch(uPre,ivec2(min(c.x+1,m.x),c.y),0).x-texelFetch(uPre,ivec2(max(c.x-1,0),c.y),0).x,
    texelFetch(uPre,ivec2(c.x,min(c.y+1,m.y)),0).x-texelFetch(uPre,ivec2(c.x,max(c.y-1,0)),0).x);
  o = vec4(texelFetch(uVel,c,0).xy-g*1.,0.,1.);
}`;

// xy: how far the pattern has been carried. z: dye.
const CARRY = `${HEAD}
uniform sampler2D uVel, uCloth; uniform float uDt; uniform vec4 uHand, uDrop, uDrip; out vec4 o;
void main(){
  vec2 a = vec2(uAspect,1.), v = texture(uVel,uv).xy;
  vec4 c = texture(uCloth, uv - v*uDt/a);
  c.xy = (c.xy - v*uDt)*exp(-uDt*.62);
  float dye = c.z*exp(-uDt*.30);
  vec2 d = (uv-uHand.xy)*a, e = (uv-uDrop.xy)*a, g = (uv-uDrip.xy)*a;
  dye += uDt*2.6*min(1.,length(uHand.zw)*2.)*exp(-dot(d,d)*420.);
  dye += uDt*7.*exp(-dot(e,e)*160.)*step(uDrop.z,.22)*step(.01,uDrop.w);
  dye += uDt*uDrip.w*exp(-dot(g,g)/(uDrip.z*uDrip.z));
  o = vec4(c.xy, min(dye,1.4), 1.);
}`;

/** Shadow of the rice on the cloth. It is soft, so a quarter of the resolution is enough. */
const SHADE = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec2 uv; uniform vec2 uView, uCam; uniform float uCamZ, uTexel; uniform mat4 uLightVP; uniform sampler2DShadow uShadow; out vec4 o;
void main(){
  vec3 dir = vec3((uv*2.-1.)*uView, -uCamZ);
  vec3 wp = vec3(uCam,uCamZ) + dir*((uCamZ+.62)/uCamZ);
  vec3 s = (uLightVP*vec4(wp,1.)).xyz*.5+.5;
  float sh = 0., R = uTexel*7.;
  for (int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/12.)*R; sh += texture(uShadow, vec3(s.xy+vec2(cos(a),sin(a))*r, s.z-.004)); }
  if (s.x<0.||s.x>1.||s.y<0.||s.y>1.) sh = 12.;
  o = vec4(sh/12.,0.,0.,1.);
}`;

// Drawn after the rice and behind it, so hidden cloth costs nothing.
const BEHIND_VS = CLOTH_VS.replace('0., 1.)', '1., 1.)');
const CLOTH_FS = `#version 300 es
precision highp float; precision highp int;
in vec2 uv;
uniform vec2 uRes;
uniform vec3 uGroundA, uGroundB, uDeepA, uDeepB, uWaxA, uWaxB;
uniform int uMotifA, uMotifB;
uniform float uSoft, uEdge, uTime, uMotion, uUnit, uScroll;
uniform vec4 uCalmA, uCalmB;  // each chapter's words: centre and half-size, in screen fractions
uniform sampler2D uCloth, uShade, uNoise;
out vec4 o;
#define INSET ${INSET}

float h2(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return texture(uNoise,(i+f+.5)/64.).r; }
float cloud(vec2 p){ return noise(p)*.55+noise(p*2.1+7.)*.28+noise(p*4.7+3.)*.17; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }

// Each motif returns the distance to its nearest wax line, in motif units.
float kawung(vec2 p){                     // four petals meeting, the oldest batik figure
  p *= .62; vec2 f = fract(p)-.5; float d = 9.;
  for (int i=0;i<4;i++){ vec2 c = vec2(i&1,i>>1)-.5; float r = length(f-c); d = min(d,abs(r-.7071)); }
  vec2 g = abs(f); float mid = abs(max(length(g-vec2(.5,0.)),length(g-vec2(0.,.5)))-.62);
  d = min(d, abs(length(f)-.055)); return min(d,mid+.012)/.62;
}
float flower(vec2 p){                     // hibiscus rows
  p *= .5; float row = floor(p.y); p.x += .5*mod(row,2.); vec2 id = floor(p), f = fract(p)-.5;
  float a = atan(f.y,f.x) + (h2(id)-.5)*1.2 + .22*sin(uTime*.35+h2(id+4.)*6.3), r = length(f);
  float petal = .27+.12*abs(cos(a*2.5)), d = abs(r-petal);
  d = min(d, abs(r-petal*.62)); d = min(d, abs(r-.05));
  return min(d, max(abs(sin(a*2.5))*r*.4, r-petal*.55))/.5;
}
float waves(vec2 p){
  float y = p.y*2. + .55*sin(p.x*1.1+uTime*.55) + .22*sin(p.x*2.7-uTime*.8+p.y);
  return abs(fract(y)-.5)/2.1;
}
float rings(vec2 p){                      // radar sweeps leaving their airports
  p /= 4.6; float row = floor(p.y); p.x += .5*mod(row,2.); vec2 id = floor(p), f = (fract(p)-.5)*4.6;
  float r = length(f), a = atan(f.y,f.x)+uTime*.25*(h2(id)>.5?1.:-1.)+h2(id)*6.3;
  float arc = max(abs(fract(r*2.1)-.5)/2.1, (sin(a*2.+floor(r*2.1)*1.9)-.55)*.4);
  return r>2.2 ? .2 : min(arc, abs(r-.09));
}
float coins(vec2 p){                      // overlapping, like coins fanned on a table
  p *= .8; float d = 9.; vec2 b = floor(p*vec2(1.,2.));
  for (int j=2;j>=-1;j--){ float y = b.y+float(j); float x = floor(p.x+.5*mod(y,2.))-.5*mod(y,2.)+.5;
    float r = length(p-vec2(x,y*.5)); if (r<.5) { d = min(abs(r-.5),min(abs(r-.36),abs(r-.09))); break; } }
  return d/.8;
}
float diamonds(vec2 p){
  p *= .62; p.y *= .72; vec2 f = abs(fract(p)-.5); float r = f.x+f.y;
  return min(abs(r-.5),min(abs(r-.33-.03*sin(uTime*.6+floor(p.x)*2.+floor(p.y))),abs(r-.12)))/.95;
}
float curls(vec2 p){                      // rising steam
  p.y -= uTime*.10; p *= .55; float row = floor(p.x); p.y += .5*mod(row,2.); vec2 id = floor(p), f = fract(p)-.5;
  float s = mod(id.x+id.y,2.)*2.-1.; float a = atan(f.y,f.x*s), r = length(f);
  float d = abs(fract(r*7.-a/6.28318+uTime*.05)-.5)/7.;
  return mix(d, abs(r-.46), step(.43,r))/.55;
}
float mazeLine(vec2 p){
  p *= 1.15; vec2 id = floor(p), f = fract(p); if (h2(id+11.)>.5) f.x = 1.-f.x;
  return min(abs(length(f)-.5),abs(length(f-1.)-.5))/1.15;
}
float veins(vec2 p){                      // banana leaf
  p = rot(.5)*p; float x = abs(mod(p.x,5.)-2.5); float y = p.y - x*.75 + .12*x*x;
  return min(abs(fract(y*1.7)-.5)/2.1, max(x-.05,0.)+.004);
}
float motif(int k, vec2 p){
  if (k==0) return kawung(p); if (k==1) return flower(p); if (k==2) return waves(p); if (k==3) return rings(p);
  if (k==4) return coins(p); if (k==5) return diamonds(p); if (k==6) return curls(p); if (k==7) return mazeLine(p);
  return veins(p);
}
// Hairlines where the wax cracked and let the dye in.
float crackle(vec2 p){
  vec2 i=floor(p), f=fract(p); float a=9., b=9.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 q=g+vec2(h2(i+g),h2(i+g+19.))-f; float d=dot(q,q); if(d<a){b=a;a=d;}else if(d<b) b=d; }
  return sqrt(b)-sqrt(a);
}
// Dye settles in flat pools with a hard rim.
vec3 dyed(float k, vec3 ground, vec3 deep, vec2 p, float dye){
  float m = cloud(p*.33+k*9.) + dye*.35;
  return mix(ground, deep, smoothstep(.40,.47,m)*.62 + (1.-smoothstep(0.,.035,abs(m-.435)))*.22);
}
float waxed(int k, vec2 p, vec4 box){
  vec2 q = abs(uv-box.xy)-box.zw; q.x *= uRes.x/uRes.y;
  float calm = 1.-smoothstep(0.,.13,length(max(q,0.)));             // step back behind the words
  calm = max(calm, smoothstep(76.,52.,(1.-uv.y)*uRes.y*uUnit*104.)); // and behind the header
  float px = uUnit*1.1, width = .017+.020*noise(p*1.7+3.);
  float line = 1.-smoothstep(width-px,width+px,motif(k,p));
  if (line < .01) return 0.;
  line *= .4+.6*smoothstep(0.,.05,crackle(p*1.9));
  // The lines are redrawn in passing, as if the wax pen were still moving over them.
  float pen = smoothstep(.36,.66,noise(p*.21+vec2(uTime*.11,-uTime*.07)*uMotion));
  return line*mix(.22,.86,pen)*mix(1.,.20,calm);
}
void main(){
  vec4 c = texture(uCloth,(uv-.5)*INSET+.5);
  vec2 p = (gl_FragCoord.xy-.5*uRes)*uUnit + c.xy*uRes.y*uUnit + vec2(0.,-uScroll);
  // The next colour soaks in: tongues of thin wash run ahead, the dye gathers at its rim, and the old wax
  // holds out for a while before the new pattern is drawn.
  float open = smoothstep(0.,.14,uEdge)*smoothstep(1.,.86,uEdge)*uMotion;
  float lead = uEdge-uv.y;
  if (open > 0.) {
    vec2 x = vec2(uv.x*uRes.x/uRes.y+c.x, uv.y+c.y);
    lead += open*((cloud(x*vec2(2.1,1.5)+float(uMotifB)*5.)-.5)*.42 + (noise(x*vec2(26.,11.))-.5)*.022 + (noise(x*vec2(90.,40.))-.5)*.008);
  }
  float px = 1./uRes.y, k = smoothstep(-px,px,lead), dye = c.z;
  float wash = open*smoothstep(-.055,-.049,lead+.02*(noise(p*2.3)-.5))*(1.-k);
  vec3 g = k<.999 ? dyed(float(uMotifA),uGroundA,uDeepA,p,dye) : vec3(0.);
  if (k+wash>.001) {
    vec3 b = dyed(float(uMotifB),uGroundB,uDeepB,p,dye);
    b = mix(b, uDeepB, open*(.85*smoothstep(.016,0.,lead)+.45*smoothstep(.13,.0,lead)));
    g = mix(g, b, k+wash*.42);
  }
  float hold = mix(k, smoothstep(.05,.11,lead+.05*(noise(p*1.3)-.5)), open), draw = mix(k, smoothstep(.09,.24,lead), open);
  if (hold<.999) g = mix(g, uWaxA, waxed(uMotifA,p,uCalmA)*(1.-hold));
  if (draw>.001) g = mix(g, uWaxB, waxed(uMotifB,p,uCalmB)*draw);
  // Warp and weft.
  vec2 w = gl_FragCoord.xy*uUnit*34.;
  g *= 1.+.03*(sin(w.x*3.14159)*sin(w.y*3.14159)*.5 + noise(vec2(w.x*.5,w.y*.03))+noise(vec2(w.x*.03,w.y*.5))-1.);
  // Behind the words on a phone the rice's shadow is lighter, so they stay easy to read.
  float words = 0.;
  if (uSoft > 0.) { vec4 b = uEdge>.5 ? uCalmB : uCalmA; words = uSoft*smoothstep(-.03,.10,b.y+b.w-uv.y+.05); }
  o = vec4(g*sqrt(mix(mix(.42,1.,words),1.,texture(uShade,uv).r)),1.);
}`;

const COPY = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uCloth; out vec4 o; void main(){ o = vec4(texture(uCloth,uv).rgb,1.); }`;
/** Phones paint the cloth at this share of the width and height. It is soft anyway, and the rice stays sharp. */
const COARSE = 0.66;

type Target = { fbo: WebGLFramebuffer; tex: WebGLTexture };
export interface Touch { hand: number[]; drop: number[]; drip: number[]; stir: number }

export class Cloth {
  private flow: Program; private pressure: Program; private project: Program; private carry: Program;
  private vel: Target[] = []; private pre: Target[] = []; private cloth: Target[] = [];
  private size = [0, 0, 0, 0];
  private shade: Program; private ground: Program; private copy: Program | undefined; private back: Target | undefined; private soft: Target | undefined; private softSize = [0, 0]; private noise: WebGLTexture;
  private owed = 0; private odd = false;

  constructor(private gl: WebGL2RenderingContext, program: (vs: string, fs: string) => Program, private light = false) {
    [this.flow, this.pressure, this.project, this.carry] = [FLOW, PRESSURE, PROJECT, CARRY].map((f) => program(CLOTH_VS, f));
    this.shade = program(CLOTH_VS, SHADE);
    this.ground = program(BEHIND_VS, CLOTH_FS);
    if (light) this.copy = program(BEHIND_VS, COPY);
    const n = 64, grey = new Uint8Array(n * n).map(() => Math.random() * 256);
    this.noise = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, n, n, 0, gl.RED, gl.UNSIGNED_BYTE, grey);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
  }

  /** Call before the rice is drawn: puts its shadow in a small texture. */
  castShadow(f: Frame, w: number, h: number, view: number[], camZ: number, light: Mat, shadow: WebGLTexture) {
    const gl = this.gl, size = [Math.ceil(w / 4), Math.ceil(h / 4)], p = this.shade;
    if (size[0] !== this.softSize[0] || size[1] !== this.softSize[1]) {
      if (this.soft) { gl.deleteFramebuffer(this.soft.fbo); gl.deleteTexture(this.soft.tex); }
      this.soft = this.target(size[0], size[1]); this.softSize = size;
      if (this.light) {
        if (this.back) { gl.deleteFramebuffer(this.back.fbo); gl.deleteTexture(this.back.tex); }
        this.back = this.target(Math.ceil(w * COARSE), Math.ceil(h * COARSE));
      }
    }
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.soft!.fbo); gl.viewport(0, 0, size[0], size[1]);
    gl.useProgram(p.p);
    this.read(p, 'uShadow', 2, shadow);
    gl.uniform2fv(p.u('uView'), view); gl.uniform2fv(p.u('uCam'), f.cam); gl.uniform1f(p.u('uCamZ'), camZ);
    gl.uniform1f(p.u('uTexel'), 2.2 / 1024); gl.uniformMatrix4fv(p.u('uLightVP'), false, light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.back) return;
    // Painted before the screen is touched: a phone's graphics chip is slow to leave a half-drawn picture and return.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.back.fbo); gl.viewport(0, 0, Math.ceil(w * COARSE), Math.ceil(h * COARSE));
    this.paint(f, Math.ceil(w * COARSE), Math.ceil(h * COARSE), f.dpr * COARSE);
  }

  /** Call after the rice is drawn. */
  draw(f: Frame, w: number, h: number) {
    const gl = this.gl;
    gl.depthFunc(gl.LEQUAL);
    if (this.copy) { gl.useProgram(this.copy.p); this.read(this.copy, 'uCloth', 0, this.back!.tex); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    else this.paint(f, w, h, f.dpr);
    gl.depthFunc(gl.LESS);
  }

  private paint(f: Frame, w: number, h: number, dpr: number) {
    const gl = this.gl, g = this.ground;
    gl.useProgram(g.p);
    this.read(g, 'uCloth', 0, this.cloth[0].tex); this.read(g, 'uShade', 1, this.soft!.tex); this.read(g, 'uNoise', 2, this.noise);
    gl.uniform2f(g.u('uRes'), w, h);
    for (const [k, d, calm] of [['A', f.dyeA, f.calmA], ['B', f.dyeB, f.calmB]] as const) {
      gl.uniform3fv(g.u(`uGround${k}`), d.ground); gl.uniform3fv(g.u(`uDeep${k}`), d.deep); gl.uniform3fv(g.u(`uWax${k}`), d.wax);
      gl.uniform1i(g.u(`uMotif${k}`), d.motif); gl.uniform4fv(g.u(`uCalm${k}`), calm);
    }
    gl.uniform1f(g.u('uUnit'), 1 / (dpr * 104)); gl.uniform1f(g.u('uScroll'), f.scroll / 104);
    gl.uniform1f(g.u('uSoft'), f.soft); gl.uniform1f(g.u('uEdge'), f.edge); gl.uniform1f(g.u('uTime'), f.time); gl.uniform1f(g.u('uMotion'), f.still ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private read(p: Program, name: string, unit: number, tex: WebGLTexture) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit); this.gl.bindTexture(this.gl.TEXTURE_2D, tex); this.gl.uniform1i(p.u(name), unit);
  }

  /** Grid cells stay square, so the fluid moves the same way on a phone and on a wide screen. */
  resize(aspect: number) {
    const rows = aspect > 1 ? 80 : 120, fine = aspect > 1 ? 240 : 340;
    const size = [Math.round(rows * aspect), rows, Math.round(fine * aspect), fine];
    if (size.every((n, i) => n === this.size[i])) return;
    const gl = this.gl;
    for (const t of [...this.vel, ...this.pre, ...this.cloth]) { gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex); }
    this.size = size;
    const pair = (w: number, h: number) => [this.target(w, h), this.target(w, h)];
    this.vel = pair(size[0], size[1]); this.pre = pair(size[0], size[1]); this.cloth = pair(size[2], size[3]);
  }

  step(dt: number, time: number, t: Touch) {
    // Fast screens do not need the fluid on every frame, and phones pay for each change of render target.
    this.owed += dt; this.odd = !this.odd;
    if ((dt < 0.012 || (this.light && dt < 0.024)) && this.odd) return;
    dt = this.owed; this.owed = 0;
    const gl = this.gl, [w, h, W, H] = this.size;
    gl.disable(gl.DEPTH_TEST);
    this.pass(this.flow, this.vel, w, h, { uVel: this.vel[0] }, (p) => {
      gl.uniform1f(p.u('uDt'), dt); gl.uniform1f(p.u('uTime'), time); gl.uniform1f(p.u('uStir'), t.stir);
      gl.uniform4fv(p.u('uHand'), t.hand); gl.uniform4fv(p.u('uDrop'), t.drop);
    });
    for (let i = 0; i < (this.light ? 4 : 7); i++) this.pass(this.pressure, this.pre, w, h, { uVel: this.vel[0], uPre: this.pre[0] });
    this.pass(this.project, this.vel, w, h, { uVel: this.vel[0], uPre: this.pre[0] });
    this.pass(this.carry, this.cloth, W, H, { uVel: this.vel[0], uCloth: this.cloth[0] }, (p) => {
      gl.uniform1f(p.u('uDt'), dt);
      gl.uniform4fv(p.u('uHand'), t.hand); gl.uniform4fv(p.u('uDrop'), t.drop); gl.uniform4fv(p.u('uDrip'), t.drip);
    });
  }

  private pass(p: Program, to: Target[], w: number, h: number, from: Record<string, Target>, set?: (p: Program) => void) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, to[1].fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(p.p);
    Object.entries(from).forEach(([name, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(p.u(name), i);
    });
    gl.uniform1f(p.u('uAspect'), w / h);
    set?.(p);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    to.reverse();
  }

  private target(w: number, h: number): Target {
    const gl = this.gl, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    return { fbo, tex };
  }
}
