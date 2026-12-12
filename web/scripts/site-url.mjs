// The site's own absolute origin, in one place.
//
// Everything that has to name the site in absolute terms reads this: the
// canonical link, og:url, the absolute og:image, the sitemap, robots.txt and
// every prerendered head tag. Nothing else in the repository may carry its own
// copy of the host, because a second copy is how the site ends up claiming it
// lives somewhere it does not.
//
// Resolution order, highest first:
//   SITE_URL, or VITE_SITE_URL        set deliberately, for the real domain
//   VERCEL_PROJECT_PRODUCTION_URL     the project's stable production host
//   VERCEL_URL                        this deployment's own host, so a preview
//                                     or a first deploy is correct without
//                                     anyone remembering to set anything
//   http://localhost:5173             local development
//
// Vercel sets the two VERCEL_* variables itself, so a new project builds
// correct on its first deploy with no configuration at all.

const LOCAL = 'http://localhost:5173';

/** Add a scheme when the value is a bare host, and strip a trailing slash. */
export function normalizeSiteUrl(value) {
  if (!value) return '';
  let url = String(value).trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, '');
}

export function resolveSiteUrl(env = process.env) {
  const candidates = [env.SITE_URL, env.VITE_SITE_URL, env.VERCEL_PROJECT_PRODUCTION_URL, env.VERCEL_URL];
  for (const candidate of candidates) {
    const url = normalizeSiteUrl(candidate);
    if (url) return url;
  }
  return LOCAL;
}

// The application's own origin. Deliberately separate from the site's.
//
// The fallback is the app that is actually live. It used to be
// `axis.ahmdmshazly.me`, which stopped resolving, so every "Start free" on
// this site pointed at a 404 (found on the live site 2026-12-12: masthead,
// hero and closing block on the homepage, and every other page that uses
// APP_URL). `app.axis.lenu.me` is the confirmed live host.
export function resolveAppUrl(env = process.env) {
  return `${normalizeSiteUrl(env.APP_URL || env.VITE_APP_URL) || 'https://app.axis.lenu.me'}/`;
}
