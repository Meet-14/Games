'use strict';
/* =====================================================================
   MAIN — game flow, camera, rendering, HUD, menus, main loop
   ===================================================================== */
const cv = $('cv'), c = cv.getContext('2d');
let W = 0, H = 0, DPR = 1, SC = 1, VW = 0, VH = 0, vig = null, redVig = null;
const cam = { x: 0, y: 0 };
let lowQ = false, fpsAvg = 0.016, slowN = 0, fastN = 0;
let state = 'menu', last = 0, acc = 0, upgFrom = 'ovMenu', ctrlFrom = 'ovMenu', weather = [], menuT = 0;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR); cv.style.width = W + 'px'; cv.style.height = H + 'px';
  SC = Math.max(0.5, Math.min(H / 620, W / 900)); VW = W / SC; VH = H / SC;
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  const mk = (col) => { const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.hypot(W, H) * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col); return g; };
  vig = mk('rgba(0,0,10,.6)'); redVig = mk('rgba(255,20,60,.55)');
}
addEventListener('resize', resize); resize();

/* ---------------- UI helpers ---------------- */
const OVS = ['ovMenu', 'ovLevels', 'ovPause', 'ovOver', 'ovDone', 'ovUpg', 'ovCtrl', 'ovWin'];
function showOv(id) { for (const o of OVS) $(o).classList.toggle('on', o === id); }
G.toast = (txt, col = '#fff') => {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = txt; d.style.setProperty('--tc', col); $('toasts').appendChild(d);
  setTimeout(() => d.remove(), 2600);
};
G.banner = (title, sub, col = '#fff') => {
  const b = $('banner'); $('bnTitle').textContent = title; $('bnSub').textContent = sub || ''; b.style.setProperty('--bc', col);
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
};
const fmtTime = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hexA = (hex, a) => { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${a})`; };

/* ---------------- level flow ---------------- */
function initWeather() {
  weather = []; const n = L.theme.fx === 'rain' ? 120 : 70;
  for (let i = 0; i < n; i++) weather.push({ x: Math.random(), y: Math.random(), s: Math.random() * 0.8 + 0.3, p: Math.random() * 6 });
}
function startLevel(n) {
  Snd.unlock();
  buildLevel(n); setupModifier(n);
  G.n = n; G.enemies = []; G.arrows = []; G.pwaves = []; G.haz = []; G.pickups = []; G.boss = null;
  for (const d of L.enemies) G.enemies.push(makeEnemy(d.type, d.x, d.y, d.b0, d.b1, n));
  for (const p of L.pickups) G.pickups.push(Object.assign({}, p));
  if (L.isBoss && !L.arena.done) { G.boss = makeBoss(n); G.enemies.push(G.boss); }
  Object.assign(G, { deaths: 0, dmgTaken: 0, shardAcc: 0, score: 0, kills: 0, shardsRun: 0, runTime: 0, maxCombo: 0, exit: false, time: 0, bossIntro: 0, deadT: 0 });
  G.cp = L.arena && L.arena.done ? { x: L.spawn.x, y: L.spawn.y } : null;
  resetPlayer(L.spawn.x, L.spawn.y, false);
  updateMovers(0, 0); for (const m of L.movers) { m.dx = 0; } updateSaws(0);
  clearFX(); initWeather(); updateCamera(0, true);
  state = 'play'; acc = 0; showOv(null); $('hud').classList.remove('hidden'); $('touch').classList.remove('hidden');
  const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = 'opacity .7s'; f.style.opacity = 0;
  G.banner(L.isBoss ? 'BOSS LEVEL ' + n : 'LEVEL ' + n, L.theme.name, L.theme.accent);
  $('lvlTxt').textContent = (L.isBoss ? '☠ ' : '') + 'LEVEL ' + n; $('themeTxt').textContent = L.theme.name + ' · THREAT ×' + Dir.threat(n).toFixed(1);
  hudSig = '';
}
function respawn() {
  const cp = G.cp || L.spawn;
  const keepEn = pl.en;
  resetPlayer(cp.x, cp.y, true); pl.en = keepEn; pl.inv = 1.6; pl.stat = null; pl.stunT = 0; pl.statImm = 0; if (L.mod && L.mod.id === 'rush') G.rushT = Math.min(G.rushMax, Math.max(G.rushT, 25));
  if (L.isBoss) bossReset();
  G.arrows = []; G.haz = []; G.exit = false; G.deadT = 0; clearFX(); updateCamera(0, true);
  state = 'play'; acc = 0; showOv(null);
  const f = $('fade'); f.style.transition = 'none'; f.style.opacity = 1; void f.offsetWidth; f.style.transition = 'opacity .6s'; f.style.opacity = 0;
  G.toast('RESPAWNED' + (G.cp ? ' AT CHECKPOINT' : ''), '#9ff');
}
function showDeath() {
  state = 'dead'; G.deaths++;
  $('overWhy').textContent = G.deathWhy === 'FELL' ? 'You fell into the abyss' : G.deathWhy === 'TIME' ? 'The clock ran out' : G.deathWhy === 'BURNED' ? 'Consumed by flames' : (L.isBoss && L.arena.active ? 'The guardian stands victorious' : 'Your journey is not over');
  $('overCp').textContent = G.cp ? 'Respawn at last checkpoint' : 'Respawn at level start';
  showOv('ovOver');
}
function completeLevel() {
  state = 'done'; const n = L.n, prevDone = save.completed;
  const bonus = 40 + 10 * n, total = G.shardsRun + bonus;
  save.shards += total; save.completed = Math.max(save.completed, n); save.best = Math.max(save.best, G.score); persist();
  const nw = WEAPONS.filter(w => w.unlock > 0 && w.unlock <= save.completed && w.unlock > prevDone);
  $('dnTitle').textContent = L.isBoss ? 'BOSS DEFEATED' : 'LEVEL COMPLETE';
  $('dnSub').textContent = `Level ${n} · ${L.theme.name}`;
  $('dnStats').innerHTML = [['TIME', fmtTime(G.runTime)], ['KILLS', G.kills], ['SCORE', G.score], ['MAX COMBO', G.maxCombo], ['SHARDS', G.shardsRun + ' + ' + bonus + ' bonus']]
    .map(([k, v]) => `<div class="stat"><span>${k}</span><b>${v}</b></div>`).join('');
  $('dnUnlock').innerHTML = nw.map(w => `<div class="unlock"><span class="text-3xl">${w.icon}</span><div><div class="text-xs tracking-widest text-amber-300">NEW WEAPON UNLOCKED</div><div class="font-title text-lg">${w.name}</div><div class="text-xs text-slate-300">${w.desc}</div></div></div>`).join('');
  const rev = Dir.review({ n, deaths: G.deaths, dmg: G.dmgTaken, maxHp: pl.maxHp, time: G.runTime });
  $('dnDir').innerHTML = `<b>${rev.msg}</b> · next threat ×${Dir.threat(n + 1).toFixed(2)}`;
  G.perkChoices = Dir.genPerks(n); G.perkPicked = false;
  $('dnPerks').innerHTML = G.perkChoices.map((p, i) => `<button class="perk r-${p.r.id}" data-perk="${i}"><span class="text-2xl">${p.def.icon}</span><b>${p.def.name}</b><small>${p.def.fmt(p.v)}</small><i>${p.r.name}</i></button>`).join('');
  $('btnNext').classList.add('btn-off'); $('btnNext').textContent = 'NEXT LEVEL ▶';
  Snd.win(); showOv('ovDone');
}
function pauseGame() { if (state !== 'play') return; state = 'paused'; showOv('ovPause'); }
function resumeGame() { if (state !== 'paused') return; state = 'play'; showOv(null); acc = 0; last = performance.now(); }
function toMenu() { state = 'menu'; showOv('ovMenu'); $('hud').classList.add('hidden'); $('touch').classList.add('hidden'); buildMenuScene(); refreshMenu(); }
function refreshMenu() {
  $('contTxt').textContent = save.completed > 0 ? `CONTINUE · LEVEL ${save.completed + 1}` : 'START ADVENTURE';
  $('bestTxt').textContent = save.best; $('shardMenu').textContent = save.shards;
}

/* ---------------- upgrades & armory ---------------- */
const UPG = [
  { k: 'hp', name: 'Vitality', icon: '❤️', desc: '+20 max health', max: Infinity },
  { k: 'atk', name: 'Blade Power', icon: '⚔️', desc: '+12% weapon damage', max: Infinity },
  { k: 'spd', name: 'Swiftness', icon: '💨', desc: '+6% movement speed', max: Infinity },
  { k: 'eng', name: 'Spirit', icon: '⚡', desc: '+10 max energy, faster gain', max: Infinity },
  { k: 'grd', name: 'Iron Guard', icon: '🛡️', desc: '-4% damage taken', max: Infinity },
];
const upCost = lv => 60 + lv * 45 + lv * lv * 6;
function renderUpg() {
  $('upShards').textContent = save.shards;
  $('pkList').innerHTML = PERKS.filter(p => pk(p.k) > 0).map(p => `<span class="chip text-xs">${p.icon} ${p.fmt(+pk(p.k).toFixed(1))}</span>`).join('') || '<span class="text-xs text-slate-400">Clear levels to earn generated perks</span>';
  $('upGrid').innerHTML = UPG.map(u => {
    const lv = save.up[u.k], maxed = lv >= u.max, cost = upCost(lv), can = !maxed && save.shards >= cost;
    const fill = lv > 0 && lv % 10 === 0 ? 10 : lv % 10, pips = Array.from({ length: 10 }, (_, i) => `<i class="${i < fill ? 'on' : ''}"></i>`).join('');
    return `<div class="ucard"><div class="flex items-center gap-3"><span class="text-3xl">${u.icon}</span><div class="flex-1"><div class="font-title text-sm tracking-wider">${u.name} <span class="text-cyan-300">Lv ${lv}</span></div><div class="text-xs text-slate-300">${u.desc}</div></div></div><div class="pips">${pips}</div><button class="btn btn-sm ${can ? '' : 'btn-off'}" data-buy="${u.k}" ${can ? '' : 'disabled'}>${maxed ? 'MAX' : '◆ ' + cost}</button></div>`;
  }).join('');
  $('wpGrid').innerHTML = WEAPONS.map((w, i) => {
    const un = save.completed >= w.unlock, sel = save.weapon === i;
    return `<div class="wcard ${sel ? 'sel' : ''} ${un ? '' : 'lock'}"><span class="text-3xl">${un ? w.icon : '🔒'}</span><div class="flex-1 min-w-0"><div class="font-title text-sm tracking-wider" style="color:${w.col}">${w.name}</div><div class="text-xs text-slate-300">${w.desc}</div><div class="text-[11px] text-slate-400 mt-1">DMG ${w.dmg} · REACH ${w.reach} · MASTERY ${wmLine(i)}</div><div class="text-[11px] text-amber-300 mt-0.5">${wmPerks(i)}${un ? '' : ' · unlocks after level ' + w.unlock}</div></div><button class="btn btn-sm ${un && !sel ? '' : 'btn-off'}" data-equip="${i}" ${un && !sel ? '' : 'disabled'}>${sel ? 'EQUIPPED' : un ? 'EQUIP' : 'LOCKED'}</button></div>`;
  }).join('');
}
function applyUpgradesToPlayer() { if (!pl.maxHp) return; const dh = maxHpNow() - pl.maxHp; pl.maxHp += dh; pl.hp += dh; pl.maxEn = maxEnNow(); pl.weapon = save.weapon; }
document.addEventListener('click', e => {
  const t = e.target.closest('[data-buy],[data-equip],[data-act],[data-level],[data-perk]'); if (!t) return;
  if (t.blur) t.blur();
  Snd.ui();
  if (t.dataset.buy) { const k = t.dataset.buy, lv = save.up[k], cost = upCost(lv); if (save.shards >= cost) { save.shards -= cost; save.up[k]++; persist(); applyUpgradesToPlayer(); Snd.heal(); renderUpg(); } }
  else if (t.dataset.equip) { save.weapon = +t.dataset.equip; persist(); applyUpgradesToPlayer(); renderUpg(); }
  else if (t.dataset.level) startLevel(+t.dataset.level);
  else if (t.dataset.perk !== undefined) {
    if (G.perkPicked) return; const p = G.perkChoices[+t.dataset.perk]; G.perkPicked = true;
    save.pk[p.def.k] = Math.round(((save.pk[p.def.k] || 0) + p.v) * 10) / 10; save.perks = (save.perks || 0) + 1; persist(); applyUpgradesToPlayer(); Snd.win();
    document.querySelectorAll('#dnPerks .perk').forEach(b => b.classList.add(b === t ? 'sel' : 'dim')); $('btnNext').classList.remove('btn-off');
  }
  else ACT[t.dataset.act] && ACT[t.dataset.act]();
});
let lvPage = 0;
function renderLevels() {
  const per = 24, maxPage = Math.floor(save.completed / per); lvPage = clamp(lvPage, 0, maxPage); const start = lvPage * per;
  $('lvGrid').innerHTML = Array.from({ length: per }, (_, i) => { const n = start + i + 1, un = n <= save.completed + 1, boss = n % 8 === 0, done = n <= save.completed;
    return `<button class="lv ${un ? '' : 'lock'} ${boss ? 'boss' : ''} ${done ? 'done' : ''}" ${un ? `data-level="${n}"` : 'disabled'}><b>${un ? (boss ? '☠' : n) : '🔒'}</b><small>${boss ? 'BOSS ' + n : THEMES[(n - 1) % 6].name.split(' ')[0]}</small></button>`; }).join('');
  $('lvPage').textContent = `LEVELS ${start + 1}–${start + per}`;
}
const ACT = {
  play: () => startLevel(save.completed + 1),
  newgame: () => { if (save.completed > 0 && !confirm('Start a new game? All upgrades and progress will be erased.')) return; save = defSave(); persist(); refreshMenu(); startLevel(1); },
  levels: () => { lvPage = Math.floor(save.completed / 24); renderLevels(); showOv('ovLevels'); },
  upgrades: () => { upgFrom = state === 'paused' ? 'ovPause' : 'ovMenu'; renderUpg(); showOv('ovUpg'); },
  upgDone: () => { showOv(upgFrom); refreshMenu(); },
  upgNext: () => { upgFrom = 'ovDone'; renderUpg(); showOv('ovUpg'); },
  controls: () => { ctrlFrom = state === 'paused' ? 'ovPause' : 'ovMenu'; showOv('ovCtrl'); },
  ctrlDone: () => showOv(ctrlFrom),
  back: () => showOv('ovMenu'),
  pause: pauseGame,
  resume: resumeGame,
  restart: () => startLevel(L.n),
  menu: toMenu,
  respawn,
  next: () => startLevel(L.n + 1),
  lvPrev: () => { lvPage--; renderLevels(); },
  lvNext: () => { lvPage++; renderLevels(); },
  sound: () => { const on = Snd.toggle(); $('soundBtn').textContent = on ? '🔊 SOUND ON' : '🔇 SOUND OFF'; },
};

/* ---------------- camera ---------------- */
function updateCamera(dt, snap) {
  const A = L.arena; let minX = 0, maxX = Math.max(0, L.cols * TILE - VW);
  if (A && A.active && !A.done) { minX = A.x0; maxX = Math.max(A.x0, A.x1 + TILE * 3 - VW); }
  const look = pl.face * 70 + clamp(pl.vx * 0.12, -60, 60);
  const tx = clamp(pl.x - VW * 0.5 + look, minX, maxX), ty = clamp(pl.y - VH * 0.62, 0, Math.max(0, ROWS * TILE - VH));
  if (snap) { cam.x = tx; cam.y = ty; return; }
  cam.x += (tx - cam.x) * (1 - Math.exp(-dt * 7)); cam.y += (ty - cam.y) * (1 - Math.exp(-dt * (pl.vy > 700 ? 12 : 5)));
}

/* ---------------- simulation ---------------- */
function step(dt) {
  if (FX.hitStop > 0) { FX.hitStop -= dt; updateFX(dt * 0.25); return; }
  G.time += dt; if (!pl.dead && state === 'play') G.runTime += dt;
  updateTraps(dt); updatePlayer(dt);
  for (const e of G.enemies) { if (!e.boss && !e.dead && Math.abs(e.x - pl.x) > 1600) continue; updateEnemy(e, dt * (e.stat && e.stat.freeze > 0 ? (e.boss ? 0.75 : 0.4) : 1)); }
  if (G.enemies.some(e => e.remove)) G.enemies = G.enemies.filter(e => !e.remove);
  updateArrows(dt); updateHaz(dt); updatePickups(dt); updateFX(dt); updateExtras(dt);
  if (G.comboPop > 0) G.comboPop -= dt; if (G.bossIntro > 0) G.bossIntro -= dt;
  if (pl.dead) { G.deadT += dt; if (G.deadT > 1.3 && state === 'play') showDeath(); }
  if (G.exit && state === 'play') completeLevel();
}
function switchWeapon(i) {
  if (i < 0 || i >= WEAPONS.length || save.completed < WEAPONS[i].unlock || i === pl.weapon || pl.dead) return;
  save.weapon = i; pl.weapon = i; pl.comboStep = 0; persist(); addRing(pl.x, pl.y - 30, 50, WEAPONS[i].col, 0.3, 3); G.toast(WEAPONS[i].name.toUpperCase(), WEAPONS[i].col); Snd.ui();
}

/* ---------------- rendering ---------------- */
function drawWeather(dt, time, front) {
  const th = L.theme, fx = th.fx;
  let wi = 0;
  for (const w of weather) {
    if (lowQ && (wi++ & 1)) continue;
    const depth = w.s; if ((depth > 0.7) !== front) continue;
    if (fx === 'snow') { w.y += dt * (0.05 + w.s * 0.08); w.x += Math.sin(time + w.p) * dt * 0.02; }
    else if (fx === 'rain') { w.y += dt * (0.9 + w.s * 0.6); w.x -= dt * 0.12; }
    else if (fx === 'ember' || fx === 'spark') { w.y -= dt * (0.05 + w.s * 0.1); w.x += Math.sin(time * 2 + w.p) * dt * 0.03; }
    else if (fx === 'dust') { w.x -= dt * (0.08 + w.s * 0.1); w.y += Math.sin(time + w.p) * dt * 0.01; }
    else { w.x += Math.sin(time * 0.7 + w.p) * dt * 0.02; w.y += Math.cos(time * 0.9 + w.p) * dt * 0.02; }
    if (w.y > 1) w.y -= 1; if (w.y < 0) w.y += 1; if (w.x > 1) w.x -= 1; if (w.x < 0) w.x += 1;
    const x = w.x * VW, y = w.y * VH;
    if (fx === 'rain') { c.strokeStyle = 'rgba(170,200,255,.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 18 * w.s); c.stroke(); }
    else if (fx === 'snow') { c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath(); c.arc(x, y, 1 + w.s * 1.6, 0, TAU); c.fill(); }
    else if (fx === 'firefly') { c.globalCompositeOperation = 'lighter'; c.fillStyle = hexA('#ffe27a', 0.35 + 0.55 * Math.abs(Math.sin(time * 2 + w.p))); c.beginPath(); c.arc(x, y, 1.5 + w.s * 2, 0, TAU); c.fill(); c.globalCompositeOperation = 'source-over'; }
    else if (fx === 'ember') { c.globalCompositeOperation = 'lighter'; c.fillStyle = hexA('#ff7a2a', 0.5 + 0.4 * Math.sin(time * 5 + w.p)); c.fillRect(x, y, 2 + w.s * 2, 2 + w.s * 2); c.globalCompositeOperation = 'source-over'; }
    else if (fx === 'spark') { c.globalCompositeOperation = 'lighter'; c.fillStyle = hexA(w.p > 3 ? '#22d3ee' : '#ff2e93', 0.7); c.fillRect(x, y, 2, 2 + w.s * 3); c.globalCompositeOperation = 'source-over'; }
    else { c.fillStyle = 'rgba(255,220,170,.25)'; c.fillRect(x, y, 2 + w.s * 3, 1.2); }
  }
}
const glowCache = new Map();
function glow(x, y, r, col, a) {            // sprite-cached radial light (no per-frame gradient allocation)
  const rq = Math.max(10, Math.round(r / 10) * 10), key = col + '|' + rq + '|' + Math.round(a * 50);
  let s = glowCache.get(key);
  if (!s) { s = document.createElement('canvas'); s.width = s.height = rq * 2; const g = s.getContext('2d'), gr = g.createRadialGradient(rq, rq, 2, rq, rq, rq); gr.addColorStop(0, hexA(col, a)); gr.addColorStop(1, hexA(col, 0)); g.fillStyle = gr; g.fillRect(0, 0, rq * 2, rq * 2); s.rq = rq; glowCache.set(key, s); }
  c.drawImage(s, x - s.rq, y - s.rq);
}
function drawWorld(time, dt) {
  drawBackground(c, cam, VW, VH, time);
  drawWeather(dt, time, false);
  c.save();
  const sh = FX.shake; c.translate(-cam.x + (sh ? rnd(-sh, sh) * 0.5 : 0), -cam.y + (sh ? rnd(-sh, sh) * 0.5 : 0));
  drawTiles(c, cam, VW, VH, time); drawTraps(c, time, cam, VW, VH);
  for (const e of G.enemies) if (e.dead) drawEnemy(c, e, time);
  for (const e of G.enemies) if (!e.dead && Math.abs(e.x - (cam.x + VW / 2)) < VW) drawEnemy(c, e, time);
  drawExtras(c, time); drawPlayer(c); drawProjectiles(c, time); drawFX(c);
  // dynamic lights (additive)
  c.save(); c.globalCompositeOperation = 'lighter';
  glow(pl.x, pl.y - 30, 220, L.theme.accent, 0.16);
  if (!lowQ) for (const f of L.flags) if (f.on) glow(f.x, f.y - 50, 130, f.boss ? '#ffd84a' : L.theme.accent, 0.22);
  if (L.portal && L.portal.open) glow(L.portal.x, L.portal.y - 56, 200, L.theme.accent, 0.3);
  if (!lowQ) for (const v of L.vents) if (ventState(v, G.time) === 2) glow(v.x, v.y - 70, 150, '#ff8a2a', 0.4);
  if (!lowQ) for (const s of L.saws) glow(s.x, s.y, 70, '#ff3355', 0.18);
  for (const e of G.enemies) if (e.boss && !e.dead && e.active) glow(e.x, e.y - e.h / 2, 260, e.def.glow, 0.12);
  if (!lowQ) for (const h of G.haz) if (h.t !== 'quake' && !(h.t === 'rain' && h.warn > 0)) glow(h.x, h.t === 'rain' ? h.y : h.gy - 30, 110, '#ff8a2a', 0.3);
  c.restore();
  c.restore();
  drawWeather(dt, time, true);
}
function render(dt) {
  const time = performance.now() / 1000;
  c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H);
  c.save(); c.scale(SC, SC);
  if (state === 'menu') drawMenuScene(dt, time); else drawWorld(time, dt);
  c.restore();
  // screen-space grading
  c.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (state !== 'menu') drawDarkness(c, W, H, SC, cam);
  c.globalCompositeOperation = 'overlay'; c.fillStyle = L.theme.tint; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over';
  if (state !== 'menu' && iceOn()) { c.fillStyle = 'rgba(140,210,255,.12)'; c.fillRect(0, 0, W, H); }
  c.fillStyle = vig; c.fillRect(0, 0, W, H);
  if (state !== 'menu' && pl.hp > 0 && pl.hp / pl.maxHp < 0.3) { c.globalAlpha = 0.5 + 0.5 * Math.sin(time * 6); c.fillStyle = redVig; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
  if (FX.flash > 0) { c.globalAlpha = Math.min(1, FX.flash); c.fillStyle = FX.flashCol; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
}

/* ---------------- main-menu backdrop ---------------- */
function buildMenuScene() {
  buildLevel(1 + Math.floor(Math.random() * 6));
  L.g.fill(0); for (let cx = 0; cx < MAXC; cx++) for (let y = 16; y < ROWS; y++) L.g[cx * ROWS + y] = 1;
  L.enemies = []; L.movers = []; L.saws = []; L.vents = []; L.flags = []; L.hints = []; L.portal = null; L.arena = null; L.cols = MAXC;
  resetPlayer(10 * TILE, 16 * TILE, false); G.enemies = []; G.pickups = []; G.arrows = []; G.haz = []; initWeather(); cam.x = 0; cam.y = 16 * TILE - VH * 0.62 + 20; clearFX();
}
function drawMenuScene(dt, time) {
  menuT += dt; G.time = menuT; cam.x += 190 * dt; if (cam.x > (MAXC - 80) * TILE) cam.x = 0;
  cam.y = clamp(16 * TILE - VH * 0.66, 0, ROWS * TILE - VH);
  pl.x = cam.x + VW * 0.26; pl.y = 16 * TILE; pl.vx = 300; pl.face = 1; pl.anim = 'run'; pl.animT = menuT; pl.act = ''; pl.dead = false; pl.inv = 0; pl.hp = 1;
  if (Math.random() < 0.3) dust(pl.x - 10, pl.y, 1, -1);
  updateFX(dt);
  drawBackground(c, cam, VW, VH, time); drawWeather(dt, time, false);
  c.save(); c.translate(-cam.x, -cam.y); drawTiles(c, cam, VW, VH, time); drawPlayer(c); drawFX(c);
  c.save(); c.globalCompositeOperation = 'lighter'; glow(pl.x, pl.y - 30, 240, L.theme.accent, 0.2); c.restore(); c.restore();
  drawWeather(dt, time, true);
}

/* ---------------- HUD ---------------- */
let hudSig = '', hudWs = '';
function buildWslots() {
  $('wslots').innerHTML = WEAPONS.map((w, i) => `<div class="wslot" title="${w.name}"><span class="wk">${i + 1}</span><span class="wi">${w.icon}</span></div>`).join('');
}
function updateHUD() {
  const hp = clamp(pl.hp / pl.maxHp, 0, 1), en = clamp(pl.en / pl.maxEn, 0, 1);
  $('hpFill').style.width = hp * 100 + '%'; $('hpGhost').style.width = hp * 100 + '%'; $('hpTxt').textContent = `${Math.ceil(pl.hp)} / ${pl.maxHp}`;
  $('enFill').style.width = en * 100 + '%'; $('enTxt').textContent = Math.floor(pl.en);
  $('enBox').classList.toggle('full', en > 0.99);
  $('sp1').classList.toggle('ready', pl.en >= 30); $('sp2').classList.toggle('ready', pl.en >= 25); $('sp3').classList.toggle('ready', pl.en >= 80);
  $('shardTxt').textContent = save.shards + G.shardsRun;
  const cb = $('comboBox');
  if (G.combo > 1) { cb.classList.add('on'); $('comboNum').textContent = G.combo; if (G.comboPop > 0.2) { cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop'); } $('comboBar').style.width = clamp(G.comboT / 2.6, 0, 1) * 100 + '%'; }
  else cb.classList.remove('on');
  const b = G.boss, show = b && L.arena && L.arena.active && !L.arena.done;
  $('bossBar').classList.toggle('on', !!show);
  if (show) { $('bossName').textContent = b.def.name.toUpperCase(); $('bossSub').textContent = b.p3 ? '— FURY —' : b.p2 ? '— ENRAGED —' : b.def.sub; $('bossFill').style.width = clamp(b.hp / b.maxHp, 0, 1) * 100 + '%'; $('bossGhost').style.width = clamp(b.hp / b.maxHp, 0, 1) * 100 + '%'; $('bossBar').classList.toggle('rage', !!b.p2); }
  extraHUD();
  const sig = save.completed + ':' + pl.weapon;
  if (sig !== hudWs) { hudWs = sig; [...$('wslots').children].forEach((el, i) => { const un = save.completed >= WEAPONS[i].unlock; el.classList.toggle('locked', !un); el.classList.toggle('sel', pl.weapon === i); el.querySelector('.wi').textContent = un ? WEAPONS[i].icon : '🔒'; }); }
}

/* ---------------- touch controls ---------------- */
document.querySelectorAll('#touch [data-key]').forEach(b => {
  const code = b.dataset.key;
  const on = e => { e.preventDefault(); Snd.unlock(); if (!Keys[code]) Pressed[code] = true; Keys[code] = true; b.classList.add('down'); };
  const off = e => { e.preventDefault(); Keys[code] = false; b.classList.remove('down'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});

/* ---------------- main loop ---------------- */
function frame(now) {
  requestAnimationFrame(frame);
  const rdt = Math.min(0.1, (now - last) / 1000); last = now;
  fpsAvg += (rdt - fpsAvg) * 0.05;               // adaptive quality: drop glow/weather/sky extras on slow devices
  if (fpsAvg > 0.026) { slowN++; fastN = 0; } else if (fpsAvg < 0.019) { fastN++; slowN = 0; } else slowN = fastN = 0;
  if (!lowQ && slowN > 120) lowQ = true; else if (lowQ && fastN > 600) lowQ = false;
  if (pr('pause')) { KB.pause.forEach(k => delete Pressed[k]); if (state === 'play') pauseGame(); else if (state === 'paused') resumeGame(); }
  if (state === 'menu' && (Pressed.Enter || Pressed.NumpadEnter)) ACT.play();
  if (state === 'play') for (let i = 0; i < WEAPONS.length; i++) if (Pressed['Digit' + (i + 1)]) { delete Pressed['Digit' + (i + 1)]; switchWeapon(i); }
  if (state === 'play') { if (Pressed.KeyQ) { delete Pressed.KeyQ; switchWeapon((pl.weapon + WEAPONS.length - 1) % WEAPONS.length); } if (Pressed.KeyE) { delete Pressed.KeyE; switchWeapon((pl.weapon + 1) % WEAPONS.length); } }
  if (state === 'play' || state === 'dead') {
    acc += rdt; let n = 0;
    while (acc >= DT && n < 10) { step(DT); acc -= DT; n++; clearPressed(); if (state !== 'play' && state !== 'dead') break; }
    if (n >= 10) acc = 0;
    if (state === 'play' || state === 'dead') { updateCamera(rdt, false); emitPlayerTrail(); updateHUD(); }
  } else clearPressed();
  render(rdt);
}
window.SB = { lowQ: () => lowQ, G, pl, startLevel, step, get L() { return L; }, get state() { return state; }, cam, respawn, ACT };

/* ---------------- boot ---------------- */
buildWslots(); buildMenuScene(); refreshMenu(); showOv('ovMenu');
Snd.on || ($('soundBtn').textContent = '🔇 SOUND OFF');
{
  const q = new URLSearchParams(location.search);
  if (q.get('level')) { if (q.get('unlock')) { save.completed = +q.get('unlock'); } startLevel(+q.get('level')); }
}
last = performance.now(); requestAnimationFrame(frame);
