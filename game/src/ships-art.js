function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function woodGradient(ctx, x, topY, bottomY, top, mid, bot) {
  const g = ctx.createLinearGradient(x, topY, x, bottomY);
  g.addColorStop(0, top);
  g.addColorStop(0.45, mid);
  g.addColorStop(1, bot);
  return g;
}

function sailShape(ctx, cx, topY, bottomY, topHalf, bottomHalf, bulge) {
  const midY = (topY + bottomY) / 2;
  ctx.moveTo(cx - topHalf, topY);
  ctx.lineTo(cx + topHalf, topY);
  ctx.quadraticCurveTo(cx + bottomHalf + bulge, midY, cx + bottomHalf, bottomY);
  ctx.quadraticCurveTo(cx, bottomY + bulge * 0.55, cx - bottomHalf, bottomY);
  ctx.quadraticCurveTo(cx - bottomHalf - bulge, midY, cx - topHalf, topY);
  ctx.closePath();
}

const SAIL_COLORS = {
  white: { base: '#fdf3d8', sun: '#fffbe9', edge: '#f2b25c', fold: '#d9b06a', seam: 'rgba(146, 96, 32, 0.45)', yard: '#5d3a1e' },
  red: { base: '#b0212e', sun: '#d63a3a', edge: '#7c121d', fold: '#6e0f1a', seam: 'rgba(40, 4, 8, 0.5)', yard: '#4a2413' },
  dark: { base: '#4a4266', sun: '#6b618c', edge: '#2e2942', fold: '#332e4a', seam: 'rgba(12, 10, 24, 0.55)', yard: '#2c1f16' },
};

const HULL_COLORS = {
  white: { top: '#8a5a33', mid: '#6b4226', bot: '#3d2412', plank: 'rgba(38, 20, 8, 0.55)', trim: '#e8b64c', port: '#d8c49a' },
  red: { top: '#6e4423', mid: '#54301a', bot: '#2e1a0c', plank: 'rgba(24, 12, 4, 0.6)', trim: '#d9a441', port: '#c9b088' },
  dark: { top: '#3a2c22', mid: '#2a1e15', bot: '#17100a', plank: 'rgba(10, 6, 3, 0.65)', trim: '#b98a3a', port: '#a8946e' },
};

