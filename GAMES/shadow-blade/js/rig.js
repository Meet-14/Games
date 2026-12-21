'use strict';
/* =====================================================================
   RIG — weapon data, articulated sprite rig (procedural skeletal animation),
   weapon shapes and per-state poses
   ===================================================================== */
const WEAPONS = [
  { id: 'katana', name: 'Katana', icon: '🗡️', unlock: 0, dmg: 12, reach: 76, kind: 'katana', col: '#8fe9ff', lunge: 150, kb: 170, eg: 1, stun: .28, desc: 'Fast and balanced',
    combo: [{ dur: .30, from: -2.3, to: 1.0, m: 1 }, { dur: .30, from: 1.3, to: -1.7, m: 1 }, { dur: .46, from: -2.8, to: 1.5, m: 1.9, fin: 1 }] },
  { id: 'sword', name: 'Broadsword', icon: '⚔️', unlock: 2, dmg: 22, reach: 94, kind: 'sword', col: '#ffd27a', lunge: 110, kb: 330, eg: 1.1, stun: .4, desc: 'Heavy, wide arcs',
    combo: [{ dur: .42, from: -2.6, to: 1.2, m: 1 }, { dur: .42, from: 1.5, to: -1.8, m: 1 }, { dur: .62, from: -3.0, to: 1.7, m: 2, fin: 1 }] },
  { id: 'daggers', name: 'Twin Daggers', icon: '🔪', unlock: 4, dmg: 8, reach: 56, kind: 'dagger', col: '#c58bff', lunge: 210, kb: 90, eg: 1.6, stun: .18, desc: 'Blazing speed, builds energy',
    combo: [{ dur: .18, from: -1.6, to: 1.4, m: 1 }, { dur: .18, from: 1.6, to: -1.2, m: 1 }, { dur: .30, from: -2.4, to: 1.6, m: 1.8, fin: 1 }] },
  { id: 'spear', name: 'Dragon Spear', icon: '🔱', unlock: 6, dmg: 17, reach: 132, kind: 'spear', col: '#7dffb0', lunge: 60, kb: 260, eg: 1, stun: .3, desc: 'Long-reach thrusts',
    combo: [{ dur: .34, from: 1.5, to: 1.5, m: 1, thrust: 1 }, { dur: .34, from: 1.5, to: 1.5, m: 1, thrust: 1 }, { dur: .5, from: 1.5, to: 1.5, m: 2, thrust: 1, fin: 1 }] },
  { id: 'axe', name: 'Titan Axe', icon: '🪓', unlock: 8, dmg: 36, reach: 92, kind: 'axe', col: '#ff8a4d', lunge: 90, kb: 480, eg: 1.2, stun: .55, desc: 'Crushing power',
    combo: [{ dur: .52, from: -2.9, to: 1.3, m: 1 }, { dur: .52, from: -2.9, to: 1.3, m: 1.1 }, { dur: .78, from: -3.1, to: 1.6, m: 2.3, fin: 1 }] },
];
const WLEN = { staff: 70, katana: 64, sword: 70, dagger: 32, spear: 98, axe: 78, bow: 0, greatsword: 112, bossaxe: 125 };

