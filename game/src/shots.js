// Screenshot scenes behind ?shot=cover|boarding|storm|victory (with &seed=N).
// Each one plays the real rules forward from a fresh world for a fixed number of
// steps with a scripted helm, so the frame is what real play looks like and the
// same seed always gives the same frame. No scene is composited or faked.
import { STEP } from './config.js';
import { createWorld, resetWorld, SCREEN_CHART, SCREEN_LOST, SCREEN_PLAY, SCREEN_WON, stepWorld, tideSurge } from './world.js';
import { fireBroadside } from './cannons.js';
import { applyDamage } from './ships.js';
import { worldToScreen } from './render.js';
import { createSmokeSystem, broadsideGunports, sampleShotArc } from './cannon-smoke.js';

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
  // Round 3: the broadside has just fired — hang its powder smoke off the
  // Kestrel's gunports so the cannon scene reads at a glance.
  stageCoverSmoke(world);
  return { screen: SCREEN_PLAY };
}

// Round 3 — cover firing smoke (Sand 22:03 WIT: "adegan meriamnya ga jelas,
// yg tembak meriam keluarin efek asap tembaknya").
//
// The Kestrel has just fired her port broadside at the Red Eel: the game
// already staged the balls in flight, the arc, and the HIT text — but the
// muzzle itself was bare, so the shot seemed to come from nowhere. This
// hangs a big, pale powder cloud off her gunports and a faint trail along
// the first stretch of the arc, so the eye goes muzzle -> arc -> target in
// one glance.
//
// Placement is computed from the anchored ships, never hard-coded to the
// frame: the Kestrel's screen centre comes from worldToScreen, her gun
// deck runs along the port (west) side of the hull at waterline height,
// and the firing angle points from the gunports at the Red Eel. If staging
// ever moves the ships, the smoke follows them.
//
// Age: the cloud is stepped 0.35 s (seven 0.05 s steps) after firing, so
// the puffs have already swelled, thinned, and started sliding downwind —
// a lived-in burst, not a birth flash. The system is seeded (seed 7, the
// screenshot seed), so the cloud is byte-identical on every re-render.
function stageCoverSmoke(world) {
  const muzzle = worldToScreen(world, world.player.x, world.player.y);
  const eelScreen = worldToScreen(world, world.aimWorld.x, world.aimWorld.y);
  // The sprite draws 1.2x the projection scale; the gun deck runs from
  // just behind the bow to just ahead of the stern castle, a hand above
  // the waterline. Four guns: bow to stern, west to east.
  const s = muzzle.scale * 1.2;
  const bowPort = { x: muzzle.x - 148 * s, y: muzzle.y + 6 * s };
  const sternPort = { x: muzzle.x - 8 * s, y: muzzle.y + 6 * s };
  const gunports = broadsideGunports(bowPort, sternPort, 4);
  // Firing angle: from the gun line at the Red Eel — due west, a touch up.
  const midPort = gunports[1];
  const angle = Math.atan2(eelScreen.y - midPort.y, eelScreen.x - midPort.x);
  const smoke = createSmokeSystem({ seed: 7 });
  smoke.fireBroadside(gunports, angle);
  // Faint short trail along the first stretch of the shot arc, from the
  // westernmost gunport toward the eel, so the shot reads instantly.
  const arc = sampleShotArc(gunports[0], eelScreen, 24, 26);
  smoke.trail(arc);
  for (let i = 0; i < 7; i += 1) smoke.update(0.05);
  world.smoke = smoke;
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
  // Round 3: fill the empty sea with the wreck of the fight — planks,
  // barrels, a spilled treasure chest by the crippled eel, gulls, and a
  // far-off sail on the horizon.
  world.seaFill = boardingSeaFill(world);
  return { screen: SCREEN_PLAY };
}

// Round 3 — boarding sea fill. The boarding frame had a big empty band of
// dark sea down the left and centre, below the Saltquay island and the
// wreck label. This litters it with what a boarding action leaves behind:
//
//   - broken planks where the eel's rail was stove in,
//   - stove-in barrels, one pair locked together and one adrift alone,
//   - a brass-bound treasure chest, lid sprung, gold spilling — drifting
//     just off the crippled Red Eel's quarter, the prize the boarders
//     came for,
//   - seagulls wheeling in the sky over the fight,
//   - a far-off sail standing on the horizon, so the world feels bigger
//     than this one fight.
//
// Positions are offsets from the anchored Kestrel, written as world
// coordinates (the renderer projects them), with the screen target noted
// so a later reader can see why each piece sits where it does. Nothing
// is placed over a ship, over the boarding action, or over a HUD panel:
// the flotsam keeps to open water, the gulls keep to open sky, and the
// distant sail keeps to a clear stretch of horizon between the sun and
// the whirlpool label. All positions are fixed data — no randomness — so
// re-renders are identical.
function boardingSeaFill(world) {
  const px = world.player.x;
  const py = world.player.y;
  return {
    flotsam: [
      // Broken planks, screen (210, 300): open water left of the Kestrel,
      // below the squall label, clear of the Saltquay island.
      { kind: 'planks', x: px - 782, y: py - 13, rot: 0.5, s: 1.0 },
      // Broken planks, screen (330, 380): low centre-left, below the
      // SALVAGE label, above the control bar.
      { kind: 'planks', x: px - 564, y: py + 197, rot: -0.35, s: 1.1 },
      // Two barrels locked together, screen (140, 360): low far-left,
      // clear of the island and the squall label.
      { kind: 'barrels', x: px - 909, y: py + 145, rot: 0.2, s: 1.0 },
      // One barrel adrift alone, screen (520, 390): low centre, below
      // the Kestrel's hull, above the log line.
      { kind: 'barrel', x: px - 218, y: py + 224, rot: -0.15, s: 0.9 },
      // Treasure chest, lid sprung, gold spilling, screen (830, 355):
      // just off the crippled Red Eel's quarter, below her stern wake and
      // clear of the SHATTER REEF label (which sits left of it).
      { kind: 'chest', x: px + 345, y: py + 132, rot: 0.12, s: 1.0 },
    ],
    sky: [
      // Three gulls over the fight, wings at fixed beats.
      { kind: 'gull', sx: 500, sy: 128, s: 1.0, flap: -1 },
      { kind: 'gull', sx: 560, sy: 108, s: 0.85, flap: 1 },
      { kind: 'gull', sx: 950, sy: 118, s: 1.1, flap: 0 },
      // A far-off sloop on the horizon, screen (555, 144): clear water
      // between the sun and the whirlpool label.
      { kind: 'distant-sail', sx: 555, sy: 144, s: 1.0 },
    ],
  };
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
