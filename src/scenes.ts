import data from './data/scenes.json';
import { WIDTH, type Points } from './engine';
import { payslip } from './payroll';
import { COLS, play } from './play';

type V3 = [number, number, number];
export interface Label { at: V3; text: string; sub?: string }
export interface Scene {
  build(n: number): Points;
  labels?(): Label[];
  kind: number;
  /** Half-length of a grain in scene units, before the grain-count correction. */
  grain: number;
  flat: number;
  /** Half-extent of the scene, used to fit it to the space the layout gives it. */
  w: number; h: number;
  tilt: number; turn: number; spin?: number; sway?: number;
}

export const RECORDS = data.records;
export const PRICES = Object.fromEntries(data.states.map((s) => [s.name, s.price]));

const C = {
  rice: '#fffaf0', sambal: '#e5311c', red: '#c8170d', leaf: '#1f7a3d', leafDark: '#135c2e', yolk: '#ffb21a', egg: '#ffffff',
  cucumber: '#a8d86a', cucumberSkin: '#3f8f35', peanut: '#b8652a', fish: '#c9a27a', ink: '#1a1420', yellow: '#ffd60a',
  sea: '#1f5fbf', seaLight: '#5da2e6', epf: '#0d6b4c', blue: '#2747d8', orange: '#ff6a2b',
};
const rgb = (h: string): V3 => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as V3;
const mix = (a: V3, b: V3, t: number): V3 => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.min(1, Math.max(0, t))) as V3;

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Writes grains one after another; `share` splits the budget between parts of a scene. */
class Pen {
  readonly pos: Float32Array; readonly col: Uint8Array;
  i = 0; r: () => number;
  constructor(readonly n: number, seed: number) {
    const size = WIDTH * Math.ceil(n / WIDTH);
    this.pos = new Float32Array(size * 4); this.col = new Uint8Array(size * 4);
    this.r = rng(seed);
  }
  put(x: number, y: number, z: number, c: V3, a = 0, w = 0) {
    if (this.i >= this.n) return;
    const o = this.i++ * 4;
    this.pos[o] = x; this.pos[o + 1] = y; this.pos[o + 2] = z; this.pos[o + 3] = w;
    this.col[o] = c[0]; this.col[o + 1] = c[1]; this.col[o + 2] = c[2]; this.col[o + 3] = a * 255;
  }
  share(fraction: number, f: (t: number) => void) {
    const k = Math.min(this.n - this.i, Math.round(this.n * fraction));
    for (let j = 0; j < k; j++) f(j / k);
  }
  rest(f: (t: number) => void) { const k = this.n - this.i; for (let j = 0; j < k; j++) f(j / k); }
  /** Shuffles grains so that neighbours in memory do not travel as a block. */
  done(shuffle = true): Points {
    if (shuffle) for (let i = this.n - 1; i > 0; i--) {
      const j = Math.floor(this.r() * (i + 1));
      for (let k = 0; k < 4; k++) {
        [this.pos[i * 4 + k], this.pos[j * 4 + k]] = [this.pos[j * 4 + k], this.pos[i * 4 + k]];
        [this.col[i * 4 + k], this.col[j * 4 + k]] = [this.col[j * 4 + k], this.col[i * 4 + k]];
      }
    }
    return { pos: this.pos, col: this.col };
  }
}

// Scenes are also built in a worker, where there is no document.
type Surface = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const surface = (w: number, h: number): Surface => {
  const cv = typeof document === 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  return cv.getContext('2d', { willReadFrequently: true }) as Surface;
};

type Pixel = { x: number; y: number; c: V3 };
/** Draws with canvas 2D, then returns a function that picks random painted pixels. */
function painted(w: number, h: number, draw: (g: Surface) => void, r: () => number): () => Pixel {
  const g = surface(w, h);
  draw(g);
  const d = g.getImageData(0, 0, w, h).data;
  const hits: number[] = [];
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3] > 200) hits.push(i);
  return () => {
    const i = hits[Math.floor(r() * hits.length)] ?? 0;
    return { x: (i % w) + r(), y: Math.floor(i / w) + r(), c: [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]] };
  };
}

const DISPLAY = '"Anybody Variable", "Arial Black", sans-serif';

// Upright screens get tall letters, so the name still fills the first view.
const UPRIGHT = typeof document !== 'undefined' && innerWidth < 821 && innerHeight > innerWidth;
const LETTER = UPRIGHT ? 600 : 296;
export const name: Scene = {
  kind: 0, grain: 0.036, flat: 0.75, w: 3.72, h: (LETTER * 2 + 68) * 0.00247, tilt: -0.05, turn: 0, sway: 0.06,
  build(n) {
    const p = new Pen(n, 1), W = 1500, H = LETTER * 2 + 68;
    const pick = painted(W, H, (g) => {
      g.textBaseline = 'alphabetic';
      for (const [word, y] of [['FARYAAN', LETTER + 16], ['KHAN', LETTER * 2 + 48]] as const) {
        g.save();
        g.font = `ultra-expanded 900 400px ${DISPLAY}`;
        const m = g.measureText(word);
        const w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent;
        const want = word === 'KHAN' ? W * (4 / 7) * 1.02 : W;
        g.translate(0, y); g.scale(want / w, LETTER / h);
        g.fillText(word, m.actualBoundingBoxLeft, 0);
        g.restore();
      }
    }, p.r);
    const s = 7.4 / W;
    p.rest(() => { const q = pick(); const z = p.r(); p.put((q.x - W / 2) * s, (H / 2 - q.y) * s, (z * z - 0.4) * 0.34, rgb(C.rice)); });
    return p.done();
  },
};

