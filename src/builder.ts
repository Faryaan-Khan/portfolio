import * as S from './scenes';

/** Builds scenes away from the page's own thread, so scrolling never waits for one. */
export interface Order { id: number; scene: keyof typeof SCENES; count: number; salary: number }
const SCENES = { malaysia: S.malaysia, flood: S.flood, globe: S.globe, money: S.money, bowl: S.bowl, maze: S.mazeScene, plate: S.plate };

addEventListener('message', (e: MessageEvent<Order>) => {
  const { id, scene, count, salary } = e.data;
  S.setSalary(salary);
  const { pos, col } = SCENES[scene].build(count);
  (postMessage as (m: unknown, t: Transferable[]) => void)({ id, scene, pos, col }, [pos.buffer, col.buffer]);
});
