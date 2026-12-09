// All dialogs (Slice 7). Same DOM as the class's `modal()`: one overlay,
// scrim, focus/close behaviour owned by the provider (`openModal` focuses
// the first field, or Cancel for the delete confirmation). The capture
// Status select still clears "Capture into Inbox" on change, as the class
// did (the F-09 contradiction is Slice 17's rebuild, not this slice's).
import { COLORS, STATUSES, matchTask, removeSection, safeUrl, uid } from '../domain.mjs';
import type { Status } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { Button, Field, SelectInput, TextArea, TextInput } from './controls.js';
import { pretty } from './format.js';

export function Modals() {
  const { modal, modalPatch, closeModal, createTask, createProject, confirmDelete, commit, patchTask, patchProject, navigateTo, openDetail, data } =
    useAxis();
  if (!modal) return null;
  const m = modal;
  const set = modalPatch;

  let title = '';
  let body: React.ReactNode = null;
  let action: (() => void) | null = null;
  let submit = 'Save';

  switch (m.type) {
    case 'capture':
      title = 'Capture a task';
      submit = 'Create task';
      body = (
        <div>
          <Field label="Task title">
            <TextInput value={m.title ?? ''} onChange={(v) => set({ title: v })} placeholder="What needs doing?" required autoFocus />
          </Field>
          <Field label="Project">
            <SelectInput
              value={m.projectId || ''}
              onChange={(v) => set({ projectId: v || null, sectionId: null })}
              options={[
                ['', 'Personal'],
                ...data.projects.filter((p) => p.status !== 'archived').map((p) => [p.id, p.name] as readonly [string, string]),
              ]}
            />
          </Field>
          <Field label="Status">
            <SelectInput value={m.status ?? 'todo'} onChange={(v) => set({ status: v as Status, inbox: false })} options={STATUSES} />
          </Field>
          <label className="check-row">
            <input type="checkbox" checked={m.inbox ?? true} onChange={(e) => set({ inbox: e.target.checked })} />
            Capture into Inbox
          </label>
        </div>
      );
      action = createTask;
      break;
    case 'project':
    case 'editProject':
      title = m.type === 'project' ? 'Create a project' : 'Edit project';
      submit = m.type === 'project' ? 'Create project' : 'Save changes';
      body = (
        <div>
          <Field label="Name">
            <TextInput value={m.name ?? ''} onChange={(v) => set({ name: v })} required placeholder="Project name" />
          </Field>
          <Field label="Description">
            <TextArea value={m.description || ''} onChange={(v) => set({ description: v })} rows={2} />
          </Field>
          {m.type === 'editProject' ? (
            <Field label="Objective">
              <TextArea value={m.objective || ''} onChange={(v) => set({ objective: v })} rows={2} />
            </Field>
          ) : null}
          {m.type === 'editProject' ? (
            <Field label="Target date">
              <TextInput value={m.target || ''} onChange={(v) => set({ target: v })} type="date" />
            </Field>
          ) : null}
          <Field label="Accent">
            <SelectInput value={m.color ?? 'mint'} onChange={(v) => set({ color: v as typeof m.color })} options={COLORS.map((c) => [c, pretty(c)] as readonly [string, string])} />
          </Field>
        </div>
      );
      action =
        m.type === 'project'
          ? createProject
          : () => {
              if (!m.name?.trim()) return;
              patchProject(
                m.id as string,
                { name: m.name.trim(), description: m.description || '', objective: m.objective || '', target: m.target || '', color: m.color || 'mint' },
                'Project updated',
              );
              closeModal();
            };
      break;
    case 'section':
      title = m.id ? 'Rename section' : 'New section';
      body = (
        <Field label="Section name">
          <TextInput value={m.name ?? ''} onChange={(v) => set({ name: v })} required />
        </Field>
      );
      action = () => {
        if (!m.name?.trim()) return;
        const p = data.projects.find((x) => x.id === m.projectId);
        if (!p) return;
        patchProject(
          p.id,
          {
            sections: m.id
              ? p.sections.map((x) => (x.id === m.id ? { ...x, name: (m.name as string).trim() } : x))
              : [...p.sections, { id: uid(), name: (m.name as string).trim() }],
          },
          'Section saved',
        );
        closeModal();
      };
      break;
    case 'section-remove':
      title = `Remove section "${m.name}"?`;
      submit = 'Remove section';
      body = <p className="muted">Its tasks stay in the project and move to Unsectioned. This cannot be undone except with Undo right after.</p>;
      action = () => {
        const out = removeSection(data, m.projectId as string, m.id as string);
        commit(out, 'Section removed, tasks moved to Unsectioned', true);
        closeModal();
      };
      break;
    case 'link':
      title = 'Add resource';
      body = (
        <div>
          <Field label="Name">
            <TextInput value={m.title ?? ''} onChange={(v) => set({ title: v })} required />
          </Field>
          <Field label="URL">
            <TextInput value={m.url ?? ''} onChange={(v) => set({ url: v })} type="url" required placeholder="https://…" />
          </Field>
          {m.url && !safeUrl(m.url) ? <p className="error-text">Use a valid HTTP or HTTPS URL.</p> : null}
        </div>
      );
      action = () => {
        const url = safeUrl(m.url ?? '');
        if (!url || !m.title?.trim()) return;
        const item = { id: uid(), title: m.title.trim(), url };
        if (m.owner === 'task') {
          const obj = data.tasks.find((t) => t.id === m.id);
          if (!obj) return;
          patchTask(m.id as string, { links: [...obj.links, item] }, 'Resource added');
        } else {
          const obj = data.projects.find((p) => p.id === m.id);
          if (!obj) return;
          patchProject(m.id as string, { links: [...obj.links, item] }, 'Resource added');
        }
        closeModal();
      };
      break;
    case 'replace':
      title = m.label ?? '';
      submit = 'Replace workspace';
      body = <p className="muted">Export your existing data first if you want to keep it. This replaces the current workspace.</p>;
      action = () => {
        if (!m.data) return;
        commit(m.data, 'Workspace replaced', true);
        closeModal();
      };
      break;
    case 'search': {
      title = 'Search workspace';
      const q = m.query || '';
      const items = data.tasks.filter((t) => !t.archivedAt && matchTask(t, q, data.projects)).slice(0, 12);
      const ps = data.projects.filter((p) => p.status !== 'archived' && p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 5);
      body = (
        <div>
          <TextInput value={q} onChange={(v) => set({ query: v })} placeholder="Find a task or project…" aria-label="Search query" autoFocus />
          <div className="search-results">
            {ps.map((p) => (
              <Button
                key={p.id}
                className="search-result"
                icon="folder"
                onClick={() => {
                  closeModal();
                  navigateTo(`/projects/${p.id}`);
                }}
              >
                {p.name}
              </Button>
            ))}
            {items.map((t) => (
              <Button
                key={t.id}
                className="search-result"
                icon="check"
                onClick={() => {
                  closeModal();
                  openDetail(t.id);
                }}
              >
                {t.title}
              </Button>
            ))}
            {!items.length && !ps.length ? <p className="muted">No matches.</p> : null}
          </div>
        </div>
      );
      break;
    }
    case 'confirm-delete':
      title = `Delete "${m.name}"?`;
      submit = m.kind === 'task' ? 'Delete task' : 'Delete project';
      body = (
        <div>
          <p id="confirm-delete-desc" className="muted">
            {`This can't be undone. ${m.detail} It is restorable only from a backup.`}
          </p>
        </div>
      );
      action = confirmDelete;
      break;
  }

  return (
    <div className="modal-layer">
      <button className="scrim" tabIndex={-1} onClick={closeModal} aria-label="Close dialog" />
      <section
        className="modal"
        role={m.type === 'confirm-delete' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={title}
        {...(m.type === 'confirm-delete' ? { 'aria-describedby': 'confirm-delete-desc' } : {})}
      >
        <div className="modal-header">
          <h2>{title}</h2>
          <Button className="icon-button" icon="x" ariaLabel="Close dialog" onClick={closeModal} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (action) action();
          }}
        >
          {body}
          {action ? (
            <div className="modal-footer">
              <Button className={m.type === 'confirm-delete' ? 'button cancel-btn' : 'button'} onClick={closeModal}>
                Cancel
              </Button>
              <button type="submit" className={m.type === 'confirm-delete' ? 'button danger' : 'button primary'}>
                {submit}
              </button>
            </div>
          ) : null}
        </form>
      </section>
    </div>
  );
}
