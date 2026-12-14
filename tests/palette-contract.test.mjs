import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {STATIC} from '../web/src/art/palette.mjs';
const css=fs.readFileSync('src/styles/tokens.css','utf8');
const parse=block=>Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2].trim()]));
const light=parse(css.split(':root {')[1].split('}')[0]);
const dark={...light,...parse(css.split('html[data-theme="dark"] {')[1].split('}')[0])};
const get=(d,k)=>{let v=d[k];assert.ok(v,k);return v.startsWith('var(--')?get(d,v.slice(6,-1)):v};
const rgb=v=>{assert.match(v,/^#[\da-f]{3}(?:[\da-f]{3})?$/i);const n=v.length===4?v.slice(1).split('').map(c=>c+c).join(''):v.slice(1);return [0,2,4].map(i=>parseInt(n.slice(i,i+2),16))};
const lum=a=>a.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4}).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
const surfaces=['bg','sidebar','surface','surface2','card','lane','accent-soft'];
const noteColors=['mint','blue','violet','amber','rose','slate'];
const zoneHeaders=['lane-progress','lane-todo','lane-waiting','lane-backlog','lane-done','quad-q1','quad-q2','quad-q3','quad-q4'];
for(const [theme,d] of [['light',light],['dark',dark]]){
 test(`${theme}: high-contrast readable text, status, identity and control palette`,()=>{
  for(const surface of surfaces){
   const bg=rgb(get(d,surface));
   assert.ok(ratio(rgb(get(d,'text')),bg)>=7,`${theme} text AAA on ${surface}`);
   assert.ok(ratio(rgb(get(d,'muted')),bg)>=6,`${theme} muted HC on ${surface}`);
   for(const role of ['faint','placeholder','accent','status-success','status-danger','status-warning','status-info','editorial-soft','editorial-faint'])assert.ok(ratio(rgb(get(d,role)),bg)>=4.5,`${theme} ${role} on ${surface}`);
   for(const role of ['control-edge','focus','mint','blue','violet','amber','rose','slate'])assert.ok(ratio(rgb(get(d,role)),bg)>=3,`${theme} ${role} on ${surface}`);
   for(const q of ['q1','q2','q3','q4','none'])assert.ok(ratio(rgb(get(d,q)).map((v,i)=>Math.round(.86*v+.14*rgb(get(d,'text'))[i])),bg)>=4.5,`${theme} ${q} text on ${surface}`);
  }
  assert.ok(ratio(rgb(get(d,'accent')),rgb(get(d,'accent-ink')))>=7,`${theme} accent/accent-ink AAA`);
 });
 test(`${theme}: all 6 sticky-note paper palettes & zone header bands meet high contrast`,()=>{
  for(const color of noteColors){
   for(const key of [`note-${color}-bg`,`note-${color}-inset`]){
    const bg=rgb(get(d,key));
    assert.ok(ratio(rgb(get(d,'text')),bg)>=7,`${theme} text AAA on ${key}`);
    assert.ok(ratio(rgb(get(d,'muted')),bg)>=5.5,`${theme} muted HC on ${key}`);
    assert.ok(ratio(rgb(get(d,'faint')),bg)>=4.5,`${theme} faint on ${key}`);
   }
  }
  for(const z of zoneHeaders){
   const bg=rgb(get(d,`${z}-bg`)), ink=rgb(get(d,`${z}-ink`));
   assert.ok(ratio(ink,bg)>=4.5,`${theme} ${z}-ink on ${z}-bg`);
  }
 });
 test(`${theme}: artwork's static palette still matches original shared token roles`,()=>{
  const aliases={paper:'bg',ink:'text',borderStrong:'border-strong',accentInk:'accent-ink',accentSoft:'accent-soft'};
  for(const [k,v] of Object.entries(STATIC[theme]))assert.deepEqual(rgb(get(d,aliases[k]??k)),rgb(v),k);
 });
}
test('print overrides the explicit dark-theme selector and resets changed roles',()=>{
 const p=css.split('@media print {')[1];assert.match(p,/:root, html\[data-theme="dark"\]/);const d=parse(p.split('}')[0]);for(const k of ['bg','sidebar','surface','surface2','card','lane','text','muted','faint','placeholder','control-edge','accent','editorial-ink','editorial-rule','editorial-rule-strong','editorial-accent-deep'])assert.equal(d[k],light[k],k);
});
test('website aliases shared readable roles and interactive controls use the stronger edge',()=>{
 const e=fs.readFileSync('web/src/styles/editorial.css','utf8');assert.match(e,/--ed-ink-faint: var\(--editorial-faint\)/);assert.match(e,/--ed-paper-lift: var\(--editorial-lift\)/);for(const s of ['.ed-menu {','.demo-capture-row input {','.demo-task select {'])assert.match(e.split(s)[1].split('}')[0],/var\(--ed-control-edge\)/);assert.match(fs.readFileSync('src/styles/forms.css','utf8'),/border:1px solid var\(--control-edge\)/);
});
