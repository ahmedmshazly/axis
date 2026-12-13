// OD-96 source integration guards. No schema shim, account access, or network.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync, spawnSync} from 'node:child_process';
import os from 'node:os';
import {ROUTES} from '../web/src/routes.mjs';
import {resolveAppUrl} from '../web/scripts/site-url.mjs';
import {activitySeenKey,readActivitySeen,writeActivitySeen,validSeen,SEEN_KEY} from '../src/features/tower/visit.mjs';
import {resolveTheme,THEME_KEY,THEMES} from '../src/theme.mjs';
import {recentKey} from '../src/features/search/palette-index.mjs';
import {storageKey} from '../src/features/filters/filter-state.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const json=p=>JSON.parse(read(p));
const now=new Date('2026-12-13T10:00:00Z'), before='2026-12-12T10:00:00.000Z';
const makeStorage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),data};};
test('completion marks never cross local, account A, account B, or legacy namespace',()=>{
 const s=makeStorage();s.setItem(SEEN_KEY,before);
 for(const scope of ['local','cloud:a','cloud:b',null])assert.equal(readActivitySeen(s,scope,now),null);
 assert.equal(writeActivitySeen(s,'cloud:a',before,now),true);assert.equal(readActivitySeen(s,'cloud:a',now),before);
 assert.equal(readActivitySeen(s,'cloud:b',now),null);assert.equal(readActivitySeen(s,'local',now),null);assert.equal(s.getItem(SEEN_KEY),before);
 assert.equal(writeActivitySeen(s,'local',before,now),true);assert.equal(readActivitySeen(s,'local',now),before);
 assert.equal(writeActivitySeen(s,null,before,now),false);assert.equal(readActivitySeen(s,null,now),null);
});
test('activity marks reject missing, invalid, future and denied storage',()=>{
 const s=makeStorage();assert.equal(validSeen(null,now),null);assert.equal(validSeen(0,now),null);assert.equal(validSeen('invalid',now),null);assert.equal(validSeen('2026-12-14',now),null);
 assert.equal(writeActivitySeen(s,'local','2026-12-14',now),false);assert.equal(s.data.size,0);
 const denied={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};assert.equal(readActivitySeen(denied,'local',now),null);assert.equal(writeActivitySeen(denied,'local',before,now),false);
});
test('activity, filter, palette storage namespaces are independent, with session-only unknown scope',()=>{
 const scopes=['local','cloud:a:b','cloud:a%3Ab'];const keys=scopes.flatMap(s=>[activitySeenKey(s),recentKey(s),storageKey(s)]);assert.equal(new Set(keys).size,9);
 for(const f of [activitySeenKey,recentKey,storageKey])assert.equal(f(null),null);
 const app=read('src/App.tsx'),cloud=read('src/cloud.tsx'),tower=read('src/features/tower/ControlTowerView.tsx');assert.match(app,/FilterProvider key=\{props\.filterScope/);assert.match(cloud,/key=\{user\.uid\}/);assert.match(cloud,/filterScope=\{`cloud:\$\{user\.uid\}`\}/);assert.match(tower,/readActivitySeen\(localStorage,filters\.scope\)/);assert.match(tower,/writeActivitySeen\(localStorage,filters\.scope,value\)/);
});
test('app and website CSP authorize exactly the current inline boot scripts',()=>{
 for(const [html,config] of [['index.html','vercel.json'],['web/index.html','web/vercel.json']]){
  const csp=json(config).headers.flatMap(x=>x.headers).find(x=>x.key==='Content-Security-Policy').value;
  const scripts=[...read(html).matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);assert.ok(scripts.length);
  const directive=csp.split(';').find(x=>x.trim().startsWith('script-src '));assert.ok(directive);assert.ok(!directive.includes("'unsafe-inline'"));
  for(const script of scripts)assert.ok(directive.includes(`'sha256-${createHash('sha256').update(script).digest('base64')}'`),html+' CSP digest mismatch');
 }
});
test('API Docker source and workspace dependency layout include the entire import closure',()=>{
 const recipe=read('Dockerfile');assert.match(recipe,/COPY package\*\.json \.\//);assert.match(recipe,/COPY web\/package\.json \.\/web\/package\.json/);assert.match(recipe,/RUN npm ci --omit=dev/);assert.match(recipe,/COPY api \.\/api/);assert.match(recipe,/COPY src \.\/src/);assert.equal(json('package-lock.json').packages.web.name,json('web/package.json').name);
 const visited=new Set();function walk(file){if(visited.has(file))return;visited.add(file);assert.ok(/^(src|api)\//.test(file));const source=read(file);for(const m of source.matchAll(/(?:from\s*|import\s*)['"](\.\.?\/[^'"]+)['"]/g)){walk(path.posix.normalize(path.posix.join(path.posix.dirname(file),m[1])));}}walk('api/server.mjs');assert.ok(visited.size>=18);
});
test('no-install preview fails explicitly when dist is absent, with no listening server',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'axis-preview-'));try{fs.mkdirSync(path.join(temp,'scripts'));fs.copyFileSync(path.join(root,'scripts/preview.mjs'),path.join(temp,'scripts/preview.mjs'));const r=spawnSync(process.execPath,[path.join(temp,'scripts/preview.mjs')],{encoding:'utf8',timeout:3000});assert.equal(r.status,1);assert.match(r.stderr,/No built application/);}finally{fs.rmSync(temp,{recursive:true,force:true});}
});
test('current website route tree and metadata registry agree, with no resurrected legacy routes',()=>{
 const app=read('web/src/App.tsx');const paths=[...app.matchAll(/<Route path="([^"]+)"/g)].map(m=>m[1]);assert.equal(new Set(paths).size,28);assert.deepEqual(paths.toSorted(),[...ROUTES.map(r=>r.path),'*'].toSorted());assert.ok(!paths.includes('/tour')&&!paths.includes('/getting-started'));assert.ok(!app.includes('./pages/tour.js')&&!app.includes('./pages/getting-started.js'));assert.ok(!app.includes('./pages/shared.js'));
});
test('theme default and choice contract agree; independent origins do not imply shared storage',()=>{
 assert.equal(THEME_KEY,'axis.theme');const web=read('web/src/theme.ts');assert.match(web,/THEME_KEY = 'axis.theme'/);assert.match(web,/\['dark', 'light', 'system'\]/);assert.deepEqual(THEMES,['dark','light','system']);for(const choice of ['dark','light'])assert.equal(resolveTheme(choice,true),choice);assert.equal(resolveTheme(null,false),'light');assert.equal(resolveTheme('system',false),'dark');assert.equal(resolveTheme('system',true),'light');assert.match(web,/return prefersLight \? 'light' : 'dark'/);assert.match(web,/return 'light';\s*}/);assert.match(read('web/src/main.tsx'),/src\/styles\/tokens\.css/);assert.equal(resolveAppUrl({}),'https://app.axis.lenu.me/');
});
test('approved eight feature CTA targets and exclusions stay aligned',()=>{
 for(const [page,target] of Object.entries({inbox:'/demo',board:'/demo','matrix-focus':'/demo',projects:'/demo',recurrence:'/how-it-works#step-06',search:'/demo',export:'/features/local-mode','local-mode':'/demo'})){
  const actions=read(`web/src/content/${page}.md`).split('## Actions')[1];assert.ok(actions.includes('`'+target+'`'),page);if(['recurrence','export'].includes(page))assert.ok(!actions.includes('`/demo`'),page);
 }
 const guide=read('web/src/pages/how-it-works.tsx');assert.match(guide,/step-0\$\{index \+ 1\}/);assert.match(guide,/sections\.slice\(0,6\)/);
});
test('pricing source, product caps, trial and sandbox wording align without changing entitlements',()=>{
 const domain=read('src/domain.mjs'),entitlements=read('src/entitlements.mjs'),pricing=read('web/src/pages/pricing.tsx');assert.match(domain,/free: Object\.freeze\(\{ projects: 5, activeTasks: 200 \}\)/);assert.match(domain,/pro: Object\.freeze\(\{ projects: 100, activeTasks: 500 \}\)/);assert.match(entitlements,/TRIAL_DAYS = 14/);assert.match(domain,/DEFAULT_DONE_AGE_DAYS = 30/);assert.match(pricing,/FREE = \{ projects: 5, tasks: 200, price: 0 \}/);assert.match(pricing,/PRO = \{ projects: 100, tasks: 500, monthly: 6, annual: 48 \}/);assert.match(pricing,/TRIAL_DAYS = 14/);assert.match(pricing,/Live payments are not available/);
 for(const page of ['pricing','faq','terms']){const md=read(`web/src/content/${page}.md`);assert.match(md,/\$6/);assert.match(md,/\$48/);assert.match(md,/14[- ]day/);assert.match(md,/sandbox/i);}
 const account=read('src/features/account/AccountView.tsx');assert.match(account,/Proposed Pro pricing is \$6 a month or \$48 a year/);assert.match(account,/once per eligible account/);assert.match(account,/Test monthly subscription \(\$6\)/);assert.match(account,/Test annual subscription \(\$48\)/);assert.doesNotMatch(account,/after a free 14-day trial/);assert.match(read('src/polar.mjs'),/https:\/\/sandbox-api\.polar\.sh\/v1/);
});
test('trust copy discloses workspace-scoped preferences and lists, not verifies, contact',()=>{
 const privacy=read('web/src/content/privacy.md');for(const term of ['filters','search text','opening-slice dismissal','recent command-palette selections','Agent activity completion mark','account-scoped','Older unscoped'])assert.ok(privacy.includes(term),term);
 assert.match(read('web/src/brand.ts'),/CONTACT_LISTED = true/);assert.match(read('web/src/content/contact.md'),/Delivery and response time are not guaranteed/);assert.match(read('web/src/content/privacy.md'),/Policy date: 13 December 2026\./);
});
test('prior naming and motion decisions remain intact',()=>{
 const countSrc=read('web/src/motion/count.tsx');assert.match(read('src/copy.mjs'),/"agentActivity": "Agent activity"/);assert.match(read('src/App.tsx'),/path="\/tower"/);assert.equal(SEEN_KEY,'axis.towerSeen');assert.doesNotMatch(countSrc,/requestAnimationFrame|useEffect/);assert.match(countSrc,/format \? format\(value\) : String\(value\)/);assert.match(read('package.json'),/"node": "24\.x"/);
});
