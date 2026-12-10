import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';

export function NotFoundPage() {
  return (
    <article className="page">
      <Seo title="Page not found" description="This page does not exist on the axis. website." />
      <h1>Page not found</h1>
      <p className="page-scope">
        There is no page at this address. The link may be out of date, or the page may not have been written yet.
      </p>
      <p>
        <Link className="button primary" to="/">
          Go home
        </Link>
      </p>
    </article>
  );
}
