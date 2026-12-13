// Typed icon set (Slice 7). The 29 hand-drawn stroke paths from
// `src/icons.mjs`, unchanged — one `Icon` component replaces the
// `icon(React, name, size)` helper. `aria-hidden` by default (§1.6);
// no icon package (DESIGN_SYSTEM.md §2.4).
const PATHS: Record<string, string> = {
  board: 'M3 4h5v16H3zM10 4h5v10h-5zM17 4h4v13h-4z',
  decisions: 'M5 3h14v18H5zM8 8l2 2 4-4M8 15h8',
  inbox: 'M3 4h18v16H3z M3 13h5l2 3h4l2-3h5',
  folder: 'M3 6h7l2 2h9v12H3z',
  search: 'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',
  plus: 'M12 5v14M5 12h14',
  chevron: 'm9 6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  check: 'm5 12 4 4L19 6',
  calendar: 'M3 6h18v15H3zM7 3v6M17 3v6M3 11h18',
  target: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  archive: 'M3 5h18v4H3zM5 9v11h14V9M9 13h6',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  moon: 'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  x: 'm6 6 12 12M18 6 6 18',
  link: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  external: 'M13 4h7v7M20 4l-9 9M10 4H4v16h16v-6',
  clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 6v6l4 2',
  star: 'm12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  list: 'M4 6h2M4 12h2M4 18h2M9 6h11M9 12h11M9 18h11',
  download: 'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
  repeat: 'M17 2l4 4-4 4M21 6H8a4 4 0 0 0-4 4v1M7 22l-4-4 4-4M3 18h13a4 4 0 0 0 4-4v-1',
  back: 'M19 12H5m6-6-6 6 6 6',
  filter: 'M3 6h18M6 12h12M9 18h6',
  // Slice 5.3 (Goals, UX §2.5): the `goal` icon is a flag on a pole —
  // a destination / mark. Focus already uses `target` (concentric
  // circles); two nav items must not share a glyph. Same stroke language
  // (1.65, round caps/joins), no fill.
  goal: 'M6 21V3 M6 4h12l-3 4 3 4H6',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3',
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 17 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      <path d={PATHS[name] || PATHS.target} />
    </svg>
  );
}
