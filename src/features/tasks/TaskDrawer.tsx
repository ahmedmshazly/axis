// Task drawer (Slice 7). Same DOM as the class's `drawer()`: editable
// title, field grid, priority note, description, checklist (with the
// Slice 1 `namedItem` fix), resources, pin, footer actions.
import { STATUSES, addChecklistItem, quadrant, stamp } from '../../domain.mjs';
import type { Recurrence, Status } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, Field, SelectInput, TextInput } from '../../components/controls.js';
import { LinkRow } from '../../components/rows.js';
import { boolOpts, boolVal, labelQ, parseBool } from '../../components/format.js';

export function TaskDrawer() {
  const { data, detail, closeDetail, patchTask, move, askDelete, openModal } = useAxis();
  const t = data.tasks.find((x) => x.id === detail);
  if (!t) return null;
  const p = data.projects.find((x) => x.id === t.projectId);
  const patch = (v: Partial<typeof t>, m?: string) => patchTask(t.id, v, m);

  return (
    <div className="drawer-layer">
      <button className="scrim" tabIndex={-1} onClick={closeDetail} aria-label="Close task details" />
      <div className="drawer" role="dialog" aria-modal="true" aria-label="Task details">
        <div className="drawer-header">
          <span className="eyebrow">TASK DETAILS</span>
          <Button className="icon-button drawer-close" icon="x" ariaLabel="Close task details" onClick={closeDetail} />
        </div>
        <div className="drawer-body">
          <textarea
            key={t.id + 'title'}
            className="drawer-title"
            defaultValue={t.title}
            rows={2}
            dir="auto"
            aria-label="Task title"
            onBlur={(e) => {
              const value = e.target.value.trim();
              if (value && value !== t.title) patch({ title: value });
              else if (!value) e.target.value = t.title;
            }}
          />
          <div className="drawer-fields">
            <Field label="Status">
              <SelectInput value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} />
            </Field>
            <Field label="Project">
              <SelectInput
                value={t.projectId || ''}
                onChange={(v) => patch({ projectId: v || null, sectionId: null })}
                options={[
                  ['', 'Personal'],
                  ...data.projects.filter((x) => x.status !== 'archived').map((x) => [x.id, x.name] as readonly [string, string]),
                ]}
              />
            </Field>
            {p ? (
              <Field label="Section">
                <SelectInput
                  value={t.sectionId || ''}
                  onChange={(v) => patch({ sectionId: v || null })}
                  options={[
                    ['', 'Unsectioned'],
                    ...p.sections.map((x) => [x.id, x.name] as readonly [string, string]),
                  ]}
                />
              </Field>
            ) : null}
            <Field label="Importance">
              <SelectInput value={boolVal(t.important)} onChange={(v) => patch({ important: parseBool(v) })} options={boolOpts} />
            </Field>
            <Field label="Urgency">
              <SelectInput value={boolVal(t.urgent)} onChange={(v) => patch({ urgent: parseBool(v) })} options={boolOpts} />
            </Field>
            <Field label="Due date">
              <TextInput value={t.due} onChange={(v) => patch({ due: v })} type="date" />
            </Field>
            <Field label="Scheduled">
              <TextInput value={t.scheduled} onChange={(v) => patch({ scheduled: v })} type="date" />
            </Field>
            <Field label="Repeats">
              <SelectInput
                value={t.recurrence?.freq || ''}
                onChange={(v) =>
                  patch({ recurrence: v ? { freq: v as Recurrence['freq'], interval: t.recurrence?.interval || 1 } : null })
                }
                options={[
                  ['', 'Never'],
                  ['daily', 'Daily'],
                  ['weekly', 'Weekly'],
                  ['monthly', 'Monthly'],
                ]}
              />
            </Field>
            {t.recurrence ? (
              <Field label="Repeat every">
                <TextInput
                  value={String(t.recurrence.interval)}
                  onChange={(v) => {
                    const n = Math.max(1, Math.min(365, parseInt(v, 10) || 1));
                    if (n !== t.recurrence?.interval) patch({ recurrence: t.recurrence ? { ...t.recurrence, interval: n } : null });
                  }}
                  type="number"
                  min="1"
                  max="365"
                />
              </Field>
            ) : null}
          </div>
          <div className="drawer-priority">
            <span className={`priority-pill ${quadrant(t)}`}>{labelQ(quadrant(t))}</span>
            <span className="muted">Priority is independent of status.</span>
          </div>
          <Field label="Description">
            <textarea
              key={t.id + 'desc'}
              defaultValue={t.description}
              rows={4}
              placeholder="Add context…"
              onBlur={(e) => {
                if (e.target.value !== t.description) patch({ description: e.target.value });
              }}
            />
          </Field>
          {t.status === 'waiting' ? (
            <Field label="Waiting reason">
              <input defaultValue={t.waitingReason} onBlur={(e) => patch({ waitingReason: e.target.value })} placeholder="What are you waiting for?" />
            </Field>
          ) : null}
          <div className="section-line">
            <h3>Checklist</h3>
            <small>{`${t.checklist.filter((c) => c.done).length}/${t.checklist.length}`}</small>
          </div>
          {t.checklist.map((c) => (
            <div key={c.id} className="check-row">
              <label>
                <input
                  type="checkbox"
                  checked={c.done}
                  onChange={(e) => patch({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)) })}
                />
                <span className={c.done ? 'strike' : ''}>{c.title}</span>
              </label>
              <Button className="icon-button" icon="x" ariaLabel="Remove checklist item" onClick={() => patch({ checklist: t.checklist.filter((x) => x.id !== c.id) })} />
            </div>
          ))}
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget.elements.namedItem('item');
              if (!f || !('value' in f)) return;
              const input = f as unknown as HTMLInputElement;
              const next = addChecklistItem(t, input.value);
              if (next !== t.checklist) {
                patch({ checklist: next });
                input.value = '';
              }
            }}
          >
            <input name="item" placeholder="Add checklist item" aria-label="Checklist item" />
            <button className="button" type="submit">
              <Icon name="plus" />
              Add
            </button>
          </form>
          <div className="section-line">
            <h3>Resources</h3>
            <Button className="text-button" icon="plus" onClick={() => openModal({ type: 'link', owner: 'task', id: t.id, title: '', url: '' })}>
              Add link
            </Button>
          </div>
          {t.links.map((l) => (
            <LinkRow key={l.id} link={l} onRemove={() => patch({ links: t.links.filter((x) => x.id !== l.id) })} />
          ))}
          <label className="check-row">
            <input type="checkbox" checked={t.pinned} onChange={(e) => patch({ pinned: e.target.checked })} />
            Pin to focus
          </label>
          {t.inbox ? (
            <Button className="button primary" onClick={() => move(t.id, 'todo')}>
              Move to board
            </Button>
          ) : null}
        </div>
        <div className="drawer-footer">
          <Button className="button primary" icon="check" onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}>
            {t.status === 'done' ? 'Reopen' : 'Complete'}
          </Button>
          <Button
            className="button"
            icon="archive"
            onClick={() => {
              patch({ archivedAt: stamp() }, 'Task archived');
              closeDetail();
            }}
          >
            Archive
          </Button>
          <Button className="button danger" onClick={() => askDelete('task', t.id)}>
            Delete
          </Button>
        </div>
      </div>
    </div>
  );
}
