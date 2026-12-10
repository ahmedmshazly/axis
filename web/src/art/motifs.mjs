// Motifs: the drawn figures that carry a piece of writing on its cover.
//
// Each one is a small piece of geometry chosen for what the piece is about,
// then varied by a seed taken from its slug, so two pieces on the same subject
// never come out identical and the whole shelf still reads as one hand. Hair
// lines are ink, one element is the accent, and nothing is a pattern for its
// own sake: every motif is a diagram of its own argument.
import { circle, group, path, rect } from './svg.mjs';

const box = (b) => ({ x: b.x, y: b.y, w: b.w, h: b.h });

const motifs = {
  // A file that answers from its end: stacked plates, one edge inked.
  layers(s, b, p) {
    const n = s.int(6, 9);
    const gap = b.h / (n + 2);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const inset = s.float(0, b.w * 0.06) + i * 3;
      const y = b.y + gap * 0.6 + i * gap;
      const x1 = b.x + inset;
      const x2 = b.x + b.w - inset - s.float(0, b.w * 0.05);
      const accent = i === n - 2;
      parts.push(rect(x1, y, x2 - x1, gap * 0.72, {
        rx: 2,
        fill: accent ? p.accentSoft : 'none',
        stroke: accent ? p.accent : p.border,
        'stroke-width': accent ? 2 : 1.2,
      }));
    }
    return parts;
  },

  // A calendar, a ledger, a month that is not a number: cells, one marked.
  grid(s, b, p) {
    const cols = s.int(4, 6);
    const rows = s.int(3, 4);
    const cw = b.w / cols;
    const ch = b.h / rows;
    const mark = s.int(0, cols * rows - 1);
    const parts = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const x = b.x + c * cw;
        const y = b.y + r * ch;
        parts.push(rect(x, y, cw, ch, { fill: i === mark ? p.accent : 'none', stroke: p.border, 'stroke-width': 1.1 }));
      }
    }
    return parts;
  },

  // One question, three answers.
  branch(s, b, p) {
    const split = b.x + b.w * s.float(0.32, 0.44);
    const midY = b.y + b.h / 2;
    const ends = [b.y + b.h * 0.18, midY, b.y + b.h * 0.82];
    const parts = [path(`M${b.x} ${midY} L${split} ${midY}`, { fill: 'none', stroke: p.ink, 'stroke-width': 1.4 })];
    ends.forEach((ey, i) => {
      const accent = i === 2;
      parts.push(path(`M${split} ${midY} C ${split + b.w * 0.16} ${midY}, ${split + b.w * 0.2} ${ey}, ${b.x + b.w} ${ey}`, {
        fill: 'none',
        stroke: accent ? p.accent : p.ink,
        'stroke-width': accent ? 1.9 : 1.2,
        opacity: accent ? 1 : 0.7,
      }));
      parts.push(circle(b.x + b.w, ey, accent ? 4.4 : 2.6, { fill: accent ? p.accent : p.ink }));
    });
    return parts;
  },

  // A loop that keeps coming back around.
  orbit(s, b, p) {
    const cx = b.x + b.w * s.float(0.45, 0.55);
    const cy = b.y + b.h * 0.5;
    const n = s.int(3, 5);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const r = (b.h / 2) * (0.34 + (i / n) * 0.62);
      parts.push(circle(cx, cy, r, { fill: 'none', stroke: p.border, 'stroke-width': 1.2 }));
    }
    const r = (b.h / 2) * 0.62;
    const a0 = s.float(0.2, 1.2);
    const a1 = a0 + Math.PI * s.float(0.9, 1.3);
    const arc = `M${cx + r * Math.cos(a0)} ${cy + r * Math.sin(a0)} A${r} ${r} 0 1 1 ${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}`;
    parts.push(path(arc, { fill: 'none', stroke: p.accent, 'stroke-width': 2.2 }));
    parts.push(circle(cx, cy, 4.6, { fill: p.accent }));
    return parts;
  },

  // The slow one first: a staircase you can read.
  steps(s, b, p) {
    const n = s.int(5, 7);
    const sw = b.w / n;
    const sh = b.h / n;
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const x = b.x + i * sw;
      const y = b.y + b.h - (i + 1) * sh;
      const accent = i === 1;
      parts.push(path(`M${x} ${y + sh} L${x} ${y} L${x + sw} ${y}`, {
        fill: 'none',
        stroke: accent ? p.accent : p.ink,
        'stroke-width': accent ? 2.2 : 1.3,
        opacity: accent ? 1 : 0.55,
      }));
    }
    return parts;
  },

  // Two rows, and the question of whether they are one row.
  scatter(s, b, p) {
    const parts = [];
    const left = { x: b.x + b.w * 0.26, y: b.y + b.h * 0.5 };
    const right = { x: b.x + b.w * 0.74, y: b.y + b.h * 0.5 };
    const spread = Math.min(b.w, b.h) * 0.22;
    for (const c of [left, right]) {
      for (let i = 0; i < 16; i += 1) {
        const a = s.float(0, Math.PI * 2);
        const r = spread * Math.sqrt(s.float(0.1, 1));
        parts.push(circle(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.86, 2.9, { fill: p.ink, opacity: 0.55 }));
      }
    }
    parts.push(path(`M${left.x + spread} ${left.y} L${right.x - spread} ${right.y}`, { stroke: p.border, 'stroke-width': 1.2, 'stroke-dasharray': '2 5' }));
    parts.push(circle(right.x, right.y, 5.2, { fill: p.accent }));
    return parts;
  },

  // Terms in a dictionary: columns of short entries, one of them opened.
  columns(s, b, p) {
    const n = s.int(8, 11);
    const cw = b.w / n;
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const x = b.x + i * cw;
      const top = b.y + s.float(0, b.h * 0.22);
      const bottom = b.y + b.h - s.float(0, b.h * 0.22);
      const accent = i === Math.round(n * 0.62);
      parts.push(path(`M${x} ${top} L${x} ${bottom}`, {
        stroke: accent ? p.accent : p.ink,
        'stroke-width': accent ? 2.4 : 1.2,
        opacity: accent ? 1 : 0.4,
      }));
      if (i < n - 1) {
        const rows = s.int(3, 6);
        for (let k = 0; k < rows; k += 1) {
          const y = top + 14 + k * ((bottom - top - 20) / rows);
          parts.push(rect(x + cw * 0.18, y, cw * s.float(0.4, 0.68), 1.4, { fill: accent ? p.accent : p.ink, opacity: accent ? 0.7 : 0.26 }));
        }
      }
    }
    return parts;
  },

  // A signal, read closely.
  waves(s, b, p) {
    const n = s.int(30, 44);
    const cw = b.w / n;
    const phase = s.float(0, 6);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const t = i / n;
      const amp = (Math.sin(t * Math.PI * 3 + phase) * 0.32 + Math.sin(t * Math.PI * 7.4) * 0.12 + 0.52) * b.h;
      const accent = i === Math.round(n * 0.72);
      const x = b.x + i * cw + cw * 0.2;
      parts.push(rect(x, b.y + (b.h - amp) / 2, Math.max(1.2, cw * 0.4), amp, {
        rx: 0.6,
        fill: accent ? p.accent : p.ink,
        opacity: accent ? 1 : 0.42,
      }));
    }
    return parts;
  },

  // A billion of anything arriving at one place.
  converge(s, b, p) {
    const px = b.x + b.w * 0.82;
    const py = b.y + b.h * 0.5;
    const parts = [];
    const n = s.int(22, 30);
    for (let i = 0; i <= n; i += 1) {
      const y0 = b.y + (i / n) * b.h;
      const op = 0.42 - 0.3 * (Math.abs(y0 - py) / (b.h / 2));
      parts.push(path(`M${b.x} ${y0} C ${b.x + b.w * 0.5} ${y0}, ${px - b.w * 0.26} ${py}, ${px - 14} ${py}`, {
        fill: 'none',
        stroke: p.ink,
        'stroke-width': 1.2,
        opacity: Math.max(0.08, op),
      }));
    }
    parts.push(circle(px, py, 5.4, { fill: p.accent }));
    return parts;
  },

  // Everything at the same place, except one thing.
  lattice(s, b, p) {
    const cols = s.int(6, 8);
    const rows = s.int(4, 5);
    const dx = b.w / (cols - 1);
    const dy = b.h / (rows - 1);
    const odd = s.int(0, cols * rows - 1);
    const parts = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const x = b.x + c * dx;
        const y = b.y + r * dy;
        if (i === odd) {
          parts.push(circle(x + dx * 0.34, y - dy * 0.34, 6, { fill: p.accent }));
        } else {
          parts.push(circle(x, y, 2.8, { fill: p.ink, opacity: 0.5 }));
        }
      }
    }
    return parts;
  },

  // Three sides of a frame, and the part that corrects you missing.
  frame(s, b, p) {
    const inset = Math.min(b.w, b.h) * 0.06;
    const x = b.x + inset;
    const y = b.y + inset;
    const w = b.w - inset * 2;
    const h = b.h - inset * 2;
    const side = s.pick(['right', 'bottom']);
    const parts = [];
    const lines = {
      top: `M${x} ${y} L${x + w} ${y}`,
      left: `M${x} ${y} L${x} ${y + h}`,
      bottom: `M${x} ${y + h} L${x + w} ${y + h}`,
      right: `M${x + w} ${y} L${x + w} ${y + h}`,
    };
    Object.entries(lines).forEach(([key, d]) => {
      if (key === side) return;
      parts.push(path(d, { fill: 'none', stroke: p.ink, 'stroke-width': 2, opacity: 0.62 }));
    });
    parts.push(path(lines[side], { fill: 'none', stroke: p.accent, 'stroke-width': 1.4, 'stroke-dasharray': '3 7' }));
    parts.push(circle(x + w * 0.5, y + h * 0.5, 7, { fill: p.accent }));
    return parts;
  },

  // A fast path around the slow one.
  bands(s, b, p) {
    const n = 3;
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const y = b.y + (i + 0.6) * (b.h / (n + 0.8));
      parts.push(rect(b.x, y, b.w, b.h * 0.09, { fill: p.ink, opacity: 0.13 }));
    }
    const y0 = b.y + b.h * s.float(0.62, 0.8);
    parts.push(path(`M${b.x} ${y0} C ${b.x + b.w * 0.42} ${y0}, ${b.x + b.w * 0.46} ${b.y + b.h * 0.12}, ${b.x + b.w} ${b.y + b.h * 0.12}`, {
      fill: 'none',
      stroke: p.accent,
      'stroke-width': 2.2,
    }));
    return parts;
  },

  // A field with a boundary it does not cross.
  limit(s, b, p) {
    const n = s.int(14, 20);
    const gap = b.h / n;
    const edge = b.x + b.w * s.float(0.55, 0.68);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const y = b.y + i * gap;
      parts.push(rect(b.x, y, edge - b.x, 1.4, { fill: p.ink, opacity: 0.36 }));
    }
    parts.push(path(`M${edge} ${b.y - 6} L${edge} ${b.y + b.h + 6}`, { stroke: p.accent, 'stroke-width': 2.2 }));
    parts.push(rect(edge + b.w * 0.1, b.y + b.h * 0.44, b.w * 0.16, 1.4, { fill: p.ink, opacity: 0.36 }));
    return parts;
  },

  // Looking closely at something that is no longer there.
  lens(s, b, p) {
    const cx = b.x + b.w * s.float(0.46, 0.56);
    const cy = b.y + b.h * 0.5;
    const parts = [];
    for (let i = 1; i <= 3; i += 1) {
      parts.push(circle(cx, cy, (Math.min(b.w, b.h) / 2) * (0.24 * i), { fill: 'none', stroke: p.border, 'stroke-width': 1.2 }));
    }
    const R = (Math.min(b.w, b.h) / 2) * 0.72;
    for (let i = 0; i < 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const long = i % 6 === 0;
      const r1 = R + 8;
      const r2 = R + (long ? 26 : 16);
      parts.push(path(`M${cx + Math.cos(a) * r1} ${cy + Math.sin(a) * r1} L${cx + Math.cos(a) * r2} ${cy + Math.sin(a) * r2}`, {
        stroke: p.ink,
        'stroke-width': 1.1,
        opacity: long ? 0.5 : 0.28,
      }));
    }
    parts.push(circle(cx + Math.min(b.w, b.h) * 0.09, cy - Math.min(b.w, b.h) * 0.05, 6.4, { fill: p.accent }));
    parts.push(circle(cx, cy, 2.6, { fill: p.ink, opacity: 0.45 }));
    return parts;
  },

  // A proof: one claim, and everything under it.
  proof(s, b, p) {
    const parts = [];
    const rootX = b.x + b.w / 2;
    const rootY = b.y + b.h * 0.16;
    const leaves = 4;
    const spread = b.w * 0.86;
    parts.push(circle(rootX, rootY, 6.4, { fill: p.accent }));
    for (let i = 0; i < leaves; i += 1) {
      const x1 = b.x + b.w / 2 + (i - (leaves - 1) / 2) * (spread / (leaves - 1)) * 0.5;
      const y1 = b.y + b.h * 0.52;
      parts.push(path(`M${rootX} ${rootY + 7} C ${rootX} ${rootY + b.h * 0.2}, ${x1} ${y1 - b.h * 0.18}, ${x1} ${y1}`, { fill: 'none', stroke: p.ink, 'stroke-width': 1.2, opacity: 0.55 }));
      for (let k = 0; k < 2; k += 1) {
        const x2 = x1 + (k === 0 ? -spread / (leaves * 2.4) : spread / (leaves * 2.4));
        const y2 = b.y + b.h * 0.86;
        parts.push(path(`M${x1} ${y1 + 3} C ${x1} ${y1 + b.h * 0.12}, ${x2} ${y2 - b.h * 0.12}, ${x2} ${y2}`, { fill: 'none', stroke: p.ink, 'stroke-width': 1.1, opacity: 0.4 }));
        parts.push(circle(x2, y2, 2.6, { fill: p.ink, opacity: 0.5 }));
      }
      parts.push(circle(x1, y1, 3.6, { fill: p.ink, opacity: 0.7 }));
    }
    return parts;
  },

  // A wall with one panel out of place.
  shards(s, b, p) {
    const cols = 4;
    const rows = 3;
    const cw = b.w / cols;
    const ch = b.h / rows;
    const odd = s.int(0, cols * rows - 1);
    const parts = [];
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const i = r * cols + c;
        const x = b.x + c * cw;
        const y = b.y + r * ch;
        if (i === odd) {
          parts.push(rect(x + cw * 0.12, y + ch * 0.06, cw * 0.72, ch * 0.68, {
            rx: 2,
            fill: p.accentSoft,
            stroke: p.accent,
            'stroke-width': 1.8,
            transform: `rotate(${s.float(-9, 9)} ${x + cw / 2} ${y + ch / 2})`,
          }));
        } else {
          parts.push(rect(x + 2, y + 2, cw - 4, ch - 4, { rx: 2, fill: 'none', stroke: p.border, 'stroke-width': 1.1 }));
        }
      }
    }
    return parts;
  },

  // Many guests at one door.
  fan(s, b, p) {
    const px = b.x + b.w * 0.16;
    const py = b.y + b.h * 0.5;
    const n = s.int(12, 18);
    const parts = [circle(px, py, 5.4, { fill: p.accent })];
    for (let i = 0; i <= n; i += 1) {
      const ey = b.y + (i / n) * b.h;
      parts.push(path(`M${px + 6} ${py} C ${b.x + b.w * 0.42} ${py}, ${b.x + b.w * 0.5} ${ey}, ${b.x + b.w} ${ey}`, {
        fill: 'none',
        stroke: p.ink,
        'stroke-width': 1.2,
        opacity: Math.max(0.08, 0.4 - 0.28 * (Math.abs(ey - py) / (b.h / 2))),
      }));
    }
    return parts;
  },

  // Two traces on the same paper: one of them doing nothing at all.
  twotraces(s, b, p) {
    const parts = [];
    const mid = b.y + b.h / 2;
    const n = s.int(26, 34);
    const phase = s.float(0, 4);
    for (let i = 0; i <= n; i += 1) {
      const t = i / n;
      const amp = (Math.sin(t * Math.PI * 5 + phase) * 0.34 + Math.sin(t * Math.PI * 11) * 0.1 + 0.46) * b.h * 0.62;
      const x = b.x + t * b.w;
      parts.push(rect(x, mid - b.h * 0.42 - amp / 2, 1.8, amp, { fill: p.ink, opacity: 0.42 }));
    }
    parts.push(rect(b.x, mid + b.h * 0.18, b.w, 1.8, { fill: p.accent }));
    return parts;
  },

  // Sessions that are not kept: columns with pieces missing.
  breaks(s, b, p) {
    const n = s.int(7, 9);
    const cw = b.w / n;
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      const x = b.x + i * cw + cw * 0.5;
      const segs = s.int(2, 3);
      const gapAt = s.int(0, segs - 1);
      const accent = i === Math.round(n * 0.66);
      for (let k = 0; k < segs; k += 1) {
        if (k === gapAt) continue;
        const y1 = b.y + (k / segs) * b.h + b.h * 0.04;
        const y2 = b.y + ((k + 1) / segs) * b.h - b.h * 0.06;
        parts.push(path(`M${x} ${y1} L${x} ${y2}`, {
          stroke: accent ? p.accent : p.ink,
          'stroke-width': accent ? 2.4 : 1.3,
          opacity: accent ? 1 : 0.42,
        }));
      }
      if (accent) {
        const y = b.y + (gapAt / segs) * b.h + b.h * 0.04;
        parts.push(path(`M${x} ${y} L${x} ${y + b.h * 0.06}`, { stroke: p.accent, 'stroke-width': 1.2, 'stroke-dasharray': '2 4' }));
      }
    }
    return parts;
  },

  // A ledger: entries in rows, and one row that was written twice.
  ledger(s, b, p) {
    const rows = s.int(7, 9);
    const rh = b.h / rows;
    const parts = [path(`M${b.x + b.w * 0.16} ${b.y} L${b.x + b.w * 0.16} ${b.y + b.h}`, { stroke: p.ink, 'stroke-width': 1.4, opacity: 0.45 })];
    for (let r = 0; r < rows; r += 1) {
      const y = b.y + r * rh + rh * 0.5;
      const accent = r === Math.round(rows * 0.55);
      parts.push(rect(b.x, y, b.w * 0.09, 1.6, { fill: p.ink, opacity: 0.3 }));
      parts.push(rect(b.x + b.w * 0.21, y, b.w * s.float(0.22, 0.34), 1.6, { fill: accent ? p.accent : p.ink, opacity: accent ? 1 : 0.28 }));
      parts.push(rect(b.x + b.w * 0.6, y, b.w * s.float(0.12, 0.2), 1.6, { fill: accent ? p.accent : p.ink, opacity: accent ? 0.8 : 0.24 }));
      parts.push(rect(b.x + b.w * 0.82, y, b.w * 0.1, 1.6, { fill: accent ? p.accent : p.ink, opacity: accent ? 0.8 : 0.24 }));
    }
    return parts;
  },

  // A staircase with one step that is not there.
  stepsgap(s, b, p) {
    const n = s.int(5, 6);
    const sw = b.w / n;
    const sh = b.h / n;
    const missing = s.int(1, n - 1);
    const parts = [];
    for (let i = 0; i < n; i += 1) {
      if (i === missing) continue;
      const x = b.x + i * sw;
      const y = b.y + b.h - (i + 1) * sh;
      const accent = i === missing + 1;
      parts.push(path(`M${x} ${y + sh} L${x} ${y} L${x + sw} ${y}`, {
        fill: 'none',
        stroke: accent ? p.accent : p.ink,
        'stroke-width': accent ? 2.4 : 1.3,
        opacity: accent ? 1 : 0.5,
      }));
    }
    const gx = b.x + missing * sw;
    parts.push(path(`M${gx} ${b.y + b.h - missing * sh} L${gx + sw} ${b.y + b.h - missing * sh}`, {
      stroke: p.accent,
      'stroke-width': 1.6,
      'stroke-dasharray': '4 6',
    }));
    return parts;
  },

  // A number that came down hard.
  drop(s, b, p) {
    const x1 = b.x + b.w * 0.2;
    const x2 = b.x + b.w * 0.72;
    const y1 = b.y + b.h * 0.24;
    const y2 = b.y + b.h * 0.8;
    return [
      rect(x1, y1, b.w * 0.16, 3.2, { fill: p.ink, opacity: 0.55 }),
      rect(x2, y2, b.w * 0.16, 3.2, { fill: p.accent }),
      path(`M${x1 + b.w * 0.16} ${y1 + 1.6} C ${x1 + b.w * 0.34} ${y1 + 1.6}, ${x2 - b.w * 0.06} ${y2 + 1.6}, ${x2} ${y2 + 1.6}`, {
        fill: 'none',
        stroke: p.accent,
        'stroke-width': 2,
      }),
      path(`M${x1} ${y1 - b.h * 0.06} L${x1} ${y1 + b.h * 0.06}`, { stroke: p.ink, 'stroke-width': 1.2, opacity: 0.3 }),
      path(`M${x2 + b.w * 0.16} ${y2 - b.h * 0.06} L${x2 + b.w * 0.16} ${y2 + b.h * 0.06}`, { stroke: p.ink, 'stroke-width': 1.2, opacity: 0.3 }),
    ];
  },

  // Two things exchanged, and neither of them half written.
  swap(s, b, p) {
    const w = b.w * 0.44;
    const h = b.h * 0.6;
    const gap = b.w * 0.06;
    const left = { x: b.x + b.w * 0.5 - w - gap / 2, y: b.y + b.h * 0.2 };
    const right = { x: b.x + b.w * 0.5 + gap / 2, y: b.y + b.h * 0.2 };
    return [
      rect(left.x, left.y, w, h, { rx: 2, fill: 'none', stroke: p.ink, 'stroke-width': 1.3, opacity: 0.6 }),
      rect(right.x, right.y, w, h, { rx: 2, fill: p.accentSoft, stroke: p.accent, 'stroke-width': 1.8 }),
      path(`M${left.x + w * 0.3} ${left.y + h * 0.5} L${left.x + w * 0.7} ${left.y + h * 0.5}`, { stroke: p.ink, 'stroke-width': 1.2, opacity: 0.4 }),
      path(`M${right.x + w * 0.3} ${right.y + h * 0.5} L${right.x + w * 0.7} ${right.y + h * 0.5}`, { stroke: p.accent, 'stroke-width': 1.6 }),
      path(`M${left.x + w * 0.5} ${left.y - b.h * 0.1} L${right.x + w * 0.5} ${left.y - b.h * 0.1}`, { stroke: p.accent, 'stroke-width': 1.6 }),
      path(`M${right.x + w * 0.5} ${left.y + h + b.h * 0.1} L${left.x + w * 0.5} ${left.y + h + b.h * 0.1}`, { stroke: p.ink, 'stroke-width': 1.2, opacity: 0.4 }),
    ];
  },
};

export const MOTIF_NAMES = Object.keys(motifs);

/** One motif, drawn inside a box, from a seeded stream. */
export function motif(name, s, bounds, p) {
  const draw = motifs[name] || motifs.grid;
  return group(draw(s, box(bounds), p));
}
