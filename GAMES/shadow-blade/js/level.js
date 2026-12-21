'use strict';
/* =====================================================================
   LEVEL — themes, procedural level generator, tile / background / trap rendering
   ===================================================================== */
const ROWS = 24, MAXC = 460;
const T_SOLID = 1, T_SPIKE = 2, T_ONEWAY = 3, T_CLIMB = 5, T_CRUMBLE = 6, T_GATE = 8;
const isSolid = t => t === 1 || t === 5 || t === 6 || t === 8;
let L = null;
function T(cx, cy) {
  if (cx < 0 || cx >= L.cols) return 1;
  if (cy < 0 || cy >= ROWS) return 0;
  return L.g[cx * ROWS + cy];
}
const solidAtPx = (px, py) => isSolid(T(Math.floor(px / TILE), Math.floor(py / TILE)));

const THEMES = [
  { name: 'Twilight Forest', sky: ['#1a0f3a', '#5a2f7e', '#f08a8a'], far: '#38206a', mid: '#241447', near: '#150b2c', tile: '#4a3a5e', tileDark: '#1e1630', top: '#8be06a', accent: '#ffd36e', fx: 'firefly', style: 'pine', tint: 'rgba(150,70,200,.16)', star: true },
  { name: 'Crimson Dunes', sky: ['#2a0f1a', '#b04a30', '#ffc064'], far: '#8a3030', mid: '#5c2422', near: '#3a161a', tile: '#9a6038', tileDark: '#4a281e', top: '#f0c068', accent: '#ffe08a', fx: 'dust', style: 'dune', tint: 'rgba(255,130,40,.15)', star: false },
  { name: 'Frozen Peaks', sky: ['#091830', '#2b62a0', '#c4ecff'], far: '#6a90c0', mid: '#3e6090', near: '#20395f', tile: '#587aa8', tileDark: '#26405e', top: '#eafcff', accent: '#9be7ff', fx: 'snow', style: 'pine', tint: 'rgba(90,170,255,.15)', star: false },
  { name: 'Neon Ruins', sky: ['#07021a', '#2c0a60', '#ff2e93'], far: '#4e1678', mid: '#2c0c4e', near: '#160830', tile: '#34285e', tileDark: '#150f32', top: '#22d3ee', accent: '#f0abfc', fx: 'spark', style: 'pillar', tint: 'rgba(200,60,255,.16)', star: true },
  { name: 'Ember Caverns', sky: ['#100404', '#520f0a', '#ff6a1a'], far: '#681a10', mid: '#42100c', near: '#240806', tile: '#553028', tileDark: '#2a1210', top: '#ff7a2a', accent: '#ffb347', fx: 'ember', style: 'stal', tint: 'rgba(255,80,20,.16)', star: false },
  { name: 'Storm Citadel', sky: ['#0a101e', '#26364f', '#86a0c4'], far: '#40506c', mid: '#2a3650', near: '#161d2e', tile: '#505a70', tileDark: '#272e40', top: '#a4bcdc', accent: '#8ec5ff', fx: 'rain', style: 'pillar', tint: 'rgba(100,150,230,.14)', star: false },
];
for (const th of THEMES) {
  th._c = [];
  for (let d = 0; d < 7; d++) {
    const base = mixHex(th.tile, th.tileDark, d / 6), hex = [th.tile, th.tileDark];
    th._c.push([mixHex(th.tile, th.tileDark, Math.min(1, d / 6 + 0.0)), mixHex(th.tile, th.tileDark, Math.min(1, d / 6 + 0.1)), mixHex(th.tile, th.tileDark, Math.min(1, d / 6 + 0.2))]);
  }
}

const ENEMY_UNLOCK = { swordsman: 1, archer: 2, axeman: 3, spearman: 4, shield: 6, assassin: 8 };
const enemyPool = n => Object.keys(ENEMY_UNLOCK).filter(k => ENEMY_UNLOCK[k] <= n);

/* ---------------------------------------------------------------------
   generator
   --------------------------------------------------------------------- */
