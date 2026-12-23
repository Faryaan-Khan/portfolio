import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './style.css';
import { Engine, type Dye, type Frame, type Slot, type SceneTextures } from './engine';
import { INSET } from './cloth';
import * as S from './scenes';
import { apply, clamp, hex, model, smooth, type Mat } from './math';
import { payslip } from './payroll';
import { createSound } from './sound';
import { bitten, move } from './play';

const $ = <T extends HTMLElement>(q: string, root: ParentNode = document) => root.querySelector<T>(q)!;
const root = document.documentElement;
const canvas = $<HTMLCanvasElement>('#rice');
const chapters = [...document.querySelectorAll<HTMLElement>('[data-scene]')];
const still = matchMedia('(prefers-reduced-motion: reduce)');
const small = matchMedia('(max-width: 820px)');

const SCENES: Record<string, S.Scene> = {
  name: S.name, malaysia: S.malaysia, flood: S.flood, globe: S.globe, money: S.money, cards: S.cards, bowl: S.bowl, maze: S.mazeScene, plate: S.plate,
};
const scenes = chapters.map((c) => SCENES[c.dataset.scene!]);
const inks: string[] = [];
const dyes: Dye[] = chapters.map((c, motif) => {
  const css = getComputedStyle(c), v = (n: string) => hex(css.getPropertyValue(n).trim());
  inks.push(css.color);
  return { ground: v('--ground'), deep: v('--deep'), wax: v('--wax'), motif };
});

// One grain per thousand price records. Phones get a quarter of them, so one grain per four thousand.
const FULL = Math.round(S.RECORDS / 1000);
const light = matchMedia('(pointer: coarse)').matches || small.matches;
const COUNT = light ? Math.round(FULL / 4) : FULL;
const thick = Math.pow(FULL / COUNT, 0.42);

const state = {
  salary: 4500, level: 0.75, levelTo: 0.75, at: -1, studies: 0, flip: 0, flipTo: 0, dragging: false, turn: 0, turnTo: 0, pitch: 0, pitchTo: 0,
  pointer: { x: 99, y: 99, on: 0, speed: 0, dx: 0, dy: 0, px: 99, py: 99 }, drip: { x: 0.5, y: 0.5, r: 0.1, t: 0 }, burst: { x: 0, y: 0, t: 9, k: 0 }, ripple: { x: 0, y: 0, t: 9 },
  cam: [0, 0] as [number, number],
};

/* ---------- Things that work without the canvas ---------- */

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
for (const el of document.querySelectorAll('[data-count]')) el.textContent = COUNT.toLocaleString('en');
for (const el of document.querySelectorAll('[data-per]')) el.textContent = Math.round(S.RECORDS / COUNT / 1000) === 1 ? '1,000' : '4,000';
for (const el of document.querySelectorAll('[data-phones]')) el.textContent = light ? 'One roof grain is four phones.' : 'One roof grain is one phone.';

