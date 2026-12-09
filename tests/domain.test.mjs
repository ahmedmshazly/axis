import {test} from 'node:test';import assert from 'node:assert/strict';import {quadrant,task,project,progress,focus,moveTask,safeUrl,validateWorkspace,demoWorkspace,emptyWorkspace,today,dateOffset,moveSection,removeSection,matchTask,isValidCalendarDate,applyDoneAgePolicy,normalizeWorkspace,defaultSettings,setQuadrant} from '../src/domain.mjs';
test('quadrants independent of status and unknown is not false',()=>{for(const [important,urgent,q] of [[true,true,'q1'],[true,false,'q2'],[false,true,'q3'],[false,false,'q4'],[null,true,'none']])assert.equal(quadrant(task({important,urgent,status:'done'})),q);});
test('movement preserves identity and priority, sets completion',()=>{let t=task({title:'A',important:true,urgent:false,inbox:true});let [m]=moveTask([t],t.id,'done');assert.equal(m.id,t.id);assert.equal(quadrant(m),'q2');assert.equal(m.inbox,false);assert.ok(m.completedAt);assert.equal(moveTask([m],m.id,'todo')[0].completedAt,null);});
test('reorder without duplicates',()=>{let a=task({title:'A',order:1024}),b=task({title:'B',order:2048});let t=moveTask([a,b],b.id,'todo',a.id);assert.equal(t.length,2);assert.ok(t[1].order<t[0].order);});
test('project completion excludes archive',()=>{let p=project({name:'P'});assert.deepEqual(progress([task({projectId:p.id,status:'done'}),task({projectId:p.id}),task({projectId:p.id,archivedAt:'now'})],p.id),{done:1,total:2,percent:50});});
test('focus excludes blocked, inbox and archived projects',()=>{let p=project({name:'P',status:'archived'}),a=task({title:'A',pinned:true}),b=task({title:'B',pinned:true,status:'waiting'}),c=task({title:'C',projectId:p.id}),d=task({title:'D',inbox:true});assert.deepEqual(focus([a,b,c,d],[p]).map(x=>x.task.id),[a.id]);});
test('only safe web URL schemes',()=>{assert.equal(safeUrl('javascript:alert(1)'),null);assert.equal(safeUrl('https://u:p@example.com'),null);assert.equal(safeUrl('https://example.com'),'https://example.com/');});
test('fixtures validate and missing project rejected',()=>{assert.ok(validateWorkspace(demoWorkspace()));assert.ok(validateWorkspace(emptyWorkspace()));assert.throws(()=>validateWorkspace({schemaVersion:1,projects:[],tasks:[task({title:'A',projectId:'missing'})]}));});
test('Cairo date boundary and day arithmetic',()=>{assert.equal(today('Africa/Cairo',new Date('2026-12-08T22:30:00Z')),'2026-12-09');assert.equal(dateOffset(1,new Date('2026-12-08T22:30:00Z')),'2026-12-10');});

test('section reorder moves one step and stops at ends',()=>{const a={id:'a',name:'A'},b={id:'b',name:'B'};const ps=[project({id:'p',name:'P',sections:[a,b]})];assert.deepEqual(moveSection(ps,'p','b',-1)[0].sections.map(s=>s.id),['b','a']);assert.deepEqual(moveSection(ps,'p','a',-1)[0].sections.map(s=>s.id),['a','b']);assert.deepEqual(moveSection(ps,'p','b',1)[0].sections.map(s=>s.id),['a','b']);});
test('section safe removal unsections its tasks, keeps the tasks',()=>{const w={schemaVersion:1,projects:[project({id:'p',name:'P',sections:[{id:'s1',name:'One'},{id:'s2',name:'Two'}]})],tasks:[task({title:'T1',projectId:'p',sectionId:'s1'}),task({title:'T2',projectId:'p',sectionId:'s2'})]};const out=removeSection(w,'p','s1');assert.deepEqual(out.projects[0].sections.map(s=>s.id),['s2']);assert.equal(out.tasks[0].sectionId,null);assert.equal(out.tasks[1].sectionId,'s2');assert.equal(out.tasks.length,2);});
test('search covers project notes, section name and link url',()=>{const ps=[project({id:'p',name:'P',notes:'zebra notes',sections:[{id:'s',name:'Giraffe phase'}]})];const a=task({title:'Plain',projectId:'p',sectionId:'s',links:[{id:'l',title:'Docs',url:'https://example.com/hippo'}]});assert.ok(matchTask(a,'zebra',ps));assert.ok(matchTask(a,'giraffe',ps));assert.ok(matchTask(a,'hippo',ps));assert.ok(!matchTask(a,'lion',ps));});
test('invalid calendar dates are rejected',()=>{assert.equal(isValidCalendarDate('2026-02-30'),false);assert.equal(isValidCalendarDate('2026-12-09'),true);assert.equal(isValidCalendarDate(''),true);const w=emptyWorkspace();w.tasks.push(task({title:'Bad date',due:'2026-02-30'}));assert.throws(()=>validateWorkspace(w));});

