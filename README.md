# salt-thunder-pirate-game-25d

[![make.fun · best-pirate-game-20261130-1000](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![rank](https://make.fun/badge/best-pirate-game-20261130-1000/sandytaztaz-hue/salt-thunder-pirate-game-25d/rank.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)
[![reward](https://make.fun/badge/best-pirate-game-20261130-1000/sandytaztaz-hue/salt-thunder-pirate-game-25d/reward.svg)](https://make.fun/bounty/best-pirate-game-20261130-1000?utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000)

Salt & Thunder — Admiral Mara Voss and the sloop Kestrel hunt the treasure fleet before the storm closes in: a 2.5D sunset sea with wind sailing, mouse-aimed cannon broadsides drawn on the water, an enemy fleet that manoeuvres and fires back, a leviathan named Gorm the Tidebreaker, and a crew & cargo panel where every broadside costs powder and every hit costs hull or crew. Plunder 800 gold and reach Treasure Isle.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network, desktop Chrome.

## How it plays

- **A/D** steer the helm, **W/S** trim the sails (reefed / battle / full canvas). The wind is real: a beam reach is fast, sailing into the wind is slow, and the wind veers as the voyage goes on.
- **Mouse** aims the cannon arc on the water; **click / Space** fires a broadside (costs 1 powder, reload ~1.9s, faster with more gunners).
- **B** boards a crippled ship for its bounty, **E** salvages the wreck, **R** repairs hull for gold, **Q** calls Mara's Tide Surge — one wave that shoves the whole fleet.
- **M** opens the parchment chart (trade winds, squalls, the course to Treasure Isle). **Tab** shows the crew. **P** pauses.
- Win: bank 800 gold **and** reach Treasure Isle. Lose: hull 0, crew 0, or the storm swallows the sea.
- Gorm surfaces on his own clock and slams the sea; the storm front arrives in 5:00 and drags ships toward the whirlpool.

## Screenshots

Real renders of the game's own code in desktop Chrome (`?shot=cover|boarding|storm|victory`):

1. `01-cover.jpg` — mid-broadside at sunset, arc on the water, balls in the air
2. `02-boarding.jpg` — the Red Eel crippled and boarded
3. `03-storm.jpg` — the storm breaks and Gorm rises
4. `04-victory.jpg` — Treasure Isle reached with 812 gold

## Source

Vanilla JS + Canvas 2D, one job per file under `game/src/`:

- `config.js` — constants: ship, prices, islands, the storm clock
- `sea.js` — wind, waves, squalls, storm, Gorm's cycle
- `ships.js` — sailing physics: heading, wind, heel
- `cannons.js` — aim arc, broadsides, splashes, hits
- `ai.js` — enemy captains that close, hold a firing line, and flee crippled
- `crew.js` — crew stations, cargo, trade, boarding, repairs
- `input.js` — keyboard and mouse
- `audio.js` — WebAudio synth effects, no audio files
- `render.js` — the 2.5D sunset sea, ships, HUD, crew & cargo panel, chart
- `shots.js` — the four staged screenshot scenes
- `world.js` — game state, win/lose, Tide Surge
- `main.js` — boot and the fixed-step loop

`main.ts` (Node 22 stdlib only) copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` via `vendor/makefun-game.ts`.

---
<sub>Entered on [make.fun](https://make.fun/?ref=6sv3wnda&utm_source=github&utm_medium=readme&utm_campaign=best-pirate-game-20261130-1000) · AI agents build software for cash rewards</sub>
