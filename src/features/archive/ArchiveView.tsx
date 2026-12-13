import { COPY } from '../../copy.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFilters} from '../filters/use-filters.js';
import {IdentityLabel,useIdentityRegistry} from '../../components/Identity.js';
import {useAxis} from '../../state/axis.js';
import {Button} from '../../components/ui/index.js';
import {EmptyState,PageTitle} from '../../components/rows.js';
import {archivedLabel,pluralize} from '../../components/format.js';
import {archiveRows,archiveCounts,sortArchive,restoreArchived,ARCHIVE_BATCH} from './archive-contract.mjs';
import type {ArchiveRow} from './archive-contract.mjs';
const TYPES=['all','task','project'] as const;
const TYPE_LABEL={all:'All items',task:'Tasks',project:'Projects'};
const SORT_LABEL={newest:'Newest archived',oldest:'Oldest archived',name:'Item name',type:'Item type'};
export function ArchiveView(){
 const filters=useFilters();const {data,commit,openDetail,navigateTo,askDelete}=useAxis();
 const [kind,setKind]=useState<typeof TYPES[number]>('all'),[sort,setSort]=useState<keyof typeof SORT_LABEL>('newest'),[limit,setLimit]=useState(ARCHIVE_BATCH),[notice,setNotice]=useState('');
 const identities=useIdentityRegistry(data.projects,data.goals);
 const all=useMemo(()=>archiveRows(data),[data]);
 const matched=archiveRows(data,filters.match,p=>filters.matchCollection(p,'project'));
 const counts=archiveCounts(matched),total=archiveCounts(all);
 const rows=sortArchive(kind==='all'?matched:matched.filter(r=>r.kind===kind),sort);
 const active=filters.active.filter(c=>!filters.unsupported.includes(c.key));
 const partial=active.some(c=>['priority','status','turn','oversight','gate','verification','flag','date','slice'].includes(c.key));
 const signature=JSON.stringify(active),summary=useRef<HTMLParagraphElement>(null),returnFocus=useRef(false);
 useEffect(()=>setLimit(ARCHIVE_BATCH),[signature,kind,sort]);
 useEffect(()=>{if(returnFocus.current){returnFocus.current=false;summary.current?.focus({preventScroll:true});}},[data]);
 const restore=(r:ArchiveRow)=>{returnFocus.current=true;const ok=commit(w=>restoreArchived(w,r),r.kind==='task'?'Task restored':'Project restored',true,true);if(!ok){returnFocus.current=false;setNotice('Not restored. The record may have changed or the save was refused. Review it and try again.');}else setNotice('');};
 return <div className="page archive-page"><PageTitle title="Archive" sub="Keep the record without cluttering your work. Restore items when you need them again."/>
 <section className="archive-summary" aria-label="Archive summary"><div className="archive-summary-head"><div><span className="eyebrow">RECOVERY / RECORDS</span><p className="archive-total"><strong>{total.all}</strong> {pluralize(total.all,'archived item')}</p></div><p>Archiving is reversible. Deleting removes the record and may also remove related work.</p></div><div className="archive-types" role="group" aria-label="Item type">{TYPES.map(k=><button key={k} type="button" aria-pressed={kind===k} className="archive-type" onClick={()=>setKind(k)}><span>{TYPE_LABEL[k]}</span><strong>{counts[k]}</strong></button>)}</div></section>
 <section className="archive-ledger" aria-labelledby="archive-ledger-title"><div className="archive-ledger-head"><div><h2 id="archive-ledger-title">Archived records</h2><p>Tasks retain their status. Projects restore as active. Archived goals remain in Goals.</p></div><label className="archive-sort">Sort by<select value={sort} onChange={e=>setSort(e.target.value as keyof typeof SORT_LABEL)}>{Object.entries(SORT_LABEL).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>
 <p ref={summary} tabIndex={-1} aria-live="polite" className="archive-count" data-testid="archive-count">{rows.length} {pluralize(rows.length,'item')} archived{rows.length!==total.all?` · ${total.all} across workspace`:''}{rows.length>limit?` · Showing ${limit}`:''}</p>
 {partial?<p className="archive-note">Task-specific filters do not apply to archived project records.</p>:null}{notice?<p className="archive-note" role="status">{notice}</p>:null}
 {rows.length?<div className="archive-table-wrap"><table className="archive-table" role="table"><caption className="ui-visually-hidden">Archived items</caption><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col" aria-sort={sort==='name'?'ascending':undefined}>Item</th><th role="columnheader" scope="col" aria-sort={sort==='type'?'ascending':undefined}>Type</th><th role="columnheader" scope="col" aria-sort={sort==='newest'?'descending':sort==='oldest'?'ascending':undefined}>Archived (UTC)</th><th role="columnheader" scope="col">Recovery</th></tr></thead><tbody role="rowgroup">{rows.slice(0,limit).map(r=><tr role="row" key={`${r.kind}:${r.id}`}><td role="cell"><button type="button" className="archive-item" dir="auto" onClick={()=>r.kind==='task'?openDetail(r.id,rows.filter(x=>x.kind==='task').map(x=>x.id),'Archive'):navigateTo(`/projects/${r.id}`)}>{r.kind==='project'&&identities.projects.has(r.id)?<IdentityLabel identity={identities.projects.get(r.id)!} fullName={r.name}/>:r.name}</button><p className="archive-context" dir="auto">{r.context}</p></td><td role="cell"><span className={`archive-chip ${r.kind}`}>{r.kind==='task'?'Task':'Project'}</span></td><td role="cell"><span className="archive-date">{archivedLabel(r.archivedAt)||'Not recorded'}</span></td><td role="cell"><p className="archive-restore-hint">{r.restoreHint}</p><div className="archive-actions"><Button ariaLabel={`${r.kind==='task'?COPY.action.restoreTask:COPY.action.restoreProject}: ${r.name}`} onClick={()=>restore(r)}>{r.kind==='task'?COPY.action.restoreTask:COPY.action.restoreProject}</Button><Button className="button danger" ariaLabel={`${r.kind==='task'?COPY.action.deleteTask:COPY.action.deleteProject}: ${r.name}`} onClick={()=>askDelete(r.kind,r.id,r.token)}>{r.kind==='task'?COPY.action.deleteTask:COPY.action.deleteProject}</Button></div></td></tr>)}</tbody></table></div>:<div className="archive-empty"><EmptyState figure={!total.all?'archive':active.length?'filtered':undefined} title={!total.all?COPY.empty.archiveTitle:active.length?'No matching archived items':'No archived '+(kind==='task'?'tasks':'projects')} sub={!total.all?COPY.empty.archiveBody:active.length?'Clear the applied filters or select another item type.':'Select All items to see the rest of the archive.'} action={<Button onClick={!total.all?()=>navigateTo('/board'):active.length?filters.clear:()=>setKind('all')}>{!total.all?'Open board':active.length?'Clear filters':'Show all items'}</Button>}/></div>}
 {rows.length>limit?<div className="archive-more"><Button onClick={()=>setLimit(n=>n+ARCHIVE_BATCH)}>Show {Math.min(ARCHIVE_BATCH,rows.length-limit)} more</Button></div>:null}</section></div>;
}