// Peninsular Malaysia, with each state as tall as its nasi lemak basket is dear.
const LOW = 21.2, TALL = 0.3;
const lift = (price: number) => 0.05 + (price - LOW) * TALL;
const MAP = { lon: 102.05, lat: 4.0, k: 0.62 };
const mapXY = (lon: number, lat: number): [number, number] => [(lon - MAP.lon) * MAP.k, (lat - MAP.lat) * MAP.k];
export const malaysia: Scene = {
  kind: 0, grain: 0.024, flat: 0.5, w: 1.55, h: 1.75, tilt: 0.92, turn: -0.12, sway: 0.16,
  build(n) {
    const p = new Pen(n, 2), S = 700, k = S / 4.2;
    const g = surface(S, S);
    const id = new Int8Array(S * S).fill(-1);
    // Small federal territories go last so that they sit on top of the states around them.
    const order = data.states.map((s, i) => [s, i] as const).sort((a, b) => Number(a[0].name.startsWith('W.P.')) - Number(b[0].name.startsWith('W.P.')));
    for (const [s, i] of order) {
      g.clearRect(0, 0, S, S); g.beginPath();
      for (const ring of s.rings) ring.forEach(([lon, lat], j) => {
        const [x, y] = mapXY(lon, lat); const X = S / 2 + x * k, Y = S / 2 - y * k;
        j ? g.lineTo(X, Y) : g.moveTo(X, Y);
      });
      g.fill();
      if (s.name === 'W.P. Putrajaya' || s.name === 'W.P. Kuala Lumpur') { g.lineWidth = 9; g.stroke(); }
      const d = g.getImageData(0, 0, S, S).data;
      for (let q = 0; q < S * S; q++) if (d[q * 4 + 3] > 127) id[q] = i;
    }
    const tops: number[] = [], walls: [number, number][] = [];
    for (let q = 0; q < S * S; q++) {
      if (id[q] < 0) continue;
      tops.push(q);
      const h = lift(data.states[id[q]].price);
      let low = h;
      for (const o of [1, -1, S, -S]) low = Math.min(low, id[q + o] < 0 ? -0.06 : lift(data.states[id[q + o]].price));
      if (h - low > 0.01) for (let c = 0; c < Math.ceil((h - low) * 14); c++) walls.push([q, low]);
    }
    const tone = (h: number) => mix(rgb(C.rice), rgb(C.sambal), (h - 0.2) / 0.72);
    const xz = (q: number): [number, number] => [((q % S) + p.r() - S / 2) / k, (Math.floor(q / S) + p.r() - S / 2) / k];
    p.share(0.3, () => {
      const [q, low] = walls[Math.floor(p.r() * walls.length)], h = lift(data.states[id[q]].price), [x, z] = xz(q);
      p.put(x, low + (h - low) * p.r(), z, mix(tone(h), [120, 90, 70], 0.12));
    });
    p.rest(() => {
      const q = tops[Math.floor(p.r() * tops.length)], h = lift(data.states[id[q]].price), [x, z] = xz(q);
      p.put(x, h - p.r() * 0.035, z, tone(h));
    });
    return p.done();
  },
  labels: () => ([['Kedah', 'Kedah', 100.7, 5.9], ['W.P. Putrajaya', 'Putrajaya', 101.69, 2.93], ['Kelantan', 'Kelantan', 102.0, 5.3], ['Johor', 'Johor', 103.4, 2.05]] as const)
    .map(([key, text, lon, lat]) => { const [x, y] = mapXY(lon, lat); return { at: [x, lift(PRICES[key]) + 0.12, -y] as V3, text, sub: `RM ${PRICES[key].toFixed(2)}` }; }),
};

