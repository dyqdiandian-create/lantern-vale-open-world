// Lantern Vale — The Cartographer's Route
// An original open-world game: cross a whole vale on foot or by cart, follow the
// old lantern route between five landmarks, gather star shards on the way, and
// relight every beacon before the vale goes dark. Pure canvas, no assets, no network.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';

let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

// ---------- deterministic random ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry(20261226);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
const TAU = Math.PI * 2;

// ---------- the world ----------
const WORLD = { w: 3600, h: 2600 };
// The river: a sine spine running north to south, with two bridges.
const riverX = (y) => 1750 + Math.sin(y * 0.0016) * 420 + Math.sin(y * 0.004) * 90;
const BRIDGES = [620, 1880];

// Five landmarks, joined by the lantern route the player must walk.
const LANDMARKS = [
  { id: 'market', name: 'Ember Market', x: 620, y: 2050, kind: 'market',
    task: 'Take the first lantern from the market keeper.', hue: '#ffb454' },
  { id: 'windmill', name: 'Old Windmill', x: 980, y: 1180, kind: 'windmill',
    task: 'Climb the mill hill and light its beacon.', hue: '#ffd97a' },
  { id: 'shrine', name: 'River Shrine', x: 2050, y: 640, kind: 'shrine',
    task: 'Cross the north bridge and ring the shrine bell.', hue: '#8fe3ff' },
  { id: 'observatory', name: 'Star Observatory', x: 3050, y: 520, kind: 'observatory',
    task: 'Chart the vale from the observatory dome.', hue: '#c9a7ff' },
  { id: 'lighthouse', name: 'Vale Lighthouse', x: 2980, y: 2080, kind: 'lighthouse',
    task: 'Light the great lamp and finish the route.', hue: '#ff8f7a' },
];
// The route is a polyline through the landmarks, drawn as a worn dirt road.
const ROUTE = [
  [420, 2280], [620, 2050], [760, 1680], [980, 1180], [1240, 900],
  [1560, 700], [1880, 620], [2050, 640], [2480, 560], [3050, 520],
  [3120, 980], [3060, 1520], [2980, 2080], [2620, 2320],
];

// Villages: clusters of houses with roofs, chimneys and warm windows.
const VILLAGES = [
  { x: 620, y: 2050, n: 9, r: 230 }, { x: 1150, y: 1750, n: 6, r: 170 },
  { x: 2350, y: 1300, n: 7, r: 190 }, { x: 2920, y: 1850, n: 5, r: 150 },
  { x: 760, y: 560, n: 5, r: 150 },
];
const houses = [];
for (const v of VILLAGES) {
  for (let i = 0; i < v.n; i++) {
    const a = rng() * TAU, d = 130 + rng() * v.r;
    houses.push({
      x: v.x + Math.cos(a) * d, y: v.y + Math.sin(a) * d * 0.72,
      w: 54 + rng() * 34, h: 40 + rng() * 22, rot: (rng() - 0.5) * 0.5,
      roof: ['#b5563c', '#8f4a56', '#c97b4a', '#6e7f8c', '#a35d43'][Math.floor(rng() * 5)],
      wall: ['#f2e3c6', '#e8d3ae', '#f6ecd8', '#dfc9a3'][Math.floor(rng() * 4)],
      seed: rng(),
    });
  }
}

// Forests, meadows and rocks, scattered but kept off the road and river.
function nearRoute(x, y, pad) {
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, ay] = ROUTE[i], [bx, by] = ROUTE[i + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = clamp(((x - ax) * dx + (y - ay) * dy) / len2, 0, 1);
    if (dist(x, y, ax + dx * t, ay + dy * t) < pad) return true;
  }
  return false;
}
const trees = [], rocks = [], flowers = [], tufts = [];
for (let i = 0; i < 620; i++) {
  const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (WORLD.h - 120);
  if (Math.abs(x - riverX(y)) < 95 || nearRoute(x, y, 72)) continue;
  if (LANDMARKS.some(l => dist(x, y, l.x, l.y) < 185)) continue;
  if (houses.some(h => dist(x, y, h.x, h.y) < 78)) continue;
  trees.push({ x, y, s: 0.55 + rng() * 0.62, pine: rng() < 0.45, seed: rng() });
}
for (let i = 0; i < 130; i++) {
  const x = 60 + rng() * (WORLD.w - 120), y = 60 + rng() * (WORLD.h - 120);
  if (Math.abs(x - riverX(y)) < 80 || nearRoute(x, y, 44)) continue;
  rocks.push({ x, y, s: 8 + rng() * 22, seed: rng() });
}
for (let i = 0; i < 1400; i++) {
  const x = rng() * WORLD.w, y = rng() * WORLD.h;
  if (Math.abs(x - riverX(y)) < 70) continue;
  flowers.push({ x, y, c: ['#ffd97a', '#ff9db0', '#ffffff', '#c9a7ff', '#ffb454'][Math.floor(rng() * 5)], seed: rng() });
}
for (let i = 0; i < 1100; i++) {
  tufts.push({ x: rng() * WORLD.w, y: rng() * WORLD.h, seed: rng() });
}
// Terrain patches give the ground its patchwork of meadow, field and moor.
const patches = [];
for (let i = 0; i < 90; i++) {
  patches.push({
    x: rng() * WORLD.w, y: rng() * WORLD.h, r: 180 + rng() * 420,
    c: ['#7fae56', '#8fbc60', '#6f9e4e', '#a8c46a', '#95b45e', '#c2b06a'][Math.floor(rng() * 6)],
    seed: rng(),
  });
}
// Star shards: optional collectibles sprinkled off the beaten path.
const shards = [];
for (let i = 0; i < 24; i++) {
  let x, y, tries = 0;
  do { x = 120 + rng() * (WORLD.w - 240); y = 120 + rng() * (WORLD.h - 240); tries++; }
  while ((Math.abs(x - riverX(y)) < 90 || nearRoute(x, y, 70)) && tries < 40);
  shards.push({ x, y, got: false, seed: rng() });
}
// Villagers who wander their village and greet the cartographer.
const npcs = [];
const NPC_LINES = [
  'The lanterns went out one by one, friend.',
  'Mind the river — the bridges are east and north.',
  'A cart is faster than boots, if you ask me.',
  'Star shards hum when the dome is near.',
  'You carry the light well, cartographer.',
];
for (let i = 0; i < 14; i++) {
  const v = VILLAGES[i % VILLAGES.length];
  npcs.push({
    x: v.x + (rng() - 0.5) * 260, y: v.y + (rng() - 0.5) * 180,
    hx: v.x, hy: v.y, a: rng() * TAU, t: rng() * 9, seed: rng(),
    coat: ['#c95d4a', '#4a7fc9', '#5da85d', '#c9a44a', '#8a5dc9'][i % 5],
    line: NPC_LINES[i % NPC_LINES.length],
  });
}

