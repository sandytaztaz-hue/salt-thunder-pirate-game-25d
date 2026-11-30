// scene-match.js — Galeward-style frame for Salt & Thunder (visual-match round).
//
// Fresh module authored from the prose brief + reference frames only. It
// paints the sunset sky, the charted sea, shaded 2.5D islands, the bold
// cannon arc with its target ring, and the label-placement pass that keeps
// every label inside the frame and clear of ships, panels and other labels.
//
// Imports: the screen projection lives in render.js (worldToScreen) and the
// island list / view constants live in config.js, so this module imports
// those two (the projection import is a cycle back into render.js, but
// worldToScreen is a hoisted function declaration, so the binding is live
// by the time any draw call runs). No network, no external assets.
//
// Coordinate note: worldToScreen(world, wx, wy) returns { x, y, scale } —
// screen position plus the perspective scale at that depth.
import { worldToScreen } from './render.js';
import { HORIZON_Y, ISLANDS, VIEW_H, VIEW_W } from './config.js';

const GOLD = '#ffd27a';
const CREAM = '#f5e6c8';
const SERIF = "Georgia, 'Times New Roman', serif";

// ---------------------------------------------------------------- helpers

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function serifText(ctx, str, x, y, size, color, weight = 'bold', align = 'left', italic = false) {
  ctx.save();
  ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px ${SERIF}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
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

// Quadratic Bezier sample (arc curve). p0 -> ctrl -> p1.
function quad(p0, cx, cy, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * cx + t * t * p1.x,
    y: u * u * p0.y + 2 * u * t * cy + t * t * p1.y,
  };
}

function arcCtrl(from, to, peak) {
  return { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - peak };
}

function arcPoints(from, to, peak, n = 28) {
  const c = arcCtrl(from, to, peak);
  const pts = [];
  for (let i = 0; i <= n; i += 1) pts.push(quad(from, c.x, c.y, to, i / n));
  return { pts, ctrl: c };
}

// ------------------------------------------------------- label placement
//
// placedBoxes is reset once per frame (drawSunsetSky runs first). Every
// label drawn through placeLabel is checked against the HUD panels, the
// ship boxes, Gorm's box and every label already placed this frame, and is
// shifted (above / below / far side) until it is clear. A label that cannot
// be placed clear is shortened, never clipped.

let placedBoxes = [];

function resetLabels() {
  placedBoxes = [];
}

function shipBoxes(world) {
  const boxes = [];
  const ships = [];
  if (world.player && !world.player.sunk) ships.push(world.player);
  for (const e of world.enemies || []) if (!e.sunk) ships.push(e);
  for (const s of ships) {
    const p = worldToScreen(world, s.x, s.y);
    const sc = p.scale || 1;
    const gal = s.kind === 'galleon';
    const halfW = (gal ? 118 : 86) * sc;
    const top = p.y - (gal ? 150 : 132) * sc - 26;
    boxes.push({ x: p.x - halfW, y: top, w: halfW * 2, h: (p.y + 30 * sc) - top });
  }
  const g = world.sea && world.sea.gorm;
  if (g) {
    const p = worldToScreen(world, g.x, g.y);
    if (world.sea.stormActive) {
      boxes.push({ x: p.x - 130, y: p.y - 150, w: 320, h: 230 });
    } else {
      boxes.push({ x: p.x - 80, y: p.y - 44, w: 160, h: 64 });
    }
  }
  return boxes;
}

function panelRects(world) {
  const rects = [
    { x: 6, y: 6, w: 108, h: 108 }, // wind compass
    { x: 118, y: 6, w: 244, h: 98 }, // ship card
    { x: 366, y: 6, w: 462, h: 78 }, // top buttons + event banner
    { x: 6, y: 116, w: 248, h: 98 }, // captain's orders
    { x: 6, y: 446, w: 1268, h: 28 }, // control bar
    { x: 6, y: 428, w: 780, h: 16 }, // log line
  ];
  if (!world.sea || !world.sea.stormActive) {
    rects.push({ x: 970, y: 10, w: 304, h: 448 }); // crew & cargo panel
  }
  return rects;
}

function hitsBox(b, o) {
  return b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h;
}

