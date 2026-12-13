// EMBERWARD — canvas rendering: battlefield, highlights, HUD, turn queue,
// unit card, damage forecast, terrain inspector, log, and all screens.
// Rebuilds G.buttons (hit regions) every frame for the input handler.

import { COLS, ROWS, TERRAIN, CLASSES, MAPS } from './data.js';
import { key } from './logic.js';
import { drawTerrain, drawUnit } from './art.js';

export const L = {
  W: 1280, H: 800,
  boardX: 14, boardY: 100, tile: 60,
  panelX: 868, panelW: 398,
  queueY: 706,
};
export const tileCX = (x) => L.boardX + x * L.tile + L.tile / 2;
export const tileCY = (y) => L.boardY + y * L.tile + L.tile / 2;

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Segoe UI", system-ui, sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = fill || 'rgba(34,26,20,0.94)';
  ctx.fill();
  ctx.restore();
  rr(ctx, x, y, w, h, 12);
  ctx.strokeStyle = 'rgba(255,190,110,0.35)'; ctx.lineWidth = 1.4; ctx.stroke();
  rr(ctx, x + 3, y + 3, w - 6, h - 6, 9);
  ctx.strokeStyle = 'rgba(255,220,170,0.10)'; ctx.lineWidth = 1; ctx.stroke();
}

function text(ctx, s, x, y, font, color, align) {
  ctx.font = font; ctx.fillStyle = color;
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

function wrap(ctx, s, x, y, maxW, lineH, font, color) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'left';
  const words = s.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) {
      ctx.fillText(line.trim(), x, yy); yy += lineH; line = '';
    }
    line += w + ' ';
  }
  if (line.trim()) ctx.fillText(line.trim(), x, yy);
  return yy + lineH;
}

export function button(ctx, G, x, y, w, h, id, label, opts) {
  const o = opts || {};
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (o.disabled) { grad.addColorStop(0, '#4a423a'); grad.addColorStop(1, '#38312b'); }
  else if (o.primary) { grad.addColorStop(0, hover ? '#e08a3a' : '#c96f2a'); grad.addColorStop(1, '#9a4f1c'); }
  else if (o.active) { grad.addColorStop(0, '#7a4fd0'); grad.addColorStop(1, '#5b36a8'); }
  else { grad.addColorStop(0, hover ? '#5d4c3a' : '#4d3f30'); grad.addColorStop(1, '#382c20'); }
  rr(ctx, x, y, w, h, 9);
  ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = o.disabled ? 'rgba(255,255,255,0.08)' : 'rgba(255,200,130,0.55)';
  ctx.lineWidth = 1.3; ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + (o.fontSize || 15) * 0.36,
       'bold ' + (o.fontSize || 15) + 'px ' + SANS,
       o.disabled ? '#8d8274' : '#fff3e0', 'center');
  if (!o.disabled) G.buttons.push({ x, y, w, h, id });
  return hover;
}

