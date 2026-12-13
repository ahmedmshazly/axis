// Admin audit log (Phase 6, Slice B, D-105). Newest first, paginated
// by the server's opaque cursor — the same cursor-stack pattern as the
// users list. Every entry shows the plain-language action, the raw
// action code (nothing hidden behind a label), who acted, on whom, when,
// and the server's detail sentence. The log is append-only: no edit or
// delete control exists here, or on the server.
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/index.js';
import type { AdminApi, AdminAuditEntry } from '../../schema.js';
import { auditActionLabel, formatDateTime } from './admin-format.js';

export function AdminAuditLog({ adminApi }: { adminApi: AdminApi }) {
  const [pages, setPages] = useState<{ entries: AdminAuditEntry[]; nextCursor: string | null }[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPage = async (cursor: string | null, index: number) => {
    setLoading(true);
    setError(null);
    try {
      const page = await adminApi.listAudit({ limit: 50, cursor });
      setPages((prev) => {
        const next = prev.slice(0, index);
        next[index] = page;
        return next;
      });
      setPageIndex(index);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Could not load the audit log.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPage(null, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminApi]);

  const current = pages[pageIndex];
  const entries = current?.entries ?? [];

  return (
    <section className="settings-panel" aria-labelledby="admin-audit-h">
      <h2 id="admin-audit-h">Audit log</h2>
      <p className="muted">
        Newest first. Every account event and admin action is recorded here. Entries are append-only and cannot be edited or deleted.
      </p>
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {error && <Button disabled={loading} onClick={() => void loadPage(pageIndex === 0 ? null : pages[pageIndex - 1]?.nextCursor ?? null, pageIndex)}>Retry audit log</Button>}
      {loading && !current ? (
        <p className="muted">Loading the audit log…</p>
      ) : error && !current ? null : entries.length === 0 ? (
        <p className="muted">No audit entries yet.</p>
      ) : (
        <>
          <ul className="admin-audit-list">
            {entries.map((e) => (
              <li key={e.id ?? `${e.at}-${e.action}-${e.actorUid}`}>
                <span className="admin-audit-action">{auditActionLabel(e.action)}</span>{' '}
                <span className="muted">
                  {e.action} · {formatDateTime(e.at)}
                </span>
                <span className="admin-audit-detail">{e.detail}</span>
                <span className="muted">
                  {e.actorEmail ?? e.actorUid}
                  {e.targetEmail || e.targetUid ? ` → ${e.targetEmail ?? e.targetUid}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <div className="button-row">
            <Button disabled={pageIndex === 0 || loading} onClick={() => setPageIndex(pageIndex - 1)}>
              Previous page
            </Button>
            <Button disabled={!current?.nextCursor || loading} onClick={() => void loadPage(current?.nextCursor ?? null, pageIndex + 1)}>
              {loading ? 'Please wait…' : 'Next page'}
            </Button>
          </div>
          <p className="muted">Page {pageIndex + 1}.</p>
        </>
      )}
    </section>
  );
}
