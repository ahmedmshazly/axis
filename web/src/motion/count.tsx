// Part 52: counts represent current state, never a timeline. No frame loop,
// effect or intermediate value. One visible value and one optional live region.
export type CountProps = {
  value: number;
  className?: string;
  format?: (value: number) => string;
  /** False if the surrounding region already announces the change. */
  announce?: boolean;
};

export function Count({ value, className, format, announce = true }: CountProps) {
  return (
    <span className={className ? `m-count ${className}` : 'm-count'}
      aria-live={announce ? 'polite' : undefined} aria-atomic={announce ? true : undefined}>
      {format ? format(value) : String(value)}
    </span>
  );
}
