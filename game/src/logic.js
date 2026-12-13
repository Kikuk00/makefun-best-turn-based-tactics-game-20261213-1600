// EMBERWARD — pure tactics rules. No DOM, no canvas: unit-tested headlessly in Node.
// Movement (Dijkstra over terrain costs), attack ranges, combat forecasts,
// ability footprints, initiative order, enemy AI choice, victory checks.

import { COLS, ROWS, TERRAIN } from './data.js';

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const terrainAt = (map, x, y) => TERRAIN[map.rows[y][x]];

// Effective attack range: high ground extends ranged attacks by 1.
export function effRange(unit, map) {
  const t = terrainAt(map, unit.x, unit.y);
  const bonus = t.high && unit.range[1] >= 2 ? 1 : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function canAttackFrom(unit, map, fx, fy, target) {
  const probe = { ...unit, x: fx, y: fy };
  const [lo, hi] = effRange(probe, map);
  const d = Math.abs(fx - target.x) + Math.abs(fy - target.y);
  return d >= lo && d <= hi;
}

// Dijkstra movement range. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
// Occupied tiles block passage and landing (allies and foes alike).
export function reachable(unit, map, units) {
  const occupied = new Set();
  for (const u of units) if (u.hp > 0 && u !== unit) occupied.add(key(u.x, u.y));
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (best.get(key(cur.x, cur.y)).cost < cur.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny) || occupied.has(key(nx, ny))) continue;
      const t = terrainAt(map, nx, ny);
      if (!t.pass) continue;
      const cost = cur.cost + t.cost;
      if (cost > unit.move) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(key(nx, ny), node);
        queue.push(node);
      }
    }
  }
  return best;
}

// Tiles a unit could attack (red highlight): every tile in range from any
// tile it can reach this activation (or only from where it stands if moved).
export function attackTiles(unit, map, units, fromTiles) {
  const out = new Set();
  const origins = fromTiles || [...reachable(unit, map, units).values()];
  for (const o of origins) {
    const [lo, hi] = effRange({ ...unit, x: o.x, y: o.y }, map);
    for (let dx = -hi; dx <= hi; dx++) {
      for (let dy = -hi; dy <= hi; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < lo || d > hi) continue;
        const x = o.x + dx, y = o.y + dy;
        if (inBounds(x, y)) out.add(key(x, y));
      }
    }
  }
  return out;
}

// Combat forecast: damage after DEF + terrain, hit/crit chances, counterattack.
export function forecast(att, def, map, attPos) {
  const apos = attPos || att;
  const dTerr = terrainAt(map, def.x, def.y);
  const aTerr = terrainAt(map, apos.x, apos.y);
  const highBonus = aTerr.high && att.range[1] >= 2 ? 2 : 0;
  const rage = att.boons && att.boons.rage && att.hp <= att.maxHp / 2 ? 3 : 0;
  const dmg = Math.max(1, att.dmg + highBonus + rage - def.def - dTerr.def - (def.guard || 0));
  const hit = Math.max(30, Math.min(100, att.hit - dTerr.evade));
  const critDmg = Math.max(dmg + 1, Math.round(dmg * 1.5));
  let counter = null;
  if (def.hp > dmg) { // defender survives a normal hit and may strike back
    const [lo, hi] = effRange(def, map);
    const d = Math.abs(apos.x - def.x) + Math.abs(apos.y - def.y);
    if (d >= lo && d <= hi) {
      const cDmg = Math.max(1, def.dmg - att.def - aTerr.def - (att.guard || 0));
      counter = { dmg: cDmg, hit: Math.max(30, Math.min(100, def.hit - aTerr.evade)) };
    }
  }
  return { dmg, hit, crit: att.crit, critDmg, counter, lethal: dmg >= def.hp };
}

// Tiles covered by an ability aimed at (tx, ty) from unit position.
export function abilityTiles(unit, tx, ty) {
  const kind = unit.ability.kind;
  const out = [];
  const push = (x, y) => { if (inBounds(x, y)) out.push({ x, y }); };
  if (kind === 'volley') {
    push(tx, ty); push(tx + 1, ty); push(tx - 1, ty); push(tx, ty + 1); push(tx, ty - 1);
  } else if (kind === 'nova') {
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) push(tx + dx, ty + dy);
  } else if (kind === 'pierce') {
    const dx = Math.sign(tx - unit.x), dy = Math.sign(ty - unit.y);
    for (let i = 1; i <= 3; i++) push(unit.x + dx * i, unit.y + dy * i);
  } else if (kind === 'slamAoE') {
    push(unit.x + 1, unit.y); push(unit.x - 1, unit.y); push(unit.x, unit.y + 1); push(unit.x, unit.y - 1);
  } else {
    push(tx, ty);
  }
  return out;
}

