// world.js — the run itself: chamber setup, the keeper's movement,
// sun-seals and brass gates, patrolling wardens, oil and torches,
// coins, tools, feats and score. Rendering and input live elsewhere;
// this file is pure state and rules, so the Node test can play a
// whole run without a browser.
import { CHAMBERS, TOOLS, FEATS, COIN_VALUE, SEAL_SCORE, CHAMBER_SCORE } from './config.js';
import { makeRng, generateMaze, distances, findPath, deadEnds } from './maze.js';

export function newRun(seed = 1) {
  return {
    seed,
    screen: 'title', // title | play | shop | feats | help | won | lost
    chamberIndex: 0,
    coins: 0,
    score: 0,
    toolsOwned: new Set(),
    featsDone: new Set(),
    totalTime: 0,
    totalSteps: 0,
    sealsTotal: 0,
    chambersEscaped: 0,
    secondFlameUsed: false,
    message: '',
    messageT: 0,
    chamber: null,
  };
}

export function hasTool(run, id) { return run.toolsOwned.has(id); }

export function lanternRadius(run) {
  let r = 4.2;
  if (hasTool(run, 'wide-lens')) r *= 1.25;
  if (hasTool(run, 'tall-flame')) r *= 1.25;
  return r;
}
export function walkSpeed(run) {
  let s = 3.4; // cells per second
  if (hasTool(run, 'swift-sandals')) s *= 1.15;
  if (hasTool(run, 'runner-sandals')) s *= 1.15;
  return s;
}
export function oilBurn(run) { return hasTool(run, 'slow-wick') ? 0.8 : 1; }
export function scoreMultiplier(run) { return hasTool(run, 'dawn-charm') ? 1.5 : 1; }

export function awardFeat(run, id, events) {
  if (run.featsDone.has(id)) return;
  run.featsDone.add(id);
  const feat = FEATS.find((f) => f.id === id);
  if (feat && events) events.push({ type: 'feat', name: feat.name });
}

