'use strict';
/* =====================================================================
   FEATURES — status effects, weapon mastery, kunai + grapple hook,
   new enemy types, level modifiers, secret chests, extra bosses.
   Loaded after entities.js: it extends / wraps the base game functions.
   ===================================================================== */

/* ------------------------------------------------------------------ */
/* STATUS EFFECTS  (burn · freeze · stun)                              */
/* ------------------------------------------------------------------ */
const STAT = {
  burn: { col: '#ff8a2a', name: 'BURNING', icon: '🔥' },
  freeze: { col: '#8fe3ff', name: 'FROZEN', icon: '❄️' },
  stun: { col: '#ffe14a', name: 'STUNNED', icon: '⚡' },
};
THEMES.forEach((t, i) => { t.status = [null, 'burn', 'freeze', 'stun', 'burn', 'stun'][i]; }); // which hazard each realm favours

const stOf = t => t.stat || (t.stat = { burn: 0, freeze: 0, stun: 0, tick: 0 });
function applyStatus(t, kind, dur) {
  const s = stOf(t), isP = t === pl;
  if (t.dead) return;
  if (isP) {
    if ((kind === 'freeze' || kind === 'stun') && (pl.statImm || 0) > 0) return;
    if (pl.act === 'ult') return;
  } else if (t.boss) { if (kind === 'stun') { addText(t.x, t.y - t.h - 10, 'RESIST', '#ccc', 12); return; } dur *= 0.5; }
  const was = s[kind] > 0; s[kind] = Math.max(s[kind], dur);
  if (kind === 'stun') {
    if (isP) { pl.stunT = Math.max(pl.stunT || 0, dur); if (pl.act === 'attack' || pl.act === 'block') pl.act = ''; pl.atkBuf = false; }
    else { t.stun = Math.max(t.stun || 0, dur); t.state = 'stun'; t.t = 0; t.guard = false; }
  }
  if (!was) { addText(t.x, t.y - t.h - (isP ? 26 : 22), STAT[kind].name, STAT[kind].col, 13); addRing(t.x, t.y - t.h / 2, 38, STAT[kind].col, 0.3, 3); }
}
function dotDamage(t, d) {
  if (t === pl) {
    if (pl.dead || pl.inv > 0.4) return;
    d *= (1 - guardTotal()); G.dmgTaken += d; pl.hp -= d; pl.flash = 0.06; addText(pl.x, pl.y - pl.h - 6, Math.ceil(d), '#ff9a3a', 12);
    if (pl.hp <= 0) killPlayer('BURNED');
  } else {
    if (t.dead) return; t.hp -= d; t.flash = 0.06; addText(t.x + rnd(-6, 6), t.y - t.h - 4, Math.ceil(d), '#ff9a3a', 11);
    if (t.hp <= 0) killEnemy(t, 0);
  }
}
function tickStatus(t, dt) {
  const s = t.stat; if (!s) return;
  const isP = t === pl;
  for (const k of ['burn', 'freeze', 'stun']) if (s[k] > 0) { s[k] -= dt; if (s[k] <= 0 && isP && k !== 'burn') pl.statImm = 1.3; }
  if (isP) { pl.statImm = Math.max(0, (pl.statImm || 0) - dt); pl.stunT = Math.max(0, (pl.stunT || 0) - dt); }
  if (s.burn > 0) {
    s.tick += dt; if (Math.random() < 0.5) addP(t.x + rnd(-8, 8), t.y - rnd(10, t.h), rnd(-20, 20), rnd(-130, -60), 0.4, rnd(3, 6), '#ff8a2a', { add: true });
    if (s.tick >= 0.5) { s.tick = 0; dotDamage(t, isP ? Math.min(14, 3 + L.n * 0.25) : (t.boss ? t.maxHp * 0.006 : t.maxHp * 0.035)); }
  }
  if (s.freeze > 0 && Math.random() < 0.15) addP(t.x + rnd(-10, 10), t.y - rnd(0, t.h), 0, rnd(20, 60), 0.5, 3, '#cff4ff', { add: true });
  if (s.stun > 0 && !isP && t.state !== 'stun' && !t.boss) { t.state = 'stun'; t.stun = s.stun; }
}
function drawStatusFX(c, t, time) {
  const s = t.stat; if (!s || t.dead) return;
  if (s.burn > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(t.x, t.y - t.h / 2, 4, t.x, t.y - t.h / 2, t.h * 0.75); g.addColorStop(0, 'rgba(255,140,40,.45)'); g.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = g; c.fillRect(t.x - t.h, t.y - t.h * 1.4, t.h * 2, t.h * 1.6); c.restore(); }
  if (s.freeze > 0) {
    c.save(); c.fillStyle = 'rgba(150,225,255,.32)'; c.strokeStyle = 'rgba(235,252,255,.85)'; c.lineWidth = 1.5;
    const x = t.x - t.w / 2 - 3, y = t.y - t.h - 3, w = t.w + 6, h = t.h + 4; c.beginPath(); c.moveTo(x, y + 8); c.lineTo(x + 6, y); c.lineTo(x + w - 6, y + 3); c.lineTo(x + w, y + 10); c.lineTo(x + w - 3, y + h); c.lineTo(x + 4, y + h); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(x + w * 0.3, y + 4); c.lineTo(x + w * 0.5, y + h * 0.5); c.lineTo(x + w * 0.2, y + h * 0.85); c.stroke(); c.restore();
  }
  if (s.stun > 0) { c.save(); c.fillStyle = '#ffe14a'; c.font = '900 14px Orbitron, sans-serif'; c.textAlign = 'center'; for (let i = 0; i < 3; i++) { const a = time * 7 + i * 2.09; c.fillText('✦', t.x + Math.cos(a) * 16, t.y - t.h - 8 + Math.sin(a) * 4); } c.restore(); }
}

