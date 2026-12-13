# Axis — Final website project reference (OD-91)

**Step 24/30 · Part 91 · source checkpoint, not release acceptance**

The approved OD-61 plan governs this reference. The user approved it on 2026-12-13; the approval is bound to the design-review manifest in `evidence/operation-direction/part-062-089-090/approval.json`. This step collects the implemented website at its canonical source paths, preserves the review evidence, and defines the handoff to cross-product verification. It neither deploys nor changes the product source. The cumulative checkpoint is the project reference; a second, independent source tree would be misleading because the website shares application files and the workspace lockfile.

## 1. Start here

Extract the complete checkpoint. Open `evidence/operation-direction/part-091/reference.html` locally in a browser. It is an offline, no-script, noindex reference catalogue, not a running application or live marketing site. Each route has links to its implementation module, route copy (where applicable), specification, recorded checks, and desktop/mobile images in light and dark themes. `route-overview.jpg` is a quick desktop overview. The Demo card includes additional Matrix, Focus and editor states. The Motion bench and not-found page are included, not treated as indexable marketing routes.

The visual records are the static source specimens captured at each implementation step. Later shared-shell or content changes may not be represented in earlier screenshots. Dark variants for some families are viewport previews, not full-page captures. They are not mounted screenshots or proof of live behavior. The current source hashes, rather than the historical screenshot dates, identify the source snapshot handed over here.

| File (under `evidence/operation-direction/part-091/`) | Use |
|---|---|
| `reference.html` | Local visual and engineering entry point |
| `route-reference.csv` | One row per route, exact OD-61 part/step ownership, component, source, indexing policy, evidence, preview paths, original composition/acceptance contract |
| `source-manifest.csv` | SHA-256 and size for website and shared source, assets, test/configuration files; not a substitute for the complete checkpoint |
| `historical-evidence.csv` | Counts and original limitations from the nine owning implementation batches; not fresh full-site acceptance |
| `followup-reference.csv` | All prior website follow-up rows retained, with source-delivery status separated from open acceptance |
| `route-overview.jpg` | 28-route desktop composition contact sheet |
| `verification.json`, `hub-results.json`, `verify.log` | Current reference checks and offline catalogue layout results |
| `source-checks.log`, `contract-tests.log`, `build.log`, `typecheck.log` | Fresh source checks, isolated tests and build/typecheck attempts |
| `generate-reference.py`, `verify-reference.py` | Repeatable reference generation and verification; Python/Pillow/BeautifulSoup/Playwright/system Chromium are needed for all checks |

## 2. Architecture and implementation ownership

- `web/` is the public Vite/React site, in the root npm workspace. Root `package-lock.json` is authoritative; use the repository root, not a detached copy of `web/`.
- `web/src/App.tsx` owns the named routes and wildcard, using lazy page modules. `web/src/SiteLayout.tsx` is the persistent shell. `web/src/main.tsx` imports shared application tokens/buttons plus editorial/site/motion styles. Keep the cream/green identity, both themes, and purposeful motion with immediate counts.
- Route markdown frontmatter generates `web/src/routes.mjs` via `web/scripts/gen-routes.mjs`. There are 27 named routes, 26 indexable candidates, one noindex motion bench, and one noindex wildcard. `web/src/site-contract.mjs`, `Seo.tsx`, `route-head.ts` and `scripts/check-seo.mjs` establish the head contract. `web/scripts/prerender.mjs` uses `ssr-entry.tsx` to produce per-route HTML, sitemap, robots and `404.html`; actual build/host behavior is not yet verified. `createRoot` remains the inherited client entry; review prerender-to-client behavior in Step 25.
- `web/src/pages/` owns the family compositions, `web/src/content/` the route copy, `web/src/styles/` family CSS, `web/src/art/` reproducible technical figures, `web/public/` generated artwork and brand/media resources. The exact asset and source files remain in the cumulative workspace. The demo's pure model is `web/src/pages/demo-model.mjs`; no real workspace data should reach it. `/motion` is an unlinked development specimen, not an authenticated admin route.
- Origin resolution: `web/scripts/site-url.mjs` accepts SITE_URL/VITE_SITE_URL, Vercel production/deployment variables, then local fallback. APP_URL/VITE_APP_URL is separate, with existing application fallback. Do not invent a site origin or use production credentials in tests. The current contact token and flag are inherited, not proof of delivery. Billing is sandbox-only. No financial operations, contact transmission, or deployment are authorized here.