const PAL = {
  hero: { skin: '#f1c9a5', cloth: '#3a5ca8', cloth2: '#22346c', accent: '#22d3ee', boot: '#141c3a', helm: 'hood', hc: '#2c4584', eye: '#aaffff' },
  red: { skin: '#e8b894', cloth: '#8c2a2a', cloth2: '#561818', accent: '#ffb703', boot: '#2b1010', helm: 'helm', hc: '#9a9aa8', eye: '#ffee77' },
  archer: { skin: '#e2b48e', cloth: '#2f6a3a', cloth2: '#1d4426', accent: '#d7f06a', boot: '#2a1c10', helm: 'hood', hc: '#2a5a32', eye: '#fff' },
  axe: { skin: '#d9a07c', cloth: '#9a5a1e', cloth2: '#643a10', accent: '#ffcf6b', boot: '#2b1a0c', helm: 'horn', hc: '#6a6a74', eye: '#ff8a3a' },
  spear: { skin: '#e8c0a0', cloth: '#2a5a8a', cloth2: '#183858', accent: '#7fd8ff', boot: '#10202e', helm: 'helm', hc: '#b8c8d8', eye: '#fff' },
  shield: { skin: '#d8b090', cloth: '#5a5e70', cloth2: '#363a48', accent: '#c8d2ff', boot: '#1a1c24', helm: 'helm', hc: '#8a90a8', eye: '#9cf' },
  assassin: { skin: '#cba88c', cloth: '#33204a', cloth2: '#1a102a', accent: '#c58bff', boot: '#0c0614', helm: 'mask', hc: '#33204a', eye: '#ff4ad8' },
  iron: { skin: '#caa890', cloth: '#58606c', cloth2: '#343a44', accent: '#ff9a3c', boot: '#1a1c22', helm: 'horn', hc: '#7c8492', eye: '#ff5a2a', cape: '#8a1c1c' },
  shade: { skin: '#e0c0d8', cloth: '#2a1840', cloth2: '#160a26', accent: '#ff4ad8', boot: '#0c0614', helm: 'crown', hc: '#2a1840', eye: '#ff4ad8', cape: '#4a1a6a' },
  titan: { skin: '#d08a6a', cloth: '#6a2418', cloth2: '#3a120c', accent: '#ffb347', boot: '#1a0a06', helm: 'titan', hc: '#4a2018', eye: '#ffee55', cape: '#aa3010' },
};
const FLASH = { skin: '#fff', cloth: '#fff', cloth2: '#ddd', accent: '#fff', boot: '#eee', hc: '#fff', eye: '#fff' };

function swingAngle(st, p) {
  const d = st.from < st.to ? -1 : 1;
  if (p < 0.25) return st.from + d * 0.35 * easeOut(p / 0.25);
  if (p < 0.6) return lerp(st.from + d * 0.35, st.to, easeOut((p - 0.25) / 0.35));
  return st.to;
}