/** Audience sizes from the flood project's targeting study (200,000 synthetic subscribers). */
export const AUDIENCE = { radius: 43_900, district: 16_700, streets: 770 };
const FIELD = 1.9; // half-width of the model
/** Alor Setar in flood: Masjid Zahir, Menara Alor Setar, stilt houses, paddy and Gunung Jerai, on a river that rises and falls. */
export const flood: Scene = {
  kind: 1, grain: 0.02, flat: 0.35, w: 2.3, h: 1.5, tilt: 0.4, turn: -0.2, sway: 0.16,
  build(n) {
    const p = new Pen(n, 3), scale = n / Math.round(RECORDS / 1000), r = p.r;
    const WALL = rgb('#f3ead2'), DARK = rgb('#23262b'), WOOD = rgb('#8a5a35'), RIVER = rgb('#2f7f9c'), DEEP = rgb('#174a63'), SILT = rgb('#8d8a66'), FOAM = rgb('#d8eef0');
    const TINS = [C.rice, '#dfe6e2', '#c3d2d8', '#e9dfc6'].map(rgb);
    /** A box of grains on its sides and top. */
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: V3, a = 0) => {
      const f = r() * (2 * (w + d) * h + w * d), side = 2 * (w + d) * h;
      if (f > side) return p.put(x + (r() - 0.5) * w, y + h, z + (r() - 0.5) * d, c, a);
      const t = r() * 2 * (w + d), v = y + r() * h;
      if (t < w) p.put(x - w / 2 + t, v, z + d / 2, c, a); else if (t < 2 * w) p.put(x - w / 2 + t - w, v, z - d / 2, c, a);
      else if (t < 2 * w + d) p.put(x - w / 2, v, z - d / 2 + t - 2 * w, c, a); else p.put(x + w / 2, v, z - d / 2 + t - 2 * w - d, c, a);
    };
    /** An onion dome with its spire. */
    const dome = (x: number, y: number, z: number, R: number) => {
      if (r() < 0.04) { p.put(x, y + R * (1.2 + r() * 0.75), z, rgb(C.yellow)); return; }
      const h = r(), a = r() * 6.283, q = h < 0.35 ? 0.86 + 0.14 * Math.sin((h / 0.35) * 1.57) : Math.cos(((h - 0.35) / 0.65) * 1.57) ** 0.8;
      p.put(x + Math.cos(a) * q * R, y + h * R * 1.3, z + Math.sin(a) * q * R, DARK);
    };

    // Houses. Every grain on a roof is one phone (or four, on small screens). Alpha says which audiences include it.
    type House = [number, number, number];
    const street: House[] = [[-1.05, 1.18, 0.35], [-0.12, 1.24, -0.25], [0.82, 1.16, 0.3]];
    const town: House[] = [[-1.36, 0.5, 0.5], [-0.88, 0.2, -0.3], [0.86, 0.42, -0.5], [1.38, 0.66, 0.4], [0.72, -0.3, 0.3], [1.5, 0.12, -0.3]];
    const far: House[] = [[-1.55, -0.1, -0.4], [-1.15, -0.38, 0.4], [-0.55, -0.72, 0.2], [-0.05, -0.85, -0.3], [0.45, -0.95, 0.4], [1.5, -0.5, 0.4], [1.4, -1.1, -0.3], [0.9, -1.25, 0.2]];
    const W = 0.36, D = 0.25, FLOOR = 0.13, EAVES = 0.28;
    const turned = ([x, z, a]: House, u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
    const roof = (h: House, k: number, a: number) => { // a steep Malay roof, wider than the walls
      const s = r() * 2 - 1, u = (r() - 0.5) * (W + 0.1) * (1 - 0.16 * (1 - Math.abs(s))), [x, z] = turned(h, u, s * (D / 2 + 0.06));
      p.put(x, EAVES + 0.17 * (1 - Math.abs(s)) ** 0.9 - 0.02, z, Math.abs(s) < 0.07 ? rgb('#7d8c8e') : mix(TINS[k % 4], rgb('#8fa3a8'), s < 0 ? 0.35 : Math.sin(u * 150) > 0.55 ? 0.22 : 0), a);
    };
    const inner = Math.round(AUDIENCE.streets * scale), middle = Math.round(AUDIENCE.district * scale), outer = Math.round(AUDIENCE.radius * scale);
    for (let i = 0; i < outer; i++) i < inner ? roof(street[i % 3], i % 3, 0.75) : i < middle ? roof(town[i % town.length], i % town.length, 0.5) : roof(far[i % far.length], i % far.length, 0.25);
    const houses = [...street, ...town, ...far];
    p.share(0.075, () => {
      const h = houses[Math.floor(r() * houses.length)], k = r();
      if (k < 0.16) { const [x, z] = turned(h, (Math.floor(r() * 3) - 1) * W * 0.42, (Math.floor(r() * 2) - 0.5) * D * 0.8); p.put(x, r() * FLOOR, z, WOOD); return; }
      const f = r() < 0.62, u = f ? (r() - 0.5) * W : (r() < 0.5 ? -W : W) / 2, v = f ? (r() < 0.5 ? -D : D) / 2 : (r() - 0.5) * D, y = r(), [x, z] = turned(h, u, v);
      const opening = f && y > 0.25 && (Math.abs(u) < 0.03 || (y < 0.8 && Math.abs(Math.abs(u) - 0.11) < 0.03));
      p.put(x, FLOOR + y * (EAVES - FLOOR), z, opening ? DARK : WOOD);
    });
    for (let i = 0; i < 2600 * scale; i++) roof(street[i % 3], i % 3, 0); // the street's roofs are mostly tin: only 770 grains there are phones

    // Masjid Zahir: cream halls, arches, five black domes and a minaret.
    const M = { x: -0.1, z: 0.1 };
    p.share(0.085, () => {
      const k = r();
      if (k < 0.52) {
        const y = r() * 0.42, front = r() < 0.6, u = (r() - 0.5) * 0.9, arch = Math.abs((((u / 0.9 + 0.5) * 5) % 1) - 0.5) < 0.27 && y > 0.05 && y < 0.29;
        front ? p.put(M.x + u, y, M.z + (r() < 0.75 ? 0.28 : -0.28), arch ? DARK : WALL) : box(M.x, 0, M.z, 0.9, 0.42, 0.56, WALL);
      } else if (k < 0.62) box(M.x, 0.42, M.z, 0.3, 0.1, 0.3, WALL);
      else if (k < 0.8) dome(M.x, 0.52, M.z, 0.24);
      else if (k < 0.92) { const c = Math.floor(r() * 4); dome(M.x + (c % 2 ? 0.35 : -0.35), 0.43, M.z + (c > 1 ? 0.19 : -0.19), 0.1); }
      else if (k < 0.98) box(M.x - 0.56, 0, M.z + 0.12, 0.09, 0.9, 0.09, WALL);
      else dome(M.x - 0.56, 0.9, M.z + 0.12, 0.07);
    });
    // Menara Alor Setar: a slim shaft, a wide pod and a mast.
    p.share(0.042, () => {
      const k = r(), a = r() * 6.283; let y: number, q: number, c = WALL;
      if (k < 0.45) { y = r() * 1.18; q = 0.062 - y * 0.018; }
      else if (k < 0.88) { const t = r(); y = 1.14 + t * 0.22; q = 0.045 + 0.115 * Math.sin(Math.min(1, t * 1.5) * 1.57) * (t > 0.8 ? 0.75 : 1); c = t > 0.42 && t < 0.68 ? rgb('#3c6f8f') : WALL; }
      else { const t = r(); y = 1.36 + t * 0.42; q = 0.018 * (1 - t); c = Math.floor(t * 5) % 2 ? WALL : rgb(C.red); }
      p.put(0.98 + Math.cos(a) * q, y, -0.42 + Math.sin(a) * q, c);
    });
    // Gunung Jerai, far behind the fields.
    p.share(0.085, () => {
      const a = r() * 6.283, q = Math.sqrt(r()), ridge = 1 + 0.13 * Math.sin(a * 5 + 1) + 0.06 * Math.sin(a * 11), h = (1 - q) ** 1.15 * (0.84 + 0.12 * Math.sin(a * 5 + 1) * q);
      p.put(-0.78 + Math.cos(a) * q * 0.92 * ridge, h, -1.28 + Math.sin(a) * q * 0.42 * ridge, mix(rgb('#1f5b3a'), rgb('#5c8f4a'), r() * 0.5 + h * 0.5));
    });
    // Paddy in rows, going under as the water comes up.
    p.share(0.05, () => {
      const [cx, cz, w, d] = ([[-1.45, 0.85, 0.6, 0.2], [1.45, 0.92, 0.5, 0.2], [-0.55, 0.82, 0.8, 0.2], [0.4, 0.82, 0.7, 0.2], [-0.55, 1.5, 0.6, 0.14], [1.4, 1.45, 0.6, 0.18]] as const)[Math.floor(r() * 6)];
      const y = r(); p.put(cx + (Math.round((r() - 0.5) * 22) / 22) * w + (r() - 0.5) * 0.02, y * 0.17, cz + (Math.round((r() - 0.5) * 5) / 5) * d + (r() - 0.5) * 0.02, mix(rgb(C.leaf), rgb('#b9d65a'), y));
    });
    // Coconut palms.
    const palms: [number, number, number][] = [[-1.5, 1.2, 0.62], [0.42, 1.08, 0.5], [1.32, 1.08, 0.66], [-1.62, 0.3, 0.6], [1.7, 0.42, 0.62], [-0.9, 0.62, 0.5]];
    p.share(0.045, () => {
      const [x, z, h] = palms[Math.floor(r() * palms.length)], bend = 0.12;
      if (r() < 0.28) { const t = r(); p.put(x + bend * t * t, t * h, z + (r() - 0.5) * 0.02, WOOD); return; }
      const a = (Math.floor(r() * 8) / 8) * 6.283, t = r(), across = (r() - 0.5) * 0.07 * (1 - t);
      p.put(x + bend + Math.cos(a) * t * 0.24 - Math.sin(a) * across, h + 0.09 * Math.sin(t * 2.4) - t * t * 0.13, z + Math.sin(a) * t * 0.24 + Math.cos(a) * across, mix(rgb(C.leafDark), rgb('#5fae4a'), t));
    });
    // An orange rescue boat with two people in it.
    p.share(0.018, () => {
      if (r() < 0.24) { const k = r() < 0.5 ? -0.07 : 0.09, y = r(), a = r() * 6.283, q = 0.03; p.put(k + Math.cos(a) * q, 0.06 + y * 0.15, 1.5 + Math.sin(a) * q, y > 0.7 ? rgb('#7a4a2c') : rgb(C.yellow), 0.94); return; }
      const t = r() * 2 - 1, half = 0.085 * (1 - t * t * t * t), s = r() * 2 - 1, y = Math.abs(s) ** 2;
      p.put(t * 0.24, y * 0.08 + t * t * 0.045, 1.5 + s * half, rgb(C.orange), 0.94);
    });
    p.share(0.02, () => p.put((r() * 2 - 1) * FIELD, 0, (r() * 2 - 1) * 1.5, rgb('#dfeef2'), 0.05, r())); // rain
    p.rest(() => { // the water, a slab with a cut face at the front and sides
      const top = r() < 0.76, u = r() * 2 - 1, v = r() * 2 - 1, edge = r() < 0.55;
      const streak = Math.sin(v * 21 + Math.sin(u * 5) * 1.6) > 0.86;
      if (top) p.put(u * FIELD, 0, v * 1.75, streak ? FOAM : mix(RIVER, SILT, r() ** 2 * 0.55), 1);
      else { const y = r(); p.put(edge ? u * FIELD : Math.sign(u) * FIELD, -y * 0.3, edge ? 1.75 : v * 1.75, mix(RIVER, DEEP, y), 1); }
    });
    return p.done();
  },
  labels: () => [
    { at: [-0.1, 1.02, 0.1], text: 'Masjid Zahir' }, { at: [0.98, 1.86, -0.42], text: 'Menara Alor Setar' }, { at: [-0.78, 0.96, -1.28], text: 'Gunung Jerai' },
  ],
};

