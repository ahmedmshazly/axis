import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
// D-22 sharing: the site uses the core app's shared UI barrel only — never
// *Impl files, never @radix-ui/* directly. Button's .button styling comes
// from the shared src/styles/buttons.css imported in main.tsx.
import { Button } from '../../src/components/ui/index.js';
import { BRAND_NAME, BRAND_TAGLINE, APP_URL, HONEST_LIMITS_LINE } from './brand.js';
import { THEME_KEY, THEMES, isValidTheme, resolveTheme, type StoredTheme } from './theme.js';

const PRIMARY_NAV: Array<{ to: string; label: string }> = [
  { to: '/features', label: 'Features' },
  { to: '/tour', label: 'Tour' },
  { to: '/demo', label: 'Demo' },
  { to: '/solutions', label: 'Solutions' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
  { to: '/faq', label: 'FAQ' },
];

function readStoredTheme(): StoredTheme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    return stored !== null && isValidTheme(stored) ? stored : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(stored: StoredTheme) {
  const prefersLight =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: light)').matches;
  const resolved = resolveTheme(stored, prefersLight);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

export function SiteLayout() {
  const [theme, setTheme] = useState<StoredTheme>(() => readStoredTheme());
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();

  // Close the mobile menu on every route change.
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Re-resolve 'system' when the OS preference changes.
  useEffect(() => {
    if (theme !== 'system' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [theme]);

  const cycleTheme = () => {
    const next = THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
    setTheme(next);
    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      // Storage unavailable (private mode): the page still re-themes.
    }
    applyTheme(next);
  };

  const resolved = resolveTheme(
    theme,
    typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: light)').matches,
  );

  return (
    <div className="site">
      {/* Skip link — first focusable element on every page (DESIGN_SYSTEM.md §1). */}
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="site-header">
        <Link className="site-lockup" to="/" aria-label={`${BRAND_NAME} — ${BRAND_TAGLINE} — home`}>
          <img
            className="site-wordmark"
            src={resolved === 'light' ? '/brand/wordmark-light.svg' : '/brand/wordmark-dark.svg'}
            alt={BRAND_NAME}
            width={120}
            height={36}
          />
          <span className="site-lockup-tagline">{BRAND_TAGLINE}</span>
        </Link>
        <nav className="site-nav" aria-label="Primary">
          {PRIMARY_NAV.map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'site-nav-link site-nav-link-active' : 'site-nav-link')}>
              {item.label}
            </NavLink>
          ))}
          {/* Phase 5 (D-99): accounts exist in the app now — the nav links
              to the app for sign-in instead of claiming there is no
              sign-up yet (D-66, superseded for sign-in by Phase 5). */}
          <a className="site-nav-link" href={APP_URL}>
            Sign in
          </a>
        </nav>
        <div className="site-header-actions">
          <Button className="button" onClick={cycleTheme} ariaLabel={`Theme: ${theme}. Activate to switch theme.`} title={`Theme: ${theme}`}>
            {theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System'}
          </Button>
          <Button
            className="button site-menu-button"
            onClick={() => setMenuOpen((open) => !open)}
            ariaLabel={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? 'Close' : 'Menu'}
          </Button>
        </div>
      </header>
      {menuOpen ? (
        <nav className="site-mobile-nav" aria-label="Mobile">
          <Link to="/">Home</Link>
          {PRIMARY_NAV.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.label}
            </Link>
          ))}
          <Link to="/getting-started">Getting started</Link>
          <Link to="/changelog">Changelog</Link>
          <Link to="/security">Security</Link>
          <a href={APP_URL}>Sign in</a>
        </nav>
      ) : null}
      {/* The home page carries screenshots at full width, so its main column is
          wider than the reading measure every other page uses. */}
      <main id="main" className={location.pathname === '/' ? 'site-main site-main--wide' : 'site-main'}>
        <Outlet />
      </main>
      <footer className="site-footer">
        <nav className="site-footer-nav" aria-label="Footer">
          <Link to="/">Home</Link>
          <Link to="/features">Features</Link>
          <Link to="/tour">Tour</Link>
          <Link to="/demo">Demo</Link>
          <Link to="/solutions">Solutions</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/about">About</Link>
          <Link to="/getting-started">Getting started</Link>
          <Link to="/faq">FAQ</Link>
          <Link to="/changelog">Changelog</Link>
          <Link to="/security">Security</Link>
        </nav>
        <p className="site-footer-limits">{HONEST_LIMITS_LINE}</p>
        <p className="site-footer-note">
          {BRAND_NAME} is a personal task board for one person. Free forever, or Pro at $6 a month or $48 a year with a 14-day
          trial; billing is not switched on yet, so nothing is charged today — see <Link to="/pricing">Pricing</Link>. <a href={APP_URL}>Create an account or sign in</a> in the app, or try the{' '}
          <Link to="/demo">interactive demo</Link> first.
        </p>
      </footer>
    </div>
  );
}