/* which status (if any) a hit should inflict on the player */
function pickStatus(o) {
  if (o.status) return Math.random() < (o.status[2] == null ? 1 : o.status[2]) ? o.status : null;
  const b = G.boss && L.arena && L.arena.active && !L.arena.done ? G.boss : null;
  if (b && b.def.status && Math.random() < 0.4) return [b.def.status, b.def.status === 'burn' ? 3 : b.def.status === 'freeze' ? 2 : 0.8];
  if (!b && (o.src || o.proj) && L.theme.status && Math.random() < (o.src && o.src.elite ? 0.4 : 0.2)) { const k = L.theme.status; return [k, k === 'burn' ? 3 : k === 'freeze' ? 1.8 : 0.7]; }
  return null;
}
const _hurtPlayer = hurtPlayer;
hurtPlayer = function (dmg, srcX, o = {}) {
  const r = _hurtPlayer(dmg, srcX, o);
  if (r === 'hit' && !pl.dead) { const s = pickStatus(o); if (s) applyStatus(pl, s[0], s[1]); }
  return r;
};
const _damageEnemy = damageEnemy;
damageEnemy = function (e, dmg, o) { if (e.stat && e.stat.freeze > 0) dmg *= 1.25; return _damageEnemy(e, dmg, o); };

/* ------------------------------------------------------------------ */
/* WEAPON MASTERY                                                      */
/* ------------------------------------------------------------------ */
const MELEM = { katana: 'freeze', sword: 'burn', daggers: 'stun', spear: 'freeze', axe: 'burn' };
const wmNeed = n => 5 * n * (n + 1);                 // kills needed for mastery level n : 10, 30, 60, 100 …
function wmInfo(i) {
  const w = WEAPONS[i], kills = (save.wm && save.wm[w.id]) || 0; let lv = 0; while (wmNeed(lv + 1) <= kills) lv++;
  return {
    id: w.id, kills, lv, prev: wmNeed(lv), next: wmNeed(lv + 1),
    dmg: 0.03 * lv, reach: lv >= 2 ? Math.min(0.45, 0.10 + 0.015 * (lv - 2)) : 0,
    elem: lv >= 4 ? MELEM[w.id] : null, chance: lv >= 4 ? Math.min(0.6, 0.22 + 0.03 * (lv - 4)) : 0,
    fin: lv >= 6, steal: lv >= 8 ? 0.015 : 0,
  };
}
const wmLine = i => { const m = wmInfo(i); return `LV ${m.lv} · ${m.kills}/${m.next}`; };
const wmPerks = i => { const m = wmInfo(i), a = []; if (m.lv >= 1) a.push(`+${Math.round(m.dmg * 100)}% dmg`); if (m.reach) a.push(`+${Math.round(m.reach * 100)}% reach`); if (m.elem) a.push(`${Math.round(m.chance * 100)}% ${STAT[m.elem].icon}`); if (m.fin) a.push('finisher shockwave'); if (m.steal) a.push('lifesteal'); return a.join(' · ') || 'Kill enemies to master this weapon'; };
function masteryKill(e) {
  if (!save.wm) save.wm = {}; if (e.revived) return;
  const id = WEAPONS[pl.weapon].id, before = wmInfo(pl.weapon).lv;
  save.wm[id] = (save.wm[id] || 0) + (e.boss ? 10 : e.elite ? 2 : 1);
  const m = wmInfo(pl.weapon);
  if (m.lv > before) {
    persist(); queueToast(`${WEAPONS[pl.weapon].name.toUpperCase()} MASTERY ${m.lv}!`, WEAPONS[pl.weapon].col);
    addRing(pl.x, pl.y - 30, 110, WEAPONS[pl.weapon].col, 0.5, 5); burst(pl.x, pl.y - 30, WEAPONS[pl.weapon].col, 26, 400); Snd.win();
    const nw = { 2: 'REACH UP', 4: STAT[m.elem || 'burn'].name + ' STRIKES', 6: 'FINISHER SHOCKWAVE', 8: 'LIFESTEAL' }[m.lv]; if (nw) addText(pl.x, pl.y - pl.h - 44, nw, '#ffd84a', 16);
  }
}

