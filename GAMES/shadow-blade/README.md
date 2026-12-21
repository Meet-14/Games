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

## v3 features (`js/features.js`)
- **Weapon mastery** – every weapon levels with kills: +damage, reach, elemental strikes (burn/freeze/shock), finisher shockwave, lifesteal; endless levels.
- **Status effects** – burn, freeze, stun on enemies and player (fire vents, Kharn = burn; Frozen Peaks, Isolde = freeze; Storm, Zephyr = stun). Roll to put out flames.
- **Parkour tools** – `T` throw kunai, `G` grapple hook (new grapple-gap segments with glowing rings).
- **New enemies** – mage (teleports), bomber, healer (heals + revives), wisp drone (flies).
- **Level modifiers** – low gravity, darkness, slippery ice, time rush.
- **Secrets** – hidden platform climbs with treasure chests.
- **Bosses** – Isolde and Zephyr added (5-boss cycle); later laps get a third "FURY" phase.
- **Performance** – cached backgrounds and light sprites, adaptive low-quality mode on slow devices.
