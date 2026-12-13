import {stateDiagram} from '../../web/src/art/state-diagrams.mjs';
export type StateFigureName='board'|'inbox'|'focus'|'projects'|'archive'|'filtered'|'unresolved'|'goals'|'decisions'|'activity';
// Only closed, source-authored artwork. No task content or untrusted HTML.
// Adjacent real text and controls are the accessible equivalent.
export function StateFigure({name,compact=false}:{name:StateFigureName;compact?:boolean}){
 return <span className={`state-figure${compact?' state-figure-compact':''}`} data-state-figure={name} aria-hidden="true" dangerouslySetInnerHTML={{__html:stateDiagram(name)}}/>;
}