const sphere = (lon: number, lat: number, r: number): V3 => {
  const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180;
  return [r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a)];
};
const CITY: Record<string, [number, number]> = {
  KUL: [101.7, 2.75], LHR: [-0.45, 51.47], SVO: [37.4, 55.97], NRT: [140.4, 35.8], SIN: [103.99, 1.36], SYD: [151.2, -33.9],
  HKG: [113.9, 22.3], JFK: [-73.8, 40.6], LAX: [-118.4, 33.9], CDG: [2.55, 49], ICN: [126.45, 37.46], TAS: [69.3, 41.26], BKK: [100.75, 13.7],
};
// Routes shown on DodoFare's own dashboard.
const ROUTES = ['KUL-LHR', 'KUL-SVO', 'KUL-NRT', 'JFK-LAX', 'SIN-HKG', 'LHR-CDG', 'SIN-SYD', 'ICN-TAS', 'BKK-SVO'];
export const globe: Scene = {
  kind: 5, grain: 0.024, flat: 0, w: 1.6, h: 1.6, tilt: 0.3, turn: -1.35, spin: 0.09,
  build(n) {
    const p = new Pen(n, 4), W = 1440, H = 720;
    const g = surface(W, H);
    for (const ring of data.land) {
      // Follow each coast past the 180° line instead of jumping back across the map, then draw it on both sides.
      let turn = 0;
      const line = ring.map(([lon, lat], i) => { if (i) { const step = lon - ring[i - 1][0]; if (step > 180) turn -= 360; else if (step < -180) turn += 360; } return [lon + turn, lat]; });
      if (Math.abs(line.at(-1)![0] - line[0][0]) > 180) line.push([line.at(-1)![0], -90], [line[0][0], -90]); // Antarctica goes right round
      for (const shift of [-360, 0, 360]) {
        g.beginPath();
        line.forEach(([lon, lat], i) => { const x = (lon + shift + 180) * 4, y = (90 - lat) * 4; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.fill();
      }
    }
    const d = g.getImageData(0, 0, W, H).data, R = 1.35;
    const isLand = (lon: number, lat: number) => d[(Math.min(H - 1, Math.floor((90 - lat) * 4)) * W + Math.min(W - 1, Math.floor((lon + 180) * 4))) * 4 + 3] > 127;
    const spot = (): [number, number] => [p.r() * 360 - 180, (Math.asin(p.r() * 2 - 1) * 180) / Math.PI];
    p.share(0.075, () => {
      const [a, b] = ROUTES[Math.floor(p.r() * ROUTES.length)].split('-').map((c) => sphere(...CITY[c], 1));
      const w = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]), t = p.r();
      const u = Math.sin((1 - t) * w) / Math.sin(w), v = Math.sin(t * w) / Math.sin(w), h = R + 0.012 + Math.sin(t * Math.PI) * w * 0.16;
      const j = () => (p.r() - 0.5) * 0.022;
      p.put((a[0] * u + b[0] * v) * h + j(), (a[1] * u + b[1] * v) * h + j(), (a[2] * u + b[2] * v) * h + j(), rgb(C.yellow), 0.02 + t * 0.96);
    });
    p.share(0.012, () => { // cities
      const [x, y, z] = sphere(...Object.values(CITY)[Math.floor(p.r() * 13)], R + 0.03 + p.r() * 0.03), j = () => (p.r() - 0.5) * 0.05;
      p.put(x + j(), y + j(), z + j(), rgb(C.sambal));
    });
    p.share(0.3, () => { let q = spot(); while (isLand(...q)) q = spot(); p.put(...sphere(q[0], q[1], R - 0.03), rgb('#3f78ff')); });
    p.rest(() => { let q = spot(); while (!isLand(...q)) q = spot(); p.put(...sphere(q[0], q[1], R + p.r() * 0.035), rgb(C.rice)); });
    return p.done();
  },
};

