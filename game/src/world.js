// The whole game's rules and state, with no drawing and no browser in it: the
// player, the guards with their flashlights and suspicion, the cameras, the
// coin throws and the noise they make, the documents and the exit. step()
// advances one fixed step and returns what happened as bit flags. Nothing here
// allocates after createWorld returns, and nothing random happens at all: a
// floor plays out the same every time, and the ?shot= scenes with it.
import { CAMERA, COIN, DETECT, FIELD, GUARD, LAMP, PLAYER, TILE } from './config.js';
import { LEVELS } from './levels.js';

export const EVENT_NONE = 0;
export const EVENT_DOC = 1;
export const EVENT_OPEN = 2;
export const EVENT_CLEAR = 4;
export const EVENT_CAUGHT = 8;
export const EVENT_ALERT = 16;
export const EVENT_SPOT = 32;
export const EVENT_THROW = 64;
export const EVENT_STEP = 128;
export const EVENT_WIN = 256;

const SOLIDS = 'wall shelf desk'.split(' ');
const VISION = 'wall shelf'.split(' ');

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Does the circle (x, y, r) overlap the rect s? */
function circleHitsRect(x, y, r, s) {
  const cx = clamp(x, s.x, s.x + s.w);
  const cy = clamp(y, s.y, s.y + s.h);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy < r * r;
}

/** Where the segments (a→b) and (c→d) cross, as the distance along a→b, or null. */
function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay;
  const sx = dx - cx, sy = dy - cy;
  const denom = rx * sy - ry * sx;
  if (denom === 0) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / denom;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return t;
}

/** Is the straight line from (x1,y1) to (x2,y2) clear of every vision-blocking rect? */
export function losClear(x1, y1, x2, y2, blockers) {
  for (let i = 0; i < blockers.length; i += 1) {
    const s = blockers[i];
    if (Math.max(x1, x2) < s.x || Math.min(x1, x2) > s.x + s.w) continue;
    if (Math.max(y1, y2) < s.y || Math.min(y1, y2) > s.y + s.h) continue;
    if (
      segCross(x1, y1, x2, y2, s.x, s.y, s.x + s.w, s.y) !== null ||
      segCross(x1, y1, x2, y2, s.x + s.w, s.y, s.x + s.w, s.y + s.h) !== null ||
      segCross(x1, y1, x2, y2, s.x + s.w, s.y + s.h, s.x, s.y + s.h) !== null ||
      segCross(x1, y1, x2, y2, s.x, s.y + s.h, s.x, s.y) !== null
    ) return false;
  }
  return true;
}

/** The point `range` pixels along `angle` from (x, y), stopped by the first blocker. */
export function castRay(x, y, angle, blockers, range) {
  const tx = x + Math.cos(angle) * range;
  const ty = y + Math.sin(angle) * range;
  let best = range;
  for (let i = 0; i < blockers.length; i += 1) {
    const s = blockers[i];
    if (
      Math.max(x, tx) < s.x || Math.min(x, tx) > s.x + s.w ||
      Math.max(y, ty) < s.y || Math.min(y, ty) > s.y + s.h
    ) continue;
    const t1 = segCross(x, y, tx, ty, s.x, s.y, s.x + s.w, s.y);
    const t2 = segCross(x, y, tx, ty, s.x + s.w, s.y, s.x + s.w, s.y + s.h);
    const t3 = segCross(x, y, tx, ty, s.x + s.w, s.y + s.h, s.x, s.y + s.h);
    const t4 = segCross(x, y, tx, ty, s.x, s.y + s.h, s.x, s.y);
    for (const t of [t1, t2, t3, t4]) if (t !== null && t * range < best) best = t * range;
  }
  return { x: x + Math.cos(angle) * best, y: y + Math.sin(angle) * best, dist: best };
}