// ---------- game state ----------
const player = {
  x: 420, y: 2280, vx: 0, vy: 0, dir: 1, walk: 0, moving: false,
  stamina: 1, riding: false, cartA: 0,
};
const cart = { x: 492, y: 2246, a: -0.4 };
const game = {
  mode: SHOT ? 'play' : 'title', // title | play | done
  lit: LANDMARKS.map(() => false),
  next: 0, shards: 0, time: 0, dayT: 0.32, toast: '', toastT: 0,
  startedAt: 0, finishedIn: 0, talk: '', talkT: 0, celebrate: 0,
};
const cam = { x: player.x, y: player.y, zoom: 1 };
const keys = new Set();
let clickTarget = null;

if (SHOT === 'market') { player.x = 556; player.y = 2146; cart.x = 486; cart.y = 2204; game.lit[0] = true; game.next = 1; game.dayT = 0.4; }
if (SHOT === 'route') { player.x = 1420; player.y = 820; cart.x = 1330; cart.y = 880; game.lit[0] = game.lit[1] = true; game.next = 2; game.shards = 7; game.dayT = 0.55; }
if (SHOT === 'dusk') { player.x = 2880; player.y = 1960; game.lit = [true, true, true, true, false]; game.next = 4; game.shards = 15; game.dayT = 0.82; }
if (SHOT === 'done') { player.x = 2980; player.y = 2160; game.lit = [true, true, true, true, true]; game.next = 5; game.shards = 19; game.mode = 'done'; game.finishedIn = 642; game.dayT = 0.9; }
cam.x = player.x; cam.y = player.y;

function toast(msg) { game.toast = msg; game.toastT = 4.2; statusEl.textContent = msg; }

// ---------- sound: tiny WebAudio chimes, no files ----------
let audio = null;
function ensureAudio() {
  if (audio || SHOT) return;
  try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { audio = null; }
}
function tone(freq, dur = 0.18, type = 'sine', gain = 0.08, when = 0) {
  if (!audio) return;
  const t = audio.currentTime + when;
  const o = audio.createOscillator(), g = audio.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  shard: () => { tone(1318, 0.16); tone(1760, 0.22, 'sine', 0.06, 0.07); },
  beacon: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.09, i * 0.12)),
  step: () => tone(90 + Math.random() * 30, 0.05, 'triangle', 0.015),
  bell: () => { tone(880, 1.1, 'sine', 0.1); tone(1320, 0.8, 'sine', 0.04, 0.02); },
  win: () => [523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.7, 'triangle', 0.09, i * 0.16)),
};

// ---------- input ----------
window.addEventListener('keydown', (e) => {
  ensureAudio();
  keys.add(e.key.toLowerCase());
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(e.key.toLowerCase())) e.preventDefault();
  if (game.mode === 'title' && (e.key === 'Enter' || e.key === ' ')) startGame();
  else if (game.mode === 'done' && e.key.toLowerCase() === 'r') location.reload();
  else if (game.mode === 'play' && e.key.toLowerCase() === 'e') interact();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (game.mode === 'title') { startGame(); return; }
  if (game.mode !== 'play') return;
  clickTarget = { x: cam.x + (e.clientX - W / 2) / cam.zoom, y: cam.y + (e.clientY - H / 2) / cam.zoom };
});
function startGame() {
  game.mode = 'play'; game.startedAt = performance.now();
  toast('Follow the lantern route. First stop: Ember Market, north-east.');
  tone(659, 0.3, 'triangle', 0.07); tone(880, 0.4, 'triangle', 0.07, 0.12);
}
function interact() {
  // Mount or leave the cart when standing beside it.
  if (!player.riding && dist(player.x, player.y, cart.x, cart.y) < 64) {
    player.riding = true; toast('You climb onto the cart. It rolls faster than boots — steer with WASD.');
    tone(392, 0.2, 'triangle', 0.06); return;
  }
  if (player.riding) {
    player.riding = false;
    player.x = cart.x + 34; player.y = cart.y + 20;
    toast('You hop down. The cart waits where you left it.'); return;
  }
  const near = npcs.find(n => dist(player.x, player.y, n.x, n.y) < 58);
  if (near) { game.talk = near.line; game.talkT = 3.6; tone(740, 0.12, 'sine', 0.04); }
}

