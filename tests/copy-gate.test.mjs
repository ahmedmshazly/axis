import test from 'node:test';import assert from 'node:assert/strict';
import {inspectCopy,scanCopy} from '../scripts/check-copy.mjs';
const fail=(code,rule)=>assert.ok(inspectCopy(code).findings.some(f=>f.rule===rule),code);
test('source gate rejects each documented violation',()=>{fail('<Button>Focus</Button>','R1');fail('<EmptyState title="None"/>','R2');fail('<span>Q1</span>','R3');fail('<span className="lane-count">{n}</span>','R3');fail('const label="Whose move"','R4/R5');fail('notify("Saved")','R5');});
test('source gate accepts qualified labels and ignores comments',()=>{const result=inspectCopy('// Whose move\nconst a=<><Button aria-label="Open Focus">Focus</Button><EmptyState title="None" action={<Button>Add task</Button>}/><span>Do now · Q1</span><span className="lane-count">{n} tasks</span></>');assert.deepEqual(result.findings,[]);});
test('all current application sources pass the language gate',()=>{assert.deepEqual(scanCopy().findings,[]);});
