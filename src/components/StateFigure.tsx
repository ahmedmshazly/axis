// Verdant contextual empty-state figures (Pack 06 dimensional SVGs, light & dark paired).
// Decorative support beside live text and explicit actions — never replaces status copy.
export type StateFigureName =
  | 'board'
  | 'inbox'
  | 'focus'
  | 'projects'
  | 'archive'
  | 'filtered'
  | 'unresolved'
  | 'goals'
  | 'decisions'
  | 'activity';

const FILE_MAP: Record<StateFigureName, string> = {
  board: 'empty-board',
  inbox: 'empty-inbox',
  focus: 'empty-focus',
  projects: 'empty-projects',
  archive: 'empty-archive',
  filtered: 'empty-filter',
  unresolved: 'empty-search',
  goals: 'empty-goals',
  decisions: 'empty-decisions',
  activity: 'empty-tower',
};

export function StateFigure({ name, compact = false }: { name: StateFigureName; compact?: boolean }) {
  const file = FILE_MAP[name] ?? 'empty-board';
  const w = compact ? 136 : 188;
  const h = compact ? 92 : 126;
  return (
    <span
      className={`state-figure${compact ? ' state-figure-compact' : ''}`}
      data-state-figure={name}
      aria-hidden="true"
    >
      <img
        className="verdant-art-light"
        src={`/verdant/empty/light/${file}.svg`}
        alt=""
        width={w}
        height={h}
        loading="lazy"
        decoding="async"
      />
      <img
        className="verdant-art-dark"
        src={`/verdant/empty/dark/${file}.svg`}
        alt=""
        width={w}
        height={h}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