function drawBoard(ctx, G, t) {
  const map = G.map;
  // board frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 6;
  rr(ctx, L.boardX - 6, L.boardY - 6, COLS * L.tile + 12, ROWS * L.tile + 12, 12);
  ctx.fillStyle = '#241a12'; ctx.fill();
  ctx.restore();
  rr(ctx, L.boardX - 6, L.boardY - 6, COLS * L.tile + 12, ROWS * L.tile + 12, 12);
  ctx.strokeStyle = 'rgba(255,190,110,0.4)'; ctx.lineWidth = 1.6; ctx.stroke();

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      drawTerrain(ctx, map.rows[y][x], L.boardX + x * L.tile, L.boardY + y * L.tile,
                  L.tile, x, y, map.theme, t);
    }
  }

  // attack-range highlight (red) under movement highlight edges
  if (G.atkTiles && G.phase === 'player' && !G.acted) {
    for (const k of G.atkTiles) {
      const [x, y] = k.split(',').map(Number);
      if (G.reach && G.reach.has(k)) continue;
      ctx.fillStyle = 'rgba(230,60,45,0.32)';
      ctx.fillRect(L.boardX + x * L.tile + 1, L.boardY + y * L.tile + 1, L.tile - 2, L.tile - 2);
      ctx.strokeStyle = 'rgba(255,110,85,0.45)'; ctx.lineWidth = 1;
      ctx.strokeRect(L.boardX + x * L.tile + 1.5, L.boardY + y * L.tile + 1.5, L.tile - 3, L.tile - 3);
    }
  }
  // movement-range highlight (blue)
  if (G.reach && G.phase === 'player' && !G.moved) {
    for (const node of G.reach.values()) {
      if (node.cost === 0) continue;
      ctx.fillStyle = 'rgba(70,150,255,0.34)';
      ctx.fillRect(L.boardX + node.x * L.tile + 1, L.boardY + node.y * L.tile + 1, L.tile - 2, L.tile - 2);
      ctx.strokeStyle = 'rgba(150,205,255,0.5)'; ctx.lineWidth = 1;
      ctx.strokeRect(L.boardX + node.x * L.tile + 1.5, L.boardY + node.y * L.tile + 1.5, L.tile - 3, L.tile - 3);
    }
  }
  // path preview to hovered reachable tile
  if (G.hover && G.reach && !G.moved && G.phase === 'player') {
    const node = G.reach.get(key(G.hover.x, G.hover.y));
    if (node && node.path.length > 1) {
      ctx.strokeStyle = 'rgba(255,240,190,0.95)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.setLineDash([1, 9]);
      ctx.beginPath();
      node.path.forEach((p, i) => {
        const cx = tileCX(p.x), cy = tileCY(p.y);
        i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
      });
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#fff3c8';
      ctx.beginPath(); ctx.arc(tileCX(G.hover.x), tileCY(G.hover.y), 6, 0, 7); ctx.fill();
    }
  }
  // ability aim footprint
  if (G.mode === 'ability' && G.abilityTiles) {
    for (const p of G.abilityTiles) {
      ctx.fillStyle = 'rgba(255,140,30,0.42)';
      ctx.fillRect(L.boardX + p.x * L.tile + 1, L.boardY + p.y * L.tile + 1, L.tile - 2, L.tile - 2);
      ctx.strokeStyle = 'rgba(255,200,110,0.95)'; ctx.lineWidth = 2;
      ctx.strokeRect(L.boardX + p.x * L.tile + 2, L.boardY + p.y * L.tile + 2, L.tile - 4, L.tile - 4);
    }
  }
  if (G.mode === 'ability' && G.abilityAimSet) {
    for (const k of G.abilityAimSet) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,190,80,0.13)';
      ctx.fillRect(L.boardX + x * L.tile + 1, L.boardY + y * L.tile + 1, L.tile - 2, L.tile - 2);
    }
  }

  // units sorted by row for overlap
  const sorted = [...G.units].filter(u => u.hp > 0).sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const cx = u.drawX != null ? u.drawX : tileCX(u.x);
    const cy = u.drawY != null ? u.drawY : tileCY(u.y) + 16;
    const exhausted = G.queue.indexOf(u) < G.turnIdx && G.queue.includes(u);
    drawUnit(ctx, u, cx, cy, 52, {
      active: u === G.active, exhausted: exhausted && u !== G.active,
      t, bobPhase: u.id * 1.7,
    });
    if (u === G.inspect && u !== G.active) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.ellipse(cx, cy + 3, 27, 10, 0, 0, 7); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // cursor
  if (G.cursor && G.screen === 'battle') {
    const x = L.boardX + G.cursor.x * L.tile, y = L.boardY + G.cursor.y * L.tile;
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.6;
    const c = 13;
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + L.tile, y, -1, 1], [x, y + L.tile, 1, -1], [x + L.tile, y + L.tile, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * c);
      ctx.stroke();
    }
  }

  // projectiles
  for (const p of G.projectiles) {
    const f = Math.min(1, (t - p.t0) / p.dur);
    const x = p.x1 + (p.x2 - p.x1) * f;
    const y = p.y1 + (p.y2 - p.y1) * f - Math.sin(f * Math.PI) * (p.arc || 26);
    if (p.kind === 'arrow') {
      const ang = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.strokeStyle = '#e8d9b0'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(9, 0); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.beginPath();
      ctx.moveTo(13, 0); ctx.lineTo(6, -3.4); ctx.lineTo(6, 3.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    } else {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 15);
      g.addColorStop(0, '#fff3d0'); g.addColorStop(0.5, p.color || '#ff9a2e'); g.addColorStop(1, 'rgba(255,100,20,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill();
    }
  }

  // particles
  for (const p of G.particles) {
    const age = (t - p.t0) / p.life;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x + p.vx * age * 60, p.y + p.vy * age * 60 + age * age * 30, p.size * (1 - age * 0.5), 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // floating combat text
  for (const f of G.floaters) {
    const age = (t - f.t0) / f.life;
    if (age < 0 || age > 1) continue;
    const y = f.y - age * 46;
    ctx.globalAlpha = age > 0.75 ? (1 - age) * 4 : 1;
    ctx.font = 'bold ' + (f.big ? 30 : 21) + 'px ' + SANS;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(20,12,6,0.9)';
    ctx.strokeText(f.text, f.x, y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, y);
  }
  ctx.globalAlpha = 1;
}

function drawTopBar(ctx, G) {
  const grad = ctx.createLinearGradient(0, 0, 0, 88);
  grad.addColorStop(0, '#332619'); grad.addColorStop(1, '#211810');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, L.W, 88);
  ctx.fillStyle = 'rgba(255,190,110,0.5)'; ctx.fillRect(0, 87, L.W, 1.6);
  // flame sigil
  const fg = ctx.createRadialGradient(40, 40, 2, 40, 40, 24);
  fg.addColorStop(0, '#fff3d0'); fg.addColorStop(0.5, '#ff9a2e'); fg.addColorStop(1, 'rgba(255,100,20,0)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(28, 58); ctx.quadraticCurveTo(24, 34, 40, 14);
  ctx.quadraticCurveTo(56, 34, 52, 58); ctx.quadraticCurveTo(40, 66, 28, 58);
  ctx.fill();
  text(ctx, 'EMBERWARD', 70, 42, 'bold 30px ' + SERIF, '#ffd9a0');
  text(ctx, '6 classes · 4 maps · 9 terrains', 72, 66, '13px ' + SANS, '#c9b18c');
  if (G.screen === 'battle' || G.screen === 'boon') {
    text(ctx, G.map.name, 430, 38, 'bold 21px ' + SERIF, '#fff3e0');
    text(ctx, '🎯 ' + G.map.objective, 430, 63, '14px ' + SANS, '#e8cf9f');
    if (G.screen === 'boon') {
      const next = MAPS[G.mapIdx + 1];
      text(ctx, 'Map cleared!', 830, 38, 'bold 19px ' + SANS, '#ffd970');
      text(ctx, next ? 'Next: ' + next.name : '', 830, 63, '14px ' + SANS, '#e8cf9f');
    } else {
      const foes = G.units.filter(u => u.side === 'foe' && u.hp > 0).length;
      const heroes = G.units.filter(u => u.side === 'hero' && u.hp > 0).length;
      text(ctx, 'Round ' + G.round, 830, 38, 'bold 19px ' + SANS, '#ffd9a0');
      text(ctx, 'Heroes ' + heroes + '/6   Foes left ' + foes, 830, 63, '14px ' + SANS, '#e8cf9f');
    }
  }
  button(ctx, G, 1086, 18, 52, 40, 'pause', '❚❚', { fontSize: 15 });
  button(ctx, G, 1146, 18, 52, 40, 'mute', G.muted ? '🔇' : '🔊', { fontSize: 17 });
  button(ctx, G, 1206, 18, 52, 40, 'help', '?', { fontSize: 20 });
  text(ctx, 'Pause    Sound    Help', 1086, 76, '11px ' + SANS, '#a68d68');
}

function drawQueue(ctx, G, t) {
  panel(ctx, 14, L.queueY, 840, 82);
  text(ctx, 'TURN ORDER', 28, L.queueY + 22, 'bold 12px ' + SANS, '#c9b18c');
  text(ctx, G.phase === 'enemy' ? '— enemy activating…' : G.active ? '— ' + G.active.displayName + ' to act' : '',
       118, L.queueY + 22, '13px ' + SANS, G.phase === 'enemy' ? '#ff9a80' : '#a8d8ff');
  const order = G.queue.filter(u => u.hp > 0);
  const slotW = Math.min(58, 800 / Math.max(1, order.length));
  order.forEach((u, i) => {
    const cx = 44 + i * slotW + slotW / 2 - 14;
    const cy = L.queueY + 52;
    const idx = G.queue.indexOf(u);
    const done = idx < G.turnIdx;
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7);
    ctx.fillStyle = u === G.active ? '#6d4a1e' : done ? '#2c241c' : u.side === 'hero' ? '#274058' : '#55241e';
    ctx.fill();
    ctx.strokeStyle = u === G.active ? '#ffd970' : u.side === 'hero' ? '#5aaaff' : '#ff6a55';
    ctx.lineWidth = u === G.active ? 3 : 1.6; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, 20, 0, 7); ctx.clip();
    const ghost = { ...u, hp: u.hp, poison: 0, stun: 0, guard: 0, level: 1 };
    drawUnit(ctx, ghost, cx, cy + 17, 34, { t, exhausted: done });
    ctx.restore();
    // mini hp
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(cx - 17, cy + 23, 34, 4.6);
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#5fc45e' : '#e04a3a';
    ctx.fillRect(cx - 17, cy + 23, 34 * Math.max(0, u.hp / u.maxHp), 4.6);
    if (u === G.active) {
      text(ctx, '▼', cx, cy - 26, 'bold 13px ' + SANS, '#ffd970', 'center');
    }
  });
}

