import type { ReactNode } from 'react';

/** All signed-out and access-recovery states share one calm Verdant frame. */
export function AuthFrame({ title, text, children }: { title: string; text: string | null; children?: ReactNode }) {
  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <aside className="auth-context" aria-label="About Axis">
          <div className="auth-brand">
            <img
              src="/verdant/brand/axis-horizontal-reverse.svg"
              alt="Axis"
              width={116}
              height={40}
              className="auth-wordmark-img"
            />
          </div>
          <div className="auth-context-body">
            <span className="auth-kicker">A workspace for deliberate work</span>
            <p className="auth-statement">
              Give every task
              <br />a direction.
            </p>
            <p>Capture what matters, organise it around your goals, and see what needs your attention next.</p>
          </div>
          <div className="auth-seed" aria-hidden="true">
            <img src="/verdant/seed/dark/seed-welcome.svg" alt="" width={68} height={68} loading="eager" />
          </div>
          <p className="auth-context-foot">Capture · Organise · Act</p>
        </aside>
        <section className="auth-card" aria-labelledby="auth-heading">
          <span className="auth-kicker auth-access-label">Workspace access</span>
          <h1 id="auth-heading">{title}</h1>
          {text ? <p className="auth-intro">{text}</p> : null}
          {children}
        </section>
      </div>
    </main>
  );
}
