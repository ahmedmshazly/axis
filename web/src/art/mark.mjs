// The Axis mark: a bowl, a stem and a period. The period is the only colour,
// because the period is the product: one thing, finished, then the next.
//
// Drawn as three primitives on a 24 unit grid rather than set in a typeface, so
// the shape is ours, the file is a few hundred bytes, and the letterform cannot
// shift when a font fails to load.
//
// Two optical cuts, the way a typeface has optical sizes: at 16 to 24 pixels the
// stroke is heavier and the terminals are round, or the bowl fills in and the
// period disappears; above that the cut is fine, with flat terminals, so the
// mark stays a hairline drawing at 400 pixels.
import { circle, group, line, path, rect, document, attrs } from './svg.mjs';
import { palette } from './palette.mjs';

const GRID = 24;

function geometry(cut) {
  const small = cut === 'small';
  const weight = small ? 2.9 : 2.0;
  const bowlR = 5.5;
  const bowlCx = 9.1;
  const bowlCy = 12.5;
  const stemX = bowlCx + bowlR;
  const xHeight = 7;
  const baseline = 18;
  const dotR = weight * 1.0;
  const dotGap = small ? 1.35 : 1.6;
  const dotCx = stemX + weight / 2 + dotGap + dotR;
  const parts = {
    bowl: { cx: bowlCx, cy: bowlCy, r: bowlR },
    stem: { x: stemX, top: xHeight, bottom: baseline },
    dot: { cx: dotCx, cy: baseline - dotR, r: dotR },
    weight,
    cap: small ? 'round' : 'butt',
  };
  // Optical centring: the drawn bounds, not the grid, decide the margins.
  const left = bowlCx - bowlR - weight / 2;
  const right = dotCx + dotR;
  const top = xHeight - weight / 2;
  const bottom = baseline + weight / 2;
  parts.shift = { x: (GRID - (right - left)) / 2 - left, y: (GRID - (bottom - top)) / 2 - top };
  return parts;
}

/**
 * The mark on its own, transparent, in one flat colour.
 * tone: 'ink' | 'paper' | 'accent' | any CSS colour string.
 */
export function markSvg({ size = 24, tone = 'ink', cut = 'auto', title, className, style } = {}) {
  const p = palette('css');
  const resolved = cut === 'auto' ? (size <= 40 ? 'small' : 'display') : cut;
  const g = geometry(resolved);
  const colour = { ink: p.ink, paper: p.paper, accent: p.accent, muted: p.muted }[tone] || tone;
  const body = group(
    [
      circle(g.bowl.cx, g.bowl.cy, g.bowl.r, { fill: 'none', stroke: colour, 'stroke-width': g.weight }),
      line(g.stem.x, g.stem.top, g.stem.x, g.stem.bottom, {
        stroke: colour,
        'stroke-width': g.weight,
        'stroke-linecap': g.cap,
      }),
      circle(g.dot.cx, g.dot.cy, g.dot.r, { fill: colour }),
    ],
    { transform: `translate(${g.shift.x} ${g.shift.y})` },
  );
  const svgAttrs = {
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
  };
  const head = `<svg${attrs(svgAttrs)}>${title ? `<title>${title}</title>` : ''}`;
  return `${head}${body}</svg>`;
}

/**
 * The tab tile: the mark reversed out of a solid tile, because a hairline mark
 * on a transparent 16 pixel favicon disappears against a dark tab strip.
 * plate: 'accent' (default) | 'ink'.
 */
export function markPlate({ size = 64, plate = 'accent', title = 'Axis', palette: mode = 'css' } = {}) {
  const p = palette(mode);
  const tile = plate === 'ink' ? p.ink : p.accent;
  const glyph = plate === 'ink' ? p.paper : p.accentInk;
  const radius = Math.round((size * 15) / 64);
  const scale = (size * 1.26) / GRID;
  const body = group(
    [
      rect(0, 0, size, size, { rx: radius, fill: tile }),
      group(inner(glyph, size), { transform: `translate(${size / 2} ${size / 2}) scale(${scale}) translate(${-GRID / 2} ${-GRID / 2})` }),
    ],
  );
  const svgAttrs = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: size,
    height: size,
    viewBox: `0 0 ${size} ${size}`,
    role: 'img',
    'aria-label': title,
  };
  return `<svg${attrs(svgAttrs)}><title>${title}</title>${body}</svg>`;
}

function inner(colour, size) {
  const g = geometry(size <= 40 ? 'small' : 'display');
  return [
    circle(g.bowl.cx, g.bowl.cy, g.bowl.r, { fill: 'none', stroke: colour, 'stroke-width': g.weight }),
    line(g.stem.x, g.stem.top, g.stem.x, g.stem.bottom, {
      stroke: colour,
      'stroke-width': g.weight,
      'stroke-linecap': g.cap,
    }),
    circle(g.dot.cx, g.dot.cy, g.dot.r, { fill: colour }),
  ].join('');
}

/** The mark as a group, for placing inside another SVG at a given origin. */
export function markGroup({ x = 0, y = 0, size = 24, tone = 'ink', cut = 'auto', palette: mode = 'css' } = {}) {
  const p = palette(mode);
  const resolved = cut === 'auto' ? (size <= 40 ? 'small' : 'display') : cut;
  const g = geometry(resolved);
  const colour = { ink: p.ink, paper: p.paper, accent: p.accent, muted: p.muted }[tone] || tone;
  const scale = size / GRID;
  const inner = [
    circle(g.bowl.cx, g.bowl.cy, g.bowl.r, { fill: 'none', stroke: colour, 'stroke-width': g.weight }),
    line(g.stem.x, g.stem.top, g.stem.x, g.stem.bottom, { stroke: colour, 'stroke-width': g.weight, 'stroke-linecap': g.cap }),
    circle(g.dot.cx, g.dot.cy, g.dot.r, { fill: colour }),
  ].join('');
  return `<g transform="translate(${x} ${y}) scale(${scale})">${inner}</g>`;
}

/** The mark's drawn bounds on the 24 grid, for laying out lockups. */
export const markBounds = (cut = 'display') => geometry(cut);
export const MARK_GRID = GRID;
