// Axis: bowl, stem and period, on a 24-unit grid. The same geometry serves
// transparent marks, tiles, the sign-in card and the project identity.
import { circle, group, line, rect, attrs, escapeText } from './svg.mjs';
import { palette } from './palette.mjs';
const GRID = 24;

function geometry(cut) {
  const small = cut === 'small';
  const weight = small ? 2.7 : 2.0;
  const bowl = { cx: 9.1, cy: 12.5, r: 5.5 };
  const stem = { x: bowl.cx + bowl.r, top: 7, bottom: 18 };
  const dotR = small ? 2.25 : 2;
  const gap = small ? 1.85 : 1.6;
  const dot = { cx: stem.x + weight / 2 + gap + dotR, cy: stem.bottom + weight / 2 - dotR, r: dotR };
  const bounds = { left: bowl.cx-bowl.r-weight/2, right: dot.cx+dot.r,
    top: Math.min(bowl.cy-bowl.r-weight/2,stem.top-(small?weight/2:0)),
    bottom: Math.max(bowl.cy+bowl.r+weight/2,stem.bottom+(small?weight/2:0),dot.cy+dot.r) };
  const shift = { x: GRID/2-(bounds.left+bounds.right)/2, y: GRID/2-(bounds.top+bounds.bottom)/2 };
  return { bowl, stem, dot, weight, cap: small?'round':'butt', bounds, shift };
}
const resolveCut = (size,cut) => cut==='auto' ? (size<=40?'small':'display') : cut;
function inkFor(p,tone) { return ({ink:p.ink,paper:p.paper,accent:p.accent,muted:p.muted})[tone] || tone; }
function drawn(g,ink,dotInk=ink) {
  return group([
    circle(g.bowl.cx,g.bowl.cy,g.bowl.r,{fill:'none',stroke:ink,'stroke-width':g.weight}),
    line(g.stem.x,g.stem.top,g.stem.x,g.stem.bottom,{stroke:ink,'stroke-width':g.weight,'stroke-linecap':g.cap}),
    circle(g.dot.cx,g.dot.cy,g.dot.r,{fill:dotInk,stroke:'none'}),
  ],{transform:`translate(${g.shift.x} ${g.shift.y})`});
}
export function markSvg({size=24,tone='ink',cut='auto',title,className,style,palette:mode='css',accentPeriod=false}={}) {
  const p=palette(mode), g=geometry(resolveCut(size,cut)), ink=inkFor(p,tone);
  return `<svg${attrs({xmlns:'http://www.w3.org/2000/svg',width:size,height:size,viewBox:`0 0 ${GRID} ${GRID}`,fill:'none',class:className,style,role:title?'img':'presentation','aria-label':title||undefined,'aria-hidden':title?undefined:'true',focusable:'false'})}>${title?`<title>${escapeText(title)}</title>`:''}${drawn(g,ink,accentPeriod?p.accent:ink)}</svg>`;
}
// Size means actual tile size; cut may override it for a scalable favicon.
// A maskable tile fills the entire square and keeps the whole symbol within
// a central circle of radius 38% of the canvas (conservative safe zone).
export function markPlate({size=64,plate='accent',title='Axis',palette:mode='css',cut='auto',maskable=false}={}) {
  const p=palette(mode), g=geometry(resolveCut(size,cut));
  const tile=plate==='ink'?p.ink:p.accent, glyph=plate==='ink'?p.paper:p.accentInk;
  const w=g.bounds.right-g.bounds.left,h=g.bounds.bottom-g.bounds.top;
  const scale=maskable?size*.76/Math.hypot(w,h):size*.80/w;
  return `<svg${attrs({xmlns:'http://www.w3.org/2000/svg',width:size,height:size,viewBox:`0 0 ${size} ${size}`,role:'img','aria-label':title})}><title>${escapeText(title)}</title>${rect(0,0,size,size,{rx:maskable?0:Math.round(size*15/64),fill:tile})}${group(drawn(g,glyph),{transform:`translate(${size/2} ${size/2}) scale(${scale}) translate(-12 -12)`})}</svg>`;
}
export function markGroup({x=0,y=0,size=24,tone='ink',cut='auto',palette:mode='css'}={}) {
  const p=palette(mode),g=geometry(resolveCut(size,cut));
  return group(drawn(g,inkFor(p,tone)),{transform:`translate(${x} ${y}) scale(${size/GRID})`});
}
export const markBounds=(cut='display')=>geometry(cut);
export const MARK_GRID=GRID;
