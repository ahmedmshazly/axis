import {test} from 'node:test';import assert from 'node:assert/strict';import {quadrant,task,project,progress,focus,moveTask,safeUrl,validateWorkspace,demoWorkspace,emptyWorkspace,today,dateOffset,moveSection,removeSection,matchTask,foldSearch,splitHighlight,isValidCalendarDate,applyDoneAgePolicy,normalizeWorkspace,defaultSettings,setQuadrant,nextOccurrence,spawnRecurrence,completeTask,dueGroups,addChecklistItem,tryRestoreWorkspace,pickRestorableCopy,deleteTask,deleteProject} from '../src/domain.mjs';
test('quadrants independent of status and unknown is not false',()=>{for(const [important,urgent,q] of [[true,true,'q1'],[true,false,'q2'],[false,true,'q3'],[false,false,'q4'],[null,true,'none']])assert.equal(quadrant(task({important,urgent,status:'done'})),q);});
test('movement preserves identity and priority, sets completion',()=>{let t=task({title:'A',important:true,urgent:false,inbox:true});let [m]=moveTask([t],t.id,'done');assert.equal(m.id,t.id);assert.equal(quadrant(m),'q2');assert.equal(m.inbox,false);assert.ok(m.completedAt);assert.equal(moveTask([m],m.id,'todo')[0].completedAt,null);});
test('reorder without duplicates',()=>{let a=task({title:'A',order:1024}),b=task({title:'B',order:2048});let t=moveTask([a,b],b.id,'todo',a.id);assert.equal(t.length,2);assert.ok(t[1].order<t[0].order);});
test('project completion excludes archive',()=>{let p=project({name:'P'});assert.deepEqual(progress([task({projectId:p.id,status:'done'}),task({projectId:p.id}),task({projectId:p.id,archivedAt:'now'})],p.id),{done:1,total:2,percent:50});});
test('project progress edge cases: empty project is 0 of 0, all done is 100% (Slice 11)',()=>{let p=project({name:'P'});assert.deepEqual(progress([],p.id),{done:0,total:0,percent:0});assert.deepEqual(progress([task({projectId:p.id,status:'done'}),task({projectId:p.id,status:'done'})],p.id),{done:2,total:2,percent:100});assert.deepEqual(progress([task({projectId:p.id,status:'done'}),task({projectId:p.id}),task({projectId:p.id}),task({projectId:'other',status:'done'})],p.id),{done:1,total:3,percent:33});});
test('focus excludes blocked, inbox and archived projects',()=>{let p=project({name:'P',status:'archived'}),a=task({title:'A',pinned:true}),b=task({title:'B',pinned:true,status:'waiting'}),c=task({title:'C',projectId:p.id}),d=task({title:'D',inbox:true});assert.deepEqual(focus([a,b,c,d],[p]).map(x=>x.task.id),[a.id]);});
test('only safe web URL schemes',()=>{assert.equal(safeUrl('javascript:alert(1)'),null);assert.equal(safeUrl('https://u:p@example.com'),null);assert.equal(safeUrl('https://example.com'),'https://example.com/');});
test('fixtures validate and missing project rejected',()=>{assert.ok(validateWorkspace(demoWorkspace()));assert.ok(validateWorkspace(emptyWorkspace()));assert.throws(()=>validateWorkspace({schemaVersion:1,projects:[],tasks:[task({title:'A',projectId:'missing'})]}));});
test('Cairo date boundary and day arithmetic',()=>{assert.equal(today('Africa/Cairo',new Date('2026-12-08T22:30:00Z')),'2026-12-09');assert.equal(dateOffset(1,new Date('2026-12-08T22:30:00Z')),'2026-12-10');});

