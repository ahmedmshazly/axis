import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import raw from '../content/about.md?raw';
import { infoSections, InfoHero, InfoClose, InfoLink, ReadingBlocks } from './editorial-info.js';
const HEAD = routeHead('/about');
const {meta,groups,lede}=infoSections(raw);
export function AboutPage(){return <div className="axis-info info-about"><Seo title={HEAD.title} description={HEAD.description}/><InfoHero label="About / the working principle" heading={meta.h1 ?? HEAD.title} lede={lede} aside={<><p className="info-kicker">One workspace</p><ol className="info-loop"><li>Capture <span>Inbox</span></li><li>Sort <span>Workflow / Matrix</span></li><li>Focus <span>Next action</span></li></ol></>}/><div className="ed-wrap info-about-body">{groups.map((g,i)=><section className="info-about-section" key={g.heading}><p className="info-kicker">{String(i+1).padStart(2,'0')}</p><h2>{g.heading}</h2><div><ReadingBlocks blocks={g.blocks}/></div></section>)}</div><InfoClose heading="See the working loop."><InfoLink to="/demo">Try the demo</InfoLink><InfoLink to="/changelog">Read the change notes</InfoLink></InfoClose></div>}
