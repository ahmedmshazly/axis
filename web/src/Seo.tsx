import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { SITE_URL } from './brand.js';
import { applyHead } from './site-contract.mjs';

/** One owner, outside route suspense, so a lazy page cannot leave stale head tags. */
export function RouteSeo() {
  const { pathname } = useLocation();
  useEffect(() => { applyHead(document, pathname, SITE_URL); }, [pathname]);
  return null;
}
/** Compatibility for existing page shells; check-seo still validates their legacy props.
 * RouteSeo is the sole runtime writer. Remove these props during route-family migration. */
export function Seo(_props: {title: string; description: string; ogImage?: string}) { return null; }
