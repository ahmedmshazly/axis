import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ProjectIdentitySchema,GoalIdentitySchema} from '../src/schema.mjs';
import {defaultChoice} from '../src/identity/registry.mjs';
import {project,goal,normalizeWorkspace,validateWorkspace} from '../src/domain.mjs';
test('strict optional identity metadata parses legacy, explicit reset and choices',()=>{
 const c=defaultChoice('p');assert.equal(ProjectIdentitySchema.safeParse(undefined).success,true);assert.equal(ProjectIdentitySchema.safeParse(null).success,true);assert.equal(ProjectIdentitySchema.safeParse(c).success,true);
 for(const bad of [{...c,object:'invalid'},{...c,alias:'x'.repeat(81)},{...c,extra:true},{...c,hue:'mint'}])assert.equal(ProjectIdentitySchema.safeParse(bad).success,false);
 assert.equal(GoalIdentitySchema.safeParse({...c,hue:null}).success,true);assert.equal(GoalIdentitySchema.safeParse({...c,hue:'invalid'}).success,false);
});
test('workspace validation and normalization retain explicitly saved identity metadata',()=>{
 const p=project({name:'Synthetic project',identity:defaultChoice('p')});const g=goal({title:'Synthetic goal',identity:{...defaultChoice('g',true),hue:'blue'}});
 const w={schemaVersion:2,tasks:[],projects:[p],goals:[g],milestones:[]};validateWorkspace(w);const next=normalizeWorkspace(JSON.parse(JSON.stringify(w)));assert.deepEqual(next.projects[0].identity,p.identity);assert.deepEqual(next.goals[0].identity,g.identity);
});

test('confirmed older import explicitly resets omitted metadata rather than retaining stale choices',async()=>{
 const {prepareWorkspaceImport}=await import('../src/goals.mjs');
 const w={schemaVersion:2,tasks:[],projects:[project({name:'Legacy project'})],goals:[goal({title:'Legacy goal'})],milestones:[]};
 const imported=prepareWorkspaceImport(w);assert.equal(imported.projects[0].identity,null);assert.equal(imported.goals[0].identity,null);
});
