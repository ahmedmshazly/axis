// The explanatory figures. Every one is drawn: hairlines, type, and one accent
// on the thing the figure is about. The tasks, projects and quadrant words come
// from the app's own fixture workspace, so a figure shows the product as it
// behaves rather than a decorative arrangement.
import { circle, group, path, rect, text } from './svg.mjs';
import { palette } from './palette.mjs';
import { MONO, SANS, arrow, card, check, figure, label, lane, lineOfText, panel, pointer, richText, rule } from './sketch.mjs';

export const FIGURE = { width: 520, height: 340 };

const W = FIGURE.width;
const H = FIGURE.height;

const QUADRANTS = [
  { key: 'q1', word: 'Do now' },
  { key: 'q2', word: 'Plan' },
  { key: 'q3', word: 'Simplify' },
  { key: 'q4', word: 'Reconsider' },
];

const figures = {
  // 01 capture: a thought in the box, before any decision is made
  capture(p) {
    return [
      panel(0, 0, W, H, p),
      rect(24, 22, W - 48, 46, { rx: 3, fill: p.paper, stroke: p.accent, 'stroke-width': 1.4 }),
      text('An idea for a herb bed', 40, 51, { font: `500 13px ${SANS}`, fill: p.ink }),
      rect(191, 36, 1.8, 18, { fill: p.accent }),
      text('Enter to capture', W - 40, 51, { font: `400 9px ${MONO}`, fill: p.muted, 'text-anchor': 'end', 'letter-spacing': 0.6 }),
      label('Inbox', 24, 96, p),
      text('4', 40, 96, { font: `400 9px ${MONO}`, fill: p.faint }),
      card(24, 110, W - 48, 38, p, { title: 'An idea for a herb bed', meta: 'no project', accent: true }),
      card(24, 156, W - 48, 38, p, { title: 'Tidy the garden shed', meta: 'no project' }),
      card(24, 202, W - 48, 38, p, { title: 'Find a book for next month', meta: 'Book Club' }),
      card(24, 248, W - 48, 38, p, { title: 'Collect useful phrases', meta: 'Language Practice' }),
      text('Nothing is filed yet. Deciding comes later.', 24, 316, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
  },

  // 02 sort: the same work, put where it belongs
  sort(p) {
    const x0 = 24;
    const y0 = 34;
    const cw = (W - 48 - 14) / 2;
    const ch = 128;
    const cells = QUADRANTS.map((q, i) => {
      const x = x0 + (i % 2) * (cw + 14);
      const y = y0 + Math.floor(i / 2) * (ch + 16);
      return group([
        rect(x, y, cw, ch, { rx: 3, fill: 'none', stroke: p.line, 'stroke-width': 1.2 }),
        circle(x + 13, y + 17, 3.2, { fill: p[q.key] }),
        text(q.word, x + 23, y + 20, { font: `500 10px ${MONO}`, fill: p.muted, 'letter-spacing': 0.8 }),
        text(String([2, 2, 1, 1][i]), x + cw - 12, y + 20, { font: `400 9px ${MONO}`, fill: p.faint, 'text-anchor': 'end' }),
        rule(x + 10, y + 30, x + cw - 10, y + 30, p.line, 1),
      ]);
    }).join('');
    return [
      panel(0, 0, W, H, p),
      cells,
      card(x0 + 10, y0 + 40, cw - 20, 34, p, { title: 'Review the irrigation layout', accent: true, tick: p.q1 }),
      card(x0 + 10, y0 + 80, cw - 20, 34, p, { title: 'Prepare discussion notes', tick: p.q1 }),
      card(x0 + cw + 24, y0 + 40, cw - 20, 34, p, { title: 'Read the next chapter', tick: p.q2 }),
      card(x0 + cw + 24, y0 + 80, cw - 20, 34, p, { title: 'Draft the workshop outline', tick: p.q2 }),
      card(x0 + 10, y0 + ch + 56, cw - 20, 34, p, { title: 'Organize the tool shelf', tick: p.q3 }),
      card(x0 + cw + 24, y0 + ch + 56, cw - 20, 34, p, { title: 'Tidy the garden shed', tick: p.q4 }),
      text('Important on one axis, urgent on the other.', 24, 320, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
  },

  // 03 focus: one card, and the reason it was the one
  focus(p) {
    const cx = 76;
    const cy = 74;
    const cw = W - 152;
    return [
      panel(0, 0, W, H, p),
      ...[0, 1, 2].map((i) => rect(cx + i * 3, cy - 26 - i * 6, cw, 30, { rx: 3, fill: p.paper, stroke: p.line, 'stroke-width': 1 })),
      rect(cx, cy, cw, 152, { rx: 3, fill: p.card, stroke: p.accent, 'stroke-width': 1.6 }),
      text('Do now', cx + 22, cy + 30, { font: `500 9px ${MONO}`, fill: p.q1, 'letter-spacing': 1 }),
      text('Refine the garden timeline layout', cx + 22, cy + 60, { font: `600 15px ${SANS}`, fill: p.ink }),
      text('Garden Renovation · Planning', cx + 22, cy + 82, { font: `400 10px ${MONO}`, fill: p.muted }),
      rule(cx + 22, cy + 98, cx + cw - 22, cy + 98, p.line, 1),
      text('Important, and due today.', cx + 22, cy + 118, { font: `400 10.5px ${SANS}`, fill: p.muted }),
      rect(cx + cw - 110, cy + 108, 88, 30, { rx: 3, fill: p.accent }),
      text('Done', cx + cw - 66, cy + 127, { font: `500 11px ${SANS}`, fill: p.accentInk, 'text-anchor': 'middle' }),
      text('Everything else waits outside the card.', cx, 316, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
  },

  // 04 done and next: the loop closes and reopens
  next(p) {
    const cx = 76;
    const cw = W - 152;
    return [
      panel(0, 0, W, H, p),
      rect(cx, 40, cw, 104, { rx: 3, fill: p.paper, stroke: p.line, 'stroke-width': 1.2 }),
      check(cx + 22, 60, p, { done: true, accent: true }),
      text('Refine the garden timeline layout', cx + 42, 70, { font: `500 14px ${SANS}`, fill: p.muted, 'text-decoration': 'line-through', style: 'text-decoration-thickness:2px;text-decoration-color:#7d8f83' }),
      text('Done today · Garden Renovation', cx + 22, 104, { font: `400 10px ${MONO}`, fill: p.faint }),
      text('The next one is already picked.', cx + 22, 128, { font: `400 10.5px ${SANS}`, fill: p.muted }),
      arrow(cx + cw / 2, 156, cx + cw / 2, 194, p.border),
      rect(cx, 202, cw, 104, { rx: 3, fill: p.card, stroke: p.accent, 'stroke-width': 1.6 }),
      text('Do now', cx + 22, 226, { font: `500 9px ${MONO}`, fill: p.q1, 'letter-spacing': 1 }),
      text('Prepare discussion notes', cx + 22, 252, { font: `600 14px ${SANS}`, fill: p.ink }),
      text('Book Club · due tomorrow', cx + 22, 274, { font: `400 10px ${MONO}`, fill: p.muted }),
      text('One at a time, in order.', cx, 320, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
  },

  // The board: four lanes, the fifth running off the edge, the way a real
  // board does when the window is narrower than the work.
  board(p) {
    const lanes = [
      ['Backlog', 2, [['Watering schedule', 'Garden'], ['Phrase list', 'Language']]],
      ['To do', 3, [['Irrigation layout', 'Garden'], ['Discussion notes', 'Book Club']]],
      ['In progress', 2, [['Timeline layout', 'Garden'], ['Workshop outline', 'Studio']]],
      ['Waiting', 2, [['Book delivery', 'Book Club'], ['Workshop date', 'Studio']]],
    ];
    const x0 = 20;
    const lw = 140;
    const gap = 10;
    const parts = [panel(0, 0, W, H, p)];
    lanes.forEach(([title, count, items], i) => {
      const x = x0 + i * (lw + gap);
      const isFocus = title === 'In progress';
      parts.push(lane(x, 24, lw, 250, p, { title, count }));
      items.forEach(([t, project], k) => {
        parts.push(card(x + 9, 60 + k * 56, lw - 18, 46, p, {
          title: t,
          meta: project,
          accent: isFocus && k === 0,
          radius: 2.5,
        }));
      });
    });
    parts.push(text('Five lanes. Nothing moves on its own.', 20, 306, { font: `400 10px ${MONO}`, fill: p.muted }));
    return parts;
  },

  // The inbox: everything that arrived, and the one decision it asks for
  inbox(p) {
    const rows = [
      ['An idea for a herb bed', 'no project', true],
      ['Tidy the garden shed', 'no project', false],
      ['Find a book for next month', 'Book Club', false],
      ['Collect useful phrases', 'Language Practice', false],
    ];
    const parts = [
      panel(0, 0, W, H, p),
      label('Inbox', 26, 40, p),
      text('4 waiting', 96, 40, { font: `400 9px ${MONO}`, fill: p.faint }),
      rule(26, 52, W - 26, 52, p.line, 1),
    ];
    rows.forEach(([t, meta, first], i) => {
      const y = 68 + i * 46;
      parts.push(rect(26, y, W - 52, 38, { rx: 3, fill: first ? p.card : 'none', stroke: first ? p.accent : p.line, 'stroke-width': first ? 1.5 : 1.1 }));
      parts.push(circle(42, y + 19, 2, { fill: first ? p.accent : p.borderStrong }));
      parts.push(text(t, 54, y + 17, { font: `500 11.5px ${SANS}`, fill: p.ink }));
      parts.push(text(meta, 54, y + 30, { font: `400 9px ${MONO}`, fill: p.muted }));
      parts.push(text(first ? 'Promote to the board' : 'Keep, or drop', W - 40, y + 22, { font: `400 9px ${MONO}`, fill: first ? p.accent : p.faint, 'text-anchor': 'end' }));
    });
    parts.push(text('Deciding is the only work here.', 26, 314, { font: `400 10px ${MONO}`, fill: p.muted }));
    return parts;
  },

  // Matrix and focus: the same day seen twice, once as a shape, once as a card
  matrix(p) {
    const parts = [panel(0, 0, W, H, p)];
    const bx = 26;
    const by = 26;
    const bw = W - 52;
    const bh = 190;
    parts.push(rect(bx, by, bw, bh, { rx: 3, fill: 'none', stroke: p.line }));
    parts.push(rule(bx + bw / 2, by, bx + bw / 2, by + bh, p.line, 1));
    parts.push(rule(bx, by + bh / 2, bx + bw, by + bh / 2, p.line, 1));
    const counts = [2, 3, 1, 1];
    QUADRANTS.forEach((q, i) => {
      const cx = bx + 16 + (i % 2) * (bw / 2);
      const cy = by + 24 + Math.floor(i / 2) * (bh / 2);
      parts.push(circle(cx + 4, cy - 4, 3.2, { fill: p[q.key] }));
      parts.push(text(q.word, cx + 15, cy, { font: `500 9.5px ${MONO}`, fill: p.muted, 'letter-spacing': 0.7 }));
      parts.push(text(String(counts[i]), cx + 15, cy + 22, { font: `500 15px ${MONO}`, fill: p.ink }));
      for (let k = 0; k < counts[i]; k += 1) {
        parts.push(circle(cx + 62 + k * 11, cy + 17, 2.6, { fill: p[q.key], opacity: 0.55 }));
      }
    });
    parts.push(text('Focus', 26, 240, { font: `500 9px ${MONO}`, fill: p.muted, 'letter-spacing': 1 }));
    parts.push(rect(26, 250, W - 52, 46, { rx: 3, fill: p.card, stroke: p.accent, 'stroke-width': 1.5 }));
    parts.push(text('Review the irrigation layout', 40, 270, { font: `500 12px ${SANS}`, fill: p.ink }));
    parts.push(text('Do now · due today', 40, 285, { font: `400 9px ${MONO}`, fill: p.muted }));
    parts.push(text('One card at a time.', W - 40, 276, { font: `400 9px ${MONO}`, fill: p.accent, 'text-anchor': 'end' }));
    parts.push(text('Sort by important and urgent, then take one.', 26, 322, { font: `400 10px ${MONO}`, fill: p.muted }));
    return parts;
  },

  // A project: a name, an objective, and the work under it in sections
  projects(p) {
    const parts = [
      panel(0, 0, W, H, p),
      label('Project', 26, 36, p),
      text('Garden Renovation', 26, 62, { font: `600 17px ${SANS}`, fill: p.ink }),
      text('Turn the back garden into a place to sit and grow food.', 26, 82, { font: `400 10.5px ${SANS}`, fill: p.muted }),
      rule(26, 96, W - 26, 96, p.line, 1),
      text('3 of 7 done', W - 26, 36, { font: `400 9px ${MONO}`, fill: p.faint, 'text-anchor': 'end' }),
      rect(26, 44, W - 52, 2.4, { rx: 1.2, fill: p.line }),
      rect(26, 44, (W - 52) * 0.43, 2.4, { rx: 1.2, fill: p.accent }),
    ];
    const sections = [
      ['Planning', [['Define the planting zones', true], ['Review the watering schedule', false]]],
      ['Build', [['Review the irrigation layout', false], ['Organize the tool shelf', false]]],
    ];
    let y = 116;
    sections.forEach(([name, rows]) => {
      parts.push(text(name, 26, y, { font: `500 9.5px ${MONO}`, fill: p.muted, 'letter-spacing': 0.9 }));
      parts.push(rule(26, y + 10, W - 26, y + 10, p.line, 1));
      y += 22;
      rows.forEach(([t, done]) => {
        parts.push(check(26, y, p, { done }));
        parts.push(text(t, 46, y + 9, { font: `500 ${done ? 12 : 11.5}px ${SANS}`, fill: done ? p.muted : p.ink, 'text-decoration': done ? 'line-through' : undefined, style: done ? 'text-decoration-thickness:2px;text-decoration-color:#7d8f83' : undefined }));
        y += 26;
      });
      y += 10;
    });
    parts.push(text('Sections hold the work without splitting the project.', 26, 322, { font: `400 10px ${MONO}`, fill: p.muted }));
    return parts;
  },

  // Recurrence: the instance you finished, and the one it made
  recurrence(p) {
    const cx = 60;
    const cw = W - 120;
    const parts = [
      panel(0, 0, W, H, p),
      rect(cx, 34, cw, 74, { rx: 3, fill: p.paper, stroke: p.line, 'stroke-width': 1.2 }),
      check(cx + 18, 50, p, { done: true, accent: true }),
      text('Water the seedlings', cx + 38, 60, { font: `500 13px ${SANS}`, fill: p.muted, 'text-decoration': 'line-through', style: 'text-decoration-thickness:2px;text-decoration-color:#7d8f83' }),
      text('Every Monday · finished 8 Dec', cx + 18, 92, { font: `400 9.5px ${MONO}`, fill: p.faint }),
      arrow(cx + cw / 2, 116, cx + cw / 2, 152, p.border),
      text('spawns the next one', cx + cw / 2 + 12, 138, { font: `400 9px ${MONO}`, fill: p.muted }),
      rect(cx, 160, cw, 74, { rx: 3, fill: p.card, stroke: p.accent, 'stroke-width': 1.5 }),
      check(cx + 18, 176, p, {}),
      text('Water the seedlings', cx + 38, 186, { font: `500 12px ${SANS}`, fill: p.ink }),
      text('Every Monday · due 15 Dec', cx + 18, 218, { font: `400 9.5px ${MONO}`, fill: p.muted }),
      text('Repeats weekly, with no end date set.', cx + 18, 250, { font: `400 9.5px ${MONO}`, fill: p.muted }),
      text('You never re-enter it. The date moves itself.', cx, 316, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
    return parts;
  },

  // Search: the palette, with the match underlined rather than highlighted
  search(p) {
    const parts = [
      panel(0, 0, W, H, p),
      rect(26, 30, W - 52, 44, { rx: 3, fill: p.card, stroke: p.accent, 'stroke-width': 1.4 }),
      text('timel', 42, 58, { font: `500 13px ${SANS}`, fill: p.ink }),
      rect(88, 44, 1.6, 16, { fill: p.accent }),
      text('Ctrl K', W - 42, 58, { font: `400 9px ${MONO}`, fill: p.faint, 'text-anchor': 'end' }),
      label('3 results', 26, 96, p),
    ];
    const results = [
      [['Refine the garden ', 'timeline', ' layout'], 'In progress · Garden Renovation'],
      [['', 'Timeline', ' notes for the build'], 'Planning · Garden Renovation'],
      [['Ship a thoughtful, reliable ', 'timeline', '.'], 'Objective · Garden Renovation'],
    ];
    results.forEach(([runs, meta], i) => {
      const y = 108 + i * 54;
      const first = i === 0;
      parts.push(rect(26, y, W - 52, 46, { rx: 3, fill: first ? p.card : 'none', stroke: first ? p.border : p.line, 'stroke-width': 1 }));
      parts.push(richText([[runs[0], p.ink], [runs[1], p.accent], [runs[2], p.ink]], 42, y + 20, { font: `500 11.5px ${SANS}`, fill: p.ink }));
      parts.push(text(meta, 42, y + 36, { font: `400 9px ${MONO}`, fill: p.muted }));
      if (first) parts.push(text('Open', W - 42, y + 24, { font: `400 9px ${MONO}`, fill: p.accent, 'text-anchor': 'end' }));
    });
    parts.push(text('One field for tasks, projects and their text.', 26, 316, { font: `400 10px ${MONO}`, fill: p.muted }));
    return parts;
  },

  // Export: the whole workspace, leaving as a file
  export(p) {
    const parts = [
      panel(0, 0, W, H, p),
      label('Your workspace', 26, 40, p),
      ...[0, 1, 2, 3].map((i) => rect(26, 54 + i * 22, 190, 2, { rx: 1, fill: p.ink, opacity: 0.18 })),
      text('15 tasks · 4 projects', 26, 152, { font: `400 9px ${MONO}`, fill: p.muted }),
      arrow(232, 112, 300, 112, p.accent),
      rect(306, 40, 190, 148, { rx: 3, fill: p.card, stroke: p.border, 'stroke-width': 1.2 }),
      text('axis-export.json', 322, 62, { font: `500 11px ${MONO}`, fill: p.ink }),
      text('{', 322, 84, { font: `400 10px ${MONO}`, fill: p.muted }),
      ...[0, 1, 2, 3].map((i) => rect(336, 94 + i * 14, 100 + (i % 2) * 26, 2, { rx: 1, fill: p.ink, opacity: 0.16 })),
      text('}', 322, 172, { font: `400 10px ${MONO}`, fill: p.muted }),
      text('Markdown, too', 306, 208, { font: `400 9px ${MONO}`, fill: p.accent }),
      rule(26, 232, W - 26, 232, p.line, 1),
      text('Everything, in full. Never gated behind a plan.', 26, 258, { font: `400 10.5px ${SANS}`, fill: p.muted }),
      text('Readable by anything that reads JSON.', 26, 278, { font: `400 10.5px ${SANS}`, fill: p.muted }),
      text('It is your work, not ours to hold.', 26, 316, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
    return parts;
  },

  // Local mode: the app on your own machine, with no line out
  local(p) {
    const parts = [
      panel(0, 0, W, H, p),
      rect(26, 30, W - 52, 30, { rx: 3, fill: p.paper, stroke: p.line, 'stroke-width': 1.2 }),
      ...[0, 1, 2].map((i) => circle(42 + i * 11, 45, 2.4, { fill: p.line })),
      text('127.0.0.1:4173', 84, 49, { font: `400 9.5px ${MONO}`, fill: p.muted }),
      rect(26, 70, W - 52, 190, { rx: 3, fill: 'none', stroke: p.line, 'stroke-width': 1.2 }),
      ...[0, 1, 2].map((i) => rect(44, 88 + i * 26, 150 + i * 22, 2, { rx: 1, fill: p.ink, opacity: 0.14 })),
      ...[0, 1].map((i) => rect(44, 168 + i * 30, 200, 22, { rx: 2, fill: 'none', stroke: p.line, 'stroke-width': 1 })),
      rect(300, 96, 168, 130, { rx: 3, fill: p.card, stroke: p.border, 'stroke-width': 1.2 }),
      text('No account', 316, 122, { font: `500 11px ${SANS}`, fill: p.ink }),
      text('Nothing leaves this machine.', 316, 142, { font: `400 9.5px ${MONO}`, fill: p.muted }),
      circle(316 + 4, 168, 3, { fill: p.accent }),
      text('Local mode, on by default.', 328, 172, { font: `400 9px ${MONO}`, fill: p.muted }),
      text('Sign in only when you want it synced.', 316, 196, { font: `400 9px ${MONO}`, fill: p.muted }),
      text('Your first run needs no account at all.', 26, 300, { font: `400 10px ${MONO}`, fill: p.muted }),
    ];
    return parts;
  },
};

export const DIAGRAM_NAMES = Object.keys(figures);

/** One figure as an inline SVG string. palette: 'css' follows the page theme. */
export function diagram(name, { palette: mode = 'css', title, desc } = {}) {
  const draw = figures[name];
  if (!draw) throw new Error(`art: no figure named ${name}`);
  const p = palette(mode);
  return figure({ width: W, height: H, title, desc, children: draw(p) });
}