const HEAPS = [
  { key: 'net', text: 'Take-home', x: -0.62, z: 0, c: C.rice }, { key: 'epf', text: 'EPF', x: 0.98, z: -0.3, c: C.epf },
  { key: 'tax', text: 'Income tax', x: 0.3, z: 1.12, c: C.red }, { key: 'insurance', text: 'SOCSO + EIS', x: 1.42, z: 0.78, c: C.blue },
] as const;
let salary = 4500;
export const setSalary = (n: number) => { salary = n; };
const heap = (part: number) => Math.cbrt(Math.max(part, 1e-5)) * 1.12; // radius: equal volumes stay to scale
export const money: Scene = {
  kind: 0, grain: 0.026, flat: 0.45, w: 1.95, h: 1.35, tilt: 0.42, turn: 0, sway: 0.12,
  build(n) {
    const p = new Pen(n, 5), slip = payslip(salary);
    const cut = HEAPS.map((h) => heap(slip[h.key] / salary) ** 2);
    const total = cut.reduce((a, b) => a + b, 0);
    // Every grain keeps its own random numbers, so moving the slider only moves the grains that change heap.
    const order = rng(55);
    for (let i = 0; i < n; i++) {
      let t = order() * total, k = 0;
      while (k < 3 && t > cut[k]) t -= cut[k++];
      const h = HEAPS[k], R = heap(slip[h.key] / salary), a = p.r() * 6.283, q = Math.sqrt(p.r()), dep = p.r();
      const y = R * 0.74 * (Math.sqrt((1 - q) ** 2 + 0.02) * 1.06 - 0.11) * (1 - dep * dep * 0.12);
      p.put(h.x + Math.cos(a) * q * R, Math.max(0, y) - 0.45, h.z + Math.sin(a) * q * R, rgb(h.c));
    }
    return p.done(false);
  },
  labels: () => { const s = payslip(salary); return HEAPS.map((h) => ({ at: [h.x, heap(s[h.key] / salary) * 0.72 - 0.33, h.z] as V3, text: h.text, sub: `RM ${s[h.key].toLocaleString('en-MY', { minimumFractionDigits: 2 })}` })); },
};

