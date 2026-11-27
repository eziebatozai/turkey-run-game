import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const targetDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: {
    max: 4,
    max_bytes: 262144,
  },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
} as const;

const gameSrc = join(repoRoot, 'game');
if (!existsSync(join(gameSrc, 'index.html'))) {
  throw new Error(`Missing required game entrypoint: ${join(gameSrc, 'index.html')}`);
}

mkdirSync(targetDir, { recursive: true });

const gameDest = join(targetDir, 'game');
rmSync(gameDest, { recursive: true, force: true });
cpSync(gameSrc, gameDest, { recursive: true });

const screenshotsDest = join(targetDir, 'screenshots');
rmSync(screenshotsDest, { recursive: true, force: true });
mkdirSync(screenshotsDest, { recursive: true });
const screenshotsSrc = join(repoRoot, 'screenshots');
if (existsSync(screenshotsSrc)) {
  cpSync(screenshotsSrc, screenshotsDest, { recursive: true });
}

const dossierBytes = buildDossier(targetDir, DOSSIER_CAPS);
writeFileSync(join(targetDir, 'dossier.json'), dossierBytes);