// ---------- simulation ----------
function solidAt(x, y) {
  // River blocks crossing except at the two bridges.
  if (Math.abs(x - riverX(y)) < 62 && !BRIDGES.some(b => Math.abs(y - b) < 46)) return true;
  for (const h of houses) if (Math.abs(x - h.x) < h.w * 0.52 && Math.abs(y - h.y) < h.h * 0.62) return true;
  for (const l of LANDMARKS) if (dist(x, y, l.x, l.y) < 34) return true;
  return false;
}
let stepT = 0;
function update(dt) {
  game.time += dt;
  game.dayT = (game.dayT + dt / 420) % 1; // a full day in seven minutes
  if (game.toastT > 0) game.toastT -= dt;
  if (game.talkT > 0) game.talkT -= dt;
  if (game.celebrate > 0) game.celebrate -= dt;

  for (const n of npcs) {
    n.t -= dt;
    if (n.t <= 0) { n.a = rng() * TAU; n.t = 2 + rng() * 4; }
    const nx = n.x + Math.cos(n.a) * 26 * dt, ny = n.y + Math.sin(n.a) * 26 * dt;
    if (dist(nx, ny, n.hx, n.hy) < 210 && !solidAt(nx, ny)) { n.x = nx; n.y = ny; }
    else n.a += Math.PI;
  }
  if (game.mode !== 'play') return;

  let ix = 0, iy = 0;
  if (keys.has('a') || keys.has('arrowleft')) ix -= 1;
  if (keys.has('d') || keys.has('arrowright')) ix += 1;
  if (keys.has('w') || keys.has('arrowup')) iy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) iy += 1;
  if (ix || iy) clickTarget = null;
  else if (clickTarget) {
    const dx = clickTarget.x - player.x, dy = clickTarget.y - player.y;
    if (Math.hypot(dx, dy) < 14) clickTarget = null;
    else { ix = dx / Math.hypot(dx, dy); iy = dy / Math.hypot(dx, dy); }
  }
  const sprint = (keys.has('shift')) && player.stamina > 0.02 && !player.riding;
  if (sprint && (ix || iy)) player.stamina = Math.max(0, player.stamina - dt * 0.32);
  else player.stamina = Math.min(1, player.stamina + dt * 0.18);
  const speed = player.riding ? 335 : sprint ? 262 : 178;
  const m = Math.hypot(ix, iy) || 1;
  const tx = (ix / m) * speed, ty = (iy / m) * speed;
  const ease = player.riding ? 2.2 : 9;
  player.vx = lerp(player.vx, ix || iy ? tx : 0, Math.min(1, ease * dt));
  player.vy = lerp(player.vy, ix || iy ? ty : 0, Math.min(1, ease * dt));
  const nx = clamp(player.x + player.vx * dt, 40, WORLD.w - 40);
  const ny = clamp(player.y + player.vy * dt, 40, WORLD.h - 40);
  if (!solidAt(nx, player.y)) player.x = nx; else player.vx = 0;
  if (!solidAt(player.x, ny)) player.y = ny; else player.vy = 0;
  player.moving = Math.hypot(player.vx, player.vy) > 24;
  if (player.moving) {
    player.walk += dt * Math.hypot(player.vx, player.vy) * 0.045;
    if (Math.abs(player.vx) > 8) player.dir = Math.sign(player.vx);
    stepT -= dt;
    if (stepT <= 0 && !player.riding) { sfx.step(); stepT = sprint ? 0.24 : 0.34; }
  }
  if (player.riding) {
    cart.x = player.x; cart.y = player.y;
    if (player.moving) cart.a = Math.atan2(player.vy, player.vx);
  }

  // Star shards
  for (const s of shards) {
    if (!s.got && dist(player.x, player.y, s.x, s.y) < 34) {
      s.got = true; game.shards++; sfx.shard();
      toast(`Star shard gathered (${game.shards} of ${shards.length}).`);
    }
  }
  // Lighting the next beacon on the route
  const target = LANDMARKS[game.next];
  if (target && dist(player.x, player.y, target.x, target.y) < 86) {
    game.lit[game.next] = true; game.next++;
    game.celebrate = 2.4;
    if (target.kind === 'shrine') sfx.bell(); else sfx.beacon();
    if (game.next >= LANDMARKS.length) {
      game.mode = 'done';
      game.finishedIn = Math.max(1, Math.round((performance.now() - game.startedAt) / 1000));
      sfx.win();
      toast('The vale is lit again.');
    } else {
      toast(`${target.name} is lit. Next: ${LANDMARKS[game.next].name}.`);
    }
  }
  // Camera follows with a soft lag and looks toward travel.
  const lookX = player.x + player.vx * 0.35, lookY = player.y + player.vy * 0.35;
  cam.x = lerp(cam.x, lookX, Math.min(1, 3.2 * dt));
  cam.y = lerp(cam.y, lookY, Math.min(1, 3.2 * dt));
  cam.zoom = lerp(cam.zoom, player.riding ? 0.82 : 1, Math.min(1, 2 * dt));
}

