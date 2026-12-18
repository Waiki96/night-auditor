// Level sanity checks, run with: node tools/validate-levels.mjs
import { LEVELS } from '../game/src/levels.js';

let problems = 0;
const fail = (lvl, msg) => { problems += 1; console.error(`L${lvl}: ${msg}`); };

LEVELS.forEach((level, li) => {
  const { map, guards, cameras } = level;
  const rows = map.length, cols = map[0].length;
  if (rows !== 15) fail(li, `has ${rows} rows`);
  for (const row of map) {
    if (row.length !== cols) fail(li, `row length ${row.length} != ${cols}: "${row}"`);
    if (!/^[#btldse.]+$/.test(row)) fail(li, `bad chars in "${row}"`);
  }
  const at = (c, r) => (r < 0 || r >= rows || c < 0 || c >= cols) ? '#' : map[r][c];
  const solid = (c, r) => '#bt'.includes(at(c, r)); // desks block walking
  const blocksVision = (c, r) => '#b'.includes(at(c, r));

  const cells = [];
  let start = null, exit = null;
  const docs = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = at(c, r);
    if (ch === 's') start = [c, r];
    if (ch === 'e') exit = [c, r];
    if (ch === 'd') docs.push([c, r]);
    if ('.ldestb'.includes(ch) && ch !== '#') cells.push([c, r]);
  }
  if (!start) fail(li, 'no start');
  if (!exit) fail(li, 'no exit');
  if (docs.length === 0) fail(li, 'no documents');

  // BFS from start over walkable cells
  const seen = new Set([`${start?.[0]},${start?.[1]}`]);
  const queue = start ? [start] : [];
  while (queue.length) {
    const [c, r] = queue.shift();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr, key = `${nc},${nr}`;
      if (seen.has(key) || solid(nc, nr)) continue;
      seen.add(key);
      queue.push([nc, nr]);
    }
  }
  for (const [c, r] of docs) if (!seen.has(`${c},${r}`)) fail(li, `doc at ${c},${r} unreachable`);
  if (exit && !seen.has(`${exit[0]},${exit[1]}`)) fail(li, `exit at ${exit} unreachable`);

  // Guard waypoints: walkable, and each leg's straight line stays on walkable cells
  guards.forEach((g, gi) => {
    if (g.path.length < 2) fail(li, `guard ${gi} has <2 waypoints`);
    for (const [c, r] of g.path) if (solid(c, r)) fail(li, `guard ${gi} waypoint on solid at ${c},${r}`);
    for (let i = 0; i < g.path.length; i++) {
      const [ac, ar] = g.path[i], [bc, br] = g.path[(i + 1) % g.path.length];
      const steps = Math.max(Math.abs(bc - ac), Math.abs(br - ar));
      for (let s = 0; s <= steps; s++) {
        const c = Math.round(ac + (bc - ac) * (s / steps));
        const r = Math.round(ar + (br - ar) * (s / steps));
        if (solid(c, r)) { fail(li, `guard ${gi} leg crosses solid at ${c},${r}`); break; }
      }
    }
  });

  cameras.forEach((cam, ci) => {
    const [c, r] = cam.at;
    if (solid(c, r)) fail(li, `camera ${ci} on solid at ${c},${r}`);
  });

  // Vision sanity: at least some vision-blocking tiles besides the border
  let blockers = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (blocksVision(c, r)) blockers += 1;
  blockers -= 2 * (cols + rows) - 4; // discount the border
  if (blockers < 8) fail(li, `only ${blockers} interior vision blockers`);
  console.log(`L${li} "${level.name}": ${docs.length} docs, ${guards.length} guards, ${cameras.length} cameras, ${blockers} vision blockers — ok`);
});

if (problems > 0) { console.error(`\n${problems} problem(s)`); process.exit(1); }
console.log('\nAll levels valid.');
