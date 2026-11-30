// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. Screens: title, play,
// paused, chart, won, lost.
//
// ?seed=N fixes the sea. ?shot=cover|boarding|storm|victory|chart (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_SUNK, resetWorld, SCREEN_CHART, SCREEN_LOST, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WON, stepWorld, tideSurge, tryBoard, trySalvage } from './world.js';
import { ACTION_BOARD, ACTION_CHART, ACTION_CONFIRM, ACTION_CREW, ACTION_PAUSE, ACTION_REPAIR, ACTION_SURGE, ACTION_TRADE, createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { spritesReady } from './ship-sprites.js';
import { buyGood, moveHand, repairHull, sellGood } from './crew.js';
import { createAudio } from './audio.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

// Clickable HUD zones (Buy/Sell, crew -/+): the renderer records them each frame.
function handleClickZones(input) {
  const mouse = input.mouse;
  if (!mouse.clicked) return;
  for (const zone of renderer.zones) {
    if (mouse.x >= zone.x && mouse.x <= zone.x + zone.w && mouse.y >= zone.y && mouse.y <= zone.y + zone.h) {
      if (zone.kind === 'buy') buyGood(world.crew, zone.key);
      else if (zone.kind === 'sell') sellGood(world.crew, zone.key);
      else if (zone.kind === 'station') moveHand(world.crew, zone.key, zone.delta);
      mouse.clicked = false; // a panel click is not a cannon shot
      break;
    }
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, readBest(), audio.enabled);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  // Wait for the ship sprites (local files, fast) so the first painted
  // frame already shows them; fall back after 2.5 s if a load ever stalls.
  Promise.race([spritesReady, new Promise((r) => setTimeout(r, 2500))]).then(() => requestAnimationFrame(paint));
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  window.__saltThunder = { world, input, renderer, getScreen: () => screen };
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    resetWorld(world);
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    input.endFrame();
    announce('Playing. Plunder 800 gold and reach Treasure Isle.');
  }

  function endGame() {
    if (world.screen === SCREEN_WON) {
      screen = SCREEN_WON;
      if (world.crew.gold > best) {
        best = world.crew.gold;
        saveBest(best);
      }
      audio.victory();
      announce(`Victory. ${world.crew.gold} gold plundered.`);
    } else {
      screen = SCREEN_LOST;
      announce('The Kestrel goes down.');
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_WON || screen === SCREEN_LOST)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (screen === SCREEN_CHART && actions & ACTION_CHART) {
      screen = SCREEN_PLAY;
      announce('Playing.');
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_CHART) {
      screen = SCREEN_CHART;
      announce('Chart open. Press M to close.');
    } else if (actions & ACTION_BOARD) {
      const prize = tryBoard(world);
      if (prize > 0) {
        audio.bell();
        announce(`Boarded! Prize ${prize} gold.`);
      }
    } else if (actions & ACTION_TRADE) {
      const salvaged = trySalvage(world);
      if (salvaged > 0) {
        audio.bell();
        announce(`Salvaged ${salvaged} gold from the wreck.`);
      }
    } else if (actions & ACTION_REPAIR) {
      const healed = repairHull(world.crew, world.player);
      if (healed > 0) announce(`Repaired ${healed} hull for 4 gold.`);
    } else if (actions & ACTION_SURGE) {
      if (tideSurge(world)) {
        audio.surge();
        announce('Tide Surge!');
      }
    }
    if (actions & ACTION_CREW) {
      world.banner = `Crew: ${world.crew.gunners} gunners, ${world.crew.sailors} sailors, ${world.crew.carpenters} carpenters — click -/+ in the panel.`;
      world.bannerAge = 0;
    }
    handleClickZones(input);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.time += STEP;
      return;
    }
    if (screen === SCREEN_CHART) {
      world.time += STEP;
      return;
    }
    const events = stepWorld(world, input, STEP);
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_SUNK) audio.bell();
    if (events & EVENT_OVER) endGame();
    else if (world.screen === SCREEN_WON) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_CHART) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_CHART)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      world.time += 1 / 60;
    }
    renderer.draw(world, screen, best, audio.enabled);
    input.endFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Salt and Thunder. Press Space to weigh anchor.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
