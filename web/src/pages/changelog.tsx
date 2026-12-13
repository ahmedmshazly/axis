import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import raw from '../content/changelog.md?raw';
import { infoSections, InfoHero, InfoClose, InfoLink, ReadingBlocks } from './editorial-info.js';
const HEAD = routeHead('/changelog');
const {meta,groups,lede}=infoSections(raw);
export function ChangelogPage(){return <div className="axis-info info-history"><Seo title={HEAD.title} description={HEAD.description}/><InfoHero label="Changelog / historical record" heading={meta.h1 ?? HEAD.title} lede={lede} aside={<><p className="info-kicker">Record status</p><p>Development notes, not a deployment log.</p><a className="ed-button" href="https://github.com/ahmedmshazly/axis" rel="noreferrer">Open repository</a></>}/><div className="ed-wrap info-history-body">{groups.map((g,i)=><section key={g.heading} className="info-history-group"><div><p className="info-kicker">{i<2?'Recorded date':'Provenance'}</p><h2>{i<2?<time dateTime={i===0?'2026-12-10':'2026-12-09'}>{g.heading}</time>:g.heading}</h2></div><div><ReadingBlocks blocks={g.blocks}/></div></section>)}</div><InfoClose heading="Follow the source."><a className="ed-button ed-button--solid" href="https://github.com/ahmedmshazly/axis" rel="noreferrer">Repository history</a><InfoLink to="/about">About Axis</InfoLink></InfoClose></div>}