/* ---------------- weapon shapes (local +x = along weapon) ---------------- */
function drawWeaponShape(c, kind, col, glow, pull) {
  c.save();
  if (glow) { c.shadowColor = glow; c.shadowBlur = 10; }
  switch (kind) {
    case 'katana': {
      c.fillStyle = '#2b2b36'; c.fillRect(-8, -2, 16, 4);
      c.fillStyle = '#caa24a'; c.fillRect(8, -5, 3, 10);
      const g = c.createLinearGradient(10, 0, 64, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, col);
      c.fillStyle = g; c.beginPath(); c.moveTo(11, -2.5); c.lineTo(52, -3); c.quadraticCurveTo(64, -4, 66, -10); c.quadraticCurveTo(60, 0, 52, 1.5); c.lineTo(11, 2.5); c.closePath(); c.fill();
      break;
    }
    case 'sword': case 'greatsword': {
      const k = kind === 'greatsword' ? 1.6 : 1;
      c.fillStyle = '#3a2a1c'; c.fillRect(-8 * k, -2.5 * k, 16 * k, 5 * k);
      c.fillStyle = '#d4af37'; c.fillRect(8 * k, -9 * k, 4 * k, 18 * k);
      const g = c.createLinearGradient(12 * k, 0, 70 * k, 0); g.addColorStop(0, '#f4f6ff'); g.addColorStop(1, col);
      c.fillStyle = g; c.beginPath(); c.moveTo(12 * k, -5 * k); c.lineTo(62 * k, -5 * k); c.lineTo(72 * k, 0); c.lineTo(62 * k, 5 * k); c.lineTo(12 * k, 5 * k); c.closePath(); c.fill();
      c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(14 * k, -0.8, 46 * k, 1.6);
      break;
    }
    case 'dagger': {
      c.fillStyle = '#2b2b36'; c.fillRect(-5, -2, 10, 4);
      c.fillStyle = '#caa24a'; c.fillRect(5, -4, 2.5, 8);
      const g = c.createLinearGradient(8, 0, 32, 0); g.addColorStop(0, '#fff'); g.addColorStop(1, col);
      c.fillStyle = g; c.beginPath(); c.moveTo(8, -3); c.lineTo(26, -3); c.lineTo(34, 0); c.lineTo(26, 3); c.lineTo(8, 3); c.closePath(); c.fill();
      break;
    }
    case 'spear': {
      c.fillStyle = '#6a4a30'; c.fillRect(-26, -1.8, 104, 3.6);
      c.fillStyle = col; c.beginPath(); c.moveTo(76, -6); c.lineTo(100, 0); c.lineTo(76, 6); c.lineTo(81, 0); c.closePath(); c.fill();
      c.fillStyle = '#e04848'; c.beginPath(); c.arc(73, 0, 5, 0, TAU); c.fill();
      break;
    }
    case 'axe': case 'bossaxe': {
      const k = kind === 'bossaxe' ? 1.65 : 1;
      c.fillStyle = '#5a3c26'; c.fillRect(-10 * k, -2.2 * k, 68 * k, 4.4 * k);
      const g = c.createLinearGradient(44 * k, 0, 80 * k, 0); g.addColorStop(0, '#9aa2b4'); g.addColorStop(1, col);
      c.fillStyle = g; c.beginPath(); c.moveTo(46 * k, 0); c.quadraticCurveTo(48 * k, -30 * k, 80 * k, -22 * k); c.quadraticCurveTo(68 * k, -6 * k, 80 * k, 12 * k); c.quadraticCurveTo(50 * k, 16 * k, 46 * k, 0); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(80 * k, -22 * k); c.quadraticCurveTo(68 * k, -6 * k, 80 * k, 12 * k); c.stroke();
      break;
    }
    case 'staff': {
      c.strokeStyle = '#6a4a30'; c.lineWidth = 3.4; c.lineCap = 'round'; c.beginPath(); c.moveTo(-22, 0); c.lineTo(58, 0); c.stroke();
      c.strokeStyle = '#caa24a'; c.lineWidth = 2; c.beginPath(); c.arc(64, 0, 9, 0.9, TAU - 0.9); c.stroke();
      const g = c.createRadialGradient(64, 0, 1, 64, 0, 9); g.addColorStop(0, '#fff'); g.addColorStop(1, col); c.fillStyle = g; c.beginPath(); c.arc(64, 0, 6, 0, TAU); c.fill();
      break;
    }
    case 'bow': {
      c.strokeStyle = '#7a5230'; c.lineWidth = 3.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, -24); c.quadraticCurveTo(16, 0, 0, 24); c.stroke();
      c.strokeStyle = '#e8e8f0'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, -24); c.lineTo(-(pull || 0) * 14, 0); c.lineTo(0, 24); c.stroke();
      if (pull > 0.1) { c.strokeStyle = '#d8d0b0'; c.lineWidth = 2; c.beginPath(); c.moveTo(-pull * 14, 0); c.lineTo(26, 0); c.stroke(); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(26, -3); c.lineTo(34, 0); c.lineTo(26, 3); c.fill(); }
      break;
    }
  }
  c.restore();
}
function drawShield(c, x, y, col, face) {
  c.save(); c.translate(x, y); c.fillStyle = '#2c3040'; c.strokeStyle = col; c.lineWidth = 3;
  c.beginPath(); c.moveTo(face * 4, -20); c.lineTo(face * 18, -12); c.lineTo(face * 16, 10); c.lineTo(face * 4, 22); c.lineTo(face * -6, 10); c.lineTo(face * -6, -12); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(face * 5, 0, 4, 0, TAU); c.fill(); c.restore();
}

/* ---------------- the humanoid rig ---------------- */
function limb(c, pts, w, col) {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke();
}
function P0() { return { lean: 0, lift: 0, lf: .12, lk: .1, lb: -.14, lkb: .1, afs: .25, afe: .6, abs: -.25, abe: .5, wa: null, rot: 0, dy: 0, head: 0, thrust: 0, pull: 0 }; }

