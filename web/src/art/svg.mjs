// Small SVG writer. Strings in, strings out: no DOM, so the same code renders
// a page, a static file and a social card.

export function escapeText(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

const num = (n) => {
  const r = Math.round(n * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
};

/** Expand a CSS `font` shorthand into real attributes. SVG does not accept the
 *  shorthand as a presentation attribute, and a silent fallback to the default
 *  serif is exactly the kind of drift that makes a drawing look cheap. */
export function expandFont(map) {
  if (!map || !map.font) return map;
  const { font, ...rest } = map;
  const m = /^\s*(?:(\d{3}|normal|bold|\d)\s+)?([\d.]+px)\s+(.+)$/.exec(String(font));
  if (!m) return rest;
  const [, weight, size, family] = m;
  return {
    'font-family': family,
    'font-size': size,
    ...(weight ? { 'font-weight': weight } : {}),
    ...rest,
  };
}

export function attrs(map) {
  return Object.entries(map)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? num(v) : escapeText(v)}"`)
    .join('');
}

export const rect = (x, y, w, h, extra = {}) => `<rect${attrs({ x, y, width: w, height: h, ...extra })}/>`;
export const line = (x1, y1, x2, y2, extra = {}) => `<line${attrs({ x1, y1, x2, y2, ...extra })}/>`;
export const circle = (cx, cy, r, extra = {}) => `<circle${attrs({ cx, cy, r, ...extra })}/>`;
export const path = (d, extra = {}) => `<path${attrs({ d, ...extra })}/>`;
export const group = (children, extra = {}) => `<g${attrs(extra)}>${[].concat(children).join('')}</g>`;

export function text(value, x, y, extra = {}) {
  return `<text${attrs(expandFont({ x, y, ...extra }))}>${escapeText(value)}</text>`;
}

/** A complete SVG document, with a title for assistive technology. */
export function document({ width, height, viewBox, children, title, desc, background }) {
  const box = viewBox || `0 0 ${width} ${height}`;
  const head = [
    `<svg${attrs({ xmlns: 'http://www.w3.org/2000/svg', width, height, viewBox: box, role: title ? 'img' : undefined })}>`,
    title ? `<title>${escapeText(title)}</title>` : '',
    desc ? `<desc>${escapeText(desc)}</desc>` : '',
    background ? rect(0, 0, width, height, { fill: background }) : '',
  ].join('');
  return `${head}${[].concat(children).join('')}</svg>`;
}
