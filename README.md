# EMBERWARD — 6 Classes, 4 Maps, 9 Terrains, 1 Ash Warlord

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Kikuk00/makefun-best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Kikuk00/makefun-best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/c/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics campaign that runs offline in a desktop
browser from static files — no build step, no network, no downloads. Lead six
wardens (Knight, Archer, Mage, Cleric, Rogue, Lancer) through four maps —
Ember Meadow, the River Crossing, the Ashen Fortress, and the Throne of
Cinders — to slay Warlord Vesskar.

## How to play

Units act in **initiative order** (speed-based), shown in the turn-order strip.
On your activation: move across the blue tiles, then attack a foe on a red tile
or unleash your class ability. Hover any foe for a **damage forecast** —
damage, hit %, crit %, and whether it will counterattack. Click a foe you can
reach and your hero moves into range and strikes in one order. **Wait** grants
+2 DEF; **Undo Move** works until you act.

Terrain decides battles: pine forests give +2 DEF and +15% evade, hills and
ramparts extend ranged attacks, shrines heal 6 HP per activation, rivers force
bridge fights, fortress walls funnel the assault, and ash fields burn. Between
maps your heroes level up from XP, mend half their wounds, and you pick
**1 of 3 boons** (9 total) for the rest of the campaign.

## Features (by the numbers)

- **6 hero classes**, each with its own stats, range band, and cooldown ability:
  Shield Slam (stun), Arrow Volley (cross AoE), Ember Nova (3×3 blast),
  Mend (heal + cure), Venom Fang (poison), Piercing Lance (line skewer)
- **4 campaign maps** on a 14×10 grid, escalating from 6 ash raiders to an
  82-HP boss with an enrage phase and a dedicated boss HP bar
- **9 terrain types** with real rules, a hover inspector, and a help-screen legend
- **7 enemy kinds** driven by a scoring AI that seeks cover and high ground,
  avoids exposure, focus-fires wounded heroes, and fires its own AoE abilities
- Initiative turn queue with portraits, movement + attack range highlights,
  dotted path preview, damage forecasts with counterattack warnings,
  hit/crit rolls, poison, stun, guard, XP and levels
- **9 boons**, between-map party screen, victory/defeat stat screens
- Procedural canvas art (distinct sprite per class, layered pines, brick
  ramparts, glowing ash cracks), floating damage numbers, particles,
  projectiles, phase banners, and synthesized WebAudio SFX with mute

## Controls

- **Mouse:** click a blue tile to move, a red foe to attack, buttons for
  Ability / Undo / Wait / End Turn; hover for forecasts and terrain info
- **Keyboard:** WASD/arrows move the cursor, Enter/Space confirm, Q ability,
  U undo, G wait, E end turn, Tab cycle heroes, Esc pause/cancel, M mute, H help

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. Screenshot scenes
are staged deterministically, e.g. `game/index.html?shot=cover&seed=7`
(also `blast`, `boon`, `boss`, `title`, `victory`).

## License

MIT — see [LICENSE](LICENSE).
