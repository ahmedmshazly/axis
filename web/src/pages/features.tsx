// OD-61 / Parts 65–74. One editorial family, distinct capability diagrams.
// Copy and metadata come from the route markdown; examples are fictional.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import { APP_URL } from '../brand.js';
import { parseDoc, inline, type Block } from '../md.js';
import { FEATURE_FIGURES, type FeatureSlug } from './feature-figures.js';
import index from '../content/features.md?raw';
import board from '../content/board.md?raw';
import inbox from '../content/inbox.md?raw';
import matrixFocus from '../content/matrix-focus.md?raw';
import projects from '../content/projects.md?raw';
import recurrence from '../content/recurrence.md?raw';
import search from '../content/search.md?raw';
import exportMd from '../content/export.md?raw';
import goals from '../content/goals.md?raw';
import localMode from '../content/local-mode.md?raw';
import '../styles/features.css';

const HEAD = routeHead('/features');
const RAW: Record<FeatureSlug, string> = { inbox, board, 'matrix-focus': matrixFocus, projects, goals, recurrence, search, export: exportMd, 'local-mode': localMode };
const GROUPS: { id: string; title: string; description: string; slugs: FeatureSlug[] }[] = [
  { id: 'capture-decide', title: 'Capture and decide', description: 'Get the next action into view.', slugs: ['inbox', 'board', 'matrix-focus'] },
  { id: 'organise-repeat', title: 'Organise and repeat', description: 'Keep the surrounding work together.', slugs: ['projects', 'goals', 'recurrence'] },
  { id: 'find-keep', title: 'Find and keep', description: 'Return to work without losing it.', slugs: ['search', 'export', 'local-mode'] },
];
const titleFor = (slug: FeatureSlug) => parseDoc(RAW[slug]).meta.title ?? slug;

const FEATURE_SHOTS: Partial<Record<FeatureSlug, { light: string; dark: string; alt: string }>> = {
  board: {
    light: '/media/01-board.png',
    dark: '/media/01-board-dark.png',
    alt: 'Axis Active Runway workflow board showing workload capacity, effort tags, and coming later shelf.',
  },
  'matrix-focus': {
    light: '/media/04-today-light.png',
    dark: '/media/04-today-dark.png',
    alt: 'Axis Today Command Center with spotlight next action, focus timer, and daily workload bar.',
  },
  projects: {
    light: '/media/02-projects.png',
    dark: '/media/02-projects-dark.png',
    alt: 'Axis Projects portfolio with remaining effort hours and next task previews.',
  },
};

function FeatureFigure({ slug, compact = false }: { slug: FeatureSlug; compact?: boolean }) {
  const f = FEATURE_FIGURES[slug];
  const shot = !compact ? FEATURE_SHOTS[slug] : undefined;
  if (shot) {
    return (
      <figure className={`feature-figure feature-shot figure-${slug}`}>
        <div className="feature-shot-frame">
          <img className="feature-shot-light" src={shot.light} alt={shot.alt} width={1440} height={900} loading="lazy" decoding="async" />
          <img className="feature-shot-dark" src={shot.dark} alt={shot.alt} width={1440} height={900} loading="lazy" decoding="async" />
        </div>
        <figcaption>{f.caption}</figcaption>
      </figure>
    );
  }
  const rows = compact ? f.rows.slice(0, slug === 'matrix-focus' ? 4 : 3) : f.rows;
  return <figure className={`feature-figure figure-${slug}${compact ? ' figure-compact' : ''}`} aria-hidden={compact || undefined}>
    <div className="feature-figure-head"><span>{f.title}</span><span>Example</span></div>
    <div className="feature-diagram">
      {rows.map(([label, value], i) => <div className="feature-diagram-row" key={label}>
        <span className="feature-diagram-label"><span className="feature-diagram-index" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>{label}</span>
        <span className="feature-diagram-value">{value}</span>
      </div>)}
    </div>
    {!compact && <figcaption>{f.caption}</figcaption>}
  </figure>;
}

function Actions({ items }: { items: { label: string; href: string | null }[] }) {
  return <div className="feature-actions">{items.filter(a => a.href).map((a, i) => {
    const style = i === 0 ? 'ed-button ed-button--solid' : 'ed-button';
    return a.href === 'APP_URL' ? <a key={a.label} className={style} href={APP_URL}>{a.label}</a> : <Link key={a.label} className={style} to={a.href!}>{a.label}</Link>;
  })}</div>;
}

// These pages deliberately use paragraphs and lists only. Unsupported source
// blocks are rejected by the feature contract tests rather than silently lost.
function sectionsFor(blocks: Block[]) {
  const sections: { heading: string; body: Block[] }[] = [];
  for (const b of blocks.slice(1)) {
    if (b.kind === 'h2') sections.push({ heading: b.text, body: [] });
    else if (b.kind !== 'actions' && sections.length) sections[sections.length - 1].body.push(b);
  }
  return sections;
}
function Reading({ body }: { body: Block[] }) {
  return <>{body.map((b, i) => b.kind === 'p' ? <p key={i}>{inline(b.text, `p-${i}`)}</p> : b.kind === 'ul' ? <ul key={i}>{b.items.map((item, j) => <li key={j}>{inline(item, `li-${i}-${j}`)}</li>)}</ul> : null)}</>;
}

