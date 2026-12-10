// Social cards, 1200 by 630. The title of the page, the mark, and the same
// drawn motif the site uses, kept quiet so the words carry. One card per route,
// generated, so a new page cannot ship with a missing or stale card.
import { attrs, circle, group, rect, text } from './svg.mjs';
import { palette } from './palette.mjs';
import { stream } from './random.mjs';
import { motif } from './motifs.mjs';
import { MONO, SANS, richText } from './sketch.mjs';
import { markGroup } from './mark.mjs';

export const OG = { width: 1200, height: 630 };

/** Greedy wrap on an estimated advance width, which is close enough for Inter
 *  at a fixed size and keeps the generator deterministic in Node. */
function wrap(value, maxWidth, size, tracking = 0) {
  const perChar = size * 0.54 + tracking;
  const max = Math.max(8, Math.floor(maxWidth / perChar));
  const words = String(value).split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * card: { title, kicker, path, motif, seed }
 */
export function ogSvg(card, { palette: mode = 'light' } = {}) {
  const p = palette(mode);
  const { width: W, height: H } = OG;
  const s = stream(`og:${card.seed || card.path || card.title}`);
  const m = 48;
  const parts = [
    rect(0, 0, W, H, { fill: p.paper }),
    rect(m, m, W - m * 2, H - m * 2, { fill: 'none', stroke: p.line, 'stroke-width': 1.2 }),
  ];

  // the mark, and the name beside it
  parts.push(markGroup({ x: 70, y: 60, size: 34, tone: 'ink', palette: mode }));
  parts.push(richText([['axis', p.ink], ['.', p.accent]], 126, 98, { font: `600 25px ${SANS}`, fill: p.ink }));
  if (false) parts.push(circle(0, 0, 0, { fill: p.accent }));

  if (card.kicker) {
    parts.push(text(card.kicker.toUpperCase(), W - m - 24, 96, {
      font: `500 12px ${MONO}`,
      fill: p.accent,
      'letter-spacing': 2,
      'text-anchor': 'end',
    }));
  }

  // the motif, held back so it never competes with the words
  const mb = { x: W - 424, y: 196, w: 348, h: 258 };
  parts.push(group([motif(card.motif || 'grid', s, mb, p)], { opacity: 0.62 }));

  const size = 62;
  const lines = wrap(card.title, 660, size, -1.4).slice(0, 3);
  const lh = size * 1.06;
  const blockTop = 150;
  const blockHeight = 356;
  const startY = blockTop + (blockHeight - lines.length * lh) / 2 + size * 0.76;
  lines.forEach((line, i) => {
    parts.push(text(line, m + 24, startY + i * lh, { font: `600 ${size}px ${SANS}`, fill: p.ink, 'letter-spacing': -1.4 }));
  });

  parts.push(rect(m + 24, H - 132, W - (m + 24) * 2, 1.2, { fill: p.line }));
  parts.push(text(card.path || '', m + 24, H - 96, { font: `400 13px ${MONO}`, fill: p.muted, 'letter-spacing': 0.6 }));
  parts.push(text('Work with direction', W - m - 24, H - 96, { font: `400 13px ${MONO}`, fill: p.muted, 'text-anchor': 'end', 'letter-spacing': 0.6 }));

  return `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': card.title })}>${parts.join('')}</svg>`;
}