function statLine(ctx, label, value, x, y, w) {
  text(ctx, label, x, y, '12.5px ' + SANS, '#b8a37e');
  text(ctx, String(value), x + w, y, 'bold 13.5px ' + SANS, '#fff3e0', 'right');
}

function drawSidePanel(ctx, G, t) {
  const x = L.panelX, w = L.panelW;
  panel(ctx, x, 100, w, 688);
  let y = 126;
  const u = G.inspect || G.active;
  if (u) {
    // portrait + name
    ctx.beginPath(); ctx.arc(x + 52, y + 26, 38, 0, 7);
    ctx.fillStyle = u.side === 'hero' ? '#274058' : '#55241e'; ctx.fill();
    ctx.strokeStyle = u.side === 'hero' ? '#5aaaff' : '#ff6a55'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.arc(x + 52, y + 26, 37, 0, 7); ctx.clip();
    drawUnit(ctx, { ...u, poison: 0, stun: 0, guard: 0, level: 1 }, x + 52, y + 58, 62, { t });
    ctx.restore();
    text(ctx, u.displayName, x + 104, y + 18, 'bold 21px ' + SERIF, '#fff3e0');
    const sub = u.side === 'hero'
      ? CLASSES[u.kind].name + ' · Level ' + u.level + ' · XP ' + u.xp + '/' + (u.level * 100)
      : u.className + (u.boss ? ' · BOSS' : '');
    text(ctx, sub, x + 104, y + 40, '13.5px ' + SANS, '#e8cf9f');
    // HP bar big
    const bw = w - 122;
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, x + 104, y + 50, bw, 17, 5); ctx.fill();
    const frac = Math.max(0, u.hp / u.maxHp);
    const hg = ctx.createLinearGradient(x + 104, 0, x + 104 + bw, 0);
    hg.addColorStop(0, frac > 0.35 ? '#4da34d' : '#c23a2a');
    hg.addColorStop(1, frac > 0.35 ? '#7ed67a' : '#e86a4a');
    ctx.fillStyle = hg; rr(ctx, x + 104, y + 50, Math.max(8, bw * frac), 17, 5); ctx.fill();
    text(ctx, u.hp + ' / ' + u.maxHp + ' HP', x + 104 + bw / 2, y + 63, 'bold 12.5px ' + SANS, '#ffffff', 'center');
    y += 86;
    // stats grid 2 cols
    const colW = (w - 48) / 2;
    const stats = [
      ['⚔ Damage', u.dmg], ['🎯 Hit / Crit', u.hit + '% / ' + u.crit + '%'],
      ['➤ Move', u.move], ['◎ Range', u.range[0] + '–' + u.range[1]],
      ['⛨ DEF', u.def + (u.guard ? ' (+' + u.guard + ' guard)' : '')], ['⚡ Speed', u.speed],
    ];
    stats.forEach(([label, val], i) => {
      statLine(ctx, label, val, x + 20 + (i % 2) * (colW + 8), y + Math.floor(i / 2) * 21, colW);
    });
    y += 66;
    if (u.ability) {
      const ready = u.cd <= 0;
      rr(ctx, x + 16, y, w - 32, 52, 9);
      ctx.fillStyle = ready ? 'rgba(122,79,208,0.28)' : 'rgba(255,255,255,0.05)'; ctx.fill();
      ctx.strokeStyle = ready ? 'rgba(190,150,255,0.7)' : 'rgba(255,255,255,0.14)'; ctx.stroke();
      text(ctx, '✦ ' + u.ability.name + (ready ? '  — READY' : '  — cooldown ' + u.cd),
           x + 28, y + 21, 'bold 14.5px ' + SANS, ready ? '#dcc6ff' : '#a99a86');
      if (u.ability.desc) wrap(ctx, u.ability.desc, x + 28, y + 39, w - 56, 15, '12px ' + SANS, '#cbb894');
      y += 62;
    }
    const status = [];
    if (u.poison > 0) status.push('☠ Poisoned (' + u.poison + ')');
    if (u.stun > 0) status.push('✦ Stunned');
    if (u.guard > 0) status.push('⛨ Guarding');
    if (status.length) {
      text(ctx, status.join('   '), x + 20, y + 4, 'bold 13px ' + SANS, '#ffb03a');
      y += 20;
    }
  }

  // forecast OR terrain inspector
  if (G.forecastInfo) {
    const f = G.forecastInfo;
    rr(ctx, x + 16, y, w - 32, 118, 10);
    ctx.fillStyle = 'rgba(120,30,20,0.35)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,120,90,0.75)'; ctx.lineWidth = 1.6; ctx.stroke();
    text(ctx, '⚔ DAMAGE FORECAST' + (f.note ? '  (' + f.note + ')' : ''), x + 28, y + 24, 'bold 14px ' + SANS, '#ffb59a');
    text(ctx, f.att.displayName + '  →  ' + f.def.displayName, x + 28, y + 46, 'bold 15.5px ' + SANS, '#fff3e0');
    text(ctx, f.f.dmg + ' dmg', x + 28, y + 74, 'bold 24px ' + SANS, '#ffd970');
    text(ctx, f.f.hit + '% hit · ' + f.f.crit + '% crit (' + f.f.critDmg + ')',
         x + 128, y + 74, '14px ' + SANS, '#f0dcba');
    const defAfter = Math.max(0, f.def.hp - f.f.dmg);
    text(ctx, f.f.lethal ? '☠ LETHAL — target falls!' : 'Target HP ' + f.def.hp + ' → ' + defAfter,
         x + 28, y + 96, 'bold 13.5px ' + SANS, f.f.lethal ? '#ff7a5e' : '#cbb894');
    text(ctx, f.f.counter ? '↩ Counter: ' + f.f.counter.dmg + ' dmg at ' + f.f.counter.hit + '%'
                          : '↩ No counterattack',
         x + w - 28, y + 96, '13px ' + SANS, '#cbb894', 'right');
    y += 128;
  } else if (G.hover) {
    const ch = G.map.rows[G.hover.y][G.hover.x];
    const terr = TERRAIN[ch];
    rr(ctx, x + 16, y, w - 32, 74, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.05)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,130,0.3)'; ctx.stroke();
    // mini terrain swatch
    ctx.save();
    rr(ctx, x + 28, y + 14, 46, 46, 7); ctx.clip();
    drawTerrain(ctx, ch, x + 28, y + 14, 46, G.hover.x, G.hover.y, G.map.theme, t);
    ctx.restore();
    text(ctx, terr.name, x + 88, y + 32, 'bold 16px ' + SERIF, '#fff3e0');
    wrap(ctx, terr.desc, x + 88, y + 52, w - 120, 16, '12.5px ' + SANS, '#cbb894');
    y += 84;
  }

  // action buttons
  const canAct = G.phase === 'player' && G.active && G.active.side === 'hero' && !G.busy;
  const bw2 = (w - 44) / 2;
  const ab = G.active && G.active.ability;
  button(ctx, G, x + 16, y, bw2, 46, 'ability',
         ab ? '✦ ' + ab.name + (G.active.cd > 0 ? ' (' + G.active.cd + ')' : '') : '✦ Ability',
         { disabled: !canAct || G.acted || !ab || G.active.cd > 0, active: G.mode === 'ability', fontSize: 14 });
  button(ctx, G, x + 28 + bw2, y, bw2, 46, 'undo', '↩ Undo Move',
         { disabled: !canAct || !G.moved || G.acted, fontSize: 14 });
  y += 56;
  button(ctx, G, x + 16, y, bw2, 46, 'wait', '⛨ Wait (+DEF)', { disabled: !canAct, fontSize: 14 });
  button(ctx, G, x + 28 + bw2, y, bw2, 46, 'endturn', '⏭ End Turn  [E]',
         { disabled: !canAct, primary: true, fontSize: 15 });
  y += 60;
  text(ctx, G.mode === 'ability'
        ? 'Choose a target tile for ' + (ab ? ab.name : '') + ' — Esc to cancel'
        : G.phase === 'enemy' ? 'Enemy is acting… watch the turn order below.'
        : G.moved ? 'Now attack a red tile, use your ability, Wait or End Turn.'
        : 'Blue = move range · Red = attack range · Click a foe to strike.',
       x + 20, y, '12.5px ' + SANS, '#a8d8ff');
  y += 14;
  // battle log
  rr(ctx, x + 16, y, w - 32, 788 - y - 8, 10);
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,200,130,0.18)'; ctx.stroke();
  text(ctx, 'BATTLE LOG', x + 28, y + 20, 'bold 11.5px ' + SANS, '#c9b18c');
  const lines = G.log.slice(-6);
  lines.forEach((entry, i) => {
    text(ctx, entry.text, x + 28, y + 42 + i * 19, '12.5px ' + SANS, entry.color || '#e0cda6');
  });
}

