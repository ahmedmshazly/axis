> **Correction, applied 12 Dec after review:** HEIP is a **price tag**, not a grid.
> HEIP and EGSTATS were both grids in the same blue, which at 16px in the compact
> form made two projects read as the same object in the same hue, and that breaks
> the one rule this identity system rests on. With the price tag, all 17 projects
> have 17 distinct objects. Everything else here stands.

# A visual system, not decoration

Status: **design, ready to build.** The identity grammar, the assignments for all
17 projects and 21 goals, where the site's own artwork goes, and the motion
budget.

Written 12 Dec 2026. The names, the counts and the sidebar order below were read
off the live board (`app.axis.lenu.me`, 17 projects, 21 goals, 197 tasks in
projects), not remembered. Glyph paths are in `docs/visuals/glyphs.mjs`; the
sheet is `docs/visuals/glyph-sheet.png`; the mockups are in
`docs/visuals/mockups/`.

---

## 0. What he asked for, and the one rule that keeps it from becoming noise

"illustrative visualisations everywhere, icons, logos, images, artwork,
animation and motion, for a more intuitive visual and textual experience" and
then "I want intuitive intelligence".

The risk is obvious: 17 projects × a colour each × a glyph each × motion
everywhere is a busier board, not a clearer one. So one rule governs everything
below:

> **A shape may only mean one thing, and it may only appear where it is
> already the answer to a question he is asking.**

That rule is why there are six hues and not seventeen (§3), why motion is a
list of five cases and not a style (§5), and why the illustration is the site's
existing technical-drawing language rather than new artwork (§4).

---

## 1. The identity grammar

Every project and every goal gets three things, and they are assigned by rule,
not by taste:

```
glyph  = OBJECT            + MODIFIER
         what the work is    what finishing looks like
colour = FAMILY            + TONE
         what kind of work    where it sits in the family
name   = the shortest words that still say which one it is
```

Example: *Lenu site rebuild* is a `browser` (a site) with a `cycle` (a rebuild),
in **blue** (engineering), tone **mid**, called **Lenu site**. Its goal *Lenu
site rebuild (riwa benchmark)* is the same `browser` with a `check` (live and
reviewed), inside a ring (it is an outcome), same blue, called **Live at
lenu.me**.

That is the whole system: **18 objects, 10 modifiers, 6 hues, 3 tones.** 38
identities come out of it, and none of them is an arbitrary drawing.

### 1.1 Two forms, because 16px and 46px are different jobs

| form | size | what is drawn | where |
|---|---|---|---|
| **compact** | 13–19px | the object alone; a goal keeps its ring | sidebar rows, card labels, filter chips, matrix row headers, the goal chip on a card |
| **full** | 24px+ | object at 74% top-left, modifier at 100% bottom-right; a goal adds the ring | project cards, project page header, goal cards, goal page header, the identity sheet |

The modifier is unreadable below 20px, and a 4px tick that cannot be read is
decoration. Dropping it there is the honest choice, and the object alone still
identifies the project because each of the 18 objects is used by exactly one
project.

The ring is the one thing that must survive every size: **ring = goal, no ring
= project.** That is how a card can show both without a second badge.

### 1.2 The object vocabulary (18)

| object | what it is | drawn as |
|---|---|---|
| `axis` | the workspace itself | the brand mark: two rising lines and the dot |
| `person` | one customer, one human | head and shoulders |
| `grid` | rows of data | a table with a header row |
| `cycle` | recurring, rebuilt, again | a circular arrow |
| `pulse` | reliability, uptime | a heartbeat line |
| `tray` | collected, handed over | an inbox tray with a line in it |
| `film` | video production | a film frame with sprocket lines |
| `pen` | writing | a nib |
| `briefcase` | work that earns | a case with a handle |
| `browser` | a website | a window with a title bar |
| `layers` | slices, architecture | two stacked planes |
| `plot` | a measured piece of ground | a boundary with corner marks |
| `shield` | security, accounts | a shield |
| `page` | a paper, a document | a sheet with a folded corner |
| `portico` | an institution, a reference | a columned front |
| `spark` | something new, a brand | a four-point spark |
| `coin` | money | a coin with a stroke through it |
| `eye` | an audit, looking first | a lens |

`axis` reuses the real brand mark (`public/brand/logomark-light.svg`) redrawn on
the 24 grid at stroke 1.65, so the app's own project is drawn with the app's own
mark. Everything else is new but in the same stroke language as
`src/components/icons.tsx` (24×24, 1.65, round caps, no fill), so a project
glyph never looks like a different icon family.

