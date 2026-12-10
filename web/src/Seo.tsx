import { useEffect } from 'react';
import { BRAND_NAME } from './brand.js';

// Per-page SEO: title, meta description and Open Graph tags.
// OG image is the copied v2 asset in web/public/brand (og-dark.png for the
// dark-default site; the light variant is og-light.png).
export function Seo({
  title,
  description,
  ogImage = '/brand/og-dark.png',
}: {
  title: string;
  description: string;
  ogImage?: string;
}) {
  useEffect(() => {
    document.title = `${title} — ${BRAND_NAME} Work with direction`;
    const setMeta = (selector: string, content: string) => {
      const el = document.querySelector(selector) as HTMLMetaElement | null;
      if (el) el.content = content;
    };
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:image"]', ogImage);
    setMeta('meta[property="og:image:alt"]', `${BRAND_NAME} — ${description}`);
    let ogTitle = document.querySelector('meta[property="og:title"]') as HTMLMetaElement | null;
    if (!ogTitle) {
      ogTitle = document.createElement('meta');
      ogTitle.setAttribute('property', 'og:title');
      document.head.appendChild(ogTitle);
    }
    ogTitle.content = `${title} — ${BRAND_NAME}`;
    let ogDesc = document.querySelector('meta[property="og:description"]') as HTMLMetaElement | null;
    if (!ogDesc) {
      ogDesc = document.createElement('meta');
      ogDesc.setAttribute('property', 'og:description');
      document.head.appendChild(ogDesc);
    }
    ogDesc.content = description;
  }, [title, description, ogImage]);
  return null;
}