export function FeaturesPage() {
  const { meta, blocks } = parseDoc(index);
  const first = blocks[0];
  const scope = sectionsFor(blocks).find(s => s.heading === 'Scope');
  const actions = blocks.find(b => b.kind === 'actions');
  return <div className="ed axis-features feature-overview">
    <Seo title={HEAD.title} description={HEAD.description} />
    <section className="feature-hero"><div className="ed-wrap">
      <p className="feature-kicker">Features / Nine parts</p><h1>{meta.h1}</h1>
      {first.kind === 'p' && <p className="feature-lede">{inline(first.text)}</p>}
      <Actions items={[{ label: 'Try the demo', href: '/demo' }, { label: 'Start free', href: 'APP_URL' }]} />
      <nav className="feature-intents" aria-label="Browse features by intent">{GROUPS.map((g, i) => <a key={g.id} href={`#${g.id}`}><span className="feature-kicker">0{i + 1} / 3 features</span><strong>{g.title}</strong></a>)}</nav>
    </div></section>
    {GROUPS.map((g, i) => <section className="feature-band" id={g.id} key={g.id} aria-labelledby={`${g.id}-title`}><div className="ed-wrap">
      <p className="feature-kicker">0{i + 1} / {g.title}</p><h2 id={`${g.id}-title`}>{g.description}</h2>
      <div className="feature-cards">{g.slugs.map(slug => { const { meta: m } = parseDoc(RAW[slug]); return <article className="feature-card" key={slug}>
        <FeatureFigure slug={slug} compact /><div className="feature-card-body"><h3>{m.title}</h3><p>{m.description}</p><p className="feature-small">{FEATURE_FIGURES[slug].summary}</p><Link className="feature-link" to={`/features/${slug}`}>Explore {m.title?.toLowerCase()}</Link></div>
      </article>; })}</div>
    </div></section>)}
    <section className="feature-band feature-scope"><div className="ed-wrap"><p className="feature-kicker">Scope</p><h2>A personal workspace.</h2>{scope && <Reading body={scope.body} />}{actions?.kind === 'actions' && <Actions items={actions.items} />}</div></section>
  </div>;
}

function FeatureDetail({ raw, slug }: { raw: string; slug: FeatureSlug }) {
  const { meta, blocks } = parseDoc(raw);
  const first = blocks[0];
  const sections = sectionsFor(blocks);
  const actions = blocks.find(b => b.kind === 'actions');
  const group = GROUPS.find(g => g.slugs.includes(slug))!;
  return <article className={`ed axis-features feature-detail detail-${slug}`}>
    <Seo title={meta.title ?? ''} description={meta.description ?? ''} />
    <section className="feature-hero"><div className="ed-wrap">
      <nav className="feature-trail" aria-label="Breadcrumb"><Link to="/features">All features</Link><span aria-hidden="true">/</span><span aria-current="page">{meta.title}</span></nav>
      <div className="feature-detail-grid"><div className="feature-detail-copy">
        <p className="feature-kicker">{group.title} / {meta.title}</p><h1>{meta.h1}</h1>
        {first.kind === 'p' && <p className="feature-lede">{inline(first.text)}</p>}
        {actions?.kind === 'actions' && <Actions items={actions.items} />}
      </div><FeatureFigure slug={slug} /></div>
    </div></section>
    <section className="feature-band"><div className="ed-wrap feature-reading">
      {sections.map((s, i) => <section className={`feature-reading-row${s.heading === 'What it does not do' ? ' feature-boundary' : ''}`} key={s.heading} aria-labelledby={`feature-section-${i}`}>
        <div><p className="feature-kicker">{String(i + 1).padStart(2, '0')} / {s.heading === 'What it does not do' ? 'Boundary' : 'In practice'}</p><h2 id={`feature-section-${i}`}>{s.heading}</h2></div><div><Reading body={s.body} /></div>
      </section>)}
    </div></section>
    <section className="feature-band feature-scope"><div className="ed-wrap"><p className="feature-kicker">Continue the loop</p><h2>Related capabilities.</h2><div className="feature-related">{group.slugs.filter(s => s !== slug).map(s => <Link className="feature-link" to={`/features/${s}`} key={s}><strong>{titleFor(s)}</strong><span>{FEATURE_FIGURES[s].summary}</span></Link>)}<Link className="feature-link" to="/features">All nine features</Link></div></div></section>
  </article>;
}

export function BoardPage() { return <FeatureDetail raw={board} slug="board" />; }
export function InboxPage() { return <FeatureDetail raw={inbox} slug="inbox" />; }
export function MatrixFocusPage() { return <FeatureDetail raw={matrixFocus} slug="matrix-focus" />; }
export function ProjectsPage() { return <FeatureDetail raw={projects} slug="projects" />; }
export function RecurrencePage() { return <FeatureDetail raw={recurrence} slug="recurrence" />; }
export function SearchPage() { return <FeatureDetail raw={search} slug="search" />; }
export function ExportPage() { return <FeatureDetail raw={exportMd} slug="export" />; }
export function GoalsPage() { return <FeatureDetail raw={goals} slug="goals" />; }
export function LocalModePage() { return <FeatureDetail raw={localMode} slug="local-mode" />; }
