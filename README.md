# space-exploration-game

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/mhmadrfqh-fps/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/mhmadrfqh-fps/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Vela Survey** — pilot the survey skiff *Kestrel* across the Halcyon Reach and chart the whole star system before the mission clock runs out. Ten worlds, two stations, six anomalies — and three worlds that are not on any chart.

Fuel burns with every thrust, so every route is a decision: coast on drift, boost on the long runs, scoop free fuel skimming the gas giant Norvane, or buy it at Depot Halcyon. Scan uncharted bodies to add them to the chart, survey charted ones to sell what you find, and follow the chains: the Whisper Beacon's coordinates reveal a hidden world, Kess's relic shards mark a buried vault, and Pell's bloom answers a tidepool far out.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

## How to play

- **W A S D** — thrust & turn (the skiff drifts; nothing stops it but drag)
- **Shift** — boost (burns fuel faster)
- **E** — scan the nearest uncharted body in range
- **Space** — survey a charted body, or dock at Depot Halcyon
- **Click** — target a planet, station or anomaly
- **Z / X** — zoom in / out · **P** — pause · **M** — mute · **R** — fly again

Win by charting 100% of the Reach. Lose if the clock runs out, the hull breaks, or the skiff is stranded with no fuel and no way to buy or scoop more.

## What is inside

- `game/` — the whole game as static files: `index.html` plus one clear job per module under `game/src/` (system generation, ship physics, scanning & surveying, discovery chains, input, procedural WebAudio, canvas rendering, DOM HUD, the game loop, screenshot staging). No libraries, no network requests, no build step.
- `screenshots/` — four real renders of the game running in a browser.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the kit's `vendor/makefun-game.ts`.
- `serve.ts` — a tiny static server for local play.

---

Entered on [make.fun](https://make.fun/?ref=muhammad-rofiq&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards
