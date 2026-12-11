// Build-time server entry. Renders one route of the public site to static
// HTML so the built page carries its own text before any JavaScript runs, for
// crawlers, unfurlers and anyone whose script never arrives.
//
// Called by scripts/prerender.mjs, which runs it after `vite build`, writes the
// markup into that route's <div id="root"> and then fails the build if a page
// came back without text. It is never shipped to the browser.
//
// Why renderToPipeableStream and not renderToStaticMarkup: every page is a
// React.lazy chunk. A synchronous render only ever produces the Suspense
// fallback ("Loading…"), which is exactly the empty HTML this step exists to
// remove. The streamed render waits for the lazy module, then hands back the
// real markup.
import { Writable } from 'node:stream';
import { renderToPipeableStream } from 'react-dom/server';
import { StaticRouter } from 'react-router';
import { AppRoutes } from './App.js';

export function renderRoute(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      },
    });
    let settled = false;
    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      reject(error instanceof Error ? error : new Error(String(error)));
    };
    const timer = setTimeout(() => fail(new Error(`ssr: ${path} did not finish in 30s`)), 30_000);
    sink.on('finish', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(Buffer.concat(chunks).toString('utf8'));
    });
    const { pipe } = renderToPipeableStream(
      <StaticRouter location={path}>
        <AppRoutes />
      </StaticRouter>,
      {
        onAllReady() {
          pipe(sink);
        },
        onShellError(error) {
          clearTimeout(timer);
          fail(error);
        },
        // Any error here means part of the page fell back to client rendering,
        // which is the failure this step exists to catch. Fail loudly.
        onError(error) {
          clearTimeout(timer);
          fail(error);
        },
      },
    );
  });
}
