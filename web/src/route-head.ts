// A page's own head tags, read from the route table rather than kept as a
// second copy in the page.
//
// The table in src/routes.mjs is generated from the content frontmatter and is
// what the build writes into each prerendered file. A page that also spells its
// title out by hand can drift from it, and it did: the home page still passed
// "Axis: a task board for one person" while the table said "A task board for one
// person", so the served title and the tab disagreed and check-seo.mjs printed a
// clean line anyway. Read it from here instead.
import { ROUTES } from './routes.mjs';

export type RouteHead = {
  path: string;
  title: string;
  description: string;
  noindex?: boolean;
};

const TABLE = ROUTES as RouteHead[];

export function routeHead(path: string): RouteHead {
  const row = TABLE.find((r) => r.path === path);
  if (!row) throw new Error(`routeHead: no row for ${path} in src/routes.mjs`);
  return row;
}
