// Shared route, navigation and metadata contract. No DOM or browser dependency.
import { ROUTES } from './routes.mjs';
export const SITE_BRAND = 'axis.';
export const MENU_QUERY = '(max-width: 900px)';
export const PRIMARY_NAV = [
  { to: '/features', label: 'Features' }, { to: '/how-it-works', label: 'How it works' },
  { to: '/solutions', label: 'Solutions' }, { to: '/demo', label: 'Demo' },
  { to: '/pricing', label: 'Pricing' }, { to: '/about', label: 'About' },
];
export const FOOTER = [
  { heading: 'Product', links: [{ to: '/features', label: 'Features' }, { to: '/how-it-works', label: 'How it works' }, { to: '/pricing', label: 'Pricing' }, { to: '/demo', label: 'Demo' }, { to: '/solutions', label: 'Solutions' }] },
  { heading: 'The site', links: [{ to: '/about', label: 'About' }, { to: '/writing', label: 'Writing' }, { to: '/contact', label: 'Contact' }, { to: '/faq', label: 'Questions' }, { to: '/changelog', label: 'Changelog' }] },
  { heading: 'Fine print', links: [{ to: '/security', label: 'Security' }, { to: '/privacy', label: 'Privacy' }, { to: '/terms', label: 'Terms' }] },
];
export const NOT_FOUND = Object.freeze({path: '*', title: 'Page not found', description: 'There is no page at this address on the Axis website.', noindex: true});
export function normalizePath(path) { return path.replace(/\/+$/, '').toLowerCase() || '/'; }
export function navState(path, to) {
  const current = normalizePath(path);
  return current === to ? 'page' : to !== '/' && current.startsWith(`${to}/`) && ROUTES.some(r=>r.path===current) ? 'parent' : 'none';
}
export function metadataFor(path, origin) {
  const row = ROUTES.find(r => r.path === normalizePath(path)) ?? NOT_FOUND;
  const site = origin.replace(/\/+$/, '');
  const canonical = row.path === '*' ? null : `${site}${row.path}`;
  const card = row.path === '/' || row.path === '*' ? 'home' : row.path.slice(1).replaceAll('/', '-');
  const image = `${site}/art/og/${card}.png`;
  const title = `${row.title} · ${SITE_BRAND}`;
  const meta = {
    'name:description': row.description,
    'name:robots': row.noindex ? 'noindex' : null,
    'property:og:type': 'website', 'property:og:site_name': SITE_BRAND,
    'property:og:title': title, 'property:og:description': row.description,
    'property:og:url': canonical, 'property:og:image': image,
    'property:og:image:width': '1200', 'property:og:image:height': '630',
    'property:og:image:alt': `${SITE_BRAND} · ${row.description}`,
    'name:twitter:card': 'summary_large_image', 'name:twitter:title': title,
    'name:twitter:description': row.description, 'name:twitter:image': image,
  };
  return { title, canonical, meta };
}
const esc = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function serializeHead(path, origin) {
  const { title, canonical, meta } = metadataFor(path, origin);
  return [`<title>${esc(title)}</title>`, canonical && `<link rel="canonical" href="${esc(canonical)}">`, ...Object.entries(meta).filter(([,v])=>v!==null).map(([k,v])=>{const [attr,...key]=k.split(':');return `<meta ${attr}="${key.join(':')}" content="${esc(v)}">`;})].filter(Boolean).join('\n');
}
// Reconcile only owned tags; remove duplicate or stale values on navigation.
export function applyHead(doc, path, origin) {
  const {title,canonical,meta} = metadataFor(path,origin);
  doc.title=title;
  function reconcile(selector,tag,key,value,attr,content) {
    const nodes=Array.from(doc.head.querySelectorAll(selector));
    if (content===null) {nodes.forEach(n=>n.remove());return;}
    const node=nodes.shift() ?? doc.createElement(tag);
    nodes.forEach(n=>n.remove());node.setAttribute(key,value);node.setAttribute(attr,content);
    if (!node.parentNode) doc.head.appendChild(node);
  }
  reconcile('link[rel="canonical"]','link','rel','canonical','href',canonical);
  for (const [k,v] of Object.entries(meta)) {const [attr,...key]=k.split(':');const name=key.join(':');reconcile(`meta[${attr}="${name}"]`,'meta',attr,name,'content',v);}
}
