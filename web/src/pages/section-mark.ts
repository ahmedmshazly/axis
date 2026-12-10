// Which drawn mark sits beside a numbered section.
//
// The marks are the art kit's thirteen (web/src/art/sections.mjs, written to
// web/public/art/sections). A section takes the mark of its subject, decided
// by the heading, so the drawing says the same thing as the words. A heading
// that matches nothing gets the board mark rather than a decorative guess:
// the mark is a margin note, never an ornament.

const RULES: Array<[RegExp, string]> = [
  [/inbox|capture|quick/i, 'capture'],
  [/sort|matrix|important|urgent|quadrant|priorit/i, 'sort'],
  [/focus|next step/i, 'focus'],
  [/board|list|column|waiting|backlog/i, 'board'],
  [/project|section inside/i, 'projects'],
  [/recur|repeat|weekly|monthly|daily/i, 'recurrence'],
  [/search|find|shortcut/i, 'search'],
  [/export|take it out|your data|leave/i, 'export'],
  [/runs|browser|local|machine|account|sync|install|offline/i, 'local'],
  [/price|plan|free|trial|cost|pay|pro\b/i, 'pricing'],
  [/does not|limit|privacy|security|private|wrong tool/i, 'privacy'],
  [/writ|archive|notes/i, 'writing'],
];

/** The mark file name for a section heading, without the extension. */
export function markFor(heading: string): string {
  for (const [re, name] of RULES) if (re.test(heading)) return name;
  return 'board';
}

/** The public path of that mark. */
export function markSrc(heading: string): string {
  return `/art/sections/${markFor(heading)}.svg`;
}
