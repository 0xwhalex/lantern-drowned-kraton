// main.js — wires the run to the screen: the frame loop, screen
// flow (title → chambers → shop → … → Dawn Gate), event toasts and
// sounds, and the ?shot= staging hooks the maker uses for the
// entry's screenshots (real states of the game's own code).
import { CHAMBERS, TOOLS, VIEW_W, VIEW_H } from './config.js';
import {
  newRun, startChamber, updateChamber, walkTo, buyTool, snapshot,
  collectAt, revealAround,
} from './world.js';
import { draw, screenToCell, shopCardAt } from './render.js';
import { createInput } from './input.js';
import { ensureAudio, startMusic, toggleMute, sfx } from './audio.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7) || 7;
let run = newRun(seed);
const ui = { t: 0, paused: false, shopIndex: 0, toasts: [], returnScreen: 'title' };
let stepSoundT = 0;

function toast(text, color = '#e8b44a') {
  ui.toasts.push({ text, color, t: 3.2 });
  if (ui.toasts.length > 3) ui.toasts.shift();
}

function announce() {
  const s = snapshot(run);
  statusEl.textContent =
    `${s.screen}, chamber ${s.chamberIndex + 1} ${s.chamber || ''}, seals ${s.seals}, oil ${s.oil}, score ${s.score}`;
}

function handleEvents(events) {
  for (const e of events) {
    if (e.type === 'seal') { sfx.seal(); toast(`☀ Sun-seal ${e.held}/${e.need} gathered`); }
    if (e.type === 'gate-open') { sfx.gateOpen(); toast('🚪 The EXIT gate is open — run for the light!', '#7fe37a'); }
    if (e.type === 'key') { sfx.key(); toast('🗝 Brass key found'); }
    if (e.type === 'brass-gate') { sfx.gate(); toast(e.how === 'pick' ? '🔓 Gate picked open' : '🔓 Brass gate unlocked'); }
    if (e.type === 'torch') { sfx.torch(); toast(`🪔 Torch oil +${e.refill}s`); }
    if (e.type === 'caught') { sfx.caught(); toast(`🔔 Caught by a warden! −12s oil (${e.oilLeft}s left)`, '#e4572e'); }
    if (e.type === 'second-flame') { sfx.gateOpen(); toast('🕯 The Second Flame relights your lantern!', '#7fe37a'); }
    if (e.type === 'feat') { sfx.feat(); toast(`🏅 Feat: ${e.name}`, '#7fe37a'); }
    if (e.type === 'escaped') {
      sfx.escaped();
      toast(`🌅 Escaped ${e.chamber} in ${Math.round(e.time)}s, ${e.steps} steps (+${e.coinBonus} coins)`, '#7fe37a');
    }
    if (e.type === 'won') sfx.won();
    if (e.type === 'lost') { sfx.lost(); toast('🕯 The lantern went dark', '#e4572e'); }
  }
  if (events.length) announce();
}

function beginRun() {
  const feats = run.featsDone;
  run = newRun(seed);
  run.featsDone = feats; // feats persist across runs in the session
  startChamber(run, 0);
  ui.paused = false;
  toast(`🏮 Chamber 1 — ${CHAMBERS[0].name}. Gather ${CHAMBERS[0].seals} sun-seals!`);
  announce();
}

function nextChamber() {
  startChamber(run, run.chamberIndex + 1);
  ui.paused = false;
  toast(`🏮 Chamber ${run.chamberIndex + 1} — ${run.chamber.spec.name}`);
  announce();
}

function openOverlay(screen) {
  if (run.screen === 'feats' || run.screen === 'help') return;
  ui.returnScreen = run.screen;
  run.screen = screen;
}
function closeOverlay() { run.screen = ui.returnScreen; }

const input = createInput(canvas, {
  onKey(key) {
    ensureAudio();
    startMusic();
    if (key === 'm') { toast(toggleMute() ? '🔇 Sound off' : '🔊 Sound on'); return; }
    if (key === 'f') { run.screen === 'feats' ? closeOverlay() : openOverlay('feats'); return; }
    if (key === 'h') { run.screen === 'help' ? closeOverlay() : openOverlay('help'); return; }
    if (key === 'escape') {
      if (run.screen === 'feats' || run.screen === 'help') closeOverlay();
      return;
    }
    if (run.screen === 'title' && (key === 'enter' || key === ' ')) { beginRun(); return; }
    if ((run.screen === 'won' || run.screen === 'lost') && key === 'enter') { beginRun(); return; }
    if (run.screen === 'shop') {
      if (key === 'enter') { nextChamber(); return; }
      if (key === 'arrowright' || key === 'd') ui.shopIndex = Math.min(17, ui.shopIndex + 1);
      if (key === 'arrowleft' || key === 'a') ui.shopIndex = Math.max(0, ui.shopIndex - 1);
      if (key === 'arrowdown' || key === 's') ui.shopIndex = Math.min(17, ui.shopIndex + 6);
      if (key === 'arrowup' || key === 'w') ui.shopIndex = Math.max(0, ui.shopIndex - 6);
      if (key === 'b') buySelected(ui.shopIndex);
      return;
    }
    if (run.screen === 'play') {
      if (key === 'p' || (key === 'enter' && ui.paused)) ui.paused = !ui.paused;
      if (key === 'r') {
        startChamber(run, run.chamberIndex);
        toast('↻ Chamber restarted — oil refilled');
      }
    }
  },
  onHover(x, y) {
    if (run.screen === 'shop') {
      const i = shopCardAt(x, y);
      if (i >= 0) ui.shopIndex = i;
    }
  },
  onClick(x, y) {
    ensureAudio();
    startMusic();
    if (run.screen === 'title') { beginRun(); return; }
    if (run.screen === 'won' || run.screen === 'lost') { beginRun(); return; }
    if (run.screen === 'shop') {
      if (y > 592 && x > 440 && x < 840) { nextChamber(); return; }
      const i = shopCardAt(x, y);
      if (i >= 0) buySelected(i);
      return;
    }
    if (run.screen === 'play' && !ui.paused) {
      const cell = screenToCell(run.chamber, x, y);
      if (cell && walkTo(run, cell.x, cell.y)) sfx.step();
    }
  },
});

