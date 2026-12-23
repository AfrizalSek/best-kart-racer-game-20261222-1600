# DRIFTBANK GP — drift before the board, bank the boost: every metre of drift pays +0,04s, hold past the board and you spin · 24 circuits × 2 ways = 48 layouts · 12 karts · 8 drivers · 6 weathers · 3 surfaces · 4 cups · 60 medals

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/AfrizalSek/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/AfrizalSek/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Built for the make.fun bounty: [Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

## The one decision

Every corner exit has a glowing **BANK board**. Hold drift through the corner and the
**BOOST BANK** meter fills at **+0,04 seconds of boost per metre drifted** — the banner
counts down the seconds until the board. **Release before the board** and the bank cashes
in as boost. **Hold the drift past the board** and you spin out exactly once and the bank
is lost. Greed versus timing, quantified on screen, every single corner.

## How to play

Open `game/index.html` in a desktop browser (fully offline, no network, no build step).

- **Steer** ← → or A/D · **Gas** ↑/W · **Brake** ↓/S
- **Drift** Shift or Space (hold while steering) · **Item** E or Enter
- Menu: ←/→ circuit, ↑/↓ cup, **R** reverse layout, **Enter** race, **M** mute
- Touch: on-screen ◀ ▶ / DRIFT / ITEM / BRAKE buttons, auto-gas; portrait playable

Race 3 laps against 11 rivals from a 12-kart grid. Item boxes give position-based
roulette: leaders pull bananas and shields, the back of the field pulls homing rockets,
triple turbo and stars. Rockets and bananas spin a kart exactly once; shields block one
hit; stars make you fast and untouchable. Every circuit hides a narrow chevron-marked
shortcut ramp on the outside of its sharpest corner — faster, if you dare. Finish for a
podium, an S–D grade, and cup points across 5-race cups.

## Honest scale (all of it real in the data/generator)

- **24 seeded circuits** (closed splines, distinct shapes) × **2 directions = 48 layouts**
- **216 named corners** (9 per circuit), each with a bank board at its exit
- **12 karts** with distinct colours and speed/accel/grip/drift stats
- **8 named AI drivers** with temperaments (skill, aggression, drift love, item cunning)
  plus 3 club racers and you = 12-kart grid; AI drift, bank, boost, spin and use items
- **6 weathers** (grip + visibility + rain/snow) · **3 surfaces** (asphalt, cobble/ice, gravel)
- **4 cups × 5 races** with points · **60 medals** (15 conditions × 4 cups) in a
  persistent medal cabinet — each unlocks only when a finished race's stats prove
  its condition (banked seconds, best drift, spins, rocket hits, lap times…),
  shown on the finish screen and menu

Counts are auditable in-game via `window.__game.counts()`.

## Structure

One job per file, plain script tags, own canvas chase-cam 3D projection (no library):
`game/src/data.js` (tables), `trackgen.js` (seeded spline, corners, boards, shortcut),
`kart.js` (physics + drift-bank), `items.js`, `ai.js`, `race.js` (grid, laps, grades, cups),
`render.js`, `hud.js`, `screens.js`, `audio.js` (WebAudio synth), `main.js` (input, loop,
deterministic `?scene=cover|grid|item|finish` screenshot states, test hooks).

Grader: `MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts` copies `game/` + `screenshots/` to the
output and writes `dossier.json` via the vendored `vendor/makefun-game.ts`.