test('section reorder moves one step and stops at ends',()=>{const a={id:'a',name:'A'},b={id:'b',name:'B'};const ps=[project({id:'p',name:'P',sections:[a,b]})];assert.deepEqual(moveSection(ps,'p','b',-1)[0].sections.map(s=>s.id),['b','a']);assert.deepEqual(moveSection(ps,'p','a',-1)[0].sections.map(s=>s.id),['a','b']);assert.deepEqual(moveSection(ps,'p','b',1)[0].sections.map(s=>s.id),['a','b']);});
test('section reorder is a no-op for unknown project/section and single-section projects (Slice 11)',()=>{const a={id:'a',name:'A'};const ps=[project({id:'p',name:'P',sections:[a]})];assert.deepEqual(moveSection(ps,'p','a',-1)[0].sections.map(s=>s.id),['a']);assert.deepEqual(moveSection(ps,'p','a',1)[0].sections.map(s=>s.id),['a']);assert.deepEqual(moveSection(ps,'missing','a',-1),ps);assert.deepEqual(moveSection(ps,'p','missing',-1)[0].sections.map(s=>s.id),['a']);});
test('section safe removal unsections its tasks, keeps the tasks',()=>{const w={schemaVersion:1,projects:[project({id:'p',name:'P',sections:[{id:'s1',name:'One'},{id:'s2',name:'Two'}]})],tasks:[task({title:'T1',projectId:'p',sectionId:'s1'}),task({title:'T2',projectId:'p',sectionId:'s2'})]};const out=removeSection(w,'p','s1');assert.deepEqual(out.projects[0].sections.map(s=>s.id),['s2']);assert.equal(out.tasks[0].sectionId,null);assert.equal(out.tasks[1].sectionId,'s2');assert.equal(out.tasks.length,2);});
test('search covers project notes, section name and link url',()=>{const ps=[project({id:'p',name:'P',notes:'zebra notes',sections:[{id:'s',name:'Giraffe phase'}]})];const a=task({title:'Plain',projectId:'p',sectionId:'s',links:[{id:'l',title:'Docs',url:'https://example.com/hippo'}]});assert.ok(matchTask(a,'zebra',ps));assert.ok(matchTask(a,'giraffe',ps));assert.ok(matchTask(a,'hippo',ps));assert.ok(!matchTask(a,'lion',ps));});
test('search covers title, description, project fields and checklist titles',()=>{const ps=[project({id:'p',name:'P',description:'quokka plan',objective:'otter goal'})];const a=task({title:'Alpha',description:'bravo detail',projectId:'p',checklist:[{id:'c',title:'charlie step',done:false}]});assert.ok(matchTask(a,'alpha',ps));assert.ok(matchTask(a,'BRAVO',ps));assert.ok(matchTask(a,'quokka',ps));assert.ok(matchTask(a,'otter',ps));assert.ok(matchTask(a,'charlie',ps));assert.ok(matchTask(a,'  alpha  ',ps));assert.ok(!matchTask(a,'delta',ps));assert.ok(matchTask(a,'',ps));});
test('search is diacritic-insensitive (Slice 16, §3.15)',()=>{assert.equal(foldSearch('Café'), 'cafe');assert.equal(foldSearch('NAÏVE'), 'naive');const a=task({title:'Visit the café',description:'résumé review'});assert.ok(matchTask(a,'cafe',[]));assert.ok(matchTask(a,'CAFE',[]));assert.ok(matchTask(a,'resume',[]));assert.ok(matchTask(a,'café',[]));assert.ok(!matchTask(a,'coffee',[]));});
test('splitHighlight marks the first folded match and keeps original characters',()=>{
  assert.deepEqual(splitHighlight('Refine mobile timeline layout', 'timeline'), [{text:'Refine mobile ', match:false},{text:'timeline', match:true},{text:' layout', match:false}]);
  assert.deepEqual(splitHighlight('Visit the café', 'cafe'), [{text:'Visit the ', match:false},{text:'café', match:true}]);
  assert.deepEqual(splitHighlight('Visit the café', 'CAFÉ'), [{text:'Visit the ', match:false},{text:'café', match:true}]);
  assert.deepEqual(splitHighlight('Timeline first', 'time'), [{text:'Time', match:true},{text:'line first', match:false}]);
  assert.deepEqual(splitHighlight('No match here', 'zzz'), [{text:'No match here', match:false}]);
  assert.deepEqual(splitHighlight('Anything', ''), [{text:'Anything', match:false}]);
  assert.deepEqual(splitHighlight('Anything', '  '), [{text:'Anything', match:false}]);
});
test('matchTask over 500 tasks is fast (Slice 16 regression bound)',()=>{
  const tasks = Array.from({length: 500}, (_, i) => task({title: `Seed task ${i}`}));
  const start = performance.now();
  const hits = tasks.filter((t) => matchTask(t, 'Seed task 250', []));
  const ms = performance.now() - start;
  assert.equal(hits.length, 1);
  assert.equal(hits[0].title, 'Seed task 250');
  assert.ok(ms < 400, `500-task match took ${ms.toFixed(1)} ms, bound 400 ms`);
});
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
test('settings default to 30 days and reminders off, and normalize repairs missing or bad settings',()=>{
  assert.deepEqual(defaultSettings(),{doneAgeDays:30,remindersEnabled:false});
  assert.equal(normalizeWorkspace({schemaVersion:1,projects:[],tasks:[]}).settings.doneAgeDays,30);
  assert.equal(normalizeWorkspace({schemaVersion:1,projects:[],tasks:[]}).settings.remindersEnabled,false);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:{doneAgeDays:7,remindersEnabled:true},projects:[],tasks:[]}).settings.remindersEnabled,true);
  assert.equal(normalizeWorkspace({schemaVersion:1,settings:{doneAgeDays:7},projects:[],tasks:[]}).settings.remindersEnabled,false);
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

