import { Button } from '../../components/ui/index.js';
type Step = {id:string;label:string;done:boolean};
/** Compact guide inside Board's existing disclosure. No extra first-run modal. */
export function GettingStarted({steps,onProjects,onInbox,hasInbox}:{steps:Step[];onProjects:()=>void;onInbox:()=>void;hasInbox?:boolean}) {
  const next = steps.findIndex(s=>!s.done);
  return <section className="onboarding-guide" aria-labelledby="onboarding-title">
    <div className="onboarding-header"><h2 id="onboarding-title">Getting started</h2><span className="onboarding-count" aria-live="polite">{steps.filter(s=>s.done).length} of {steps.length} complete</span></div>
    <ol className="focus-checklist" aria-label="Getting started">
      {steps.map((step,i)=><li key={step.id} className={step.done?'done':''} aria-current={i===next?'step':undefined}>
        <span className="checklist-mark" aria-hidden="true">{step.done?'✓':i+1}</span><span>{step.label}{step.done?<span className="ui-visually-hidden"> (done)</span>:null}</span>
      </li>)}
    </ol>
    <div className="onboarding-next"><p>{next===0?'Add your first task, or start with an optional project template.':next===1?'Open a task to add a project, an expected date or a deadline.':'Open a task and complete it when the work is actually done.'}</p>
      {next===0||hasInbox?<Button className="button subtle" onClick={next===0?onProjects:onInbox}>{next===0?'Explore project templates':'Open Inbox'}</Button>:null}
    </div>
  </section>;
}
