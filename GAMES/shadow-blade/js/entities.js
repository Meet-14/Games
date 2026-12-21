'use strict';
/* =====================================================================
   ENTITIES — physics, player, enemies, bosses, projectiles, hazards, pickups
   ===================================================================== */
let GRAV = 2300; const MAXFALL = 1150;
const G = {
  time: 0, enemies: [], arrows: [], pwaves: [], haz: [], pickups: [],
  score: 0, kills: 0, shardsRun: 0, combo: 0, comboT: 0, maxCombo: 0, comboPop: 0, runTime: 0,
  cp: null, bossIntro: 0, deadT: 0, exit: false, boss: null, toast: null, banner: null,
};
const pl = { kind: 'player' };
const queueToast = (txt, col) => { if (G.toast) G.toast(txt, col); };
const queueBanner = (txt, sub, col) => { if (G.banner) G.banner(txt, sub, col); };

/* ---------------- physics ---------------- */
function collideX(b) {
  const hw = b.w / 2, cy0 = Math.floor((b.y - b.h + 1) / TILE), cy1 = Math.floor((b.y - 1) / TILE);
  const cx0 = Math.floor((b.x - hw) / TILE), cx1 = Math.floor((b.x + hw) / TILE);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    if (!isSolid(T(cx, cy))) continue;
    if (b.vx > 0 || (b.vx === 0 && b.x < (cx + 0.5) * TILE)) b.x = cx * TILE - hw - 0.01; else b.x = (cx + 1) * TILE + hw + 0.01;
    if (b.vx !== 0) b.hitWall = true;
    b.vx = 0;
  }
}
function collideY(b, prevY) {
  const hw = b.w / 2 - 0.5, cx0 = Math.floor((b.x - hw) / TILE), cx1 = Math.floor((b.x + hw) / TILE);
  const cy0 = Math.floor((b.y - b.h) / TILE), cy1 = Math.floor((b.y - 0.001) / TILE);
  b.onGround = false; b.groundT = 0;
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) {
    const t = T(cx, cy);
    if (isSolid(t)) {
      if (b.vy > 0) { b.y = cy * TILE; b.vy = 0; b.onGround = true; b.gcx = cx; b.gcy = cy; b.groundT = t; }
      else if (b.vy < 0) { b.y = (cy + 1) * TILE + b.h; b.vy = 0; }
    } else if (t === T_ONEWAY && b.vy >= 0 && prevY <= cy * TILE + 1) { b.y = cy * TILE; b.vy = 0; b.onGround = true; b.gcx = cx; b.gcy = cy; b.groundT = t; }
  }
}
function moveBody(b, dt) {
  b.vy = Math.min(b.vy + (b.noGrav ? 0 : GRAV) * dt, MAXFALL);
  b.hitWall = false;
  b.x += b.vx * dt; collideX(b);
  const py = b.y; b.y += b.vy * dt; collideY(b, py);
}
function boxHitsSolid(x, y, w, h) {
  const cx0 = Math.floor((x - w / 2) / TILE), cx1 = Math.floor((x + w / 2) / TILE), cy0 = Math.floor((y - h + 1) / TILE), cy1 = Math.floor((y - 1) / TILE);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (isSolid(T(cx, cy))) return true;
  return false;
}
function wallProbe(b, dir) {
  // a real wall must reach the head & torso — low steps are just hopped over
  const px = b.x + dir * (b.w / 2 + 3), cx = Math.floor(px / TILE), at = f => T(cx, Math.floor((b.y - b.h * f) / TILE));
  const lo = at(0.2), mid = at(0.55), hi = at(0.9);
  if (lo === T_CLIMB || mid === T_CLIMB || hi === T_CLIMB) return T_CLIMB;
  return isSolid(mid) && isSolid(hi) ? T_SOLID : 0;
}
const groundBelow = (x, y) => { for (let i = 0; i < 9; i++) { const cy = Math.floor(y / TILE) + i, t = T(Math.floor(x / TILE), cy); if (isSolid(t) || (t === T_ONEWAY && cy * TILE >= y - 2)) return cy * TILE; } return null; };
const standable = (px, py) => { const t = T(Math.floor(px / TILE), Math.floor(py / TILE)); return isSolid(t) || t === T_ONEWAY; };

/* ---------------- stats ---------------- */
const maxHpNow = () => Math.round((100 + 20 * save.up.hp) * (1 + pk('hp') / 100));
const maxEnNow = () => 100 + 10 * save.up.eng + pk('maxEn');
const spdMul = () => Math.min(1.9, (1 + 0.06 * save.up.spd) * (1 + pk('spd') / 100)) * ((pl.stat && pl.stat.freeze > 0) ? 0.55 : 1);
const guardTotal = () => Math.min(0.8, 0.04 * save.up.grd + pk('guard') / 100);
function playerDamage(mult) {
  const W = WEAPONS[pl.weapon], crit = Math.random() < Math.min(0.8, 0.08 + pk('crit') / 100);
  return { dmg: W.dmg * (1 + 0.12 * save.up.atk) * (1 + pk('atk') / 100) * (1 + wmInfo(pl.weapon).dmg) * (1 + Math.min(G.combo, 30) * 0.012) * mult * (crit ? 1.6 : 1), crit };
}

/* ---------------- player ---------------- */
function resetPlayer(x, y, keepEnergy) {
  const en = keepEnergy ? pl.en : 25;
  Object.assign(pl, {
    x, y, w: 24, h: 54, vx: 0, vy: 0, face: 1, onGround: false, noGrav: false,
    maxHp: maxHpNow(), hp: maxHpNow(), maxEn: maxEnNow(), en: Math.min(en, maxEnNow()),
    act: '', actT: 0, anim: 'idle', animT: 0, comboStep: 0, comboReset: 0, atkBuf: false, hitSet: new Set(), swung: false,
    inv: 0, coyote: 0, jumpBuf: 0, jumps: 0, djT: 9, dodgeCD: 0, airDodge: false, blockT: 0, climbing: false, wallSlide: false, climbT: 0,
    lock: 0, dead: false, deadT: 0, weapon: save.weapon, flash: 0, ride: null, cut: false, ultStage: 0, tick: 0, fallV: 0, wasGround: true, trailPrev: null, rig: null, slideCD: 0, hurtT: 0,
  });
  G.combo = 0; G.comboT = 0;
}
function endSlideIfPossible() { if (!boxHitsSolid(pl.x, pl.y, pl.w, 54)) { pl.h = 54; return true; } return false; }

function startDodge(mx) {
  const p = pl; p.act = 'dodge'; p.actT = 0; p.dodgeCD = 0.55 * (1 - Math.min(0.6, pk('dodge') / 100)); if (mx) p.face = mx; p.atkBuf = false;
  if (!p.onGround) p.airDodge = true;
  p.inv = Math.max(p.inv, 0.32); Snd.dodge(); dust(p.x, p.y, 6, -p.face);
  if (p.h < 54) { if (!endSlideIfPossible()) { p.h = 28; } }
}
function startSlide() {
  const p = pl; p.act = 'slide'; p.actT = 0; p.h = 28; p.vx = p.face * 560 * spdMul(); p.slideCD = 0.3; Snd.dodge(); dust(p.x, p.y, 8, -p.face);
}
function startAttack() {
  const p = pl;
  p.comboStep = (p.comboReset > 0 && p.comboStep < 2) ? p.comboStep + 1 : 0;
  p.act = 'attack'; p.actT = 0; p.hitSet.clear(); p.swung = false; p.atkBuf = false;
  if (p.h < 54) endSlideIfPossible();
}
function trySpecial(i) {
  const p = pl; if (p.dead || (p.act !== '' && p.act !== 'attack' && p.act !== 'block')) return;
  const cost = [0, 30, 25, 80][i];
  if (p.en < cost) { addText(p.x, p.y - p.h - 22, 'NEED ENERGY ' + cost, '#ff9a9a', 13); return; }
  p.en -= cost; p.act = ['', 'whirl', 'wave', 'ult'][i]; p.actT = 0; p.tick = 0; p.atkBuf = false; p.hitSet.clear(); p.ultStage = 0;
  p.inv = Math.max(p.inv, i === 3 ? 0.9 : 0.15);
  Snd.special(); addRing(p.x, p.y - 28, i === 3 ? 90 : 60, WEAPONS[p.weapon].col, 0.4, 4);
  if (i === 3) { shakeCam(6); p.noGrav = true; }
}

function allEnemiesHit(x0, x1, y0, y1, fn) {
  for (const e of G.enemies) {
    if (e.dead || (e.boss && !e.active)) continue;
    if (e.x + e.w / 2 > x0 && e.x - e.w / 2 < x1 && e.y > y0 && e.y - e.h < y1) fn(e);
  }
}
function doPlayerHits(st) {
  const p = pl, W = WEAPONS[p.weapon], M = wmInfo(p.weapon), reach = W.reach * (1 + M.reach);
  const x0 = p.face > 0 ? p.x - 8 : p.x - reach, x1 = p.face > 0 ? p.x + reach : p.x + 8;
  allEnemiesHit(x0, x1, p.y - p.h - 16, p.y + 14, e => {
    if (p.hitSet.has(e)) return; p.hitSet.add(e);
    const d = playerDamage(st.m), fin = !!st.fin;
    damageEnemy(e, d.dmg, { dir: p.face, kb: W.kb * (fin ? 1.7 : 1), stun: W.stun * (fin ? 1.6 : 1), heavy: fin, col: W.col, crit: d.crit, eg: W.eg });
    if (M.steal && !p.dead) p.hp = Math.min(p.maxHp, p.hp + d.dmg * M.steal);
    if (M.elem && !e.dead && Math.random() < M.chance * (fin ? 1.6 : 1)) applyStatus(e, M.elem, M.elem === 'stun' ? 1.0 : 3);
    if (fin) {
      addRing(e.x, e.y - e.h / 2, 70, W.col, 0.35, 5);
      if (M.fin) { addRing(e.x, e.y - 10, 120, W.col, 0.45, 6); allEnemiesHit(e.x - 120, e.x + 120, e.y - e.h - 40, e.y + 20, o => { if (o === e || p.hitSet.has(o)) return; p.hitSet.add(o); damageEnemy(o, d.dmg * 0.7, { dir: o.x >= e.x ? 1 : -1, kb: 260, stun: 0.4, col: W.col, eg: 0.3 }); }); }
    }
  });
}

