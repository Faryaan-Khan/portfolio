/** Falling rice, synthesised: thousands of tiny damped clicks in a loop whose volume follows the motion. */
export function createSound() {
  let ctx: AudioContext | undefined, gain: GainNode | undefined, on = false, boost = 0;
  const build = () => {
    ctx = new AudioContext();
    const n = ctx.sampleRate * 4, buf = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let g = 0; g < 5200; g++) {
        const at = Math.floor(Math.random() * n), f = 2200 + Math.random() * 5200, amp = Math.random() ** 3 * 0.5;
        const len = Math.floor(ctx.sampleRate * (0.002 + Math.random() * 0.006));
        for (let i = 0; i < len * 4; i++) d[(at + i) % n] += amp * Math.exp(-i / len) * Math.sin((i * f * 6.283) / ctx.sampleRate);
      }
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const band = ctx.createBiquadFilter(); band.type = 'lowpass'; band.frequency.value = 6500;
    gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(band).connect(gain).connect(ctx.destination); src.start();
  };
  return {
    async toggle() { on = !on; if (on && !ctx) build(); await (on ? ctx!.resume() : ctx?.suspend()); return on; },
    nudge(k: number) { boost = k; },
    level(e: number) { if (on && ctx && gain) { boost *= 0.94; gain.gain.setTargetAtTime(Math.min(0.5, e * 0.4 + boost * 0.3), ctx.currentTime, 0.08); } },
  };
}