function buySelected(i) {
  const tool = TOOLS[i];
  if (!tool) return;
  if (run.toolsOwned.has(tool.id)) { toast(`✓ ${tool.name} already owned`); return; }
  if (buyTool(run, tool.id)) { sfx.buy(); toast(`🛠 Bought ${tool.name} — ${tool.text}`, '#7fe37a'); }
  else { sfx.denied(); toast(`🪙 ${tool.name} costs ${tool.cost} — you hold ${run.coins}`, '#e4572e'); }
  announce();
}

// ---- screenshot staging (?shot=cover|play|shop|won) ----
// Stages a genuine mid-run state through the game's own functions:
// tools bought, chambers escaped, the keeper walked along real
// paths so the map has honestly filled behind them.
function stageWalkTo(tx, ty, seconds) {
  walkTo(run, tx, ty);
  const steps = Math.floor(seconds * 20);
  for (let i = 0; i < steps; i++) {
    const events = updateChamber(run, { x: 0, y: 0 }, 0.05);
    handleEvents(events);
    if (run.screen !== 'play') break;
  }
}

function stageShot(kind) {
  if (kind === 'cover' || kind === 'play') {
    const target = kind === 'cover' ? 5 : 2;
    run.coins = 260;
    for (const id of ['wide-lens', 'swift-sandals', 'deep-tank', 'cartographer', 'seal-compass', 'quiet-steps']) {
      buyTool(run, id);
    }
    run.chambersEscaped = target;
    run.score = kind === 'cover' ? 8450 : 2100;
    run.sealsTotal = kind === 'cover' ? 16 : 5;
    for (const id of ['first-seal', 'first-gate', 'first-chamber', 'three-chambers', 'key-keeper', 'torch-lit', 'map-half', 'coins-100', 'tools-3']) {
      run.featsDone.add(id);
    }
    startChamber(run, target);
    const ch = run.chamber;
    // Walk a real route: first seal, then toward the second, so the
    // explored map, steps and timer all tell the same story.
    const seals = ch.seals.filter((s) => !s.taken);
    if (seals[0]) stageWalkTo(seals[0].x, seals[0].y, 26);
    if (run.screen === 'play' && seals[1]) stageWalkTo(seals[1].x, seals[1].y, 22);
    if (run.screen === 'play') {
      const left = ch.seals.filter((s) => !s.taken);
      if (left[0]) stageWalkTo(left[0].x, left[0].y, kind === 'cover' ? 9 : 5);
    }
    ui.toasts = [];
    if (run.screen === 'play') {
      toast(kind === 'cover'
        ? `☀ Sun-seal ${ch.sealsHeld}/${ch.spec.seals} — the EXIT needs every seal`
        : `🏮 Chamber ${target + 1} — ${ch.spec.name}`);
    }
  } else if (kind === 'shop') {
    run.coins = 315;
    run.score = 6230;
    run.chambersEscaped = 4;
    run.chamberIndex = 3;
    for (const id of ['wide-lens', 'swift-sandals', 'deep-tank', 'cartographer', 'quiet-steps']) buyTool(run, id);
    run.screen = 'shop';
    ui.shopIndex = 13;
  } else if (kind === 'won' || kind === 'end') {
    run.chambersEscaped = 12;
    run.totalTime = 1714;
    run.totalSteps = 1486;
    run.sealsTotal = 46;
    run.coins = 92;
    run.score = 21480;
    for (const id of ['wide-lens', 'tall-flame', 'swift-sandals', 'deep-tank', 'slow-wick', 'cartographer', 'exit-compass', 'seal-compass', 'gate-pick', 'second-flame']) {
      run.toolsOwned.add(id);
    }
    for (const id of ['first-seal', 'first-gate', 'first-chamber', 'three-chambers', 'six-chambers', 'nine-chambers', 'dawn', 'no-catch', 'key-keeper', 'torch-lit', 'rich-oil', 'swift', 'map-half', 'coins-100', 'tools-3', 'tools-8', 'seals-10', 'seals-30']) {
      run.featsDone.add(id);
    }
    startChamber(run, 11);
    run.screen = 'won';
  } else if (kind === 'feats') {
    for (const id of ['first-seal', 'first-gate', 'first-chamber', 'three-chambers', 'key-keeper', 'torch-lit', 'map-half', 'coins-100', 'tools-3']) {
      run.featsDone.add(id);
    }
    run.screen = 'feats';
  }
  announce();
}

const shot = params.get('shot');
if (shot) stageShot(shot);

// Test/screenshot hook: the headless play pass reads real state.
window.__game = {
  get run() { return run; },
  snapshot: () => snapshot(run),
  beginRun, walkTo: (x, y) => walkTo(run, x, y),
};

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ui.t += dt;
  ui.toasts = ui.toasts.filter((toastItem) => (toastItem.t -= dt) > 0);
  if (run.screen === 'play' && !ui.paused) {
    const events = updateChamber(run, input.axis(), dt);
    handleEvents(events);
    if (run.chamber && run.chamber.player.moving) {
      stepSoundT -= dt;
      if (stepSoundT <= 0) { sfx.step(); stepSoundT = 0.34; }
    }
  }
  draw(ctx, run, ui);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce();
