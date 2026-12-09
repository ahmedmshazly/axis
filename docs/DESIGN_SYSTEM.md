# Design and motion system

## Identity
Axis. Work with direction. The mark is two rising lines and a cross-axis dot: deliberate movement and a point of orientation. Original SVG mark, wordmark, mono, empty-state orbit and PNG derivatives are included. Do not change Trace. Reference public Trace material: https://github.com/ahmedmshazly/trace-app and https://ahmdmshazly.me/work/trace. The public case study describes a restrained teal accent, content-led typography, deliberately designed light appearance and reduced-motion behavior. Exact source token files were unavailable; Axis palette is an independent interpretation, not a verified copy.

## Tokens
Actual tokens in `src/styles.css` are authoritative for the starter. Dark: background #111716, sidebar #151d1a, surface #19231f, card #202c27, text #e8efeb, muted #a7b8ae, accent #8adbc3. Light: paper #f4f3ed, surface #f9faf5, card #fffefa, text #20342d, accent #216d59. Priority Q1 coral, Q2 green, Q3 amber, Q4 slate-lilac; labels always present. Project colors represented with small dots and names, not large colored backgrounds. Avoid priority/project confusion.

Typography: system sans, with Inter if available (no font files shipped), compact mono metadata. Headings 27–37px, task title 13–14px, metadata 10–12px; evaluate contrast and zoom. Spacing 4/8/12/16/24/32. Radii 6/8/10/14. Use borders and tonal surfaces instead of excessive shadow and blur. Light theme designed separately. Keep board as primary visual focus; compact focus strip and quadrant filters. No unrelated charts or hero decorations in working surface.

## Screen choreography
- Board: sidebar, top search/capture, short heading, focus strip, four quadrant filters, status columns. Use whole workspace, hide/collapse backlog and done; mobile selects one column. Aim at 1280px+ five columns without page overflow.
- Projects: portfolio cards with distinctive small icon, purpose, status, count-based progress. Individual workspace: hero, progress summary, Work/Resources/Notes tabs, section rows, context sidebar. Task status control promotes work to execution. All links open safely in new tabs.
- Detail: side drawer, common fields first, checklist and links below, clear footer. On mobile drawer is full width. Quick capture uses compact dialog. Empty state is a quiet vector orbit, not stock art.

## Motion contract
Immediate hover/focus 100–160ms, small state transition 150–220ms, task insertion 180–240ms, drawer 250–320ms, progress 300–450ms. Use `cubic-bezier(.2,.75,.2,1)` as default easing. Prefer transform/opacity; motion must never block actions. CSS implements entrance transitions, hover, progress and drawer. Production target: Motion for React FLIP-style layout shifts, dnd-kit displacement, accessible drag overlays and interruptible animations; coordinate transforms. Avoid replaying animations for large lists. Honor prefers-reduced-motion. No confetti or distracting loops. Test performance rather than claiming 60fps.

## Accessibility and responsive review
Provide labels and focus rings, trap focus in active overlays, restore trigger focus. Keyboard status controls alternative to drag. Test with actual screen reader and axe, not just browser smoke. Touch targets should reach 44px where practical; audit current small desktop controls. Test Arabic mixed text/RTL, long titles, 200% zoom, empty/loading/error cases, 360/390/768/1024/1280/1440/1920 viewports. Project content must be just as polished as board.

## Assets
`public/brand`: SVG and PNG icon derivatives; `media`: actual rendered screenshots from synthetic demo fixture. Screens are not speculative mockups or copied reference screenshots. Use them as review baselines, not hardcoded art for the UI.
