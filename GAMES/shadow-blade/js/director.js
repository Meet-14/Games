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
  hpMul: n => (1 + Dir.coef(n)) * (1 + 0.06 * Dir.skill()),
  dmgMul: n => (1 + Dir.dcoef(n)) * (1 + 0.04 * Dir.skill()),
  tempo: n => clamp(1 - 0.006 * (n - 1), 0.6, 1),              // deeper = enemies telegraph & recover faster
  speedMul: n => 1 + Math.min(0.4, Math.max(0, n - 24) * 0.005),
  eliteChance: n => clamp((n - 10) * 0.015 + Dir.skill() * 0.02, 0, 0.45),
  countBonus: () => clamp(Math.round(Dir.skill() / 1.2), -1, 2), // -1 … +2 enemies per fight area
  healDrop: () => clamp(0.16 - Dir.skill() * 0.03 + (save.rest ? 0.12 : 0), 0.1, 0.34), // after rough levels: more healing drops (enemies are NOT weakened)
  len: n => 66 + Math.min(n, 40) * 5,
  flatMax: n => Math.min(4 + Math.floor(n / 20), 7),
  arenaMax: n => Math.min(8 + Math.floor(n / 15), 12),
  threat: n => (Dir.hpMul(n) + Dir.dmgMul(n)) / 2,

  /* Adaptive rating range: -1 … +2.5  (≈ -6% … +15% enemy health, -4% … +10% damage, -1 … +2 enemies).
     Struggle lowers it (down to -1), strong play raises it (up to +2.5); after two rough levels in a
     row the next level also drops extra healing supplies. */
  review({ n, deaths, dmg, maxHp, time }) {
    const ratio = dmg / Math.max(1, maxHp), expected = Dir.len(n) * 0.16 * 2.2; // tiles x 48px at ~300px/s, with slack for fights
    const tooEasy = deaths === 0 && ratio < 0.3 && time < expected;
    const tooHard = deaths >= 2 || ratio > 1.5;
    const before = Dir.skill();
    let after = before, msg;
    if (tooHard) { after = before - 0.4; msg = '▼ Rough one — easing the challenge'; }
    else if (tooEasy) { after = before + 0.25; msg = '▲ Too easy? Raising the challenge'; }
    else { msg = '● Right on the edge — challenge holds'; }
    after = Math.round(clamp(after, -1, 2.5) * 100) / 100;
    save.rough = tooHard ? (save.rough || 0) + 1 : 0;
    save.rest = save.rough >= 2; if (save.rest) { save.rough = 0; msg += ' · extra healing supplies ahead'; }
    save.skill = after; persist();
    return { delta: after - before, msg };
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
