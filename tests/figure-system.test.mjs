import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {diagram,DIAGRAM_NAMES} from '../web/src/art/diagrams.mjs';
import {stateDiagram,STATE_NAMES} from '../web/src/art/state-diagrams.mjs';
import {boardStudy} from '../web/src/art/board-study.mjs';
import {figure,richText} from '../web/src/art/sketch.mjs';
const read=f=>fs.readFileSync(f,'utf8');
for(const mode of ['light','dark']){
 const dir=mode==='dark'?'dark/':'';
 test(`${mode}: all 15 editorial figures regenerate exactly`,()=>{
  assert.equal(DIAGRAM_NAMES.length,15);
  for(const n of DIAGRAM_NAMES)assert.equal(diagram(n,{palette:mode}),read(`web/public/art/figures/${dir}${n}.svg`),n);
 });
 test(`${mode}: all 10 compact states regenerate exactly`,()=>{
  assert.equal(STATE_NAMES.length,10);
  for(const n of STATE_NAMES)assert.equal(stateDiagram(n,mode),read(`web/public/art/states/${dir}${n}.svg`),n);
 });
 test(`${mode}: board study uses exactly three counted lanes`,()=>{
  const s=boardStudy(mode);assert.equal(s,read(`web/public/art/figures/${dir}board-study.svg`));assert.equal((s.match(/>1<\/text>/g)||[]).length,3);assert.match(s,/Example Workflow board/);assert.match(s,/Book Club/);
 });
}
test('inline states are inert, theme-bound and contain no user data',()=>{
 for(const n of STATE_NAMES){const s=stateDiagram(n);assert.match(s,/viewBox="0 0 260 170"/);assert.match(s,/aria-hidden="true"/);assert.match(s,/var\(--accent\)/);assert.doesNotMatch(s,/<(?:script|foreignObject|image|a|animate)\b|\son\w+=|https?:\/\/(?!www.w3.org\/2000\/svg)/i);assert.equal(s,stateDiagram(n));}
});
test('unknown or prototype keys are refused',()=>{for(const n of ['no-such-figure','__proto__','constructor','toString']){assert.throws(()=>stateDiagram(n));assert.throws(()=>diagram(n));}});
test('accessible title, description and text runs escape XML',()=>{const s=figure({width:2,height:2,title:'A&B <x>',desc:'<safe>',children:[]});assert.match(s,/<title>A&amp;B &lt;x&gt;<\/title>/);assert.match(s,/<desc>&lt;safe&gt;<\/desc>/);assert.match(richText([['<x>&','red']],0,0,{}),/&lt;x&gt;&amp;/);});
test('manifest describes all assets and board study placement',()=>{const m=JSON.parse(read('web/public/art/manifest.json'));assert.equal(m.figures.length,15);assert.equal(m.stateFigures.length,10);assert.match(m.boardStudy.usedOn,/Home and How it works/);for(const f of m.figures){assert.ok(fs.existsSync('web/public/art/'+f.file));assert.ok(fs.existsSync('web/public/art/'+f.darkFile));}});
test('context-specific source wiring retains refusal and filter truth',()=>{const refs={'board/BoardView.tsx':['figure="board"','name="filtered"'],'inbox/InboxView.tsx':["'filtered':'inbox'"],'focus/FocusView.tsx':["'filtered':'focus'"],'projects/ProjectsView.tsx':["'projects':!matching.length"],'goals/GoalsView.tsx':["'goals':model.eligible.length"],'archive/ArchiveView.tsx':["'archive':active.length"],'decisions/DecisionsView.tsx':["'filtered':'decisions'"],'tower/ControlTowerView.tsx':['figure="activity"','figure="filtered"'],'filters/AskBox.tsx':['name="unresolved" compact','Nothing changed.']};for(const [f,strings] of Object.entries(refs))for(const s of strings)assert.ok(read('src/features/'+f).includes(s),f+' '+s);assert.match(read('src/components/StateFigure.tsx'),/aria-hidden="true"/);});