/** One short beat that says the press was heard. */
const pulse = (el: HTMLElement) => { if (!still.matches) el.animate([{ scale: 1 }, { scale: 1.06, offset: 0.35 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.3,.7,.3,1)' }); };

const slider = $<HTMLInputElement>('#salary');
let refillMoney = () => {};
const showSalary = () => {
  state.salary = Number(slider.value);
  const s = payslip(state.salary);
  $('#gross').textContent = `RM ${state.salary.toLocaleString('en-MY')}`;
  $('#net').textContent = rm(s.net);
  slider.setAttribute('aria-valuetext', `RM ${state.salary} a month, take-home ${rm(s.net)}`);
  slider.style.setProperty('--fill', `${((state.salary - 2000) / 13000) * 100}%`);
  S.setSalary(state.salary);
  refillMoney();
};
slider.addEventListener('input', showSalary);
slider.addEventListener('change', () => pulse($('#net')));
// Pulled past either end, the track stretches like rubber and springs back when let go.
let held = false;
slider.addEventListener('pointerdown', () => { held = true; });
addEventListener('pointermove', (e) => {
  if (!held || still.matches) return;
  const r = slider.parentElement!.getBoundingClientRect();
  const over = e.clientX < r.left ? e.clientX - r.left : Math.max(0, e.clientX - r.right);
  slider.style.transformOrigin = over < 0 ? '100% 50%' : '0% 50%';
  slider.style.transition = 'none';
  slider.style.transform = `scaleX(${1 + (Math.abs(over) / (Math.abs(over) + 260)) * 0.16})`;
}, { passive: true });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { held = false; slider.style.transition = ''; slider.style.transform = ''; });
showSalary();

for (const input of document.querySelectorAll<HTMLInputElement>('input[name="audience"]'))
  input.addEventListener('change', () => { state.levelTo = Number(input.value); pulse(input.nextElementSibling as HTMLElement); });
state.level = state.levelTo = Number($<HTMLInputElement>('input[name="audience"]:checked').value);

const sound = createSound();
const flip = $<HTMLButtonElement>('#flip');
flip.addEventListener('click', () => {
  state.flipTo = 1 - state.flipTo;
  flip.textContent = state.flipTo ? 'Hide the card' : 'Show the card';
  pulse(flip);
  sound.card(!!state.flipTo);
});

// The dye soaks in from the point where the pointer arrives, and drains towards where it leaves.
for (const b of document.querySelectorAll<HTMLElement>('.stamp')) for (const type of ['pointerenter', 'pointerleave'] as const)
  b.addEventListener(type, (e) => {
    const r = b.getBoundingClientRect();
    b.style.setProperty('--x', `${e.clientX - r.left}px`); b.style.setProperty('--y', `${e.clientY - r.top}px`);
  });

// Case studies
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-open]')) {
  const d = $<HTMLDialogElement>(`#${b.dataset.open}`);
  // The button itself grows into the case study, and shrinks back into place.
  const grow = (back: boolean) => {
    const r = b.getBoundingClientRect(), w = d.offsetWidth, x = innerWidth - w, h = innerHeight;
    // The panel starts right of the button on wide screens, so it leaves from the nearest point of its own edge.
    const left = clamp(r.left - x, 0, w - 60), right = Math.max(0, w - left - r.width);
    const from = `inset(${clamp(r.top, 0, h - 48)}px ${right}px ${clamp(h - r.bottom, 0, h - 48)}px ${left}px round 10px)`;
    const frames = [{ clipPath: from }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }];
    return d.animate(back ? frames.reverse() : frames, { duration: still.matches ? 0 : back ? 240 : 380, easing: 'cubic-bezier(.2,.85,.2,1)', fill: back ? 'forwards' : 'none' });
  };
  const close = () => { if (d.dataset.closing) return; d.dataset.closing = '1'; const a = grow(true); a.onfinish = () => { d.close(); a.cancel(); delete d.dataset.closing; state.studies--; }; };
  b.addEventListener('click', () => { d.showModal(); d.scrollTop = 0; grow(false); state.studies++; });
  d.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } }); // before the browser closes it at once
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  d.addEventListener('click', (e) => { if (e.target === d || (e.target as HTMLElement).closest('[data-close]')) close(); });
}

const soundButton = $<HTMLButtonElement>('#sound');
soundButton.addEventListener('click', () => {
  const on = sound.toggle();
  soundButton.setAttribute('aria-pressed', String(on));
  soundButton.setAttribute('aria-label', on ? 'Turn sound off' : 'Turn sound on');
  pulse(soundButton);
});

/* ---------- The rice ---------- */

