// All dialogs (Slice 8). Same nine dialog types as Slice 7, now rendered
// through the Axis `Dialog` wrapper over Radix (D-26): Radix owns the
// focus trap, Esc, outside-dismiss and focus restore; the hand-rolled
// scrim button + `role="dialog"` section are retired (the `.modal-layer`
// div and `.modal` styles are kept, so the visuals do not change).
// The search modal is rebuilt as the hand-built command palette (§3.12).
// G-18: the capture Status field is now labelled "Task status" (the
// project-page context select is "Project status") so no view has two
// controls named "Status".
// Slice 17 (F-09/G-15, F-13/G-04): the capture Status-vs-Inbox
// contradiction is resolved by the §3.7 rule (Inbox checked → Status
// forced to Backlog, disabled, helper text); every modal form validates
// inline via `Field` (`role="alert"` + `aria-invalid` +
// `aria-describedby`), keeps the user's input on a failed submit, and
// only closes when its save actually applied (`commit`/`patch*` return
// false while a cloud save is in flight — G-04).
import { Suspense, lazy, useEffect, useState } from 'react';
import { COLORS, STATUSES, emptyWorkspace, matchTask, quadrant, removeSection, safeUrl, uid } from '../domain.mjs';
import type { Status } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { Button, Dialog, Field, Select, TextArea, TextInput } from './ui/index.js';
import { dateLabel, labelQ, pretty } from './format.js';
import { validateTaskTitle } from '../features/tasks/validate-drawer.mjs';
import { validateLinkUrl, validateShortName } from '../features/forms/validate-forms.mjs';

const CommandPalette = lazy(() => import('./ui/CommandPalette.js').then((m) => ({ default: m.CommandPalette })));

