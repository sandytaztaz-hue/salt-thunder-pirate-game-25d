// The world: one state object, one fixed step. Title, play, paused, chart, won, lost.
// Win: 800 gold banked AND the Kestrel reaches Treasure Isle. Lose: hull or crew hits 0.
import { GOAL_GOLD, ISLANDS, STEP, STORM_SECONDS } from './config.js';
import { createRandom } from './random.js';
import { createSea, stepSea } from './sea.js';
import { createEnemies, createPlayerShip, sailLabel, stepShip, trimSails } from './ships.js';
import { boardShip, createCrew, reloadSeconds, repairHull, repairRate, sailBonus, speedPenalty } from './crew.js';
import { createCannons, fireBroadside, stepCannons } from './cannons.js';
import { gormResurface, stepEnemy } from './ai.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CHART = 'chart';
export const SCREEN_WON = 'won';
export const SCREEN_LOST = 'lost';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_SUNK = 2;
export const EVENT_OVER = 4;
export const EVENT_GORM_SLAM = 8;

export function createWorld(random) {
  const sea = createSea(random);
  const player = createPlayerShip();
  const enemies = createEnemies();
  const crew = createCrew();
  const cannons = createCannons();
  return {
    random,
    sea,
    player,
    enemies,
    crew,
    cannons,
    time: 0,
    screen: SCREEN_TITLE,
    banner: 'Full canvas raised — red sails sighted off Treasure Isle!',
    bannerAge: 0,
    surge: { ready: true, cooldown: 0 },
    wreckLooted: false,
    isleReached: false,
    kills: 0,
    log: ['Weigh anchor at Saltquay — the fleet is out there.'],
    overReason: '',
    knots: 0,
    aimWorld: { x: player.x + 260, y: player.y - 60 },
  };
}

export function resetWorld(world) {
  const fresh = createWorld(world.random);
  Object.assign(world, fresh);
}

function addLog(world, text) {
  world.log.unshift(text);
  if (world.log.length > 4) world.log.pop();
}

function nearestEnemy(world, maxDist) {
  let best = null;
  let bestDist = maxDist;
  for (const enemy of world.enemies) {
    if (enemy.sunk || enemy.boarded) continue;
    const d = Math.hypot(enemy.x - world.player.x, enemy.y - world.player.y);
    if (d < bestDist) {
      bestDist = d;
      best = enemy;
    }
  }
  return best ? { enemy: best, dist: bestDist } : null;
}

function nearestIsle(world, key) {
  const isle = ISLANDS.find((entry) => entry.key === key);
  const d = Math.hypot(isle.x - world.player.x, isle.y - world.player.y);
  return { isle, dist: d };
}

// Mara's Tide Surge: one wave that lifts the Kestrel, shoves every enemy and
// smashes hulls. Thirty seconds to call it again.
export function tideSurge(world) {
  if (!world.surge.ready) return false;
  world.surge.ready = false;
  world.surge.cooldown = 30;
  const player = world.player;
  player.x += Math.cos(player.heading) * 120;
  player.y += Math.sin(player.heading) * 90;
  for (const enemy of world.enemies) {
    if (enemy.sunk) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    enemy.x += (dx / d) * 150;
    enemy.y += (dy / d) * 110;
    enemy.hull = Math.max(1, enemy.hull - 18);
    if (enemy.hull < enemy.hullMax * 0.25) enemy.crippled = true;
  }
  world.banner = 'TIDE SURGE! Mara calls the wave — the sea itself answers.';
  world.bannerAge = 0;
  addLog(world, 'Tide Surge called — the wave shoves the whole fleet.');
  return true;
}

export function tryBoard(world) {
  const near = nearestEnemy(world, 170);
  if (!near || !near.enemy.crippled) return 0;
  const prize = boardShip(world.crew, near.enemy);
  world.kills += 1;
  world.banner = `BOARDING! Prize crew over the rail — +${prize} GOLD from the ${near.enemy.name}.`;
  world.bannerAge = 0;
  addLog(world, `Boarded the ${near.enemy.name} — prize ${prize} gold.`);
  return prize;
}

export function trySalvage(world) {
  if (world.wreckLooted) return 0;
  const wreck = nearestIsle(world, 'wreck');
  if (wreck.dist > 160) return 0;
  world.wreckLooted = true;
  world.crew.gold += 120;
  world.crew.loot = Math.max(world.crew.loot, world.crew.gold);
  world.banner = 'WRECK SALVAGED! Divers raise 120 gold from the Meridian.';
  world.bannerAge = 0;
  addLog(world, 'Salvaged the wreck — 120 gold raised.');
  return 120;
}