function updatePlayer(dt) {
  const p = pl; p.animT += dt; p.djT += dt; p.flash -= dt;
  if (p.dead) { p.deadT += dt; p.vx *= 0.92; p.noGrav = false; moveBody(p, dt); return; }
  p.inv -= dt; p.dodgeCD -= dt; p.lock -= dt; p.comboReset -= dt; p.slideCD -= dt;
  if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0) G.combo = 0; }
  const W = WEAPONS[p.weapon];
  const stunned = p.stunT > 0;
  const mx = stunned ? 0 : (dn('right') ? 1 : 0) - (dn('left') ? 1 : 0), spd = 300 * spdMul();
  if (pr('jump') && !stunned) p.jumpBuf = 0.14; else p.jumpBuf -= dt;
  const jumpHeld = dn('jump') && !stunned;
  if (p.onGround) { p.coyote = 0.1; p.jumps = 0; p.airDodge = false; } else { p.coyote -= dt; if (p.coyote <= 0 && p.jumps === 0) p.jumps = 1; }
  p.noGrav = false; p.climbing = false; p.wallSlide = false;

  /* ----- action starts ----- */
  const act = p.act;
  if (!stunned && pr('dodge') && p.dodgeCD <= 0 && act !== 'dodge' && act !== 'hurt' && act !== 'whirl' && act !== 'wave' && act !== 'ult' && !(p.airDodge && !p.onGround)) {
    if (act !== 'attack' || p.actT / W.combo[p.comboStep].dur > 0.3) startDodge(mx);
  }
  if (!stunned) { if (pr('sp1')) trySpecial(1); if (pr('sp2')) trySpecial(2); if (pr('sp3')) trySpecial(3); if (pr('hook')) tryHook(); if (pr('throw')) throwKunai(); }
  if (pr('atk') && !stunned) {
    if (p.act === '' || p.act === 'block') startAttack(); else if (p.act === 'slide') { if (endSlideIfPossible()) { p.act = ''; startAttack(); } } else if (p.act === 'attack') p.atkBuf = true;
  }
  if (p.act === '' && p.onGround && !stunned && dn('blk')) { p.act = 'block'; p.blockT = 0; p.actT = 0; }
  if (p.act === 'block' && !dn('blk')) p.act = '';
  if (p.act === '' && p.onGround && p.slideCD <= 0 && dn('down') && Math.abs(p.vx) > 140 && mx !== 0) startSlide();

  /* ----- per-action update ----- */
  switch (p.act) {
    case 'attack': {
      const st = W.combo[p.comboStep]; p.actT += dt; const k = p.actT / st.dur;
      if (k < 0.45) p.vx = p.face * W.lunge * (p.onGround ? 1 : 0.5) * spdMul(); else p.vx *= Math.max(0, 1 - 9 * dt);
      if (!p.swung && k >= 0.2) { p.swung = true; Snd.swing(); }
      if (k >= 0.22 && k <= 0.68) doPlayerHits(st);
      if (p.atkBuf && k >= 0.62 && p.comboStep < 2) { p.comboStep++; p.actT = 0; p.hitSet.clear(); p.atkBuf = false; p.swung = false; if (mx) p.face = mx; }
      else if (k >= 1) { p.act = ''; p.comboReset = 0.45; p.atkBuf = false; }
      break;
    }
    case 'block': p.blockT += dt; p.vx = mx * 70; break;
    case 'dodge':
      p.actT += dt; p.vx = p.face * 540 * spdMul(); if (p.vy > 150) p.vy = 150;
      if (p.actT < 0.3) p.inv = Math.max(p.inv, 0.05);
      if (Math.random() < 0.7) addP(p.x, p.y - 24, rnd(-20, 20), rnd(-20, 20), 0.3, 6, 'rgba(120,230,255,.5)', { add: true, drag: 4 });
      if (p.actT >= 0.36) { p.act = ''; p.vx *= 0.4; if (p.h < 54 && !endSlideIfPossible()) { p.act = 'slide'; p.actT = 0.4; } }
      break;
    case 'slide': {
      p.actT += dt; const blocked = boxHitsSolid(p.x, p.y, p.w, 54);
      const sp = Math.max(blocked ? 230 : 0, 560 * spdMul() * Math.max(0, 1 - p.actT / 0.55)); p.vx = p.face * sp;
      if (Math.random() < 0.5) dust(p.x, p.y, 1, -p.face);
      if (!p.onGround) { if (!blocked) { p.act = ''; p.h = 54; } }
      else if (!blocked && (p.actT > 0.55 || (pr('jump') && p.actT > 0.1))) { p.act = ''; p.h = 54; if (pr('jump')) { p.vy = -740; p.jumps = 1; p.coyote = 0; Snd.jump(); } }
      if (blocked && p.actT > 0.2 && mx === 0 && p.vx === 0) p.vx = p.face * 230;
      break;
    }
    case 'hurt': p.actT += dt; p.vx *= Math.max(0, 1 - 4 * dt); if (p.actT > 0.26) p.act = ''; break;
    case 'whirl': {
      p.actT += dt; p.vx = mx * 120; p.inv = Math.max(p.inv, 0.05);
      const nt = Math.floor(p.actT / 0.14); if (nt > p.tick && p.tick < 5) { p.tick = nt; whirlTick(); }
      if (p.actT >= 0.8) p.act = '';
      break;
    }
    case 'wave': {
      p.actT += dt; p.vx *= Math.max(0, 1 - 10 * dt);
      if (!p.fired && p.actT >= 0.14) {
        p.fired = true; const d = playerDamage(2.6); Snd.wave();
        G.pwaves.push({ x: p.x + p.face * 36, y: p.y - 30, vx: p.face * 720, dmg: d.dmg, life: 1.2, hit: new Set(), col: W.col, face: p.face });
        burst(p.x + p.face * 30, p.y - 30, W.col, 14, 300, { dir: p.face > 0 ? 0 : Math.PI, spread: 0.6 });
      }
      if (p.actT >= 0.32) { p.act = ''; p.fired = false; }
      break;
    }
    case 'ult': {
      p.actT += dt; p.inv = Math.max(p.inv, 0.1);
      if (p.ultStage === 0) { p.noGrav = true; p.vy = -560; p.vx = 0; if (Math.random() < 0.8) addP(p.x + rnd(-10, 10), p.y - 10, rnd(-30, 30), rnd(100, 200), 0.4, 5, W.col, { add: true }); if (p.actT > 0.34) { p.ultStage = 1; p.vy = 1750; p.vx = p.face * 90; shakeCam(5); } }
      else { p.noGrav = false; p.vy = Math.max(p.vy, 1750); addP(p.x, p.y - 30, rnd(-20, 20), -300, 0.35, 8, '#fff', { add: true }); if (p.onGround || p.actT > 1.5) { ultImpact(); p.act = ''; p.inv = 0.3; } }
      break;
    }
    case 'hook': hookStep(dt, mx); break;
    default: freeMove(dt, mx, spd, jumpHeld);
  }
  if (p.act !== 'ult' && p.act !== 'hook') p.noGrav = p.noGrav && p.climbing;

  /* ----- moving platforms ----- */
  if (p.ride) { p.x += p.ride.dx; p.ride = null; }
  const prevFeet = p.y; p.wasGround = p.onGround;
  if (!p.onGround) p.fallV = p.vy;
  moveBody(p, dt);
  for (const m of L.movers) {
    if (p.vy >= 0 && p.x + p.w / 2 > m.x && p.x - p.w / 2 < m.x + m.w && p.y >= m.y - 3 && p.y <= m.y + 16 && prevFeet <= m.y + 3) { p.y = m.y; p.vy = 0; p.onGround = true; p.ride = m; }
  }
  if (p.onGround && !p.wasGround) {
    dust(p.x, p.y, 6); if (p.fallV > 600) { shakeCam(Math.min(8, p.fallV / 200)); Snd.land(); addRing(p.x, p.y, 36, 'rgba(255,255,255,.5)', 0.25, 2); }
  }
  if (p.onGround && p.groundT === T_CRUMBLE) crumbleTouch(p.gcx, p.gcy);

  /* ----- animation state ----- */
  if (p.act) p.anim = p.act;
  else if (p.climbing) p.anim = (dn('climbUp') || dn('down')) ? 'climb' : 'wall';
  else if (p.wallSlide) p.anim = 'wall';
  else if (!p.onGround) p.anim = (p.jumps === 2 && p.djT < 0.42) ? 'djump' : (p.vy < 0 ? 'jump' : 'fall');
  else p.anim = Math.abs(p.vx) > 40 ? 'run' : 'idle';
  if (p.anim === 'climb') p.climbT += dt;
  if (p.onGround && Math.abs(p.vx) > 120 && p.act === '' && Math.random() < 0.08) dust(p.x, p.y, 1, -p.face);
  if (p.y > L.deathY) { p.hp = 0; killPlayer('FELL'); }
}

