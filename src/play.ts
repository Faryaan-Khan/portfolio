import data from './data/scenes.json';

/** One round of the maze, worked out in advance: the player clears every dot while four ghosts hunt nearby. */
export interface Round {
  /** Corridor squares each character passes, one per beat. The player is last. */
  paths: [number, number][][];
  /** The beat at which the player reaches each dot, by `row * COLS + column`. */
  eaten: Map<number, number>;
  beats: number;
}
const ROWS = data.board.length;
export const COLS = data.board[0].length;
const at = (x: number, y: number) => y * COLS + x;
const START: [number, number][] = [[3, 2], [26, 2], [2, 30], [27, 30], [14, 24]];

let round: Round | undefined;
export function play(): Round {
  if (round) return round;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // Corridors are the squares joined to the player's start.
  const open = new Set<number>(), dots = new Set<number>(), queue = [at(...START[4])];
  const free = (q: number) => '012'.includes(data.board[Math.floor(q / COLS)][q % COLS]);
  const around = (q: number) => {
    const x = q % COLS, y = Math.floor(q / COLS), out: number[] = [];
    if (x > 0) out.push(q - 1); if (x < COLS - 1) out.push(q + 1); if (y > 0) out.push(q - COLS); if (y < ROWS - 1) out.push(q + COLS);
    return out.filter(free);
  };
  open.add(queue[0]);
  while (queue.length) for (const n of around(queue.pop()!)) if (!open.has(n)) { open.add(n); queue.push(n); }
  for (const q of open) if (data.board[Math.floor(q / COLS)][q % COLS] !== '0') dots.add(q);

  // The player heads for the nearest dot left, and prefers not to turn back.
  const eaten = new Map<number, number>(), player = [at(...START[4])];
  const reach = (goal: (q: number) => boolean) => {
    const here = player.at(-1)!, from = new Map<number, number>([[here, -1]]), line = [here];
    const back = player.at(-2);
    for (let i = 0; i < line.length; i++) {
      const q = line[i];
      if (i && goal(q)) { const way: number[] = []; for (let k = q; k !== here; k = from.get(k)!) way.unshift(k); player.push(...way); return true; }
      for (const n of around(q).sort((a, b) => Number(a === back) - Number(b === back))) if (!from.has(n)) { from.set(n, q); line.push(n); }
    }
    return false;
  };
  const eat = () => player.forEach((q, i) => { if (dots.delete(q)) eaten.set(q, i); });
  eat();
  while (dots.size && reach((q) => dots.has(q))) eat();
  reach((q) => q === player[0]);
  const beats = player.length - 1;

  // Ghosts know where the player is going, so they stay close without ever touching it.
  const apart = (a: number, b: number) => Math.abs((a % COLS) - (b % COLS)) + Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS));
  const safe = (q: number, t: number, depth: number): boolean => apart(q, player[Math.min(t, beats)]) > 4
    && (depth === 0 || around(q).some((n) => safe(n, t + 1, depth - 1)));
  const others: number[][] = [];
  for (let g = 0; g < 4; g++) {
    const path = [at(...START[g])];
    for (let t = 1; t <= beats; t++) {
      const here = path[t - 1], back = path[t - 2];
      let best = here, score = Infinity;
      for (const n of around(here)) {
        const crowd = others.some((o) => apart(o[t], n) < 2) ? 14 : 0;
        const s = (safe(n, t, 12) ? 0 : 1000 - apart(n, player[t]) * 20) + (n === back ? 24 : 0) + crowd
          + Math.abs(apart(n, player[t]) - 5 - g * 2.5) + random() * (3 + g * 2);
        if (s < score) { score = s; best = n; }
      }
      path.push(best);
    }
    others.push(path);
  }
  const square = (q: number): [number, number] => [q % COLS, Math.floor(q / COLS)];
  round = { paths: [...others, player].map((p) => p.map(square)), eaten, beats };
  return round;
}

/** Side of a corridor square in scene units. */
export const SQUARE = 3.2 / ROWS;
export const spot = (x: number, y: number): [number, number] => [(x + 0.5 - COLS / 2) * SQUARE, (ROWS / 2 - y - 0.5) * SQUARE];
const PACE = 5.2; // squares a second

/** Where everyone is: x, y and heading for each character, how fast each moves, and the beat of the round. */
export const movers = { at: new Float32Array(20), speed: new Float32Array(10), beat: 0 };
export function move(time: number, moving = true) {
  const r = play(), beat = (time * PACE) % r.beats, i = Math.floor(beat), t = beat - i;
  r.paths.forEach((p, k) => {
    const [ax, ay] = spot(...p[i]), [bx, by] = spot(...p[i + 1]), o = k * 4;
    movers.at[o] = ax + (bx - ax) * t; movers.at[o + 1] = ay + (by - ay) * t;
    if (ax !== bx || ay !== by) { movers.at[o + 2] = (bx - ax) / SQUARE; movers.at[o + 3] = (by - ay) / SQUARE; }
    movers.speed[k * 2] = moving ? (bx - ax) * PACE : 0; movers.speed[k * 2 + 1] = moving ? (by - ay) * PACE : 0;
  });
  movers.beat = beat;
  return movers;
}

let heard = -1;
/** 1 when the player has just eaten a dot, 2 for a big one, otherwise 0. */
export function bitten(): 0 | 1 | 2 {
  const beat = Math.floor(movers.beat);
  if (beat === heard) return 0;
  heard = beat;
  const [x, y] = play().paths[4][beat];
  return play().eaten.get(at(x, y)) === beat ? (data.board[y][x] === '2' ? 2 : 1) : 0;
}
