// All drawing: the 2.5D sunset sea, the ships, the cannon arc, the dense HUD,
// the crew & cargo panel and the parchment chart. Canvas 2D only, everything
// drawn in code — no images, no emoji as art.
import { GOAL_GOLD, HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';
import { SCREEN_CHART, SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON } from './world.js';
import { arcPoints } from './cannons.js';
import { cargoWeight, crewTotal } from './crew.js';
import { formatClock } from './sea.js';
import { sailLabel } from './ships.js';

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
  const hullLen = (ship.kind === 'galleon' ? 210 : 150) * s;
  const hullH = 34 * s;
  // Wake trailing behind the stern.
  ctx.strokeStyle = 'rgba(230, 245, 250, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hullLen / 2, 4);
  ctx.quadraticCurveTo(-hullLen / 2 - 60 * s, 2, -hullLen / 2 - 120 * s, -6);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-hullLen / 2, 10);
  ctx.quadraticCurveTo(-hullLen / 2 - 50 * s, 14, -hullLen / 2 - 100 * s, 22);
  ctx.stroke();
  // Hull: shaded wood with a dark keel and gunports.
  const hullGrad = ctx.createLinearGradient(0, -hullH, 0, hullH);
  hullGrad.addColorStop(0, '#8a5a33');
  hullGrad.addColorStop(0.55, '#6b4226');
  hullGrad.addColorStop(1, '#3d2412');
  ctx.fillStyle = hullGrad;
  ctx.beginPath();
  ctx.moveTo(-hullLen / 2, -hullH * 0.4);
  ctx.lineTo(hullLen / 2, -hullH * 0.4);
  ctx.lineTo(hullLen / 2 - 12 * s, hullH * 0.7);
  ctx.lineTo(-hullLen / 2 + 16 * s, hullH * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2c1a0c';
  ctx.fillRect(-hullLen / 2 + 8 * s, hullH * 0.45, hullLen - 20 * s, 5 * s);
  // Gunports.
  ctx.fillStyle = '#1c1208';
  const guns = ship.kind === 'galleon' ? 4 : 3;
  for (let i = 0; i < guns; i += 1) {
    const gx = -hullLen / 2 + 26 * s + i * ((hullLen - 52 * s) / Math.max(1, guns - 1));
    ctx.beginPath();
    ctx.arc(gx, 2 * s, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gold trim along the rail.
  ctx.strokeStyle = '#e8a33d';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(-hullLen / 2, -hullH * 0.4);
  ctx.lineTo(hullLen / 2, -hullH * 0.4);
  ctx.stroke();
  // Masts and sails.
  const masts = ship.kind === 'galleon' ? [-52, 0, 52] : [-28, 34];
  const sailColor = ship.sail === 'red' ? '#c0392b' : ship.sail === 'dark' ? '#3a3348' : '#f7f2e2';
  const sailShade = ship.sail === 'red' ? '#8e2418' : ship.sail === 'dark' ? '#241f31' : '#ddd2b4';
  for (let m = 0; m < masts.length; m += 1) {
    const mx = masts[m] * s;
    const mastH = (ship.kind === 'galleon' ? 118 : 104) * s - Math.abs(masts[m]) * 0.25 * s;
    ctx.strokeStyle = '#4a2f1a';
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(mx, -hullH * 0.4);
    ctx.lineTo(mx, -mastH);
    ctx.stroke();
    const sailW = (ship.kind === 'galleon' ? 62 : 56) * s;
    const sailH = mastH * 0.62;
    const torn = ship.crippled && m === 0;
    ctx.fillStyle = sailColor;
    ctx.beginPath();
    ctx.moveTo(mx - sailW / 2, -mastH + 8 * s);
    ctx.quadraticCurveTo(mx, -mastH + sailH * 0.5, mx - sailW / 2 + 6 * s, -mastH + sailH);
    ctx.lineTo(mx + sailW / 2 - 6 * s, -mastH + sailH);
    ctx.quadraticCurveTo(mx, -mastH + sailH * 0.5, mx + sailW / 2, -mastH + 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = sailShade;
    ctx.beginPath();
    ctx.moveTo(mx, -mastH + 8 * s);
    ctx.quadraticCurveTo(mx + sailW * 0.28, -mastH + sailH * 0.5, mx, -mastH + sailH);
    ctx.closePath();
    ctx.fill();
    if (torn) {
      ctx.fillStyle = '#0b2f3a';
      ctx.beginPath();
      ctx.moveTo(mx - sailW * 0.3, -mastH + sailH * 0.4);
      ctx.lineTo(mx + sailW * 0.1, -mastH + sailH * 0.75);
      ctx.lineTo(mx - sailW * 0.05, -mastH + sailH * 0.45);
      ctx.closePath();
      ctx.fill();
    }
    // Crow's nest on the main mast.
    if (m === 1 || (ship.kind === 'sloop' && m === 0)) {
      ctx.fillStyle = '#5d3a20';
      ctx.fillRect(mx - 7 * s, -mastH * 0.72, 14 * s, 6 * s);
    }
  }
  // Captain's flag on the main mast.
  const flagX = masts[masts.length - 1] * s;
  ctx.fillStyle = ship.sail === 'white' ? '#e8a33d' : '#e5484d';
  ctx.beginPath();
  ctx.moveTo(flagX, -((ship.kind === 'galleon' ? 118 : 104) * s - Math.abs(masts[masts.length - 1]) * 0.25 * s));
  ctx.lineTo(flagX + 22 * s, -((ship.kind === 'galleon' ? 118 : 104) * s - Math.abs(masts[masts.length - 1]) * 0.25 * s) + 5 * s);
  ctx.lineTo(flagX, -((ship.kind === 'galleon' ? 118 : 104) * s - Math.abs(masts[masts.length - 1]) * 0.25 * s) + 10 * s);
  ctx.closePath();
  ctx.fill();
  // Smoke when crippled.
  if (ship.crippled && !ship.sunk) {
    ctx.fillStyle = 'rgba(60, 60, 60, 0.5)';
    for (let i = 0; i < 3; i += 1) {
      const age = (world.time * 0.7 + i * 0.33) % 1;
      ctx.beginPath();
      ctx.arc(-hullLen * 0.2 + i * 14 * s, -hullH - age * 46 * s, (6 + age * 12) * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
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
  const h = 420;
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
  // Parchment.
  const px = x + 18;
  const py = y + 58;
  const pw = w - 36;
  const ph = h - 108;
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = '#8a6a45';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);
  // Grid + wind arrows.
  ctx.strokeStyle = 'rgba(138, 106, 69, 0.25)';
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
  ctx.fillStyle = '#5a4a30';
  for (let i = 0; i < 14; i += 1) {
    const ax = px + 40 + (i % 7) * 120;
    const ay = py + 30 + Math.floor(i / 7) * 130;
    const ang = world.sea.windAngle;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + Math.cos(ang) * 22, ay + Math.sin(ang) * 22);
    ctx.strokeStyle = '#8a4a2a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ax + Math.cos(ang) * 22, ay + Math.sin(ang) * 22, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Islands on the chart.
  const chartPos = (isle) => ({
    x: px + 60 + (isle.x / 2600) * (pw - 120),
    y: py + 40 + (isle.y / 1000) * (ph - 80),
  });
  for (const isle of ISLANDS) {
    const p = chartPos(isle);
    ctx.fillStyle = isle.kind === 'treasure' ? '#c9a86a' : isle.kind === 'port' ? '#7fb069' : '#b09a7a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 34, 22, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5a4a30';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, isle.name, p.x, p.y - 30, 11, '#3a2a16', 'bold', 'center');
  }
  // Squalls.
  for (const squall of world.sea.squalls) {
    const p = { x: px + 60 + (squall.x / 2600) * (pw - 120), y: py + 40 + (squall.y / 1000) * (ph - 80) };
    ctx.strokeStyle = 'rgba(70, 120, 160, 0.7)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, 'SQUALL', p.x, p.y, 9, '#466078', 'bold', 'center');
  }
  // The Kestrel + dashed course to Treasure Isle.
  const kp = chartPos({ x: world.player.x, y: world.player.y });
  const tp = chartPos(ISLANDS.find((isle) => isle.key === 'isle'));
  ctx.strokeStyle = '#a33';
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(kp.x, kp.y);
  ctx.lineTo(tp.x, tp.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#a33';
  ctx.beginPath();
  ctx.arc(kp.x, kp.y, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'KESTREL', kp.x + 12, kp.y - 8, 10, '#a33', 'bold');
  // Compass roses.
  for (const [cx, cy] of [[px + 70, py + ph - 60], [px + pw - 70, py + ph - 60]]) {
    ctx.strokeStyle = '#5a4a30';
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#5a4a30';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 30);
    ctx.lineTo(cx + 6, cy);
    ctx.lineTo(cx, cy + 30);
    ctx.lineTo(cx - 6, cy);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'N', cx, cy - 38, 10, '#5a4a30', 'bold', 'center');
  }
  // Legend.
  const ly = y + h - 36;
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
      drawSky(ctx, world);
      drawSea(ctx, world);
      // Depth order: far islands and ships first, near ones last.
      const drawables = [];
      for (const isle of ISLANDS) drawables.push({ y: isle.y, draw: () => drawIsland(ctx, world, isle) });
      for (const enemy of world.enemies) {
        drawables.push({ y: enemy.y, draw: () => drawShip(ctx, world, enemy) });
      }
      drawables.push({ y: world.sea.gorm.y, draw: () => drawGorm(ctx, world) });
      drawables.push({ y: world.player.y, draw: () => drawShip(ctx, world, world.player) });
      drawables.sort((a, b) => a.y - b.y);
      for (const item of drawables) item.draw();
      drawArc(ctx, world);
      drawCompass(ctx, world);
      drawShipPanel(ctx, world);
      drawTopBar(ctx, world, soundOn);
      drawOrders(ctx, world);
      drawCrewPanel(ctx, world, zones);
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
