# Wiring the motion language into the app

Short. Read `docs/MOTION.md` for the rules; this is only what to type.

**Status: wired on branch `motion/app-wiring`** (the board, the drawer, the
dialog, the scrim and the toast). What follows is what was done, so it can be
checked rather than trusted, and so the app lane knows what to keep when it
lands its own depth work on the same screens. Part 52 updates the shared primitives and count policy; see MOTION.md §11.

## 1. Once, in the app entry

`web/src/motion/` is load-bearing for the app build: see the cross-app
dependency note in `docs/ARCHITECTURE.md` before moving or renaming it.


```tsx
// src/main.tsx, with the other stylesheet imports
import '../web/src/motion/motion.css';
```

The tokens are already in `src/styles/tokens.css`; `motion.css` aliases them
(`--m-respond`, `--m-arrive`, `--m-move`, `--m-surface`) and adds
`--m-move-max`, the two curves, and the reduced-motion rules for both switches.

## 2. The board: a card moving between lanes

```tsx
import { useFlip } from '../web/src/motion/index.js';

const boardRef = useRef<HTMLDivElement | null>(null);
const { capture } = useFlip(boardRef);

// on the element that contains every lane
<div className="kanban" ref={boardRef}>

// on every card
<li key={task.id} data-flip-key={task.id}>
```

Call `capture()` immediately before the change, in the same handler:

```tsx
const moveTask = (id, status) => { capture(); move(id, status); };
```

That is the whole wiring. The cards that were displaced close the gap in the
same frame and settle; the moved card travels from where it was. A card that
is genuinely new to the list arrives with the standard 8px rise.

**Remove `animation: card-in 200ms var(--ease) both` from `.task-card` in
`src/styles/board.css`.** It replays on every mount, so a moved card currently
plays an entrance on top of its travel, and a filter change replays the whole
board. R4 rules both out. The card keeps its border, its shadow and its 1px
hover lift; it simply stops announcing itself every time it appears.

## 3. The drawer, the toast, the dialog

Swap the animation names; nothing else changes.

| element | today | becomes |
| --- | --- | --- |
| `.drawer` | `drawer-in 300ms` | `m-enter-drawer` |
| `.modal` | `modal-in 200ms` | `m-enter-dialog` |
| `.toast` | `modal-in 200ms` | `m-enter` (and `m-leave` as it expires) |
| `.scrim` | `fade-in 200ms` | `m-enter-scrim` (120ms) |

The undo toast's countdown is one element inside it:

```tsx
<div className="toast m-enter">
  Task moved to Done. <button>Undo</button>
  <span className="m-timer" data-paused={paused ? 'true' : 'false'}
        style={{ ['--m-life' as string]: '6000ms' }} />
</div>
```

`data-paused` follows the timer the app already pauses on hover and focus. The
hairline shortens with a transform, so it cannot move anything, and it is not
drawn at all under reduced motion while the toast still expires on time.

## 4. Counts

```tsx
import { Count } from '../web/src/motion/index.js';
<Count className="column-count" value={tasks.length} />
```

Tabular figures; the exact value is rendered immediately with no frame loop or delayed announcement. Existing plain text counts need not be migrated. Pass `announce={false}` where an ancestor is already a live
region covering that number, so it is not read twice.

## 5. The two cases the board will be tested on

Both are handled inside `flip.ts`. Do not add anything for them at the call
site.

**A second move before the first lands.** The newest state wins. The travel
still running on that card is cancelled before the layout underneath it is
measured, so the new travel starts from where the card actually looks like it
is, and the older animation is not left running beneath it (which would take
effect again the moment the newer one ended and jump the card back). Verified
on the bench: two moves 80ms apart leave exactly one animation on the card,
starting mid-flight, and the card settles in its new lane with no leftover
transform.

**A scroll during the change.** Positions are captured in document
coordinates, so a scroll between the click and the render is not read as
movement. Verified: capture, scroll 80px, render, and the travel is a pure
horizontal 233px with no vertical component. While a card travels, scrolling
does not interrupt or restart it; it is a transform inside its own lane, so it
moves with the lane and ends where it was always going to end.

## 6. What not to add

No entrance animation on the board's columns, no stagger on a list that is
already on screen, no motion on a filter change beyond the re-sort, and
nothing at all on the first paint. The board is the screen he uses every day.
If a card move reads as a card being placed, stop there.
