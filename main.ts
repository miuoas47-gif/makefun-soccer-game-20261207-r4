// Lantern League Soccer — the entrypoint (Node 22, standard library only).
//
// The game is game/: plain static files a desktop browser loads offline
// (game/index.html and its ES modules, no library and no network request).
// This program hands it in: it copies game/ and screenshots/ from beside this
// file into the output directory and writes dossier.json with the vendored
// make.fun library (vendor/makefun-game.ts), plus a manifest.json listing
// every output file with its size and sha256.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The program is deterministic: two runs into two empty directories write
// byte-identical files, and it exits 0. It never touches the output
// directory itself (no chmod, no remove), only files inside it.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier, DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function sha256Of(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// Every regular file under dir, as paths relative to base, in sorted order.
function listFiles(dir: string, base: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listFiles(path, base));
    else if (entry.isFile()) found.push(relative(base, path));
  }
  return found.sort();
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: only text_max_bytes shapes the dossier's bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or
// one over 256 KiB; more than 993 files in game/ or 48 MiB of game files in
// all, or a path under game/ over 1000 bytes).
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
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exit(1);
  }
  throw err;
}

// manifest.json: the output's own inventory, deterministic (sorted paths,
// sizes and hashes, no timestamps), so a second run writes the same bytes.
const files = [
  ...listFiles(join(out, 'game'), out),
  ...listFiles(join(out, 'screenshots'), out),
  'dossier.json',
].sort();
const manifest = {
  title: 'Lantern League Soccer',
  competition: 'best-soccer-game-20261207-1600',
  files: files.map((name) => {
    const path = join(out, name);
    return { name, bytes: statSync(path).size, sha256: sha256Of(path) };
  }),
};
writeFileSync(join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