### 1.3 The modifier vocabulary (10)

| modifier | what finishing looks like |
|---|---|
| `check` | done, live, verified |
| `coin` | paid |
| `arrow` | sent, shipped, published outward |
| `cycle` | recurring, rebuilt |
| `spark` | new, launched |
| `ring` | a whole system, standing |
| `dot` | every day |
| `dimension` | measured, agreed |
| `slash` | stopped (reserved; nothing uses it yet) |
| `stack` | adopted, in use |

---

## 2. The assignments

Full form on the left of each cell, compact form on the right (see the sheet).

### 2.1 Projects, in the sidebar's order

| # | project | short name | glyph | hue · tone | why this object |
|---|---|---|---|---|---|
| 1 | Axis Goals shipped and adopted | **Axis** | `axis` + ring | mint · deep | it is the app; it gets the app's mark |
| 2 | Lenu first paying customers in Sohag | **Lenu customers** | `person` + coin | amber · mid | the unit is a customer, the finish is paid |
| 3 | EGSTATS / Project Genesis to first revenue | **EGSTATS** | `grid` + coin | blue · deep | rows of data, sold |
| 4 | Proviso rebuilt to first recurring revenue | **Proviso** | `cycle` + coin | violet · mid | a product that recurs |
| 5 | Trace / Daily reliable for daily use | **Trace / Daily** | `pulse` + check | mint · mid | reliability is the product |
| 6 | HEIP dataset to first buyer | **HEIP** | `grid` + arrow | blue · soft | a dataset going out to a buyer |
| 7 | Daily video production lines running | **Daily video** | `film` + arrow | rose · mid | production, running |
| 8 | ahmdmshazly.me hire pages and daily writing | **ahmdmshazly.me** | `pen` + dot | rose · deep | writing, every day |
| 9 | Agent income launch | **Agent income** | `briefcase` + spark | amber · deep | work that earns, starting |
| 10 | Lenu site rebuild (riwa benchmark) | **Lenu site** | `browser` + cycle | blue · mid | a site, rebuilt |
| 11 | Inzira | **Inzira** | `layers` + ring | blue · soft | shipped in slices, a whole frontend |
| 12 | Data jobs | **Data jobs** | `tray` + dot | blue · mid | collected, one file at a time |
| 13 | House study | **House study** | `plot` + dimension | slate · mid | a plot of ground, measured |
| 14 | Decisions & security | **Security** | `shield` + check | slate · deep | accounts, confirmed |
| 15 | One Paper | **One Paper** | `page` + ring | rose · soft | a paper, whole |
| 16 | Alpha | **Alpha** | `portico` + arrow | slate · soft | institutions, answered |
| 17 | LENU brand renaissance and website transformation | **LENU brand** | `spark` + ring | violet · deep | a new form for a whole identity |

The short name is what the sidebar, the card label, the filter chip and the
matrix row header all print. It replaces the current behaviour, where the
sidebar and the card both truncate the full name mid-word (`Axis Goals
shipped…`, `Lenu first paying cu…`): a name that ends in an ellipsis in the
place he looks 50 times a day is not a name.

### 2.2 Goals, in the Goals page's order

| # | goal | short name | glyph | project hue |
|---|---|---|---|---|
| 1 | Proviso rebuilt to first recurring revenue | **First recurring** | `cycle` + check | violet |
| 2 | ahmdmshazly.me hire pages and daily writing | **Hire pages live** | `pen` + arrow | rose |
| 3 | Trace / Daily reliable for daily use | **Daily reliable** | `pulse` + dot | mint |
| 4 | Lenu first paying customers in Sohag | **First customer** | `person` + check | amber |
| 5 | One Paper research published | **Paper published** | `page` + arrow | rose |
| 6 | Decisions cleared, accounts confirmed safe | **Accounts safe** | `shield` + dot | slate |
| 7 | Alpha funding reference | **Funding answer** | `portico` + check | slate |
| 8 | Inzira frontend 2.0 shipped | **Frontend 2.0** | `layers` + arrow | blue |
| 9 | Agent income launch | **Profile live** | `briefcase` + coin | amber |
| 10 | Daily video production lines running | **Lines running** | `film` + check | rose |
| 11 | HEIP dataset to first buyer | **First buyer** | `grid` + check | blue |
| 12 | EGSTATS / Project Genesis to first revenue | **First revenue** | `coin` + check | blue |
| 13 | Axis Goals shipped and adopted | **Live and adopted** | `axis` + check | mint |
| 14 | Refinement, acceptance, release and final report | **Released** | `page` + check | violet |
| 15 | Commercial, product and technical engineering | **Pages engineered** | `layers` + check | violet |
| 16 | Website rebuilt: architecture, sections, motion, mobile | **Site rebuilt** | `browser` + arrow | violet |
| 17 | Brand renaissance, artwork and companion | **Brand system** | `spark` + check | violet |
| 18 | Discovery audit and creative direction | **Direction chosen** | `eye` + spark | violet |
| 19 | Sohag house ground truth | **Ground truth** | `plot` + check | slate |
| 20 | Data workflow collection jobs | **Manifests complete** | `tray` + check | slate |
| 21 | Lenu site rebuild (riwa benchmark) | **Live at lenu.me** | `browser` + check | blue |

