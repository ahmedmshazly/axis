import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import raw from '../content/faq.md?raw';
import { infoSections, InfoHero, InfoClose, InfoLink, ReadingBlocks } from './editorial-info.js';
const HEAD = routeHead('/faq');
const {meta,groups,lede}=infoSections(raw);
const ids=['getting-started','plans-trial','data-privacy','working-with-axis'];
export function FaqPage(){return <div className="axis-info info-faq"><Seo title={HEAD.title} description={HEAD.description}/><InfoHero label="FAQ / practical answers" heading={meta.h1 ?? HEAD.title} lede={lede} aside={<nav aria-label="Question groups" className="info-jumps">{groups.map((g,i)=><a key={g.heading} href={`#${ids[i]}`}>{g.heading}<span aria-hidden="true">↓</span></a>)}</nav>}/><div className="ed-wrap info-faq-body">{groups.map((g,i)=><section id={ids[i]} tabIndex={-1} aria-labelledby={`${ids[i]}-heading`} className="info-faq-group" key={g.heading}><h2 id={`${ids[i]}-heading`}>{g.heading}</h2><div><ReadingBlocks blocks={g.blocks}/></div></section>)}</div><InfoClose heading="Still have a question?"><InfoLink to="/contact">Contact information</InfoLink><InfoLink to="/demo">Try the demo</InfoLink></InfoClose></div>}