function drawBanner(ctx, G, t) {
  if (!G.banner || t > G.banner.until) return;
  const remain = G.banner.until - t;
  const alpha = Math.min(1, remain / 350, (t - G.banner.t0) / 180 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, alpha);
  const w = 640, x = (L.W - w) / 2 - 90, y = 150;
  const grad = ctx.createLinearGradient(x, y, x + w, y);
  grad.addColorStop(0, 'rgba(30,16,10,0)');
  grad.addColorStop(0.18, G.banner.color || 'rgba(120,30,20,0.92)');
  grad.addColorStop(0.82, G.banner.color || 'rgba(120,30,20,0.92)');
  grad.addColorStop(1, 'rgba(30,16,10,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, G.banner.sub ? 84 : 62);
  ctx.fillStyle = 'rgba(255,210,140,0.8)';
  ctx.fillRect(x + 60, y, w - 120, 2);
  ctx.fillRect(x + 60, y + (G.banner.sub ? 82 : 60), w - 120, 2);
  text(ctx, G.banner.text, x + w / 2, y + 42, 'bold 34px ' + SERIF, '#fff3e0', 'center');
  if (G.banner.sub) text(ctx, G.banner.sub, x + w / 2, y + 68, '15px ' + SANS, '#ffd9a0', 'center');
  ctx.restore();
}

function drawBossBar(ctx, G) {
  const boss = G.units.find(u => u.boss && u.hp > 0);
  if (!boss || G.screen !== 'battle') return;
  const w = 560, x = 140, y = L.boardY + 10;
  panel(ctx, x, y, w, 46, 'rgba(40,12,10,0.92)');
  text(ctx, '♛ ' + boss.displayName + (boss.hp <= boss.maxHp / 2 ? ' — ENRAGED' : ''),
       x + 18, y + 20, 'bold 15px ' + SERIF, '#ffb59a');
  text(ctx, boss.hp + ' / ' + boss.maxHp, x + w - 18, y + 20, 'bold 14px ' + SANS, '#fff3e0', 'right');
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; rr(ctx, x + 18, y + 27, w - 36, 11, 5); ctx.fill();
  const frac = boss.hp / boss.maxHp;
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, '#a3231b'); g.addColorStop(1, '#ff7a3a');
  ctx.fillStyle = g; rr(ctx, x + 18, y + 27, Math.max(10, (w - 36) * frac), 11, 5); ctx.fill();
}