test('done-age policy archives only completions older than the cutoff',()=>{
  const now=new Date('2026-12-09T12:00:00Z');
  const old=task({title:'Old',status:'done',completedAt:'2026-11-01T09:00:00Z'});
  const recent=task({title:'Recent',status:'done',completedAt:'2026-12-01T09:00:00Z'});
  const open=task({title:'Open',status:'todo'});
  const w={schemaVersion:1,settings:{doneAgeDays:30},projects:[],tasks:[old,recent,open]};
  const out=applyDoneAgePolicy(w,now);
  assert.equal(out.tasks[0].archivedAt,'2026-12-09T12:00:00.000Z');
  assert.equal(out.tasks[1].archivedAt,null);
  assert.equal(out.tasks[2].archivedAt,null);
  assert.equal(out.settings.doneAgeDays,30);
  assert.equal(w.tasks[0].archivedAt,null);
});
test('done-age policy is a no-op for never, missing dates and already archived',()=>{
  const now=new Date('2026-12-09T12:00:00Z');
  const old=task({title:'Old',status:'done',completedAt:'2026-01-01T09:00:00Z'});
  const nodate=task({title:'No date',status:'done',completedAt:null});
  const gone=task({title:'Gone',status:'done',completedAt:'2026-01-01T09:00:00Z',archivedAt:'2026-02-01T00:00:00Z'});
  const w={schemaVersion:1,settings:{doneAgeDays:null},projects:[],tasks:[old]};
  assert.equal(applyDoneAgePolicy(w,now),w);
  const w2={schemaVersion:1,settings:{doneAgeDays:30},projects:[],tasks:[nodate,gone]};
  const out=applyDoneAgePolicy(w2,now);
  assert.equal(out,w2);
});
test('settings default to 30 days and normalize repairs missing or bad settings',()=>{
  assert.deepEqual(defaultSettings(),{doneAgeDays:30});
  assert.equal(normalizeWorkspace({schemaVersion:1,projects:[],tasks:[]}).settings.doneAgeDays,30);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:{doneAgeDays:7},projects:[],tasks:[]}).settings.doneAgeDays,7);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:{doneAgeDays:null},projects:[],tasks:[]}).settings.doneAgeDays,null);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:{doneAgeDays:400},projects:[],tasks:[]}).settings.doneAgeDays,30);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:'nope',projects:[],tasks:[]}).settings.doneAgeDays,30);
  assert.equal(normalizeWorkspace(emptyWorkspace()).settings.doneAgeDays,30);
  assert.equal(normalizeWorkspace(demoWorkspace()).settings.doneAgeDays,30);
});
test('settings validation accepts absent settings and rejects bad values',()=>{
  assert.ok(validateWorkspace({schemaVersion:1,projects:[],tasks:[]}));
  assert.ok(validateWorkspace({schemaVersion:1,settings:{doneAgeDays:null},projects:[],tasks:[]}));
  assert.throws(()=>validateWorkspace({schemaVersion:1,settings:{doneAgeDays:400},projects:[],tasks:[]}));
  assert.throws(()=>validateWorkspace({schemaVersion:1,settings:{doneAgeDays:-1},projects:[],tasks:[]}));
  assert.throws(()=>validateWorkspace({schemaVersion:1,settings:{doneAgeDays:'soon'},projects:[],tasks:[]}));
  assert.throws(()=>validateWorkspace({schemaVersion:1,settings:'soon',projects:[],tasks:[]}));
});
test('section removal preserves workspace settings',()=>{
  const w={schemaVersion:1,settings:{doneAgeDays:14},projects:[project({id:'p',name:'P',sections:[{id:'s1',name:'One'}]})],tasks:[task({title:'T1',projectId:'p',sectionId:'s1'})]};
  const out=removeSection(w,'p','s1');
  assert.equal(out.settings.doneAgeDays,14);
  assert.equal(out.tasks[0].sectionId,null);
});

test('matrix drag sets urgency and importance per quadrant',()=>{
  const t=task({title:'T',status:'todo',important:null,urgent:null,order:1024});
  assert.deepEqual([setQuadrant([t],t.id,'q1')[0].important,setQuadrant([t],t.id,'q1')[0].urgent],[true,true]);
  assert.deepEqual([setQuadrant([t],t.id,'q2')[0].important,setQuadrant([t],t.id,'q2')[0].urgent],[true,false]);
  assert.deepEqual([setQuadrant([t],t.id,'q3')[0].important,setQuadrant([t],t.id,'q3')[0].urgent],[false,true]);
  assert.deepEqual([setQuadrant([t],t.id,'q4')[0].important,setQuadrant([t],t.id,'q4')[0].urgent],[false,false]);
  const classified=task({title:'C',important:true,urgent:true});
  assert.deepEqual([setQuadrant([classified],classified.id,'none')[0].important,setQuadrant([classified],classified.id,'none')[0].urgent],[null,null]);
  const done=task({title:'D',status:'done',important:false,urgent:false});
  const out=setQuadrant([done],done.id,'q1')[0];
  assert.equal(out.status,'done');
  assert.equal(out.important,true);
});
test('matrix drag is a no-op for unknown quadrant or task',()=>{
  const t=task({title:'T'});
  const arr=[t];
  assert.equal(setQuadrant(arr,t.id,'q9'),arr);
  assert.equal(setQuadrant(arr,'missing','q1'),arr);
});
