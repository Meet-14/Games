'use strict';
/* =====================================================================
   CORE — utilities, input, audio, save data, particles / FX
   ===================================================================== */
const TILE = 48, TAU = Math.PI * 2, DT = 1 / 120;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(rnd(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const sgn = v => (v < 0 ? -1 : 1);
const easeOut = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const $ = id => document.getElementById(id);
function hash2(x, y) {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mixHex(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}

/* ---------------- input ---------------- */
const Keys = {}, Pressed = {};
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);
addEventListener('keydown', e => {
  if (PREVENT.has(e.code)) e.preventDefault();
  if (!Keys[e.code]) Pressed[e.code] = true;
  Keys[e.code] = true;
});
addEventListener('keyup', e => { Keys[e.code] = false; });
addEventListener('blur', () => { for (const k in Keys) Keys[k] = false; });
const clearPressed = () => { for (const k in Pressed) delete Pressed[k]; };
const KB = {
  left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  jump: ['Space', 'KeyW', 'ArrowUp'], climbUp: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'],
  atk: ['KeyJ', 'KeyZ'], blk: ['KeyK', 'KeyX'], dodge: ['KeyL', 'ShiftLeft', 'ShiftRight'],
  sp1: ['KeyC'], sp2: ['KeyV'], sp3: ['KeyF'], throw: ['KeyT'], hook: ['KeyG'], pause: ['Escape', 'KeyP'],
};
const dn = a => KB[a].some(k => Keys[k]);
const pr = a => KB[a].some(k => Pressed[k]);

/* ---------------- audio (synthesised) ---------------- */
const Snd = (() => {
  let ac = null, master = null, noiseBuf = null, on = true;
  function ctx() {
    if (!on) return null;
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.45; master.connect(ac.destination);
        const n = ac.sampleRate; noiseBuf = ac.createBuffer(1, n, ac.sampleRate);
        const d = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { on = false; return null; }
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, d, type = 'square', v = 0.05, slide = 0, delay = 0) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d + 0.03);
  }
  function noise(d, v = 0.1, freq = 1200, delay = 0, q = 1) {
    const a = ctx(); if (!a) return;
    const t = a.currentTime + delay, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = noiseBuf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + d + 0.03);
  }
  return {
    unlock: ctx, get on() { return on; }, toggle() { on = !on; if (on) ctx(); return on; },
    swing: () => noise(0.13, 0.07, 2600, 0, 0.8),
    hit: () => { noise(0.1, 0.12, 900, 0, 1); tone(180, 0.1, 'square', 0.05, -100); },
    heavy: () => { noise(0.25, 0.2, 400, 0, 0.6); tone(90, 0.3, 'sawtooth', 0.09, -50); },
    jump: () => tone(380, 0.14, 'square', 0.035, 380),
    djump: () => tone(560, 0.16, 'triangle', 0.05, 520),
    land: () => noise(0.07, 0.05, 300),
    dodge: () => noise(0.18, 0.06, 1800, 0, 0.5),
    block: () => { tone(900, 0.08, 'square', 0.05); noise(0.08, 0.08, 3000); },
    parry: () => { tone(1200, 0.2, 'triangle', 0.08, 800); tone(1800, 0.25, 'triangle', 0.05, 600, 0.05); },
    hurt: () => { tone(220, 0.25, 'sawtooth', 0.07, -140); noise(0.15, 0.1, 700); },
    shard: () => tone(1100 + Math.random() * 300, 0.08, 'triangle', 0.04, 300),
    heal: () => { tone(500, 0.12, 'triangle', 0.06, 400); tone(800, 0.15, 'triangle', 0.06, 400, 0.09); },
    special: () => { tone(300, 0.5, 'sawtooth', 0.07, 600); noise(0.4, 0.12, 1500, 0, 0.4); },
    wave: () => { tone(700, 0.3, 'sawtooth', 0.06, -450); noise(0.25, 0.08, 2200); },
    nova: () => { tone(80, 0.9, 'sawtooth', 0.12, -40); noise(0.8, 0.22, 300, 0.05, 0.4); },
    flag: () => { [520, 660, 880].forEach((f, i) => tone(f, 0.2, 'triangle', 0.06, 0, i * 0.1)); },
    die: () => { tone(300, 0.7, 'sawtooth', 0.09, -250); noise(0.5, 0.15, 500); },
    boss: () => { tone(60, 1.2, 'sawtooth', 0.12, 40); tone(90, 1.2, 'square', 0.06, -20, 0.1); },
    win: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, 0, i * 0.13)); },
    boom: () => { noise(0.5, 0.25, 250, 0, 0.5); tone(70, 0.5, 'sawtooth', 0.1, -30); },
    shoot: () => tone(900, 0.1, 'square', 0.03, -500),
    ui: () => tone(660, 0.06, 'square', 0.03),
  };
})();

