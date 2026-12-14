import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { BRAND_NAME, BRAND_TAGLINE, APP_URL, HONEST_LIMITS_LINE } from './brand.js';
import { THEME_KEY, THEMES, isValidTheme, resolveTheme, type StoredTheme } from './theme.js';
import { PRIMARY_NAV, FOOTER, MENU_QUERY, navState, normalizePath, metadataFor } from './site-contract.mjs';

const ED_ROUTES = ['/', '/how-it-works', '/pricing', '/features', '/demo', '/solutions', '/about', '/writing', '/changelog', '/faq', '/privacy', '/security', '/terms', '/contact'];
function isEditorial(path: string) { const normalized = normalizePath(path); return ED_ROUTES.includes(normalized) || normalized.startsWith('/features/') || normalized.startsWith('/solutions/') || metadataFor(path, '').canonical === null; }
function readStoredTheme(): StoredTheme {
  try { const stored = localStorage.getItem(THEME_KEY); return stored !== null && isValidTheme(stored) ? stored : 'light'; }
  catch { return 'light'; }
}
function applyTheme(stored: StoredTheme) {
  const resolved = resolveTheme(stored, window.matchMedia?.('(prefers-color-scheme: light)').matches ?? false);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}
function NavLinks({ pathname, items }: {pathname: string; items: readonly {to: string; label: string}[]}) {
  return <>{items.map(item => {
    const state = navState(pathname, item.to);
    return <Link key={item.to} to={item.to} aria-current={state === 'page' ? 'page' : undefined} data-parent={state === 'parent' ? 'true' : undefined}>{item.label}</Link>;
  })}</>;
}
export function SiteLayout() {
  const [theme, setTheme] = useState<StoredTheme>(readStoredTheme);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); }, [location.key]);
  useEffect(() => {
    const mq = window.matchMedia(MENU_QUERY);
    const closeWide = () => { if (!mq.matches) setMenuOpen(false); };
    mq.addEventListener('change', closeWide); closeWide();
    return () => mq.removeEventListener('change', closeWide);
  }, []);
  useEffect(() => {
    if (!menuOpen) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault(); setMenuOpen(false); menuButton.current?.focus();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [menuOpen]);
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'system' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyTheme('system');
    mq.addEventListener('change', onChange); return () => mq.removeEventListener('change', onChange);
  }, [theme]);
  const chooseTheme = (next: StoredTheme) => {
    setTheme(next); try { localStorage.setItem(THEME_KEY, next); } catch { /* usable without storage */ }
    applyTheme(next);
  };
  return (
    <div className="site">
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="masthead">
        <div className="masthead-inner">
          <Link className="masthead-mark" to="/" aria-label={`${BRAND_NAME} home`}>
            <img className="site-brand-light" src="/verdant/brand/axis-horizontal-primary.svg" alt="Axis" width={104} height={36} />
            <img className="site-brand-dark" src="/verdant/brand/axis-horizontal-reverse.svg" alt="Axis" width={104} height={36} />
          </Link>
          <nav className="masthead-nav" aria-label="Primary"><NavLinks pathname={location.pathname} items={PRIMARY_NAV} /></nav>
          <div className="masthead-actions">
            <a className="masthead-start" href={APP_URL}>Start free</a>
            <button ref={menuButton} type="button" className="ed-menu" onClick={() => setMenuOpen(open => !open)} aria-expanded={menuOpen} aria-controls="site-menu">{menuOpen ? 'Close' : 'Menu'}</button>
          </div>
        </div>
        <nav className="ed-drawer" id="site-menu" aria-label="Mobile primary" hidden={!menuOpen}>
          <NavLinks pathname={location.pathname} items={[...PRIMARY_NAV, {to:'/demo',label:'Demo'}, {to:'/solutions',label:'Solutions'}]} />
        </nav>
      </header>
      <main id="main" tabIndex={-1} className={isEditorial(location.pathname) ? 'site-main site-main--ed' : normalizePath(location.pathname) === '/motion' ? 'site-main site-main--motion' : 'site-main'}><Suspense fallback={<p className="ed-wrap" role="status">Loading…</p>}><Outlet /></Suspense></main>
      <footer className="ed-footer">
        <div className="ed-wrap">
          <div className="ed-footer-grid">
            <div><Link className="ed-footer-mark" to="/" aria-label={`${BRAND_NAME} home`}><img src="/verdant/brand/axis-horizontal-reverse.svg" alt="Axis" width={104} height={36} /></Link><p className="ed-footer-tag">{BRAND_TAGLINE}. A personal task board for one person.</p></div>
            {FOOTER.map(col => <nav className="ed-footer-col" key={col.heading} aria-label={col.heading}><h2>{col.heading}</h2><NavLinks pathname={location.pathname} items={col.links}/></nav>)}
          </div>
          <div className="ed-footer-base">
            <span>{HONEST_LIMITS_LINE}</span>
            <label className="ed-theme">Theme <select value={theme} onChange={e => {if(isValidTheme(e.target.value)) chooseTheme(e.target.value);}}>{THEMES.map(t => <option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label>
            <span>{BRAND_NAME} {new Date().getFullYear()}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
