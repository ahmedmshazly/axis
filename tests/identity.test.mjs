import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OBJECTS,MODIFIERS,HUES,TONES,glyphBody,glyphSvg} from '../src/identity/glyphs.mjs';
import {PROJECT_ASSIGNMENTS,GOAL_ASSIGNMENTS,fromAssignment} from '../docs/visuals/private-assignments.mjs';
import {buildIdentityRegistry,defaultChoice,validChoice,PERSONAL_IDENTITY} from '../src/identity/registry.mjs';
import {OBJECT_NAMES,MODIFIER_NAMES} from '../src/identity/vocabulary.mjs';
import {diffWorkspaces,applyDelta} from '../src/cloud-diff.mjs';
import fs from 'node:fs';
import path from 'node:path';
const p=(id,name=id,extra={})=>({id,name,color:'mint',...extra});
const g=(id,title=id,extra={})=>({id,title,...extra});
const all=[...PROJECT_ASSIGNMENTS.map(r=>fromAssignment(r)),...GOAL_ASSIGNMENTS.map(r=>fromAssignment(r,true))];
const choice=i=>({object:i.object,modifier:i.modifier,tone:i.tone,alias:i.short});
const projects=PROJECT_ASSIGNMENTS.map((r,i)=>{const a=fromAssignment(r);return p(`p${i}`,`Project ${i+1}`,{color:a.hue,identity:choice(a)});});
const goals=GOAL_ASSIGNMENTS.map((r,i)=>{const a=fromAssignment(r,true);return g(`g${i}`,`Goal ${i+1}`,{identity:{...choice(a),hue:a.hue}});});
test('all 38 documented identities remain valid; closed vocabulary matches geometry',()=>{
 assert.deepEqual(OBJECT_NAMES,Object.keys(OBJECTS));assert.deepEqual(MODIFIER_NAMES,Object.keys(MODIFIERS));
 assert.equal(OBJECT_NAMES.length,19);assert.equal(MODIFIER_NAMES.length,10);assert.equal(HUES.length,6);assert.equal(TONES.length,3);
 assert.equal(all.length,38);assert.equal(new Set(all.map(i=>`${i.object}/${i.modifier}`)).size,38);
 assert.equal(new Set(PROJECT_ASSIGNMENTS.map(r=>r[2])).size,17);
 for(const i of all){assert.ok(validChoice(choice(i)));assert.ok(HUES.includes(i.hue));assert.ok(i.short);}
});
test('explicit binding resolves all curated identities without mutation or name lookup',()=>{
 const before=JSON.stringify({projects,goals});const r=buildIdentityRegistry(projects,goals);
 assert.equal(r.projects.size,17);assert.equal(r.goals.size,21);
 assert.equal(r.projects.get('p5').object,'tag');assert.equal(r.goals.get('g10').object,'tag');
 assert.equal(r.projects.get('p2').hue,'blue');assert.equal(r.goals.get('g19').hue,'blue');
 assert.equal(JSON.stringify({projects,goals}),before);
 assert.deepEqual(buildIdentityRegistry([p('p5',PROJECT_ASSIGNMENTS[5][0])]).projects.get('p5').object,defaultChoice('p5').object);
});
test('ID defaults survive unrelated deletion, older import, reorder and archival',()=>{
 const a=p('a'),b=p('b'),c=p('c');const initial=buildIdentityRegistry([a,b,c]).projects.get('b');
 for(const list of [[b,c],[p('older','Older',{createdAt:'1900'}),a,b,c],[c,b,a],[{...a,status:'archived'},b,c], [a,b,{...c,identity:choice(all[0])}]])assert.deepEqual(buildIdentityRegistry(list).projects.get('b'),initial);
});
test('rename preserves explicit choice and ID-derived object/modifier; automatic label follows title',()=>{
 for(const original of [p('a'),projects[5]]){const before=buildIdentityRegistry([original]).projects.get(original.id);const after=buildIdentityRegistry([{...original,name:'Renamed'}]).projects.get(original.id);assert.equal(after.object,before.object);assert.equal(after.modifier,before.modifier);assert.equal(after.short,original.identity?.alias||'Renamed');}
});
test('goals inherit linked project hue, direct before ancestor, stable tie-break, cycles safe',()=>{
 const parents=[g('parent'),g('child','Child',{parentId:'parent'}),g('orphan','Orphan',{parentId:'missing'}),g('loop','Loop',{parentId:'loop'})];
 const linked=[p('z','Z',{goalId:'parent',color:'blue'}),p('a','A',{goalId:'parent',color:'rose'})];
 for(const list of [linked,[...linked].reverse()]){const r=buildIdentityRegistry(list,parents);assert.equal(r.goals.get('child').hue,'rose');assert.equal(r.goals.get('child').short,'parent — Child');assert.equal(r.goals.get('orphan').hue,'slate');assert.equal(r.goals.get('loop').hue,'slate');}
 const explicit=g('child','Child',{parentId:'parent',identity:{...defaultChoice('child',true),hue:'amber'}});
 assert.equal(buildIdentityRegistry(linked,[parents[0],explicit]).goals.get('child').hue,'amber');
 assert.equal(buildIdentityRegistry(linked,[parents[0],{...explicit,identity:null}]).goals.get('child').hue,'rose');
});
test('project hue always follows stored colour; explicit goal hue does not override project',()=>{
 const project={...projects[0],color:'rose'};assert.equal(buildIdentityRegistry([project]).projects.get(project.id).hue,'rose');
});
test('duplicate names and aliases get visible context; separate entity kinds remain separate',()=>{
 const r=buildIdentityRegistry([p('same','Duplicate'),p('other','Duplicate')],[g('same','Duplicate')]);assert.notEqual(r.projects.get('same').short,r.projects.get('other').short);assert.equal(r.goals.get('same').goal,true);
});
test('compact form drops modifier; full form contains modifier; projects use rounded-square container and goals render bare (0d8d47c)',()=>{
 const p=all[5],g=all[17];assert.equal(glyphBody(p),OBJECTS.tag);assert.ok(glyphBody(p,true).includes(MODIFIERS.arrow));
 assert.equal(glyphBody(g),OBJECTS[g.object]);assert.ok(!glyphBody(g).includes('r="10.6"'));assert.ok(!glyphBody(p).includes('r="10.6"'));
 assert.ok(glyphSvg(g,24).includes(MODIFIERS[g.modifier]));assert.ok(glyphSvg(g,36).includes(MODIFIERS[g.modifier]));
 const cmp=fs.readFileSync('src/components/Identity.tsx','utf8');assert.match(cmp,/data-kind=\{identity\.goal \? 'goal' : 'project'\}/);
 const css=fs.readFileSync('src/styles/identity.css','utf8');assert.match(css,/\.identity-glyph\[data-kind="project"\]/);assert.match(css,/\.identity-glyph\[data-kind="goal"\]/);
 for(const i of [...all,PERSONAL_IDENTITY])for(const size of [13,16,19,24,32,35,36,46]){const svg=glyphSvg(i,size);assert.match(svg,/aria-hidden="true"/);assert.match(svg,/focusable="false"/);assert.ok(!svg.includes('undefined'));}
});
test('untrusted names never enter SVG and invalid stored geometry is rejected by resolver',()=>{
 const r=buildIdentityRegistry([p('unsafe','<script>alert(1)</script>',{identity:{object:'__proto__',modifier:'check',tone:'mid',alias:''}})]);assert.equal(r.projects.get('unsafe').object,defaultChoice('unsafe').object);assert.ok(!glyphSvg(r.projects.get('unsafe')).includes('script'));
});
test('JSON round-trip, delta and older partial client preserve binding; explicit null resets',()=>{
 const before={tasks:[],projects:[projects[0]],goals:[goals[0]]};const after=JSON.parse(JSON.stringify(before));
 assert.deepEqual(buildIdentityRegistry(after.projects,after.goals),buildIdentityRegistry(before.projects,before.goals));
 const {identity:unusedP,...oldP}=before.projects[0];const {identity:unusedG,...oldG}=before.goals[0];
 const oldClient=applyDelta(before,{upsertProjects:[{...oldP,name:'Renamed'}],upsertGoals:[{...oldG,title:'Renamed'}]});assert.deepEqual(oldClient.projects[0].identity,before.projects[0].identity);assert.deepEqual(oldClient.goals[0].identity,before.goals[0].identity);
 const reset={...before,projects:[{...before.projects[0],identity:null}],goals:[{...before.goals[0],identity:null}]};assert.deepEqual(applyDelta(before,diffWorkspaces(before,reset)),reset);
});
test('private assignment module and exact private full titles excluded from runtime text source',()=>{
 const titles=[...PROJECT_ASSIGNMENTS,...GOAL_ASSIGNMENTS].map(r=>r[0]).filter(s=>s.length>12);
 function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(/\.(mjs|js|ts|tsx|json|html|css)$/.test(f)){const s=fs.readFileSync(f,'utf8');assert.ok(!s.includes('private-assignments'),f);for(const title of titles)assert.ok(!s.includes(title),`private title in ${f}`);}}}
 for(const dir of ['src','api','web/src','public','web/public'])walk(dir);
});

