// Turns the projects' own data into the small JSON file the scenes are drawn from.
// Usage: node scripts/build-data.mjs <nasi-lemak-index checkout> <MazeNavigator- checkout>
import { readFileSync, writeFileSync } from 'node:fs';
import { feature } from 'topojson-client';

const [nasi, maze] = process.argv.slice(2);
const csv = (p) => {
  const [head, ...rows] = readFileSync(p, 'utf8').trim().split(/\r?\n/).map((l) => l.split(','));
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
};
const r3 = (n) => Math.round(n * 1000) / 1000;

const coverage = csv(`${nasi}/data/marts/coverage_monthly.csv`);
const records = coverage.reduce((s, r) => s + Number(r.rows), 0);
const asOf = coverage.at(-1).last_date;
const price = Object.fromEntries(
  csv(`${nasi}/data/marts/insight_basket_state_quarter.csv`)
    .filter((r) => r.basket === 'Nasi Lemak')
    .map((r) => [r.state, Number(r.basket_cost)]),
);

// Keep rings big enough to see, and drop points closer than about 1 km.
const thin = (ring) => {
  const out = [ring[0]];
  for (const p of ring) {
    const q = out.at(-1);
    if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.012) out.push(p);
  }
  return out.map(([x, y]) => [r3(x), r3(y)]);
};
const states = JSON.parse(readFileSync(`${nasi}/data/reference/malaysia_states.geojson`, 'utf8')).features
  .filter((f) => price[f.properties.state])
  .map((f) => ({
    name: f.properties.state,
    price: price[f.properties.state],
    rings: f.geometry.coordinates.map((poly) => thin(poly[0])).filter((r) => r.length > 5),
  }));

const world = JSON.parse(readFileSync('node_modules/world-atlas/land-110m.json', 'utf8'));
const land = feature(world, world.objects.land).features
  .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
  .map((poly) => poly[0].map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]));

const src = readFileSync(`${maze}/pacman_board_design.py`, 'utf8');
const board = [...src.matchAll(/^\s*\[([\d,\s]+)\]/gm)].map((m) => m[1].split(',').map(Number).join(''));

writeFileSync('src/data/scenes.json', JSON.stringify({ records, asOf, states, land, board }));
console.log({ records, asOf, states: states.length, land: land.length, board: [board.length, board[0].length] });
