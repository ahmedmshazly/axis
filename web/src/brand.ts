// Brand tokens for the public website (Phase 4, D-64).
//
// Single source of truth for the product name on this site: every page,
// header, footer and SEO component reads BRAND_NAME from here, so a rename
// is a one-token change (+ a wordmark file swap in web/public/brand/).
//
// PROVISIONAL NAME — P-08 pending. The commercial name "axis." is not final:
// the Phase 2 brand strategy recommends replacing it before launch (live
// rivals already use it, including a paid tier of that same name, and
// axis.com / AXIS software marks belong to Axis Communications). Do not
// treat this token as a launch decision, and do not invent a new name here.
export const BRAND_NAME = 'axis.';
export const BRAND_TAGLINE = 'Work with direction';

// Canonical app URL (Phase 5, D-99): accounts now exist in the app, so
// the site links here for "Sign in" and "Create an account". The site
// itself is not deployed yet, so this is launch copy, not a live promise —
// the wording around the link stays honest about the product state
// (accounts can be created in the app; pricing/billing remain a proposal,
// D-69).
export const APP_URL = 'https://app.axis.ahmdmshazly.me/';

// Canonical public origin of this website: used for canonical links, og:url,
// absolute og:image URLs (scrapers ignore relative ones) and the sitemap.
export const SITE_URL = 'https://axis.ahmdmshazly.me';

// The one public address, and the switch that keeps it off the site until it
// has been tested for delivery. A dead address on a contact page is worse
// than no contact page, so nothing links to /contact while this is false.
export const CONTACT_EMAIL = 'ahmed@ahmdmshazly.me';
export const CONTACT_LIVE = false;

// Value proposition (BRAND_GUIDELINES.md §1): a line to be tested, not a
// proven claim (D-03). It describes the capture → sort → focus loop that
// the shipped build does.
export const VALUE_PROPOSITION =
  'axis. turns a scattered day into one clear next step. Capture anything in seconds, sort it by what is important versus merely urgent, and focus on one thing, in a fast, calm tool that stays out of your way.';

// Honest-limits line (BRAND_GUIDELINES.md §7 claim rule): what the product
// is not, stated next to what it is. Shown in the footer of every page.
export const HONEST_LIMITS_LINE =
  'axis. is a personal task board for one person. No teams, no AI scheduling, no calendar time-blocking, no mobile app, yet.';
