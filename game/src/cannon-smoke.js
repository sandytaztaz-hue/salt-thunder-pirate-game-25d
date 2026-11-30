// cannon-smoke.js — Firing smoke for the Kestrel's broadsides.
//
// Self-contained Canvas 2D smoke system for Salt & Thunder. A broadside is
// not just a flash and an arc: black powder throws a big, pale cloud off the
// gunports, and the cloud hangs in the air, grows, thins, and slides away
// downwind while the shot is still flying. This module owns that cloud.
//
// What it does
//   - createSmokeSystem(options) builds a system that holds every live puff.
//   - burst(x, y, angle, options) throws one broadside burst out of a gunport.
//   - fireBroadside(system, gunports, angle, options) fires one burst per
//     gunport along a ship's firing side, with a small stagger so the cloud
//     reads as a ragged broadside instead of a single ball.
//   - trail(system, points, options) lays a faint, short smoke trail along
//     the cannon arc so the eye follows the shot from muzzle to target.
//   - update(dt) ages every puff; draw(ctx) paints them.
//
// Drawing order (the caller paints in this order): sea and sky, ships,
// smoke (this module), cannonballs / arcs / splashes / hit text, HUD panels.
// Smoke sits above the hulls it came from and below every panel and label,
// so it can never hide a button, a bar, or a line of text.
//
// Determinism
//   Every puff is placed by a seeded generator (mulberry32). Two systems
//   built with the same seed, fed the same bursts at the same clock, draw
//   byte-identical clouds — the screenshot harness uses seed 7, so re-renders
//   of the cover shot are stable frame to frame. Nothing here reads
//   Math.random, the wall clock, or any other unseeded source.
//
// Look
//   Puffs are large and soft: a pale grey-white core that warms slightly
//   toward the sunset at its rim, drawn as a radial gradient so there is no
//   hard edge anywhere. A fresh burst is nearly opaque at its heart; over
//   roughly one to two seconds each puff swells to several times its birth
//   size while its alpha falls away to nothing. The cloud drifts with the
//   wind (the same 15-knot westerly the compass shows) and lifts a little as
//   hot smoke does, so by the time it fades it has slid clear of the guns.
//
//   This is deliberately NOT a faint wisp. At phone size the burst must read
//   instantly against the dark sea: the first ring of puffs is big, bright,
//   and clustered tight on the gunports, with a looser outer ring breaking
//   up the silhouette. The arc trail is the quiet half of the effect —
//   small, faint, gone in under a second — so the burst stays the star.
//
// Units
//   Positions are canvas pixels on the 1280x480 frame. Angles are radians,
//   0 pointing east, positive clockwise (canvas y grows downward). Time is
//   seconds. Wind is a velocity in pixels per second.

// ---------------------------------------------------------------------------
// Seeded random numbers (mulberry32). Small, fast, and fully deterministic
// for a given integer seed; the same seed always replays the same stream.
// ---------------------------------------------------------------------------

/**
 * Build a seeded random-number function.
 * @param {number} seed - Any integer; 7 is the screenshot harness seed.
 * @returns {() => number} A function returning a float in [0, 1).
 */
