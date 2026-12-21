'use strict';
/* =====================================================================
   DIRECTOR — the game manages itself:
   • endless difficulty curves (no level cap)
   • adaptive skill rating (reads how you played and raises / eases the threat)
   • procedurally generated perks offered after every level
   ===================================================================== */
const pk = k => (save.pk && save.pk[k]) || 0;

const PERKS = [
  { k: 'hp', name: 'Vital Surge', icon: '❤️', base: 8, fmt: v => `+${v}% max health` },
  { k: 'atk', name: 'Razor Edge', icon: '⚔️', base: 6, fmt: v => `+${v}% damage` },
  { k: 'spd', name: 'Wind Step', icon: '💨', base: 3, fmt: v => `+${v}% move speed` },
  { k: 'eng', name: 'Soul Well', icon: '⚡', base: 8, fmt: v => `+${v}% energy gain` },
  { k: 'crit', name: 'Keen Eye', icon: '🎯', base: 3, fmt: v => `+${v}% crit chance` },
  { k: 'life', name: 'Blood Thirst', icon: '🩸', base: 1.2, fmt: v => `heal ${v}% of damage dealt` },
  { k: 'guard', name: 'Stone Skin', icon: '🛡️', base: 3, fmt: v => `-${v}% damage taken` },
  { k: 'shard', name: 'Treasure Sense', icon: '◆', base: 10, fmt: v => `+${v}% shards` },
  { k: 'dodge', name: 'Shadow Step', icon: '🌀', base: 5, fmt: v => `-${v}% dodge cooldown` },
  { k: 'maxEn', name: 'Deep Reserve', icon: '🔋', base: 8, fmt: v => `+${v} max energy` },
];
const RARITY = [
  { id: 'common', name: 'COMMON', m: 1, w: 60 },
  { id: 'rare', name: 'RARE', m: 1.8, w: 28 },
  { id: 'epic', name: 'EPIC', m: 3, w: 10 },
  { id: 'legendary', name: 'LEGENDARY', m: 5, w: 2 },
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = n => (n <= 10 ? ROMAN[n - 1] : String(n));

const Dir = {
  skill: () => save.skill || 0,
  /* enemy health coefficient: steep to level 24, then a gentler endless slope */
  coef: n => (n <= 24 ? 0.12 * (n - 1) : 2.76 + 0.07 * (n - 24)),
  dcoef: n => Math.min(3, n <= 24 ? 0.07 * (n - 1) : 1.61 + 0.03 * (n - 24)),
  hpMul: n => (1 + Dir.coef(n)) * (1 + 0.08 * Dir.skill()),
  dmgMul: n => (1 + Dir.dcoef(n)) * (1 + 0.05 * Dir.skill()),
  tempo: n => clamp(1 - 0.006 * (n - 1), 0.6, 1),              // deeper = enemies telegraph & recover faster
  speedMul: n => 1 + Math.min(0.4, Math.max(0, n - 24) * 0.005),
  eliteChance: n => clamp((n - 10) * 0.015 + Dir.skill() * 0.03, 0, 0.45),
  countBonus: () => Math.round(Dir.skill() / 1.5),
  healDrop: () => clamp(0.16 - Dir.skill() * 0.03, 0.06, 0.34), // struggling = more healing drops
  len: n => 66 + Math.min(n, 40) * 5,
  flatMax: n => Math.min(4 + Math.floor(n / 20), 7),
  arenaMax: n => Math.min(8 + Math.floor(n / 15), 12),
  threat: n => (Dir.hpMul(n) + Dir.dmgMul(n)) / 2,

  /* after each level: read the run and nudge the skill rating (-3 … +3) */
  review({ n, deaths, dmg, maxHp, time }) {
    let p = 0;
    if (deaths === 0) p += 1; else p -= Math.min(2, deaths - 0.5);
    const ratio = dmg / Math.max(1, maxHp);
    if (ratio < 0.4) p += 0.5; else if (ratio > 1.5) p -= 0.5;
    const expected = (Dir.len(n) / 300) * 2.2 * 1.8;
    if (time < expected) p += 0.3; else if (time > expected * 2.5) p -= 0.3;
    const before = Dir.skill();
    const after = Math.round(clamp((before + p * 0.35) * 0.97, -3, 3) * 100) / 100;
    save.skill = after; persist();
    const d = after - before;
    return { delta: d, msg: d > 0.05 ? '▲ Director raises the threat' : d < -0.05 ? '▼ Director eases off' : '● Director holds steady' };
  },

  /* generate 3 distinct perk offers whose power scales with depth */
  genPerks(n) {
    const keys = PERKS.slice().sort(() => Math.random() - 0.5).slice(0, 3), out = [];
    for (const def of keys) {
      const ws = RARITY.map((r, i) => Math.max(5, r.w + (i === 0 ? -n * 0.3 : i === 1 ? n * 0.05 : i === 2 ? n * 0.15 : n * 0.08)));
      let roll = Math.random() * ws.reduce((a, b) => a + b, 0), ri = 0;
      for (; ri < ws.length - 1; ri++) { roll -= ws[ri]; if (roll <= 0) break; }
      const r = RARITY[ri], raw = def.base * r.m * (1 + n * 0.03);
      out.push({ def, r, v: def.k === 'maxEn' ? Math.round(raw) : Math.round(raw * 10) / 10 });
    }
    return out;
  },
};
