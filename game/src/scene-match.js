import { worldToScreen } from './render.js';
import { HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';

const GOLD = '#ffd27a';
const CREAM = '#f5e6c8';
const SERIF = "Georgia, 'Times New Roman', serif";

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function serifText(ctx, str, x, y, size, color, weight, align, italic) {
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${weight || 'bold'} ${size}px ${SERIF}`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function quadPoint(p0, cx, cy, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * cx + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * cy + t * t * p1.y,
  };
}

function arcControl(from, to, peak) {
  return { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - peak };
}

function arcPoints(from, to, peak, count) {
  const n = count === undefined ? 28 : count;
  const control = arcControl(from, to, peak);
  const points = [];
  for (let i = 0; i <= n; i++) points.push(quadPoint(from, control.x, control.y, to, i / n));
  return { points, control };
}

let placedBoxes = [];

function shipBoxes(world) {
  const boxes = [];
  const ships = [];
  if (world.player && !world.player.sunk) ships.push(world.player);
  for (const enemy of world.enemies || []) if (!enemy.sunk) ships.push(enemy);
  for (const ship of ships) {
    const p = worldToScreen(world, ship.x, ship.y);
    const scale = p.scale || 1;
    const halfW = (ship.kind === 'galleon' ? 118 : 86) * scale;
    const top = p.y - (ship.kind === 'galleon' ? 150 : 132) * scale - 26;
    boxes.push({ x: p.x - halfW, y: top, w: halfW * 2, h: p.y + 30 * scale - top });
  }
  if (world.sea && world.sea.gorm) {
    const p = worldToScreen(world, world.sea.gorm.x, world.sea.gorm.y);
    boxes.push({ x: p.x - 95, y: p.y - 110, w: 190, h: 140 });
  }
  return boxes;
}

function panelRects(world) {
  const rects = [
    { x: 6, y: 6, w: 108, h: 108 },
    { x: 118, y: 6, w: 244, h: 98 },
    { x: 366, y: 6, w: 462, h: 78 },
    { x: 6, y: 116, w: 248, h: 98 },
    { x: 6, y: 446, w: 1268, h: 28 },
    { x: 6, y: 428, w: 780, h: 16 },
  ];
  if (!world.sea || !world.sea.stormActive) rects.push({ x: 970, y: 10, w: 304, h: 448 });
  return rects;
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function placeLabel(ctx, text, x, y, options) {
  const opts = options || {};
  const size = opts.size === undefined ? 11 : opts.size;
  const color = opts.color === undefined ? CREAM : opts.color;
  const world = opts.world || null;
  ctx.save();
  ctx.font = `bold ${size}px ${SERIF}`;
  let label = text;
  let width = ctx.measureText(label).width + 18;
  while (width > 300 && label.length > 8) {
    label = label.slice(0, Math.max(8, label.length - 4));
    const trial = label + '…';
    width = ctx.measureText(trial).width + 18;
    label = trial;
  }
  ctx.restore();
  const height = size + 11;
  const blockers = world ? [...panelRects(world), ...shipBoxes(world), ...placedBoxes] : [...placedBoxes];
  const candidates = [[0, -22], [0, 26], [0, -46], [0, 50], [-(width / 2 + 14), 0], [width / 2 + 14, 0]];
  for (const [dx, dy] of candidates) {
    const cx = x + dx;
    const cy = y + dy;
    const box = { x: cx - width / 2, y: cy - height / 2, w: width, h: height };
    if (box.x < 6 || box.x + box.w > VIEW_W - 6 || box.y < 6 || box.y + box.h > VIEW_H - 34) continue;
    if (blockers.some((b) => boxesOverlap(box, b))) continue;
    placedBoxes.push({ x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 });
    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.fillStyle = 'rgba(6, 18, 32, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    serifText(ctx, label, cx, cy + size / 2 - 1, size, color, 'bold', 'center', false);
    return box;
  }
  return null;
}

export function drawSunsetSky(ctx, world) {
  placedBoxes = [];
  const storm = !!(world.sea && world.sea.stormActive);
  const t = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const drift = Math.sin(t * 0.05) * 12;
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  if (storm) {
    grad.addColorStop(0, '#241f33');
    grad.addColorStop(0.55, '#4a3348');
    grad.addColorStop(0.8, '#c65a1e');
    grad.addColorStop(1, '#f7b733');
  } else {
    grad.addColorStop(0, '#5a3a56');
    grad.addColorStop(0.45, '#a34d28');
    grad.addColorStop(0.8, '#e07f2e');
    grad.addColorStop(1, '#f9c14d');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 1);
  const sunX = 486;
  const sunY = HORIZON_Y - 30;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 95);
  glow.addColorStop(0, storm ? 'rgba(255, 214, 130, 0.4)' : 'rgba(255, 220, 130, 0.6)');
  glow.addColorStop(1, 'rgba(255, 220, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
  ctx.fillStyle = storm ? '#f2d28a' : '#ffe9a8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 17, 0, Math.PI * 2);
  ctx.fill();
  const clouds = storm
    ? [[120 + drift, 26, 420, 'rgba(24, 18, 38, 0.9)'], [640 - drift, 58, 380, 'rgba(38, 28, 52, 0.9)'], [300 + drift * 0.5, 92, 460, 'rgba(52, 38, 62, 0.85)']]
    : [[120 + drift, 34, 340, 'rgba(255, 190, 120, 0.30)'], [700 - drift, 62, 260, 'rgba(255, 170, 100, 0.26)'], [300 + drift * 0.5, 96, 430, 'rgba(240, 150, 90, 0.24)']];
  for (const [cx, cy, w, color] of clouds) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + w * 0.22, cy - 5, w / 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawChartSea(ctx, world) {
  const storm = !!(world.sea && world.sea.stormActive);
  ctx.save();
  const grad = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
  grad.addColorStop(0, '#0e4250');
  grad.addColorStop(0.55, '#082a38');
  grad.addColorStop(1, '#041e2a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  const glare = ctx.createLinearGradient(0, HORIZON_Y, 0, 330);
  glare.addColorStop(0, storm ? 'rgba(255, 200, 110, 0.14)' : 'rgba(255, 200, 110, 0.22)');
  glare.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(430, HORIZON_Y, 120, 330 - HORIZON_Y);
  ctx.fillStyle = 'rgba(255, 220, 150, 0.10)';
  for (let i = 0; i < 5; i++) {
    ctx.fillRect(452 + (i % 2) * 22, HORIZON_Y + 14 + i * 26, 54 - i * 6, 2);
  }
  ctx.strokeStyle = 'rgba(190, 220, 210, 0.07)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 48; x < VIEW_W; x += 96) {
    ctx.moveTo(x, HORIZON_Y);
    ctx.lineTo(x, VIEW_H);
  }
  for (let y = HORIZON_Y + 52; y < VIEW_H; y += 52) {
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
  }
  ctx.stroke();
  const roses = [[300, 330, 92], [860, 320, 70], [1080, 380, 64]];
  for (const [rx, ry, radius] of roses) {
    ctx.strokeStyle = 'rgba(240, 225, 180, 0.20)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(rx, ry, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 225, 180, 0.13)';
    ctx.beginPath();
    ctx.arc(rx, ry, radius * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 225, 180, 0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const inner = radius * (i % 3 === 0 ? 0.82 : 0.92);
      ctx.moveTo(rx + Math.cos(angle) * inner, ry + Math.sin(angle) * inner);
      ctx.lineTo(rx + Math.cos(angle) * radius, ry + Math.sin(angle) * radius);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(240, 225, 180, 0.16)';
    ctx.beginPath();
    ctx.moveTo(rx, ry - radius * 0.5);
    ctx.lineTo(rx + 5, ry);
    ctx.lineTo(rx, ry + radius * 0.5);
    ctx.lineTo(rx - 5, ry);
    ctx.closePath();
    ctx.fill();
  }
  const projected = ISLANDS.map((isle) => ({ key: isle.key, p: worldToScreen(world, isle.x, isle.y) }));
  const byKey = (key) => {
    const found = projected.find((entry) => entry.key === key);
    return found ? found.p : projected[0].p;
  };
  const routes = [['home', 'wreck'], ['wreck', 'isle'], ['home', 'reef'], ['reef', 'isle'], ['wreck', 'reef']];
  ctx.strokeStyle = 'rgba(240, 220, 170, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  for (const [aKey, bKey] of routes) {
    const a = byKey(aKey);
    const b = byKey(bKey);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 26, b.x, b.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(200, 230, 220, 0.16)';
  ctx.setLineDash([4, 5]);
  for (const entry of projected) {
    const s = entry.p.scale || 1;
    ctx.beginPath();
    ctx.ellipse(entry.p.x, entry.p.y + 4, 78 * s, 78 * 0.45 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(entry.p.x, entry.p.y + 4, 108 * s, 108 * 0.45 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 48; i++) {
    const x = ((i * 97) % 1240) + 20;
    const y = 170 + ((i * 53) % 290);
    if (x > 950 && y < 460) continue;
    const len = 18 + ((i * 29) % 26);
    ctx.strokeStyle = `rgba(220, 240, 245, ${0.05 + (i % 3) * 0.03})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len, y);
    ctx.stroke();
  }
  for (const squall of (world.sea && world.sea.squalls) || []) {
    const p = worldToScreen(world, squall.x, squall.y);
    const radius = squall.radius * (p.scale || 1) * 0.55;
    ctx.strokeStyle = 'rgba(160, 200, 230, 0.40)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160, 200, 230, 0.22)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    placeLabel(ctx, 'SQUALL', p.x, p.y - radius - 14, { size: 10, color: 'rgba(220, 235, 245, 0.9)', world });
  }
  if (world.sea && world.sea.whirlpool) {
    const wp = world.sea.whirlpool;
    const p = worldToScreen(world, wp.x, wp.y);
    const base = wp.radius * (p.scale || 1);
    ctx.strokeStyle = 'rgba(200, 230, 245, 0.5)';
    const rings = [[0.9, 2], [0.6, 1.5], [0.32, 1]];
    for (const [frac, width] of rings) {
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(p.x, p.y, base * frac, 0, Math.PI * 2);
      ctx.stroke();
    }
    placeLabel(ctx, 'WHIRLPOOL', p.x, p.y - base - 16, { size: 11, color: '#cfe8f2', world });
  }
  if (storm) {
    const distant = [[1010, 168, '#a33327', '#2c1c12'], [1140, 180, '#3a3348', '#1c1410']];
    for (const [dx, dy, sailColor, hullColor] of distant) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = hullColor;
      ctx.beginPath();
      ctx.moveTo(dx - 22, dy);
      ctx.lineTo(dx + 22, dy);
      ctx.lineTo(dx + 16, dy + 9);
      ctx.lineTo(dx - 16, dy + 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = sailColor;
      ctx.beginPath();
      ctx.moveTo(dx - 3, dy - 26);
      ctx.lineTo(dx - 14, dy - 2);
      ctx.lineTo(dx - 3, dy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(dx + 3, dy - 30);
      ctx.lineTo(dx + 15, dy - 2);
      ctx.lineTo(dx + 3, dy - 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 240, 245, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(dx - 30, dy + 11);
      ctx.lineTo(dx - 52, dy + 13);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const x = (i * 67) % VIEW_W;
      const y = 150 + ((i * 89) % 320);
      ctx.moveTo(x, y);
      ctx.lineTo(x - 6, y + 14);
    }
    ctx.stroke();
  }
  drawTradePanel(ctx, world);
  const vignette = ctx.createRadialGradient(640, 300, 240, 640, 300, 760);
  vignette.addColorStop(0, 'rgba(2, 10, 18, 0)');
  vignette.addColorStop(1, 'rgba(2, 10, 18, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  ctx.restore();
}

export function drawIsland(ctx, world, island) {
  const p = worldToScreen(world, island.x, island.y);
  const s = p.scale || 1;
  const x = p.x;
  const y = p.y;
  ctx.save();
  ctx.fillStyle = 'rgba(216, 192, 138, 0.35)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 58 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9c08a';
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 52 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const land = {
    port: { base: '#6d8a44', light: '#93ad62', dark: '#42592a' },
    treasure: { base: '#a8874f', light: '#d9b878', dark: '#77582a' },
    reef: { base: '#7a6a58', light: '#9a8a76', dark: '#52463a' },
    wreck: { base: '#8a7a66', light: '#ab9c86', dark: '#5c5044' },
  }[island.kind] || { base: '#6d8a44', light: '#93ad62', dark: '#42592a' };
  ctx.fillStyle = land.base;
  ctx.beginPath();
  ctx.ellipse(x, y, 46 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = land.light;
  ctx.beginPath();
  ctx.ellipse(x - 9 * s, y - 4 * s, 32 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = land.dark;
  ctx.beginPath();
  ctx.ellipse(x + 11 * s, y + 4 * s, 28 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  if (island.kind !== 'reef') {
    ctx.fillStyle = '#2c4a22';
    for (const [tx, ty] of [[-20, -4], [-8, -8], [14, -6]]) {
      ctx.beginPath();
      ctx.moveTo(x + tx * s, y + (ty - 7) * s);
      ctx.lineTo(x + (tx - 4) * s, y + ty * s);
      ctx.lineTo(x + (tx + 4) * s, y + ty * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (island.kind === 'port') {
    const lx = x + 20 * s;
    const ly = y - 6 * s;
    const glow = ctx.createRadialGradient(lx, ly - 24 * s, 2, lx, ly - 24 * s, 26 * s);
    glow.addColorStop(0, 'rgba(255, 214, 130, 0.75)');
    glow.addColorStop(1, 'rgba(255, 214, 130, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(lx - 26 * s, ly - 50 * s, 52 * s, 52 * s);
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(lx - 3 * s, ly - 24 * s, 6 * s, 24 * s);
    ctx.fillStyle = '#a33327';
    ctx.fillRect(lx - 3 * s, ly - 18 * s, 6 * s, 4 * s);
    ctx.fillRect(lx - 3 * s, ly - 8 * s, 6 * s, 4 * s);
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(lx, ly - 26 * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (island.kind === 'treasure') {
    ctx.fillStyle = '#e0c48d';
    ctx.beginPath();
    ctx.moveTo(x - 22 * s, y - 2 * s);
    ctx.lineTo(x, y - 2 * s - 26 * s);
    ctx.lineTo(x, y - 2 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#96742f';
    ctx.beginPath();
    ctx.moveTo(x, y - 2 * s - 26 * s);
    ctx.lineTo(x + 22 * s, y - 2 * s);
    ctx.lineTo(x, y - 2 * s);
    ctx.closePath();
    ctx.fill();
  } else if (island.kind === 'reef') {
    ctx.fillStyle = '#6a6a72';
    for (const [rx, height] of [[-18, 14], [0, 19], [18, 12]]) {
      ctx.beginPath();
      ctx.moveTo(x + (rx - 9) * s, y + 2 * s);
      ctx.lineTo(x + rx * s, y - height * s);
      ctx.lineTo(x + (rx + 9) * s, y + 2 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (island.kind === 'wreck') {
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(x - 6 * s, y + 2 * s);
    ctx.lineTo(x + 8 * s, y - 20 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(x - 20 * s, y - 4 * s, 9 * s, 7 * s);
    ctx.fillRect(x + 12 * s, y - 2 * s, 8 * s, 6 * s);
  }
  ctx.restore();
  if (x >= -40 && x <= VIEW_W + 40) {
    const placed = placeLabel(ctx, island.name, x, y + 34 * s, { size: 11, world });
    if (island.kind === 'wreck') {
      const sy = placed ? placed.y + placed.h / 2 + 24 : y + 58 * s;
      placeLabel(ctx, 'SALVAGE [E] 120g', x, sy, { size: 10, color: GOLD, world });
    }
  }
}

export function drawCannonArc(ctx, world) {
  if (!world.player || world.player.sunk) return;
  ctx.save();
  const start = worldToScreen(world, world.player.x, world.player.y);
  start.y -= 10;
  const aim = worldToScreen(world, world.aimWorld.x, world.aimWorld.y);
  const distance = Math.hypot(aim.x - start.x, aim.y - start.y);
  let apex = null;
  if (distance > 24) {
    const peak = clamp(distance * 0.38, 55, 120);
    const { points } = arcPoints(start, aim, peak, 28);
    apex = quadPoint(start, (start.x + aim.x) / 2, Math.min(start.y, aim.y) - peak, aim, 0.5);
    ctx.save();
    ctx.shadowColor = '#ffb020';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffe1a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
    ctx.restore();
  }
  const ring = (centre, color, core) => {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = core;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.moveTo(centre.x + dx * 20, centre.y + dy * 20);
      ctx.lineTo(centre.x + dx * 27, centre.y + dy * 27);
    }
    ctx.stroke();
    ctx.restore();
  };
  ring(aim, '#ffcf5e', '#fff2cf');
  if (world.player.reload > 0 && world.player.reloadMax > 0 && apex) {
    const percent = Math.round((1 - world.player.reload / world.player.reloadMax) * 100);
    placeLabel(ctx, `RELOADING ${percent}%`, apex.x, apex.y - 14, { size: 11, color: GOLD, world });
  }
  if (world.sea && world.sea.stormActive) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of world.enemies || []) {
      if (enemy.sunk) continue;
      const d = Math.hypot(enemy.x - world.player.x, enemy.y - world.player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }
    if (nearest) {
      const eStart = worldToScreen(world, nearest.x, nearest.y);
      eStart.y -= 10;
      const end = {
        x: eStart.x + (start.x - eStart.x) * 0.82,
        y: eStart.y + (start.y - eStart.y) * 0.82 - 8,
      };
      const eDist = Math.hypot(end.x - eStart.x, end.y - eStart.y);
      const peak = clamp(eDist * 0.3, 40, 90);
      const { points } = arcPoints(eStart, end, peak, 28);
      ctx.save();
      ctx.shadowColor = '#ff5340';
      ctx.shadowBlur = 12;
      ctx.strokeStyle = '#ff5340';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#ffb0a0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
      ctx.stroke();
      ctx.restore();
      ring(end, '#ff7a5e', '#ffd2c8');
    }
  }
  for (const ball of (world.cannons && world.cannons.balls) || []) {
    const bStart = worldToScreen(world, ball.x, ball.y);
    const bTarget = worldToScreen(world, ball.tx, ball.ty);
    const bDist = Math.hypot(bTarget.x - bStart.x, bTarget.y - bStart.y);
    const peak = clamp(bDist * 0.15, 10, 36);
    const { points } = arcPoints({ x: bStart.x, y: bStart.y - 10 }, bTarget, peak, 16);
    const idx = Math.min(points.length - 1, Math.max(0, Math.floor(ball.t * points.length)));
    const pt = points[idx];
    const fromKestrel = ball.from === 'kestrel' || (ball.from && ball.from.key === 'kestrel') || ball.from === world.player;
    ctx.save();
    ctx.fillStyle = '#14100c';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = fromKestrel ? '#ffd27a' : '#ff7a5e';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const splash of (world.cannons && world.cannons.splashes) || []) {
    const p = worldToScreen(world, splash.x, splash.y);
    const age = clamp(splash.age / 0.9, 0, 1);
    ctx.save();
    ctx.globalAlpha = (1 - age) * 0.7;
    ctx.strokeStyle = '#cfe8f2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6 + age * 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  for (const hit of (world.cannons && world.cannons.hits) || []) {
    const p = worldToScreen(world, hit.x, hit.y);
    serifText(ctx, hit.text, p.x, p.y - hit.age * 26, 15, GOLD, 'bold', 'center', false);
  }
  ctx.restore();
}

export function drawTradePanel(ctx, world) {
  const home = ISLANDS.find((isle) => isle.key === 'home');
  if (!home || !world.player) return;
  const dist = Math.hypot(world.player.x - home.x, world.player.y - home.y);
  if (dist > 450) return;
  const p = worldToScreen(world, home.x, home.y);
  const s = p.scale || 1;
  const hx = p.x;
  const hy = p.y;
  ctx.save();
  ctx.fillStyle = '#6b4a26';
  ctx.beginPath();
  ctx.moveTo(hx + 30 * s, hy + 8 * s);
  ctx.lineTo(hx + 96 * s, hy + 26 * s);
  ctx.lineTo(hx + 96 * s, hy + 34 * s);
  ctx.lineTo(hx + 30 * s, hy + 16 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3d2712';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const t = i / 4;
    ctx.moveTo(hx + (30 + 66 * t) * s, hy + (8 + 18 * t) * s);
    ctx.lineTo(hx + (30 + 66 * t) * s, hy + (16 + 18 * t) * s);
  }
  ctx.stroke();
  for (const [bx, by] of [[118, 34], [-72, 30]]) {
    ctx.fillStyle = '#c8452c';
    ctx.beginPath();
    ctx.arc(hx + bx * s, hy + by * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(hx + (bx - 5) * s, hy + (by - 2) * s, 10 * s, 3 * s);
  }
  ctx.fillStyle = '#8a6a3a';
  ctx.fillRect(hx + 62 * s, hy + 40 * s, 10 * s, 8 * s);
  ctx.fillRect(hx + 76 * s, hy + 42 * s, 9 * s, 7 * s);
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 1;
  ctx.strokeRect(hx + 62 * s, hy + 40 * s, 10 * s, 8 * s);
  ctx.strokeRect(hx + 76 * s, hy + 42 * s, 9 * s, 7 * s);
  ctx.restore();
}

export const drawDockedPanel = drawTradePanel;
export const paintSunsetSky = drawSunsetSky;
export const paintChartSea = drawChartSea;
export const paintIsland = drawIsland;
export const paintCannonArc = drawCannonArc;