function buildLevel(n) {
  const rng = mulberry32(n * 7919 + 101), R = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const isBoss = n % 8 === 0;
  const lv = {
    n, isBoss, cols: MAXC, g: new Uint8Array(MAXC * ROWS), theme: THEMES[(n - 1) % THEMES.length],
    segs: [], enemies: [], flags: [], movers: [], saws: [], vents: [], pickups: [], hints: [], crumbles: new Map(), anchors: [], chests: [],
    spawn: null, portal: null, arena: null, bossSpawn: null, ridge: [rng() * 9, rng() * 9, rng() * 9, rng() * 9],
    stars: Array.from({ length: 70 }, () => ({ x: rng(), y: rng() * 0.6, s: rng() * 1.6 + 0.4, p: rng() * 6 })),
  };
  L = lv;
  let x = 0, gy = 16;
  const set = (cx, cy, t) => { if (cx >= 0 && cx < MAXC && cy >= 0 && cy < ROWS) lv.g[cx * ROWS + cy] = t; };
  const col = (cx, top, t = 1) => { for (let y = top; y < ROWS; y++) set(cx, y, t); };
  const ground = (len, top = gy) => { for (let i = 0; i < len; i++) col(x + i, top); x += len; };
  const shardsArc = (px0, px1, py, cnt) => { for (let i = 0; i < cnt; i++) { const t = cnt === 1 ? 0.5 : i / (cnt - 1); lv.pickups.push({ t: 'shard', x: lerp(px0, px1, t), y: py - 28 - Math.sin(t * Math.PI) * 70 }); } };
  const hint = (txt, cx) => lv.hints.push({ x: (cx == null ? x : cx) * TILE, y: gy * TILE - 150, txt });
  const spawnE = (x0, x1, top, count) => {
    const pool = enemyPool(n);
    for (let i = 0; i < count; i++) {
      const type = pool[Math.floor(rng() * pool.length)];
      lv.enemies.push({ type, x: (x0 + (x1 - x0) * (0.15 + 0.7 * rng())) * TILE, y: top * TILE, b0: x0 * TILE + 8, b1: x1 * TILE - 8 });
    }
  };

  const S = {};
  S.flat = () => { const len = R(9, 14), x0 = x; ground(len); spawnE(x0 + 1, x0 + len - 1, gy, Math.max(0, Math.min(Dir.flatMax(n), R(1, 1 + Math.ceil(n / 5))) + Dir.countBonus())); if (n >= 2 && rng() < 0.3) lv.pickups.push({ t: 'health', x: (x0 + len / 2) * TILE, y: gy * TILE - 30 }); };
  S.arena = () => { const len = R(16, 22), x0 = x; ground(len); spawnE(x0 + 2, x0 + len - 2, gy, Math.max(1, Math.min(Dir.arenaMax(n), 2 + Math.floor(n / 3) + R(0, 1)) + Dir.countBonus())); lv.pickups.push({ t: 'health', x: (x0 + len - 2) * TILE, y: gy * TILE - 30 }); };
  S.gap = () => { const mx = n < 3 ? 3 : n < 8 ? 4 : n < 14 ? 5 : 6, w = R(3, mx); shardsArc((x - 1) * TILE, (x + w + 1) * TILE, gy * TILE - 20, 5); x += w; ground(R(4, 6)); };
  S.stairs = () => { const up = gy >= 17 || (gy > 12 && rng() < 0.55), steps = R(2, 4); for (let i = 0; i < steps; i++) { gy = clamp(gy + (up ? -R(1, 2) : R(1, 2)), 11, 18); ground(R(3, 5)); } spawnE(x - 4, x, gy, 1); };
  S.platforms = () => {
    const W = R(9, 13), end = x + W; let px = x + R(2, 3), row = gy - 1;
    while (px < end - 3) {
      const w = R(2, 3); row = clamp(row + R(-2, 1), gy - 5, gy - 1);
      for (let i = 0; i < w; i++) set(px + i, row, T_ONEWAY);
      lv.pickups.push({ t: 'shard', x: (px + w / 2) * TILE, y: row * TILE - 34 });
      px += w + R(2, 3);
    }
    x = Math.max(px, end); ground(4);
  };
  S.spikes = () => {
    const len = R(11, 14), x0 = x; ground(len);
    const w1 = R(2, 3); for (let i = 0; i < w1; i++) set(x0 + 4 + i, gy - 1, T_SPIKE);
    shardsArc((x0 + 3) * TILE, (x0 + 5 + w1) * TILE, gy * TILE - 30, 4);
    if (n >= 7 && rng() < 0.6) { const w2 = R(2, 3); for (let i = 0; i < w2; i++) set(x0 + len - 5 + i, gy - 1, T_SPIKE); }
    spawnE(x0 + 7, x0 + len - 1, gy, n >= 4 ? 1 : 0);
  };
  S.wall = () => {
    const h = R(4, 7), top = gy - h; ground(3); const len = R(4, 6);
    for (let i = 0; i < len; i++) col(x + i, top, 1);
    for (let y = top; y < gy; y++) set(x, y, T_CLIMB);
    if (n >= 3) lv.enemies.push({ type: n >= 2 ? 'archer' : 'swordsman', x: (x + len - 1.5) * TILE, y: top * TILE, b0: (x + 1) * TILE, b1: (x + len - 1) * TILE });
    lv.pickups.push({ t: 'shard', x: (x + 2) * TILE, y: top * TILE - 30 }, { t: 'shard', x: (x + 3) * TILE, y: top * TILE - 30 });
    if (n === 3 || !lv.hintedWall) { hint('HOLD TOWARD GREEN WALL · W/S CLIMB', x - 4); lv.hintedWall = true; }
    x += len; ground(3);
  };
  S.tunnel = () => {
    ground(2); const len = R(5, 7), x0 = x; ground(len);
    for (let i = 0; i < len; i++) for (let y = gy - 9; y <= gy - 2; y++) set(x0 + i, y, 1);
    if (!lv.hintedSlide) { hint('RUN + S  =  SLIDE', x0 - 4); lv.hintedSlide = true; }
    ground(2);
  };
  S.movers = () => {
    const W = R(10, 13), x0 = x, cnt = W >= 12 ? 2 : 1, w = 96;
    for (let k = 0; k < cnt; k++) lv.movers.push({ ax: 'x', start: x0 * TILE - 30, range: W * TILE - w + 60, y: gy * TILE, w, h: 14, sp: 85 + Math.min(n, 40) * 3, ph: k * Math.PI, x: 0, y0: gy * TILE, dx: 0, dy: 0 });
    if (!lv.hintedMover) { hint('RIDE THE MOVING PLATFORM', x0 - 4); lv.hintedMover = true; }
    x += W; ground(4);
  };
  S.vents = () => {
    const len = R(11, 13), x0 = x; ground(len);
    const cnt = R(1, n >= 10 ? 3 : 2); for (let k = 0; k < cnt; k++) lv.vents.push({ x: (x0 + 3 + k * 4) * TILE + TILE / 2, y: gy * TILE, ph: rng() * 3 });
    if (!lv.hintedVent) { hint('TIME THE FLAMES', x0); lv.hintedVent = true; }
    spawnE(x0 + 8, x0 + len - 1, gy, 1);
  };
  S.saws = () => {
    const len = R(11, 15), x0 = x; ground(len);
    const cnt = n >= 30 ? 3 : n >= 10 ? 2 : 1;
    for (let k = 0; k < cnt; k++) lv.saws.push({ cx: (x0 + 5 + k * 5) * TILE, cy: gy * TILE - 22, rx: R(2, 4) * TILE, sp: 1.6 + Math.min(n, 40) * 0.05, ph: rng() * 6, r: 22, ang: 0 });
    if (!lv.hintedSaw) { hint('JUMP THE SAW BLADES', x0); lv.hintedSaw = true; }
  };
  S.crumble = () => {
    const W = R(7, 10); for (let i = 0; i < W; i++) if (!(n >= 12 && i > 1 && i < W - 2 && i % 4 === 0)) set(x + i, gy, T_CRUMBLE);
    if (!lv.hintedCrumble) { hint("DON'T STOP · PLATFORMS CRUMBLE", x - 3); lv.hintedCrumble = true; }
    shardsArc(x * TILE, (x + W) * TILE, gy * TILE - 20, 5); x += W; ground(4);
  };
  S.grapple = () => {
    const two = n >= 14, gw = two ? 17 : 12, x0 = x, ax = two ? [x0 + 5.5, x0 + 11.5] : [x0 + 6];
    for (const a of ax) lv.anchors.push({ x: (a + 0.5) * TILE, y: gy * TILE - 230 });
    if (!lv.hintedHook) { hint('G  =  GRAPPLE HOOK · GRAB THE GLOWING RINGS', x0 - 3); lv.hintedHook = true; }
    x += gw; ground(5);
  };
  S.secret = () => {
    const len = 13, x0 = x; ground(len);
    const pl1 = (px, row, w) => { for (let i = 0; i < w; i++) set(px + i, row, T_ONEWAY); };
    pl1(x0 + 3, gy - 3, 3); pl1(x0 + 8, gy - 6, 3); pl1(x0 + 3, gy - 9, 3);
    lv.pickups.push({ t: 'shard', x: (x0 + 4.5) * TILE, y: (gy - 3) * TILE - 34 }, { t: 'shard', x: (x0 + 9.5) * TILE, y: (gy - 6) * TILE - 34 });
    lv.chests.push({ x: (x0 + 4.5) * TILE, y: (gy - 9) * TILE, open: false, t: 0 });
    spawnE(x0 + 9, x0 + len - 1, gy, n >= 6 ? 1 : 0);
  };
  S.ledge = () => { ground(2); const len = 5; for (let i = 0; i < len; i++) col(x + i, gy - 2); lv.enemies.push({ type: 'archer', x: (x + len - 2) * TILE, y: (gy - 2) * TILE, b0: (x + 1) * TILE, b1: (x + len - 1) * TILE }); x += len; ground(2); };

  const pool = [
    ['flat', 3, 1], ['arena', 3, 1], ['gap', 3, 1], ['stairs', 2, 1], ['platforms', 2, 2], ['spikes', 2, 2], ['ledge', 1, 2],
    ['wall', 2, 3], ['tunnel', 2, 3], ['movers', 2, 4], ['vents', 2, 4], ['saws', 2, 5], ['crumble', 2, 6], ['grapple', 2, 6], ['secret', 1, 5],
  ];
  const pick = last => {
    const av = pool.filter(p => p[2] <= n && p[0] !== last && !(isBoss && p[0] === 'arena'));
    let tot = 0; for (const p of av) tot += p[1];
    let r = rng() * tot; for (const p of av) { r -= p[1]; if (r <= 0) return p[0]; }
    return 'flat';
  };

  ground(11);
  lv.spawn = { x: 3.5 * TILE, y: gy * TILE };
  if (n === 1) {
    hint('A / D  MOVE', 2); hint('W / SPACE  JUMP  (TWICE = DOUBLE JUMP)', 9); hint('LEFT-CLICK ATTACK · RIGHT-CLICK BLOCK · L DODGE', 17);
  }
  const target = isBoss ? 56 : Dir.len(n);
  const cps = isBoss ? [24, 44] : [target * 0.33, target * 0.66];
  let cpi = 0, last = '';
  while (x < target) {
    if (cpi < cps.length && x >= cps[cpi]) {
      ground(2); const fx = x + 1; ground(6); lv.flags.push({ x: (fx + 0.5) * TILE, y: gy * TILE, on: false, t: 0 }); cpi++; last = 'flat'; continue;
    }
    const s = pick(last), sx0 = x; S[s](); last = s; lv.segs.push({ s, x0: sx0, x1: x, gy });
    if (['gap', 'platforms', 'movers', 'crumble', 'wall', 'tunnel', 'spikes', 'saws', 'vents'].includes(s) && rng() < 0.4) { ground(R(2, 3)); }
  }
  if (isBoss) {
    ground(3); const fx = x + 1; ground(8); lv.flags.push({ x: (fx + 0.5) * TILE, y: gy * TILE, on: false, t: 0, arenaCP: true });
    const gate = x; ground(46);
    for (let i = 0; i < 3; i++) for (let y = 0; y < ROWS; y++) set(x + i, y, 1);
    for (let k = 0; k < 3; k++) { const px = gate + 11 + k * 11; for (let i = 0; i < 4; i++) set(px + i, gy - 4, T_ONEWAY); }
    lv.arena = { x0: gate * TILE, x1: (gate + 46) * TILE, gate, gy, trig: (gate + 5) * TILE, active: false, done: false };
    lv.bossSpawn = { x: (gate + 34) * TILE, y: gy * TILE };
    lv.portal = { x: (gate + 41.5) * TILE, y: gy * TILE, open: false };
    x += 3; lv.cols = x;
    if (save.bossBeaten[n]) { // permanent checkpoint at boss location
      lv.arena.done = true; lv.portal.open = true;
      lv.flags.push({ x: lv.bossSpawn.x, y: gy * TILE, on: true, t: 1, boss: true });
      lv.spawn = { x: lv.bossSpawn.x, y: gy * TILE };
    }
  } else {
    ground(3); const px = x + 3; ground(8); lv.portal = { x: (px + 0.5) * TILE, y: gy * TILE, open: true };
    ground(4); for (let i = 0; i < 3; i++) for (let y = 0; y < ROWS; y++) set(x + i, y, 1);
    x += 3; lv.cols = x;
  }
  lv.deathY = (ROWS + 2) * TILE;
  lv.endGy = gy;
  return lv;
}

