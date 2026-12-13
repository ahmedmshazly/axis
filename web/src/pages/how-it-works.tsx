// OD-61 / Part 79: an anchored, text-first six-step guide. No workspace data.
import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { routeHead } from '../route-head.js';
import { parseDoc, inline, type Block } from '../md.js';
import raw from '../content/how-it-works.md?raw';
import '../styles/guide.css';

const HEAD = routeHead('/how-it-works');
const { meta, blocks } = parseDoc(raw);
const sections: { heading: string; body: Block[] }[] = [];
for (const block of blocks.slice(1)) {
  if (block.kind === 'h2') sections.push({ heading: block.text, body: [] });
  else if (block.kind !== 'actions') sections.at(-1)?.body.push(block);
}
const LINKS = [
  ['/features/local-mode', 'Local mode'], ['/features/inbox', 'Inbox'], ['/features/board', 'Workflow board'],
  ['/features/matrix-focus', 'Matrix and Focus'], ['/features/matrix-focus', 'Explore Focus'], ['/features/recurrence', 'Recurring work'],
] as const;
const stepId = (index: number) => `step-0${index + 1}`;
function Reading({ body }: { body: Block[] }) {
  return <>{body.map((block, i) => block.kind === 'p' ? <p key={i}>{inline(block.text, `guide-${i}`)}</p> : null)}</>;
}
function Actions() {
  const actions = blocks.find(block => block.kind === 'actions');
  return actions?.kind === 'actions' ? <div className="guide-actions">{actions.items.filter(a => a.href).map((a, i) => {
    const className = i === 0 ? 'ed-button ed-button--solid' : 'ed-button';
    return a.href === 'APP_URL' ? <a key={a.label} className={className} href={APP_URL}>{a.label}</a> : <Link key={a.label} className={className} to={a.href!}>{a.label}</Link>;
  })}</div> : null;
}
function Plate({ name }: { name: 'capture' | 'board-study' }) {
  return <div className="guide-art" aria-hidden="true"><img className="guide-light" src={`/art/figures/${name}.svg`} alt="" width={520} height={340} loading="lazy"/><img className="guide-dark" src={`/art/figures/dark/${name}.svg`} alt="" width={520} height={340} loading="lazy"/></div>;
}
function Figure({ index }: { index: number }) {
  return <figure className="guide-figure">
    {index === 0 && <div className="guide-diagram"><p className="guide-kicker">Two modes / one workflow</p><div className="guide-mini-grid"><div><strong>Local</strong><p>Browser storage</p><small>No account required</small></div><div><strong>Cloud</strong><p>Private workspace</p><small>Account and service required</small></div></div><p className="guide-note">Export a backup in either mode.</p></div>}
    {index === 1 && <Plate name="capture"/>}
    {index === 2 && <Plate name="board-study"/>}
    {index === 3 && <div className="guide-diagram"><p className="guide-kicker">Priority / independent of status</p><div className="guide-mini-grid guide-matrix"><div><strong>Do now</strong><p>Important + urgent</p></div><div><strong>Plan</strong><p>Important, not urgent</p></div><div><strong>Simplify</strong><p>Urgent, not important</p></div><div><strong>Reconsider</strong><p>Neither</p></div></div><p className="guide-note">Unclassified work stays in Workflow.</p></div>}
    {index === 4 && <div className="guide-diagram"><p className="guide-kicker">Focus / illustrative reading</p><div className="guide-lead-card"><small>01 / Recommendation</small><strong>Review the print proof</strong><p>Ready to work on</p></div><div className="guide-mini-row">02 · Refine the landing page</div><div className="guide-mini-row">03 · Outline the field guide</div><p className="guide-note">Date watch is a separate reading.</p></div>}
    {index === 5 && <div className="guide-diagram"><p className="guide-kicker">Recurring work / example</p><div className="guide-mini-grid"><div><small>Completed instance</small><strong>Review weekly notes</strong><p>Done</p></div><div><small>Next instance</small><strong>Review weekly notes</strong><p>Open</p></div></div><p className="guide-note">Completion creates the next instance if the rule allows.</p></div>}
    <figcaption>{index === 2 ? 'Illustration · Three-lane board detail, not the full five-lane board.' : `Illustration · ${sections[index].heading}`}</figcaption>
  </figure>;
}
export function HowItWorksPage() {
  const { hash } = useLocation();
  // Native links handle in-page navigation even without JS. A route-specific
  // effect also handles an incoming fragment after the lazy route mounts.
  useEffect(() => {
    if (!/^#step-0[1-6]$/.test(hash)) return;
    const target = document.getElementById(hash.slice(1));
    target?.scrollIntoView({ block: 'start', behavior: 'auto' });
    target?.focus({ preventScroll: true });
  }, [hash]);
  const lede = blocks[0];
  return <article className="ed axis-guide">
    <Seo title={HEAD.title} description={HEAD.description}/>
    <section className="guide-hero"><div className="ed-wrap guide-hero-grid"><div><p className="guide-kicker">How it works / The working loop</p><h1>{meta.h1}</h1>{lede.kind === 'p' && <p className="guide-lede">{inline(lede.text)}</p>}<Actions/></div>
      <nav className="guide-map" aria-label="Six steps">{sections.slice(0,6).map((section,i) => <a key={section.heading} href={`#${stepId(i)}`}><span className="guide-kicker">0{i+1}</span><strong>{section.heading}</strong><span aria-hidden="true">↓</span></a>)}</nav>
    </div></section>
    <div className="ed-wrap guide-steps">{sections.slice(0,6).map((section,i) => <section className="guide-step" key={section.heading} id={stepId(i)} tabIndex={-1} aria-labelledby={`${stepId(i)}-title`}><div className="guide-step-copy"><p className="guide-kicker">Step 0{i+1} / 06</p><h2 id={`${stepId(i)}-title`}>{section.heading}</h2><Reading body={section.body}/><Link className="guide-link" to={LINKS[i][0]}>{LINKS[i][1]}</Link></div><Figure index={i}/></section>)}</div>
    <section className="guide-band guide-before"><div className="ed-wrap"><p className="guide-kicker">Before you start</p><h2>Know what Axis needs.</h2><div className="guide-two">{sections.slice(6,8).map((s,i)=><section key={s.heading}><h3>{s.heading}</h3><Reading body={s.body}/><Link className="guide-link" to={i===0?'/features/local-mode':'/pricing'}>{i===0?'Local mode details':'Compare plans'}</Link></section>)}</div><section className="guide-limit"><h3>{sections[8].heading}</h3><Reading body={sections[8].body}/></section></div></section>
    <section className="guide-band guide-close"><div className="ed-wrap"><p className="guide-kicker">Begin anywhere</p><h2>Try one small task.</h2><p className="guide-lede">The demo is a temporary example, not a real workspace. Your real workspace has its own storage and recovery controls.</p><Actions/></div></section>
  </article>;
}
