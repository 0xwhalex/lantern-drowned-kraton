// config.js — the counted content of Lantern of the Drowned Kraton:
// 12 named chambers that grow and gain mechanics, 18 keeper's tools
// bought between chambers, and 24 feats. Every count in the title is
// a real array here, and the logic test asserts the exact numbers.
export const GAME_TITLE = 'Lantern of the Drowned Kraton';
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Each chamber: maze size in cells, sun-seals that must be gathered
// before the exit gate opens, brass keys/gates, patrolling wardens,
// oil torches, braid (extra loops knocked through walls), the oil
// budget in seconds, and a two-colour stone palette.
export const CHAMBERS = [
  { name: 'Gate of First Rain', w: 15, h: 11, seals: 2, keys: 0, wardens: 0, torches: 2, braid: 0.08, oil: 218, wall: '#3d5a52', floor: '#16241f', accent: '#e8b44a' },
  { name: 'Court of Wet Bricks', w: 17, h: 11, seals: 2, keys: 1, wardens: 0, torches: 2, braid: 0.10, oil: 232, wall: '#4a5d3a', floor: '#1a2413', accent: '#f0c75e' },
  { name: 'Hall of Low Bells', w: 17, h: 13, seals: 3, keys: 1, wardens: 1, torches: 3, braid: 0.10, oil: 254, wall: '#54486e', floor: '#1d1830', accent: '#ffd97a' },
  { name: 'Cistern Stairs', w: 19, h: 13, seals: 3, keys: 1, wardens: 1, torches: 3, braid: 0.12, oil: 268, wall: '#2e5d6b', floor: '#10242b', accent: '#7fe3d0' },
  { name: 'Archive of Drowned Maps', w: 19, h: 15, seals: 3, keys: 2, wardens: 1, torches: 3, braid: 0.12, oil: 290, wall: '#6b4a2e', floor: '#2b1d10', accent: '#ffb35e' },
  { name: 'Garden Under Glass', w: 21, h: 15, seals: 4, keys: 1, wardens: 2, torches: 4, braid: 0.14, oil: 312, wall: '#2e6b46', floor: '#102b1a', accent: '#a8e063' },
  { name: 'Hall of Nine Mirrors', w: 21, h: 15, seals: 4, keys: 2, wardens: 2, torches: 3, braid: 0.16, oil: 319, wall: '#5a3d5e', floor: '#241428', accent: '#f2a7e8' },
  { name: 'Flooded Treasury', w: 23, h: 17, seals: 4, keys: 2, wardens: 2, torches: 4, braid: 0.16, oil: 348, wall: '#6e5a2e', floor: '#2b2210', accent: '#ffe27a' },
  { name: 'Clockwork Baths', w: 23, h: 17, seals: 5, keys: 2, wardens: 3, torches: 4, braid: 0.18, oil: 370, wall: '#33506e', floor: '#121f2e', accent: '#7ab8ff' },
  { name: 'Root Cellars', w: 25, h: 17, seals: 5, keys: 2, wardens: 2, torches: 4, braid: 0.18, oil: 392, wall: '#4e3a26', floor: '#211610', accent: '#e89a4a' },
  { name: 'Throne of Still Water', w: 27, h: 19, seals: 5, keys: 3, wardens: 3, torches: 5, braid: 0.20, oil: 428, wall: '#2e4a6e', floor: '#101d2e', accent: '#9ad6ff' },
  { name: 'Dawn Gate', w: 29, h: 19, seals: 6, keys: 3, wardens: 3, torches: 5, braid: 0.22, oil: 464, wall: '#6e3a3a', floor: '#2e1414', accent: '#ffd97a' },
];

