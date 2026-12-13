import { COPY } from '../../copy.mjs';
// Local deterministic Ask grammar. No network, no model, no mutation.
const norm=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
const clean=s=>s.trim().replace(/^[“"]|[”"]$/gu,'');
const values={status:['backlog','todo','progress','waiting','done'],turn:['me','agent','outside','unassigned','blocked','check'],oversight:['watched','gated','alone'],gate:['money','people','send','account','safety'],verification:['claimed','verified','none'],flag:['pinned','checklist','links','recurring','no-goal','inbox'],date:['overdue','today','week','none','any']};
const fixed=new Map(Object.entries({
 'what is waiting on me':['turn','me'],'waiting on me':['turn','me'],'my next moves':['turn','me'],'mine':['turn','me'],'my work':['turn','me'],'on me':['turn','me'],'for me':['turn','me'],'assigned to me':['turn','me'], 'agent':['turn','agent'],'agent next move':['turn','agent'],'outside':['turn','outside'],'unassigned':['turn','unassigned'],'blocked':['turn','blocked'],'to check':['turn','check'],
 'backlog':['status','backlog'],'not started':['status','backlog'],'to do':['status','todo'],'in progress':['status','progress'],'started':['status','progress'],'waiting':['status','waiting'],'parked':['status','waiting'],'done':['status','done'],'finished':['status','done'],'complete':['status','done'],
 'do now':['priority','q1'],'q1':['priority','q1'],'important and urgent':['priority','q1'],'plan':['priority','q2'],'q2':['priority','q2'],'important not urgent':['priority','q2'],'simplify':['priority','q3'],'q3':['priority','q3'],'urgent not important':['priority','q3'],'reconsider':['priority','q4'],'q4':['priority','q4'],'neither important nor urgent':['priority','q4'],'unclassified':['priority','none'],
 'overdue':['date','overdue'],'today':['date','today'],'this week':['date','week'],'no date':['date','none'],'undated':['date','none'],'has a date':['date','any'],
 'watched':['oversight','watched'],'gated':['oversight','gated'],'alone':['oversight','alone'],'claimed':['verification','claimed'],'verified':['verification','verified'],'not recorded':['verification','none'],
 'pinned':['flag','pinned'],'checklist':['flag','checklist'],'with a checklist':['flag','checklist'],'links':['flag','links'],'with links':['flag','links'],'repeats':['flag','recurring'],'repeating':['flag','recurring'],'recurring':['flag','recurring'],'no goal':['goal','none'],'inbox':['flag','inbox'],'personal':['project','personal'],
 ...Object.fromEntries(values.gate.flatMap(v=>[[v,['gate',v]],[v+' gates',['gate',v]],[v+' gate',['gate',v]]]))
}));
const sentence=/\b(what|is|are|everything|all|this|not|has|have|who|me|my|week|today|should|could|would|how|why|show|find|tell|please|waiting on)\b/u;
const unsupportedSyntax=/\b(except|without|unless|either|neither|both|tomorrow|next week|yesterday|late|before|after|between|last week)\b/u;
const mutation=/^(?:please\s+)?(?:delete|remove|create|add|complete|finish|archive|restore|move|assign|send|email|publish|export|change|update|mark|rename|schedule|pay|buy)\b/u;
const fail=(reason)=>({kind:'refused',reason});
/** @param {{projects?: {id:string,name:string,aliases?:string[]}[],goals?: {id:string,name:string,aliases?:string[]}[],owners?: {id:string,name:string,aliases?:string[]}[]}} input */
export function makeLexicon({projects=[],goals=[],owners=[]}){
 const entries=[...projects.map(e=>({...e,key:'project'})),...goals.map(e=>({...e,key:'goal'})),...owners.map(e=>({...e,key:'owner'}))];
 return entries.map(e=>({key:e.key,value:e.id,label:e.name,aliases:[...new Set([e.name,...(e.aliases??[])].map(norm).filter(Boolean))]}));
}
function resolveName(text,lex,key,choices,slot){
 const needle=norm(clean(text));if(!needle)return null;
 const pool=lex.filter(e=>!key||e.key===key);
 const tiers=[(a)=>a===needle,(a)=>(' '+a+' ').includes(' '+needle+' '),(a)=>a.startsWith(needle),(a)=>a.includes(needle)];
 for(const test of tiers){const hits=pool.filter(e=>e.aliases.some(test));if(!hits.length)continue;
  const distinct=hits.filter((e,i)=>hits.findIndex(x=>x.key===e.key&&x.value===e.value)===i);
  if(distinct.length===1)return {kind:'terms',terms:[[distinct[0].key,distinct[0].value]]};
  const selected=distinct.find(e=>choices[slot]===e.key+':'+e.value);
  if(selected)return {kind:'terms',terms:[[selected.key,selected.value]]};
  return {kind:'ambiguous',slot,needle,candidates:distinct.map(({key,value,label})=>({key,value,label,choice:key+':'+value}))};
 }return null;
}
function splitOutside(text,separator,protectPriority=false){const parts=[];let quote=false,start=0;for(let i=0;i<text.length;i++){if(text[i]==='"')quote=!quote;if(quote)continue;const m=text.slice(i).match(separator);if(m){if(protectPriority&&/and/i.test(m[0])&&/\bimportant$/i.test(text.slice(start,i).trim())&&/^urgent\b/i.test(text.slice(i+m[0].length)))continue;parts.push(text.slice(start,i).trim());i+=m[0].length-1;start=i+1;}}if(quote)return null;parts.push(text.slice(start).trim());return parts;}
const terms=(...t)=>({kind:'terms',terms:t});
function atom(raw,lex,choices,slot){
 const text=norm(raw), exact=fixed.get(text);
 // Canonical whole phrases beat connector and negation handling.
 if(exact)return terms(exact);
 const quoted=raw.startsWith('"')&&raw.endsWith('"')&&raw.slice(1,-1).indexOf('"')===-1;
 if(quoted){const r=resolveName(raw,lex,null,choices,slot);return r??terms(['q',clean(raw)]);}
 let m=text.match(/^(project|goal|owner|owned by|search)\s*:\s*(.+)$/u);
 if(m){const v=raw.slice(raw.indexOf(':')+1).trim();if(m[1]==='search')return terms(['q',clean(v)]);const key=m[1]==='owned by'?'owner':m[1];return resolveName(v,lex,key,choices,slot)??fail(`No ${key} matches that name.`);}
 m=text.match(/^everything (.+) (has not started|has finished|finished|is doing|is waiting)$/u);
 if(m){const r=resolveName(m[1],lex,'owner',choices,slot);return r?.kind==='terms'?terms(...r.terms,['status',{'has not started':'backlog','has finished':'done',finished:'done','is doing':'progress','is waiting':'waiting'}[m[2]]]):r??fail('I could not resolve that owner.');}
 if(/^(?:what is )?waiting on /u.test(text))return fail('Use waiting on me for Mine, or choose a responsibility in Filters. A named owner is not necessarily the next mover.');
 m=text.match(/^not (.+)$/u);if(m){const v=fixed.get(m[1]);if(v?.[0]==='status')return terms(...values.status.filter(x=>x!==v[1]).map(x=>['status',x]));return fail('Only negation of a Workflow status is supported. Open Filters to specify other values.');}
 if(unsupportedSyntax.test(text))return fail('That date or logical condition is not represented by the current filters. Try an available date or open Filters.');
 if(mutation.test(text))return fail('Ask only filters work. Use the existing task actions to make changes, or prefix literal text with search:.');
 const exactEntity=resolveName(raw,lex,null,choices,slot);
 // Exact full name wins. For a name plus suffix, match longest name prefix before loose whole-query lookup.
 if(exactEntity&&lex.some(e=>e.aliases.includes(text)))return exactEntity;
 for(const suffix of [' this week',' today',' overdue',' no date',' has a date',' work']){
  if(!text.endsWith(suffix))continue;
  const prefix=text.slice(0,-suffix.length).trim().replace(/\s+work$/i,'');const r=resolveName(prefix,lex,null,choices,slot);
  if(r)return r.kind==='terms'&&suffix!==' work'?terms(...r.terms,fixed.get(suffix.trim())):r;
 }
 if(exactEntity)return exactEntity;
 // Longest explicitly named alias followed by literal residual words.
 const aliases=[...new Set(lex.flatMap(e=>e.aliases))].filter(a=>text.startsWith(a+' ')).sort((a,b)=>b.length-a.length);
 if(aliases.length){const a=aliases[0],rest=raw.replace(/\s+/gu,' ').slice(a.length).trim();if(!sentence.test(norm(rest))&&!unsupportedSyntax.test(norm(rest))&&!mutation.test(norm(rest))){const r=resolveName(a,lex,null,choices,slot);return r?.kind==='terms'?terms(...r.terms,['q',rest]):r;}}
 if(sentence.test(text))return fail('I could not turn that sentence into filters. Nothing changed.');
 return terms(['q',raw.trim()]);
}
/** @param {string} raw @param {ReturnType<typeof makeLexicon>} lex @param {{choices?: Record<string,string>, unsupported?: string[]}} [opts] */
export function interpret(raw,lex,{choices={},unsupported=[]}={}){
 if(typeof raw!=='string'||!raw.trim())return fail('Enter a search or description. Nothing changed.');
 if(raw.length>240)return fail('Use a description of 240 characters or fewer.');
 const text=raw.normalize('NFKC').trim().replace(/[“”]/gu,'"');const n=norm(text);
 if(n.startsWith('search:'))return unsupported.includes('q')?fail('Search is not used on this page.'):clean(text.slice(7))?{kind:'preview',patch:{q:clean(text.slice(7))}}:fail('Enter text after search:.');
 if(/(?:^\b(?:and|or)\b|\b(?:and|or)$|^[,;]|[,;]$)/u.test(n))return fail('Use complete clauses and alternatives.');
 const andParts=fixed.has(n)?[text]:splitOutside(text,/^(?:\s+and\s+|\s*[,;]\s*)/iu,true);
 if(!andParts||andParts.some(x=>!x))return fail('Use complete clauses and paired quotation marks.');
 const patch={};
 for(const [i,clause] of andParts.entries()){
  const ors=splitOutside(clause,/^\s+or\s+/iu);if(!ors||ors.some(x=>!x))return fail('Use complete alternatives.');
  const resolved=[];for(const [j,word] of ors.entries()){const r=atom(word,lex,choices,`${i}:${j}`);if(!r||r.kind!=='terms')return r??fail('Nothing resolved.');resolved.push(r.terms);}
  const keys=[...new Set(resolved.flat().map(t=>t[0]))];if(ors.length>1&&(keys.length!==1||!values[keys[0]]&&keys[0]!=='owner'))return fail('OR is supported only within one multi-value filter group.');
  if(keys.some(k=>Object.hasOwn(patch,k)))return fail('Use OR for alternatives within one filter group; AND combines different groups.');
  for(const [key,value] of resolved.flat()){
   if(unsupported.includes(key))return fail(`The ${{turn:COPY.filter.nextMove,oversight:'Oversight',gate:'Gate',verification:'Verification',owner:COPY.filter.ownedBy,q:'Search'}[key]??key} filter is not used in this reading. Nothing changed.`);
   if(values[key]||key==='owner'){patch[key]=[...new Set([...(patch[key]??[]),value])];}
   else if(key in patch&&patch[key]!==value)return fail(`More than one ${key} value was requested. Choose one or open Filters.`);
   else patch[key]=value;
  }
 }
 return Object.keys(patch).length?{kind:'preview',patch}:fail('Nothing resolved.');
}
// A phrase sets only named keys. Undo is compare-and-swap, not a global reset.
export function propose(state,patch){return {...state,...patch};}
export function undoIfCurrent(current,transaction,signature){return signature(current)===transaction.after?transaction.before:null;}
