// Local, deterministic relevance. No task writes, no external requests.
export const foldPalette = s => String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim().replace(/\s+/gu,' ');
const order=['Actions','Tasks','Projects','Goals'];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
export function indexPalette(rows){return rows.map(row=>({...row,searchLabel:foldPalette(row.label),searchAlias:foldPalette(row.alias),searchExtra:foldPalette(row.haystack)}));}
export function relevance(row,query){
 const q=foldPalette(query);if(!q)return 0;
 const {searchLabel:l,searchAlias:a,searchExtra:x}=row;
 if(l===q)return 100;if(a===q)return 95;
 if(l.startsWith(q))return 85;if(a.startsWith(q))return 80;
 if(l.includes(q))return 70;if(a.includes(q))return 65;
 const tokens=q.split(' '), primary=l+' '+a, all=primary+' '+x;
 if(tokens.every(t=>primary.includes(t)))return 60;
 if(x.includes(q))return 40;
 return tokens.every(t=>all.includes(t))?30:0;
}
export function searchPalette(index,query,expanded=false){
 const q=foldPalette(query);const matched=index.map(row=>({...row,score:relevance(row,q)})).filter(row=>q?row.score>0:row.group==='Actions');
 if(q)matched.sort((a,b)=>b.score-a.score||cmp(a.searchLabel,b.searchLabel)||cmp(a.key,b.key));
 const groups=order.map(heading=>{const all=matched.filter(r=>r.group===heading);const limit=heading==='Actions'?Infinity:heading==='Tasks'?12:5;return {heading,total:all.length,items:expanded?all:all.slice(0,limit)};}).filter(g=>g.total);
 if(q)groups.sort((a,b)=>(b.items[0]?.score??0)-(a.items[0]?.score??0)||order.indexOf(a.heading)-order.indexOf(b.heading));
 return {groups,total:matched.length,shown:groups.reduce((n,g)=>n+g.items.length,0)};
}
export function recentKey(scope){return scope?`axis.palette.recent.v2:${encodeURIComponent(scope)}`:null;}
export function resolveRecents(raw,index){
 let values;try{values=typeof raw==='string'?JSON.parse(raw):raw}catch{return []}
 if(!Array.isArray(values))return [];
 const map=new Map(index.filter(r=>r.group!=='Actions').map(r=>[r.key,r]));const seen=new Set();const out=[];
 for(const key of values){if(typeof key!=='string'||seen.has(key)||!map.has(key))continue;seen.add(key);out.push(key);if(out.length===5)break;}return out;
}
export function rememberRecent(key,previous,index){return resolveRecents([key,...previous],index);}
export function selectionKey(items,current){return items.some(x=>x.key===current)?current:items[0]?.key??null;}
export function moveSelection(items,current,delta){const i=items.findIndex(x=>x.key===current);return items[Math.max(0,Math.min(items.length-1,i<0?(delta>0?0:items.length-1):i+delta))]?.key??null;}
