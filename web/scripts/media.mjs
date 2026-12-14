import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Copy the real Axis 2.0 product screenshots from media/ at repo root into
// web/public/media so both dev and build serve crisp light, dark, and mobile shots.

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, '..', '..', 'media');
const to = path.resolve(here, '..', 'public', 'media');

const SHOTS = [
  '01-board.png',
  '01-board-dark.png',
  '02-projects.png',
  '02-projects-dark.png',
  '03-project-workspace.png',
  '03-project-workspace-dark.png',
  '04-today-light.png',
  '04-today-dark.png',
  '06-mobile-board.png',
  '06-mobile-board-dark.png',
];

fs.mkdirSync(to, { recursive: true });
let copied = 0;
for (const name of SHOTS) {
  const src = path.join(from, name);
  if (!fs.existsSync(src)) throw new Error(`media: ${name} is missing from media/ at the repository root`);
  fs.copyFileSync(src, path.join(to, name));
  copied += 1;
}
console.log(`Copied ${copied} screenshots from media/ into web/public/media`);
