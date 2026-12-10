import { chromium } from 'playwright-core';
import fs from 'node:fs';
const exe = fs.readdirSync(process.env.HOME+'/.cache/ms-playwright').find(d=>d.startsWith('chromium-')&&!d.includes('headless'));
const exePath = process.env.HOME+'/.cache/ms-playwright/'+exe+'/chrome-linux64/chrome';
console.log('chromium', exePath, fs.existsSync(exePath));
const browser = await chromium.launch({ executablePath: exePath, args:['--no-sandbox'] });
const page = await browser.newPage({ viewport:{width:1440,height:900} });
const errors=[]; page.on('pageerror', e=>errors.push(String(e))); page.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:4173/', {waitUntil:'networkidle'});
await page.getByRole('heading',{name:'Your board'}).waitFor({timeout:10000});
console.log('BOARD OK, title=', await page.title());
await page.screenshot({path:'/tmp/axis-desktop-board.png', fullPage:true});
console.log('board text sample:', (await page.locator('main').innerText()).slice(0,400).replace(/\n/g,' | '));
// capture -> inbox -> promote -> persist
await page.getByRole('button',{name:'New task',exact:true}).click();
await page.getByLabel('Task title').fill('Verify dist task');
await page.getByRole('button',{name:'Create task'}).click();
await page.locator('.nav-item').filter({hasText:'Inbox'}).click();
await page.locator('.task-row').filter({hasText:'Verify dist task'}).getByRole('button',{name:'Move to board'}).click();
await page.locator('.nav-item').filter({hasText:'Board'}).click();
await page.getByRole('button',{name:'Verify dist task',exact:true}).waitFor();
await page.reload(); await page.getByRole('button',{name:'Verify dist task',exact:true}).waitFor();
console.log('CAPTURE+PROMOTE+PERSIST OK');
// projects + section controls
await page.getByRole('link',{name:'Projects',exact:true}).click();
await page.getByRole('heading',{name:'Projects',exact:true}).waitFor();
await page.locator('.project-card').filter({hasText:'Garden Renovation'}).click();
await page.getByRole('heading',{name:'Garden Renovation',exact:true}).waitFor();
console.log('PROJECT OK, section buttons:', await page.getByRole('button',{name:/Move .* up/}).count(), await page.getByRole('button',{name:'Remove'}).count());
// section remove modal opens (do not confirm)
const removeBtn = page.getByRole('button',{name:'Remove'}).first();
if (await removeBtn.count()) { await removeBtn.click(); console.log('REMOVE MODAL:', await page.locator('.modal h2').innerText().catch(()=>'(none)')); await page.keyboard.press('Escape'); }
// search
await page.keyboard.press('Control+k');
await page.getByLabel('Search query').fill('timeline');
console.log('SEARCH timeline results:', await page.locator('.search-result').count());
// theme toggle + mobile
await page.setViewportSize({width:390,height:844});
await page.goto('http://127.0.0.1:4173/', {waitUntil:'networkidle'});
await page.getByRole('heading',{name:'Your board'}).waitFor();
const overflow = await page.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
console.log('MOBILE 390 overflow px:', overflow);
await page.screenshot({path:'/tmp/axis-mobile-board.png', fullPage:true});
console.log('PAGE ERRORS:', JSON.stringify(errors));
await browser.close();
