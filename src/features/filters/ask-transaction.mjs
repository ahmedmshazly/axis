import {serializeFilters,patchFilters,removeFilter,activeFilters,matchFacts} from './filter-state.mjs';
// Pure guard: observe a route/data revision, allowing precisely the expected
// navigation from an internal filter commit. Any other observation invalidates.
export function observeGuard(previous, observation){
 if(!previous)return {revision:0,observation,pending:null};
 const old=previous.observation;
 const changed=Object.keys(observation).some(k=>observation[k]!==old[k]);
 if(!changed)return previous;
 const sameContext=['scope','path','hash','facts','actor'].every(k=>old[k]===observation[k]);
 const own=previous.pending&&sameContext&&observation.search===previous.pending.search&&observation.signature===previous.pending.signature;
 return {revision:previous.revision+(own?0:1),observation,pending:null};
}
export function startGuardCommit(guard,search,state){return {...guard,revision:guard.revision+1,pending:{search,signature:serializeFilters(state)}};}
export function guardAllows(guard,revision){return !guard.pending&&guard.revision===revision;}
export function proposal(state,patch){return patchFilters(state,patch);}
export function proposedChips(state,patch){return activeFilters(proposal(state,patch)).filter(c=>Object.hasOwn(patch,c.key));}
export function removeProposed(state,patch,key,value){const next=removeFilter(proposal(state,patch),key,value);const result={...patch};if(!activeFilters(next).some(c=>c.key===key))delete result[key];else result[key]=next[key];return result;}
export function matchFilterState(f,state,unsupported,sliceIds,withoutPriority=false){return !!f&&matchFacts(f,state,unsupported,withoutPriority)&&(!state.slice||unsupported.includes('slice')||sliceIds.has(f.id));}