function crumbleTouch(cx, cy) {
  const k = cx * ROWS + cy;
  if (!L.crumbles.has(k)) L.crumbles.set(k, { t: 0, st: 1 }); // st 1 = shaking
}
function updateCrumbles(dt) {
  for (const [k, c] of L.crumbles) {
    c.t += dt;
    if (c.st === 1 && c.t > 0.55) { L.g[k] = 0; c.st = 2; c.t = 0; const cx = Math.floor(k / ROWS), cy = k % ROWS; burst(cx * TILE + 24, cy * TILE + 24, '#c8aa78', 12, 160, { add: false, g: 700 }); }
    else if (c.st === 2 && c.t > 3.5) { L.g[k] = T_CRUMBLE; L.crumbles.delete(k); }
  }
}
function updateMovers(dt, time) {
  for (const m of L.movers) {
    const ox = m.x, oy = m.y0;
    m.phase = (m.phase || 0) + dt * Math.PI * m.sp / m.range;
    m.x = m.start + m.range * (0.5 - 0.5 * Math.cos(m.phase + m.ph));
    m.dx = m.x - ox; m.dy = 0; m.py = m.y;
  }
}
function updateSaws(dt) { for (const s of L.saws) { s.ph += dt * s.sp; s.x = s.cx + Math.sin(s.ph) * s.rx; s.y = s.cy; s.ang += dt * 14; } }
const ventState = (v, time) => { const p = (time + v.ph) % 3.4; return p < 1.8 ? 0 : p < 2.4 ? 1 : 2; }; // 0 idle 1 warn 2 fire

