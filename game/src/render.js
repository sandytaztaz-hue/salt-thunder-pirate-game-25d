import { GOAL_GOLD, HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';
import { SCREEN_CHART, SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './world.js';
import { arcPoints } from './cannons.js';
import { cargoWeight, crewTotal } from './crew.js';
import { formatClock } from './sea.js';
import { sailLabel } from './ships.js';
import { drawShipSprite } from './ship-sprites.js';
import { drawCannonArc, drawChartSea, drawIsland, drawSunsetSky } from './scene-match.js';
import { drawSmoke } from './cannon-smoke.js';

const PANEL_FILL = 'rgba(7, 20, 42, 0.93)';
const PANEL_EDGE = '#e8a33d';
const CREAM = '#f5e6c8';
const MUTED = '#9fb6c9';
const ORANGE = '#ff8c2e';
const RED = '#e5484d';
const TEAL = '#2fa8a0';
const GREEN = '#57c465';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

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

function drawPanel(ctx, x, y, w, h) {
  roundRectPath(ctx, x, y, w, h, 6);
  ctx.fillStyle = PANEL_FILL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawText(ctx, str, x, y, size, color, weight, align) {
  ctx.font = `${weight || 'bold'} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function drawBar(ctx, x, y, w, h, frac, color, bg) {
  roundRectPath(ctx, x, y, w, h, 3);
  ctx.fillStyle = bg || '#1a2f47';
  ctx.fill();
  if (frac > 0) {
    const clipW = Math.max(4, w * Math.min(1, frac));
    roundRectPath(ctx, x, y, clipW, h, 3);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 163, 61, 0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

export function worldToScreen(world, x, y) {
  const sx = 640 + (x - world.player.x) * 0.55;
  const sy = 305 + (y - world.player.y) * 0.38;
  const scale = clamp(0.55 + (sy - 148) / 480, 0.5, 1.35);
  return { x: sx, y: sy, scale };
}

function drawShip(ctx, world, ship, override) {
  const p = worldToScreen(world, ship.x, ship.y);
  const scale = p.scale * (ship.kind === 'galleon' ? 1.25 : 1) * (ship.key === 'kestrel' ? 1.2 : 1);
  const x = override ? override.x : p.x;
  const y = override ? override.y : p.y;
  if (x < -260 || x > VIEW_W + 260) return;
  ctx.save();
  ctx.translate(x, y);
  if (ship.sunk) {
    ctx.rotate(0.5);
    ctx.globalAlpha = 0.55;
    ctx.translate(0, -26 * scale);
  } else if (ship.crippled) {
    ctx.rotate(0.16 + Math.sin(world.time * 1.4) * 0.02);
  } else {
    ctx.rotate(ship.heel);
  }
  drawShipSprite(ctx, { s: scale, kind: ship.kind, sail: ship.sail, crippled: ship.crippled, sunk: ship.sunk });
  ctx.restore();
  const topY = y - (ship.kind === 'galleon' ? 150 : 132) * scale;
  drawText(ctx, `${ship.name} · ${ship.kind === 'galleon' ? 'GALLEON' : 'SLOOP'}`, x, topY, 11, CREAM, 'bold', 'center');
  const frac = ship.hull / ship.hullMax;
  drawBar(ctx, x - 52 * scale, topY + 5, 104 * scale, 6, frac, frac > 0.5 ? GREEN : frac > 0.25 ? ORANGE : RED);
  if (ship.crippled && !ship.sunk) {
    drawText(ctx, 'CRIPPLED — BOARD [B]', x, topY + 26, 11, '#ffd27a', 'bold', 'center');
  }
}

function drawGorm(ctx, world) {
  const gorm = world.sea.gorm;
  if (gorm.state === 'deep' && gorm.depth > 20) {
    const p = worldToScreen(world, gorm.x, gorm.y);
    ctx.fillStyle = '#0a2f3a';
    ctx.beginPath();
    ctx.moveTo(p.x - 30, p.y);
    ctx.quadraticCurveTo(p.x, p.y - 26, p.x + 30, p.y);
    ctx.closePath();
    ctx.fill();
    drawText(ctx, `GORM · DEPTH ${Math.round(gorm.depth)}m`, p.x, p.y - 34, 11, '#9fd8e0', 'bold', 'center');
    return;
  }
  const p = worldToScreen(world, gorm.x, gorm.y);
  const scale = 1.5 * p.scale;
  const rise = gorm.state === 'rising' ? 0.55 : 1;
  const x = p.x;
  const y = p.y;
  ctx.strokeStyle = 'rgba(220, 245, 250, 0.7)';
  ctx.lineWidth = 2;
  for (let ring = 1; ring <= 2; ring++) {
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 110 * scale * ring * 0.6 * rise, 26 * scale * ring * 0.6 * rise, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#123f4a';
  ctx.beginPath();
  ctx.moveTo(x - 95 * scale * rise, y + 8);
  ctx.quadraticCurveTo(x - 80 * scale * rise, y - 95 * scale * rise, x, y - 105 * scale * rise);
  ctx.quadraticCurveTo(x + 80 * scale * rise, y - 95 * scale * rise, x + 95 * scale * rise, y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1d5a68';
  ctx.beginPath();
  ctx.ellipse(x, y - 30 * scale * rise, 62 * scale * rise, 46 * scale * rise, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0a2c36';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 34 * scale * rise - 10 * scale, y - 62 * scale * rise);
    ctx.lineTo(x + i * 34 * scale * rise, y - 92 * scale * rise);
    ctx.lineTo(x + i * 34 * scale * rise + 10 * scale, y - 62 * scale * rise);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#ffcf5a';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(x + side * 22 * scale * rise, y - 52 * scale * rise, 5 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#8a8f96';
  ctx.lineWidth = 5 * scale;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + side * 70 * scale * rise, y - 20 * scale * rise);
    ctx.lineTo(x + side * 118 * scale * rise, y - 78 * scale * rise);
    ctx.stroke();
    ctx.fillStyle = '#5a6068';
    ctx.fillRect(x + side * 118 * scale * rise - 10 * scale, y - 88 * scale * rise, 20 * scale, 14 * scale);
  }
  const stateText = gorm.state === 'slamming' ? 'SLAM!' : gorm.state === 'rising' ? 'RISING' : `SLAM IN ${Math.max(0, Math.ceil(gorm.slamIn))}s`;
  drawText(ctx, `GORM THE TIDEBREAKER · ${stateText}`, x, y - 112 * scale * rise, 12, '#ffd27a', 'bold', 'center');
  drawBar(ctx, x - 70, y - 104 * scale * rise, 140, 6, 1, RED);
}

function drawBarrel(ctx, x, y, scale, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const staves = ['#7d5a2e', '#8a6536', '#6f4e26'];
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = staves[i % 3];
    ctx.fillRect((-11 + i * 4.4) * scale, -9 * scale, 4.4 * scale, 18 * scale);
  }
  ctx.fillStyle = '#a8814a';
  ctx.beginPath();
  ctx.ellipse(0, -9 * scale, 11 * scale, 3.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e2113';
  ctx.fillRect(-11 * scale, -6 * scale, 22 * scale, 2 * scale);
  ctx.fillRect(-11 * scale, 5 * scale, 22 * scale, 2 * scale);
  ctx.restore();
}

function drawFlotsam(ctx, world, item) {
  const p = worldToScreen(world, item.x, item.y);
  const scale = p.scale * (item.s || 1);
  const x = p.x;
  const y = p.y;
  if (x < -80 || x > VIEW_W + 80 || y < HORIZON_Y - 10 || y > VIEW_H + 40) return;
  const rot = item.rot || 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(6, 18, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 6 * scale, 30 * scale, 5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(rot);
  if (item.kind === 'planks') {
    const boards = [[-16, -4, -0.28, 34, '#8a6a3e'], [2, 2, 0.12, 40, '#7a5a34'], [12, -8, 0.5, 30, '#6b4e2c']];
    for (const [ox, oy, brot, w, color] of boards) {
      ctx.save();
      ctx.translate(ox * scale, oy * scale);
      ctx.rotate(brot);
      ctx.fillStyle = color;
      ctx.fillRect((-w / 2) * scale, -4 * scale, w * scale, 8 * scale);
      ctx.strokeStyle = 'rgba(46, 30, 14, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo((-w / 2 + 3) * scale, -1.5 * scale);
      ctx.lineTo((w / 2 - 3) * scale, -1.5 * scale);
      ctx.moveTo((-w / 2 + 3) * scale, 2 * scale);
      ctx.lineTo((w / 2 - 3) * scale, 2 * scale);
      ctx.stroke();
      ctx.fillStyle = 'rgba(30, 20, 10, 0.8)';
      ctx.beginPath();
      ctx.arc((-w / 2 + 4) * scale, 0, 1.4 * scale, 0, Math.PI * 2);
      ctx.arc((w / 2 - 4) * scale, 0, 1.4 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.strokeStyle = '#9a7a4a';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(18 * scale, -6 * scale);
    ctx.lineTo(24 * scale, -14 * scale);
    ctx.stroke();
  } else if (item.kind === 'barrels') {
    drawBarrel(ctx, -12 * scale, 0, 1.05 * scale, 0.5);
    drawBarrel(ctx, 12 * scale, 2 * scale, 0.95 * scale, -0.35);
  } else if (item.kind === 'barrel') {
    drawBarrel(ctx, 0, 0, 1.1 * scale, 0);
  } else if (item.kind === 'chest') {
    ctx.fillStyle = '#4a2f16';
    ctx.fillRect(-20 * scale, -6 * scale, 40 * scale, 16 * scale);
    ctx.fillStyle = '#5d3c1d';
    ctx.beginPath();
    ctx.ellipse(0, -6 * scale, 20 * scale, 9 * scale, 0, Math.PI, 0, true);
    ctx.fill();
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(-20 * scale, -2 * scale, 40 * scale, 2.5 * scale);
    ctx.fillRect(-14 * scale, -6 * scale, 3 * scale, 16 * scale);
    ctx.fillRect(11 * scale, -6 * scale, 3 * scale, 16 * scale);
    ctx.beginPath();
    ctx.arc(-18 * scale, 8 * scale, 1.6 * scale, 0, Math.PI * 2);
    ctx.arc(18 * scale, 8 * scale, 1.6 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    const coins = [[-10, -10, 2.6], [-4, -13, 2.2], [3, -11, 2.6], [9, -8, 2.0], [14, -4, 2.2]];
    for (const [cx, cy, r] of coins) {
      ctx.beginPath();
      ctx.arc(cx * scale, cy * scale, r * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 244, 180, 0.95)';
    ctx.lineWidth = 1.2 * scale;
    ctx.beginPath();
    ctx.moveTo(-4 * scale, -20 * scale);
    ctx.lineTo(-4 * scale, -8 * scale);
    ctx.moveTo(-10 * scale, -14 * scale);
    ctx.lineTo(2 * scale, -14 * scale);
    ctx.stroke();
  }
  ctx.rotate(-rot);
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.55)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(-26 * scale, 8 * scale);
  ctx.lineTo(-18 * scale, 8 * scale);
  ctx.moveTo(18 * scale, 9 * scale);
  ctx.lineTo(26 * scale, 9 * scale);
  ctx.moveTo(-8 * scale, 11 * scale);
  ctx.lineTo(4 * scale, 11 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawSkyLife(ctx, items) {
  ctx.save();
  for (const item of items) {
    if (item.kind === 'gull') {
      const span = 10 * (item.s || 1);
      const lift = (item.flap || 0) * 3;
      const sx = item.sx;
      const sy = item.sy;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(245, 235, 210, 0.5)';
      ctx.beginPath();
      ctx.moveTo(sx - span, sy + 1.5);
      ctx.quadraticCurveTo(sx - span / 2, sy - 7 - lift + 1.5, sx, sy + 1.5);
      ctx.quadraticCurveTo(sx + span / 2, sy - 7 - lift + 1.5, sx + span, sy + 1.5);
      ctx.stroke();
      ctx.strokeStyle = '#232a36';
      ctx.beginPath();
      ctx.moveTo(sx - span, sy);
      ctx.quadraticCurveTo(sx - span / 2, sy - 7 - lift, sx, sy);
      ctx.quadraticCurveTo(sx + span / 2, sy - 7 - lift, sx + span, sy);
      ctx.stroke();
    } else if (item.kind === 'distant-sail') {
      const scale = item.s || 1;
      const x = item.sx;
      const y = item.sy;
      ctx.fillStyle = 'rgba(24, 18, 26, 0.9)';
      ctx.beginPath();
      ctx.moveTo(x - 13 * scale, y);
      ctx.lineTo(x + 13 * scale, y);
      ctx.lineTo(x + 9 * scale, y + 3.5 * scale);
      ctx.lineTo(x - 9 * scale, y + 3.5 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 18, 26, 0.9)';
      ctx.lineWidth = 1.2 * scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 24 * scale);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245, 230, 200, 0.95)';
      ctx.beginPath();
      ctx.moveTo(x, y - 23 * scale);
      ctx.lineTo(x + 11 * scale, y - 2 * scale);
      ctx.lineTo(x, y - 2 * scale);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 210, 140, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 16 * scale, y + 7 * scale);
      ctx.lineTo(x + 16 * scale, y + 7 * scale);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawWindCompass(ctx, world) {
  ctx.fillStyle = PANEL_FILL;
  ctx.beginPath();
  ctx.arc(54, 48, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(54, 48, 36, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(47, 168, 160, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(54, 48, 28, 0, Math.PI * 2);
  ctx.stroke();
  drawText(ctx, 'N', 54, 22, 11, CREAM, 'bold', 'center');
  drawText(ctx, 'S', 54, 82, 11, CREAM, 'bold', 'center');
  drawText(ctx, 'W', 24, 52, 11, CREAM, 'bold', 'center');
  drawText(ctx, 'E', 84, 52, 11, CREAM, 'bold', 'center');
  const angle = world.sea.windAngle;
  ctx.strokeStyle = '#7fd4e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(54 - Math.cos(angle) * 20, 48 - Math.sin(angle) * 20);
  ctx.lineTo(54 + Math.cos(angle) * 24, 48 + Math.sin(angle) * 24);
  ctx.stroke();
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.arc(54 + Math.cos(angle) * 24, 48 + Math.sin(angle) * 24, 4, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, `WIND ${world.sea.windKnots} KTS`, 54, 98, 10, MUTED, 'bold', 'center');
}

function drawShipCard(ctx, world) {
  const player = world.player;
  const crew = world.crew;
  drawPanel(ctx, 100, 12, 236, 100);
  drawText(ctx, 'THE KESTREL', 112, 34, 15, CREAM);
  drawText(ctx, 'ADM. MARA VOSS · SLOOP', 112, 50, 10, MUTED);
  drawText(ctx, `${world.knots.toFixed(1)} KTS`, 112, 68, 13, '#7fd4e8');
  drawText(ctx, sailLabel(player), 176, 68, 11, ORANGE);
  drawText(ctx, `GOLD ${crew.gold}`, 268, 68, 12, '#ffd27a');
  drawText(ctx, 'HULL', 112, 88, 10, MUTED);
  const frac = player.hull / player.hullMax;
  drawBar(ctx, 148, 80, 120, 8, frac, frac > 0.5 ? GREEN : RED);
  drawText(ctx, `${Math.ceil(player.hull)}/${player.hullMax}`, 274, 88, 10, CREAM);
  const hostiles = world.enemies.filter((e) => !e.sunk && !e.boarded).length;
  drawText(ctx, `HOSTILES: ${hostiles} · SUNK: ${world.kills}`, 112, 106, 10, MUTED);
}

function drawTopBar(ctx, world, soundOn) {
  const buttons = [
    { x: 352, w: 96, label: '[M] Chart' },
    { x: 454, w: 96, label: '[Tab] Crew' },
    { x: 556, w: 100, label: soundOn ? 'Sound: On' : 'Sound: Off' },
  ];
  for (const btn of buttons) {
    roundRectPath(ctx, btn.x, 12, btn.w, 28, 5);
    ctx.fillStyle = PANEL_FILL;
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, btn.label, btn.x + btn.w / 2, 31, 12, CREAM, 'bold', 'center');
  }
  const storm = !!(world.sea && world.sea.stormActive);
  roundRectPath(ctx, 668, 12, 150, 28, 5);
  ctx.fillStyle = storm ? 'rgba(90, 16, 16, 0.95)' : PANEL_FILL;
  ctx.fill();
  ctx.strokeStyle = storm ? RED : PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  if (storm) {
    drawText(ctx, 'STORM HERE!', 743, 31, 12, '#ffb3b3', 'bold', 'center');
  } else {
    drawText(ctx, `STORM IN ${formatClock(world.sea.stormIn)}`, 743, 31, 12, '#ffd27a', 'bold', 'center');
  }
  if (world.bannerAge < 8) {
    roundRectPath(ctx, 352, 46, 466, 26, 5);
    ctx.fillStyle = PANEL_FILL;
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, world.banner, 360, 64, 12, '#ffe9a8', 'bold', 'left');
  }
}

function drawOrders(ctx, world) {
  const gormDead = world.kills >= 2;
  void gormDead;
  drawPanel(ctx, 8, 118, 216, 92);
  drawText(ctx, "CAPTAIN'S ORDERS", 18, 136, 11, ORANGE);
  const rows = [
    { label: 'SINK GORM', done: world.kills >= 2, state: world.kills >= 2 ? 'DONE' : '0/1' },
    { label: `LOOT ${world.crew.loot}/${GOAL_GOLD} GOLD`, done: world.crew.gold >= GOAL_GOLD, state: world.crew.gold >= GOAL_GOLD ? 'DONE' : `${world.crew.gold}/${GOAL_GOLD}` },
    { label: 'REACH TREASURE ISLE', done: !!world.isleReached, state: world.isleReached ? 'DONE' : '2 LEAGUES' },
  ];
  rows.forEach((row, i) => {
    const ry = 156 + i * 18;
    drawText(ctx, row.done ? '✓' : '○', 18, ry, 12, row.done ? GREEN : MUTED);
    drawText(ctx, row.label, 36, ry, 10, row.done ? GREEN : CREAM);
    drawText(ctx, row.state, 214, ry, 10, row.done ? GREEN : '#ffd27a', 'bold', 'right');
  });
}

function drawCrewPanel(ctx, world, zones) {
  const crew = world.crew;
  const player = world.player;
  drawPanel(ctx, 972, 12, 300, 444);
  drawText(ctx, 'CREW & CARGO', 986, 36, 15, CREAM);
  drawText(ctx, 'Sloop · 6 Guns', 986, 54, 10, MUTED);
  roundRectPath(ctx, 1168, 24, 46, 22, 4);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  drawText(ctx, 'Ship', 1191, 40, 11, '#1a1206', 'bold', 'center');
  roundRectPath(ctx, 1218, 24, 40, 22, 4);
  ctx.fillStyle = '#24384f';
  ctx.fill();
  drawText(ctx, 'Trade', 1238, 40, 11, MUTED, 'bold', 'center');
  roundRectPath(ctx, 986, 62, 272, 30, 4);
  ctx.fillStyle = '#12283d';
  ctx.fill();
  drawText(ctx, 'SALTQUAY — HOME PORT', 994, 75, 11, '#7fd4e8');
  drawText(ctx, 'DOCKED · OPEN', 1250, 75, 10, GREEN, 'bold', 'right');
  drawText(ctx, 'Cheap salt & rum here — sell relics high', 994, 88, 9, MUTED);
  drawText(ctx, 'COMMODITY', 986, 112, 10, MUTED);
  drawText(ctx, 'PRICE', 1122, 112, 10, MUTED);
  drawText(ctx, 'HOLD', 1172, 112, 10, MUTED);
  drawText(ctx, 'TRADE', 1222, 112, 10, MUTED);
  crew.cargo.forEach((item, i) => {
    const ry = 128 + i * 22;
    drawText(ctx, item.label, 986, ry, 11, CREAM);
    drawText(ctx, `${item.price}g`, 1122, ry, 11, '#ffd27a');
    drawText(ctx, String(item.units), 1172, ry, 11, CREAM);
    roundRectPath(ctx, 1204, ry - 12, 26, 16, 3);
    ctx.fillStyle = '#1d4a2e';
    ctx.fill();
    drawText(ctx, 'Buy', 1217, ry, 9, '#b8f0c8', 'bold', 'center');
    roundRectPath(ctx, 1234, ry - 12, 26, 16, 3);
    ctx.fillStyle = '#4a2e1d';
    ctx.fill();
    drawText(ctx, 'Sell', 1247, ry, 9, '#f0c8b8', 'bold', 'center');
    zones.push({ x: 1204, y: ry - 12, w: 26, h: 16, action: 'buy', key: item.key });
    zones.push({ x: 1234, y: ry - 12, w: 26, h: 16, action: 'sell', key: item.key });
  });
  drawText(ctx, 'CREW STATIONS', 986, 228, 11, ORANGE);
  drawText(ctx, `${crewTotal(crew)} / ${crew.hands} HANDS`, 1258, 228, 10, MUTED, 'bold', 'right');
  const stations = [
    { key: 'gunners', label: 'Gunners', note: '6 guns · faster reload' },
    { key: 'sailors', label: 'Sailors', note: '+ sail & tack speed' },
    { key: 'carpenters', label: 'Carpenters', note: '+ hull knit over time' },
  ];
  stations.forEach((station, i) => {
    const ry = 248 + i * 26;
    drawText(ctx, station.label, 986, ry, 11, CREAM);
    drawText(ctx, station.note, 986, ry + 12, 9, MUTED);
    roundRectPath(ctx, 1168, ry - 11, 18, 16, 3);
    ctx.fillStyle = '#24384f';
    ctx.fill();
    drawText(ctx, '-', 1177, ry, 11, CREAM, 'bold', 'center');
    drawText(ctx, String(crew[station.key]), 1198, ry, 12, CREAM, 'bold', 'center');
    roundRectPath(ctx, 1210, ry - 11, 18, 16, 3);
    ctx.fillStyle = '#24384f';
    ctx.fill();
    drawText(ctx, '+', 1219, ry, 11, CREAM, 'bold', 'center');
    zones.push({ x: 1168, y: ry - 11, w: 18, h: 16, action: 'station', key: station.key, delta: -1 });
    zones.push({ x: 1210, y: ry - 11, w: 18, h: 16, action: 'station', key: station.key, delta: 1 });
  });
  drawText(ctx, 'CARGO HOLD', 986, 332, 11, ORANGE);
  drawText(ctx, `${cargoWeight(crew)}/32T`, 1258, 332, 10, MUTED, 'bold', 'right');
  const summary = crew.cargo.map((item) => `${item.label.split(' ')[0]} ${item.units}`).join('   ');
  drawText(ctx, summary, 986, 348, 10, CREAM);
  drawText(ctx, 'SPEED VS GUNS BALANCE', 986, 368, 11, ORANGE);
  drawText(ctx, 'SAILING SPEED', 986, 386, 10, MUTED);
  drawBar(ctx, 1082, 378, 120, 8, Math.min(1, world.knots / 16), TEAL);
  drawText(ctx, `${world.knots.toFixed(1)} KTS`, 1208, 386, 10, CREAM);
  drawText(ctx, 'BROADSIDE GUNS', 986, 404, 10, MUTED);
  drawBar(ctx, 1082, 396, 120, 8, player.guns / 8, ORANGE);
  drawText(ctx, `${player.guns}x`, 1208, 404, 10, CREAM);
  const reloading = player.reload > 0;
  drawText(ctx, `Reload ${reloading ? player.reload.toFixed(1) + 's' : 'READY'} · Powder ${player.powder}`, 986, 420, 10, reloading ? ORANGE : GREEN);
  roundRectPath(ctx, 986, 426, 272, 20, 4);
  ctx.fillStyle = '#12283d';
  ctx.fill();
  drawText(ctx, `TREASURY: ${crew.gold} GOLD`, 994, 440, 11, '#ffd27a');
  drawText(ctx, `PRIZES SUNK: ${world.kills}`, 1250, 440, 10, MUTED, 'bold', 'right');
}

function drawControlBar(ctx, world, soundOn) {
  void soundOn;
  roundRectPath(ctx, 8, 450, 640, 24, 5);
  ctx.fillStyle = PANEL_FILL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, 'A/D Helm · W/S Sails · Hold/Click Mouse: Cannon Arc · Tab Crew · M Chart · E Trade · Q Tide Surge', 18, 466, 10, CREAM);
  const reloading = world.player.reload > 0;
  roundRectPath(ctx, 656, 450, 150, 24, 5);
  ctx.fillStyle = reloading ? 'rgba(90, 40, 10, 0.95)' : 'rgba(20, 70, 30, 0.95)';
  ctx.fill();
  ctx.strokeStyle = reloading ? ORANGE : GREEN;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (reloading) {
    drawText(ctx, `RELOAD ${world.player.reload.toFixed(1)}s`, 731, 466, 11, '#ffd27a', 'bold', 'center');
  } else {
    drawText(ctx, 'GUNS READY — FIRE!', 731, 466, 11, '#b8f0c8', 'bold', 'center');
  }
  const ready = world.surge.ready;
  roundRectPath(ctx, 814, 450, 150, 24, 5);
  ctx.fillStyle = ready ? 'rgba(10, 60, 70, 0.95)' : PANEL_FILL;
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1;
  ctx.stroke();
  drawText(ctx, ready ? 'TIDE SURGE [Q] READY' : `SURGE ${Math.ceil(world.surge.cooldown)}s`, 889, 466, 11, '#7fd4e8', 'bold', 'center');
}

function drawChart(ctx, world) {
  ctx.fillStyle = 'rgba(4, 10, 22, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const px = 190;
  const py = 26;
  const pw = 900;
  const ph = 428;
  drawPanel(ctx, px, py, pw, ph);
  drawText(ctx, 'SALT & THUNDER ADMIRALTY FOLIO', 360, 48, 10, MUTED);
  drawText(ctx, 'Charted Sea & Trade Winds', 360, 72, 20, CREAM);
  roundRectPath(ctx, 900, 40, 172, 26, 5);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  drawText(ctx, 'Close Chart [M]', 986, 58, 12, '#1a1206', 'bold', 'center');
  const parX = 208;
  const parY = 84;
  const parW = 864;
  const parH = 320;
  ctx.fillStyle = '#eadfc2';
  ctx.fillRect(parX, parY, parW, parH);
  const hash = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0; i < 26; i++) {
    const cx = parX + hash(i * 3 + 1) * parW;
    const cy = parY + hash(i * 3 + 2) * parH;
    const r = 24 + hash(i * 3 + 3) * 46;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(160, 120, 60, 0.07)' : 'rgba(120, 90, 40, 0.05)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, r, r * 0.62, hash(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(140, 100, 50, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(parX + 90 + i * 330, parY + 60 + (i % 2) * 190, 18 + i * 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(90, 60, 25, 0.35)';
  ctx.lineWidth = 5;
  ctx.strokeRect(parX + 2, parY + 2, parW - 4, parH - 4);
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 2;
  ctx.strokeRect(parX, parY, parW, parH);
  ctx.strokeStyle = 'rgba(138, 106, 69, 0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = parX + 60; x < parX + parW; x += 60) {
    ctx.moveTo(x, parY);
    ctx.lineTo(x, parY + parH);
  }
  for (let y = parY + 50; y < parY + parH; y += 50) {
    ctx.moveTo(parX, y);
    ctx.lineTo(parX + parW, y);
  }
  ctx.stroke();
  const chartText = (str, x, y, size, color, weight, align, italic) => {
    ctx.save();
    ctx.font = `${italic ? 'italic ' : ''}${weight || 'bold'} ${size}px Georgia, 'Times New Roman', serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
    ctx.restore();
  };
  const chartPos = (wx, wy) => ({
    x: parX + 60 + (wx / 2600) * (parW - 120),
    y: parY + 40 + (wy / 1000) * (parH - 80),
  });
  const windAngle = world.sea.windAngle;
  const cosW = Math.cos(windAngle);
  const sinW = Math.sin(windAngle);
  ctx.strokeStyle = '#8a4a2a';
  ctx.fillStyle = '#8a4a2a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const ax = parX + 44 + (i % 5) * 168;
    const ay = parY + 34 + Math.floor(i / 5) * 118;
    const tipX = ax + cosW * 26;
    const tipY = ay + sinW * 26;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - cosW * 8 - sinW * 4, tipY - sinW * 8 + cosW * 4);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - cosW * 8 + sinW * 4, tipY - sinW * 8 - cosW * 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(tipX, tipY, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  const byKey = (key) => ISLANDS.find((isle) => isle.key === key);
  const chartRoutes = [['home', 'wreck'], ['wreck', 'isle'], ['home', 'reef']];
  ctx.strokeStyle = '#8a5a2a';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 5]);
  for (const [aKey, bKey] of chartRoutes) {
    const a = chartPos(byKey(aKey).x, byKey(aKey).y);
    const b = chartPos(byKey(bKey).x, byKey(bKey).y);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    ctx.fillStyle = '#8a5a2a';
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(angle) * 7, my + Math.sin(angle) * 7);
    ctx.lineTo(mx + Math.cos(angle + 2.6) * 7, my + Math.sin(angle + 2.6) * 7);
    ctx.lineTo(mx + Math.cos(angle - 2.6) * 7, my + Math.sin(angle - 2.6) * 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.setLineDash([]);
  const soundings = [['9', 0.62, 0.15], ['14', 0.12, 0.3], ['16', 0.8, 0.7], ['7', 0.45, 0.85], ['21', 0.3, 0.62]];
  for (const [label, fx, fy] of soundings) {
    chartText(label, parX + fx * parW, parY + fy * parH, 10, 'rgba(90, 70, 40, 0.75)', 'normal', 'center', true);
  }
  const roses = [[parX + 66, parY + parH - 58, 30], [parX + parW - 66, parY + parH - 58, 22]];
  for (const [cx, cy, r] of roses) {
    ctx.strokeStyle = '#5a4a30';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const long = i % 4 === 0;
      const len = long ? r * 0.92 : i % 2 === 0 ? r * 0.66 : r * 0.42;
      const half = long ? 0.09 : 0.06;
      ctx.fillStyle = i % 8 === 0 ? '#a33' : '#5a4a30';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * len, cy + Math.sin(angle) * len);
      ctx.lineTo(cx + Math.cos(angle + half) * r * 0.2, cy + Math.sin(angle + half) * r * 0.2);
      ctx.lineTo(cx + Math.cos(angle - half) * r * 0.2, cy + Math.sin(angle - half) * r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5a4a30';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    chartText('N', cx, cy - r - 4, 11, '#5a4a30', 'bold', 'center', false);
  }
  ISLANDS.forEach((isle, idx) => {
    const pos = chartPos(isle.x, isle.y);
    const base = isle.kind === 'treasure' ? 40 : isle.kind === 'port' ? 36 : 30;
    const colors = {
      port: { base: '#8a9a5b', light: '#a8b878', dark: '#5f7038' },
      treasure: { base: '#c9a86a', light: '#e0c48d', dark: '#96742f' },
      wreck: { base: '#9a8a76', light: '#b8a894', dark: '#6a5a44' },
      reef: { base: '#c08a7a', light: '#d8a894', dark: '#8f5a4a' },
    }[isle.kind] || { base: '#c08a7a', light: '#d8a894', dark: '#8f5a4a' };
    const trace = (scale, shiftX, shiftY, wobbleSeed) => {
      const pts = [];
      for (let v = 0; v < 10; v++) {
        const angle = (v / 10) * Math.PI * 2;
        const wobble = 0.78 + hash(wobbleSeed + v * 7) * 0.45;
        pts.push([pos.x + shiftX + Math.cos(angle) * base * wobble * scale, pos.y + shiftY + Math.sin(angle) * base * 0.62 * wobble * scale]);
      }
      ctx.beginPath();
      const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const first = mid(pts[9], pts[0]);
      ctx.moveTo(first[0], first[1]);
      for (let v = 0; v < 10; v++) {
        const next = mid(pts[v], pts[(v + 1) % 10]);
        ctx.quadraticCurveTo(pts[v][0], pts[v][1], next[0], next[1]);
      }
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(90, 60, 25, 0.28)';
    trace(1, 4, 5, idx * 31);
    ctx.fill();
    ctx.fillStyle = colors.base;
    trace(1, 0, 0, idx * 31);
    ctx.fill();
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = colors.light;
    trace(0.55, -4, -3, idx * 31);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = colors.dark;
    ctx.lineWidth = 2;
    trace(1, 0, 0, idx * 31);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 235, 200, 0.6)';
    ctx.lineWidth = 1;
    trace(0.55, -4, -3, idx * 31);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(90, 60, 25, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 3; k++) {
      const hx = hash(idx * 13 + k) * 6;
      ctx.moveTo(pos.x - 12 + k * 12, pos.y - 4 + hx);
      ctx.lineTo(pos.x - 9 + k * 12, pos.y + 6 + hx);
    }
    ctx.stroke();
    chartText(isle.name, pos.x, pos.y - 34, 12, '#3a2a16', 'bold', 'center', false);
    if (isle.kind === 'wreck' && !world.wreckLooted) {
      chartText('SALVAGE [E] 120g', pos.x, pos.y + 46, 10, '#7a5a10', 'bold', 'center', false);
    }
  });
  for (const squall of (world.sea && world.sea.squalls) || []) {
    const pos = chartPos(squall.x, squall.y);
    ctx.fillStyle = 'rgba(70, 120, 160, 0.12)';
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 120, 160, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    chartText('SQUALL', pos.x, pos.y + 3, 9, '#466078', 'bold', 'center', false);
  }
  const playerPos = chartPos(world.player.x, world.player.y);
  const islePos = chartPos(byKey('isle').x, byKey('isle').y);
  ctx.strokeStyle = '#a33';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(playerPos.x, playerPos.y);
  ctx.lineTo(islePos.x, islePos.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const wx = playerPos.x + (islePos.x - playerPos.x) * 0.55;
  const wy = playerPos.y + (islePos.y - playerPos.y) * 0.55;
  ctx.fillStyle = '#a33';
  ctx.beginPath();
  ctx.moveTo(wx, wy - 8);
  ctx.lineTo(wx + 8, wy);
  ctx.lineTo(wx, wy + 8);
  ctx.lineTo(wx - 8, wy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f5e6c8';
  ctx.lineWidth = 1;
  ctx.stroke();
  chartText('WAYPOINT', wx, wy + 22, 9, '#a33', 'bold', 'center', false);
  ctx.fillStyle = '#a33';
  ctx.beginPath();
  ctx.arc(playerPos.x, playerPos.y, 6, 0, Math.PI * 2);
  ctx.fill();
  chartText('KESTREL', playerPos.x + 12, playerPos.y - 8, 10, '#a33', 'bold', 'left', false);
  const homePos = chartPos(byKey('home').x, byKey('home').y);
  const reefPos = chartPos(byKey('reef').x, byKey('reef').y);
  chartText('SALT CHEAP HERE · 12g', homePos.x + 110, homePos.y + 52, 10, '#6a4a26', 'normal', 'center', true);
  chartText('RUM SELLS HIGH · 18g', islePos.x - 60, islePos.y + 40, 10, '#6a4a26', 'normal', 'center', true);
  chartText('SHALLOWS · SLOW GOING', reefPos.x + 96, reefPos.y + 8, 10, '#6a4a26', 'normal', 'center', true);
  const legendY = py + ph - 36;
  ctx.fillStyle = 'rgba(232, 220, 192, 0.55)';
  ctx.fillRect(px + 10, legendY - 14, pw - 20, 24);
  ctx.strokeStyle = 'rgba(138, 106, 69, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 10, legendY - 14, pw - 20, 24);
  drawText(ctx, '■  Your sloop', px + 18, legendY, 10, '#a33');
  drawText(ctx, '■  Treasure Isle', px + 150, legendY, 10, '#c9a86a');
  drawText(ctx, '○  Tempest squall', px + 300, legendY, 10, '#466078');
  drawText(ctx, `TRADE WIND: ${world.sea.windKnots} KTS · WAYPOINT: TREASURE ISLE`, px + 470, legendY, 10, '#5a4a30');
}

function drawTitle(ctx, world, best) {
  ctx.fillStyle = 'rgba(4, 10, 22, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawText(ctx, 'SALT & THUNDER', 640, 150, 52, '#ffd27a', 'bold', 'center');
  drawText(ctx, 'Admiral Mara Voss and the sloop Kestrel', 640, 182, 18, CREAM, 'bold', 'center');
  drawText(ctx, 'Plunder 800 gold from the treasure fleet and reach Treasure Isle before the storm closes in.', 640, 210, 13, MUTED, 'bold', 'center');
  drawText(ctx, 'Sink Gorm the Tidebreaker · Board crippled ships · Salvage the wreck · Call the Tide Surge [Q]', 640, 232, 13, '#7fd4e8', 'bold', 'center');
  drawText(ctx, 'A/D steer · W/S sails · Mouse aims the cannon arc · Click / Space fires · B board · E salvage · M chart', 640, 268, 12, CREAM, 'bold', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
  ctx.globalAlpha = pulse;
  drawText(ctx, 'PRESS SPACE TO WEIGH ANCHOR', 640, 312, 20, '#fff3c4', 'bold', 'center');
  ctx.globalAlpha = 1;
  if (best > 0) {
    drawText(ctx, `Best voyage: ${best} gold`, 640, 344, 12, MUTED, 'bold', 'center');
  }
}

function drawEnd(ctx, world, won) {
  if (!won) {
    ctx.fillStyle = 'rgba(20, 6, 6, 0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawText(ctx, 'THE KESTREL GOES DOWN', 640, 140, 44, '#ff8a8a', 'bold', 'center');
    drawText(ctx, world.overReason, 640, 176, 16, CREAM, 'bold', 'center');
    drawText(ctx, `Gold banked: ${world.crew.gold} · Ships sunk: ${world.kills} · Wreck: ${world.wreckLooted ? 'salvaged' : 'left below'}`, 640, 210, 13, MUTED, 'bold', 'center');
    drawText(ctx, 'The storm keeps the prize. The crew will sail again.', 640, 236, 13, '#7fd4e8', 'bold', 'center');
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
    ctx.globalAlpha = pulse;
    drawText(ctx, 'PRESS SPACE TO SAIL AGAIN', 640, 286, 18, '#fff3c4', 'bold', 'center');
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = 'rgba(10, 40, 20, 0.28)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const p = worldToScreen(world, world.player.x, world.player.y);
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2 + world.time * 0.15;
    const dist = 90 + (i % 5) * 26;
    const cx = p.x + Math.cos(angle) * dist;
    const cy = p.y - 60 + Math.sin(angle) * dist * 0.5;
    ctx.fillStyle = i % 3 === 0 ? '#ffd27a' : '#e8a33d';
    ctx.beginPath();
    ctx.arc(cx, cy, 4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  drawPanel(ctx, 340, 348, 600, 100);
  drawText(ctx, `PLUNDERED! ${world.crew.gold} GOLD`, 640, 382, 26, '#ffd27a', 'bold', 'center');
  drawText(ctx, 'TREASURE ISLE REACHED — Admiral Mara Voss takes the isle, the fleet is hers.', 640, 404, 12, CREAM, 'bold', 'center');
  drawText(ctx, `Gold banked: ${world.crew.gold} · Ships sunk: ${world.kills} · Wreck: ${world.wreckLooted ? 'salvaged' : 'left below'}`, 640, 424, 11, MUTED, 'bold', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
  ctx.globalAlpha = pulse;
  drawText(ctx, 'PRESS SPACE TO SAIL AGAIN', 640, 444, 13, '#fff3c4', 'bold', 'center');
  ctx.globalAlpha = 1;
}

function drawLegacySky(ctx, world) {
  const storm = !!(world.sea && world.sea.stormActive);
  const grad = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 4);
  if (storm) {
    grad.addColorStop(0, '#1c2340');
    grad.addColorStop(0.6, '#4a3a5e');
    grad.addColorStop(1, '#8a4a3a');
  } else {
    grad.addColorStop(0, '#3a2a6e');
    grad.addColorStop(0.45, '#c65a7a');
    grad.addColorStop(0.8, '#ff8c4a');
    grad.addColorStop(1, '#ffc46b');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 4);
  const sunX = 640;
  const sunY = storm ? 132 : 118;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 90);
  glow.addColorStop(0, 'rgba(255, 236, 170, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 180, 90, 0.55)');
  glow.addColorStop(1, 'rgba(255, 150, 60, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 95, sunY - 95, 190, 190);
  ctx.fillStyle = storm ? '#e8b48a' : '#fff3c4';
  ctx.beginPath();
  ctx.arc(sunX, sunY, storm ? 20 : 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 190, 140, 0.5)';
  for (const [cx, cy, w] of [[180, 42, 150], [980, 30, 190], [1120, 62, 120], [420, 70, 110]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#5a3a5e';
  ctx.beginPath();
  ctx.moveTo(60, HORIZON_Y);
  ctx.lineTo(150, 118);
  ctx.lineTo(240, HORIZON_Y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#4a2f52';
  ctx.beginPath();
  ctx.moveTo(1050, HORIZON_Y);
  ctx.lineTo(1130, 122);
  ctx.lineTo(1210, HORIZON_Y);
  ctx.closePath();
  ctx.fill();
}

function drawLegacySea(ctx, world) {
  const storm = !!(world.sea && world.sea.stormActive);
  const grad = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
  if (storm) {
    grad.addColorStop(0, '#14505e');
    grad.addColorStop(0.5, '#0d3a4a');
    grad.addColorStop(1, '#07222e');
  } else {
    grad.addColorStop(0, '#2a8a96');
    grad.addColorStop(0.45, '#12707e');
    grad.addColorStop(1, '#07404f');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  ctx.fillStyle = 'rgba(255, 200, 110, 0.28)';
  for (let i = 0; i < 26; i++) {
    const y = HORIZON_Y + 8 + i * 13;
    const w = 26 + i * 7 + Math.sin(world.time * 2 + i) * 8;
    ctx.fillRect(640 - w / 2, y, w, 3);
  }
  ctx.strokeStyle = 'rgba(180, 230, 235, 0.20)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = -8; i <= 8; i++) {
    ctx.moveTo(640 + i * 90, HORIZON_Y);
    ctx.lineTo(640 + i * 260, VIEW_H);
  }
  for (let row = 0; row <= 6; row++) {
    const y = HORIZON_Y + Math.pow(row + 1, 1.9) * 7.5;
    if (y > VIEW_H) break;
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
  }
  ctx.stroke();
  for (const squall of (world.sea && world.sea.squalls) || []) {
    const p = worldToScreen(world, squall.x, squall.y);
    const s = p.scale || 1;
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, squall.radius * s * 0.6, squall.radius * s * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    drawText(ctx, 'SQUALL', p.x, p.y - squall.radius * s * 0.28 - 4, 10, 'rgba(220, 235, 245, 0.8)', 'bold', 'center');
  }
  if (world.sea && world.sea.whirlpool && world.sea.whirlpool.pull > 0) {
    const wp = world.sea.whirlpool;
    const p = worldToScreen(world, wp.x, wp.y);
    const s = p.scale || 1;
    ctx.strokeStyle = 'rgba(220, 240, 250, 0.7)';
    ctx.lineWidth = 2;
    for (let ring = 1; ring <= 3; ring++) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, wp.radius * ring * 0.5 * s, wp.radius * ring * 0.22 * s, 0, world.time * 0.6, world.time * 0.6 + Math.PI * 1.5);
      ctx.stroke();
    }
    drawText(ctx, 'WHIRLPOOL', p.x, p.y - wp.radius * 0.75 * s, 11, '#cfe8f2', 'bold', 'center');
  }
  if (storm) {
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.35)';
    ctx.beginPath();
    for (let i = 0; i < 60; i++) {
      const x = (i * 173 + world.time * 300) % VIEW_W;
      const y = HORIZON_Y + ((i * 97 + world.time * 520) % (VIEW_H - HORIZON_Y));
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 12);
    }
    ctx.stroke();
  }
}

function drawLegacyIsland(ctx, world, island) {
  const p = worldToScreen(world, island.x, island.y);
  if (p.x < -120 || p.x > VIEW_W + 120) return;
  const s = p.scale || 1;
  const x = p.x;
  const y = p.y;
  ctx.fillStyle = '#d9c48a';
  ctx.beginPath();
  ctx.ellipse(x, y, 95 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = island.kind === 'treasure' ? '#7fb069' : '#5d9b6a';
  ctx.beginPath();
  ctx.ellipse(x, y - 6 * s, 78 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (island.kind === 'treasure') {
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.moveTo(x - 52 * s, y - 8 * s);
    ctx.lineTo(x, y - 88 * s);
    ctx.lineTo(x + 52 * s, y - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8874f';
    ctx.beginPath();
    ctx.moveTo(x, y - 88 * s);
    ctx.lineTo(x + 52 * s, y - 8 * s);
    ctx.lineTo(x + 18 * s, y - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(x, y - 92 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (island.kind === 'port') {
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(x - 5 * s, y - 62 * s, 10 * s, 54 * s);
    ctx.fillStyle = '#c65a4a';
    ctx.fillRect(x - 5 * s, y - 48 * s, 10 * s, 10 * s);
    ctx.fillRect(x - 5 * s, y - 26 * s, 10 * s, 10 * s);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(x, y - 66 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f7d44';
    ctx.lineWidth = 2 * s;
    for (const [offset, lean] of [[-58, -1], [58, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x + offset * s, y - 8 * s);
      ctx.quadraticCurveTo(x + (offset + lean * 12) * s, y - 34 * s, x + (offset + lean * 22) * s, y - 30 * s);
      ctx.stroke();
    }
  } else if (island.kind === 'wreck') {
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(x - 20 * s, y - 6 * s);
    ctx.lineTo(x - 34 * s, y - 52 * s);
    ctx.moveTo(x + 8 * s, y - 6 * s);
    ctx.lineTo(x + 22 * s, y - 30 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a6a45';
    ctx.beginPath();
    ctx.ellipse(x + 4 * s, y - 2 * s, 34 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (island.kind === 'reef') {
    ctx.fillStyle = '#5e5a6e';
    for (const [ox, oy, hw] of [[-40, -6, 26], [0, -14, 34], [44, -4, 22]]) {
      ctx.beginPath();
      ctx.moveTo(x + (ox - hw) * s, y + oy * s);
      ctx.lineTo(x + ox * s, y + (oy - 22) * s);
      ctx.lineTo(x + (ox + hw) * s, y + oy * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  const labelX = clamp(x, 90, 880);
  drawText(ctx, island.name, labelX, y + 30 * s, 11, CREAM, 'bold', 'center');
  if (island.kind === 'wreck' && !world.wreckLooted) {
    drawText(ctx, 'SALVAGE [E] 120g', labelX, y + 46 * s, 10, '#ffd27a', 'bold', 'center');
  }
}

function drawLegacyArc(ctx, world) {
  if (world.player.sunk) return;
  const start = worldToScreen(world, world.player.x, world.player.y);
  const aim = worldToScreen(world, world.aimWorld.x, world.aimWorld.y);
  const points = arcPoints(start.x, start.y - 10, aim.x, aim.y, 26);
  ctx.save();
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 3;
  ctx.shadowColor = ORANGE;
  ctx.shadowBlur = 6;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = RED;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(aim.x, aim.y, 26, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(aim.x, aim.y, 12, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = RED;
  ctx.beginPath();
  ctx.arc(aim.x, aim.y, 3, 0, Math.PI * 2);
  ctx.fill();
  const fromKestrel = (ball) => ball.from === 'kestrel' || (ball.from && ball.from.key === 'kestrel') || ball.from === world.player;
  for (const ball of world.cannons.balls) {
    const bStart = worldToScreen(world, ball.x, ball.y);
    const bTarget = worldToScreen(world, ball.tx, ball.ty);
    const pts = arcPoints(bStart.x, bStart.y - 10, bTarget.x, bTarget.y, 8);
    const idx = Math.min(pts.length - 1, Math.floor(ball.t * pts.length));
    const pt = pts[idx];
    if (fromKestrel(ball)) {
      ctx.fillStyle = '#14100c';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 220, 150, 0.8)';
      ctx.beginPath();
      ctx.arc(pt.x - 2, pt.y - 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#5a1010';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  for (const splash of world.cannons.splashes) {
    const p = worldToScreen(world, splash.x, splash.y);
    const age = splash.age / 0.9;
    ctx.strokeStyle = `rgba(235, 248, 255, ${1 - age})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      ctx.moveTo(p.x, p.y - 4);
      ctx.lineTo(p.x + Math.cos(angle) * 16 * (0.4 + age), p.y - 4 - Math.sin(angle) * 14 * (0.4 + age));
    }
    ctx.stroke();
  }
  for (const hit of world.cannons.hits) {
    const p = worldToScreen(world, hit.x, hit.y);
    ctx.globalAlpha = Math.max(0, 1 - hit.age / 1.4);
    drawText(ctx, hit.text, p.x, p.y - hit.age * 26, 15, '#ffd27a', 'bold', 'center');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const zones = [];
  return {
    zones,
    draw(world, screen, best, soundOn) {
      zones.length = 0;
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      drawSunsetSky(ctx, world);
      drawChartSea(ctx, world);
      const drawables = [];
      for (const isle of ISLANDS) {
        drawables.push({ y: isle.y, run: () => drawIsland(ctx, world, isle) });
      }
      for (const enemy of world.enemies) {
        drawables.push({ y: enemy.y, run: () => drawShip(ctx, world, enemy) });
      }
      for (const item of (world.seaFill && world.seaFill.flotsam) || []) {
        drawables.push({ y: item.y, run: () => drawFlotsam(ctx, world, item) });
      }
      drawables.push({ y: world.sea.gorm.y, run: () => drawGorm(ctx, world) });
      drawables.push({ y: world.player.y, run: () => drawShip(ctx, world, world.player) });
      drawables.sort((a, b) => a.y - b.y);
      for (const entry of drawables) entry.run();
      drawCannonArc(ctx, world);
      if (world.smoke) drawSmoke(world.smoke, ctx);
      if (world.seaFill && world.seaFill.sky) drawSkyLife(ctx, world.seaFill.sky);
      drawWindCompass(ctx, world);
      drawShipCard(ctx, world);
      drawTopBar(ctx, world, soundOn);
      drawOrders(ctx, world);
      if (!world.sea.stormActive) drawCrewPanel(ctx, world, zones);
      drawControlBar(ctx, world, soundOn);
      if (world.log && world.log.length > 0) {
        drawText(ctx, world.log[0], 12, VIEW_H - 40, 11, 'rgba(245, 230, 200, 0.85)', 'bold', 'left');
      }
      if (screen === SCREEN_CHART) {
        drawChart(ctx, world);
      } else if (screen === SCREEN_TITLE) {
        drawTitle(ctx, world, best);
      } else if (screen === SCREEN_WON) {
        drawEnd(ctx, world, true);
      } else if (screen === SCREEN_LOST) {
        drawEnd(ctx, world, false);
      } else if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(4, 10, 22, 0.55)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        drawText(ctx, 'BECALMED — PAUSED', 640, 220, 32, CREAM, 'bold', 'center');
        drawText(ctx, 'Press P or Space to sail on', 640, 256, 14, MUTED, 'bold', 'center');
      }
    },
  };
}

export const createGameRenderer = createRenderer;
