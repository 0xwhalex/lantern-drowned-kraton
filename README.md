[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/0xwhalex/lantern-drowned-kraton/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/0xwhalex/lantern-drowned-kraton/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# Lantern of the Drowned Kraton

A maze game for [make.fun's best maze game bounty](https://make.fun/bounty/best-maze-game-20261212-1200): the palace drowned in one night of rain, and you are its lantern keeper. Gather each chamber's sun-seals to open the EXIT gate, dodge the bell-wardens, and reach the Dawn Gate before your lantern oil dies.

**12 chambers · 18 tools · 24 feats.** Twelve named chambers grow from the Gate of First Rain (15×11) to the Dawn Gate (29×19), gaining sun-seals, brass keys and gates, wall torches and patrolling wardens. Between chambers, coins buy 18 keeper's tools — wider lantern lenses, swift sandals, oil tanks, seal and exit compasses, a gate pick, a second flame — each with a real effect on how you route. Twenty-four feats track everything from the First Sun-Seal to Dawn Keeper.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

WASD / arrows — walk. Click a corridor — pathfind there (clicking past a locked brass gate walks you beside it to unlock it with your key). P — pause. H — help. F — feats. M — mute. R — restart chamber.

Every chamber is timed and counted: chamber time and run time, steps, seals, keys, coins, score and the lantern-oil gauge sit in the top bar, and the map on the right fills in as you explore — seals, keys, wardens and the EXIT mark themselves once seen. A warden catch costs 12s of oil and sends you back to the door; an empty lantern ends the run. Escape all 12 chambers for the scored Dawn Gate ending.

## What's inside

- **12 named chambers**, each its own palette and size, with seeded maze generation, braided loops, and mechanics that arrive in order: seals, then keys/gates, then wardens, then more of each
- **18 tools** in the between-chambers shop, all wired: lantern radius, walk speed, oil tank and burn rate, torch refill, warden sense and pace, seal/coin magnets, map memory, two compasses, gate pick, second flame, score charm
- **24 feats**, checked at the moment they happen and counted on the feats screen and the finish screen
- **Real systems**: BFS pathfinding for click-to-walk and wardens, wall collision, a map that fills as you explore, oil as the run's clock, torches, locked gates with keys placed where they are always reachable, synthesized WebAudio (steps, seal chimes, the warden's bell, a plucked gamelan loop) with no audio files

## Layout

- `game/` — the playable game as static files (`index.html`, `src/config.js`, `src/maze.js`, `src/world.js`, `src/render.js`, `src/audio.js`, `src/input.js`, `src/main.js`); no network requests, no libraries
- `main.ts` — the Node 22 entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `screenshots/` — 4 real renders of the game's own code
- `test/logic-test.mjs` — the Node logic test: exact counts (12/18/24), every chamber solvable across seeds, a full 12-chamber winning run, shop, and the lantern-dark losing state
- `shottool/shots.mjs` — the screenshot + headless play pass used to take `screenshots/`

## License

MIT — see [LICENSE](LICENSE).
