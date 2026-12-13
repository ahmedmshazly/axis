import type { ReactNode } from 'react';
import { markSvg } from '../../../web/src/art/mark.mjs';

/** All signed-out and access-recovery states share one quiet, responsive frame. */
export function AuthFrame({title, text, children}: {title:string; text:string|null; children?:ReactNode}) {
  return <main className="auth-shell">
    <div className="auth-layout">
      <aside className="auth-context" aria-label="About Axis">
        <div className="auth-brand"><span aria-hidden="true" className="auth-mark" dangerouslySetInnerHTML={{__html:markSvg({size:32,tone:'ink',cut:'small',accentPeriod:true})}}/><span>Axis</span></div>
        <div className="auth-context-body"><span className="auth-kicker">A workspace for deliberate work</span><p className="auth-statement">Give every task<br/>a direction.</p><p>Capture what matters, organise it around your goals, and see what needs your attention next.</p></div>
        <div className="auth-orbit" aria-hidden="true"><i/><i/><i/><span/></div>
        <p className="auth-context-foot">Capture · Organise · Act</p>
      </aside>
      <section className="auth-card" aria-labelledby="auth-heading">
        <span className="auth-kicker auth-access-label">Workspace access</span>
        <h1 id="auth-heading">{title}</h1>
        {text ? <p className="auth-intro">{text}</p> : null}
        {children}
      </section>
    </div>
  </main>;
}
