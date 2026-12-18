// Verify the staged scenes in Node exactly as shots.js runs them: the play
// scene's final eye value, and that the end scene reaches EVENT_CAUGHT.
import { createWorld, EVENT_CAUGHT } from '../game/src/world.js';
import { STEP } from '../game/src/config.js';

const PLAY_SCRIPT = [
  { x: 0, y: 1, t: 1.8 },
  { x: 1, y: 0, t: 1.5 },
  { x: 0, y: 0, t: 0.05, crouch: true, throw: { x: 260, y: 230 } },
  { x: 0, y: 0, t: 2.65, crouch: true },
];

const world = createWorld();
world.loadLevel(0);
const s = world.state;

let caught = false;
for (const leg of PLAY_SCRIPT) {
  const until = s.time + leg.t;
  while (s.time < until) {
    const events = world.step(STEP, { x: leg.x, y: leg.y, sprint: false, crouch: leg.crouch ?? false, throw: leg.throw ?? null }, false);
    if (events & EVENT_CAUGHT) { caught = true; break; }
  }
  if (caught) break;
}
console.log(`play scene ends at t=${s.time.toFixed(2)}: eye=${s.eye.toFixed(2)}, guard=${s.guards[0].state} at (${s.guards[0].x.toFixed(0)},${s.guards[0].y.toFixed(0)}), player=(${s.player.x.toFixed(0)},${s.player.y.toFixed(0)}) crouch=${s.player.crouch}`);

// End scene: stand and wait.
let done = caught;
let waited = 0;
while (!done && waited < 90) {
  const events = world.step(STEP, { x: 0, y: 0, sprint: false, crouch: false, throw: null }, false);
  waited = s.time - 6;
  if (events & EVENT_CAUGHT) done = true;
}
console.log(`end scene: caught=${done} after ${waited.toFixed(1)}s standing; guard state=${s.guards[0].state}`);
if (!done) process.exit(1);
console.log('Staged scenes verified.');
