// A small drawing kit for the explanatory figures. Not a UI library: every
// figure is composed by hand, and these are the marks a pen would make. All of
// it is hairlines and type, so a figure reads as a drawing of a screen rather
// than a screenshot of one.
import { attrs, circle, escapeText, expandFont, group, line, path, rect, text } from './svg.mjs';

export const SANS = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace';

/** A framed panel: the page of the drawing. */
export const panel = (x, y, w, h, p, { rx = 3, fill = p.card, stroke = p.border } = {}) =>
  rect(x, y, w, h, { rx, fill, stroke, 'stroke-width': 1.2 });

/** A hairline. */
export const rule = (x1, y1, x2, y2, colour, width = 1.2, extra = {}) =>
  line(x1, y1, x2, y2, { stroke: colour, 'stroke-width': width, ...extra });

/** A task card: paper, hairline, a title, and a priority tick. */
export function card(x, y, w, h, p, { title, meta, accent = false, tick = null, radius = 3, label } = {}) {
  const parts = [
    rect(x, y, w, h, {
      rx: radius,
      fill: p.card,
      stroke: accent ? p.accent : p.border,
      'stroke-width': accent ? 1.6 : 1.1,
    }),
  ];
  if (tick) parts.push(circle(x + 11, y + 13, 2.2, { fill: tick }));
  if (title) {
    parts.push(text(title, x + (tick ? 20 : 11), y + 17, {
      font: `500 11.5px ${SANS}`,
      fill: p.ink,
    }));
  }
  if (meta) {
    parts.push(text(meta, x + (tick ? 20 : 11), y + h - 9, {
      font: `400 9px ${MONO}`,
      fill: p.muted,
      'letter-spacing': 0.3,
    }));
  }
  if (label) parts.push(text(label, x + w - 10, y + 17, { font: `400 9px ${MONO}`, fill: p.muted, 'text-anchor': 'end' }));
  return group(parts);
}

/** Small caps label, the way a section is titled on paper. */
export const label = (value, x, y, p, { colour = p.muted, size = 9, anchor = 'start' } = {}) =>
  text(value.toUpperCase(), x, y, { font: `500 ${size}px ${MONO}`, fill: colour, 'letter-spacing': 1.1, 'text-anchor': anchor });

/** A lane: a titled column with a hairline under its title. */
export function lane(x, y, w, h, p, { title, count } = {}) {
  const parts = [
    rect(x, y, w, h, { rx: 3, fill: 'none', stroke: p.line, 'stroke-width': 1.2 }),
  ];
  if (title) {
    parts.push(text(title, x + 10, y + 16, { font: `500 9.5px ${MONO}`, fill: p.muted, 'letter-spacing': 0.9 }));
    if (count !== undefined) {
      parts.push(text(String(count), x + w - 10, y + 16, { font: `400 9.5px ${MONO}`, fill: p.faint, 'text-anchor': 'end' }));
    }
    parts.push(rule(x + 10, y + 24, x + w - 10, y + 24, p.line, 1));
  }
  return group(parts);
}

/** A checkbox, drawn as the app draws it. */
export const check = (x, y, p, { done = false, accent = false } = {}) =>
  group([
    rect(x, y, 10, 10, { rx: 2, fill: done ? (accent ? p.accent : p.ink) : 'none', stroke: done ? 'none' : p.borderStrong, 'stroke-width': 1.2 }),
    done ? path(`M${x + 2.6} ${y + 5.1} l2.1 2.2 4-4.4`, { fill: 'none', stroke: p.card, 'stroke-width': 1.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }) : '',
  ]);

/** A cursor: the one thing the drawing is about, marked. */
export const pointer = (x, y, colour) =>
  group([
    path(`M${x} ${y} l0 13.4 3.4-3.6 2.4 5.2 2.6-1.2-2.4-5.1 4.8-.6z`, {
      fill: colour,
      stroke: 'none',
    }),
  ]);

/** A line of body text, drawn as a rule of a given width. */
export const lineOfText = (x, y, w, colour, opacity = 0.16, h = 1.5) =>
  rect(x, y, w, h, { rx: h / 2, fill: colour, opacity });

/** An arrow, for flow between two things. */
export function arrow(x1, y1, x2, y2, colour, { dash, width = 1.2, head = 4.2 } = {}) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const hx = x2 - Math.cos(angle) * head;
  const hy = y2 - Math.sin(angle) * head;
  const left = `${hx + Math.cos(angle + Math.PI / 2) * head * 0.5} ${hy + Math.sin(angle + Math.PI / 2) * head * 0.5}`;
  const right = `${hx + Math.cos(angle - Math.PI / 2) * head * 0.5} ${hy + Math.sin(angle - Math.PI / 2) * head * 0.5}`;
  return group([
    line(x1, y1, hx, hy, { stroke: colour, 'stroke-width': width, 'stroke-dasharray': dash }),
    path(`M${x2} ${y2} L${left} L${right} Z`, { fill: colour }),
  ]);
}

/** A framed figure with its own viewBox and a title for assistive technology. */
export function figure({ width, height, children, title, desc }) {
  return `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `0 0 ${width} ${height}`, role: title ? 'img' : 'presentation', 'aria-label': title || undefined, 'aria-hidden': title ? undefined : 'true', focusable: 'false' })}>${title ? `<title>${escapeText(title)}</title>` : ''}${desc ? `<desc>${escapeText(desc)}</desc>` : ''}${[].concat(children).join('')}</svg>`;
}

/** Text with one run picked out in another colour, laid out by the browser. */
export function richText(runs, x, y, { font, fill, anchor = 'start', decoration } = {}) {
  const body = runs
    .map(([value, colour]) => `<tspan${colour ? ` fill="${colour}"` : ''}>${escapeText(value)}</tspan>`)
    .join('');
  return `<text${attrs(expandFont({ x, y, font, fill, 'text-anchor': anchor, 'text-decoration': decoration }))}>${body}</text>`;
}