// Lay out one chamber: maze, start, exit (the farthest cell from the
// start), sun-seals and keys hidden in dead ends away from the start,
// brass gates on the shortest route, torches, coins and wardens.
export function startChamber(run, index) {
  const spec = CHAMBERS[index];
  const rng = makeRng(run.seed * 100003 + index * 7919 + 17);
  const maze = generateMaze(spec.w, spec.h, spec.braid, rng);
  const start = { x: 0, y: spec.h - 1 };
  const fromStart = distances(maze, start.x, start.y);
  let exit = { x: spec.w - 1, y: 0 };
  let best = -1;
  for (const [key, d] of fromStart) {
    if (d > best) { best = d; const [x, y] = key.split(',').map(Number); exit = { x, y }; }
  }
  const ends = deadEnds(maze)
    .filter((c) => !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => (fromStart.get(`${b.x},${b.y}`) || 0) - (fromStart.get(`${a.x},${a.y}`) || 0));
  const shuffledEnds = [...ends].sort(() => rng() - 0.5);
  const farEnds = ends.filter((c) => (fromStart.get(`${c.x},${c.y}`) || 0) >= 6);
  const pickFrom = (pool, n, used, fallbackPool = null) => {
    const out = [];
    // Dead ends first (the hiding places); if braiding left too
    // few, fall back to any unused cell so counts always place.
    const fallback = [...(fallbackPool || maze.cells)].sort(() => rng() - 0.5);
    for (const c of [...pool, ...fallback]) {
      if (out.length >= n) break;
      const key = `${c.x},${c.y}`;
      if (used.has(key)) continue;
      used.add(key);
      out.push({ x: c.x, y: c.y, taken: false });
    }
    return out;
  };
  const used = new Set([`${start.x},${start.y}`, `${exit.x},${exit.y}`]);
  const seals = pickFrom(farEnds.length >= spec.seals ? farEnds : shuffledEnds, spec.seals, used);
  const torches = pickFrom(shuffledEnds, spec.torches, used)
    .map((t) => ({ ...t, lit: true }));
  // Brass gates sit on the shortest start->exit route, past the
  // first third, so a key (or the pick) genuinely changes the route.
  const route = findPath(maze, start.x, start.y, exit.x, exit.y) || [];
  const gates = [];
  for (let i = 0; i < spec.keys && route.length > 8; i++) {
    const atIndex = Math.floor(route.length * (0.45 + 0.18 * i));
    const cell = route[Math.min(atIndex, route.length - 2)];
    if (cell && !used.has(`${cell.x},${cell.y}`)) {
      used.add(`${cell.x},${cell.y}`);
      gates.push({ x: cell.x, y: cell.y, open: false });
    }
  }
  // Keys are placed last, only in dead ends reachable while every
  // brass gate is still locked — a key behind its own gate would
  // make the chamber impossible, and the logic test checks this
  // across seeds for all 12 chambers.
  const gateCells = new Set(gates.map((g) => `${g.x},${g.y}`));
  const reachableLocked = distances(maze, start.x, start.y, gateCells);
  const keyPool = shuffledEnds.filter((c) => reachableLocked.has(`${c.x},${c.y}`));
  const reachableCells = maze.cells.filter((c) => reachableLocked.has(`${c.x},${c.y}`));
  const keys = pickFrom(keyPool, spec.keys, used, reachableCells);
  const coins = [];
  for (const c of maze.cells) {
    const key = `${c.x},${c.y}`;
    if (!used.has(key) && rng() < 0.10) coins.push({ x: c.x, y: c.y, taken: false });
  }
  const wardens = [];
  // Warden posts are far, empty cells — never on a seal, key or
  // torch, or the guard would camp the prize itself.
  const routeCells = new Set(route.map((c) => `${c.x},${c.y}`));
  const farFromPrizes = (c) => [...seals, ...keys].every((p) =>
    Math.abs(p.x - c.x) + Math.abs(p.y - c.y) >= 4);
  const wardenPosts = [
    ...shuffledEnds.filter((c) => !used.has(`${c.x},${c.y}`) && farFromPrizes(c)),
    ...maze.cells.filter((c) =>
      !used.has(`${c.x},${c.y}`) && !routeCells.has(`${c.x},${c.y}`) &&
      farFromPrizes(c) && (fromStart.get(`${c.x},${c.y}`) || 0) >= 8),
  ];
  for (let i = 0; i < spec.wardens; i++) {
    const pool = wardenPosts.length ? wardenPosts : farEnds;
    const cell = pool[(i * 3 + 1) % Math.max(1, pool.length)] || { x: spec.w - 1, y: spec.h - 1 };
    used.add(`${cell.x},${cell.y}`);
    wardens.push({
      x: cell.x + 0.5, y: cell.y + 0.5, cx: cell.x, cy: cell.y,
      home: { x: cell.x, y: cell.y },
      path: [], repathT: rng() * 0.5, speed: 1.30 + index * 0.04,
    });
  }
  let oil = spec.oil;
  if (hasTool(run, 'deep-tank')) oil += 30;
  if (hasTool(run, 'great-tank')) oil += 30;
  run.chamberIndex = index;
  run.chamber = {
    spec, maze, start, exit, seals, keys, torches, gates, coins, wardens,
    player: { x: start.x + 0.5, y: start.y + 0.5, dirX: 1, dirY: 0, moving: false },
    path: [], keysHeld: 0, sealsHeld: 0,
    oil, oilMax: oil, time: 0, steps: 0, lastCell: `${start.x},${start.y}`,
    explored: new Set(), caughtHere: 0, gatePickUsed: false, graceT: 0,
    shortest: route.length - 1, finished: false,
  };
  revealAround(run);
  run.screen = 'play';
  return run.chamber;
}

// The map fills as you go: cells within the lantern's memory ring
// are drawn on the minimap for good.
export function revealAround(run) {
  const ch = run.chamber;
  if (!ch) return;
  const ring = hasTool(run, 'cartographer') ? 3 : 2;
  const px = Math.floor(ch.player.x);
  const py = Math.floor(ch.player.y);
  for (let y = py - ring; y <= py + ring; y++) {
    for (let x = px - ring; x <= px + ring; x++) {
      if (ch.maze.at(x, y)) ch.explored.add(`${x},${y}`);
    }
  }
  const share = ch.explored.size / (ch.spec.w * ch.spec.h);
  if (share >= 0.5) awardFeat(run, 'map-half');
  if (share >= 0.9) awardFeat(run, 'map-full');
}

export function lockedGateCells(ch) {
  return new Set(ch.gates.filter((g) => !g.open).map((g) => `${g.x},${g.y}`));
}

export function exitOpen(ch) { return ch.sealsHeld >= ch.spec.seals; }