/** Move the circle (x, y, r) by (dx, dy), sliding along the solid rects. */
function slideMove(obj, dx, dy, r, solids) {
  obj.x += dx;
  for (let i = 0; i < solids.length; i += 1) {
    if (circleHitsRect(obj.x, obj.y, r, solids[i])) {
      obj.x = dx > 0 ? solids[i].x - r : solids[i].x + solids[i].w + r;
    }
  }
  obj.y += dy;
  for (let i = 0; i < solids.length; i += 1) {
    if (circleHitsRect(obj.x, obj.y, r, solids[i])) {
      obj.y = dy > 0 ? solids[i].y - r : solids[i].y + solids[i].h + r;
    }
  }
  obj.x = clamp(obj.x, r, FIELD.width - r);
  obj.y = clamp(obj.y, r, FIELD.height - r);
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function tileCenter(c, r) {
  return { x: (c + 0.5) * TILE, y: (r + 0.5) * TILE };
}

/** Parse one level into walls, lamps, docs, start and exit. */
function parseLevel(level) {
  const solids = [];
  const blockers = [];
  const lamps = [];
  const docs = [];
  let start = { x: TILE, y: TILE };
  let exit = { x: 0, y: 0, w: TILE, h: TILE };
  const kinds = { '#': 'wall', b: 'shelf', t: 'desk' };
  for (let r = 0; r < level.map.length; r += 1) {
    for (let c = 0; c < level.map[r].length; c += 1) {
      const ch = level.map[r][c];
      const rect = { x: c * TILE, y: r * TILE, w: TILE, h: TILE, kind: 'floor' };
      if (kinds[ch] !== undefined) {
        rect.kind = kinds[ch];
        solids.push(rect);
        if (ch !== 't') blockers.push(rect);
      } else if (ch === 'l') {
        lamps.push({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE, r: LAMP.radius });
      } else if (ch === 'd') {
        docs.push({ x: (c + 0.5) * TILE, y: (r + 0.5) * TILE, taken: false, bob: r * 0.7 + c });
      } else if (ch === 's') {
        start = tileCenter(c, r);
      } else if (ch === 'e') {
        exit = { x: c * TILE + 4, y: r * TILE + 4, w: TILE - 8, h: TILE - 8 };
      }
    }
  }
  return { solids, blockers, lamps, docs, start, exit };
}

export function createWorld() {
  const player = {
    x: 0, y: 0, facing: 0, crouch: false, sprinting: false, stamina: 1,
    footTimer: 0, coinCd: 0, inLamp: false, moving: false,
  };
  const state = {
    levelIndex: 0,
    levelName: '',
    player,
    guards: [],
    cameras: [],
    solids: [],
    blockers: [],
    lamps: [],
    docs: [],
    exit: { x: 0, y: 0, w: 0, h: 0, open: false },
    noise: [],
    coins: [],
    docsTaken: 0,
    docsTotal: 0,
    eye: 0,
    alarm: 0,
    caught: false,
    cleared: false,
    won: false,
    time: 0,
    floorsCleared: 0,
  };

  function loadLevel(index) {
    const level = LEVELS[index];
    const parsed = parseLevel(level);
    state.levelIndex = index;
    state.levelName = level.name;
    state.solids = parsed.solids;
    state.blockers = parsed.blockers;
    state.lamps = parsed.lamps;
    state.docs = parsed.docs;
    state.exit = { ...parsed.exit, open: false };
    state.docsTaken = 0;
    state.docsTotal = parsed.docs.length;
    player.x = parsed.start.x;
    player.y = parsed.start.y;
    player.facing = 0;
    player.crouch = false;
    player.sprinting = false;
    player.stamina = 1;
    player.footTimer = 0;
    player.coinCd = 0;
    state.noise.length = 0;
    state.coins.length = 0;
    state.eye = 0;
    state.caught = false;
    state.cleared = false;
    state.time = 0;

    state.guards = level.guards.map((g) => {
      const first = tileCenter(g.path[0][0], g.path[0][1]);
      const second = tileCenter(g.path[1][0], g.path[1][1]);
      return {
        x: first.x, y: first.y,
        facing: Math.atan2(second.y - first.y, second.x - first.x),
        path: g.path.map(([c, r]) => tileCenter(c, r)),
        wpi: 1,
        state: 'patrol',
        suspicion: 0,
        unseen: 0,
        target: null,
        searchTimer: 0,
        seed: 0,
      };
    });
    // A deterministic per-guard seed, so nothing in the sim is random.
    state.guards.forEach((g, i) => { g.seed = (index + 1) * 7 + i * 13; });

    state.cameras = level.cameras.map((c) => {
      const p = tileCenter(c.at[0], c.at[1]);
      return { x: p.x, y: p.y, base: c.angle, angle: c.angle, suspicion: 0, cool: 0, seed: 0 };
    });
  }

  function seesPlayer(g) {
    const dx = player.x - g.x;
    const dy = player.y - g.y;
    const dist = Math.hypot(dx, dy);
    if (dist > GUARD.range) return 0;
    const spread = Math.abs(angleDiff(g.facing, Math.atan2(dy, dx)));
    if (spread > GUARD.fov / 2) return 0;
    if (!losClear(g.x, g.y, player.x, player.y, state.blockers)) return 0;
    return clamp(1 - dist / GUARD.range, 0.02, 1); // 0 far, 1 near
  }

  function exposure() {
    let mul = player.crouch ? DETECT.crouchMul : 1;
    if (player.inLamp) mul *= DETECT.lampMul;
    if (player.sprinting) mul *= DETECT.sprintMul;
    return mul;
  }

  function hearNoise(g, x, y, radius) {
    if (g.state === 'chase') return;
    const d = Math.hypot(g.x - x, g.y - y);
    if (d <= radius) {
      g.state = 'investigate';
      g.target = { x, y };
      g.searchTimer = 0;
      g.suspicion = Math.max(g.suspicion, 0.3);
    }
  }

  function updateGuard(g, dt, harmless) {
    // Face and move according to state.
    if (g.state === 'patrol') {
      const wp = g.path[g.wpi];
      const dx = wp.x - g.x;
      const dy = wp.y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 6) {
        g.wpi = (g.wpi + 1) % g.path.length;
      } else {
        const vx = (dx / dist) * GUARD.patrolSpeed * dt;
        const vy = (dy / dist) * GUARD.patrolSpeed * dt;
        slideMove(g, vx, vy, GUARD.radius, state.solids);
        g.facing += clamp(angleDiff(g.facing, Math.atan2(dy, dx)), -GUARD.turn * dt, GUARD.turn * dt);
      }
    } else if (g.state === 'investigate') {
      const t = g.target;
      const dx = t.x - g.x;
      const dy = t.y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        g.state = 'search';
        g.searchTimer = DETECT.searchTime;
      } else {
        const vx = (dx / dist) * GUARD.investigateSpeed * dt;
        const vy = (dy / dist) * GUARD.investigateSpeed * dt;
        slideMove(g, vx, vy, GUARD.radius, state.solids);
        g.facing += clamp(angleDiff(g.facing, Math.atan2(dy, dx)), -GUARD.turn * dt, GUARD.turn * dt);
      }
    } else if (g.state === 'search') {
      g.searchTimer -= dt;
      // Sweep the flashlight back and forth over the spot.
      const t = DETECT.searchTime - g.searchTimer;
      g.facing += Math.sin(t * 3.1) * 2.4 * dt;
      if (g.searchTimer <= 0) {
        g.state = 'patrol';
        g.suspicion = Math.min(g.suspicion, 0.25);
      }
    } else if (g.state === 'chase') {
      const dx = player.x - g.x;
      const dy = player.y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.5) {
        const vx = (dx / dist) * GUARD.chaseSpeed * dt;
        const vy = (dy / dist) * GUARD.chaseSpeed * dt;
        slideMove(g, vx, vy, GUARD.radius, state.solids);
        g.facing += clamp(angleDiff(g.facing, Math.atan2(dy, dx)), -GUARD.turn * dt, GUARD.turn * dt);
      }
      if (!harmless && dist < DETECT.catchRadius + PLAYER.radius) {
        state.caught = true;
      }
    }

    if (harmless) {
      g.suspicion = 0;
      return;
    }

    // Detection.
    const near = seesPlayer(g);
    if (near > 0) {
      const rate = DETECT.rateEdge + (DETECT.rateNear - DETECT.rateEdge) * near;
      const before = g.suspicion;
      g.suspicion = Math.min(1.2, g.suspicion + rate * exposure() * dt);
      g.unseen = 0;
      if (g.state === 'chase') {
        g.target = { x: player.x, y: player.y };
      }
      if (before < DETECT.alertAt && g.suspicion >= DETECT.alertAt && g.state !== 'chase') {
        g.state = 'chase';
        g.target = { x: player.x, y: player.y };
        state.alarm = Math.min(1, state.alarm + 0.5);
        return 'alert';
      }
    } else {
      g.suspicion = Math.max(0, g.suspicion - DETECT.decay * dt);
      if (g.state === 'chase') {
        g.unseen += dt;
        if (g.unseen > DETECT.chaseForget) {
          g.state = 'investigate';
          g.target = g.target ?? { x: player.x, y: player.y };
          g.unseen = 0;
        }
      }
    }
    return null;
  }

  function updateCamera(cam, dt, harmless) {
    cam.angle = cam.base + CAMERA.sweep * Math.sin((state.time * Math.PI * 2) / CAMERA.period + cam.x * 0.01);
    if (harmless) return null;
    if (cam.cool > 0) {
      cam.cool -= dt;
      cam.suspicion = Math.max(DETECT.cameraAlertFloor, cam.suspicion - DETECT.decay * dt);
      return null;
    }
    const dx = player.x - cam.x;
    const dy = player.y - cam.y;
    const dist = Math.hypot(dx, dy);
    let tripped = false;
    if (dist <= CAMERA.range) {
      const spread = Math.abs(angleDiff(cam.angle, Math.atan2(dy, dx)));
      if (spread <= CAMERA.fov / 2 && losClear(cam.x, cam.y, player.x, player.y, state.blockers)) {
        const near = clamp(1 - dist / CAMERA.range, 0.02, 1);
        cam.suspicion += (CAMERA.rateEdge + (CAMERA.rateNear - CAMERA.rateEdge) * near) * exposure() * dt;
        if (cam.suspicion >= 1) {
          tripped = true;
          cam.suspicion = DETECT.cameraAlertFloor;
          cam.cool = DETECT.cameraAlertCool;
          // The alarm reaches every guard.
          for (const g of state.guards) {
            if (g.state !== 'chase') {
              g.state = 'investigate';
              g.target = { x: player.x, y: player.y };
              g.suspicion = Math.max(g.suspicion, 0.5);
            }
          }
          state.alarm = 1;
        }
      } else {
        cam.suspicion = Math.max(0, cam.suspicion - DETECT.decay * dt);
      }
    } else {
      cam.suspicion = Math.max(0, cam.suspicion - DETECT.decay * dt);
    }
    return tripped ? 'spot' : null;
  }

  /**
   * One fixed step. `input` is { x, y, sprint, throw: {x, y} | null } in field
   * coordinates; with `harmless` set (the title backdrop) nobody is detected.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.time += dt;
    const p = state.player;

    // Player movement.
    p.crouch = input.crouch ?? p.crouch;
    p.sprinting = input.sprint && !p.crouch && p.stamina > 0 && (input.x !== 0 || input.y !== 0);
    const speed = p.crouch ? PLAYER.crouch : p.sprinting ? PLAYER.sprint : PLAYER.walk;
    if (input.x !== 0 || input.y !== 0) {
      slideMove(p, input.x * speed * dt, input.y * speed * dt, PLAYER.radius, state.solids);
      p.facing = Math.atan2(input.y, input.x);
      p.moving = true;
    } else {
      p.moving = false;
    }
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - dt / PLAYER.staminaMax);
    else p.stamina = Math.min(1, p.stamina + dt * PLAYER.staminaRegen / PLAYER.staminaMax);

    // Footsteps and the noise they make.
    p.footTimer -= dt;
    if (p.moving && p.footTimer <= 0) {
      p.footTimer = p.crouch ? PLAYER.footIntervalCrouch : p.sprinting ? PLAYER.footIntervalSprint : PLAYER.footIntervalWalk;
      events |= EVENT_STEP;
      if (p.sprinting) {
        state.noise.push({ x: p.x, y: p.y, t: 0, max: PLAYER.noiseSprint });
      } else if (!p.crouch) {
        state.noise.push({ x: p.x, y: p.y, t: 0, max: PLAYER.noiseWalk });
      }
    }
    p.coinCd = Math.max(0, p.coinCd - dt);

    // A thrown coin: it flies, then rings out where it lands.
    if (input.throw && !harmless && p.coinCd === 0) {
      const aim = input.throw;
      const dx = aim.x - p.x;
      const dy = aim.y - p.y;
      const dist = Math.hypot(dx, dy);
      const far = Math.min(dist, PLAYER.coinRange);
      const tx = p.x + (dx / (dist || 1)) * far;
      const ty = p.y + (dy / (dist || 1)) * far;
      state.coins.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, tx, ty, t: 0 });
      p.coinCd = PLAYER.coinCooldown;
      events |= EVENT_THROW;
    }
    for (let i = state.coins.length - 1; i >= 0; i -= 1) {
      const coin = state.coins[i];
      coin.t += dt;
      const k = Math.min(1, coin.t / COIN.lifetime);
      coin.x = coin.sx + (coin.tx - coin.sx) * k;
      coin.y = coin.sy + (coin.ty - coin.sy) * k - Math.sin(k * Math.PI) * 14;
      if (coin.t >= COIN.lifetime) {
        state.noise.push({ x: coin.tx, y: coin.ty, t: 0, max: COIN.radius });
        state.coins.splice(i, 1);
      }
    }

    // Noise pings spread, guards hear them, then they fade.
    for (let i = state.noise.length - 1; i >= 0; i -= 1) {
      const n = state.noise[i];
      n.t += dt;
      if (n.t >= 0.85) state.noise.splice(i, 1);
    }
    if (!harmless) {
      for (const n of state.noise) {
        if (n.t > 0.12) continue;
        for (const g of state.guards) hearNoise(g, n.x, n.y, n.max);
      }
    }

    // Light exposure.
    p.inLamp = false;
    for (const l of state.lamps) {
      if (Math.hypot(p.x - l.x, p.y - l.y) < LAMP.detectRadius) {
        p.inLamp = true;
        break;
      }
    }

    // Guards and cameras.
    state.alarm = Math.max(0, state.alarm - 0.15 * dt);
    for (const g of state.guards) {
      const outcome = updateGuard(g, dt, harmless);
      if (outcome === 'alert') events |= EVENT_ALERT;
      if (state.caught) events |= EVENT_CAUGHT;
    }
    for (const cam of state.cameras) {
      if (updateCamera(cam, dt, harmless) === 'spot') events |= EVENT_SPOT;
    }

    // The eye over the player: how close the closest watcher is to spotting you.
    state.eye = 0;
    for (const g of state.guards) state.eye = Math.max(state.eye, g.suspicion);
    for (const c of state.cameras) state.eye = Math.max(state.eye, c.suspicion * 0.85);

    // Documents.
    for (const d of state.docs) {
      if (d.taken) continue;
      if (Math.hypot(p.x - d.x, p.y - d.y) < 22) {
        d.taken = true;
        state.docsTaken += 1;
        events |= EVENT_DOC;
        if (state.docsTaken === state.docsTotal) {
          state.exit.open = true;
          events |= EVENT_OPEN;
        }
      }
    }

    // The exit.
    if (state.exit.open &&
        p.x > state.exit.x && p.x < state.exit.x + state.exit.w &&
        p.y > state.exit.y && p.y < state.exit.y + state.exit.h) {
      state.cleared = true;
      state.floorsCleared += 1;
      events |= EVENT_CLEAR;
      if (state.levelIndex === LEVELS.length - 1) {
        state.won = true;
        events |= EVENT_WIN;
      }
    }

    return events;
  }

  loadLevel(0);
  return { state, loadLevel, step, losClear, castRay };
}