function freeMove(dt, mx, spd, jumpHeld) {
  const p = pl, lockOn = p.lock > 0;
  if (!lockOn) { const a = (mx === 0 ? (p.onGround ? 3800 : 900) : (p.onGround ? 3400 : 2000)) * dt * (p.onGround && iceOn() ? 0.17 : 1); p.vx += clamp(mx * spd - p.vx, -a, a); if (mx) p.face = mx; }
  let wallTile = 0, wd = 0;
  if (mx !== 0 && !lockOn) { wallTile = wallProbe(p, mx); if (p.onGround && !(wallTile === T_CLIMB && dn('climbUp'))) wallTile = 0; if (wallTile) wd = mx; }
  if (wd) {
    p.face = wd;
    if (wallTile === T_CLIMB) {
      p.climbing = true; p.noGrav = true;
      const cu = dn('climbUp'), cd = dn('down'); p.vy = cu ? -150 : cd ? 170 : 0; p.vx = 0;
      if (cu && T(Math.floor((p.x + wd * (p.w / 2 + 3)) / TILE), Math.floor((p.y - p.h + 6) / TILE)) !== T_CLIMB) { p.vy = -580; p.vx = wd * 230; p.lock = 0.2; p.noGrav = false; p.climbing = false; Snd.jump(); }
      else if (isPressedKey('Space')) { wallJump(wd); }
      p.jumpBuf = 0; return;
    }
    p.wallSlide = true; if (p.vy > 120) p.vy = 120;
    if (Math.random() < 0.3) addP(p.x + wd * 12, p.y - 30, 0, 40, 0.3, 3, 'rgba(255,255,255,.4)', {});
    if (p.jumpBuf > 0) { wallJump(wd); return; }
  }
  if (p.jumpBuf > 0) {
    if (p.coyote > 0) { p.vy = -800; p.coyote = 0; p.jumps = 1; p.jumpBuf = 0; p.onGround = false; p.cut = false; dust(p.x, p.y, 7); Snd.jump(); }
    else if (p.jumps < 2) { p.vy = -740; p.jumps = 2; p.djT = 0; p.jumpBuf = 0; p.cut = false; Snd.djump(); addRing(p.x, p.y - 12, 34, '#9ff', 0.3, 3); burst(p.x, p.y, '#9ff', 8, 160, { dir: Math.PI / 2, spread: 1 }); }
  }
  if (!jumpHeld && p.vy < -320 && !p.cut && p.jumps > 0) { p.vy *= 0.55; p.cut = true; }
}
const isPressedKey = c => !!Pressed[c];
function wallJump(wd) {
  const p = pl; p.vy = -780; p.vx = -wd * 360; p.face = -wd; p.lock = 0.2; p.jumps = 1; p.cut = false; p.jumpBuf = 0; p.noGrav = false; p.climbing = false; Snd.jump(); dust(p.x + wd * 10, p.y - 24, 6);
}
function whirlTick() {
  const p = pl, W = WEAPONS[p.weapon]; Snd.swing(); addRing(p.x, p.y - 28, 130, W.col, 0.3, 5);
  for (let i = 0; i < 14; i++) { const a = rnd(0, TAU); addP(p.x + Math.cos(a) * 90, p.y - 28 + Math.sin(a) * 40, -Math.sin(a) * 300, Math.cos(a) * 120, 0.3, 4, W.col, { add: true, line: true }); }
  allEnemiesHit(p.x - 130, p.x + 130, p.y - p.h - 40, p.y + 20, e => {
    const d = playerDamage(0.9); damageEnemy(e, d.dmg, { dir: e.x >= p.x ? 1 : -1, kb: 240, stun: 0.3, col: W.col, crit: d.crit, eg: 0.5 });
  });
}
function ultImpact() {
  const p = pl, W = WEAPONS[p.weapon]; Snd.nova(); shakeCam(32); hitStop(0.12);
  FX.flash = 0.6; FX.flashCol = '#fff';
  addRing(p.x, p.y - 4, 380, '#fff', 0.6, 10); addRing(p.x, p.y - 4, 300, W.col, 0.8, 7); addRing(p.x, p.y - 4, 200, '#ffd84a', 0.5, 5);
  burst(p.x, p.y - 6, W.col, 60, 700, { dir: -Math.PI / 2, spread: 1.4, life: 1, size: 6 });
  burst(p.x, p.y - 6, '#fff', 30, 500, { dir: -Math.PI / 2, spread: 1.2, line: true });
  for (let i = 0; i < 9; i++) { const x = p.x + rnd(-300, 300); addQuad(x - 5, p.y - 700, x + 5, p.y - 700, x + 14, p.y, x - 14, p.y, i % 2 ? '#fff' : W.col, 0.4); }
  allEnemiesHit(p.x - 330, p.x + 330, p.y - 400, p.y + 30, e => {
    const d = playerDamage(4.2); damageEnemy(e, d.dmg, { dir: e.x >= p.x ? 1 : -1, kb: 520, stun: 1.0, heavy: true, col: W.col, crit: d.crit, pierce: true, eg: 0.3 });
  });
  G.arrows.length = 0;
}

/* ---------------- damage handling ---------------- */
function registerHit(dmg, o) {
  G.combo++; G.comboT = 2.6; G.maxCombo = Math.max(G.maxCombo, G.combo); G.comboPop = 0.25;
  pl.en = Math.min(pl.maxEn, pl.en + 3.6 * (o.eg || 1) * (1 + 0.05 * save.up.eng) * (1 + pk('eng') / 100));
  G.score += Math.round(dmg) * Math.max(1, Math.floor(G.combo / 2));
  if (G.combo % 10 === 0) {
    pl.en = Math.min(pl.maxEn, pl.en + 12); addText(pl.x, pl.y - pl.h - 36, 'COMBO x' + G.combo + '!', '#ffd84a', 24);
    addRing(pl.x, pl.y - 30, 120, '#ffd84a', 0.5, 5); burst(pl.x, pl.y - 30, '#ffd84a', 24, 420); Snd.parry();
  }
}
function damageEnemy(e, dmg, o) {
  if (e.dead) return false;
  const dir = o.dir || 1, D = e.def;
  if (D.shield && e.guard && !e.stun && !o.heavy && !o.pierce && e.face === -dir) {
    burst(e.x + e.face * 18, e.y - e.h * 0.55, '#bcd', 8, 260, { dir: dir > 0 ? Math.PI : 0, spread: 0.8, line: true });
    addText(e.x, e.y - e.h - 8, 'BLOCKED', '#9cf', 13); Snd.block(); e.vx = dir * 50; e.hp -= dmg * 0.1; e.flash = 0.04;
    return true;
  }
  if (e.vuln) dmg *= 1.5;
  e.hp -= dmg; e.flash = 0.1; e.alert = true; e.alertT = 4;
  if (pk('life') > 0 && !pl.dead) pl.hp = Math.min(pl.maxHp, pl.hp + dmg * pk('life') / 100);
  const hx = e.x - dir * e.w * 0.25, hy = e.y - e.h * 0.55;
  burst(hx, hy, o.col || '#fff', 9, 380, { dir: dir > 0 ? 0 : Math.PI, spread: 0.9, line: true });
  burst(hx, hy, '#ff5a6e', 5, 200, { add: false, g: 900 });
  addText(e.x + rnd(-8, 8), e.y - e.h - 4, Math.round(dmg), o.crit ? '#ffd84a' : '#fff', o.crit ? 22 : 15);
  if (!e.boss) {
    const armor = D.heavy && (e.state === 'wind' || e.state === 'atk');
    if (!armor) { e.vx = dir * (o.kb || 150) * (D.heavy ? 0.45 : 1); e.stun = (o.stun || 0.2) * (D.heavy ? 0.6 : 1); e.state = 'stun'; e.t = 0; e.guard = false; }
  }
  hitStop(o.heavy ? 0.07 : 0.035); shakeCam(o.heavy ? 8 : 3);
  if (o.heavy) Snd.heavy(); else Snd.hit();
  registerHit(dmg, o);
  if (e.hp <= 0) killEnemy(e, dir);
  return true;
}
function killEnemy(e, dir) {
  e.dead = true; e.state = 'dead'; e.t = 0; e.vx = dir * 260; e.vy = -320; e.hp = 0; G.kills++;
  pl.en = Math.min(pl.maxEn, pl.en + (e.boss ? 40 : 8));
  const D = e.def; G.score += Math.round(D.score * (1 + 0.1 * (L.n - 1)));
  burst(e.x, e.y - e.h / 2, D.pal === 'iron' ? '#ff9a3c' : '#fff', e.boss ? 80 : 22, e.boss ? 620 : 380, { size: 5 });
  addRing(e.x, e.y - e.h / 2, e.boss ? 160 : 60, '#fff', 0.4, 4);
  Snd.boom(); shakeCam(e.boss ? 24 : 6);
  if (e.boss) { hitStop(0.25); bossDefeated(e); }
  const n = Math.ceil((D.shards + rndi(0, 2)) * (e.elite ? 2 : 1));
  for (let i = 0; i < n; i++) G.pickups.push({ t: 'shard', x: e.x, y: e.y - e.h / 2, vx: rnd(-200, 200), vy: rnd(-520, -200), w: 12, h: 12, vxv: 0, phys: true, life: 0, noGrav: false });
  if (e.boss) for (let i = 0; i < 4; i++) G.pickups.push({ t: i % 2 ? 'health' : 'energy', x: e.x + rnd(-40, 40), y: e.y - e.h / 2, vx: rnd(-200, 200), vy: rnd(-520, -300), w: 14, h: 14, phys: true, life: 0 });
  else { const r = Math.random(); if (r < Dir.healDrop()) G.pickups.push({ t: 'health', x: e.x, y: e.y - 30, vx: rnd(-80, 80), vy: -380, w: 14, h: 14, phys: true, life: 0 }); else if (r < Dir.healDrop() + 0.18) G.pickups.push({ t: 'energy', x: e.x, y: e.y - 30, vx: rnd(-80, 80), vy: -380, w: 14, h: 14, phys: true, life: 0 }); }
}

/* returns 'miss' | 'hit' | 'blocked' | 'parry' */
function hurtPlayer(dmg, srcX, o = {}) {
  const p = pl;
  if (p.dead || p.inv > 0) return 'miss';
  const fromDir = srcX >= p.x ? 1 : -1;
  if (p.act === 'block' && fromDir === p.face && !o.unblockable) {
    if (p.blockT < 0.22) {
      Snd.parry(); hitStop(0.09); shakeCam(7);
      burst(p.x + p.face * 20, p.y - 34, '#fff', 20, 500, { line: true, dir: p.face > 0 ? 0 : Math.PI, spread: 1.2 });
      addRing(p.x + p.face * 20, p.y - 34, 70, '#9ff', 0.35, 5); addText(p.x, p.y - p.h - 24, 'PARRY!', '#9ff', 20);
      p.en = Math.min(p.maxEn, p.en + 14); p.inv = 0.25; G.score += 50;
      if (o.src && !o.src.boss && o.src.def && !o.src.def.heavy) { o.src.stun = 0.9; o.src.state = 'stun'; o.src.t = 0; }
      return 'parry';
    }
    dmg *= o.heavy ? 0.4 : 0.15; Snd.block(); shakeCam(4); p.vx = -p.face * (o.heavy ? 260 : 120);
    burst(p.x + p.face * 18, p.y - 34, '#bcd', 8, 300, { line: true, dir: p.face > 0 ? 0 : Math.PI, spread: 0.9 });
    p.en = Math.min(p.maxEn, p.en + 2);
    dmg *= (1 - guardTotal()); G.dmgTaken += dmg; p.hp -= dmg; p.inv = 0.18;
    if (p.hp <= 0) killPlayer('SLAIN');
    return 'blocked';
  }
  dmg *= (1 - guardTotal()); G.dmgTaken += dmg;
  p.hp -= dmg; p.inv = 0.85; p.flash = 0.12; p.hurtT = 0.3;
  if (p.act === 'attack' || p.act === 'block' || p.act === 'slide' || p.act === 'dodge') { if (p.act === 'slide') p.h = 54; }
  p.act = 'hurt'; p.actT = 0; p.atkBuf = false; p.vx = fromDir * -(o.kb || 220); p.vy = -280; p.onGround = false;
  G.combo = 0; G.comboT = 0;
  Snd.hurt(); shakeCam(12); hitStop(0.06); FX.flash = 0.5; FX.flashCol = '#ff2e55';
  burst(p.x, p.y - 30, '#ff4d6a', 14, 360, { g: 900, add: false }); addText(p.x, p.y - p.h - 10, Math.round(dmg), '#ff6a7a', 18);
  if (p.hp <= 0) killPlayer('SLAIN');
  return 'hit';
}
function killPlayer(why) {
  const p = pl; if (p.dead) return;
  p.dead = true; p.deadT = 0; p.act = ''; p.hp = 0; p.anim = 'dead'; p.h = 54; p.noGrav = false; G.deadT = 0; G.deathWhy = why;
  if (why !== 'FELL') { p.vy = -400; p.vx = -p.face * 160; }
  Snd.die(); shakeCam(16); burst(p.x, p.y - 30, '#ff4d6a', 40, 500, { g: 900 });
}

