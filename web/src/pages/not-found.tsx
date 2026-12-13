import { Link } from 'react-router-dom';
import { EdPage } from './ed.js';
import { NOT_FOUND } from '../site-contract.mjs';

export function NotFoundPage() {
  return (
    <EdPage title={NOT_FOUND.title} description={NOT_FOUND.description} eyebrow="404 / A missing page" heading="Page not found" lede="This address does not lead to a page on the Axis website. The link may be out of date.">
      <section className="ed-wrap site-recovery" aria-labelledby="recovery-title">
        <div className="site-recovery-copy">
          <h2 id="recovery-title">Find your direction again.</h2>
          <p>Return to the homepage, or explore the features to find the part of Axis you were looking for.</p>
          <div className="ed-actions"><Link className="ed-button ed-button--solid" to="/">Go home</Link><Link className="ed-button" to="/features">Explore features</Link></div>
        </div>
        <svg className="site-recovery-art" viewBox="0 0 320 190" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="18" y="18" width="284" height="154" rx="2" className="site-recovery-rule"/>
          <path d="M50 60h72v58h70M192 118h72M122 60h70v-1" strokeDasharray="5 6" className="site-recovery-rule"/>
          <rect x="42" y="48" width="16" height="24" fill="currentColor" stroke="none"/>
          <circle cx="192" cy="118" r="15" className="site-recovery-accent"/><path d="M186 118h12m-6-6v12" className="site-recovery-accent"/>
          <path d="M192 118v-58h72m-8-8 8 8-8 8" className="site-recovery-accent" strokeWidth="2.5"/>
        </svg>
      </section>
    </EdPage>
  );
}
