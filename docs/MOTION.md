# Motion language

Axis is paper and ink. Paper does not bounce. Ink does not slide.

That sentence decides every case in this document. When a new animation is
proposed and this file does not cover it, the answer comes from that sentence,
not from what other products do.

Owner: the motion lane. Code: `web/src/motion/`. The bench that shows every
primitive and every state: `/motion`.

## 1. What motion is for

Motion does two jobs here, and nothing else.

1. **It tells a person what just happened.** A task moved to Done. A panel
   opened. The list re-sorted. Undo is available and it is expiring. If an
   animation does not answer a question the person could ask, it is not doing
   this job.
2. **It makes a fast app feel calm.** A board that changes instantly in three
   places at once reads as a glitch. A settle of 220ms reads as a hand placing
   a card down.

Every animation has to pass both. Decoration passes neither, so decoration does
not go in. There is no entrance animation that exists to make a page feel
expensive.

## 2. The rules

**R1. Nothing animates on first paint.** The first screen is simply there, at
rest. Entrance animation is for content that arrives later, and only for
content that was below the fold when the page settled.

**R2. Text never animates through partial opacity.** A text node fading from
0.4 to 1 spends that time below its verified contrast ratio, and axe reads it
as a colour-contrast failure. This is not theory: Slice 11 removed the opacity
from `page-in`, `card-in` and `modal-in` for exactly this reason, with 70
failing nodes measured on the board. Text arrives by moving a few pixels, or
it is simply there. Opacity is allowed on elements that hold no text: scrims,
rules, images, diagrams.

**R3. Transform and opacity only.** Never animate `width`, `height`, `top`,
`left`, `margin`, `box-shadow`, `filter` or `background-position`. A gap that
has to close is closed by the browser in the same frame, and the elements
around it settle with transforms.

**R4. One entrance per element per page load.** No element plays an entrance
twice because it scrolled out and back, or because a filter re-rendered it.

**R5. A click answers in the same frame the animation starts.** The state
changes immediately; the animation only describes the change. Nothing is
queued behind another animation, and nothing waits for an animation to finish
before the person can act again.

**R6. Every animation is interruptible, and the newest state wins.** A second
click during a transition does not wait its turn; it replaces the first.

**R7. Reduced motion means off, not faster.** Both the OS query
(`prefers-reduced-motion: reduce`) and the app's own switch
(`html[data-motion="reduced"]`) produce the final state with no movement, no
fade and no delay. This is a state change, not a shortened animation.

**R8. Nothing loops.** The only exception is an animation that means work is
in progress, and this product has none: loading is a still skeleton with
"Loading…" text. No shimmer, no pulse, no orbiting dot, no marquee.

**R9. Nothing moves under a reader's eyes.** No parallax, no scroll-jacking, no
smooth-scroll hijack, no sticky element that re-animates as it pins, no
re-animation when a section re-enters the viewport.

**R10. Never animate an ancestor of a fixed-position element.** A transform
creates a containing block, so the app's drawer, toast and dialog would jump
to the wrong place. The app's page region is animated; the shell is not.

## 3. Durations

Five duration tokens. Ordinary movement is capped at 320ms; the undo lifetime indicator is separate. The numbers are the app's existing
motion tokens, named for what they are for so nobody has to guess.

| token | ms | what it is for | example |
| --- | --- | --- | --- |
| `--m-respond` | 120 | the immediate answer to a press, hover or focus | a button's fill, a link's underline, a card's 1px lift |
| `--m-arrive` | 200 | something entering | a section on scroll, a page, a toast, a card |
| `--m-move` | 220 | something changing place | a task moving between lanes, a list re-sorting |
| `--m-move-max` | 320 | the far end of a move | a card crossing the whole board |
| `--m-surface` | 300 | a surface opening or closing | the drawer, a sheet, a dialog |

The bench uses these names and nothing else. A primitive that needs a sixth
duration is wrong.

**A move earns time with distance, inside that band, and this is a rule, not
an exception.** A card nudged to the next lane travels in 220ms. A card
crossing the board gets more time, at about a third of a millisecond per pixel
past 240px, capped at 320ms. Without it, a long move runs at several times the
speed of a short one and reads as thrown rather than placed. Measured on the
bench: one lane, 233px, 220ms; across the board, 466px, 299ms, same curve,
roughly the same speed at the card.

Do not simplify this back to one flat duration for moves. The band is what
stops the language becoming slow; the scaling is what stops a long move
becoming violent. Both are the rule.

## 4. Easing

Two curves, plus linear for one case.

- **settle** `cubic-bezier(.2, .75, .2, 1)`: every entrance and every move.
  Starts quickly, lands softly, never overshoots. This is the app's existing
  `--ease` token and it is the default for everything.
- **leave** `cubic-bezier(.6, 0, .9, .4)`: only for something going away,
  where accelerating out of the way is the honest read.
- **linear**: the undo lifetime indicator and the text-free scrim.

No spring, bounce, elastic, back, anticipation, or overshoot. Not in one
place, not for one "delightful" moment. A paper card placed on a desk does not
overshoot.

## 5. Distance and scale

| role | amount |
| --- | --- |
| arrival rise | 8px |
| hover lift | 1px |
| dialog entry | 8px rise and 0.99 to 1 scale |
| drawer | its own width, from the edge it is attached to |
| sheet | its own height, from the edge it is attached to |

Nothing else moves. No element travels more than 8px except a surface leaving
or entering the screen, and scale never goes above 1.

## 6. What never moves

- Task titles, body copy, or any reading text. No letter-by-letter, no
  typewriter, no text that slides.