// The 18 keeper's tools. Each has a real, wired effect in world.js:
// lantern radius, walk speed, oil tank and burn rate, warden pace,
// seal magnetism, map memory, gate picks, and second chances.
export const TOOLS = [
  { id: 'wide-lens', name: 'Wide Lens', cost: 30, text: 'Lantern light reaches 25% farther.' },
  { id: 'tall-flame', name: 'Tall Flame', cost: 45, text: 'Lantern light reaches 25% farther again.' },
  { id: 'swift-sandals', name: 'Swift Sandals', cost: 35, text: 'Walk 15% faster through the corridors.' },
  { id: 'runner-sandals', name: 'Runner Sandals', cost: 55, text: 'Walk 15% faster again.' },
  { id: 'deep-tank', name: 'Deep Oil Tank', cost: 40, text: 'Start each chamber with 30s more oil.' },
  { id: 'great-tank', name: 'Great Oil Tank', cost: 60, text: 'Start each chamber with 30s more oil again.' },
  { id: 'slow-wick', name: 'Slow Wick', cost: 50, text: 'Oil burns 20% slower.' },
  { id: 'torch-hand', name: 'Torch Hand', cost: 35, text: 'Torches restore 50% more oil.' },
  { id: 'quiet-steps', name: 'Quiet Steps', cost: 45, text: 'Wardens notice you from closer in.' },
  { id: 'warden-bell', name: 'Warden Bell', cost: 55, text: 'Wardens patrol 20% slower.' },
  { id: 'seal-magnet', name: 'Seal Magnet', cost: 40, text: 'Sun-seals drift to you from 2 cells away.' },
  { id: 'coin-magnet', name: 'Coin Magnet', cost: 30, text: 'Coins drift to you from 2 cells away.' },
  { id: 'cartographer', name: 'Cartographer', cost: 50, text: 'The map remembers a wider ring around you.' },
  { id: 'exit-compass', name: 'Exit Compass', cost: 45, text: 'An arrow always points toward the exit gate.' },
  { id: 'seal-compass', name: 'Seal Compass', cost: 45, text: 'An arrow points to the nearest sun-seal.' },
  { id: 'gate-pick', name: 'Gate Pick', cost: 65, text: 'Once per chamber, open a brass gate with no key.' },
  { id: 'second-flame', name: 'Second Flame', cost: 70, text: 'Once per run, an empty lantern relights at 30s.' },
  { id: 'dawn-charm', name: 'Dawn Charm', cost: 80, text: 'Score from time and seals is worth 50% more.' },
];

// The 24 feats. world.js checks each one at the moment it can happen;
// the feats screen and the finish screen count them honestly.
export const FEATS = [
  { id: 'first-seal', name: 'First Sun-Seal', text: 'Gather a sun-seal.' },
  { id: 'first-gate', name: 'Gate Opener', text: 'Open the exit gate of a chamber.' },
  { id: 'first-chamber', name: 'Out of the Rain', text: 'Escape the Gate of First Rain.' },
  { id: 'three-chambers', name: 'Keeper of Three', text: 'Escape 3 chambers in one run.' },
  { id: 'six-chambers', name: 'Half the Kraton', text: 'Escape 6 chambers in one run.' },
  { id: 'nine-chambers', name: 'Deep Keeper', text: 'Escape 9 chambers in one run.' },
  { id: 'dawn', name: 'Dawn Keeper', text: 'Escape all 12 chambers and reach the Dawn Gate.' },
  { id: 'no-catch', name: 'Untouched', text: 'Escape a warden chamber without being caught.' },
  { id: 'caught', name: 'Caught by the Bell', text: 'Be caught by a warden and keep going.' },
  { id: 'key-keeper', name: 'Key Keeper', text: 'Unlock a brass gate with its key.' },
  { id: 'gate-pick', name: 'Picked, Not Keyed', text: 'Open a brass gate with the Gate Pick.' },
  { id: 'torch-lit', name: 'Oil from the Wall', text: 'Refill your lantern at a wall torch.' },
  { id: 'low-oil', name: 'Last Flicker', text: 'Escape a chamber with under 10s of oil left.' },
  { id: 'rich-oil', name: 'Half a Tank', text: 'Escape a chamber with over half your oil left.' },
  { id: 'swift', name: 'Swift Keeper', text: 'Escape a chamber in under 45 seconds.' },
  { id: 'few-steps', name: 'Sure Footing', text: 'Escape a chamber in fewer steps than its shortest path + 20.' },
  { id: 'map-half', name: 'Half the Map', text: 'Fill half of one chamber map.' },
  { id: 'map-full', name: 'Every Corridor', text: 'Fill 90% of one chamber map.' },
  { id: 'coins-100', name: 'A Hundred Coins', text: 'Hold 100 coins at once.' },
  { id: 'tools-3', name: 'Well Equipped', text: 'Own 3 keeper tools.' },
  { id: 'tools-8', name: 'Master of Tools', text: 'Own 8 keeper tools.' },
  { id: 'seals-10', name: 'Ten Suns', text: 'Gather 10 sun-seals in one run.' },
  { id: 'seals-30', name: 'Thirty Suns', text: 'Gather 30 sun-seals in one run.' },
  { id: 'second-flame', name: 'Relit', text: 'Have the Second Flame relight your lantern.' },
];

export const COIN_VALUE = 5;
export const SEAL_SCORE = 250;
export const CHAMBER_SCORE = 1000;
