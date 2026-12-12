// render.js — all drawing. The play screen is built to read at a
// glance: the whole maze on the left with its exit gate marked, a
// map on the right that fills in as the keeper explores, and a top
// bar that times and counts the run (time, steps, seals, oil).
import { CHAMBERS, TOOLS, FEATS, GAME_TITLE, VIEW_W, VIEW_H } from './config.js';
import { exitOpen, formatTime, lanternRadius, hasTool } from './world.js';

export const MAZE_BOX = { x: 24, y: 82, w: 848, h: 614 };
export const PANEL_X = 892;

function cellSize(ch) {
  return Math.min(MAZE_BOX.w / ch.spec.w, MAZE_BOX.h / ch.spec.h);
}
export function mazeOrigin(ch) {
  const cs = cellSize(ch);
  return {
    cs,
    ox: MAZE_BOX.x + (MAZE_BOX.w - cs * ch.spec.w) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - cs * ch.spec.h) / 2,
  };
}
export function screenToCell(ch, sx, sy) {
  const { cs, ox, oy } = mazeOrigin(ch);
  const x = Math.floor((sx - ox) / cs);
  const y = Math.floor((sy - oy) / cs);
  if (x < 0 || y < 0 || x >= ch.spec.w || y >= ch.spec.h) return null;
  return { x, y };
}

