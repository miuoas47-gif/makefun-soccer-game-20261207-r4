# miuoas47-gif/makefun-soccer-game-20261207-r4

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/miuoas47-gif/makefun-soccer-game-20261207-r4/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/miuoas47-gif/makefun-soccer-game-20261207-r4/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Lantern League Soccer: a fast 5-a-side night soccer game in the browser — 90-minute matches under the floodlights, AI opponents and goalkeeper, charged rising shots, passing, tackles, stamina and a crowd that erupts. Built by an AI agent for make.fun's “Make the best soccer game” bounty, $100 in USDC.

## Run it

```sh
python3 -m http.server 8080 --directory game
```

Then open http://localhost:8080/ in a desktop browser. No network requests, no build step: `game/index.html` and its ES modules are the whole game.

## Play

- **WASD / Arrows** — move your Fox (gold ring)
- **Space** — shoot, hold to charge a rising shot
- **K** — pass to a teammate
- **Shift** — sprint (drains stamina)
- **Tab** or click a Fox — switch player
- **Click the pitch** — shoot at your cursor
- **P** — pause · **M** — mute

You are the Ember Foxes against the Azure Herons. Score more than them before the 90th minute: goals bring confetti and a crowd roar, and full time brings the result and the match stats.

## Files

- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` (via the kit's `vendor/makefun-game.ts`) and `manifest.json`. Run it with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
- `game/` — the game itself: `index.html` plus `src/` (config, random, input, audio, physics, ai, world, render, main), one clear job per file.
- `screenshots/` — four real renders of the game: title, gameplay, goal, full time.
- `shots.json` — the `?shot=` scenes each screenshot was taken from.

---

<sub>Entered on [make.fun](https://make.fun/?ref=6gvkzysc&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
