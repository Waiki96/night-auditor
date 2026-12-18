// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between screens: title, play, paused,
// caught, floor cleared and won.
//
// ?seed=N is accepted for symmetry with the starter, though nothing in the game
// is random. ?shot=start|play|end (staged by shots.js) paints a fixed scene
// instead of running the loop, twice, and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, GAME_TITLE, STEP } from './config.js';
import { createWorld, EVENT_ALERT, EVENT_CAUGHT, EVENT_CLEAR, EVENT_DOC, EVENT_OPEN, EVENT_SPOT, EVENT_STEP, EVENT_THROW, EVENT_WIN } from './world.js';
import { ACTION_CROUCH, ACTION_MUTE, ACTION_PAUSE, ACTION_CONFIRM, ACTION_RESTART } from './actions.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_CAUGHT, SCREEN_CLEAR, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { isMuted, setMuted, sfx, unlock } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.muted, scene.cursor);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let muted = isMuted();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.loadLevel(0);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Working the ${world.state.levelName}. Collect every ledger and reach the lift.`);
  }

  function restartFloor() {
    world.loadLevel(world.state.levelIndex);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Floor restarted. ${world.state.levelName}.`);
  }

  function handleEvents(events) {
    if (events & EVENT_STEP) sfx.step(world.state.player.crouch);
    if (events & EVENT_THROW) sfx.coin();
    if (events & EVENT_DOC) sfx.paper();
    if (events & EVENT_OPEN) sfx.open();
    if (events & EVENT_ALERT) sfx.alert();
    if (events & EVENT_SPOT) sfx.camera();
    if (events & EVENT_CAUGHT) {
      sfx.caught();
      screen = SCREEN_CAUGHT;
      announce(`Caught on ${world.state.levelName}. Press Enter to retry.`);
    } else if (events & EVENT_WIN) {
      sfx.win();
      screen = SCREEN_WIN;
      const cleared = world.state.floorsCleared;
      if (cleared > best) {
        best = cleared;
        saveBest(best);
      }
      announce('Every floor cleared. You win.');
    } else if (events & EVENT_CLEAR) {
      sfx.clear();
      screen = SCREEN_CLEAR;
      const cleared = world.state.floorsCleared;
      if (cleared > best) {
        best = cleared;
        saveBest(best);
      }
      announce(`Floor cleared: ${world.state.levelName}. Press Enter for the next.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = !muted;
      setMuted(muted);
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    unlock();
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_CAUGHT) restartFloor();
      else if (screen === SCREEN_CLEAR) {
        world.loadLevel(world.state.levelIndex + 1);
        accumulator = 0;
        screen = SCREEN_PLAY;
        announce(`Working the ${world.state.levelName}.`);
      } else if (screen === SCREEN_WIN) {
        startGame();
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_CAUGHT)) {
      restartFloor();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0, sprint: false, crouch: false, throw: null }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const dir = input.direction();
    const throwAim = input.takeThrow();
    const aim = throwAim === null ? null : renderer.toField(throwAim.x, throwAim.y);
    const actions = input.takeActions();
    const events = world.step(STEP, {
      x: dir.x,
      y: dir.y,
      sprint: input.sprinting(),
      crouch: world.state.player.crouch,
      throw: aim,
    });
    if (actions & ACTION_CROUCH) {
      world.state.player.crouch = !world.state.player.crouch;
      announce(world.state.player.crouch ? 'Crouching.' : 'Standing.');
    }
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, muted, renderer.toField(input.cursor.x, input.cursor.y));
  }

  // Leaving the tab pauses a running heist rather than letting guards move unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  document.title = GAME_TITLE;
  announce(`${GAME_TITLE}. Press Enter to clock in.`);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
