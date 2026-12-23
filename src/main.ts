import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './style.css';
import { Engine, type Dye, type Frame, type Slot, type SceneTextures } from './engine';
import { INSET } from './cloth';
import * as S from './scenes';
import { apply, clamp, hex, model, smooth, type Mat } from './math';
import { payslip } from './payroll';
import { createSound } from './sound';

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
const dyes: Dye[] = chapters.map((c, motif) => {
  const css = getComputedStyle(c), v = (n: string) => hex(css.getPropertyValue(n).trim());
  return { ground: v('--ground'), deep: v('--deep'), wax: v('--wax'), motif };
});

// One grain per thousand price records. Phones get a quarter of them, so one grain per four thousand.
const FULL = Math.round(S.RECORDS / 1000);
const light = matchMedia('(pointer: coarse)').matches || small.matches;
const COUNT = light ? Math.round(FULL / 4) : FULL;
const thick = Math.pow(FULL / COUNT, 0.42);

const state = {
  salary: 4500, level: 0.75, flip: 0, flipTo: 0, dragging: false, turn: 0, turnTo: 0,
  pointer: { x: 99, y: 99, on: 0, speed: 0, dx: 0, dy: 0 }, drip: { x: 0.5, y: 0.5, r: 0.1, t: 0 }, burst: { x: 0, y: 0, t: 9, k: 0 }, ripple: { x: 0, y: 0, t: 9 },
  cam: [0, 0] as [number, number],
};

/* ---------- Things that work without the canvas ---------- */

