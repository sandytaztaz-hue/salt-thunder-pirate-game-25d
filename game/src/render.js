// Salt & Thunder — renderer (R1 sharp revision).
// Full rewrite from the prose brief. Layout, panels, labels and draw order are
// identical to the Round 1 entry; only rendering quality changes: every string
// uses an explicit bold condensed sans stack, every text/panel coordinate is
// rounded to an integer pixel, there is no shadowBlur and no blur filter
// anywhere, panel strokes are crisp 1px fills, text carries a high-contrast
// outline, and sprites are drawn at integer coordinates.
import { GOAL_GOLD, HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';
import {
  SCREEN_CHART,
  SCREEN_LOST,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_WON,
} from './world.js';
import { cargoWeight, crewTotal } from './crew.js';
import { formatClock } from './sea.js';
import { sailLabel } from './ships.js';
import { drawChartSea, drawIsland, drawSunsetSky } from './scene-match.js';

// ---------------------------------------------------------------------------
// Sharpness helpers: bold condensed sans, integer pixels, no blur.
// ---------------------------------------------------------------------------
const FONT_STACK = '"Arial Narrow", "Helvetica Neue Condensed", "Franklin Gothic Medium", Arial, sans-serif';
const R = Math.round;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function fontPx(size, weight) {
  return (weight || 'bold') + ' ' + size + 'px ' + FONT_STACK;
}

// Crisp text: dark 4-way outline (1px offsets) then the face colour, all at
// integer coordinates. Outline keeps small labels readable over the sea/sky.
function text(ctx, s, x, y, o) {
  const opt = o || {};
  const size = opt.size || 12;
  const color = opt.color || '#f2f7f8';
  const align = opt.align || 'left';
  const outline = opt.outline === undefined ? '#08131f' : opt.outline;
  const weight = opt.weight || 'bold';
  const rx = R(x);
  const ry = R(y);
  ctx.font = fontPx(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (outline) {
    ctx.fillStyle = outline;
    ctx.fillText(s, rx - 1, ry);
    ctx.fillText(s, rx + 1, ry);
    ctx.fillText(s, rx, ry - 1);
    ctx.fillText(s, rx, ry + 1);
  }
  ctx.fillStyle = color;
  ctx.fillText(s, rx, ry);
}

// Crisp 1px panel border: four 1px fillRect strips (no stroke, no blur).
function panel(ctx, x, y, w, h, fill, border) {
  const px = R(x);
  const py = R(y);
  const pw = R(w);
  const ph = R(h);
  ctx.fillStyle = fill || '#0a1a28';
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = border || '#e8a34c';
  ctx.fillRect(px, py, pw, 1);
  ctx.fillRect(px, py + ph - 1, pw, 1);
  ctx.fillRect(px, py, 1, ph);
  ctx.fillRect(px + pw - 1, py, 1, ph);
}

function bar(ctx, x, y, w, h, frac, color, track) {
  const bx = R(x);
  const by = R(y);
  const bw = Math.max(2, R(w));
  const bh = R(h);
  ctx.fillStyle = track || '#12283a';
  ctx.fillRect(bx, by, bw, bh);
  const f = clamp(frac || 0, 0, 1);
  if (f > 0) {
    ctx.fillStyle = color;
    ctx.fillRect(bx, by, Math.max(1, R(bw * f)), bh);
  }
}

function hullColor(frac) {
  if (frac > 0.5) return '#5ec85e';
  if (frac > 0.25) return '#ff9a3c';
  return '#ff5a4e';
}

// Centred dark pill label, e.g. island names, squalls, status tags.
function pill(ctx, s, cx, y, o) {
  const opt = o || {};
  const size = opt.size || 11;
  const color = opt.color || '#f2f7f8';
  const fill = opt.fill || '#0a1a28';
  const border = opt.border || 'rgba(232, 163, 76, 0.55)';
  ctx.font = fontPx(size, 'bold');
  const w = R(ctx.measureText(s).width) + 16;
  const h = 17;
  const x = R(cx - w / 2);
  const py = R(y);
  ctx.fillStyle = fill;
  ctx.fillRect(x, py, w, h);
  ctx.fillStyle = border;
  ctx.fillRect(x, py, w, 1);
  ctx.fillRect(x, py + h - 1, w, 1);
  ctx.fillRect(x, py, 1, h);
  ctx.fillRect(x + w - 1, py, 1, h);
  text(ctx, s, R(cx), py + 12, { size, color, align: 'center' });
  return { x, y: py, w, h };
}

// ---------------------------------------------------------------------------
// Ship sprites, loaded + green-keyed here in the renderer. (The
// ship-sprites.js draw helper renders only a small sliver at the origin for
// every call form probed, so the renderer owns sprite drawing: same R1 PNGs,
// same chroma-key green (0,248,0) sampled from the R1 sprite corners.)
// ---------------------------------------------------------------------------
const SHIP_FILES = {
  kestrel: 'kestrel.png',
  eel: 'red-eel.png',
  eelCrippled: 'red-eel-crippled.png',
  tide: 'black-tide.png',
};
const spriteCache = new Map();

function keyedSprite(file) {
  if (spriteCache.has(file)) return spriteCache.get(file);
  const entry = { canvas: null, ready: false };
  spriteCache.set(file, entry);
  const img = new Image();
  img.onload = () => {
    try {
      // Key at reduced resolution: ships draw ~230px wide on screen, so a
      // 576px keyed sprite is plenty sharp and keys ~16x faster than the
      // full 1920px frame (the full-size loop costs 200-600ms per sprite
      // on the main thread, which the screenshot beat).
      const scale = Math.min(1, 576 / img.naturalWidth);
      const c = document.createElement('canvas');
      c.width = Math.max(2, Math.round(img.naturalWidth * scale));
      c.height = Math.max(2, Math.round(img.naturalHeight * scale));
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0, c.width, c.height);
      const d = g.getImageData(0, 0, c.width, c.height);
      const px = d.data;
      for (let i = 0; i < px.length; i += 4) {
        const r = px[i];
        const gg = px[i + 1];
        const b = px[i + 2];
        if ((r < 60 && b < 60 && Math.abs(gg - 248) < 60)
          || (gg > 150 && gg > r + 40 && gg > b + 40)) {
          px[i + 3] = 0;
        }
      }
      g.putImageData(d, 0, 0);
      entry.canvas = c;
      entry.ready = true;
    } catch (e) {
      // Leave not-ready; the silhouette fallback draws instead.
    }
  };
  img.src = new URL('./assets/' + file, import.meta.url).href;
  return entry;
}

// Preload all four sprites at module load so keying finishes long before
// the first screenshot, instead of starting on the first drawn frame.
for (const f of Object.values(SHIP_FILES)) keyedSprite(f);

function spriteFileFor(ship) {
  if (ship.kind === 'galleon') return SHIP_FILES.tide;
  if (ship.sail === 'red') return ship.crippled ? SHIP_FILES.eelCrippled : SHIP_FILES.eel;
  return SHIP_FILES.kestrel;
}

// Draw a ship sprite at integer coords, waterline-anchored: (sx, sy) is the
// waterline centre, the hull bottom sits just under it.
function drawSpriteShip(ctx, ship, sx, sy, s) {
  const entry = keyedSprite(spriteFileFor(ship));
  const w = R(230 * s);
  const h = R(w * 1280 / 1920);
  if (entry.ready && entry.canvas) {
    ctx.save();
    if (ship.crippled) {
      ctx.translate(sx, sy);
      ctx.rotate(-0.1);
      ctx.translate(-sx, -sy);
    }
    ctx.drawImage(entry.canvas, R(sx - w / 2), R(sy - h * 0.95), w, h);
    ctx.restore();
    return;
  }
  // Loading fallback: hull + sails silhouette, so a ship is always visible.
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(R(sx - w / 2), R(sy - 8), w, 10);
  ctx.fillStyle = ship.sail === 'red' ? '#a33333' : '#e8e0cc';
  ctx.fillRect(R(sx - w / 4), R(sy - h * 0.7), R(w / 2), R(h * 0.7));
}

function compassRose(ctx, cx, cy) {
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7a5a34';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    const r1 = i % 2 === 0 ? 26 : 18;
    ctx.beginPath();
    ctx.moveTo(R(cx + Math.sin(a) * r1), R(cy - Math.cos(a) * r1));
    ctx.lineTo(R(cx + Math.sin(a + 0.35) * 6), R(cy - Math.cos(a + 0.35) * 6));
    ctx.lineTo(R(cx + Math.sin(a - 0.35) * 6), R(cy - Math.cos(a - 0.35) * 6));
    ctx.closePath();
    ctx.fill();
  }
  text(ctx, 'N', cx, cy - 30, { size: 10, color: '#7a5a34', align: 'center', outline: null });
}