/* f: {x,y(feet),face,pose,pal,sc,weapon,time,flash,alpha,shield,weapon2,glow,boss} -> sets f.rig = world hand/tip */
function drawFighter(c, f) {
  const p = f.pose, face = f.face, s = f.sc || 1, time = f.time || 0;
  const pal = f.flash > 0 ? Object.assign({}, PAL[f.pal], FLASH) : PAL[f.pal];
  const lp = (x, y, len, a) => [x + Math.sin(a) * len * face, y + Math.cos(a) * len];
  c.save(); c.translate(f.x, f.y); c.scale(s, s);
  if (f.alpha != null) c.globalAlpha = f.alpha;
  // hip height: plant lowest foot on y = 0
  const legExt = (a1, k) => 13 * Math.cos(a1) + 13 * Math.cos(a1 - k);
  const hipY = -Math.max(legExt(p.lf, p.lk), legExt(p.lb, p.lkb)) - (p.lift || 0);
  if (p.dy) c.translate(0, p.dy);
  if (p.rot) { c.translate(0, hipY + 6); c.rotate(p.rot * face); c.translate(0, -(hipY + 6)); }
  const hip = [0, hipY];
  const tA = Math.PI - p.lean, sh = lp(hip[0], hip[1], 19, tA);
  const hd = lp(sh[0], sh[1], 10, Math.PI - p.lean * 1.1 + p.head);
  const k1 = lp(hip[0], hip[1], 13, p.lf), k2 = lp(k1[0], k1[1], 13, p.lf - p.lk);
  const b1 = lp(hip[0], hip[1], 13, p.lb), b2 = lp(b1[0], b1[1], 13, p.lb - p.lkb);
  const e1 = lp(sh[0], sh[1], 12, p.afs), h1 = lp(e1[0], e1[1], 12, p.afs + p.afe);
  const e2 = lp(sh[0], sh[1], 12, p.abs), h2 = lp(e2[0], e2[1], 12, p.abs + p.abe);
  if (p.thrust) { h1[0] += face * p.thrust * 16; e1[0] += face * p.thrust * 8; }

  // back arm (+ shield)
  limb(c, [sh, e2, h2], 5, pal.cloth2);
  if (f.shield) drawShield(c, h2[0] + face * 6, h2[1], pal.accent, face);
  else if (f.weapon === 'dagger' && f.weapon2) { c.save(); c.translate(h2[0], h2[1]); c.rotate(Math.atan2(Math.cos(p.abs + p.abe + .4), Math.sin(p.abs + p.abe + .4) * face)); c.scale(1, face); drawWeaponShape(c, 'dagger', f.wcol || '#fff', null, 0); c.restore(); }
  // back leg
  limb(c, [hip, b1, b2], 6, pal.cloth2); limb(c, [b2, [b2[0] + face * 5, b2[1]]], 5, pal.boot);
  // cape / scarf
  const capeCol = pal.cape || pal.accent, cl = pal.cape ? 20 : 8, wid = pal.cape ? 7 : 3.5;
  c.strokeStyle = capeCol; c.lineCap = 'round'; c.lineJoin = 'round';
  const seg = pal.cape ? 5 : 5;
  let px = sh[0] - face * 2, py = sh[1] + 1;
  const air = (p.lean < 0 ? 0 : 1);
  for (let i = 1; i <= seg; i++) {
    const nx = px - face * (cl / seg) * (1 + Math.abs(f.vx || 0) * 0.002) , ny = py + Math.sin(time * 9 - i * 0.9) * 2.5 * (i / seg) + (cl / seg) * 0.35 + (f.vy || 0) * -0.004;
    c.lineWidth = wid * (1.2 - i / (seg + 1)); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke(); px = nx; py = ny;
  }
  // torso
  limb(c, [hip, sh], 12, pal.cloth);
  limb(c, [lp(hip[0], hip[1], 5, tA), lp(hip[0], hip[1], 7, tA)], 13, pal.accent);
  const ch = lp(hip[0], hip[1], 14, tA); limb(c, [ch, lp(ch[0], ch[1], 3, tA)], 9, pal.cloth2);
  if (f.boss) { limb(c, [sh, lp(sh[0], sh[1], 1, tA)], 17, pal.hc); }
  // front leg
  limb(c, [hip, k1, k2], 6.5, pal.cloth); limb(c, [k2, [k2[0] + face * 6, k2[1]]], 5.5, pal.boot);
  // head
  c.fillStyle = pal.skin; c.beginPath(); c.arc(hd[0], hd[1], 7.2, 0, TAU); c.fill();
  const hc = pal.hc;
  c.fillStyle = hc;
  const ex = hd[0] + face * 3.5, ey = hd[1] - 0.5;
  switch (pal.helm) {
    case 'hood': c.beginPath(); c.arc(hd[0], hd[1], 8, 0, TAU); c.fill(); c.fillStyle = pal.skin; c.fillRect(face > 0 ? hd[0] + 0.5 : hd[0] - 7.5, hd[1] - 3.5, 7, 5.5); break;
    case 'mask': c.beginPath(); c.arc(hd[0], hd[1], 8, 0, TAU); c.fill(); c.fillStyle = pal.skin; c.fillRect(ex - 3, ey - 2, 7 * face, 4); break;
    case 'helm': case 'horn': case 'titan': case 'crown':
      c.beginPath(); c.arc(hd[0], hd[1] - 1, 8.2, Math.PI, TAU); c.fill(); c.fillRect(hd[0] - 8.2, hd[1] - 1, 16.4, 3);
      if (pal.helm === 'horn' || pal.helm === 'titan') { c.fillStyle = pal.helm === 'titan' ? pal.accent : '#e6e0d0'; for (const sd of [-1, 1]) { c.beginPath(); c.moveTo(hd[0] + sd * 7, hd[1] - 4); c.quadraticCurveTo(hd[0] + sd * 15, hd[1] - 8, hd[0] + sd * 12, hd[1] - 18 * (pal.helm === 'titan' ? 1.4 : 1)); c.quadraticCurveTo(hd[0] + sd * 9, hd[1] - 9, hd[0] + sd * 5, hd[1] - 6); c.fill(); } }
      if (pal.helm === 'crown') { c.fillStyle = pal.accent; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(hd[0] + i * 3.5 - 2, hd[1] - 7); c.lineTo(hd[0] + i * 3.5, hd[1] - 14 - (i === 0 ? 4 : 0)); c.lineTo(hd[0] + i * 3.5 + 2, hd[1] - 7); c.fill(); } }
      break;
  }
  // eyes (glow)
  c.fillStyle = pal.eye; if (f.alpha == null || f.alpha > .3) { c.shadowColor = pal.eye; c.shadowBlur = f.boss ? 10 : 5; }
  c.fillRect(ex - 1 * face - (face < 0 ? 3 : 0), ey - 1, 3.2, 2); c.shadowBlur = 0;
  // headband tails for hero
  if (f.pal === 'hero') { c.strokeStyle = pal.accent; c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(hd[0] - face * 6, hd[1] - 2); c.lineTo(hd[0] - face * 14, hd[1] - 1 + Math.sin(time * 12) * 3); c.moveTo(hd[0] - face * 6, hd[1] - 2); c.lineTo(hd[0] - face * 13, hd[1] + 3 + Math.sin(time * 12 + 1) * 3); c.stroke(); }
  // front arm + weapon
  limb(c, [sh, e1, h1], 5.5, pal.cloth); c.fillStyle = pal.skin; c.beginPath(); c.arc(h1[0], h1[1], 3, 0, TAU); c.fill();
  const wa = p.wa != null ? p.wa : p.afs + p.afe + 0.45;
  const wdx = Math.sin(wa) * face, wdy = Math.cos(wa);
  if (f.weapon) {
    c.save(); c.translate(h1[0], h1[1]);
    c.rotate(Math.atan2(wdy, wdx)); c.scale(1, face);
    drawWeaponShape(c, f.weapon, f.wcol || '#cfe', f.glow, p.pull);
    c.restore();
  }
  c.restore();
  // world-space rig output (ignores body rotation): hand + tip + base
  const len = WLEN[f.weapon] || 0;
  f.rig = { hx: f.x + h1[0] * s, hy: f.y + h1[1] * s, tx: f.x + (h1[0] + wdx * len) * s, ty: f.y + (h1[1] + wdy * len) * s, bx: f.x + (h1[0] + wdx * len * 0.35) * s, by: f.y + (h1[1] + wdy * len * 0.35) * s, hdx: f.x + hd[0] * s, hdy: f.y + hd[1] * s };
}