/* ---------------- enemies ---------------- */
const EDEF = {
  swordsman: { name: 'Swordsman', hp: 40, dmg: 10, spd: 82, range: 58, wind: .5, rec: .8, sc: 1, weapon: 'katana', wcol: '#e8b0b0', pal: 'red', sight: 440, swing: { from: -2.5, to: 1.1 }, score: 100, shards: 2 },
  archer: { name: 'Archer', hp: 28, dmg: 9, spd: 70, range: 440, wind: .75, rec: 1.3, sc: 1, weapon: 'bow', pal: 'archer', sight: 520, ranged: true, keepMin: 230, keepMax: 400, score: 140, shards: 3 },
  axeman: { name: 'Axeman', hp: 85, dmg: 22, spd: 62, range: 72, wind: .9, rec: 1.2, sc: 1.18, weapon: 'axe', wcol: '#c8c8d0', pal: 'axe', sight: 400, swing: { from: -3.0, to: 1.3 }, heavy: true, score: 250, shards: 5 },
  spearman: { name: 'Spearman', hp: 50, dmg: 14, spd: 96, range: 108, wind: .5, rec: .9, sc: 1.02, weapon: 'spear', wcol: '#cfe', pal: 'spear', sight: 440, thrust: true, lunge: 340, score: 180, shards: 3 },
  shield: { name: 'Shieldbearer', hp: 100, dmg: 12, spd: 68, range: 56, wind: .6, rec: 1, sc: 1.1, weapon: 'sword', wcol: '#cfd6ff', pal: 'shield', sight: 400, swing: { from: -2.3, to: 1.0 }, shield: true, heavy: true, score: 280, shards: 5 },
  assassin: { name: 'Assassin', hp: 38, dmg: 13, spd: 150, range: 52, wind: .26, rec: .55, sc: .98, weapon: 'dagger', wcol: '#e0b0ff', weapon2: true, pal: 'assassin', sight: 520, swing: { from: -1.8, to: 1.4 }, dash: 580, score: 220, shards: 4 },
};
const ATKT = 0.26;
function makeEnemy(type, x, y, b0, b1, lv) {
  const D = Object.assign({}, EDEF[type]), tp = Dir.tempo(lv);
  const elite = Math.random() < Dir.eliteChance(lv);
  D.spd *= Dir.speedMul(lv) * (elite ? 1.15 : 1); D.wind *= tp; D.rec *= tp;
  const hs = Dir.hpMul(lv) * (elite ? 1.6 : 1), dm = Dir.dmgMul(lv) * (elite ? 1.25 : 1);
  return { kind: 'enemy', type, def: D, elite, x, y, w: Math.round(24 * D.sc), h: Math.round(54 * D.sc), vx: 0, vy: 0, face: Math.random() < 0.5 ? -1 : 1, onGround: false,
    hp: D.hp * hs, maxHp: D.hp * hs, dmg: D.dmg * dm, state: 'patrol', t: 0, cd: rnd(0.4, 1.2), b0: b0 == null ? x - 150 : b0, b1: b1 == null ? x + 150 : b1,
    animT: rnd(0, 5), flash: 0, stun: 0, alert: false, alertT: 0, guard: false, dead: false, didHit: false };
}
const ledgeAhead = e => !standable(e.x + e.face * (e.w / 2 + 10), e.y + 8);
const wallAhead = e => solidAtPx(e.x + e.face * (e.w / 2 + 6), e.y - e.h / 2);

function enemyMelee(e, range) {
  const x0 = e.face > 0 ? e.x - 4 : e.x - range, x1 = e.face > 0 ? e.x + range : e.x + 4;
  if (pl.x + pl.w / 2 > x0 && pl.x - pl.w / 2 < x1 && pl.y > e.y - e.h - 20 && pl.y - pl.h < e.y + 10) {
    hurtPlayer(e.dmg, e.x, { src: e, kb: e.def.heavy ? 380 : 260, heavy: e.def.heavy });
    return true;
  }
  return false;
}
function updateEnemy(e, dt) {
  if (e.boss) return updateBoss(e, dt);
  const D = e.def; e.animT += dt; e.flash -= dt; e.t += dt; e.cd -= dt;
  if (e.dead) { e.vx *= 0.96; moveBody(e, dt); if (e.t > 1.2) e.remove = true; return; }
  const dx = pl.x - e.x, adx = Math.abs(dx), dy = pl.y - e.y, toward = dx >= 0 ? 1 : -1;
  const sees = !pl.dead && adx < D.sight && Math.abs(dy) < 160;
  if (sees) { e.alert = true; e.alertT = 3.5; } else { e.alertT -= dt; if (e.alertT <= 0) e.alert = false; }
  switch (e.state) {
    case 'stun': e.stun -= dt; e.vx *= Math.pow(0.02, dt); if (e.stun <= 0) { e.state = e.alert ? 'chase' : 'patrol'; e.t = 0; e.cd = Math.max(e.cd, 0.3); } break;
    case 'patrol':
      e.guard = false; e.vx = e.face * D.spd * 0.5;
      if (ledgeAhead(e) || wallAhead(e) || (e.face < 0 && e.x < e.b0) || (e.face > 0 && e.x > e.b1)) { e.face = -e.face; e.vx = 0; }
      if (e.alert) { e.state = 'chase'; e.t = 0; }
      break;
    case 'chase': {
      e.face = toward;
      if (!e.alert) { e.state = 'patrol'; break; }
      if (D.ranged) {
        let mv = 0; if (adx < D.keepMin) mv = -toward; else if (adx > D.keepMax) mv = toward;
        e.vx = mv * D.spd; e.face = toward;
        if (mv !== 0 && (ledgeAhead({ x: e.x, y: e.y, w: e.w, face: mv }) || solidAtPx(e.x + mv * (e.w / 2 + 6), e.y - e.h / 2))) e.vx = 0;
        if (e.cd <= 0 && adx < D.range && Math.abs(dy) < 300) { e.state = 'wind'; e.t = 0; e.vx = 0; }
      } else {
        e.guard = !!D.shield;
        const near = adx <= D.range * 0.85;
        e.vx = near ? 0 : toward * D.spd * (adx > 260 ? 1.4 : 1);
        if (e.vx !== 0 && (ledgeAhead(e) || wallAhead(e))) e.vx = 0;
        const dashRange = D.dash && adx > 130 && adx < 320;
        if (e.cd <= 0 && Math.abs(dy) < 70 && ((adx <= D.range && !D.dash) || (D.dash && (adx <= D.range || dashRange)))) { e.state = 'wind'; e.t = 0; e.vx = 0; e.guard = false; e.dashAtk = !!dashRange; }
      }
      break;
    }
    case 'wind':
      e.vx = 0; e.guard = false;
      if (e.t >= D.wind) { e.state = 'atk'; e.t = 0; e.didHit = false; Snd.swing(); if (D.ranged) fireArrow(e); }
      break;
    case 'atk':
      if (D.dash) e.vx = e.face * D.dash * (e.dashAtk ? 1 : 0.4); else if (D.thrust) e.vx = e.face * D.lunge;
      else e.vx = 0;
      if (!D.ranged) {
        if (D.dash) { if (!e.didHit && enemyMelee(e, D.range * 0.9)) e.didHit = true; }
        else if (!e.didHit && e.t >= 0.06) { e.didHit = true; enemyMelee(e, D.range); }
      }
      if (D.heavy && e.t > 0.05 && e.t < 0.1) { shakeCam(2); }
      if (e.t >= ATKT) { e.state = 'rec'; e.t = 0; e.cd = D.rec * 0.5 + rnd(0.2, 0.9); e.vx = 0; if (D.heavy) { burst(e.x + e.face * 40, e.y, '#ddd', 6, 200, { add: false, g: 500 }); } }
      break;
    case 'rec': e.vx *= Math.max(0, 1 - 8 * dt); if (e.t >= D.rec * 0.6) { e.state = 'chase'; e.t = 0; } break;
  }
  moveBody(e, dt);
  if (e.y > L.deathY) e.remove = true;
}
function fireArrow(e) {
  const sx = e.x + e.face * 22, sy = e.y - e.h * 0.62, tx = pl.x, ty = pl.y - pl.h * 0.5, d = Math.hypot(tx - sx, ty - sy), sp = 560, tf = d / sp, g = 260;
  const a = Math.atan2(ty - sy - 0.5 * g * tf * tf, tx - sx);
  G.arrows.push({ x: sx, y: sy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g, dmg: e.dmg, life: 3, col: '#d7f06a' });
  Snd.shoot();
}
function updateArrows(dt) {
  for (const a of G.arrows) {
    a.vy += a.g * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.life -= dt;
    if (Math.random() < 0.5) addP(a.x, a.y, 0, 0, 0.2, 2, a.col, { add: true });
    if (solidAtPx(a.x, a.y)) { a.life = 0; burst(a.x, a.y, '#fff', 4, 150); continue; }
    if (!pl.dead && Math.abs(a.x - pl.x) < pl.w / 2 + 5 && a.y > pl.y - pl.h - 3 && a.y < pl.y + 3) {
      const r = hurtPlayer(a.dmg, a.x - a.vx * 0.02, { proj: true, kb: 140, status: a.status }); if (r !== 'miss') a.life = 0;
    }
  }
  G.arrows = G.arrows.filter(a => a.life > 0);
  for (const w of G.pwaves) {
    w.x += w.vx * dt; w.life -= dt;
    addP(w.x, w.y + rnd(-26, 26), -w.vx * 0.1, rnd(-30, 30), 0.25, 5, w.col, { add: true });
    allEnemiesHit(w.x - 18, w.x + 18, w.y - 50, w.y + 50, e => { if (w.hit.has(e)) return; w.hit.add(e); damageEnemy(e, w.dmg, { dir: w.face, kb: 300, stun: 0.4, heavy: true, col: w.col, pierce: true, eg: 0.4 }); });
    if (solidAtPx(w.x + w.face * 10, w.y)) { w.life = 0; burst(w.x, w.y, w.col, 14, 300); }
  }
  G.pwaves = G.pwaves.filter(w => w.life > 0);
}

