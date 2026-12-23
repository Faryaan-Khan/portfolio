import cardUrl from './sounds/card.m4a';
import chimeUrl from './sounds/chime.m4a';
import deepUrl from './sounds/deep.m4a';
import dropUrl from './sounds/drop.m4a';
import flipUrl from './sounds/flip.m4a';
import jetUrl from './sounds/jet.m4a';
import rainUrl from './sounds/rain.m4a';
import riceUrl from './sounds/rice.m4a';
import swirlUrl from './sounds/swirl.m4a';
import thunderUrl from './sounds/thunder.m4a';
import whale1 from './sounds/whale1.m4a';
import whale2 from './sounds/whale2.m4a';
import whale3 from './sounds/whale3.m4a';

/**
 * A slow, deep underwater bed that stays far in the background, with rice on top while grains travel. A moving
 * pointer brushes the rice when it is over the rice, and swirls the water when it is not: one or the other, never both.
 * Now and then a whale calls from far off, but only while nothing else is sounding.
 */
const EXTRA = 0.25; // each loop file repeats this many seconds of itself at both ends, so its seam falls inside the file

/** What the page is doing, each from 0 to 1. The last three say how close that project is. */
export interface Scene { grains: number; stir: number; overRice: boolean; flood: number; globe: number; maze: number }

