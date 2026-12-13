// EMBERWARD — procedural canvas art. Every terrain tile and unit sprite is
// drawn with code: layered pines, brick walls, shrine glow, and a distinct
// silhouette per class (hood, helm, staff, lance, horns, golem bulk...).

export function hashRand(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + (salt || 0) * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

const THEMES = {
  meadow:   { a: '#7fa653', b: '#74984b', dark: '#5d7f3a', light: '#93b864' },
  river:    { a: '#6f9a58', b: '#64904f', dark: '#4e743c', light: '#83ad68' },
  fortress: { a: '#8a7f6d', b: '#7e7362', dark: '#665c4c', light: '#9a8e78' },
  throne:   { a: '#6b5a52', b: '#60504a', dark: '#4a3d38', light: '#7c6960' },
};

export function drawTerrain(ctx, ch, px, py, s, gx, gy, theme, t) {
  const th = THEMES[theme] || THEMES.meadow;
  const r = (salt) => hashRand(gx, gy, salt);
  // base
  ctx.fillStyle = (gx + gy) % 2 ? th.a : th.b;
  if (ch === '~') ctx.fillStyle = '#2e6b8a';
  if (ch === 'A') ctx.fillStyle = (gx + gy) % 2 ? '#5a4a44' : '#53423d';
  if (ch === 'R' || ch === '#') ctx.fillStyle = '#7d766c';
  if (ch === '=') ctx.fillStyle = '#8a6f4d';
  ctx.fillRect(px, py, s, s);
  // soft vignette per tile
  const grad = ctx.createRadialGradient(px + s / 2, py + s / 2, s * 0.2, px + s / 2, py + s / 2, s * 0.75);
  grad.addColorStop(0, 'rgba(255,255,240,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, s, s);

  if (ch === '.' || ch === 'F' || ch === 'H' || ch === 'S') {
    // grass blades + speckles
    ctx.strokeStyle = th.dark; ctx.lineWidth = 1.4;
    for (let i = 0; i < 7; i++) {
      const bx = px + 4 + r(i) * (s - 8), by = py + 6 + r(i + 20) * (s - 10);
      ctx.beginPath(); ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(bx + 2, by - 5, bx + (r(i + 40) * 6 - 3), by - 8 - r(i + 60) * 4);
      ctx.stroke();
    }
    if (r(99) > 0.72 && ch === '.') { // wildflowers
      const fx = px + 8 + r(98) * (s - 16), fy = py + 8 + r(97) * (s - 16);
      ctx.fillStyle = r(96) > 0.5 ? '#f2d06b' : '#e8e3f5';
      for (let p = 0; p < 5; p++) {
        const a = p / 5 * Math.PI * 2;
        ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 3, fy + Math.sin(a) * 3, 2.2, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#e08a2e';
      ctx.beginPath(); ctx.arc(fx, fy, 2, 0, 7); ctx.fill();
    }
  }

  if (ch === 'F') {
    // three layered pines
    const trees = [[0.30, 0.62, 1.0], [0.66, 0.52, 0.82], [0.52, 0.80, 0.68]];
    for (const [tx, ty, sc] of trees) {
      const cx = px + tx * s, base = py + ty * s + 8 * sc;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(cx + 3, base + 2, 13 * sc, 4 * sc, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d4230';
      ctx.fillRect(cx - 2.4 * sc, base - 10 * sc, 4.8 * sc, 11 * sc);
      const greens = ['#2e5d33', '#37703c', '#41824a'];
      for (let i = 0; i < 3; i++) {
        const w = (17 - i * 4.2) * sc, top = base - (14 + i * 11) * sc;
        ctx.fillStyle = greens[i];
        ctx.beginPath();
        ctx.moveTo(cx - w, top + 13 * sc);
        ctx.lineTo(cx, top - 6 * sc);
        ctx.lineTo(cx + w, top + 13 * sc);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,220,0.13)';
        ctx.beginPath();
        ctx.moveTo(cx, top - 6 * sc); ctx.lineTo(cx + w, top + 13 * sc); ctx.lineTo(cx, top + 13 * sc);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  if (ch === 'H') {
    // rocky hill with contour shading
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(px + s * 0.54, py + s * 0.78, s * 0.38, s * 0.13, 0, 0, 7); ctx.fill();
    const hg = ctx.createLinearGradient(px, py + s * 0.15, px, py + s * 0.85);
    hg.addColorStop(0, '#a89a7c'); hg.addColorStop(0.55, '#8d7f63'); hg.addColorStop(1, '#71634c');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(px + s * 0.08, py + s * 0.82);
    ctx.quadraticCurveTo(px + s * 0.30, py + s * 0.30, px + s * 0.50, py + s * 0.20);
    ctx.quadraticCurveTo(px + s * 0.74, py + s * 0.32, px + s * 0.94, py + s * 0.82);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,58,40,0.55)'; ctx.lineWidth = 1.6;
    for (const f of [0.42, 0.58, 0.74]) {
      ctx.beginPath();
      ctx.moveTo(px + s * (0.5 - f * 0.42), py + s * (0.2 + f * 0.62));
      ctx.quadraticCurveTo(px + s * 0.5, py + s * (0.1 + f * 0.62), px + s * (0.5 + f * 0.42), py + s * (0.2 + f * 0.62));
      ctx.stroke();
    }
    ctx.fillStyle = '#e9e2cf'; // sunlit cap
    ctx.beginPath(); ctx.ellipse(px + s * 0.5, py + s * 0.24, s * 0.13, s * 0.06, 0, 0, 7); ctx.fill();
  }

  if (ch === '~') {
    const wg = ctx.createLinearGradient(px, py, px, py + s);
    wg.addColorStop(0, '#35799b'); wg.addColorStop(1, '#255d7c');
    ctx.fillStyle = wg; ctx.fillRect(px, py, s, s);
    ctx.strokeStyle = 'rgba(190,230,245,0.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + s * (0.25 + i * 0.26);
      const off = Math.sin(t * 0.002 + gy * 1.7 + i * 2.1) * 3;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 6) {
        const yy = wy + Math.sin((x + off * 4) * 0.22 + i) * 2.2;
        x === 0 ? ctx.moveTo(px + x, yy) : ctx.lineTo(px + x, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath(); ctx.ellipse(px + s * (0.3 + r(5) * 0.4), py + s * 0.4, 7, 2.4, 0, 0, 7); ctx.fill();
  }

  if (ch === '=') {
    ctx.fillStyle = '#2e6b8a'; ctx.fillRect(px, py, s, 7); ctx.fillRect(px, py + s - 7, s, 7);
    for (let i = 0; i < 5; i++) { // planks
      ctx.fillStyle = i % 2 ? '#96754f' : '#87683f';
      ctx.fillRect(px + 2, py + 4 + i * (s - 8) / 5, s - 4, (s - 8) / 5 - 2);
    }
    ctx.fillStyle = '#6d5233';
    ctx.fillRect(px + 3, py, 5, s); ctx.fillRect(px + s - 8, py, 5, s); // rails posts
    ctx.fillStyle = '#543e24';
    for (const [nx, ny] of [[0.14, 0.2], [0.86, 0.2], [0.14, 0.8], [0.86, 0.8]]) {
      ctx.beginPath(); ctx.arc(px + s * nx, py + s * ny, 2, 0, 7); ctx.fill();
    }
  }

  if (ch === '#' || ch === 'R') {
    const base = ch === '#' ? '#6f6a62' : '#7d766c';
    ctx.fillStyle = base; ctx.fillRect(px, py, s, s);
    // brick courses
    ctx.strokeStyle = 'rgba(40,36,30,0.5)'; ctx.lineWidth = 1.4;
    for (let row = 0; row < 4; row++) {
      const by = py + row * s / 4;
      ctx.beginPath(); ctx.moveTo(px, by); ctx.lineTo(px + s, by); ctx.stroke();
      const off = row % 2 ? s / 4 : 0;
      for (let vx = off; vx <= s; vx += s / 2) {
        ctx.beginPath(); ctx.moveTo(px + vx, by); ctx.lineTo(px + vx, by + s / 4); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,250,235,0.16)'; ctx.fillRect(px, py, s, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px, py + s - 6, s, 6);
    if (ch === 'R') { // battlements
      ctx.fillStyle = '#8d8578';
      for (let i = 0; i < 3; i++) ctx.fillRect(px + 4 + i * (s - 8) / 3, py + 2, (s - 8) / 3 - 5, 9);
      ctx.fillStyle = '#c75b4f'; // pennant
      ctx.beginPath();
      ctx.moveTo(px + s / 2, py + 4); ctx.lineTo(px + s / 2 + 13, py + 8); ctx.lineTo(px + s / 2, py + 12);
      ctx.closePath(); ctx.fill();
    } else if (r(7) > 0.5) { // ivy / cracks
      ctx.strokeStyle = 'rgba(30,28,24,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath();
      let cx2 = px + s * (0.3 + r(8) * 0.4), cy2 = py + 6;
      ctx.moveTo(cx2, cy2);
      for (let i = 0; i < 4; i++) { cx2 += (r(10 + i) - 0.5) * 10; cy2 += s / 5; ctx.lineTo(cx2, cy2); }
      ctx.stroke();
    }
  }

  if (ch === 'S') {
    const glow = ctx.createRadialGradient(px + s / 2, py + s / 2, 4, px + s / 2, py + s / 2, s * 0.62);
    glow.addColorStop(0, 'rgba(255,226,150,0.55)');
    glow.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = glow; ctx.fillRect(px, py, s, s);
    ctx.fillStyle = '#cfc4a8';
    ctx.beginPath(); ctx.ellipse(px + s / 2, py + s * 0.8, s * 0.34, s * 0.12, 0, 0, 7); ctx.fill();
    for (const sx of [0.26, 0.74]) { // pillars
      ctx.fillStyle = '#e6dcc2'; ctx.fillRect(px + s * sx - 4, py + s * 0.3, 8, s * 0.48);
      ctx.fillStyle = '#b8ab8c'; ctx.fillRect(px + s * sx - 6, py + s * 0.26, 12, 6);
      ctx.fillRect(px + s * sx - 6, py + s * 0.74, 12, 6);
    }
    ctx.fillStyle = '#e6dcc2'; ctx.fillRect(px + s * 0.18, py + s * 0.16, s * 0.64, 8); // lintel
    // floating flame orb
    const fy = py + s * 0.48 + Math.sin(t * 0.004 + gx) * 2.5;
    const fg = ctx.createRadialGradient(px + s / 2, fy, 1, px + s / 2, fy, 13);
    fg.addColorStop(0, '#fff6d8'); fg.addColorStop(0.45, '#ffbe55'); fg.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.arc(px + s / 2, fy, 13, 0, 7); ctx.fill();
  }

  if (ch === 'A') {
    for (let i = 0; i < 9; i++) { // ash drifts
      ctx.fillStyle = i % 2 ? 'rgba(200,190,180,0.16)' : 'rgba(20,14,12,0.22)';
      ctx.beginPath();
      ctx.ellipse(px + r(i + 3) * s, py + r(i + 30) * s, 5 + r(i + 50) * 9, 3 + r(i + 70) * 4, r(i) * 3, 0, 7);
      ctx.fill();
    }
    // glowing cracks
    ctx.strokeStyle = 'rgba(255,110,35,0.85)'; ctx.lineWidth = 1.8;
    ctx.shadowColor = '#ff6a1e'; ctx.shadowBlur = 6;
    ctx.beginPath();
    let cx3 = px + s * (0.15 + r(2) * 0.3), cy3 = py + s * (0.2 + r(4) * 0.5);
    ctx.moveTo(cx3, cy3);
    for (let i = 0; i < 4; i++) { cx3 += s * (0.12 + r(12 + i) * 0.12); cy3 += (r(22 + i) - 0.5) * s * 0.3; ctx.lineTo(cx3, cy3); }
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (r(88) > 0.55) { // ember spark
      const ex = px + s * r(89), ey = py + s * r(90) - ((t * 0.02 + gx * 13) % 14);
      ctx.fillStyle = 'rgba(255,170,70,0.9)';
      ctx.beginPath(); ctx.arc(ex, ey, 1.8, 0, 7); ctx.fill();
    }
  }

  // grid line
  ctx.strokeStyle = 'rgba(30,24,16,0.28)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

// ---- unit sprites -------------------------------------------------------
// Drawn facing +x for heroes, -x for foes (ctx scaled by caller via dir).
function body(ctx, u, s, kind) {
  const c = u.color, a = u.accent || '#e8dcc8';
  const dark = 'rgba(0,0,0,0.28)';
  ctx.lineJoin = 'round';

  if (kind === 'hound') {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.ellipse(0, -s * 0.22, s * 0.34, s * 0.20, 0, 0, 7); ctx.fill(); // torso
    ctx.beginPath(); ctx.ellipse(s * 0.34, -s * 0.38, s * 0.17, s * 0.15, 0, 0, 7); ctx.fill(); // head
    ctx.beginPath(); // snout
    ctx.moveTo(s * 0.44, -s * 0.42); ctx.lineTo(s * 0.62, -s * 0.32); ctx.lineTo(s * 0.44, -s * 0.28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a2c20'; // ears
    ctx.beginPath(); ctx.moveTo(s * 0.24, -s * 0.5); ctx.lineTo(s * 0.3, -s * 0.68); ctx.lineTo(s * 0.38, -s * 0.5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round'; // tail + legs
    ctx.beginPath(); ctx.moveTo(-s * 0.32, -s * 0.3); ctx.quadraticCurveTo(-s * 0.52, -s * 0.5, -s * 0.46, -s * 0.66); ctx.stroke();
    ctx.lineWidth = s * 0.09;
    for (const lx of [-0.24, -0.1, 0.16, 0.3]) {
      ctx.beginPath(); ctx.moveTo(s * lx, -s * 0.14); ctx.lineTo(s * lx, 0); ctx.stroke();
    }
    ctx.fillStyle = '#ffb03a'; // ember eye + collar spikes
    ctx.beginPath(); ctx.arc(s * 0.4, -s * 0.42, s * 0.035, 0, 7); ctx.fill();
    ctx.fillStyle = '#2e2a26';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(s * (0.12 + i * 0.09), -s * 0.42); ctx.lineTo(s * (0.16 + i * 0.09), -s * 0.56); ctx.lineTo(s * (0.2 + i * 0.09), -s * 0.42);
      ctx.closePath(); ctx.fill();
    }
    return;
  }

  if (kind === 'golem') {
    ctx.fillStyle = c;
    ctx.beginPath(); // massive torso
    ctx.moveTo(-s * 0.34, 0); ctx.lineTo(-s * 0.4, -s * 0.62); ctx.lineTo(-s * 0.18, -s * 0.8);
    ctx.lineTo(s * 0.2, -s * 0.8); ctx.lineTo(s * 0.4, -s * 0.6); ctx.lineTo(s * 0.34, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark; ctx.fillRect(-s * 0.34, -s * 0.2, s * 0.68, s * 0.08);
    ctx.fillStyle = '#6e5238'; // arms
    ctx.beginPath(); ctx.ellipse(-s * 0.44, -s * 0.34, s * 0.13, s * 0.3, 0.25, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(s * 0.44, -s * 0.34, s * 0.13, s * 0.3, -0.25, 0, 7); ctx.fill();
    ctx.fillStyle = '#7d5f40'; // head block
    ctx.fillRect(-s * 0.16, -s * 0.98, s * 0.32, s * 0.24);
    ctx.fillStyle = '#ff8a2a'; ctx.shadowColor = '#ff6a1e'; ctx.shadowBlur = 8; // magma cracks + eyes
    ctx.fillRect(-s * 0.1, -s * 0.88, s * 0.06, s * 0.05);
    ctx.fillRect(s * 0.04, -s * 0.88, s * 0.06, s * 0.05);
    ctx.strokeStyle = '#ff8a2a'; ctx.lineWidth = s * 0.035;
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.66); ctx.lineTo(-s * 0.05, -s * 0.5); ctx.lineTo(-s * 0.14, -s * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 0.22, -s * 0.7); ctx.lineTo(s * 0.1, -s * 0.45); ctx.stroke();
    ctx.shadowBlur = 0;
    return;
  }

  // humanoid base: legs, torso, head
  const robe = ['mage', 'cleric', 'cultist', 'imp'].includes(kind);
  ctx.fillStyle = robe ? c : '#3c3630';
  if (robe) {
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, 0); ctx.lineTo(-s * 0.16, -s * 0.62); ctx.lineTo(s * 0.16, -s * 0.62); ctx.lineTo(s * 0.3, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 0.62); ctx.lineTo(s * 0.3, 0); ctx.lineTo(s * 0.12, 0); ctx.closePath(); ctx.fill();
  } else {
    ctx.fillRect(-s * 0.2, -s * 0.34, s * 0.15, s * 0.34); // legs
    ctx.fillRect(s * 0.06, -s * 0.34, s * 0.15, s * 0.34);
    ctx.fillStyle = c; // torso armour / tunic
    ctx.beginPath();
    ctx.moveTo(-s * 0.26, -s * 0.3); ctx.lineTo(-s * 0.24, -s * 0.66); ctx.lineTo(s * 0.24, -s * 0.66); ctx.lineTo(s * 0.26, -s * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = dark; ctx.fillRect(-s * 0.26, -s * 0.38, s * 0.52, s * 0.07); // belt
    ctx.fillStyle = a; ctx.fillRect(-s * 0.05, -s * 0.38, s * 0.1, s * 0.07); // buckle
  }
  if (kind === 'lancer' || kind === 'boss') { // cape behind
    ctx.fillStyle = kind === 'boss' ? '#5e1410' : '#8a3a30';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.66); ctx.lineTo(-s * 0.46, -s * 0.05); ctx.lineTo(-s * 0.16, -s * 0.08);
    ctx.closePath(); ctx.fill();
  }
  // head + face
  ctx.fillStyle = kind === 'imp' ? '#e08a4a' : '#e8b98d';
  ctx.beginPath(); ctx.arc(0, -s * 0.78, s * 0.155, 0, 7); ctx.fill();
  ctx.fillStyle = '#26221e';
  ctx.beginPath(); ctx.arc(s * 0.06, -s * 0.79, s * 0.022, 0, 7); ctx.fill();

  // headgear + weapons per kind
  ctx.lineCap = 'round';
  if (kind === 'knight' || kind === 'knightE' || kind === 'boss') {
    ctx.fillStyle = kind === 'knight' ? '#b9c9d9' : '#55555f';
    ctx.beginPath(); ctx.arc(0, -s * 0.8, s * 0.18, Math.PI, 0); ctx.fill();
    ctx.fillRect(-s * 0.18, -s * 0.82, s * 0.36, s * 0.1);
    ctx.fillStyle = '#26221e'; ctx.fillRect(s * 0.02, -s * 0.8, s * 0.15, s * 0.035); // visor slit
    if (kind === 'knight') { // plume
      ctx.strokeStyle = '#4f83c4'; ctx.lineWidth = s * 0.09;
      ctx.beginPath(); ctx.moveTo(-s * 0.05, -s * 0.96); ctx.quadraticCurveTo(-s * 0.3, -s * 1.02, -s * 0.36, -s * 0.82); ctx.stroke();
    } else { // horns
      ctx.strokeStyle = '#d8cdb4'; ctx.lineWidth = s * 0.06;
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(d * s * 0.15, -s * 0.9);
        ctx.quadraticCurveTo(d * s * 0.34, -s * 0.98, d * s * 0.36, -s * 1.14); ctx.stroke();
      }
    }
    if (kind === 'boss') { // crown flame
      ctx.fillStyle = '#ff9a2e'; ctx.shadowColor = '#ff6a1e'; ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(-s * 0.08, -s * 0.96); ctx.quadraticCurveTo(0, -s * 1.3, s * 0.08, -s * 0.96);
      ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    }
    // shield (front) + sword
    if (kind !== 'boss') {
      ctx.fillStyle = kind === 'knight' ? '#3f6ea8' : '#3a3a44';
      ctx.beginPath();
      ctx.moveTo(s * 0.2, -s * 0.68); ctx.lineTo(s * 0.44, -s * 0.68); ctx.lineTo(s * 0.44, -s * 0.34);
      ctx.quadraticCurveTo(s * 0.32, -s * 0.2, s * 0.2, -s * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = a; ctx.lineWidth = s * 0.035; ctx.stroke();
      ctx.fillStyle = a;
      ctx.beginPath(); ctx.arc(s * 0.32, -s * 0.5, s * 0.06, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = s * 0.055; // blade
    ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.55); ctx.lineTo(s * (kind === 'boss' ? 0.72 : 0.58), -s * (kind === 'boss' ? 0.95 : 0.86)); ctx.stroke();
    if (kind === 'boss') {
      ctx.strokeStyle = 'rgba(255,130,40,0.8)'; ctx.lineWidth = s * 0.1;
      ctx.beginPath(); ctx.moveTo(s * 0.42, -s * 0.66); ctx.lineTo(s * 0.72, -s * 0.95); ctx.stroke();
    }
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(s * 0.24, -s * 0.48); ctx.lineTo(s * 0.36, -s * 0.62); ctx.stroke();
  }
  if (kind === 'archer' || kind === 'rogue') {
    ctx.fillStyle = c; // hood
    ctx.beginPath(); ctx.arc(-s * 0.02, -s * 0.8, s * 0.2, Math.PI * 0.85, Math.PI * 2.05); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, -s * 0.86); ctx.lineTo(s * 0.1, -s * 1.04); ctx.lineTo(s * 0.16, -s * 0.8);
    ctx.closePath(); ctx.fill();
    if (kind === 'rogue') { ctx.fillStyle = '#22302e'; ctx.fillRect(-s * 0.02, -s * 0.76, s * 0.17, s * 0.09); } // mask
    if (kind === 'archer') {
      ctx.strokeStyle = '#7a5230'; ctx.lineWidth = s * 0.05; // bow
      ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.55, s * 0.34, -1.25, 1.25); ctx.stroke();
      ctx.strokeStyle = 'rgba(240,240,230,0.85)'; ctx.lineWidth = 1.4; // string
      ctx.beginPath();
      ctx.moveTo(s * 0.3 + Math.cos(-1.25) * s * 0.34, -s * 0.55 + Math.sin(-1.25) * s * 0.34);
      ctx.lineTo(s * 0.3 + Math.cos(1.25) * s * 0.34, -s * 0.55 + Math.sin(1.25) * s * 0.34);
      ctx.stroke();
      ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = s * 0.035; // arrow
      ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 0.55); ctx.lineTo(s * 0.56, -s * 0.55); ctx.stroke();
      ctx.fillStyle = '#dfe7ee';
      ctx.beginPath(); ctx.moveTo(s * 0.56, -s * 0.55); ctx.lineTo(s * 0.47, -s * 0.6); ctx.lineTo(s * 0.47, -s * 0.5); ctx.closePath(); ctx.fill();
    } else {
      ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = s * 0.045; // twin daggers
      ctx.beginPath(); ctx.moveTo(s * 0.26, -s * 0.5); ctx.lineTo(s * 0.5, -s * 0.66); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-s * 0.26, -s * 0.46); ctx.lineTo(-s * 0.46, -s * 0.3); ctx.stroke();
      ctx.fillStyle = '#7ee08a'; // venom drop
      ctx.beginPath(); ctx.arc(s * 0.5, -s * 0.63, s * 0.035, 0, 7); ctx.fill();
    }
  }
  if (kind === 'mage' || kind === 'cultist' || kind === 'imp') {
    if (kind === 'mage') { // pointed hat
      ctx.fillStyle = '#6d439e';
      ctx.beginPath();
      ctx.moveTo(-s * 0.24, -s * 0.88); ctx.lineTo(s * 0.06, -s * 1.32); ctx.lineTo(s * 0.24, -s * 0.88);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd9a0'; ctx.fillRect(-s * 0.26, -s * 0.92, s * 0.52, s * 0.07);
    } else if (kind === 'cultist') {
      ctx.fillStyle = '#5e2140';
      ctx.beginPath(); ctx.arc(0, -s * 0.8, s * 0.21, Math.PI * 0.8, Math.PI * 2.1); ctx.fill();
    } else { // imp horns + wings
      ctx.strokeStyle = '#5e2c14'; ctx.lineWidth = s * 0.05;
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(d * s * 0.1, -s * 0.92);
        ctx.quadraticCurveTo(d * s * 0.26, -s * 1.0, d * s * 0.24, -s * 1.12); ctx.stroke();
      }
      ctx.fillStyle = 'rgba(120,40,30,0.85)';
      ctx.beginPath();
      ctx.moveTo(-s * 0.14, -s * 0.62); ctx.quadraticCurveTo(-s * 0.52, -s * 0.9, -s * 0.44, -s * 0.4);
      ctx.quadraticCurveTo(-s * 0.28, -s * 0.5, -s * 0.14, -s * 0.44);
      ctx.closePath(); ctx.fill();
    }
    // staff / flame hands
    ctx.strokeStyle = '#6d4a2a'; ctx.lineWidth = s * 0.05;
    ctx.beginPath(); ctx.moveTo(s * 0.34, -s * 0.05); ctx.lineTo(s * 0.4, -s * 0.98); ctx.stroke();
    const orb = ctx.createRadialGradient(s * 0.4, -s * 1.04, 1, s * 0.4, -s * 1.04, s * 0.16);
    orb.addColorStop(0, '#fff3d0'); orb.addColorStop(0.5, kind === 'mage' ? '#c99aff' : '#ff9a2e');
    orb.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(s * 0.4, -s * 1.04, s * 0.16, 0, 7); ctx.fill();
  }
  if (kind === 'cleric') {
    ctx.fillStyle = '#f2e3b8'; // mitre band
    ctx.beginPath(); ctx.arc(0, -s * 0.82, s * 0.18, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#d8b24a'; ctx.fillRect(-s * 0.18, -s * 0.86, s * 0.36, s * 0.06);
    ctx.fillStyle = '#fff6dd'; // sun emblem on robe
    ctx.beginPath(); ctx.arc(0, -s * 0.45, s * 0.09, 0, 7); ctx.fill();
    ctx.strokeStyle = '#d8b24a'; ctx.lineWidth = s * 0.03;
    for (let i = 0; i < 8; i++) {
      const a2 = i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a2) * s * 0.11, -s * 0.45 + Math.sin(a2) * s * 0.11);
      ctx.lineTo(Math.cos(a2) * s * 0.16, -s * 0.45 + Math.sin(a2) * s * 0.16);
      ctx.stroke();
    }
    ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = s * 0.05; // mace
    ctx.beginPath(); ctx.moveTo(s * 0.28, -s * 0.42); ctx.lineTo(s * 0.44, -s * 0.72); ctx.stroke();
    ctx.fillStyle = '#c9cfd6';
    ctx.beginPath(); ctx.arc(s * 0.47, -s * 0.78, s * 0.1, 0, 7); ctx.fill();
    ctx.fillStyle = '#d8b24a';
    ctx.beginPath(); ctx.arc(s * 0.47, -s * 0.78, s * 0.045, 0, 7); ctx.fill();
  }
  if (kind === 'lancer' || kind === 'spear') {
    ctx.fillStyle = kind === 'lancer' ? '#c9cfd6' : '#6e6259'; // helm
    ctx.beginPath(); ctx.arc(0, -s * 0.8, s * 0.18, Math.PI, 0); ctx.fill();
    ctx.fillRect(-s * 0.18, -s * 0.84, s * 0.36, s * 0.08);
    if (kind === 'lancer') {
      ctx.strokeStyle = '#c75b4f'; ctx.lineWidth = s * 0.08; // crest
      ctx.beginPath(); ctx.moveTo(-s * 0.16, -s * 0.94); ctx.quadraticCurveTo(0, -s * 1.08, s * 0.18, -s * 0.94); ctx.stroke();
    }
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = s * 0.045; // lance / spear
    ctx.beginPath(); ctx.moveTo(-s * 0.3, -s * 0.18); ctx.lineTo(s * 0.66, -s * 0.78); ctx.stroke();
    ctx.fillStyle = '#dfe7ee';
    ctx.beginPath();
    ctx.moveTo(s * 0.66, -s * 0.78); ctx.lineTo(s * 0.5, -s * 0.74); ctx.lineTo(s * 0.56, -s * 0.62);
    ctx.closePath(); ctx.fill();
    if (kind === 'lancer') { // pennant
      ctx.fillStyle = '#c75b4f';
      ctx.beginPath();
      ctx.moveTo(s * 0.52, -s * 0.7); ctx.lineTo(s * 0.34, -s * 0.58); ctx.lineTo(s * 0.46, -s * 0.52);
      ctx.closePath(); ctx.fill();
    } else { // round shield
      ctx.fillStyle = '#57493c';
      ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.45, s * 0.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#a3231b'; ctx.lineWidth = s * 0.04; ctx.stroke();
      ctx.fillStyle = '#8a7a62';
      ctx.beginPath(); ctx.arc(s * 0.3, -s * 0.45, s * 0.07, 0, 7); ctx.fill();
    }
  }
}

// Full unit: shadow, team ring, sprite, HP bar, status pips.
// opts: {active, exhausted, t, bobPhase, scale}
export function drawUnit(ctx, u, cx, cy, s, opts) {
  const o = opts || {};
  const scale = (u.boss ? 1.28 : u.kind === 'golem' ? 1.12 : 1) * (o.scale || 1);
  const bob = o.active ? Math.abs(Math.sin(o.t * 0.006 + (o.bobPhase || 0))) * 4 : 0;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.06, s * 0.34 * scale, s * 0.11 * scale, 0, 0, 7); ctx.fill();
  // team ring
  ctx.strokeStyle = u.side === 'hero' ? 'rgba(90,170,255,0.95)' : 'rgba(255,90,70,0.95)';
  ctx.lineWidth = o.active ? 3.4 : 2.2;
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.05, s * 0.36 * scale, s * 0.13 * scale, 0, 0, 7); ctx.stroke();
  if (o.active) {
    ctx.strokeStyle = 'rgba(255,220,130,' + (0.55 + 0.35 * Math.sin(o.t * 0.008)) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.05, s * 0.44 * scale, s * 0.17 * scale, 0, 0, 7); ctx.stroke();
  }
  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.scale((u.side === 'hero' ? 1 : -1) * scale, scale);
  if (o.exhausted) ctx.globalAlpha = 0.55;
  if (u.flash > 0) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 18; }
  body(ctx, u, s, u.kind);
  ctx.restore();
  ctx.globalAlpha = 1;
  // HP bar
  const w = s * 0.78 * scale, hx = cx - w / 2, hy = cy - s * 1.28 * scale - bob;
  ctx.fillStyle = 'rgba(12,10,8,0.72)';
  ctx.fillRect(hx - 1, hy - 1, w + 2, 8);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#5fc45e' : frac > 0.25 ? '#e8b83a' : '#e04a3a';
  ctx.fillRect(hx, hy, w * frac, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(hx, hy, w * frac, 2);
  // status pips
  let px = hx;
  const pip = (color, glyph) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px + 6, hy - 8, 6.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(glyph, px + 6, hy - 7.5);
    px += 15;
  };
  if (u.poison > 0) pip('#4d9e3a', '☠');
  if (u.stun > 0) pip('#c9a227', '✦');
  if (u.guard > 0) pip('#4f83c4', '⛨');
  if (u.side === 'hero' && u.level > 1) {
    ctx.fillStyle = '#ffd970'; ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('Lv' + u.level, hx + w, hy - 8);
  }
}