export function placeLabel(ctx, text, x, y, opts = {}) {
  const size = opts.size || 11;
  const color = opts.color || CREAM;
  const world = opts.world;
  ctx.save();
  ctx.font = `bold ${size}px ${SERIF}`;
  let label = text;
  let w = ctx.measureText(label).width + 18;
  const h = size + 11;
  ctx.restore();
  // Shorten rather than clip.
  while (w > 300 && label.length > 8) {
    label = label.slice(0, -4);
    ctx.save();
    ctx.font = `bold ${size}px ${SERIF}`;
    w = ctx.measureText(`${label}…`).width + 18;
    ctx.restore();
    label = `${label}…`;
  }
  const blockers = [];
  if (world) {
    blockers.push(...panelRects(world), ...shipBoxes(world), ...placedBoxes);
  } else {
    blockers.push(...placedBoxes);
  }
  // Candidate anchor offsets: above, below, far above, far below, left, right.
  const candidates = [
    { dx: 0, dy: -22 },
    { dx: 0, dy: 26 },
    { dx: 0, dy: -46 },
    { dx: 0, dy: 50 },
    { dx: 0, dy: -72 },
    { dx: 120, dy: -72 },
    { dx: -120, dy: -72 },
    { dx: 900 - x, dy: 0 },
    { dx: 900 - x, dy: 80 },
    { dx: 900 - x, dy: -80 },
    { dx: -(w / 2 + 14), dy: 0 },
    { dx: w / 2 + 14, dy: 0 },
  ];
  for (const c of candidates) {
    const cx = x + c.dx;
    const cy = y + c.dy;
    const box = { x: cx - w / 2, y: cy - h / 2, w, h };
    if (box.x < 6 || box.x + box.w > VIEW_W - 6) continue;
    if (box.y < 6 || box.y + box.h > VIEW_H - 34) continue;
    if (blockers.some((b) => hitsBox(box, b))) continue;
    placedBoxes.push({ x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 });
    if (Math.abs(c.dx) > 40 || Math.abs(c.dy) > 40) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 230, 200, 0.5)';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    rr(ctx, box.x, box.y, box.w, box.h, 5);
    ctx.fillStyle = 'rgba(6, 18, 32, 0.85)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    serifText(ctx, label, cx, cy + size / 2 - 1, size, color, 'bold', 'center');
    return { x: cx, y: cy, w, h };
  }
  return null;
}

// ------------------------------------------------------------ sunset sky