/* ---------------- poses ---------------- */
function poseRun(t, k) {
  const p = P0(), ph = t * 13 * k, s = Math.sin(ph), co = Math.cos(ph);
  p.lean = .2; p.lf = s * .95; p.lk = Math.max(0, co) * 1.15 + .1; p.lb = -s * .95; p.lkb = Math.max(0, -co) * 1.15 + .1;
  p.afs = -s * .9; p.afe = .9; p.abs = s * .9; p.abe = .9; return p;
}
function posePlayer(p) {
  const t = p.animT; let o = P0();
  switch (p.anim) {
    case 'run': o = poseRun(t, Math.max(.6, Math.abs(p.vx) / 300)); o.wa = o.afs + o.afe + .8; break;
    case 'jump': o.lean = .12; o.lf = .8; o.lk = 1.2; o.lb = -.3; o.lkb = 1; o.afs = 2.4; o.afe = .2; o.abs = -2.1; o.abe = .2; break;
    case 'fall': o.lean = .05; o.lf = .5; o.lk = .2; o.lb = -.5; o.lkb = .2; o.afs = 2 + Math.sin(t * 10) * .15; o.afe = .3; o.abs = -1.8; o.abe = .3; break;
    case 'djump': { const pr = clamp(p.djT / .42, 0, 1); o.rot = pr * TAU; o.lean = .5; o.lf = 1.3; o.lk = 1.7; o.lb = .9; o.lkb = 1.8; o.afs = 1; o.afe = 1.7; o.abs = .7; o.abe = 1.6; o.lift = 6; break; }
    case 'slide': o.lean = -1.3; o.lf = 1.45; o.lk = .1; o.lb = 1.25; o.lkb = .25; o.afs = -1.9; o.afe = .2; o.abs = -2.1; o.abe = .1; o.wa = -1.2; break;
    case 'wall': o.lean = .15; o.afs = 2.8; o.afe = .1; o.abs = 2.4; o.abe = .3; o.lf = .7; o.lk = 1; o.lb = .3; o.lkb = .9; break;
    case 'climb': { const s = Math.sin(p.climbT * 9); o.lean = .1; o.afs = 2.5 + s * .45; o.afe = .1; o.abs = 2.5 - s * .45; o.abe = .1; o.lf = .6 + s * .4; o.lk = 1; o.lb = .5 - s * .4; o.lkb = 1; break; }
    case 'attack': {
      const W = WEAPONS[p.weapon], st = W.combo[p.comboStep], pr = clamp(p.actT / st.dur, 0, 1);
      o.lf = .9; o.lk = .45; o.lb = -.8; o.lkb = .3;
      if (st.thrust) { const th = pr < .25 ? -.5 * easeOut(pr / .25) : lerp(-.5, 1, easeOut((pr - .25) / .3)); o.thrust = th; o.wa = 1.45; o.afs = 1.25; o.afe = .2; o.abs = .9; o.abe = .6; o.lean = .2 + th * .12; }
      else { const a = swingAngle(st, pr); o.wa = a; o.afs = a * .85; o.afe = a * .15; o.abs = a * .3 - .3; o.abe = .6; o.lean = .08 + (pr > .25 && pr < .7 ? .22 : 0); }
      if (!p.onGround) { o.lf = .5; o.lk = .8; o.lb = -.2; o.lkb = .9; }
      break;
    }
    case 'block': o.lean = .12; o.lf = .55; o.lk = .7; o.lb = -.35; o.lkb = .5; o.afs = 1.3; o.afe = 1.3; o.wa = 2.7; o.abs = 1; o.abe = 1.4; break;
    case 'dodge': { const pr = clamp(p.actT / .36, 0, 1); o.rot = easeOut(pr) * TAU; o.lean = .6; o.lf = 1.4; o.lk = 1.8; o.lb = 1.0; o.lkb = 1.9; o.afs = 1; o.afe = 1.8; o.abs = .8; o.abe = 1.8; o.lift = 4; break; }
    case 'hurt': o.lean = -.35; o.afs = -1; o.afe = .3; o.abs = 1.6; o.abe = .3; o.lf = .4; o.lb = -.4; o.wa = -1.4; break;
    case 'dead': { const pr = clamp(p.deadT / .55, 0, 1); o.rot = -easeOut(pr) * 1.45; o.dy = easeOut(pr) * 16; o.afs = -1.5; o.afe = .2; o.abs = 1.2; o.abe = .2; o.lf = .5; o.lb = -.2; o.wa = 1.8; break; }
    case 'whirl': o.lean = .1; o.lf = .7; o.lk = .6; o.lb = -.7; o.lkb = .6; o.afs = 1.57; o.afe = 0; o.abs = 1.4; o.abe = .1; o.wa = p.actT * 28; break;
    case 'wave': { const pr = clamp(p.actT / .32, 0, 1); o.lean = .25; o.lf = .9; o.lk = .4; o.lb = -.8; o.lkb = .3; const a = lerp(-2.6, 1.3, easeOut(pr)); o.wa = a; o.afs = a * .85; o.afe = a * .15; o.abs = .5; o.abe = .6; break; }
    case 'ult': { const rising = p.ultStage === 0; o.afs = rising ? 2.9 : 0.2; o.afe = 0; o.abs = rising ? 2.7 : -.2; o.abe = .1; o.wa = rising ? 3.1 : .05; o.lf = rising ? .3 : .2; o.lk = .2; o.lb = rising ? -.3 : -.1; o.lean = rising ? -.1 : .1; break; }
    default: { const b = Math.sin(t * 2.6); o.lean = .03 + b * .015; o.afs = .22 + b * .05; o.abs = -.2 - b * .05; o.lf = .14; o.lb = -.12; o.lift = -b * .6; }
  }
  return o;
}