- The board's columns on load. Five lanes are not five entrances.
- The sidebar, the header, the page background.
- Anything the pointer is not on. A hover affects its own target and nothing
  beside it.
- Counts that would jitter a neighbouring badge as they change.
- The focus ring, the caret, and the scrollbar.

## 7. Choreography, surface by surface

### The site

| moment | motion |
| --- | --- |
| first paint | none. The hero is at rest. |
| a section arriving on scroll | 8px rise, 200ms settle, once, and only if it was below the fold when the page settled |
| the loop's three steps | the same rise, 60ms apart, in reading order |
| a page change | the new page rises 8px over 200ms. No exit animation: leaving would delay the person. Scroll resets instantly. |
| link hover | colour and underline, 120ms |
| card hover | 1px lift, 120ms |
| mobile menu | 8px rise, 120ms, no fade |
| form errors, validation | none. The message is simply there. |

### The app

| moment | motion |
| --- | --- |
| a task dropped in another lane | it travels from its old position to its new one, 220ms settle, 320ms at the far end of the board, and the cards it displaced close the gap in the same time. It paints above the cards it crosses, and only while it moves. |
| a task completed | it leaves in the frame of the click; the cards below rise to fill the space, 220ms |
| undo appearing | 8px rise, 200ms, and the countdown is the only thing that runs while it sits |
| the undo countdown | a 2px hairline that shortens by transform, linear over its life, paused while the toast is hovered or focused. Not drawn under reduced motion; the toast still expires on time. |
| undo expiring | 8px down, 200ms leave curve, then gone |
| a panel or drawer opening | 300ms settle from its edge; the scrim appears over 120ms |
| a dialog | 8px rise and 0.99 to 1, 200ms; the scrim over 120ms |
| a focus session starting | the three cards settle in 60ms apart |
| a focus session ending | the finished card leaves, the next one arrives with the same 8px rise |
| a list loading | a still skeleton. No shimmer. |
| a count changing | immediate exact value; no interpolation, with one polite live region where needed |
| a filter or sort changing | immediate results and counts; existing purposeful reorder travel is allowed, never replay entrances on filtered items |

### When a person interrupts

A board is the place where someone will move a card twice before the first
move has landed. Two things are handled, both in `flip.ts`:

- **The newest state wins, and the card turns from where it actually is.** A
  second move cancels the travel still running on that card before measuring
  the layout underneath it, so the new travel starts from the position the eye
  last saw. The older animation is never left running beneath the newer one:
  if it were, it would take effect again the moment the newer one ended, and
  the card would jump back. Verified on the bench: two moves 80ms apart leave
  exactly one animation on the card, starting mid-flight, and the card settles
  in its new lane with no jump and no leftover transform.
- **A scroll is not movement.** Positions are captured in document
  coordinates, so a scroll between the click and the render is not read as the
  cards having moved. Verified on the bench: capture, scroll 80px, render, and
  the travel is a pure horizontal 233px with no vertical component.

While a card is travelling, scrolling does not interrupt it and does not
restart it: the travel is a transform inside its own lane, so it stays with
the lane as the page moves, and it ends in the frame it was always going to
end in. A scroll never starts an animation (R9).

## 8. Reduced motion

Both switches produce the same result: `prefers-reduced-motion: reduce` and
`html[data-motion="reduced"]`, which the app already carries in its settings.

Under either switch: no rise, no travel, no fade, no stagger, no count
animation. Every primitive reads the switch per event; owned Web Animations are cancelled if either preference changes while moving. CSS reduced rules apply immediately. Nothing is shortened to 1ms as a compromise; nothing
moves at all.

## 9. Performance

Transform and opacity only, so the compositor does the work. Targets, measured
on the bench with a 6x CPU throttle and a frame log rather than claimed:

- no frame over 16.7ms during any transition in the language;
- no long task over 50ms caused by a primitive;
- the interaction that starts a transition paints its new state in the same
  frame.

`will-change` is set only while an animation runs and removed when it ends, so
the compositor is not holding layers for the whole session.

## 10. Wiring rules

- Import from `web/src/motion/index.js` and `web/src/motion/motion.css`.
  Nothing else in the language is public.
- No new dependencies. CSS transitions and the Web Animations API cover every
  case in this document.
- The app's stylesheet entry gets one line: `@import './motion.css';` at the
  end of the import list. The site imports the same file from
  `web/src/main.tsx`.
- Primitives never touch layout, copy or colour. If a primitive needs a colour
  it takes a token.
- A list that reorders, or a card that moves between two lists, uses `useFlip`
  from `web/src/motion/flip.js` and puts `data-flip-key` on each item. The DOM
  changes in the frame of the click; only the survivors move.
- A path that replaces the board wholesale (undo, draft restore, import) calls
  `captureNow()` before it commits, so a card that comes back travels instead of
  appearing in place. `tests/e2e/motion.spec.js` is the guard.
- A number that changes may use `Count` or existing plain text with tabular figures; it renders the exact current value without a ticker. Avoid nested live regions.
- No em dashes in any text this language writes, including the bench.

## 11. Approved decision (Part 52, 2026-12-13)

Filter counts update immediately, without animation. Existing application count text and project progress remain immediate; the obsolete count ticker and its token are removed from the shared motion bench. Purposeful FLIP, overlay entrances, hover lift and the undo lifetime indicator remain. App pages rest on mount; website PageEnter remains route-driven. Do not introduce additional filter movement where current surfaces already deliberately update at rest. See Part 52 evidence for actual verification scope.
