// OD-61 / Parts 75–78. Personal working examples, not customer stories.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import { APP_URL } from '../brand.js';
import { parseDoc, inline, type Block } from '../md.js';
import index from '../content/solutions.md?raw';
import solo from '../content/solo.md?raw';
import freelancers from '../content/freelancers.md?raw';
import students from '../content/students.md?raw';
import '../styles/solutions.css';

const HEAD = routeHead('/solutions');

type Audience = 'freelancers' | 'solo' | 'students';
const AUDIENCES: Audience[] = ['freelancers','solo','students'];
const STORIES = {
  freelancers: {name:'Freelancers', title:'Identity project', rows:[['Waiting','Approve colour direction','Client reply needed'],['To do','Prepare type samples','You can move this'],['Recurring admin','Review invoice','Monthly, on completion']], caption:'A fictional client engagement. Waiting records a dependency; it does not send a message or assign work to a client.', links:[['/features/projects','Projects'],['/features/board','Workflow board'],['/features/export','Export']]},
  solo: {name:'Solo work', title:'Research note', rows:[['Inbox','Check broken reference','Captured, not classified'],['In progress','Finish the research note','Current work'],['Focus candidate','Review experiment outline','Choose the next move']], caption:'A fictional independent workday. The Focus candidate is an example, not a prediction of the ranking engine.', links:[['/features/inbox','Inbox'],['/features/matrix-focus','Matrix and Focus'],['/features/search','Search']]},
  students: {name:'Study', title:'Methods course', rows:[['Expected date','Draft essay outline','Wednesday / plan'],['Deadline','Submit essay','Friday / commitment'],['Repeating practice','Solve problem set','Weekly, on completion']], caption:'A fictional course. Dates are examples of the distinction between a plan and a commitment; recurrence advances the expected date.', links:[['/features/projects','Projects'],['/features/matrix-focus','Matrix and Focus'],['/features/recurrence','Recurrence']]},
} satisfies Record<Audience,{name:string;title:string;rows:string[][];caption:string;links:string[][]}>;
function sectionsFor(blocks:Block[]) {
  const sections:{heading:string;body:Block[]}[]=[];
  for(const b of blocks.slice(1)) {if(b.kind==='h2') sections.push({heading:b.text,body:[]});else if(b.kind!=='actions'&&sections.length) sections[sections.length-1].body.push(b);}
  return sections;
}
function Reading({body}:{body:Block[]}) {return <>{body.map((b,i)=>b.kind==='p'?<p key={i}>{inline(b.text,`p-${i}`)}</p>:b.kind==='ul'?<ul key={i}>{b.items.map((x,j)=><li key={j}>{inline(x,`li-${i}-${j}`)}</li>)}</ul>:null)}</>;}
function Actions({blocks}:{blocks:Block[]}) {const b=blocks.find(b=>b.kind==='actions');return b?.kind==='actions'?<div className="solution-actions">{b.items.filter(a=>a.href).map((a,i)=>{const cls=i===0?'ed-button ed-button--solid':'ed-button';return a.href==='APP_URL'?<a className={cls} key={a.label} href={APP_URL}>{a.label}</a>:<Link className={cls} key={a.label} to={a.href!}>{a.label}</Link>;})}</div>:null;}
function Story({audience,compact=false}:{audience:Audience;compact?:boolean}) {
  const s=STORIES[audience];
  return <figure className={`solution-story story-${audience}${compact?' story-compact':''}`} aria-hidden={compact||undefined}>
    <div className="solution-story-head"><strong>{s.title}</strong><span>Fictional example</span></div>
    <div className="solution-story-rows">{s.rows.map(([state,title,note],i)=><div className="solution-story-row" key={state}><span className="solution-row-index" aria-hidden="true">0{i+1}</span><div><span className="solution-state">{state}</span><strong>{title}</strong><span className="solution-note">{note}</span></div></div>)}</div>
    {!compact&&<figcaption>{s.caption}</figcaption>}
  </figure>;
}
export function SolutionsPage(){
 const {meta,blocks}=parseDoc(index);const first=blocks[0];const sections=sectionsFor(blocks);
 return <div className="ed axis-solutions solution-overview"><Seo title={HEAD.title} description={HEAD.description}/>
  <section className="solution-hero"><div className="ed-wrap"><p className="solution-kicker">Solutions / Personal work</p><h1>{meta.h1}</h1>{first.kind==='p'&&<p className="solution-lede">{inline(first.text)}</p>}<Actions blocks={blocks}/></div></section>
  <section className="solution-band"><div className="ed-wrap"><p className="solution-kicker">01 / Three working lives</p><h2>See the working loop in context.</h2><div className="solution-cards">{AUDIENCES.map((a,i)=>{const s=STORIES[a];return <article className="solution-card" key={a}><div className="solution-card-body"><p className="solution-kicker">0{i+1} / Scenario</p><h3>{s.name}</h3><Reading body={sections.find(x=>x.heading===s.name)?.body??[]}/><Link className="solution-link" to={`/solutions/${a}`}>Explore {s.name.toLowerCase()}</Link></div><Story audience={a} compact/></article>;})}</div></div></section>
  <section className="solution-band solution-fit"><div className="ed-wrap"><p className="solution-kicker">02 / Fit and boundaries</p><h2>One workspace, not a team system.</h2><div className="solution-fit-grid">{sections.slice(3).map(s=><section key={s.heading}><h3>{s.heading}</h3><Reading body={s.body}/></section>)}</div><Actions blocks={blocks}/></div></section>
 </div>;
}
function SolutionDetail({raw,audience}:{raw:string;audience:Audience}){
 const {meta,blocks}=parseDoc(raw);const first=blocks[0];const s=STORIES[audience];
 return <article className={`ed axis-solutions solution-detail solution-${audience}`}><Seo title={meta.title??''} description={meta.description??''}/>
 <section className="solution-hero"><div className="ed-wrap"><nav className="solution-trail" aria-label="Breadcrumb"><Link to="/solutions">All solutions</Link><span aria-hidden="true">/</span><span aria-current="page">{s.name}</span></nav><div className="solution-detail-grid"><div><p className="solution-kicker">Personal workspace / {s.name}</p><h1>{meta.h1}</h1>{first.kind==='p'&&<p className="solution-lede">{inline(first.text)}</p>}<Actions blocks={blocks}/></div><Story audience={audience}/></div></div></section>
 <section className="solution-band"><div className="ed-wrap solution-reading">{sectionsFor(blocks).map((section,i)=><section key={section.heading} className={`solution-reading-row${section.heading==='What it will not do'?' solution-boundary':''}`} aria-labelledby={`solution-section-${i}`}><div><p className="solution-kicker">0{i+1} / {section.heading==='What it will not do'?'Boundary':'In practice'}</p><h2 id={`solution-section-${i}`}>{section.heading}</h2></div><div><Reading body={section.body}/></div></section>)}</div></section>
 <section className="solution-band solution-fit"><div className="ed-wrap"><p className="solution-kicker">Continue the loop</p><h2>Capabilities used in this example.</h2><div className="solution-related">{s.links.map(([href,label])=><Link className="solution-link" key={href} to={href}>{label}</Link>)}</div><nav className="solution-other" aria-label="Other working lives">{AUDIENCES.filter(a=>a!==audience).map(a=><Link className="solution-link" key={a} to={`/solutions/${a}`}>{STORIES[a].name}</Link>)}<Link className="solution-link" to="/solutions">All solutions</Link></nav></div></section>
 </article>;
}
export function SoloPage(){return <SolutionDetail raw={solo} audience="solo"/>;}
export function FreelancersPage(){return <SolutionDetail raw={freelancers} audience="freelancers"/>;}
export function StudentsPage(){return <SolutionDetail raw={students} audience="students"/>;}
