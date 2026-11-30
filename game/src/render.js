// All drawing: the 2.5D sunset sea, the ships, the cannon arc, the dense HUD,
// the crew & cargo panel and the parchment chart. Canvas 2D only, everything
// drawn in code — no images, no emoji as art.
import { GOAL_GOLD, HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';
import { SCREEN_CHART, SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './world.js';
import { arcPoints } from './cannons.js';
import { cargoWeight, crewTotal } from './crew.js';
import { formatClock } from './sea.js';
import { sailLabel } from './ships.js';
import { drawShipSprite } from './ship-sprites.js';
import { drawSunsetSky, drawChartSea, drawIsland2, drawCannonArc } from './scene-match.js';
import { drawSmoke } from './cannon-smoke.js';

const PANEL = 'rgba(7, 20, 42, 0.93)';
const PANEL_EDGE = '#e8a33d';
const CREAM = '#f5e6c8';
const MUTED = '#9fb6c9';
const ORANGE = '#ff8c2e';
const RED = '#e5484d';
const TEAL = '#2fa8a0';
const GREEN = '#57c465';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 6);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, weight = 'bold', align = 'left') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

function bar(ctx, x, y, w, h, frac, color, bg = '#1a2f47') {
  rr(ctx, x, y, w, h, 3);
  ctx.fillStyle = bg;
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(4, w * Math.min(1, frac)), h, 3);
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(232,163,61,0.6)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// World -> screen: the camera follows the Kestrel. Higher on the chart (smaller
// world y) reads as nearer the horizon: higher on screen and smaller.
export function worldToScreen(world, wx, wy) {
  const sx = VIEW_W / 2 + (wx - world.player.x) * 0.55;
  const sy = 305 + (wy - world.player.y) * 0.38;
  const scale = Math.max(0.5, Math.min(1.35, 0.55 + (sy - HORIZON_Y) / 480));
  return { x: sx, y: sy, scale };
}

function drawSky(ctx, world) {
  const storm = world.sea.stormActive;
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y + 4);
  if (storm) {
    g.addColorStop(0, '#1c2340');
    g.addColorStop(0.6, '#4a3a5e');
    g.addColorStop(1, '#8a4a3a');
  } else {
    g.addColorStop(0, '#3a2a6e');
    g.addColorStop(0.45, '#c65a7a');
    g.addColorStop(0.8, '#ff8c4a');
    g.addColorStop(1, '#ffc46b');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 4);
  // The sun disc, low on the horizon, with its glare path on the water.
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
  // Flat sunset clouds.
  ctx.fillStyle = 'rgba(255, 190, 140, 0.5)';
  for (const [cx, cy, cw] of [[180, 42, 150], [980, 30, 190], [1120, 62, 120], [420, 70, 110]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, cw / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // A distant headland on the horizon.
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

function drawSea(ctx, world) {
  const g = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
  if (world.sea.stormActive) {
    g.addColorStop(0, '#14505e');
    g.addColorStop(0.5, '#0d3a4a');
    g.addColorStop(1, '#07222e');
  } else {
    g.addColorStop(0, '#2a8a96');
    g.addColorStop(0.45, '#12707e');
    g.addColorStop(1, '#07404f');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  // Sun glare path shimmering down the water.
  ctx.fillStyle = 'rgba(255, 200, 110, 0.28)';
  for (let i = 0; i < 26; i += 1) {
    const y = HORIZON_Y + 8 + i * 13;
    const w = 26 + i * 7 + Math.sin(world.time * 2 + i) * 8;
    ctx.fillRect(640 - w / 2, y, w, 3);
  }
  // Receding chart grid: lines converging on the vanishing point.
  ctx.strokeStyle = 'rgba(180, 230, 235, 0.20)';
  ctx.lineWidth = 1;
  for (let i = -8; i <= 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(640 + i * 90, HORIZON_Y);
    ctx.lineTo(640 + i * 260, VIEW_H);
    ctx.stroke();
  }
  for (let row = 0; row < 7; row += 1) {
    const y = HORIZON_Y + Math.pow(row + 1, 1.9) * 7.5;
    if (y > VIEW_H) break;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW_W, y);
    ctx.stroke();
  }
  // Squall circles on the water.
  for (const squall of world.sea.squalls) {
    const p = worldToScreen(world, squall.x, squall.y);
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, squall.radius * p.scale * 0.6, squall.radius * p.scale * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'SQUALL', p.x, p.y - squall.radius * p.scale * 0.28 - 4, 10, 'rgba(220,235,245,0.8)', 'bold', 'center');
  }
  // The whirlpool, once the storm breaks.
  const whirl = world.sea.whirlpool;
  if (whirl.pull > 0) {
    const p = worldToScreen(world, whirl.x, whirl.y);
    ctx.strokeStyle = 'rgba(220, 240, 250, 0.7)';
    ctx.lineWidth = 2;
    for (let ring = 1; ring <= 3; ring += 1) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, whirl.radius * ring * 0.5 * p.scale, whirl.radius * ring * 0.22 * p.scale, 0, world.time * 0.6, world.time * 0.6 + Math.PI * 1.5);
      ctx.stroke();
    }
    text(ctx, 'WHIRLPOOL', p.x, p.y - whirl.radius * 0.75 * p.scale, 11, '#cfe8f2', 'bold', 'center');
  }
  // Rain streaks in the storm.
  if (world.sea.stormActive) {
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.35)';
    for (let i = 0; i < 60; i += 1) {
      const rx = (i * 173 + world.time * 300) % VIEW_W;
      const ry = HORIZON_Y + ((i * 97 + world.time * 520) % (VIEW_H - HORIZON_Y));
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 4, ry + 12);
      ctx.stroke();
    }
  }
}

