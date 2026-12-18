// Tune the ?shot=play staging script: replicate it against world.js in Node and
// print the state every quarter second, so the frame the screenshot lands on can
// be picked with eyes (guard searching near the player, the eye partly filled)
// instead of guesswork. Run: node tools/tune-shots.mjs
import { createWorld, EVENT_CAUGHT } from '../game/src/world.js';
import { STEP } from '../game/src/config.js';

const world = createWorld();
world.loadLevel(0);
const s = world.state;

function run(input, seconds, label) {
  const until = s.time + seconds;
  while (s.time < until) {
    const events = world.step(STEP, input, false);
    if (events & EVENT_CAUGHT) return true;
  }
  console.log(
    `t=${s.time.toFixed(2).padStart(6)} ${label}: player=(${s.player.x.toFixed(0)},${s.player.y.toFixed(0)}) eye=${s.eye.toFixed(2)}`,
    s.guards.map((g, i) => `g${i}=(${g.x.toFixed(0)},${g.y.toFixed(0)}) ${g.state} susp=${g.suspicion.toFixed(2)} face=${g.facing.toFixed(2)}`).join(' | '),
    s.cameras.map((c) => `cam=${c.suspicion.toFixed(2)}`).join(' '),
  );
  return false;
}

// The candidate script: walk to cover, toss a coin at the guard's lane, crouch and wait.
let caught = false;
caught = caught || run({ x: 0, y: 1, sprint: false, crouch: false, throw: null }, 1.8, 'down');
caught = caught || run({ x: 1, y: 0, sprint: false, crouch: false, throw: null }, 1.5, 'right');
caught = caught || run({ x: 0, y: 0, sprint: false, crouch: true, throw: { x: 260, y: 230 } }, 0.05, 'throw');
for (let i = 0; i < 24 && !caught; i += 1) {
  caught = run({ x: 0, y: 0, sprint: false, crouch: true, throw: null }, 0.25, `wait${i}`);
}
if (caught) console.log('CAUGHT during staging');
