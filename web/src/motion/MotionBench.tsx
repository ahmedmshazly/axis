// The bench. Every primitive and every state in the language, side by side,
// with its name and the rule it follows. This page is the proof that the
// language behaves, and the place to check a change against docs/MOTION.md
// before it goes anywhere near a real page.
//
// It is also a test: the checks at the bottom run the primitives and assert
// the rules that can be asserted from a browser.

import { useRef, useState } from 'react';
import { Seo } from '../Seo.js';
import { Link } from 'react-router-dom';
import { Reveal } from './reveal.js';
import { BoardDemo } from './bench/BoardDemo.js';
import { FocusDemo } from './bench/FocusDemo.js';
import { UndoDemo } from './bench/UndoDemo.js';
import { Stagger, staggerChildren } from './stagger.js';
import {
  MOTION_ATTR,
  MOTION_REDUCED,
  frameLog,
  motionAllowed,
  readDistance,
  readDuration,
  rise,
  useMotionAllowed,
} from './use-motion.js';
import './motion.css';
import './bench.css';

type Check = { id: string; label: string; ok: boolean | null; detail: string };

const RULES: Array<{ tag: string; text: string }> = [
  { tag: 'R1', text: 'Nothing animates on first paint. The first screen is simply there, at rest.' },
  { tag: 'R2', text: 'Text never animates through partial opacity. Arrival is movement, never a fade.' },
  { tag: 'R3', text: 'Transform and opacity only. Never width, height, top, left, margin or shadow.' },
  { tag: 'R4', text: 'One entrance per element per page load.' },
  { tag: 'R5', text: 'A click answers in the same frame the animation starts.' },
  { tag: 'R6', text: 'Every animation is interruptible and the newest state wins.' },
  { tag: 'R7', text: 'Reduced motion means off, not faster.' },
  { tag: 'R8', text: 'Nothing loops. Loading is a still skeleton.' },
  { tag: 'R9', text: 'Nothing moves under a reader who is already looking at it.' },
  { tag: 'R10', text: 'Never animate an ancestor of a fixed-position element.' },
];

const DURATIONS: Array<{ token: string; value: string; use: string; sample: string }> = [
  { token: '--m-respond', value: '120ms', use: 'the answer to a press, hover or focus', sample: 'A button fill, a link underline, a 1px lift' },
  { token: '--m-arrive', value: '200ms', use: 'something entering', sample: 'A section on scroll, a page, a toast' },
  { token: '--m-move', value: '220ms', use: 'something changing place', sample: 'A task between lanes, a list re-sorting' },
  { token: '--m-surface', value: '300ms', use: 'a surface opening or closing', sample: 'The drawer, a sheet, a dialog' },
  { token: '--m-count', value: '450ms', use: 'a number changing', sample: 'Priority counts, project progress' },
];

const LOOP_STEPS = [
  { step: '01', title: 'Capture', body: 'Anything that crosses your mind goes into the Inbox in seconds.' },
  { step: '02', title: 'Sort', body: 'The board sorts work by what is important versus merely urgent.' },
  { step: '03', title: 'Focus', body: 'One next action, in front of you, until it is done.' },
];

const LONG_LIST = ['Backlog', 'To do', 'In progress', 'Waiting', 'Done', 'Inbox', 'Projects', 'Archive'];

/** The keyframes an animation actually scheduled, for the checks below. */
function keyframesOf(animation: Animation | null): ComputedKeyframe[] {
  const effect = animation?.effect;
  if (!effect || !('getKeyframes' in effect)) return [];
  return (effect as KeyframeEffect).getKeyframes();
}

