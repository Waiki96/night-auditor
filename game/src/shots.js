// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world for a fixed time, the player steered by a
// short scripted route, so the frame is what a short game really looks like and
// the same script always gives the same frame.
//
// The play scene tells the game's story in one frame: the player slips down the
// west wall, crouches behind the desk, tosses a coin toward the guard's lane —
// the guard comes to look, and the screenshot lands mid-search, its orange cone
// sweeping across the desk, the eye over the player a third full.
import { STEP } from './config.js';
import { EVENT_CAUGHT } from './world.js';
import { SCREEN_CAUGHT, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const END_LIMIT_SECONDS = 90;

/** The play scene's script: directions held for `t` seconds, then the coin. */
const PLAY_SCRIPT = [
  { x: 0, y: 1, t: 1.8 },
  { x: 1, y: 0, t: 1.5 },
  { x: 0, y: 0, t: 0.05, crouch: true, throw: { x: 260, y: 230 } },
  { x: 0, y: 0, t: 2.65, crouch: true },
];

function runScript(world, script, limit) {
  let caught = false;
  for (const leg of script) {
    const until = Math.min(world.state.time + leg.t, limit);
    while (world.state.time < until) {
      const events = world.step(STEP, {
        x: leg.x,
        y: leg.y,
        sprint: false,
        crouch: leg.crouch ?? false,
        throw: leg.throw ?? null,
      }, false);
      if (events & EVENT_CAUGHT) {
        caught = true;
        break;
      }
    }
    if (caught) break;
  }
  return caught;
}

export function stageShot(name, world) {
  // The scenes run on the Lobby: it reads clearest as a stealth game.
  world.loadLevel(0);
  if (name !== 'play' && name !== 'end') {
    let elapsed = 0;
    while (elapsed < START_SECONDS) {
      world.step(STEP, { x: 0, y: 0, sprint: false, crouch: false, throw: null }, true);
      elapsed += STEP;
    }
    return { screen: SCREEN_TITLE, best: 0, muted: true, cursor: null };
  }

  runScript(world, PLAY_SCRIPT, 60);

  if (name === 'play') {
    return { screen: SCREEN_PLAY, best: 0, muted: true, cursor: null };
  }

  // The end scene: the search passes, the player stands up in the open —
  // and is walked out. Wait for it, up to a limit.
  let done = false;
  const limit = world.state.time + END_LIMIT_SECONDS;
  while (world.state.time < limit && !done) {
    const events = world.step(STEP, { x: 0, y: 0, sprint: false, crouch: false, throw: null }, false);
    if (events & EVENT_CAUGHT) done = true;
  }
  return { screen: SCREEN_CAUGHT, best: 0, muted: true, cursor: null };
}
