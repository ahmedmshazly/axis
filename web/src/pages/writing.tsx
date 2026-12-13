import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import raw from '../content/writing.md?raw';
import { infoSections, InfoHero, InfoClose, InfoLink, ReadingBlocks } from './editorial-info.js';
const HEAD = routeHead('/writing');
const {meta,groups,lede}=infoSections(raw);
export function WritingPage(){return <div className="axis-info info-writing"><Seo title={HEAD.title} description={HEAD.description}/><InfoHero label="Writing / selected reading" heading={meta.h1 ?? HEAD.title} lede={lede} aside={<><p className="info-kicker">Original sources</p><p>Uncertainty · Dates · Recovery</p><a className="ed-button" href="https://ahmdmshazly.me/writing" rel="noreferrer">Browse the full journal</a></>}/><div className="ed-wrap info-writing-grid">{groups.map((g,i)=><article key={g.heading} className="info-writing-card"><p className="info-kicker">Reading {String(i+1).padStart(2,'0')}</p><h2>{g.heading}</h2><ReadingBlocks blocks={g.blocks}/></article>)}</div><InfoClose heading="One source for each piece."><a className="ed-button ed-button--solid" href="https://ahmdmshazly.me/writing" rel="noreferrer">Read the journal</a><InfoLink to="/">Back to Axis</InfoLink></InfoClose></div>}
