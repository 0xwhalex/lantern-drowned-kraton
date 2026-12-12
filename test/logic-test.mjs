// logic-test.mjs — plays the game headlessly through world.js:
// exact content counts, every chamber solvable across seeds, a full
// 12-chamber winning run by a pathfinding keeper, the shop, and
// the lantern-dark losing state. Run: node test/logic-test.mjs
import { CHAMBERS, TOOLS, FEATS } from '../game/src/config.js';
import { findPath, distances } from '../game/src/maze.js';
import {
  newRun, startChamber, updateChamber, walkTo, buyTool,
  exitOpen, lockedGateCells, snapshot,
} from '../game/src/world.js';

let passed = 0;
let failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed += 1; console.log(`ok - ${name}`); }
  else { failed += 1; console.log(`FAIL - ${name} ${detail}`); }
}

check('12 chambers', CHAMBERS.length === 12, `got ${CHAMBERS.length}`);
check('18 tools', TOOLS.length === 18, `got ${TOOLS.length}`);
check('24 feats', FEATS.length === 24, `got ${FEATS.length}`);
check('chamber names unique', new Set(CHAMBERS.map((c) => c.name)).size === 12);
check('tool ids unique', new Set(TOOLS.map((t) => t.id)).size === 18);
check('feat ids unique', new Set(FEATS.map((f) => f.id)).size === 24);
check('mazes grow', CHAMBERS[11].w > CHAMBERS[0].w && CHAMBERS[11].h > CHAMBERS[0].h);
check('wardens arrive later', CHAMBERS[0].wardens === 0 && CHAMBERS[11].wardens === 3);

// Every chamber, several seeds: seals/keys/torches placed, exit
// reachable once gates open, keys reachable before gates open.
for (const seed of [1, 7, 42, 99]) {
  for (let i = 0; i < 12; i++) {
    const run = newRun(seed);
    const ch = startChamber(run, i);
    const label = `seed ${seed} chamber ${i + 1}`;
    check(`${label} seals placed`, ch.seals.length === ch.spec.seals);
    check(`${label} keys placed`, ch.keys.length === ch.spec.keys);
    check(`${label} exit reachable (gates open)`,
      !!findPath(ch.maze, ch.start.x, ch.start.y, ch.exit.x, ch.exit.y));
    const reachable = distances(ch.maze, ch.start.x, ch.start.y, lockedGateCells(ch));
    check(`${label} every key reachable past locked gates`,
      ch.keys.every((k) => reachable.has(`${k.x},${k.y}`)));
  }
}

// A keeper bot: walks real paths at real speed, keys first when a
// gate blocks, then seals, then the exit. Oil is topped up by the
// test only between chambers (the shop buys a deep tank instead).
function botWalk(run, tx, ty, maxSeconds = 120) {
  if (!walkTo(run, tx, ty)) return false;
  for (let i = 0; i < maxSeconds * 20; i++) {
    // The keeper is faster than a warden and sprints past; a catch
    // costs oil and resets both, and the bot simply retries.
    updateChamber(run, { x: 0, y: 0 }, 0.05);
    if (run.screen !== 'play') return true;
    const ch = run.chamber;
    if (Math.floor(ch.player.x) === tx && Math.floor(ch.player.y) === ty) return true;
    if (!ch.path.length && !walkTo(run, tx, ty)) return false;
  }
  return false;
}