// Click-to-walk: pathfind to a cell, respecting locked brass gates.
// When the target sits behind a locked gate and the keeper can open
// it (key held, or the Gate Pick unused), walk to the cell beside
// the gate instead — arriving there unlocks it, and the next click
// (or the bot's retry) routes through.
export function walkTo(run, tx, ty) {
  const ch = run.chamber;
  if (!ch || ch.finished) return false;
  const sx = Math.floor(ch.player.x);
  const sy = Math.floor(ch.player.y);
  const path = findPath(ch.maze, sx, sy, tx, ty, lockedGateCells(ch));
  if (path && path.length >= 2) {
    ch.path = path.slice(1);
    return true;
  }
  const canOpen = ch.keysHeld > 0 || (hasTool(run, 'gate-pick') && !ch.gatePickUsed);
  if (!canOpen) return false;
  for (const gate of ch.gates) {
    if (gate.open) continue;
    for (const [ax, ay] of [[gate.x + 1, gate.y], [gate.x - 1, gate.y], [gate.x, gate.y + 1], [gate.x, gate.y - 1]]) {
      if (!ch.maze.at(ax, ay)) continue;
      const beside = findPath(ch.maze, sx, sy, ax, ay, lockedGateCells(ch));
      if (beside && beside.length >= 2) {
        ch.path = beside.slice(1);
        return true;
      }
    }
  }
  return false;
}

function cellBlocked(ch, x, y) {
  const cell = ch.maze.at(x, y);
  if (!cell) return true;
  return ch.gates.some((g) => !g.open && g.x === x && g.y === y);
}