// ---------- rendering ----------
function daylight() {
  // 0 = deep night, 1 = midday; dayT 0.25 dawn, 0.5 noon, 0.78 dusk.
  const s = Math.sin((game.dayT - 0.25) / 0.53 * Math.PI);
  return clamp(s, 0, 1);
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawGround(vx, vy, vw, vh) {
  const g = ctx.createLinearGradient(vx, vy, vx + vw, vy + vh);
  g.addColorStop(0, '#86b45c'); g.addColorStop(0.55, '#7cab54'); g.addColorStop(1, '#8fba63');
  ctx.fillStyle = g; ctx.fillRect(vx - 40, vy - 40, vw + 80, vh + 80);
  for (const p of patches) {
    if (p.x + p.r < vx || p.x - p.r > vx + vw || p.y + p.r < vy || p.y - p.r > vy + vh) continue;
    ctx.globalAlpha = 0.32; ctx.fillStyle = p.c;
    ctx.beginPath();
    for (let i = 0; i <= 9; i++) {
      const a = i / 9 * TAU, r = p.r * (0.72 + 0.28 * Math.sin(a * 3 + p.seed * 20));
      const px = p.x + Math.cos(a) * r, py = p.y + Math.sin(a) * r * 0.72;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.fill(); ctx.globalAlpha = 1;
  }
  ctx.strokeStyle = 'rgba(70,110,50,0.5)'; ctx.lineWidth = 2;
  for (const t of tufts) {
    if (t.x < vx || t.x > vx + vw || t.y < vy || t.y > vy + vh) continue;
    const sway = Math.sin(game.time * 1.6 + t.seed * 30) * 2;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y); ctx.lineTo(t.x - 3 + sway, t.y - 9);
    ctx.moveTo(t.x + 3, t.y); ctx.lineTo(t.x + 5 + sway, t.y - 8);
    ctx.stroke();
  }
  for (const f of flowers) {
    if (f.x < vx || f.x > vx + vw || f.y < vy || f.y > vy + vh) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath(); ctx.arc(f.x, f.y, 1.1, 0, TAU); ctx.fill();
  }
}
function drawRiver(vy, vh) {
  const y0 = Math.max(0, vy - 60), y1 = Math.min(WORLD.h, vy + vh + 60);
  for (const [width, color] of [[150, '#c9b183'], [126, '#4f93b8'], [104, '#5fa8c9']]) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let y = y0; y <= y1; y += 36) {
      const x = riverX(y);
      y === y0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Moving sparkle lines on the water.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const y = y0 + ((i * 173 + game.time * 46) % Math.max(1, y1 - y0));
    const x = riverX(y) + Math.sin(i * 7.3) * 34;
    ctx.beginPath(); ctx.moveTo(x - 16, y); ctx.lineTo(x + 16, y); ctx.stroke();
  }
  // Wooden bridges where the route crosses.
  for (const by of BRIDGES) {
    if (by < vy - 120 || by > vy + vh + 120) continue;
    const bx = riverX(by);
    ctx.save(); ctx.translate(bx, by);
    ctx.fillStyle = '#8a6844'; rr(-118, -34, 236, 68, 10); ctx.fill();
    ctx.fillStyle = '#a67c52';
    for (let i = -5; i <= 5; i++) ctx.fillRect(i * 21 - 8, -30, 16, 60);
    ctx.fillStyle = '#6e5233';
    ctx.fillRect(-118, -40, 236, 9); ctx.fillRect(-118, 31, 236, 9);
    for (let i = -5; i <= 5; i++) { ctx.fillRect(i * 21 - 3, -44, 6, 14); ctx.fillRect(i * 21 - 3, 30, 6, 14); }
    ctx.restore();
  }
}
function drawRoad() {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [width, color] of [[46, '#c8ab7c'], [36, '#d9bf92'], [30, '#e3cb9f']]) {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath();
    ROUTE.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.stroke();
  }
  // Lantern posts along the route; they glow once their stretch is lit.
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const [ax, ay] = ROUTE[i], [bx, by] = ROUTE[i + 1];
    const len = dist(ax, ay, bx, by), steps = Math.floor(len / 150);
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1), x = lerp(ax, bx, t), y = lerp(ay, by, t);
      const side = (s % 2 ? 1 : -1) * 30;
      const ang = Math.atan2(by - ay, bx - ax) + Math.PI / 2;
      drawLanternPost(x + Math.cos(ang) * side, y + Math.sin(ang) * side, game.next > i - 1);
    }
  }
}
function drawLanternPost(x, y, lit) {
  ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 34); ctx.lineTo(x + 12, y - 34); ctx.stroke();
  const flick = 0.85 + Math.sin(game.time * 9 + x) * 0.15;
  if (lit) {
    const g = ctx.createRadialGradient(x + 12, y - 24, 2, x + 12, y - 24, 52 * flick);
    g.addColorStop(0, 'rgba(255,196,96,0.55)'); g.addColorStop(1, 'rgba(255,196,96,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + 12, y - 24, 52 * flick, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = lit ? '#ffcf7d' : '#9aa3a8';
  rr(x + 5, y - 32, 14, 17, 3); ctx.fill();
  ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; rr(x + 5, y - 32, 14, 17, 3); ctx.stroke();
}
function drawHouse(h) {
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.rot);
  ctx.fillStyle = 'rgba(40,60,30,0.25)';
  ctx.beginPath(); ctx.ellipse(6, h.h * 0.55, h.w * 0.62, 14, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = h.wall; rr(-h.w / 2, -h.h / 2, h.w, h.h, 4); ctx.fill();
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(-h.w / 2 - 8, -h.h / 2 + 4); ctx.lineTo(0, -h.h / 2 - h.h * 0.62);
  ctx.lineTo(h.w / 2 + 8, -h.h / 2 + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(-h.w / 2 - 8, -h.h / 2 + 4); ctx.lineTo(0, -h.h / 2 - h.h * 0.62);
  ctx.lineTo(0, -h.h / 2 + 4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7a5a3d'; ctx.fillRect(h.w * 0.22, -h.h / 2 - h.h * 0.5, 9, 18);
  if (h.seed > 0.4) { // chimney smoke
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 3; i++) {
      const t = (game.time * 0.35 + h.seed + i / 3) % 1;
      ctx.globalAlpha = 0.5 * (1 - t);
      ctx.beginPath(); ctx.arc(h.w * 0.22 + 5 + t * 16, -h.h / 2 - h.h * 0.5 - t * 34, 4 + t * 8, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  const warm = daylight() < 0.55;
  ctx.fillStyle = warm ? '#ffd97a' : '#7d99a8';
  ctx.fillRect(-h.w * 0.32, -6, 11, 13); ctx.fillRect(h.w * 0.18, -6, 11, 13);
  ctx.fillStyle = '#6e4f33'; rr(-7, h.h / 2 - 24, 14, 24, 5); ctx.fill();
  ctx.restore();
}
function drawTree(t) {
  const s = t.s, sway = Math.sin(game.time * 1.1 + t.seed * 24) * 2.2;
  ctx.fillStyle = 'rgba(40,60,30,0.22)';
  ctx.beginPath(); ctx.ellipse(t.x + 8 * s, t.y + 4, 26 * s, 9 * s, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6e4f33'; ctx.fillRect(t.x - 3 * s, t.y - 16 * s, 6 * s, 18 * s);
  if (t.pine) {
    const greens = ['#2f6b46', '#387a50', '#438a5b'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      const wdt = (46 - i * 11) * s, top = t.y - (52 + i * 26) * s;
      ctx.beginPath();
      ctx.moveTo(t.x - wdt / 2 + sway * i * 0.4, top + 34 * s);
      ctx.lineTo(t.x + sway * (i + 1) * 0.4, top);
      ctx.lineTo(t.x + wdt / 2 + sway * i * 0.4, top + 34 * s);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const blobs = [[0, -46, 30], [-24, -30, 21], [24, -30, 22], [0, -26, 24]];
    const greens = ['#4d8f43', '#5da24e', '#6cb45a', '#579a4a'];
    blobs.forEach(([dx, dy, r], i) => {
      ctx.fillStyle = greens[i];
      ctx.beginPath(); ctx.arc(t.x + dx * s + sway, t.y + dy * s, r * s, 0, TAU); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,240,170,0.35)';
    ctx.beginPath(); ctx.arc(t.x - 10 * s + sway, t.y - 56 * s, 13 * s, 0, TAU); ctx.fill();
    if (t.seed > 0.72) {
      ctx.fillStyle = '#e4574d';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(t.x + Math.sin(t.seed * 90 + i * 2.4) * 24 * s + sway, t.y - 38 * s + Math.cos(i * 3.1) * 14 * s, 3.2 * s, 0, TAU);
        ctx.fill();
      }
    }
  }
}

function beaconGlow(x, y, lit, hue, big = 1) {
  const flick = 0.9 + Math.sin(game.time * 7 + x * 0.1) * 0.1;
  const r = (lit ? 150 : 54) * big * flick;
  const g = ctx.createRadialGradient(x, y, 2, x, y, r);
  g.addColorStop(0, lit ? 'rgba(255,214,130,0.65)' : 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,214,130,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  if (lit) {
    ctx.fillStyle = 'rgba(255,226,160,0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y); ctx.lineTo(x - 26 * big, y - 210 * big); ctx.lineTo(x + 26 * big, y - 210 * big);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = lit ? '#ffe9b0' : '#cfd6da';
  ctx.beginPath(); ctx.arc(x, y, 9 * big, 0, TAU); ctx.fill();
  ctx.strokeStyle = hue; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 13 * big, 0, TAU); ctx.stroke();
}
function drawLandmark(l, idx) {
  const lit = game.lit[idx];
  ctx.save(); ctx.translate(l.x, l.y);
  ctx.fillStyle = 'rgba(40,60,30,0.25)';
  ctx.beginPath(); ctx.ellipse(10, 26, 74, 18, 0, 0, TAU); ctx.fill();
  if (l.kind === 'market') {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.5, sx = Math.cos(a) * 72, sy = Math.sin(a) * 46;
      ctx.fillStyle = '#8a6844'; ctx.fillRect(sx - 30, sy - 4, 60, 30);
      ctx.fillStyle = ['#e4574d', '#f2a541', '#4a9e8f', '#7a6fd0', '#e47fb0'][i];
      ctx.beginPath();
      ctx.moveTo(sx - 38, sy - 4); ctx.lineTo(sx, sy - 42); ctx.lineTo(sx + 38, sy - 4);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let s = -2; s <= 2; s += 2) {
        ctx.beginPath();
        ctx.moveTo(sx + s * 13 - 6, sy - 4 - (2 - Math.abs(s)) * 8);
        ctx.lineTo(sx + s * 13, sy - 42 + Math.abs(s) * 10);
        ctx.lineTo(sx + s * 13 + 6, sy - 4 - (2 - Math.abs(s)) * 8);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd97a';
      for (let b = 0; b < 4; b++) { ctx.beginPath(); ctx.arc(sx - 20 + b * 13, sy + 12, 5, 0, TAU); ctx.fill(); }
    }
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 20); ctx.lineTo(0, -74); ctx.stroke();
    beaconGlow(0, -84, lit, l.hue);
  } else if (l.kind === 'windmill') {
    ctx.fillStyle = '#e9dcc0';
    ctx.beginPath();
    ctx.moveTo(-38, 30); ctx.lineTo(-24, -96); ctx.lineTo(24, -96); ctx.lineTo(38, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5563c';
    ctx.beginPath(); ctx.moveTo(-32, -94); ctx.lineTo(0, -136); ctx.lineTo(32, -94); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e4f33'; rr(-10, -6, 20, 36, 7); ctx.fill();
    ctx.fillStyle = daylight() < 0.55 ? '#ffd97a' : '#7d99a8';
    ctx.fillRect(-7, -76, 14, 16);
    const rot = game.time * (lit ? 0.9 : 0.25);
    ctx.save(); ctx.translate(0, -104); ctx.rotate(rot);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f4ead2';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(13, -18); ctx.lineTo(13, -92); ctx.lineTo(-4, -92);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#a98c63'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.restore();
    beaconGlow(0, -148, lit, l.hue, 0.85);
  } else if (l.kind === 'shrine') {
    ctx.fillStyle = '#9db3ad'; rr(-64, 8, 128, 22, 6); ctx.fill();
    ctx.fillStyle = '#b8c9c2'; rr(-52, -8, 104, 18, 6); ctx.fill();
    for (const px of [-44, 44]) { ctx.fillStyle = '#c94f42'; ctx.fillRect(px - 7, -92, 14, 86); }
    ctx.fillStyle = '#a83e34';
    ctx.beginPath();
    ctx.moveTo(-84, -88); ctx.quadraticCurveTo(0, -126, 84, -88);
    ctx.lineTo(70, -76); ctx.quadraticCurveTo(0, -104, -70, -76);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6844'; ctx.fillRect(-58, -78, 116, 9);
    const swing = Math.sin(game.time * 1.8) * (lit ? 0.16 : 0.04);
    ctx.save(); ctx.translate(0, -72); ctx.rotate(swing);
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 16); ctx.stroke();
    ctx.fillStyle = '#d9a441';
    ctx.beginPath();
    ctx.moveTo(-17, 46); ctx.quadraticCurveTo(-19, 18, 0, 14);
    ctx.quadraticCurveTo(19, 18, 17, 46); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b9822e'; ctx.fillRect(-19, 44, 38, 7);
    ctx.restore();
    beaconGlow(0, -118, lit, l.hue, 0.9);
  } else if (l.kind === 'observatory') {
    ctx.fillStyle = '#cfd6e4';
    ctx.beginPath();
    ctx.moveTo(-46, 30); ctx.lineTo(-38, -58); ctx.lineTo(38, -58); ctx.lineTo(46, 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5a6b8c';
    ctx.beginPath(); ctx.arc(0, -58, 46, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.arc(-16, -76, 20, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.translate(14, -86); ctx.rotate(-0.62);
    ctx.fillStyle = '#e8b34b'; rr(0, -8, 86, 16, 7); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; rr(66, -11, 22, 22, 5); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#44546e'; rr(-11, -16, 22, 46, 8); ctx.fill();
    ctx.fillStyle = daylight() < 0.55 ? '#ffd97a' : '#8fb6c9';
    ctx.fillRect(-30, -42, 13, 15); ctx.fillRect(18, -42, 13, 15);
    beaconGlow(0, -122, lit, l.hue, 0.9);
  } else if (l.kind === 'lighthouse') {
    for (let i = 0; i < 5; i++) {
      const wdt = 64 - i * 7, y = 30 - i * 42;
      ctx.fillStyle = i % 2 ? '#e4574d' : '#f6efe2';
      ctx.beginPath();
      ctx.moveTo(-wdt / 2, y); ctx.lineTo(-wdt / 2 + 3, y - 42);
      ctx.lineTo(wdt / 2 - 3, y - 42); ctx.lineTo(wdt / 2, y);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#44546e'; rr(-24, -206, 48, 28, 5); ctx.fill();
    ctx.fillStyle = '#33415a';
    ctx.beginPath(); ctx.moveTo(-30, -204); ctx.lineTo(0, -232); ctx.lineTo(30, -204); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6e4f33'; rr(-10, -2, 20, 34, 7); ctx.fill();
    if (lit) {
      const a = game.time * 0.55;
      for (const s of [0, Math.PI]) {
        const g = ctx.createRadialGradient(0, -192, 4, Math.cos(a + s) * 330, -192 + Math.sin(a + s) * 90, 60);
        g.addColorStop(0, 'rgba(255,232,170,0.5)'); g.addColorStop(1, 'rgba(255,232,170,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -192);
        ctx.lineTo(Math.cos(a + s) * 360, -192 + Math.sin(a + s) * 96 - 44);
        ctx.lineTo(Math.cos(a + s) * 360, -192 + Math.sin(a + s) * 96 + 44);
        ctx.closePath(); ctx.fill();
      }
    }
    beaconGlow(0, -192, lit, l.hue, 1.15);
  }
  ctx.restore();
  // Name plate, readable from the road.
  ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
  const tw = ctx.measureText(l.name).width + 26;
  ctx.fillStyle = 'rgba(24,32,44,0.72)'; rr(l.x - tw / 2, l.y + 44, tw, 27, 13); ctx.fill();
  ctx.fillStyle = lit ? '#ffe9b0' : '#eef3f6';
  ctx.fillText((lit ? '✦ ' : '') + l.name, l.x, l.y + 63);
}
function drawShard(s) {
  const bob = Math.sin(game.time * 2.6 + s.seed * 20) * 5;
  const g = ctx.createRadialGradient(s.x, s.y + bob, 1, s.x, s.y + bob, 30);
  g.addColorStop(0, 'rgba(190,220,255,0.65)'); g.addColorStop(1, 'rgba(190,220,255,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y + bob, 30, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(s.x, s.y + bob); ctx.rotate(game.time * 1.4 + s.seed * 9);
  ctx.fillStyle = '#bfe0ff';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 5 : 13, a = i / 8 * TAU;
    i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawPerson(x, y, dir, walk, coat, hat, lantern) {
  const bob = Math.abs(Math.sin(walk)) * 3;
  ctx.fillStyle = 'rgba(40,60,30,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, 15, 5.5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#4a3a2c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const swing = Math.sin(walk) * 9;
  ctx.beginPath();
  ctx.moveTo(x, y + 2); ctx.lineTo(x + swing * dir, y + 16);
  ctx.moveTo(x, y + 2); ctx.lineTo(x - swing * dir, y + 16);
  ctx.stroke();
  ctx.fillStyle = coat; rr(x - 10, y - 22 - bob, 20, 27, 8); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; rr(x - 10, y - 22 - bob, 8, 27, 8); ctx.fill();
  ctx.strokeStyle = coat; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 16 - bob); ctx.lineTo(x - 14, y - 2 - bob + swing * 0.5);
  ctx.moveTo(x + 8, y - 16 - bob); ctx.lineTo(x + 15 * dir, y - 4 - bob - swing * 0.4);
  ctx.stroke();
  ctx.fillStyle = '#f0c297';
  ctx.beginPath(); ctx.arc(x, y - 32 - bob, 10, 0, TAU); ctx.fill();
  ctx.fillStyle = hat;
  ctx.beginPath(); ctx.ellipse(x, y - 39 - bob, 15, 4.6, 0, 0, TAU); ctx.fill();
  rr(x - 9, y - 52 - bob, 18, 14, 6); ctx.fill();
  ctx.fillStyle = '#33415a';
  ctx.beginPath(); ctx.arc(x + 4 * dir, y - 32 - bob, 1.7, 0, TAU); ctx.fill();
  if (lantern) {
    const lx = x + 19 * dir, ly = y - 2 - bob + Math.sin(game.time * 5) * 2;
    const g = ctx.createRadialGradient(lx, ly, 1, lx, ly, 58);
    g.addColorStop(0, 'rgba(255,205,110,0.6)'); g.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(lx, ly, 58, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffcf7d'; rr(lx - 6, ly - 8, 12, 15, 3); ctx.fill();
    ctx.strokeStyle = '#4a3826'; ctx.lineWidth = 2; rr(lx - 6, ly - 8, 12, 15, 3); ctx.stroke();
  }
}
function drawCart() {
  ctx.save(); ctx.translate(cart.x, cart.y); ctx.rotate(cart.a);
  ctx.fillStyle = 'rgba(40,60,30,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 16, 52, 13, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#6e4f33'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(34, -10); ctx.lineTo(66, -16); ctx.moveTo(34, 12); ctx.lineTo(66, 18); ctx.stroke();
  ctx.fillStyle = '#a67c52'; rr(-42, -24, 80, 48, 8); ctx.fill();
  ctx.fillStyle = '#8a6844';
  for (let i = 0; i < 4; i++) ctx.fillRect(-38, -20 + i * 12, 72, 3);
  ctx.fillStyle = '#c94f42'; rr(-36, -30, 30, 22, 6); ctx.fill();
  ctx.fillStyle = '#e8b34b'; rr(-2, -32, 28, 24, 6); ctx.fill();
  ctx.fillStyle = '#4a9e8f'; ctx.beginPath(); ctx.arc(-22, 12, 13, 0, TAU); ctx.fill();
  for (const wy of [-28, 28]) {
    ctx.save(); ctx.translate(-6, wy);
    ctx.rotate(player.riding ? game.time * 6 : 0.6);
    ctx.strokeStyle = '#5d4630'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * TAU;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
  if (!player.riding && game.mode === 'play' && dist(player.x, player.y, cart.x, cart.y) < 90) {
    ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(24,32,44,0.78)'; rr(cart.x - 86, cart.y - 74, 172, 27, 13); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.fillText('Press E to ride the cart', cart.x, cart.y - 55);
  }
}

function drawSkyOverlay() {
  const day = daylight();
  if (day < 0.98) {
    const dusk = clamp(1 - Math.abs(day - 0.35) * 2.4, 0, 1);
    ctx.fillStyle = `rgba(255,140,70,${0.16 * dusk})`; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = `rgba(16,24,58,${0.52 * (1 - day)})`; ctx.fillRect(0, 0, W, H);
    if (day < 0.45) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 90; i++) {
        const sx = (i * 197.3) % W, sy = (i * 113.7) % (H * 0.7);
        ctx.globalAlpha = (0.45 - day) * (0.5 + 0.5 * Math.sin(game.time * 2 + i));
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }
  // Drifting cloud shadows.
  ctx.fillStyle = 'rgba(30,50,40,0.10)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 520 + game.time * 14) % (W + 520)) - 260;
    const cy = (i * 211) % H;
    ctx.beginPath(); ctx.ellipse(cx, cy, 190, 52, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx + 90, cy + 18, 130, 40, 0, 0, TAU); ctx.fill();
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
  v.addColorStop(0, 'rgba(10,16,28,0)'); v.addColorStop(1, 'rgba(10,16,28,0.34)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
}
function compassWord(dx, dy) {
  const words = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  return words[Math.round(((Math.atan2(dy, dx) / TAU) + 1) * 8) % 8];
}
function drawHUD() {
  ctx.save(); ctx.textAlign = 'left';
  // Quest card
  ctx.fillStyle = 'rgba(20,28,42,0.78)'; rr(18, 18, 352, 104, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.5)'; ctx.lineWidth = 1.5; rr(18, 18, 352, 104, 16); ctx.stroke();
  ctx.fillStyle = '#ffd97a'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('THE CARTOGRAPHER’S ROUTE', 36, 44);
  ctx.fillStyle = '#f4efe2'; ctx.font = '600 19px Georgia, serif';
  const target = LANDMARKS[game.next];
  if (target) {
    ctx.fillText(`Light ${target.name}`, 36, 72);
    ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#c9d4de';
    const d = Math.round(dist(player.x, player.y, target.x, target.y) / 10);
    ctx.fillText(`${target.task}`, 36, 94);
    ctx.fillText(`${d} m ${compassWord(target.x - player.x, target.y - player.y)} · beacon ${game.next + 1} of 5`, 36, 114);
  } else {
    ctx.fillText('Every beacon is lit. The vale shines.', 36, 72);
  }
  // Beacon pips + shards + stamina
  LANDMARKS.forEach((l, i) => {
    ctx.beginPath(); ctx.arc(44 + i * 30, 146, 10, 0, TAU);
    ctx.fillStyle = game.lit[i] ? '#ffd97a' : 'rgba(255,255,255,0.18)'; ctx.fill();
    ctx.strokeStyle = l.hue; ctx.lineWidth = 2; ctx.stroke();
  });
  ctx.fillStyle = '#dbe9ff'; ctx.font = '700 16px Georgia, serif';
  ctx.fillText(`✦ ${game.shards} / ${shards.length} star shards`, 212, 152);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(18, 168, 150, 9, 5); ctx.fill();
  ctx.fillStyle = player.riding ? '#8fe3ff' : '#a8d86a';
  rr(18, 168, 150 * (player.riding ? 1 : player.stamina), 9, 5); ctx.fill();
  ctx.fillStyle = 'rgba(244,239,226,0.85)'; ctx.font = '13px Georgia, serif';
  ctx.fillText(player.riding ? 'riding the cart — E to hop down' : 'stamina — hold Shift to run', 18, 194);
  ctx.fillText('WASD / arrows / click to travel · E talk & cart', 18, H - 20);

  // Minimap: the whole vale, route, river and beacons.
  const mw = 218, mh = 158, mx = W - mw - 18, my = 18;
  ctx.fillStyle = '#22382c'; rr(mx, my, mw, mh, 14); ctx.fill();
  ctx.fillStyle = 'rgba(20,28,42,0.35)'; rr(mx, my, mw, mh, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,122,0.5)'; rr(mx, my, mw, mh, 14); ctx.stroke();
  const px = (x) => mx + 10 + (x / WORLD.w) * (mw - 20);
  const py = (y) => my + 10 + (y / WORLD.h) * (mh - 20);
  ctx.strokeStyle = '#5fa8c9'; ctx.lineWidth = 4; ctx.beginPath();
  for (let y = 0; y <= WORLD.h; y += 120) {
    const X = px(riverX(y)), Y = py(y);
    y ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
  }
  ctx.stroke();
  ctx.strokeStyle = '#e3cb9f'; ctx.lineWidth = 2.5; ctx.beginPath();
  ROUTE.forEach(([x, y], i) => i ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y)));
  ctx.stroke();
  LANDMARKS.forEach((l, i) => {
    ctx.beginPath(); ctx.arc(px(l.x), py(l.y), i === game.next ? 6 + Math.sin(game.time * 5) * 1.6 : 4.5, 0, TAU);
    ctx.fillStyle = game.lit[i] ? '#ffd97a' : l.hue; ctx.fill();
    ctx.strokeStyle = '#16202e'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px(player.x), py(player.y), 4.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#16202e'; ctx.stroke();
  ctx.fillStyle = '#ffd97a'; ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('LANTERN VALE', mx + mw / 2, my + mh - 8);

  // Direction arrow toward the next beacon, at the screen edge of travel.
  if (target && game.mode === 'play') {
    const a = Math.atan2(target.y - player.y, target.x - player.x);
    const ax = W / 2 + Math.cos(a) * 120, ay = 92 + Math.sin(a) * 34;
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,217,122,0.92)';
    ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-4, 0); ctx.lineTo(-10, 9);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  if (game.toastT > 0 && game.toast) {
    ctx.font = '600 18px Georgia, serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(game.toast).width + 44;
    ctx.globalAlpha = clamp(game.toastT, 0, 1);
    ctx.fillStyle = 'rgba(20,28,42,0.85)'; rr(W / 2 - tw / 2, H - 86, tw, 42, 21); ctx.fill();
    ctx.fillStyle = '#ffe9b0'; ctx.fillText(game.toast, W / 2, H - 59);
    ctx.globalAlpha = 1;
  }
  if (game.talkT > 0 && game.talk) {
    ctx.font = 'italic 16px Georgia, serif'; ctx.textAlign = 'center';
    const tw = ctx.measureText(game.talk).width + 40;
    ctx.fillStyle = 'rgba(250,246,234,0.94)'; rr(W / 2 - tw / 2, H - 140, tw, 38, 16); ctx.fill();
    ctx.fillStyle = '#33415a'; ctx.fillText('“' + game.talk + '”', W / 2, H - 116);
  }
  ctx.restore();
}
function drawTitle() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(13,21,38,0.25)'); g.addColorStop(1, 'rgba(13,21,38,0.78)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd97a'; ctx.font = '700 21px Georgia, serif';
  ctx.fillText('✦  AN OPEN-WORLD TALE  ✦', W / 2, H * 0.24);
  ctx.fillStyle = '#fff7e0'; ctx.font = '700 84px Georgia, serif';
  ctx.shadowColor = 'rgba(255,180,84,0.65)'; ctx.shadowBlur = 34;
  ctx.fillText('Lantern Vale', W / 2, H * 0.24 + 88);
  ctx.shadowBlur = 0;
  ctx.font = 'italic 27px Georgia, serif'; ctx.fillStyle = '#ffe9b0';
  ctx.fillText('The Cartographer’s Route', W / 2, H * 0.24 + 132);
  ctx.font = '19px Georgia, serif'; ctx.fillStyle = '#e8eef4';
  const lines = [
    'Five beacons have gone dark across the vale.',
    'Walk the old lantern route — or ride the cart — from Ember Market',
    'to the Vale Lighthouse, gathering star shards as you go.',
  ];
  lines.forEach((s, i) => ctx.fillText(s, W / 2, H * 0.24 + 188 + i * 30));
  const pulse = 0.75 + Math.sin(game.time * 3.2) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.fillStyle = 'rgba(255,180,84,0.95)'; rr(W / 2 - 168, H * 0.24 + 300, 336, 56, 28); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#2c1d0d'; ctx.font = '700 22px Georgia, serif';
  ctx.fillText('Click or press Enter to set out', W / 2, H * 0.24 + 336);
  ctx.fillStyle = 'rgba(232,238,244,0.85)'; ctx.font = '16px Georgia, serif';
  ctx.fillText('WASD / arrows / click to travel · Shift to run · E to talk and ride the cart', W / 2, H * 0.24 + 392);
}
function drawDone() {
  ctx.fillStyle = 'rgba(13,21,38,0.55)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  for (let i = 0; i < 70; i++) {
    const fx = (i * 263.7 + Math.sin(game.time + i) * 30) % W;
    const fy = (i * 149.3 + game.time * (24 + (i % 5) * 9)) % H;
    ctx.fillStyle = ['#ffd97a', '#8fe3ff', '#ff9db0', '#c9a7ff'][i % 4];
    ctx.globalAlpha = 0.75;
    ctx.beginPath(); ctx.arc(fx, fy, 3.4, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd97a'; ctx.font = '700 20px Georgia, serif';
  ctx.fillText('✦  THE ROUTE IS COMPLETE  ✦', W / 2, H * 0.3);
  ctx.fillStyle = '#fff7e0'; ctx.font = '700 66px Georgia, serif';
  ctx.shadowColor = 'rgba(255,180,84,0.7)'; ctx.shadowBlur = 30;
  ctx.fillText('The Vale Is Lit Again', W / 2, H * 0.3 + 78);
  ctx.shadowBlur = 0;
  const mins = Math.floor(game.finishedIn / 60), secs = game.finishedIn % 60;
  ctx.font = '22px Georgia, serif'; ctx.fillStyle = '#e8eef4';
  ctx.fillText(`Five beacons lit · ${game.shards} of ${shards.length} star shards · ${mins}m ${String(secs).padStart(2, '0')}s on the road`, W / 2, H * 0.3 + 132);
  ctx.font = 'italic 19px Georgia, serif'; ctx.fillStyle = '#ffe9b0';
  ctx.fillText(game.shards >= 20 ? 'A master cartographer — the vale will tell of this route.'
    : game.shards >= 10 ? 'The lantern-keepers bow as you pass.'
    : 'Some shards still hum in the grass, waiting for another walk.', W / 2, H * 0.3 + 172);
  ctx.fillStyle = 'rgba(255,180,84,0.95)'; rr(W / 2 - 130, H * 0.3 + 212, 260, 52, 26); ctx.fill();
  ctx.fillStyle = '#2c1d0d'; ctx.font = '700 20px Georgia, serif';
  ctx.fillText('Press R to walk it again', W / 2, H * 0.3 + 245);
}
function draw() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const vw = W / cam.zoom, vh = H / cam.zoom;
  const vx = cam.x - vw / 2, vy = cam.y - vh / 2;
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(cam.zoom, cam.zoom); ctx.translate(-cam.x, -cam.y);
  drawGround(vx, vy, vw, vh);
  drawRiver(vy, vh);
  drawRoad();
  for (const r of rocks) {
    if (r.x < vx - 60 || r.x > vx + vw + 60 || r.y < vy - 60 || r.y > vy + vh + 60) continue;
    ctx.fillStyle = '#9aa3a8';
    ctx.beginPath();
    ctx.moveTo(r.x - r.s, r.y + r.s * 0.4);
    ctx.lineTo(r.x - r.s * 0.4, r.y - r.s * 0.7);
    ctx.lineTo(r.x + r.s * 0.5, r.y - r.s * 0.5);
    ctx.lineTo(r.x + r.s, r.y + r.s * 0.4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(r.x - r.s * 0.4, r.y - r.s * 0.7);
    ctx.lineTo(r.x + r.s * 0.5, r.y - r.s * 0.5);
    ctx.lineTo(r.x, r.y); ctx.closePath(); ctx.fill();
  }
  // Depth-sorted scenery and actors.
  const scene = [];
  for (const h of houses) if (h.x > vx - 140 && h.x < vx + vw + 140 && h.y > vy - 140 && h.y < vy + vh + 140) scene.push({ y: h.y + 20, f: () => drawHouse(h) });
  for (const t of trees) if (t.x > vx - 90 && t.x < vx + vw + 90 && t.y > vy - 120 && t.y < vy + vh + 90) scene.push({ y: t.y, f: () => drawTree(t) });
  LANDMARKS.forEach((l, i) => { if (l.x > vx - 260 && l.x < vx + vw + 260 && l.y > vy - 300 && l.y < vy + vh + 200) scene.push({ y: l.y + 30, f: () => drawLandmark(l, i) }); });
  for (const s of shards) if (!s.got && s.x > vx - 60 && s.x < vx + vw + 60 && s.y > vy - 60 && s.y < vy + vh + 60) scene.push({ y: s.y, f: () => drawShard(s) });
  for (const n of npcs) if (n.x > vx - 60 && n.x < vx + vw + 60 && n.y > vy - 60 && n.y < vy + vh + 60)
    scene.push({ y: n.y, f: () => drawPerson(n.x, n.y, Math.cos(n.a) >= 0 ? 1 : -1, game.time * 7 + n.seed * 9, n.coat, '#e8dcc0', false) });
  scene.push({ y: cart.y + 8, f: drawCart });
  if (!player.riding) scene.push({ y: player.y, f: () => drawPerson(player.x, player.y, player.dir, player.moving ? player.walk : 0, '#2e7f86', '#e8b34b', true) });
  else scene.push({ y: player.y + 9, f: () => drawPerson(player.x - 6, player.y - 26, player.dir, 0, '#2e7f86', '#e8b34b', true) });
  scene.sort((a, b) => a.y - b.y).forEach(o => o.f());
  if (clickTarget && game.mode === 'play') {
    ctx.strokeStyle = 'rgba(255,217,122,0.9)'; ctx.lineWidth = 3;
    const r = 12 + Math.sin(game.time * 6) * 3;
    ctx.beginPath(); ctx.arc(clickTarget.x, clickTarget.y, r, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.arc(clickTarget.x, clickTarget.y, 3, 0, TAU); ctx.fillStyle = '#ffd97a'; ctx.fill();
  }
  // World edge: a ring of misty hills.
  ctx.strokeStyle = 'rgba(90,120,90,0.55)'; ctx.lineWidth = 26;
  ctx.strokeRect(14, 14, WORLD.w - 28, WORLD.h - 28);
  ctx.restore();
  drawSkyOverlay();
  if (game.mode === 'title') drawTitle();
  else { drawHUD(); if (game.mode === 'done') drawDone(); }
}
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