/* ---------------------------------------------------------------------
   background rendering (view space)
   --------------------------------------------------------------------- */
function ridgeY(lv, k, wx) {
  const r = lv.ridge;
  return Math.sin(wx * 0.0021 + r[0] + k) * 46 + Math.sin(wx * 0.0057 + r[1] * k) * 24 + Math.sin(wx * 0.013 + r[2]) * 9;
}
/* Background is cached: sky + sun are pre-rendered once per theme/size and the parallax ridges are
   pre-rendered in 768px chunks (reused every frame, evicted LRU-style) — only clouds & stars stay live. */
const BG = { key: '', sky: null, fog: null, chunks: new Map(), CW: 768, PAD: 64, CH: 0 };
function bgPrep(c, VW, VH) {
  const th = L.theme, key = th.name + '|' + Math.round(VW) + 'x' + Math.round(VH);
  if (BG.key === key) return; BG.key = key; BG.chunks.clear(); BG.CH = Math.ceil(VH + 220);
  const s = BG.sky = document.createElement('canvas'); s.width = Math.ceil(VW); s.height = Math.ceil(VH); const g = s.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, VH); gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.55, th.sky[1]); gr.addColorStop(1, th.sky[2]); g.fillStyle = gr; g.fillRect(0, 0, VW, VH);
  const sx = VW * 0.72, sy = VH * 0.26, rg = g.createRadialGradient(sx, sy, 10, sx, sy, 170);
  rg.addColorStop(0, th.accent + 'cc'); rg.addColorStop(0.25, th.accent + '40'); rg.addColorStop(1, th.accent + '00'); g.fillStyle = rg; g.fillRect(sx - 180, sy - 180, 360, 360);
  g.fillStyle = th.accent; g.globalAlpha = 0.9; g.beginPath(); g.arc(sx, sy, 38, 0, TAU); g.fill(); g.globalAlpha = 1;
  const fg = c.createLinearGradient(0, VH * 0.55, 0, VH); fg.addColorStop(0, 'rgba(255,255,255,0)'); fg.addColorStop(1, th.accent + '22'); BG.fog = fg;
}
const BG_PAR = [0.12, 0.25, 0.45], BG_FAC = [0.09, 0.14, 0.2], BG_BASE = [0.62, 0.74, 0.88], BG_AMP = [1, 1.2, 1.5];
function bgChunk(k, idx, color, VH) {
  const key = k + ':' + idx, hit = BG.chunks.get(key); if (hit) { BG.chunks.delete(key); BG.chunks.set(key, hit); return hit; }
  const cw = BG.CW + BG.PAD * 2, cvs = document.createElement('canvas'); cvs.width = cw; cvs.height = BG.CH;
  layer(cvs.getContext('2d'), { x: (idx * BG.CW - BG.PAD) / BG_PAR[k] }, cw, BG.CH, k, color, BG_PAR[k], VH * BG_BASE[k], BG_AMP[k], L.theme, 0);
  BG.chunks.set(key, cvs); if (BG.chunks.size > 14) BG.chunks.delete(BG.chunks.keys().next().value);
  return cvs;
}
function drawBackground(c, cam, VW, VH, time) {
  const th = L.theme; bgPrep(c, VW, VH);
  c.drawImage(BG.sky, 0, 0, VW, VH);
  const cyOff = clamp(cam.y, 0, 700);
  if (!lowQ) {
    if (th.star) for (const s of L.stars) { c.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 1.4 + s.p)); c.fillStyle = '#fff'; c.fillRect(s.x * VW, s.y * VH, s.s, s.s); }
    c.globalAlpha = 1; c.fillStyle = 'rgba(255,255,255,.07)';
    for (let i = 0; i < 6; i++) { const cx = ((i * 380 + time * (8 + i * 2) - cam.x * 0.05) % (VW + 500) + VW + 500) % (VW + 500) - 250; c.beginPath(); c.ellipse(cx, 70 + i * 34 - cyOff * 0.04, 130, 16, 0, 0, TAU); c.fill(); }
  }
  const cols = [th.far, th.mid, th.near];
  for (let k = 0; k < 3; k++) {
    const ox = cam.x * BG_PAR[k], i0 = Math.floor(ox / BG.CW);
    for (let i = i0; i * BG.CW - ox < VW + 1; i++) c.drawImage(bgChunk(k, i, cols[k], VH), i * BG.CW - BG.PAD - ox, -cyOff * BG_FAC[k]);
  }
  c.fillStyle = BG.fog; c.fillRect(0, VH * 0.55, VW, VH * 0.45);
}
function layer(c, cam, VW, VH, k, color, par, base, amp, th, time) {
  const ox = cam.x * par;
  c.fillStyle = color; c.beginPath(); c.moveTo(0, VH + 10);
  for (let sx = 0; sx <= VW + 16; sx += 16) c.lineTo(sx, base + ridgeY(L, k, sx + ox) * amp);
  c.lineTo(VW, VH + 10); c.closePath(); c.fill();
  if (k === 0) return;
  const style = th.style;
  if (style === 'pine' || style === 'stal') {
    const step = k === 1 ? 62 : 96, i0 = Math.floor(ox / step) - 1;
    for (let i = i0; i < i0 + VW / step + 3; i++) {
      const h = hash2(i, k * 17), x = i * step + h * 30 - ox, h2 = 70 + hash2(i, k) * (k === 1 ? 90 : 150), by = base + ridgeY(L, k, x + ox) * amp + 6;
      c.fillStyle = color;
      if (style === 'pine') { c.beginPath(); for (let t = 0; t < 3; t++) { const w = 26 + (2 - t) * 11 + k * 6, y1 = by - h2 * (0.35 + t * 0.28); c.moveTo(x - w, y1 + h2 * 0.3); c.lineTo(x, y1 - h2 * 0.22); c.lineTo(x + w, y1 + h2 * 0.3); } c.fill(); c.fillRect(x - 3, by - 20, 6, 20); }
      else { c.beginPath(); c.moveTo(x - 18, -10); c.lineTo(x, 40 + h2 * 0.8); c.lineTo(x + 18, -10); c.fill(); }
    }
  } else if (style === 'pillar') {
    const step = k === 1 ? 140 : 210, i0 = Math.floor(ox / step) - 1;
    for (let i = i0; i < i0 + VW / step + 3; i++) {
      const hh = hash2(i, k * 3), x = i * step + hh * 40 - ox, ph = 90 + hh * (k === 1 ? 160 : 230), w = 30 + hh * 30, by = base + 40;
      c.fillStyle = color; c.fillRect(x, by - ph, w, ph + 80);
      c.fillStyle = th.accent; c.globalAlpha = 0.25 + 0.2 * Math.sin(time * 2 + i);
      for (let wy = by - ph + 14; wy < by - 10; wy += 22) c.fillRect(x + 6, wy, 4, 8);
      c.globalAlpha = 1;
    }
  }
}