/* ---------------- bosses ---------------- */
const BOSSDEF = [
  { name: 'Iron Warlord Gorath', sub: 'Guardian of the Ashen Gate', hp: 1100, sc: 1.9, dmg: 24, pal: 'iron', weapon: 'greatsword', wcol: '#ffb36a', glow: '#ff7a2a', spd: 95, reach: 160, atks: ['cleave', 'slam', 'charge'], p2: ['cleave', 'slam', 'summon', 'charge'], wave: 'quake', minion: 'swordsman', score: 3000, shards: 40, heavy: true },
  { name: 'Shadow Empress Vael', sub: 'Mistress of Veils', hp: 1500, sc: 1.55, dmg: 18, pal: 'shade', weapon: 'katana', wcol: '#ff7af0', glow: '#ff4ad8', spd: 130, reach: 140, atks: ['tele', 'volley', 'cleave'], p2: ['tele', 'volley', 'rain', 'cleave'], wave: 'quake', minion: 'assassin', score: 5000, shards: 60, heavy: true },
  { name: 'Inferno Titan Kharn', sub: 'The Burning End', hp: 2300, sc: 2.15, dmg: 28, pal: 'titan', weapon: 'bossaxe', wcol: '#ff9a3c', glow: '#ff5a1a', spd: 85, reach: 185, atks: ['cleave', 'slam', 'charge', 'rain'], p2: ['slam', 'rain', 'summon', 'charge', 'cleave'], wave: 'fire', minion: 'axeman', score: 8000, shards: 90, heavy: true },
];
function makeBoss(n) {
  const bi = n / 8 - 1, NB = BOSSDEF.length, tier = Math.floor(bi / NB), B0 = BOSSDEF[bi % NB], sp = L.bossSpawn, sk = Dir.skill();
  const D = Object.assign({}, B0, { hp: B0.hp * (1 + 0.35 * tier + 0.06 * bi) * (1 + 0.12 * bi) * (1 + 0.06 * sk), dmg: B0.dmg * (1 + 0.1 * bi) * (1 + 0.04 * sk), spd: B0.spd * (1 + 0.04 * Math.min(tier, 6)), name: B0.name + (tier ? ' ' + roman(tier + 1) : ''), shards: B0.shards + 10 * bi, score: B0.score + 1500 * bi });
  if (tier >= 1 && !D.atks.includes('rain')) { D.atks = D.atks.concat('rain'); }
  return { kind: 'enemy', boss: true, type: 'boss', def: D, x: sp.x, y: sp.y, w: Math.round(26 * D.sc), h: Math.round(54 * D.sc), vx: 0, vy: 0, face: -1, onGround: false,
    tier, hp: D.hp, maxHp: D.hp, dmg: D.dmg, state: 'boss', at: '', t: 0, idle: 1.5, stage: 0, animT: 0, flash: 0, active: false, dead: false, p2: false, vuln: false, alpha: 1, last: '', alert: true };
}
function bossStartFight() {
  const A = L.arena; if (A.active || A.done) return;
  A.active = true; for (let y = A.gy - 15; y < A.gy; y++) L.g[A.gate * ROWS + y] = T_GATE;
  const b = G.boss; b.active = true; b.idle = 1.6; Snd.boss(); shakeCam(14);
  G.bossIntro = 2.6; queueBanner(b.def.name.toUpperCase(), b.def.sub, b.def.glow);
}
function bossReset() {
  const A = L.arena, b = G.boss; if (!b || A.done) return;
  A.active = false; for (let y = 0; y < ROWS; y++) if (L.g[A.gate * ROWS + y] === T_GATE) L.g[A.gate * ROWS + y] = 0;
  const nb = makeBoss(L.n); Object.assign(b, nb); G.enemies = G.enemies.filter(e => e === b || !e.summoned); G.haz.length = 0; G.arrows.length = 0; G.bossIntro = 0;
}
function bossDefeated(e) {
  const A = L.arena; A.done = true; A.active = false;
  for (let y = 0; y < ROWS; y++) if (L.g[A.gate * ROWS + y] === T_GATE) L.g[A.gate * ROWS + y] = 0;
  L.portal.open = true; G.haz.length = 0; G.arrows.length = 0;
  for (const m of G.enemies) if (m !== e && !m.dead) { m.hp = 0; killEnemy(m, 1); }
  const fx = e.x; L.flags.push({ x: fx, y: A.gy * TILE, on: true, t: 0, boss: true }); G.cp = { x: fx, y: A.gy * TILE };
  save.bossBeaten[L.n] = true; persist();
  queueBanner('BOSS DEFEATED', 'Checkpoint secured at the arena', '#ffd84a'); Snd.win();
}
function bossAtk(e, name) { e.at = name; e.t = 0; e.stage = 0; e.hit = false; e.hit2 = false; e.face = pl.x >= e.x ? 1 : -1; if (name === 'volley' || name === 'tele') e.vx = 0; }
function bossPick(e) {
  const D = e.def, list = e.p3 ? D.p2.concat(['rain', 'tele']) : e.p2 ? D.p2 : D.atks, dx = Math.abs(pl.x - e.x);
  let c = list[Math.floor(Math.random() * list.length)];
  if (c === e.last) c = list[Math.floor(Math.random() * list.length)];
  if (dx < D.reach * 1.1 && Math.random() < 0.45 && list.includes('cleave')) c = 'cleave';
  if (c === 'summon' && G.enemies.filter(m => !m.dead && !m.boss).length >= 3) c = 'cleave';
  e.last = c; bossAtk(e, c);
}
function makeWave(e, dir) {
  const A = L.arena, kind = e.def.wave;
  G.haz.push({ t: kind, x: e.x + dir * 40, gy: A.gy * TILE, vx: dir * (kind === 'fire' ? 330 : 400), w: 44, h: kind === 'fire' ? 78 : 46, dmg: e.dmg * 0.8, life: 3, hit: false });
}
function bossHitRect(e, reach, dmg, heavy, back) {
  const dir = back ? -e.face : e.face, x0 = dir > 0 ? e.x - 10 : e.x - reach, x1 = dir > 0 ? e.x + reach : e.x + 10;
  if (pl.x + pl.w / 2 > x0 && pl.x - pl.w / 2 < x1 && pl.y > e.y - e.h - 30 && pl.y - pl.h < e.y + 10) hurtPlayer(dmg, e.x, { src: e, heavy, kb: 420 });
  shakeCam(8); burst(e.x + dir * reach * 0.8, e.y - 10, e.def.glow, 14, 380, { dir: dir > 0 ? 0 : Math.PI, spread: 1.2 });
  addQuad(e.x, e.y - e.h * 0.9, e.x + dir * reach, e.y - e.h * 0.6, e.x + dir * reach, e.y, e.x, e.y - e.h * 0.2, e.def.glow, 0.25);
  Snd.heavy();
}
function updateBoss(e, dt) {
  const D = e.def, A = L.arena; e.animT += dt; e.flash -= dt; e.t += dt; e.alpha = 1;
  if (e.dead) { e.vx *= 0.9; moveBody(e, dt); if (e.t > 2.5) e.remove = true; if (Math.random() < 0.5) burst(e.x + rnd(-40, 40), e.y - rnd(0, e.h), D.glow, 2, 200); return; }
  if (!e.active) { e.vx = 0; moveBody(e, dt); return; }
  if (!e.p2 && e.hp < e.maxHp * 0.5) { e.p2 = true; Snd.boss(); shakeCam(22); addText(e.x, e.y - e.h - 30, 'ENRAGED!', '#ff5a5a', 28); addRing(e.x, e.y - e.h / 2, 260, D.glow, 0.7, 8); e.at = ''; e.idle = 0.5; e.vuln = false; }
  if (e.tier >= 1 && !e.p3 && e.p2 && e.hp < e.maxHp * 0.25) { e.p3 = true; Snd.boss(); shakeCam(26); hitStop(0.12); addText(e.x, e.y - e.h - 30, 'FURY!', '#ff2e55', 32); addRing(e.x, e.y - e.h / 2, 320, '#ff2e55', 0.8, 10); FX.flash = 0.5; FX.flashCol = '#ff2e55'; e.at = ''; e.idle = 0.3; e.vuln = false; }
  const toward = pl.x >= e.x ? 1 : -1, dx = Math.abs(pl.x - e.x), spdM = e.p3 ? 1.5 : e.p2 ? 1.3 : 1;
  switch (e.at) {
    case '':
      e.face = toward; e.vx = dx > D.reach * 0.75 ? toward * D.spd * spdM : 0; e.idle -= dt;
      if (e.idle <= 0 && !pl.dead) bossPick(e);
      break;
    case 'cleave': {
      const wind = e.p2 ? 0.55 : 0.7; e.vx = 0;
      if (e.t >= wind && !e.hit) { e.hit = true; bossHitRect(e, D.reach, D.dmg, true); }
      if (e.p2 && e.t >= wind + 0.3 && !e.hit2) { e.hit2 = true; bossHitRect(e, D.reach, D.dmg * 0.8, true, true); }
      if (e.t >= wind + (e.p2 ? 0.8 : 0.55)) { e.at = ''; e.idle = e.p2 ? 0.45 : 0.9; }
      break;
    }
    case 'slam':
      if (e.stage === 0) { e.vx = 0; if (e.t >= 0.5) { e.vy = -1050; e.vx = clamp((pl.x - e.x) * 1.0, -520, 520); e.stage = 1; e.onGround = false; Snd.jump(); } }
      else if (e.stage === 1) { if (e.onGround && e.t > 0.65) { e.stage = 2; e.t = 0; e.vx = 0; shakeCam(22); Snd.boom(); addRing(e.x, e.y, 240, D.glow, 0.5, 8); burst(e.x, e.y, '#ddd', 24, 500, { add: false, dir: -Math.PI / 2, spread: 1.4 }); makeWave(e, 1); makeWave(e, -1); if (e.p2) { setTimeout(() => { if (!e.dead && L.arena.active) { makeWave(e, 1); makeWave(e, -1); } }, 520); } if (Math.abs(pl.x - e.x) < 90 && pl.y > e.y - 30) hurtPlayer(D.dmg, e.x, { heavy: true, kb: 400, src: e }); } }
      else if (e.t >= 0.8) { e.at = ''; e.idle = e.p2 ? 0.4 : 0.8; }
      break;
    case 'charge':
      if (e.stage === 0) { e.vx = 0; e.face = toward; if (Math.random() < 0.4) addP(e.x + rnd(-30, 30), e.y - 4, rnd(-50, 50), rnd(-120, -40), 0.4, 5, D.glow, { add: true }); if (e.t >= 0.75) { e.stage = 1; e.t = 0; Snd.heavy(); } }
      else if (e.stage === 1) {
        e.vx = e.face * D.spd * 6.8 * (e.p2 ? 1.15 : 1);
        if (Math.random() < 0.8) addP(e.x - e.face * 30, e.y - rnd(0, e.h * 0.6), 0, rnd(-60, 0), 0.4, 6, D.glow, { add: true });
        if (!e.hit && Math.abs(pl.x - e.x) < e.w / 2 + pl.w / 2 + 6 && pl.y > e.y - e.h && pl.y - pl.h < e.y) { e.hit = true; hurtPlayer(D.dmg * 1.2, e.x, { heavy: true, kb: 520, src: e }); }
        if (e.hitWall || e.t > 2.2 || e.x <= A.x0 + TILE * 4.1 + 1 || e.x >= A.x1 - TILE * 3.1 - 1) { e.stage = 2; e.t = 0; e.vx = 0; e.vuln = true; shakeCam(16); Snd.boom(); burst(e.x + e.face * 40, e.y - 30, '#fff', 22, 400); }
      } else { e.vx = 0; if (Math.random() < 0.3) addP(e.x + rnd(-20, 20), e.y - e.h - 10, rnd(-40, 40), -60, 0.6, 5, '#ffd84a', { add: true }); if (e.t >= 1.2) { e.vuln = false; e.at = ''; e.idle = 0.5; } }
      break;
    case 'volley':
      e.vx = 0; e.face = toward;
      if (!e.hit && e.t >= 0.65) { e.hit = true; fireFan(e, e.p2 ? 7 : 5); }
      if (e.p2 && !e.hit2 && e.t >= 1.05) { e.hit2 = true; fireFan(e, 7, 0.1); }
      if (e.t >= (e.p2 ? 1.6 : 1.3)) { e.at = ''; e.idle = 0.5; }
      break;
    case 'tele':
      e.vx = 0;
      if (e.t < 0.3) e.alpha = 1 - e.t / 0.3;
      else if (e.stage === 0) {
        e.stage = 1; const side = Math.random() < 0.5 ? -1 : 1; let nx = pl.x - side * 120; nx = clamp(nx, A.x0 + TILE * 5, A.x1 - TILE * 4);
        burst(e.x, e.y - 40, D.glow, 20, 300); e.x = nx; e.y = A.gy * TILE; e.vy = 0; e.face = pl.x >= e.x ? 1 : -1; burst(e.x, e.y - 40, D.glow, 20, 300); addRing(e.x, e.y - 40, 80, D.glow, 0.4, 5);
      } else { e.alpha = Math.min(1, (e.t - 0.3) / 0.25); e.face = pl.x >= e.x ? 1 : -1; }
      if (e.t >= 0.75 && !e.hit) { e.hit = true; bossHitRect(e, D.reach, D.dmg, true); }
      if (e.p2 && e.t >= 1.0 && !e.hit2) { e.hit2 = true; e.face = -e.face; bossHitRect(e, D.reach, D.dmg * 0.8, true); }
      if (e.t >= (e.p2 ? 1.4 : 1.1)) { e.at = ''; e.idle = 0.4; }
      break;
    case 'rain':
      e.vx = 0;
      if (!e.hit && e.t >= 0.4) {
        e.hit = true; const big = D.wave === 'fire', n = e.p3 ? 15 : e.p2 ? 11 : 7; Snd.special();
        for (let i = 0; i < n; i++) { const x = i < 2 ? pl.x + rnd(-40, 40) : rnd(A.x0 + TILE * 5, A.x1 - TILE * 4); G.haz.push({ t: 'rain', big, x, gy: A.gy * TILE, y: A.gy * TILE - 900, warn: 0.9 + i * 0.12, vy: big ? 760 : 1100, dmg: e.dmg * (big ? 1.0 : 0.6), hit: false }); }
      }
      if (e.t >= 1.1) { e.at = ''; e.idle = 0.8; }
      break;
    case 'summon':
      e.vx = 0;
      if (!e.hit && e.t >= 0.6) {
        e.hit = true; Snd.special(); addRing(e.x, e.y - e.h / 2, 200, D.glow, 0.5, 6);
        for (const sx of [A.x0 + TILE * 6, A.x1 - TILE * 6]) { const m = makeEnemy(D.minion, sx, A.gy * TILE, A.x0 + 4 * TILE, A.x1 - 4 * TILE, L.n); m.summoned = true; m.alert = true; m.alertT = 99; m.state = 'chase'; G.enemies.push(m); burst(sx, A.gy * TILE - 30, D.glow, 20, 300); addRing(sx, A.gy * TILE - 30, 60, D.glow, 0.4, 4); }
      }
      if (e.t >= 1.4) { e.at = ''; e.idle = 0.6; }
      break;
  }
  moveBody(e, dt);
  e.x = clamp(e.x, A.x0 + TILE * 4.1, A.x1 - TILE * 3.1);
}
function fireFan(e, n, off = 0) {
  Snd.shoot(); const sx = e.x + e.face * 30, sy = e.y - e.h * 0.6, base = Math.atan2(pl.y - pl.h * 0.5 - sy, pl.x - sx);
  for (let i = 0; i < n; i++) { const a = base + (i - (n - 1) / 2) * 0.2 + off; G.arrows.push({ x: sx, y: sy, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, g: 0, dmg: e.dmg * 0.6, life: 3, col: e.def.glow }); }
}
function updateHaz(dt) {
  for (const h of G.haz) {
    if (h.t === 'quake' || h.t === 'fire') {
      h.x += h.vx * dt; h.life -= dt;
      if (Math.random() < 0.8) addP(h.x + rnd(-20, 20), h.gy - rnd(0, h.h), 0, rnd(-120, -40), 0.4, 6, h.t === 'fire' ? '#ff8a2a' : '#caa', { add: h.t === 'fire' });
      if (!h.hit && !pl.dead && Math.abs(pl.x - h.x) < h.w / 2 + pl.w / 2 && pl.y > h.gy - h.h + 4 && pl.y - pl.h < h.gy) { const r = hurtPlayer(h.dmg, h.x - h.vx * 0.05, { heavy: true, kb: 380, unblockable: true }); if (r !== 'miss') h.hit = true; }
      if (solidAtPx(h.x + sgn(h.vx) * 24, h.gy - 12)) h.life = 0;
    } else if (h.t === 'rain') {
      if (h.warn > 0) { h.warn -= dt; if (h.warn <= 0) { h.y = h.gy - 900; } }
      else {
        h.y += h.vy * dt;
        addP(h.x + rnd(-4, 4), h.y - rnd(0, 40), 0, -60, 0.2, h.big ? 8 : 3, h.big ? '#ff8a2a' : '#ff9af0', { add: true });
        const rw = h.big ? 26 : 9;
        if (!h.hit && !pl.dead && Math.abs(pl.x - h.x) < rw + pl.w / 2 && h.y > pl.y - pl.h - 10 && h.y - 40 < pl.y) { const r = hurtPlayer(h.dmg, h.x, { heavy: h.big, kb: 300, unblockable: h.big }); if (r !== 'miss') h.hit = true; }
        if (h.y >= h.gy) {
          h.dead = true; burst(h.x, h.gy, h.big ? '#ff8a2a' : '#ff9af0', h.big ? 30 : 8, h.big ? 520 : 240, { dir: -Math.PI / 2, spread: 1.2 }); addRing(h.x, h.gy - 4, h.big ? 100 : 30, h.big ? '#ffb347' : '#ff9af0', 0.35, 4);
          if (h.big) { shakeCam(10); Snd.boom(); if (!h.hit && !pl.dead && Math.abs(pl.x - h.x) < 95 && pl.y > h.gy - 70) hurtPlayer(h.dmg, h.x, { heavy: true, kb: 380, unblockable: true }); }
        }
      }
    }
  }
  G.haz = G.haz.filter(h => !h.dead && (h.life == null || h.life > 0));
}

