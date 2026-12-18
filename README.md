# Night Auditor

[![make.fun · best-stealth-game-20261216-1200](https://make.fun/badge/best-stealth-game-20261216-1200.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![rank](https://make.fun/badge/best-stealth-game-20261216-1200/Waiki96/night-auditor/rank.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)
[![reward](https://make.fun/badge/best-stealth-game-20261216-1200/Waiki96/night-auditor/reward.svg)](https://make.fun/bounty/best-stealth-game-20261216-1200?utm_source=github&utm_medium=readme&utm_campaign=best-stealth-game-20261216-1200)

A top-down stealth game, built as an entry for make.fun's "Make the best stealth
game" bounty. It runs offline in a desktop browser from its own static files —
no network requests, no libraries, no build step.

## The game

You break into a corporate tower at night to shred its ledgers. On every floor:

- **Watchmen patrol with flashlights.** Their vision cones are raycast against
  walls and shelves in real time — the light stops at cover, and so does their
  sight. Get seen and their suspicion fills; fill it and they chase.
- **Cover works both ways.** Duck (C) behind shelves and desks to break line
  of sight. Standing lamps' pools of light make you far easier to spot.
- **Sound travels.** Sprinting (Shift) makes noise guards hear and come to
  investigate — and you can click to toss a coin somewhere else and pull the
  watchman off your trail.
- **Cameras sweep** the corridors. Trip one and every guard turns your way.
- **Grab every ledger on the floor and reach the lift** to move up the tower.
  Five floors: Lobby, Records, Open Office, Executive Floor, The Vault.

Caught, and security walks you out of the floor — retry as often as you like.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | move |
| Shift (hold) | sprint (loud, drains stamina) |
| C | crouch toggle (slow, quiet, much harder to see) |
| Mouse click | toss a coin to the cursor (a loud distraction) |
| P / Esc | pause |
| R | restart the floor |
| M | sound on/off |
| Enter | confirm |

Every sound is synthesised in the browser with WebAudio — nothing is loaded.

## Run it

```bash
node serve.ts        # then open http://localhost:8080
```

or open `game/index.html` from any static file server.

## Project layout

- `game/` — the playable game: `index.html` and its ES modules under `src/`
  (`config`, `levels`, `world` (rules and state, DOM-free), `render`, `input`,
  `audio`, `shots` (the staged screenshot scenes), `main`).
- `screenshots/` — three real renders of the game, taken via the `?shot=` scenes.
- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output`
  and writes the judge's `dossier.json` (see `vendor/makefun-game.ts`).
- `serve.ts` — a tiny static server for local play.
- `tools/` — Node checks: `validate-levels.mjs` (map sanity + reachability),
  `smoke-world.mjs` (a pathfinding player clears every floor headlessly),
  `verify-shots.mjs` (the staged scenes end as designed).

The whole simulation is deterministic — fixed levels, no randomness — so the
staged scenes replay identically every time.

## Screenshot scenes

`game/index.html?shot=start|play|end` stages a fixed scene (title over the
Lobby, a mid-search close call behind a desk, and the caught screen), paints it
twice and sets `window.__shotReady`. The current `screenshots/` were rendered
from exactly those scenes at 1280×720 and saved as JPEG.

## License

MIT — see `LICENSE`.
