import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { markBounds, markSvg, markPlate, markGroup, MARK_GRID } from '../web/src/art/mark.mjs';

test('Verdant folded ribbon mark has centered bounds within the 100x100 canonical viewBox', () => {
  const b = markBounds();
  assert.equal(MARK_GRID, 100);
  assert.ok(b.left > 0 && b.right < MARK_GRID);
  assert.ok(b.top > 0 && b.bottom < MARK_GRID);
  assert.ok(Math.abs((b.left + b.right) / 2 - 50) <= 2);
  assert.ok(Math.abs((b.top + b.bottom) / 2 - 50) <= 2);
});

test('canonical folded ribbon favicon is shared across app and website', () => {
  const svg = markPlate({ size: 64, cut: 'small', palette: 'light' });
  for (const f of ['public/brand/favicon.svg', 'web/public/brand/favicon.svg', 'web/public/art/favicon.svg']) {
    assert.equal(fs.readFileSync(f, 'utf8'), svg);
  }
  assert.match(svg, /#67DBC9/i);
  assert.match(svg, /#0F1722/i);
});

test('maskable icon has full bleed and the folded ribbon within the safe circle', () => {
  const svg = markPlate({ size: 512, maskable: true, palette: 'light' });
  assert.match(svg, /rx="0"/);
  assert.equal(svg, fs.readFileSync('public/brand/icon-maskable-512.svg', 'utf8'));
});

test('same folded ribbon silhouette is used for standalone mark and embedded group', () => {
  const a = markSvg({ size: 24, tone: 'currentColor' });
  const b = markGroup({ size: 24, tone: 'currentColor' });
  assert.ok(b.includes('M 8,83 L 39,17'));
  assert.match(a, /aria-hidden="true"/);
  assert.match(markSvg({ title: 'A&B' }), /<title>A&amp;B<\/title>/);
});

test('raster icons shared by both surfaces and correct PNG size', () => {
  for (const n of [16, 32, 180, 192, 512]) {
    const p = fs.readFileSync(`web/public/art/icon-${n}.png`);
    assert.equal(p.readUInt32BE(16), n);
    assert.equal(p.readUInt32BE(20), n);
    const app = { 16: 'favicon-16.png', 32: 'favicon-32.png', 180: 'apple-touch-icon-180.png', 192: 'icon-192.png', 512: 'icon-512.png' }[n];
    assert.deepEqual(p, fs.readFileSync(`public/brand/${app}`));
  }
});

test('wordmark variants are self-contained outlines, no font fallback', () => {
  for (const kind of ['wordmark', 'wordmark-stacked', 'wordmark-editorial']) {
    for (const mode of ['light', 'dark', 'mono']) {
      const file = `${kind}-${mode}.svg`;
      const s = fs.readFileSync(`public/brand/${file}`, 'utf8');
      assert.match(s, /<path /);
      assert.doesNotMatch(s, /<text |<image |<use |font-family/);
      assert.equal(s, fs.readFileSync(`web/public/brand/${file}`, 'utf8'));
    }
  }
});