export const cards: Scene = {
  kind: 2, grain: 0.024, flat: 0.85, w: 2.0, h: 1.45, tilt: -0.08, turn: 0.1, sway: 0.2,
  build(n) {
    const p = new Pen(n, 6), W = 360, H = 500, s = 1.42 / W;
    const base = (g: Surface, edge: string, fill: string) => {
      g.fillStyle = edge; g.beginPath(); g.roundRect(2, 2, W - 4, H - 4, 34); g.fill();
      g.fillStyle = fill; g.beginPath(); g.roundRect(18, 18, W - 36, H - 36, 22); g.fill();
    };
    const back = painted(W, H, (g) => {
      base(g, C.rice, C.ink);
      g.fillStyle = '#4a4152';
      for (let y = 42; y < H - 30; y += 26) for (let x = 42; x < W - 30; x += 26) g.fillRect(x, y, 7, 7);
      g.fillStyle = C.yellow; g.font = `900 330px ${DISPLAY}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', W / 2, H / 2 + 14);
    }, p.r);
    const front = painted(W, H, (g) => {
      base(g, C.ink, C.yellow);
      g.fillStyle = C.red; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 66 : 150; g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + 8 + Math.sin(a) * r); }
      g.fill();
    }, p.r);
    const place = (i: number, x: number, y: number, z: number, c: V3) => {
      const t = i - 2, a = -t * 0.235, Y = y + 1.9, X = x;
      const cs = Math.cos(a), sn = Math.sin(a);
      p.put(X * cs - Y * sn, X * sn + Y * cs - 1.9 + (i === 2 ? 0.16 : 0), z + (i === 2 ? 0.55 : -Math.abs(t) * 0.16 + t * 0.03), c, (i + 0.1) / 5);
    };
    p.share(0.13, () => { const q = front(); place(2, -(q.x - W / 2) * s, (H / 2 - q.y) * s, -0.045, q.c); });
    p.share(0.27, () => { const q = back(); place(2, (q.x - W / 2) * s, (H / 2 - q.y) * s, 0.03 * p.r(), q.c); });
    p.rest((t) => { const q = back(); place([0, 1, 3, 4][Math.floor(t * 4)], (q.x - W / 2) * s, (H / 2 - q.y) * s, 0.03 * p.r(), q.c); });
    return p.done();
  },
};

export const bowl: Scene = {
  kind: 3, grain: 0.026, flat: 0.2, w: 1.7, h: 1.5, tilt: 0.36, turn: 0.3, sway: 0.25,
  build(n) {
    const p = new Pen(n, 7), top = 1.25;
    const rad = (h: number) => 0.52 + (top - 0.52) * Math.pow(h, 0.55);
    p.share(0.47, () => { // body: enamel white, red rim, a painted band
      const h = p.r() ** 0.85, a = p.r() * 6.283, inner = p.r() < 0.25 && h > 0.6, r = rad(h) - (inner ? 0.05 : 0);
      const band = h > 0.5 && h < 0.74 && Math.sin(a * 11) * 0.09 + 0.62 > h - 0.03 && Math.sin(a * 11) * 0.09 + 0.62 < h + 0.05;
      p.put(Math.cos(a) * r, h * 0.95 - 0.8, Math.sin(a) * r, h > 0.945 ? rgb(C.red) : band ? rgb(C.blue) : rgb('#fdfdf8'));
    });
    p.share(0.03, () => { const a = p.r() * 6.283, y = p.r(); p.put(Math.cos(a) * 0.5, -0.8 - y * 0.12, Math.sin(a) * 0.5, rgb('#fdfdf8')); });
    p.share(0.26, () => { // the food
      const a = p.r() * 6.283, q = Math.sqrt(p.r()) * 1.16, h = 0.1 + 0.24 * Math.cos((q / 1.16) * 1.4) + 0.03 * Math.sin(a * 9 + q * 22);
      p.put(Math.cos(a) * q, h - p.r() * 0.05, Math.sin(a) * q, mix(rgb('#ffcf4d'), rgb('#f29a1f'), p.r()));
    });
    p.share(0.03, () => { const q = Math.sqrt(p.r()) * 0.3, a = p.r() * 6.283; p.put(-0.35 + Math.cos(a) * q, 0.37 + (0.09 - q * q), 0.35 + Math.sin(a) * q, q < 0.14 ? rgb(C.yolk) : rgb(C.egg)); });
    p.share(0.05, () => { const k = Math.floor(p.r() * 9), a = k * 2.4, q = 0.25 + (k % 4) * 0.2; p.put(Math.cos(a) * q + (p.r() - 0.5) * 0.22, 0.36 - q * 0.12 + p.r() * 0.05, Math.sin(a) * q + (p.r() - 0.5) * 0.09, rgb(k % 2 ? C.leaf : C.red)); });
    p.share(0.1, () => { // chopsticks resting on the rim
      const k = p.r() < 0.5 ? 0 : 1, t = p.r(), a = p.r() * 6.283, w = 0.032;
      p.put(-0.55 + t * 2.5 + Math.cos(a) * w, 0.2 + t * 0.62 + Math.sin(a) * w, -0.55 + k * 0.17 + t * (0.15 - k * 0.12) + Math.cos(a) * w, rgb(t > 0.86 ? C.yolk : C.red));
    });
    p.rest(() => { const a = 0.02 + p.r() * 0.97, k = Math.floor(p.r() * 3), t = p.r() * 6.283, q = p.r() * 0.13; p.put((k - 1) * 0.42 + Math.cos(t) * q, 0.4, -0.15 + (k % 2) * 0.3 + Math.sin(t) * q, rgb(C.rice), a); });
    return p.done();
  },
};

export const mazeScene: Scene = {
  kind: 4, grain: 0.022, flat: 0.5, w: 1.62, h: 1.75, tilt: -0.42, turn: -0.3, sway: 0.2,
  build(n) {
    const p = new Pen(n, 8), rows = data.board.length, cols = data.board[0].length, T = 18, s = 3.2 / (rows * T);
    const X = (x: number) => (x - (cols * T) / 2) * s, Y = (y: number) => ((rows * T) / 2 - y) * s;
    const walls = painted(cols * T, rows * T, (g) => {
      g.strokeStyle = '#fff'; g.lineWidth = 4.5;
      const mid = T / 2;
      data.board.forEach((row, r) => [...row].forEach((c, i) => {
        const x = i * T, y = r * T; g.beginPath();
        if (c === '3') { g.moveTo(x + mid, y); g.lineTo(x + mid, y + T); }
        if (c === '4' || c === '9') { g.moveTo(x, y + mid); g.lineTo(x + T, y + mid); }
        if (c === '5') g.arc(x, y + T, mid, -Math.PI / 2, 0);
        if (c === '6') g.arc(x + T, y + T, mid, Math.PI, 1.5 * Math.PI);
        if (c === '7') g.arc(x + T, y, mid, Math.PI / 2, Math.PI);
        if (c === '8') g.arc(x, y, mid, 0, Math.PI / 2);
        g.stroke();
      }));
    }, p.r);
    const dots: [number, number, number, number][] = [], { eaten } = play();
    data.board.forEach((row, r) => [...row].forEach((c, i) => { const beat = eaten.get(r * COLS + i) ?? 1e6; if (c === '1') dots.push([i + 0.5, r + 0.5, 0.02, beat]); if (c === '2') dots.push([i + 0.5, r + 0.5, 0.055, beat]); }));
    p.share(0.13, () => {
      const [i, r, w, beat] = dots[Math.floor(p.r() * dots.length)], a = p.r() * 6.283, q = Math.sqrt(p.r()) * w;
      p.put(X(i * T) + Math.cos(a) * q, Y(r * T) + Math.sin(a) * q, 0.05 + p.r() * 0.04, rgb(C.yellow), 0.1, beat);
    });
    // The ghosts and the player are built around zero; the simulation carries them along the corridors.
    const ghosts = [C.red, '#35c6e8', '#ff8fb8', C.orange];
    p.share(0.17, () => {
      const k = Math.floor(p.r() * 4), R = 0.135;
      let x = 0, y = 0, z = 0;
      do { x = p.r() * 2 - 1; y = p.r() * 2.1 - 1; z = p.r() * 2 - 1; } while (y > 0 ? x * x + y * y + z * z > 1 : x * x + z * z > 1 || y < -0.75 + 0.2 * Math.sin(x * 9));
      const eye = z > 0.45 && Math.abs(Math.abs(x) - 0.38) < 0.17 && Math.abs(y - 0.18) < 0.2;
      p.put(x * R, y * R, 0.2 + z * R, eye ? rgb('#ffffff') : rgb(ghosts[k]), 0.2 + k * 0.2);
    });
    p.share(0.045, () => { // the player
      const a = (p.r() * 2 - 1) * 3.14159, q = Math.sqrt(p.r()) * 0.145, z = Math.sqrt(Math.max(0, 0.021 - q * q)) * (p.r() * 2 - 1);
      p.put(Math.cos(a) * q, Math.sin(a) * q, 0.2 + z, rgb(C.yellow), 1);
    });
    p.rest(() => { const q = walls(); p.put(X(q.x), Y(q.y), p.r() * 0.15, rgb('#4d6bff')); });
    return p.done();
  },
};

export const plate: Scene = {
  kind: 0, grain: 0.027, flat: 0.35, w: 1.95, h: 1.4, tilt: 0.86, turn: 0.25, sway: 0.22,
  build(n) {
    const p = new Pen(n, 9);
    const around = (x: number, z: number, r: number): [number, number, number] => { const a = p.r() * 6.283, q = Math.sqrt(p.r()); return [x + Math.cos(a) * q * r, z + Math.sin(a) * q * r, q]; };
    p.share(0.38, () => { // banana leaf
      const x = (p.r() * 2 - 1) * 1.95, half = 1.36 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 1.97, 3.2)), 0.6), z = (p.r() * 2 - 1) * half;
      const rib = Math.abs(z) < 0.035, vein = Math.sin((x + Math.abs(z) * 0.55) * 44) > 0.75;
      p.put(x, -0.1 + 0.05 * Math.abs(z) + 0.05 * Math.abs(x) ** 2 * 0.3 - p.r() * 0.02, z, rib ? rgb('#8fc46a') : mix(rgb(C.leaf), rgb(C.leafDark), vein ? 1 : p.r() * 0.35));
    });
    p.share(0.25, () => { const [x, z, q] = around(-0.12, -0.1, 0.72); p.put(x, 0.62 * Math.sqrt(Math.max(0, 1 - q ** 2.6)) - p.r() * 0.06, z, rgb(C.rice)); });
    p.share(0.1, () => { const [x, z, q] = around(0.98, 0.18, 0.42); p.put(x, 0.19 * Math.sqrt(1 - q * q) + 0.02 * Math.sin(x * 40) - p.r() * 0.03, z, mix(rgb(C.sambal), rgb('#8f0f08'), p.r() * 0.7)); });
    for (const [ex, ez] of [[0.42, 0.88], [-0.12, 0.94]] as const) p.share(0.032, () => { // egg halves
      const a = p.r() * 6.283, q = Math.sqrt(p.r()); p.put(ex + Math.cos(a) * q * 0.27, 0.08 + (q < 0.5 ? 0.08 : 0.05) * (1 - q * q) + 0.05, ez + Math.sin(a) * q * 0.2, rgb(q < 0.52 ? C.yolk : C.egg));
    });
    for (let i = 0; i < 5; i++) p.share(0.017, () => { // cucumber
      const [x, z, q] = around(-0.98 + i * 0.12, 0.05 + i * 0.17, 0.21); p.put(x, 0.03 + i * 0.022 + p.r() * 0.02, z, rgb(q > 0.86 ? C.cucumberSkin : q < 0.35 ? '#dff0ae' : C.cucumber));
    });
    p.share(0.06, () => { // peanuts
      const k = Math.floor(p.r() * 34), a = k * 2.399, q = Math.sqrt(k / 34) * 0.32, u = p.r() * 6.283, v = Math.acos(p.r() * 2 - 1);
      p.put(-0.88 + Math.cos(a) * q + Math.sin(v) * Math.cos(u) * 0.055, 0.05 + (k % 3) * 0.03 + Math.cos(v) * 0.04, -0.62 + Math.sin(a) * q * 0.8 + Math.sin(v) * Math.sin(u) * 0.04, mix(rgb(C.peanut), rgb('#d98a46'), p.r()));
    });
    p.rest(() => { // ikan bilis
      const k = Math.floor(p.r() * 30), a = k * 1.7, t = p.r() - 0.5, x = 0.78 + Math.cos(k * 2.4) * 0.34 * Math.sqrt(k / 30), z = -0.62 + Math.sin(k * 2.4) * 0.3 * Math.sqrt(k / 30);
      p.put(x + Math.cos(a) * t * 0.3, 0.05 + (k % 4) * 0.025 + p.r() * 0.02 + t * t * 0.3, z + Math.sin(a) * t * 0.3 + (p.r() - 0.5) * 0.04, mix(rgb(C.fish), rgb('#7d5a3c'), t > 0.4 ? 1 : p.r() * 0.4));
    });
    return p.done();
  },
};