/* ---------------------------------------------------------------------
   tiles & trap rendering (world space)
   --------------------------------------------------------------------- */
function drawTiles(c, cam, VW, VH, time) {
  const th = L.theme;
  const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1), x1 = Math.min(L.cols - 1, Math.floor((cam.x + VW) / TILE) + 1);
  const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1), y1 = Math.min(ROWS - 1, Math.floor((cam.y + VH) / TILE) + 1);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const t = L.g[cx * ROWS + cy]; if (!t) continue;
    const px = cx * TILE, py = cy * TILE;
    if (t === T_ONEWAY) {
      c.fillStyle = '#5a4030'; c.fillRect(px, py, TILE, 12);
      c.fillStyle = th.top; c.fillRect(px, py, TILE, 4);
      c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(px, py + 12, TILE, 3);
      c.fillStyle = '#3a2a20'; c.fillRect(px + 4, py + 12, 5, 8); c.fillRect(px + TILE - 9, py + 12, 5, 8);
    } else if (t === T_SPIKE) {
      for (let i = 0; i < 3; i++) {
        const bx = px + 3 + i * 14, g = c.createLinearGradient(0, py + 20, 0, py + TILE);
        g.addColorStop(0, '#f2f6ff'); g.addColorStop(1, '#6a748c');
        c.fillStyle = g; c.beginPath(); c.moveTo(bx, py + TILE); c.lineTo(bx + 7, py + 20); c.lineTo(bx + 14, py + TILE); c.fill();
        c.fillStyle = 'rgba(255,60,80,.85)'; c.fillRect(bx + 5.5, py + 20, 3, 4);
      }
    } else solidTile(c, t, cx, cy, px, py, th, time);
  }
}
function solidTile(c, t, cx, cy, px, py, th, time) {
  const above = isSolid(T(cx, cy - 1)); let depth = 0;
  if (above) { depth = 1; while (depth < 6 && isSolid(T(cx, cy - depth - 1))) depth++; }
  const h = hash2(cx, cy);
  if (t === T_GATE) {
    c.fillStyle = '#1a1022'; c.fillRect(px, py, TILE, TILE);
    c.fillStyle = th.accent; c.globalAlpha = 0.5 + 0.3 * Math.sin(time * 6 + cy); c.fillRect(px + 8, py, 6, TILE); c.fillRect(px + 34, py, 6, TILE); c.globalAlpha = 1;
    c.fillStyle = '#463a58'; c.fillRect(px, py + 20, TILE, 8); return;
  }
  let ox = 0;
  if (t === T_CRUMBLE) {
    const cr = L.crumbles.get(cx * ROWS + cy); if (cr && cr.st === 1) ox = Math.sin(time * 80) * 2;
    c.fillStyle = '#b59868'; c.fillRect(px + ox, py, TILE, TILE);
    c.fillStyle = '#d6bc88'; c.fillRect(px + ox, py, TILE, 7);
    c.strokeStyle = 'rgba(60,35,15,.55)'; c.lineWidth = 2; c.beginPath(); c.moveTo(px + 8 + ox, py + 4); c.lineTo(px + 20 + ox, py + 26); c.lineTo(px + 14 + ox, py + 44); c.moveTo(px + 20 + ox, py + 26); c.lineTo(px + 40 + ox, py + 36); c.stroke();
    return;
  }
  c.fillStyle = th._c[depth][Math.floor(h * 3)]; c.fillRect(px, py, TILE + 1, TILE + 1);
  if (t === T_CLIMB) {
    c.fillStyle = '#4a3a2c'; c.fillRect(px + 4, py, TILE - 8, TILE + 1);
    c.fillStyle = '#2f5a38'; c.fillRect(px + 10, py, 5, TILE + 1); c.fillRect(px + 33, py, 5, TILE + 1);
    c.fillStyle = th.accent; c.globalAlpha = 0.55 + 0.35 * Math.sin(time * 3 + cy);
    for (let r = 6; r < TILE; r += 16) c.fillRect(px + 12, py + r, TILE - 24, 3);
    c.globalAlpha = 1; return;
  }
  if (depth < 3) { c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1; c.strokeRect(px + 0.5, py + 0.5, TILE, TILE); if (h > 0.5) { c.beginPath(); c.moveTo(px + 24, py); c.lineTo(px + 24, py + 24); c.stroke(); } }
  else if (h > 0.55) { c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(px + h * 30, py + (h * 97 % 1) * 36, 5, 4); }
  if (!above) {
    c.fillStyle = th.top; c.fillRect(px, py, TILE + 1, 9);
    c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(px, py, TILE + 1, 2);
    c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(px, py + 9, TILE + 1, 3);
    c.fillStyle = th.top;
    for (let i = 0; i < 4; i++) { const hh = hash2(cx * 4 + i, cy); c.fillRect(px + i * 12 + hh * 6, py - 2 - hh * 5, 2.5, 4 + hh * 5); }
  }
  if (!isSolid(T(cx - 1, cy))) { c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(px, py, 3, TILE); }
  if (!isSolid(T(cx + 1, cy))) { c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(px + TILE - 3, py, 3, TILE); }
}

