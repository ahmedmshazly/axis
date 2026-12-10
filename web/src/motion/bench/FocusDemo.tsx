// A focus session starting and ending, on the bench.
//
// Starting is an arrival with a stagger: three cards, 60ms apart. Ending is
// one card leaving and the next one arriving with the same 8px rise, so the
// session reads as continuing rather than restarting.

import { useRef, useState } from 'react';
import { useFlip } from '../flip.js';

type FocusCard = { id: string; title: string; reason: string };

const START: FocusCard[] = [
  { id: 'f1', title: 'Finish the migration plan', reason: 'Important, not urgent, and due tomorrow.' },
  { id: 'f2', title: 'Reply to the agency', reason: 'Waiting on you since Monday.' },
  { id: 'f3', title: 'Read the billing docs', reason: 'Blocks the pricing page.' },
];

const NEXT: FocusCard[] = [
  { id: 'f4', title: 'Review the motion bench', reason: 'The next thing on the board.' },
  { id: 'f5', title: 'Write the changelog entry', reason: 'Two lines, and it is done.' },
];

export function FocusDemo() {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { capture } = useFlip(listRef);
  const [cards, setCards] = useState<FocusCard[]>(START);
  const [pool, setPool] = useState<FocusCard[]>(NEXT);
  const [note, setNote] = useState('');

  const finish = () => {
    if (!cards.length) return;
    capture();
    const rest = cards.slice(1);
    const next = pool[0];
    setCards(next ? [...rest, next] : rest);
    if (next) setPool(pool.slice(1));
    setNote('The finished card left, the two below it rose, and the next one arrived with the standard rise.');
  };

  const restart = () => {
    capture();
    setCards(START);
    setPool(NEXT);
    setNote('Session restarted. Three cards, 60ms apart, in reading order.');
  };

  return (
    <>
      <div className="mf-list" ref={listRef}>
        {cards.map((card, index) => (
          <article className="mf-card" key={card.id} data-flip-key={card.id}>
            <span className="mf-num">{String(index + 1).padStart(2, '0')}</span>
            <div>
              <strong>{card.title}</strong>
              <p>{card.reason}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="motion-actions">
        <button type="button" className="motion-button" onClick={finish} disabled={!cards.length}>
          Finish the first
        </button>
        <button type="button" className="motion-button" onClick={restart}>
          Restart the session
        </button>
      </div>
      <p className="motion-readout" role="status">
        {note}
      </p>
    </>
  );
}
