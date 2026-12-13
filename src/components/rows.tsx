// Shared rows (Slice 7): the link row and the empty state, used by the
// project page and the task drawer (links) and by inbox/archive/focus
// (empty states). Same DOM as the class's `linkRow`/`empty` methods.
import type { ReactNode } from 'react';
import { safeUrl } from '../domain.mjs';
import type { Resource } from '../schema.js';
import { StateFigure, type StateFigureName } from './StateFigure.js';
import { Icon } from './icons.js';
import { Button } from './ui/index.js';

export function LinkRow({ link, onRemove }: { link: Resource; onRemove?: () => void }) {
  const url = safeUrl(link.url);
  return (
    <div className="link-row">
      <Icon name="link" />
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          <strong>{link.title}</strong>
          <small>{url}</small>
        </a>
      ) : (
        <span>{link.title}</span>
      )}
      {url ? <Icon name="external" size={14} /> : null}
      {onRemove ? <Button className="icon-button" icon="x" ariaLabel={`Remove ${link.title}`} onClick={onRemove} /> : null}
    </div>
  );
}

export function EmptyState({ title, sub, action, figure }: { title: string; sub: string; action: ReactNode; figure?: StateFigureName }) {
  return (
    <div className="empty-state">
      {figure ? <StateFigure name={figure}/> : null}
      <h2>{title}</h2>
      <p>{sub}</p>
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  );
}

// Page title (Slice 7): the class's `title(k, title, sub, actions)` method.
// D-131: the numbered eyebrow ("01 / EXECUTION") is gone. It restated the page
// title one line above it and the number carried nothing a person could act on,
// so the title and one line of context are the whole heading now. `k` stays in
// the signature so call sites keep compiling; nothing renders it.
export function PageTitle({ title, sub, actions, headingId }: { k?: string; title: string; sub: string; actions?: ReactNode; headingId?: string }) {
  return (
    <div className="page-title">
      <div>
        <h1 id={headingId} tabIndex={headingId ? -1 : undefined}>{title}</h1>
        <p className="subtitle">{sub}</p>
      </div>
      {actions ? <div className="page-actions">{actions}</div> : null}
    </div>
  );
}