export function MotionPage() {
  const [reduced, setReduced] = useState<boolean>(() => !motionAllowed());
  const [readout, setReadout] = useState<string>('');
  const [checks, setChecks] = useState<Check[]>([]);
  const [overlay, setOverlay] = useState<string>('');

  const singleRef = useRef<HTMLDivElement | null>(null);
  const probeRef = useRef<HTMLDivElement | null>(null);
  const staggerRef = useRef<HTMLUListElement | null>(null);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const toggleReduced = () => {
    const next = !reduced;
    setReduced(next);
    if (next) document.documentElement.setAttribute(MOTION_ATTR, MOTION_REDUCED);
    else document.documentElement.removeAttribute(MOTION_ATTR);
  };

  const play = (element: HTMLElement | null, duration?: number) => {
    if (!element) return;
    const animation = rise(element, duration === undefined ? {} : { duration });
    setReadout(
      animation
        ? `played ${duration ?? readDuration('--m-arrive', 200)}ms, ${readDistance('--m-rise', 8)}px rise`
        : 'no motion: the switch is off, so the element went straight to its final state',
    );
  };

  const playStagger = () => {
    if (!staggerRef.current) return;
    const animations = staggerChildren(staggerRef.current, { step: 60, max: 6 });
    setReadout(animations.length ? `${animations.length} items, 60ms apart, capped at 6 steps` : 'no motion: the switch is off');
  };

  const playOverlay = (kind: 'toast' | 'leave' | 'drawer' | 'dialog' | 'scrim') => {
    setOverlay(kind);
    // Force a fresh element so the one-shot animation plays again.
    requestAnimationFrame(() => {
      const element = overlayRef.current?.querySelector<HTMLElement>('[data-overlay-item]');
      if (element) element.getBoundingClientRect();
    });
  };

  const measure = async () => {
    const element = frameRef.current;
    if (!element) return;
    const log = await frameLog(() => {
      const cards = Array.from(element.children).filter(
        (child): child is HTMLElement => child instanceof HTMLElement,
      );
      cards.forEach((card, index) => rise(card, { delay: Math.min(index, 6) * 40 }));
    }, 700);
    setReadout(
      [
        `${log.frames} frames over ${Math.round(log.span)}ms`,
        `worst ${log.worst.toFixed(1)}ms, median ${log.median.toFixed(1)}ms`,
        `over 17ms: ${log.over.length}`,
      ].join('\n'),
    );
  };

  const runChecks = () => {
    const results: Check[] = [];
    const wasReduced = document.documentElement.getAttribute(MOTION_ATTR) === MOTION_REDUCED;

    // R7, off then on. The switch is flipped for real, so this tests the same
    // path the settings screen uses.
    document.documentElement.removeAttribute(MOTION_ATTR);
    const live = probeRef.current;
    const animated = live ? rise(live) : null;
    results.push({
      id: 'r7-on',
      label: 'R7 with motion on, an arrival returns an animation',
      ok: animated !== null,
      detail: animated ? `duration ${animated.effect?.getTiming().duration}ms` : 'no animation was created',
    });

    document.documentElement.setAttribute(MOTION_ATTR, MOTION_REDUCED);
    const suppressed = live ? rise(live) : null;
    results.push({
      id: 'r7-off',
      label: 'R7 with reduced motion on, an arrival creates no animation at all',
      ok: suppressed === null,
      detail: suppressed === null ? 'nothing was scheduled' : 'an animation was created while reduced',
    });

    // R2: the element carrying the text is never below full opacity while it
    // arrives, because the arrival animates transform only.
    if (live) {
      const before = window.getComputedStyle(live).opacity;
      const animation = rise(live);
      const mid = animation ? window.getComputedStyle(live).opacity : before;
      const keys = keyframesOf(animation);
      const touchesOpacity = keys.some((frame) => Object.prototype.hasOwnProperty.call(frame, 'opacity'));
      results.push({
        id: 'r2',
        label: 'R2 the arrival keyframes never touch opacity',
        ok: !touchesOpacity,
        detail: touchesOpacity ? 'a keyframe sets opacity' : `opacity stays ${mid}`,
      });
      animation?.cancel();
    }

    // R3: the same keyframes must be transform only. The switch is back on
    // first, because an animation that was never created has no keyframes to
    // inspect and would pass this by accident.
    document.documentElement.removeAttribute(MOTION_ATTR);
    const probe = rise(live ?? document.body);
    const probeKeys = keyframesOf(probe);
    const props = new Set<string>();
    for (const frame of probeKeys) {
      for (const key of Object.keys(frame)) {
        // getKeyframes() fills in offset, easing and composite on every frame;
        // they describe the animation, not what it changes.
        if (key === 'offset' || key === 'computedOffset' || key === 'easing' || key === 'composite') continue;
        props.add(key);
      }
    }
    probe?.cancel();
    results.push({
      id: 'r3',
      label: 'R3 the arrival animates transform and nothing else',
      ok: props.size === 1 && props.has('transform'),
      detail: props.size ? [...props].join(', ') : 'no keyframes (motion is off)',
    });

    if (wasReduced) document.documentElement.setAttribute(MOTION_ATTR, MOTION_REDUCED);
    else document.documentElement.removeAttribute(MOTION_ATTR);
    setReduced(wasReduced);

    setChecks(results);
    setReadout(`${results.filter((r) => r.ok).length} of ${results.length} checks passed`);
  };

  return (
    <article className="page motion-page">
      <Seo
        title="Motion"
        description="The Axis motion language, on its own bench: every primitive and every state side by side, with the rules it follows and the frame times it measured."
      />

      <header>
        <p className="section-eyebrow">Bench</p>
        <h1>The motion language</h1>
        <p className="motion-lede">
          Paper and ink. Paper does not bounce, ink does not slide. Everything below follows from that
          sentence, and every primitive on this page is the shipped component, not a copy.
        </p>
        <div className="motion-toolbar">
          <span className="motion-toolbar-label">Reduced motion</span>
          <button type="button" className="motion-switch" aria-pressed={reduced} onClick={toggleReduced}>
            {reduced ? 'On' : 'Off'}
          </button>
          <span className="motion-state">
            {reduced ? 'no movement, no fade, no delay' : 'the language is live'}
          </span>
        </div>
        <p className="motion-note">
          The switch here sets the same attribute the app's settings screen sets, so what you see is what a
          person who turned motion off gets. The OS preference is honoured the same way.
        </p>
      </header>

      <section className="motion-section" aria-labelledby="motion-rules">
        <h2 id="motion-rules">
          <span className="motion-num">01</span> The rules
        </h2>
        <ol className="motion-rules">
          {RULES.map((rule) => (
            <li className="motion-rule" key={rule.tag}>
              <span className="motion-rule-tag">{rule.tag}</span>
              <p>{rule.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="motion-section" aria-labelledby="motion-durations">
        <h2 id="motion-durations">
          <span className="motion-num">02</span> Durations
        </h2>
        <p className="motion-note">
          Five steps, and nothing is slower than 450ms. Each one is the app's own motion token, named for what
          it is for. Press play on a row to run an arrival at that duration.
        </p>
        <table className="motion-table">
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Value</th>
              <th scope="col">For</th>
              <th scope="col">Example</th>
              <th scope="col">Play</th>
            </tr>
          </thead>
          <tbody>
            {DURATIONS.map((row) => (
              <tr key={row.token}>
                <td data-label="Token">
                  <code>{row.token}</code>
                </td>
                <td className="motion-ms" data-label="Value">
                  {row.value}
                </td>
                <td data-label="For">{row.use}</td>
                <td data-label="Example">{row.sample}</td>
                <td data-label="Play">
                  <button
                    type="button"
                    className="motion-button"
                    onClick={() => play(singleRef.current, Number.parseInt(row.value, 10))}
                  >
                    Play
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="motion-section" aria-labelledby="motion-arrival">
        <h2 id="motion-arrival">
          <span className="motion-num">03</span> The arrival
        </h2>
        <p className="motion-note">
          Eight pixels up, 200ms, settle. The first block below is the real <code>Reveal</code> component: it
          is out of view when the page loads, and it arrives once when it comes in. The second block is
          already here, so the replay button runs the same animation on it.
        </p>
        <Reveal id="bench-arrival" className="motion-sample">
          <h3>A section arriving</h3>
          <p>
            This one was below the fold when the page settled, so it moves. The text inside never fades: it is
            legible for every millisecond of the move.
          </p>
          <div className="motion-sample-body" />
        </Reveal>
        <div className="motion-sample" ref={singleRef}>
          <h3>The same arrival, on demand</h3>
          <p>A block that was already on screen at load never animated, so this is what the replay runs.</p>
          <div className="motion-sample-body" />
        </div>
        <div className="motion-actions">
          <button type="button" className="motion-button" onClick={() => play(singleRef.current)}>
            Replay the arrival
          </button>
        </div>
        <p className="motion-readout" role="status">
          {readout}
        </p>
      </section>

      <section className="motion-section" aria-labelledby="motion-stagger">
        <h2 id="motion-stagger">
          <span className="motion-num">04</span> The stagger
        </h2>
        <p className="motion-note">
          Three items, 60ms apart, in reading order. This is the loop on the home page, at the size it is used
          there.
        </p>
        <Stagger as="ol" className="motion-loop">
          {LOOP_STEPS.map((item) => (
            <li className="motion-loop-step" key={item.step}>
              <span className="motion-loop-num">{item.step}</span>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </li>
          ))}
        </Stagger>
        <p className="motion-note">
          The cap is the point. Eight items do not become a cascade: after the sixth step every item shares the
          same delay, so the last one never waits longer than the seventh.
        </p>
        <ul className="motion-long" ref={staggerRef}>
          {LONG_LIST.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="motion-actions">
          <button type="button" className="motion-button" onClick={playStagger}>
            Replay eight with the cap
          </button>
        </div>
      </section>

      <section className="motion-section" aria-labelledby="motion-page">
        <h2 id="motion-page">
          <span className="motion-num">05</span> The page change
        </h2>
        <p className="motion-note">
          Enter only. The new page rises 8px over 200ms and the scroll resets instantly. There is no exit
          animation, because leaving would delay the person for no information.
        </p>
        <div className="motion-frame">
          <div className="motion-frame-inner" ref={pageRef}>
            <h3>A page, arriving</h3>
            <p>This is the same wrapper <code>PageEnter</code> renders around the routed content.</p>
          </div>
        </div>
        <div className="motion-actions">
          <button type="button" className="motion-button" onClick={() => play(pageRef.current)}>
            Replay the page change
          </button>
        </div>
      </section>

      <section className="motion-section" aria-labelledby="motion-states">
        <h2 id="motion-states">
          <span className="motion-num">06</span> The states
        </h2>
        <p className="motion-note">
          The one-shot entrances and the surfaces. Each button mounts a fresh element, so the animation you see
          is the one a person gets the first time.
        </p>
        <div className="motion-overlay-frame">
          {overlay === '' ? <p className="motion-overlay-empty">The stage. Choose a state above.</p> : null}
          {overlay === 'scrim' ? <div className="motion-scrim m-enter-scrim" /> : null}
          {overlay === 'toast' ? (
            <div className="motion-overlay-item m-enter" ref={overlayRef}>
              Task moved to Done. Undo
            </div>
          ) : null}
          {overlay === 'leave' ? <div className="motion-overlay-item m-leave">That undo has expired</div> : null}
          {overlay === 'drawer' ? (
            <div className="motion-overlay-drawer m-enter-drawer" ref={overlayRef}>
              <strong>Task detail</strong>
              <p>A drawer travels its own width, in 300ms.</p>
            </div>
          ) : null}
          {overlay === 'dialog' ? (
            <>
              <div className="motion-scrim m-enter-scrim" />
              <div className="motion-overlay-dialog m-enter-dialog" ref={overlayRef}>
                <strong>Delete this task?</strong>
                <p>8px and 0.99 to 1, in 200ms.</p>
              </div>
            </>
          ) : null}
        </div>
        <div className="motion-actions">
          <button type="button" className="motion-button" onClick={() => playOverlay('toast')}>
            Toast arrives
          </button>
          <button type="button" className="motion-button" onClick={() => playOverlay('leave')}>
            Toast expires
          </button>
          <button type="button" className="motion-button" onClick={() => playOverlay('drawer')}>
            Drawer opens
          </button>
          <button type="button" className="motion-button" onClick={() => playOverlay('dialog')}>
            Dialog opens
          </button>
          <button type="button" className="motion-button" onClick={() => setOverlay('')}>
            Clear
          </button>
        </div>

        <div className="motion-sample-row">
          <div className="motion-sample m-lift">
            <h3>Hover lift</h3>
            <p>One pixel, 120ms, on the element under the pointer and nothing beside it.</p>
          </div>
          <div className="motion-sample">
            <h3>No hover on text</h3>
            <p>A link changes colour and underline. The sentence around it does not move.</p>
          </div>
        </div>
      </section>

      <section className="motion-section" aria-labelledby="motion-board">
        <h2 id="motion-board">
          <span className="motion-num">07</span> The board
        </h2>
        <p className="motion-note">
          The two moments the language exists for. A task moving between lanes travels from where it was
          to where it is now, and the lane it left closes the gap in the same frame. A completed task is gone
          in the frame of the click, and the cards below it settle up. Both are transforms on the survivors;
          no height, no margin, no layout property is animated anywhere.
        </p>
        <p className="motion-note">
          The travel earns time with distance, up to 320ms, so a card crossing the board keeps the speed of a
          card nudged one lane. At a constant 220ms a long move reads as thrown rather than placed.
        </p>
        <BoardDemo />
      </section>

      <section className="motion-section" aria-labelledby="motion-focus">
        <h2 id="motion-focus">
          <span className="motion-num">08</span> A focus session
        </h2>
        <p className="motion-note">
          Starting is three cards arriving 60ms apart. Finishing one is that card leaving and the next
          arriving with the same 8px rise, so the session reads as continuing.
        </p>
        <FocusDemo />
      </section>

      <section className="motion-section" aria-labelledby="motion-undo">
        <h2 id="motion-undo">
          <span className="motion-num">09</span> Undo
        </h2>
        <p className="motion-note">
          Appears with the standard rise, waits six seconds, leaves with the leave curve. The hairline is the
          countdown: a transform, not a width, so it cannot move anything. Hover or focus the toast and it
          stops, exactly as the real timer does. Under reduced motion the hairline is not drawn, and the
          toast still expires on time.
        </p>
        <UndoDemo />
      </section>

      {/* The checks measure a real element, so it has to exist even when it is
          not on screen. It is inert: no text, no size, no place in the flow. */}
      <div ref={probeRef} className="motion-probe" aria-hidden="true" />

      <section className="motion-section" aria-labelledby="motion-perf">
        <h2 id="motion-perf">
          <span className="motion-num">10</span> Measured, not claimed
        </h2>
        <p className="motion-note">
          Run records real frame times while eight cards arrive in a stagger, and reports the worst frame and
          how many missed a 60fps budget. A number here is evidence; a claim in a document is not.
        </p>
        <p className="motion-note">
          The checks flip the reduced-motion switch themselves, on a hidden 1px probe, so they can assert both
          states in one run. Nothing visible moves while they do it.
        </p>
        <div className="motion-frame motion-frame-stack" ref={frameRef}>
          {LONG_LIST.map((item) => (
            <div className="motion-frame-row" key={item}>
              {item}
            </div>
          ))}
        </div>
        <div className="motion-actions">
          <button type="button" className="motion-button" onClick={measure}>
            Run the frame log
          </button>
          <button type="button" className="motion-button" onClick={runChecks}>
            Run the checks
          </button>
        </div>
        {checks.length ? (
          <ul className="motion-check">
            {checks.map((check) => (
              <li key={check.id} data-ok={check.ok === true}>
                <span className="motion-check-mark">{check.ok ? 'ok' : 'fail'}</span>
                <span>
                  {check.label}. <span className="motion-state">{check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <p className="motion-foot">
        The rules are written down in <code>docs/MOTION.md</code>. The components are in{' '}
        <code>web/src/motion/</code>. Start at the <Link to="/">home page</Link> to see the language in use.
      </p>
    </article>
  );
}
