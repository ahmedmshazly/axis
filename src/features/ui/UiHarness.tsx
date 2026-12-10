// Component harness (Slice 8). Mounts every `components/ui` wrapper and
// hand-built component with fictional fixture data so the e2e interaction
// tests can drive them (calendar, DnD, ComboBox, palette, table) and the
// keyboard walkthroughs have a stable surface.
//
// NOT linked from the nav and NOT part of the product: it is the Slice 8
// test bed for the five hand-built components, which have no product
// surface yet (the board keeps its HTML5 DnD baseline until Slice 9; the
// sortable table's first product consumer is Slice 13's Inbox/Archive).
// Slices 9–19 may extend it or remove it; it uses local state only —
// never the workspace — so it cannot touch real data.
import { useState } from 'react';
import { Button, ComboBox, CommandPalette, DatePicker, Dialog, DragList, DropdownMenu, Field, Select, SortableTable, Tabs } from '../../components/ui/index.js';
import type { DragItem } from '../../components/ui/index.js';

const PROJECTS: ReadonlyArray<readonly [string, string]> = [
  ['finance', 'Finance'],
  ['trace', 'Trace'],
  ['career', 'Career'],
  ['research', 'Research'],
  ['content', 'Content studio'],
];

const PALETTE_TASKS = [
  { id: 't1', title: 'Write launch notes' },
  { id: 't2', title: 'Review the irrigation layout' },
  { id: 't3', title: 'Plan quarterly offsite' },
];

const PALETTE_PROJECTS = [
  { id: 'finance', name: 'Finance' },
  { id: 'trace', name: 'Trace' },
];

