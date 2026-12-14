// Studio Pinboard zone emblems and crisp geometric architectural watermarks.
// Pure currentColor inline SVGs — zero hex literals, theme-adaptive in Light & Dark.
import { Icon } from '../../components/icons.js';

const ZONE_ICON: Record<string, string> = {
  progress: 'compass',
  todo: 'checklist',
  waiting: 'waiting',
  backlog: 'tray',
  done: 'seal',
  q1: 'do-now',
  q2: 'compass',
  q3: 'filter',
  q4: 'scale',
  me: 'target',
  agent: 'zap',
  outside: 'waiting',
  blocked: 'blocked',
  check: 'seal',
  unassigned: 'tray',
};

export function ZoneEmblem({ zone, size = 16 }: { zone: string; size?: number }) {
  return (
    <span className="zone-emblem" aria-hidden="true">
      <Icon name={ZONE_ICON[zone] ?? 'board'} size={size} />
    </span>
  );
}

export function ZoneWatermark({ zone }: { zone: string }) {
  return (
    <svg
      className="zone-watermark"
      viewBox="0 0 88 52"
      width="88"
      height="52"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {zone === 'progress' || zone === 'q2' ? (
        <>
          <circle cx="56" cy="26" r="20" strokeDasharray="3 3" />
          <circle cx="56" cy="26" r="11" />
          <path d="M56 3V11 M56 41V49 M33 26H41 M71 26H79" />
          <path d="M56 12L62 26L56 36L50 26Z" />
          <path d="M12 14H28 M12 22H22 M12 38H32" opacity="0.7" />
        </>
      ) : zone === 'todo' ? (
        <>
          <rect x="38" y="8" width="42" height="36" rx="4" />
          <path d="M46 18H72 M46 26H68 M46 34H62" />
          <path d="M18 16L22 20L30 12 M18 32H30" />
          <circle cx="24" cy="36" r="8" strokeDasharray="2.5 2.5" opacity="0.6" />
        </>
      ) : zone === 'waiting' || zone === 'outside' ? (
        <>
          <path d="M42 8H74 M42 44H74 M46 8V16L58 26L70 16V8 M46 44V36L58 26L70 36V44" />
          <circle cx="24" cy="26" r="13" strokeDasharray="3 3" opacity="0.7" />
          <path d="M24 18V26L29 29" />
        </>
      ) : zone === 'q1' ? (
        <>
          <circle cx="58" cy="26" r="18" />
          <circle cx="58" cy="26" r="9" strokeDasharray="3 3" />
          <path d="M58 4V48 M36 26H80" opacity="0.7" />
          <path d="M22 10L15 26H24L20 42L31 22H22Z" />
        </>
      ) : zone === 'q3' ? (
        <>
          <path d="M36 10H80L64 28V42L52 38V28L36 10Z" />
          <path d="M14 14H28 M18 24H28 M22 34H28" opacity="0.7" />
        </>
      ) : zone === 'q4' ? (
        <>
          <path d="M58 8V44 M38 16H78 M48 44H68" />
          <path d="M38 16L31 30H45L38 16Z M78 16L71 30H85L78 16Z" />
          <path d="M14 12V40 M10 26H18" opacity="0.6" />
        </>
      ) : zone === 'done' || zone === 'check' ? (
        <>
          <circle cx="56" cy="26" r="19" />
          <circle cx="56" cy="26" r="13" strokeDasharray="3 3" />
          <path d="M49 26L54 31L64 20" strokeWidth="1.8" />
          <path d="M14 18H30 M18 26H30 M22 34H30" opacity="0.7" />
        </>
      ) : (
        <>
          <rect x="40" y="10" width="38" height="24" rx="3" />
          <path d="M34 16V38H72" opacity="0.75" />
          <path d="M28 22V44H66" opacity="0.5" />
          <path d="M48 18H70 M48 25H64" />
        </>
      )}
    </svg>
  );
}