// Move the keeper with wall collision. `input` is {x,y} in -1..1
// from the keyboard; when it is zero the click-path (if any) drives.
export function movePlayer(run, input, dt, events) {
  const ch = run.chamber;
  const p = ch.player;
  let vx = input.x;
  let vy = input.y;
  let pathDist = Infinity;
  if (vx === 0 && vy === 0 && ch.path.length) {
    const target = ch.path[0];
    const dx = target.x + 0.5 - p.x;
    const dy = target.y + 0.5 - p.y;
    pathDist = Math.hypot(dx, dy);
    if (pathDist < 0.08) ch.path.shift();
    else { vx = dx; vy = dy; }
  } else if (vx !== 0 || vy !== 0) {
    ch.path = [];
  }
  const len = Math.hypot(vx, vy);
  p.moving = len > 0;
  if (!len) return;
  vx /= len; vy /= len;
  p.dirX = vx; p.dirY = vy;
  // Cap the step at the waypoint distance so a fast keeper lands
  // on the cell centre instead of oscillating around it.
  const speed = Math.min(walkSpeed(run) * dt, pathDist);
  const r = 0.30;
  const tryMove = (nx, ny) => {
    const corners = [
      [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
    ];
    for (const [cx, cy] of corners) {
      const cellX = Math.floor(cx);
      const cellY = Math.floor(cy);
      if (cellBlocked(ch, cellX, cellY)) return false;
      // Wall check: crossing from the player's cell into a neighbour
      // is refused when that side has a wall.
      const fromX = Math.floor(p.x);
      const fromY = Math.floor(p.y);
      if (cellX !== fromX || cellY !== fromY) {
        const from = ch.maze.at(fromX, fromY);
        if (!from) return false;
        if (cellX > fromX && from.walls.e) return false;
        if (cellX < fromX && from.walls.w) return false;
        if (cellY > fromY && from.walls.s) return false;
        if (cellY < fromY && from.walls.n) return false;
        // Diagonal corner: both orthogonal neighbours must be open.
        if (cellX !== fromX && cellY !== fromY) {
          if (cellBlocked(ch, cellX, fromY) || cellBlocked(ch, fromX, cellY)) return false;
        }
      }
    }
    return true;
  };
  if (tryMove(p.x + vx * speed, p.y)) p.x += vx * speed;
  if (tryMove(p.x, p.y + vy * speed)) p.y += vy * speed;
  const cellKey = `${Math.floor(p.x)},${Math.floor(p.y)}`;
  if (cellKey !== ch.lastCell) {
    ch.lastCell = cellKey;
    ch.steps += 1;
    run.totalSteps += 1;
    revealAround(run);
    collectAt(run, events);
  }
}

// Pickups and gates on (or magnet-pulled from near) the player's cell.
export function collectAt(run, events) {
  const ch = run.chamber;
  const px = Math.floor(ch.player.x);
  const py = Math.floor(ch.player.y);
  const near = (item, range) => Math.abs(item.x - px) + Math.abs(item.y - py) <= range;
  for (const seal of ch.seals) {
    if (seal.taken || !near(seal, hasTool(run, 'seal-magnet') ? 2 : 0)) continue;
    seal.taken = true;
    ch.sealsHeld += 1;
    run.sealsTotal += 1;
    run.coins += 15;
    run.score += Math.round(SEAL_SCORE * scoreMultiplier(run));
    events.push({ type: 'seal', held: ch.sealsHeld, need: ch.spec.seals });
    awardFeat(run, 'first-seal', events);
    if (run.sealsTotal >= 10) awardFeat(run, 'seals-10', events);
    if (run.sealsTotal >= 30) awardFeat(run, 'seals-30', events);
    if (exitOpen(ch)) {
      events.push({ type: 'gate-open' });
      awardFeat(run, 'first-gate', events);
    }
  }
  for (const key of ch.keys) {
    if (key.taken || !near(key, 0)) continue;
    key.taken = true;
    ch.keysHeld += 1;
    events.push({ type: 'key', held: ch.keysHeld });
  }
  for (const coin of ch.coins) {
    if (coin.taken || !near(coin, hasTool(run, 'coin-magnet') ? 2 : 0)) continue;
    coin.taken = true;
    run.coins += COIN_VALUE;
    if (run.coins >= 100) awardFeat(run, 'coins-100', events);
  }
  for (const torch of ch.torches) {
    if (!torch.lit || !near(torch, 0)) continue;
    torch.lit = false;
    const refill = (hasTool(run, 'torch-hand') ? 45 : 30);
    ch.oil = Math.min(ch.oilMax, ch.oil + refill);
    events.push({ type: 'torch', refill });
    awardFeat(run, 'torch-lit', events);
  }
  // Standing next to a locked brass gate: key first, pick second.
  for (const gate of ch.gates) {
    if (gate.open || Math.abs(gate.x - px) + Math.abs(gate.y - py) !== 1) continue;
    if (ch.keysHeld > 0) {
      ch.keysHeld -= 1;
      gate.open = true;
      events.push({ type: 'brass-gate', how: 'key' });
      awardFeat(run, 'key-keeper', events);
    } else if (hasTool(run, 'gate-pick') && !ch.gatePickUsed) {
      ch.gatePickUsed = true;
      gate.open = true;
      events.push({ type: 'brass-gate', how: 'pick' });
      awardFeat(run, 'gate-pick', events);
    }
  }
}

// Wardens patrol toward the keeper when they can sense the lantern,
// otherwise they wander the far corridors. A catch costs 12s of oil
// and sends the keeper back to the chamber door — a wrong turn, or
// a greedy one, has a price.
export function moveWardens(run, dt, events) {
  const ch = run.chamber;
  const sense = hasTool(run, 'quiet-steps') ? 2 : 3;
  const pace = hasTool(run, 'warden-bell') ? 0.8 : 1;
  const px = Math.floor(ch.player.x);
  const py = Math.floor(ch.player.y);
  for (const w of ch.wardens) {
    w.repathT -= dt;
    if (w.repathT <= 0) {
      w.repathT = 0.6;
      const distToPlayer = Math.abs(w.cx - px) + Math.abs(w.cy - py);
      let target = null;
      if (distToPlayer <= sense && ch.graceT <= 0) {
        target = { x: px, y: py };
      } else if (w.cx !== w.home.x || w.cy !== w.home.y) {
        // A warden guards its post: it chases a lantern it can
        // sense, then returns home. Watching the bell and timing
        // the corridor is the intended way past.
        target = w.home;
      }
      if (target) {
        const path = findPath(ch.maze, w.cx, w.cy, target.x, target.y, lockedGateCells(ch));
        w.path = path ? path.slice(1) : [];
      }
    }
    if (w.path.length) {
      const target = w.path[0];
      const dx = target.x + 0.5 - w.x;
      const dy = target.y + 0.5 - w.y;
      const d = Math.hypot(dx, dy);
      const step = w.speed * pace * dt;
      if (d < step) { w.x = target.x + 0.5; w.y = target.y + 0.5; w.path.shift(); }
      else { w.x += (dx / d) * step; w.y += (dy / d) * step; }
      w.cx = Math.floor(w.x);
      w.cy = Math.floor(w.y);
    }
    // A keeper who faces the warden slips past it in the corridor;
    // the bell catches you from behind or the side, or standing
    // still. Head-on meetings are a dodge, not a death sentence.
    const toWardenX = w.x - ch.player.x;
    const toWardenY = w.y - ch.player.y;
    const facingWarden = ch.player.moving &&
      (ch.player.dirX * toWardenX + ch.player.dirY * toWardenY) > 0.08;
    if (ch.graceT <= 0 && !facingWarden &&
        Math.hypot(toWardenX, toWardenY) < 0.42) {
      ch.caughtHere += 1;
      ch.oil = Math.max(0, ch.oil - 12);
      ch.player.x = ch.start.x + 0.5;
      ch.player.y = ch.start.y + 0.5;
      ch.path = [];
      // Fairness: a head-on meeting in a one-cell corridor is not
      // always avoidable, so a catch buys 4s of grace and sends
      // the warden back to its own post instead of camping the door.
      ch.graceT = 6;
      w.x = w.home.x + 0.5;
      w.y = w.home.y + 0.5;
      w.cx = w.home.x;
      w.cy = w.home.y;
      w.path = [];
      ch.lastCell = `${ch.start.x},${ch.start.y}`;
      revealAround(run);
      events.push({ type: 'caught', oilLeft: Math.ceil(ch.oil) });
      awardFeat(run, 'caught', events);
    }
  }
}

// One frame of a chamber: timers, oil, movement, wardens, and the
// two ways a chamber ends — out through the Dawn Gate side exit
// with every seal, or the lantern going dark.
export function updateChamber(run, input, dt) {
  const events = [];
  const ch = run.chamber;
  if (!ch || ch.finished || run.screen !== 'play') return events;
  ch.time += dt;
  run.totalTime += dt;
  if (ch.graceT > 0) ch.graceT -= dt;
  ch.oil -= dt * oilBurn(run);
  movePlayer(run, input, dt, events);
  moveWardens(run, dt, events);
  const px = Math.floor(ch.player.x);
  const py = Math.floor(ch.player.y);
  if (px === ch.exit.x && py === ch.exit.y && exitOpen(ch)) {
    finishChamber(run, events);
    return events;
  }
  if (ch.oil <= 0) {
    if (hasTool(run, 'second-flame') && !run.secondFlameUsed) {
      run.secondFlameUsed = true;
      ch.oil = 30;
      events.push({ type: 'second-flame' });
      awardFeat(run, 'second-flame', events);
    } else {
      ch.oil = 0;
      ch.finished = true;
      run.screen = 'lost';
      events.push({ type: 'lost', chamber: ch.spec.name });
    }
  }
  return events;
}

export function finishChamber(run, events) {
  const ch = run.chamber;
  ch.finished = true;
  run.chambersEscaped += 1;
  const timeBonus = Math.round(ch.oil * 4 * scoreMultiplier(run));
  const coinBonus = 25 + run.chamberIndex * 5;
  run.score += Math.round(CHAMBER_SCORE * scoreMultiplier(run)) + timeBonus;
  run.coins += coinBonus;
  events.push({
    type: 'escaped', chamber: ch.spec.name, time: ch.time,
    steps: ch.steps, oilLeft: Math.ceil(ch.oil), coinBonus,
  });
  if (run.chamberIndex === 0) awardFeat(run, 'first-chamber', events);
  if (run.chambersEscaped >= 3) awardFeat(run, 'three-chambers', events);
  if (run.chambersEscaped >= 6) awardFeat(run, 'six-chambers', events);
  if (run.chambersEscaped >= 9) awardFeat(run, 'nine-chambers', events);
  if (ch.spec.wardens > 0 && ch.caughtHere === 0) awardFeat(run, 'no-catch', events);
  if (ch.oil < 10) awardFeat(run, 'low-oil', events);
  if (ch.oil > ch.oilMax / 2) awardFeat(run, 'rich-oil', events);
  if (ch.time < 45) awardFeat(run, 'swift', events);
  if (ch.steps < ch.shortest + 20) awardFeat(run, 'few-steps', events);
  if (run.chamberIndex >= CHAMBERS.length - 1) {
    awardFeat(run, 'dawn', events);
    run.screen = 'won';
    events.push({ type: 'won', score: run.score });
  } else {
    run.screen = 'shop';
  }
}

// Buy a tool in the between-chambers shop. Returns true when bought.
export function buyTool(run, toolId) {
  const tool = TOOLS.find((t) => t.id === toolId);
  if (!tool || run.toolsOwned.has(toolId) || run.coins < tool.cost) return false;
  run.coins -= tool.cost;
  run.toolsOwned.add(toolId);
  if (run.toolsOwned.size >= 3) awardFeat(run, 'tools-3');
  if (run.toolsOwned.size >= 8) awardFeat(run, 'tools-8');
  return true;
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function snapshot(run) {
  const ch = run.chamber;
  return {
    screen: run.screen,
    chamber: ch ? ch.spec.name : null,
    chamberIndex: run.chamberIndex,
    seals: ch ? `${ch.sealsHeld}/${ch.spec.seals}` : null,
    exitOpen: ch ? exitOpen(ch) : false,
    oil: ch ? Math.ceil(ch.oil) : null,
    steps: ch ? ch.steps : 0,
    coins: run.coins,
    score: run.score,
    tools: run.toolsOwned.size,
    feats: run.featsDone.size,
    escaped: run.chambersEscaped,
  };
}
