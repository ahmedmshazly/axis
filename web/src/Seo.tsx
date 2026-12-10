import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { BRAND_NAME, BRAND_TAGLINE, SITE_URL } from './brand.js';

// Per-page SEO: title, meta description, canonical URL and Open Graph tags.
//
// Two things this component cannot do on its own, which is why
// web/scripts/prerender.mjs exists: crawlers and link unfurlers do not run
// JavaScript, so they only ever see the static tags in the built HTML. The
// prerender step writes those same values into a real file per route; this
// keeps them correct after a client-side navigation, and the two are held
// together by web/scripts/check-seo.mjs.
export function Seo({
  title,
  description,
  ogImage = '/brand/og-dark.png',
}: {
  title: string;
  description: string;
  ogImage?: string;
}) {
  const { pathname } = useLocation();
  useEffect(() => {
    const url = `${SITE_URL}${pathname === '/' ? '/' : pathname.replace(/\/$/, '')}`;
    const image = ogImage.startsWith('http') ? ogImage : `${SITE_URL}${ogImage}`;
    document.title = `${title} · ${BRAND_NAME} ${BRAND_TAGLINE}`;

    const setMeta = (selector: string, attr: 'content' | 'href', value: string, create?: { tag: string; key: string; keyValue: string }) => {
      let el = document.head.querySelector(selector) as HTMLElement | null;
      if (!el && create) {
        el = document.createElement(create.tag);
        el.setAttribute(create.key, create.keyValue);
        document.head.appendChild(el);
      }
      if (el) el.setAttribute(attr, value);
    };

    setMeta('meta[name="description"]', 'content', description);
    setMeta('link[rel="canonical"]', 'href', url, { tag: 'link', key: 'rel', keyValue: 'canonical' });
    setMeta('meta[property="og:title"]', 'content', `${title} · ${BRAND_NAME}`, { tag: 'meta', key: 'property', keyValue: 'og:title' });
    setMeta('meta[property="og:description"]', 'content', description, { tag: 'meta', key: 'property', keyValue: 'og:description' });
    setMeta('meta[property="og:url"]', 'content', url, { tag: 'meta', key: 'property', keyValue: 'og:url' });
    setMeta('meta[property="og:type"]', 'content', 'website', { tag: 'meta', key: 'property', keyValue: 'og:type' });
    setMeta('meta[property="og:site_name"]', 'content', BRAND_NAME, { tag: 'meta', key: 'property', keyValue: 'og:site_name' });
    setMeta('meta[property="og:image"]', 'content', image);
    setMeta('meta[property="og:image:alt"]', 'content', `${BRAND_NAME} , ${description}`, { tag: 'meta', key: 'property', keyValue: 'og:image:alt' });
    setMeta('meta[name="twitter:card"]', 'content', 'summary_large_image', { tag: 'meta', key: 'name', keyValue: 'twitter:card' });
    setMeta('meta[name="twitter:title"]', 'content', `${title} · ${BRAND_NAME}`, { tag: 'meta', key: 'name', keyValue: 'twitter:title' });
    setMeta('meta[name="twitter:description"]', 'content', description, { tag: 'meta', key: 'name', keyValue: 'twitter:description' });
    setMeta('meta[name="twitter:image"]', 'content', image, { tag: 'meta', key: 'name', keyValue: 'twitter:image' });
  }, [title, description, pathname, ogImage]);
  return null;
}