/* ------------------------------------------------------------------ */
/* KUNAI (T) + GRAPPLE HOOK (G)                                        */
/* ------------------------------------------------------------------ */
G.kunai = []; G.bombs = []; let kunaiCD = 0;
function throwKunai() {
  const p = pl; if (p.dead || kunaiCD > 0 || (p.act !== '' && p.act !== 'block' && p.act !== 'attack') || p.stunT > 0) return;
  kunaiCD = 0.42; const up = dn('climbUp') ? -0.5 : dn('down') ? 0.45 : 0, a = (p.face > 0 ? 0 : Math.PI) + (p.face > 0 ? up : -up);
  const d = playerDamage(0.6);
  G.kunai.push({ x: p.x + p.face * 16, y: p.y - 36, vx: Math.cos(a) * 920, vy: Math.sin(a) * 920, dmg: d.dmg, crit: d.crit, life: 1.1, rot: 0, face: p.face });
  Snd.swing(); burst(p.x + p.face * 18, p.y - 36, '#dfe', 4, 160, { dir: a, spread: 0.3, line: true });
}
function updateKunai(dt) {
  kunaiCD -= dt;
  const M = wmInfo(pl.weapon);
  for (const k of G.kunai) {
    k.vy += 380 * dt; k.x += k.vx * dt; k.y += k.vy * dt; k.life -= dt; k.rot += dt * 30;
    if (solidAtPx(k.x, k.y)) { k.life = 0; burst(k.x, k.y, '#fff', 4, 140); continue; }
    for (const e of G.enemies) {
      if (e.dead || (e.boss && !e.active) || k.life <= 0) continue;
      if (Math.abs(k.x - e.x) < e.w / 2 + 6 && k.y > e.y - e.h - 6 && k.y < e.y + 4) {
        damageEnemy(e, k.dmg, { dir: sgn(k.vx), kb: 120, stun: 0.12, col: '#dfe', crit: k.crit, eg: 0.5, noMast: true });
        if (M.elem && Math.random() < M.chance + 0.1) applyStatus(e, M.elem, M.elem === 'stun' ? 0.9 : 3);
        k.life = 0; break;
      }
    }
  }
  G.kunai = G.kunai.filter(k => k.life > 0);
}
function tryHook() {
  const p = pl; if (p.dead || p.act === 'hook' || p.stunT > 0 || !L.anchors || !L.anchors.length) return;
  let best = null, bd = 460;
  for (const a of L.anchors) { if (a === p.lastHook && G.time - p.lastHookT < 1.5) continue; const dx = a.x - p.x, dy = a.y - (p.y - 36), d = Math.hypot(dx, dy) + (dx * p.face < -30 ? 200 : 0); if (d < bd && dy < 40) { bd = d; best = a; } }
  if (!best) { addText(p.x, p.y - p.h - 14, 'NO HOOK IN RANGE', '#9aa', 11); return; }
  p.act = 'hook'; p.actT = 0; p.hook = best; p.lastHook = best; p.lastHookT = G.time; p.atkBuf = false; p.noGrav = true; p.climbing = false; p.inv = Math.max(p.inv, 0.1);
  Snd.dodge(); addRing(best.x, best.y, 40, '#9ff', 0.3, 3);
}
function hookStep(dt, mx) {
  const p = pl, a = p.hook; p.actT += dt; p.noGrav = true;
  const dx = a.x - p.x, dy = a.y - (p.y - 36), d = Math.hypot(dx, dy) || 1, sp = 980;
  p.vx = dx / d * sp; p.vy = dy / d * sp; p.face = dx >= 0 ? 1 : -1; p.inv = Math.max(p.inv, 0.05);
  addP(p.x, p.y - 30, rnd(-20, 20), rnd(-20, 20), 0.25, 4, 'rgba(160,240,255,.6)', { add: true });
  if (d < 40 || p.actT > 1.2 || p.stunT > 0) { p.act = ''; p.noGrav = false; p.vy = -560; p.vx = p.face * 600; p.lock = 0.45; p.jumps = 1; p.coyote = 0; p.djT = 9; addRing(p.x, p.y - 30, 44, '#9ff', 0.25, 3); }
}

/* ------------------------------------------------------------------ */
/* NEW ENEMIES : mage (teleports) · bomber · healer (revives) · drone  */
/* ------------------------------------------------------------------ */
Object.assign(PAL, {
  mage: { skin: '#e4c4a8', cloth: '#5a2a8a', cloth2: '#321a56', accent: '#d58bff', boot: '#140a24', helm: 'hood', hc: '#4a2272', eye: '#ffb0ff' },
  bomber: { skin: '#d0a888', cloth: '#7a4a1a', cloth2: '#4a2a10', accent: '#ff7a2a', boot: '#1c1008', helm: 'mask', hc: '#3a2a1a', eye: '#ffcc44' },
  healer: { skin: '#ecd2b8', cloth: '#d8e6d0', cloth2: '#8ab08a', accent: '#7dffb0', boot: '#2a3a2a', helm: 'hood', hc: '#a8d0a8', eye: '#aaffcc' },
  frost: { skin: '#d8e8f4', cloth: '#3a6a98', cloth2: '#1c3a5c', accent: '#9be7ff', boot: '#0c1a2a', helm: 'crown', hc: '#6aa0d0', eye: '#bff', cape: '#2a5a90' },
  storm: { skin: '#e0cfa8', cloth: '#5a5a24', cloth2: '#33330f', accent: '#ffe14a', boot: '#1a1a08', helm: 'horn', hc: '#9a9a3a', eye: '#ffee55', cape: '#7a7a20' },
});
Object.assign(EDEF, {
  mage: { name: 'Mage', hp: 34, dmg: 15, spd: 66, range: 430, wind: .8, rec: 1.2, sc: 1, weapon: 'staff', wcol: '#d58bff', pal: 'mage', sight: 540, ranged: true, keepMin: 250, keepMax: 380, tele: true, projCol: '#d58bff', projSp: 430, projStatus: ['stun', 0.7, 0.4], score: 260, shards: 4 },
  bomber: { name: 'Bomber', hp: 46, dmg: 26, spd: 110, range: 330, wind: .6, rec: 1.3, sc: 1.05, weapon: 'dagger', wcol: '#ff9a3c', pal: 'bomber', sight: 480, ranged: true, keepMin: 150, keepMax: 280, bomb: true, score: 240, shards: 4 },
  healer: { name: 'Healer', hp: 38, dmg: 8, spd: 66, range: 360, wind: .8, rec: 1.4, sc: 1, weapon: 'staff', wcol: '#7dffb0', pal: 'healer', sight: 500, ranged: true, keepMin: 220, keepMax: 340, healer: true, projCol: '#7dffb0', projSp: 480, score: 300, shards: 5 },
  drone: { name: 'Wisp Drone', hp: 30, dmg: 13, spd: 120, range: 60, wind: .5, rec: 1, sc: 0.62, weapon: 'katana', pal: 'mage', sight: 560, fly: true, score: 200, shards: 3 },
});
Object.assign(ENEMY_UNLOCK, { drone: 9, mage: 10, bomber: 12, healer: 14 });