async function start() {
  await Promise.race([
    Promise.all([document.fonts.load('900 100px "Anybody Variable"', 'FARYN?'), document.fonts.load('ultra-expanded 900 100px "Anybody Variable"', 'FARYN')]),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  const engine = new Engine(canvas, COUNT, light ? 1024 : 2048);
  const loaded: (SceneTextures | undefined)[] = scenes.map(() => undefined);
  const build = (i: number) => { loaded[i] ??= engine.upload(scenes[i].build(COUNT)); };
  // These two draw letters, so they need the page's fonts. The rest are built in a worker.
  const lettered = [scenes.indexOf(S.name), scenes.indexOf(S.cards)];
  lettered.forEach(build);
  const names = chapters.map((c) => c.dataset.scene!), moneyAt = scenes.indexOf(S.money);
  let allBuilt!: () => void; const built = new Promise<void>((done) => { allBuilt = done; });
  const arrived: { id: number; pos: Float32Array; col: Uint8Array }[] = []; // sent to the graphics card one per frame
  let filling = true, stale = false, poured = 0;
  const worker = new Worker(new URL('./builder.ts', import.meta.url), { type: 'module' });
  const order = (i: number) => worker.postMessage({ id: i, scene: names[i], count: COUNT, salary: state.salary });
  worker.onmessage = (e) => {
    const { id, pos, col } = e.data;
    if (id === moneyAt) { filling = false; if (loaded[id]) poured = 1; }
    arrived.push({ id, pos, col });
    if (stale && !filling) { stale = false; filling = true; order(moneyAt); }
    if (arrived.length + loaded.filter(Boolean).length >= scenes.length) allBuilt();
  };
  worker.onerror = () => { // no canvas in workers: build here, a little at a time
    let i = 0; refillMoney = () => { loaded[moneyAt] = engine.upload(S.money.build(COUNT), loaded[moneyAt]); };
    const next = () => { if (i < scenes.length) { build(i++); setTimeout(next, 120); } else allBuilt(); };
    next();
  };
  scenes.forEach((_, i) => { if (!lettered.includes(i)) order(i); });
  // While one salary is being poured, only the latest one waits.
  refillMoney = () => { if (filling) stale = true; else { filling = true; order(moneyAt); } };

  // A budget of pixels rather than a fixed scale, so large and dense screens stay smooth.
  let dpr = 1, quality = 1, W = 0, H = 0;
  const resize = () => {
    W = canvas.clientWidth; H = canvas.clientHeight;
    dpr = Math.min(devicePixelRatio || 1, light ? 2 : 1.75, Math.sqrt(1.9e6 / (W * H))) * quality;
    engine.resize(Math.round(W * dpr), Math.round(H * dpr));
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  const toWorld = (x: number, y: number): [number, number] => [(x / W * 2 - 1) * engine.view[0], (1 - y / H * 2) * engine.view[1]];

  const words = chapters.map((c) => $('.text, .hero-foot', c));
  const pinned = matchMedia('(min-height: 601px)');
  // Page geometry, read once per layout change instead of every frame.
  let from: number[] = [], tall: number[] = [], room: number[] = [];
  const measure = () => {
    from = chapters.map((c) => c.getBoundingClientRect().top + scrollY); tall = chapters.map((c) => c.offsetHeight);
    room = words.map((w) => w.parentElement!.clientHeight - w.offsetHeight);
  };
  measure();
  const watch = new ResizeObserver(measure); [document.body, ...words].forEach((e) => watch.observe(e));

  /** Where a scene sits and how big it is, from the space the layout leaves for it. */
  const place = (i: number, time: number): { mat: Mat; scale: number } => {
    const s = scenes[i], [vw, vh] = engine.view;
    let x = 0, y = 0, roomW = vw * 0.92, roomH = vh * 0.62;
    const kind = chapters[i].dataset.place ?? 'side';
    if (small.matches) { // fill the gap between the header and the words
      const gap = Math.max(H * 0.2, room[i] - (kind === 'hero' ? 34 : 24) - 62);
      y = vh * (1 - (2 * (62 + gap / 2)) / H); roomH = (vh * gap) / H * 0.94; roomW = vw * 0.93;
    } else if (kind === 'hero') { y = vh * 0.15; roomH = vh * 0.66; }
    else { x = vw * 0.46; roomW = vw * 0.5; roomH = vh * 0.8; }
    const scale = Math.min(roomW / s.w, roomH / s.h);
    const local = clamp((scroll - from[i]) / Math.max(1, tall[i] - H));
    const sway = still.matches ? 0 : (s.sway ?? 0) * (Math.sin(time * 0.35) * 0.6 + (local - 0.5) * 1.6);
    const spin = still.matches ? 0 : (s.spin ?? 0) * time;
    const px = still.matches ? 0 : state.cam[0] * 0.25;
    return { mat: model(x, y, scale, s.tilt + state.cam[1] * -0.1 + (s.spin ? state.pitch : 0), s.turn + sway + spin + px + (s.spin ? state.turn : 0)), scale };
  };
  /** Where the name ends on screen, in pixels. */
  const underName = () => {
    const { mat, scale } = place(0, 0), bottom = (mat[13] - scale * scenes[0].h) / engine.view[1];
    return Math.min(room[0] - 8, H * (0.5 - bottom / 2) + 14);
  };
  const slot = (i: number, time: number): Slot => {
    const { mat, scale } = place(i, time), s = scenes[i];
    return { tex: loaded[i]!, mat, kind: s.kind, size: s.grain * scale * thick, flat: s.flat };
  };

  /* labels that follow points in the scene */
  const labelBox = $('#labels');
  const labelEls = new Map<number, HTMLElement[]>(), shown = new Set<number>(scenes.keys());
  const drawLabels = (i: number, mat: Mat, visible: number) => {
    scenes.forEach((s, k) => {
      if (!s.labels) return;
      const on = k === i && visible > 0.01;
      let els = labelEls.get(k);
      if (!els) {
        els = s.labels().map(() => { const e = document.createElement('div'); e.innerHTML = '<b></b><span></span>'; e.style.color = inks[k]; e.style.setProperty('--chip', getComputedStyle(chapters[k]).getPropertyValue('--ground')); labelBox.append(e); return e; });
        labelEls.set(k, els);
      }
      if (!on) { if (shown.delete(k)) for (const e of els) e.style.opacity = '0'; return; }
      shown.add(k);
      s.labels().forEach((l, j) => {
        const e = els[j], w = apply(mat, l.at), c = apply(engine.vp, w);
        if (e.firstElementChild!.textContent !== l.text || e.lastElementChild!.textContent !== (l.sub ?? '')) { e.firstElementChild!.textContent = l.text; e.lastElementChild!.textContent = l.sub ?? ''; }
        e.style.opacity = String(visible);
        e.style.transform = `translate(${((c[0] / c[3]) * 0.5 + 0.5) * W}px, ${(0.5 - (c[1] / c[3]) * 0.5) * H}px) translate(-50%, -100%)`;
      });
    });
  };

  /* pointer */
  const globeAt = scenes.indexOf(S.globe), floodAt = scenes.indexOf(S.flood), mazeAt = scenes.indexOf(S.mazeScene);
  let dragged = 0, grip = [0, 0];
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || state.studies) return;
    const [x, y] = toWorld(e.clientX, e.clientY), p = state.pointer;
    if (p.on) { p.speed = Math.min(1, p.speed + Math.hypot(x - p.x, y - p.y) * 0.6); p.dx += x - p.x; p.dy += y - p.y; }
    else { p.px = x; p.py = y; }
    p.x = x; p.y = y; p.on = 1;
    if (state.dragging) {
      const dx = e.clientX - grip[0], dy = e.clientY - grip[1];
      // Up and down stops just short of the poles, so the globe never ends up upside down.
      state.turnTo += dx * 0.006; state.pitchTo = clamp(state.pitchTo + dy * 0.006, -1.45 - S.globe.tilt, 1.45 - S.globe.tilt);
      dragged += Math.abs(dx) + Math.abs(dy); grip = [e.clientX, e.clientY];
    }
  }, { passive: true });
  root.addEventListener('pointerleave', () => { state.pointer.on = 0; });
  const stopDrag = () => { state.dragging = false; root.classList.remove('dragging'); };
  addEventListener('pointerdown', (e) => {
    dragged = 0; grip = [e.clientX, e.clientY];
    if (e.pointerType !== 'mouse' || Math.round(state.at) !== globeAt || (e.target as HTMLElement).closest('a,button,input,label,dialog,p,h2')) return;
    state.dragging = true; root.classList.add('dragging');
  });
  addEventListener('pointerup', stopDrag); addEventListener('blur', () => { stopDrag(); state.pointer.on = 0; });
  addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a,button,input,label,dialog') || still.matches || dragged > 6) return;
    const [x, y] = toWorld(e.clientX, e.clientY);
    state.burst = { x, y, t: 0, k: 95 };
    const m = place(scenes.indexOf(S.flood), 0);
    state.ripple = { x: (x + state.cam[0] - m.mat[12]) / m.scale, y: -(y + state.cam[1] - m.mat[13]) / m.scale / Math.sin(S.flood.tilt), t: 0 };
    sound.drop();
  });

  root.classList.add('has-rice');
  let last = performance.now(), time = 0, slow = 0, fast = 0, scroll = scrollY, energy = 0, nav = '';

  const enter: string[] = [], cuts: number[] = [];
  const tick = (now: number, force?: number, simOnly = false) => {
    const raw = Math.max(0, now - last) / 1000; last = now;
    const dt = force ?? Math.min(raw, 1 / 30);
    // Browsers all but stop a covered or background window. Such a gap says nothing about the machine's speed.
    const paused = !force && raw > 0.25;
    time += dt;

    // Drop resolution, then shadows, when a machine cannot keep up.
    if (!force && !paused && !document.hidden && time > 2) {
      if (raw > 0.0195) slow++; else fast++;
      if (slow + fast >= 60) {
        if (slow > 18 && quality > 0.6) { quality *= 0.88; if (quality < 0.8) engine.setShadowSize(1024); resize(); }
        slow = fast = 0;
      }
    }

    const fresh = arrived.shift();
    if (fresh) loaded[fresh.id] = engine.upload(fresh, loaded[fresh.id]);

    // The words follow the page exactly.
    const top = scrollY, tops = from.map((y) => y - top), lastOne = chapters.length - 1;
    let c = 0;
    while (c < lastOne && tops[c + 1] <= 0.5) c++;
    const near = [c - 1, c, c + 1].filter((k) => k >= 0 && k <= lastOne), boxes = near.map((k) => words[k].getBoundingClientRect());
    near.forEach((k, n) => {
      const p = still.matches ? '1' : smooth((0.72 - tops[k] / H) / 0.45).toFixed(3);
      if (enter[k] !== p) chapters[k].style.setProperty('--in', enter[k] = p);
      // Words slide under a hard edge below the header. On phones, and under the name, the edge
      // sits below the rice, so they never cross it.
      const line = small.matches ? Math.max(62, room[k] - 26) : k === 0 ? underName() : 62;
      const cut = pinned.matches ? Math.max(0, line - boxes[n].top) : 0;
      if (cuts[k] !== cut) { cuts[k] = cut; words[k].style.clipPath = cut ? `inset(${cut}px -24px -24px -24px)` : ''; }
    });

    // The rice and the dye follow a moment later, so a coarse mouse wheel still gives an even flow.
    const goal = c + (c === lastOne ? 0 : clamp(1 - tops[c + 1] / H)), was = state.at;
    const glide = still.matches || was < 0 ? 1 : 1 - Math.exp(-dt * 9);
    state.at = Math.abs(goal - state.at) < 0.0004 ? goal : Math.max(goal - 1.5, Math.min(goal + 1.5, state.at + (goal - state.at) * glide));
    scroll += (top - scroll) * glide;
    let i = Math.min(lastOne, Math.floor(state.at)), j = Math.min(i + 1, lastOne);
    const edge = j === i ? 0 : state.at - i, showing = edge > 0.94 ? j : i;
    if (!loaded[i]) i = 0; if (!loaded[j]) j = i;
    if (nav !== inks[showing]) root.style.setProperty('--nav-ink', nav = inks[showing]);

    const P = state.pointer;
    const ease = 1 - Math.exp(-dt * 5);
    P.speed *= Math.exp(-dt * 3);
    state.flip += (state.flipTo - state.flip) * (still.matches ? 1 : ease);
    state.turn += (state.turnTo - state.turn) * ease; state.pitch += (state.pitchTo - state.pitch) * ease;
    state.level += (state.levelTo - state.level) * (still.matches ? 1 : ease);
    const camTo = P.on && !state.studies && !still.matches ? [P.x / engine.view[0] * 0.55, P.y / engine.view[1] * 0.35] : [0, 0];
    state.cam[0] += (camTo[0] - state.cam[0]) * ease * 0.5; state.cam[1] += (camTo[1] - state.cam[1]) * ease * 0.5;
    state.burst.t += dt; state.ripple.t += dt;

    const a = slot(i, time), b = j === i ? a : slot(j, time);
    // What stirs the cloth: the pointer, a click, scrolling, and a slow drip of dye somewhere on screen.
    const high = engine.view[1] * 2, D = state.drip;
    const on = (x: number, y: number) => [x / engine.view[0] * 0.5 * INSET + 0.5, (y / high) * INSET + 0.5];
    const hand = P.on && dt > 0 ? [P.dx, P.dy].map((d) => Math.max(-1.6, Math.min(1.6, d / high / dt * 0.5))) : [0, 0];
    P.dx = P.dy = 0;
    if ((D.t -= dt) < 0) state.drip = { x: Math.random(), y: Math.random(), r: 0.05 + Math.random() * 0.09, t: 2.2 };
    const touch = {
      hand: [...on(P.x, P.y), ...hand], drop: [...on(state.burst.x, state.burst.y), state.burst.t, state.burst.t < 2 ? 9 : 0],
      drip: [D.x, D.y, D.r, D.t > 1.4 ? 0.9 : 0], stir: 0.1 + energy * 0.2,
    };
    const calm = (k: number) => {
      const q = boxes[near.indexOf(k)];
      return q ? [(q.left + q.width / 2) / W, 1 - (q.top + q.height / 2) / H, q.width / 2 / W, q.height / 2 / H] : [0, -2, 0, 0];
    };
    const frame: Frame = {
      a, b, dt, time, edge, dyeA: dyes[i], dyeB: dyes[j], touch, calmA: calm(i), calmB: calm(j), dpr, scroll: scroll * 0.22,
      // The camera leans with the pointer, so what is under the pointer moves with it. A resting pointer lets go.
      pointer: [P.x + state.cam[0], P.y + state.cam[1], 0.62, state.studies ? 0 : P.on * P.speed * 95], trail: [P.px + state.cam[0], P.py + state.cam[1]],
      burst: [state.burst.x + state.cam[0], state.burst.y + state.cam[1], state.burst.t, state.burst.t < 3 ? state.burst.k : 0],
      ripple: [state.ripple.x, state.ripple.y, state.ripple.t, state.ripple.t < 5 ? 1 : 0],
      movers: move(still.matches ? 9 : time, !still.matches), cam: state.cam, level: state.level, flip: smooth(state.flip), lit: [1, 0.3, 0.1], still: still.matches, simOnly,
    };
    // After a gap, let the rice catch up before it is shown.
    if (paused) for (let k = 0; k < 40; k++) engine.frame({ ...frame, time: time += 1 / 30, simOnly: true, riceOnly: true });
    engine.frame(frame);
    P.px = P.x; P.py = P.y;
    drawLabels(edge > 0.5 ? j : i, edge > 0.5 ? b.mat : a.mat, edge > 0.5 ? clamp((edge - 0.86) * 7) : clamp(1 - edge * 7));

    const flow = Math.min(1, Math.abs(state.at - was) / Math.max(dt, 1e-3) * 0.9);
    energy = Math.max(energy * Math.exp(-dt * 2.5), flow);
    poured *= Math.exp(-dt * 3);
    const close = (k: number) => clamp(1.15 - Math.abs(state.at - k) * 1.8);
    // Is the pointer on the rice, or on open cloth?
    const at = edge > 0.5 ? b.mat : a.mat, shape = scenes[showing], size = Math.hypot(at[0], at[1], at[2]);
    const overRice = Math.abs(P.x + state.cam[0] - at[12]) < shape.w * size && Math.abs(P.y + state.cam[1] - at[13]) < shape.h * size;
    sound.level({
      grains: Math.min(1, Math.max(flow, poured * 0.6, state.burst.t < 0.6 && overRice ? 0.35 : 0)),
      stir: state.studies ? 0 : Math.min(1, Math.hypot(...hand) * 2.2), overRice,
      flood: close(floodAt), globe: close(globeAt), maze: close(mazeAt),
    }, dt);
    if (!still.matches) { const dot = bitten(); if (dot && !simOnly && !paused) sound.bite(close(mazeAt), dot === 2); }
  };

  let running = true;
  const loop = (now: number) => { if (running) { tick(now); requestAnimationFrame(loop); } };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; root.classList.remove('has-rice'); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('step')) await built;
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('step')) {
    Object.assign(window, { step: (n: number, dt = 1 / 30) => { for (let k = 0; k < n; k++) tick(performance.now(), dt, k < n - 1); engine.gl.finish(); }, sceneState: state });
  } else requestAnimationFrame(loop);
}

start().catch((e) => { console.warn('Showing the page without the rice:', e); root.classList.add('no-rice'); });