export function stepWorld(world, input, dt) {
  const player = world.player;
  const sea = world.sea;
  let events = EVENT_NONE;

  world.time += dt;
  world.bannerAge += dt;
  if (world.surge.cooldown > 0) {
    world.surge.cooldown -= dt;
    if (world.surge.cooldown <= 0) world.surge.ready = true;
  }

  // Helm and sails from the keyboard.
  const helm = input.helm();
  if (helm !== 0) player.heading += helm * 1.9 * (0.35 + 0.65 * Math.min(1, player.speed / 90)) * dt;
  const sailStep = input.sailStep();
  if (sailStep !== 0) {
    const label = trimSails(player, sailStep > 0);
    world.banner = `Sails: ${label} — ${sailLabel(player)} set.`;
    world.bannerAge = 0;
  }

  // Mouse aim: the arc follows the cursor on the water.
  const aim = input.mouse;
  world.aimWorld = { x: player.x + (aim.x - 640) * 1.6, y: player.y + (aim.y - 300) * 1.6 };

  stepSea(sea, dt);

  // Gorm's slam lands on the Kestrel when he is surfaced beside her.
  if (sea.gorm.state === 'slamming' && sea.gorm.timer > 0.9) {
    const d = Math.hypot(sea.gorm.x - player.x, sea.gorm.y - player.y);
    if (d < 320) {
      player.hull = Math.max(0, player.hull - 22 * dt * 3);
      player.crew = Math.max(0, player.crew - 0);
      events |= EVENT_GORM_SLAM;
      world.banner = 'GORM SLAMS THE SEA! Brace — hull taking damage!';
      world.bannerAge = 0;
    }
  }
  if (sea.gorm.state === 'deep' && sea.gorm.timer <= 0.01) {
    gormResurface(sea.gorm, player, world.random);
  }

  // Player sailing: wind, sails, crew, cargo.
  player.reload = Math.max(0, player.reload - dt);
  const knots = stepShip(player, sea.windAngle, sea.windKnots, dt, sea.whirlpool);
  world.knots = knots * sailBonus(world.crew) * speedPenalty(world.crew);

  // Carpenters knit hull slowly while the ship sails.
  if (player.hull > 0 && player.hull < player.hullMax) {
    player.hull = Math.min(player.hullMax, player.hull + repairRate(world.crew) * dt);
  }

  // Enemies manoeuvre and fire back.
  const ships = [player, ...world.enemies];
  for (const enemy of world.enemies) {
    if (enemy.sunk || enemy.boarded) continue;
    enemy.reload = Math.max(0, enemy.reload - dt);
    const fired = stepEnemy(enemy, player, world.cannons, dt);
    if (fired === 'fired') addLog(world, `${enemy.name} fires a broadside!`);
    stepShip(enemy, sea.windAngle, sea.windKnots, dt, sea.whirlpool);
  }

  // Cannonballs fly; hits land on ships.
  stepCannons(world.cannons, ships, dt, (ball, hitShip, sunk) => {
    if (hitShip === player) {
      events |= EVENT_HIT;
      world.banner = `HIT! The ${world.enemies.find((e) => e.key === ball.from)?.name ?? 'enemy'} lands -${ball.damage} hull.`;
      world.bannerAge = 0;
    } else if (sunk) {
      world.kills += 1;
      world.crew.prizesSunk += 1;
      world.crew.gold += hitShip.bounty;
      world.crew.loot = Math.max(world.crew.loot, world.crew.gold);
      world.banner = `${hitShip.name} SUNK! Prize ${hitShip.bounty} gold — ${world.crew.gold} in the chest.`;
      world.bannerAge = 0;
      addLog(world, `${hitShip.name} sunk — ${hitShip.bounty} gold.`);
      events |= EVENT_SUNK;
    }
  });

  // Fire on click / Space when the guns bear.
  if ((input.mouse.clicked || input.wasPressed('Space')) && player.reload <= 0 && player.powder > 0) {
    const fired = fireBroadside(world.cannons, player, world.aimWorld.x, world.aimWorld.y);
    if (fired > 0) {
      player.reload = reloadSeconds(world.crew, player.reloadMax);
    }
  }

  // Treasure Isle: reaching it with the gold wins the voyage.
  const isle = nearestIsle(world, 'isle');
  if (isle.dist < 170) {
    world.isleReached = true;
    if (world.crew.gold >= GOAL_GOLD) {
      world.screen = SCREEN_WON;
      world.overReason = `PLUNDERED! ${world.crew.gold} GOLD — TREASURE ISLE REACHED`;
      return EVENT_OVER;
    }
    if (world.bannerAge > 6) {
      world.banner = `Treasure Isle! ${GOAL_GOLD - world.crew.gold} gold short of the prize — keep hunting.`;
      world.bannerAge = 0;
    }
  }

  // Lose states.
  if (player.hull <= 0 || player.crew <= 0) {
    player.sunk = true;
    world.screen = SCREEN_LOST;
    world.overReason = player.crew <= 0 ? 'THE CREW IS SPENT — THE KESTREL GOES DOWN' : 'THE KESTREL GOES DOWN — HULL SHATTERED';
    return EVENT_OVER;
  }
  // The storm swallowing the sea ends the voyage in defeat.
  if (sea.stormActive && sea.time > STORM_SECONDS + 120) {
    world.screen = SCREEN_LOST;
    world.overReason = 'THE STORM TOOK THE SEA — TOO LATE FOR THE PRIZE';
    return EVENT_OVER;
  }
  return events;
}

export { repairHull };
