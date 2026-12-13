// EMBERWARD — game controller: campaign state, initiative activations,
// player input (mouse + keyboard), combat resolution, enemy AI turns,
// abilities, XP/levels, boons, screens, and staged screenshot scenes.

import { COLS, ROWS, TERRAIN, CLASSES, ENEMIES, MAPS, BOONS, HERO_ORDER } from './data.js';
import {
  makeRng, key, dist, terrainAt, reachable, attackTiles, forecast,
  abilityTiles, abilityTargets, initiative, battleOutcome, aiPlan, canAttackFrom,
} from './logic.js';
import { L, tileCX, tileCY, drawBattle, drawTitle, drawHelp, drawPause, drawBoon, drawEnd } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

let nextId = 1;

function makeHero(kind, x, y, progress, boons) {
  const c = CLASSES[kind];
  const p = progress[kind] || { level: 1, xp: 0, bonusHp: 0, bonusDmg: 0 };
  const maxHp = c.hp + p.bonusHp + (boons.vigor ? 6 : 0);
  return {
    id: nextId++, kind, side: 'hero', className: c.name, displayName: c.hero,
    x, y, hp: maxHp, maxHp, move: c.move + (boons.boots ? 1 : 0),
    range: [...c.range], dmg: c.dmg + p.bonusDmg + (boons.edge ? 2 : 0),
    hit: c.hit + (boons.focus ? 8 : 0), crit: c.crit + (boons.focus ? 5 : 0),
    speed: c.speed, def: c.def + (boons.aegis ? 1 : 0),
    color: c.color, accent: c.accent, ability: c.ability, cd: 0,
    level: p.level, xp: p.xp, poison: 0, stun: 0, guard: 0, boss: false,
    boons, drawX: null, drawY: null, flash: 0,
  };
}

function makeFoe(kind, x, y, mapIdx) {
  const c = ENEMIES[kind];
  const scale = c.boss ? 1 : 1 + mapIdx * 0.08; // later maps hit harder; boss stays 82 HP
  const maxHp = Math.round(c.hp * scale);
  return {
    id: nextId++, kind, side: 'foe', className: c.name, displayName: c.name,
    x, y, hp: maxHp, maxHp, move: c.move, range: [...c.range],
    dmg: c.dmg + (mapIdx >= 2 ? 1 : 0), hit: c.hit, crit: c.crit,
    speed: c.speed, def: c.def, color: c.color, accent: '#ffb59a',
    ability: c.ability || null, cd: c.ability ? 1 : 0, xpValue: c.xp,
    level: 1, xp: 0, poison: 0, stun: 0, guard: 0, boss: !!c.boss,
    boons: {}, drawX: null, drawY: null, flash: 0,
  };
}

