import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isPlainNavigation } from '../src/shell-navigation.mjs';
const click = {button:0, defaultPrevented:false, metaKey:false, altKey:false, ctrlKey:false, shiftKey:false};
test('normal navigation or keyboard-generated activation closes mobile navigation', () => {
  assert.equal(isPlainNavigation(click), true);
});
test('modified, prevented and non-primary clicks retain browser semantics', () => {
  for (const key of ['defaultPrevented','metaKey','altKey','ctrlKey','shiftKey']) {
    assert.equal(isPlainNavigation({...click, [key]:true}), false, key);
  }
  for (const button of [1,2]) assert.equal(isPlainNavigation({...click,button}), false);
});

import {shellCaptureContext,shellShortcut,sectionContains} from '../src/shell-navigation.mjs';
test('global and button capture use the same known active project context',()=>{
 const projects=[{id:'p1',status:'active'},{id:'p2',status:'archived'}];
 for(const path of ['/projects/p1','/projects/p1/'])assert.deepEqual(shellCaptureContext(path,projects),{projectId:'p1',inbox:false});
 for(const path of ['/board','/projects','/projects/p2','/projects/unknown','/goals/p1'])assert.deepEqual(shellCaptureContext(path,projects),{projectId:null,inbox:true});
});
test('shortcut ignores composing, repeated, prevented and edited capture',()=>{
 assert.equal(shellShortcut({key:'n'},false),'capture');assert.equal(shellShortcut({key:'n'},true),null);
 for(const k of ['isComposing','repeat','defaultPrevented','ctrlKey','metaKey','altKey','shiftKey'])assert.equal(shellShortcut({key:'n',[k]:true},false),null);
 assert.equal(shellShortcut({key:'n',keyCode:229},false),null);
 assert.equal(shellShortcut({key:'k',ctrlKey:true},true),'search');assert.equal(shellShortcut({key:'k',metaKey:true},false),'search');
 assert.equal(shellShortcut({key:'k',ctrlKey:true,isComposing:true},false),null);
});
test('section orientation is distinct from exact page selection',()=>{
 assert.ok(sectionContains('/projects/p1','/projects'));assert.ok(sectionContains('/goals/g1','/goals'));
 assert.ok(!sectionContains('/projects','/projects'));assert.ok(!sectionContains('/projects-other/p1','/projects'));assert.ok(!sectionContains('/board/p1','/board'));
});
