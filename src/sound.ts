import dropUrl from './sounds/drop.m4a';
import riceUrl from './sounds/rice.m4a';
import streamUrl from './sounds/stream.m4a';

/**
 * Two recorded layers. A calm stream runs underneath and never jumps; soft rice is heard only while grains move.
 * Everything rises and falls slowly, so nothing follows the pointer directly.
 */
const EXTRA = 0.25; // each loop file repeats this many seconds of itself at both ends, so its seam falls inside the file

export function createSound() {
  let ctx: AudioContext | undefined, master!: GainNode, room!: ConvolverNode;
  let rice: GainNode | undefined, water: GainNode | undefined, drop: AudioBuffer | undefined;
  let on = false, moving = 0, stop = 0;

  const build = () => {
    const c = ctx = new AudioContext(), rate = c.sampleRate; // a convolver needs the context's own rate
    master = c.createGain(); master.gain.value = 0; master.connect(c.destination);
    // A small, dark room softens every edge.
    room = c.createConvolver(); room.buffer = c.createBuffer(2, rate * 1.6, rate);
    for (const side of [0, 1]) {
      const d = room.buffer.getChannelData(side); let y = 0;
      for (let i = 0; i < d.length; i++) { y += ((Math.random() * 2 - 1) - y) * (8400 / rate); d[i] = y * Math.exp(-i / (rate * 0.34)); }
    }
    const wet = c.createGain(); wet.gain.value = 0.15; room.connect(wet).connect(master);
    const load = async (url: string) => c.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const loop = async (url: string, seconds: number) => {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = await load(url); s.loop = true; s.loopStart = EXTRA; s.loopEnd = EXTRA + seconds; g.gain.value = 0;
      s.connect(g); g.connect(master); g.connect(room); s.start(0, EXTRA);
      return g;
    };
    const missing = (e: unknown) => console.warn('A sound did not load:', e);
    loop(streamUrl, 20).then((g) => { water = g; }).catch(missing);
    loop(riceUrl, 8).then((g) => { rice = g; }).catch(missing);
    load(dropUrl).then((b) => { drop = b; }).catch(missing);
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
      if (!on || !ctx || !drop) return;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = drop; s.playbackRate.value = 0.75 + Math.random() * 0.35; g.gain.value = 0.3;
      s.connect(g); g.connect(master); g.connect(room); s.start();
    },
    /** `grains`: how much rice is travelling. `cloth`: how much the dye is stirred. Both 0 to 1. */
    level(grains: number, cloth: number, dt: number) {
      if (!on || !ctx) return;
      moving += (grains - moving) * (1 - Math.exp(-dt / (grains > moving ? 0.35 : 0.9)));
      rice?.gain.setTargetAtTime(moving * 0.65, ctx.currentTime, 0.25);
      water?.gain.setTargetAtTime(0.8 + cloth * 0.2, ctx.currentTime, 0.9);
    },
  };
}
