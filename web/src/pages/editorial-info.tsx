import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { parseDoc, inline, type Block } from '../md.js';
import '../styles/information.css';

export function infoSections(raw: string) {
  const { meta, blocks } = parseDoc(raw);
  const groups: { heading: string; blocks: Block[] }[] = [];
  for (const block of blocks.slice(1)) {
    if (block.kind === 'h2') groups.push({heading:block.text,blocks:[]});
    else if (block.kind !== 'actions') groups.at(-1)?.blocks.push(block);
  }
  return {meta, groups, lede:blocks[0]?.kind === 'p' ? blocks[0].text : ''};
}
export function ReadingBlocks({blocks}: {blocks:Block[]}) {
  return <>{blocks.map((b,i) => b.kind === 'p' ? <p key={i}>{inline(b.text,`p-${i}`)}</p> : b.kind === 'h3' ? <h3 key={i}>{b.text}</h3> : b.kind === 'ul' ? <ul key={i}>{b.items.map((s,j)=><li key={j}>{inline(s,`li-${i}-${j}`)}</li>)}</ul> : null)}</>;
}
export function InfoHero({label,heading,lede,aside}: {label:string;heading:string;lede:string;aside?:ReactNode}) {
  return <header className="info-hero"><div className="ed-wrap info-hero-grid"><div><p className="info-kicker">{label}</p><h1>{heading}</h1><p className="info-lede">{lede}</p></div>{aside && <aside className="info-aside">{aside}</aside>}</div></header>;
}
export function InfoClose({heading,children}: {heading:string;children:ReactNode}) {
  return <section className="info-close"><div className="ed-wrap"><h2>{heading}</h2><div className="info-actions">{children}</div></div></section>;
}
export function InfoLink({to,children}: {to:string;children:ReactNode}) {return <Link className="ed-button" to={to}>{children}</Link>}
