// Axis Verdant Icon System — Pack 05 unified 24px optical grid (currentColor inline SVGs).
// Preserves all existing IconName keys while adopting Pack 05 geometry & adding semantic glyphs.
import type { ReactNode } from 'react';

const GLYPHS: Record<string, ReactNode> = {
  board: <path d="M3 4H9V20H3Z M11 4H16V15H11Z M18 4H21V18H18Z" />,
  decisions: <path d="M12 21V10 M12 10L5 3 M12 10L19 3 M5 8V3H10 M14 3H19V8" />,
  inbox: <path d="M3 5H21L22 15V20H2V15Z M2 15H8L10 17H14L16 15H22" />,
  folder: <path d="M3 6H10L12 8H21V20H3Z" />,
  search: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="M14.5 14.5L21 21" />
    </>
  ),
  plus: <path d="M12 4V20 M4 12H20" />,
  chevron: <path d="M9 5L16 12L9 19" />,
  down: <path d="M5 9L12 16L19 9" />,
  check: <path d="M5 12L10 17L20 6" />,
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3V8 M17 3V8 M3 10H21 M7 14H9 M12 14H14 M17 14H18 M7 17H9 M12 17H14" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M10 3H14L15 6L17 7L20 6L22 9L19 11V13L22 15L20 18L17 17L15 18L14 21H10L9 18L7 17L4 18L2 15L5 13V11L2 9L4 6L7 7L9 6Z" />
    </>
  ),
  archive: <path d="M3 4H21V8H3Z M5 8V21H19V8 M10 12H14" />,
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2V5 M12 19V22 M2 12H5 M19 12H22 M5 5L7 7 M17 17L19 19 M5 19L7 17 M17 7L19 5" />
    </>
  ),
  moon: <path d="M20 15A9 9 0 1 1 9 4A8 8 0 0 0 20 15Z" />,
  grid: <path d="M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z" />,
  x: <path d="M5 5L19 19 M19 5L5 19" />,
  link: (
    <g transform="translate(1.7 1.7) scale(.8583)">
      <path d="M9 15L15 9 M8 17L6 19A3.5 3.5 0 0 1 1 14L7 8A3.5 3.5 0 0 1 12 8 M12 16A3.5 3.5 0 0 0 17 16L22 11A3.5 3.5 0 0 0 17 6L15 8" />
    </g>
  ),
  arrow: <path d="M3 12H21 M14 5L21 12L14 19" />,
  external: <path d="M13 3H21V11 M21 3L11 13 M10 4H3V21H20V14" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6V12L16 15" />
    </>
  ),
  star: <path d="M12 2L15 8L22 9L17 14L18 21L12 18L6 21L7 14L2 9L9 8Z" />,
  menu: <path d="M4 6H20 M4 12H20 M4 18H20" />,
  list: (
    <>
      <path d="M8 5H21 M8 12H21 M8 19H21" />
      <circle cx="4" cy="5" r="1" />
      <circle cx="4" cy="12" r="1" />
      <circle cx="4" cy="19" r="1" />
    </>
  ),
  download: <path d="M12 3V16 M7 11L12 16L17 11 M3 18V21H21V18" />,
  repeat: <path d="M4 9A7 7 0 0 1 16 5L20 9 M20 4V9H15 M20 15A7 7 0 0 1 8 19L4 15 M4 20V15H9" />,
  back: <path d="M21 12H3 M10 5L3 12L10 19" />,
  filter: <path d="M3 4H21L14 12V20L10 18V12Z" />,
  goal: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <path d="M12 12L21 3 M17 3H21V7" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7A4 4 0 0 1 16 7V10 M12 14V17" />
    </>
  ),
  // Additional Verdant Pack 05 semantic icons
  grab: (
    <>
      <circle cx="9" cy="5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="5" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="9" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="12" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="9" cy="19" r="0.9" fill="currentColor" stroke="none" />
      <circle cx="15" cy="19" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  subtasks: <path d="M3 5H7V9H3Z M10 7H21 M5 9V18H8 M8 14H12V18H8Z M15 16H21" />,
  blocked: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M6 6L18 18" />
    </>
  ),
  waiting: (
    <>
      <path d="M6 3H18 M6 21H18 M8 3V7L12 12L16 7V3 M8 21V17L12 12L16 17V21" />
    </>
  ),
  zap: <path d="M13 2L4 14H12L11 22L20 10H12L13 2Z" />,
  layers: (
    <>
      <path d="M12 3L3 8L12 13L21 8L12 3Z" />
      <path d="M3 13L12 18L21 13" />
      <path d="M3 17L12 22L21 17" />
    </>
  ),
  snooze: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9H15L9 15H15" />
    </>
  ),
  play: <path d="M7 5L19 12L7 19V5Z" />,
  pause: <path d="M7 5H10V19H7Z M14 5H17V19H14Z" />,
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5L13.5 13.5L8.5 15.5L10.5 10.5L15.5 8.5Z" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 6H20 M4 12H20 M4 18H20" />
      <circle cx="9" cy="6" r="2" fill="var(--card, currentColor)" />
      <circle cx="15" cy="12" r="2" fill="var(--card, currentColor)" />
      <circle cx="11" cy="18" r="2" fill="var(--card, currentColor)" />
    </>
  ),
  up: <path d="M12 19V5 M5 12L12 5L19 12" />,
  'down-arrow': <path d="M12 5V19 M5 12L12 19L19 12" />,
  sparkle: <path d="M12 2Q13 10 22 12Q13 13 12 22Q11 13 2 12Q11 10 12 2Z" />,
  leaf: <path d="M4 20Q3 5 20 3Q23 17 10 19Q7 19 4 20 M4 20L16 8" />,
  shield: <path d="M12 2L21 6V12Q21 18 12 22Q3 18 3 12V6Z M8 12L11 15L16 9" />,
  cloud: (
    <g transform="translate(1.7 1.7) scale(.8583)">
      <path d="M6 19A5 5 0 0 1 5 9A7 7 0 0 1 18 8A5 5 0 0 1 18 19Z" />
    </g>
  ),
  'local-mode': (
    <>
      <rect x="3" y="4" width="18" height="13" rx="2" />
      <path d="M8 21H16 M12 17V21 M8 10L11 13L16 8" />
    </>
  ),
  'control-tower': <path d="M3 20H21 M5 17V12H8V17 M11 17V8H14V17 M17 17V4H20V17" />,
  checklist: <path d="M8 5H21 M8 12H21 M8 19H21 M2 5L4 7L6 3 M2 12L4 14L6 10 M2 19L4 21L6 17" />,
  undo: <path d="M8 4L3 9L8 14 M3 9H14A6 6 0 0 1 14 21" />,
  trash: <path d="M3 6H21 M8 6V3H16V6 M5 6L6 21H18L19 6 M10 10V17 M14 10V17" />,
  edit: <path d="M4 15L16 3L21 8L9 20L3 21Z M13 6L18 11" />,
  'do-now': <path d="M12 3Q12 8 17 11Q22 15 18 19Q12 24 6 19Q2 15 8 8Q7 13 11 14Q15 10 12 3Z" />,
  plan: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3V8 M17 3V8 M3 10H21 M8 15L11 18L16 13" />
    </>
  ),
  simplify: <path d="M3 5H21 M6 12H18 M9 19H15" />,
  reconsider: <path d="M4 12A8 8 0 1 1 7 18 M4 5V12H11 M12 8V12L15 15" />,
  pin: <path d="M12 17V22 M7 4H17L15 10L18 13V15H6V13L9 10L7 4Z" />,
  scale: (
    <>
      <path d="M12 3V20 M5 7H19 M8 20H16" />
      <path d="M5 7L2.5 13H7.5L5 7Z M19 7L16.5 13H21.5L19 7Z" />
    </>
  ),
  seal: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 12.5L11 15L16 9.5" />
    </>
  ),
  tray: <path d="M4 7H20L21 17A2 2 0 0 1 19 19H5A2 2 0 0 1 3 17L4 7Z M4 13H9L10.5 15H13.5L15 13H20" />,
  upTop: <path d="M5 5H19 M12 19V9 M7 14L12 9L17 14" />,
  eye: (
    <>
      <path d="M2 12C4.5 7.5 8 5.5 12 5.5C16 5.5 19.5 7.5 22 12C19.5 16.5 16 18.5 12 18.5C8 18.5 4.5 16.5 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
};

export type IconName = keyof typeof GLYPHS;

export function Icon({ name, size = 17 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={true}
    >
      {GLYPHS[name] || GLYPHS.target}
    </svg>
  );
}