test('next occurrence steps daily, weekly and monthly with month-end clamp',()=>{
  assert.equal(nextOccurrence('2026-12-09',{freq:'daily',interval:1}),'2026-12-10');
  assert.equal(nextOccurrence('2026-12-09',{freq:'daily',interval:3}),'2026-12-12');
  assert.equal(nextOccurrence('2026-12-09',{freq:'weekly',interval:1}),'2026-12-16');
  assert.equal(nextOccurrence('2026-12-09',{freq:'weekly',interval:2}),'2026-12-23');
  assert.equal(nextOccurrence('2026-12-09',{freq:'monthly',interval:1}),'2027-01-09');
  assert.equal(nextOccurrence('2026-01-31',{freq:'monthly',interval:1}),'2026-02-28');
  assert.equal(nextOccurrence('2024-01-31',{freq:'monthly',interval:1}),'2024-02-29');
  assert.equal(nextOccurrence('2026-12-31',{freq:'monthly',interval:2}),'2027-02-28');
});
test('recurrence spawns a fresh instance advanced past the completion day',()=>{
  const t=task({title:'Water plants',due:'2026-12-01',recurrence:{freq:'daily',interval:1},checklist:[{id:'c',title:'Check soil',done:true}],links:[{id:'l',title:'Guide',url:'https://example.com/'}],important:true});
  const next=spawnRecurrence(t,'2026-12-09');
  assert.equal(next.due,'2026-12-10');
  assert.equal(next.status,'todo');
  assert.equal(next.completedAt,null);
  assert.equal(next.id===t.id,false);
  assert.equal(next.checklist[0].done,false);
  assert.equal(next.links[0].url,'https://example.com/');
  assert.equal(next.important,true);
  assert.deepEqual(next.recurrence,{freq:'daily',interval:1});
  assert.equal(spawnRecurrence(task({title:'Once'})),null);
  const weekly=spawnRecurrence(task({title:'W',due:'2026-12-07',recurrence:{freq:'weekly',interval:1}}),'2026-12-09');
  assert.equal(weekly.due,'2026-12-14');
});
test('completing a recurring task marks it done and appends the next instance',()=>{
  const r=task({title:'Daily',due:'2026-12-09',recurrence:{freq:'daily',interval:1},order:1024});
  const once=task({title:'Once',order:2048});
  const out=completeTask([r,once],r.id,'2026-12-09');
  assert.equal(out.length,3);
  assert.equal(out.find(t=>t.id===r.id).status,'done');
  assert.ok(out.find(t=>t.id===r.id).completedAt);
  const next=out.find(t=>t.title==='Daily'&&t.id!==r.id);
  assert.equal(next.status,'todo');
  assert.equal(next.due,'2026-12-10');
  assert.ok(next.order>2048);
  assert.deepEqual(completeTask([once],once.id,'2026-12-09').map(t=>t.id),[once.id]);
  const arr=[once];
  assert.equal(completeTask(arr,'missing','2026-12-09'),arr);
});
test('recurrence validation accepts missing recurrence and rejects bad values',()=>{
  const w=emptyWorkspace();
  w.tasks.push(task({title:'Old shape'}));
  assert.ok(validateWorkspace(w));
  const bad=task({title:'Bad',recurrence:{freq:'yearly',interval:1}});
  assert.throws(()=>validateWorkspace({schemaVersion:1,projects:[],tasks:[bad]}));
  const bad2=task({title:'Bad',recurrence:{freq:'daily',interval:0}});
  assert.throws(()=>validateWorkspace({schemaVersion:1,projects:[],tasks:[bad2]}));
  const bad3=task({title:'Bad',recurrence:{freq:'daily',interval:400}});
  assert.throws(()=>validateWorkspace({schemaVersion:1,projects:[],tasks:[bad3]}));
});