Every goal's hue is its project's hue, because a goal without its project is
how the two drift apart. Where a goal's project is one of the five LENU brand
subgoals, the hue is violet and the object changes (`eye`, `spark`, `browser`,
`layers`, `page`), which is how five goals in one project stay apart.

**No (object, modifier) pair is used twice**, across projects and goals both.
That is checked by construction in `glyphs.mjs` and worth a unit test when it
lands.

---

## 3. Colour: six families, three tones, and why not seventeen hues

Every project is `color-mint` today. All 17. The dot carries no information at
all, which is why the sidebar reads as a column of identical bullets.

Seventeen distinct hues is not the fix. At the 6px dot the app actually renders,
adjacent hues are indistinguishable; the token file has six accents because six
is what survives contrast at that size; and a seventh would fail WCAG on
`--card` in one of the two themes. So:

**Hue = the family of work. Glyph = the identity. Tone = where it sits in the
family.**

| family | means | members |
|---|---|---|
| **mint** `--mint` | the workspace itself, and reliability | Axis, Trace / Daily |
| **blue** `--blue` | data and engineering | EGSTATS, HEIP, Lenu site, Inzira, Data jobs |
| **violet** `--violet` | product and brand | Proviso, LENU brand |
| **amber** `--amber` | money and market | Lenu customers, Agent income |
| **rose** `--rose` | words, media, publishing | Daily video, ahmdmshazly.me, One Paper |
| **slate** `--slate` | research, the physical, the account | House study, Security, Alpha |

Tones: `deep` = the token itself, `mid` = the token mixed 12% toward `--text`,
`soft` = the token mixed 24% toward `--text`. Mixed in the token file, not at
the call site, so `npm run check` (no hex outside `tokens.css`) keeps passing.

**The rule that keeps colour honest:** colour is never the only signal. A glyph
and a short name sit within 24px of every coloured dot, in the sidebar, on the
card, in the chip and in the matrix. A person who cannot separate amber from
rose loses nothing.

### 3.1 Tokens to add

```css
/* src/styles/tokens.css — project identity. One block, so the palette stays
   in the one file that is allowed to hold colour values. */
:root {
  --proj-axis: var(--mint);
  --proj-lenu-customers: var(--amber);
  --proj-egstats: var(--blue);
  --proj-proviso: var(--violet);
  --proj-trace-daily: var(--mint);
  --proj-heip: color-mix(in oklab, var(--blue) 88%, var(--text));
  --proj-daily-video: var(--rose);
  --proj-ahmdmshazly-me: color-mix(in oklab, var(--rose) 88%, var(--text));
  --proj-agent-income: color-mix(in oklab, var(--amber) 88%, var(--text));
  --proj-lenu-site: var(--blue);
  --proj-inzira: color-mix(in oklab, var(--blue) 76%, var(--text));
  --proj-data-jobs: color-mix(in oklab, var(--blue) 88%, var(--text));
  --proj-house-study: var(--slate);
  --proj-security: color-mix(in oklab, var(--slate) 88%, var(--text));
  --proj-one-paper: color-mix(in oklab, var(--rose) 76%, var(--text));
  --proj-alpha: color-mix(in oklab, var(--slate) 76%, var(--text));
  --proj-lenu-brand: color-mix(in oklab, var(--violet) 88%, var(--text));
}
```

`color-mix` resolves against the theme, so dark mode needs no second block:
`--text` flips and every tone follows. If a browser without `color-mix` is still
supported, the fallback is the plain token (the tone is a refinement, not the
identity).

The stored `project.color` field stays exactly as it is — it is data, it is in
every export, and this design reads the *project id* for identity, not the
stored colour. A project he creates tomorrow gets a glyph from the object
vocabulary by a documented default (first unused object in vocabulary order)
until he picks one, and the picker shows the 18 objects as the sheet does.

