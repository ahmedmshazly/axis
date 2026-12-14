// Shared public-site shell: sticky frosted masthead, mobile navigation drawer,
// theme switch, and grounded dark footer. Zero hex literals — all tokens live in tokens.css.
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { APP_URL } from './brand.js';
import { THEME_KEY, isValidTheme, resolveTheme, type StoredTheme } from './theme.js';
import { FOOTER, PRIMARY_NAV, navState } from './site-contract.mjs';

const MOBILE_NAV = PRIMARY_NAV;

function BrandLockup({ inverted = false }: { inverted?: boolean }) {
  return (
    <span className={`brand-lockup${inverted ? ' brand-lockup--inverted' : ''}`}>
      <svg className="brand-mark-svg" width="28" height="28" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <rect className="brand-mark-tile" x="2" y="2" width="60" height="60" rx="14" />
        <polygon className="brand-mark-back" points="29,12 37,12 52,50 43,50" />
        <polygon className="brand-mark-front" points="35,12 27,12 12,50 21,50" />
        <polygon className="brand-mark-bar" points="23.5,35 39,35 41.5,41.5 21,41.5" />
      </svg>
      <span className="brand-wordmark">
        axis<span className="brand-dot">.</span>
      </span>
    </span>
  );
}

function ThemeIcon({ mode }: { mode: 'light' | 'dark' }) {
  return mode === 'dark' ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function readStoredTheme(): StoredTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const v = window.localStorage.getItem(THEME_KEY);
    return v && isValidTheme(v) ? v : 'light';
  } catch {
    return 'light';
  }
}

function writeDocumentTheme(choice: StoredTheme): 'dark' | 'light' {
  const prefersLight =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: light)').matches
      : true;
  const resolved = resolveTheme(choice, prefersLight);
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
  }
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // ignore storage refusal
  }
  return resolved;
}

export function SiteLayout() {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState<StoredTheme>(() => readStoredTheme());
  const [resolvedDark, setResolvedDark] = useState(false);
  const menuBtn = useRef<HTMLButtonElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const prevPath = useRef(pathname);

  useEffect(() => {
    setMenuOpen(false);
    if (prevPath.current !== pathname) {
      prevPath.current = pathname;
      if (typeof window !== 'undefined' && !window.location.hash) {
        window.scrollTo(0, 0);
        mainRef.current?.focus({ preventScroll: true });
      }
    }
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        menuBtn.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  useEffect(() => {
    const syncResolved = () => {
      const next = writeDocumentTheme(theme);
      setResolvedDark(next === 'dark');
    };
    syncResolved();
    if (theme !== 'system' || typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    mq.addEventListener('change', syncResolved);
    return () => mq.removeEventListener('change', syncResolved);
  }, [theme]);

  const toggleLightDark = () => {
    setTheme(resolvedDark ? 'light' : 'dark');
  };

  const linkProps = (to: string) => {
    const state = navState(pathname, to);
    return state === 'page' ? { 'aria-current': 'page' as const } : state === 'parent' ? { 'data-parent': 'true' } : {};
  };

  return (
    <div className="site">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="masthead">
        <div className="masthead-inner">
          <Link className="masthead-mark" to="/" aria-label="Axis — Home">
            <BrandLockup />
          </Link>

          <nav className="masthead-nav" aria-label="Primary">
            {PRIMARY_NAV.map((item) => (
              <Link key={item.to} to={item.to} {...linkProps(item.to)}>
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="masthead-actions">
            <button
              type="button"
              className="masthead-theme-btn"
              onClick={toggleLightDark}
              aria-label={resolvedDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={resolvedDark ? 'Switch to light theme' : 'Switch to dark theme'}
            >
              <ThemeIcon mode={resolvedDark ? 'dark' : 'light'} />
            </button>
            <a className="masthead-start" href={APP_URL}>
              Start free
            </a>
            <button
              ref={menuBtn}
              type="button"
              className="ed-menu"
              aria-expanded={menuOpen}
              aria-controls="site-mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? 'Close' : 'Menu'}
            </button>
          </div>
        </div>

        <nav id="site-mobile-nav" className="ed-drawer" aria-label="Mobile primary" hidden={!menuOpen}>
          {MOBILE_NAV.map((item) => (
            <Link key={item.to} to={item.to} {...linkProps(item.to)} onClick={() => setMenuOpen(false)}>
              {item.label}
            </Link>
          ))}
        </nav>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className="site-main site-main--ed">
        <Outlet />
      </main>

      <footer className="ed-footer">
        <div className="ed-wrap">
          <div className="ed-footer-grid">
            <div>
              <Link className="ed-footer-mark" to="/" aria-label="Axis — Home">
                <BrandLockup inverted />
              </Link>
              <p className="ed-footer-tag">
                Effort-aware personal task workspace. Capture fast, work your next few days, and finish what matters.
              </p>
            </div>
            {FOOTER.map((group) => (
              <div className="ed-footer-col" key={group.heading}>
                <h2>{group.heading}</h2>
                {group.links.map((item) => (
                  <Link key={item.to} to={item.to} {...linkProps(item.to)}>
                    {item.label}
                  </Link>
                ))}
              </div>
            ))}
          </div>

          <div className="ed-footer-base">
            <span>© {new Date().getFullYear()} Axis · Built for independent work</span>
            <label className="ed-theme">
              Theme
              <select aria-label="Color theme" value={theme} onChange={(e) => setTheme(e.target.value as StoredTheme)}>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </label>
          </div>
        </div>
      </footer>
    </div>
  );
}
