import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {markBounds,markSvg,markPlate,markGroup} from '../web/src/art/mark.mjs';
import {STATIC} from '../web/src/art/palette.mjs';
for(const cut of ['small','display'])test(`${cut}: centered bounds, open bowl and distinct period`,()=>{
 const g=markBounds(cut),b=g.bounds;
 assert.ok(Math.abs((b.left+b.right)/2+g.shift.x-12)<1e-9);
 assert.ok(Math.abs((b.top+b.bottom)/2+g.shift.y-12)<1e-9);
 assert.ok(b.left+g.shift.x>0&&b.right+g.shift.x<24);
 assert.ok(g.dot.cx-g.dot.r-g.stem.x-g.weight/2>=1.6-1e-9);
 assert.ok(g.bowl.r*2-g.weight>7);
});
test('small optical cut used for scalable favicon; generated files agree',()=>{
 const svg=markPlate({size:64,cut:'small',palette:'light'});
 for(const f of ['public/brand/favicon.svg','web/public/brand/favicon.svg','web/public/art/favicon.svg'])assert.equal(fs.readFileSync(f,'utf8'),svg);
 assert.match(svg,/stroke-width="2.7"/);
});
test('maskable icon has full bleed and the mark within the safe circle',()=>{
 const g=markBounds('display'),w=g.bounds.right-g.bounds.left,h=g.bounds.bottom-g.bounds.top;
 const scale=512*.76/Math.hypot(w,h);assert.ok(Math.hypot(w/2*scale,h/2*scale)<512*.4);
 const svg=markPlate({size:512,maskable:true,palette:'light'});assert.match(svg,/rx="0"/);assert.equal(svg,fs.readFileSync('public/brand/icon-maskable-512.svg','utf8'));
});
test('same drawing is used for standalone mark and embedded group',()=>{
 const a=markSvg({size:24,tone:'currentColor'}),b=markGroup({size:24,tone:'currentColor'});
 assert.ok(b.includes(a.slice(a.indexOf('<g'),a.lastIndexOf('</svg>'))));
 assert.match(a,/aria-hidden="true"/);assert.match(markSvg({title:'A&B'}),/<title>A&amp;B<\/title>/);
});
test('raster icons shared by both surfaces and correct PNG size',()=>{
 for(const n of [16,32,180,192,512]){
  const p=fs.readFileSync(`web/public/art/icon-${n}.png`);assert.equal(p.readUInt32BE(16),n);assert.equal(p.readUInt32BE(20),n);
  const app={16:'favicon-16.png',32:'favicon-32.png',180:'apple-touch-icon-180.png',192:'icon-192.png',512:'icon-512.png'}[n];assert.deepEqual(p,fs.readFileSync(`public/brand/${app}`));
 }
});
test('wordmark variants are self-contained outlines, no font fallback',()=>{
 for(const kind of ['wordmark','wordmark-stacked','wordmark-editorial'])for(const mode of ['light','dark','mono']){
  const file=`${kind}-${mode}.svg`,s=fs.readFileSync(`public/brand/${file}`,'utf8');assert.match(s,/<path /);assert.doesNotMatch(s,/<text |<image |<use |font-family/);assert.equal(s,fs.readFileSync(`web/public/brand/${file}`,'utf8'));
 }
});