---

## 4. Illustration: reuse the site's own drawings

The site already has a drawing language in `web/public/art/figures/`: a
520×340 panel, a hairline border, a mono label in the top left, thin rules and
small rows — a technical drawing of the thing being described, not a spot
illustration. Twelve exist: `board`, `capture`, `export`, `focus`, `inbox`,
`local`, `matrix`, `next`, `projects`, `recurrence`, `search`, `sort`.

That language is the app's empty states and its home page. Not a grey box, and
not stock art.

| app screen | figure | change needed |
|---|---|---|
| Board, empty | `figures/board.svg` | none — reuse as is |
| Inbox, empty | `figures/inbox.svg` | none |
| Focus, empty | `figures/focus.svg` | none |
| Projects, empty | `figures/projects.svg` | none |
| Archive, empty | `figures/export.svg` | none |
| Board, filtered to nothing | **new** `figures/filtered.svg` | three chips drawn stacked over a lane outline, one chip struck through |
| Ask box, not understood | **new** `figures/unresolved.svg` | a sentence line with a dotted underline and one question mark in the margin |
| Goals, empty | **new** `figures/goals.svg` | a ring with two smaller rings below it (outcome, subgoals) |
| Decisions, empty | `figures/next.svg` | none |
| Agent activity, empty | `figures/recurrence.svg` | none |

Rules for these figures, taken from the existing set so a new one cannot drift:

1. 520×340, `rx="3"`, border `--border`, no shadow, no gradient, no fill.
2. One mono label, uppercase, 9px, letter-spacing 1.1, in `--muted`, top left.
3. One hairline rule under the label. Everything below it is content, not
   decoration.
4. Colour appears only as the accent and only on the one element the screen is
   about.
5. The figure shows the thing the empty state is asking for. An empty board's
   figure is a lane with a card about to land in it, not a symbol of emptiness.

### 4.1 The home page

The home page is the board's own empty state at a larger size, and it should be
drawn by the same generator (`web/src/art/`), not by hand: one figure of the
board with three cards in it, the project glyphs visible on those cards, and the
lane counts drawn as the app draws them. That is what makes the site and the app
feel like one thing: the same drawing code, the same glyphs, the same tokens.

---

## 5. Motion: the budget

`docs/MOTION.md` is the law and this section does not replace it. Its ten rules
(no first-paint animation, text never through partial opacity, transform and
opacity only, one entrance per element, answer in the same frame, interruptible,
reduced motion means off, nothing loops, nothing moves under a reader, never
animate an ancestor of a fixed element) and its six durations
(`--m-respond` 120, `--m-arrive` 200, `--m-move` 220, `--m-move-max` 320,
`--m-surface` 300, `--m-count` 450) already decide most cases. What follows is
the *budget*: the complete list of what this work is allowed to animate, and
nothing outside it ships.

| # | what moves | trigger | duration | what it explains |
|---|---|---|---|---|
| 1 | a card travels to its new lane, and the cards it displaced close the gap | he moves a task, or changes the lens | `--m-move` → `--m-move-max` by distance (MOTION.md §3) | where the card went, and that nothing was lost |
| 2 | the count ticks to its new value | any filter change | `--m-count`, linear, tabular figures | how much the filter removed |
| 3 | a chip leaves the row, and the row closes | he removes a filter | `--m-arrive` out (leave curve) | which filter he just dropped |
| 4 | the panel opens from the `Filters` button | he opens it | `--m-surface`, settle | that the panel belongs to that button, not to the page |
| 5 | a lane's column narrows | filters change what a lane holds | the re-sort only; **no** extra animation | the same thing as #2, once |

Five. That is the whole budget for filters, copy and visuals.

**Forbidden, explicitly:**

- No stagger on a filter change. Re-staggering 40 cards because he clicked a
  chip is a light show, not an explanation (MOTION.md R4 in spirit: one
  entrance, and a filter is not an entrance).
- No entrance animation on the board when the filter changes. The board is
  already there; only what actually changed may move.
- No animation on the chip row's height. If it must appear, it appears (R1); if
  it must go, its chips leave, the row does not grow and shrink.
- No looping anything: no shimmer on the ask box, no pulse on `Filters · 2`
  because a filter is on, no orbiting glyph.
- No motion on the glyphs themselves. A glyph that spins is a logo, not an icon.
- No parallax or scroll-driven motion on the home page figures.
- Nothing at all under `prefers-reduced-motion: reduce` or
  `html[data-motion="reduced"]`: the final state, immediately (R7).

