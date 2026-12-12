// shots.mjs — the maker's screenshots + headless play pass.
// Serves game/ on localhost, stages real states with the ?shot=
// hooks, captures them in headless Chrome at 1280x720, then plays
// with real keyboard/mouse input and reports console errors, page
// errors and every network request it sees.
// Run: node shottool/shots.mjs   (serves game/ itself on port 8141)
import { createRequire } from 'node:module';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, statSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const puppeteer = require('/home/hatch/workspace/makefun/best-racing-game-20261202-2000/shottool/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js');

const CHROME = '/home/hatch/.cache/puppeteer/chrome/linux-158.0.8127.91/chrome-linux64/chrome';
const PORT = 8141;
const BASE = `http://localhost:${PORT}`;
const ROOT = new URL('../game/', import.meta.url).pathname;
const OUT = new URL('../screenshots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer(async (req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const fp = path.join(ROOT, url === '/' ? 'index.html' : url.replace(/^\//, ''));
  if (!fp.startsWith(ROOT) || !existsSync(fp) || !statSync(fp).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] ?? 'application/octet-stream' });
  res.end(await readFile(fp));
});
await new Promise((r) => server.listen(PORT, r));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const problems = [];

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'shell',
  args: ['--no-sandbox', '--disable-gpu', '--window-size=1280,720'],
});

async function newPage() {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`));
  page.on('request', (req) => {
    const url = req.url();
    if (!url.startsWith(BASE) && !url.startsWith('data:')) problems.push(`external request: ${url}`);
  });
  return page;
}

const snap = (page) => page.evaluate(() => window.__game.snapshot());

// ---- 4 staged screenshots (real renders of the game's own code) ----
const shots = [
  ['cover', '1-cover.jpg'],
  ['play', '2-play.jpg'],
  ['shop', '3-shop.jpg'],
  ['won', '4-dawn.jpg'],
];
for (const [kind, file] of shots) {
  const page = await newPage();
  await page.goto(`${BASE}/?shot=${kind}&seed=7`, { waitUntil: 'networkidle0' });
  await sleep(1100);
  const el = await page.$('#game');
  await el.screenshot({ path: `${OUT}${file}`, type: 'jpeg', quality: 88 });
  const state = await snap(page);
  const size = statSync(`${OUT}${file}`).size;
  console.log(`${file}: ${size} bytes ${JSON.stringify(state)}`);
  if (size > 262144) problems.push(`screenshot over 256 KiB: ${file} ${size} bytes`);
  await page.close();
}

// ---- real-input play pass: title -> chamber, walk, click-path ----
const page = await newPage();
await page.goto(`${BASE}/?seed=7`, { waitUntil: 'networkidle0' });
await sleep(600);
let s = await snap(page);
console.log('title:', JSON.stringify(s));
if (s.screen !== 'title') problems.push('expected title screen');

await page.keyboard.press('Enter');
await sleep(400);
s = await snap(page);
console.log('chamber 1:', JSON.stringify(s));
if (s.screen !== 'play') problems.push('Enter did not start chamber 1');

const before = await page.evaluate(() => {
  const p = window.__game.run.chamber.player;
  return { x: p.x, y: p.y, steps: window.__game.run.chamber.steps };
});
// Hold D then W — real keys, whatever the maze allows.
await page.keyboard.down('KeyD');
await sleep(1200);
await page.keyboard.up('KeyD');
await page.keyboard.down('KeyW');
await sleep(1200);
await page.keyboard.up('KeyW');
const afterKeys = await page.evaluate(() => {
  const p = window.__game.run.chamber.player;
  return { x: p.x, y: p.y, steps: window.__game.run.chamber.steps };
});
console.log('after WASD:', JSON.stringify(afterKeys));
if (afterKeys.steps <= before.steps) problems.push('WASD did not move the keeper');

// Click-path: click the first sun-seal's cell on the canvas and let
// the keeper pathfind there in real time.
const sealClick = await page.evaluate(() => {
  const g = window.__game;
  const ch = g.run.chamber;
  const seal = ch.seals.find((x) => !x.taken);
  const boxW = 848;
  const boxH = 614;
  const cs = Math.min(boxW / ch.spec.w, boxH / ch.spec.h);
  const ox = 24 + (boxW - cs * ch.spec.w) / 2;
  const oy = 82 + (boxH - cs * ch.spec.h) / 2;
  return { x: ox + (seal.x + 0.5) * cs, y: oy + (seal.y + 0.5) * cs, seal };
});
console.log('clicking seal at', JSON.stringify(sealClick));
await page.mouse.click(sealClick.x, sealClick.y);
let sealGot = false;
for (let i = 0; i < 40; i++) {
  await sleep(1000);
  s = await snap(page);
  if (s.seals && !s.seals.startsWith('0/')) { sealGot = true; break; }
  if (s.screen !== 'play') break;
}
console.log('after click-path:', JSON.stringify(s));
if (!sealGot) problems.push('click-path did not reach a sun-seal');
else console.log('SEAL REACHED by click-path in the browser play pass');

// Help + feats overlays, pause.
await page.keyboard.press('KeyH');
await sleep(300);
s = await snap(page);
if (s.screen !== 'help') problems.push(`H did not open help (${s.screen})`);
await page.keyboard.press('Escape');
await sleep(200);
await page.keyboard.press('KeyF');
await sleep(300);
s = await snap(page);
if (s.screen !== 'feats') problems.push(`F did not open feats (${s.screen})`);
await page.keyboard.press('Escape');
await sleep(200);
s = await snap(page);
if (s.screen !== 'play') problems.push(`Esc did not return to play (${s.screen})`);
await page.close();

await browser.close();
server.close();

console.log(problems.length === 0
  ? 'PLAY PASS: zero console/page errors, zero external requests'
  : `PROBLEMS (${problems.length}):\n` + problems.join('\n'));
process.exit(problems.length === 0 ? 0 : 1);