const _makeEnemy = makeEnemy;
makeEnemy = function (type, x, y, b0, b1, lv) {
  const e = _makeEnemy(type, x, y, b0, b1, lv);
  if (e.def.fly) { e.noGrav = true; e.y = y - 150; e.w = 26; e.h = 26; e.base = y - 150; e.dive = 0; e.ph = rnd(0, 6); e.state = 'hover'; }
  if (e.def.tele) e.tpCd = rnd(2, 4);
  if (e.def.healer) e.healCd = rnd(1.5, 3);
  return e;
};
const _fireArrow = fireArrow;
fireArrow = function (e) {
  if (e.def.bomb) return lobBomb(e);
  _fireArrow(e); const a = G.arrows[G.arrows.length - 1], D = e.def;
  if (D.projCol) { a.col = D.projCol; const sp = D.projSp || 560, s = Math.hypot(a.vx, a.vy); a.vx *= sp / s; a.vy *= sp / s; a.g = 0; }
  if (D.projStatus) a.status = D.projStatus;
  if (D.healer) a.dmg *= 0.7;
};
function lobBomb(e) {
  const dx = pl.x - e.x, T = clamp(Math.abs(dx) / 360, 0.5, 1.1), g = 900, sx = e.x + e.face * 16, sy = e.y - e.h * 0.7;
  const vx = (pl.x - sx) / T, vy = ((pl.y - 20) - sy - 0.5 * g * T * T) / T;
  G.bombs.push({ x: sx, y: sy, vx, vy, t: 0, fuse: 1.5, dmg: e.dmg, r: 92 }); Snd.shoot();
}
function bombExplode(x, y, dmg, r) {
  Snd.boom(); shakeCam(10); addRing(x, y, r * 1.2, '#ffb347', 0.4, 6); addRing(x, y, r * 0.7, '#fff', 0.3, 4);
  burst(x, y, '#ff9a3c', 26, 520, { size: 5 }); burst(x, y, '#fff', 10, 360, { line: true });
  if (!pl.dead && Math.hypot(pl.x - x, (pl.y - pl.h / 2) - y) < r) hurtPlayer(dmg, x, { unblockable: true, heavy: true, kb: 420, status: ['burn', 2.5, 0.8] });
}
function updateBombs(dt) {
  for (const b of G.bombs) {
    b.t += dt; b.vy += 900 * dt;
    if (solidAtPx(b.x + b.vx * dt, b.y)) b.vx *= -0.3;
    if (solidAtPx(b.x, b.y + b.vy * dt)) { b.vy = Math.abs(b.vy) > 140 ? -b.vy * 0.35 : 0; b.vx *= 0.7; } else b.y += b.vy * dt;
    b.x += b.vx * dt;
    if (b.t >= b.fuse || (b.t > 0.3 && !pl.dead && Math.hypot(pl.x - b.x, pl.y - pl.h / 2 - b.y) < 26)) { b.dead = true; bombExplode(b.x, b.y, b.dmg, b.r); }
  }
  G.bombs = G.bombs.filter(b => !b.dead);
}
function mageTele(e, dt) {
  e.tpCd -= dt; if (e.fadeA != null && e.fadeA < 1) e.fadeA = Math.min(1, e.fadeA + dt * 3.5);
  if (e.tpCd > 0 || !e.alert || e.state === 'wind' || e.state === 'atk' || e.state === 'stun' || e.dead) return;
  const near = Math.abs(pl.x - e.x) < 190;
  if (!near && Math.random() > 0.01) return;
  for (let tries = 0; tries < 6; tries++) {
    const nx = pl.x + (Math.random() < 0.5 ? -1 : 1) * rnd(230, 340), gy = groundBelow(nx, pl.y - 140);
    if (gy == null || Math.abs(gy - pl.y) > 150 || boxHitsSolid(nx, gy, e.w, e.h) || nx < 40 || nx > L.cols * TILE - 100) continue;
    burst(e.x, e.y - 30, '#d58bff', 14, 260); e.x = nx; e.y = gy; e.vy = 0; e.vx = 0; e.b0 = nx - 140; e.b1 = nx + 140; e.fadeA = 0; e.face = pl.x >= nx ? 1 : -1;
    burst(e.x, e.y - 30, '#d58bff', 14, 260); addRing(e.x, e.y - 30, 50, '#d58bff', 0.3, 3); e.tpCd = rnd(3.5, 5.5); e.cd = Math.max(e.cd, 0.5); return;
  }
  e.tpCd = 1;
}
function healerTick(e, dt) {
  e.healCd -= dt; e.glow = Math.max(0, (e.glow || 0) - dt);
  if (e.healCd > 0 || e.state === 'stun') return;
  // revive a freshly fallen ally first
  for (const a of G.enemies) {
    if (a.dead && !a.boss && !a.revived && !a.def.healer && a.t < 1.0 && Math.abs(a.x - e.x) < 380) {
      a.dead = false; a.revived = true; a.hp = a.maxHp * 0.45; a.state = 'stun'; a.stun = 0.7; a.t = 0; a.remove = false; a.vx = 0; a.vy = -200; a.flash = 0.2; if (a.def.fly) a.noGrav = true;
      G.kills = Math.max(0, G.kills - 1); e.healCd = 6; e.glow = 0.7; addText(a.x, a.y - a.h - 14, 'REVIVED', '#7dffb0', 15); addRing(a.x, a.y - a.h / 2, 70, '#7dffb0', 0.5, 5); burst(a.x, a.y - 20, '#7dffb0', 22, 320);
      for (let i = 0; i < 10; i++) addP(lerp(e.x, a.x, i / 9), lerp(e.y - 30, a.y - 30, i / 9), 0, -30, 0.4, 4, '#7dffb0', { add: true }); return;
    }
  }
  let n = 0;
  for (const a of G.enemies) if (a !== e && !a.dead && !a.boss && a.hp < a.maxHp * 0.95 && Math.abs(a.x - e.x) < 340 && Math.abs(a.y - e.y) < 200) {
    a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.2); n++; addText(a.x, a.y - a.h - 8, '+HEAL', '#7dffb0', 12); burst(a.x, a.y - 30, '#7dffb0', 8, 200);
    for (let i = 0; i < 8; i++) addP(lerp(e.x, a.x, i / 7), lerp(e.y - 30, a.y - 30, i / 7), 0, -20, 0.35, 3, '#7dffb0', { add: true });
  }
  if (n) { e.healCd = 3.5; e.glow = 0.5; addRing(e.x, e.y - 30, 60, '#7dffb0', 0.4, 4); } else e.healCd = 0.8;
}
function updateDrone(e, dt) {
  const D = e.def; e.animT += dt; e.flash -= dt; e.t += dt; e.cd -= dt; e.ph += dt * 3;
  if (e.dead) { e.noGrav = false; e.vx *= 0.96; moveBody(e, dt); if (e.t > 1.2) e.remove = true; return; }
  const dx = pl.x - e.x, adx = Math.abs(dx), sees = !pl.dead && adx < D.sight && Math.abs(pl.y - e.y) < 420;
  if (sees) { e.alert = true; e.alertT = 3.5; } else { e.alertT -= dt; if (e.alertT <= 0) e.alert = false; }
  e.face = dx >= 0 ? 1 : -1;
  if (e.state === 'stun') { e.stun -= dt; e.vx *= Math.pow(0.02, dt); e.vy += 500 * dt; if (e.stun <= 0) { e.state = 'hover'; e.t = 0; } }
  else if (e.state === 'hover') {
    if (e.alert) { const ty = pl.y - 150 + Math.sin(e.ph) * 14, tx = pl.x - sgn(dx) * 60; e.vx = clamp((tx - e.x) * 2, -D.spd * 1.5, D.spd * 1.5); e.vy = clamp((ty - e.y) * 3, -160, 160); if (e.cd <= 0 && adx < 280) { e.state = 'wind'; e.t = 0; e.vx = 0; e.vy = 0; } }
    else { e.vx = Math.sin(e.ph * 0.4) * 30; e.vy = (e.base + Math.sin(e.ph) * 10 - e.y) * 3; }
  } else if (e.state === 'wind') { e.vx = e.vy = 0; if (e.t >= D.wind) { const tx = pl.x - e.x, ty = (pl.y - pl.h / 2) - e.y, d = Math.hypot(tx, ty) || 1; e.dvx = tx / d * 560; e.dvy = ty / d * 560; e.state = 'atk'; e.t = 0; e.didHit = false; Snd.swing(); } }
  else if (e.state === 'atk') {
    e.vx = e.dvx; e.vy = e.dvy;
    if (!e.didHit && Math.abs(pl.x - e.x) < 22 + pl.w / 2 && pl.y > e.y - 30 - 8 && pl.y - pl.h < e.y + 14) { e.didHit = true; hurtPlayer(e.dmg, e.x, { src: e, kb: 300 }); }
    if (e.t > 0.5 || e.hitWall || e.onGround) { e.state = 'hover'; e.t = 0; e.cd = D.rec * 1.4 + rnd(0.5, 1.4); e.vy = -200; }
  }
  moveBody(e, dt); if (e.y > L.deathY) e.remove = true;
}
function drawDrone(c, e, time) {
  const cy = e.y - 13, dead = e.dead, a = dead ? clamp(1 - (e.t - 0.6) / 0.5, 0, 1) : 1; c.save(); c.globalAlpha = a;
  if (!dead) { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(e.x, cy, 2, e.x, cy, 38); g.addColorStop(0, 'rgba(213,139,255,.55)'); g.addColorStop(1, 'rgba(213,139,255,0)'); c.fillStyle = g; c.fillRect(e.x - 40, cy - 40, 80, 80); c.restore(); }
  const flap = Math.sin(time * 28 + e.ph) * 0.5; c.fillStyle = e.flash > 0 ? '#fff' : 'rgba(210,170,255,.8)';
  for (const s of [-1, 1]) { c.save(); c.translate(e.x + s * 8, cy - 2); c.rotate(s * (0.5 + flap)); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * 22, -16, s * 30, 2); c.quadraticCurveTo(s * 16, 2, 0, 0); c.fill(); c.restore(); }
  c.fillStyle = e.flash > 0 ? '#fff' : '#3a1a60'; c.beginPath(); c.arc(e.x, cy, 11, 0, TAU); c.fill();
  c.fillStyle = e.state === 'wind' || e.state === 'atk' ? '#ff4d4d' : '#d58bff'; c.beginPath(); c.arc(e.x + e.face * 3, cy - 1, 4.5, 0, TAU); c.fill();
  if (e.elite) { c.strokeStyle = '#ff5a7a'; c.lineWidth = 2; c.beginPath(); c.arc(e.x, cy, 15, 0, TAU); c.stroke(); }
  if (e.state === 'wind') { c.fillStyle = '#ff4d4d'; c.font = '900 18px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillText('!', e.x, cy - 24); }
  if (!dead && (e.hp < e.maxHp || e.alert)) { const bw = 34, bx = e.x - bw / 2, by = cy - 28, pc = clamp(e.hp / e.maxHp, 0, 1); c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(bx - 1.5, by - 1.5, bw + 3, 7); c.fillStyle = '#ff4a6e'; c.fillRect(bx, by, bw * pc, 4); }
  c.restore();
}
const _updateEnemy = updateEnemy;
updateEnemy = function (e, dt) {
  if (e.boss) return _updateEnemy(e, dt);
  const D = e.def;
  if (e.fadeA != null && e.fadeA < 1 && !D.tele) e.fadeA = 1;
  if (D.fly) return updateDrone(e, dt);
  if (D.tele && !e.dead) mageTele(e, dt);
  if (D.healer && !e.dead) healerTick(e, dt);
  return _updateEnemy(e, dt);
};
const _killEnemy = killEnemy;
killEnemy = function (e, dir) {
  if (e.dead) return;
  masteryKill(e);
  const n0 = G.pickups.length; _killEnemy(e, dir); e.noGrav = false;
  if (e.revived) G.pickups.length = n0;                       // no farming revived enemies
  if (e.def.bomb) bombExplode(e.x, e.y - 24, e.dmg * 0.6, 95);
};
const _drawEnemy = drawEnemy;
drawEnemy = function (c, e, time) {
  if (e.def.fly) drawDrone(c, e, time);
  else {
    if (e.def.healer && e.glow > 0) { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(e.x, e.y - 30, 4, e.x, e.y - 30, 70); g.addColorStop(0, 'rgba(125,255,176,.5)'); g.addColorStop(1, 'rgba(125,255,176,0)'); c.fillStyle = g; c.fillRect(e.x - 75, e.y - 105, 150, 150); c.restore(); }
    _drawEnemy(c, e, time);
  }
  drawStatusFX(c, e, time);
};

