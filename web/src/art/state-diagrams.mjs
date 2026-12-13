// Compact, illustrative states: geometry only, no real records or controls.
// Same pen kit and semantic palette as the editorial plates. Text stays in HTML.
import {circle, group, path, rect, text} from './svg.mjs';
import {arrow, figure, label, rule, MONO} from './sketch.mjs';
import {palette} from './palette.mjs';

const outline=(x,y,w,h,p,active=false,extra={})=>rect(x,y,w,h,{rx:3,fill:'none',stroke:active?p.accent:p.borderStrong,'stroke-width':active?2.6:1.6,...extra});
const line=(x,y,w,p,active=false)=>rule(x,y,x+w,y,active?p.accent:p.borderStrong,2,{'stroke-linecap':'round'});
const tick=(x,y,p)=>path(`M${x} ${y}l6 6 12-14`,{fill:'none',stroke:p.accent,'stroke-width':2.8,'stroke-linecap':'round','stroke-linejoin':'round'});
const stack=(x,y,p)=>[outline(x,y,60,37,p),outline(x+7,y+7,60,37,p,false,{fill:p.card}),outline(x+14,y+14,60,37,p,true,{fill:p.card}),line(x+24,y+27,39,p,true),line(x+24,y+37,26,p)];
const shapes={
 board:p=>[...Array.from({length:3},(_,i)=>outline(33+i*67,66,57,74,p)),...Array.from({length:3},(_,i)=>line(43+i*67,77,37,p)),outline(102,44,53,24,p,true,{fill:p.card}),arrow(128,71,128,103,p.accent,{width:2,head:7})],
 inbox:p=>[path('M64 88l16-36h100l16 36v43H64zM64 88h42l8 12h32l8-12h42',{fill:'none',stroke:p.borderStrong,'stroke-width':2,'stroke-linejoin':'round'}),outline(105,36,50,35,p,true,{fill:p.card}),line(115,47,30,p,true),line(115,57,22,p),arrow(130,75,130,91,p.accent,{head:6,width:2})],
 focus:p=>[outline(60,50,140,82,p),outline(72,61,116,59,p,true),circle(88,78,4,{fill:p.accent}),line(100,78,69,p,true),line(88,95,82,p),line(88,106,46,p)],
 projects:p=>[...stack(56,52,p),outline(154,52,55,51,p),line(164,66,34,p),line(164,80,25,p)],
 archive:p=>[outline(54,80,112,53,p),outline(48,64,124,18,p),outline(90,97,40,11,p),outline(182,45,32,43,p,true),line(189,57,18,p,true),line(189,67,14,p),arrow(180,84,146,84,p.accent,{head:8,width:2})],
 filtered:p=>[outline(38,95,184,43,p),...Array.from({length:3},(_,i)=>outline(45+i*59,50,52,24,p,i===1)),...Array.from({length:3},(_,i)=>line(55+i*59,62,30,p,i===1)),rule(112,49,149,76,p.accent,2.5),arrow(130,78,130,91,p.borderStrong,{width:1.8,head:6})],
 unresolved:p=>[outline(44,55,172,72,p),line(59,73,105,p),line(59,91,85,p),rule(59,99,144,99,p.accent,2,{'stroke-dasharray':'2 5','stroke-linecap':'round'}),text('?',181,99,{font:`500 31px ${MONO}`,fill:p.accent,'text-anchor':'middle'})],
 goals:p=>[circle(130,61,24,{fill:'none',stroke:p.accent,'stroke-width':2.6}),path('M130 85v13H77v12M130 98h53v12',{fill:'none',stroke:p.borderStrong,'stroke-width':1.8}),...([77,183].map(x=>circle(x,125,15,{fill:'none',stroke:p.borderStrong,'stroke-width':1.8})))],
 decisions:p=>[outline(56,48,148,83,p),line(74,66,90,p),outline(75,82,19,19,p),tick(77,91,p),line(106,92,72,p,true),line(106,112,51,p)],
 activity:p=>[outline(42,55,62,70,p),outline(156,55,62,70,p),circle(73,73,7,{fill:'none',stroke:p.borderStrong,'stroke-width':2}),line(55,94,36,p),line(55,106,25,p),line(169,73,35,p),line(169,88,25,p),line(169,103,34,p),arrow(109,78,151,78,p.accent,{head:7,width:2}),arrow(151,101,109,101,p.borderStrong,{head:7,width:1.8})],
};
export const STATE_NAMES=Object.freeze(Object.keys(shapes));
/** @param {string} name @param {string} mode */
export function stateDiagram(name,mode='css'){
 if(!Object.hasOwn(shapes,name))throw new Error(`Unknown state illustration: ${name}`);
 const p=palette(mode);
 return figure({width:260,height:170,children:[outline(1,1,258,168,p,false,{stroke:p.border,'stroke-width':1,rx:3}),rule(18,29,242,29,p.line,1),...shapes[name](p)]});
}
// Full-sized explanatory plates for the three missing concepts. Larger labels
// and a single visual argument. Companion HTML supplies the meaning in use.
export const STATE_PLATES=Object.freeze({
 filtered:{title:'Filtered work',caption:'Change a filter to bring matching work back.'},
 unresolved:{title:'Unresolved request',caption:'Nothing changed. Edit the request or use Filters.'},
 goals:{title:'Goals',caption:'Name an outcome, then connect its subgoals.'},
});
export function statePlateBody(name,p){
 if(!Object.hasOwn(STATE_PLATES,name))throw new Error(`Unknown figure: ${name}`);
 const {title,caption}=STATE_PLATES[name];
 return [outline(1,1,518,338,p,false,{stroke:p.border,'stroke-width':1}),label(title,26,29,p,{size:12}),rule(26,41,494,41,p.line,1),group(shapes[name](p),{transform:'translate(65 3) scale(1.5)'}),rule(26,268,494,268,p.line,1),text(caption,26,298,{font:`400 12px ${MONO}`,fill:p.muted})];
}