/* ---------------- save data ---------------- */
const SAVE_KEY = 'shadowblade_save_v1';
function defSave() { return { completed: 0, shards: 0, up: { hp: 0, atk: 0, spd: 0, eng: 0, grd: 0 }, weapon: 0, bossBeaten: {}, best: 0, skill: 0, rough: 0, rest: false, pk: {}, perks: 0, wm: {} }; }
/* progress is stored in a browser cookie (1 year), mirrored to localStorage as a fallback
   (Chrome blocks cookies on file:// pages, so the fallback keeps saving working there) */
function readCookie() {
  try { const m = document.cookie.split('; ').find(r => r.startsWith(SAVE_KEY + '=')); return m ? JSON.parse(decodeURIComponent(m.slice(SAVE_KEY.length + 1))) : null; } catch (e) { return null; }
}
function writeCookie(obj) {
  try { document.cookie = `${SAVE_KEY}=${encodeURIComponent(JSON.stringify(obj))}; max-age=31536000; path=/; SameSite=Lax`; } catch (e) {}
}
let save = (() => {
  let s = readCookie();
  if (!s) { try { s = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch (e) { s = null; } }
  if (s && s.up) { const r = Object.assign(defSave(), s, { up: Object.assign(defSave().up, s.up) }); r.skill = Math.max(-1, Math.min(2.5, r.skill || 0)); return r; }
  return defSave();
})();
const persist = () => { writeCookie(save); try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} };

/* ---------------- particles & FX ---------------- */
const FX = { parts: [], rings: [], texts: [], quads: [], shake: 0, hitStop: 0, flash: 0, flashCol: '#ff2e55' };
function addP(x, y, vx, vy, life, size, col, o) {
  if (FX.parts.length > 900) FX.parts.shift();
  FX.parts.push({ x, y, vx, vy, life, max: life, size, col, g: o && o.g != null ? o.g : 0, drag: o && o.drag || 0, add: !!(o && o.add), line: !!(o && o.line) });
}
function burst(x, y, col, n, spd = 300, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = o.dir != null ? o.dir + rnd(-(o.spread || 0.8), o.spread || 0.8) : rnd(0, TAU), v = rnd(spd * 0.2, spd);
    addP(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(0.25, o.life || 0.6), rnd(1.5, o.size || 4), col, { g: o.g != null ? o.g : 600, drag: 1.5, add: o.add !== false, line: !!o.line });
  }
}
function dust(x, y, n = 6, dir = 0) {
  for (let i = 0; i < n; i++) addP(x + rnd(-8, 8), y - 2, rnd(-60, 60) + dir * 40, rnd(-50, -10), rnd(0.25, 0.5), rnd(3, 6), 'rgba(220,210,200,.5)', { g: -20, drag: 3 });
}
function addRing(x, y, r1, col, life = 0.4, w = 3) { FX.rings.push({ x, y, r: 4, r1, col, life, max: life, w }); }
function addText(x, y, s, col = '#fff', size = 16) { FX.texts.push({ x, y, s, col, size, life: 0.9, max: 0.9 }); }
function shakeCam(a) { FX.shake = Math.max(FX.shake, a); }
function hitStop(t) { FX.hitStop = Math.max(FX.hitStop, t); }
function addQuad(ax, ay, bx, by, cx, cy, dx, dy, col, life = 0.22) { FX.quads.push({ p: [ax, ay, bx, by, cx, cy, dx, dy], col, life, max: life }); }