**The one case that needs a decision he owns.** MOTION.md §6 says "no motion on
a filter change beyond the re-sort", and item 2 above adds a count tick. The
tick is the exception, it is one number, it is linear, and it is the only thing
on screen that says how much the filter removed. If he would rather have no
motion on a filter change at all, delete item 2 and the rest of the budget
stands.

---

## 6. Accessibility of the visual layer

- Every glyph is `aria-hidden="true"`. The accessible name is always the short
  name, in text, next to it. Nothing is conveyed by shape or colour alone.
- The ring (goal) is decorative: the goal chip already says the goal's name.
- The short name is the label in the sidebar, so a screen reader hears "Lenu
  customers", not "Lenu first paying customers in Sohag" every time.
- Contrast: every hue is used as text or as a 16px+ stroke, never as a
  background behind small text. The `soft` tones are checked against `--card`
  and `--bg` in both themes at the sizes they are used.
- The motion budget is the accessibility budget: five cases, all interruptible,
  all off under reduced motion.

---

## 7. The files

| file | what it is |
|---|---|
| `docs/visuals/glyphs.mjs` | the 18 objects, 10 modifiers, 6 families, the 17 project and 21 goal assignments, and the two path builders. The single source for the build. |
| `docs/visuals/build-sheet.mjs` | renders `glyph-sheet.svg` from the above. No dependencies. |
| `docs/visuals/glyph-sheet.svg` / `.png` | the identity sheet: every object, every modifier, all 17 projects and all 21 goals, with both forms. |
| `docs/visuals/mockups/build.mjs` | renders the five mockup pages from the app's real tokens. |
| `docs/visuals/mockups/01-filter-rest.png` | the bar at rest, and the same bar with filters on. |
| `docs/visuals/mockups/02-filter-panel.png` | the panel, with the live count. |
| `docs/visuals/mockups/03-ask-box.png` | understood, ambiguous, not understood. |
| `docs/visuals/mockups/04-empty-filtered.png` | the empty state that names the narrowest filter. |
| `docs/visuals/mockups/05-board-identity.png` | the sidebar, the cards and the goal chips using one identity. |

Regenerate: `node docs/visuals/build-sheet.mjs && node docs/visuals/mockups/build.mjs`,
then screenshot each `.html` with a headless browser (the commands are in the
build scripts' headers).

The mockups are built from the tokens in `src/styles/tokens.css`, copied into
their CSS by hand. When a token changes, the mockup is stale, and that is the
correct relationship: the app is the source, the mockup is a picture of a
decision.

---

## 8. What I rejected

**A. Seventeen hues.** Cannot be told apart at 6px, cannot all pass contrast,
and the seventh would need a new token outside the palette. Families plus glyphs
say more with less.

**B. A glyph per project drawn as a small illustration.** Pretty at 46px,
mush at 16px, and 17 unrelated drawings have no grammar to extend when project
18 arrives. Objects plus modifiers extend by combination.

**C. Colour as the primary identity** (a coloured stripe on the card, a coloured
lane). It is the loudest possible way to say the least: the board already has
four quadrant colours and a status vocabulary, and a fifth colour system on the
same card is noise. A glyph at 16px, a dot, and the short name say it quieter.

**D. New illustration artwork for the empty states.** The site has a drawing
language and the app has one orbit image. Using the site's twelve figures, and
adding three in the same generator, makes the two halves of the product one
thing. New art would make them two.

**E. Animating the ask box while he types** (a resolving sentence, a shimmering
"thinking" state). Two reasons: the product has no thinking state to show
(SRS §1, no LLM), and text moving under a reader while they type is exactly
what MOTION.md R9 forbids.

**F. A motion pass on every surface to make the app "feel alive".** The budget
is five cases because five is what explains a change. Everything else is the
app asking for attention it has not earned.

## The identity registry and the public bundle

The registry maps his real project and goal ids to names and glyphs, so it is
data about him, not decoration. It must not reach a client that does not already
hold his board.

**Decided (parent, 13 Dec):** per-user rows from the server in the hosted app,
and the map as it is on the device in local mode, where the board is already in
the browser and shipping the map leaks nothing. No per-session route needed.

**Also decided:** projects render in a rounded square and goals as a bare mark,
because thirteen compact marks are shared between a project and a goal and a
name must not be the only thing telling the two kinds apart. That is one CSS
rule, not a second registry.

**Also decided:** the four sample projects with a null glyph get the neutral
fallback mark, so an unassigned project looks deliberate rather than broken.
