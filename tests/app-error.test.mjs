// The recovery screen for a render that throws.
//
// What this proves, exactly: the screen a person would see says the right
// thing, offers Try again and Reload, offers nothing that deletes their work,
// and never prints the raw error. What it does NOT prove: that a real render
// crash is routed into this screen. No render failure could be produced from
// outside the bundle (four attempts, recorded in the component's header), so
// that end-to-end link stays unproven and is labelled as such.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
import { renderToString } from 'react-dom/server';

const src = readFileSync(new URL('../src/components/AppError.tsx', import.meta.url), 'utf8');

async function loadComponent() {
  const out = transformSync(src.replace('../copy.mjs', new URL('../src/copy.mjs', import.meta.url).href), { loader: 'tsx', format: 'esm', jsx: 'automatic', target: 'node18' });
  // Inside node_modules so the transformed file can resolve react the same
  // way the app does, and so nothing temporary ever lands in the repo.
  const dir = new URL('../node_modules/.cache/axis-app-error/', import.meta.url);
  mkdirSync(dir, { recursive: true });
  const file = path.join(dir.pathname, 'AppError.mjs');
  writeFileSync(file, out.code);
  return (await import(file)).AppError;
}

// The fallback, as the component draws it when it has caught something.
async function renderFallback(loadError) {
  const AppError = await loadComponent();
  const instance = new AppError({ children: null });
  instance.state = { failed: true };
  if (loadError) instance.componentDidCatch(loadError, { componentStack: '' });
  return renderToString(instance.render());
}

test('the recovery screen says the work is safe and offers a way back', async () => {
  const html = await renderFallback();
  assert.match(html, /This screen could not be drawn./);
  assert.match(html, /does not itself delete saved work/);
  assert.match(html, /unsaved changes may need recovery/i);
  assert.match(html, /Try again/);
  assert.match(html, /Reload/);
  assert.match(html, /role="alert"/);
});

test('the recovery screen offers nothing that deletes the work', async () => {
  const html = await renderFallback();
  // Exactly two actions, and neither of them can destroy anything.
  const buttons = [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1]);
  assert.deepEqual(buttons, ['Try again', 'Reload']);
});

test('a raw error message never reaches the screen', async () => {
  const html = await renderFallback(new Error('SECRET_RAW_MESSAGE_XYZ failed to fetch'));
  assert.doesNotMatch(html, /SECRET_RAW_MESSAGE_XYZ/);
  assert.doesNotMatch(html, /failed to fetch/i);
  assert.doesNotMatch(html, /\u2014/);
});

test('the app is wrapped in the boundary, so a crash has somewhere to land', () => {
  const main = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
  assert.match(main, /<AppError>/);
  assert.match(main, /<App \/>/);
  // The wrap must be around the app, not beside it.
  assert.match(main, /<AppError>\s*<App \/>\s*<\/AppError>/);
});

test('the cloud render is wrapped in the boundary too, not only local mode', () => {
  const cloud = readFileSync(new URL('../src/cloud.tsx', import.meta.url), 'utf8');
  assert.match(cloud, /import \{ AppError \} from '\.\/components\/AppError\.js';/);
  // The wrap must be around the App render in mountCloud, not beside it.
  assert.match(cloud, /<AppError>\s*<App\s+key=\{user\.uid\}/);
  assert.match(cloud, /\/>\s*<\/AppError>/);
});