export function createGame(canvas, opts) {
  const ctx = canvas.getContext('2d');
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed')) || (shot ? 7 : Date.now() % 2147483647);

  const G = {
    screen: 'title', paused: false, help: false,
    map: MAPS[0], mapIdx: 0, units: [], queue: [], turnIdx: 0, active: null,
    round: 1, phase: 'player', moved: false, acted: false, mode: 'normal',
    reach: null, atkTiles: null, abilityAimSet: null, abilityTiles: null,
    hover: null, cursor: { x: 5, y: 4 }, inspect: null, forecastInfo: null,
    log: [], floaters: [], particles: [], projectiles: [], banner: null,
    buttons: [], mouse: { x: -99, y: -99 }, busy: false, muted: false,
    boonsOwned: [], boonChoices: [], boonFlags: {},
    progress: {}, progressAtMapStart: null,
    stats: { rounds: 0, kills: 0, damage: 0 },
    rng: makeRng(seed), battleToken: 0, undoPos: null, titleHeroes: [],
    shotMode: !!shot, frozenT: 12000,
  };
  G.titleHeroes = HERO_ORDER.map((k, i) => makeHero(k, i, 0, {}, {}));
  const now = () => (G.shotMode ? G.frozenT : performance.now());
  const sleep = (ms) => new Promise(r => setTimeout(r, G.shotMode ? 0 : ms));

  function log(text, color) {
    G.log.push({ text, color });
    if (G.log.length > 30) G.log.shift();
  }
  function floater(u, text, color, big) {
    G.floaters.push({
      x: tileCX(u.x), y: tileCY(u.y) - 34, text, color, big: !!big,
      t0: now(), life: 1300,
    });
  }
  function burst(x, y, color, n, speed) {
    for (let i = 0; i < (n || 16); i++) {
      const a = G.rng() * Math.PI * 2, v = (0.4 + G.rng()) * (speed || 1.6);
      G.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8,
        color, size: 2.4 + G.rng() * 3.4, t0: now(), life: 620 + G.rng() * 380,
      });
    }
  }
  function banner(text, sub, color, ms) {
    G.banner = { text, sub, color, t0: now(), until: now() + (ms || 1500) };
  }

  // ---- campaign / map setup ---------------------------------------------
  function freshProgress() {
    const p = {};
    for (const k of HERO_ORDER) p[k] = { level: 1, xp: 0, bonusHp: 0, bonusDmg: 0 };
    return p;
  }

  function startCampaign() {
    G.progress = freshProgress();
    G.boonsOwned = []; G.boonFlags = {};
    G.stats = { rounds: 0, kills: 0, damage: 0 };
    G.rng = makeRng(seed + Math.floor(Math.random() * 0)); // seeded per load
    loadMap(0, true);
  }

  function loadMap(idx, fullHeal) {
    G.mapIdx = idx;
    G.map = MAPS[idx];
    G.battleToken++;
    G.progressAtMapStart = JSON.parse(JSON.stringify(G.progress));
    G.units = [];
    HERO_ORDER.forEach((kind, i) => {
      const [x, y] = G.map.heroes[i];
      const u = makeHero(kind, x, y, G.progress, G.boonFlags);
      if (!fullHeal && G.carryHp && G.carryHp[kind] != null) {
        u.hp = Math.min(u.maxHp, Math.max(Math.ceil(u.maxHp / 2),
          G.carryHp[kind] + Math.ceil(u.maxHp / 2)));
      }
      G.units.push(u);
    });
    for (const [kind, x, y] of G.map.foes) G.units.push(makeFoe(kind, x, y, idx));
    G.round = 0;
    G.log = [];
    G.floaters = []; G.particles = []; G.projectiles = [];
    G.screen = 'battle'; G.paused = false; G.help = false;
    log('⚔ ' + G.map.name, '#ffd9a0');
    log('🎯 ' + G.map.objective, '#e8cf9f');
    banner(G.map.name.toUpperCase(), G.map.objective, 'rgba(90,55,20,0.92)', 1900);
    sfx.banner();
    startRound();
  }

  function startRound() {
    G.round++;
    G.stats.rounds++;
    G.queue = initiative(G.units, G.rng);
    G.turnIdx = -1;
    log('— Round ' + G.round + ' —', '#c9b18c');
    nextActivation();
  }

  function refreshHighlights() {
    const u = G.active;
    if (!u || u.side !== 'hero' || G.phase !== 'player') {
      G.reach = null; G.atkTiles = null; return;
    }
    G.reach = G.moved ? new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [{ x: u.x, y: u.y }] }]])
                      : reachable(u, G.map, G.units);
    G.atkTiles = G.acted ? new Set() : attackTiles(u, G.map, G.units, [...G.reach.values()]);
  }

  async function nextActivation() {
    const token = G.battleToken;
    while (true) {
      G.turnIdx++;
      if (G.turnIdx >= G.queue.length) { startRound(); return; }
      const u = G.queue[G.turnIdx];
      if (u.hp <= 0) continue;
      G.active = u;
      G.inspect = u;
      G.moved = false; G.acted = false; G.mode = 'normal';
      G.abilityTiles = null; G.abilityAimSet = null;
      u.guard = 0;
      if (u.cd > 0) u.cd--;
      // start-of-activation terrain + status
      const terr = terrainAt(G.map, u.x, u.y);
      if (terr.heal && u.hp < u.maxHp) {
        const healed = Math.min(terr.heal, u.maxHp - u.hp);
        u.hp += healed;
        floater(u, '+' + healed + ' shrine', '#8ae08a');
        log('✚ ' + u.displayName + ' is healed by the shrine (+' + healed + ')', '#8ae08a');
      }
      if (terr.burn) {
        u.hp -= terr.burn;
        floater(u, '-' + terr.burn + ' ash', '#ff9a5e');
        log('♨ ' + u.displayName + ' burns on the ash (-' + terr.burn + ')', '#ff9a5e');
      }
      if (u.poison > 0) {
        u.hp -= 4; u.poison--;
        floater(u, '-4 poison', '#7ee08a');
        log('☠ ' + u.displayName + ' suffers poison (-4)', '#7ee08a');
        sfx.poison();
      }
      if (u.hp <= 0) {
        await killUnit(u, null);
        if (checkEnd()) return;
        continue;
      }
      if (u.stun > 0) {
        u.stun--;
        floater(u, 'STUNNED', '#ffd970', true);
        log('✦ ' + u.displayName + ' is stunned and loses the activation!', '#ffd970');
        await sleep(650);
        if (token !== G.battleToken) return;
        continue;
      }
      break;
    }
    const u = G.active;
    G.cursor = { x: u.x, y: u.y };
    if (u.side === 'hero') {
      G.phase = 'player'; G.busy = false;
      refreshHighlights();
      log('▶ ' + u.displayName + ' (' + u.className + ') to act', '#a8d8ff');
    } else {
      G.phase = 'enemy';
      G.reach = null; G.atkTiles = null;
      const prev = G.queue[G.turnIdx - 1];
      if (!prev || prev.side === 'hero') {
        banner('☠ ENEMY PHASE', u.displayName + ' advances…', 'rgba(120,30,20,0.92)', 1150);
        sfx.banner();
      }
      runEnemyTurn(u, token);
    }
  }

  function checkEnd() {
    const outcome = battleOutcome(G.units, G.map);
    if (!outcome) return false;
    G.busy = true;
    if (outcome === 'victory') {
      log('🏆 Victory on ' + G.map.short + '!', '#ffd970');
      // persist hero progress + carry HP
      G.carryHp = {};
      for (const u of G.units.filter(v => v.side === 'hero')) {
        G.progress[u.kind] = {
          level: u.level, xp: u.xp,
          bonusHp: (u.level - 1) * 4, bonusDmg: (u.level - 1),
        };
        G.carryHp[u.kind] = u.hp;
      }
      if (G.mapIdx >= MAPS.length - 1) {
        G.screen = 'victory'; sfx.victory();
      } else {
        const pool = BOONS.filter(b => !G.boonFlags[b.id] || b.id === 'mend');
        G.boonChoices = [];
        const copy = [...pool];
        while (G.boonChoices.length < 3 && copy.length) {
          G.boonChoices.push(copy.splice(Math.floor(G.rng() * copy.length), 1)[0]);
        }
        G.screen = 'boon'; sfx.boon();
      }
    } else {
      log('☠ Defeat…', '#ff8a70');
      G.screen = 'defeat'; sfx.defeat();
    }
    return true;
  }

  async function endActivation() {
    if (checkEnd()) return;
    await sleep(240);
    nextActivation();
  }

  // ---- combat ------------------------------------------------------------
  function gainXp(u, amount) {
    if (u.side !== 'hero' || u.hp <= 0) return;
    u.xp += amount;
    while (u.xp >= u.level * 100) {
      u.xp -= u.level * 100;
      u.level++;
      u.maxHp += 4; u.hp = Math.min(u.maxHp, u.hp + 6); u.dmg += 1;
      floater(u, 'LEVEL ' + u.level + '!', '#ffd970', true);
      burst(tileCX(u.x), tileCY(u.y), '#ffd970', 26, 2);
      log('⬆ ' + u.displayName + ' reaches level ' + u.level + ' (+4 HP, +1 DMG)', '#ffd970');
      sfx.levelup();
    }
  }

  async function killUnit(u, killer) {
    burst(tileCX(u.x), tileCY(u.y), u.side === 'hero' ? '#a8d8ff' : '#ff9a5e', 30, 2.4);
    floater(u, '☠ FALLEN', '#ff7a5e', true);
    log('☠ ' + u.displayName + ' has fallen!', u.side === 'hero' ? '#ff8a70' : '#ffd970');
    sfx.death();
    if (u.side === 'foe') {
      G.stats.kills++;
      if (killer) gainXp(killer, u.xpValue || 30);
    }
    u.hp = 0;
    await sleep(420);
  }

  async function dealDamage(att, def, amount, opts) {
    const o = opts || {};
    def.hp -= amount;
    def.flash = 6;
    if (att && att.side === 'hero') G.stats.damage += amount;
    floater(def, (o.crit ? 'CRIT ' : '') + '-' + amount, o.crit ? '#ffd970' : def.side === 'hero' ? '#ff8a70' : '#ffffff', o.crit);
    burst(tileCX(def.x), tileCY(def.y) - 14, o.color || '#ffb03a', o.crit ? 24 : 13, 1.8);
    if (def.hp <= 0) await killUnit(def, att);
  }

  async function animateMove(u, path) {
    if (!path || path.length < 2) return;
    sfx.move();
    const token = G.battleToken;
    for (let i = 1; i < path.length; i++) {
      const from = path[i - 1], to = path[i];
      const steps = G.shotMode ? 1 : 9;
      for (let s = 1; s <= steps; s++) {
        u.drawX = tileCX(from.x) + (tileCX(to.x) - tileCX(from.x)) * s / steps;
        u.drawY = tileCY(from.y) + 16 + (tileCY(to.y) - tileCY(from.y)) * s / steps
                  - Math.sin(s / steps * Math.PI) * 7;
        await sleep(16);
        if (token !== G.battleToken) return;
      }
      u.x = to.x; u.y = to.y;
    }
    u.drawX = null; u.drawY = null;
  }

  async function doAttack(att, def) {
    const ranged = att.range[1] >= 2;
    if (ranged) {
      sfx[att.kind === 'archer' ? 'bow' : 'magic']();
      G.projectiles.push({
        x1: tileCX(att.x), y1: tileCY(att.y) - 26,
        x2: tileCX(def.x), y2: tileCY(def.y) - 22,
        t0: now(), dur: 330, kind: att.kind === 'archer' ? 'arrow' : 'orb',
        color: att.side === 'hero' ? '#c99aff' : '#ff9a2e', arc: 34,
      });
      await sleep(340);
    } else {
      sfx.swing();
      const ox = att.drawX, oy = att.drawY;
      att.drawX = tileCX(att.x) + (tileCX(def.x) - tileCX(att.x)) * 0.32;
      att.drawY = tileCY(att.y) + 16 + (tileCY(def.y) - tileCY(att.y)) * 0.32;
      await sleep(150);
      att.drawX = ox; att.drawY = oy;
    }
    const f = forecast(att, def, G.map);
    const roll = G.rng() * 100;
    if (roll > f.hit) {
      floater(def, 'MISS', '#c9c9c9', true);
      log(att.displayName + ' attacks ' + def.displayName + ' — MISS (' + f.hit + '%)', '#c9c9c9');
      sfx.miss();
      await sleep(380);
      return;
    }
    const crit = G.rng() * 100 < f.crit;
    const amount = crit ? f.critDmg : f.dmg;
    log(att.displayName + ' hits ' + def.displayName + ' for ' + amount + (crit ? ' CRIT!' : ''),
        crit ? '#ffd970' : '#f0dcba');
    sfx[crit ? 'crit' : 'hit']();
    gainXp(att, 10);
    await dealDamage(att, def, amount, { crit });
    // counterattack
    if (def.hp > 0 && att.hp > 0 && f.counter) {
      await sleep(300);
      floater(att, '↩ COUNTER', '#ffb59a');
      if (G.rng() * 100 <= f.counter.hit) {
        log('↩ ' + def.displayName + ' counters for ' + f.counter.dmg, '#ffb59a');
        sfx.hit();
        await dealDamage(def, att, f.counter.dmg, { color: '#ff8a70' });
      } else {
        floater(att, 'MISS', '#c9c9c9');
        log('↩ ' + def.displayName + ' counter misses!', '#c9c9c9');
        sfx.miss();
      }
      await sleep(320);
    }
  }

  async function doAbility(u, aim) {
    const ab = u.ability;
    u.cd = ab.cd + (u.side === 'hero' && G.boonFlags.swift ? -1 : 0);
    if (u.cd < 1) u.cd = 1;
    const tiles = abilityTiles(u, aim.x, aim.y);
    const foesOf = (v) => v.side !== u.side && v.hp > 0;
    log('✦ ' + u.displayName + ' uses ' + ab.name + '!', '#dcc6ff');
    if (ab.kind === 'mend') {
      const target = G.units.find(v => v.side === u.side && v.hp > 0 && v.x === aim.x && v.y === aim.y) || u;
      const healed = Math.min(ab.heal, target.maxHp - target.hp);
      target.hp += healed; target.poison = 0;
      floater(target, '+' + healed + ' HP', '#8ae08a', true);
      burst(tileCX(target.x), tileCY(target.y) - 16, '#8ae08a', 24, 1.6);
      log('✚ ' + target.displayName + ' healed for ' + healed, '#8ae08a');
      sfx.heal(); gainXp(u, 14);
      await sleep(520);
      return;
    }
    if (ab.kind === 'slam' || ab.kind === 'venom') {
      const target = G.units.find(v => foesOf(v) && v.x === aim.x && v.y === aim.y);
      sfx.swing();
      await sleep(180);
      if (target) {
        if (ab.kind === 'slam') { target.stun = 1; floater(target, 'STUNNED', '#ffd970', true); }
        else { target.poison = 2; floater(target, 'POISONED', '#7ee08a', true); sfx.poison(); }
        sfx.hit();
        await dealDamage(u, target, Math.max(1, ab.dmg - Math.floor(target.def / 2)), { color: '#ffd970' });
        gainXp(u, 12);
      }
      await sleep(360);
      return;
    }
    // area abilities: volley / nova / pierce / slamAoE
    G.abilityTiles = tiles;
    if (ab.kind === 'volley') {
      sfx.bow();
      for (const t of tiles) {
        G.projectiles.push({
          x1: tileCX(u.x), y1: tileCY(u.y) - 60, x2: tileCX(t.x), y2: tileCY(t.y),
          t0: now(), dur: 380, kind: 'arrow', arc: 70,
        });
      }
      await sleep(400);
    } else {
      sfx.magic();
      banner('✦ ' + ab.name.toUpperCase(), u.displayName, 'rgba(90,50,140,0.9)', 950);
      await sleep(300);
      sfx.boom();
    }
    for (const t of tiles) burst(tileCX(t.x), tileCY(t.y), '#ff9a2e', 15, 2.2);
    const victims = G.units.filter(v => foesOf(v) && tiles.some(t => t.x === v.x && t.y === v.y));
    for (const v of victims) {
      const amount = Math.max(1, ab.dmg - Math.floor(v.def / 2) - terrainAt(G.map, v.x, v.y).def);
      log('✦ ' + ab.name + ' hits ' + v.displayName + ' for ' + amount, '#ffb59a');
      await dealDamage(u, v, amount, { color: '#ff9a2e' });
    }
    if (!victims.length) log('✦ ' + ab.name + ' hits empty ground', '#c9c9c9');
    gainXp(u, 12 + victims.length * 6);
    await sleep(480);
    G.abilityTiles = null;
  }

  async function runEnemyTurn(u, token) {
    G.busy = true;
    await sleep(520);
    if (token !== G.battleToken || G.screen !== 'battle') return;
    const plan = aiPlan(u, G.map, G.units);
    if (plan.path && plan.path.length > 1) {
      await animateMove(u, plan.path);
      log(u.displayName + ' moves to (' + (u.x + 1) + ',' + (u.y + 1) + ')', '#c9a68a');
    }
    await sleep(220);
    if (token !== G.battleToken) return;
    if (plan.action && u.hp > 0) {
      if (plan.action.type === 'ability') {
        await doAbility(u, plan.action.aim);
      } else if (plan.action.target && plan.action.target.hp > 0 &&
                 canAttackFrom(u, G.map, u.x, u.y, plan.action.target)) {
        await doAttack(u, plan.action.target);
      }
    } else {
      // no attack: hunker down in cover
      const terr = terrainAt(G.map, u.x, u.y);
      if (terr.def > 0) { u.guard = 1; floater(u, '⛨ COVER', '#a8d8ff'); }
      log(u.displayName + ' holds position' + (terr.def > 0 ? ' in cover' : ''), '#c9a68a');
      await sleep(300);
    }
    G.busy = false;
    if (token !== G.battleToken) return;
    endActivation();
  }

  // ---- player actions ------------------------------------------------------
  async function playerMoveTo(node) {
    const u = G.active;
    G.undoPos = { x: u.x, y: u.y };
    G.busy = true;
    await animateMove(u, node.path);
    G.moved = true;
    G.busy = false;
    refreshHighlights();
    updateForecast();
  }

  async function playerAttack(def) {
    const u = G.active;
    // move into range first if needed (best reachable firing tile)
    if (!canAttackFrom(u, G.map, u.x, u.y, def) && !G.moved) {
      let best = null;
      for (const node of G.reach.values()) {
        if (!canAttackFrom(u, G.map, node.x, node.y, def)) continue;
        const terr = terrainAt(G.map, node.x, node.y);
        const score = node.cost - terr.def * 1.5 - (terr.high ? 2 : 0);
        if (!best || score < best.score) best = { node, score };
      }
      if (!best) { sfx.error(); return; }
      await playerMoveTo(best.node);
    }
    if (!canAttackFrom(u, G.map, u.x, u.y, def)) { sfx.error(); return; }
    G.busy = true; G.acted = true;
    refreshHighlights();
    await doAttack(u, def);
    G.busy = false;
    endActivation();
  }

  async function playerAbility(aim) {
    const u = G.active;
    G.mode = 'normal'; G.abilityAimSet = null;
    G.busy = true; G.acted = true;
    await doAbility(u, aim);
    G.busy = false;
    endActivation();
  }

  function enterAbilityMode() {
    const u = G.active;
    if (!u || !u.ability || u.cd > 0 || G.acted) { sfx.error(); return; }
    G.mode = 'ability';
    G.abilityAimSet = new Set(abilityTargets(u, G.map, G.units).map(p => key(p.x, p.y)));
    sfx.select();
    updateAbilityPreview();
  }

  function updateAbilityPreview() {
    if (G.mode !== 'ability' || !G.hover || !G.active) { if (G.mode !== 'ability') G.abilityTiles = null; return; }
    if (G.abilityAimSet && G.abilityAimSet.has(key(G.hover.x, G.hover.y))) {
      G.abilityTiles = abilityTiles(G.active, G.hover.x, G.hover.y);
    } else G.abilityTiles = null;
  }

  function updateForecast() {
    G.forecastInfo = null;
    const u = G.active;
    if (!u || u.side !== 'hero' || G.phase !== 'player' || G.acted || !G.hover) return;
    const def = G.units.find(v => v.side === 'foe' && v.hp > 0 && v.x === G.hover.x && v.y === G.hover.y);
    if (!def) return;
    if (canAttackFrom(u, G.map, u.x, u.y, def)) {
      G.forecastInfo = { att: u, def, f: forecast(u, def, G.map), note: '' };
    } else if (!G.moved && G.reach) {
      let best = null;
      for (const node of G.reach.values()) {
        if (!canAttackFrom(u, G.map, node.x, node.y, def)) continue;
        if (!best || node.cost < best.cost) best = node;
      }
      if (best) {
        G.forecastInfo = {
          att: u, def,
          f: forecast(u, def, G.map, best),
          note: 'after moving ' + best.cost,
        };
      }
    }
  }

  function handleTileClick(x, y) {
    if (G.screen !== 'battle' || G.paused || G.help || G.busy || G.phase !== 'player') return;
    const u = G.active;
    if (!u || u.side !== 'hero') return;
    G.cursor = { x, y };
    const clicked = G.units.find(v => v.hp > 0 && v.x === x && v.y === y);
    if (clicked) G.inspect = clicked;
    if (G.mode === 'ability') {
      if (G.abilityAimSet && G.abilityAimSet.has(key(x, y))) {
        const kind = u.ability.kind;
        if (kind === 'mend' && !(clicked && clicked.side === 'hero')) { sfx.error(); return; }
        if ((kind === 'slam' || kind === 'venom') && !(clicked && clicked.side === 'foe')) { sfx.error(); return; }
        playerAbility({ x, y });
      } else { G.mode = 'normal'; G.abilityTiles = null; G.abilityAimSet = null; }
      return;
    }
    if (clicked && clicked.side === 'foe' && !G.acted) { playerAttack(clicked); return; }
    if (!G.moved && G.reach) {
      const node = G.reach.get(key(x, y));
      if (node && node.cost > 0) { playerMoveTo(node); return; }
    }
    sfx.select();
  }

  function handleButton(id) {
    sfx.click();
    if (id === 'mute') { G.muted = !G.muted; setMuted(G.muted); return; }
    if (id === 'help') { G.help = true; return; }
    if (id === 'closehelp') { G.help = false; return; }
    if (id === 'pause') { if (G.screen === 'battle') G.paused = true; return; }
    if (id === 'resume') { G.paused = false; return; }
    if (id === 'start' || id === 'again') { startCampaign(); return; }
    if (id === 'quit') { G.screen = 'title'; G.paused = false; G.map = MAPS[0]; return; }
    if (id === 'restartmap' || id === 'retry') {
      G.progress = JSON.parse(JSON.stringify(G.progressAtMapStart || G.progress));
      G.paused = false;
      loadMap(G.mapIdx, true);
      return;
    }
    if (id.startsWith('boon')) {
      const boon = G.boonChoices[Number(id.slice(4))];
      if (!boon) return;
      G.boonsOwned.push(boon);
      G.boonFlags[boon.id] = true;
      if (boon.id === 'mend') G.carryHp = null; // full heal next map
      log('✦ Boon claimed: ' + boon.name, '#dcc6ff');
      sfx.boon();
      loadMap(G.mapIdx + 1, boon.id === 'mend');
      return;
    }
    if (G.screen !== 'battle' || G.busy || G.phase !== 'player' || G.paused) return;
    const u = G.active;
    if (id === 'ability') enterAbilityMode();
    else if (id === 'undo') {
      if (G.moved && !G.acted && G.undoPos) {
        u.x = G.undoPos.x; u.y = G.undoPos.y; u.drawX = null; u.drawY = null;
        G.moved = false;
        log('↩ ' + u.displayName + ' undoes the move', '#a8d8ff');
        refreshHighlights(); updateForecast();
      }
    } else if (id === 'wait') {
      u.guard = G.boonFlags.guard ? 4 : 2;
      floater(u, '⛨ GUARD +' + u.guard, '#a8d8ff', true);
      log('⛨ ' + u.displayName + ' waits and guards (+' + u.guard + ' DEF)', '#a8d8ff');
      endActivation();
    } else if (id === 'endturn') {
      log('⏭ ' + u.displayName + ' ends the turn', '#c9b18c');
      endActivation();
    }
  }

  // ---- input ---------------------------------------------------------------
  function toGameCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * L.W / rect.width,
      y: (e.clientY - rect.top) * L.H / rect.height,
    };
  }
  function tileAt(px, py) {
    const x = Math.floor((px - L.boardX) / L.tile);
    const y = Math.floor((py - L.boardY) / L.tile);
    return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
  }

  canvas.addEventListener('mousemove', (e) => {
    const p = toGameCoords(e);
    G.mouse = p;
    const tile = tileAt(p.x, p.y);
    if (tile && G.screen === 'battle') {
      G.hover = tile; G.cursor = tile;
      const u = G.units.find(v => v.hp > 0 && v.x === tile.x && v.y === tile.y);
      if (u && !G.forecastInfo) G.inspect = u;
      if (u && u.side === 'foe') G.inspect = u;
      updateForecast();
      updateAbilityPreview();
    } else if (G.screen === 'battle') {
      G.hover = null; G.forecastInfo = null;
      if (G.mode === 'ability') G.abilityTiles = null;
    }
  });
  canvas.addEventListener('click', (e) => {
    const p = toGameCoords(e);
    for (let i = G.buttons.length - 1; i >= 0; i--) {
      const b = G.buttons[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
        handleButton(b.id);
        return;
      }
    }
    const tile = tileAt(p.x, p.y);
    if (tile) handleTileClick(tile.x, tile.y);
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'm') { handleButton('mute'); return; }
    if (k === 'h') { G.help = !G.help; return; }
    if (G.help) { if (k === 'escape' || k === 'enter') G.help = false; return; }
    if (G.screen === 'title') {
      if (k === 'enter' || k === ' ') startCampaign();
      return;
    }
    if (G.screen === 'boon') {
      if (['1', '2', '3'].includes(k)) handleButton('boon' + (Number(k) - 1));
      return;
    }
    if (G.screen !== 'battle') return;
    if (k === 'escape') {
      if (G.mode === 'ability') { G.mode = 'normal'; G.abilityTiles = null; G.abilityAimSet = null; }
      else G.paused = !G.paused;
      return;
    }
    if (G.paused) { if (k === 'p') G.paused = false; return; }
    const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
                   arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (dirs[k]) {
      e.preventDefault();
      G.cursor = {
        x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dirs[k][0])),
        y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dirs[k][1])),
      };
      G.hover = { ...G.cursor };
      const u = G.units.find(v => v.hp > 0 && v.x === G.cursor.x && v.y === G.cursor.y);
      if (u) G.inspect = u;
      updateForecast(); updateAbilityPreview();
    } else if (k === 'enter' || k === ' ') {
      e.preventDefault();
      handleTileClick(G.cursor.x, G.cursor.y);
    } else if (k === 'tab') {
      e.preventDefault();
      const heroes = G.units.filter(u => u.side === 'hero' && u.hp > 0);
      const idx = heroes.indexOf(G.inspect);
      const next = heroes[(idx + 1) % heroes.length];
      G.inspect = next; G.cursor = { x: next.x, y: next.y }; G.hover = { ...G.cursor };
      sfx.select();
    } else if (k === 'e') handleButton('endturn');
    else if (k === 'q') handleButton('ability');
    else if (k === 'u') handleButton('undo');
    else if (k === 'g') handleButton('wait');
    else if (k === 'p') G.paused = true;
  });

  // ---- staged screenshot scenes -------------------------------------------
  function place(u, x, y, hp) { u.x = x; u.y = y; if (hp != null) u.hp = hp; u.drawX = null; u.drawY = null; }
  function hero(kind) { return G.units.find(u => u.kind === kind && u.side === 'hero'); }
  function foeN(kind, n) { return G.units.filter(u => u.kind === kind && u.side === 'foe')[n || 0]; }
  function setQueue(activeUnit) {
    const rest = G.units.filter(u => u !== activeUnit && u.hp > 0)
      .sort((a, b) => b.speed - a.speed);
    G.queue = [activeUnit, ...rest];
    G.turnIdx = 0;
    G.active = activeUnit;
    G.inspect = activeUnit;
    G.phase = 'player'; G.busy = false; G.moved = false; G.acted = false;
    refreshHighlights();
  }
  function stageFloater(x, y, text, color, big, ageMs) {
    G.floaters.push({ x: tileCX(x), y: tileCY(y) - 30, text, color, big: !!big, t0: now() - (ageMs || 250), life: 1600 });
  }
  function stageBurst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = G.rng() * Math.PI * 2, v = 0.5 + G.rng() * 1.9;
      G.particles.push({
        x: tileCX(x), y: tileCY(y) - 14, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
        color, size: 2.6 + G.rng() * 3.6, t0: now() - 200 - G.rng() * 250, life: 1100,
      });
    }
  }

  function setupShot(name) {
    G.progress = freshProgress();
    G.boonsOwned = []; G.boonFlags = {};
    G.stats = { rounds: 0, kills: 0, damage: 0 };
    if (name === 'cover') {
      loadMap(0, true);
      G.round = 3; G.stats.rounds = 3;
      place(hero('knight'), 4, 5, 27);
      place(hero('archer'), 5, 4, 22);
      place(hero('mage'), 3, 6, 17);
      place(hero('cleric'), 2, 7, 24);
      place(hero('rogue'), 6, 7, 19);
      place(hero('lancer'), 4, 3, 24);
      place(foeN('spear', 0), 8, 4, 18);
      place(foeN('hound', 0), 8, 6, 9);
      place(foeN('cultist', 0), 10, 3, 18);
      place(foeN('imp', 0), 11, 2, 14);
      place(foeN('spear', 1), 11, 6, 24);
      place(foeN('hound', 1), 9, 7, 16);
      hero('rogue').level = 2;
      foeN('hound', 0).poison = 1;
      G.log = [
        { text: '— Round 3 —', color: '#c9b18c' },
        { text: 'Nix hits Ash Hound for 9 CRIT!', color: '#ffd970' },
        { text: '☠ Ash Hound suffers poison (-4)', color: '#7ee08a' },
        { text: '↩ Ash Spearman counters for 5', color: '#ffb59a' },
        { text: '▶ Wren (Archer) to act', color: '#a8d8ff' },
      ];
      setQueue(hero('archer'));
      G.hover = { x: 8, y: 4 }; G.cursor = { x: 8, y: 4 };
      G.inspect = foeN('spear', 0);
      updateForecast();
      stageFloater(8, 6, 'CRIT -13', '#ffd970', true, 350);
      stageFloater(6, 7, '-5', '#ff8a70', false, 600);
      stageBurst(8, 6, '#ffb03a', 18);
      G.banner = null;
    } else if (name === 'blast') {
      G.progress.mage.level = 2; G.progress.knight.level = 2;
      loadMap(1, true);
      G.round = 4; G.stats.rounds = 7; G.stats.kills = 6;
      place(hero('knight'), 5, 3, 30);
      place(hero('archer'), 4, 2, 18);
      place(hero('mage'), 4, 5, 20);
      place(hero('cleric'), 3, 6, 22);
      place(hero('rogue'), 5, 6, 21);
      place(hero('lancer'), 5, 4, 25);
      place(foeN('spear', 0), 7, 3, 15);
      place(foeN('spear', 1), 7, 6, 20);
      place(foeN('knightE', 0), 8, 4, 24);
      place(foeN('cultist', 0), 9, 5, 18);
      place(foeN('imp', 0), 10, 2, 11);
      place(foeN('hound', 0), 9, 8, 16);
      place(foeN('hound', 1), 11, 7, 16);
      place(foeN('imp', 1), 11, 1, 14);
      hero('mage').level = 2; hero('knight').level = 2;
      G.log = [
        { text: '— Round 4 —', color: '#c9b18c' },
        { text: 'Ser Brann holds the bridgehead', color: '#f0dcba' },
        { text: '✦ Maelis uses Ember Nova!', color: '#dcc6ff' },
        { text: '✦ Ember Nova hits Ash Spearman for 8', color: '#ffb59a' },
        { text: '✦ Ember Nova hits Ashen Knight for 7', color: '#ffb59a' },
      ];
      setQueue(hero('mage'));
      G.mode = 'ability';
      G.abilityAimSet = new Set(abilityTargets(hero('mage'), G.map, G.units).map(p => key(p.x, p.y)));
      G.hover = { x: 7, y: 4 }; G.cursor = { x: 7, y: 4 };
      G.abilityTiles = abilityTiles(hero('mage'), 7, 4);
      G.inspect = hero('mage');
      banner('✦ EMBER NOVA', 'Maelis detonates the bridgehead', 'rgba(90,50,140,0.92)', 60000);
      G.banner.t0 = now() - 400;
      stageFloater(7, 3, '-8', '#ffffff', true, 200);
      stageFloater(8, 4, '-7', '#ffd970', true, 320);
      stageFloater(7, 5, '-9', '#ffffff', false, 450);
      stageBurst(7, 4, '#ff9a2e', 34);
      stageBurst(8, 3, '#ffd970', 20);
      G.projectiles.push({
        x1: tileCX(4), y1: tileCY(5) - 30, x2: tileCX(7), y2: tileCY(4) - 10,
        t0: now() - 200, dur: 600, kind: 'orb', color: '#c99aff', arc: 44,
      });
    } else if (name === 'boon') {
      G.progress = {
        knight: { level: 3, xp: 40, bonusHp: 8, bonusDmg: 2 },
        archer: { level: 2, xp: 65, bonusHp: 4, bonusDmg: 1 },
        mage: { level: 3, xp: 10, bonusHp: 8, bonusDmg: 2 },
        cleric: { level: 2, xp: 30, bonusHp: 4, bonusDmg: 1 },
        rogue: { level: 3, xp: 80, bonusHp: 8, bonusDmg: 2 },
        lancer: { level: 2, xp: 55, bonusHp: 4, bonusDmg: 1 },
      };
      G.boonsOwned = [BOONS[1]];
      G.boonFlags = { edge: true };
      loadMap(1, true);
      G.round = 6; G.stats = { rounds: 13, kills: 14, damage: 268 };
      for (const u of G.units.filter(v => v.side === 'hero')) {
        u.hp = Math.ceil(u.maxHp * (0.55 + G.rng() * 0.4));
      }
      G.boonChoices = [BOONS[0], BOONS[3], BOONS[5]];
      G.screen = 'boon';
      G.banner = null;
      G.mouse = { x: 640, y: 560 };
    } else if (name === 'boss') {
      G.progress = {
        knight: { level: 4, xp: 20, bonusHp: 12, bonusDmg: 3 },
        archer: { level: 3, xp: 70, bonusHp: 8, bonusDmg: 2 },
        mage: { level: 4, xp: 5, bonusHp: 12, bonusDmg: 3 },
        cleric: { level: 3, xp: 45, bonusHp: 8, bonusDmg: 2 },
        rogue: { level: 4, xp: 60, bonusHp: 12, bonusDmg: 3 },
        lancer: { level: 3, xp: 90, bonusHp: 8, bonusDmg: 2 },
      };
      G.boonsOwned = [BOONS[1], BOONS[0], BOONS[4]];
      G.boonFlags = { edge: true, vigor: true, focus: true };
      loadMap(3, true);
      G.round = 5; G.stats = { rounds: 24, kills: 29, damage: 512 };
      place(hero('knight'), 9, 4, 31);
      place(hero('archer'), 6, 3, 19);
      place(hero('mage'), 6, 5, 22);
      place(hero('cleric'), 7, 6, 26);
      place(hero('rogue'), 10, 5, 20);
      place(hero('lancer'), 8, 3, 27);
      const boss = foeN('boss', 0);
      place(boss, 11, 4, 38);
      place(foeN('golem', 0), 10, 2, 29);
      place(foeN('cultist', 0), 12, 2, 12);
      place(foeN('cultist', 1), 12, 7, 18);
      place(foeN('knightE', 0), 10, 7, 22);
      place(foeN('hound', 0), 8, 8, 16);
      place(foeN('hound', 1), 12, 8, 7);
      place(foeN('imp', 0), 13, 4, 14);
      boss.guard = 0;
      hero('rogue').poison = 1;
      G.log = [
        { text: '— Round 5 —', color: '#c9b18c' },
        { text: '♛ Warlord Vesskar is ENRAGED!', color: '#ff8a70' },
        { text: 'Nix hits Warlord Vesskar for 14 CRIT!', color: '#ffd970' },
        { text: '✚ Brother Ansel heals Ser Brann +13', color: '#8ae08a' },
        { text: '▶ Ser Brann (Knight) to act', color: '#a8d8ff' },
      ];
      setQueue(hero('knight'));
      G.hover = { x: 11, y: 4 }; G.cursor = { x: 11, y: 4 };
      G.inspect = boss;
      updateForecast();
      stageFloater(11, 4, 'CRIT -14', '#ffd970', true, 300);
      stageFloater(9, 4, '+13', '#8ae08a', false, 650);
      stageBurst(11, 4, '#ff6a3a', 26);
      G.banner = null;
    } else if (name === 'title') {
      G.screen = 'title'; G.map = MAPS[0];
    } else if (name === 'victory') {
      setupShot('boss');
      for (const u of G.units.filter(v => v.side === 'foe')) u.hp = 0;
      G.screen = 'victory'; G.banner = null;
      G.stats = { rounds: 27, kills: 31, damage: 604 };
    }
  }

  // ---- main loop -------------------------------------------------------------
  function frame() {
    const t = now();
    G.buttons = [];
    // expire fx
    G.floaters = G.floaters.filter(f => t - f.t0 < f.life);
    G.particles = G.particles.filter(p => t - p.t0 < p.life);
    G.projectiles = G.projectiles.filter(p => t - p.t0 < p.dur + 60);
    for (const u of G.units) if (u.flash > 0) u.flash--;

    if (G.screen === 'title') drawTitle(ctx, G, t);
    else if (G.screen === 'boon') drawBoon(ctx, G, t);
    else if (G.screen === 'victory') drawEnd(ctx, G, t, true);
    else if (G.screen === 'defeat') drawEnd(ctx, G, t, false);
    else drawBattle(ctx, G, t);
    if (G.paused && G.screen === 'battle') drawPause(ctx, G);
    if (G.help) drawHelp(ctx, G, t);
    requestAnimationFrame(frame);
  }

  if (shot) setupShot(shot);
  requestAnimationFrame(frame);
  return G;
}
