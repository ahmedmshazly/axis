# Typography and editorial hierarchy

Operation Direction / Part 10 — source checkpoint, runtime acceptance open.

The existing four-family system is authoritative: Inter for operational and reading text; IBM Plex Mono for compact structured metadata; Newsreader for the public editorial register; IBM Plex Sans Arabic for Arabic script. Maintain the Part 08 outlined brand exports, not a new wordmark. Do not replace or modify font binaries in this part.

## Application

Root size 87.5% of the browser's default (14px at a 16px default), line height 1.5. Shared roles in `src/styles/tokens.css` are relative to that root. Existing larger and exceptional sizes are expressed in rem rather than frozen CSS pixels. These roles are a vocabulary, not permission to downsize important content. At normal size:

| Role | CSS token | Reference size | Use |
|---|---|---:|---|
| Micro | `--type-micro` | 10px | Existing compact shell metadata and shortcut hints; never primary reading text |
| Metadata | `--type-meta` | 11px | Short timestamps, count labels, secondary tags |
| Label | `--type-label` | 12px | Field labels, button labels, secondary card content |
| Work | `--type-work` | 13px | Task titles, navigation, ordinary form input |
| Body | `--type-body` | 14px | Primary text and detailed values |
| Subheading | `--type-subheading` | 15px | Local heading |
| Reading | `--type-reading` | 16px | Task narrative |
| Section | `--type-section` | 20px | Section heading |
| Page | `--type-page` | 27–37px | Fluid page heading; use existing task-specific exceptions where needed |

Task-title line height 1.42; extended reading 1.55; body 1.5. Heading tracking is relative (`-.035em` page, `-.025em` section); use neutral tracking in user-entered bidirectional text. Retain the small symbolic gate badge exception (9px reference); its meaning must also be communicated by text/semantics when Part 18/36/40 reviews it. Keep the shell's existing compact 10px metadata rather than inflate a constrained layout indiscriminately; actual-size accessibility remains to be checked. Form input increases from 12 to 13px; do not claim this resolves iOS keyboard auto-zoom. Touch and editing review belongs to Parts 15, 37–40, 92–93.

Enable `tabular-nums` on both roots, inherit it explicitly on app native controls, use the existing mono face where useful. Font shorthand resets font-variant, so component-specific shorthands must be reviewed when introducing numeric text. Latin digits in Inter support `tnum`, and Plex Mono has equal fixed advances. The actual Arabic subset contains proportional Arabic-Indic digits without a `tnum` feature; do not fabricate equal widths by claiming that CSS can create a missing glyph feature. Keep quantitative columns aligned to the inline end, and preserve user-entered script; a genuine Arabic-tabular solution remains an acceptance question for Parts 92–93. Newsreader has a `tnum` feature; verify prices in the final page.

## Public editorial system

Root 100% of browser default (16px normally), line height 1.6. Preserve Newsreader in display, headings and existing editorial roles; Inter body and Plex Mono labels. Shared `--font-editorial` includes the bundled Arabic companion. Newsreader's shipped axes are weight 200–800 and optical size 6–72: CSS uses automatic optical sizing. Inter shipped subset contains only the weight axis 100–900; do not describe it as optically variable. Existing display scale remains `clamp(2.7rem,6.4vw,5.6rem)` (43.2/49.152/81.92px at 390/768/1280); section headings `clamp(1.85rem,3.4vw,2.9rem)`, tertiary `clamp(1.15rem,1.5vw,1.35rem)`. Editorial display line height 1.06, section headings 1.12, prose 17px at 1.68, supporting 15px, labels 12px rather than 11px; reduce excessive tracking from .14/.16em to .10em where applied. Existing responsive layout and content architecture not approved or redesigned here; page-specific overrides and text wrapping remain for Parts 55–62 and 63–90. No website page markup changed.

## Mixed scripts and accessibility

Use `dir="auto"` on the text/value that originates with the user rather than mirror the whole English interface. Existing identity and card names already use it. Part 10 adds it to the dedicated task title/editor, description/editor, checklist text, and project name heading. Use `text-align:start`, neutral tracking on explicitly directional or Arabic text, and wrap long user content without data changes. Mixed punctuation follows the Unicode bidi algorithm: isolate separately composed metadata where future components concatenate strings; do not transliterate or alter stored content. Arabic coverage in these existing subsets is not comprehensive internationalisation. Full RTL locale, assistive technology, real 200% browser zoom, text-spacing override at each real control and device-specific keyboard tests remain required.

## Font provenance and performance

`evidence/operation-direction/part-010/font-inventory.json` records actual binary SHA-256 hashes, name-table versions, copyrights, byte size, axes and digit metrics. The nine files total 369,688 raw bytes, with no new font file. The existing four app Latin faces total 59,581 bytes using the reproducible gzip calculation (prior 60,000-byte target). Arabic subset declarations are Unicode-ranged and intended to load when needed; actual network loading, caching, CLS and Vite emitted-asset behavior not measured. Existing app and site CSP both allow `font-src 'self'`; retain same-origin URLs, no CDN. Both public font directories now include `NOTICE.txt` with copyright notices and standard SIL OFL 1.1 text. Upstream family licences verified at the official Inter, IBM Plex and Newsreader repositories; the pre-existing files' exact distribution packages, subsetting process and reserved-name authorisation (if applicable) are not yet independently traceable, so release provenance remains open. No font conversion, replacement, download or modification was made.

References: https://github.com/rsms/inter ; https://github.com/IBM/plex ; https://github.com/productiontype/Newsreader ; https://www.w3.org/WAI/WCAG22/Understanding/text-spacing ; https://www.w3.org/TR/WCAG22/ .

## Verification contract

Normal size at 390/768/1280 in both themes and surfaces; distinguish actual shipped CSS/bundled fonts rendered in standalone browser specimens from the mounted application. Browser platform-font query proves which custom faces served the sampled strings; no claim about actual production font delivery. Text-growth and spacing overrides on the specimens are not real route-level accessibility verification. All later screens must preserve content/function with actual 200% text zoom and WCAG 1.4.12 overrides. Run full type, build, browser and accessibility suites when environment is recovered; Parts 92–95 and 97 remain gates. Prior acceptance blockers and user approvals remain intact.