/* ---------------- pickups, traps, flags ---------------- */
function updatePickups(dt) {
  for (const k of G.pickups) {
    k.life = (k.life || 0) + dt;
    if (k.phys) { if (k.life > 0.05) { k.vx *= Math.pow(0.4, dt); } moveBody(k, dt); if (k.onGround) { k.vx *= 0.8; } }
    const dx = pl.x - k.x, dy = pl.y - pl.h * 0.5 - k.y, d = Math.hypot(dx, dy);
    if (!pl.dead && d < 130 && (k.life > 0.4 || !k.phys)) { const sp = 480; k.phys = false; k.x += dx / d * sp * dt; k.y += dy / d * sp * dt; }
    if (!pl.dead && d < 28) {
      k.got = true;
      if (k.t === 'shard') { G.shardAcc += 1 + pk('shard') / 100; const wh = Math.floor(G.shardAcc); G.shardsRun += wh; G.shardAcc -= wh; G.score += 5; Snd.shard(); burst(k.x, k.y, '#ffd84a', 4, 160); }
      else if (k.t === 'health') { pl.hp = Math.min(pl.maxHp, pl.hp + 30); Snd.heal(); addText(pl.x, pl.y - pl.h - 10, '+30 HP', '#7dffb0', 15); burst(k.x, k.y, '#7dffb0', 14, 220); }
      else if (k.t === 'energy') { pl.en = Math.min(pl.maxEn, pl.en + 25); Snd.heal(); addText(pl.x, pl.y - pl.h - 10, '+25 ENERGY', '#8fc8ff', 14); burst(k.x, k.y, '#8fc8ff', 14, 220); }
    }
  }
  G.pickups = G.pickups.filter(k => !k.got && k.y < L.deathY);
}
function updateTraps(dt) {
  const p = pl, time = G.time;
  updateCrumbles(dt); updateMovers(dt, time); updateSaws(dt);
  if (p.dead) return;
  // spikes
  const cx0 = Math.floor((p.x - p.w / 2) / TILE), cx1 = Math.floor((p.x + p.w / 2) / TILE), cy0 = Math.floor((p.y - p.h) / TILE), cy1 = Math.floor((p.y - 1) / TILE);
  for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) if (T(cx, cy) === T_SPIKE) {
    const sx0 = cx * TILE + 4, sx1 = cx * TILE + 44, sy0 = cy * TILE + 22;
    if (p.x + p.w / 2 > sx0 && p.x - p.w / 2 < sx1 && p.y > sy0) { if (hurtPlayer(22, p.x, { unblockable: true, kb: 120 }) !== 'miss') { p.vy = -620; addText(p.x, p.y - p.h - 6, 'SPIKES', '#ccd', 12); } }
  }
  for (const s of L.saws) {
    if (s.x == null) continue;
    const nx = clamp(s.x, p.x - p.w / 2, p.x + p.w / 2), ny = clamp(s.y, p.y - p.h, p.y);
    if (Math.hypot(s.x - nx, s.y - ny) < s.r + 3) { if (hurtPlayer(20, s.x, { unblockable: true, kb: 280 }) !== 'miss') burst(s.x, s.y, '#ff3355', 14, 380); }
  }
  for (const v of L.vents) {
    const st = ventState(v, time);
    if (st === 1 && Math.random() < 0.3) addP(v.x + rnd(-10, 10), v.y - 8, rnd(-20, 20), rnd(-120, -60), 0.4, 3, '#ff9a3c', { add: true });
    if (st === 2) {
      if (Math.random() < 0.8) addP(v.x + rnd(-14, 14), v.y - rnd(10, 150), rnd(-20, 20), rnd(-80, -20), 0.4, rnd(3, 7), '#ffb347', { add: true });
      if (Math.abs(p.x - v.x) < 22 + p.w / 2 && p.y > v.y - 150 && p.y - p.h < v.y) hurtPlayer(18, v.x, { unblockable: true, kb: 140, status: ['burn', 3, 0.7] });
    }
  }
  for (const f of L.flags) {
    if (f.on) { f.t = Math.min(1, f.t + dt * 2); if (Math.random() < 0.15) addP(f.x + rnd(-8, 8), f.y - 60, rnd(-10, 10), -50, 0.8, 3, f.boss ? '#ffd84a' : L.theme.accent, { add: true }); continue; }
    if (Math.abs(p.x - f.x) < 44 && Math.abs(p.y - f.y) < 110) {
      f.on = true; G.cp = { x: f.x, y: f.y }; Snd.flag(); addRing(f.x, f.y - 50, 100, L.theme.accent, 0.5, 5); burst(f.x, f.y - 60, L.theme.accent, 26, 380);
      queueToast('CHECKPOINT REACHED', L.theme.accent); p.hp = Math.min(p.maxHp, p.hp + 20);
    }
  }
  if (L.arena && !L.arena.active && !L.arena.done && p.x > L.arena.trig && G.boss) bossStartFight();
  const pt = L.portal; if (pt && pt.open && Math.abs(p.x - pt.x) < 40 && Math.abs(p.y - pt.y) < 100) G.exit = true;
}

