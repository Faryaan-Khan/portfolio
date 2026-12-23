import { FULLSCREEN, SIM, DRESS, LIGHTING, GRAIN_VS, GRAIN_FS, SHADOW_VS, SHADOW_FS } from './shaders';
import { Cloth, type Touch } from './cloth';
import { lightView, mul, perspective, translate, type Mat } from './math';

export const WIDTH = 512;
export const CAMERA_Z = 11;
export const FOV = 0.5;
const LIGHT = ((v) => v.map((n) => n / Math.hypot(...v)))([-0.55, 0.75, 0.8]);

export interface Points { pos: Float32Array; col: Uint8Array }
export interface Slot { tex: SceneTextures; mat: Mat; kind: number; size: number; flat: number }
export interface SceneTextures { pos: WebGLTexture; col: WebGLTexture }
/** One chapter's cloth: its colour, the darker pools in it, the wax lines, and which motif they draw. */
export interface Dye { ground: number[]; deep: number[]; wax: number[]; motif: number }
export interface Frame {
  a: Slot; b: Slot; dt: number; time: number;
  /** 0 to 1: how far up the screen the next chapter's colour has risen. */
  edge: number;
  dyeA: Dye; dyeB: Dye; touch: Touch;
  /** Each chapter's words: centre and half-size as fractions. The pattern steps back behind them. */
  calmA: number[]; calmB: number[];
  /** How much the shadow of the rice lets up behind the words, 0 to 1. */
  soft: number; scroll: number; dpr: number;
  pointer: number[]; trail: number[]; burst: number[]; ripple: number[]; cam: [number, number];
  /** Who is where in the maze. */
  movers: { at: Float32Array; speed: Float32Array; beat: number };
  level: number; flip: number; lit: number[]; still: boolean;
  /** Advance the simulation without drawing it. */
  simOnly?: boolean;
  /** Leave the cloth as it is: used when the rice has to catch up. */
  riceOnly?: boolean;
}

export type Program = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };

export class Engine {
  readonly gl: WebGL2RenderingContext;
  readonly rows: number;
  vp: Mat = new Float32Array(16);
  view: [number, number] = [1, 1];
  private sim: Program; private dress: Program; private lighting: Program; private grain: Program; private shadow: Program; private cloth: Cloth;
  private state: { fbo: WebGLFramebuffer; pos: WebGLTexture; vel: WebGLTexture }[] = [];
  private flipState = 0;
  private worn: { fbo: WebGLFramebuffer; axis: WebGLTexture; col: WebGLTexture }; private lit: { fbo: WebGLFramebuffer; tex: WebGLTexture };
  private shadowTex!: WebGLTexture; private shadowFbo!: WebGLFramebuffer;
  private shadowSize = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly count: number, shadowSize: number, light = false) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    const full = gl.getExtension('EXT_color_buffer_float');
    if (!full && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Float render targets are not available');
    this.rows = Math.ceil(count / WIDTH);
    this.sim = this.program(FULLSCREEN, SIM);
    this.dress = this.program(FULLSCREEN, DRESS);
    this.lighting = this.program(FULLSCREEN, LIGHTING);
    this.grain = this.program(GRAIN_VS, GRAIN_FS);
    this.shadow = this.program(SHADOW_VS, SHADOW_FS);
    this.cloth = new Cloth(gl, (vs, fs) => this.program(vs, fs), light);
    gl.bindVertexArray(gl.createVertexArray());
    const corners = new Uint32Array(count * 6);
    for (let i = 0; i < count; i++) corners.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);

    // Grains start above the screen, so the page opens with rice falling into place.
    const start = new Float32Array(WIDTH * this.rows * 4);
    for (let i = 0; i < start.length; i += 4) {
      start[i] = (Math.random() - 0.5) * 11;
      start[i + 1] = 3.4 + Math.random() * 7;
      start[i + 2] = (Math.random() - 0.5) * 1.5;
    }
    const fmt = full ? gl.RGBA32F : gl.RGBA16F;
    for (let i = 0; i < 2; i++) {
      const pos = this.texture(fmt, gl.RGBA, gl.FLOAT, WIDTH, this.rows, start);
      const vel = this.texture(fmt, gl.RGBA, gl.FLOAT, WIDTH, this.rows, new Float32Array(start.length));
      const fbo = this.framebuffer(pos, vel);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Simulation buffer is incomplete');
      this.state.push({ fbo, pos, vel });
    }
    const axis = this.texture(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, WIDTH, this.rows, null), col = this.texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, WIDTH, this.rows, null);
    this.worn = { fbo: this.framebuffer(axis, col), axis, col };
    const tex = this.texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, WIDTH, this.rows, null);
    this.lit = { fbo: this.framebuffer(tex), tex };
    this.setShadowSize(shadowSize);
  }

  private framebuffer(...textures: WebGLTexture[]) {
    const gl = this.gl, fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return fbo;
  }

  setShadowSize(size: number) {
    if (size === this.shadowSize) return;
    const gl = this.gl;
    if (this.shadowTex) { gl.deleteTexture(this.shadowTex); gl.deleteFramebuffer(this.shadowFbo); }
    this.shadowSize = size;
    this.shadowTex = this.texture(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, size, size, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.shadowFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
  }

  upload(points: Points, into?: SceneTextures): SceneTextures {
    const gl = this.gl;
    if (into) {
      gl.bindTexture(gl.TEXTURE_2D, into.pos);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH, this.rows, gl.RGBA, gl.FLOAT, points.pos);
      gl.bindTexture(gl.TEXTURE_2D, into.col);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDTH, this.rows, gl.RGBA, gl.UNSIGNED_BYTE, points.col);
      return into;
    }
    return {
      pos: this.texture(gl.RGBA32F, gl.RGBA, gl.FLOAT, WIDTH, this.rows, points.pos),
      col: this.texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, WIDTH, this.rows, points.col),
    };
  }

  resize(w: number, h: number) {
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    const half = Math.tan(FOV / 2) * CAMERA_Z;
    this.view = [half * (w / h), half];
    this.cloth.resize(w / h);
  }

  frame(f: Frame) {
    const gl = this.gl;
    const steps = f.still ? 1 : f.dt > 0.024 ? 2 : 1;
    for (let i = 0; i < steps; i++) this.step(f, f.dt / steps);
    if (!f.still && !f.riceOnly) this.cloth.step(f.dt, f.time, f.touch);

    if (f.simOnly) return;

    const s = this.state[this.flipState];
    const half = Math.max(this.view[0], this.view[1]) + 1.2;
    const light = lightView(LIGHT, half, 14);

    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.worn.fbo);
    gl.viewport(0, 0, WIDTH, this.rows);
    const d = this.dress;
    gl.useProgram(d.p);
    this.bind(d, 'uPos', 0, s.pos); this.bind(d, 'uVel', 1, s.vel); this.bind(d, 'uColA', 2, f.a.tex.col); this.bind(d, 'uColB', 3, f.b.tex.col);
    this.bind(d, 'uPosA', 4, f.a.tex.pos); this.bind(d, 'uPosB', 5, f.b.tex.pos);
    gl.uniform2f(d.u('uSize'), f.a.size, f.b.size); gl.uniform2f(d.u('uFlat'), f.a.flat, f.b.flat);
    gl.uniform1i(d.u('uKindA'), f.a.kind); gl.uniform1i(d.u('uKindB'), f.b.kind);
    gl.uniform1f(d.u('uTime'), f.time); gl.uniform1f(d.u('uLevel'), f.level); gl.uniform3fv(d.u('uLit'), f.lit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const grains = (g: Program, vp: Mat, eye: number[], ortho: number, grow: number) => {
      gl.useProgram(g.p);
      this.bind(g, 'uPos', 0, s.pos); this.bind(g, 'uAxis', 1, this.worn.axis);
      gl.uniformMatrix4fv(g.u('uVP'), false, vp);
      gl.uniform3fv(g.u('uEye'), eye); gl.uniform1f(g.u('uOrtho'), ortho); gl.uniform1f(g.u('uGrow'), grow);
    };
    // Half the grains, a little larger, cast the same shadow for half the work.
    grains(this.shadow, light, LIGHT, 1, 1.22);
    gl.drawElements(gl.TRIANGLES, (this.count >> 1) * 6, gl.UNSIGNED_INT, 0);

    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lit.fbo);
    gl.viewport(0, 0, WIDTH, this.rows);
    const n = this.lighting;
    gl.useProgram(n.p);
    this.bind(n, 'uPos', 0, s.pos); this.bind(n, 'uAxis', 1, this.worn.axis); this.bind(n, 'uShadow', 2, this.shadowTex);
    gl.uniformMatrix4fv(n.u('uLightVP'), false, light); gl.uniform1f(n.u('uTexel'), 1.1 / this.shadowSize); gl.uniform3fv(n.u('uLight'), LIGHT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    const [w, h] = [this.canvas.width, this.canvas.height];
    this.cloth.castShadow(f, w, h, this.view, CAMERA_Z, light, this.shadowTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.vp = mul(perspective(FOV, w / h, 1, 40), translate(-f.cam[0], -f.cam[1], -CAMERA_Z));
    const p = this.grain;
    grains(p, this.vp, [f.cam[0], f.cam[1], CAMERA_Z], 0, 1);
    this.bind(p, 'uCol', 2, this.worn.col); this.bind(p, 'uShade', 3, this.lit.tex);
    gl.uniform3fv(p.u('uLight'), LIGHT);
    const k = f.edge;
    gl.uniform3fv(p.u('uBounce'), f.dyeA.ground.map((c, i) => (c * (1 - k) + f.dyeB.ground[i] * k) ** 2));
    gl.drawElements(gl.TRIANGLES, this.count * 6, gl.UNSIGNED_INT, 0);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.cloth.draw(f, w, h);
  }

  private step(f: Frame, dt: number) {
    const gl = this.gl, s = this.state[this.flipState], d = this.state[1 - this.flipState], q = this.sim;
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.fbo);
    gl.viewport(0, 0, WIDTH, this.rows);
    gl.useProgram(q.p);
    this.bind(q, 'uPos', 0, s.pos); this.bind(q, 'uVel', 1, s.vel);
    this.bind(q, 'uPosA', 2, f.a.tex.pos); this.bind(q, 'uPosB', 3, f.b.tex.pos);
    this.bind(q, 'uColA', 4, f.a.tex.col); this.bind(q, 'uColB', 5, f.b.tex.col);
    gl.uniformMatrix4fv(q.u('uMatA'), false, f.a.mat); gl.uniformMatrix4fv(q.u('uMatB'), false, f.b.mat);
    gl.uniform1i(q.u('uKindA'), f.a.kind); gl.uniform1i(q.u('uKindB'), f.b.kind);
    gl.uniform1f(q.u('uDt'), dt); gl.uniform1f(q.u('uTime'), f.time);
    gl.uniform1f(q.u('uFront'), (f.edge * 2 - 1) * (this.view[1] + 1.4)); gl.uniform1f(q.u('uSnap'), f.still ? 1 : 0);
    gl.uniform4fv(q.u('uPointer'), f.pointer); gl.uniform2fv(q.u('uTrail'), f.trail); gl.uniform4fv(q.u('uBurst'), f.burst); gl.uniform4fv(q.u('uRipple'), f.ripple);
    gl.uniform1f(q.u('uLevel'), f.level); gl.uniform1f(q.u('uFlip'), f.flip);
    gl.uniform4fv(q.u('uMover'), f.movers.at); gl.uniform2fv(q.u('uSpeed'), f.movers.speed); gl.uniform1f(q.u('uBeat'), f.movers.beat);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.flipState = 1 - this.flipState;
  }

  private bind(g: Program, name: string, unit: number, tex: WebGLTexture) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
    this.gl.uniform1i(g.u(name), unit);
  }

  private texture(internal: number, format: number, type: number, w: number, h: number, data: ArrayBufferView | null) {
    const gl = this.gl, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
    return t;
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader failed to compile');
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) ?? 'Program failed to link');
    const cache = new Map<string, WebGLUniformLocation | null>();
    return { p, u: (n) => { if (!cache.has(n)) cache.set(n, gl.getUniformLocation(p, n)); return cache.get(n)!; } };
  }
}