export function drawBattle(ctx, G, t) {
  ctx.fillStyle = '#1a130e'; ctx.fillRect(0, 0, L.W, L.H);
  drawTopBar(ctx, G);
  drawBoard(ctx, G, t);
  drawBossBar(ctx, G);
  drawQueue(ctx, G, t);
  drawSidePanel(ctx, G, t);
  drawBanner(ctx, G, t);
}

// ---- full screens --------------------------------------------------------

function backdrop(ctx, G, t) {
  ctx.fillStyle = '#1a130e'; ctx.fillRect(0, 0, L.W, L.H);
  if (G.map) {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      drawTerrain(ctx, G.map.rows[y][x], x * 92, y * 82, 92, x, y, G.map.theme, t);
    }
  }
  const g = ctx.createLinearGradient(0, 0, 0, L.H);
  g.addColorStop(0, 'rgba(16,10,7,0.72)');
  g.addColorStop(0.5, 'rgba(16,10,7,0.55)');
  g.addColorStop(1, 'rgba(16,10,7,0.86)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, L.W, L.H);
}

export function drawTitle(ctx, G, t) {
  backdrop(ctx, G, t);
  // ember particles drifting
  for (let i = 0; i < 42; i++) {
    const px = (i * 173 + t * 0.012 * (1 + (i % 5))) % L.W;
    const py = L.H - ((i * 97 + t * 0.03 * (1 + (i % 3))) % (L.H + 40));
    ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(t * 0.002 + i));
    ctx.fillStyle = '#ffb03a';
    ctx.beginPath(); ctx.arc(px, py, 1.6 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  text(ctx, '⚔  A TURN-BASED TACTICS CAMPAIGN  ⚔', L.W / 2, 108, 'bold 16px ' + SANS, '#e8cf9f', 'center');
  ctx.save();
  ctx.shadowColor = 'rgba(255,110,30,0.65)'; ctx.shadowBlur = 34;
  text(ctx, 'EMBERWARD', L.W / 2, 192, 'bold 96px ' + SERIF, '#ffd9a0', 'center');
  ctx.restore();
  text(ctx, '6 CLASSES · 4 MAPS · 9 TERRAINS · 1 ASH WARLORD', L.W / 2, 232, 'bold 21px ' + SANS, '#fff3e0', 'center');
  text(ctx, 'Lead six wardens through meadow, river and fortress to the Throne of Cinders.',
       L.W / 2, 264, '17px ' + SERIF, '#e0cda6', 'center');
  text(ctx, 'Initiative turn order · damage forecasts · counterattacks · poison, stun & AoE abilities · boons between maps',
       L.W / 2, 290, '14px ' + SANS, '#c9b18c', 'center');

  // hero roster strip
  const heroes = G.titleHeroes || [];
  heroes.forEach((u, i) => {
    const cx = L.W / 2 + (i - 2.5) * 150, cy = 420;
    panel(ctx, cx - 66, cy - 92, 132, 178, 'rgba(34,26,20,0.9)');
    drawUnit(ctx, u, cx, cy + 6, 64, { t, bobPhase: i * 1.3, active: false });
    text(ctx, u.displayName, cx, cy + 42, 'bold 14.5px ' + SERIF, '#fff3e0', 'center');
    text(ctx, CLASSES[u.kind].name, cx, cy + 61, '12.5px ' + SANS, '#e8cf9f', 'center');
    text(ctx, 'HP ' + u.maxHp + ' · DMG ' + u.dmg + ' · MOV ' + u.move, cx, cy + 78, '11px ' + SANS, '#b8a37e', 'center');
  });

  button(ctx, G, L.W / 2 - 170, 540, 340, 62, 'start', '▶  START CAMPAIGN', { primary: true, fontSize: 21 });
  button(ctx, G, L.W / 2 - 170, 616, 340, 50, 'help', '📖  HOW TO PLAY', { fontSize: 17 });
  text(ctx, 'Mouse: click to move & attack · Keys: WASD/arrows cursor · Enter confirm · E end turn · Q ability · Tab cycle · M mute',
       L.W / 2, 712, '13.5px ' + SANS, '#c9b18c', 'center');
  text(ctx, 'Offline · no downloads · synthesized sound', L.W / 2, 738, '12.5px ' + SANS, '#8d7a5c', 'center');
}

export function drawHelp(ctx, G, t) {
  ctx.fillStyle = 'rgba(10,7,5,0.78)'; ctx.fillRect(0, 0, L.W, L.H);
  panel(ctx, 90, 56, 1100, 688);
  text(ctx, '📖 HOW TO PLAY — EMBERWARD', L.W / 2, 104, 'bold 30px ' + SERIF, '#ffd9a0', 'center');
  let y = 140;
  const lines = [
    'Units act in INITIATIVE order (speed-based) — watch the TURN ORDER strip. On your activation: move (blue tiles), then attack a red tile or use your ✦ ability. Undo Move works until you act.',
    'Hover a foe for the DAMAGE FORECAST: damage, hit %, crit % and whether it will counterattack. Click a foe you can reach and your hero moves into range and strikes.',
    'WAIT grants +2 DEF until your next activation. Terrain matters: forests hide you, hills extend ranged attacks, shrines heal, ash burns. Between maps, pick 1 of 3 BOONS and your heroes level up from XP.',
  ];
  for (const s of lines) y = wrap(ctx, s, 140, y, 1000, 21, '15px ' + SANS, '#f0dcba') + 8;
  // class table
  text(ctx, 'THE SIX WARDENS', 140, y + 8, 'bold 16px ' + SANS, '#ffd9a0');
  y += 34;
  Object.values(CLASSES).forEach((c, i) => {
    const cx = 140 + (i % 3) * 345, cy = y + Math.floor(i / 3) * 74;
    text(ctx, c.hero + ' — ' + c.name, cx, cy, 'bold 15px ' + SANS, '#fff3e0');
    text(ctx, 'HP ' + c.hp + ' · MOV ' + c.move + ' · RNG ' + c.range[0] + '–' + c.range[1] +
              ' · DMG ' + c.dmg + ' · HIT ' + c.hit + '%', cx, cy + 20, '12.5px ' + SANS, '#cbb894');
    text(ctx, '✦ ' + c.ability.name + ' (cd ' + c.ability.cd + ')', cx, cy + 39, '12.5px ' + SANS, '#dcc6ff');
  });
  y += 160;
  text(ctx, 'TERRAIN', 140, y, 'bold 16px ' + SANS, '#ffd9a0');
  y += 16;
  Object.values(TERRAIN).forEach((terr, i) => {
    const cx = 140 + (i % 3) * 345, cy = y + Math.floor(i / 3) * 40;
    text(ctx, '• ' + terr.name, cx, cy + 16, 'bold 13.5px ' + SANS, '#fff3e0');
    text(ctx, terr.desc, cx, cy + 33, '11.5px ' + SANS, '#cbb894');
  });
  y += 140;
  text(ctx, 'CONTROLS — Mouse click move/attack · WASD/arrows cursor · Enter/Space confirm · Q ability · U undo · G wait · E end turn · Tab cycle heroes · Esc pause/cancel · M mute · H help',
       L.W / 2, y + 6, '13px ' + SANS, '#a8d8ff', 'center');
  button(ctx, G, L.W / 2 - 110, 676, 220, 48, 'closehelp', 'CLOSE', { primary: true, fontSize: 16 });
}

export function drawPause(ctx, G) {
  ctx.fillStyle = 'rgba(10,7,5,0.72)'; ctx.fillRect(0, 0, L.W, L.H);
  panel(ctx, L.W / 2 - 210, 220, 420, 360);
  text(ctx, '❚❚ PAUSED', L.W / 2, 290, 'bold 36px ' + SERIF, '#ffd9a0', 'center');
  text(ctx, G.map ? G.map.name + ' · Round ' + G.round : '', L.W / 2, 322, '15px ' + SANS, '#e8cf9f', 'center');
  button(ctx, G, L.W / 2 - 140, 348, 280, 52, 'resume', '▶ RESUME', { primary: true, fontSize: 17 });
  button(ctx, G, L.W / 2 - 140, 412, 280, 52, 'restartmap', '↻ RESTART MAP', { fontSize: 16 });
  button(ctx, G, L.W / 2 - 140, 476, 280, 52, 'quit', '⌂ QUIT TO TITLE', { fontSize: 16 });
}

export function drawBoon(ctx, G, t) {
  backdrop(ctx, G, t);
  drawTopBar(ctx, G);
  text(ctx, '🏆 ' + G.map.short.toUpperCase() + ' CLEARED!', L.W / 2, 150, 'bold 42px ' + SERIF, '#ffd970', 'center');
  text(ctx, 'The wardens rest, mend wounds (+50% HP) and choose a blessing before the next map.',
       L.W / 2, 182, '16px ' + SANS, '#f0dcba', 'center');
  // party status
  const heroes = G.units.filter(u => u.side === 'hero');
  heroes.forEach((u, i) => {
    const cx = L.W / 2 + (i - 2.5) * 168, cy = 292;
    panel(ctx, cx - 78, cy - 78, 156, 150, 'rgba(34,26,20,0.92)');
    drawUnit(ctx, { ...u, hp: Math.max(1, u.hp), level: 1, poison: 0, stun: 0, guard: 0 }, cx, cy - 2, 52, { t, bobPhase: i });
    text(ctx, u.displayName, cx, cy + 34, 'bold 13.5px ' + SERIF, '#fff3e0', 'center');
    text(ctx, CLASSES[u.kind].name + ' · Lv ' + u.level, cx, cy + 52, '12px ' + SANS, '#ffd970', 'center');
    // xp bar
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(ctx, cx - 58, cy + 58, 116, 8, 4); ctx.fill();
    ctx.fillStyle = '#b48ae8';
    rr(ctx, cx - 58, cy + 58, 116 * Math.min(1, u.xp / (u.level * 100)), 8, 4); ctx.fill();
  });
  text(ctx, '✦ CHOOSE 1 OF 3 BOONS ✦', L.W / 2, 420, 'bold 24px ' + SERIF, '#dcc6ff', 'center');
  (G.boonChoices || []).forEach((b, i) => {
    const cx = L.W / 2 + (i - 1) * 330, cy = 560;
    const hover = G.mouse.x >= cx - 148 && G.mouse.x <= cx + 148 && G.mouse.y >= cy - 108 && G.mouse.y <= cy + 108;
    panel(ctx, cx - 148, cy - 108, 296, 216, hover ? 'rgba(70,44,90,0.96)' : 'rgba(44,32,52,0.94)');
    text(ctx, b.icon, cx, cy - 34, '54px ' + SANS, '#ffd970', 'center');
    text(ctx, b.name, cx, cy + 14, 'bold 21px ' + SERIF, '#fff3e0', 'center');
    wrap(ctx, b.desc, cx - 124, cy + 42, 248, 20, '14.5px ' + SANS, '#e0cda6');
    G.buttons.push({ x: cx - 148, y: cy - 108, w: 296, h: 216, id: 'boon' + i });
  });
  if (G.boonsOwned && G.boonsOwned.length) {
    text(ctx, 'Boons held: ' + G.boonsOwned.map(b => b.icon + ' ' + b.name).join('   '),
         L.W / 2, 730, '14px ' + SANS, '#c9b18c', 'center');
  }
}

export function drawEnd(ctx, G, t, victory) {
  backdrop(ctx, G, t);
  if (victory) {
    for (let i = 0; i < 70; i++) { // confetti embers
      const px = (i * 211 + Math.sin(t * 0.001 + i) * 30) % L.W;
      const py = (i * 131 + t * 0.05 * (1 + (i % 4))) % (L.H + 30);
      ctx.fillStyle = ['#ffd970', '#ff9a2e', '#7ed67a', '#a8d8ff'][i % 4];
      ctx.save(); ctx.translate(px, py); ctx.rotate(t * 0.003 + i);
      ctx.fillRect(-4, -2, 8, 4); ctx.restore();
    }
  }
  text(ctx, victory ? '♛ THE THRONE IS COLD' : '☠ THE WARDENS FALL', L.W / 2, 170,
       'bold 58px ' + SERIF, victory ? '#ffd970' : '#ff8a70', 'center');
  text(ctx, victory
        ? 'Warlord Vesskar is ash on the wind. The ember meadows bloom again.'
        : 'The ash horde overruns ' + (G.map ? G.map.short : 'the field') + '. Regroup and try again, Warden.',
       L.W / 2, 208, '17px ' + SERIF, '#f0dcba', 'center');
  panel(ctx, L.W / 2 - 300, 248, 600, 252);
  const s = G.stats;
  const rows = [
    ['Maps cleared', (victory ? 4 : G.mapIdx) + ' / 4'],
    ['Rounds fought', s.rounds],
    ['Foes defeated', s.kills],
    ['Damage dealt', s.damage],
    ['Heroes standing', G.units.filter(u => u.side === 'hero' && u.hp > 0).length + ' / 6'],
    ['Boons claimed', G.boonsOwned.length],
  ];
  rows.forEach(([label, val], i) => {
    const y = 296 + i * 36;
    text(ctx, label, L.W / 2 - 240, y, '16px ' + SANS, '#cbb894');
    text(ctx, String(val), L.W / 2 + 240, y, 'bold 18px ' + SANS, '#fff3e0', 'right');
  });
  // surviving heroes parade
  G.units.filter(u => u.side === 'hero').forEach((u, i) => {
    const cx = L.W / 2 + (i - 2.5) * 120;
    drawUnit(ctx, { ...u, hp: Math.max(1, u.hp), level: 1, poison: 0, stun: 0, guard: 0 }, cx, 586, 56,
             { t, bobPhase: i * 1.4, exhausted: u.hp <= 0 });
    text(ctx, u.displayName, cx, 616, '12.5px ' + SANS, u.hp > 0 ? '#fff3e0' : '#8d8274', 'center');
    text(ctx, 'Lv ' + u.level, cx, 634, '11.5px ' + SANS, '#ffd970', 'center');
  });
  if (victory) {
    button(ctx, G, L.W / 2 - 170, 664, 340, 56, 'again', '▶ PLAY AGAIN', { primary: true, fontSize: 19 });
  } else {
    button(ctx, G, L.W / 2 - 340, 664, 320, 56, 'retry', '↻ RETRY THIS MAP', { primary: true, fontSize: 18 });
    button(ctx, G, L.W / 2 + 20, 664, 320, 56, 'quit', '⌂ TITLE SCREEN', { fontSize: 18 });
  }
}
