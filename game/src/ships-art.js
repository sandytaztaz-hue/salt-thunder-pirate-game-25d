// ships-art.js — detailed ship rendering for Salt & Thunder (rebuild-25d fix).
//
// Pure Canvas 2D, no imports, no images. Draws ONLY the ship body:
// wake, hull, masts, sails, rigging, flag, smoke. Never name plates,
// hull bars, labels or HUD.
//
// Coordinate space: the caller does ctx.save(), ctx.translate(x, y),
// ctx.rotate(heel) before calling. The ship is drawn centred at local
// origin (0, 0), bow pointing to +x (right), waterline at about
// y = +hullH * 0.7. This module leaves the context exactly as it found
// it: balanced save/restore, no leaked globalAlpha, lineDash, shadow or
// fill state.
//
// Footprint contract (matches the old ship so HUD/labels stay put):
//   hull length 150*s sloop, 210*s galleon; hull height 34*s
//   mast tops <= -104*s (sloop) / -118*s (galleon)
//   sloop masts at x = -28*s and +34*s; galleon at -52*s, 0, +52*s
//   wake trails behind the stern (-x) no further than hullLen/2 + 130*s

// ---------------------------------------------------------------- helpers

function lerp(a, b, t) { return a + (b - a) * t; }

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Vertical wood gradient for a hull: warm top, mid brown, dark bottom.
function woodGradient(ctx, x, yTop, yBot, top, mid, bot) {
  const g = ctx.createLinearGradient(0, yTop, 0, yBot);
  g.addColorStop(0, top);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, bot);
  return g;
}

// A billowed sail: top edge straight along the yard (yTop), leeches
// curving outward, bottom edge bowing downward. Returns nothing; leaves
// the path on the context for fill/stroke.
function sailPath(ctx, cx, yTop, yBot, halfTop, halfBot, bulge) {
  ctx.beginPath();
  ctx.moveTo(cx - halfTop, yTop);
  // Top edge: straight along the yard.
  ctx.lineTo(cx + halfTop, yTop);
  // Right leech: curves outward as it drops.
  ctx.quadraticCurveTo(cx + halfBot + bulge, (yTop + yBot) / 2, cx + halfBot, yBot);
  // Bottom edge: bows downward.
  ctx.quadraticCurveTo(cx, yBot + bulge * 0.55, cx - halfBot, yBot);
  // Left leech: curves outward as it rises.
  ctx.quadraticCurveTo(cx - halfBot - bulge, (yTop + yBot) / 2, cx - halfTop, yTop);
  ctx.closePath();
}

// Sail colour set: base (sun-lit), edge (amber/warm rim), fold (shaded
// leech side), seam (thin line colour).
const SAIL_COLOURS = {
  white: { base: '#fdf3d8', sun: '#fffbe9', edge: '#f2b25c', fold: '#d9b06a', seam: 'rgba(146, 96, 32, 0.45)', yard: '#5d3a1e' },
  red:   { base: '#b0212e', sun: '#d63a3a', edge: '#7c121d', fold: '#6e0f1a', seam: 'rgba(40, 4, 8, 0.5)',  yard: '#4a2413' },
  dark:  { base: '#4a4266', sun: '#6b618c', edge: '#2e2942', fold: '#332e4a', seam: 'rgba(12, 10, 24, 0.55)', yard: '#2c1f16' },
};

// Hull colour set per sail type: hero (white sails) warm mid-brown,
// red-sail hulls darker brown, galleon near-black brown.
const HULL_COLOURS = {
  white: { top: '#8a5a33', mid: '#6b4226', bot: '#3d2412', plank: 'rgba(38, 20, 8, 0.55)', trim: '#e8b64c', portRim: '#d8c49a' },
  red:   { top: '#6e4423', mid: '#54301a', bot: '#2e1a0c', plank: 'rgba(24, 12, 4, 0.6)',  trim: '#d9a441', portRim: '#c9b088' },
  dark:  { top: '#3a2c22', mid: '#2a1e15', bot: '#17100a', plank: 'rgba(10, 6, 3, 0.65)',  trim: '#b98a3a', portRim: '#a8946e' },
};

// ---------------------------------------------------------------- wake + shadow