function updateFX(dt) {
  for (let i = FX.parts.length - 1; i >= 0; i--) {
    const p = FX.parts[i]; p.life -= dt;
    if (p.life <= 0) { FX.parts.splice(i, 1); continue; }
    p.vy += p.g * dt; const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  for (let i = FX.rings.length - 1; i >= 0; i--) { const r = FX.rings[i]; r.life -= dt; r.r += (r.r1 - r.r) * Math.min(1, dt * 9); if (r.life <= 0) FX.rings.splice(i, 1); }
  for (let i = FX.texts.length - 1; i >= 0; i--) { const t = FX.texts[i]; t.life -= dt; t.y -= 38 * dt; if (t.life <= 0) FX.texts.splice(i, 1); }
  for (let i = FX.quads.length - 1; i >= 0; i--) { const q = FX.quads[i]; q.life -= dt; if (q.life <= 0) FX.quads.splice(i, 1); }
  FX.shake = Math.max(0, FX.shake - dt * 40);
  FX.flash = Math.max(0, FX.flash - dt * 2.5);
}
function drawFX(c) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const q of FX.quads) {
    c.globalAlpha = clamp(q.life / q.max, 0, 1) * 0.85; c.fillStyle = q.col;
    const p = q.p; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(p[2], p[3]); c.lineTo(p[4], p[5]); c.lineTo(p[6], p[7]); c.closePath(); c.fill();
  }
  for (const r of FX.rings) {
    c.globalAlpha = clamp(r.life / r.max, 0, 1); c.strokeStyle = r.col; c.lineWidth = r.w * (r.life / r.max + 0.3);
    c.beginPath(); c.arc(r.x, r.y, r.r, 0, TAU); c.stroke();
  }
  for (const p of FX.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    c.globalAlpha = a;
    if (!p.add) c.globalCompositeOperation = 'source-over'; else c.globalCompositeOperation = 'lighter';
    c.fillStyle = p.col;
    if (p.line) { c.strokeStyle = p.col; c.lineWidth = Math.max(1, p.size * 0.5); c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); c.stroke(); }
    else { const s = p.size * (0.4 + 0.6 * a); c.fillRect(p.x - s / 2, p.y - s / 2, s, s); }
  }
  c.restore();
  c.save(); c.textAlign = 'center';
  for (const t of FX.texts) {
    const a = clamp(t.life / t.max * 1.6, 0, 1), sc = 1 + Math.max(0, t.life / t.max - 0.7) * 1.4;
    c.globalAlpha = a; c.font = `900 ${t.size * sc}px Orbitron, sans-serif`;
    c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,.7)'; c.strokeText(t.s, t.x, t.y); c.fillStyle = t.col; c.fillText(t.s, t.x, t.y);
  }
  c.restore();
}
function clearFX() { FX.parts.length = 0; FX.rings.length = 0; FX.texts.length = 0; FX.quads.length = 0; FX.shake = 0; FX.hitStop = 0; FX.flash = 0; }

/* ---------------- mouse: left click = attack, right click = block (hold) ---------------- */
(function () {
  const ignore = e => e.pointerType !== 'mouse' || e.target.closest('button,.ov,#touch,a');
  const set = (code, v) => { if (v && !Keys[code]) Pressed[code] = true; Keys[code] = v; };
  addEventListener('pointerdown', e => {
    if (ignore(e)) return; Snd.unlock();
    if (e.button === 0) set('KeyJ', true); else if (e.button === 2) set('KeyK', true);
  });
  addEventListener('pointerup', e => {
    if (e.pointerType !== 'mouse') return;
    if (e.button === 0) set('KeyJ', false); else if (e.button === 2) set('KeyK', false);
  });
  addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('blur', () => { Keys.KeyJ = Keys.KeyK = false; });
})();
