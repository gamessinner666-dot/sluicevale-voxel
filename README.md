# Sluicevale

[![Makefun Bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/gamessinner666-dot/sluicevale-voxel/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/gamessinner666-dot/sluicevale-voxel/reward.svg)](https://make.fun/bounty/make-minecraft-01)

**A hydraulic voxel sandbox.** The mountain spring is running, the terraced canyon is dry, and five
timber watermills are waiting. Every block you move reroutes the water.

Mine and place limestone, aqueduct stone, terracotta, timber, clay sluice gates and brass lanterns
across a 56 × 32 × 56 golden-hour gorge. Water is simulated cell by cell: it falls, spreads, keeps
its full head along a carved aqueduct floor, and never fans out in mid-air. Where it soaks the ochre
soil, emerald meadow and wildflowers bloom — that greening is your second score. Break a clay gate
and a whole cistern bursts loose. Lead water into the open intake flume of all five mills before the
Spring Head drains away, and the valley is restored.

Built for [make.fun's Make Minecraft (with a twist!) bounty](https://make.fun/bounty/make-minecraft-01)
with Three.js, plain ES modules and no network requests. This entry is an original game: its own
name, blocks, world, art and synthesised sounds.

## Play

```sh
node serve.ts
```

Open http://localhost:8080 (desktop Chrome). Everything is local: the only vendored library is
`game/vendor/three.min.js`, loaded through an import map.

## Controls

WASD Move · Space Jump · Shift Sprint · LMB Mine · RMB Place · 1-6 Blocks · M Sound · R Restart

## Screenshots

| File | Scene |
| --- | --- |
| `screenshots/1-cover.jpg` | A full aqueduct trough crossing the gorge, the green ribbon behind it, mattock in hand |
| `screenshots/2-twist.jpg` | A clay sluice wall broken open, the cistern bursting down the stone spillway |
| `screenshots/3-title.jpg` | The sunlit title vista, crest over the canyon |
| `screenshots/4-gameover.jpg` | Golden dusk: the spring ran dry |

Each is a real render of the staged scene listed in `shots.json` (`?shot=1-cover&seed=42` and so on),
captured at 1280 × 800 in desktop Chrome.

## Layout

- `game/` — static game: `index.html`, `style.css`, `src/` modules, `vendor/three.min.js`.
- `screenshots/` — four renders, the first is the cover.
- `shots.json` — the query each screenshot was taken from.
- `main.ts` — hands the entry in: copies `game/` and `screenshots/` to the output and writes `dossier.json`.
- `serve.ts` — serves `game/` at http://localhost:8080.
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged.

## License

MIT. See `LICENSE`.
