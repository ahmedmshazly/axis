// Axis Verdant canonical mark — Folded Ember Ribbon "A" (Pack 01).
// Preserves exact canonical source geometry from packs/axis-verdant-pack-01/vector/mark/.
import { group, rect, attrs, escapeText } from './svg.mjs';
import { palette } from './palette.mjs';

const GRID = 100;

const SILHOUETTE =
  'M 8,83 L 39,17 Q 43,8 52,8 Q 61,8 65,17 L 95,82 Q 98,89 89,89 L 76,89 Q 70,89 67,83 L 61,70 H 41 L 35,83 Q 32,89 25,89 H 14 Q 5,89 8,83 Z M 41,57 H 63 L 52,34 Z';

function foldedRibbon(idPrefix = 'axm') {
  const clip = `${idPrefix}-c`;
  const grad = `${idPrefix}-g`;
  return (
    `<defs>` +
    `<clipPath id="${clip}"><path d="${SILHOUETTE}" clip-rule="evenodd"/></clipPath>` +
    `<linearGradient id="${grad}" x1="0" y1="1" x2=".8" y2="0"><stop stop-color="#E45D2D"/><stop offset="1" stop-color="#FFAA56"/></linearGradient>` +
    `</defs>` +
    `<g clip-path="url(#${clip})">` +
    `<path d="${SILHOUETTE}" fill="#F47838" fill-rule="evenodd"/>` +
    `<path d="M0 100 0 0 66 0 31 100Z" fill="url(#${grad})"/>` +
    `<path d="M52 8Q61 8 65 17L100 96H73L43 32Z" fill="#FFB963"/>` +
    `<path d="M35 70 43 52 60 55 67 70Z" fill="#C84D23" opacity=".7"/>` +
    `<path d="M41 57H63L70 70H35Z" fill="#F47838"/>` +
    `</g>`
  );
}

function monoRibbon(fill) {
  return `<path d="${SILHOUETTE}" fill="${fill}" fill-rule="evenodd"/>`;
}

function inkFor(p, tone) {
  return ({ ink: p.ink, paper: p.paper, accent: p.accent, muted: p.muted, ember: p.ember })[tone] || tone;
}

export function markSvg({
  size = 24,
  tone = 'folded',
  cut = 'auto',
  title,
  className,
  style,
  palette: mode = 'css',
  accentPeriod = false,
} = {}) {
  void cut;
  const p = palette(mode);
  const useFolded = tone === 'folded' || accentPeriod;
  const body = useFolded ? foldedRibbon(`ax-${size}-${mode}`) : monoRibbon(inkFor(p, tone));
  return `<svg${attrs({
    xmlns: 'http://www.w3.org/2000/svg',
    width: size,
    height: size,
    viewBox: `0 0 ${GRID} ${GRID}`,
    fill: 'none',
    class: className,
    style,
    role: title ? 'img' : 'presentation',
    'aria-label': title || undefined,
    'aria-hidden': title ? undefined : 'true',
    focusable: 'false',
  })}>${title ? `<title>${escapeText(title)}</title>` : ''}${body}</svg>`;
}

// Forest tile (#0B3028) carrying the canonical Folded Ember Ribbon "A" mark.
export function markPlate({
  size = 64,
  plate = 'forest',
  title = 'Axis',
  palette: mode = 'css',
  cut = 'auto',
  maskable = false,
} = {}) {
  void cut;
  const p = palette(mode);
  const tile = plate === 'ink' ? p.ink : (p.shell || '#0B3028');
  const scale = maskable ? (size * 0.62) / GRID : (size * 0.72) / GRID;
  const offset = (size - GRID * scale) / 2;
  const body = foldedRibbon(`axp-${size}-${maskable ? 'm' : 's'}`);
  return `<svg${attrs({
    xmlns: 'http://www.w3.org/2000/svg',
    width: size,
    height: size,
    viewBox: `0 0 ${size} ${size}`,
    role: 'img',
    'aria-label': title,
  })}><title>${escapeText(title)}</title>${rect(0, 0, size, size, {
    rx: maskable ? 0 : Math.round((size * 15) / 64),
    fill: tile,
  })}${group([body], { transform: `translate(${offset} ${offset}) scale(${scale})` })}</svg>`;
}

export function markGroup({ x = 0, y = 0, size = 24, tone = 'folded', cut = 'auto', palette: mode = 'css' } = {}) {
  void cut;
  const p = palette(mode);
  const body =
    tone === 'folded' || tone === 'ink'
      ? foldedRibbon(`axg-${Math.round(x)}-${Math.round(y)}`)
      : monoRibbon(inkFor(p, tone));
  return group([body], { transform: `translate(${x} ${y}) scale(${size / GRID})` });
}

export const markBounds = () => ({ left: 8, right: 95, top: 8, bottom: 89 });
export const MARK_GRID = GRID;
