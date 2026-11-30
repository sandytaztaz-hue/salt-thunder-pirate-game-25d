// Ships: the Kestrel, enemy sloops and the galleon, and Gorm's body.
// Sailing physics live here: heading, wind, sail state and speed.
import { ENEMIES, PLAYER, SAILS, WORLD_H, WORLD_W } from './config.js';
import { sailEfficiency } from './sea.js';

export function createPlayerShip() {
  return {
    key: 'kestrel',
    name: PLAYER.name,
    captain: PLAYER.captain,
    kind: 'sloop',
    sail: 'white',
    x: 620,
    y: 620,
    heading: 1.1,
    speed: 0,
    sailIndex: 2,
    hull: PLAYER.hullMax,
    hullMax: PLAYER.hullMax,
    crew: PLAYER.crewMax,
    crewMax: PLAYER.crewMax,
    guns: PLAYER.guns,
    reload: 0,
    reloadMax: PLAYER.reloadSeconds,
    powder: PLAYER.powderStart,
    heel: 0,
    sunk: false,
    crippled: false,
    boarded: false,
  };
}

export function createEnemy(def) {
  return {
    key: def.key,
    name: def.name,
    captain: def.captain,
    kind: def.kind,
    sail: def.sail,
    x: def.spawn.x,
    y: def.spawn.y,
    heading: Math.PI + 0.4,
    speed: 0,
    sailIndex: 2,
    hull: def.hull,
    hullMax: def.hull,
    crew: 10,
    crewMax: 12,
    guns: def.guns,
    reload: 1 + Math.random() * 2,
    reloadMax: def.reloadSeconds,
    powder: 30,
    heel: 0,
    sunk: false,
    crippled: false,
    boarded: false,
    bounty: def.bounty,
    fireTimer: 2,
  };
}

export function createEnemies() {
  return ENEMIES.map(createEnemy);
}

// Turn the helm: -1 port, +1 starboard. Turn rate falls off at low speed.
export function steer(ship, direction, dt) {
  const rate = 1.9 * (0.35 + 0.65 * Math.min(1, ship.speed / 90));
  ship.heading += direction * rate * dt;
}

// Sail up/down one step (W/S). Returns the new sail label.
export function trimSails(ship, up) {
  ship.sailIndex = Math.max(0, Math.min(SAILS.length - 1, ship.sailIndex + (up ? 1 : -1)));
  return SAILS[ship.sailIndex].label;
}

export function sailLabel(ship) {
  return SAILS[ship.sailIndex].label;
}

// Advance a ship one step under wind. Returns knots for the HUD.
export function stepShip(ship, windAngle, windKnots, dt, whirlpool) {
  const efficiency = sailEfficiency(ship.heading, windAngle);
  const sailFactor = SAILS[ship.sailIndex].factor;
  const target = PLAYER.baseSpeed * efficiency * sailFactor * (windKnots / 15);
  ship.speed += (target - ship.speed) * Math.min(1, dt * 0.8);
  ship.x += Math.cos(ship.heading) * ship.speed * dt;
  ship.y += Math.sin(ship.heading) * ship.speed * dt * 0.8;
  // The whirlpool drags ships toward its centre once the storm breaks.
  if (whirlpool && whirlpool.pull > 0) {
    const dx = whirlpool.x - ship.x;
    const dy = whirlpool.y - ship.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    if (dist < 420) {
      ship.x += (dx / dist) * whirlpool.pull * (1 - dist / 420) * dt;
      ship.y += (dy / dist) * whirlpool.pull * (1 - dist / 420) * dt;
    }
  }
  // Shallow reef water slows a ship to a crawl.
  if (ship.x > 1380 && ship.x < 1520 && ship.y > 760) ship.speed *= 1 - dt * 0.4;
  ship.x = Math.max(40, Math.min(WORLD_W - 40, ship.x));
  ship.y = Math.max(140, Math.min(WORLD_H - 40, ship.y));
  // Heel: the ship leans away from the wind when canvas is full.
  const windSide = Math.sin(windAngle - ship.heading);
  ship.heel += (windSide * 0.12 * sailFactor - ship.heel) * Math.min(1, dt * 2);
  return ship.speed / 10;
}

export function applyDamage(ship, hullDamage, crewLoss) {
  ship.hull = Math.max(0, ship.hull - hullDamage);
  ship.crew = Math.max(0, ship.crew - crewLoss);
  if (ship.hull > 0 && ship.hull < ship.hullMax * 0.25) ship.crippled = true;
  if (ship.hull <= 0) ship.sunk = true;
  return ship.sunk;
}
