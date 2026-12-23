/**
 * Two synthesised layers. A calm stream runs underneath and never jumps; soft rice is heard only while grains move.
 * Everything rises and falls slowly, so nothing follows the pointer directly.
 */
const RATE = 24000;
type Rand = () => number;

/** Rice poured into a wooden bowl: many small, rounded taps with no sharp attack. */
export function riceLoop(seconds: number, r: Rand = Math.random): Float32Array {
  const n = RATE * seconds, d = new Float32Array(n);
  for (let g = 0; g < seconds * 620; g++) {
    const at = Math.floor(r() * n), f = 420 + r() ** 1.6 * 1900, tau = RATE * (0.0025 + r() * 0.006), amp = 0.05 + r() ** 3 * 0.3;
    for (let i = 0; i < tau * 8; i++) { const x = i / tau; d[(at + i) % n] += amp * x * Math.exp(1 - x * 1.4) * Math.sin((i * f * 6.2832) / RATE); }
  }
  return level(d, 0.12);
}

/** A slow stream: a low wash that swells, with round bubbles in it. */
export function waterLoop(seconds: number, r: Rand = Math.random): Float32Array {
  const n = RATE * seconds, d = new Float32Array(n), fade = RATE;
  const raw = new Float32Array(n + fade);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < raw.length; i++) {
    const w = r() * 2 - 1;
    a += (w - a) * 0.09; b += (a - b) * 0.09; c += (b - c) * 0.012; // band between about 50 and 350 Hz, gentle slopes
    raw[i] = (b - c) * (0.75 + 0.25 * Math.sin((i / n) * 6.2832 * 2) * Math.sin((i / n) * 6.2832 * 3 + 1));
  }
  for (let i = 0; i < n; i++) { const k = Math.min(1, i / fade); d[i] = raw[i] * Math.sqrt(k) + (i < fade ? raw[n + i] * Math.sqrt(1 - k) : 0); }
  level(d, 0.1);
  for (let g = 0; g < seconds * 5; g++) bubble(d, Math.floor(r() * n), 260 + r() * 520, 0.012 + r() ** 2 * 0.06, 0.05 + r() * 0.09);
  return level(d, 0.1);
}

export function bubble(d: Float32Array, at: number, f: number, amp: number, decay: number) {
  let phase = 0;
  for (let i = 0; i < RATE * decay * 6; i++) {
    const t = i / RATE;
    phase += (6.2832 * f * (1 + 0.35 * Math.min(1, t / (decay * 2)))) / RATE;
    d[(at + i) % d.length] += amp * Math.min(1, t / 0.006) * Math.exp(-t / decay) * Math.sin(phase);
  }
}

/** Scales to a loudness, since the layers are balanced by ear against each other. */
function level(d: Float32Array, rms: number) {
  let s = 0; for (const x of d) s += x * x;
  const k = rms / Math.sqrt(s / d.length || 1);
  for (let i = 0; i < d.length; i++) d[i] *= k;
  return d;
}

export function createSound() {
  let ctx: AudioContext | undefined, master!: GainNode, rice!: GainNode, water!: GainNode, room!: ConvolverNode, drop!: AudioBuffer;
  let on = false, moving = 0, stop = 0;

  const stereo = (left: Float32Array, right: Float32Array, rate = RATE) => {
    const b = ctx!.createBuffer(2, left.length, rate); b.getChannelData(0).set(left); b.getChannelData(1).set(right); return b;
  };
  const build = () => {
    ctx = new AudioContext();
    master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
    // A small, dark room softens every edge.
    const own = ctx.sampleRate; // a convolver needs the context's own rate
    const tail = () => { const d = new Float32Array(own * 1.6); let y = 0; for (let i = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * (8400 / own); d[i] = y * Math.exp(-i / (own * 0.34)); } return d; };
    room = ctx.createConvolver(); room.buffer = stereo(tail(), tail(), own);
    const wet = ctx.createGain(); wet.gain.value = 0.4; room.connect(wet).connect(master);
    const layer = (buffer: AudioBuffer, cut: number) => {
      const s = ctx!.createBufferSource(), f = ctx!.createBiquadFilter(), g = ctx!.createGain();
      s.buffer = buffer; s.loop = true; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = 0;
      s.connect(f).connect(g); g.connect(master); g.connect(room); s.start();
      return g;
    };
    water = layer(stereo(waterLoop(12), waterLoop(12)), 1400);
    rice = layer(stereo(riceLoop(5), riceLoop(5)), 2600);
    const one = new Float32Array(RATE); bubble(one, 0, 380, 0.5, 0.09); drop = stereo(one, one);
    water.gain.value = 0.55;
  };
  document.addEventListener('visibilitychange', () => { if (on && ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  return {
    toggle() {
      on = !on; clearTimeout(stop);
      if (on) { if (!ctx) build(); ctx!.resume(); }
      master.gain.setTargetAtTime(on ? 0.8 : 0, ctx!.currentTime, on ? 0.5 : 0.12);
      if (!on) stop = window.setTimeout(() => ctx!.suspend(), 900);
      return on;
    },
    /** A click lands in the water. */
    drop() {
      if (!on || !ctx) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = drop; s.playbackRate.value = 0.8 + Math.random() * 0.5; g.gain.value = 0.22;
      s.connect(g); g.connect(master); g.connect(room); s.start();
    },
    /** `grains`: how much rice is travelling. `cloth`: how much the dye is stirred. Both 0 to 1. */
    level(grains: number, cloth: number, dt: number) {
      if (!on || !ctx) return;
      moving += (grains - moving) * (1 - Math.exp(-dt / (grains > moving ? 0.35 : 0.9)));
      rice.gain.setTargetAtTime(moving * 0.42, ctx.currentTime, 0.25);
      water.gain.setTargetAtTime(0.55 + cloth * 0.2, ctx.currentTime, 0.9);
    },
  };
}
