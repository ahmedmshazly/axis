// The home plate: the whole day drawn as hairlines, and one point they all
// lead to. It says the thing the product does without showing a screenshot:
// everything is in the field, one of it is next.
//
// Geometry only, no text, so it can sit beside a headline or behind it. Every
// line is a cubic from the left edge to a point, and the ends are deliberately
// frayed: a bundle gathered, not a solid wedge.
import { circle, path, rect } from './svg.mjs';
import { palette } from './palette.mjs';
import { stream } from './random.mjs';

const DEFAULT = {
  width: 1200,
  height: 760,
  lines: 46,
  // Where the work gathers. Right of centre leaves paper for a headline.
  point: { x: 0.735, y: 0.46 },
  // How far short of the point the bundle stops, in pixels, and how widely the
  // ends fray once they get there.
  stop: [18, 52],
  fray: [0.02, 0.13],
  seed: 'axis-hero',
  // Which edge the day arrives from: the left on a wide plate, the top on a
  // portrait one, so the bundle always enters the way the page is read.
  entry: 'left',
};

/** One plate. palette: CSS custom properties (inline) or resolved values (file). */
export function heroSvg(options = {}) {
  const o = { ...DEFAULT, ...options };
  const p = options.palette || palette('css');
  const { width: W, height: H } = o;
  const px = o.point.x * W;
  const py = o.point.y * H;
  const s = stream(o.seed);
  const margin = Math.round(Math.min(W, H) * 0.05);
  const parts = [];

  parts.push(rect(0, 0, W, H, { fill: p.paper }));
  parts.push(rect(0.5, 0.5, W - 1, H - 1, { fill: 'none', stroke: p.line }));

  for (let i = 0; i <= o.lines; i += 1) {
    const t = i / o.lines;
    const vertical = o.entry === 'top';
    const along = margin + t * ((vertical ? W : H) - margin * 2) + s.float(-4, 4);
    const distance = Math.abs(along - (vertical ? px : py)) / ((vertical ? W : H) / 2 - margin);
    const opacity = Math.max(0.06, 0.34 - 0.24 * distance);
    const stop = o.stop[0] + s.float(0, o.stop[1] - o.stop[0]);
    const fray = o.fray[0] + s.float(0, o.fray[1] - o.fray[0]);
    const bend = 0.42 + s.float(0, 0.26);
    if (vertical) {
      const y0 = margin + s.float(-6, 10);
      const ex = px + (along - px) * fray;
      const ey = py - stop;
      const c1y = y0 + (ey - y0) * bend;
      const c2y = ey - (ey - y0) * 0.3;
      parts.push(
        path(`M${along.toFixed(1)} ${y0.toFixed(1)} C ${along.toFixed(1)} ${c1y.toFixed(1)}, ${ex.toFixed(1)} ${c2y.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`, {
          fill: 'none',
          stroke: p.ink,
          'stroke-width': 1.25,
          opacity: opacity.toFixed(3),
        }),
      );
    } else {
      const x0 = margin + s.float(-6, 10);
      const ex = px - stop;
      const ey = py + (along - py) * fray;
      const c1x = x0 + (ex - x0) * bend;
      const c2x = ex - (ex - x0) * 0.3;
      parts.push(
        path(`M${x0.toFixed(1)} ${along.toFixed(1)} C ${c1x.toFixed(1)} ${along.toFixed(1)}, ${c2x.toFixed(1)} ${ey.toFixed(1)}, ${ex.toFixed(1)} ${ey.toFixed(1)}`, {
          fill: 'none',
          stroke: p.ink,
          'stroke-width': 1.25,
          opacity: opacity.toFixed(3),
        }),
      );
    }
  }

  parts.push(circle(px, py, Math.round(W * 0.0075), { fill: p.accent }));
  return { width: W, height: H, body: parts.join('') };
}
