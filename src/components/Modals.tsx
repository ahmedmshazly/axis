// All dialogs (Slice 8). Same nine dialog types as Slice 7, now rendered
// through the Axis `Dialog` wrapper over Radix (D-26): Radix owns the
// focus trap, Esc, outside-dismiss and focus restore; the hand-rolled
// scrim button + `role="dialog"` section are retired (the `.modal-layer`
// div and `.modal` styles are kept, so the visuals do not change).
// The search modal is rebuilt as the hand-built command palette (§3.12).
// G-18: the capture Status field is now labelled "Task status" (the
// project-page context select is "Project status") so no view has two
// controls named "Status".
import { Suspense, lazy } from 'react';
import { COLORS, STATUSES, emptyWorkspace, matchTask, quadrant, removeSection, safeUrl, uid } from '../domain.mjs';
import type { Status } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { Button, Dialog, Field, Select, TextArea, TextInput } from './ui/index.js';
import { dateLabel, labelQ, pretty } from './format.js';

const CommandPalette = lazy(() => import('./ui/CommandPalette.js').then((m) => ({ default: m.CommandPalette })));

export function Modals() {
  const { modal, modalPatch, closeModal, createTask, createProject, confirmDelete, commit, patchTask, patchProject, navigateTo, openDetail, openCapture, toggleTheme, data } =
    useAxis();
  if (!modal) return null;
  const m = modal;
  const set = modalPatch;

  let title = '';
  let body: React.ReactNode = null;
  let action: (() => void) | null = null;
  let submit = 'Save';
  let submitDisabled = false;

  switch (m.type) {
    case 'capture':
      title = 'Capture a task';
      submit = 'Create task';
      body = (
        <div>
          <Field label="Task title">
            <TextInput value={m.title ?? ''} onChange={(v) => set({ title: v })} placeholder="What needs doing?" required />
          </Field>
          <Field label="Project">
            <Select
              value={m.projectId || ''}
              onChange={(v) => set({ projectId: v || null, sectionId: null })}
              options={[
                ['', 'Personal'],
                ...data.projects.filter((p) => p.status !== 'archived').map((p) => [p.id, p.name] as readonly [string, string]),
              ]}
            />
          </Field>
          <Field label="Task status">
            <Select value={m.status ?? 'todo'} onChange={(v) => set({ status: v as Status, inbox: false })} options={STATUSES} />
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
            <Select value={m.color ?? 'mint'} onChange={(v) => set({ color: v as typeof m.color })} options={COLORS.map((c) => [c, pretty(c)] as readonly [string, string])} />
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
      body = (
        <Suspense fallback={null}>
          <CommandPalette
            actions={[
              {
                id: 'new-task',
                label: 'New task',
                run: () => {
                  closeModal();
                  openCapture();
                },
              },
              {
                id: 'toggle-theme',
                label: 'Toggle theme',
                run: () => {
                  closeModal();
                  toggleTheme();
                },
              },
              ...(
                [
                  ['board', 'Go to Board', '/board'],
                  ['inbox', 'Go to Inbox', '/inbox'],
                  ['focus', 'Go to Focus', '/focus'],
                  ['projects', 'Go to Projects', '/projects'],
                  ['archive', 'Go to Archive', '/archive'],
                  ['settings', 'Go to Settings', '/settings'],
                ] as Array<[string, string, string]>
              ).map(([id, label, path]) => ({
                id,
                label,
                run: () => {
                  closeModal();
                  navigateTo(path);
                },
              })),
            ]}
            tasks={data.tasks
              .filter((t) => !t.archivedAt)
              .map((t) => {
                // Same searchable fields as `matchTask` in the domain
                // (title, description, project fields, section, link
                // titles/URLs, checklist titles).
                const p = data.projects.find((x) => x.id === t.projectId);
                const section = p?.sections.find((s) => s.id === t.sectionId);
                const q = quadrant(t);
                return {
                  id: t.id,
                  title: t.title,
                  haystack: [
                    t.description,
                    p?.name,
                    p?.description,
                    p?.objective,
                    p?.notes,
                    section?.name,
                    ...t.links.map((l) => l.title),
                    ...t.links.map((l) => l.url),
                    ...t.checklist.map((c) => c.title),
                  ]
                    .filter(Boolean)
                    .join(' '),
                  // §3.12 Axis variant: results show the task's project +
                  // priority pill + due date.
                  meta: p?.name,
                  priority: q === 'none' ? undefined : { code: q, label: `${q.toUpperCase()} · ${labelQ(q) ?? ''}` },
                  due: t.due ? dateLabel(t.due) : undefined,
                };
              })}
            projects={data.projects.filter((p) => p.status !== 'archived').map((p) => ({ id: p.id, name: p.name }))}
            onSelectTask={(id) => {
              closeModal();
              openDetail(id);
            }}
            onSelectProject={(id) => {
              closeModal();
              navigateTo(`/projects/${id}`);
            }}
            onCreateTask={(title) => {
              // §3.12 no-results state: Enter creates the task with the
              // query as its title (Inbox, Backlog — the capture default).
              closeModal();
              openCapture('todo', null, null, true, title);
            }}
            onClose={closeModal}
          />
        </Suspense>
      );
      break;
    }
    case 'confirm-clear-demo':
      // Slice 14, §3.29: Clear demo data is a most-destructive action, so
      // the confirmation names the consequence AND requires the explicit
      // "I understand" acknowledgement before the verb-labelled confirm
      // enables. Initial focus is Cancel (Dialog `alert` + `initialFocus`).
      title = 'Clear demo data?';
      submit = 'Clear demo data';
      submitDisabled = !m.acknowledged;
      body = (
        <div>
          <p id="confirm-clear-desc" className="muted">
            This permanently deletes every task and project in this workspace. This can&apos;t be undone. It is restorable only from a backup — export
            your data first if you want to keep it.
          </p>
          <label className="check-row">
            <input type="checkbox" checked={m.acknowledged ?? false} onChange={(e) => set({ acknowledged: e.target.checked })} />I understand this
            can&apos;t be undone
          </label>
        </div>
      );
      action = () => {
        if (!m.acknowledged) return;
        commit(emptyWorkspace(), 'Demo data cleared');
        closeModal();
      };
      break;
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

  const isConfirm = m.type === 'confirm-delete' || m.type === 'confirm-clear-demo';
  const confirmDescId = m.type === 'confirm-clear-demo' ? 'confirm-clear-desc' : 'confirm-delete-desc';
  return (
    <Dialog
      title={title}
      alert={isConfirm}
      describedBy={isConfirm ? confirmDescId : undefined}
      initialFocus={isConfirm ? 'cancel' : 'first-field'}
      onClose={closeModal}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (action) action();
        }}
      >
        {body}
        {action ? (
          <div className="modal-footer">
            <Button className={isConfirm ? 'button cancel-btn' : 'button'} onClick={closeModal}>
              Cancel
            </Button>
            <button type="submit" className={isConfirm ? 'button danger' : 'button primary'} disabled={submitDisabled}>
              {submit}
            </button>
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}
