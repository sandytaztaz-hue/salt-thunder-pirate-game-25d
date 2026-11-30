// Salt & Thunder — entrypoint (Node 22, standard library only).
//
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library, no
// network request). This program hands it in: it copies game/ and
// screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the others refuse
// an entry the scorer would refuse (more than 4 screenshots or one over 256 KiB;
// more than 993 files in game/ or 48 MiB of game files in all, or a path under
// game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from you,
  // so a local run (above) is where you read this before you submit.
  for (const line of dossierRefusals(out, caps)) console.error(line);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of the output dir under these caps,
// one line each. buildDossier itself stops at the first; this lists them all.
// It reads only directory listings and each screenshot's first 8 bytes.
function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');
  let files = 0;
  let bytes = 0;
  const walk = (path: string, rel: string) => {
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${rel || 'game'} cannot be read`);
      return;
    }
    for (const entry of entries) {
      const child = join(path, entry.name);
      const childRel = rel ? `${rel}/${entry.name}` : entry.name;
      if (childRel.length > caps.game_path_max_bytes) {
        found.push(`dossier cap: game/${childRel} path ${childRel.length} bytes over ${n(caps.game_path_max_bytes)}`);
      }
      if (entry.isDirectory()) walk(child, childRel);
      else {
        files += 1;
        try {
          bytes += lstatSync(child).size;
        } catch { /* unreadable file: the walk already counts it */ }
      }
    }
  };
  walk(gameDir, '');
  if (files > caps.game_max_files) found.push(`dossier cap: game has ${n(files)} files over ${n(caps.game_max_files)}`);
  if (bytes > caps.game_max_bytes) found.push(`dossier cap: game is ${n(bytes)} bytes over ${n(caps.game_max_bytes)}`);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots cannot be read');
  }
  if (shots.length > caps.screenshots.max) found.push(`dossier cap: ${shots.length} screenshots over ${caps.screenshots.max}`);
  for (const name of shots) {
    const file = join(shotsDir, name);
    try {
      const size = lstatSync(file).size;
      if (size > caps.screenshots.max_bytes) found.push(`dossier cap: screenshots/${name} ${n(size)} bytes over ${n(caps.screenshots.max_bytes)}`);
      const head = readFileSync(file).subarray(0, 8);
      const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      if (!isJpeg && !isPng) found.push(`dossier: screenshots/${name} is not a PNG or JPEG`);
    } catch {
      found.push(`dossier: screenshots/${name} cannot be read`);
    }
  }
  try {
    const dossier = join(dir, 'dossier.json');
    if (existsSync(dossier) && lstatSync(dossier).size > DOSSIER_MAX_BYTES) {
      found.push(`dossier cap: dossier.json over ${n(DOSSIER_MAX_BYTES)} bytes`);
    }
  } catch { /* no dossier yet */ }
  return found.length > 0 ? found : ['dossier: buildDossier refused without a listed cause'];
}
