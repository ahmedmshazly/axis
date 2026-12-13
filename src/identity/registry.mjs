import { OBJECT_NAMES, MODIFIER_NAMES, HUES, TONES } from './vocabulary.mjs';
export { OBJECT_NAMES, MODIFIER_NAMES } from './vocabulary.mjs';
/** @typedef {import('./glyphs.mjs').Identity} Identity */
/** @typedef {import('./glyphs.mjs').ObjectName} ObjectName */
/** @typedef {import('./glyphs.mjs').ModifierName} ModifierName */
/** @typedef {import('./glyphs.mjs').Hue} Hue */
/** @typedef {import('./glyphs.mjs').Tone} Tone */
/** @typedef {{object:ObjectName,modifier:ModifierName,tone:Tone,alias:string}} IdentityChoice */
/** @typedef {IdentityChoice & {hue:Hue|null}} GoalIdentityChoice */
/** @typedef {{id:string,name:string,color?:string,createdAt?:string,goalId?:string|null,identity?:IdentityChoice|null}} ProjectInput */
/** @typedef {{id:string,title:string,parentId?:string|null,createdAt?:string,identity?:GoalIdentityChoice|null}} GoalInput */
/** @param {string} key */
export function stableHash(key) {
 let n=2166136261;
 for(let i=0;i<key.length;i++){n=Math.imul(n^key.charCodeAt(i),16777619);}
 return n>>>0;
}
/** @param {string} id @param {boolean} goal @returns {IdentityChoice} */
export function defaultChoice(id,goal=false){
 const key=(goal?'goal:':'project:')+id;
 return {object:OBJECT_NAMES[stableHash(key)%OBJECT_NAMES.length],modifier:MODIFIER_NAMES[stableHash(key+':modifier')%MODIFIER_NAMES.length],tone:'mid',alias:''};
}
/** @param {unknown} v @returns {v is IdentityChoice} */
export function validChoice(v){
 if(!v||typeof v!=='object')return false;
 const x=/** @type {Partial<IdentityChoice>} */(v);
 return OBJECT_NAMES.includes(/** @type {ObjectName} */(x.object))&&MODIFIER_NAMES.includes(/** @type {ModifierName} */(x.modifier))&&TONES.includes(/** @type {Tone} */(x.tone))&&typeof x.alias==='string'&&x.alias.length<=80;
}
/** @param {string|undefined|null} color @returns {Hue} */
const family=color=>HUES.find(h=>h===color)??'slate';
/** @param {ProjectInput[]} projects @param {GoalInput[]} goals */
export function buildIdentityRegistry(projects,goals=[]){
 /** @type {Map<string,Identity>} */ const byProject=new Map();
 /** @type {Map<string,Identity>} */ const byGoal=new Map();
 /** @type {Map<string,ProjectInput>} */ const linkedByGoal=new Map();
 for(const p of projects){
  const c=validChoice(p.identity)?p.identity:defaultChoice(p.id);
  byProject.set(p.id,{object:c.object,modifier:c.modifier,tone:c.tone,hue:family(p.color),short:c.alias.trim()||p.name,goal:false});
  if(p.goalId){const prior=linkedByGoal.get(p.goalId); if(!prior||p.id<prior.id)linkedByGoal.set(p.goalId,p);}
 }
 const goalById=new Map(goals.map(g=>[g.id,g]));
 /** @param {GoalInput} g @returns {Hue} */
 function inheritedHue(g){
  /** @type {Set<string>} */const seen=new Set();
  /** @type {GoalInput|undefined} */let current=g;
  while(current&&!seen.has(current.id)){
   seen.add(current.id);
   const linked=linkedByGoal.get(current.id);
   if(linked)return family(linked.color);
   current=goalById.get(current.parentId??'');
  }
  return 'slate';
 }
 for(const g of goals){
  const c=validChoice(g.identity)?g.identity:defaultChoice(g.id,true);
  const explicit=g.identity?.hue;
  const parent=goalById.get(g.parentId??'');
  const name=c.alias.trim()||g.title;
  const parentName=parent?(validChoice(parent.identity)&&parent.identity.alias.trim()||parent.title):'';
  byGoal.set(g.id,{object:c.object,modifier:c.modifier,tone:c.tone,hue:explicit&&HUES.includes(explicit)?explicit:inheritedHue(g),short:parentName?`${parentName} — ${name}`:name,goal:true});
 }
 // A short stable suffix disambiguates duplicate labels without exposing
 // full internal identifiers. Resolve even hash collisions within a group.
 /** @param {Map<string,Identity>} map @param {{id:string,name:string}[]} entities */
 function distinguish(map,entities){
  /** @type {Map<string,string[]>} */const groups=new Map();
  for(const e of entities){const i=map.get(e.id);if(!i)continue;const k=i.short.normalize('NFKC').trim().toLowerCase();const group=groups.get(k)||[];group.push(e.id);groups.set(k,group);}
  // Reserve all original labels: a generated suffix must not collide with
  // an unrelated literal alias that already contains that suffix.
  const used=new Set(groups.keys());
  for(const ids of groups.values()){
   if(ids.length<2)continue;
   for(const id of ids.sort()){
    const i=map.get(id);if(!i)continue;
    const code=stableHash(id).toString(36).padStart(7,'0');
    let candidate=`${i.short} · ${code.slice(-4)}`,attempt=0;
    while(used.has(candidate.normalize('NFKC').trim().toLowerCase()))candidate=`${i.short} · ${code}-${++attempt}`;
    used.add(candidate.normalize('NFKC').trim().toLowerCase());map.set(id,{...i,short:candidate});
   }
  }
 }
 distinguish(byProject,projects);distinguish(byGoal,goals.map(g=>({id:g.id,name:g.title})));
 return {projects:byProject,goals:byGoal};
}
/** @type {Identity} */
export const PERSONAL_IDENTITY={object:'person',modifier:'ring',hue:'slate',tone:'mid',short:'Personal',goal:false};