export function drawSunsetSky(ctx, world) {
  resetLabels();
  const storm = world.sea && world.sea.stormActive;
  const t = typeof performance !== 'undefined' ? performance.now() / 1000 : 0;
  const drift = Math.sin(t * 0.05) * 12;

  // Tall amber band: dusky mauve on top, burnt orange mid, bright
  // amber-gold at the horizon. ~31% of the frame (HORIZON_Y 148/480).
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  if (storm) {
    g.addColorStop(0, '#241f33');
    g.addColorStop(0.55, '#4a3348');
    g.addColorStop(0.8, '#c65a1e');
    g.addColorStop(1, '#f7b733');
  } else {
    g.addColorStop(0, '#5a3a56');
    g.addColorStop(0.45, '#a34d28');
    g.addColorStop(0.8, '#e07f2e');
    g.addColorStop(1, '#f9c14d');
  }
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, HORIZON_Y + 1);

  // Low sun: pale gold disc with a soft glow halo, just above the horizon.
  const sunX = 486;
  const sunY = HORIZON_Y - 30;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 95);
  glow.addColorStop(0, storm ? 'rgba(255, 214, 130, 0.55)' : 'rgba(255, 220, 130, 0.75)');
  glow.addColorStop(1, 'rgba(255, 220, 130, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
  ctx.fillStyle = storm ? '#f2d28a' : '#ffe9a8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 20, 0, Math.PI * 2);
  ctx.fill();

  // Thin horizontal cloud layers, warm-lit underneath.
  const clouds = storm
    ? [
        { x: 120 + drift, y: 26, w: 420, c: 'rgba(24, 18, 38, 0.9)' },
        { x: 640 - drift, y: 58, w: 380, c: 'rgba(38, 28, 52, 0.9)' },
        { x: 300 + drift * 0.5, y: 92, w: 460, c: 'rgba(52, 38, 62, 0.85)' },
      ]
    : [
        { x: 120 + drift, y: 30, w: 360, c: 'rgba(255, 190, 120, 0.50)' },
        { x: 700 - drift, y: 58, w: 280, c: 'rgba(255, 170, 100, 0.45)' },
        { x: 300 + drift * 0.5, y: 92, w: 450, c: 'rgba(240, 150, 90, 0.42)' },
        { x: 880 + drift * 0.5, y: 116, w: 300, c: 'rgba(255, 200, 130, 0.38)' },
      ];
  for (const cl of clouds) {
    ctx.fillStyle = cl.c;
    ctx.beginPath();
    ctx.ellipse(cl.x, cl.y, cl.w / 2, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cl.x + cl.w * 0.22, cl.y - 5, cl.w / 5, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------ chart sea

export function drawChartSea(ctx, world) {
  const storm = world.sea && world.sea.stormActive;
  ctx.save();

  // Dark teal, darker toward the bottom (vignette baked in below).
  const g = ctx.createLinearGradient(0, HORIZON_Y, 0, VIEW_H);
  g.addColorStop(0, '#0e4250');
  g.addColorStop(0.55, '#082a38');
  g.addColorStop(1, '#041e2a');
  ctx.fillStyle = g;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);

  // Bright glare path on the water below the sun.
  const glare = ctx.createLinearGradient(0, HORIZON_Y, 0, 330);
  glare.addColorStop(0, storm ? 'rgba(255, 200, 110, 0.14)' : 'rgba(255, 200, 110, 0.22)');
  glare.addColorStop(1, 'rgba(255, 200, 110, 0)');
  ctx.fillStyle = glare;
  ctx.fillRect(430, HORIZON_Y, 120, 330 - HORIZON_Y);
  ctx.fillStyle = 'rgba(255, 220, 150, 0.10)';
  for (let i = 0; i < 5; i += 1) {
    const gy = HORIZON_Y + 14 + i * 26;
    ctx.fillRect(452 + (i % 2) * 22, gy, 54 - i * 6, 2);
  }

  // Thin lat/long chart grid (straight, low contrast) — the old mechanical
  // "ladder" perspective grid is gone.
  ctx.strokeStyle = 'rgba(190, 220, 210, 0.10)';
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

  // Large faint compass roses with radial ticks.
  const roses = [
    { x: 300, y: 330, r: 92 },
    { x: 860, y: 320, r: 70 },
    { x: 1080, y: 380, r: 64 },
  ];
  for (const ros of roses) {
    ctx.strokeStyle = 'rgba(240, 225, 180, 0.20)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(ros.x, ros.y, ros.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 225, 180, 0.13)';
    ctx.beginPath();
    ctx.arc(ros.x, ros.y, ros.r * 0.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const r0 = ros.r * (i % 3 === 0 ? 0.82 : 0.92);
      ctx.moveTo(ros.x + Math.cos(a) * r0, ros.y + Math.sin(a) * r0);
      ctx.lineTo(ros.x + Math.cos(a) * ros.r, ros.y + Math.sin(a) * ros.r);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(240, 225, 180, 0.16)';
    ctx.beginPath();
    ctx.moveTo(ros.x, ros.y - ros.r * 0.5);
    ctx.lineTo(ros.x + 5, ros.y);
    ctx.lineTo(ros.x, ros.y + ros.r * 0.5);
    ctx.lineTo(ros.x - 5, ros.y);
    ctx.closePath();
    ctx.fill();
  }

  // Dashed trade-route curves connecting the islands.
  const pts = ISLANDS.map((isle) => worldToScreen(world, isle.x, isle.y));
  const byKey = (key) => {
    const i = ISLANDS.findIndex((isle) => isle.key === key);
    return pts[i] || pts[0];
  };
  const routes = [
    ['home', 'wreck'],
    ['wreck', 'isle'],
    ['home', 'reef'],
    ['reef', 'isle'],
    ['wreck', 'reef'],
  ];
  ctx.strokeStyle = 'rgba(240, 220, 170, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  for (const [a, b] of routes) {
    const pa = byKey(a);
    const pb = byKey(b);
    if (!pa || !pb) continue;
    const mx = (pa.x + pb.x) / 2;
    const my = (pa.y + pb.y) / 2 - 26;
    ctx.beginPath();
    ctx.moveTo(pa.x, pa.y);
    ctx.quadraticCurveTo(mx, my, pb.x, pb.y);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Depth contour rings around each island.
  for (const p of pts) {
    const s = p.scale || 1;
    ctx.strokeStyle = 'rgba(200, 230, 220, 0.16)';
    ctx.setLineDash([4, 5]);
    for (const rr2 of [78, 108]) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 4, rr2 * s, rr2 * 0.45 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }

  // Short horizontal wave strokes, deterministic placement.
  for (let i = 0; i < 64; i += 1) {
    const wx = ((i * 97) % 1240) + 20;
    const wy = 170 + ((i * 53) % 290);
    if (wx > 950 && wy < 460) continue; // keep the crew panel water clean
    const len = 18 + ((i * 29) % 26);
    ctx.strokeStyle = `rgba(220, 240, 245, ${0.05 + (i % 3) * 0.03})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(wx, wy);
    ctx.lineTo(wx + len, wy);
    ctx.stroke();
  }

  // Floating markers so no stretch of sea is empty: a striped buoy and
  // a drifting cargo crate (both exist in our world).
  const markers = [
    { x: 240, y: 415, kind: 'buoy' },
    { x: 860, y: 425, kind: 'crate' },
  ];
  for (const mk of markers) {
    if (mk.kind === 'buoy') {
      ctx.fillStyle = '#c8452c';
      ctx.beginPath();
      ctx.arc(mk.x, mk.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2ead8';
      ctx.fillRect(mk.x - 6, mk.y - 2, 12, 4);
      ctx.strokeStyle = 'rgba(220, 240, 245, 0.35)';
      ctx.beginPath();
      ctx.arc(mk.x, mk.y, 11, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8a6a3a';
      ctx.fillRect(mk.x - 7, mk.y - 5, 14, 10);
      ctx.strokeStyle = '#4a3421';
      ctx.lineWidth = 1;
      ctx.strokeRect(mk.x - 7, mk.y - 5, 14, 10);
      ctx.beginPath();
      ctx.moveTo(mk.x - 7, mk.y - 5);
      ctx.lineTo(mk.x + 7, mk.y + 5);
      ctx.stroke();
    }
  }

  // Squalls: soft dashed rings + label placed clear.
  for (const sq of (world.sea && world.sea.squalls) || []) {
    const p = worldToScreen(world, sq.x, sq.y);
    const r = sq.radius * (p.scale || 1) * 0.55;
    ctx.strokeStyle = 'rgba(160, 200, 230, 0.40)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160, 200, 230, 0.22)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    placeLabel(ctx, 'SQUALL', p.x, p.y - r - 14, { world, size: 10, color: 'rgba(220, 235, 245, 0.9)' });
  }

  // Whirlpool: spiral rings + label placed clear of ships.
  const whirl = world.sea && world.sea.whirlpool;
  if (whirl) {
    const p = worldToScreen(world, whirl.x, whirl.y);
    const base = whirl.radius * (p.scale || 1);
    ctx.strokeStyle = 'rgba(200, 230, 245, 0.5)';
    const widths = [2, 1.5, 1];
    [0.9, 0.6, 0.32].forEach((f, i) => {
      ctx.lineWidth = widths[i];
      ctx.beginPath();
      ctx.arc(p.x, p.y, base * f, 0, Math.PI * 2);
      ctx.stroke();
    });
    placeLabel(ctx, 'WHIRLPOOL', p.x, p.y - base - 16, { world, size: 11, color: '#cfe8f2' });
  }

  // Storm only: two distant enemy sails on the horizon + diagonal rain.
  if (storm) {
    const distant = [
      { x: 1010, y: 168, sail: '#a33327', hull: '#2c1c12' },
      { x: 1140, y: 180, sail: '#3a3348', hull: '#1c1410' },
    ];
    for (const d of distant) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      ctx.fillStyle = d.hull;
      ctx.beginPath();
      ctx.moveTo(d.x - 22, d.y);
      ctx.lineTo(d.x + 22, d.y);
      ctx.lineTo(d.x + 16, d.y + 9);
      ctx.lineTo(d.x - 16, d.y + 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = d.sail;
      ctx.beginPath();
      ctx.moveTo(d.x - 3, d.y - 26);
      ctx.lineTo(d.x - 14, d.y - 2);
      ctx.lineTo(d.x - 3, d.y - 2);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(d.x + 3, d.y - 30);
      ctx.lineTo(d.x + 15, d.y - 2);
      ctx.lineTo(d.x + 3, d.y - 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 240, 245, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(d.x - 30, d.y + 11);
      ctx.lineTo(d.x - 52, d.y + 13);
      ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(200, 220, 240, 0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 42; i += 1) {
      const rx = (i * 67) % VIEW_W;
      const ry = 150 + ((i * 89) % 320);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 6, ry + 14);
    }
    ctx.stroke();
  }

  // Docked-port extras (jetty, buoys, crates) when moored at Saltquay.
  drawTradePanel(ctx, world);

  // Vignette: water darkens toward the bottom and edges.
  const vig = ctx.createRadialGradient(640, 300, 240, 640, 300, 760);
  vig.addColorStop(0, 'rgba(2, 10, 18, 0)');
  vig.addColorStop(1, 'rgba(2, 10, 18, 0.42)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, HORIZON_Y, VIEW_W, VIEW_H - HORIZON_Y);
  ctx.restore();
}

// --------------------------------------------------------- shaded islands

export function drawIsland2(ctx, world, isle) {
  const p = worldToScreen(world, isle.x, isle.y);
  const s = p.scale || 1;
  ctx.save();

  // Sandy beach ring at the waterline.
  ctx.fillStyle = 'rgba(216, 192, 138, 0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 4, 58 * s, 22 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d9c08a';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 2, 52 * s, 20 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  // Shaded landmass: base + sunlit rise + shaded lee edge (never a flat disc).
  const land = {
    port: { base: '#6d8a44', light: '#93ad62', dark: '#42592a' },
    treasure: { base: '#a8874f', light: '#d9b878', dark: '#77582a' },
    reef: { base: '#7a6a58', light: '#9a8a76', dark: '#52463a' },
    wreck: { base: '#8a7a66', light: '#ab9c86', dark: '#5c5044' },
  }[isle.kind] || { base: '#6d8a44', light: '#93ad62', dark: '#42592a' };
  ctx.fillStyle = land.base;
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, 46 * s, 17 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = land.light;
  ctx.beginPath();
  ctx.ellipse(p.x - 9 * s, p.y - 4 * s, 32 * s, 11 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = land.dark;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.ellipse(p.x + 11 * s, p.y + 4 * s, 28 * s, 10 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // A few tiny dark-green trees.
  ctx.fillStyle = '#2c4a22';
  const trees = isle.kind === 'reef' ? [] : [[-20, -4], [-8, -8], [14, -6]];
  for (const [tx, ty] of trees) {
    ctx.beginPath();
    ctx.moveTo(p.x + tx * s, p.y + (ty - 7) * s);
    ctx.lineTo(p.x + (tx - 4) * s, p.y + ty * s);
    ctx.lineTo(p.x + (tx + 4) * s, p.y + ty * s);
    ctx.closePath();
    ctx.fill();
  }

  // Structures, kept from the old islands.
  if (isle.kind === 'port') {
    // Saltquay lighthouse with a warm glow.
    const lx = p.x + 20 * s;
    const ly = p.y - 6 * s;
    const lg = ctx.createRadialGradient(lx, ly - 24 * s, 2, lx, ly - 24 * s, 26 * s);
    lg.addColorStop(0, 'rgba(255, 214, 130, 0.75)');
    lg.addColorStop(1, 'rgba(255, 214, 130, 0)');
    ctx.fillStyle = lg;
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
  } else if (isle.kind === 'treasure') {
    // Stone pyramid: sunlit face + shadow face.
    const bx = p.x;
    const by = p.y - 2 * s;
    ctx.fillStyle = '#e0c48d';
    ctx.beginPath();
    ctx.moveTo(bx - 22 * s, by);
    ctx.lineTo(bx, by - 26 * s);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#96742f';
    ctx.beginPath();
    ctx.moveTo(bx, by - 26 * s);
    ctx.lineTo(bx + 22 * s, by);
    ctx.lineTo(bx, by);
    ctx.closePath();
    ctx.fill();
  } else if (isle.kind === 'reef') {
    ctx.fillStyle = '#6a6a72';
    for (const [rx, rh] of [[-18, 14], [0, 19], [18, 12]]) {
      ctx.beginPath();
      ctx.moveTo(p.x + (rx - 9) * s, p.y + 2 * s);
      ctx.lineTo(p.x + rx * s, p.y - rh * s);
      ctx.lineTo(p.x + (rx + 9) * s, p.y + 2 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else if (isle.kind === 'wreck') {
    // Tilted broken mast + debris crates.
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - 6 * s, p.y + 2 * s);
    ctx.lineTo(p.x + 8 * s, p.y - 20 * s);
    ctx.stroke();
    ctx.fillStyle = '#8a6a3a';
    ctx.fillRect(p.x - 20 * s, p.y - 4 * s, 9 * s, 7 * s);
    ctx.fillRect(p.x + 12 * s, p.y - 2 * s, 8 * s, 6 * s);
  }
  ctx.restore();

  // Name label, placed clear — never clipped, never on a hull.
  if (p.x > -40 && p.x < VIEW_W + 40) {
    const placed = placeLabel(ctx, isle.name, p.x, p.y + 34 * s, { world, size: 11 });
    if (isle.kind === 'wreck') {
      const ay = placed ? placed.y + 24 : p.y + 58 * s;
      placeLabel(ctx, 'SALVAGE [E] 120g', p.x, ay, { world, size: 10, color: '#ffd27a' });
    }
  }
}

// ------------------------------------------------------------ cannon arcs

export function drawCannonArc(ctx, world) {
  const player = world.player;
  if (!player || player.sunk) return;
  ctx.save();

  // Player arc: bold solid amber curve from the Kestrel to the aim point.
  const from = worldToScreen(world, player.x, player.y);
  from.y -= 10;
  const aim = worldToScreen(world, world.aimWorld.x, world.aimWorld.y);
  const dist = Math.hypot(aim.x - from.x, aim.y - from.y);
  if (dist > 24) {
    const peak = clamp(dist * 0.38, 55, 120);
    const { pts, ctrl } = arcPoints(from, aim, peak);
    ctx.save();
    ctx.shadowColor = '#ffb020';
    ctx.shadowBlur = 14;
    ctx.strokeStyle = '#ffb020';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffe1a0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (const pt of pts) ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    ctx.restore();

    // Glowing target ring: double circle + crosshair ticks.
    const ring = (cx, cy, color, core) => {
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 10;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = core;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        ctx.moveTo(cx + dx * 20, cy + dy * 20);
        ctx.lineTo(cx + dx * 27, cy + dy * 27);
      }
      ctx.stroke();
      ctx.restore();
    };
    ring(aim.x, aim.y, '#ffcf5e', '#fff2cf');

    // RELOADING % label riding the arc, from the real reload state.
    if (player.reload > 0 && player.reloadMax > 0) {
      const pct = Math.round((1 - player.reload / player.reloadMax) * 100);
      const apex = quad(from, ctrl.x, ctrl.y, aim, 0.5);
      placeLabel(ctx, `RELOADING ${pct}%`, apex.x, apex.y - 14, { world, size: 11, color: '#ffd27a' });
    }

    // Storm only: enemy red arc answering back, falling near the Kestrel.
    if (world.sea && world.sea.stormActive) {
      let foe = null;
      let best = Infinity;
      for (const e of world.enemies || []) {
        if (e.sunk) continue;
        const d = Math.hypot(e.x - player.x, e.y - player.y);
        if (d < best) {
          best = d;
          foe = e;
        }
      }
      if (foe) {
        const ef = worldToScreen(world, foe.x, foe.y);
        ef.y -= 10;
        const to = { x: lerp(ef.x, from.x, 0.82), y: lerp(ef.y, from.y, 0.82) - 8 };
        const ed = Math.hypot(to.x - ef.x, to.y - ef.y);
        const epeak = clamp(ed * 0.3, 40, 90);
        const epts = arcPoints(ef, to, epeak).pts;
        ctx.save();
        ctx.shadowColor = '#ff5340';
        ctx.shadowBlur = 12;
        ctx.strokeStyle = '#ff5340';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(epts[0].x, epts[0].y);
        for (const pt of epts) ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = '#ffb0a0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(epts[0].x, epts[0].y);
        for (const pt of epts) ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        ctx.restore();
        ring(to.x, to.y, '#ff7a5e', '#ffd2c8');
      }
    }
  }

  // Cannonballs mid-flight along their own small arcs.
  for (const ball of (world.cannons && world.cannons.balls) || []) {
    const bFrom = worldToScreen(world, ball.x, ball.y);
    const bTo = worldToScreen(world, ball.tx, ball.ty);
    const bd = Math.hypot(bTo.x - bFrom.x, bTo.y - bFrom.y);
    const bpts = arcPoints({ x: bFrom.x, y: bFrom.y - 10 }, bTo, clamp(bd * 0.15, 10, 36), 16).pts;
    const idx = Math.min(bpts.length - 1, Math.max(0, Math.floor((ball.t || 0) * bpts.length)));
    const pt = bpts[idx];
    ctx.save();
    ctx.fillStyle = '#14100c';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ball.from === 'kestrel' ? '#ffd27a' : '#ff7a5e';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  // Splashes: expanding fading rings.
  for (const sp of (world.cannons && world.cannons.splashes) || []) {
    const p = worldToScreen(world, sp.x, sp.y);
    const age = clamp((sp.age || 0) / 0.9, 0, 1);
    ctx.save();
    ctx.globalAlpha = (1 - age) * 0.7;
    ctx.strokeStyle = '#cfe8f2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6 + age * 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Floating hit text, rising.
  for (const hit of (world.cannons && world.cannons.hits) || []) {
    const p = worldToScreen(world, hit.x, hit.y);
    serifText(ctx, hit.text, p.x, p.y - (hit.age || 0) * 26, 15, '#ffd27a', 'bold', 'center');
  }
  ctx.restore();
}

// --------------------------------------------------------- trade / docked

export function drawTradePanel(ctx, world) {
  const home = ISLANDS.find((isle) => isle.key === 'home');
  if (!home || !world.player) return;
  const d = Math.hypot(world.player.x - home.x, world.player.y - home.y);
  if (d > 450) return; // only when moored at Saltquay
  const hp = worldToScreen(world, home.x, home.y);
  const s = hp.scale || 1;
  ctx.save();
  // Wooden jetty reaching out from the port.
  ctx.fillStyle = '#6b4a26';
  ctx.beginPath();
  ctx.moveTo(hp.x + 30 * s, hp.y + 8 * s);
  ctx.lineTo(hp.x + 96 * s, hp.y + 26 * s);
  ctx.lineTo(hp.x + 96 * s, hp.y + 34 * s);
  ctx.lineTo(hp.x + 30 * s, hp.y + 16 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#3d2712';
  ctx.lineWidth = 1;
  for (let i = 0; i < 4; i += 1) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(hp.x + (30 + 66 * t) * s, hp.y + (8 + 18 * t) * s);
    ctx.lineTo(hp.x + (30 + 66 * t) * s, hp.y + (16 + 18 * t) * s);
    ctx.stroke();
  }
  // Mooring buoys.
  for (const [bx, by] of [[118, 34], [-72, 30]]) {
    ctx.fillStyle = '#c8452c';
    ctx.beginPath();
    ctx.arc(hp.x + bx * s, hp.y + by * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.fillRect(hp.x + (bx - 5) * s, hp.y + (by - 2) * s, 10 * s, 3 * s);
  }
  // Floating cargo crates waiting for the hold.
  ctx.fillStyle = '#8a6a3a';
  ctx.fillRect(hp.x + 62 * s, hp.y + 40 * s, 10 * s, 8 * s);
  ctx.fillRect(hp.x + 76 * s, hp.y + 42 * s, 9 * s, 7 * s);
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 1;
  ctx.strokeRect(hp.x + 62 * s, hp.y + 40 * s, 10 * s, 8 * s);
  ctx.strokeRect(hp.x + 76 * s, hp.y + 42 * s, 9 * s, 7 * s);
  ctx.restore();
}
