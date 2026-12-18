// Keyboard and mouse, read the way the loop wants it: held keys are polled every
// frame, one-shot actions are taken exactly once. The mouse aims the coin throw.
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_THROW, ACTION_CROUCH, ACTION_MUTE, ACTION_RESTART } from './actions.js';

const HELD = new Set();
const PRESSED = new Set();

export function createInput(canvas) {
  const cursor = { x: 0, y: 0 };
  let throwAim = null; // a queued click's point, in field coordinates

  const keyMap = (code) => {
    switch (code) {
      case 'ArrowUp': case 'KeyW': return 'up';
      case 'ArrowDown': case 'KeyS': return 'down';
      case 'ArrowLeft': case 'KeyA': return 'left';
      case 'ArrowRight': case 'KeyD': return 'right';
      case 'ShiftLeft': case 'ShiftRight': return 'sprint';
      default: return null;
    }
  };

  window.addEventListener('keydown', (e) => {
    const held = keyMap(e.code);
    if (held !== null) {
      HELD.add(held);
      e.preventDefault();
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'Enter': case 'Space': PRESSED.add(ACTION_CONFIRM); break;
      case 'KeyP': case 'Escape': PRESSED.add(ACTION_PAUSE); break;
      case 'KeyC': PRESSED.add(ACTION_CROUCH); break;
      case 'KeyM': PRESSED.add(ACTION_MUTE); break;
      case 'KeyR': PRESSED.add(ACTION_RESTART); break;
      default: return;
    }
    e.preventDefault();
  });

  window.addEventListener('keyup', (e) => {
    const held = keyMap(e.code);
    if (held !== null) HELD.delete(held);
  });

  window.addEventListener('blur', () => HELD.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    cursor.x = e.clientX - rect.left;
    cursor.y = e.clientY - rect.top;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    throwAim = { x: e.clientX - rect.left, y: e.clientY - rect.top };
  });

  /** Held movement as a normalised {x, y} pair (screen space). */
  function direction() {
    let x = (HELD.has('right') ? 1 : 0) - (HELD.has('left') ? 1 : 0);
    let y = (HELD.has('down') ? 1 : 0) - (HELD.has('up') ? 1 : 0);
    if (x !== 0 && y !== 0) {
      const norm = Math.SQRT1_2;
      x *= norm;
      y *= norm;
    }
    return { x, y };
  }

  function sprinting() {
    return HELD.has('sprint');
  }

  /** All one-shot actions since the last call, as bit flags. */
  function takeActions() {
    let actions = 0;
    for (const a of PRESSED) actions |= a;
    PRESSED.clear();
    return actions;
  }

  /** The point a click queued, in canvas pixels, or null; each click reads once. */
  function takeThrow() {
    const aim = throwAim;
    throwAim = null;
    return aim;
  }

  return { direction, sprinting, takeActions, takeThrow, cursor };
}