export function createSeededRandom(seed) {
  let state = (seed | 0) >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Pick a float uniformly from [min, max) using a supplied random source.
 * @param {() => number} rand - Seeded random function.
 * @param {number} min - Lower bound.
 * @param {number} max - Upper bound (exclusive).
 * @returns {number}
 */
export function randomRange(rand, min, max) {
  return min + (max - min) * rand();
}

// ---------------------------------------------------------------------------
// Puff shape
// ---------------------------------------------------------------------------

/** How long, in seconds, a burst puff lives from birth to fully gone. */
export const BURST_LIFETIME_MIN = 1.0;
export const BURST_LIFETIME_MAX = 2.0;

/** How long, in seconds, a faint arc-trail puff lives. */
export const TRAIL_LIFETIME_MIN = 0.45;
export const TRAIL_LIFETIME_MAX = 0.9;

/**
 * One smoke puff. A plain data object — no methods — so a system can be
 * inspected, snapshotted, or rebuilt from a list of puffs without fuss.
 *
 * @typedef {Object} SmokePuff
 * @property {number} x - Centre x in canvas pixels.
 * @property {number} y - Centre y in canvas pixels.
 * @property {number} vx - Horizontal velocity, px/s (includes wind drift).
 * @property {number} vy - Vertical velocity, px/s (negative lifts).
 * @property {number} radius - Current radius in pixels.
 * @property {number} growth - Radius growth in px/s.
 * @property {number} age - Seconds since this puff was born.
 * @property {number} lifetime - Seconds this puff lives in total.
 * @property {number} peakAlpha - Opacity at the puff's brightest moment.
 * @property {number} warmth - 0 (cool grey) to 1 (warm sunset tint at rim).
 * @property {boolean} trail - True for faint arc-trail puffs, false for bursts.
 */

/**
 * Make one puff at a position, with a velocity and a growth rate.
 * @param {() => number} rand - Seeded random function.
 * @param {number} x - Birth x.
 * @param {number} y - Birth y.
 * @param {number} vx - Birth horizontal velocity, px/s.
 * @param {number} vy - Birth vertical velocity, px/s.
 * @param {number} radius - Birth radius in pixels.
 * @param {number} growth - Radius growth in px/s.
 * @param {number} lifetime - Total lifetime in seconds.
 * @param {number} peakAlpha - Brightest opacity, 0 to 1.
 * @param {number} warmth - Sunset warmth, 0 to 1.
 * @param {boolean} [trail=false] - Whether this is a faint trail puff.
 * @returns {SmokePuff}
 */
export function createPuff(rand, x, y, vx, vy, radius, growth, lifetime, peakAlpha, warmth, trail = false) {
  void rand;
  return {
    x,
    y,
    vx,
    vy,
    radius,
    growth,
    age: 0,
    lifetime,
    peakAlpha,
    warmth,
    trail,
  };
}

/**
 * Alpha of a puff at its current age. The curve rises fast — a burst is at
 * full strength a tenth of a second after the guns fire — holds briefly,
 * then falls away smoothly so the cloud thins rather than popping out.
 * Trail puffs never reach burst strength; they start faint and only fade.
 * @param {SmokePuff} puff
 * @returns {number} Opacity in [0, 1].
 */
export function puffAlpha(puff) {
  const t = puff.age / puff.lifetime;
  if (t <= 0) return puff.peakAlpha;
  if (t >= 1) return 0;
  if (puff.trail) {
    // Trail puffs: strongest at birth, linear fade.
    return puff.peakAlpha * (1 - t);
  }
  // Burst puffs: quick rise, short hold, long soft fall.
  if (t < 0.12) return puff.peakAlpha * (t / 0.12);
  if (t < 0.3) return puff.peakAlpha;
  const fall = (t - 0.3) / 0.7;
  return puff.peakAlpha * (1 - fall * fall);
}

// ---------------------------------------------------------------------------
// Smoke system
// ---------------------------------------------------------------------------

/**
 * @typedef {Object} SmokeSystemOptions
 * @property {number} [seed=7] - Seed for the deterministic puff placement.
 * @property {{x: number, y: number}} [wind={x: -14, y: -3}] - Wind drift in
 *   px/s. The default matches the 15-knot westerly on the compass: smoke
 *   slides gently to the west (left) and lifts a touch as it goes.
 * @property {number} [maxPuffs=240] - Hard cap on live puffs; the oldest
 *   puffs are dropped first so a long battle can never grow unbounded.
 */

/**
 * @typedef {Object} SmokeSystem
 * @property {SmokePuff[]} puffs - Live puffs, oldest first.
 * @property {() => number} rand - The system's seeded random source.
 * @property {{x: number, y: number}} wind - Wind drift in px/s.
 * @property {number} maxPuffs - Live-puff cap.
 * @property {number} time - Clock in seconds since the system was created.
 * @property {(x: number, y: number, angle: number, options?: object) => void} burst
 * @property {(gunports: Array<{x:number,y:number}>, angle: number, options?: object) => void} fireBroadside
 * @property {(points: Array<{x:number,y:number}>, options?: object) => void} trail
 * @property {(dt: number) => void} update
 * @property {(ctx: CanvasRenderingContext2D) => void} draw
 * @property {() => void} clear
 * @property {() => number} count
 */

/**
 * Create a smoke system. One system per scene is the normal shape: the
 * cover shot owns one, the boarding shot owns one (usually empty), and each
 * system is thrown away with its scene.
 * @param {SmokeSystemOptions} [options={}]
 * @returns {SmokeSystem}
 */
export function createSmokeSystem(options = {}) {
  const seed = options.seed === undefined ? 7 : options.seed;
  const wind = options.wind || { x: -14, y: -3 };
  const maxPuffs = options.maxPuffs || 240;

  /** @type {SmokeSystem} */
  const system = {
    puffs: [],
    rand: createSeededRandom(seed),
    wind: { x: wind.x, y: wind.y },
    maxPuffs,
    time: 0,

    burst(x, y, angle, burstOptions = {}) {
      spawnBurst(system, x, y, angle, burstOptions);
    },

    fireBroadside(gunports, angle, broadsideOptions = {}) {
      fireBroadside(system, gunports, angle, broadsideOptions);
    },

    trail(points, trailOptions = {}) {
      spawnTrail(system, points, trailOptions);
    },

    update(dt) {
      stepSmoke(system, dt);
    },

    draw(ctx) {
      drawSmoke(system, ctx);
    },

    clear() {
      system.puffs.length = 0;
    },

    count() {
      return system.puffs.length;
    },
  };

  return system;
}

/**
 * Throw one broadside burst out of a single gunport.
 *
 * The burst is built in two rings. The inner ring is tight on the muzzle:
 * six to eight large puffs, born almost on top of each other, moving
 * outward along the firing direction with a wide spread, so the first frame
 * after the shot already shows a solid pale mass. The outer ring is four
 * to six puffs thrown further out and wider, breaking the edge of the cloud
 * into separate lobes so it reads as smoke, not a balloon. Every puff gets
 * the wind added to its velocity, so the whole cloud shears gently downwind
 * as it ages.
 *
 * @param {SmokeSystem} system - The system the burst belongs to.
 * @param {number} x - Gunport x in canvas pixels.
 * @param {number} y - Gunport y in canvas pixels.
 * @param {number} angle - Firing direction in radians (0 = east).
 * @param {object} [options={}]
 * @param {number} [options.power=1] - Burst scale; 1 is a full broadside
 *   gun, larger values throw a bigger cloud (a double-charged gun).
 * @param {number} [options.puffs] - Override the total puff count.
 */
export function spawnBurst(system, x, y, angle, options = {}) {
  const rand = system.rand;
  const power = options.power || 1;
  const total = options.puffs || 13;
  const innerCount = Math.max(5, Math.round(total * 0.55));
  const outerCount = total - innerCount;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  // Perpendicular to the firing direction, for the sideways spread.
  const perpX = -dirY;
  const perpY = dirX;

  for (let ring = 0; ring < 2; ring += 1) {
    const count = ring === 0 ? innerCount : outerCount;
    for (let i = 0; i < count; i += 1) {
      const along = ring === 0
        ? randomRange(rand, 2, 16) * power
        : randomRange(rand, 16, 42) * power;
      const across = ring === 0
        ? randomRange(rand, -14, 14) * power
        : randomRange(rand, -34, 34) * power;
      const px = x + dirX * along + perpX * across;
      const py = y + dirY * along + perpY * across;
      // Muzzle speed along the shot, plus a wide sideways scatter, plus wind.
      const speed = randomRange(rand, 26, 68) * power;
      const scatter = randomRange(rand, -30, 30) * power;
      const vx = dirX * speed + perpX * scatter + system.wind.x;
      const vy = dirY * speed + perpY * scatter + system.wind.y
        - randomRange(rand, 2, 10);
      const radius = ring === 0
        ? randomRange(rand, 11, 19) * power
        : randomRange(rand, 8, 15) * power;
      const growth = randomRange(rand, 22, 40) * power;
      const lifetime = randomRange(rand, BURST_LIFETIME_MIN, BURST_LIFETIME_MAX);
      const peakAlpha = ring === 0
        ? randomRange(rand, 0.62, 0.85)
        : randomRange(rand, 0.4, 0.62);
      const warmth = randomRange(rand, 0.15, 0.55);
      system.puffs.push(
        createPuff(rand, px, py, vx, vy, radius, growth, lifetime, peakAlpha, warmth, false),
      );
    }
  }

  trimPuffs(system);
}

/**
 * Fire one burst per gunport along a ship's firing side.
 *
 * Gunports are given in firing order from bow to stern. Each burst is
 * staggered a hair along the firing direction so the cloud is ragged —
 * the forward gun's smoke is already drifting when the after gun fires —
 * exactly as a real broadside ripples down the side of a ship.
 *
 * @param {SmokeSystem} system - The system the bursts belong to.
 * @param {Array<{x: number, y: number}>} gunports - Gunport positions in
 *   canvas pixels, bow to stern.
 * @param {number} angle - Firing direction in radians (0 = east).
 * @param {object} [options={}]
 * @param {number} [options.power=1] - Burst scale passed to each burst.
 * @param {number} [options.stagger=5] - Extra down-range offset in pixels
 *   added per gunport, bow to stern.
 */
export function fireBroadside(system, gunports, angle, options = {}) {
  const stagger = options.stagger === undefined ? 5 : options.stagger;
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  gunports.forEach((port, index) => {
    const offset = index * stagger;
    spawnBurst(
      system,
      port.x + dirX * offset,
      port.y + dirY * offset,
      angle,
      options,
    );
  });
}

/**
 * Lay a faint, short smoke trail along the cannon arc.
 *
 * Points are the arc sampled bow-to-target (the caller already has them for
 * drawing the dashed arc). A small faint puff is dropped on every second
 * point near the muzzle half of the arc only — the trail must read as the
 * shot's wake, not as a second cloud, so it stays short, small, and shy,
 * and it is gone in under a second.
 *
 * @param {SmokeSystem} system - The system the trail belongs to.
 * @param {Array<{x: number, y: number}>} points - Arc samples, muzzle first.
 * @param {object} [options={}]
 * @param {number} [options.fraction=0.45] - How much of the arc, from the
 *   muzzle, carries trail puffs (0 to 1).
 * @param {number} [options.step=2] - Drop a puff every `step` points.
 */
export function spawnTrail(system, points, options = {}) {
  const rand = system.rand;
  if (!points || points.length < 2) return;
  const fraction = options.fraction === undefined ? 0.45 : options.fraction;
  const step = options.step || 2;
  const end = Math.max(2, Math.floor(points.length * fraction));
  for (let i = 0; i < end; i += step) {
    const point = points[i];
    const jitterX = randomRange(rand, -4, 4);
    const jitterY = randomRange(rand, -4, 4);
    const vx = system.wind.x * 0.6 + randomRange(rand, -6, 6);
    const vy = system.wind.y * 0.6 + randomRange(rand, -8, -2);
    const radius = randomRange(rand, 5, 9);
    const growth = randomRange(rand, 10, 18);
    const lifetime = randomRange(rand, TRAIL_LIFETIME_MIN, TRAIL_LIFETIME_MAX);
    const peakAlpha = randomRange(rand, 0.16, 0.28);
    const warmth = randomRange(rand, 0.1, 0.35);
    system.puffs.push(
      createPuff(rand, point.x + jitterX, point.y + jitterY, vx, vy, radius, growth, lifetime, peakAlpha, warmth, true),
    );
  }

  trimPuffs(system);
}

/**
 * Advance the whole system by `dt` seconds. Puffs move with their velocity,
 * grow, and age; dead puffs (age past lifetime) are removed. The wind is
 * already baked into each puff's velocity at birth, so stepping is a plain
 * per-puff update with no extra state — the same step sequence always lands
 * on the same cloud.
 * @param {SmokeSystem} system
 * @param {number} dt - Elapsed seconds; screenshots step a fixed 0.35 s.
 */
export function stepSmoke(system, dt) {
  if (!(dt > 0)) return;
  system.time += dt;
  const alive = [];
  for (const puff of system.puffs) {
    puff.age += dt;
    if (puff.age >= puff.lifetime) continue;
    puff.x += puff.vx * dt;
    puff.y += puff.vy * dt;
    puff.radius += puff.growth * dt;
    // Drag: the violent muzzle shove eases off, the wind drift remains.
    puff.vx += (system.wind.x - puff.vx) * 0.25 * dt;
    puff.vy += (system.wind.y - puff.vy) * 0.25 * dt;
    alive.push(puff);
  }
  system.puffs = alive;
}

/**
 * Drop the oldest puffs when the system is over its cap, so a long battle
 * can never grow unbounded. Newest puffs — the ones the eye is on — survive.
 * @param {SmokeSystem} system
 */
export function trimPuffs(system) {
  if (system.puffs.length <= system.maxPuffs) return;
  const excess = system.puffs.length - system.maxPuffs;
  system.puffs.splice(0, excess);
}

/**
 * Paint every live puff. Each puff is a radial gradient: a near-white core
 * that falls off to transparent, warmed slightly toward the sunset orange
 * at its rim so the cloud belongs to the evening sky instead of looking
 * pasted on. Faint trail puffs are painted first, then burst puffs, so the
 * bright burst always sits on top of its own wake. The context state
 * (alpha, composite) is saved and restored, so drawing smoke can never leak
 * into the HUD pass that follows.
 * @param {SmokeSystem} system
 * @param {CanvasRenderingContext2D} ctx
 */
export function drawSmoke(system, ctx) {
  if (system.puffs.length === 0) return;
  ctx.save();
  // Soft lightening blend: pale smoke over the dark sea reads brighter
  // without washing the hulls behind it to white.
  ctx.globalCompositeOperation = 'screen';
  const ordered = [...system.puffs].sort((a, b) => {
    if (a.trail !== b.trail) return a.trail ? -1 : 1;
    return a.radius - b.radius;
  });
  for (const puff of ordered) {
    const alpha = puffAlpha(puff);
    if (alpha <= 0.004) continue;
    const radius = Math.max(1, puff.radius);
    const gradient = ctx.createRadialGradient(
      puff.x, puff.y, radius * 0.08,
      puff.x, puff.y, radius,
    );
    // Warm rim: a whisper of sunset orange mixed into the grey-white.
    const warm = Math.round(232 + 23 * puff.warmth);
    const green = Math.round(228 + 12 * puff.warmth);
    const blue = Math.round(224 - 14 * puff.warmth);
    gradient.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
    gradient.addColorStop(0.55, `rgba(${warm}, ${green}, ${blue}, ${(alpha * 0.75).toFixed(3)})`);
    gradient.addColorStop(1, `rgba(${warm}, ${green}, ${blue}, 0)`);
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Build the gunport positions for one broadside of a side-view ship.
 *
 * A side-view hull shows its firing side as a short line along the hull:
 * give the muzzle line (bow gunport to stern gunport) and the number of
 * guns, and this returns the ports evenly spaced along it. The cover shot
 * fires the Kestrel's port broadside at the Red Eel, so the line runs along
 * the Kestrel's port (left, west-facing) side.
 *
 * @param {{x: number, y: number}} bow - Bow (forward) gunport position.
 * @param {{x: number, y: number}} stern - Stern (after) gunport position.
 * @param {number} guns - Number of gunports on this side.
 * @returns {Array<{x: number, y: number}>} Gunport positions, bow to stern.
 */
export function broadsideGunports(bow, stern, guns) {
  const ports = [];
  if (guns <= 1) {
    ports.push({ x: bow.x, y: bow.y });
    return ports;
  }
  for (let i = 0; i < guns; i += 1) {
    const t = i / (guns - 1);
    ports.push({
      x: bow.x + (stern.x - bow.x) * t,
      y: bow.y + (stern.y - bow.y) * t,
    });
  }
  return ports;
}

/**
 * Sample a shallow quadratic arc from a muzzle to a target, for the trail.
 * The arc sags slightly upward (a cannonball climbs, then falls), matching
 * the dashed arc the game already draws on the water.
 * @param {{x: number, y: number}} from - Muzzle position.
 * @param {{x: number, y: number}} to - Target position.
 * @param {number} [samples=24] - How many points to return.
 * @param {number} [lift=26] - How far the arc rises above the straight line.
 * @returns {Array<{x: number, y: number}>} Arc points, muzzle first.
 */
export function sampleShotArc(from, to, samples = 24, lift = 26) {
  const points = [];
  const midX = (from.x + to.x) / 2;
  const midY = (from.y + to.y) / 2 - lift;
  for (let i = 0; i < samples; i += 1) {
    const t = samples === 1 ? 0 : i / (samples - 1);
    const a = (1 - t) * (1 - t);
    const b = 2 * (1 - t) * t;
    const c = t * t;
    points.push({
      x: a * from.x + b * midX + c * to.x,
      y: a * from.y + b * midY + c * to.y,
    });
  }
  return points;
}