export function UiHarness() {
  const [selectValue, setSelectValue] = useState('trace');
  const [menuAction, setMenuAction] = useState('');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [date, setDate] = useState('2026-12-10');
  const [comboValue, setComboValue] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteAction, setPaletteAction] = useState('');
  // Drag items MUST keep the fixture task titles below: tests/e2e/ui.spec.js
  // (keyboard + pointer DnD) asserts these exact labels and their order.
  // Slice 19: the harness still carried the pre-fixture 'Review API error
  // handling' while the tests expected 'Review the irrigation layout' —
  // the suite was red on the merged branch until this was fixed.
  const [dragItems, setDragItems] = useState<DragItem[]>([
    { id: 'd1', label: 'Write launch notes' },
    { id: 'd2', label: 'Review the irrigation layout' },
    { id: 'd3', label: 'Plan quarterly offsite' },
  ]);
  const [tab, setTab] = useState('work');

  return (
    <div className="page ui-harness">
      <h1>Component harness</h1>
      <p className="muted">Slice 8 test bed for the components/ui wrappers and the hand-built five. Not part of the product.</p>

      <section aria-labelledby="harness-select-h">
        <h2 id="harness-select-h">Select</h2>
        <Field label="Harness select">
          <Select value={selectValue} onChange={setSelectValue} options={PROJECTS} />
        </Field>
        <p data-testid="harness-select-value">Chosen project: {PROJECTS.find(([v]) => v === selectValue)?.[1] ?? ''}</p>
      </section>

      <section aria-labelledby="harness-menu-h">
        <h2 id="harness-menu-h">Menu</h2>
        <DropdownMenu
          triggerLabel="More actions for harness item"
          items={[
            { label: 'Open', action: () => setMenuAction('Open') },
            { label: 'Delete', danger: true, action: () => setMenuAction('Delete') },
          ]}
        />
        <p data-testid="harness-menu-action">Menu action: {menuAction}</p>
      </section>

      <section aria-labelledby="harness-dialog-h">
        <h2 id="harness-dialog-h">Dialog</h2>
        <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
        {dialogOpen ? (
          <Dialog title="Harness dialog" onClose={() => setDialogOpen(false)}>
            <p className="muted">A dialog over the Radix primitive, with focus trap and focus restore.</p>
            <div className="modal-footer">
              <Button onClick={() => setDialogOpen(false)}>Close dialog</Button>
            </div>
          </Dialog>
        ) : null}
      </section>

      <section aria-labelledby="harness-date-h">
        <h2 id="harness-date-h">DatePicker</h2>
        <Field label="Harness date">
          <DatePicker value={date} onChange={setDate} />
        </Field>
        <p data-testid="harness-date-picked">Picked: {date || '(none)'}</p>
      </section>

      <section aria-labelledby="harness-combo-h">
        <h2 id="harness-combo-h">ComboBox</h2>
        <Field label="Harness project">
          <ComboBox value={comboValue} onChange={setComboValue} options={PROJECTS} placeholder="Choose a project…" />
        </Field>
        <p data-testid="harness-combo-value">Chosen project: {PROJECTS.find(([v]) => v === comboValue)?.[1] ?? '(none)'}</p>
      </section>

      <section aria-labelledby="harness-palette-h">
        <h2 id="harness-palette-h">Command palette</h2>
        <Button onClick={() => setPaletteOpen(true)}>Open palette</Button>
        <p data-testid="harness-palette-action">Last palette action: {paletteAction}</p>
        {paletteOpen ? (
          <Dialog title="Search workspace" onClose={() => setPaletteOpen(false)}>
            <CommandPalette
              actions={[
                { id: 'new-task', label: 'New task', run: () => { setPaletteAction('New task'); setPaletteOpen(false); } },
                { id: 'board', label: 'Go to Board', run: () => { setPaletteAction('Go to Board'); setPaletteOpen(false); } },
                { id: 'settings', label: 'Go to Settings', run: () => { setPaletteAction('Go to Settings'); setPaletteOpen(false); } },
              ]}
              tasks={PALETTE_TASKS}
              projects={PALETTE_PROJECTS}
              onSelectTask={(id) => { setPaletteAction(`Open task ${id}`); setPaletteOpen(false); }}
              onSelectProject={(id) => { setPaletteAction(`Open project ${id}`); setPaletteOpen(false); }}
              onCreateTask={(title) => { setPaletteAction(`Create task ${title}`); setPaletteOpen(false); }}
              onClose={() => setPaletteOpen(false)}
            />
          </Dialog>
        ) : null}
      </section>

      <section aria-labelledby="harness-dnd-h">
        <h2 id="harness-dnd-h">Drag and drop</h2>
        <DragList items={dragItems} onReorder={setDragItems} label="Harness tasks" />
        <p data-testid="harness-dnd-order">Order: {dragItems.map((x) => x.label).join(' | ')}</p>
      </section>

      <section aria-labelledby="harness-table-h">
        <h2 id="harness-table-h">Sortable table</h2>
        <SortableTable
          caption="Harness tasks by priority and due date"
          columns={[
            { key: 'task', label: 'Task', sortable: true, getValue: (r) => r.task },
            { key: 'priority', label: 'Priority', sortable: true, getValue: (r) => r.priority },
            { key: 'due', label: 'Due', sortable: true, getValue: (r) => r.due },
          ]}
          rows={[
            { task: 'Write launch notes', priority: 'Q1', due: '2026-12-10' },
            { task: 'Review the irrigation layout', priority: 'Q2', due: '2026-12-12' },
            { task: 'Plan quarterly offsite', priority: 'Q3', due: '2026-12-09' },
          ]}
          rowKey={(r) => r.task}
        />
      </section>

      <section aria-labelledby="harness-tabs-h">
        <h2 id="harness-tabs-h">Tabs</h2>
        <Tabs
          tabs={[
            { id: 'work', label: 'Work' },
            { id: 'resources', label: 'Resources' },
            { id: 'notes', label: 'Notes' },
          ]}
          value={tab}
          onChange={setTab}
          ariaLabel="Harness views"
          idPrefix="harness-tabs"
        />
        <div role="tabpanel" id="harness-tabs-panel-work" aria-labelledby="harness-tabs-tab-work" hidden={tab !== 'work'}>
          <p data-testid="harness-tab-panel-work">Work panel</p>
        </div>
        <div role="tabpanel" id="harness-tabs-panel-resources" aria-labelledby="harness-tabs-tab-resources" hidden={tab !== 'resources'}>
          <p data-testid="harness-tab-panel-resources">Resources panel</p>
        </div>
        <div role="tabpanel" id="harness-tabs-panel-notes" aria-labelledby="harness-tabs-tab-notes" hidden={tab !== 'notes'}>
          <p data-testid="harness-tab-panel-notes">Notes panel</p>
        </div>
      </section>
    </div>
  );
}
