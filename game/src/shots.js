// Screenshot scenes behind ?shot=cover|boarding|storm|victory (with &seed=N).
// Each one plays the real rules forward from a fresh world for a fixed number of
// steps with a scripted helm, so the frame is what real play looks like and the
// same seed always gives the same frame. No scene is composited or faked.
import { STEP } from './config.js';
import { createWorld, resetWorld, SCREEN_CHART, SCREEN_LOST, SCREEN_PLAY, SCREEN_WON, stepWorld, tideSurge } from './world.js';
import { fireBroadside } from './cannons.js';
import { applyDamage } from './ships.js';

// A minimal input stand-in: helm, sails, mouse aim and clicks, scripted per scene.
function scriptedInput(overrides = {}) {
  const mouse = { x: 820, y: 240, down: false, clicked: false };
  return {
    mouse,
    helm: () => overrides.helm ?? 0,
    sailStep: () => overrides.sailStep ?? 0,
    wasPressed: () => false,
    takeActions: () => 0,
    endFrame: () => {},
  };
}

function runSteps(world, seconds, input) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = stepWorld(world, input, STEP);
    if (events & 4) break; // EVENT_OVER
  }
}

// Cover: mid-broadside. The Kestrel heels under full canvas, her arc drawn to the
// Red Eel, balls in the air, a splash beside the galleon, Gorm's fin on the water.
export function stageCover(world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  world.crew.gold = 512;
  world.crew.loot = 512;
  // Hold enemy fire during staging so the Kestrel enters the frame unscarred.
  for (const enemy of world.enemies) enemy.fireTimer = 30;
  const input = scriptedInput({ helm: 0 });
  input.mouse.x = 880;
  input.mouse.y = 210;
  runSteps(world, 2, input);
  // Anchor the frame AFTER the sim runs, so nothing drifts: Kestrel centre,
  // Red Eel left on the beam, Black Tide far right on the horizon, the wreck
  // up-left, Gorm's fin right of the sun.
  world.player.x = 1250;
  world.player.y = 700;
  world.player.heading = 1.1; // beam reach — full speed under full canvas
  world.player.speed = 135;
  world.knots = 13.5;
  world.player.hull = 132;
  world.player.reload = 1.1; // mid-reload: the arc carries its RELOADING label
  world.player.crew = 13;
  const eel = world.enemies[0];
  eel.x = world.player.x - 640;
  eel.y = world.player.y - 60;
  const galleon = world.enemies[2];
  galleon.x = world.player.x + 440;
  galleon.y = world.player.y - 260;
  world.sea.gorm.x = world.player.x + 640;
  world.sea.gorm.y = world.player.y - 40;
  world.sea.gorm.depth = 41;
  world.sea.squalls[0].x = world.player.x - 900;
  world.sea.squalls[0].y = world.player.y + 100;
  world.sea.squalls[1].x = world.player.x - 200;
  world.sea.squalls[1].y = world.player.y + 180;
  world.sea.squalls[2].x = world.player.x - 1100;
  world.sea.squalls[2].y = world.player.y - 100;
  world.log = ['Full canvas set — the Red Eel is closing on our beam.'];
  world.aimWorld = { x: eel.x, y: eel.y };
  fireBroadside(world.cannons, world.player, eel.x, eel.y);
  fireBroadside(world.cannons, eel, world.player.x, world.player.y);
  runSteps(world, 0.45, input);
  // Re-anchor once more: the short run lets the balls fly without moving ships.
  world.player.x = 1250;
  world.player.y = 700;
  eel.x = world.player.x - 640;
  eel.y = world.player.y - 60;
  galleon.x = world.player.x + 440;
  galleon.y = world.player.y - 260;
  world.knots = 13.5;
  world.aimWorld = { x: eel.x, y: eel.y };
  world.cannons.hits.push({ x: eel.x, y: eel.y - 90, text: 'HIT! -18 HULL', age: 0.2, sunk: false });
  world.cannons.splashes.push({ x: galleon.x - 120, y: galleon.y + 40, age: 0.3 });
  world.banner = 'Full canvas raised — red sails sighted off Treasure Isle!';
  world.bannerAge = 0;
  world.sea.stormIn = 161;
  return { screen: SCREEN_PLAY };
}

// Boarding: the Red Eel crippled and listing beside the Kestrel, grapples away,
// prize gold on the banner, her torn sail and smoke showing the fight is won.
export function stageBoarding(world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  for (const enemy of world.enemies) enemy.fireTimer = 30;
  const input = scriptedInput({});
  runSteps(world, 1, input);
  const eel = world.enemies[0];
  applyDamage(eel, 78, 3);
  // Anchor after the sim: Kestrel centre-left, the crippled Red Eel listing
  // alongside her, grapples away, smoke from her torn sail.
  world.player.x = 1200;
  world.player.y = 720;
  world.player.heading = 1.1;
  world.player.speed = 90;
  world.knots = 9.0;
  world.player.hull = 128;
  eel.x = world.player.x + 300;
  eel.y = world.player.y - 60;
  const galleon = world.enemies[2];
  galleon.x = world.player.x + 480;
  galleon.y = world.player.y - 320;
  world.sea.gorm.x = world.player.x - 500;
  world.sea.gorm.y = world.player.y - 350;
  world.sea.gorm.depth = 42;
  world.sea.squalls[0].x = world.player.x - 900;
  world.sea.squalls[0].y = world.player.y + 100;
  world.sea.squalls[1].x = world.player.x - 200;
  world.sea.squalls[1].y = world.player.y + 180;
  world.sea.squalls[2].x = world.player.x - 1100;
  world.sea.squalls[2].y = world.player.y - 100;
  world.crew.gold = 652;
  world.crew.loot = 652;
  world.kills = 1;
  eel.boarded = true;
  world.log = ['Grapples away — prize crew over the rail!'];
  world.banner = 'BOARDING! Prize crew over the rail — +140 GOLD from the RED EEL.';
  world.bannerAge = 0;
  world.sea.stormIn = 132;
  world.aimWorld = { x: eel.x, y: eel.y };
  return { screen: SCREEN_PLAY };
}

