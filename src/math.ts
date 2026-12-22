export type Mat = Float32Array;
export const mul = (a: Mat, b: Mat): Mat => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
export const perspective = (fov: number, aspect: number, n: number, f: number): Mat => {
  const t = 1 / Math.tan(fov / 2);
  return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
};
export const translate = (x: number, y: number, z: number): Mat =>
  new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const model = (x: number, y: number, s: number, rx: number, ry: number): Mat => {
  const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
  // scale * rotateX * rotateY, then translate
  return new Float32Array([
    s * cy, s * sx * sy, -s * cx * sy, 0,
    0, s * cx, s * sx, 0,
    s * sy, -s * sx * cy, s * cx * cy, 0,
    x, y, 0, 1]);
};
export const apply = (m: Mat, p: ArrayLike<number>): [number, number, number, number] => [
  m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
  m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
  m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]];
/** Orthographic light camera looking along -dir at the origin. */
export const lightView = (dir: number[], half: number, depth: number): Mat => {
  const [x, y, z] = dir;
  const rl = Math.hypot(z, x), r = [z / rl, 0, -x / rl];
  const u = [y * r[2] - z * r[1], z * r[0] - x * r[2], x * r[1] - y * r[0]];
  return new Float32Array([
    r[0] / half, u[0] / half, -x / depth, 0,
    r[1] / half, u[1] / half, -y / depth, 0,
    r[2] / half, u[2] / half, -z / depth, 0,
    0, 0, 0, 1]);
};
export const hex = (h: string): [number, number, number] =>
  [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
