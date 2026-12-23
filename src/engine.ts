import { FULLSCREEN, SIM, GRAIN_VS, GRAIN_FS, SHADOW_VS, SHADOW_FS } from './shaders';
import { Cloth, CLOTH_FS, CLOTH_VS, type Touch } from './cloth';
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
  /** The words on screen: centre and half-size as fractions. The pattern steps back behind them. */
  calm: number[]; scroll: number; dpr: number;
  pointer: number[]; burst: number[]; ripple: number[]; cam: [number, number];
  level: number; flip: number; lit: number[]; still: boolean;
  /** Advance the simulation without drawing it. */
  simOnly?: boolean;
}

export type Program = { p: WebGLProgram; u: (name: string) => WebGLUniformLocation | null };

export class Engine {
  readonly gl: WebGL2RenderingContext;
  readonly rows: number;
  vp: Mat = new Float32Array(16);
  view: [number, number] = [1, 1];
  private sim: Program; private grain: Program; private shadow: Program; private ground: Program; private cloth: Cloth;
  private state: { fbo: WebGLFramebuffer; pos: WebGLTexture; vel: WebGLTexture }[] = [];
  private flipState = 0;
  private shadowTex!: WebGLTexture; private shadowFbo!: WebGLFramebuffer;
  private shadowSize = 0;

  constructor(readonly canvas: HTMLCanvasElement, readonly count: number, shadowSize: number) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    const full = gl.getExtension('EXT_color_buffer_float');
    if (!full && !gl.getExtension('EXT_color_buffer_half_float')) throw new Error('Float render targets are not available');
    this.rows = Math.ceil(count / WIDTH);
    this.sim = this.program(FULLSCREEN, SIM);
    this.grain = this.program(GRAIN_VS, GRAIN_FS);
    this.shadow = this.program(SHADOW_VS, SHADOW_FS);
    this.ground = this.program(CLOTH_VS, CLOTH_FS);
    this.cloth = new Cloth(gl, (vs, fs) => this.program(vs, fs));
    gl.bindVertexArray(gl.createVertexArray());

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
      const fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pos, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, vel, 0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Simulation buffer is incomplete');
      this.state.push({ fbo, pos, vel });
    }
    this.setShadowSize(shadowSize);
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
    const steps = f.still ? 1 : f.dt > 0.02 ? 2 : 1;
    for (let i = 0; i < steps; i++) this.step(f, f.dt / steps);
    if (!f.still) this.cloth.step(f.dt, f.time, f.touch);

    if (f.simOnly) return;

    const s = this.state[this.flipState];
    const half = Math.max(this.view[0], this.view[1]) + 1.2;
    const light = lightView(LIGHT, half, 14);

    gl.enable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const grains = (g: Program, vp: Mat, eye: number[], ortho: number) => {
      gl.useProgram(g.p);
      this.bind(g, 'uPos', 0, s.pos); this.bind(g, 'uVel', 1, s.vel);
      gl.uniformMatrix4fv(g.u('uVP'), false, vp);
      gl.uniform3fv(g.u('uEye'), eye); gl.uniform1f(g.u('uOrtho'), ortho);
      gl.uniform2f(g.u('uSize'), f.a.size, f.b.size); gl.uniform2f(g.u('uFlat'), f.a.flat, f.b.flat);
    };
    grains(this.shadow, light, LIGHT, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const [w, h] = [this.canvas.width, this.canvas.height];
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);
    const g = this.ground;
    gl.useProgram(g.p);
    this.bind(g, 'uShadow', 2, this.shadowTex); this.bind(g, 'uCloth', 0, this.cloth.texture);
    gl.uniform2f(g.u('uRes'), w, h); gl.uniform2fv(g.u('uView'), this.view);
    for (const [k, d] of [['A', f.dyeA], ['B', f.dyeB]] as const) {
      gl.uniform3fv(g.u(`uGround${k}`), d.ground); gl.uniform3fv(g.u(`uDeep${k}`), d.deep); gl.uniform3fv(g.u(`uWax${k}`), d.wax);
      gl.uniform1i(g.u(`uMotif${k}`), d.motif);
    }
    gl.uniform4fv(g.u('uCalm'), f.calm); gl.uniform1f(g.u('uUnit'), 1 / (f.dpr * 104)); gl.uniform1f(g.u('uScroll'), f.scroll / 104);
    gl.uniform3f(g.u('uCam'), f.cam[0], f.cam[1], 0); gl.uniform1f(g.u('uCamZ'), CAMERA_Z);
    gl.uniform1f(g.u('uEdge'), f.edge); gl.uniform1f(g.u('uTime'), f.time); gl.uniform1f(g.u('uMotion'), f.still ? 0 : 1);
    gl.uniform1f(g.u('uTexel'), 2.2 / 1024); gl.uniformMatrix4fv(g.u('uLightVP'), false, light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.vp = mul(perspective(FOV, w / h, 1, 40), translate(-f.cam[0], -f.cam[1], -CAMERA_Z));
    const p = this.grain;
    grains(p, this.vp, [f.cam[0], f.cam[1], CAMERA_Z], 0);
    this.bind(p, 'uShadow', 2, this.shadowTex);
    this.bind(p, 'uColA', 3, f.a.tex.col); this.bind(p, 'uColB', 4, f.b.tex.col);
    gl.uniform1i(p.u('uKindA'), f.a.kind); gl.uniform1i(p.u('uKindB'), f.b.kind);
    gl.uniform1f(p.u('uTime'), f.time); gl.uniform1f(p.u('uLevel'), f.level); gl.uniform3fv(p.u('uLit'), f.lit);
    gl.uniformMatrix4fv(p.u('uLightVP'), false, light);
    gl.uniform1f(p.u('uTexel'), 1.1 / this.shadowSize); gl.uniform3fv(p.u('uLight'), LIGHT);
    const k = f.edge;
    gl.uniform3fv(p.u('uBounce'), f.dyeA.ground.map((c, i) => (c * (1 - k) + f.dyeB.ground[i] * k) ** 2));
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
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
    gl.uniform4fv(q.u('uPointer'), f.pointer); gl.uniform4fv(q.u('uBurst'), f.burst); gl.uniform4fv(q.u('uRipple'), f.ripple);
    gl.uniform1f(q.u('uLevel'), f.level); gl.uniform1f(q.u('uFlip'), f.flip);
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
