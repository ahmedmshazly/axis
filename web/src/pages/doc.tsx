// DocPage: renders one markdown file from web/src/content as a page.
//
// The sections are numbered automatically in the order they appear, which is
// what gives the site its spine: a hairline, a numeral in the margin, and the
// heading. Pages stay thin files because the words live in the content folder.
import type { ReactNode } from 'react';
import { EdPage } from './ed.js';
import { APP_URL } from '../brand.js';
import { parseDoc, inline, type Block } from '../md.js';
import { markSrc } from './section-mark.js';

function resolveHref(href: string) {
  return href === 'APP_URL' ? APP_URL : href;
}

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case 'h3':
            return (
              <h3 className="ed-h3" key={idx}>
                {inline(b.text, `h3-${idx}`)}
              </h3>
            );
          case 'p':
            return <p key={idx}>{inline(b.text, `p-${idx}`)}</p>;
          case 'ul':
            return (
              <ul key={idx}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `ul-${idx}-${j}`)}</li>
                ))}
              </ul>
            );
          case 'ol':
            return (
              <ol key={idx}>
                {b.items.map((it, j) => (
                  <li key={j}>{inline(it, `ol-${idx}-${j}`)}</li>
                ))}
              </ol>
            );
          case 'table':
            return (
              <div className="ed-table-wrap" key={idx}>
                <table className="ed-table">
                  <thead>
                    <tr>
                      {b.head.map((h, j) => (
                        <th scope="col" key={j}>
                          {inline(h, `th-${idx}-${j}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {b.rows.map((row, j) => (
                      <tr key={j}>
                        {row.map((cell, k) =>
                          k === 0 ? (
                            <th scope="row" key={k}>
                              {inline(cell, `rh-${idx}-${j}-${k}`)}
                            </th>
                          ) : (
                            <td key={k}>{inline(cell, `td-${idx}-${j}-${k}`)}</td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case 'quote':
            return (
              <blockquote className="ed-quote" key={idx}>
                <p>{inline(b.text, `q-${idx}`)}</p>
              </blockquote>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

export function DocPage({ raw, eyebrow }: { raw: string; eyebrow?: string }) {
  const { meta, blocks } = parseDoc(raw);
  const actions = blocks.find((b) => b.kind === 'actions') as
    | { kind: 'actions'; items: Array<{ label: string; href: string | null; external: boolean }> }
    | undefined;

  const body = blocks.filter((b) => b.kind !== 'actions');
  const firstP = body.findIndex((b) => b.kind === 'p');
  const lede = firstP >= 0 ? (body[firstP] as { kind: 'p'; text: string }) : null;
  const rest = firstP >= 0 ? [...body.slice(0, firstP), ...body.slice(firstP + 1)] : body;

  // Group the remaining blocks into numbered sections, each starting at an h2.
  const sections: Array<{ heading: string | null; blocks: Block[] }> = [];
  for (const b of rest) {
    if (b.kind === 'h2') sections.push({ heading: b.text, blocks: [] });
    else if (sections.length === 0) sections.push({ heading: null, blocks: [b] });
    else sections[sections.length - 1].blocks.push(b);
  }

  let counter = 0;
  return (
    <EdPage
      title={meta.title ?? 'Axis'}
      description={meta.description ?? ''}
      eyebrow={eyebrow ?? meta.title ?? ''}
      heading={meta.h1 ?? meta.title ?? ''}
      lede={lede ? inline(lede.text, 'lede') : undefined}
    >
      {sections.map((s, i) => {
        if (s.heading === null) {
          return (
            <div className="ed-wrap" key={i}>
              <div className="ed-body ed-lede-body">
                <Blocks blocks={s.blocks} />
              </div>
            </div>
          );
        }
        counter += 1;
        return (
          <section className="ed-section" key={i}>
            <div className="ed-wrap">
              <div className="ed-section-head">
                <p className="ed-num">
                  <img className="ed-mark" src={markSrc(s.heading)} alt="" width={22} height={22} aria-hidden="true" />
                  {String(counter).padStart(2, '0')}
                </p>
                <div className="ed-section-body">
                  <h2 className="ed-h2">{inline(s.heading, `h2-${i}`)}</h2>
                  <div className="ed-body">
                    <Blocks blocks={s.blocks} />
                  </div>
                </div>
              </div>
            </div>
          </section>
        );
      })}

      {actions && actions.items.length ? (
        <section className="ed-close">
          <div className="ed-wrap">
            <div className="ed-actions">
              {actions.items.map((a, i) =>
                a.href ? (
                  a.external ? (
                    <a
                      key={i}
                      className={i === 0 ? 'ed-button ed-button--solid' : 'ed-text-link'}
                      href={resolveHref(a.href)}
                      rel="noreferrer"
                    >
                      {a.label}
                    </a>
                  ) : (
                    <a key={i} className={i === 0 ? 'ed-button ed-button--solid' : 'ed-text-link'} href={resolveHref(a.href)}>
                      {a.label}
                    </a>
                  )
                ) : null,
              )}
            </div>
          </div>
        </section>
      ) : null}
    </EdPage>
  );
}