export function abilityTargets(unit, map, units) {
  // Valid aim tiles for the unit's ability from where it stands.
  const [lo, hi] = unit.ability.range;
  const out = [];
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d < lo || d > hi) continue;
    if (unit.ability.kind === 'pierce' && x !== unit.x && y !== unit.y) continue;
    out.push({ x, y });
  }
  return out;
}

// Initiative: speed desc, seeded jitter breaks ties. Returns ordered units.
export function initiative(units, rng) {
  return units.filter(u => u.hp > 0)
    .map(u => ({ u, roll: u.speed * 10 + Math.floor(rng() * 9) }))
    .sort((a, b) => b.roll - a.roll)
    .map(e => e.u);
}

export function battleOutcome(units, map) {
  const heroes = units.some(u => u.side === 'hero' && u.hp > 0);
  const foes = units.filter(u => u.side === 'foe' && u.hp > 0);
  if (!heroes) return 'defeat';
  const bossMap = map.foes.some(f => f[0] === 'boss');
  if (bossMap) {
    const bossAlive = foes.some(u => u.boss);
    if (!bossAlive) return 'victory';
  } else if (foes.length === 0) return 'victory';
  return null;
}

// Enemy AI: choose a destination tile + optional target/ability.
// Scores expected damage, kill bonus, cover, high ground, and exposure to
// hero counter-range. Deterministic given the same state.
export function aiPlan(unit, map, units) {
  const heroes = units.filter(u => u.side === 'hero' && u.hp > 0);
  if (!heroes.length) return { dest: { x: unit.x, y: unit.y }, path: [{ x: unit.x, y: unit.y }], target: null };
  const reach = reachable(unit, map, units);
  let best = null;
  for (const tile of reach.values()) {
    const terr = terrainAt(map, tile.x, tile.y);
    let score = terr.def * 1.6 + terr.evade * 0.06 + (terr.high ? 2.5 : 0) - tile.cost * 0.15;
    if (terr.burn) score -= 6;
    if (terr.heal && unit.hp < unit.maxHp) score += 4;
    // Exposure: heroes who could hit this tile next round.
    let exposure = 0;
    for (const h of heroes) {
      const d = Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y);
      if (d <= h.move + h.range[1]) exposure += h.dmg * 0.22;
    }
    score -= exposure * (unit.hp < unit.maxHp * 0.4 ? 0.9 : 0.45);
    // Approach pressure: prefer closing on the nearest hero.
    const nearest = Math.min(...heroes.map(h => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
    score -= nearest * 1.15;

    // Best basic attack from this tile.
    let action = null, actionScore = 0;
    for (const h of heroes) {
      if (!canAttackFrom(unit, map, tile.x, tile.y, h)) continue;
      const f = forecast(unit, h, map, tile);
      let s = f.dmg * (f.hit / 100) * 2.2 + (f.lethal ? 40 : 0) + (h.maxHp - h.hp) * 0.12;
      if (f.counter) s -= f.counter.dmg * (f.counter.hit / 100) * 0.8;
      if (s > actionScore) { actionScore = s; action = { type: 'attack', target: h }; }
    }
    // Ability use: AoE if it catches heroes, slam if adjacent.
    if (unit.ability && unit.cd <= 0) {
      const kind = unit.ability.kind;
      if (kind === 'nova' || kind === 'volley') {
        for (const h of heroes) {
          const d = Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y);
          const [lo, hi] = unit.ability.range;
          if (d < lo || d > hi) continue;
          const tiles = abilityTiles(unit, h.x, h.y);
          const caught = heroes.filter(o => tiles.some(t => t.x === o.x && t.y === o.y));
          const s = caught.length * unit.ability.dmg * 1.9 + (caught.length >= 2 ? 14 : 0);
          if (s > actionScore + 4) { actionScore = s; action = { type: 'ability', aim: { x: h.x, y: h.y } }; }
        }
      } else if (kind === 'slamAoE') {
        const adj = heroes.filter(h => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y) === 1);
        const s = adj.length * unit.ability.dmg * 1.9;
        if (adj.length && s > actionScore + 4) { actionScore = s; action = { type: 'ability', aim: { x: tile.x, y: tile.y } }; }
      }
    }
    const total = score + actionScore;
    if (!best || total > best.total) best = { total, dest: tile, path: tile.path, action };
  }
  return { dest: { x: best.dest.x, y: best.dest.y }, path: best.path, action: best.action };
}
