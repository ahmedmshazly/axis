import {glyphBody} from '../../../src/identity/glyphs.mjs';
import {palette} from './palette.mjs';
import {group,rect,text,circle} from './svg.mjs';
import {figure,rule,label,SANS,MONO} from './sketch.mjs';
// A deliberately fictional board excerpt: counts describe exactly the three
// cards visible. This is an asset for the pending website design, not a layout.
export function boardStudy(mode='css'){
 const p=palette(mode),rows=[['To do','Read chapter','Book Club','page'],['In progress','Plan irrigation','Garden','plot'],['Waiting','Confirm date','Studio','browser']];
 const parts=[rect(1,1,518,338,{rx:3,fill:p.card,stroke:p.border,'stroke-width':1}),label('Workflow / example',22,30,p,{size:12}),rule(22,43,498,43,p.line,1)];
 rows.forEach(([lane,title,project,object],i)=>{
  const x=22+i*161,accent=i===1;
  parts.push(rect(x,64,154,220,{rx:3,fill:'none',stroke:p.border,'stroke-width':1.2}),text(lane,x+10,85,{font:`500 12px ${SANS}`,fill:p.ink}),text('1',x+140,85,{font:`500 12px ${MONO}`,fill:p.muted,'text-anchor':'end'}),rule(x+10,96,x+144,96,p.line,1),rect(x+8,108,138,86,{rx:3,fill:p.card,stroke:accent?p.accent:p.borderStrong,'stroke-width':accent?1.8:1.1}),text(title,x+17,133,{font:`600 13px ${SANS}`,fill:p.ink}),group(glyphBody({object,modifier:'dot',hue:'slate',tone:'mid',short:project,goal:false},false,16),{transform:`translate(${x+17} 151) scale(.67)`,fill:'none',stroke:p.muted,'stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round'}),text(project,x+39,164,{font:`400 11px ${SANS}`,fill:p.muted}),circle(x+17,181,2.6,{fill:accent?p.accent:p.borderStrong}));
 });
 parts.push(text('Three tasks. One clear reading of the work.',22,312,{font:`400 12px ${MONO}`,fill:p.muted}));
 return figure({width:520,height:340,title:'Example Workflow board: three tasks in three visible lanes',desc:'To do: Read chapter. In progress: Plan irrigation. Waiting: Confirm date. Each lane has one example task and a project glyph.',children:parts});
}
