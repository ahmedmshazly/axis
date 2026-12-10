// Article covers. A cover is a plate: paper, a hairline frame, a drawn motif
// for that piece, and its plate numeral. The motif comes from the piece's
// subject and its exact shape from a seed in its slug, so the shelf reads as
// one hand and no two pieces share a picture.
import { attrs, rect, text } from './svg.mjs';
import { palette } from './palette.mjs';
import { stream } from './random.mjs';
import { motif } from './motifs.mjs';
import { MONO } from './sketch.mjs';

export const COVER = { width: 800, height: 600 };

export function coverSvg(plate, { palette: mode = 'light', width = COVER.width, height = COVER.height } = {}) {
  const p = palette(mode);
  const s = stream(`cover:${plate.slug}`);
  const margin = Math.round(width * 0.03);
  const frame = rect(margin, margin, width - margin * 2, height - margin * 2, { fill: 'none', stroke: p.line, 'stroke-width': 1.2 });
  const bounds = { x: width * 0.08, y: height * 0.1, w: width * 0.84, h: height * 0.68 };
  const body = [
    rect(0, 0, width, height, { fill: p.paper }),
    frame,
    motif(plate.motif, s, bounds, p),
  ];
  if (plate.numeral) {
    body.push(text(plate.numeral, margin + 26, height - margin - 22, {
      font: `400 12px ${MONO}`,
      fill: p.muted,
      'letter-spacing': 3,
    }));
    body.push(rect(margin + 26, height - margin - 34, 16, 1.4, { fill: p.accent }));
  }
  return `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': `${plate.title}, plate ${plate.numeral || 'featured'}` })}>${body.join('')}</svg>`;
}
