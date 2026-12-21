# SHADOW BLADE — 2D Combat & Parkour Adventure

Open `index.html` in a browser (internet needed once for the Tailwind CDN + Google Fonts).
HTML5 Canvas + Tailwind CSS + custom CSS + vanilla JS — no engine or framework.

| File | Purpose |
|---|---|
| `index.html` | HUD + all menus (Tailwind) |
| `css/style.css` | custom visuals, animations, transitions, responsive/touch styles |
| `js/core.js` | utils, input, synthesized audio, save data, particles/FX |
| `js/level.js` | endless procedural levels, themes, parallax backgrounds, tile/trap rendering |
| `js/rig.js` | articulated sprite rig, weapon shapes, animation poses |
| `js/entities.js` | physics, player, enemy AI, bosses, projectiles, hazards, pickups |
| `js/main.js` | game flow, camera, rendering, HUD, menus, main loop |

Controls: A/D move · W/Space jump (x2) · S+run slide · hold toward green wall + W/S climb · J attack · K block (tap early = parry) ·
L dodge · C/V/F specials · 1-5 or Q/E weapons · P/Esc pause.

## Endless Director (`js/director.js`)
- No level cap: enemy health/damage/tempo/elite chance follow formulas that keep scaling (`Dir.hpMul`, `Dir.dmgMul`, `Dir.tempo`, `Dir.eliteChance`).
- Adaptive skill rating (-3…+3, saved): after each level the game reads deaths, damage taken and clear time, then raises or eases the threat.
- After every level the game generates 3 random perks (rarity + strength scale with depth); you pick one.
- Bosses cycle forever (every 8 levels); each lap is stronger and gets a roman-numeral rank.