/* ------------------------------------------------------------------ */
/* EXTRA BOSSES (#4 Isolde the frost warden, #5 Zephyr the storm lord) */
/* ------------------------------------------------------------------ */
BOSSDEF.push(
  { name: 'Frost Warden Isolde', sub: 'Queen of the Eternal Winter', hp: 1900, sc: 1.7, dmg: 21, pal: 'frost', weapon: 'greatsword', wcol: '#9be7ff', glow: '#7fd8ff', spd: 110, reach: 150, atks: ['cleave', 'tele', 'volley', 'slam'], p2: ['tele', 'volley', 'rain', 'slam', 'summon'], wave: 'quake', minion: 'archer', score: 6500, shards: 75, heavy: true, status: 'freeze' },
  { name: 'Storm Sovereign Zephyr', sub: 'Wrath of the Thunder Spire', hp: 2700, sc: 1.75, dmg: 24, pal: 'storm', weapon: 'katana', wcol: '#ffe14a', glow: '#ffd84a', spd: 140, reach: 150, atks: ['tele', 'charge', 'volley', 'rain'], p2: ['tele', 'charge', 'volley', 'rain', 'cleave', 'summon'], wave: 'quake', minion: 'assassin', score: 9500, shards: 110, heavy: true, status: 'stun' },
);