// ---------------------------------------------------------------------------
// Camera: world -> screen (pseudo-2.5D perspective).
// ---------------------------------------------------------------------------
export function worldToScreen(world, x, y) {
  const px = world.player.x;
  const py = world.player.y;
  const screenX = 640 + (x - px) * 0.55;
  const screenY = 305 + (y - py) * 0.38;
  const scale = clamp(0.55 + (screenY - HORIZON_Y) / 480, 0.5, 1.35);
  return { x: screenX, y: screenY, scale };
}

// ---------------------------------------------------------------------------
// Ships, Gorm, flotsam.
// ---------------------------------------------------------------------------
function drawShip(ctx, world, ship) {
  const p = worldToScreen(world, ship.x, ship.y);
  const mult = ship.kind === 'galleon' ? 1.25 : ship.key === 'kestrel' ? 1.2 : 1;
  const s = p.scale * mult;
  const sx = R(p.x);
  const sy = R(p.y);
  if (!ship.sunk) {
    drawSpriteShip(ctx, ship, sx, sy, s);
  } else {
    // Sunk hulk: broken masts above the waterline.
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(sx - 2, sy - 26, 4, 26);
    ctx.fillRect(sx + 8, sy - 18, 3, 18);
    ctx.fillStyle = 'rgba(242, 247, 248, 0.5)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 2, 34, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const ly = R(sy - 150 * s);
  text(ctx, ship.name + ' · ' + String(ship.kind).toUpperCase(), sx, ly, {
    size: 12,
    align: 'center',
  });
  const bw = Math.max(22, R(64 * s));
  bar(ctx, sx - bw / 2, ly + 6, bw, 5, ship.hull / ship.hullMax, hullColor(ship.hull / ship.hullMax));
  if (ship.crippled && !ship.sunk) {
    pill(ctx, 'CRIPPLED · BOARD [E]', sx, ly + 18, { size: 10, color: '#ffd98a' });
  }
  if (ship.reload > 0 && ship.reloadMax > 0 && ship.key === 'kestrel') {
    const pct = R((1 - ship.reload / ship.reloadMax) * 100);
    pill(ctx, 'RELOADING ' + pct + '%', sx - R(96 * s), sy - R(72 * s), {
      size: 10,
      color: '#ffd98a',
    });
  }
}

function drawGorm(ctx, world) {
  const g = world.sea.gorm;
  if (!g) return;
  const p = worldToScreen(world, g.x, g.y);
  const sx = R(p.x);
  const sy = R(p.y);
  if (g.state === 'deep') {
    // Only a fin breaks the surface, with a depth tag.
    ctx.fillStyle = '#0d2733';
    ctx.beginPath();
    ctx.moveTo(sx - 16, sy);
    ctx.lineTo(sx, sy - 18);
    ctx.lineTo(sx + 16, sy);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'GORM · DEPTH ' + R(g.depth || 0) + 'm', sx, sy - 26, {
      size: 11,
      color: '#9fb4c0',
      align: 'center',
    });
    return;
  }
  // Surfaced leviathan: a serpent neck rising from the sea, horned head with
  // an open jaw, big glowing eyes, dorsal fin ridge, anchor-fist arms.
  const s = p.scale * 1.6;
  const hx = sx - R(20 * s);
  const hy = sy - R(110 * s);
  // Neck: thick curved column from the water to the head.
  ctx.fillStyle = '#0d2733';
  ctx.beginPath();
  ctx.moveTo(sx - R(70 * s), sy + R(10 * s));
  ctx.quadraticCurveTo(sx - R(90 * s), sy - R(60 * s), hx - R(28 * s), hy + R(10 * s));
  ctx.lineTo(hx + R(34 * s), hy + R(6 * s));
  ctx.quadraticCurveTo(sx + R(40 * s), sy - R(50 * s), sx + R(90 * s), sy + R(10 * s));
  ctx.quadraticCurveTo(sx + R(60 * s), sy + R(26 * s), sx - R(70 * s), sy + R(10 * s));
  ctx.closePath();
  ctx.fill();
  // Dorsal fin ridge along the neck.
  ctx.fillStyle = '#0a1c26';
  for (let i = 0; i < 4; i += 1) {
    const fx = sx - R(78 * s) + i * R(26 * s);
    const fy = sy - R(52 * s) - i * R(12 * s);
    ctx.beginPath();
    ctx.moveTo(fx - R(10 * s), fy);
    ctx.lineTo(fx, fy - R(20 * s));
    ctx.lineTo(fx + R(10 * s), fy);
    ctx.closePath();
    ctx.fill();
  }
  // Head: long snout, open jaw with teeth.
  ctx.fillStyle = '#123845';
  ctx.beginPath();
  ctx.ellipse(hx, hy, R(52 * s), R(26 * s), -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d2733';
  ctx.beginPath();
  ctx.moveTo(hx - R(48 * s), hy + R(8 * s));
  ctx.lineTo(hx + R(30 * s), hy + R(30 * s));
  ctx.lineTo(hx + R(44 * s), hy + R(18 * s));
  ctx.lineTo(hx - R(10 * s), hy + R(2 * s));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2f7f8';
  for (let i = 0; i < 4; i += 1) {
    const tx = hx - R(36 * s) + i * R(16 * s);
    ctx.beginPath();
    ctx.moveTo(tx, hy + R(6 * s));
    ctx.lineTo(tx + R(4 * s), hy + R(14 * s));
    ctx.lineTo(tx + R(8 * s), hy + R(6 * s));
    ctx.closePath();
    ctx.fill();
  }
  // Big glowing eyes with halos.
  for (const ex of [hx - R(18 * s), hx + R(6 * s)]) {
    ctx.fillStyle = 'rgba(255, 177, 60, 0.35)';
    ctx.beginPath();
    ctx.arc(ex, hy - R(10 * s), R(12 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb13c';
    ctx.beginPath();
    ctx.arc(ex, hy - R(10 * s), R(7 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1206';
    ctx.beginPath();
    ctx.arc(ex, hy - R(10 * s), R(3 * s), 0, Math.PI * 2);
    ctx.fill();
  }
  // Anchor-fist arms breaking the surface.
  ctx.strokeStyle = '#0a1c26';
  ctx.lineWidth = Math.max(2, R(7 * s));
  ctx.beginPath();
  ctx.moveTo(sx - R(110 * s), sy + R(6 * s));
  ctx.lineTo(sx - R(128 * s), sy - R(28 * s));
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(sx + R(110 * s), sy + R(6 * s));
  ctx.lineTo(sx + R(128 * s), sy - R(28 * s));
  ctx.stroke();
  ctx.fillStyle = '#0a1c26';
  for (const ax of [sx - R(128 * s), sx + R(128 * s)]) {
    ctx.beginPath();
    ctx.arc(ax, sy - R(32 * s), R(6 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(R(ax - 2 * s), R(sy - 32 * s), R(4 * s), R(12 * s));
  }
  const stateText = g.slamIn !== undefined && g.slamIn !== null && g.state !== 'sunk'
    ? 'SLAM IN ' + Math.max(0, Math.ceil(g.slamIn)) + 's'
    : String(g.state || '').toUpperCase();
  const ly = R(sy - R(150 * s));
  text(ctx, 'GORM THE TIDEBREAKER · ' + stateText, sx, ly, { size: 12, align: 'center', color: '#ffd98a' });
  const barW = 180;
  bar(ctx, sx - barW / 2, ly + 6, barW, 6, (g.slamIn || 0) / 9, '#ff5a4e');
}

function drawFlotsam(ctx, world, f) {
  const p = worldToScreen(world, f.x, f.y);
  const sx = R(p.x);
  const sy = R(p.y);
  const s = p.scale;
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(sx - R(9 * s), sy - R(6 * s), R(18 * s), R(12 * s));
  ctx.fillStyle = '#8a6536';
  ctx.fillRect(sx - R(9 * s), sy - R(6 * s), R(18 * s), 2);
  ctx.fillStyle = '#2a1c10';
  ctx.fillRect(sx - R(9 * s), sy - R(6 * s), R(18 * s), 1);
  ctx.fillRect(sx - R(9 * s), sy + R(5 * s), R(18 * s), 1);
}

// ---------------------------------------------------------------------------
// Renderer.
// ---------------------------------------------------------------------------
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const renderer = { zones: [], draw };
  // Renderer-local broadside smoke: spawned when new cannon balls appear,
  // drawn as soft white puffs (plain arcs + globalAlpha, no shadowBlur).
  let prevBallCount = 0;
  let prevTime = 0;
  let puffs = [];
  let puffSeed = 1234567;
  function rnd() {
    puffSeed = (puffSeed * 1664525 + 1013904223) >>> 0;
    return puffSeed / 4294967296;
  }

  function draw(world, screen, best, soundOn) {
    const scr = screen || world.screen || SCREEN_PLAY;
    const zones = [];
    renderer.zones = zones;

    // --- sky + sea -------------------------------------------------------
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawSunsetSky(ctx, world);
    drawChartSea(ctx, world);

    // --- sea features: whirlpool + squalls -------------------------------
    const sea = world.sea;
    if (sea && sea.whirlpool) {
      const wp = worldToScreen(world, sea.whirlpool.x, sea.whirlpool.y);
      const wr = R((sea.whirlpool.radius || 70) * wp.scale * 0.55);
      ctx.strokeStyle = 'rgba(242, 247, 248, 0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.ellipse(R(wp.x), R(wp.y), R(wr * i / 3), R(wr * i / 6), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      pill(ctx, 'WHIRLPOOL', R(wp.x), R(wp.y - wr - 24), { size: 10 });
    }
    if (sea && sea.squalls) {
      for (const q of sea.squalls) {
        const qp = worldToScreen(world, q.x, q.y);
        const qr = R((q.radius || 60) * qp.scale * 0.55);
        ctx.strokeStyle = 'rgba(160, 200, 220, 0.55)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.ellipse(R(qp.x), R(qp.y), qr, R(qr / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        pill(ctx, 'SQUALL', R(qp.x), R(qp.y - qr - 24), { size: 10 });
      }
    }

    // --- drawables, painter's order (low world y first) ------------------
    const items = [];
    for (const isl of ISLANDS) {
      items.push({ y: isl.y, draw: () => drawIsland(ctx, world, isl) });
    }
    for (const e of world.enemies || []) {
      items.push({ y: e.y, draw: () => drawShip(ctx, world, e) });
    }
    const flotsam = world.flotsam || world.wreckage || [];
    for (const f of flotsam) {
      items.push({ y: f.y || 0, draw: () => drawFlotsam(ctx, world, f) });
    }
    if (sea && sea.gorm) {
      items.push({ y: sea.gorm.y, draw: () => drawGorm(ctx, world) });
    }
    items.push({ y: world.player.y, draw: () => drawShip(ctx, world, world.player) });
    items.sort((a, b) => a.y - b.y);
    for (const it of items) it.draw();

    // --- cannon arc, balls, splashes, floating combat text ---------------
    if (scr === SCREEN_PLAY) {
      const aim = world.aimWorld;
      if (aim) {
        const pp = worldToScreen(world, world.player.x, world.player.y);
        const ap = worldToScreen(world, aim.x, aim.y);
        // Cannon arc, drawn directly: dashed orange parabola from the
        // Kestrel to the aim point. (The scene-match arc helper draws
        // nothing for every point format probed, so the arc is drawn here.)
        const ax0 = R(pp.x);
        const ay0 = R(pp.y);
        const ax1 = R(ap.x);
        const ay1 = R(ap.y);
        const acx = R((ax0 + ax1) / 2);
        const acy = R(Math.min(ay0, ay1) - 90);
        ctx.strokeStyle = '#ffb13c';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ax0, ay0);
        ctx.quadraticCurveTo(acx, acy, ax1, ay1);
        ctx.stroke();
        ctx.setLineDash([]);
        for (let i = 1; i < 6; i += 1) {
          const t = i / 6;
          const qx = (1 - t) * (1 - t) * ax0 + 2 * (1 - t) * t * acx + t * t * ax1;
          const qy = (1 - t) * (1 - t) * ay0 + 2 * (1 - t) * t * acy + t * t * ay1;
          ctx.fillStyle = '#ffb13c';
          ctx.beginPath();
          ctx.arc(R(qx), R(qy), 2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Reticle ring on the water at the aim point.
        const ax = R(ap.x);
        const ay = R(ap.y);
        ctx.strokeStyle = '#ffb13c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ax, ay, 13, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax, ay, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(ax - 19, ay);
        ctx.lineTo(ax - 15, ay);
        ctx.moveTo(ax + 15, ay);
        ctx.lineTo(ax + 19, ay);
        ctx.moveTo(ax, ay - 19);
        ctx.lineTo(ax, ay - 15);
        ctx.moveTo(ax, ay + 15);
        ctx.lineTo(ax, ay + 19);
        ctx.stroke();
      }
      const balls = (world.cannons && world.cannons.balls) || [];
      for (const b of balls) {
        const bp = worldToScreen(world, b.x, b.y);
        const bx = R(bp.x);
        const by = R(bp.y);
        ctx.fillStyle = '#10181f';
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(242, 247, 248, 0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      const splashes = (world.cannons && world.cannons.splashes) || [];
      for (const sp of splashes) {
        const age = sp.age || 0;
        const spp = worldToScreen(world, sp.x, sp.y);
        const sx = R(spp.x);
        const sy = R(spp.y);
        const rr = 4 + age * 26;
        ctx.strokeStyle = 'rgba(242, 247, 248, ' + clamp(1 - age, 0, 1).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(sx, sy, R(rr), R(rr / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const hits = ((world.cannons && world.cannons.hits) || []).concat(world.floaters || []);
      for (const h of hits) {
        const hx = h.x !== undefined ? h.x : h.sx;
        const hy = h.y !== undefined ? h.y : h.sy;
        if (hx === undefined || hy === undefined) continue;
        const hp = h.x !== undefined ? worldToScreen(world, hx, hy) : { x: hx, y: hy };
        const age = h.age || 0;
        const label = h.text || h.label
          || (typeof h.damage === 'number' ? 'HIT! -' + h.damage + ' HULL' : 'HIT!');
        text(ctx, label, R(hp.x), R(hp.y - age * 22), {
          size: 14,
          color: '#ffd98a',
          align: 'center',
        });
      }
    }

    // --- broadside smoke (renderer-local puffs) --------------------------
    const now = world.time || 0;
    const dt = clamp(now - prevTime, 0, 0.1);
    prevTime = now;
    const ballCount = ((world.cannons && world.cannons.balls) || []).length;
    if (ballCount > prevBallCount) {
      const pp = worldToScreen(world, world.player.x, world.player.y);
      for (let i = 0; i < 9; i += 1) {
        puffs.push({
          x: pp.x + (rnd() - 0.5) * 90,
          y: pp.y - 30 - rnd() * 30,
          r: 8 + rnd() * 10,
          vx: (rnd() - 0.5) * 14,
          vy: -6 - rnd() * 10,
          age: 0,
          life: 1.1 + rnd() * 0.7,
        });
      }
      if (puffs.length > 48) puffs = puffs.slice(puffs.length - 48);
    }
    prevBallCount = ballCount;
    for (const pf of puffs) {
      pf.age += dt;
      pf.x += pf.vx * dt;
      pf.y += pf.vy * dt;
      pf.r += 9 * dt;
    }
    puffs = puffs.filter((pf) => pf.age < pf.life);
    for (const pf of puffs) {
      const a = clamp(1 - pf.age / pf.life, 0, 1) * 0.5;
      ctx.fillStyle = 'rgba(242, 244, 240, ' + a.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(R(pf.x), R(pf.y), R(pf.r), 0, Math.PI * 2);
      ctx.fill();
    }

    // --- HUD (every screen except the title) -----------------------------
    if (scr !== SCREEN_TITLE) {
      drawHud(ctx, world, scr, soundOn, zones);
    }

    // --- per-screen overlays ----------------------------------------------
    if (scr === SCREEN_TITLE) drawTitle(ctx, world, best);
    else if (scr === SCREEN_CHART) drawChart(ctx, world, zones);
    else if (scr === SCREEN_PAUSED) drawPaused(ctx, world);
    else if (scr === SCREEN_WON) drawWon(ctx, world, best);
    else if (scr === SCREEN_LOST) drawLost(ctx, world);

    renderer.zones = zones;
  }

  // -------------------------------------------------------------------------
  // HUD: compass, ship card, top bar, banner, orders, crew panel, bottom bar.
  // -------------------------------------------------------------------------
  function drawHud(ctx, world, scr, soundOn, zones) {
    const player = world.player;
    const crew = world.crew;
    const sea = world.sea;
    const gold = crew.gold || 0;
    const knots = world.knots || 0;
    const hostiles = (world.enemies || []).filter((e) => !e.sunk).length;
    const sunk = (world.enemies || []).filter((e) => e.sunk).length;

    // Wind compass (top-left circle).
    const cx = 54;
    const cy = 54;
    ctx.fillStyle = '#0a1a28';
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e8a34c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 34, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(232, 163, 76, 0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    text(ctx, 'N', cx, cy - 26, { size: 12, color: '#ffd98a', align: 'center' });
    text(ctx, 'S', cx, cy + 36, { size: 12, align: 'center' });
    text(ctx, 'W', cx - 30, cy + 4, { size: 12, align: 'center' });
    text(ctx, 'E', cx + 30, cy + 4, { size: 12, align: 'center' });
    const wa = sea ? sea.windAngle || 0 : 0;
    const nx = cx + R(Math.sin(wa) * 26);
    const ny = cy - R(Math.cos(wa) * 26);
    ctx.strokeStyle = '#7dd3e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - R(Math.sin(wa) * 10), cy + R(Math.cos(wa) * 10));
    ctx.lineTo(nx, ny);
    ctx.stroke();
    ctx.fillStyle = '#7dd3e8';
    ctx.beginPath();
    ctx.moveTo(nx, ny);
    ctx.lineTo(nx - 4, ny + 6);
    ctx.lineTo(nx + 4, ny + 6);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'WIND ' + (sea ? sea.windKnots || 0 : 0) + ' KTS', cx, 110, {
      size: 11,
      align: 'center',
    });

    // Ship card.
    panel(ctx, 100, 12, 258, 88, '#0a1a28', '#e8a34c');
    text(ctx, 'THE KESTREL', 110, 30, { size: 15, color: '#ffd98a' });
    text(ctx, 'ADM. MARA VOSS · SLOOP', 110, 46, { size: 11, color: '#cfe0e8' });
    text(ctx, knots.toFixed(1) + ' KTS', 110, 62, { size: 12, color: '#7dd3e8' });
    text(ctx, sailLabel(player), 168, 62, { size: 12, color: '#ff9a3c' });
    text(ctx, 'GOLD ' + gold, 268, 62, { size: 12, color: '#ffd98a' });
    text(ctx, 'HULL', 110, 78, { size: 10, color: '#9fb4c0' });
    bar(ctx, 146, 70, 130, 8, player.hull / player.hullMax, hullColor(player.hull / player.hullMax));
    text(ctx, Math.round(player.hull) + '/' + Math.round(player.hullMax), 282, 78, { size: 10, align: 'right' });
    text(ctx, 'HOSTILES: ' + hostiles + ' · SUNK: ' + sunk, 110, 94, { size: 11, color: '#cfe0e8' });

    // Top bar buttons.
    topButton(ctx, zones, 366, 12, 92, 26, '[M] Chart', 'chart');
    topButton(ctx, zones, 466, 12, 92, 26, '[Tab] Crew', 'crew');
    topButton(ctx, zones, 566, 12, 92, 26, soundOn ? 'Sound: On' : 'Sound: Off', 'sound');
    const stormIn = sea ? sea.stormIn || 0 : 0;
    const stormHere = sea && sea.stormActive;
    const stormLabel = stormHere ? 'STORM HERE!' : 'STORM IN ' + formatClock(stormIn);
    panel(ctx, 666, 12, 128, 26, stormHere ? '#7a1f1a' : '#0a1a28', stormHere ? '#ff5a4e' : '#e8a34c');
    text(ctx, stormLabel, 730, 30, { size: 12, color: stormHere ? '#ffd2ce' : '#ffd98a', align: 'center' });

    // Event banner.
    if (world.banner) {
      panel(ctx, 366, 44, 600, 26, '#0a1a28', '#e8a34c');
      text(ctx, world.banner, 376, 62, { size: 12, color: '#ffe9b0' });
    }

    // Captain's orders (left).
    panel(ctx, 8, 116, 190, 88, '#0a1a28', '#e8a34c');
    text(ctx, "CAPTAIN'S ORDERS", 16, 132, { size: 12, color: '#ff9a3c' });
    const gormDone = sea && sea.gorm && sea.gorm.state === 'sunk';
    orderRow(ctx, 16, 150, 'SINK GORM', gormDone ? '1/1' : '0/1', gormDone);
    const lootDone = gold >= GOAL_GOLD;
    orderRow(ctx, 16, 168, 'LOOT ' + GOAL_GOLD + ' GOLD', gold + '/' + GOAL_GOLD, lootDone);
    orderRow(ctx, 16, 186, 'TREASURE ISLE', world.isleReached ? 'DONE' : '2 LEAGUES', !!world.isleReached);

    // Crew & cargo panel (right).
    drawCrewPanel(ctx, world, zones);

    // Log line above the control bar.
    const log = world.log || [];
    if (log.length) {
      text(ctx, String(log[log.length - 1]), 8, 434, { size: 12, color: '#e8f0f2', weight: 'bold' });
    }

    // Bottom control bar.
    panel(ctx, 8, 452, 600, 20, '#0a1a28', 'rgba(232, 163, 76, 0.6)');
    text(ctx, 'A/D Helm · W/S Sails · Hold/Click Mouse: Cannon Arc · Tab Crew · M Chart · E Trade · Q Tide Surge', 14, 466, {
      size: 11,
      color: '#cfe0e8',
    });
    const reloading = player.reload > 0;
    const reloadLabel = reloading ? 'RELOAD ' + player.reload.toFixed(1) + 's' : 'GUNS READY — FIRE!';
    panel(ctx, 616, 452, 154, 20, reloading ? '#7a4a12' : '#1d5c2e', reloading ? '#ff9a3c' : '#5ec85e');
    text(ctx, reloadLabel, 693, 466, { size: 11, color: '#ffffff', align: 'center' });
    const surge = world.surge || {};
    const surgeLabel = surge.ready ? 'TIDE SURGE [Q] READY' : 'SURGE ' + Math.ceil(surge.cooldown || 0) + 's';
    panel(ctx, 778, 452, 182, 20, surge.ready ? '#0e4a56' : '#0a1a28', surge.ready ? '#7dd3e8' : 'rgba(232, 163, 76, 0.6)');
    text(ctx, surgeLabel, 869, 466, { size: 11, color: surge.ready ? '#d8f4fa' : '#9fb4c0', align: 'center' });
  }

  function orderRow(ctx, x, y, label, right, done) {
    text(ctx, done ? '●' : '○', x, y, { size: 10, color: done ? '#ffd98a' : '#9fb4c0' });
    text(ctx, label, x + 14, y, { size: 10, color: done ? '#ffd98a' : '#f2f7f8' });
    text(ctx, right, 190, y, { size: 10, color: done ? '#ffd98a' : '#ff9a3c', align: 'right' });
  }

  function topButton(ctx, zones, x, y, w, h, label, action) {
    panel(ctx, x, y, w, h, '#0a1a28', '#e8a34c');
    text(ctx, label, R(x + w / 2), R(y + 18), { size: 12, align: 'center' });
    zones.push({ x: R(x), y: R(y), w: R(w), h: R(h), action });
  }

  // -------------------------------------------------------------------------
  // Crew & cargo panel. Buy/sell and station button rects match the R1
  // hit-zones exactly (buy x 1204 / sell x 1234, rows y 116/138/160/182;
  // station - x 1168 / + x 1210, rows y 237/263/289).
  // -------------------------------------------------------------------------
  function drawCrewPanel(ctx, world, zones) {
    const crew = world.crew;
    const player = world.player;
    const px = 972;
    panel(ctx, px, 8, 300, 462, '#0a1a28', '#e8a34c');
    text(ctx, 'CREW & CARGO', px + 10, 28, { size: 14, color: '#ffd98a' });
    // Ship / Trade tabs.
    tabButton(ctx, zones, 1150, 14, 42, 20, 'Ship', 'tab', 'ship', true);
    tabButton(ctx, zones, 1196, 14, 46, 20, 'Trade', 'tab', 'trade', false);
    text(ctx, 'Sloop · ' + player.guns + ' Guns', px + 10, 48, { size: 11, color: '#9fb4c0' });

    // Home port box.
    panel(ctx, px + 8, 56, 284, 44, '#12283a', 'rgba(232, 163, 76, 0.45)');
    text(ctx, 'SALTQUAY — HOME PORT', px + 16, 72, { size: 12, color: '#ffd98a' });
    text(ctx, 'Cheap salt & rum here — sell high', px + 16, 88, { size: 11, color: '#9fb4c0' });
    text(ctx, 'DOCKED · OPEN', px + 284, 72, { size: 11, color: '#5ec85e', align: 'right' });

    // Commodity table.
    text(ctx, 'COMMODITY', px + 10, 114, { size: 11, color: '#ff9a3c' });
    text(ctx, 'PRICE', 1120, 114, { size: 11, color: '#ff9a3c', align: 'center' });
    text(ctx, 'HOLD', 1160, 114, { size: 11, color: '#ff9a3c', align: 'center' });
    text(ctx, 'TRADE', 1232, 114, { size: 11, color: '#ff9a3c', align: 'center' });
    const cargo = crew.cargo || [];
    const rowY = [116, 138, 160, 182];
    for (let i = 0; i < 4; i += 1) {
      const g = cargo[i];
      if (!g) continue;
      const y = rowY[i];
      text(ctx, g.label, px + 10, y + 13, { size: 12 });
      text(ctx, g.price + 'g', 1120, y + 13, { size: 12, color: '#ffd98a', align: 'center' });
      text(ctx, String(g.units), 1160, y + 13, { size: 12, align: 'center' });
      miniButton(ctx, zones, 1204, y, 26, 16, 'Buy', 'buy', g.key);
      miniButton(ctx, zones, 1234, y, 26, 16, 'Sell', 'sell', g.key);
    }

    // Crew stations.
    text(ctx, 'CREW STATIONS', px + 10, 222, { size: 12, color: '#ff9a3c' });
    text(ctx, crewTotal(crew) + ' / 12 HANDS', px + 290, 222, { size: 11, color: '#9fb4c0', align: 'right' });
    stationRow(ctx, zones, 237, 'Gunners', '6 guns · faster reload', crew.gunners, 'gunners');
    stationRow(ctx, zones, 263, 'Sailors', '+ sail & tack speed', crew.sailors, 'sailors');
    stationRow(ctx, zones, 289, 'Carpenters', '+ hull knit over time', crew.carpenters, 'carpenters');

    // Cargo hold.
    const weight = cargoWeight(crew);
    text(ctx, 'CARGO HOLD', px + 10, 322, { size: 12, color: '#ff9a3c' });
    text(ctx, weight + '/32T', px + 290, 322, { size: 11, color: '#9fb4c0', align: 'right' });
    const short = { salt: 'Sea', rum: 'Dark', powder: 'Powder', relics: 'Sunken' };
    const holdBits = (crew.cargo || []).map((g) => (short[g.key] || g.label) + ' ' + g.units);
    text(ctx, holdBits.join('   '), px + 10, 338, { size: 11, color: '#cfe0e8' });

    // Speed vs guns balance.
    text(ctx, 'SPEED VS GUNS BALANCE', px + 10, 360, { size: 12, color: '#ff9a3c' });
    text(ctx, 'SAILING SPEED', px + 10, 378, { size: 11, color: '#9fb4c0' });
    bar(ctx, px + 10, 384, 190, 8, (world.knots || 0) / 20, '#7dd3e8');
    text(ctx, (world.knots || 0).toFixed(1) + ' KTS', px + 290, 392, { size: 11, align: 'right' });
    text(ctx, 'BROADSIDE GUNS', px + 10, 408, { size: 11, color: '#9fb4c0' });
    bar(ctx, px + 10, 414, 190, 8, player.guns / 8, '#ff9a3c');
    text(ctx, player.guns + 'x', px + 290, 422, { size: 11, align: 'right' });
    text(ctx, 'Reload ' + (player.reloadMax || 0).toFixed(1) + 's · 1 Powder/volley', px + 10, 436, {
      size: 10,
      color: '#9fb4c0',
    });

    // Treasury footer.
    ctx.fillStyle = 'rgba(232, 163, 76, 0.25)';
    ctx.fillRect(px + 1, 446, 298, 1);
    text(ctx, 'TREASURY: ' + (crew.gold || 0) + ' GOLD', px + 10, 462, { size: 12, color: '#ffd98a' });
    text(ctx, 'PRIZES SUNK: ' + (crew.prizesSunk || 0), px + 290, 462, { size: 12, align: 'right' });
  }

  function tabButton(ctx, zones, x, y, w, h, label, action, key, active) {
    ctx.fillStyle = active ? '#ff9a3c' : '#12283a';
    ctx.fillRect(R(x), R(y), R(w), R(h));
    ctx.fillStyle = active ? '#ff9a3c' : 'rgba(232, 163, 76, 0.5)';
    ctx.fillRect(R(x), R(y), R(w), 1);
    ctx.fillRect(R(x), R(y + h - 1), R(w), 1);
    ctx.fillRect(R(x), R(y), 1, R(h));
    ctx.fillRect(R(x + w - 1), R(y), 1, R(h));
    text(ctx, label, R(x + w / 2), R(y + 14), {
      size: 11,
      color: active ? '#1a1206' : '#cfe0e8',
      align: 'center',
      outline: null,
    });
    zones.push({ x: R(x), y: R(y), w: R(w), h: R(h), action, key });
  }

  function miniButton(ctx, zones, x, y, w, h, label, action, key, delta) {
    ctx.fillStyle = action === 'buy' ? '#1d5c2e' : action === 'sell' ? '#7a1f1a' : '#12283a';
    ctx.fillRect(R(x), R(y), R(w), R(h));
    text(ctx, label, R(x + w / 2), R(y + 12), { size: 10, color: '#ffffff', align: 'center', outline: null });
    const zone = { x: R(x), y: R(y), w: R(w), h: R(h), action, key };
    if (delta !== undefined) zone.delta = delta;
    zones.push(zone);
  }

  function stationRow(ctx, zones, y, name, sub, count, key) {
    text(ctx, name, 982, y + 7, { size: 12 });
    text(ctx, sub, 982, y + 20, { size: 10, color: '#9fb4c0' });
    miniButton(ctx, zones, 1168, y, 18, 16, '-', 'station', key, -1);
    text(ctx, String(count), 1198, y + 12, { size: 12, align: 'center' });
    miniButton(ctx, zones, 1210, y, 18, 16, '+', 'station', key, 1);
  }

  // -------------------------------------------------------------------------
  // Per-screen overlays.
  // -------------------------------------------------------------------------
  function veil(ctx, alpha) {
    ctx.fillStyle = 'rgba(4, 10, 18, ' + (alpha === undefined ? 0.62 : alpha) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function drawTitle(ctx, world, best) {
    veil(ctx, 0.45);
    text(ctx, 'SALT & THUNDER', 640, 150, { size: 46, color: '#ffd98a', align: 'center' });
    text(ctx, 'ADMIRAL MARA VOSS AND THE KESTREL', 640, 182, { size: 16, color: '#f2f7f8', align: 'center' });
    ctx.fillStyle = '#e8a34c';
    ctx.fillRect(540, 198, 200, 2);
    text(ctx, 'Plunder ' + GOAL_GOLD + ' gold and reach Treasure Isle before the storm.', 640, 232, {
      size: 14,
      color: '#ffe9b0',
      align: 'center',
    });
    text(ctx, 'A / D — helm      W / S — sails      Mouse — aim the cannon arc, click to fire', 640, 268, {
      size: 12,
      color: '#cfe0e8',
      align: 'center',
    });
    text(ctx, 'M — chart      Tab — crew & cargo      E — trade      Q — Tide Surge', 640, 288, {
      size: 12,
      color: '#cfe0e8',
      align: 'center',
    });
    if (best && best > 0) {
      text(ctx, 'BEST PLUNDER: ' + best + ' GOLD', 640, 318, { size: 12, color: '#ffd98a', align: 'center' });
    }
    text(ctx, 'PRESS SPACE TO WEIGH ANCHOR', 640, 360, { size: 18, color: '#ffffff', align: 'center' });
  }

  function drawChart(ctx, world, zones) {
    veil(ctx, 0.55);
    panel(ctx, 160, 20, 960, 428, '#0a1a28', '#e8a34c');
    text(ctx, 'SALT & THUNDER ADMIRALTY FOLIO', 180, 46, { size: 11, color: '#9fb4c0' });
    text(ctx, 'Charted Sea & Trade Winds', 180, 72, { size: 22, color: '#ffd98a' });
    panel(ctx, 920, 30, 180, 30, '#ff9a3c', '#ff9a3c');
    text(ctx, 'Close Chart [M]', 1010, 50, { size: 13, color: '#1a1206', align: 'center', outline: null });
    zones.push({ x: 920, y: 30, w: 180, h: 30, action: 'chart' });
    // Parchment map, drawn here: the scene-match sea painter draws the dark
    // gameplay sea, not a parchment chart, so the map content (islands,
    // routes, wind arrows, squalls, compass roses) is drawn on parchment.
    const mx0 = 180;
    const my0 = 88;
    const mw = 920;
    const mh = 300;
    ctx.fillStyle = '#e8dcc0';
    ctx.fillRect(mx0, my0, mw, mh);
    const mapX = (wx) => R(mx0 + 20 + (wx / 2600) * (mw - 40));
    const mapY = (wy) => R(my0 + 12 + (wy / 1000) * (mh - 24));
    // Faint chart grid.
    ctx.strokeStyle = 'rgba(120, 100, 70, 0.35)';
    ctx.lineWidth = 1;
    for (let gx = 0; gx <= 2600; gx += 200) {
      ctx.beginPath();
      ctx.moveTo(mapX(gx), my0);
      ctx.lineTo(mapX(gx), my0 + mh);
      ctx.stroke();
    }
    for (let gy = 0; gy <= 1000; gy += 200) {
      ctx.beginPath();
      ctx.moveTo(mx0, mapY(gy));
      ctx.lineTo(mx0 + mw, mapY(gy));
      ctx.stroke();
    }
    // Trade-wind arrows.
    const wa = world.sea ? world.sea.windAngle || 0 : 0;
    ctx.strokeStyle = '#8a6d3b';
    ctx.fillStyle = '#8a6d3b';
    ctx.lineWidth = 2;
    for (let ix = 0; ix < 6; ix += 1) {
      for (let iy = 0; iy < 3; iy += 1) {
        const ax = mx0 + 90 + ix * 150;
        const ay = my0 + 60 + iy * 90;
        const dx = Math.sin(wa);
        const dy = -Math.cos(wa);
        ctx.beginPath();
        ctx.moveTo(R(ax - dx * 10), R(ay - dy * 10));
        ctx.lineTo(R(ax + dx * 10), R(ay + dy * 10));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(R(ax + dx * 14), R(ay + dy * 14));
        ctx.lineTo(R(ax + dx * 10 - dy * 4), R(ay + dy * 10 + dx * 4));
        ctx.lineTo(R(ax + dx * 10 + dy * 4), R(ay + dy * 10 - dx * 4));
        ctx.closePath();
        ctx.fill();
      }
    }
    // Dashed trade route: Saltquay -> Wreck -> Shatter Reef -> Treasure Isle.
    const route = [ISLANDS[0], ISLANDS[1], ISLANDS[3], ISLANDS[2]];
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    route.forEach((isl, i) => {
      const rx = mapX(isl.x);
      const ry = mapY(isl.y);
      if (i === 0) ctx.moveTo(rx, ry);
      else ctx.lineTo(rx, ry);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    // Squall circles.
    for (const q of (world.sea && world.sea.squalls) || []) {
      ctx.strokeStyle = 'rgba(90, 140, 170, 0.8)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(mapX(q.x), mapY(q.y), 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      text(ctx, 'SQUALL', mapX(q.x), mapY(q.y) + 38, { size: 10, color: '#4a6a7a', align: 'center', outline: null });
    }
    // Islands with names + short trade notes.
    const isleFill = { port: '#7fae6e', treasure: '#d9b36c', wreck: '#9a938a', reef: '#d98a8a' };
    const isleNote = {
      port: 'SALT CHEAP HERE · 12g',
      treasure: 'RUM SELLS HIGH · 18g',
      wreck: 'SALVAGE [E] 120g',
      reef: 'SHALLOWS · SLOW GOING',
    };
    for (const isl of ISLANDS) {
      const ix = mapX(isl.x);
      const iy = mapY(isl.y);
      ctx.fillStyle = isleFill[isl.kind] || '#b8a888';
      ctx.beginPath();
      ctx.ellipse(ix, iy, 34, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5a4632';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(ix, iy, 34, 20, 0, 0, Math.PI * 2);
      ctx.stroke();
      text(ctx, isl.name, ix, iy - 28, { size: 12, color: '#3a2a1a', align: 'center', outline: null });
      text(ctx, isleNote[isl.kind] || '', ix, iy + 34, { size: 10, color: '#6a5a44', align: 'center', outline: null });
    }
    // Kestrel marker + waypoint diamond on Treasure Isle.
    const kx = mapX(world.player.x);
    const ky = mapY(world.player.y);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.arc(kx, ky, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a1f1a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(kx, ky, 6, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, 'KESTREL', kx, ky - 12, { size: 10, color: '#c0392b', align: 'center', outline: null });
    const tx = mapX(ISLANDS[2].x);
    const ty = mapY(ISLANDS[2].y);
    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.moveTo(tx, ty - 58);
    ctx.lineTo(tx + 7, ty - 51);
    ctx.lineTo(tx, ty - 44);
    ctx.lineTo(tx - 7, ty - 51);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'WAYPOINT', tx, ty - 64, { size: 10, color: '#c0392b', align: 'center', outline: null });
    // Compass roses, bottom corners of the parchment (low enough to clear
    // the Saltquay trade note).
    compassRose(ctx, 245, 360);
    compassRose(ctx, 1035, 360);
    panel(ctx, 180, 88, 920, 300, 'rgba(0, 0, 0, 0)', '#e8a34c');
    // Legend + footer.
    legendSwatch(ctx, 190, 404, '#c0392b', 'Your sloop');
    legendSwatch(ctx, 300, 404, '#e8a34c', 'Treasure Isle');
    legendSwatch(ctx, 440, 404, '#7dd3e8', 'Tempest squall');
    legendSwatch(ctx, 590, 404, '#5ec85e', 'Home port');
    text(ctx, 'TRADE WIND: ' + (world.sea ? world.sea.windKnots || 0 : 0) + ' KTS · WAYPOINT: TREASURE ISLE', 1090, 410, {
      size: 11,
      color: '#9fb4c0',
      align: 'right',
    });
    text(ctx, 'Chart open — every isle named, every wind plotted.', 180, 434, {
      size: 11,
      color: '#9fb4c0',
    });
  }

  function legendSwatch(ctx, x, y, color, label) {
    ctx.fillStyle = color;
    ctx.fillRect(R(x), R(y), 10, 10);
    text(ctx, label, R(x + 16), R(y + 9), { size: 11, color: '#cfe0e8' });
  }

  function drawPaused(ctx) {
    veil(ctx, 0.6);
    text(ctx, 'PAUSED', 640, 210, { size: 36, color: '#ffd98a', align: 'center' });
    text(ctx, 'Press P or SPACE to resume the voyage.', 640, 244, { size: 14, align: 'center' });
  }

  function drawWon(ctx, world, best) {
    const gold = (world.crew && world.crew.gold) || 0;
    // Gold coin burst above the prize panel.
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      const gx = R(640 + Math.cos(a) * (60 + (i % 3) * 26));
      const gy = R(272 + Math.sin(a) * 22 - (i % 4) * 8);
      ctx.fillStyle = i % 2 ? '#ffd98a' : '#ff9a3c';
      ctx.beginPath();
      ctx.arc(gx, gy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    panel(ctx, 340, 320, 600, 104, '#0a1a28', '#ffd98a');
    text(ctx, 'PLUNDERED! ' + gold + ' GOLD', 640, 356, { size: 28, color: '#ffd98a', align: 'center' });
    text(ctx, 'Treasure Isle reached — the Kestrel sails home rich.', 640, 384, {
      size: 13,
      align: 'center',
    });
    const bestLine = best && best > 0 ? 'BEST PLUNDER: ' + best + ' GOLD   ·   ' : '';
    text(ctx, bestLine + 'Press SPACE to sail again.', 640, 408, {
      size: 12,
      color: '#9fb4c0',
      align: 'center',
    });
  }

  function drawLost(ctx, world) {
    veil(ctx, 0.6);
    text(ctx, 'THE KESTREL IS LOST', 640, 200, { size: 36, color: '#ff5a4e', align: 'center' });
    text(ctx, world.overReason || 'The sea keeps what it takes.', 640, 236, { size: 14, align: 'center' });
    text(ctx, 'Press SPACE to try again.', 640, 272, { size: 14, color: '#ffd98a', align: 'center' });
  }

  return renderer;
}

export const createGameRenderer = createRenderer;