const rm = (n: number) => `RM ${n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
for (const el of document.querySelectorAll('[data-count]')) el.textContent = COUNT.toLocaleString('en');
for (const el of document.querySelectorAll('[data-per]')) el.textContent = Math.round(S.RECORDS / COUNT / 1000) === 1 ? '1,000' : '4,000';
for (const el of document.querySelectorAll('[data-phones]')) el.textContent = light ? 'One grain is four phones.' : 'One grain is one phone.';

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
  input.addEventListener('change', () => { state.level = Number(input.value); pulse(input.nextElementSibling as HTMLElement); });
state.level = Number($<HTMLInputElement>('input[name="audience"]:checked').value);

const flip = $<HTMLButtonElement>('#flip');
flip.addEventListener('click', () => {
  state.flipTo = 1 - state.flipTo;
  flip.textContent = state.flipTo ? 'Hide the card' : 'Show the card';
  pulse(flip);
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
  const close = () => { if (d.dataset.closing) return; d.dataset.closing = '1'; const a = grow(true); a.onfinish = () => { d.close(); a.cancel(); delete d.dataset.closing; }; };
  b.addEventListener('click', () => { d.showModal(); d.scrollTop = 0; grow(false); });
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  d.addEventListener('click', (e) => { if (e.target === d || (e.target as HTMLElement).closest('[data-close]')) close(); });
}

const sound = createSound();
const soundButton = $<HTMLButtonElement>('#sound');
soundButton.addEventListener('click', async () => {
  const on = await sound.toggle();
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
  const load = (i: number) => (loaded[i] ??= engine.upload(scenes[i].build(COUNT)));
  load(0);

  // Build the other scenes in quiet moments, in the order they will be met.
  const queue = scenes.map((_, i) => i).slice(1);
  const idle = window.requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 60));
  const next = () => { const i = queue.shift(); if (i !== undefined) { load(i); idle(next); } };
  setTimeout(() => idle(next), 500);

  const moneyAt = scenes.indexOf(S.money);
  let refill = false;
  refillMoney = () => { refill = true; };

  let dpr = Math.min(devicePixelRatio || 1, light ? 2 : 1.75), W = 0, H = 0;
  const resize = () => { W = canvas.clientWidth; H = canvas.clientHeight; engine.resize(Math.round(W * dpr), Math.round(H * dpr)); };
  resize();
  new ResizeObserver(resize).observe(canvas);

  const toWorld = (x: number, y: number): [number, number] => [(x / W * 2 - 1) * engine.view[0], (1 - y / H * 2) * engine.view[1]];

  const words = chapters.map((c) => $('.text, .hero-foot', c));
  const pinned = matchMedia('(min-height: 601px)');

  /** Where a scene sits and how big it is, from the space the layout leaves for it. */
  const place = (i: number, time: number): { mat: Mat; scale: number } => {
    const s = scenes[i], [vw, vh] = engine.view;
    let x = 0, y = 0, roomW = vw * 0.92, roomH = vh * 0.62;
    const kind = chapters[i].dataset.place ?? 'side';
    if (small.matches) { // fill the gap between the header and the words
      const gap = Math.max(H * 0.2, words[i].parentElement!.clientHeight - words[i].offsetHeight - (kind === 'hero' ? 34 : 24) - 62);
      y = vh * (1 - (2 * (62 + gap / 2)) / H); roomH = (vh * gap) / H * 0.94; roomW = vw * 0.93;
    } else if (kind === 'hero') { y = vh * 0.15; roomH = vh * 0.66; }
    else { x = vw * 0.46; roomW = vw * 0.5; roomH = vh * 0.8; }
    const scale = Math.min(roomW / s.w, roomH / s.h);
    const local = clamp((-chapters[i].getBoundingClientRect().top) / Math.max(1, chapters[i].offsetHeight - H));
    const sway = still.matches ? 0 : (s.sway ?? 0) * (Math.sin(time * 0.35) * 0.6 + (local - 0.5) * 1.6);
    const spin = still.matches ? 0 : (s.spin ?? 0) * time;
    const px = still.matches ? 0 : state.cam[0] * 0.25;
    return { mat: model(x, y, scale, s.tilt + state.cam[1] * -0.1, s.turn + sway + spin + px + (s.spin ? state.turn : 0)), scale };
  };
  const slot = (i: number, time: number): Slot => {
    const { mat, scale } = place(i, time), s = scenes[i];
    return { tex: load(i), mat, kind: s.kind, size: s.grain * scale * thick, flat: s.flat };
  };

  /* labels that follow points in the scene */
  const labelBox = $('#labels');
  const labelEls = new Map<number, HTMLElement[]>();
  const drawLabels = (i: number, mat: Mat, visible: number) => {
    scenes.forEach((s, k) => {
      if (!s.labels) return;
      const on = k === i && visible > 0.01;
      let els = labelEls.get(k);
      if (!els) {
        els = s.labels().map(() => { const e = document.createElement('div'); e.innerHTML = '<b></b><span></span>'; labelBox.append(e); return e; });
        labelEls.set(k, els);
      }
      if (!on) { for (const e of els) e.style.opacity = '0'; return; }
      s.labels().forEach((l, j) => {
        const e = els[j], w = apply(mat, l.at), c = apply(engine.vp, w);
        e.firstElementChild!.textContent = l.text; e.lastElementChild!.textContent = l.sub ?? '';
        const css = getComputedStyle(chapters[k]);
        e.style.color = css.color; e.style.setProperty('--chip', css.getPropertyValue('--ground'));
        e.style.opacity = String(visible);
        e.style.transform = `translate(${((c[0] / c[3]) * 0.5 + 0.5) * W}px, ${(0.5 - (c[1] / c[3]) * 0.5) * H}px) translate(-50%, -100%)`;
      });
    });
  };

  /* pointer */
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    const [x, y] = toWorld(e.clientX, e.clientY), p = state.pointer;
    p.speed = Math.min(1, p.speed + Math.hypot(x - p.x, y - p.y) * 0.6);
    if (p.on) { p.dx += x - p.x; p.dy += y - p.y; }
    p.x = x; p.y = y; p.on = 1;
    if (state.dragging) state.turnTo += e.movementX * 0.006;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { state.pointer.on = 0; });
  addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('a,button,input,label,dialog')) return;
    if (e.pointerType === 'mouse' && !(e.target as HTMLElement).closest('p,h2,h3,li')) state.dragging = true;
  });
  addEventListener('pointerup', () => { state.dragging = false; });
  addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('a,button,input,label,dialog') || still.matches) return;
    const [x, y] = toWorld(e.clientX, e.clientY);
    state.burst = { x, y, t: 0, k: 95 };
    const m = place(scenes.indexOf(S.flood), 0);
    state.ripple = { x: (x - m.mat[12]) / m.scale, y: -(y - m.mat[13]) / m.scale / Math.sin(S.flood.tilt), t: 0 };
    sound.nudge(1);
  });

  root.classList.add('has-rice');
  let last = performance.now(), time = 0, slow = 0, fast = 0, lastScroll = scrollY, energy = 0, first = true;

  const tick = (now: number, force?: number, simOnly = false) => {
    const raw = (now - last) / 1000; last = now;
    const dt = force ?? Math.min(raw, 1 / 30);
    // Browsers all but stop a covered or background window. Such a gap says nothing about the machine's speed.
    const paused = !force && raw > 0.25;
    time += dt;

    // Drop resolution, then shadows, when a machine cannot keep up.
    if (!force && !paused && !document.hidden && time > 3) {
      if (raw > 0.024) slow++; else fast++;
      if (slow + fast > 90) {
        if (slow > 55 && dpr > 0.8) { dpr = Math.max(0.8, dpr * 0.8); if (dpr < 1.1) engine.setShadowSize(1024); resize(); }
        slow = fast = 0;
      }
    }

    // Which two chapters are on screen, and where the line between them is.
    let i = 0;
    const tops = chapters.map((c) => c.getBoundingClientRect().top);
    while (i < chapters.length - 1 && tops[i + 1] <= 0.5) i++;
    const j = Math.min(i + 1, chapters.length - 1);
    const edge = j === i ? 0 : clamp(1 - tops[j] / H);

    chapters.forEach((c, k) => {
      if (k < i - 1 || k > i + 1) return;
      const p = still.matches ? 1 : smooth(1 - tops[k] / (H * 0.6));
      c.style.setProperty('--in', p.toFixed(3));
      // Words slide under a hard edge below the header.
      const cut = Math.max(0, 62 - words[k].getBoundingClientRect().top);
      words[k].style.clipPath = cut && pinned.matches ? `inset(${cut}px -24px -24px -24px)` : '';
    });
    root.style.setProperty('--nav-ink', getComputedStyle(chapters[tops[j] < 40 && j !== i ? j : i]).color);

    if (refill && loaded[moneyAt]) { refill = false; engine.upload(S.money.build(COUNT), loaded[moneyAt]); }

    const P = state.pointer;
    const ease = 1 - Math.exp(-dt * 5);
    P.speed *= Math.exp(-dt * 3);
    state.flip += (state.flipTo - state.flip) * (still.matches ? 1 : ease);
    state.turn += (state.turnTo - state.turn) * ease;
    const camTo = P.on && !still.matches ? [P.x / engine.view[0] * 0.55, P.y / engine.view[1] * 0.35] : [0, 0];
    state.cam[0] += (camTo[0] - state.cam[0]) * ease * 0.5; state.cam[1] += (camTo[1] - state.cam[1]) * ease * 0.5;
    state.burst.t += dt; state.ripple.t += dt;

    const a = slot(i, time), b = j === i ? a : slot(j, time);
    // What stirs the cloth: the pointer, a click, scrolling, and a slow drip of dye somewhere on screen.
    const tall = engine.view[1] * 2, D = state.drip;
    const on = (x: number, y: number) => [x / engine.view[0] * 0.5 * INSET + 0.5, (y / tall) * INSET + 0.5];
    const hand = P.on && dt > 0 ? [P.dx, P.dy].map((d) => Math.max(-1.6, Math.min(1.6, d / tall / dt * 0.5))) : [0, 0];
    P.dx = P.dy = 0;
    if ((D.t -= dt) < 0) state.drip = { x: Math.random(), y: Math.random(), r: 0.05 + Math.random() * 0.09, t: 2.2 };
    const touch = {
      hand: [...on(P.x, P.y), ...hand], drop: [...on(state.burst.x, state.burst.y), state.burst.t, state.burst.t < 2 ? 9 : 0],
      drip: [D.x, D.y, D.r, D.t > 1.4 ? 0.9 : 0], stir: 0.1 + energy * 0.2,
    };
    const near = words[edge > 0.5 ? j : i].getBoundingClientRect();
    const calm = [(near.left + near.width / 2) / W, 1 - (near.top + near.height / 2) / H, near.width / 2 / W, near.height / 2 / H];
    const frame: Frame = {
      a, b, dt, time, edge, dyeA: dyes[i], dyeB: dyes[j], touch, calm, dpr, scroll: scrollY * 0.22,
      pointer: [P.x, P.y, 0.62, P.on * (18 + P.speed * 75)],
      burst: [state.burst.x, state.burst.y, state.burst.t, state.burst.t < 3 ? state.burst.k : 0],
      ripple: [state.ripple.x, state.ripple.y, state.ripple.t, state.ripple.t < 5 ? 1 : 0],
      cam: state.cam, level: state.level, flip: smooth(state.flip), lit: [1, 0.3, 0.1], still: still.matches, simOnly,
    };
    // After a gap, let the rice catch up before it is shown.
    if (paused) for (let k = 0; k < 40; k++) engine.frame({ ...frame, simOnly: true, touch: { ...touch, hand: [0, 0, 0, 0], stir: 0.1 } });
    engine.frame(frame);
    drawLabels(edge > 0.5 ? j : i, edge > 0.5 ? b.mat : a.mat, edge > 0.5 ? clamp((edge - 0.86) * 7) : clamp(1 - edge * 7));

    const travel = Math.abs(scrollY - lastScroll); lastScroll = scrollY;
    energy = Math.max(energy * Math.exp(-dt * 2.5), Math.min(1, travel / 90), P.speed * P.on * 0.5, first ? 0.6 : 0);
    first = false;
    sound.level(energy);
  };

  let running = true;
  const loop = (now: number) => { if (running) { tick(now); requestAnimationFrame(loop); } };
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; root.classList.remove('has-rice'); });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('step')) {
    Object.assign(window, { step: (n: number, dt = 1 / 30) => { for (let k = 0; k < n; k++) tick(performance.now(), dt, k < n - 1); engine.gl.finish(); }, sceneState: state });
  } else requestAnimationFrame(loop);
}

start().catch((e) => { console.warn('Showing the page without the rice:', e); root.classList.add('no-rice'); });
