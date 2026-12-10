import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// The product screenshots already live in media/ at the repository root, where
// the app's docs use them. The website needs them under its own public
// directory to serve them, so copy just the ones the pages reference instead
// of keeping a second copy in git. Runs before both dev and build.

const here = path.dirname(fileURLToPath(import.meta.url));
const from = path.resolve(here, '..', '..', 'media');
const to = path.resolve(here, '..', 'public', 'media');

// Only the shots the pages actually use. Adding one here means adding a page
// reference too, so the site never ships a screenshot nothing points at.
const SHOTS = [
  '01-board.png',
  '02-projects.png',
  '03-project-workspace.png',
  '04-task-drawer.png',
  '06-mobile-board.png',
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
