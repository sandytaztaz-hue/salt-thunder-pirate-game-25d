// The sea itself: wind, wave phase, the storm clock, the whirlpool and Gorm's
// surfacing cycle. Pure state — render.js paints it, world.js steps it.
import { GORM, STORM_SECONDS, WIND } from './config.js';

export function createSea(random) {
  // Squall circles drift slowly across the chart; hitting one costs speed.
  const squalls = [];
  for (let index = 0; index < 3; index += 1) {
    squalls.push({
      x: 500 + random() * 1800,
      y: 250 + random() * 550,
      radius: 90 + random() * 60,
      phase: random() * Math.PI * 2,
    });
  }
  return {
    windAngle: WIND.angle,
    windKnots: WIND.knots,
    time: 0,
    stormIn: STORM_SECONDS,
    stormActive: false,
    whirlpool: { x: 1300, y: 500, radius: 70, pull: 0 },
    squalls,
    gorm: {
      state: 'deep', // deep -> rising -> surfaced -> slamming -> deep
      timer: 14,
      depth: 41,
      x: 1500,
      y: 480,
      slamIn: GORM.slamSeconds,
    },
    rain: 0,
  };
}

// Point of sail: 1.0 on a beam reach, 0.25 dead into the wind, 0.8 running.
export function sailEfficiency(heading, windAngle) {
  let diff = Math.abs(heading - windAngle);
  while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
  if (diff < 0.5) return 0.25;
  if (diff < 1.2) return 0.85;
  if (diff < 2.2) return 1.0;
  return 0.8;
}

export function stepSea(sea, dt) {
  sea.time += dt;
  if (!sea.stormActive) {
    sea.stormIn -= dt;
    if (sea.stormIn <= 0) {
      sea.stormActive = true;
      sea.whirlpool.pull = 60;
      sea.rain = 1;
    }
  }
  // Wind veers slowly, a few degrees a minute, so the player must re-trim.
  sea.windAngle += Math.sin(sea.time * 0.05) * 0.0004;
  for (const squall of sea.squalls) {
    squall.x += Math.cos(sea.time * 0.1 + squall.phase) * 4 * dt;
    squall.y += Math.sin(sea.time * 0.07 + squall.phase) * 3 * dt;
  }
  // Gorm's cycle: deep, then rising, then a slam, then back down.
  const gorm = sea.gorm;
  gorm.timer -= dt;
  if (gorm.state === 'deep' && gorm.timer <= 0) {
    gorm.state = 'rising';
    gorm.timer = 2.5;
  } else if (gorm.state === 'rising' && gorm.timer <= 0) {
    gorm.state = 'surfaced';
    gorm.timer = GORM.slamSeconds;
    gorm.slamIn = GORM.slamSeconds;
  } else if (gorm.state === 'surfaced') {
    gorm.slamIn -= dt;
    if (gorm.slamIn <= 0) {
      gorm.state = 'slamming';
      gorm.timer = 1.2;
    }
  } else if (gorm.state === 'slamming' && gorm.timer <= 0) {
    gorm.state = 'deep';
    gorm.timer = 16;
    gorm.depth = 30 + Math.floor(Math.random() * 25);
  }
  if (gorm.state === 'rising') gorm.depth = Math.max(0, gorm.depth - dt * 18);
  if (gorm.state === 'deep') gorm.depth = Math.min(48, gorm.depth + dt * 2);
}

export function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}
