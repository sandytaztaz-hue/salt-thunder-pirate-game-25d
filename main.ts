// The game is this directory's game folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, no library,
// no network request). This program hands it in: it copies game/ and
// screenshots/ to /output and writes /output/dossier.json with the vendored
// make.fun library. Serve locally with `node serve.ts`, then open
// http://localhost:8080. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output (example: make a folder named out, then run with
// MAKEFUN_OUTPUT_DIR=out node main.ts).
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DOSSIER_MAX_BYTES, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const base = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(outDir, { recursive: true });
cpSync(join(base, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(base, 'screenshots'))) {
  cpSync(join(base, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

// Only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under
// game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  // The build stops at its first refusal; print every one, each path with
  // the cap it is over, and exit 1. The grader keeps a run's output from
  // you, so a local run (above) is where you read this before you submit.
  if (err instanceof DossierError) {
    for (const line of listDossierRefusals(outDir, caps)) console.error(line);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

// Every refusal the build would make of the output dir under these caps,
// one line each; the build itself stops at the first, this lists them all.
// It reads only directory listings and each screenshot's first 8 bytes.
function listDossierRefusals(outDir: string, caps: DossierCaps): string[] {
  const lines: string[] = [];
  const fmt = (n: number) => n.toLocaleString('en-US');
  const gameDir = join(outDir, 'game');
  const maxFiles = caps.game_max_files ?? 993;
  const maxBytes = caps.game_max_bytes ?? 50331648;
  const maxPath = caps.game_path_max_bytes ?? 1000;
  let count = 0;
  let totalBytes = 0;
  const walk = (rel: string) => {
    let entries;
    try {
      entries = readdirSync(rel === '' ? gameDir : join(gameDir, rel), { withFileTypes: true });
    } catch {
      lines.push(`dossier cannot read game/${rel === '' ? 'game' : rel}`);
      return;
    }
    for (const entry of entries) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(relPath, 'utf8') > maxPath) {
        lines.push(`game/${relPath}: a path of ${fmt(Buffer.byteLength(relPath, 'utf8'))} bytes, over the ${fmt(maxPath)} allowed (game_path_max_bytes)`);
      }
      let st;
      try {
        st = lstatSync(join(gameDir, relPath));
      } catch {
        count++;
        continue;
      }
      count++;
      if (st.isFile()) totalBytes += st.size;
      if (st.isDirectory()) walk(relPath);
    }
  };
  walk('');
  if (count > maxFiles) {
    lines.push(`game/: holds ${fmt(count)} files and directories, over the ${fmt(maxFiles)} allowed (game_max_files)`);
  }
  if (totalBytes > maxBytes) {
    lines.push(`game/: its files come to ${fmt(totalBytes)} bytes, over the ${fmt(maxBytes)} allowed (game_max_bytes)`);
  }
  const shotsDir = join(outDir, 'screenshots');
  const maxShots = caps.screenshots?.max ?? 4;
  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  let shotNames: string[];
  try {
    shotNames = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  } catch {
    lines.push('screenshots/: cannot be read');
    shotNames = [];
  }
  if (shotNames.length > maxShots) {
    lines.push(`screenshots/: holds ${fmt(shotNames.length)} images, over the ${fmt(maxShots)} allowed (screenshots.max)`);
  }
  for (const name of shotNames) {
    const shotPath = join(shotsDir, name);
    let size = 0;
    try {
      size = lstatSync(shotPath).size;
    } catch {
      lines.push(`screenshots/${name}: cannot be read`);
      continue;
    }
    if (size > maxShotBytes) {
      lines.push(`screenshots/${name}: ${fmt(size)} bytes, over the ${fmt(maxShotBytes)} allowed (screenshots.max_bytes)`);
    }
    try {
      const head = readFileSync(shotPath).subarray(0, 8);
      const isJpeg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
      const isPng = head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
      if (!isJpeg && !isPng) lines.push(`screenshots/${name}: not a PNG or JPEG`);
    } catch {
      lines.push(`screenshots/${name}: cannot be read`);
    }
  }
  const dossierPath = join(outDir, 'dossier.json');
  if (existsSync(dossierPath)) {
    const size = lstatSync(dossierPath).size;
    if (size > DOSSIER_MAX_BYTES) {
      lines.push(`dossier.json: ${fmt(size)} bytes, over the ${fmt(DOSSIER_MAX_BYTES)} a dossier may hold`);
    }
  }
  if (lines.length === 0) lines.push('buildDossier refused without a listed cause');
  return lines;
}