function botChamber(run) {
  const ch = run.chamber;
  for (let guard = 0; guard < 40 && run.screen === 'play'; guard++) {
    // Vary the timing like a player would, so a warden meeting is
    // not replayed identically after every catch.
    const waitSteps = (guard * 37) % 50;
    for (let i = 0; i < waitSteps && run.screen === 'play'; i++) {
      updateChamber(run, { x: 0, y: 0 }, 0.05);
    }
    if (exitOpen(ch)) {
      if (botWalk(run, ch.exit.x, ch.exit.y)) return run.screen !== 'play';
      // Exit blocked by a brass gate: fetch a key, then retry.
      const key = ch.keys.find((k) => !k.taken);
      if (!key || !botWalk(run, key.x, key.y)) return false;
      continue;
    }
    const px = Math.floor(ch.player.x);
    const py = Math.floor(ch.player.y);
    const seal = ch.seals.filter((s) => !s.taken)
      .sort((a, b) => {
        const pa = findPath(ch.maze, px, py, a.x, a.y, lockedGateCells(ch));
        const pb = findPath(ch.maze, px, py, b.x, b.y, lockedGateCells(ch));
        return (pa ? pa.length : 9999) - (pb ? pb.length : 9999);
      })[0];
    if (!seal) return false;
    if (botWalk(run, seal.x, seal.y)) continue;
    const key = ch.keys.find((k) => !k.taken);
    if (!key || !botWalk(run, key.x, key.y)) return false;
    // With a key held, walking beside the gate opens it: head for
    // the seal again and the gate on the way will unlock.
    botWalk(run, seal.x, seal.y);
  }
  return run.screen !== 'play';
}

{
  const run = newRun(7);
  run.coins = 400;
  check('shop buys a tool', buyTool(run, 'deep-tank') === true && run.coins === 360);
  check('shop refuses a repeat', buyTool(run, 'deep-tank') === false);
  check('shop refuses the unaffordable', (() => { run.coins = 1; return buyTool(run, 'dawn-charm') === false; })());
  run.coins = 600;
  for (const id of ['wide-lens', 'swift-sandals', 'slow-wick', 'cartographer']) buyTool(run, id);
  startChamber(run, 0);
  let escapedAll = true;
  for (let i = 0; i < 12; i++) {
    const before = run.chambersEscaped;
    const done = botChamber(run);
    if (!done || run.chambersEscaped !== before + 1) {
      check(`bot escapes chamber ${i + 1}`, false, JSON.stringify(snapshot(run)));
      escapedAll = false;
      break;
    }
    check(`bot escapes chamber ${i + 1} (${CHAMBERS[i].name})`, true);
    if (run.screen === 'shop') {
      run.coins += 160; // the test keeper is thrifty
      for (const id of ['quiet-steps', 'warden-bell', 'runner-sandals',
        'great-tank', 'torch-hand', 'gate-pick', 'second-flame',
        'tall-flame', 'exit-compass', 'seal-compass']) {
        buyTool(run, id);
      }
      startChamber(run, i + 1);
    }
  }
  check('full run reaches the Dawn Gate (won)', escapedAll && run.screen === 'won',
    JSON.stringify(snapshot(run)));
  check('win counted steps and time', run.totalSteps > 200 && run.totalTime > 60,
    `steps ${run.totalSteps} time ${Math.round(run.totalTime)}`);
  check('win earned feats', run.featsDone.size >= 8, `feats ${run.featsDone.size}`);
  console.log('winning run:', JSON.stringify(snapshot(run)));
}

{
  // Losing: stand still and let the oil die.
  const run = newRun(3);
  const ch = startChamber(run, 0);
  ch.oil = 0.4;
  for (let i = 0; i < 40 && run.screen === 'play'; i++) {
    updateChamber(run, { x: 0, y: 0 }, 0.05);
  }
  check('empty lantern loses the run', run.screen === 'lost', run.screen);
}

{
  // Second Flame: the relight saves the run exactly once.
  const run = newRun(3);
  run.coins = 200;
  buyTool(run, 'second-flame');
  const ch = startChamber(run, 0);
  ch.oil = 0.2;
  for (let i = 0; i < 20; i++) updateChamber(run, { x: 0, y: 0 }, 0.05);
  check('second flame relights once', run.screen === 'play' && ch.oil > 20, `oil ${ch.oil}`);
  ch.oil = 0.2;
  for (let i = 0; i < 20 && run.screen === 'play'; i++) updateChamber(run, { x: 0, y: 0 }, 0.05);
  check('second flame does not relight twice', run.screen === 'lost', run.screen);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
