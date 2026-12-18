// Everything drawn, on one canvas: the dark office, the lamps' pools of light,
// the furniture, the guards' flashlight cones (clipped by the real raycasts the
// world module does), the player, the HUD, and the screens over them.
import { CAMERA, COLORS, FIELD, GAME_TITLE, GUARD, TILE } from './config.js';
import { castRay } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_CAUGHT = 3;
export const SCREEN_CLEAR = 4;
export const SCREEN_WIN = 5;

const RAYS = 18;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0 };

  function resize() {
    canvas.width = Math.max(320, window.innerWidth);
    canvas.height = Math.max(240, window.innerHeight);
    const scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view = {
      scale,
      ox: (canvas.width - FIELD.width * scale) / 2,
      oy: (canvas.height - FIELD.height * scale) / 2,
    };
  }
  window.addEventListener('resize', resize);
  resize();

  /** Point in field coordinates from canvas pixels (the mouse cursor). */
  function toField(px, py) {
    return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawFloor(state) {
    for (let r = 0; r < FIELD.height / TILE; r += 1) {
      for (let c = 0; c < FIELD.width / TILE; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? COLORS.floor : COLORS.floorAlt;
        ctx.fillRect(c * TILE, r * TILE, TILE, TILE);
      }
    }
    // A faint grid seam.
    ctx.strokeStyle = 'rgba(255,255,255,0.025)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= FIELD.width / TILE; c += 1) {
      ctx.beginPath();
      ctx.moveTo(c * TILE, 0);
      ctx.lineTo(c * TILE, FIELD.height);
      ctx.stroke();
    }
    for (let r = 0; r <= FIELD.height / TILE; r += 1) {
      ctx.beginPath();
      ctx.moveTo(0, r * TILE);
      ctx.lineTo(FIELD.width, r * TILE);
      ctx.stroke();
    }
  }

  function drawLamps(state) {
    for (const lamp of state.lamps) {
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 4, lamp.x, lamp.y, lamp.r);
      g.addColorStop(0, 'rgba(255,214,140,0.34)');
      g.addColorStop(0.55, 'rgba(255,214,140,0.13)');
      g.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(lamp.x - lamp.r, lamp.y - lamp.r, lamp.r * 2, lamp.r * 2);
      // The lamp post.
      ctx.fillStyle = '#d9c58f';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWalls(state) {
    for (const s of state.solids) {
      if (s.kind === 'wall') {
        ctx.fillStyle = COLORS.wall;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = COLORS.wallTop;
        ctx.fillRect(s.x, s.y, s.w, 3);
      } else if (s.kind === 'shelf') {
        ctx.fillStyle = COLORS.shelf;
        ctx.fillRect(s.x, s.y, s.w, s.h);
        ctx.fillStyle = COLORS.shelfTop;
        ctx.fillRect(s.x, s.y, s.w, 4);
        // Rows of books on the shelf.
        ctx.fillStyle = 'rgba(140,190,160,0.25)';
        for (let i = 0; i < 3; i += 1) {
          ctx.fillRect(s.x + 3, s.y + 8 + i * 11, s.w - 6, 3);
        }
      } else if (s.kind === 'desk') {
        ctx.fillStyle = COLORS.desk;
        roundRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4, 6);
        ctx.fill();
        ctx.fillStyle = COLORS.deskTop;
        ctx.fillRect(s.x + 4, s.y + 4, s.w - 8, 3);
      }
    }
  }

  function drawDocs(state) {
    const t = state.time;
    for (const d of state.docs) {
      if (d.taken) continue;
      const bob = Math.sin((t + d.bob) * 2.4) * 3;
      const g = ctx.createRadialGradient(d.x, d.y + bob, 2, d.x, d.y + bob, 26);
      g.addColorStop(0, 'rgba(245,233,176,0.35)');
      g.addColorStop(1, 'rgba(245,233,176,0)');
      ctx.fillStyle = g;
      ctx.fillRect(d.x - 26, d.y + bob - 26, 52, 52);
      ctx.fillStyle = COLORS.doc;
      ctx.save();
      ctx.translate(d.x, d.y + bob);
      ctx.rotate(0.22 + Math.sin(t + d.bob) * 0.06);
      ctx.fillRect(-8, -10, 16, 20);
      ctx.fillStyle = '#8a7f4e';
      ctx.fillRect(-5, -6, 10, 1.6);
      ctx.fillRect(-5, -2, 10, 1.6);
      ctx.fillRect(-5, 2, 7, 1.6);
      ctx.restore();
    }
  }

  function drawExit(state) {
    const e = state.exit;
    const open = e.open;
    const glow = open ? COLORS.exitOpen : COLORS.exitShut;
    const g = ctx.createRadialGradient(e.x + e.w / 2, e.y + e.h / 2, 4, e.x + e.w / 2, e.y + e.h / 2, 60);
    g.addColorStop(0, open ? 'rgba(105,217,138,0.4)' : 'rgba(201,86,86,0.16)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(e.x - 60, e.y - 60, e.w + 120, e.h + 120);
    ctx.fillStyle = '#1c2333';
    ctx.fillRect(e.x, e.y, e.w, e.h);
    ctx.strokeStyle = glow;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(e.x + 1.5, e.y + 1.5, e.w - 3, e.h - 3);
    // Elevator doors, sliding apart as it opens.
    const slide = open ? e.w * 0.42 : 0;
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(e.x + 3, e.y + 3, e.w / 2 - 3 - slide, e.h - 6);
    ctx.fillRect(e.x + e.w / 2 + slide, e.y + 3, e.w / 2 - 3 - slide, e.h - 6);
    ctx.globalAlpha = 1;
    if (open) {
      ctx.fillStyle = 'rgba(105,217,138,0.25)';
      ctx.fillRect(e.x + e.w / 2 - slide, e.y + 3, slide * 2, e.h - 6);
    }
  }

  function conePolygon(x, y, facing, fov, range, blockers) {
    const pts = [{ x, y }];
    for (let i = 0; i <= RAYS; i += 1) {
      const a = facing - fov / 2 + (fov * i) / RAYS;
      pts.push(castRay(x, y, a, blockers, range));
    }
    return pts;
  }

  function fillCone(pts, rgb, alpha) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(${rgb},${alpha})`;
    ctx.fill();
  }

  function drawGuards(state) {
    for (const g of state.guards) {
      let rgb = COLORS.cone;
      if (g.state === 'chase') rgb = COLORS.coneAlert;
      else if (g.state === 'investigate' || g.state === 'search') rgb = COLORS.coneSearch;
      const pts = conePolygon(g.x, g.y, g.facing, GUARD.fov, GUARD.range, state.blockers);
      fillCone(pts, rgb, 0.16);
      const inner = conePolygon(g.x, g.y, g.facing, GUARD.fov * 0.55, GUARD.range * 0.62, state.blockers);
      fillCone(inner, rgb, 0.13);
      // Torch body.
      ctx.fillStyle = COLORS.guard;
      ctx.beginPath();
      ctx.arc(g.x, g.y, GUARD.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = COLORS.guardCap;
      ctx.beginPath();
      ctx.arc(g.x, g.y, GUARD.radius, g.facing - 0.9, g.facing + 0.9);
      ctx.lineTo(g.x, g.y);
      ctx.fill();
      // Status mark: ? when wary, ! when it has seen you.
      if (g.state === 'chase' || g.suspicion >= DETECT_MARK) {
        ctx.fillStyle = '#ff5d47';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(g.state === 'chase' ? '!' : '?', g.x, g.y - 17);
      } else if (g.state === 'investigate' || g.state === 'search') {
        ctx.fillStyle = '#ffb14e';
        ctx.font = 'bold 15px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('?', g.x, g.y - 17);
      }
    }
  }

  function drawCameras(state) {
    for (const cam of state.cameras) {
      const pts = conePolygon(cam.x, cam.y, cam.angle, CAMERA.fov, CAMERA.range, state.blockers);
      fillCone(pts, COLORS.coneCamera, 0.1);
      const tripped = cam.suspicion >= 0.99 || cam.cool > 0;
      ctx.fillStyle = tripped ? '#ff5d47' : '#9db8e8';
      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.rotate(cam.angle);
      ctx.fillRect(-7, -4, 12, 8);
      ctx.fillRect(5, -2, 5, 4);
      ctx.restore();
      if (cam.suspicion > 0.05 && !tripped) {
        ctx.strokeStyle = 'rgba(157,184,232,0.9)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(cam.x, cam.y, 11, -Math.PI / 2, -Math.PI / 2 + cam.suspicion * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawNoise(state) {
    for (const n of state.noise) {
      const k = n.t / 0.85;
      ctx.strokeStyle = `rgba(245,233,176,${0.5 * (1 - k)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(n.x, n.y, 6 + n.max * k, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawCoins(state) {
    ctx.fillStyle = '#f2c94c';
    for (const c of state.coins) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(state, cursor) {
    const p = state.player;
    const r = p.crouch ? PLAYER_R * 0.82 : PLAYER_R;
    // Aim line and reticle for the coin throw.
    if (cursor) {
      const dx = cursor.x - p.x;
      const dy = cursor.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      const far = Math.min(dist, 230);
      const tx = p.x + (dx / dist) * far;
      const ty = p.y + (dy / dist) * far;
      ctx.strokeStyle = 'rgba(143,211,232,0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(143,211,232,0.55)';
      ctx.beginPath();
      ctx.arc(tx, ty, 5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.8, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a dark hood with a pale face.
    ctx.fillStyle = COLORS.playerHood;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.player;
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * r * 0.35, p.y + Math.sin(p.facing) * r * 0.35, r * 0.5, 0, Math.PI * 2);
    ctx.fill();
    if (p.crouch) {
      ctx.strokeStyle = 'rgba(143,211,232,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 3.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    // The eye above the player: how close the watchers are.
    if (state.eye > 0.03) {
      const alarmed = state.eye >= 0.999;
      ctx.strokeStyle = alarmed ? '#ff5d47' : '#f2c94c';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(p.x, p.y - r - 12, 8, -Math.PI / 2, -Math.PI / 2 + state.eye * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = alarmed ? '#ff5d47' : '#f2c94c';
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(alarmed ? '!' : '?', p.x, p.y - r - 25);
    }
  }

  function drawHud(state, muted) {
    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    // Floor name and documents.
    ctx.fillStyle = 'rgba(11,14,22,0.72)';
    roundRect(12, 12, 240, 46, 8);
    ctx.fill();
    ctx.fillStyle = '#e8edf6';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`${state.levelName}`, 24, 33);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = COLORS.doc;
    ctx.fillText(`Ledgers  ${state.docsTaken}/${state.docsTotal}${state.exit.open ? '  —  lift open' : ''}`, 24, 50);
    // Stamina.
    ctx.fillStyle = 'rgba(11,14,22,0.72)';
    roundRect(12, FIELD.height - 40, 150, 28, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(232,237,246,0.55)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('sprint', 24, FIELD.height - 21);
    ctx.fillStyle = 'rgba(143,211,232,0.25)';
    ctx.fillRect(66, FIELD.height - 32, 84, 10);
    ctx.fillStyle = COLORS.player;
    ctx.fillRect(66, FIELD.height - 32, 84 * state.player.stamina, 10);
    // Mute.
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(232,237,246,0.4)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(muted ? 'M — sound off' : 'M — sound on', FIELD.width - 16, FIELD.height - 20);
    ctx.restore();
  }

  function panel(w, h) {
    ctx.fillStyle = 'rgba(8,10,18,0.82)';
    roundRect(FIELD.width / 2 - w / 2, FIELD.height / 2 - h / 2, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(143,211,232,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function centerText(text, y, font, color) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, FIELD.width / 2, y);
  }

  function drawScreens(state, screen, best, muted) {
    const t = state.time;
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(6,8,14,0.62)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      centerText(GAME_TITLE.toUpperCase(), 232, 'bold 52px system-ui, sans-serif', '#e8edf6');
      ctx.fillStyle = 'rgba(143,211,232,0.9)';
      ctx.fillRect(FIELD.width / 2 - 150, 252, 300, 2);
      centerText('Sneak in. Shred the ledgers. Take the lift.', 282, '15px system-ui, sans-serif', '#9db0c6');
      centerText('Move — WASD or arrows · hold Shift to sprint · C to crouch', 352, '13px system-ui, sans-serif', '#7d8ba0');
      centerText('Click — toss a coin to pull guards away · R restart · M sound', 372, '13px system-ui, sans-serif', '#7d8ba0');
      if (best > 0) centerText(`Floors cleared on your best run: ${best}`, 402, '13px system-ui, sans-serif', '#8a7f4e');
      if (Math.floor(t * 1.4) % 2 === 0) centerText('Press Enter to clock in', 452, 'bold 16px system-ui, sans-serif', COLORS.doc);
    } else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(6,8,14,0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      centerText('Paused', FIELD.height / 2 - 12, 'bold 34px system-ui, sans-serif', '#e8edf6');
      centerText('P to resume · R restarts the floor', FIELD.height / 2 + 24, '14px system-ui, sans-serif', '#9db0c6');
    } else if (screen === SCREEN_CAUGHT) {
      const vignette = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 120, FIELD.width / 2, FIELD.height / 2, 620);
      vignette.addColorStop(0, 'rgba(120,10,10,0.25)');
      vignette.addColorStop(1, 'rgba(120,10,10,0.75)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel(420, 150);
      centerText('SPOTTED', FIELD.height / 2 - 24, 'bold 42px system-ui, sans-serif', '#ff5d47');
      centerText(`Security walked you out of ${state.levelName}.`, FIELD.height / 2 + 18, '14px system-ui, sans-serif', '#e8edf6');
      centerText('Enter to try the floor again', FIELD.height / 2 + 46, '13px system-ui, sans-serif', '#9db0c6');
    } else if (screen === SCREEN_CLEAR) {
      ctx.fillStyle = 'rgba(6,8,14,0.55)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel(430, 150);
      centerText('FLOOR CLEARED', FIELD.height / 2 - 24, 'bold 36px system-ui, sans-serif', COLORS.exitOpen);
      centerText(`Every ledger on ${state.levelName} is shredded.`, FIELD.height / 2 + 16, '14px system-ui, sans-serif', '#e8edf6');
      centerText('Enter to take the lift up', FIELD.height / 2 + 44, '13px system-ui, sans-serif', '#9db0c6');
    } else if (screen === SCREEN_WIN) {
      ctx.fillStyle = 'rgba(6,8,14,0.68)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      panel(460, 170);
      centerText('THE TOWER IS QUIET', FIELD.height / 2 - 34, 'bold 34px system-ui, sans-serif', COLORS.exitOpen);
      centerText('Five floors of ledgers shredded, and nobody ever', FIELD.height / 2 + 6, '14px system-ui, sans-serif', '#e8edf6');
      centerText('saw your face. The night shift will never know.', FIELD.height / 2 + 26, '14px system-ui, sans-serif', '#e8edf6');
      centerText('Enter to play again from the lobby', FIELD.height / 2 + 58, '13px system-ui, sans-serif', '#9db0c6');
    }
  }

  /** One full frame. `cursor` is the mouse in field coordinates, for the aim line. */
  function draw(state, screen, best, muted, cursor) {
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);
    drawFloor(state);
    drawLamps(state);
    drawExit(state);
    drawNoise(state);
    drawWalls(state);
    drawDocs(state);
    drawCameras(state);
    drawGuards(state);
    drawCoins(state);
    drawPlayer(state, screen === SCREEN_PLAY ? cursor : null);
    if (screen !== SCREEN_TITLE) drawHud(state, muted);
    drawScreens(state, screen, best, muted);
    ctx.restore();
  }

  return { draw, toField };
}

const PLAYER_R = 9;
const DETECT_MARK = 0.55;