// Soft dark shadow ellipse under the hull plus a broad white foam wake
// trailing behind the stern, fading with distance, with a few foam curls.
function drawWake(ctx, s, hullLen, hullH) {
  const sternX = -hullLen / 2;
  const waterY = hullH * 0.7;
  ctx.save();
  // Hull shadow on the water.
  ctx.fillStyle = 'rgba(8, 24, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, waterY + 2 * s, hullLen * 0.52, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  // Broad foam wake: a long tapering triangle of fading white behind
  // the stern, never further than hullLen/2 + 130*s.
  const wakeLen = hullLen / 2 + 118 * s;
  const g = ctx.createLinearGradient(sternX, 0, sternX - wakeLen, 0);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(sternX + 6 * s, waterY - 1 * s);
  ctx.lineTo(sternX - wakeLen, waterY - 9 * s);
  ctx.lineTo(sternX - wakeLen, waterY + 9 * s);
  ctx.lineTo(sternX + 6 * s, waterY + 6 * s);
  ctx.closePath();
  ctx.fill();
  // Foam curls along the wake edges.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  const curls = [
    [-0.18, -6, 3.2], [-0.34, 5, 2.6], [-0.52, -7, 2.2],
    [-0.68, 4, 1.8], [-0.84, -5, 1.5],
  ];
  for (const [fx, fy, fr] of curls) {
    ctx.beginPath();
    ctx.arc(sternX + fx * wakeLen, waterY + fy * s, fr * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // Bow foam: a small white curl at the bow waterline.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(hullLen / 2 - 4 * s, waterY + 1 * s, 10 * s, 3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- hull

// Tapered hull with a curved sheer: deck line rises gently toward the
// bow and more steeply toward the stern; bow comes to a fine point with
// a bowsprit; stern is taller with a raised stern castle. Includes
// plank lines, gun ports, gold top-rail trim and a pale waterline strake.
function drawHull(ctx, s, kind, sail, hullLen, hullH) {
  const c = HULL_COLOURS[sail];
  const half = hullLen / 2;
  const deckMid = -hullH * 0.28;          // deck line amidships
  const deckBow = -hullH * 0.40;          // deck rises gently to the bow
  const deckStern = -hullH * 0.56;        // deck rises steeply to the stern
  const keelY = hullH * 0.72;             // waterline / keel depth
  const bowTipY = -hullH * 0.10;          // fine bow point, near the water
  const sternTopY = deckStern - 2 * s;    // stern transom top

  ctx.save();
  // Hull body: deck curve across the top, keel curve underneath.
  ctx.beginPath();
  ctx.moveTo(-half, sternTopY);
  // Stern transom down to the keel.
  ctx.quadraticCurveTo(-half - 2 * s, keelY * 0.55, -half + 10 * s, keelY * 0.92);
  // Keel along the bottom, rising to the fine bow point.
  ctx.quadraticCurveTo(0, keelY, half - 14 * s, keelY * 0.55);
  ctx.quadraticCurveTo(half, bowTipY + 6 * s, half, bowTipY);
  // Sheer: deck line back to the stern, rising more steeply at the back.
  ctx.quadraticCurveTo(half * 0.45, deckBow - 1 * s, 0, deckMid);
  ctx.quadraticCurveTo(-half * 0.55, deckStern + 3 * s, -half, sternTopY);
  ctx.closePath();
  ctx.fillStyle = woodGradient(ctx, 0, deckStern, keelY, c.top, c.mid, c.bot);
  ctx.fill();

  // Plank lines: 3-4 horizontals following the sheer curve, slightly
  // darker than the planks.
  ctx.strokeStyle = c.plank;
  ctx.lineWidth = Math.max(1, 1.1 * s);
  for (let i = 0; i < 3; i++) {
    const t = (i + 1) / 4;
    const yMid = lerp(deckMid, keelY, t);
    const yBow = lerp(deckBow, keelY * 0.85, t);
    const yStern = lerp(deckStern, keelY * 0.85, t);
    ctx.beginPath();
    ctx.moveTo(-half + 3 * s, yStern);
    ctx.quadraticCurveTo(0, yMid, half - 4 * s, yBow);
    ctx.stroke();
  }

  // Pale waterline strake where the hull meets the water; hull darker
  // below it.
  ctx.strokeStyle = 'rgba(232, 214, 170, 0.75)';
  ctx.lineWidth = Math.max(1.2, 1.6 * s);
  ctx.beginPath();
  ctx.moveTo(-half + 8 * s, keelY * 0.86);
  ctx.quadraticCurveTo(0, keelY * 0.98, half - 10 * s, keelY * 0.62);
  ctx.stroke();
  ctx.fillStyle = 'rgba(10, 8, 6, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-half + 8 * s, keelY * 0.86);
  ctx.quadraticCurveTo(0, keelY * 0.98, half - 10 * s, keelY * 0.62);
  ctx.lineTo(half - 12 * s, keelY * 0.55);
  ctx.quadraticCurveTo(0, keelY, -half + 10 * s, keelY * 0.92);
  ctx.closePath();
  ctx.fill();

  // Gold trim line along the top rail, following the sheer.
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.beginPath();
  ctx.moveTo(-half, sternTopY + 1 * s);
  ctx.quadraticCurveTo(half * 0.45, deckBow, 0, deckMid + 1 * s);
  ctx.quadraticCurveTo(-half * 0.55, deckStern + 4 * s, -half, sternTopY + 1 * s);
  ctx.stroke();

  // Gun ports: dark squares with a thin light rim, evenly spaced along
  // the hull side. 3 on a sloop, 5 on a galleon (4 minimum for the big
  // hull), set just above the waterline strake.
  const ports = kind === 'galleon' ? 5 : 3;
  const portSize = Math.max(3, 5.5 * s);
  const portY = lerp(deckMid, keelY, 0.62);
  for (let i = 0; i < ports; i++) {
    const t = (i + 1) / (ports + 1);
    const px = lerp(-half + 18 * s, half - 20 * s, t);
    ctx.fillStyle = '#120a06';
    ctx.fillRect(px - portSize / 2, portY - portSize / 2, portSize, portSize);
    ctx.strokeStyle = c.portRim;
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.strokeRect(px - portSize / 2, portY - portSize / 2, portSize, portSize);
  }

  // Stern castle: a small boxy structure with 2-3 tiny windows at the
  // back, raised above the deck.
  const castleW = kind === 'galleon' ? 26 * s : 20 * s;
  const castleH = kind === 'galleon' ? 16 * s : 13 * s;
  const castleX = -half + 2 * s;
  const castleY = deckStern - castleH + 2 * s;
  ctx.fillStyle = woodGradient(ctx, 0, castleY, castleY + castleH, c.top, c.mid, c.bot);
  ctx.fillRect(castleX, castleY, castleW, castleH);
  ctx.strokeStyle = c.trim;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.strokeRect(castleX, castleY, castleW, castleH);
  // Tiny castle windows.
  const winCount = kind === 'galleon' ? 3 : 2;
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < winCount; i++) {
    const wx = castleX + ((i + 1) * castleW) / (winCount + 1) - 1.5 * s;
    ctx.fillRect(wx, castleY + 4 * s, 3 * s, 4 * s);
  }

  // Bowsprit: juts forward from the bow and slightly up.
  ctx.strokeStyle = '#4a2f18';
  ctx.lineWidth = Math.max(1.5, 2.4 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(half - 2 * s, bowTipY - 2 * s);
  ctx.lineTo(half + 16 * s, bowTipY - 12 * s);
  ctx.stroke();
  ctx.lineCap = 'butt';

  ctx.restore();
}

// ---------------------------------------------------------------- sails

// One billowed sail: gradient shading (brightest on the sun side,
// darker toward the leech), a soft darker billow wedge on one side,
// 2-3 thin horizontal seam lines. Never a plain triangle.
function drawSail(ctx, s, cx, yTop, yBot, halfTop, halfBot, sail, opts) {
  const c = SAIL_COLOURS[sail];
  const bulge = Math.max(2, 3.5 * s);
  const torn = opts && opts.torn;

  ctx.save();
  sailPath(ctx, cx, yTop, yBot, halfTop, halfBot, bulge);
  // Sunset shading: bright on the sun (right/bow) side, darker to leech.
  const g = ctx.createLinearGradient(cx - halfBot, 0, cx + halfBot, 0);
  g.addColorStop(0, c.fold);
  g.addColorStop(0.45, c.base);
  g.addColorStop(0.8, c.sun);
  g.addColorStop(1, c.edge);
  ctx.fillStyle = g;
  ctx.fill();
  // Soft darker billow wedge on the leeward side.
  ctx.fillStyle = 'rgba(30, 10, 10, 0.18)';
  ctx.beginPath();
  ctx.moveTo(cx - halfTop * 0.9, yTop + 2 * s);
  ctx.quadraticCurveTo(cx - halfBot - bulge * 0.5, (yTop + yBot) / 2, cx - halfBot * 0.9, yBot - 1 * s);
  ctx.lineTo(cx - halfBot * 0.35, yBot - 1 * s);
  ctx.quadraticCurveTo(cx - halfTop * 0.35, (yTop + yBot) / 2, cx - halfTop * 0.9, yTop + 2 * s);
  ctx.closePath();
  ctx.fill();
  // Seam lines: 2-3 thin horizontals across the sail.
  ctx.strokeStyle = c.seam;
  ctx.lineWidth = Math.max(0.8, 0.9 * s);
  const seams = 3;
  for (let i = 1; i <= seams; i++) {
    const t = i / (seams + 1);
    const y = lerp(yTop, yBot, t);
    const w = lerp(halfTop, halfBot, t) * 0.96;
    ctx.beginPath();
    ctx.moveTo(cx - w, y);
    ctx.quadraticCurveTo(cx, y + bulge * 0.3, cx + w, y);
    ctx.stroke();
  }
  // Outline so the sail reads against the sky.
  ctx.strokeStyle = 'rgba(40, 20, 10, 0.5)';
  ctx.lineWidth = Math.max(1, 1.2 * s);
  sailPath(ctx, cx, yTop, yBot, halfTop, halfBot, bulge);
  ctx.stroke();
  // Crippled: a torn hole — a dark wedge cut out of the sail.
  if (torn) {
    ctx.fillStyle = '#241408';
    ctx.beginPath();
    ctx.moveTo(cx - 2 * s, yTop + (yBot - yTop) * 0.35);
    ctx.lineTo(cx + 6 * s, yTop + (yBot - yTop) * 0.5);
    ctx.lineTo(cx - 1 * s, yTop + (yBot - yTop) * 0.72);
    ctx.lineTo(cx - 5 * s, yTop + (yBot - yTop) * 0.55);
    ctx.closePath();
    ctx.fill();
    // Ragged torn edges around the hole.
    ctx.strokeStyle = c.edge;
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.beginPath();
    ctx.moveTo(cx - 2 * s, yTop + (yBot - yTop) * 0.35);
    ctx.lineTo(cx + 6 * s, yTop + (yBot - yTop) * 0.5);
    ctx.lineTo(cx - 1 * s, yTop + (yBot - yTop) * 0.72);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- masts + rigging

// One mast with its two stacked sails (big lower course + smaller
// topsail), a yard for each, and shroud lines down to the rail.
function drawMast(ctx, s, mx, deckY, mastTop, sail, opts) {
  const c = SAIL_COLOURS[sail];
  const isFore = opts && opts.fore;
  const crippled = opts && opts.crippled;

  ctx.save();
  // Mast: dark wood, slightly tapered toward the top.
  ctx.strokeStyle = '#3d2716';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, 2.6 * s);
  ctx.beginPath();
  ctx.moveTo(mx, deckY);
  ctx.lineTo(mx, mastTop);
  ctx.stroke();
  ctx.lineCap = 'butt';

  // Sail stack: lower course (big) + topsail (smaller) above it.
  const span = deckY - mastTop; // mast height above the deck
  const courseTop = mastTop + span * 0.34;
  const courseBot = deckY - 4 * s;
  const topTop = mastTop + span * 0.02;
  const topBot = courseTop + 3 * s;
  const courseHalfTop = Math.max(12 * s, span * 0.21);
  const courseHalfBot = courseHalfTop * 1.22;
  const topHalfTop = courseHalfTop * 0.72;
  const topHalfBot = topHalfTop * 1.18;

  // Yards: dark wood bars along the top edge of each sail.
  ctx.strokeStyle = c.yard;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.lineCap = 'round';
  for (const [yt, hw] of [[courseTop, courseHalfTop + 2 * s], [topTop, topHalfTop + 2 * s]]) {
    ctx.beginPath();
    ctx.moveTo(mx - hw, yt);
    ctx.lineTo(mx + hw, yt);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';

  // Topsail first (behind), then the lower course.
  drawSail(ctx, s, mx, topTop, topBot, topHalfTop, topHalfBot, sail, {});
  drawSail(ctx, s, mx, courseTop, courseBot, courseHalfTop, courseHalfBot, sail, {
    torn: crippled && isFore,
  });

  // Shrouds: 2-3 thin lines from the masthead down to the rail on both
  // sides.
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.8)';
  ctx.lineWidth = Math.max(0.7, 0.8 * s);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const railX = mx + side * (courseHalfBot * 0.55 + i * 3 * s);
      ctx.beginPath();
      ctx.moveTo(mx, mastTop + 2 * s);
      ctx.lineTo(railX, deckY + 1 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
  return mastTop;
}

// Rigging between masts and the hull: forestay from each masthead down
// to the bow, backstay from each masthead down to the stern, plus a
// crow's nest platform and a pennant flag on the main mast.
function drawRigging(ctx, s, masts, deckY, hullLen, sail) {
  const half = hullLen / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.8)';
  ctx.lineWidth = Math.max(0.7, 0.9 * s);
  for (const m of masts) {
    // Forestay to the bow.
    ctx.beginPath();
    ctx.moveTo(m.x, m.top + 1 * s);
    ctx.lineTo(half - 2 * s, deckY - 2 * s);
    ctx.stroke();
    // Backstay to the stern.
    ctx.beginPath();
    ctx.moveTo(m.x, m.top + 1 * s);
    ctx.lineTo(-half + 3 * s, deckY - 4 * s);
    ctx.stroke();
  }
  // Crow's nest: a tiny platform on the main mast (tallest mast).
  const main = masts.reduce((a, b) => (a.top < b.top ? a : b));
  const nestY = main.top + (deckY - main.top) * 0.30;
  ctx.fillStyle = '#4a2f18';
  ctx.beginPath();
  ctx.ellipse(main.x, nestY, 5 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.9)';
  ctx.lineWidth = Math.max(0.8, 1 * s);
  ctx.beginPath();
  ctx.ellipse(main.x, nestY, 5 * s, 2.5 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Pennant flag streaming from the main masthead to leeward (-x):
  // gold for the white-sailed hero ship, red for the others.
  const flagColour = sail === 'white' ? '#f2b53c' : '#c22a2a';
  const flagLen = 16 * s;
  const flagH = 5 * s;
  ctx.fillStyle = flagColour;
  ctx.beginPath();
  ctx.moveTo(main.x, main.top);
  ctx.lineTo(main.x - flagLen, main.top + flagH * 0.45);
  ctx.lineTo(main.x, main.top + flagH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- smoke

// Crippled ships vent 3 grey smoke puffs from the hull: they rise,
// drift leeward and expand with time (seconds).
function drawSmoke(ctx, s, time, hullLen, deckY) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const cycle = 6; // seconds per puff lifetime
    const phase = ((time * 0.55 + i * 2.1) % cycle) / cycle; // 0..1
    const px = -hullLen * 0.08 + i * 9 * s - phase * 14 * s;
    const py = deckY - 4 * s - phase * 34 * s;
    const pr = (4 + phase * 9) * s;
    const alpha = 0.5 * (1 - phase) + 0.08;
    ctx.fillStyle = `rgba(150, 150, 155, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    // Second smaller lobe so the puff reads as smoke, not a disc.
    ctx.fillStyle = `rgba(170, 170, 175, ${(alpha * 0.7).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px + pr * 0.45, py - pr * 0.3, pr * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- export

// Draw the ship body only: wake, hull, masts, sails, rigging, flag,
// smoke. Never name plates, hull bars, labels or HUD.
//
// o: { s, kind: 'sloop' | 'galleon', sail: 'white' | 'red' | 'dark',
//      crippled?: boolean, sunk?: boolean, time?: number }
// `sunk` draws the body normally; the caller handles the sunk transform.
export function drawShipArt(ctx, o) {
  const s = o.s || 1;
  const kind = o.kind === 'galleon' ? 'galleon' : 'sloop';
  const sail = SAIL_COLOURS[o.sail] ? o.sail : 'white';
  const crippled = !!o.crippled;
  const time = typeof o.time === 'number' ? o.time : 0;

  const hullLen = (kind === 'galleon' ? 210 : 150) * s;
  const hullH = 34 * s;
  const deckY = -hullH * 0.28;

  // Mast layout per the footprint contract.
  const mastXs = kind === 'galleon' ? [-52, 0, 52] : [-28, 34];
  // Main mast (middle on a galleon, fore on a sloop) is tallest; the
  // others a little shorter. Tops stay within the contract caps:
  // -104*s sloop, -118*s galleon.
  const mastTops = kind === 'galleon'
    ? [-108 * s, -118 * s, -108 * s]
    : [-96 * s, -104 * s];
  const foreIndex = mastXs.length - 1; // bow-most mast = fore mast

  ctx.save();
  drawWake(ctx, s, hullLen, hullH);
  drawHull(ctx, s, kind, sail, hullLen, hullH);

  const masts = [];
  for (let i = 0; i < mastXs.length; i++) {
    const mx = mastXs[i] * s;
    const top = mastTops[i];
    drawMast(ctx, s, mx, deckY, top, sail, {
      fore: i === foreIndex,
      crippled,
    });
    masts.push({ x: mx, top });
  }
  drawRigging(ctx, s, masts, deckY, hullLen, sail);
  if (crippled) drawSmoke(ctx, s, time, hullLen, deckY);
  ctx.restore();
}
