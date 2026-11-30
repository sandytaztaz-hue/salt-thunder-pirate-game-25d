// Crew and cargo: the numbers that make broadsides cost something.
// Gunners set reload speed, sailors set sail speed, carpenters repair hull over time.
// Cargo is bought and sold at ports; boarding a crippled ship pays its bounty.
import { GOODS } from './config.js';

export function createCrew() {
  return {
    gunners: 5,
    sailors: 5,
    carpenters: 2,
    hands: 12,
    cargo: GOODS.map((good) => ({ key: good.key, label: good.label, units: good.hold, price: good.base })),
    gold: 512,
    treasury: 512,
    prizesSunk: 0,
    loot: 512,
  };
}

export function crewTotal(crew) {
  return crew.gunners + crew.sailors + crew.carpenters;
}

// Reload time shrinks with gunners on the guns; sail speed grows with sailors;
// carpenters knit hull back at 1.4 hull per second per carpenter pair.
export function reloadSeconds(crew, base) {
  return Math.max(0.9, base - crew.gunners * 0.12);
}

export function sailBonus(crew) {
  return 1 + crew.sailors * 0.02;
}

export function repairRate(crew) {
  return crew.carpenters * 0.7;
}

export function cargoWeight(crew) {
  return crew.cargo.reduce((sum, item) => sum + item.units, 0);
}

export function speedPenalty(crew) {
  return Math.max(0.82, 1 - cargoWeight(crew) * 0.004);
}

// Move one hand between stations. Returns true when the move happened.
export function moveHand(crew, station, delta) {
  const total = crewTotal(crew);
  if (delta > 0 && total >= crew.hands) return false;
  if (delta < 0 && crew[station] <= 0) return false;
  crew[station] += delta;
  return true;
}

export function buyGood(crew, key) {
  const item = crew.cargo.find((entry) => entry.key === key);
  if (!item || crew.gold < item.price) return false;
  crew.gold -= item.price;
  item.units += 1;
  return true;
}

export function sellGood(crew, key) {
  const item = crew.cargo.find((entry) => entry.key === key);
  if (!item || item.units <= 0) return false;
  crew.gold += item.price;
  item.units -= 1;
  crew.loot = Math.max(crew.loot, crew.gold);
  return true;
}

// Boarding pays the enemy's bounty and frees a hand to join the prize crew.
export function boardShip(crew, enemy) {
  if (enemy.boarded || !enemy.crippled) return 0;
  enemy.boarded = true;
  crew.gold += enemy.bounty;
  crew.loot = Math.max(crew.loot, crew.gold);
  crew.prizesSunk += 1;
  return enemy.bounty;
}

// Repairs cost 4 gold per 10 hull and need a carpenter aboard.
export function repairHull(crew, ship) {
  if (crew.carpenters <= 0 || crew.gold < 4 || ship.hull >= ship.hullMax) return 0;
  const healed = Math.min(10, ship.hullMax - ship.hull);
  crew.gold -= 4;
  ship.hull += healed;
  return healed;
}