/* ------------------------------------------------------------------ */
/* LEVEL MODIFIERS                                                     */
/* ------------------------------------------------------------------ */
const MODS = {
  lowgrav: { name: 'LOW GRAVITY', desc: 'Everything floats — jump higher, fall slower', col: '#c9b6ff', icon: '🌙' },
  dark: { name: 'DARKNESS', desc: 'Only a small light follows you — watch the shadows', col: '#9aa7c0', icon: '🕯️' },
  ice: { name: 'SLIPPERY ICE', desc: 'The ground is slick — plan your stops', col: '#8fe3ff', icon: '🧊' },
  rush: { name: 'TIME RUSH', desc: 'Escape before the clock runs out · checkpoints add time', col: '#ff8a8a', icon: '⏱️' },
};
const MODKEYS = ['lowgrav', 'dark', 'ice', 'rush'];
const modFor = n => (n < 4 || n % 8 === 0 || hash2(n, 77) < 0.42) ? null : MODKEYS[Math.floor(hash2(n, 13) * MODKEYS.length) % MODKEYS.length];
const iceOn = () => !!(L && L.mod && L.mod.id === 'ice');
function setupModifier(n) {
  const id = modFor(n); L.mod = id ? Object.assign({ id }, MODS[id]) : null;
  GRAV = id === 'lowgrav' ? 1450 : 2300;
  G.kunai = []; G.bombs = []; kunaiCD = 0; G.flagCnt = 0; G.secrets = 0;
  if (id === 'rush') { G.rushMax = Math.round(Dir.len(n) * 0.55 + 30); G.rushT = G.rushMax; }
  if (L.mod) setTimeout(() => queueToast(`${L.mod.icon} ${L.mod.name} — ${L.mod.desc}`, L.mod.col), 700);
  if (pl.stat) pl.stat = null; pl.stunT = 0; pl.statImm = 0;
}
function updateExtras(dt) {
  updateKunai(dt); updateBombs(dt);
  tickStatus(pl, dt); for (const e of G.enemies) tickStatus(e, dt);
  if (L.mod && L.mod.id === 'rush' && !pl.dead && state === 'play') {
    G.rushT -= dt; const fc = L.flags.filter(f => f.on && !f.boss).length;
    if (fc > G.flagCnt) { G.rushT = Math.min(G.rushMax, G.rushT + 15); G.flagCnt = fc; addText(pl.x, pl.y - pl.h - 40, '+15s', '#8fff9a', 18); }
    if (G.rushT <= 0) { G.rushT = 0; pl.hp = 0; killPlayer('TIME'); }
  }
  for (const ch of (L.chests || [])) {
    if (ch.open) { ch.t += dt; continue; }
    if (!pl.dead && Math.abs(pl.x - ch.x) < 40 && pl.y > ch.y - 20 && pl.y - pl.h < ch.y + 10) {
      ch.open = true; ch.t = 0; G.secrets++; Snd.win(); shakeCam(6); addRing(ch.x, ch.y - 20, 120, '#ffd84a', 0.6, 6); burst(ch.x, ch.y - 24, '#ffd84a', 40, 520);
      queueBanner('SECRET FOUND', 'A hidden treasure chest', '#ffd84a');
      const cnt = 14 + Math.floor(L.n * 0.8); for (let i = 0; i < cnt; i++) G.pickups.push({ t: 'shard', x: ch.x, y: ch.y - 30, vx: rnd(-260, 260), vy: rnd(-640, -240), w: 12, h: 12, phys: true, life: 0 });
      for (const t of ['health', 'energy']) G.pickups.push({ t, x: ch.x + rnd(-20, 20), y: ch.y - 30, vx: rnd(-160, 160), vy: -420, w: 14, h: 14, phys: true, life: 0 });
    }
  }
}
function drawExtras(c, time) {
  // grapple anchors
  for (const a of (L.anchors || [])) {
    const d = Math.hypot(a.x - pl.x, a.y - (pl.y - 36)), near = d < 460 && !pl.dead;
    c.save(); c.translate(a.x, a.y); c.globalCompositeOperation = 'lighter';
    const g = c.createRadialGradient(0, 0, 3, 0, 0, 46); g.addColorStop(0, near ? 'rgba(160,255,255,.8)' : 'rgba(120,200,255,.4)'); g.addColorStop(1, 'rgba(120,200,255,0)'); c.fillStyle = g; c.fillRect(-48, -48, 96, 96);
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = near ? '#9ff' : '#7ab'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 11 + Math.sin(time * 4) * 1.5, 0, TAU); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.arc(0, 0, 3.5, 0, TAU); c.fill();
    if (near && pl.act !== 'hook') { c.fillStyle = '#fff'; c.font = '900 13px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillText('G', 0, -24); }
    c.restore();
  }
  if (pl.act === 'hook' && pl.hook) { c.save(); c.strokeStyle = 'rgba(200,250,255,.9)'; c.lineWidth = 2.2; c.shadowColor = '#9ff'; c.shadowBlur = 8; c.beginPath(); c.moveTo(pl.x + pl.face * 6, pl.y - 38); c.lineTo(pl.hook.x, pl.hook.y); c.stroke(); c.restore(); }
  // chests
  for (const ch of (L.chests || [])) {
    c.save(); c.translate(ch.x, ch.y);
    if (!ch.open) { c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(0, -14, 3, 0, -14, 60); g.addColorStop(0, 'rgba(255,216,74,' + (0.35 + 0.15 * Math.sin(time * 3)) + ')'); g.addColorStop(1, 'rgba(255,216,74,0)'); c.fillStyle = g; c.fillRect(-60, -74, 120, 120); c.globalCompositeOperation = 'source-over'; }
    c.fillStyle = '#6a3f1a'; c.fillRect(-16, -18, 32, 18); c.fillStyle = '#8a5524'; c.fillRect(-16, -18, 32, 5);
    c.save(); c.translate(-16, -18); c.rotate(ch.open ? -Math.min(1.2, ch.t * 5) : 0); c.fillStyle = '#9a6228'; c.fillRect(0, -9, 32, 9); c.restore();
    c.fillStyle = '#ffd84a'; c.fillRect(-3, -14, 6, 7); c.fillRect(-16, -9, 32, 2);
    c.restore();
  }
  // kunai
  for (const k of G.kunai) { c.save(); c.translate(k.x, k.y); c.rotate(k.rot); c.shadowColor = '#cfe'; c.shadowBlur = 6; c.fillStyle = '#e8fff4'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-3, -3); c.lineTo(-3, 3); c.fill(); c.fillStyle = '#6a8'; c.fillRect(-8, -1.2, 6, 2.4); c.restore(); }
  // bombs
  for (const b of G.bombs) {
    const warn = b.fuse - b.t < 0.6, blink = Math.floor(b.t * (warn ? 18 : 6)) % 2 === 0;
    c.save(); c.translate(b.x, b.y);
    if (warn) { c.globalAlpha = 0.35 + 0.25 * Math.sin(b.t * 40); c.strokeStyle = '#ff6a3a'; c.lineWidth = 2; c.setLineDash([6, 6]); c.beginPath(); c.arc(0, 0, b.r, 0, TAU); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    c.fillStyle = '#2a2a34'; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); c.fillStyle = blink ? '#ff4d4d' : '#ffb347'; c.beginPath(); c.arc(0, -10, 3, 0, TAU); c.fill();
    c.restore();
  }
}
const lightSprites = new Map();
function lightSprite(r) {
  r = Math.round(r / 8) * 8; let s = lightSprites.get(r); if (s) return s;
  s = document.createElement('canvas'); s.width = s.height = r * 2; const g = s.getContext('2d'), gr = g.createRadialGradient(r, r, r * 0.25, r, r, r);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, r * 2, r * 2); lightSprites.set(r, s); return s;
}
let darkCv = null;
function drawDarkness(c, W, H, SC, cam) {
  if (!L.mod || L.mod.id !== 'dark') return;
  if (!darkCv) darkCv = document.createElement('canvas'); if (darkCv.width !== Math.round(W) || darkCv.height !== Math.round(H)) { darkCv.width = Math.round(W); darkCv.height = Math.round(H); }
  const d = darkCv.getContext('2d'); d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, W, H); d.fillStyle = 'rgba(1,2,10,.93)'; d.fillRect(0, 0, W, H);
  d.globalCompositeOperation = 'destination-out';
  const lit = (wx, wy, r) => { const px = (wx - cam.x) * SC, py = (wy - cam.y) * SC, rr = r * SC; if (px < -rr || px > W + rr || py < -rr || py > H + rr) return; const s = lightSprite(rr); d.drawImage(s, px - s.width / 2, py - s.height / 2); };
  lit(pl.x, pl.y - 30, 235); if (pl.act === 'attack') lit(pl.x + pl.face * 60, pl.y - 30, 120);
  for (const f of L.flags) if (f.on) lit(f.x, f.y - 50, 150);
  if (L.portal && L.portal.open) lit(L.portal.x, L.portal.y - 56, 170);
  for (const v of L.vents) if (ventState(v, G.time) >= 1) lit(v.x, v.y - 60, 120);
  for (const s of L.saws) if (s.x != null) lit(s.x, s.y, 70);
  for (const a of (L.anchors || [])) lit(a.x, a.y, 90);
  for (const h of G.haz) if (h.t !== 'quake') lit(h.x, h.t === 'rain' ? h.y : h.gy - 30, 100);
  for (const e of G.enemies) if (e.boss && e.active && !e.dead) lit(e.x, e.y - e.h / 2, 190);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(darkCv, 0, 0, c.canvas.width, c.canvas.height); c.restore();
}

