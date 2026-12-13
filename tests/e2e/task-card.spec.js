import {test,expect} from '@playwright/test';
import {emptyWorkspace,project,task,goal,dateOffset} from '../../src/domain.mjs';
async function open(page,mode='on') {
 const w=emptyWorkspace();w.settings={...w.settings,actorModel:mode};
 w.goals=[goal({id:'g1',title:'Release outcome',targetDate:dateOffset(7),owners:[{kind:'person',name:'Review team'}]})];
 w.projects=[project({id:'p1',name:'Example project',status:'active',goalId:'g1'})];
 w.tasks=[task({id:'t1',title:'Legacy planning example',projectId:'p1',status:'todo',due:dateOffset(-2),important:true,urgent:false}),task({id:'t2',title:'Explicit deadline example',projectId:'p1',status:'waiting',expectedDate:dateOffset(-3),deadline:dateOffset(-1),waitingReason:'A long reason requiring confirmation from the source team before the work can proceed',actor:'agent',oversight:'watched',important:true,urgent:true})];
 await page.addInitScript(doc=>{if(!localStorage.getItem('axis.workspace.v1'))localStorage.setItem('axis.workspace.v1',doc);localStorage.setItem('axis.firstRun','seen');},JSON.stringify(w));await page.goto('/board');
}
const card=(page,title)=>page.locator('.task-card').filter({has:page.getByRole('button',{name:title,exact:true})});
test('card date meaning, inherited goal owner and waiting preview',async({page})=>{
 await open(page);const legacy=card(page,'Legacy planning example'),commitment=card(page,'Explicit deadline example');
 await expect(legacy.locator('.card-dates')).toContainText('Expected');await expect(legacy.locator('.card-dates')).toContainText('Late against plan');await expect(legacy.locator('.card-dates')).not.toContainText('Overdue');
 await expect(commitment.locator('.card-dates')).toContainText('Deadline');await expect(commitment.locator('.card-dates')).toContainText('Overdue');await expect(commitment.locator('.card-dates')).toContainText('Expected');
 await expect(legacy.locator('.card-owners')).toContainText('Review team');await expect(legacy.locator('.card-owners')).toContainText('from Release outcome');
 await expect(commitment.locator('.card-waiting .ui-visually-hidden')).toContainText('before the work can proceed');await expect(commitment.locator('.actor-detail')).toContainText('Watched');
 await legacy.getByRole('button',{name:'Complete Legacy planning example'}).click();await expect(legacy.getByRole('button',{name:'Reopen Legacy planning example'})).toBeVisible();await expect(legacy.locator('.card-dates')).not.toContainText('Late against plan');
 await legacy.getByRole('button',{name:'Reopen Legacy planning example'}).click();await expect(legacy.getByRole('button',{name:'Complete Legacy planning example'})).toBeVisible();
});
test('card menu retains actions and restores focus on Escape',async({page})=>{await open(page);const trigger=page.getByRole('button',{name:'Task actions for Legacy planning example'});await trigger.click();await expect(page.getByRole('menuitem',{name:'Open task',exact:true})).toBeVisible();await expect(page.getByRole('menuitem',{name:'Delete task',exact:true})).toBeVisible();await expect(page.getByRole('menuitem',{name:'Move to In progress'})).toBeVisible();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();});
test('actor-mode off hides actor marks without hiding accountability or priority',async({page})=>{await open(page,'off');const legacy=card(page,'Legacy planning example');await expect(legacy.locator('.actor-mark')).toHaveCount(0);await expect(legacy.locator('.card-owners')).toContainText('Review team');await expect(legacy.locator('.priority-pill')).toContainText('Plan');});