/* ---------------- drawing ---------------- */
function enemyPose(e) {
  const D = e.def, t = e.animT; let o = P0();
  const moving = Math.abs(e.vx) > 12;
  const hold = (a) => { o.wa = a; o.afs = a * .85; o.afe = a * .15; };
  switch (e.state) {
    case 'stun': o.lean = -.4; o.afs = -1; o.afe = .3; o.abs = 1.4; o.abe = .3; o.lf = .4; o.lb = -.4; o.wa = -1.4; break;
    case 'wind': {
      const pr = clamp(e.t / D.wind, 0, 1); o.lf = .85; o.lk = .35; o.lb = -.75; o.lkb = .3;
      if (D.ranged) { o.afs = 1.5; o.afe = .05; o.wa = 1.57; o.abs = 1.45; o.abe = .1; o.lean = .08; o.pull = pr; }
      else if (D.thrust) { o.thrust = -.6 * easeOut(pr); o.wa = 1.45; o.afs = 1.25; o.afe = .2; o.abs = .9; o.abe = .6; o.lean = .15; }
      else { hold(lerp(-.2, D.swing.from, easeOut(pr))); o.lean = -.12 * pr; o.abs = .5; o.abe = .6; }
      break;
    }
    case 'atk': {
      const pr = clamp(e.t / ATKT, 0, 1); o.lf = 1; o.lk = .4; o.lb = -.85; o.lkb = .3; o.lean = .3;
      if (D.ranged) { o.afs = 1.5; o.afe = .05; o.wa = 1.57; o.abs = 1.45; o.abe = .1; o.pull = 0; o.lean = .05; }
      else if (D.thrust) { o.thrust = lerp(-.6, 1, easeOut(pr)); o.wa = 1.45; o.afs = 1.25; o.afe = .2; o.abs = .9; o.abe = .6; }
      else { hold(lerp(D.swing.from, D.swing.to, easeOut(pr))); o.abs = .5; o.abe = .6; }
      break;
    }
    case 'rec': { if (D.ranged) { o.afs = 1.2; o.afe = .4; o.wa = 1.3; } else if (D.thrust) { o.wa = 1.3; o.afs = 1.1; o.afe = .2; } else hold(D.swing.to); o.lean = .12; o.lf = .5; o.lb = -.5; break; }
    case 'dead': { const pr = clamp(e.t / .5, 0, 1); o.rot = -easeOut(pr) * 1.45; o.dy = easeOut(pr) * 16; o.afs = -1.4; o.afe = .2; o.abs = 1.1; o.abe = .2; o.wa = 1.8; break; }
    default: {
      if (moving) { o = poseRun(t, Math.abs(e.vx) / 190 + .35); o.lean *= .7; if (D.ranged) { o.wa = 1.2; } else o.wa = o.afs + o.afe + .9; }
      else { const b = Math.sin(t * 2.4); o.lean = .03 + b * .015; o.afs = .3 + b * .05; o.abs = -.2; o.lift = -b * .5; }
    }
  }
  if (D.shield && e.guard && e.state !== 'stun') { o.abs = 1.3; o.abe = .2; }
  return o;
}
function bossPose(e) {
  const D = e.def, t = e.animT; let o = P0();
  const hold = a => { o.wa = a; o.afs = a * .85; o.afe = a * .15; };
  if (e.dead) { const pr = clamp(e.t / .8, 0, 1); o.rot = -easeOut(pr) * 1.45; o.dy = easeOut(pr) * 16; o.afs = -1.4; o.abs = 1.1; o.wa = 1.8; return o; }
  switch (e.at) {
    case 'cleave': case 'tele': {
      const wind = e.p2 ? .55 : .7, pr = clamp(e.t / wind, 0, 1);
      if (e.t < wind) { hold(lerp(-.3, -2.8, easeOut(pr))); o.lean = -.15 * pr; } else { const q = clamp((e.t - wind) / .25, 0, 1); hold(lerp(-2.8, 1.3, easeOut(q))); o.lean = .3; }
      o.lf = .9; o.lk = .4; o.lb = -.8; o.lkb = .3; o.abs = .5; o.abe = .6; break;
    }
    case 'slam':
      if (e.stage === 0) { o.afs = 2.9; o.afe = 0; o.abs = 2.7; o.abe = .1; o.wa = 3.1; o.lf = .9; o.lk = 1.3; o.lb = -.6; o.lkb = 1.3; o.lean = -.2; }
      else if (e.stage === 1) { o.afs = e.vy < 0 ? 2.9 : .3; o.afe = 0; o.abs = e.vy < 0 ? 2.7 : .2; o.wa = e.vy < 0 ? 3.1 : .1; o.lf = .5; o.lk = .9; o.lb = -.4; o.lkb = .9; }
      else { hold(.5); o.lean = .35; o.lf = .8; o.lk = .5; o.lb = -.8; }
      break;
    case 'charge': if (e.stage === 0) { o.lean = -.2; hold(-1.8); o.lf = .8; o.lk = .5; o.lb = -.7; } else if (e.stage === 1) { o = poseRun(t, 2); o.lean = .55; hold(1.2); } else { o.lean = .4; o.afs = -.4; o.abs = -.6; o.lf = .3; o.lb = -.3; o.head = .5; o.wa = 1.7; } break;
    case 'volley': { const pr = clamp(e.t / .65, 0, 1); o.afs = 1.5; o.afe = .05; o.wa = 1.57; o.abs = 1.45; o.abe = .1; o.pull = pr < 1 ? pr : 0; o.lf = .8; o.lk = .3; o.lb = -.7; break; }
    case 'rain': case 'summon': o.afs = 2.9; o.afe = 0; o.abs = 2.7; o.abe = .1; o.wa = 3.1; o.lean = -.15; o.lift = Math.sin(e.t * 10) * 2; break;
    default: if (Math.abs(e.vx) > 12) { o = poseRun(t, .7); o.lean *= .5; o.wa = o.afs + o.afe + .9; } else { const b = Math.sin(t * 2); o.lean = .03 + b * .01; o.afs = .3; o.lift = -b * .6; }
  }
  return o;
}
function drawShadow(c, x, y, w) {
  const gy = groundBelow(x, y - 2); if (gy == null) return;
  const d = clamp(1 - (gy - y) / 260, 0.15, 1);
  c.fillStyle = `rgba(0,0,0,${0.32 * d})`; c.beginPath(); c.ellipse(x, gy + 1, w * d, 5 * d + 1, 0, 0, TAU); c.fill();
}
function drawEnemy(c, e, time) {
  const D = e.def;
  if (!e.dead || e.t < 0.9) drawShadow(c, e.x, e.y, e.w * 0.8);
  let alpha = e.dead ? clamp(1 - (e.t - 0.6) / 0.5, 0, 1) : 1; if (e.boss && e.alpha != null && !e.dead) alpha = e.alpha;
  if (e.fadeA != null && !e.dead) alpha *= e.fadeA;
  const pose = e.boss ? bossPose(e) : enemyPose(e);
  const wep = e.boss ? (e.at === 'volley' ? 'bow' : D.weapon) : D.weapon;
  const f = { x: e.x, y: e.y, face: e.face, pose, pal: D.pal, sc: .9 * D.sc, weapon: wep, wcol: D.wcol, time: e.animT, flash: e.flash, alpha, shield: D.shield, weapon2: D.weapon2, boss: e.boss, vx: e.vx, vy: e.vy, glow: e.boss ? D.glow : null };
  if (e.boss && !e.dead) {
    c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(e.x, e.y - e.h / 2, 10, e.x, e.y - e.h / 2, e.h * 1.1);
    g.addColorStop(0, D.glow + '55'); g.addColorStop(1, D.glow + '00'); c.fillStyle = g; c.fillRect(e.x - e.h * 1.2, e.y - e.h * 1.6, e.h * 2.4, e.h * 2.2); c.restore();
  }
  if (e.elite && !e.dead) { c.save(); c.globalCompositeOperation = 'lighter'; const eg = c.createRadialGradient(e.x, e.y - e.h / 2, 6, e.x, e.y - e.h / 2, e.h * 0.95); eg.addColorStop(0, 'rgba(255,60,90,.38)'); eg.addColorStop(1, 'rgba(255,60,90,0)'); c.fillStyle = eg; c.fillRect(e.x - e.h, e.y - e.h * 1.5, e.h * 2, e.h * 2); c.restore(); }
  drawFighter(c, f);
  if (e.boss && e.vuln) { c.fillStyle = '#ffd84a'; c.font = '900 14px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillText('★ STUNNED ★', e.x, e.y - e.h - 22); }
  if (e.dead || e.boss) return;
  // telegraph
  if (e.state === 'wind') {
    const pr = e.t / D.wind, r = f.rig;
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = `rgba(255,${Math.round(120 - 80 * pr)},60,${0.35 + pr * 0.5})`; c.beginPath(); c.arc(r.hx, r.hy, 8 + pr * 12, 0, TAU); c.fill(); c.restore();
    c.fillStyle = pr > 0.6 ? '#ff4d4d' : '#ffd84a'; c.font = '900 20px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillText('!', e.x, e.y - e.h - 18 - Math.sin(pr * 20) * 2);
  }
  // health bar
  if (e.hp < e.maxHp || e.alert) {
    const bw = 40 * Math.max(1, D.sc * 0.9), bx = e.x - bw / 2, by = e.y - e.h - 12 - (e.def.sc > 1 ? 3 : 0), pc = clamp(e.hp / e.maxHp, 0, 1);
    c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(bx - 1.5, by - 1.5, bw + 3, 7);
    const g = c.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#ff2e55'); g.addColorStop(1, pc > 0.5 ? '#ffb703' : '#ff6a3a');
    c.fillStyle = g; c.fillRect(bx, by, bw * pc, 4);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(bx, by, bw * pc, 1.2);
    if (D.shield && e.guard) { c.fillStyle = '#9cf'; c.fillRect(bx, by + 5, bw, 1.5); }
    if (e.elite) { c.fillStyle = '#ff5a7a'; c.font = '900 9px Orbitron, sans-serif'; c.textAlign = 'center'; c.fillText('★ ELITE', e.x, by - 4); }
  }
}
function drawPlayer(c) {
  const p = pl, W = WEAPONS[p.weapon];
  drawShadow(c, p.x, p.y, 16);
  const blink = p.inv > 0 && p.act !== 'dodge' && p.act !== 'ult' && Math.floor(G.time * 24) % 2 === 0;
  const f = { x: p.x, y: p.y, face: p.face, pose: posePlayer(p), pal: 'hero', sc: .9, weapon: W.kind, wcol: W.col, glow: (p.act === 'attack' || p.act === 'whirl' || p.act === 'wave') ? W.col : null, time: G.time, flash: p.flash, alpha: blink ? 0.4 : (p.act === 'dodge' ? 0.7 : 1), weapon2: W.kind === 'dagger', vx: p.vx, vy: p.vy };
  if (p.act === 'ult') { c.save(); c.globalCompositeOperation = 'lighter'; const g = c.createRadialGradient(p.x, p.y - 30, 4, p.x, p.y - 30, 90); g.addColorStop(0, '#fff'); g.addColorStop(0.4, W.col + '88'); g.addColorStop(1, W.col + '00'); c.fillStyle = g; c.fillRect(p.x - 100, p.y - 130, 200, 200); c.restore(); }
  if (p.act === 'whirl') { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = W.col; c.lineWidth = 6; c.globalAlpha = 0.7; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(p.x, p.y - 28, 100 + i * 10, 34 + i * 4, 0, p.actT * 25 + i * 2, p.actT * 25 + i * 2 + 2.2); c.stroke(); } c.restore(); }
  if (p.act === 'block') { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = p.blockT < .22 ? '#fff' : '#79c8ff'; c.globalAlpha = p.blockT < .22 ? .9 : .35; c.lineWidth = 3; c.beginPath(); c.arc(p.x + p.face * 12, p.y - 30, 30, -1.2, 1.2); if (p.face < 0) { c.stroke(); } else c.stroke(); c.restore(); }
  drawFighter(c, f); p.rig = f.rig;
}
function emitPlayerTrail() {
  const p = pl; if (!p.rig || p.dead) { p.trailPrev = null; return; }
  const W = WEAPONS[p.weapon]; let on = false;
  if (p.act === 'attack') { const k = p.actT / W.combo[p.comboStep].dur; on = k > 0.2 && k < 0.72; } else if (p.act === 'whirl' || p.act === 'wave') on = true;
  if (on) { const r = p.rig, q = p.trailPrev; if (q) addQuad(q.bx, q.by, q.tx, q.ty, r.tx, r.ty, r.bx, r.by, W.col, 0.22); p.trailPrev = { bx: r.bx, by: r.by, tx: r.tx, ty: r.ty }; } else p.trailPrev = null;
}
function drawProjectiles(c, time) {
  c.save();
  for (const a of G.arrows) {
    c.save(); c.translate(a.x, a.y); c.rotate(Math.atan2(a.vy, a.vx)); c.shadowColor = a.col; c.shadowBlur = 8;
    c.fillStyle = a.col; c.fillRect(-14, -1.5, 22, 3); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(8, -4); c.lineTo(15, 0); c.lineTo(8, 4); c.fill(); c.restore();
  }
  for (const w of G.pwaves) {
    c.save(); c.translate(w.x, w.y); c.scale(w.face, 1); c.globalCompositeOperation = 'lighter';
    const g = c.createLinearGradient(-40, 0, 22, 0); g.addColorStop(0, w.col + '00'); g.addColorStop(1, '#fff');
    c.fillStyle = g; c.beginPath(); c.moveTo(-40, -6); c.quadraticCurveTo(10, -50, 26, 0); c.quadraticCurveTo(10, 50, -40, 6); c.quadraticCurveTo(-10, 0, -40, -6); c.fill(); c.restore();
  }
  for (const h of G.haz) {
    if (h.t === 'quake' || h.t === 'fire') {
      const fire = h.t === 'fire'; c.save(); c.translate(h.x, h.gy);
      if (fire) c.globalCompositeOperation = 'lighter';
      const g = c.createLinearGradient(0, 0, 0, -h.h); g.addColorStop(0, fire ? '#fff2a0' : '#caa'); g.addColorStop(0.5, fire ? '#ff8a2a' : '#8a7a8a'); g.addColorStop(1, fire ? 'rgba(255,60,20,0)' : 'rgba(120,100,120,0)');
      c.fillStyle = g; c.beginPath(); c.moveTo(-h.w / 2, 0);
      for (let i = 0; i <= 5; i++) c.lineTo(-h.w / 2 + i * h.w / 5, -h.h * (0.45 + 0.55 * Math.abs(Math.sin(time * 14 + i * 1.7))) * (i % 2 ? 1 : 0.7));
      c.lineTo(h.w / 2, 0); c.fill(); c.restore();
    } else if (h.t === 'rain') {
      if (h.warn > 0) {
        c.save(); c.globalAlpha = 0.35 + 0.35 * Math.sin(time * 24); c.strokeStyle = h.big ? '#ff8a2a' : '#ff6af0'; c.lineWidth = h.big ? 3 : 2; c.setLineDash([8, 8]);
        c.beginPath(); c.moveTo(h.x, h.gy); c.lineTo(h.x, h.gy - 340); c.stroke(); c.setLineDash([]); c.fillStyle = h.big ? 'rgba(255,120,40,.4)' : 'rgba(255,100,240,.35)';
        c.beginPath(); c.ellipse(h.x, h.gy, h.big ? 60 : 20, 7, 0, 0, TAU); c.fill(); c.restore();
      } else {
        c.save(); c.translate(h.x, h.y); c.globalCompositeOperation = 'lighter';
        if (h.big) { const g = c.createRadialGradient(0, 0, 4, 0, 0, 40); g.addColorStop(0, '#fff'); g.addColorStop(0.4, '#ff9a2a'); g.addColorStop(1, 'rgba(255,60,20,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.fill(); c.fillStyle = 'rgba(255,120,40,.6)'; c.beginPath(); c.moveTo(-18, 0); c.lineTo(0, -90); c.lineTo(18, 0); c.fill(); }
        else { c.fillStyle = '#ffb0f8'; c.fillRect(-2, -34, 4, 34); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-5, 0); c.lineTo(0, 12); c.lineTo(5, 0); c.fill(); }
        c.restore();
      }
    }
  }
  for (const k of G.pickups) {
    const bob = Math.sin(time * 5 + k.x) * 3; c.save(); c.translate(k.x, k.y + bob);
    if (k.t === 'shard') { c.rotate(Math.sin(time * 3 + k.x) * .3); c.shadowColor = '#ffd84a'; c.shadowBlur = 10; c.fillStyle = '#ffd84a'; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 0); c.lineTo(0, 9); c.lineTo(-6, 0); c.closePath(); c.fill(); c.fillStyle = '#fff6c0'; c.beginPath(); c.moveTo(0, -9); c.lineTo(2.5, 0); c.lineTo(0, 9); c.lineTo(-2, 0); c.fill(); }
    else { const col = k.t === 'health' ? '#7dffb0' : '#8fc8ff'; c.shadowColor = col; c.shadowBlur = 14; c.fillStyle = col; c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.font = '900 12px Orbitron, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k.t === 'health' ? '+' : '⚡', 0, 1); }
    c.restore();
  }
  c.restore();
}