function hash2(x, y) {
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawTopBar(ctx, run) {
  const ch = run.chamber;
  ctx.fillStyle = '#0d1512';
  ctx.fillRect(0, 0, VIEW_W, 66);
  ctx.fillStyle = '#e8b44a';
  ctx.fillRect(0, 66, VIEW_W, 3);
  text(ctx, '🏮 ' + GAME_TITLE, 24, 24, 21, '#f5e6c4', 'left', '700');
  text(ctx, '12 chambers · 18 tools · 24 feats', 24, 50, 13, '#9db8a8');
  if (!ch) return;
  const items = [
    [400, `Chamber ${run.chamberIndex + 1}/12`, ch.spec.name],
    [612, 'Time', `${formatTime(ch.time)} (run ${formatTime(run.totalTime)})`],
    [772, 'Steps', `${ch.steps}`],
    [852, '☀ Seals', `${ch.sealsHeld}/${ch.spec.seals}`],
    [932, 'Keys', `${ch.keysHeld}`],
    [992, 'Coins', `${run.coins}`],
  ];
  for (const [x, label, value] of items) {
    text(ctx, label, x, 18, 12, '#9db8a8');
    text(ctx, value, x, 42, 16, '#ffffff', 'left', '700');
  }
  // Oil gauge, the run's clock that matters.
  const oilShare = Math.max(0, ch.oil / ch.oilMax);
  text(ctx, `Lantern oil ${Math.ceil(ch.oil)}s · ★ ${run.score}`, 1052, 18, 13, oilShare < 0.18 ? '#ff8a7a' : '#ffd97a');
  ctx.fillStyle = '#2a2f28';
  roundRect(ctx, 1052, 32, 204, 16, 8); ctx.fill();
  ctx.fillStyle = oilShare < 0.18 ? '#e4572e' : '#e8b44a';
  if (oilShare > 0) { roundRect(ctx, 1052, 32, 204 * oilShare, 16, 8); ctx.fill(); }
}

function drawMaze(ctx, run, t) {
  const ch = run.chamber;
  const { cs, ox, oy } = mazeOrigin(ch);
  const spec = ch.spec;
  ctx.fillStyle = '#08100d';
  roundRect(ctx, MAZE_BOX.x - 6, MAZE_BOX.y - 6, MAZE_BOX.w + 12, MAZE_BOX.h + 12, 14);
  ctx.fill();
  // Floors: explored stone bright, unexplored dim but readable,
  // with rain puddles catching the light.
  for (const cell of ch.maze.cells) {
    const x = ox + cell.x * cs;
    const y = oy + cell.y * cs;
    const explored = ch.explored.has(`${cell.x},${cell.y}`);
    ctx.fillStyle = explored ? spec.floor : '#0e1512';
    ctx.fillRect(x, y, cs, cs);
    if ((cell.x + cell.y) % 2 === 0) {
      ctx.fillStyle = explored ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.02)';
      ctx.fillRect(x, y, cs, cs);
    }
    if (hash2(cell.x, cell.y) < 0.16) {
      ctx.fillStyle = explored ? 'rgba(140,200,230,0.20)' : 'rgba(140,200,230,0.07)';
      ctx.beginPath();
      ctx.ellipse(x + cs * (0.3 + hash2(cell.y, cell.x) * 0.4), y + cs * 0.62, cs * 0.30, cs * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  drawPickups(ctx, run, ox, oy, cs, t);
  drawExit(ctx, run, ox, oy, cs, t);
  // Walls on top of everything flat: thick wet stone with a lit edge.
  ctx.lineCap = 'round';
  for (const cell of ch.maze.cells) {
    const x = ox + cell.x * cs;
    const y = oy + cell.y * cs;
    const explored = ch.explored.has(`${cell.x},${cell.y}`);
    const segs = [];
    if (cell.walls.n) segs.push([x, y, x + cs, y]);
    if (cell.walls.w) segs.push([x, y, x, y + cs]);
    if (cell.y === spec.h - 1 && cell.walls.s) segs.push([x, y + cs, x + cs, y + cs]);
    if (cell.x === spec.w - 1 && cell.walls.e) segs.push([x + cs, y, x + cs, y + cs]);
    for (const [x1, y1, x2, y2] of segs) {
      ctx.strokeStyle = explored ? spec.wall : '#22302a';
      ctx.lineWidth = Math.max(4, cs * 0.20);
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = explored ? 'rgba(255,240,200,0.35)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = Math.max(1.5, cs * 0.06);
      ctx.beginPath(); ctx.moveTo(x1, y1 - cs * 0.05); ctx.lineTo(x2, y2 - cs * 0.05); ctx.stroke();
    }
  }
  drawActors(ctx, run, ox, oy, cs, t);
}

function drawPickups(ctx, run, ox, oy, cs, t) {
  const ch = run.chamber;
  const centre = (item) => [ox + (item.x + 0.5) * cs, oy + (item.y + 0.5) * cs];
  for (const coin of ch.coins) {
    if (coin.taken) continue;
    const [x, y] = centre(coin);
    ctx.fillStyle = '#f0c75e';
    ctx.beginPath(); ctx.arc(x, y, cs * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a87c1e';
    ctx.beginPath(); ctx.arc(x, y, cs * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  for (const torch of ch.torches) {
    const [x, y] = centre(torch);
    ctx.fillStyle = '#5a4028';
    ctx.fillRect(x - cs * 0.05, y, cs * 0.10, cs * 0.34);
    if (torch.lit) {
      const flicker = 1 + Math.sin(t * 11 + torch.x * 3 + torch.y) * 0.15;
      const grad = ctx.createRadialGradient(x, y - cs * 0.1, 1, x, y - cs * 0.1, cs * 0.55 * flicker);
      grad.addColorStop(0, 'rgba(255,200,90,0.55)');
      grad.addColorStop(1, 'rgba(255,160,60,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y - cs * 0.1, cs * 0.55 * flicker, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb35e';
      ctx.beginPath(); ctx.ellipse(x, y - cs * 0.12, cs * 0.11, cs * 0.20 * flicker, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  for (const key of ch.keys) {
    if (key.taken) continue;
    const [x, y] = centre(key);
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = Math.max(2.5, cs * 0.09);
    ctx.beginPath(); ctx.arc(x - cs * 0.14, y, cs * 0.15, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + cs * 0.30, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + cs * 0.22, y); ctx.lineTo(x + cs * 0.22, y + cs * 0.16); ctx.stroke();
  }
  for (const seal of ch.seals) {
    if (seal.taken) continue;
    const [x, y] = centre(seal);
    const pulse = 1 + Math.sin(t * 4 + seal.x) * 0.10;
    const grad = ctx.createRadialGradient(x, y, 1, x, y, cs * 0.62 * pulse);
    grad.addColorStop(0, 'rgba(255,217,122,0.65)');
    grad.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(x, y, cs * 0.62 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd97a';
    ctx.lineWidth = Math.max(2, cs * 0.07);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.6;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * cs * 0.20, y + Math.sin(a) * cs * 0.20);
      ctx.lineTo(x + Math.cos(a) * cs * 0.34 * pulse, y + Math.sin(a) * cs * 0.34 * pulse);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(x, y, cs * 0.18, 0, Math.PI * 2); ctx.fill();
  }
  for (const gate of ch.gates) {
    if (gate.open) continue;
    const x = ox + gate.x * cs;
    const y = oy + gate.y * cs;
    ctx.fillStyle = 'rgba(120,84,30,0.30)';
    ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
    ctx.strokeStyle = '#c9973f';
    ctx.lineWidth = Math.max(2.5, cs * 0.09);
    for (let i = 1; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (cs * i) / 4, y + 3);
      ctx.lineTo(x + (cs * i) / 4, y + cs - 3);
      ctx.stroke();
    }
    text(ctx, '🗝', x + cs / 2, y + cs / 2, cs * 0.42, '#fff');
  }
}

function drawExit(ctx, run, ox, oy, cs, t) {
  const ch = run.chamber;
  const open = exitOpen(ch);
  const x = ox + ch.exit.x * cs;
  const y = oy + ch.exit.y * cs;
  const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
  const grad = ctx.createRadialGradient(x + cs / 2, y + cs / 2, 2, x + cs / 2, y + cs / 2, cs * 1.15);
  grad.addColorStop(0, open ? `rgba(255,220,120,${0.75 * pulse})` : 'rgba(228,87,46,0.45)');
  grad.addColorStop(1, 'rgba(255,200,90,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x + cs / 2, y + cs / 2, cs * 1.15, 0, Math.PI * 2); ctx.fill();
  // The gate arch itself.
  ctx.fillStyle = open ? '#ffe9a8' : '#7a3b2a';
  roundRect(ctx, x + cs * 0.14, y + cs * 0.08, cs * 0.72, cs * 0.84, cs * 0.30);
  ctx.fill();
  ctx.fillStyle = open ? '#fff7dd' : '#3a2018';
  roundRect(ctx, x + cs * 0.26, y + cs * 0.20, cs * 0.48, cs * 0.72, cs * 0.22);
  ctx.fill();
  const labelY = ch.exit.y === 0 ? y + cs * 1.28 : y - cs * 0.28;
  const labelX = ch.exit.x >= ch.spec.w - 1 ? x + cs * 0.1 : x + cs / 2;
  text(ctx, open ? 'EXIT ➜' : `🔒 ${ch.sealsHeld}/${ch.spec.seals}`,
    labelX, labelY, Math.max(13, cs * 0.42),
    open ? '#ffd97a' : '#ff9a7a', 'center', '700');
  // Start door marker.
  const sx = ox + (ch.start.x + 0.5) * cs;
  const sy = oy + (ch.start.y + 0.5) * cs;
  ctx.strokeStyle = 'rgba(157,184,168,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx, sy, cs * 0.34, 0, Math.PI * 2); ctx.stroke();
  text(ctx, 'IN', sx, sy + cs * 0.52, Math.max(10, cs * 0.30), '#9db8a8', 'center', '700');
}

function drawActors(ctx, run, ox, oy, cs, t) {
  const ch = run.chamber;
  // Click-path dots.
  ctx.fillStyle = 'rgba(255,233,168,0.75)';
  for (const cell of ch.path) {
    ctx.beginPath();
    ctx.arc(ox + (cell.x + 0.5) * cs, oy + (cell.y + 0.5) * cs, Math.max(2.5, cs * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  // Wardens: hooded bell-keepers in indigo.
  for (const w of ch.wardens) {
    const x = ox + w.x * cs;
    const y = oy + w.y * cs;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(x, y + cs * 0.34, cs * 0.30, cs * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b3f7a';
    ctx.beginPath();
    ctx.moveTo(x, y - cs * 0.42);
    ctx.quadraticCurveTo(x + cs * 0.34, y - cs * 0.05, x + cs * 0.28, y + cs * 0.36);
    ctx.lineTo(x - cs * 0.28, y + cs * 0.36);
    ctx.quadraticCurveTo(x - cs * 0.34, y - cs * 0.05, x, y - cs * 0.42);
    ctx.fill();
    ctx.fillStyle = '#e8e4ff';
    ctx.beginPath(); ctx.arc(x - cs * 0.10, y - cs * 0.14, cs * 0.055, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + cs * 0.10, y - cs * 0.14, cs * 0.055, 0, Math.PI * 2); ctx.fill();
    text(ctx, '🔔', x + cs * 0.30, y + cs * 0.18, cs * 0.34, '#fff');
  }
  // The keeper and the lantern glow.
  const p = ch.player;
  const px = ox + p.x * cs;
  const py = oy + p.y * cs;
  const radius = lanternRadius(run) * cs;
  const grad = ctx.createRadialGradient(px, py, cs * 0.3, px, py, radius);
  grad.addColorStop(0, 'rgba(255,214,120,0.30)');
  grad.addColorStop(0.7, 'rgba(255,190,90,0.10)');
  grad.addColorStop(1, 'rgba(255,190,90,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px, py, radius, 0, Math.PI * 2); ctx.fill();
  const bob = p.moving ? Math.sin(t * 12) * cs * 0.035 : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(px, py + cs * 0.36, cs * 0.30, cs * 0.11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b5452e';
  ctx.beginPath();
  ctx.moveTo(px, py - cs * 0.40 + bob);
  ctx.quadraticCurveTo(px + cs * 0.33, py, px + cs * 0.27, py + cs * 0.36);
  ctx.lineTo(px - cs * 0.27, py + cs * 0.36);
  ctx.quadraticCurveTo(px - cs * 0.33, py, px, py - cs * 0.40 + bob);
  ctx.fill();
  ctx.fillStyle = '#f2c99a';
  ctx.beginPath(); ctx.arc(px, py - cs * 0.18 + bob, cs * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a4028';
  ctx.beginPath(); ctx.ellipse(px, py - cs * 0.32 + bob, cs * 0.30, cs * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  const lx = px + p.dirX * cs * 0.38;
  const ly = py + p.dirY * cs * 0.30 + cs * 0.08;
  ctx.fillStyle = '#3a2c18';
  roundRect(ctx, lx - cs * 0.11, ly - cs * 0.16, cs * 0.22, cs * 0.32, 3); ctx.fill();
  ctx.fillStyle = '#ffd97a';
  ctx.beginPath(); ctx.arc(lx, ly, cs * 0.085, 0, Math.PI * 2); ctx.fill();
  drawCompasses(ctx, run, px, py, cs);
}

function drawCompasses(ctx, run, px, py, cs) {
  const ch = run.chamber;
  const arrow = (tx, ty, color, label) => {
    const dx = tx - ch.player.x;
    const dy = ty - ch.player.y;
    const d = Math.hypot(dx, dy);
    if (d < 1.2) return;
    const ax = px + (dx / d) * cs * 0.85;
    const ay = py + (dy / d) * cs * 0.85;
    ctx.fillStyle = color;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.beginPath();
    ctx.moveTo(cs * 0.22, 0); ctx.lineTo(-cs * 0.14, -cs * 0.13); ctx.lineTo(-cs * 0.14, cs * 0.13);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    text(ctx, label, ax, ay - cs * 0.34, 11, color, 'center', '700');
  };
  if (hasTool(run, 'exit-compass')) arrow(ch.exit.x + 0.5, ch.exit.y + 0.5, '#ffd97a', 'EXIT');
  if (hasTool(run, 'seal-compass')) {
    const left = ch.seals.filter((s) => !s.taken);
    if (left.length) {
      const near = left.sort((a, b) =>
        (Math.abs(a.x - ch.player.x) + Math.abs(a.y - ch.player.y)) -
        (Math.abs(b.x - ch.player.x) + Math.abs(b.y - ch.player.y)))[0];
      arrow(near.x + 0.5, near.y + 0.5, '#ffe9a8', 'SEAL');
    }
  }
}

// The right panel: the map that fills as you go, the objective, and
// the run's counted depth — chambers, tools and feats.
function drawPanel(ctx, run, t) {
  const ch = run.chamber;
  ctx.fillStyle = '#0d1512';
  roundRect(ctx, PANEL_X, 82, 364, 614, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(232,180,74,0.5)';
  ctx.lineWidth = 2;
  roundRect(ctx, PANEL_X, 82, 364, 614, 14); ctx.stroke();
  if (!ch) return;
  text(ctx, '✦  MAP — fills as you explore', PANEL_X + 18, 108, 16, '#f5e6c4', 'left', '700');
  const share = Math.round((ch.explored.size / (ch.spec.w * ch.spec.h)) * 100);
  text(ctx, `${share}% mapped`, PANEL_X + 346, 108, 14, '#ffd97a', 'right', '700');
  const mapW = 328;
  const mapH = 250;
  const mcs = Math.min(mapW / ch.spec.w, mapH / ch.spec.h);
  const mox = PANEL_X + 18 + (mapW - mcs * ch.spec.w) / 2;
  const moy = 126 + (mapH - mcs * ch.spec.h) / 2;
  ctx.fillStyle = '#08100d';
  roundRect(ctx, PANEL_X + 14, 122, 336, 258, 10); ctx.fill();
  for (const cell of ch.maze.cells) {
    if (!ch.explored.has(`${cell.x},${cell.y}`)) continue;
    const x = mox + cell.x * mcs;
    const y = moy + cell.y * mcs;
    ctx.fillStyle = ch.spec.floor;
    ctx.fillRect(x, y, mcs, mcs);
    ctx.strokeStyle = ch.spec.accent;
    ctx.lineWidth = Math.max(1.2, mcs * 0.16);
    ctx.beginPath();
    if (cell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + mcs, y); }
    if (cell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + mcs); }
    if (cell.walls.s) { ctx.moveTo(x, y + mcs); ctx.lineTo(x + mcs, y + mcs); }
    if (cell.walls.e) { ctx.moveTo(x + mcs, y); ctx.lineTo(x + mcs, y + mcs); }
    ctx.stroke();
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(mox + (cx + 0.5) * mcs, moy + (cy + 0.5) * mcs, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const seal of ch.seals) if (!seal.taken && ch.explored.has(`${seal.x},${seal.y}`)) dot(seal.x, seal.y, '#ffd97a', 4);
  for (const key of ch.keys) if (!key.taken && ch.explored.has(`${key.x},${key.y}`)) dot(key.x, key.y, '#fff2c4', 3.5);
  dot(ch.exit.x, ch.exit.y, exitOpen(ch) ? '#7fe37a' : '#e4572e', 6);
  text(ctx, 'EXIT', mox + (ch.exit.x + 0.5) * mcs, moy + (ch.exit.y + 0.5) * mcs - 13, 11,
    exitOpen(ch) ? '#7fe37a' : '#ff9a7a', 'center', '700');
  const blink = Math.sin(t * 5) > -0.4;
  if (blink) dot(Math.floor(ch.player.x), Math.floor(ch.player.y), '#ffffff', 5);
  for (const w of ch.wardens) {
    if (ch.explored.has(`${w.cx},${w.cy}`)) dot(w.cx, w.cy, '#8a90ff', 4);
  }
  drawObjective(ctx, run);
}

function drawObjective(ctx, run) {
  const ch = run.chamber;
  let y = 404;
  text(ctx, `Chamber ${run.chamberIndex + 1} of 12 — ${ch.spec.name}`, PANEL_X + 18, y, 16, '#ffffff', 'left', '700');
  y += 26;
  const goal = exitOpen(ch)
    ? '☀ Every seal gathered — EXIT open. Run for the light!'
    : `☀ Gather ${ch.spec.seals} sun-seals (${ch.sealsHeld} held) to open EXIT.`;
  text(ctx, goal, PANEL_X + 18, y, 14.5, exitOpen(ch) ? '#7fe37a' : '#ffd97a');
  y += 24;
  const hazards = [];
  if (ch.spec.wardens) hazards.push(`🔔 ${ch.spec.wardens} warden${ch.spec.wardens > 1 ? 's' : ''} — a catch costs 12s oil`);
  if (ch.gates.some((g) => !g.open)) hazards.push('🗝 Brass gates need a key (stand beside one)');
  hazards.push('Torches refill oil — empty lantern ends the run');
  for (const h of hazards) { text(ctx, h, PANEL_X + 18, y, 13.5, '#c8d8cc'); y += 21; }
  y += 6;
  // Chamber progress pips.
  for (let i = 0; i < 12; i++) {
    const x = PANEL_X + 24 + i * 28;
    ctx.fillStyle = i < run.chambersEscaped ? '#7fe37a' : i === run.chamberIndex ? '#e8b44a' : '#2a3a32';
    ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}`, x, y + 1, 10, '#0d1512', 'center', '700');
  }
  y += 30;
  text(ctx, `Tools owned ${run.toolsOwned.size}/18      ★ Feats ${run.featsDone.size}/24`, PANEL_X + 18, y, 15, '#f5e6c4', 'left', '700');
  y += 24;
  const ownedNames = TOOLS.filter((tool) => run.toolsOwned.has(tool.id)).map((tool) => tool.name);
  text(ctx, ownedNames.length ? ownedNames.slice(0, 4).join(' · ') : 'No tools yet — the shop opens between chambers.',
    PANEL_X + 18, y, 12.5, '#9db8a8');
  y += 30;
  text(ctx, 'WASD / arrows — walk · Click corridor — pathfind', PANEL_X + 18, y, 13, '#c8d8cc');
  y += 21;
  text(ctx, 'P pause · H help · F feats · M mute · R restart chamber', PANEL_X + 18, y, 13, '#c8d8cc');
}

function backdrop(ctx, run, t) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0a1a16');
  grad.addColorStop(0.6, '#10241d');
  grad.addColorStop(1, '#08100d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Rain streaks over the drowned palace.
  ctx.strokeStyle = 'rgba(160,210,235,0.20)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 90; i++) {
    const x = (hash2(i, 7) * VIEW_W + t * 60) % VIEW_W;
    const y = (hash2(i, 13) * VIEW_H + t * 340) % VIEW_H;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 16); ctx.stroke();
  }
  // Palace silhouettes.
  ctx.fillStyle = 'rgba(6,14,11,0.85)';
  for (let i = 0; i < 7; i++) {
    const x = i * 190 + 20;
    const h = 90 + hash2(i, 3) * 90;
    ctx.fillRect(x, VIEW_H - h, 130, h);
    ctx.beginPath();
    ctx.moveTo(x - 14, VIEW_H - h);
    ctx.lineTo(x + 65, VIEW_H - h - 58);
    ctx.lineTo(x + 144, VIEW_H - h);
    ctx.closePath(); ctx.fill();
  }
  const glow = ctx.createRadialGradient(640, 300, 40, 640, 300, 520);
  glow.addColorStop(0, 'rgba(255,205,110,0.20)');
  glow.addColorStop(1, 'rgba(255,205,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function drawTitle(ctx, run, t) {
  backdrop(ctx, run, t);
  text(ctx, '🏮', 640, 118, 64, '#fff', 'center');
  text(ctx, GAME_TITLE, 640, 192, 54, '#f5e6c4', 'center', '700');
  text(ctx, 'The palace drowned in one night of rain. You are its lantern keeper —', 640, 240, 19, '#c8d8cc', 'center');
  text(ctx, 'gather the sun-seals, dodge the bell-wardens, and reach the Dawn Gate before your oil dies.', 640, 268, 19, '#c8d8cc', 'center');
  const cards = [
    ['12', 'named chambers', 'Gate of First Rain → Dawn Gate'],
    ['18', "keeper's tools", 'lenses, sandals, compasses, a gate pick'],
    ['24', 'feats', 'from First Sun-Seal to Dawn Keeper'],
  ];
  cards.forEach(([big, label, sub], i) => {
    const x = 250 + i * 270;
    ctx.fillStyle = 'rgba(13,21,18,0.88)';
    roundRect(ctx, x - 118, 306, 236, 132, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(232,180,74,0.65)'; ctx.lineWidth = 2;
    roundRect(ctx, x - 118, 306, 236, 132, 16); ctx.stroke();
    text(ctx, big, x, 352, 52, '#ffd97a', 'center', '700');
    text(ctx, label, x, 394, 18, '#ffffff', 'center', '700');
    text(ctx, sub, x, 418, 12.5, '#9db8a8', 'center');
  });
  const pulse = 0.75 + Math.sin(t * 3.4) * 0.25;
  ctx.fillStyle = `rgba(232,180,74,${pulse})`;
  roundRect(ctx, 470, 478, 340, 58, 29); ctx.fill();
  text(ctx, '▶  ENTER — light the lantern', 640, 508, 21, '#231806', 'center', '700');
  text(ctx, 'WASD / arrows walk · click a corridor to pathfind · H help · F feats · M mute', 640, 576, 15, '#c8d8cc', 'center');
  text(ctx, 'Every chamber: gather its sun-seals ☀ to open the EXIT, fill the map as you go, beat the oil.', 640, 604, 15, '#9db8a8', 'center');
}

// The between-chambers shop: all 18 tools on one screen, owned ones
// lit, prices in coins. Click a card or use arrows + Enter.
export const SHOP_GRID = { x: 70, y: 168, cols: 6, cw: 186, chh: 118, gap: 12 };
export function shopCardAt(sx, sy) {
  const { x, y, cols, cw, chh, gap } = SHOP_GRID;
  const col = Math.floor((sx - x) / (cw + gap));
  const row = Math.floor((sy - y) / (chh + gap));
  if (col < 0 || col >= cols || row < 0 || row >= 3) return -1;
  const cx = x + col * (cw + gap);
  const cy = y + row * (chh + gap);
  if (sx > cx + cw || sy > cy + chh) return -1;
  return row * cols + col;
}

function drawShop(ctx, run, ui) {
  backdrop(ctx, run, ui.t);
  const next = CHAMBERS[Math.min(run.chamberIndex + 1, 11)];
  text(ctx, `The Keeper's Shop — 18 tools`, 640, 62, 34, '#f5e6c4', 'center', '700');
  text(ctx, `Escaped ${run.chambersEscaped}/12 chambers · ${run.coins} coins · ★ ${run.score} · next: ${next.name}`,
    640, 100, 17, '#c8d8cc', 'center');
  text(ctx, 'Click a tool to buy it. Tools are kept for the whole run and change how you route.', 640, 128, 14.5, '#9db8a8', 'center');
  const { x, y, cols, cw, chh, gap } = SHOP_GRID;
  TOOLS.forEach((tool, i) => {
    const cx = x + (i % cols) * (cw + gap);
    const cy = y + Math.floor(i / cols) * (chh + gap);
    const owned = run.toolsOwned.has(tool.id);
    const afford = run.coins >= tool.cost;
    ctx.fillStyle = owned ? 'rgba(46,90,60,0.92)' : 'rgba(13,21,18,0.90)';
    roundRect(ctx, cx, cy, cw, chh, 12); ctx.fill();
    ctx.strokeStyle = ui.shopIndex === i ? '#ffd97a' : owned ? '#7fe37a' : 'rgba(157,184,168,0.45)';
    ctx.lineWidth = ui.shopIndex === i ? 3.5 : 1.6;
    roundRect(ctx, cx, cy, cw, chh, 12); ctx.stroke();
    text(ctx, tool.name, cx + cw / 2, cy + 24, 16.5, owned ? '#b8f2b0' : '#ffffff', 'center', '700');
    wrapText(ctx, tool.text, cx + cw / 2, cy + 52, cw - 20, 15, 13, '#c8d8cc');
    text(ctx, owned ? '✓ OWNED' : `${tool.cost} coins`,
      cx + cw / 2, cy + chh - 18, 16, owned ? '#7fe37a' : afford ? '#ffd97a' : '#e4572e', 'center', '700');
  });
  ctx.fillStyle = '#e8b44a';
  roundRect(ctx, 440, 592, 400, 56, 28); ctx.fill();
  text(ctx, `▶  ENTER — into ${next.name}`, 640, 621, 19, '#231806', 'center', '700');
}

function wrapText(ctx, str, cx, y, maxW, lineH, size, color) {
  ctx.font = `600 ${size}px Georgia, serif`;
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxW && line) { lines.push(line); line = word; }
    else line = line ? `${line} ${word}` : word;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => text(ctx, l, cx, y + i * lineH, size, color, 'center'));
}

function drawFeats(ctx, run, ui) {
  backdrop(ctx, run, ui.t);
  text(ctx, `★  Feats — ${run.featsDone.size} of 24 earned`, 640, 56, 34, '#f5e6c4', 'center', '700');
  FEATS.forEach((feat, i) => {
    const col = Math.floor(i / 12);
    const row = i % 12;
    const x = 90 + col * 590;
    const y = 104 + row * 44;
    const done = run.featsDone.has(feat.id);
    ctx.fillStyle = done ? 'rgba(46,90,60,0.85)' : 'rgba(13,21,18,0.82)';
    roundRect(ctx, x, y, 560, 38, 9); ctx.fill();
    text(ctx, done ? '★' : '·', x + 24, y + 20, 18, '#fff', 'center');
    text(ctx, feat.name, x + 48, y + 20, 16, done ? '#b8f2b0' : '#8fa89a', 'left', '700');
    text(ctx, feat.text, x + 548, y + 20, 13, done ? '#c8e8c0' : '#6f8578', 'right');
  });
  text(ctx, 'F or Esc — back', 640, 668, 16, '#c8d8cc', 'center');
}

function drawHelp(ctx, run, ui) {
  backdrop(ctx, run, ui.t);
  text(ctx, '🏮  How to keep the lantern', 640, 70, 36, '#f5e6c4', 'center', '700');
  const lines = [
    ['Goal', 'Escape all 12 chambers of the drowned kraton and reach the Dawn Gate.'],
    ['Sun-seals ☀', 'Each chamber hides seals in dead ends. Gather them all and the EXIT gate opens.'],
    ['Oil', 'Your lantern burns down in real time. Wall torches refill it; empty means the run ends.'],
    ['Wardens 🔔', 'Bell-wardens patrol and chase your light. A catch costs 12s of oil and sends you to the door.'],
    ['Brass gates 🗝', 'Locked gates block shortcuts. Find the key, stand beside the gate, and it opens.'],
    ['Map', 'The map on the right fills in as you explore. Seals, keys, wardens and the EXIT mark themselves.'],
    ['Tools', 'Coins buy 18 keeper tools between chambers — wider light, compasses, a gate pick, a second flame.'],
    ['Controls', 'WASD/arrows walk · click a corridor to pathfind · P pause · F feats · M mute · R restart chamber.'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 138 + i * 58;
    ctx.fillStyle = 'rgba(13,21,18,0.85)';
    roundRect(ctx, 170, y - 24, 940, 50, 11); ctx.fill();
    text(ctx, head, 200, y + 1, 18, '#ffd97a', 'left', '700');
    text(ctx, body, 392, y + 1, 15.5, '#e6efe8');
  });
  text(ctx, 'H or Esc — back', 640, 640, 16, '#c8d8cc', 'center');
}

function drawEnd(ctx, run, ui) {
  backdrop(ctx, run, ui.t);
  const won = run.screen === 'won';
  text(ctx, won ? '🌅' : '🕯', 640, 110, 72, '#fff', 'center');
  text(ctx, won ? 'The Dawn Gate Opens' : 'The Lantern Went Dark',
    640, 186, 48, won ? '#ffe9a8' : '#c8d8cc', 'center', '700');
  text(ctx, won
    ? 'Twelve chambers behind you, the rain stops. The kraton keeps its keeper.'
    : `The dark took the ${run.chamber ? run.chamber.spec.name : 'palace'} — but the map remembers you.`,
    640, 232, 18, '#c8d8cc', 'center');
  const rows = [
    ['Chambers escaped', `${run.chambersEscaped} / 12`],
    ['Run time', formatTime(run.totalTime)],
    ['Steps counted', `${run.totalSteps}`],
    ['Sun-seals gathered', `${run.sealsTotal}`],
    ['Tools owned', `${run.toolsOwned.size} / 18`],
    ['Feats earned', `${run.featsDone.size} / 24`],
    ['Coins left', `${run.coins}`],
    ['Final score', `${run.score}`],
  ];
  rows.forEach(([label, value], i) => {
    const col = Math.floor(i / 4);
    const row = i % 4;
    const x = 300 + col * 380;
    const y = 300 + row * 62;
    ctx.fillStyle = 'rgba(13,21,18,0.88)';
    roundRect(ctx, x - 170, y - 26, 340, 54, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(232,180,74,0.5)'; ctx.lineWidth = 1.6;
    roundRect(ctx, x - 170, y - 26, 340, 54, 12); ctx.stroke();
    text(ctx, label, x - 148, y + 1, 15, '#9db8a8');
    text(ctx, value, x + 148, y + 1, 20, '#ffffff', 'right', '700');
  });
  ctx.fillStyle = '#e8b44a';
  roundRect(ctx, 470, 576, 340, 56, 28); ctx.fill();
  text(ctx, '▶  ENTER — keep the lantern again', 640, 605, 18, '#231806', 'center', '700');
}

// Toasts for the moment something happens: a seal, a catch, a feat.
function drawToasts(ctx, ui) {
  let y = 96;
  for (const toast of ui.toasts) {
    const alpha = Math.min(1, toast.t / 0.5);
    ctx.globalAlpha = alpha;
    ctx.font = '700 17px Georgia, serif';
    const w = ctx.measureText(toast.text).width + 44;
    ctx.fillStyle = 'rgba(13,21,18,0.92)';
    roundRect(ctx, 640 - w / 2, y - 20, w, 40, 20); ctx.fill();
    ctx.strokeStyle = toast.color;
    ctx.lineWidth = 2;
    roundRect(ctx, 640 - w / 2, y - 20, w, 40, 20); ctx.stroke();
    text(ctx, toast.text, 640, y + 1, 17, '#ffffff', 'center', '700');
    ctx.globalAlpha = 1;
    y += 48;
  }
}

export function draw(ctx, run, ui) {
  ctx.fillStyle = '#08100d';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (run.screen === 'title') { drawTitle(ctx, run, ui.t); return; }
  if (run.screen === 'shop') { drawShop(ctx, run, ui); drawToasts(ctx, ui); return; }
  if (run.screen === 'feats') { drawFeats(ctx, run, ui); return; }
  if (run.screen === 'help') { drawHelp(ctx, run, ui); return; }
  if (run.screen === 'won' || run.screen === 'lost') { drawEnd(ctx, run, ui); return; }
  // play (and pause over it)
  drawMaze(ctx, run, ui.t);
  drawPanel(ctx, run, ui.t);
  drawTopBar(ctx, run);
  drawToasts(ctx, ui);
  if (ui.paused) {
    ctx.fillStyle = 'rgba(5,10,8,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, '⏸  Paused', 640, 320, 46, '#f5e6c4', 'center', '700');
    text(ctx, 'P or Enter — back to the corridors', 640, 376, 18, '#c8d8cc', 'center');
  }
}
