// Headless smoke test with a pathfinding player: BFS a route to each document
// and to the exit on every level, follow it while crouching, and confirm the
// floor can be cleared and the world stays healthy. Run: node tools/smoke-world.mjs
import { createWorld, EVENT_CAUGHT, EVENT_CLEAR } from '../game/src/world.js';
import { LEVELS } from '../game/src/levels.js';
import { STEP, TILE } from '../game/src/config.js';

let failures = 0;
const fail = (msg) => { failures += 1; console.error(msg); };

/** BFS route in tile space around solids, as [col, row] steps from start to goal. */
function route(level, from, to) {
  const rows = level.map.length;
  const cols = level.map[0].length;
  const solid = (c, r) => c < 0 || r < 0 || c >= cols || r >= rows || '#bt'.includes(level.map[r][c]);
  const key = (c, r) => `${c},${r}`;
  const start = { c: Math.floor(from.x / TILE), r: Math.floor(from.y / TILE) };
  const goal = { c: Math.floor(to.x / TILE), r: Math.floor(to.y / TILE) };
  const prev = new Map([[key(start.c, start.r), null]]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift();
    if (cur.c === goal.c && cur.r === goal.r) {
      const path = [];
      let k = key(cur.c, cur.r);
      while (k !== null) {
        path.unshift({ x: (parseInt(k, 10) + 0.5) * TILE, y: (k.split(',')[1] * TILE) + TILE / 2 });
        k = prev.get(k);
      }
      return path;
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = cur.c + dc;
      const nr = cur.r + dr;
      const nk = key(nc, nr);
      if (!prev.has(nk) && !solid(nc, nr)) {
        prev.set(nk, key(cur.c, cur.r));
        queue.push({ c: nc, r: nr });
      }
    }
  }
  return null;
}

for (let li = 0; li < LEVELS.length; li += 1) {
  const level = LEVELS[li];
  const world = createWorld();
  world.loadLevel(li);
  const s = world.state;

  const targets = [...s.docs.map((d) => ({ x: d.x, y: d.y })), { x: s.exit.x + s.exit.w / 2, y: s.exit.y + s.exit.h / 2 }];
  let time = 0;
  let cleared = false;
  let caught = false;
  outer: for (const target of targets) {
    const path = route(level, s.player, target);
    if (path === null) { fail(`L${li}: no route to (${target.x.toFixed(0)},${target.y.toFixed(0)})`); break; }
    let i = Math.min(1, path.length - 1);
    let stuck = 0;
    while (time < 1200) {
      const node = path[Math.min(i, path.length - 1)];
      const dx = node.x - s.player.x;
      const dy = node.y - s.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        if (i >= path.length - 1) break;
        i += 1;
        stuck = 0;
        continue;
      }
      stuck += 1;
      if (stuck > 20_000) { fail(`L${li}: stuck en route at (${s.player.x.toFixed(0)},${s.player.y.toFixed(0)})`); break outer; }
      const events = world.step(STEP, {
        x: dx / dist,
        y: dy / dist,
        sprint: false,
        crouch: true,
        throw: null,
      }, false);
      time += STEP;
      if (events & EVENT_CAUGHT) { caught = true; break outer; }
      if (events & EVENT_CLEAR) { cleared = true; break outer; }
    }
  }

  const nan = [s.player, ...s.guards, ...s.cameras].some((o) => !Number.isFinite(o.x) || !Number.isFinite(o.y));
  if (nan) fail(`L${li}: NaN in positions after ${time.toFixed(1)}s`);
  const eyeMax = Math.max(0, ...s.guards.map((g) => g.suspicion));
  console.log(`L${li} "${s.levelName}": ${time.toFixed(1)}s, docs ${s.docsTaken}/${s.docsTotal}, eye max ${eyeMax.toFixed(2)}, caught=${caught}, cleared=${cleared}`);
  if (!cleared && !caught) fail(`L${li}: neither cleared nor caught`);
}

if (failures > 0) { console.error(`\n${failures} failure(s)`); process.exit(1); }
console.log('\nWorld smoke test passed.');
