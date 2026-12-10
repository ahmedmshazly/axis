import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { BRAND_NAME, BRAND_TAGLINE, APP_URL, HONEST_LIMITS_LINE } from './brand.js';
import { THEME_KEY, THEMES, isValidTheme, resolveTheme, type StoredTheme } from './theme.js';
import { PageEnter } from './motion/index.js';

// The masthead carries the four things a visitor actually needs: what it is,
// how it works, what it costs, and who makes it. Everything else lives in the
// footer, where it can be found without competing with the page.
const PRIMARY_NAV: Array<{ to: string; label: string }> = [
  { to: '/features', label: 'Features' },
  { to: '/how-it-works', label: 'How it works' },
  { to: '/pricing', label: 'Pricing' },
  { to: '/about', label: 'About' },
];

// Pages that have been rebuilt on the editorial layer run full width and own
// their own margins; everything else keeps the reading column web.css sets.
const ED_ROUTES = ['/', '/how-it-works', '/pricing', '/features'];

function isEditorial(pathname: string) {
  return ED_ROUTES.includes(pathname) || pathname.startsWith('/features/');
}

const FOOTER: Array<{ heading: string; links: Array<{ to: string; label: string }> }> = [
  {
    heading: 'Product',
    links: [
      { to: '/features', label: 'Features' },
      { to: '/how-it-works', label: 'How it works' },
      { to: '/pricing', label: 'Pricing' },
      { to: '/demo', label: 'Demo' },
    ],
  },
  {
    heading: 'The site',
    links: [
      { to: '/about', label: 'About' },
      { to: '/contact', label: 'Contact' },
      { to: '/faq', label: 'Questions' },
      { to: '/changelog', label: 'Changelog' },
    ],
  },
  {
    heading: 'Fine print',
    links: [
      { to: '/security', label: 'Security' },
      { to: '/privacy', label: 'Privacy' },
      { to: '/terms', label: 'Terms' },
    ],
  },
];

/** The theme a press would move to, so the label can name the action. */
function nextThemeLabel(current: StoredTheme): string {
  const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
  return next === 'dark' ? 'dark' : next === 'light' ? 'light' : 'system';
}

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

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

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

  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="masthead">
        <div className="masthead-inner">
          <Link className="masthead-mark" to="/" aria-label={`${BRAND_NAME} home`}>
            axis<span>.</span>
          </Link>
          <nav className="masthead-nav" aria-label="Primary">
            {PRIMARY_NAV.map((item) => (
              <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'masthead-nav-active' : '')}>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="masthead-actions">
            <a className="masthead-start" href={APP_URL}>
              Start free
            </a>
            <button
              className="ed-menu"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </div>
      </header>
      {menuOpen ? (
        <nav className="ed-drawer" aria-label="Menu">
          {PRIMARY_NAV.map((item) => (
            <Link key={item.to} to={item.to}>
              {item.label}
            </Link>
          ))}
          <Link to="/demo">Demo</Link>
          <Link to="/faq">Questions</Link>
          <Link to="/changelog">Changelog</Link>
          <Link to="/security">Security</Link>
        </nav>
      ) : null}
      <main id="main" className={isEditorial(location.pathname) ? 'site-main site-main--ed' : 'site-main'}>
        <PageEnter>
          <Outlet />
        </PageEnter>
      </main>
      <footer className="ed-footer">
        <div className="ed-wrap">
          <div className="ed-footer-grid">
            <div>
              <Link className="ed-footer-mark" to="/">
                axis<span>.</span>
              </Link>
              <p className="ed-footer-tag">{BRAND_TAGLINE}. A personal task board for one person.</p>
            </div>
            {FOOTER.map((col) => (
              <div className="ed-footer-col" key={col.heading}>
                <h2>{col.heading}</h2>
                {col.links.map((l) => (
                  <Link key={l.to} to={l.to}>
                    {l.label}
                  </Link>
                ))}
              </div>
            ))}
          </div>
          <div className="ed-footer-base">
            <span>{HONEST_LIMITS_LINE}</span>
            {/* The theme is a setting, so it reads as one and sits with the
                fine print. In the masthead it read as a fifth page, labelled
                with its state instead of its action. */}
            <button
              className="ed-theme"
              onClick={cycleTheme}
              title={`Theme: ${theme}. Switch to ${nextThemeLabel(theme)}.`}
              aria-label={`Theme: ${theme}. Switch to ${nextThemeLabel(theme)}.`}
            >
              Theme <b>{theme === 'dark' ? 'Dark' : theme === 'light' ? 'Light' : 'System'}</b>
            </button>
            <span>{BRAND_NAME} {new Date().getFullYear()}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