function drawWake(ctx, s, hullLength, hullHeight) {
  const sternX = -hullLength / 2;
  const waterY = hullHeight * 0.7;
  ctx.save();
  ctx.fillStyle = 'rgba(8, 24, 30, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, waterY + 2 * s, hullLength * 0.52, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  const wakeLength = hullLength / 2 + 118 * s;
  const grad = ctx.createLinearGradient(sternX, 0, sternX - wakeLength, 0);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.22)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(sternX + 6 * s, waterY - 1 * s);
  ctx.lineTo(sternX - wakeLength, waterY - 9 * s);
  ctx.lineTo(sternX - wakeLength, waterY + 9 * s);
  ctx.lineTo(sternX + 6 * s, waterY + 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  const curls = [[-0.18, -6, 3.2], [-0.34, 5, 2.6], [-0.52, -7, 2.2], [-0.68, 4, 1.8], [-0.84, -5, 1.5]];
  for (const [f, dy, r] of curls) {
    ctx.beginPath();
    ctx.arc(sternX + f * wakeLength, waterY + dy * s, r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(hullLength / 2 - 4 * s, waterY + 1 * s, 10 * s, 3 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHull(ctx, s, kind, sailKey, hullLength, hullHeight) {
  const colors = HULL_COLORS[sailKey] || HULL_COLORS.white;
  const half = hullLength / 2;
  const midDeck = -hullHeight * 0.28;
  const bowDeck = -hullHeight * 0.40;
  const sternDeck = -hullHeight * 0.56;
  const keel = hullHeight * 0.72;
  const bowTip = -hullHeight * 0.10;
  const sternTop = sternDeck - 2 * s;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-half, sternTop);
  ctx.quadraticCurveTo(-half - 2 * s, keel * 0.55, -half + 10 * s, keel * 0.92);
  ctx.quadraticCurveTo(0, keel, half - 14 * s, keel * 0.55);
  ctx.quadraticCurveTo(half, bowTip + 6 * s, half, bowTip);
  ctx.quadraticCurveTo(half * 0.45, bowDeck - 1 * s, 0, midDeck);
  ctx.quadraticCurveTo(-half * 0.55, sternDeck + 3 * s, -half, sternTop);
  ctx.closePath();
  ctx.fillStyle = woodGradient(ctx, 0, sternDeck, keel, colors.top, colors.mid, colors.bot);
  ctx.fill();
  ctx.strokeStyle = colors.plank;
  ctx.lineWidth = Math.max(1, 1.1 * s);
  for (let i = 0; i < 3; i++) {
    const t = (i + 1) / 4;
    const midY = lerp(midDeck, keel, t);
    const bowY = lerp(bowDeck, keel * 0.85, t);
    const sternY = lerp(sternDeck, keel * 0.85, t);
    ctx.beginPath();
    ctx.moveTo(-half + 3 * s, sternY);
    ctx.quadraticCurveTo(0, midY, half - 4 * s, bowY);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(232, 214, 170, 0.75)';
  ctx.lineWidth = Math.max(1.2, 1.6 * s);
  ctx.beginPath();
  ctx.moveTo(-half + 8 * s, keel * 0.86);
  ctx.quadraticCurveTo(0, keel * 0.98, half - 10 * s, keel * 0.62);
  ctx.stroke();
  ctx.fillStyle = 'rgba(10, 8, 6, 0.28)';
  ctx.beginPath();
  ctx.moveTo(-half + 8 * s, keel * 0.86);
  ctx.quadraticCurveTo(0, keel * 0.98, half - 10 * s, keel * 0.62);
  ctx.lineTo(half - 12 * s, keel * 0.55);
  ctx.quadraticCurveTo(0, keel, -half + 10 * s, keel * 0.92);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.beginPath();
  ctx.moveTo(-half, sternTop + 1 * s);
  ctx.quadraticCurveTo(half * 0.45, bowDeck, 0, midDeck + 1 * s);
  ctx.quadraticCurveTo(-half * 0.55, sternDeck + 4 * s, -half, sternTop + 1 * s);
  ctx.stroke();
  const ports = kind === 'galleon' ? 5 : 3;
  const portSize = Math.max(3, 5.5 * s);
  const portY = lerp(midDeck, keel, 0.62);
  for (let i = 0; i < ports; i++) {
    const t = (i + 1) / (ports + 1);
    const x = lerp(-half + 18 * s, half - 20 * s, t);
    ctx.fillStyle = '#120a06';
    ctx.fillRect(x - portSize / 2, portY - portSize / 2, portSize, portSize);
    ctx.strokeStyle = colors.port;
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.strokeRect(x - portSize / 2, portY - portSize / 2, portSize, portSize);
  }
  const castleW = (kind === 'galleon' ? 26 : 20) * s;
  const castleH = (kind === 'galleon' ? 16 : 13) * s;
  const castleX = -half + 2 * s;
  const castleY = sternDeck - castleH + 2 * s;
  ctx.fillStyle = woodGradient(ctx, 0, castleY, castleY + castleH, colors.top, colors.mid, colors.bot);
  ctx.fillRect(castleX, castleY, castleW, castleH);
  ctx.strokeStyle = colors.trim;
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.strokeRect(castleX, castleY, castleW, castleH);
  const windows = kind === 'galleon' ? 3 : 2;
  ctx.fillStyle = '#ffe9a8';
  for (let i = 0; i < windows; i++) {
    ctx.fillRect(castleX + (i + 1) * castleW / (windows + 1) - 1.5 * s, castleY + 4 * s, 3 * s, 4 * s);
  }
  ctx.strokeStyle = '#4a2f18';
  ctx.lineWidth = Math.max(1.5, 2.4 * s);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(half - 2 * s, bowTip - 2 * s);
  ctx.lineTo(half + 16 * s, bowTip - 12 * s);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.restore();
}

function drawSail(ctx, s, cx, topY, bottomY, topHalf, bottomHalf, sailKey, options) {
  const colors = SAIL_COLORS[sailKey] || SAIL_COLORS.white;
  const bulge = Math.max(2, 3.5 * s);
  const torn = !!(options && options.torn);
  const span = bottomY - topY;
  const midY = (topY + bottomY) / 2;
  ctx.save();
  ctx.beginPath();
  sailShape(ctx, cx, topY, bottomY, topHalf, bottomHalf, bulge);
  const grad = ctx.createLinearGradient(cx - bottomHalf, 0, cx + bottomHalf, 0);
  grad.addColorStop(0, colors.fold);
  grad.addColorStop(0.45, colors.base);
  grad.addColorStop(0.8, colors.sun);
  grad.addColorStop(1, colors.edge);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.fillStyle = 'rgba(30, 10, 10, 0.18)';
  ctx.beginPath();
  ctx.moveTo(cx - topHalf * 0.9, topY + 2 * s);
  ctx.quadraticCurveTo(cx - bottomHalf - bulge * 0.5, midY, cx - bottomHalf * 0.9, bottomY - 1 * s);
  ctx.lineTo(cx - bottomHalf * 0.35, bottomY - 1 * s);
  ctx.quadraticCurveTo(cx - topHalf * 0.35, midY, cx - topHalf * 0.9, topY + 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = colors.seam;
  ctx.lineWidth = Math.max(0.8, 0.9 * s);
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    const y = lerp(topY, bottomY, t);
    const w = lerp(topHalf, bottomHalf, t) * 0.96;
    ctx.beginPath();
    ctx.moveTo(cx - w, y);
    ctx.quadraticCurveTo(cx, y + bulge * 0.3, cx + w, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(40, 20, 10, 0.5)';
  ctx.lineWidth = Math.max(1, 1.2 * s);
  ctx.beginPath();
  sailShape(ctx, cx, topY, bottomY, topHalf, bottomHalf, bulge);
  ctx.stroke();
  if (torn) {
    const p1 = [cx - 2 * s, topY + 0.35 * span];
    const p2 = [cx + 6 * s, topY + 0.5 * span];
    const p3 = [cx - 1 * s, topY + 0.72 * span];
    const p4 = [cx - 5 * s, topY + 0.55 * span];
    ctx.fillStyle = '#241408';
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.lineTo(p4[0], p4[1]);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = colors.edge;
    ctx.lineWidth = Math.max(0.8, 1 * s);
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p2[0], p2[1]);
    ctx.lineTo(p3[0], p3[1]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMast(ctx, s, mastX, deckY, mastTop, sailKey, options) {
  const colors = SAIL_COLORS[sailKey] || SAIL_COLORS.white;
  const fore = !!(options && options.fore);
  const crippled = !!(options && options.crippled);
  ctx.save();
  ctx.strokeStyle = '#3d2716';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, 2.6 * s);
  ctx.beginPath();
  ctx.moveTo(mastX, deckY);
  ctx.lineTo(mastX, mastTop);
  ctx.stroke();
  ctx.lineCap = 'butt';
  const span = deckY - mastTop;
  const courseTop = mastTop + span * 0.34;
  const courseBottom = deckY - 4 * s;
  const topsailTop = mastTop + span * 0.02;
  const topsailBottom = courseTop + 3 * s;
  const courseTopHalf = Math.max(12 * s, span * 0.21);
  const courseBottomHalf = courseTopHalf * 1.22;
  const topsailTopHalf = courseTopHalf * 0.72;
  const topsailBottomHalf = topsailTopHalf * 1.18;
  ctx.strokeStyle = colors.yard;
  ctx.lineWidth = Math.max(1.2, 1.8 * s);
  ctx.lineCap = 'round';
  const yards = [[courseTop, courseTopHalf + 2 * s], [topsailTop, topsailTopHalf + 2 * s]];
  for (const [topY, halfW] of yards) {
    ctx.beginPath();
    ctx.moveTo(mastX - halfW, topY);
    ctx.lineTo(mastX + halfW, topY);
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
  drawSail(ctx, s, mastX, topsailTop, topsailBottom, topsailTopHalf, topsailBottomHalf, sailKey, {});
  drawSail(ctx, s, mastX, courseTop, courseBottom, courseTopHalf, courseBottomHalf, sailKey, { torn: crippled && fore });
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.8)';
  ctx.lineWidth = Math.max(0.7, 0.8 * s);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const railX = mastX + side * (courseBottomHalf * 0.55 + i * 3 * s);
      ctx.beginPath();
      ctx.moveTo(mastX, mastTop + 2 * s);
      ctx.lineTo(railX, deckY + 1 * s);
      ctx.stroke();
    }
  }
  ctx.restore();
  return mastTop;
}

function drawRigging(ctx, s, masts, deckY, hullLength, sailKey) {
  const half = hullLength / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(28, 16, 8, 0.8)';
  ctx.lineWidth = Math.max(0.7, 0.9 * s);
  for (const mast of masts) {
    ctx.beginPath();
    ctx.moveTo(mast.x, mast.top + 1 * s);
    ctx.lineTo(half - 2 * s, deckY - 2 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mast.x, mast.top + 1 * s);
    ctx.lineTo(-half + 3 * s, deckY - 4 * s);
    ctx.stroke();
  }
  let main = masts[0];
  for (const mast of masts) if (mast.top < main.top) main = mast;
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
  const flagColor = sailKey === 'white' ? '#f2b53c' : '#c22a2a';
  const flagLength = 16 * s;
  const flagHeight = 5 * s;
  ctx.fillStyle = flagColor;
  ctx.beginPath();
  ctx.moveTo(main.x, main.top);
  ctx.lineTo(main.x - flagLength, main.top + flagHeight * 0.45);
  ctx.lineTo(main.x, main.top + flagHeight);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCrippledSmoke(ctx, s, time, hullLength, deckY) {
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const phase = ((time * 0.55 + i * 2.1) % 6) / 6;
    const puffX = -hullLength * 0.08 + i * 9 * s - phase * 14 * s;
    const puffY = deckY - 4 * s - phase * 34 * s;
    const radius = (4 + phase * 9) * s;
    const alpha = 0.5 * (1 - phase) + 0.08;
    ctx.fillStyle = `rgba(150, 150, 155, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(puffX, puffY, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(170, 170, 175, ${(alpha * 0.7).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(puffX + radius * 0.45, puffY - radius * 0.3, radius * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawShipBody(ctx, options = {}) {
  const s = options.s === undefined ? 1 : options.s;
  const kind = options.kind === 'galleon' ? 'galleon' : 'sloop';
  const sailKey = options.sail === 'red' || options.sail === 'dark' ? options.sail : 'white';
  const crippled = !!options.crippled;
  const time = options.time === undefined ? 0 : options.time;
  const hullLength = (kind === 'galleon' ? 210 : 150) * s;
  const hullHeight = 34 * s;
  const deckY = -hullHeight * 0.28;
  const mastXs = kind === 'galleon' ? [-52, 0, 52] : [-28, 34];
  const mastTops = kind === 'galleon' ? [-108, -118, -108] : [-96, -104];
  ctx.save();
  drawWake(ctx, s, hullLength, hullHeight);
  drawHull(ctx, s, kind, sailKey, hullLength, hullHeight);
  const masts = [];
  for (let i = 0; i < mastXs.length; i++) {
    const top = drawMast(ctx, s, mastXs[i] * s, deckY, mastTops[i] * s, sailKey, { fore: i === mastXs.length - 1, crippled });
    masts.push({ x: mastXs[i] * s, top });
  }
  drawRigging(ctx, s, masts, deckY, hullLength, sailKey);
  if (crippled) drawCrippledSmoke(ctx, s, time, hullLength, deckY);
  ctx.restore();
}

export const drawShipArt = drawShipBody;
export const drawShip = drawShipBody;