| Owning step | Parts | Specification |
|---|---|---|
| 15 | 62, 89, 90 | `docs/WEBSITE_FOUNDATION.md` |
| 16 | 63 | `docs/WEBSITE_HOME.md` |
| 17 | 64 | `docs/WEBSITE_PRICING.md` |
| 18 | 65–74 | `docs/WEBSITE_FEATURES.md` |
| 19 | 75–78 | `docs/WEBSITE_SOLUTIONS.md` |
| 20 | 79 | `docs/WEBSITE_GUIDE.md` |
| 21 | 80–83 | `docs/WEBSITE_INFORMATION.md` |
| 22 | 84 | `docs/WEBSITE_DEMO.md` |
| 23 | 85–88 | `docs/WEBSITE_TRUST.md` |

The original design review remains historical and unedited. The approved route contracts are preserved separately from the new source-delivery ledger. The reference includes 28 routes with 112 theme/width preview references. The historical batch records include 273 layout cases and 265 structural/metadata/other checks, all marked passed in their original final records; these are not newly rerun tests and may include overlapping scenarios. Additional earlier isolated motion and model tests remain in their owning directories. No cumulative historical test count is a substitute for a successful mounted regression suite.

## 3. Reproduction and runtime gate

The source-only checks below work without a project installation in the current environment and were rerun for this reference:

```sh
npm run check --workspace web
npm run check:seo --workspace web
node --test web/scripts/site-contract.test.mjs tests/release-routes.test.mjs tests/demo-model.test.mjs
```

The source check covers the site's no-hex rule and 130 deterministic artwork files. The SEO check covers 27 named routes and 54 title/description values. The three isolated test files cover metadata/navigation contracts, a release-route contract and the pure demo model. They do not mount the application.

`npm run build --workspace web` invokes route generation, art and SEO checks, media preparation, Vite, and prerender. `npm run typecheck --workspace web` requires installed types. Current fresh attempts stop at missing Vite and vite/client; no `web/dist` is delivered as a successful build. Previous npm registry DNS/fetch errors and the lockfile engine incompatibility remain open. Part 004 documents the exact lockfile conflict: the root and website declare Node 22.x, while some locked Firebase packages require >=24.12.0. A newer Node installation alone would not establish compatibility with the existing workspace declarations. Do not bypass engine, TLS, integrity, or authorization requirements to force a green build.

For the next runtime acceptance attempt, use a network-enabled isolated environment or trusted integrity-verified cache, resolve the Node/dependency contract with an explicit compatibility decision, then install from the reviewed lockfile at root. Use `npm run dev --workspace web` for local development, `npm run build --workspace web` and `npm run typecheck --workspace web` for the actual build/typecheck; `npm run preview --workspace web` serves built files. After a successful build, run `npm run test:e2e:site`, `npm run test:e2e:prerender`, and the applicable app tests. The root Playwright configuration governs the actual local test servers and projects. Verify no-JS rendered content, direct route entry, client route transitions, fragment focus, keyboard and screen reader behavior, true host 404, canonical/indexing parity and network isolation, real responsive/zoom behavior and performance; do not infer these from the static gallery.

## 4. Remaining handoff and decisions

- Step 25 (92–95): cross-product responsive/accessibility/performance/functional acceptance; run actual mounted tests if environment recovery succeeds, and record exact blockers otherwise. The website source checkpoints remain delivered, not accepted. The inherited unsupported engine/dependency issue is not silently closed.
- Step 26 (96): cross-part integration and consistency. Carry the claim and follow-up ledgers forward, reconcile cross-route product copy, actual route/CTA and source parity, shared-shell screenshots and old editorial/legacy module references. No integration work is claimed by this reference.
- Step 27 (97): pre-release readiness, including owner/legal review of policy dates/terms, provider and live security settings, contact mailbox verification only with separate permission, actual release history and deployment mapping, runtime acceptance. No claim of completed legal review or verified live security.
- Step 28 (98): separate explicit release authority **and** satisfied release prerequisites. OD-61 design approval is not a release approval. Do not deploy if required acceptance is blocked. No payment activation or real communication is implied.
- Steps 29–30 (99–100): independent critique/QA, then final collected package covering all 15 original deliverables. This reference does not replace either closing step.

Follow-up rows marked source delivered only document the completion of implementation dependencies (e.g., recurrence step-06 anchor, four-view demo, FAQ/Terms/trust wording). They remain open for mounted or release acceptance where applicable. Original evidence and historical decisions are not retroactively edited. No source, dependency, policy effective date, live configuration or deployment was changed in Part 91. All previously delivered files are retained; only the governing execution ledgers are updated and the new reference artifacts added.
