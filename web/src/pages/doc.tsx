// OD-61 trust documents: accessible, visible policy sections and in-page navigation.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { parseDoc, inline, type Block } from '../md.js';
import { APP_URL, CONTACT_EMAIL, CONTACT_LISTED } from '../brand.js';
import { InfoHero, InfoClose } from './editorial-info.js';
import '../styles/trust.css';

function resolveHref(href: string) {
  return href === 'APP_URL' ? APP_URL : href.startsWith('mailto:') ? `mailto:${CONTACT_EMAIL}` : href;
}
const slug = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case 'h3':
            return (
              <h3 className="ed-h3" key={idx}>
                {inline(b.text, `h3-${idx}`)}
              </h3>
            );
          case 'p':
            return <p key={idx}>{inline(b.text, `p-${idx}`)}</p>;
          case 'ul':
            return (
              <ul key={idx}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `ul-${idx}-${j}`)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `ol-${idx}-${j}`)}</li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <div className="ed-table-wrap" key={idx}>
                <table className="ed-table">
                  <thead>
                    <tr>
                      {b.head.map((h, j) => (
                        <th scope="col" key={j}>
                          {inline(h, `th-${idx}-${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, j) => (
                      <tr key={j}>
                        {row.map((cell, k) =>
                          k === 0 ? (
                            <th scope="row" key={k}>
                              {inline(cell, `rh-${idx}-${j}-${k}`)}
                            </th>
                          ) : (
                            <td key={k}>{inline(cell, `td-${idx}-${j}-${k}`)}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'quote':
            return (
              <blockquote className="ed-quote" key={idx}>
                <p>{inline(b.text, `q-${idx}`)}</p>
              </blockquote>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

export function DocPage({ raw, eyebrow, contact = false }: { raw: string; eyebrow?: string; contact?: boolean }) {
  const { meta, blocks } = parseDoc(raw);
  const actions = blocks.find((b) => b.kind === 'actions');
  const sections: { heading: string; blocks: Block[] }[] = [];
  const intro: Block[] = [];
  for (const block of blocks) {
    if (block.kind === 'h2') sections.push({ heading: block.text, blocks: [] });
    else if (block.kind !== 'actions') (sections.at(-1)?.blocks ?? intro).push(block);
  }
  const lede = intro[0]?.kind === 'p' ? intro[0].text : '';
  const remainingIntro = lede ? intro.slice(1) : intro;
  return <div className={`axis-info axis-trust${contact ? ' axis-contact' : ''}`}>
    <Seo title={meta.title ?? 'Axis'} description={meta.description ?? ''}/>
    <InfoHero label={`${eyebrow ?? meta.title} / ${contact ? 'get in touch' : 'trust and terms'}`} heading={meta.h1 ?? meta.title ?? ''} lede={lede} aside={
      contact ? <div className="trust-contact-card">
        <p className="info-kicker">Direct email</p>
        {CONTACT_LISTED ? <><a className="trust-address" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a><p>Opens your email client. Nothing is sent automatically.</p></> : <p>Contact delivery is not currently confirmed.</p>}
        <Link className="ed-button" to="/faq">Read the FAQ</Link>
      </div> : <div className="trust-summary"><p className="info-kicker">Read alongside</p><nav aria-label="Related policies">{['privacy','security','terms'].filter(route => `/${route}` !== meta.route).map(route => <Link key={route} to={`/${route}`}>{route[0].toUpperCase()+route.slice(1)}</Link>)}<Link to="/contact">Contact</Link></nav></div>
    }/>
    <div className="ed-wrap trust-reading">
      <nav className="trust-index info-jumps" aria-label="On this page"><p className="info-kicker">On this page</p>{sections.map((section,i) => <a key={section.heading} href={`#${slug(section.heading)}`}><span><span className="trust-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span>{section.heading}</span><span aria-hidden="true">↓</span></a>)}</nav>
      <div className="trust-body">
        {remainingIntro.length > 0 && <div className="trust-date"><Blocks blocks={remainingIntro}/></div>}
        {sections.map((section,i) => {const id=slug(section.heading);return <section className="trust-section" key={id} id={id} tabIndex={-1} aria-labelledby={`${id}-heading`}><p className="info-kicker" aria-hidden="true">{String(i+1).padStart(2,'0')}</p><h2 id={`${id}-heading`}>{section.heading}</h2><div className="trust-prose"><Blocks blocks={section.blocks}/></div></section>})}
      </div>
    </div>
    {actions?.kind === 'actions' && <InfoClose heading={contact ? 'Continue with Axis' : 'Questions about this policy?'}>{actions.items.filter(a => a.href && (!a.href.startsWith('mailto:') || CONTACT_LISTED)).map(a => {
      const href=resolveHref(a.href!);
      return href.startsWith('/') ? <Link className="ed-button" key={href} to={href}>{a.label}</Link> : <a className="ed-button" key={href} href={href}>{a.label}</a>;
    })}</InfoClose>}
  </div>;
}
