// The board, on the bench: a task moving between lanes, and a task being
// completed and leaving the list. These two are the moments the whole language
// exists for, so they get the most space here.
//
// Nothing in this file is a mock of the board's behaviour. It is the same FLIP
// primitive and the same immediate count contract as the app; only the markup is smaller.

import { useEffect, useRef, useState } from 'react';
import { useFlip } from '../flip.js';
import { Count } from '../count.js';

type Lane = 'backlog' | 'todo' | 'done';

type Card = { id: string; title: string; note: string; lane: Lane };

const LANES: Array<{ id: Lane; label: string }> = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'todo', label: 'To do' },
  { id: 'done', label: 'Done' },
];

const START: Card[] = [
  { id: 'c1', title: 'Draft the migration plan', note: 'Schema, order, rollback.', lane: 'backlog' },
  { id: 'c2', title: 'Read the Polar billing docs', note: 'Two pages, then decide.', lane: 'backlog' },
  { id: 'c3', title: 'Fix the board scroll hint', note: 'Only shows when there is more.', lane: 'todo' },
  { id: 'c4', title: 'Reply to the agency', note: '', lane: 'todo' },
];

export function BoardDemo() {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const { capture } = useFlip(boardRef);
  const [cards, setCards] = useState<Card[]>(START);
  const [note, setNote] = useState('');
  const pendingMove = useRef<number | null>(null);
  const cancelPending = () => { if (pendingMove.current !== null) window.clearTimeout(pendingMove.current); pendingMove.current = null; };
  useEffect(() => () => cancelPending(), []);

  const lane = (id: Lane) => cards.filter((card) => card.lane === id);

  const move = (id: string, to: Lane, label: string) => {
    cancelPending();
    capture();
    setCards((prev) => prev.map((card) => (card.id === id ? { ...card, lane: to } : card)));
    setNote(label);
  };

  const complete = (id: string) => {
    cancelPending();
    capture();
    setCards((prev) => prev.filter((card) => card.id !== id));
    setNote('The card left in the frame of the click. The cards below it closed the gap and settled.');
  };

  // R6: a second move while the first is still in the air.
  const moveTwice = () => {
    if (!firstBacklog) return;
    const id = firstBacklog.id;
    cancelPending();
    capture();
    setCards((prev) => prev.map((card) => (card.id === id ? { ...card, lane: 'todo' } : card)));
    setNote('First move in the air. A second one follows in 80ms, before it lands.');
    pendingMove.current = window.setTimeout(() => {
      pendingMove.current = null;
      capture();
      setCards((prev) => prev.map((card) => (card.id === id ? { ...card, lane: 'done' } : card)));
      setNote('Second move won. The card turned from where it actually was, and it lands in Done with no jump back.');
    }, 80);
  };

  // A move whose render happens after the person has already scrolled.
  const moveWhileScrolling = () => {
    if (!firstBacklog) return;
    const id = firstBacklog.id;
    cancelPending();
    capture();
    window.scrollBy(0, 80);
    setCards((prev) => prev.map((card) => (card.id === id ? { ...card, lane: 'todo' } : card)));
    setNote('Captured, then scrolled 80px, then rendered. The travel is measured in document coordinates, so the scroll is not read as movement.');
  };

  const reset = () => {
    cancelPending();
    capture();
    setCards(START);
    setNote('Reset. The cards that came back are new keys, so they arrive with the standard rise.');
  };

  const firstBacklog = lane('backlog')[0];
  const firstTodo = lane('todo')[0];

  return (
    <>
      <div className="mb-board" ref={boardRef}>
        {LANES.map((column) => (
          <section className="mb-lane" key={column.id} aria-label={column.label}>
            <h3 className="mb-lane-head">
              <span>{column.label}</span>
              <Count className="mb-lane-count" value={lane(column.id).length} />
            </h3>
            {lane(column.id).map((card) => (
              <article className="mb-card" key={card.id} data-flip-key={card.id}>
                <strong>{card.title}</strong>
                {card.note ? <p>{card.note}</p> : null}
              </article>
            ))}
          </section>
        ))}
      </div>
      <div className="motion-actions">
        <button
          type="button"
          className="motion-button"
          disabled={!firstBacklog}
          onClick={() => firstBacklog && move(firstBacklog.id, 'todo', 'One lane across: 220ms, the card travels and the lane it left closes instantly.')}
        >
          Move one lane
        </button>
        <button
          type="button"
          className="motion-button"
          disabled={!firstBacklog}
          onClick={() => firstBacklog && move(firstBacklog.id, 'done', 'Two lanes across: the travel earns time, up to 320ms, so the card keeps its speed.')}
        >
          Move across the board
        </button>
        <button
          type="button"
          className="motion-button"
          disabled={!firstTodo}
          onClick={() => firstTodo && complete(firstTodo.id)}
        >
          Complete a task
        </button>
        <button type="button" className="motion-button" disabled={!firstBacklog} onClick={moveTwice}>
          Move twice quickly
        </button>
        <button type="button" className="motion-button" disabled={!firstBacklog} onClick={moveWhileScrolling}>
          Move during a scroll
        </button>
        <button type="button" className="motion-button" onClick={reset}>
          Reset
        </button>
      </div>
      <p className="motion-readout" role="status">
        {note}
      </p>
    </>
  );
}