test('older full PUT cannot silently omit a saved identity; explicit reset and entity deletion allowed',async()=>{
 const {omitsSavedIdentity}=await import('../src/cloud-diff.mjs');
 const stored={projects:[projects[0]],goals:[goals[0]]};const {identity:pi,...p}=projects[0];const {identity:gi,...g}=goals[0];
 assert.equal(omitsSavedIdentity({projects:[p],goals:stored.goals},stored),true);
 assert.equal(omitsSavedIdentity({projects:stored.projects,goals:[g]},stored),true);
 assert.equal(omitsSavedIdentity({projects:[{...p,identity:null}],goals:[{...g,identity:null}]},stored),false);
 assert.equal(omitsSavedIdentity({projects:[],goals:[]},stored),false);
});

test('duplicate labels use concise deterministic disambiguation without full IDs',()=>{
 const items=[p('synthetic-project-aaaaaaaa-1111-2222-3333','Duplicate'),p('synthetic-project-bbbbbbbb-1111-2222-3333','Duplicate')];
 const r=buildIdentityRegistry(items).projects, rev=buildIdentityRegistry([...items].reverse()).projects;
 for(const x of items){const label=r.get(x.id).short;assert.equal(label,rev.get(x.id).short);assert.ok(label.length<=20);assert.ok(!label.includes(x.id));}
 assert.notEqual(r.get(items[0].id).short,r.get(items[1].id).short);
 const alias=r.get(items[0].id).short;const r2=buildIdentityRegistry([...items,p('unrelated',alias)]).projects;assert.equal(new Set([...r2.values()].map(i=>i.short)).size,3);
});
