// Owners, editable where they are shown. A name you can read but cannot change
// is a claim you cannot correct, which is worse than no name at all: the whole
// point of writing owners onto his board was that the board could be trusted.
//
// One component for the drawer, the project page and the goal page, so the
// three cannot drift apart in wording or behaviour. It owns nothing itself:
// each surface passes its own write, because a task patch, a project patch and
// a goal commit are three different calls.
import { useState } from 'react';
import { Icon } from '../../components/icons.js';
import { Select } from '../../components/ui/Select.js';
import { OWNER_KINDS, addOwner, removeOwner } from '../../domain.mjs';

export interface Owner {
  kind: 'person' | 'agent';
  name: string;
}

interface OwnersEditorProps {
  /** This entity's own owners. Empty or null means it inherits. */
  owners: Owner[] | null | undefined;
  /** What covers it when it has none of its own. Read-only here. */
  inherited?: Owner[];
  /** Where the inherited names come from, in the drawer's words. */
  inheritedFrom?: string | null;
  /** Where it would fall back to if its own owners were removed. */
  fallbackFrom?: string | null;
  /** `null` clears the entity's own owners so it inherits again. */
  onChange: (next: Owner[] | null) => void;
  label?: string;
  emptyNote?: string;
  /** What this control changes beyond this one thing, said before he clicks. */
  note?: string;
  disabled?: boolean;
}

const REASON_TEXT: Record<string, string> = {
  empty: 'Type a name first.',
  duplicate: 'That name is already an owner.',
  full: 'Eight owners is the limit for one thing.',
};

export function OwnersEditor({ owners, inherited = [], inheritedFrom = null, fallbackFrom = null, onChange, label = 'OWNED BY', emptyNote, note, disabled = false }: OwnersEditorProps) {
  const own = owners ?? [];
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'person' | 'agent'>('person');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const result = addOwner(own, { kind, name });
    if (!result.ok) {
      setError(REASON_TEXT[result.reason ?? 'empty'] ?? 'That name cannot be added.');
      return;
    }
    setError(null);
    setName('');
    onChange(result.owners as Owner[]);
  };

  const shown = own.length ? own : inherited;
  return (
    <div className="owners-row owners-editor">
      <span className="eyebrow">{label}</span>
      {shown.length ? (
        <span className={`owner-chips${own.length ? '' : ' is-inherited'}`}>
          {shown.map((o, i) => (
            <span key={`${o.kind}-${o.name}-${i}`} className={`owner-chip owner-${o.kind}`}>
              {o.name}
              <small>{o.kind === 'agent' ? 'agent' : 'person'}</small>
              {own.length && !disabled ? (
                <button
                  type="button"
                  className="owner-remove"
                  aria-label={`Remove ${o.name} as owner`}
                  title={`Remove ${o.name}`}
                  onClick={() => onChange(removeOwner(own, o) as Owner[] | null)}
                >
                  <Icon name="x" size={11} />
                </button>
              ) : null}
            </span>
          ))}
        </span>
      ) : (
        <span className="muted owners-none">
          {emptyNote ?? 'Nobody is named yet. Owners set on the project cover everything in it.'}
        </span>
      )}
      {!own.length && inheritedFrom ? <span className="ownership-turn muted">{`inherited ${inheritedFrom}`}</span> : null}
      {disabled ? null : (
        <span className="owner-add">
          <input
            type="text"
            className="owner-add-name"
            value={name}
            placeholder="Type a name"
            aria-label="Add an owner"
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submit();
              }
            }}
          />
          <Select value={kind} onChange={(v) => setKind(v === 'agent' ? 'agent' : 'person')} options={OWNER_KINDS.map(([v, l]) => [v, l] as readonly [string, string])} aria-label="Owner kind" />
          <button type="button" className="button small owner-add-button" onClick={submit}>
            Add owner
          </button>
        </span>
      )}
      {error ? (
        <span role="alert" className="error-text owner-error">
          {error}
        </span>
      ) : null}
      {/* Removing the last name does not leave a blank: the entity inherits
          again and a different name appears on its card. Said before he clicks,
          because a button that swaps one name for another reads as broken. */}
      {own.length === 1 ? (
        <span className="owner-hint muted">
          {(fallbackFrom ?? inheritedFrom)
            ? `Remove the last one and this goes back to its owners ${fallbackFrom ?? inheritedFrom}.`
            : 'Remove the last one and this has no owner again.'}
        </span>
      ) : null}
      {note ? <span className="owner-hint muted">{note}</span> : null}
    </div>
  );
}