test('due groups split overdue, today and tomorrow and exclude done, archived and dateless',()=>{
  const day='2026-12-09';
  const mk=(title,due,status='todo',extra={})=>task({title,due,status,...extra});
  const tasks=[mk('Overdue','2026-12-08'),mk('Today','2026-12-09'),mk('Tomorrow','2026-12-10'),mk('Later','2026-12-11'),mk('Done overdue','2026-12-01','done',{completedAt:'2026-12-01T09:00:00Z'}),mk('Archived overdue','2026-12-01','todo',{archivedAt:'2026-12-02T00:00:00Z'}),mk('No due',''),mk('Inbox due','2026-12-09','todo',{inbox:true})];
  const g=dueGroups(tasks,day);
  assert.deepEqual(g.overdue.map(t=>t.title),['Overdue']);
  assert.deepEqual(g.today.map(t=>t.title),['Today','Inbox due']);
  assert.deepEqual(g.tomorrow.map(t=>t.title),['Tomorrow']);
});
test('due groups sort by due date then order',()=>{
  const a=task({title:'B',due:'2026-12-08',order:2048}),b=task({title:'A',due:'2026-12-07',order:1024}),c=task({title:'C',due:'2026-12-08',order:1024});
  assert.deepEqual(dueGroups([a,b,c],'2026-12-09').overdue.map(t=>t.title),['A','C','B']);
});
test('settings validation rejects non-boolean reminders flag',()=>{
  assert.throws(()=>validateWorkspace({schemaVersion:1,settings:{doneAgeDays:30,remindersEnabled:'yes'},projects:[],tasks:[]}));
  assert.ok(validateWorkspace({schemaVersion:1,settings:{doneAgeDays:30,remindersEnabled:true},projects:[],tasks:[]}));
});

test('checklist adding trims, appends unchecked, and ignores empty input',()=>{
  const t=task({title:'T',checklist:[{id:'a',title:'Done',done:true}]});
  const out=addChecklistItem(t,'  New item  ');
  assert.equal(out.length,2);
  assert.equal(out[1].title,'New item');
  assert.equal(out[1].done,false);
  assert.notEqual(out[1].id,'a');
  assert.equal(t.checklist.length,1);
  assert.equal(addChecklistItem(t,''),t.checklist);
  assert.equal(addChecklistItem(t,'   '),t.checklist);
  assert.equal(addChecklistItem(t,null),t.checklist);
});

test('corrupt restore: readable copy restores, garbage and invalid workspaces do not',()=>{
  const good=demoWorkspace();
  const raw=JSON.stringify(good);
  assert.equal(tryRestoreWorkspace(raw).tasks.length,good.tasks.length);
  assert.throws(()=>tryRestoreWorkspace('{this is not json!!!'));
  assert.throws(()=>tryRestoreWorkspace(JSON.stringify({schemaVersion:99,projects:[],tasks:[]})));
  assert.throws(()=>tryRestoreWorkspace(JSON.stringify({schemaVersion:1,projects:[],tasks:[task({title:'Bad',due:'2026-02-30'})]})));
  const entries=[{key:'axis.workspace.v1.corrupt.3000',raw:'{bad'},{key:'axis.workspace.v1.corrupt.2000',raw},{key:'axis.workspace.v1.corrupt.1000',raw:JSON.stringify(emptyWorkspace())}];
  const found=pickRestorableCopy(entries);
  assert.equal(found.key,'axis.workspace.v1.corrupt.2000');
  assert.equal(found.data.tasks.length,good.tasks.length);
  assert.equal(pickRestorableCopy([{key:'a',raw:'{bad'},{key:'b',raw:'[]'}]),null);
  assert.equal(pickRestorableCopy([]),null);
});

test('delete task removes only that task; delete project removes the project and its tasks',()=>{
  const p1=project({id:'p1',name:'P1'}),p2=project({id:'p2',name:'P2'});
  const a=task({title:'A',projectId:'p1'}),b=task({title:'B',projectId:'p1'}),c=task({title:'C',projectId:'p2'}),d=task({title:'D'});
  const w={schemaVersion:1,projects:[p1,p2],tasks:[a,b,c,d]};
  const out=deleteTask(w,a.id);
  assert.deepEqual(out.tasks.map(t=>t.id),[b.id,c.id,d.id]);
  assert.equal(out.projects.length,2);
  assert.deepEqual(deleteTask(w,'missing'),w);
  const out2=deleteProject(w,'p1');
  assert.deepEqual(out2.projects.map(p=>p.id),['p2']);
  assert.deepEqual(out2.tasks.map(t=>t.id),[c.id,d.id]);
  assert.deepEqual(deleteProject(w,'missing'),w);
  assert.equal(w.tasks.length,4);
});
