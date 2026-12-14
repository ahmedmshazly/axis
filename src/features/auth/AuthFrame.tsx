import type { ReactNode } from 'react';

/** All signed-out and access-recovery states share one calm Mineral frame. */
export function AuthFrame({ title, text, children }: { title: string; text: string | null; children?: ReactNode }) {
  return (
    <main className="auth-shell">
      <div className="auth-layout">
        <aside className="auth-context" aria-label="About Axis">
          <div className="auth-brand">
            <span className="brand-mark-tile" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 100 100" fill="none">
                <path
                  d="M 8,83 L 39,17 Q 43,8 52,8 Q 61,8 65,17 L 95,82 Q 98,89 89,89 L 76,89 Q 70,89 67,83 L 61,70 H 41 L 35,83 Q 32,89 25,89 H 14 Q 5,89 8,83 Z M 41,57 H 63 L 52,34 Z"
                  fill="currentColor"
                  fillRule="evenodd"
                />
              </svg>
            </span>
            <span className="brand-name">axis<span className="brand-dot">.</span></span>
          </div>
          <div className="auth-context-body">
            <p className="auth-statement">
              Work with direction,
              <br />not overwhelm.
            </p>
            <p>
              Axis weighs task effort against deadlines so your board shows only the next few days of meaningful work.
            </p>
          </div>
          <p className="auth-context-foot">Capture · Weigh · Execute</p>
        </aside>
        <section className="auth-card" aria-labelledby="auth-heading">
          <h1 id="auth-heading">{title}</h1>
          {text ? <p className="auth-intro">{text}</p> : null}
          {children}
        </section>
      </div>
    </main>
  );
}
