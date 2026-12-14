// Canonical URL codec. Flat visibility keys are the wire representation.
export const scalar={project:'all',goal:'all',priority:'all',q:'',view:'board',lens:'workflow',horizon:'runway',cards:'projects',backlog:'1',done:'1',slice:''};
export const groups={turn:['me','agent','outside','unassigned','blocked','check'],oversight:['watched','gated','alone'],gate:['money','people','send','account','safety'],status:['backlog','todo','progress','waiting','done'],effort:['xs','s','m','l','xl'],verification:['claimed','verified','none'],flag:['pinned','checklist','links','recurring','no-goal','inbox'],date:['overdue','today','week','none','any'],owner:null};
export const order=['project','goal','priority','q',...Object.keys(groups),'slice','view','lens','horizon','cards','backlog','done'];
export const details=Object.keys(groups);
function parseWire(raw){const p=new URLSearchParams(raw),s={...scalar},ignored=[];for(const [k,values] of Object.entries(groups)){s[k]=[];for(const rawVal of p.getAll(k)){const tokens=values&&rawVal.includes(',')&&rawVal.split(',').every(x=>x.trim()&&values.includes(x.trim()))?rawVal.split(',').map(x=>x.trim()):[rawVal];for(const v of tokens){if(!v.trim()||(values&&!values.includes(v))||(k==='owner'&&v!=='none'&&!/^(person|agent):.+$/.test(v))){ignored.push([k,v]);continue;}const value=k==='owner'&&v!=='none'?v.slice(0,v.indexOf(':')+1)+v.slice(v.indexOf(':')+1).trim().toLowerCase():v;if(!s[k].includes(value))s[k].push(value);}}s[k].sort((a,b)=>values?values.indexOf(a)-values.indexOf(b):a<b?-1:a>b?1:0);}
const enums={priority:['all','q1','q2','q3','q4','none'],view:['board','matrix'],lens:['workflow','turn'],horizon:['runway','all'],cards:['projects','tasks'],backlog:['0','1'],done:['0','1'],slice:['','today']};for(const k of Object.keys(scalar)){const vals=p.getAll(k);if(!vals.length)continue;const v=vals[0];if((enums[k]&&!enums[k].includes(v))||(['project','goal'].includes(k)&&!v.trim()))ignored.push([k,v]);else s[k]=v;for(const extra of vals.slice(1))ignored.push([k,extra]);}return {state:s,ignored};}
function serializeWire(s){const p=new URLSearchParams();for(const k of order){if(Array.isArray(s[k])){const vals=groups[k];for(const v of [...new Set(s[k])].sort((a,b)=>vals?vals.indexOf(a)-vals.indexOf(b):a<b?-1:a>b?1:0))p.append(k,v);}else if(s[k]!==scalar[k])p.set(k,s[k]);}return p.toString();}
function activeWire(s){return order.filter(k=>!['view','lens','horizon','cards','backlog','done'].includes(k)).flatMap(k=>Array.isArray(s[k])?s[k].map(v=>({key:k,value:v})):s[k]!==scalar[k]?[{key:k,value:s[k]}]:[]);}
function clearWire(s){return {...parseWire('').state,view:s.view,lens:s.lens,horizon:s.horizon,cards:s.cards,backlog:s.backlog,done:s.done};}
function removeWire(s,k,v){return {...s,[k]:Array.isArray(s[k])?s[k].filter(x=>x!==v):scalar[k]};}

export const filterKeys = [...order,'filters'];
const toWire = ({show,...s})=>({...s,backlog:show.backlog?'1':'0',done:show.done?'1':'0',slice:s.slice??''});
const fromWire = ({backlog,done,slice,...s})=>({...s,show:{backlog:backlog!=='0',done:done!=='0'},slice:slice||null});
export function parseFilters(raw){const {state,ignored}=parseWire(raw);return {state:fromWire(state),ignored};}
export const defaults=Object.freeze({...parseFilters('').state,show:Object.freeze({backlog:true,done:true}),...Object.fromEntries(details.map(k=>[k,Object.freeze([])]))});
export const serializeFilters=s=>serializeWire(toWire(s));
export const activeFilters=s=>activeWire(toWire(s));
export const clearFilters=s=>fromWire(clearWire(toWire(s)));
export const removeFilter=(s,k,v)=>fromWire(removeWire(toWire(s),k,v));
export const explicitFilters=raw=>filterKeys.some(k=>new URLSearchParams(raw).has(k));
export function filterURL(raw,state){const p=new URLSearchParams(raw);for(const k of filterKeys)p.delete(k);for(const [k,v] of new URLSearchParams(serializeFilters(state)))p.append(k,v);p.set('filters','1');return p.toString();}
export function patchFilters(state,patch){const wire=toWire(state);for(const [k,v] of Object.entries(patch)){if(!order.includes(k))continue;wire[k]=v??(details.includes(k)?[]:scalar[k]);}return parseFilters(serializeWire(wire)).state;}
export const actorKeys=['turn','oversight','gate','verification'];
export function unsupportedKeys(path,actorOn){const task=/^\/(board|inbox|focus|decisions|tower|archive)$/.test(path)||/^\/(projects|goals)\/[^/]+$/.test(path);const collection=/^\/(projects|goals)$/.test(path);const support=task?order.filter(k=>!['view','lens','horizon','cards','backlog','done','slice'].includes(k)||path==='/board'):collection?['project','goal','q','owner']:[];return order.filter(k=>!['view','lens','horizon','cards','backlog','done'].includes(k)&&(!support.includes(k)||(!actorOn&&[...actorKeys,'slice'].includes(k))));}
export function snapshot(raw,remembered){return parseFilters(explicitFilters(raw)?raw:remembered??'');}
export function storageKey(scope){return scope?'axis.filters.v1:'+scope:null;}
export function openingTier(facts){const mine=facts.filter(f=>f.turn==='me');return [mine.filter(f=>f.date.includes('overdue')),mine.filter(f=>f.date.includes('today')),mine.filter(f=>['todo','progress'].includes(f.status)),mine].find(a=>a.length)??[];}
export function matchFacts(f,s,unsupported=[],withoutPriority=false){for(const k of ['project','goal','priority'])if(!(withoutPriority&&k==='priority')&&!unsupported.includes(k)&&s[k]!=='all'&&!(Array.isArray(f[k])?f[k].includes(s[k]):s[k]===f[k]))return false;if(!unsupported.includes('q')&&s.q.trim()&&!f.search(s.q))return false;for(const k of details){if(unsupported.includes(k)||!s[k].length)continue;const vals=Array.isArray(f[k])?f[k]:[f[k]];if(!s[k].some(v=>vals.includes(v)))return false;}return true;}
export function restrictiveKey(facts,s,unsupported=[]){return [...new Set(activeFilters(s).map(c=>c.key))].filter(k=>!unsupported.includes(k)&&k!=='slice').map(k=>({key:k,removed:facts.length-facts.filter(f=>matchFacts(f,{...clearFilters(s),[k]:s[k]},unsupported)).length})).sort((a,b)=>b.removed-a.removed)[0]??null;}
