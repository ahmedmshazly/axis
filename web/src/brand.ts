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
import { SITE_BRAND } from './site-contract.mjs';
export const BRAND_NAME = SITE_BRAND;
export const BRAND_TAGLINE = 'Work with direction';

// Both origins are resolved at build time by web/scripts/site-url.mjs, which
// reads the environment and falls back to the deployment's own host. Nothing
// here carries a host of its own, so a preview, a first deploy and the real
// domain are the same build with a different value in one place.
//
// APP_URL is the application's origin, which is deliberately not this site's:
// every "Start free" goes there, so it has to be a host that resolves.
declare const __APP_URL__: string | undefined;
declare const __SITE_URL__: string | undefined;

export const APP_URL = typeof __APP_URL__ === 'string' && __APP_URL__ ? __APP_URL__ : 'https://app.axis.lenu.me/';

// Canonical public origin of this website, used for canonical links, og:url,
// absolute og:image URLs (scrapers ignore relative ones) and the sitemap. The
// same value prerender.mjs writes into the built HTML.
export const SITE_URL =
  typeof __SITE_URL__ === 'string' && __SITE_URL__
    ? __SITE_URL__
    : typeof window !== 'undefined'
      ? window.location.origin
      : '';

// The listed public address and display switch. This is not a mailbox-delivery
// test or a support guarantee. Release acceptance requires separate verification.
export const CONTACT_EMAIL = 'ahmed@ahmdmshazly.me';
export const CONTACT_LISTED = true;
/** Compatibility alias; listing does not establish delivery. */
export const CONTACT_LIVE = CONTACT_LISTED;

// Value proposition (BRAND_GUIDELINES.md §1): a line to be tested, not a
// proven claim (D-03). It describes the capture → sort → focus loop that
// the shipped build does.
export const VALUE_PROPOSITION =
  'axis. turns a scattered day into one clear next step. Capture anything in seconds, sort it by what is important versus merely urgent, and focus on one thing, in a fast, calm tool that stays out of your way.';

// Honest-limits line (BRAND_GUIDELINES.md §7 claim rule): what the product
// is not, stated next to what it is. Shown in the footer of every page.
export const HONEST_LIMITS_LINE =
  'Axis is a personal task board for one person. No teams, no AI scheduling, no calendar time-blocking, no mobile app.';