function drawTraps(c, time, cam, VW, VH) {
  const th = L.theme;
  // movers
  for (const m of L.movers) {
    if (m.x + m.w < cam.x - 50 || m.x > cam.x + VW + 50) continue;
    const g = c.createLinearGradient(0, m.y, 0, m.y + m.h); g.addColorStop(0, '#8a6a4a'); g.addColorStop(1, '#4a3424');
    c.fillStyle = g; c.fillRect(m.x, m.y, m.w, m.h);
    c.fillStyle = th.accent; c.fillRect(m.x, m.y, m.w, 3);
    c.fillStyle = '#2a2018'; for (let i = 8; i < m.w; i += 20) c.fillRect(m.x + i, m.y + 6, 4, 4);
    c.fillStyle = th.accent; c.globalAlpha = 0.4 + 0.3 * Math.sin(time * 5); c.fillRect(m.x + 6, m.y + m.h, m.w - 12, 3); c.globalAlpha = 1;
  }
  // saws
  for (const s of L.saws) {
    if (s.x < cam.x - 80 || s.x > cam.x + VW + 80) continue;
    c.strokeStyle = 'rgba(255,255,255,.15)'; c.lineWidth = 3; c.beginPath(); c.moveTo(s.cx - s.rx, s.cy); c.lineTo(s.cx + s.rx, s.cy); c.stroke();
    c.save(); c.translate(s.x, s.y); c.rotate(s.ang);
    c.shadowColor = '#ff3355'; c.shadowBlur = 12;
    c.fillStyle = '#c6ccda'; c.beginPath();
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, a2 = (i + 0.5) / 14 * TAU; c.lineTo(Math.cos(a) * s.r, Math.sin(a) * s.r); c.lineTo(Math.cos(a2) * (s.r + 7), Math.sin(a2) * (s.r + 7)); }
    c.closePath(); c.fill(); c.shadowBlur = 0;
    c.fillStyle = '#6a7388'; c.beginPath(); c.arc(0, 0, s.r * 0.55, 0, TAU); c.fill();
    c.fillStyle = '#ff3355'; c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill(); c.restore();
  }
  // vents
  for (const v of L.vents) {
    if (v.x < cam.x - 80 || v.x > cam.x + VW + 80) continue;
    const st = ventState(v, time);
    c.fillStyle = '#2a2230'; c.fillRect(v.x - 20, v.y - 6, 40, 6);
    c.fillStyle = st ? '#ff7a2a' : '#5a3a30'; c.fillRect(v.x - 12, v.y - 8, 24, 3);
    if (st === 2) {
      const hgt = 150, g = c.createLinearGradient(0, v.y, 0, v.y - hgt); g.addColorStop(0, '#fff6c0'); g.addColorStop(0.3, '#ff9a2a'); g.addColorStop(1, 'rgba(255,60,20,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(v.x - 18, v.y - 6);
      for (let i = 0; i <= 6; i++) c.lineTo(v.x - 18 + i * 6, v.y - hgt + 20 + Math.sin(time * 30 + i * 2) * 14 + (i % 2 ? 18 : 0));
      c.lineTo(v.x + 18, v.y - 6); c.fill();
    }
  }
  // flags
  for (const f of L.flags) {
    if (f.x < cam.x - 80 || f.x > cam.x + VW + 80) continue;
    c.fillStyle = '#6a6070'; c.fillRect(f.x - 14, f.y - 6, 28, 6);
    c.fillStyle = '#d8d0e0'; c.fillRect(f.x - 2, f.y - 78, 4, 74);
    const rise = f.on ? 1 : 0.0, fy = f.y - 74 + (1 - Math.min(1, f.t)) * 36;
    c.fillStyle = f.on ? (f.boss ? '#ffd84a' : th.accent) : '#6a6478';
    c.beginPath(); c.moveTo(f.x + 2, fy);
    for (let i = 0; i <= 8; i++) c.lineTo(f.x + 2 + i * 4.5, fy + Math.sin(time * 6 + i * 0.7) * 3 * (i / 8));
    for (let i = 8; i >= 0; i--) c.lineTo(f.x + 2 + i * 4.5, fy + 22 + Math.sin(time * 6 + i * 0.7) * 3 * (i / 8));
    c.closePath(); c.fill();
    if (f.on) { c.fillStyle = '#fff'; c.beginPath(); c.arc(f.x + 14, fy + 11, 3, 0, TAU); c.fill(); }
  }
  // portal
  const p = L.portal;
  if (p && p.open) {
    c.save(); c.translate(p.x, p.y - 56);
    const rg = c.createRadialGradient(0, 0, 4, 0, 0, 80); rg.addColorStop(0, '#ffffff'); rg.addColorStop(0.3, th.accent + 'aa'); rg.addColorStop(1, th.accent + '00');
    c.fillStyle = rg; c.globalCompositeOperation = 'lighter'; c.beginPath(); c.ellipse(0, 0, 80, 90, 0, 0, TAU); c.fill();
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 3; i++) { c.strokeStyle = i % 2 ? '#fff' : th.accent; c.lineWidth = 4 - i; c.beginPath(); c.ellipse(0, 0, 30 + i * 6, 56 + i * 7, 0, time * (2 + i) + i, time * (2 + i) + i + 4); c.stroke(); }
    c.restore();
  }
  // hints
  c.save(); c.textAlign = 'center'; c.font = '700 15px Orbitron, sans-serif';
  for (const h of L.hints) {
    if (h.x < cam.x - 300 || h.x > cam.x + VW + 300) continue;
    const w = c.measureText(h.txt).width + 28;
    c.fillStyle = 'rgba(8,4,24,.55)'; c.fillRect(h.x - w / 2, h.y - 22, w, 32);
    c.strokeStyle = th.accent; c.globalAlpha = 0.6; c.strokeRect(h.x - w / 2, h.y - 22, w, 32); c.globalAlpha = 1;
    c.fillStyle = '#fff'; c.fillText(h.txt, h.x, h.y);
  }
  c.restore();
}
