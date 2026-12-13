// Undo: appearing, waiting, and expiring. The one moment in the app where a
// deadline is visible, so it is the one place a countdown belongs.
//
// The countdown is a two-pixel hairline that shortens with a transform, not a
// width, so it costs nothing to paint and cannot move anything. It pauses
// while the toast is hovered or focused, because the real timer does, and it
// is not drawn at all under reduced motion. The toast still expires on time:
// reduced motion changes how it is shown, never what happens.

import { useEffect, useRef, useState } from 'react';

const LIFE = 6000;

export function UndoDemo() {
  const [shown, setShown] = useState<'in' | 'out' | null>(null);
  const [paused, setPaused] = useState(false);
  const [note, setNote] = useState('');
  const deadline = useRef(0);
  const remaining = useRef(LIFE);
  const timer = useRef<number | null>(null);
  const held = useRef({ hover: false, focus: false });
  const [replay, setReplay] = useState(0);

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const start = (ms: number) => {
    clearTimer();
    deadline.current = Date.now() + ms;
    timer.current = window.setTimeout(() => setShown('out'), ms);
  };

  const show = () => {
    held.current = {hover:false, focus:false};
    setReplay(v => v + 1);
    setShown('in');
    remaining.current = LIFE;
    setPaused(false);
    start(LIFE);
    setNote('Undo is available for six seconds. Hover or focus it and the countdown stops.');
  };

  const hold = (kind: 'hover' | 'focus', value: boolean) => {
    const wasHeld = held.current.hover || held.current.focus;
    held.current[kind] = value;
    const isHeld = held.current.hover || held.current.focus;
    if (shown !== 'in' || isHeld === wasHeld) return;
    if (isHeld) { remaining.current = Math.max(0, deadline.current - Date.now()); clearTimer(); }
    else start(remaining.current);
    setPaused(isHeld);
  };

  const undo = () => {
    clearTimer();
    setShown(null);
    setNote('Undone. The task went back to the lane it came from, and the list settled.');
  };

  useEffect(() => {
    if (shown !== 'out') return;
    const done = window.setTimeout(() => setShown(null), 220);
    return () => window.clearTimeout(done);
  }, [shown]);

  useEffect(() => () => clearTimer(), []);

  return (
    <>
      <div className="mu-stage">
        <p className="mu-stage-note">
          {shown === null ? 'Nothing to undo. Move a task to show the toast.' : 'A task moved to Done.'}
        </p>
        {shown ? (
          <div key={replay}
            className={shown === 'in' ? 'mu-toast m-enter' : 'mu-toast m-leave'}
            onMouseEnter={() => hold('hover', true)}
            onMouseLeave={() => hold('hover', false)}
            onFocus={() => hold('focus', true)}
            onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) hold('focus', false);}}
          >
            <span>Task moved to Done.</span>
            <button type="button" className="mu-undo" onClick={undo} disabled={shown !== 'in'}>
              Undo
            </button>
            <span
              className="m-timer"
              data-paused={paused ? 'true' : 'false'}
              style={{ ['--m-life' as string]: `${LIFE}ms` }}
            />
          </div>
        ) : null}
      </div>
      <div className="motion-actions">
        <button type="button" className="motion-button" onClick={show}>
          Move a task
        </button>
        <button type="button" className="motion-button" onClick={() => {clearTimer(); setShown(null); setNote('Specimen cleared.');}}>
          Clear
        </button>
      </div>
      <p className="motion-readout" role="status">
        {note}
      </p>
    </>
  );
}
