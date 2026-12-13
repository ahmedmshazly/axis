// Source-level product language gate. No app mount or Firebase required.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
let ts;
try { ts = require('typescript'); } catch (error) {
  if (!process.env.TYPESCRIPT_ROOT) throw error;
  ts = require(join(process.env.TYPESCRIPT_ROOT, 'typescript'));
}
const banned = /^(?:Something went wrong(?: on this screen)?|Nothing here yet|An error occurred|Whose move|Control Tower)(?:[.!])?$/i;
const priorityWords = {Q1:'Do now',Q2:'Plan',Q3:'Simplify',Q4:'Reconsider'};
const contextualCounts = new Set(['project-nav-count']); // Parent label PROJECTS supplies the noun.
export function inspectCopy(source, file='fixture.tsx') {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('.tsx')?ts.ScriptKind.TSX:file.endsWith('.ts')?ts.ScriptKind.TS:ts.ScriptKind.JS);
  const findings=[], inventory=[];
  const line=n=>ast.getLineAndCharacterOfPosition(n.getStart(ast)).line+1;
  const flag=(n,rule,detail)=>findings.push({file,line:line(n),rule,detail});
  const attrs=n=>new Map(n.attributes.properties.filter(ts.isJsxAttribute).map(a=>[a.name.getText(ast),a.initializer]));
  function inspectString(n,value,kind) {
    const s=value.trim(); if(!s)return;
    if(banned.test(s))flag(n,'R4/R5',s);
    if(kind!=='literal' || /\bQ[1-4]\b/.test(s)) {
      for(const [code,word] of Object.entries(priorityWords))if(new RegExp(`\\b${code}\\b`).test(s)&&!s.includes(word))flag(n,'R3',`${code} lacks ${word}`);
    }
    if(kind!=='literal')inventory.push({file,line:line(n),kind,text:s});
  }
  function visit(n) {
    if(ts.isJsxText(n))inspectString(n,n.getText(ast),'visible-text');
    if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)){
      const a=ts.isJsxAttribute(n.parent)?n.parent:null;
      const kind=a&&/^(?:title|sub|label|ariaLabel|aria-label|placeholder|hint|description)$/.test(a.name.getText(ast))?'ui-attribute':'literal';
      inspectString(n,n.text,kind);
    }
    if(ts.isCallExpression(n)&&/^(?:notify|setToast)$/.test(n.expression.getText(ast))){
      const first=n.arguments[0];if(first&&ts.isStringLiteral(first)&&first.text.trim().length<12)flag(n,'R5',`Short toast: ${first.text}`);
    }
    if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
      const name=n.tagName.getText(ast),a=attrs(n);
      if(name==='EmptyState'&&!a.has('action'))flag(n,'R2','EmptyState needs an explicit action');
      if(name==='EmptyState'&&a.get('action')?.getText(ast)==='{undefined}')flag(n,'R2','EmptyState action is undefined');
      if(ts.isJsxOpeningElement(n)){
        const children=n.parent.children.filter(c=>!ts.isJsxText(c)||c.getText(ast).trim());
        if((name==='Button'||name==='button')&&children.length===1&&ts.isJsxText(children[0])&&/^(Focus|Matrix|Board)$/.test(children[0].getText(ast).trim())&&!a.has('ariaLabel')&&!a.has('aria-label'))flag(n,'R1','Navigation button needs an action name');
        const className=a.get('className');
        if(name==='span'&&className&&ts.isStringLiteral(className)&&/(?:^|[ -])count(?:$|[ -])/.test(className.text)&&!contextualCounts.has(className.text)&&children.length===1&&ts.isJsxExpression(children[0])&&children[0].expression){
          const e=children[0].expression.getText(ast);
          if(/^[\w.]+(?:\[[\w.]+\])?$/.test(e)||/^\d+$/.test(e))flag(n,'R3','Bare count; add a noun or a documented contextual exception');
        }
      }
    }
    ts.forEachChild(n,visit);
  }
  visit(ast);return {findings,inventory};
}
export function scanCopy(root='src') {
  const findings=[],inventory=[];let files=0;
  function walk(dir){for(const e of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())walk(p);else if(/\.(tsx|ts|mjs)$/.test(p)&&!p.endsWith('.d.ts')){files++;const r=inspectCopy(readFileSync(p,'utf8'),p);findings.push(...r.findings);inventory.push(...r.inventory);}}}
  walk(root);return {files,findings,inventory};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){const result=scanCopy();if(process.argv.includes('--inventory'))console.log(JSON.stringify(result,null,2));else if(result.findings.length)console.error(result.findings);else console.log(`Product copy gate passed (${result.files} source files, ${result.inventory.length} literal UI strings inventoried).`);process.exitCode=result.findings.length?1:0;}
