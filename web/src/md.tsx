// A small renderer for the copy lane's markdown.
//
// web/src/content/*.md is the single source of the site's words: one file per
// page, with frontmatter for the route, title and description. Pages import
// the file as raw text and render it here, so a copy revision is a file swap
// and never a second copy of the same sentence in TSX.
//
// It handles the subset the content actually uses: frontmatter, ## and ###
// headings, paragraphs, ordered and unordered lists, tables, blockquotes,
// bold, italic, inline code, links, bare URLs, and an Actions list that turns
// into real buttons. HTML comments are stripped before anything renders, so
// an editorial note in a source file can never reach a page.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export type DocMeta = {
  route?: string;
  title?: string;
  description?: string;
  h1?: string;
};

export type Block =
  | { kind: 'h2'; text: string }
  | { kind: 'h3'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] }
  | { kind: 'quote'; text: string }
  | { kind: 'actions'; items: Array<{ label: string; href: string | null; external: boolean }> };

const stripComments = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '');

export function parseDoc(raw: string): { meta: DocMeta; blocks: Block[] } {
  const text = stripComments(raw).replace(/\r\n/g, '\n');
  const meta: DocMeta = {};
  let body = text;
  const fm = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    body = text.slice(fm[0].length);
    for (const line of fm[1].split('\n')) {
      const m = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
      if (m) (meta as Record<string, string>)[m[1]] = m[2].trim();
    }
  }

  const blocks: Block[] = [];
  const lines = body.split('\n');
  let i = 0;
  let inActions = false;

  while (i < lines.length) {
    const line = lines[i];
    const t = line.trim();

    if (!t) {
      i += 1;
      continue;
    }

    if (t.startsWith('### ')) {
      blocks.push({ kind: 'h3', text: t.slice(4).trim() });
      inActions = false;
      i += 1;
      continue;
    }

    if (t.startsWith('## ')) {
      const heading = t.slice(3).trim();
      inActions = /^actions$/i.test(heading);
      if (!inActions) blocks.push({ kind: 'h2', text: heading });
      i += 1;
      continue;
    }

    // Table: a header row, a divider row, then body rows.
    if (t.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
      const cells = (row: string) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const head = cells(t);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(cells(lines[i].trim()));
        i += 1;
      }
      blocks.push({ kind: 'table', head, rows });
      continue;
    }

    if (/^[-*]\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      if (inActions) {
        blocks.push({ kind: 'actions', items: items.map(parseAction) });
      } else {
        blocks.push({ kind: 'ul', items });
      }
      continue;
    }

    if (/^\d+\.\s+/.test(t)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ kind: 'ol', items });
      continue;
    }

    if (t.startsWith('> ')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        buf.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push({ kind: 'quote', text: buf.join(' ') });
      continue;
    }

    // Paragraph: gather until a blank line or the start of another block.
    const buf: string[] = [t];
    i += 1;
    while (i < lines.length) {
      const n = lines[i].trim();
      if (!n || n.startsWith('#') || /^[-*]\s+/.test(n) || /^\d+\.\s+/.test(n) || n.startsWith('|') || n.startsWith('> ')) break;
      buf.push(n);
      i += 1;
    }
    blocks.push({ kind: 'p', text: buf.join(' ') });
  }

  return { meta, blocks };
}

// "Start free → app sign-up (APP_URL)" becomes a button pointing at the app.
// Anything whose target cannot be resolved to a real destination is dropped
// rather than rendered as a dead link.
function parseAction(raw: string): { label: string; href: string | null; external: boolean } {
  const [labelPart, targetPart = ''] = raw.split('→');
  const label = labelPart.trim().replace(/\*\*/g, '');
  const target = targetPart.trim();
  const backtick = target.match(/`([^`]+)`/);
  if (backtick) {
    const href = backtick[1];
    return { label, href, external: /^https?:/.test(href) };
  }
  const url = target.match(/(https?:\/\/[^\s)]+)/);
  if (url) return { label, href: url[1], external: true };
  const mail = target.match(/(mailto:[^\s)]+)/);
  if (mail) return { label, href: mail[1], external: true };
  if (/APP_URL/i.test(target)) return { label, href: 'APP_URL', external: true };
  return { label, href: null, external: false };
}

// Inline formatting: **bold**, *italic*, `code`, [text](href), bare URLs.
export function inline(text: string, keyBase = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*)|(`[^`]+`)|(\[[^\]]+\]\([^)]+\))|(https?:\/\/[^\s)]+)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const token = m[0];
    const key = `${keyBase}-${n++}`;
    if (token.startsWith('**')) {
      out.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`')) {
      out.push(
        <code key={key} className="ed-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const mm = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (mm) {
        const [, label, href] = mm;
        out.push(
          href.startsWith('/') ? (
            <Link key={key} to={href}>
              {label}
            </Link>
          ) : (
            <a key={key} href={href} rel="noreferrer">
              {label}
            </a>
          ),
        );
      }
    } else {
      out.push(
        <a key={key} href={token} rel="noreferrer">
          {token.replace(/^https?:\/\//, '')}
        </a>,
      );
    }
    last = m.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