function drawIsland(ctx, world, isle) {
  const p = worldToScreen(world, isle.x, isle.y);
  if (p.x < -120 || p.x > VIEW_W + 120) return;
  const s = p.scale;
  // Sand ring and green top.
  ctx.fillStyle = '#d9c48a';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 95 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isle.kind === 'treasure' ? '#7fb069' : '#5d9b6a';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 6 * s, 78 * s, 16 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isle.kind === 'treasure') {
    // The pyramid of Treasure Isle, with its beacon.
    ctx.fillStyle = '#c9a86a';
    ctx.beginPath();
    ctx.moveTo(p.x - 52 * s, p.y - 8 * s);
    ctx.lineTo(p.x, p.y - 88 * s);
    ctx.lineTo(p.x + 52 * s, p.y - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8874f';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 88 * s);
    ctx.lineTo(p.x + 52 * s, p.y - 8 * s);
    ctx.lineTo(p.x + 18 * s, p.y - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 92 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
  } else if (isle.kind === 'port') {
    // Saltquay: lighthouse and palms.
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(p.x - 5 * s, p.y - 62 * s, 10 * s, 54 * s);
    ctx.fillStyle = '#c65a4a';
    ctx.fillRect(p.x - 5 * s, p.y - 48 * s, 10 * s, 10 * s);
    ctx.fillRect(p.x - 5 * s, p.y - 26 * s, 10 * s, 10 * s);
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 66 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3f7d44';
    ctx.lineWidth = 2 * s;
    for (const [px, lean] of [[-58, -1], [58, 1]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + px * s, p.y - 8 * s);
      ctx.quadraticCurveTo(p.x + (px + lean * 12) * s, p.y - 34 * s, p.x + (px + lean * 22) * s, p.y - 30 * s);
      ctx.stroke();
    }
  } else if (isle.kind === 'wreck') {
    // A broken mast and ribs above the water.
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - 20 * s, p.y - 6 * s);
    ctx.lineTo(p.x - 34 * s, p.y - 52 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p.x + 8 * s, p.y - 6 * s);
    ctx.lineTo(p.x + 22 * s, p.y - 30 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a6a45';
    ctx.beginPath();
    ctx.ellipse(p.x + 4 * s, p.y - 2 * s, 34 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Shatter Reef: dark rocks breaking the surface.
    ctx.fillStyle = '#5e5a6e';
    for (const [rx, ry, rw] of [[-40, -6, 26], [0, -14, 34], [44, -4, 22]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + (rx - rw) * s, p.y + ry * s);
      ctx.lineTo(p.x + rx * s, p.y + (ry - 22) * s);
      ctx.lineTo(p.x + (rx + rw) * s, p.y + ry * s);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Island labels stay inside the frame: clamp them clear of the side panels.
  const labelX = Math.max(90, Math.min(880, p.x));
  text(ctx, isle.name, labelX, p.y + 30 * s, 11, CREAM, 'bold', 'center');
  if (isle.kind === 'wreck' && !world.wreckLooted) {
    text(ctx, 'SALVAGE [E] 120g', labelX, p.y + 46 * s, 10, '#ffd27a', 'bold', 'center');
  }
}

function drawShip(ctx, world, ship, override) {
  const p = worldToScreen(world, ship.x, ship.y);
  const s = p.scale * (ship.kind === 'galleon' ? 1.25 : 1) * (ship.key === 'kestrel' ? 1.2 : 1);
  const x = override?.x ?? p.x;
  const y = override?.y ?? p.y;
  if (x < -260 || x > VIEW_W + 260) return;
  ctx.save();
  ctx.translate(x, y);
  if (ship.sunk) {
    ctx.rotate(0.5);
    ctx.globalAlpha = 0.55;
    ctx.translate(0, 26 * s);
  } else if (ship.crippled) {
    ctx.rotate(0.16 + Math.sin(world.time * 1.4) * 0.02);
  } else {
    ctx.rotate(ship.heel);
  }
  drawShipSprite(ctx, { s, kind: ship.kind, sail: ship.sail, crippled: ship.crippled, sunk: ship.sunk });
  ctx.restore();
  // Name plate and hull bar above the ship.
  const topY = y - (ship.kind === 'galleon' ? 150 : 132) * s;
  text(ctx, `${ship.name} · ${ship.kind === 'galleon' ? 'GALLEON' : 'SLOOP'}`, x, topY, 11, CREAM, 'bold', 'center');
  bar(ctx, x - 52 * s, topY + 5, 104 * s, 6, ship.hull / ship.hullMax, ship.hull / ship.hullMax > 0.5 ? GREEN : ship.hull / ship.hullMax > 0.25 ? ORANGE : RED);
  if (ship.crippled && !ship.sunk) {
    text(ctx, 'CRIPPLED — BOARD [B]', x, topY + 26, 11, '#ffd27a', 'bold', 'center');
  }
}

function drawGorm(ctx, world) {
  const gorm = world.sea.gorm;
  if (gorm.state === 'deep' && gorm.depth > 20) {
    // Only a dark fin and a depth reading while he is down.
    const p = worldToScreen(world, gorm.x, gorm.y);
    ctx.fillStyle = '#0a2f3a';
    ctx.beginPath();
    ctx.moveTo(p.x - 30, p.y);
    ctx.quadraticCurveTo(p.x, p.y - 26, p.x + 30, p.y);
    ctx.closePath();
    ctx.fill();
    text(ctx, `GORM · DEPTH ${Math.round(gorm.depth)}m`, p.x, p.y - 34, 11, '#9fd8e0', 'bold', 'center');
    return;
  }
  const p = worldToScreen(world, gorm.x, gorm.y);
  const s = 1.5 * p.scale;
  const rise = gorm.state === 'rising' ? 0.55 : 1;
  // Eruption rings on the water.
  ctx.strokeStyle = 'rgba(220, 245, 250, 0.7)';
  ctx.lineWidth = 2;
  for (let ring = 1; ring <= 2; ring += 1) {
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 10, 110 * s * ring * 0.6 * rise, 26 * s * ring * 0.6 * rise, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // The leviathan: dark teal bulk, spiked back, anchor-chained fists.
  ctx.fillStyle = '#123f4a';
  ctx.beginPath();
  ctx.moveTo(p.x - 95 * s * rise, p.y + 8);
  ctx.quadraticCurveTo(p.x - 80 * s * rise, p.y - 95 * s * rise, p.x, p.y - 105 * s * rise);
  ctx.quadraticCurveTo(p.x + 80 * s * rise, p.y - 95 * s * rise, p.x + 95 * s * rise, p.y + 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1d5a68';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y - 30 * s * rise, 62 * s * rise, 46 * s * rise, 0, 0, Math.PI * 2);
  ctx.fill();
  // Back spikes.
  ctx.fillStyle = '#0a2c36';
  for (let i = -2; i <= 2; i += 1) {
    ctx.beginPath();
    ctx.moveTo(p.x + i * 34 * s * rise - 10 * s, p.y - 62 * s * rise);
    ctx.lineTo(p.x + i * 34 * s * rise, p.y - 92 * s * rise);
    ctx.lineTo(p.x + i * 34 * s * rise + 10 * s, p.y - 62 * s * rise);
    ctx.closePath();
    ctx.fill();
  }
  // Glowing eyes.
  ctx.fillStyle = '#ffcf5a';
  ctx.beginPath();
  ctx.arc(p.x - 22 * s * rise, p.y - 52 * s * rise, 5 * s, 0, Math.PI * 2);
  ctx.arc(p.x + 22 * s * rise, p.y - 52 * s * rise, 5 * s, 0, Math.PI * 2);
  ctx.fill();
  // Anchor-chained fists raised for the slam.
  ctx.strokeStyle = '#8a8f96';
  ctx.lineWidth = 5 * s;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.x + side * 70 * s * rise, p.y - 20 * s * rise);
    ctx.lineTo(p.x + side * 118 * s * rise, p.y - 78 * s * rise);
    ctx.stroke();
    ctx.fillStyle = '#5a6068';
    ctx.fillRect(p.x + side * 118 * s * rise - 10 * s, p.y - 88 * s * rise, 20 * s, 14 * s);
  }
  const stateText = gorm.state === 'slamming' ? 'SLAM!' : gorm.state === 'rising' ? 'RISING' : `SLAM IN ${Math.max(0, Math.ceil(gorm.slamIn))}s`;
  text(ctx, `GORM THE TIDEBREAKER · ${stateText}`, p.x, p.y - 112 * s * rise, 12, '#ffd27a', 'bold', 'center');
  bar(ctx, p.x - 70, p.y - 104 * s * rise, 140, 6, 1, RED);
}

// Round 3 — boarding flotsam. The boarding shot's open sea was empty, so the
// wreck of the fight now litters it: broken planks, stove-in barrels, and a
// treasure chest spilling gold beside the crippled Red Eel. Every piece is
// painted, not emoji: weathered wood with grain and nails, iron-hooped
// staves, brass-bound chest, each sitting in its own soft water shadow with
// a few white wake flecks so it belongs to the sea instead of floating on
// top of it. Items arrive as world-space data (world.seaFill.flotsam,
// staged per shot in shots.js) and are projected with worldToScreen, so
// they depth-sort with the ships and scale with distance exactly like
// everything else on the water.
function drawFlotsam(ctx, world, item) {
  const p = worldToScreen(world, item.x, item.y);
  const s = p.scale * (item.s ?? 1);
  const x = p.x;
  const y = p.y;
  if (x < -80 || x > VIEW_W + 80 || y < HORIZON_Y - 10 || y > VIEW_H + 40) return;
  ctx.save();
  ctx.translate(x, y);
  // Soft water shadow first: a dark ellipse squashed flat, so the piece
  // reads as sitting IN the water, not pasted on it.
  ctx.fillStyle = 'rgba(6, 18, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 6 * s, 30 * s, 5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(item.rot ?? 0);
  if (item.kind === 'planks') {
    // Three broken boards, splayed like a fan, edges splintered.
    const boards = [
      { dx: -16, dy: -4, r: -0.28, w: 34, c: '#8a6a3e' },
      { dx: 2, dy: 2, r: 0.12, w: 40, c: '#7a5a34' },
      { dx: 12, dy: -8, r: 0.5, w: 30, c: '#6b4e2c' },
    ];
    for (const b of boards) {
      ctx.save();
      ctx.translate(b.dx * s, b.dy * s);
      ctx.rotate(b.r);
      ctx.fillStyle = b.c;
      ctx.fillRect((-b.w / 2) * s, -4 * s, b.w * s, 8 * s);
      // Wood grain: two darker lines along the board.
      ctx.strokeStyle = 'rgba(46, 30, 14, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo((-b.w / 2 + 3) * s, -1.5 * s);
      ctx.lineTo((b.w / 2 - 3) * s, -1.5 * s);
      ctx.moveTo((-b.w / 2 + 3) * s, 2 * s);
      ctx.lineTo((b.w / 2 - 3) * s, 2 * s);
      ctx.stroke();
      // Nail heads at each end.
      ctx.fillStyle = 'rgba(30, 20, 10, 0.8)';
      ctx.beginPath();
      ctx.arc((-b.w / 2 + 4) * s, 0, 1.4 * s, 0, Math.PI * 2);
      ctx.arc((b.w / 2 - 4) * s, 0, 1.4 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // One splintered end sticking up out of the water.
    ctx.strokeStyle = '#9a7a4a';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(18 * s, -6 * s);
    ctx.lineTo(24 * s, -14 * s);
    ctx.stroke();
  } else if (item.kind === 'barrels') {
    // Two barrels locked together, one on its side, one upright and stove.
    drawBarrel(ctx, -12 * s, 0, 1.05 * s, 0.5);
    drawBarrel(ctx, 12 * s, 2 * s, 0.95 * s, -0.35);
  } else if (item.kind === 'barrel') {
    drawBarrel(ctx, 0, 0, 1.1 * s, 0);
  } else if (item.kind === 'chest') {
    // A brass-bound chest, lid sprung open, gold spilling onto the water.
    ctx.fillStyle = '#4a2f16';
    ctx.fillRect(-20 * s, -6 * s, 40 * s, 16 * s);
    ctx.fillStyle = '#5d3c1d';
    ctx.beginPath();
    ctx.ellipse(0, -6 * s, 20 * s, 9 * s, 0, Math.PI, 0);
    ctx.fill();
    // Brass bands and corner studs.
    ctx.fillStyle = '#c9a227';
    ctx.fillRect(-20 * s, -2 * s, 40 * s, 2.5 * s);
    ctx.fillRect(-14 * s, -6 * s, 3 * s, 16 * s);
    ctx.fillRect(11 * s, -6 * s, 3 * s, 16 * s);
    ctx.beginPath();
    ctx.arc(-18 * s, 8 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.arc(18 * s, 8 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.fill();
    // Gold spilling from the open lid: coins and one bright glint.
    ctx.fillStyle = '#ffd94d';
    for (const [cx, cy, cr] of [[-10, -10, 2.6], [-4, -13, 2.2], [3, -11, 2.6], [9, -8, 2.0], [14, -4, 2.2]]) {
      ctx.beginPath();
      ctx.arc(cx * s, cy * s, cr * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 244, 180, 0.95)';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(-4 * s, -20 * s);
    ctx.lineTo(-4 * s, -8 * s);
    ctx.moveTo(-10 * s, -14 * s);
    ctx.lineTo(2 * s, -14 * s);
    ctx.stroke();
  }
  // Wake flecks: a few white ticks where the piece meets the water.
  ctx.rotate(-(item.rot ?? 0));
  ctx.strokeStyle = 'rgba(235, 248, 255, 0.55)';
  ctx.lineWidth = 1.2 * s;
  ctx.beginPath();
  ctx.moveTo(-26 * s, 8 * s);
  ctx.lineTo(-18 * s, 8 * s);
  ctx.moveTo(18 * s, 9 * s);
  ctx.lineTo(26 * s, 9 * s);
  ctx.moveTo(-8 * s, 11 * s);
  ctx.lineTo(4 * s, 11 * s);
  ctx.stroke();
  ctx.restore();
}

// One stave barrel, drawn at the origin, tipped by `tilt`. Alternating
// staves, two dark iron hoops, and a pale top ellipse so it reads as a
// round barrel from any small angle.
function drawBarrel(ctx, x, y, s, tilt) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  const staveColors = ['#7d5a2e', '#8a6536', '#6f4e26'];
  for (let i = 0; i < 5; i += 1) {
    ctx.fillStyle = staveColors[i % 3];
    ctx.fillRect((-11 + i * 4.4) * s, -9 * s, 4.4 * s, 18 * s);
  }
  ctx.fillStyle = '#a8814a';
  ctx.beginPath();
  ctx.ellipse(0, -9 * s, 11 * s, 3.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2e2113';
  ctx.fillRect(-11 * s, -6 * s, 22 * s, 2 * s);
  ctx.fillRect(-11 * s, 5 * s, 22 * s, 2 * s);
  ctx.restore();
}

// Round 3 — boarding sky life. Seagulls wheel over the fight and a far-off
// sail stands on the horizon, so the boarding frame has air in it as well
// as sea. These are screen-space items (world.seaFill.sky): gulls live in
// the sky above the horizon line, the distant sail sits exactly on it.
// Fixed positions, fixed wing beats — no randomness — so re-renders are
// identical.
function drawBoardingSky(ctx, skyItems) {
  ctx.save();
  for (const item of skyItems) {
    if (item.kind === 'gull') {
      const span = 10 * (item.s ?? 1);
      const lift = (item.flap ?? 0) * 3;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      // Pale under-edge first, then the dark wing stroke on top: the gull
      // reads against both the bright sun glare and the dark sea.
      ctx.strokeStyle = 'rgba(245, 235, 210, 0.5)';
      ctx.beginPath();
      ctx.moveTo(item.sx - span, item.sy + 1.5);
      ctx.quadraticCurveTo(item.sx - span / 2, item.sy - 7 - lift + 1.5, item.sx, item.sy + 1.5);
      ctx.quadraticCurveTo(item.sx + span / 2, item.sy - 7 - lift + 1.5, item.sx + span, item.sy + 1.5);
      ctx.stroke();
      ctx.strokeStyle = '#232a36';
      ctx.beginPath();
      ctx.moveTo(item.sx - span, item.sy);
      ctx.quadraticCurveTo(item.sx - span / 2, item.sy - 7 - lift, item.sx, item.sy);
      ctx.quadraticCurveTo(item.sx + span / 2, item.sy - 7 - lift, item.sx + span, item.sy);
      ctx.stroke();
    } else if (item.kind === 'distant-sail') {
      const s = item.s ?? 1;
      const x = item.sx;
      const y = item.sy;
      // A far-off sloop, hull-down on the horizon: dark hull, one pale
      // lateen sail catching the sunset, and a faint glare streak below.
      ctx.fillStyle = 'rgba(24, 18, 26, 0.9)';
      ctx.beginPath();
      ctx.moveTo(x - 13 * s, y);
      ctx.lineTo(x + 13 * s, y);
      ctx.lineTo(x + 9 * s, y + 3.5 * s);
      ctx.lineTo(x - 9 * s, y + 3.5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(24, 18, 26, 0.9)';
      ctx.lineWidth = 1.2 * s;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - 24 * s);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245, 230, 200, 0.95)';
      ctx.beginPath();
      ctx.moveTo(x, y - 23 * s);
      ctx.lineTo(x + 11 * s, y - 2 * s);
      ctx.lineTo(x, y - 2 * s);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 210, 140, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 16 * s, y + 7 * s);
      ctx.lineTo(x + 16 * s, y + 7 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawArc(ctx, world) {
  const player = world.player;
  if (player.sunk) return;
  const from = worldToScreen(world, player.x, player.y);
  const aim = worldToScreen(world, world.aimWorld.x, world.aimWorld.y);
  const points = arcPoints(from.x, from.y - 10, aim.x, aim.y, 26);
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 3;
  ctx.shadowColor = ORANGE;
  ctx.shadowBlur = 6;
  ctx.setLineDash([12, 8]);
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const pt of points) ctx.lineTo(pt.x, pt.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.shadowBlur = 0;
  // Reticle rings on the water at the aim point.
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
  // Cannonballs mid-flight along the arc.
  for (const ball of world.cannons.balls) {
    if (ball.from !== 'kestrel') continue;
    const bFrom = worldToScreen(world, ball.x, ball.y);
    const bTo = worldToScreen(world, ball.tx, ball.ty);
    const pts = arcPoints(bFrom.x, bFrom.y - 10, bTo.x, bTo.y, 8);
    const pt = pts[Math.min(pts.length - 1, Math.floor(ball.t * pts.length))];
    ctx.fillStyle = '#14100c';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 220, 150, 0.8)';
    ctx.beginPath();
    ctx.arc(pt.x - 2, pt.y - 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Enemy balls in flight, dark red.
  for (const ball of world.cannons.balls) {
    if (ball.from === 'kestrel') continue;
    const bFrom = worldToScreen(world, ball.x, ball.y);
    const bTo = worldToScreen(world, ball.tx, ball.ty);
    const pts = arcPoints(bFrom.x, bFrom.y - 10, bTo.x, bTo.y, 8);
    const pt = pts[Math.min(pts.length - 1, Math.floor(ball.t * pts.length))];
    ctx.fillStyle = '#5a1010';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Splashes and floating hit text.
  for (const splash of world.cannons.splashes) {
    const p = worldToScreen(world, splash.x, splash.y);
    const age = splash.age / 0.9;
    ctx.strokeStyle = `rgba(235, 248, 255, ${1 - age})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i += 1) {
      const ang = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - 4);
      ctx.lineTo(p.x + Math.cos(ang) * 16 * (0.4 + age), p.y - 4 - Math.sin(ang) * 14 * (0.4 + age));
      ctx.stroke();
    }
  }
  for (const hit of world.cannons.hits) {
    const p = worldToScreen(world, hit.x, hit.y);
    ctx.globalAlpha = Math.max(0, 1 - hit.age / 1.4);
    text(ctx, hit.text, p.x, p.y - hit.age * 26, 15, '#ffd27a', 'bold', 'center');
    ctx.globalAlpha = 1;
  }
}

function drawCompass(ctx, world) {
  const cx = 54;
  const cy = 48;
  ctx.fillStyle = PANEL;
  ctx.beginPath();
  ctx.arc(cx, cy, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(47, 168, 160, 0.5)';
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, 'N', cx, cy - 26, 11, CREAM, 'bold', 'center');
  text(ctx, 'S', cx, cy + 34, 11, CREAM, 'bold', 'center');
  text(ctx, 'W', cx - 30, cy + 4, 11, CREAM, 'bold', 'center');
  text(ctx, 'E', cx + 30, cy + 4, 11, CREAM, 'bold', 'center');
  // Wind needle: points where the wind blows toward.
  const ang = world.sea.windAngle;
  ctx.strokeStyle = '#7fd4e8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(ang) * 20, cy - Math.sin(ang) * 20);
  ctx.lineTo(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 24);
  ctx.stroke();
  ctx.fillStyle = ORANGE;
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 24, cy + Math.sin(ang) * 24, 4, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, `WIND ${world.sea.windKnots} KTS`, cx, cy + 50, 10, MUTED, 'bold', 'center');
}

function drawShipPanel(ctx, world) {
  const player = world.player;
  const x = 100;
  const y = 12;
  panel(ctx, x, y, 236, 100);
  text(ctx, 'THE KESTREL', x + 12, y + 22, 15, CREAM);
  text(ctx, 'ADM. MARA VOSS · SLOOP', x + 12, y + 38, 10, MUTED);
  text(ctx, `${world.knots.toFixed(1)} KTS`, x + 12, y + 56, 13, '#7fd4e8');
  text(ctx, sailLabel(player), x + 76, y + 56, 11, ORANGE);
  text(ctx, `GOLD ${world.crew.gold}`, x + 168, y + 56, 12, '#ffd27a');
  text(ctx, 'HULL', x + 12, y + 76, 10, MUTED);
  bar(ctx, x + 48, y + 68, 120, 8, player.hull / player.hullMax, player.hull / player.hullMax > 0.5 ? GREEN : RED);
  text(ctx, `${Math.ceil(player.hull)}/${player.hullMax}`, x + 174, y + 76, 10, CREAM);
  const hostiles = world.enemies.filter((e) => !e.sunk && !e.boarded).length;
  text(ctx, `HOSTILES: ${hostiles} · SUNK: ${world.kills}`, x + 12, y + 94, 10, MUTED);
}

function drawTopBar(ctx, world, soundOn) {
  const buttons = [
    { label: '[M] Chart', x: 352, w: 96 },
    { label: '[Tab] Crew', x: 454, w: 96 },
    { label: soundOn ? 'Sound: On' : 'Sound: Off', x: 556, w: 100 },
  ];
  for (const btn of buttons) {
    rr(ctx, btn.x, 12, btn.w, 28, 5);
    ctx.fillStyle = 'rgba(7, 20, 42, 0.93)';
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, 31, 12, CREAM, 'bold', 'center');
  }
  // Storm clock chip.
  rr(ctx, 668, 12, 150, 28, 5);
  ctx.fillStyle = world.sea.stormActive ? 'rgba(90, 16, 16, 0.95)' : 'rgba(7, 20, 42, 0.93)';
  ctx.fill();
  ctx.strokeStyle = world.sea.stormActive ? RED : PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const stormText = world.sea.stormActive ? 'STORM HERE!' : `STORM IN ${formatClock(world.sea.stormIn)}`;
  text(ctx, stormText, 743, 31, 12, world.sea.stormActive ? '#ffb3b3' : '#ffd27a', 'bold', 'center');
  // Event banner across the top.
  if (world.bannerAge < 8) {
    rr(ctx, 352, 46, 466, 26, 5);
    ctx.fillStyle = 'rgba(7, 20, 42, 0.93)';
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, world.banner, 360, 64, 12, '#ffe9a8', 'bold');
  }
}

function drawOrders(ctx, world) {
  const x = 8;
  const y = 118;
  panel(ctx, x, y, 216, 92);
  text(ctx, "CAPTAIN'S ORDERS", x + 10, y + 18, 11, ORANGE);
  const gormDead = world.sea.gorm.state === 'deep' && world.kills >= 1;
  const rows = [
    [`SINK GORM`, world.kills >= 2 ? 'DONE' : '0/1'],
    [`LOOT ${world.crew.loot}/${GOAL_GOLD} GOLD`, world.crew.gold >= GOAL_GOLD ? 'DONE' : `${world.crew.gold}/${GOAL_GOLD}`],
    ['REACH TREASURE ISLE', world.isleReached ? 'DONE' : '2 LEAGUES'],
  ];
  rows.forEach(([label, state], i) => {
    const ry = y + 38 + i * 18;
    text(ctx, state === 'DONE' ? '✓' : '○', x + 10, ry, 12, state === 'DONE' ? GREEN : MUTED);
    text(ctx, label, x + 28, ry, 10, state === 'DONE' ? GREEN : CREAM);
    text(ctx, state, x + 206, ry, 10, state === 'DONE' ? GREEN : '#ffd27a', 'bold', 'right');
  });
  void gormDead;
}

function drawCrewPanel(ctx, world, zones) {
  const x = 972;
  const y = 12;
  const w = 300;
  const h = 444;
  panel(ctx, x, y, w, h);
  text(ctx, 'CREW & CARGO', x + 14, y + 24, 15, CREAM);
  text(ctx, 'Sloop · 6 Guns', x + 14, y + 42, 10, MUTED);
  rr(ctx, x + 196, y + 12, 46, 22, 4);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  text(ctx, 'Ship', x + 219, y + 28, 11, '#1a1206', 'bold', 'center');
  rr(ctx, x + 246, y + 12, 40, 22, 4);
  ctx.fillStyle = '#24384f';
  ctx.fill();
  text(ctx, 'Trade', x + 266, y + 28, 11, MUTED, 'bold', 'center');
  // Port line.
  rr(ctx, x + 14, y + 50, w - 28, 30, 4);
  ctx.fillStyle = '#12283d';
  ctx.fill();
  text(ctx, 'SALTQUAY — HOME PORT', x + 22, y + 63, 11, '#7fd4e8');
  text(ctx, 'DOCKED · OPEN', x + w - 22, y + 63, 10, GREEN, 'bold', 'right');
  text(ctx, 'Cheap salt & rum here — sell relics high', x + 22, y + 76, 9, MUTED);
  // Commodity table.
  text(ctx, 'COMMODITY', x + 14, y + 100, 10, MUTED);
  text(ctx, 'PRICE', x + 150, y + 100, 10, MUTED);
  text(ctx, 'HOLD', x + 200, y + 100, 10, MUTED);
  text(ctx, 'TRADE', x + 250, y + 100, 10, MUTED);
  world.crew.cargo.forEach((item, i) => {
    const ry = y + 116 + i * 22;
    text(ctx, item.label, x + 14, ry, 11, CREAM);
    text(ctx, `${item.price}g`, x + 150, ry, 11, '#ffd27a');
    text(ctx, String(item.units), x + 200, ry, 11, CREAM);
    rr(ctx, x + 232, ry - 12, 26, 16, 3);
    ctx.fillStyle = '#1d4a2e';
    ctx.fill();
    text(ctx, 'Buy', x + 245, ry, 9, '#b8f0c8', 'bold', 'center');
    rr(ctx, x + 262, ry - 12, 26, 16, 3);
    ctx.fillStyle = '#4a2e1d';
    ctx.fill();
    text(ctx, 'Sell', x + 275, ry, 9, '#f0c8b8', 'bold', 'center');
    zones.push({ kind: 'buy', key: item.key, x: x + 232, y: ry - 12, w: 26, h: 16 });
    zones.push({ kind: 'sell', key: item.key, x: x + 262, y: ry - 12, w: 26, h: 16 });
  });
  // Crew stations.
  const sy = y + 216;
  text(ctx, 'CREW STATIONS', x + 14, sy, 11, ORANGE);
  text(ctx, `${crewTotal(world.crew)} / ${world.crew.hands} HANDS`, x + w - 14, sy, 10, MUTED, 'bold', 'right');
  const stations = [
    ['gunners', 'Gunners', '6 guns · faster reload'],
    ['sailors', 'Sailors', '+ sail & tack speed'],
    ['carpenters', 'Carpenters', '+ hull knit over time'],
  ];
  stations.forEach(([key, label, note], i) => {
    const ry = sy + 20 + i * 26;
    text(ctx, label, x + 14, ry, 11, CREAM);
    text(ctx, note, x + 14, ry + 12, 9, MUTED);
    rr(ctx, x + 196, ry - 11, 18, 16, 3);
    ctx.fillStyle = '#24384f';
    ctx.fill();
    text(ctx, '-', x + 205, ry, 11, CREAM, 'bold', 'center');
    text(ctx, String(world.crew[key]), x + 226, ry, 12, CREAM, 'bold', 'center');
    rr(ctx, x + 238, ry - 11, 18, 16, 3);
    ctx.fillStyle = '#24384f';
    ctx.fill();
    text(ctx, '+', x + 247, ry, 11, CREAM, 'bold', 'center');
    zones.push({ kind: 'station', key, delta: -1, x: x + 196, y: ry - 11, w: 18, h: 16 });
    zones.push({ kind: 'station', key, delta: 1, x: x + 238, y: ry - 11, w: 18, h: 16 });
  });
  // Cargo hold.
  const cy = sy + 104;
  text(ctx, 'CARGO HOLD', x + 14, cy, 11, ORANGE);
  text(ctx, `${cargoWeight(world.crew)}/32T`, x + w - 14, cy, 10, MUTED, 'bold', 'right');
  text(ctx, world.crew.cargo.map((item) => `${item.label.split(' ')[0]} ${item.units}`).join('   '), x + 14, cy + 16, 10, CREAM);
  // Speed vs guns balance.
  const by = cy + 36;
  text(ctx, 'SPEED VS GUNS BALANCE', x + 14, by, 11, ORANGE);
  text(ctx, 'SAILING SPEED', x + 14, by + 18, 10, MUTED);
  bar(ctx, x + 110, by + 10, 120, 8, Math.min(1, world.knots / 16), TEAL);
  text(ctx, `${world.knots.toFixed(1)} KTS`, x + 236, by + 18, 10, CREAM);
  text(ctx, 'BROADSIDE GUNS', x + 14, by + 36, 10, MUTED);
  bar(ctx, x + 110, by + 28, 120, 8, world.player.guns / 8, ORANGE);
  text(ctx, `${world.player.guns}x`, x + 236, by + 36, 10, CREAM);
  text(ctx, `Reload ${world.player.reload > 0 ? world.player.reload.toFixed(1) + 's' : 'READY'} · Powder ${world.player.powder}`, x + 14, by + 52, 10, world.player.reload > 0 ? ORANGE : GREEN);
  // Treasury footer.
  rr(ctx, x + 14, y + h - 30, w - 28, 20, 4);
  ctx.fillStyle = '#12283d';
  ctx.fill();
  text(ctx, `TREASURY: ${world.crew.gold} GOLD`, x + 22, y + h - 16, 11, '#ffd27a');
  text(ctx, `PRIZES SUNK: ${world.kills}`, x + w - 22, y + h - 16, 10, MUTED, 'bold', 'right');
}

function drawControlBar(ctx, world, soundOn) {
  const x = 8;
  const y = VIEW_H - 30;
  rr(ctx, x, y, 640, 24, 5);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1;
  ctx.stroke();
  text(ctx, 'A/D Helm · W/S Sails · Hold/Click Mouse: Cannon Arc · Tab Crew · M Chart · E Trade · Q Tide Surge', x + 10, y + 16, 10, CREAM);
  rr(ctx, 656, y, 150, 24, 5);
  ctx.fillStyle = world.player.reload > 0 ? 'rgba(90, 40, 10, 0.95)' : 'rgba(20, 70, 30, 0.95)';
  ctx.fill();
  ctx.strokeStyle = world.player.reload > 0 ? ORANGE : GREEN;
  ctx.stroke();
  const reloadText = world.player.reload > 0 ? `RELOAD ${world.player.reload.toFixed(1)}s` : 'GUNS READY — FIRE!';
  text(ctx, reloadText, 731, y + 16, 11, world.player.reload > 0 ? '#ffd27a' : '#b8f0c8', 'bold', 'center');
  rr(ctx, 814, y, 150, 24, 5);
  ctx.fillStyle = world.surge.ready ? 'rgba(10, 60, 70, 0.95)' : PANEL;
  ctx.fill();
  ctx.strokeStyle = TEAL;
  ctx.stroke();
  text(ctx, world.surge.ready ? 'TIDE SURGE [Q] READY' : `SURGE ${Math.ceil(world.surge.cooldown)}s`, 889, y + 16, 11, '#7fd4e8', 'bold', 'center');
  void soundOn;
}

function drawChart(ctx, world) {
  // Admiralty folio: a cream aged-parchment chart, hand-drawn shaded
  // islands, trade-wind arrows, blue squall rings, two compass roses,
  // dashed trade routes, a waypoint, serif trade notes and a legend bar.
  // Every name and note is ours (Saltquay, Treasure Isle, Shatter Reef,
  // Wreck of the Meridian, our goods and prices).
  ctx.fillStyle = 'rgba(4, 10, 22, 0.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const x = 190;
  const y = 26;
  const w = 900;
  const h = 428;
  panel(ctx, x, y, w, h);
  text(ctx, 'SALT & THUNDER ADMIRALTY FOLIO', x + 170, y + 22, 10, MUTED);
  text(ctx, 'Charted Sea & Trade Winds', x + 170, y + 46, 20, CREAM);
  rr(ctx, x + w - 190, y + 14, 172, 26, 5);
  ctx.fillStyle = ORANGE;
  ctx.fill();
  text(ctx, 'Close Chart [M]', x + w - 104, y + 32, 12, '#1a1206', 'bold', 'center');
  // Parchment sheet.
  const px = x + 18;
  const py = y + 58;
  const pw = w - 36;
  const ph = h - 108;
  ctx.fillStyle = '#eadfc2';
  ctx.fillRect(px, py, pw, ph);
  // Aged mottling: deterministic soft stains, same every frame.
  const hash01 = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  for (let i = 0; i < 26; i += 1) {
    const bx = px + hash01(i * 3 + 1) * pw;
    const by = py + hash01(i * 3 + 2) * ph;
    const br = 24 + hash01(i * 3 + 3) * 46;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(160, 120, 60, 0.07)' : 'rgba(120, 90, 40, 0.05)';
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * 0.62, hash01(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tea-stain rings and a darkened edge, like a handled folio.
  ctx.strokeStyle = 'rgba(140, 100, 50, 0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(px + 90 + i * 330, py + 60 + (i % 2) * 190, 18 + i * 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(90, 60, 25, 0.35)';
  ctx.lineWidth = 5;
  ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);
  // Faint latitude / longitude grid.
  ctx.strokeStyle = 'rgba(138, 106, 69, 0.22)';
  ctx.lineWidth = 1;
  for (let gx = px + 60; gx < px + pw; gx += 60) {
    ctx.beginPath();
    ctx.moveTo(gx, py);
    ctx.lineTo(gx, py + ph);
    ctx.stroke();
  }
  for (let gy = py + 50; gy < py + ph; gy += 50) {
    ctx.beginPath();
    ctx.moveTo(px, gy);
    ctx.lineTo(px + pw, gy);
    ctx.stroke();
  }
  const serif = (str, sx, sy, size, color, weight = 'bold', align = 'left', italic = false) => {
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px Georgia, 'Times New Roman', serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, sx, sy);
  };
  const chartPos = (isle) => ({
    x: px + 60 + (isle.x / 2600) * (pw - 120),
    y: py + 40 + (isle.y / 1000) * (ph - 80),
  });
  // Trade-wind arrows across the sea (drawn early so labels sit over them).
  const windAng = world.sea.windAngle;
  ctx.strokeStyle = '#8a4a2a';
  ctx.fillStyle = '#8a4a2a';
  for (let i = 0; i < 10; i += 1) {
    const ax = px + 44 + (i % 5) * 168;
    const ay = py + 34 + Math.floor(i / 5) * 118;
    const dx = Math.cos(windAng);
    const dy = Math.sin(windAng);
    const hx = ax + dx * 26;
    const hy = ay + dy * 26;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    // Feathered head: two barbs + a dot at the tip.
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - dx * 8 - dy * 4, hy - dy * 8 + dx * 4);
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx - dx * 8 + dy * 4, hy - dy * 8 - dx * 4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hx, hy, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Dashed trade routes between our ports (under the islands).
  const route = (a, b) => {
    const pa = chartPos(a);
    const pb = chartPos(b);
    ctx.strokeStyle = '#8a5a2a';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.lineTo(pb.x, pb.y);
    ctx.stroke();
    ctx.setLineDash([]);
    // Mid-route arrowhead.
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2;
    const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
    ctx.fillStyle = '#8a5a2a';
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(ang) * 7, my + Math.sin(ang) * 7);
    ctx.lineTo(mx + Math.cos(ang + 2.6) * 7, my + Math.sin(ang + 2.6) * 7);
    ctx.lineTo(mx + Math.cos(ang - 2.6) * 7, my + Math.sin(ang - 2.6) * 7);
    ctx.closePath();
    ctx.fill();
  };
  const byKey = (key) => ISLANDS.find((isle) => isle.key === key);
  route(byKey('home'), byKey('wreck'));
  route(byKey('wreck'), byKey('isle'));
  route(byKey('home'), byKey('reef'));
  // Depth soundings in small italic serif.
  for (const [fx, fy, depth] of [[0.62, 0.15, '9'], [0.12, 0.3, '14'], [0.8, 0.7, '16'], [0.45, 0.85, '7'], [0.3, 0.62, '21']]) {
    serif(depth, px + fx * pw, py + fy * ph, 10, 'rgba(90, 70, 40, 0.75)', 'normal', 'center', true);
  }
  // Compass roses: large bottom-left, smaller bottom-right. Drawn before
  // the islands so land sits over the rose edge, as on a real folio.
  const rose = (cx, cy, r) => {
    ctx.strokeStyle = '#5a4a30';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 16; i += 1) {
      const ang = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const long = i % 4 === 0;
      const len = long ? r * 0.92 : (i % 2 === 0 ? r * 0.66 : r * 0.42);
      const half = long ? 0.09 : 0.06;
      ctx.fillStyle = i % 8 === 0 ? '#a33' : '#5a4a30';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
      ctx.lineTo(cx + Math.cos(ang + half) * r * 0.2, cy + Math.sin(ang + half) * r * 0.2);
      ctx.lineTo(cx + Math.cos(ang - half) * r * 0.2, cy + Math.sin(ang - half) * r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#5a4a30';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    serif('N', cx, cy - r - 4, 11, '#5a4a30', 'bold', 'center');
  };
  rose(px + 66, py + ph - 58, 30);
  rose(px + pw - 66, py + ph - 58, 22);
  // Islands: hand-drawn shaded landmasses, never flat blobs. Each gets an
  // irregular coastline, a soft offset shadow, a lighter sunlit inner rise
  // and a double coastline stroke, plus short hill hachures.
  const islandShape = (isle, idx, scale) => {
    const p = chartPos(isle);
    const pts = [];
    const base = isle.kind === 'treasure' ? 40 : isle.kind === 'port' ? 36 : 30;
    for (let v = 0; v < 10; v += 1) {
      const ang = (v / 10) * Math.PI * 2;
      const wob = 0.78 + hash01(idx * 31 + v * 7) * 0.45;
      pts.push([p.x + Math.cos(ang) * base * wob * scale, p.y + Math.sin(ang) * base * 0.62 * wob * scale]);
    }
    return { p, pts };
  };
  const trace = (pts) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) {
      const [cx, cy] = pts[i];
      const [nx, ny] = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(cx, cy, (cx + nx) / 2, (cy + ny) / 2);
    }
    ctx.closePath();
  };
  const LAND = {
    port: { base: '#8a9a5b', light: '#a8b878', dark: '#5f7038' },
    treasure: { base: '#c9a86a', light: '#e0c48d', dark: '#96742f' },
    wreck: { base: '#9a8a76', light: '#b8a894', dark: '#6a5a44' },
    reef: { base: '#c08a7a', light: '#d8a894', dark: '#8f5a4a' },
  };
  ISLANDS.forEach((isle, idx) => {
    const { p, pts } = islandShape(isle, idx, 1);
    const land = LAND[isle.kind] ?? LAND.reef;
    // Soft ground shadow, offset down-right.
    ctx.fillStyle = 'rgba(90, 60, 25, 0.28)';
    trace(pts.map(([sx, sy]) => [sx + 4, sy + 5]));
    ctx.fill();
    // Base landmass + sunlit inner rise + shaded lee edge.
    ctx.fillStyle = land.base;
    trace(pts);
    ctx.fill();
    const inner = islandShape(isle, idx, 0.55).pts;
    ctx.fillStyle = land.light;
    ctx.globalAlpha = 0.55;
    trace(inner.map(([sx, sy]) => [sx - 4, sy - 3]));
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = land.dark;
    ctx.lineWidth = 2;
    trace(pts);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(245, 235, 200, 0.6)';
    ctx.lineWidth = 1;
    trace(inner.map(([sx, sy]) => [sx - 4, sy - 3]));
    ctx.stroke();
    // Hill hachures: short shading strokes on the larger isles.
    ctx.strokeStyle = 'rgba(90, 60, 25, 0.5)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k += 1) {
      const hx = p.x - 12 + k * 12;
      ctx.beginPath();
      ctx.moveTo(hx, p.y - 4 + hash01(idx * 13 + k) * 6);
      ctx.lineTo(hx + 3, p.y + 6 + hash01(idx * 13 + k) * 6);
      ctx.stroke();
    }
    // Name in classic serif above the isle; wreck keeps its salvage line.
    serif(isle.name, p.x, p.y - 34, 12, '#3a2a16', 'bold', 'center');
    if (isle.kind === 'wreck' && !world.wreckLooted) {
      serif('SALVAGE [E] 120g', p.x, p.y + 46, 10, '#7a5a10', 'bold', 'center');
    }
  });
  // Squalls: blue rings over the sea.
  for (const squall of world.sea.squalls) {
    const p = { x: px + 60 + (squall.x / 2600) * (pw - 120), y: py + 40 + (squall.y / 1000) * (ph - 80) };
    ctx.fillStyle = 'rgba(70, 120, 160, 0.12)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70, 120, 160, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    serif('SQUALL', p.x, p.y + 3, 9, '#466078', 'bold', 'center');
  }
  // The Kestrel + dashed course to Treasure Isle, with a waypoint diamond.
  const kp = chartPos({ x: world.player.x, y: world.player.y });
  const tp = chartPos(ISLANDS.find((isle) => isle.key === 'isle'));
  ctx.strokeStyle = '#a33';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(kp.x, kp.y);
  ctx.lineTo(tp.x, tp.y);
  ctx.stroke();
  ctx.setLineDash([]);
  const wx = kp.x + (tp.x - kp.x) * 0.55;
  const wy = kp.y + (tp.y - kp.y) * 0.55;
  ctx.fillStyle = '#a33';
  ctx.beginPath();
  ctx.moveTo(wx, wy - 8);
  ctx.lineTo(wx + 7, wy);
  ctx.lineTo(wx, wy + 8);
  ctx.lineTo(wx - 7, wy);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f5e6c8';
  ctx.lineWidth = 1;
  ctx.stroke();
  serif('WAYPOINT', wx, wy + 22, 9, '#a33', 'bold', 'center');
  ctx.fillStyle = '#a33';
  ctx.beginPath();
  ctx.arc(kp.x, kp.y, 6, 0, Math.PI * 2);
  ctx.fill();
  serif('KESTREL', kp.x + 12, kp.y - 8, 10, '#a33', 'bold');
  // Small serif trade notes — our goods, our prices, never anyone else's.
  serif('SALT CHEAP HERE · 12g', chartPos(byKey('home')).x + 110, chartPos(byKey('home')).y + 52, 10, '#6a4a26', 'normal', 'center', true);
  serif('RUM SELLS HIGH · 18g', tp.x - 60, tp.y + 40, 10, '#6a4a26', 'normal', 'center', true);
  serif('SHALLOWS · SLOW GOING', chartPos(byKey('reef')).x + 96, chartPos(byKey('reef')).y + 8, 10, '#6a4a26', 'normal', 'center', true);
  // Legend bar.
  const ly = y + h - 36;
  ctx.fillStyle = 'rgba(232, 220, 192, 0.55)';
  ctx.fillRect(x + 10, ly - 14, w - 20, 24);
  ctx.strokeStyle = 'rgba(138, 106, 69, 0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 10, ly - 14, w - 20, 24);
  text(ctx, '■  Your sloop', x + 18, ly, 10, '#a33');
  text(ctx, '■  Treasure Isle', x + 150, ly, 10, '#c9a86a');
  text(ctx, '○  Tempest squall', x + 300, ly, 10, '#466078');
  text(ctx, `TRADE WIND: ${world.sea.windKnots} KTS · WAYPOINT: TREASURE ISLE`, x + 470, ly, 10, '#5a4a30');
}

function drawTitle(ctx, world, best) {
  ctx.fillStyle = 'rgba(4, 10, 22, 0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'SALT & THUNDER', VIEW_W / 2, 150, 52, '#ffd27a', 'bold', 'center');
  text(ctx, 'Admiral Mara Voss and the sloop Kestrel', VIEW_W / 2, 182, 18, CREAM, 'bold', 'center');
  text(ctx, 'Plunder 800 gold from the treasure fleet and reach Treasure Isle before the storm closes in.', VIEW_W / 2, 210, 13, MUTED, 'bold', 'center');
  text(ctx, 'Sink Gorm the Tidebreaker · Board crippled ships · Salvage the wreck · Call the Tide Surge [Q]', VIEW_W / 2, 232, 13, '#7fd4e8', 'bold', 'center');
  text(ctx, 'A/D steer · W/S sails · Mouse aims the cannon arc · Click / Space fires · B board · E salvage · M chart', VIEW_W / 2, 268, 12, CREAM, 'bold', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS SPACE TO WEIGH ANCHOR', VIEW_W / 2, 312, 20, '#fff3c4', 'bold', 'center');
  ctx.globalAlpha = 1;
  if (best > 0) text(ctx, `Best voyage: ${best} gold`, VIEW_W / 2, 344, 12, MUTED, 'bold', 'center');
}

function drawEnd(ctx, world, won) {
  if (!won) {
    ctx.fillStyle = 'rgba(20, 6, 6, 0.68)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    text(ctx, 'THE KESTREL GOES DOWN', VIEW_W / 2, 140, 44, '#ff8a8a', 'bold', 'center');
    text(ctx, world.overReason, VIEW_W / 2, 176, 16, CREAM, 'bold', 'center');
    text(ctx, `Gold banked: ${world.crew.gold} · Ships sunk: ${world.kills} · Wreck: ${world.wreckLooted ? 'salvaged' : 'left below'}`, VIEW_W / 2, 210, 13, MUTED, 'bold', 'center');
    text(ctx, 'The storm keeps the prize. The crew will sail again.', VIEW_W / 2, 236, 13, '#7fd4e8', 'bold', 'center');
    const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
    ctx.globalAlpha = pulse;
    text(ctx, 'PRESS SPACE TO SAIL AGAIN', VIEW_W / 2, 286, 18, '#fff3c4', 'bold', 'center');
    ctx.globalAlpha = 1;
    return;
  }
  // Victory keeps the sunset sea vivid: a light vignette only, the prize panel
  // low on the water so the Kestrel, the isle and the HUD stay in full view.
  ctx.fillStyle = 'rgba(10, 40, 20, 0.28)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Gold coin burst around the Kestrel.
  const kp = worldToScreen(world, world.player.x, world.player.y);
  for (let i = 0; i < 26; i += 1) {
    const ang = (i / 26) * Math.PI * 2 + world.time * 0.15;
    const dist = 90 + (i % 5) * 26;
    const cx = kp.x + Math.cos(ang) * dist;
    const cy = kp.y - 60 + Math.sin(ang) * dist * 0.5;
    ctx.fillStyle = i % 3 === 0 ? '#ffd27a' : '#e8a33d';
    ctx.beginPath();
    ctx.arc(cx, cy, 4 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
  panel(ctx, 340, 348, 600, 100);
  text(ctx, `PLUNDERED! ${world.crew.gold} GOLD`, 640, 382, 26, '#ffd27a', 'bold', 'center');
  text(ctx, 'TREASURE ISLE REACHED — Admiral Mara Voss takes the isle, the fleet is hers.', 640, 404, 12, CREAM, 'bold', 'center');
  text(ctx, `Gold banked: ${world.crew.gold} · Ships sunk: ${world.kills} · Wreck: ${world.wreckLooted ? 'salvaged' : 'left below'}`, 640, 424, 11, MUTED, 'bold', 'center');
  const pulse = 0.6 + 0.4 * Math.sin(world.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS SPACE TO SAIL AGAIN', 640, 444, 13, '#fff3c4', 'bold', 'center');
  ctx.globalAlpha = 1;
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
      // Depth order: far islands and ships first, near ones last.
      const drawables = [];
      for (const isle of ISLANDS) drawables.push({ y: isle.y, draw: () => drawIsland2(ctx, world, isle) });
      for (const enemy of world.enemies) {
        drawables.push({ y: enemy.y, draw: () => drawShip(ctx, world, enemy) });
      }
      // Round 3: boarding flotsam depth-sorts with the ships by world y.
      for (const item of world.seaFill?.flotsam ?? []) {
        drawables.push({ y: item.y, draw: () => drawFlotsam(ctx, world, item) });
      }
      drawables.push({ y: world.sea.gorm.y, draw: () => drawGorm(ctx, world) });
      drawables.push({ y: world.player.y, draw: () => drawShip(ctx, world, world.player) });
      drawables.sort((a, b) => a.y - b.y);
      for (const item of drawables) item.draw();
      drawCannonArc(ctx, world);
      // Round 3: staged firing smoke (cover shot) and boarding sky life
      // (gulls + distant sail) sit above the ships and the arc, below HUD.
      if (world.smoke) drawSmoke(world.smoke, ctx);
      if (world.seaFill && world.seaFill.sky) drawBoardingSky(ctx, world.seaFill.sky);
      drawCompass(ctx, world);
      drawShipPanel(ctx, world);
      drawTopBar(ctx, world, soundOn);
      drawOrders(ctx, world);
      if (!world.sea.stormActive) drawCrewPanel(ctx, world, zones);
      drawControlBar(ctx, world, soundOn);
      // Last log line, small, above the control bar.
      if (world.log.length > 0) {
        text(ctx, world.log[0], 12, VIEW_H - 40, 11, 'rgba(245, 230, 200, 0.85)', 'bold');
      }
      if (screen === SCREEN_CHART) drawChart(ctx, world);
      if (screen === SCREEN_TITLE) drawTitle(ctx, world, best);
      if (screen === SCREEN_WON) drawEnd(ctx, world, true);
      if (screen === SCREEN_LOST) drawEnd(ctx, world, false);
      if (screen === SCREEN_PAUSED) {
        ctx.fillStyle = 'rgba(4, 10, 22, 0.55)';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
        text(ctx, 'BECALMED — PAUSED', VIEW_W / 2, 220, 32, CREAM, 'bold', 'center');
        text(ctx, 'Press P or Space to sail on', VIEW_W / 2, 256, 14, MUTED, 'bold', 'center');
      }
    },
  };
}