export function Modals() {
  const { modal, modalPatch, closeModal, createTask, createProject, confirmDelete, commit, patchTask, patchProject, navigateTo, openDetail, openCapture, toggleTheme, data, dismissFirstRun } =
    useAxis();
  // Slice 17 (F-13/G-04): inline form errors, keyed by field ('title' |
  // 'name' | 'url'). Local to this component — the modal stays mounted
  // across opens, so the errors reset whenever a different modal opens.
  // A failed submit sets them and keeps the modal open; editing a field
  // clears its own entry.
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Phase 5 (D-84): plan-cap error from createTask/createProject — not a
  // field error, so it lives outside `errors` and renders as a `role=
  // "alert"` paragraph above the footer. The draft is kept (G-04).
  const [capError, setCapError] = useState<string | null>(null);
  useEffect(() => {
    setErrors({});
    setCapError(null);
  }, [modal?.type, modal?.id]);
  if (!modal) return null;
  const m = modal;
  const set = modalPatch;

  // Focus the first field that failed validation, after the error renders.
  const focusFirstInvalid = () => {
    window.setTimeout(() => {
      (document.querySelector('.modal [aria-invalid="true"]') as HTMLElement | null)?.focus?.();
    }, 0);
  };
  const clearError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  let title = '';
  let body: React.ReactNode = null;
  let action: (() => void) | null = null;
  let submit = 'Save';
  let submitDisabled = false;

  switch (m.type) {
    case 'capture': {
      title = 'Capture a task';
      submit = 'Create task';
      const inboxChecked = m.inbox ?? true;
      // Slice 17 (F-09/G-15, §3.7): an inbox task always starts in
      // Backlog — the rule is explicit, not hidden. While Inbox is
      // checked the Status field shows Backlog, disabled, with the helper
      // text; unchecking makes it editable again. `createTask` enforces
      // the same rule as a backstop.
      const statusValue = inboxChecked ? 'backlog' : (m.status ?? 'todo');
      body = (
        <div>
          <Field label="Task title" error={errors.title ?? null}>
            <TextInput
              value={m.title ?? ''}
              onChange={(v) => {
                set({ title: v });
                clearError('title');
              }}
              placeholder="What needs doing?"
              required
            />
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
          <Field label="Task status" hint={inboxChecked ? 'Inbox tasks start in Backlog' : null}>
            <Select value={statusValue} onChange={(v) => set({ status: v as Status })} options={STATUSES} disabled={inboxChecked} />
          </Field>
          <label className="check-row">
            <input
              type="checkbox"
              checked={inboxChecked}
              onChange={(e) => set({ inbox: e.target.checked, ...(e.target.checked ? { status: 'backlog' } : {}) })}
            />
            Capture into Inbox
          </label>
        </div>
      );
      action = () => {
        // Slice 17 (F-13/G-04): an empty title shows an inline error and
        // keeps the modal (and the typed text) open — the old silent
        // return is gone. `createTask` still guards, as a backstop.
        const err = validateTaskTitle(m.title ?? '');
        if (err) {
          setErrors({ title: err });
          focusFirstInvalid();
          return;
        }
        // Phase 5 (D-84): over the plan cap, `createTask` returns the
        // message and the modal stays open with the title intact.
        const result = createTask();
        if (!result.ok && result.message) setCapError(result.message);
      };
      break;
    }
    case 'project':
    case 'editProject':
      title = m.type === 'project' ? 'Create a project' : 'Edit project';
      submit = m.type === 'project' ? 'Create project' : 'Save changes';
      body = (
        <div>
          <Field label="Name" error={errors.name ?? null}>
            <TextInput
              value={m.name ?? ''}
              onChange={(v) => {
                set({ name: v });
                clearError('name');
              }}
              required
              placeholder="Project name"
            />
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
          ? () => {
              // Slice 17 (F-13/G-04): an empty name shows an inline error
              // and keeps the modal open — the old silent return is gone.
              const err = validateShortName(m.name ?? '', 'project');
              if (err) {
                setErrors({ name: err });
                focusFirstInvalid();
                return;
              }
              // Phase 5 (D-84): over the plan cap, `createProject`
              // returns the message and the modal stays open.
              const result = createProject();
              if (!result.ok && result.message) setCapError(result.message);
            }
          : () => {
              const err = validateShortName(m.name ?? '', 'project');
              if (err) {
                setErrors({ name: err });
                focusFirstInvalid();
                return;
              }
              // Validated non-empty above; the cast is the same narrowing
              // the old silent-return guard gave the compiler.
              const name = (m.name as string).trim();
              // Slice 17 (G-04): only close when the edit applied — an
              // invalid workspace leaves the modal open with the edit kept.
              if (
                patchProject(
                  m.id as string,
                  { name, description: m.description || '', objective: m.objective || '', target: m.target || '', color: m.color || 'mint' },
                  'Project updated',
                )
              )
                closeModal();
            };
      break;
    case 'section':
      title = m.id ? 'Rename section' : 'New section';
      body = (
        <Field label="Section name" error={errors.name ?? null}>
          <TextInput
            value={m.name ?? ''}
            onChange={(v) => {
              set({ name: v });
              clearError('name');
            }}
            required
          />
        </Field>
      );
      action = () => {
        // Slice 17 (F-13/G-04): an empty name shows an inline error and
        // keeps the modal open — the old silent return is gone.
        const err = validateShortName(m.name ?? '', 'section');
        if (err) {
          setErrors({ name: err });
          focusFirstInvalid();
          return;
        }
        const p = data.projects.find((x) => x.id === m.projectId);
        if (!p) return;
        if (
          patchProject(
            p.id,
            {
              sections: m.id
                ? p.sections.map((x) => (x.id === m.id ? { ...x, name: (m.name as string).trim() } : x))
                : [...p.sections, { id: uid(), name: (m.name as string).trim() }],
            },
            'Section saved',
          )
        )
          closeModal();
      };
      break;
    case 'section-remove':
      title = `Remove section "${m.name}"?`;
      submit = 'Remove section';
      body = <p className="muted">Its tasks stay in the project and move to Unsectioned. This cannot be undone except with Undo right after.</p>;
      action = () => {
        const out = removeSection(data, m.projectId as string, m.id as string);
        // Slice 17 (G-04): only close when the save applied.
        if (commit(out, 'Section removed, tasks moved to Unsectioned', true)) closeModal();
      };
      break;
    case 'link': {
      title = 'Add resource';
      // Slice 17 (F-13/G-04): the URL error is live (as before — it
      // appears while typing an invalid URL), now wired through Field
      // (`role="alert"` + `aria-invalid` + `aria-describedby`); the name
      // error is submit-time. Either keeps the modal (and the input) open.
      const urlError = errors.url ?? (m.url && !safeUrl(m.url) ? 'Use a valid HTTP or HTTPS URL.' : null);
      body = (
        <div>
          <Field label="Name" error={errors.name ?? null}>
            <TextInput
              value={m.title ?? ''}
              onChange={(v) => {
                set({ title: v });
                clearError('name');
              }}
              required
            />
          </Field>
          <Field label="URL" error={urlError}>
            <TextInput
              value={m.url ?? ''}
              onChange={(v) => {
                set({ url: v });
                clearError('url');
              }}
              type="url"
              required
              placeholder="https://…"
            />
          </Field>
        </div>
      );
      action = () => {
        const nextErrors: Record<string, string> = {};
        const nameErr = validateShortName(m.title ?? '', 'resource');
        if (nameErr) nextErrors.name = nameErr;
        const urlErr = validateLinkUrl(m.url ?? '');
        if (urlErr) nextErrors.url = urlErr;
        if (Object.keys(nextErrors).length) {
          setErrors(nextErrors);
          focusFirstInvalid();
          return;
        }
        const url = safeUrl(m.url ?? '') as string;
        const item = { id: uid(), title: (m.title as string).trim(), url };
        const done =
          m.owner === 'task'
            ? (() => {
                const obj = data.tasks.find((t) => t.id === m.id);
                if (!obj) return false;
                return patchTask(m.id as string, { links: [...obj.links, item] }, 'Resource added');
              })()
            : (() => {
                const obj = data.projects.find((p) => p.id === m.id);
                if (!obj) return false;
                return patchProject(m.id as string, { links: [...obj.links, item] }, 'Resource added');
              })();
        // Slice 17 (G-04): only close when the save applied.
        if (done) closeModal();
      };
      break;
    }
    case 'replace':
      title = m.label ?? '';
      submit = 'Replace workspace';
      body = <p className="muted">Export your existing data first if you want to keep it. This replaces the current workspace.</p>;
      action = () => {
        if (!m.data) return;
        // Slice 17 (G-04 + F-04): only close when the save applied; the
        // imported workspace is the user's own data, so the first-run
        // panel must not show over it afterwards.
        if (commit(m.data, 'Workspace replaced', true)) {
          dismissFirstRun();
          closeModal();
        }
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
      // Slice 14, §3.29: Clear sample data is a most-destructive action,
      // so the confirmation names the consequence AND requires the explicit
      // "I understand" acknowledgement before the verb-labelled confirm
      // enables. Initial focus is Cancel (Dialog `alert` + `initialFocus`).
      // Slice 17: "demo data" is renamed "sample data" with the fixture
      // (F-04/G-13) — the button, title and toast all use the new name.
      title = 'Clear sample data?';
      submit = 'Clear sample data';
      submitDisabled = !m.acknowledged;
      body = (
        <div>
          <p id="confirm-clear-desc" className="muted">
            This deletes every task and project in this workspace, including anything you typed. Undo is in the message that appears next, for a
            few seconds. Export your data first if you want a copy that lasts.
          </p>
          <label className="check-row">
            <input type="checkbox" checked={m.acknowledged ?? false} onChange={(e) => set({ acknowledged: e.target.checked })} />I understand this
            deletes everything here
          </label>
        </div>
      );
      action = () => {
        if (!m.acknowledged) return;
        // Slice 17 (G-04 + F-04): only close when the save applied; the
        // workspace is now a real empty one, so the first-run panel must
        // not show over it afterwards.
        if (commit(emptyWorkspace(), 'Workspace cleared', true)) {
          dismissFirstRun();
          closeModal();
        }
      };
      break;
    case 'confirm-delete':
      title = `Delete "${m.name}"?`;
      submit = m.kind === 'task' ? 'Delete task' : 'Delete project';
      body = (
        <div>
          <p id="confirm-delete-desc" className="muted">
            {`${m.detail} Undo is in the message that appears next, for a few seconds. Export your data first if you want a copy that lasts.`}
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
        // noValidate: the inputs keep their `required` attributes (the
        // HTML-level constraint statement, implying aria-required), but
        // native constraint validation must not pre-empt the submit —
        // it blocks the event entirely and shows only the browser's
        // bubble, so the inline error, aria-invalid and kept input of
        // the F-13/G-04 contract would never appear.
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (action) action();
        }}
      >
        {body}
        {capError ? (
          <p className="error-text" role="alert">
            {capError}
          </p>
        ) : null}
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