export function createSound() {
  let ctx: AudioContext | undefined, master!: GainNode, room!: ConvolverNode, soft!: BiquadFilterNode;
  const loops: Record<string, GainNode | undefined> = {}, shots: Record<string, AudioBuffer | undefined> = {};
  let on = false, moving = 0, brush = 0, swirl = 0, whale = 9, lastWhale = 0, stop = 0, storm = 0, flight = 0, chimed = false, bite = false;
  let playing: { name: string; gain: GainNode; source: AudioBufferSourceNode }[] = [];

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
    soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 1500; soft.connect(master); soft.connect(room);
    const load = async (url: string) => c.decodeAudioData(await (await fetch(url)).arrayBuffer());
    const missing = (e: unknown) => console.warn('A sound did not load:', e);
    const loop = (name: string, url: string, seconds: number, dry = false) => load(url).then((buffer) => {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = buffer; s.loop = true; s.loopStart = EXTRA; s.loopEnd = EXTRA + seconds; g.gain.value = 0;
      s.connect(g); g.connect(master); if (!dry) g.connect(room); s.start(0, EXTRA);
      loops[name] = g;
    }).catch(missing);
    loop('deep', deepUrl, 40, true); loop('rice', riceUrl, 8); loop('swirl', swirlUrl, 12, true); loop('rain', rainUrl, 12, true);
    for (const [name, url] of Object.entries({ drop: dropUrl, card: cardUrl, flip: flipUrl, thunder: thunderUrl, jet: jetUrl, chime: chimeUrl, whale1, whale2, whale3 }))
      load(url).then((b) => { shots[name] = b; }).catch(missing);
  };
  document.addEventListener('visibilitychange', () => { if (on && ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const shot = (name: string, volume: number, rate = 1, wet = false) => {
    const buffer = shots[name];
    if (!on || !ctx || !buffer) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; gain.gain.value = volume;
    source.connect(gain); gain.connect(master); if (wet) gain.connect(room); source.start();
    const one = { name, gain, source }; playing.push(one);
    source.onended = () => { playing = playing.filter((p) => p !== one); };
  };
  /** Fades out what is still ringing, for a project that has left the screen. */
  const hush = (...names: string[]) => {
    for (const p of playing) if (names.includes(p.name)) { p.gain.gain.setTargetAtTime(0, ctx!.currentTime, 0.5); p.source.stop(ctx!.currentTime + 2.5); }
    playing = playing.filter((p) => !names.includes(p.name));
  };
  const blip = (from: number, to: number, seconds: number, volume: number, after = 0) => {
    const t = ctx!.currentTime + after, o = ctx!.createOscillator(), g = ctx!.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + seconds);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(volume, t + 0.012); g.gain.setTargetAtTime(0, t + seconds * 0.6, seconds * 0.18);
    o.connect(g).connect(soft); o.start(t); o.stop(t + seconds * 2);
  };

  return {
    toggle() {
      on = !on; clearTimeout(stop);
      if (on) { if (!ctx) build(); ctx!.resume(); chimed = false; }
      master.gain.setTargetAtTime(on ? 0.8 : 0, ctx!.currentTime, on ? 0.5 : 0.12);
      if (!on) stop = window.setTimeout(() => ctx!.suspend(), 900);
      return on;
    },
    /** A click lands in the water. */
    drop() { shot('drop', 0.3, 0.75 + Math.random() * 0.35, true); },
    /** The card turns. Its face gets the auction game's own reveal for a number one card. */
    card(shown: boolean) { hush('card'); shot('flip', 0.12); if (shown) shot('card', 0.38); },
    /** The player eats a dot: one half of the munch, then the other. A big dot gets a small rising run. */
    bite(near: number, big: boolean) {
      if (!on || !ctx || near < 0.05) return;
      bite = !bite;
      if (big) [294, 370, 440, 587].forEach((f, i) => blip(f, f * 1.03, 0.12, 0.05 * near, i * 0.08));
      else bite ? blip(210, 430, 0.085, 0.055 * near) : blip(430, 210, 0.085, 0.055 * near);
    },
    level(s: Scene, dt: number) {
      if (!on || !ctx) return;
      const now = ctx.currentTime, to = (name: string, volume: number, ease: number) => loops[name]?.gain.setTargetAtTime(volume, now, ease);
      const follow = (x: number, goal: number, up: number, down: number) => x + (goal - x) * (1 - Math.exp(-dt / (goal > x ? up : down)));
      moving = follow(moving, s.grains, 0.3, 0.9);
      // The pointer's sound starts and stops with the pointer.
      brush = follow(brush, s.overRice ? s.stir : 0, 0.06, 0.1);
      swirl = follow(swirl, s.overRice ? 0 : s.stir * (1 - moving), 0.06, 0.1);
      const busy = Math.max(s.flood, s.globe, s.maze), scrolled = moving * 0.58, brushed = brush * 0.3;
      to('deep', (0.5 - s.flood * 0.2) * (1 - moving * 0.3), 0.8);
      to('rice', Math.max(scrolled, brushed), scrolled > brushed ? 0.2 : 0.05);
      to('swirl', swirl * (0.45 - busy * 0.2), 0.05); to('rain', s.flood * 0.48, 0.6);

      if (busy > 0.2) hush('whale1', 'whale2', 'whale3');
      if ((whale -= dt) < 0 && busy < 0.05 && moving < 0.05 && s.stir < 0.05 && !playing.length) {
        lastWhale = (lastWhale + 1 + Math.floor(Math.random() * 2)) % 3; // never the same call twice running
        shot(`whale${lastWhale + 1}`, 0.36, 0.86 + Math.random() * 0.16); whale = 38 + Math.random() * 27;
      }
      if (s.flood > 0.6) { if ((storm -= dt) < 0 && shots.thunder) { shot('thunder', 0.22 + Math.random() * 0.1, 0.85 + Math.random() * 0.25); storm = 13 + Math.random() * 10; } }
      else { storm = Math.max(storm, 2.5); if (s.flood < 0.2) hush('thunder'); }
      if (s.globe > 0.6) {
        if (!chimed && shots.chime) { chimed = true; shot('chime', 0.22); flight = 3.5; }
        if ((flight -= dt) < 0 && shots.jet) { shot('jet', 0.24, 0.9 + Math.random() * 0.2); flight = 28 + Math.random() * 12; }
      } else if (s.globe < 0.2) { chimed = false; hush('chime', 'jet'); }
    },
  };
}
