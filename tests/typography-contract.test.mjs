import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const tokens=read('src/styles/tokens.css'), app=read('src/styles/base.css'), web=read('web/src/styles/web.css'), ed=read('web/src/styles/editorial.css');
test('app and website root sizes respect browser defaults and align numeric data',()=>{
 assert.match(app,/font:87\.5%\/1\.5 var\(--font-sans\);\s*font-variant-numeric:tabular-nums/);
 assert.match(web,/font: 100%\/1\.6 var\(--font-sans\);\s*font-variant-numeric: tabular-nums/);
 assert.match(app,/font-variant-numeric:inherit/);
});
test('type roles retain reference sizes at the 14px application root',()=>{
 for(const [role,n] of Object.entries({micro:10,meta:11,label:12,work:13,body:14,subheading:15,reading:16,section:20})){
  const m=tokens.match(new RegExp(`--type-${role}: ([0-9.]+)rem;`));assert.ok(m,role);assert.ok(Math.abs(Number(m[1])*14-n)<0.00001,role);
 }
 assert.match(app,/font-size:var\(--type-page\)/);
});
test('existing bundled faces and Arabic range are retained on both surfaces',()=>{
 for(const css of [app,web]){
  assert.equal((css.match(/@font-face\s*\{/g)||[]).length,8);
  assert.equal((css.match(/U\+0600-06FF/g)||[]).length,4);
  assert.doesNotMatch(css,/url\(["']?https?:/);
 }
 assert.match(tokens,/--font-editorial: "Newsreader","IBM Plex Sans Arabic"/);
 assert.match(ed,/font-weight: 200 800/);assert.match(ed,/font-optical-sizing: auto/);
});
test('small editorial labels and form input use readable semantic roles',()=>{
 assert.match(ed,/--ed-label: 0\.75rem/);
 assert.match(read('src/styles/forms.css'),/color:var\(--text\);\s*font-size:var\(--type-work\)/);
 assert.match(read('src/styles/board.css'),/line-height:var\(--type-line-work\)/);
});
test('user content direction is local and long task page text wraps',()=>{
 const page=read('src/features/tasks/TaskDrawer.tsx');
 assert.match(page,/<h1 tabIndex=\{-1\} dir="auto">/);assert.match(page,/className="task-page-description" dir="auto"/);assert.match(page,/className="drawer-title"[^>]*dir="auto"/);assert.match(page,/<textarea rows=\{3\} dir="auto"/);
 assert.match(read('src/features/projects/ProjectPage.tsx'),/<h1 dir="auto">\{p.name\}<\/h1>/);
 assert.match(read('src/styles/task-page-final.css'),/overflow-wrap:anywhere/);
 assert.match(app,/\[dir="auto"\], :lang\(ar\) \{ letter-spacing:normal/);
});
test('font notices exist on both surfaces and are identical',()=>{
 const a=read('public/fonts/NOTICE.txt'),b=read('web/public/fonts/NOTICE.txt');assert.equal(a,b);assert.match(a,/SIL OPEN FONT LICENSE Version 1.1/);assert.match(a,/Reserved Font Name/);for(const family of ['Inter','IBM Plex Mono','IBM Plex Sans Arabic','Newsreader'])assert.ok(a.includes(family));
});
