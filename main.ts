// DRIFTBANK GP — grader entrypoint (Node 22, standard library only, no build step).
// The game is the static site in game/ (open game/index.html in a desktop browser, fully
// offline: plain script tags, canvas engine written for this entry, no network requests).
// This program hands it in: it copies game/ and screenshots/ from beside this file into
// the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json there with buildDossier from the vendored make.fun library, using the
// bounty's caps so a local run refuses exactly what the scorer would refuse.
//
//   mkdir -p /tmp/out && MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`DRIFTBANK GP: dossier.json written (${dossier.length} bytes) to ${out}`);
} catch (err) {
  console.error(`DRIFTBANK GP: no dossier.json written: ${(err as Error).message}`);
  process.exitCode = 1;
}
