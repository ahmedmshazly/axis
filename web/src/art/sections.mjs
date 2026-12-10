// Section marks: the small line drawings that sit beside a numbered section
// heading. One grid (24), one weight (1.5), round joins, currentColor, so they
// behave like punctuation rather than decoration. Each one draws the thing the
// section is about, at a size where anything fussier would turn to mush.
import { circle, group, line, path, rect, attrs } from './svg.mjs';

const S = 24;
const stroke = (colour, width = 1.5) => ({ fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });

const marks = {
  // capture: a line of paper, and something dropping into it
  capture: (c) => [
    path('M4 14.5h16', stroke(c)),
    path('M7 14.5v4.2a1.4 1.4 0 0 0 1.4 1.4h7.2a1.4 1.4 0 0 0 1.4-1.4v-4.2', stroke(c)),
    path('M12 3.6v7', stroke(c)),
    path('M9.4 8.4 12 11l2.6-2.6', stroke(c)),
  ],
  // sort: the four quadrants, one chosen
  sort: (c) => [
    path('M12 3v18M3 12h18', stroke(c, 1.4)),
    rect(3.6, 3.6, 6.6, 6.6, { fill: c }),
  ],
  // focus: one thing, and the ring around it
  focus: (c) => [
    circle(12, 12, 7.4, stroke(c)),
    circle(12, 12, 2.6, { fill: c }),
    path('M12 1.8v2.4M12 19.8v2.4M1.8 12h2.4M19.8 12h2.4', stroke(c, 1.3)),
  ],
  // board: lanes, with one card sitting in one of them
  board: (c) => [
    path('M4.5 4v16M12 4v16M19.5 4v16', stroke(c, 1.4)),
    rect(2.6, 7.6, 3.8, 5.4, { rx: 0.8, fill: c }),
    rect(10.1, 12, 3.8, 5.4, { rx: 0.8, fill: 'none', stroke: c, 'stroke-width': 1.3 }),
  ],
  // inbox: a tray, and the thing that just landed in it
  inbox: (c) => [
    path('M4 13.4h4.6l1.4 2.4h4l1.4-2.4H20', stroke(c)),
    path('M4 13.4 6.6 5.4h10.8l2.6 8v4.2a1.4 1.4 0 0 1-1.4 1.4H5.4A1.4 1.4 0 0 1 4 17.6z', stroke(c, 1.3)),
    circle(12, 10.2, 1.7, { fill: c }),
  ],
  // projects: three sheets, the top one offset
  projects: (c) => [
    path('M6.6 5.6h10.8', stroke(c, 1.3)),
    path('M4.6 8.6h14.8', stroke(c, 1.3)),
    rect(3.2, 11.4, 17.6, 9, { rx: 1.4, ...stroke(c) }),
    path('M7 15.9h5.4', stroke(c, 1.3)),
  ],
  // recurrence: a loop that comes back, with the notch where it repeats
  recurrence: (c) => [
    path('M19.2 12a7.2 7.2 0 1 1-2.5-5.5', stroke(c)),
    path('M19.6 3.6v3.6h-3.6', stroke(c)),
    circle(12, 12, 1.8, { fill: c }),
  ],
  // search: a lens, and the line it is looking along
  search: (c) => [
    circle(10.6, 10.6, 5.6, stroke(c)),
    path('M14.8 14.8 20 20', stroke(c)),
  ],
  // export: the tray, and the copy leaving it
  export: (c) => [
    path('M4 15.6v3.2a1.4 1.4 0 0 0 1.4 1.4h13.2a1.4 1.4 0 0 0 1.4-1.4v-3.2', stroke(c)),
    path('M12 3.6v10.2', stroke(c)),
    path('M8.6 7 12 3.6 15.4 7', stroke(c)),
  ],
  // local mode: sealed in this machine, no cloud, no line out
  local: (c) => [
    rect(4.2, 4.2, 15.6, 15.6, { rx: 2, ...stroke(c) }),
    path('M4.2 9.2h15.6', stroke(c, 1.3)),
    circle(8, 6.7, 1.05, { fill: c }),
    circle(11, 6.7, 1.05, { fill: c }),
    circle(12, 15, 2.2, { fill: c }),
  ],
  // privacy: a page closed, with the seam where it is sealed
  privacy: (c) => [
    path('M12 3.6 19.6 6.6v5.6c0 4.2-3.2 7.2-7.6 8.2-4.4-1-7.6-4-7.6-8.2V6.6z', stroke(c)),
    circle(12, 11.6, 1.9, { fill: c }),
    path('M12 13.5v3', stroke(c, 1.3)),
  ],
  // pricing: three tiers, one of them chosen
  pricing: (c) => [
    path('M4 8h10M4 12h16M4 16h7', stroke(c, 1.3)),
    rect(15.4, 6.4, 3.2, 3.2, { fill: c }),
  ],
  // writing: three lines of text and a full stop
  writing: (c) => [
    path('M4 7h16M4 12h16M4 17h8.6', stroke(c, 1.3)),
    circle(16.2, 17, 1.9, { fill: c }),
  ],
};

export const SECTION_MARKS = Object.keys(marks);

/** One section mark as an inline SVG string. */
export function sectionMark(name, { size = 24, colour = 'currentColor', title } = {}) {
  const draw = marks[name];
  if (!draw) throw new Error(`art: no section mark named ${name}`);
  const svgAttrs = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: size,
    height: size,
    viewBox: `0 0 ${S} ${S}`,
    role: title ? 'img' : 'presentation',
    'aria-label': title || undefined,
    'aria-hidden': title ? undefined : 'true',
    focusable: 'false',
  };
  return `<svg${attrs(svgAttrs)}>${title ? `<title>${title}</title>` : ''}${group(draw(colour))}</svg>`;
}

export const SECTION_MEANING = {
  capture: 'An arrow dropping into a tray',
  sort: 'The four quadrants with the first one chosen',
  focus: 'One point inside a ring',
  board: 'Three lanes with a card in one of them',
  inbox: 'A tray with what just landed in it',
  projects: 'Sheets stacked behind the top one',
  recurrence: 'A loop returning to its own start',
  search: 'A lens on the thing being looked for',
  export: 'A tray with a copy leaving it',
  local: 'A sealed window with the mark inside it',
  privacy: 'A page closed, with the seam where it is sealed',
  pricing: 'Three tiers with one chosen',
  writing: 'Lines of text and a full stop',
};
