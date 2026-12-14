import {createContext,useContext,useEffect,useMemo,useRef,useCallback,useState} from 'react';
import type {ReactNode} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {useAxis} from '../../state/axis.js';
import {localToday} from '../../horizon.mjs';
import {snapshot,storageKey,serializeFilters,filterURL,patchFilters,activeFilters,unsupportedKeys,clearFilters,removeFilter,matchFacts,openingTier,explicitFilters} from './filter-state.mjs';
import {observeGuard,startGuardCommit,guardAllows,matchFilterState} from './ask-transaction.mjs';
import {taskFacts,entityFacts} from './filter-facts.mjs';
import type {Task,Project,Goal} from '../../schema.js';
const read=(key:string|null)=>{try{return key?localStorage.getItem(key):null}catch{return null}};
const write=(key:string|null,value:string)=>{try{if(key)localStorage.setItem(key,value)}catch{/* unavailable storage is session-only */}};
export type FilterState={project:string;goal:string;priority:string;q:string;status:string[];effort:string[];turn:string[];owner:string[];oversight:string[];gate:string[];verification:string[];date:string[];flag:string[];view:string;lens:string;horizon:string;cards:string;show:{backlog:boolean;done:boolean};slice:string|null};
type Context = {scope:string|null;revision:number; ready:boolean; guardedPatch:(revision:number,p:Record<string,string|string[]|null>)=>number|null; guardedRestore:(revision:number,s:FilterState)=>boolean; matchState:(t:Task,s:FilterState,withoutPriority?:boolean)=>boolean; state:FilterState; ignored:ReturnType<typeof snapshot>['ignored']; unsupported:string[]; active:ReturnType<typeof activeFilters>; patch:(p:Record<string,string|string[]|null>,replace?:boolean)=>void; clear:()=>void; remove:(key:string,value:string)=>void; match:(t:Task,withoutPriority?:boolean)=>boolean; matchCollection:(t:Project|Goal,kind:'project'|'goal')=>boolean; facts:Map<string,ReturnType<typeof taskFacts>>; sliceIds:Set<string>; proposeSlice:boolean; dismissSlice:()=>void};
const FiltersContext=createContext<Context|null>(null);
export function FilterProvider({scope,children}:{scope:string|null;children:ReactNode}){
 const {data}=useAxis(), location=useLocation(), navigate=useNavigate();
 const key=storageKey(scope);const [memory,setMemory]=useState(()=>read(key)??'');
 const parsed=useMemo(()=>snapshot(location.search,memory),[location.search,memory]);
 const state=parsed.state as unknown as FilterState; const latest=useRef(state);latest.current=state;
 const actorOn=data.settings?.actorModel==='on';const unsupported=useMemo(()=>unsupportedKeys(location.pathname,actorOn),[location.pathname,actorOn]);
 const [day,setDay]=useState(()=>localToday(data.settings));useEffect(()=>{const update=()=>setDay(localToday(data.settings));const timer=window.setInterval(update,30000);window.addEventListener('focus',update);return()=>{window.clearInterval(timer);window.removeEventListener('focus',update)}},[data.settings]);
 const facts=useMemo(()=>new Map(data.tasks.map(t=>[t.id,taskFacts(t,data,day)])),[data.tasks,data.projects,data.goals,day]);
 const sliceIds=useMemo(()=>{const projectById=new Map<string,Project>(data.projects.map(p=>[p.id,p]));const eligible=data.tasks.filter(t=>!t.archivedAt&&!t.inbox&&(!t.projectId||!['archived','on hold','completed'].includes(projectById.get(t.projectId)?.status??'')));return new Set<string>(openingTier(eligible.map(t=>facts.get(t.id)!)).map((f:{id:string})=>f.id))},[data.tasks,data.projects,facts]);
 const guard=useRef<ReturnType<typeof observeGuard>|null>(null);
 guard.current=observeGuard(guard.current,{scope,path:location.pathname,hash:location.hash,search:location.search,locationKey:location.key,signature:serializeFilters(state),facts,actor:actorOn});
 const active=activeFilters(state);const [dismissed,setDismissed]=useState(()=>read(key?key+':dismiss':null));
 useEffect(()=>{if(explicitFilters(location.search)){const serialized=serializeFilters(state);setMemory(serialized);write(key,serialized)}},[location.search,key,state]);
 useEffect(()=>{if(location.pathname==='/board'&&!explicitFilters(location.search)&&memory){navigate({pathname:location.pathname,search:'?'+filterURL(location.search,state),hash:location.hash},{replace:true})}},[location.pathname,location.search,location.hash,memory,state,navigate]);
 const commit=useCallback((next:typeof state,replace=true)=>{latest.current=next;const query=filterURL(location.search,next);guard.current=startGuardCommit(guard.current!,'?'+query,next);navigate({pathname:location.pathname,search:'?'+query,hash:location.hash},{replace})},[location.pathname,location.search,location.hash,navigate]);
 const patch=useCallback((p:Record<string,string|string[]|null>,replace=true)=>commit(patchFilters(latest.current,p) as unknown as FilterState,replace),[commit]);
 const dismissSlice=()=>{setDismissed(day);write(key?key+':dismiss':null,day);patch({slice:null})};
 const matchState=useCallback((t:Task,s:FilterState,withoutPriority=false)=>matchFilterState(facts.get(t.id),s,unsupported,sliceIds,withoutPriority),[facts,unsupported,sliceIds]);
 const match=useCallback((t:Task,withoutPriority=false)=>matchState(t,state,withoutPriority),[matchState,state]);
 const guardedPatch=(revision:number,p:Record<string,string|string[]|null>)=>{if(!guardAllows(guard.current!,revision))return null;patch(p,false);return guard.current!.revision;};
 const guardedRestore=(revision:number,s:FilterState)=>{if(!guardAllows(guard.current!,revision))return false;commit(s,false);return true;};
 const matchCollection=(t:Project|Goal,kind:'project'|'goal')=>matchFacts(entityFacts(t,kind,data),state,[...unsupported,...(location.pathname==='/archive'?['priority', 'status','turn','oversight','gate','verification','flag','date','slice']:[])]);
 return <FiltersContext.Provider value={{scope,revision:guard.current!.revision,ready:!guard.current!.pending,guardedPatch,guardedRestore,matchState,state,ignored:parsed.ignored,unsupported,active,patch,clear:()=>commit(clearFilters(latest.current) as unknown as FilterState),remove:(k,v)=>commit(removeFilter(latest.current,k,v) as unknown as FilterState),match,matchCollection,facts,sliceIds,proposeSlice:location.pathname==='/board'&&actorOn&&!explicitFilters(location.search)&&!active.length&&dismissed!==day&&sliceIds.size>0,dismissSlice}}>{children}</FiltersContext.Provider>;
}
export function useFilters(){const value=useContext(FiltersContext);if(!value)throw Error('FilterProvider missing');return value;}
