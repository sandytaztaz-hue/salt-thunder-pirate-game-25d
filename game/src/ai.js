// Enemy captains: they manoeuvre, close the distance, and fire back.
// A crippled ship tries to run; a healthy one holds a firing line off the Kestrel.
import { steer } from './ships.js';
import { fireBroadside } from './cannons.js';

function angleTo(from, to) {
  return Math.atan2(to.y - from.y, to.x - from.x);
}

function turnToward(ship, targetAngle, dt) {
  let diff = targetAngle - ship.heading;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  steer(ship, diff > 0.05 ? 1 : diff < -0.05 ? -1 : 0, dt);
}

// One enemy step. Returns 'fired' when it looses a broadside at the player.
export function stepEnemy(enemy, player, cannons, dt) {
  if (enemy.sunk || enemy.boarded) return null;
  const dist = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const toPlayer = angleTo(enemy, player);
  if (enemy.crippled) {
    // Run for the edge of the chart, away from the Kestrel.
    turnToward(enemy, toPlayer + Math.PI, dt);
  } else if (dist > 520) {
    // Close the distance, sailing a beam reach where the wind is kind.
    turnToward(enemy, toPlayer, dt);
  } else if (dist < 240) {
    // Too close: fall off and open the range for a broadside.
    turnToward(enemy, toPlayer + Math.PI * 0.6, dt);
  } else {
    // Hold the firing line: keep the player on the beam, guns to bear.
    const beam = toPlayer + Math.PI / 2;
    turnToward(enemy, beam, dt);
  }
  enemy.fireTimer -= dt;
  if (enemy.fireTimer <= 0 && dist < 640 && !player.sunk) {
    enemy.fireTimer = enemy.reloadMax + 0.5 + Math.random();
    // Enemy gunners are worse shots than Mara's: their aim scatters.
    const aimX = player.x + (Math.random() - 0.5) * 300;
    const aimY = player.y + (Math.random() - 0.5) * 220;
    const fired = fireBroadside(cannons, enemy, aimX, aimY);
    if (fired > 0) return 'fired';
  }
  return null;
}

// Gorm picks a new surfacing spot near the player when he dives.
export function gormResurface(gorm, player, random) {
  gorm.x = Math.max(200, Math.min(2400, player.x + (random() - 0.5) * 700));
  gorm.y = Math.max(220, Math.min(900, player.y + (random() - 0.5) * 300));
}
