// maze.js — seeded maze generation and pathfinding. A chamber is a
// grid of cells with walls between them; generation is a randomised
// depth-first carve, then braiding knocks extra loops through walls
// so a wrong turn is a detour, not always a dead end.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];

export function generateMaze(w, h, braid, rng) {
  const cells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? null : cells[y * w + x]);
  const stack = [at(0, h - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cur.walls[d.wall] = false;
    next.walls[d.opp] = false;
    next.seen = true;
    stack.push(next);
  }
  // Braid: knock through a share of remaining interior walls.
  for (const cell of cells) {
    for (const d of DIRS) {
      const next = at(cell.x + d.dx, cell.y + d.dy);
      if (next && cell.walls[d.wall] && rng() < braid) {
        cell.walls[d.wall] = false;
        next.walls[d.opp] = false;
      }
    }
  }
  return { w, h, cells, at };
}

// Breadth-first distances from one cell. `blocked` is a Set of "x,y"
// gate cells that count as walls (a locked brass gate blocks a route
// until its key — or the Gate Pick — opens it).
export function distances(maze, sx, sy, blocked = new Set()) {
  const dist = new Map();
  const queue = [[sx, sy]];
  dist.set(`${sx},${sy}`, 0);
  while (queue.length) {
    const [x, y] = queue.shift();
    const cell = maze.at(x, y);
    const d0 = dist.get(`${x},${y}`);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      const key = `${nx},${ny}`;
      if (dist.has(key) || blocked.has(key)) continue;
      if (!maze.at(nx, ny)) continue;
      dist.set(key, d0 + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

// Shortest cell path from (sx,sy) to (tx,ty), or null when a locked
// gate or a wall makes it unreachable. Mouse clicks walk this path.
export function findPath(maze, sx, sy, tx, ty, blocked = new Set()) {
  const prev = new Map();
  const queue = [[sx, sy]];
  prev.set(`${sx},${sy}`, null);
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === tx && y === ty) break;
    const cell = maze.at(x, y);
    for (const d of DIRS) {
      if (cell.walls[d.wall]) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      const key = `${nx},${ny}`;
      if (prev.has(key) || blocked.has(key) || !maze.at(nx, ny)) continue;
      prev.set(key, `${x},${y}`);
      queue.push([nx, ny]);
    }
  }
  const targetKey = `${tx},${ty}`;
  if (!prev.has(targetKey)) return null;
  const path = [];
  let key = targetKey;
  while (key) {
    const [x, y] = key.split(',').map(Number);
    path.unshift({ x, y });
    key = prev.get(key);
  }
  return path;
}

// Dead-end cells (three walls) — the natural hiding places for
// sun-seals, keys and torches, so finding them means exploring.
export function deadEnds(maze) {
  return maze.cells.filter((c) => Object.values(c.walls).filter(Boolean).length === 3);
}