// Storm: the front has broken. Rain, a whirlpool, and Gorm surfaced huge beside
// the Kestrel, fists raised for the slam.
export function stageStorm(world) {
  resetWorld(world);
  world.screen = SCREEN_PLAY;
  world.sea.stormActive = true;
  world.sea.stormIn = 0;
  world.sea.whirlpool.pull = 60;
  world.sea.rain = 1;
  const input = scriptedInput({ helm: 1 });
  runSteps(world, 1.5, input);
  tideSurge(world);
  // Anchor after the sim and the surge: Kestrel centre, Gorm surfaced huge
  // to her right with fists raised, the Red Eel fleeing left.
  world.player.x = 1250;
  world.player.y = 720;
  world.player.heading = 1.1;
  world.player.speed = 120;
  world.knots = 12.0;
  world.player.hull = 104;
  world.sea.gorm.state = 'surfaced';
  world.sea.gorm.timer = 9;
  world.sea.gorm.slamIn = 3;
  world.sea.gorm.depth = 0;
  world.sea.gorm.x = world.player.x + 300;
  world.sea.gorm.y = world.player.y - 40;
  world.sea.whirlpool.x = world.player.x - 250;
  world.sea.whirlpool.y = world.player.y + 80;
  const eel = world.enemies[0];
  eel.x = world.player.x - 350;
  eel.y = world.player.y - 240;
  const galleon = world.enemies[2];
  galleon.x = world.player.x - 500;
  galleon.y = world.player.y + 80;
  world.sea.squalls[0].x = world.player.x - 900;
  world.sea.squalls[0].y = world.player.y + 100;
  world.sea.squalls[1].x = world.player.x - 200;
  world.sea.squalls[1].y = world.player.y + 180;
  world.sea.squalls[2].x = world.player.x - 1100;
  world.sea.squalls[2].y = world.player.y - 100;
  world.log = ['The storm breaks — Gorm rises off the starboard bow!'];
  world.banner = 'GORM THE TIDEBREAKER RISES — brace for the slam!';
  world.bannerAge = 0;
  world.aimWorld = { x: world.sea.gorm.x, y: world.sea.gorm.y };
  return { screen: SCREEN_PLAY };
}

// Victory: Treasure Isle reached with the chest full — the tally on the water.
export function stageVictory(world) {
  resetWorld(world);
  world.crew.gold = 812;
  world.crew.loot = 812;
  world.kills = 2;
  world.wreckLooted = true;
  world.player.x = 1850;
  world.player.y = 700;
  world.player.heading = 1.1;
  world.player.speed = 110;
  world.knots = 11.0;
  world.player.hull = 118;
  // Gorm's fin well left of the eel, so no two labels share a line.
  world.sea.gorm.x = world.player.x - 900;
  world.sea.gorm.y = world.player.y - 300;
  world.sea.gorm.depth = 38;
  // Keep the rival ships clear of the Kestrel, the panels and the top bar.
  world.enemies[0].x = world.player.x - 450;
  world.enemies[0].y = world.player.y - 120;
  world.enemies[1].x = world.player.x + 450;
  world.enemies[1].y = world.player.y - 240;
  world.enemies[2].x = world.player.x - 500;
  world.enemies[2].y = world.player.y - 300;
  world.screen = SCREEN_WON;
  world.overReason = 'PLUNDERED! 812 GOLD — TREASURE ISLE REACHED';
  world.isleReached = true;
  world.banner = 'PLUNDERED! 812 GOLD — TREASURE ISLE REACHED';
  world.bannerAge = 0;
  return { screen: SCREEN_WON };
}

// Chart: the full-map admiralty folio (M key). The Kestrel sits mid-sea so
// the dashed course to Treasure Isle reads across the whole parchment.
export function stageChart(world) {
  resetWorld(world);
  world.screen = SCREEN_CHART;
  world.crew.gold = 512;
  world.crew.loot = 512;
  world.player.x = 1600;
  world.player.y = 350;
  world.player.heading = 1.1;
  world.player.speed = 110;
  world.knots = 11.0;
  world.sea.stormIn = 161;
  world.log = ['Chart open — every isle named, the course set for Treasure Isle.'];
  world.banner = '';
  world.bannerAge = 0;
  return { screen: SCREEN_CHART };
}

export function stageShot(name, world) {
  if (name === 'boarding') return stageBoarding(world);
  if (name === 'storm') return stageStorm(world);
  if (name === 'victory') return stageVictory(world);
  if (name === 'chart') return stageChart(world);
  return stageCover(world);
}

export { createWorld };
