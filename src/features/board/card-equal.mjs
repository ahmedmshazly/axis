// Compare every render input and event callback. Correctness takes precedence
// over skipping paints; unstable drag callbacks require integrated profiling.
import { actorSignature } from '../../domain.mjs';
export const COMPARED_PROPS = ['task','subtasks','project','goal','day','view','dragging','dropTarget','highlight','goalId','goalLabel','showActor','move','setQuadrant','openDetail','askDelete','onGoalFilter','nextMove','onChangeNextMove','onOwnerFilter','onSnooze','effortLabel','runwayTag'];
const IDENTITY_FIELDS = ['object','modifier','hue','tone','short','goal'];
export const COMPARED_PARTIAL_PROPS = {drag:['active','dropTarget','handleProps','moveEarlier','moveLater'],projectIdentity:IDENTITY_FIELDS,goalIdentity:IDENTITY_FIELDS};
export const IGNORED_PROPS = [];
export function taskCardEqual(prev,next) {
  for(const key of COMPARED_PROPS) if(prev[key]!==next[key])return false;
  for(const [key,fields] of Object.entries(COMPARED_PARTIAL_PROPS)) {
    for(const field of fields) {
      if(key==='drag'&&field==='handleProps') {
        for(const f of ['onClick','onKeyDown','aria-label','aria-describedby']) if(prev.drag?.handleProps?.[f]!==next.drag?.handleProps?.[f])return false;
      } else if(prev[key]?.[field]!==next[key]?.[field])return false;
    }
  }
  if (!!prev.drag !== !!next.drag) return false;
  return actorSignature(prev.task,prev.project)===actorSignature(next.task,next.project);
}
