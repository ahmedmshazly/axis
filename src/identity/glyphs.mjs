// Shared by React, the specimen generator and future site art. Geometry only;
// all colour is currentColor and the app's semantic tokens own the palette.
import { markGroup } from '../../web/src/art/mark.mjs';

const path = (d) => `<path d="${d}"/>`;
const circle = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const rect = (x,y,w,h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5"/>`;
export const OBJECTS = Object.freeze({
  axis: markGroup({tone:'currentColor',cut:'small'}),
  person: circle(12,7,3.5)+path('M4 21v-2a8 8 0 0 1 16 0v2'),
  grid: rect(3,3,18,18)+path('M3 12h18M12 3v18'),
  cycle: path('M20 10a8 8 0 0 0-14-4L3 9m0-5v5h5M4 14a8 8 0 0 0 14 4l3-3m0 5v-5h-5'),
  pulse: path('M2 12h5l3-7 4 14 3-7h5'),
  tray: path('M3 13l3-8h12l3 8v7H3zM3 13h5l2 3h4l2-3h5M9 9h6'),
  film: path('M3 5h18v14H3zM7 5v14M17 5v14M3 12h4M17 12h4'),
  pen: path('M12 3l7 9-7 9-7-9zM12 11v10')+circle(12,10,1.4),
  briefcase: rect(3,7,18,14)+path('M8 7V4h8v3M3 13h18M10 12v3h4v-3'),
  browser: rect(2,5,20,14)+path('M2 10h20M6 7.5h.1M10 7.5h.1'),
  layers: path('M3 9l9-5 9 5-9 5zM3 15l9 5 9-5'),
  plot: path('M7 7h10v10H7zM3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5'),
  shield: path('M12 3l8 3v6c0 4-3 7-8 10-5-3-8-6-8-10V6z'),
  page: path('M5 3h9l5 5v13H5zM14 3v5h5M8 12h8m-8 4h8'),
  portico: path('M3 8l9-5 9 5zM4 20h16M7 10v8m5-8v8m5-8v8'),
  spark: path('M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z'),
  coin: circle(12,12,9)+path('M12 6v12m4-9h-5a2 2 0 0 0 0 4h2a2 2 0 0 1 0 4H8'),
  eye: path('M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z')+circle(12,12,3),
  tag: path('M3 3h8l10 10-8 8L3 11z')+circle(7.5,7.5,1.3),
});
export const MODIFIERS = Object.freeze({
  check:path('M4 12l5 5L20 6'), coin:OBJECTS.coin, arrow:path('M4 19L20 4M9 4h11v11'),
  cycle:OBJECTS.cycle, spark:OBJECTS.spark, ring:circle(12,12,8),
  dot:'<circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/>',
  dimension:path('M3 5v14M21 5v14M3 12h18M8 8l-5 4 5 4m8-8 5 4-5 4'),
  slash:path('M5 19L19 5'), stack:path('M4 5h16v5H4zM4 14h16v5H4z'),
});
/** @typedef {keyof typeof OBJECTS} ObjectName */
/** @typedef {keyof typeof MODIFIERS} ModifierName */
/** @typedef {'mint'|'blue'|'violet'|'amber'|'rose'|'slate'} Hue */
/** @typedef {'deep'|'mid'|'soft'} Tone */
/** @typedef {{object:ObjectName,modifier:ModifierName,hue:Hue,tone:Tone,short:string,goal:boolean}} Identity */
export { HUES, TONES } from './vocabulary.mjs';
/** @param {Identity} identity @param {boolean} full @param {number} size */
export function glyphBody(identity,full=false,size=16) {
  const shape=OBJECTS[identity.object];
  // 0d8d47c container rule: projects sit inside a rounded square (CSS on
  // `.identity-glyph[data-kind="project"]`) while goals render as a bare mark,
  // so compact and full marks stay readable at every size without a cramped ring.
  if (!full) return shape;
  // The modifier is separated spatially, not by a background-coloured mask.
  // That makes the same artwork safe on paper, cards and both themes.
  return `<g transform="translate(0 0) scale(.65)">${shape}</g><g transform="translate(15 15) scale(.35)" stroke-width="2.5">${MODIFIERS[identity.modifier]}</g>`;
}
/** @param {Identity} identity @param {number} size */
export function glyphSvg(identity,size=16) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${glyphBody(identity,size>=24,size)}</svg>`;
}
