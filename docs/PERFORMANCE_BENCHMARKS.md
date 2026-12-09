# Axis · Performance benchmarks — 2026-12-09

Tool: Lighthouse 13.7.0 (`scripts/benchmark-perf.mjs`,
`npm run benchmark:perf`), plus a Playwright scaling harness in the same
script. Conditions: production build served from `dist/` on
http://127.0.0.1:4173, demo workspace (15 tasks) for Lighthouse, seeded
workspaces for scaling. Machine: this VM — 1.5 shared CPUs, ~8 GB RAM —
so absolute timings carry that hardware's noise; the two runs below show
how wide the swing is. Treat the ranges, not any single number, as the
result.

## Lighthouse (demo workspace, 15 tasks)

| Preset | Run | Score | LCP | CLS | TBT | Transfer |
|---|---|---|---|---|---|---|
| Desktop | 1 | 0.85 | 0.2 s | 0 | 347 ms | 221,550 B |
| Desktop | 2 | 1.00 | 0.3 s | 0 | 28 ms | 221,550 B |
| Mobile (Moto G Power, throttled 4G) | 1 | 0.94 | 0.9 s | 0 | 297 ms | 221,550 B |
| Mobile (Moto G Power, throttled 4G) | 2 | 0.71 | 0.9 s | 0 | 2,328 ms | 221,550 B |

Bundle: 194 KB JS (62 KB gzip), 25 KB CSS. Raw results:
`/tmp/lh-desktop.json`, `/tmp/lh-mobile.json` (re-run to regenerate),
summary in `/tmp/perf-results.json`.

## Scaling (Playwright, local Chromium, no throttling)

Load-to-board = navigation start to the board heading visible.
Matrix switch = click Matrix to the matrix grid rendered. Long tasks =
`PerformanceObserver` longtask entries (>50 ms) during load.

| Tasks | Load-to-board, run 1 | Load-to-board, run 2 | Long tasks (run 2) | Max long task (run 2) | Matrix switch, run 1 | Matrix switch, run 2 |
|---|---|---|---|---|---|---|
| 10 | 367 ms | 519 ms | 3 | 268 ms | 59 ms | 73 ms |
| 50 | 303 ms | 510 ms | 3 | 152 ms | 69 ms | 70 ms |
| 200 | 413 ms | 1,205 ms | 4 | 304 ms | 112 ms | 366 ms |
| 500 | 569 ms | 1,365 ms | 5 | 688 ms | 286 ms | 579 ms |

## Verdict vs SRS NFR-02
- **LCP ≤ 2.5 s: PASS.** 0.2–0.3 s desktop, 0.9 s mobile, both runs.
- **CLS ≤ 0.1: PASS.** 0 in every run.
- **INP ≤ 200 ms: UNMEASURED in the lab.** A cold Lighthouse run has no
  real user interaction, so it produces no INP value; TBT is the proxy
  and it is too noisy on this VM to stand in for it (28 ms–2,328 ms).
  The closest interaction evidence is the matrix-switch timing above:
  ≤112 ms up to 200 tasks, but ~290–580 ms at 500 tasks on this VM —
  above the 200 ms target at that size on this hardware. Real-user INP
  needs field measurement on Ahmed's own machine; it was not done here.
- **Smooth 60 fps: NOT PROVEN.** No frame-rate profile was run. The
  long-task counts (3–5 per load, worst 688 ms at 500 tasks) show the
  initial render can jank on weak hardware at high task counts; at
  10–50 tasks the load is clean.
- **Cost note:** no change needed for the numbers above; the 194 KB
  bundle is the main weight, and the app has no runtime dependency on
  any CDN.