/* ------------------------------------------------------------------ */
/* HUD extras (modifier chip · rush clock · status icons · secrets)    */
/* ------------------------------------------------------------------ */
let xhud = null, xhudSig = '';
function extraHUD() {
  if (!xhud) { xhud = document.createElement('div'); xhud.id = 'xhud'; $('hud').appendChild(xhud); }
  const parts = [];
  if (L.mod) parts.push(`<span class="xchip" style="--c:${L.mod.col}">${L.mod.icon} ${L.mod.name}${L.mod.id === 'rush' ? ` · <b class="${G.rushT < 15 ? 'hot' : ''}">${fmtTime(Math.max(0, G.rushT))}</b>` : ''}</span>`);
  const s = pl.stat; if (s) for (const k of ['burn', 'freeze', 'stun']) if (s[k] > 0) parts.push(`<span class="xchip" style="--c:${STAT[k].col}">${STAT[k].icon} ${STAT[k].name}</span>`);
  if (G.secrets) parts.push(`<span class="xchip" style="--c:#ffd84a">🗝️ SECRET ×${G.secrets}</span>`);
  const sig = parts.join(''); if (sig !== xhudSig) { xhudSig = sig; xhud.innerHTML = sig; }
}

/* wrappers that decorate the player */
const _drawPlayer = drawPlayer;
drawPlayer = function (c) { _drawPlayer(c); drawStatusFX(c, pl, G.time); };
const _startDodge = startDodge;
startDodge = function (mx) { _startDodge(mx); if (pl.stat && pl.stat.burn > 0) { pl.stat.burn = 0; addText(pl.x, pl.y - pl.h - 20, 'EXTINGUISHED', '#9ff', 12); } };
