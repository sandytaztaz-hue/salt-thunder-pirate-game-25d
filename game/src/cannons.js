// Cannons: the aim arc on the water, broadsides, flying shot, splashes and hits.
// The arc is a dashed parabola from the firing ship to the aim point, drawn on the
// water so the player can read the shot before firing.
import { applyDamage } from './ships.js';

export function createCannons() {
  return {
    balls: [], // {x, y, tx, ty, t, from, target, damage}
    splashes: [], // {x, y, age}
    hits: [], // {x, y, text, age} floating damage numbers
    aim: { x: 0, y: 0, active: false },
    reload: 0,
  };
}

// Parabola points from a ship to an aim point, in world units. The arc's height
// reads as range: a far aim lofts the shot high over the water.
export function arcPoints(fromX, fromY, toX, toY, steps = 24) {
  const points = [];
  const dist = Math.hypot(toX - fromX, toY - fromY);
  const lift = Math.min(180, dist * 0.28);
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({
      x: fromX + (toX - fromX) * t,
      y: fromY + (toY - fromY) * t - Math.sin(t * Math.PI) * lift,
      t,
    });
  }
  return points;
}

export function canFire(ship) {
  return ship.reload <= 0 && ship.powder > 0 && !ship.sunk;
}

// Fire a broadside at a world point. Each gun lofts one ball along the arc; the
// spread means a close, well-aimed shot lands most of its balls.
export function fireBroadside(cannons, ship, targetX, targetY) {
  if (!canFire(ship)) return 0;
  ship.reload = ship.reloadMax;
  ship.powder -= 1;
  const dist = Math.hypot(targetX - ship.x, targetY - ship.y);
  const spread = 26 + dist * 0.05;
  let fired = 0;
  for (let g = 0; g < ship.guns; g += 1) {
    const jitter = (g - (ship.guns - 1) / 2) * spread * 0.35;
    const tx = targetX + jitter;
    const ty = targetY + (g % 2 === 0 ? jitter * 0.4 : -jitter * 0.4);
    cannons.balls.push({
      x: ship.x,
      y: ship.y,
      tx,
      ty,
      t: 0,
      flight: 0.55 + dist / 900,
      from: ship.key,
      damage: ship.key === 'kestrel' ? 14 + Math.floor(Math.random() * 8) : 10 + Math.floor(Math.random() * 6),
    });
    fired += 1;
  }
  return fired;
}

export function stepCannons(cannons, ships, dt, onHit) {
  for (const ball of cannons.balls) ball.t += dt / ball.flight;
  const landed = [];
  for (const ball of cannons.balls) {
    if (ball.t < 1) continue;
    landed.push(ball);
    let hitShip = null;
    for (const ship of ships) {
      if (ship.key === ball.from || ship.sunk) continue;
      const d = Math.hypot(ship.x - ball.tx, ship.y - ball.ty);
      if (d < 70) {
        hitShip = ship;
        break;
      }
    }
    if (hitShip) {
      const crewLoss = Math.random() < 0.35 ? 1 : 0;
      const sunk = applyDamage(hitShip, ball.damage, crewLoss);
      cannons.hits.push({
        x: hitShip.x,
        y: hitShip.y - 90,
        text: `HIT! -${ball.damage} HULL`,
        age: 0,
        sunk,
      });
      if (onHit) onHit(ball, hitShip, sunk);
    } else {
      cannons.splashes.push({ x: ball.tx, y: ball.ty, age: 0 });
    }
  }
  cannons.balls = cannons.balls.filter((ball) => ball.t < 1);
  for (const splash of cannons.splashes) splash.age += dt;
  cannons.splashes = cannons.splashes.filter((splash) => splash.age < 0.9);
  for (const hit of cannons.hits) hit.age += dt;
  cannons.hits = cannons.hits.filter((hit) => hit.age < 1.4);
}
