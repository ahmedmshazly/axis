import { COPY, priorityName } from '../../copy.mjs';
// Internal UI bench. All actions operate on fictional local state; no workspace writes.
import { useEffect, useState } from 'react';
import { Button, ComboBox, CommandPalette, DatePicker, Dialog, Drawer, DragList, DropdownMenu, Field, Popover, Select, SortableTable, Tabs, Switch, RadioGroup, TextInput, TextArea, Tooltip } from '../../components/ui/index.js';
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
  const [revision, setRevision] = useState(0);
  return <div className="page ui-harness"><header className="bench-header"><div><p className="eyebrow">AXIS / INTERNAL UI BENCH</p><h1>Component harness</h1><p className="muted">Exercise real shared controls with fictional records. Nothing here edits your workspace.</p></div><Button onClick={() => setRevision(n => n + 1)}>Reset examples</Button></header><HarnessExamples key={revision}/></div>;
}

function HarnessExamples() {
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
  const [controlText, setControlText] = useState('');
  const [controlNotes, setControlNotes] = useState('');
  const [controlSwitch, setControlSwitch] = useState(false);
  const [radioA, setRadioA] = useState('a');
  const [radioB, setRadioB] = useState('b');
  const [action, setAction] = useState('No action yet');
  const [draftDate, setDraftDate] = useState('2026-02-30');
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sampleArchived, setSampleArchived] = useState(false);
  const [feedback, setFeedback] = useState(false);
  const [emptyTable, setEmptyTable] = useState(false);
  const [lockedOrder, setLockedOrder] = useState(false);
  // The task drawer trap in the workspace provider only runs for real tasks.
  // Keep this fictional drawer's keyboard boundary local, not in shared state.
  useEffect(()=>{
    if(!drawerOpen || confirmOpen) return;
    const trap=(event:KeyboardEvent)=>{
      if(event.key!=='Tab'||event.defaultPrevented) return;
      const panel=document.querySelector('.drawer:has(.bench-drawer-content)');
      if(!panel||!panel.contains(document.activeElement)) return;
      const nodes=Array.from(panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)')).filter(n=>n.getClientRects().length);
      const first=nodes[0],last=nodes[nodes.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
    };
    window.addEventListener('keydown',trap);return ()=>window.removeEventListener('keydown',trap);
  },[drawerOpen,confirmOpen]);

  return (
    <>
      <nav className="bench-index" aria-label="Bench sections">
        {[
          ['controls','Inputs'],['select','Selection'],['menu','Menus'],['dialog','Overlays'],['date','Dates'],['combo','Lookup'],['palette','Search'],['dnd','Reordering'],['table','Records'],['tabs','Tabs'],['feedback','Feedback'],
        ].map(([id,label])=><a key={id} href={`#harness-${id}-h`}>{label}</a>)}
      </nav>
      <div className="bench-grid">

      <section aria-labelledby="harness-controls-h">
        <h2 id="harness-controls-h">Shared control states</h2>
        <div className="ui-harness-actions">
          <Button className="button primary" onClick={()=>setAction("Primary action selected")}>Primary action</Button>
          <Button className="button danger" disabled={sampleArchived} onClick={()=>setConfirmOpen(true)}>Archive example</Button>
          <Button className="icon-button" icon="check" ariaLabel="Mark example reviewed" onClick={()=>setAction("Example reviewed")}/>
          <Button disabled>Unavailable</Button>
          <Tooltip text="Supplementary information for this example."><Button>More information</Button></Tooltip>
        </div>
        <p className="bench-result" role="status">{action}</p>
        <div className="bench-control-grid"><div>
        <Field label="Example title" error={!controlText.trim() ? 'Enter a title.' : null}>
          <TextInput value={controlText} onChange={setControlText} dir="auto" />
        </Field>
        <Field label="Example notes" hint="Optional context.">
          <TextArea value={controlNotes} onChange={setControlNotes} rows={3} dir="auto" />
        </Field>
        <Field label="Read-only reference"><TextInput value="REF-014" readOnly onChange={()=>{}}/></Field>
        <Field label="Disabled input"><TextInput value="Unavailable" disabled onChange={()=>{}}/></Field>
        </div><div>
        <Switch label="Unavailable preference" checked={false} disabled onChange={()=>{}}/>
        <Switch label="Example switch" description="Changes the local harness only." checked={controlSwitch} onChange={setControlSwitch} />
        <div data-testid="harness-radio-a"><RadioGroup label="Example choice" value={radioA} onChange={setRadioA} options={[{value:'a',label:'First'},{value:'b',label:'Second'}]} /></div>
        <div data-testid="harness-radio-b"><RadioGroup label="Example choice" value={radioB} onChange={setRadioB} options={[{value:'a',label:'First'},{value:'b',label:'Second'}]} /></div>
        </div></div>
      </section>

      <section aria-labelledby="harness-select-h">
        <h2 id="harness-select-h">Select</h2>
        <Field label="Harness select">
          <Select value={selectValue} onChange={setSelectValue} options={PROJECTS} disabledValues={['content']} />
        </Field>
        <Field label="Unavailable selection"><Select value="trace" options={PROJECTS} disabled onChange={()=>{}}/></Field>
        <p className="bench-result" data-testid="harness-select-value">Chosen project: {PROJECTS.find(([v]) => v === selectValue)?.[1] ?? ''}</p>
      </section>

      <section aria-labelledby="harness-menu-h">
        <h2 id="harness-menu-h">Menu</h2>
        <DropdownMenu
          triggerLabel="More actions for harness item"
          items={[
            { label: 'Open', action: () => setMenuAction('Open') },
            { label: 'Delete', danger: true, action: () => setMenuAction('Delete') },
            { label: 'Unavailable action', disabled: true, action: () => setMenuAction('Unavailable') },
          ]}
        />
        <div className="bench-row"><Popover open={popoverOpen} onOpenChange={setPopoverOpen} anchor={<button type="button" className="button">Open popover</button>}><div className="bench-popover"><strong>Example context</strong><p>Only a local specimen.</p><Button onClick={()=>setPopoverOpen(false)}>Close popover</Button></div></Popover></div>
        <p className="bench-result" data-testid="harness-menu-action">Menu action: {menuAction}</p>
      </section>

      <section aria-labelledby="harness-dialog-h">
        <h2 id="harness-dialog-h">Dialog and drawer</h2>
        <div className="bench-row"><Button onClick={()=>setDrawerOpen(true)}>Open drawer</Button><Button disabled={sampleArchived} onClick={()=>setConfirmOpen(true)}>Open confirmation</Button></div>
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
        <Field label="Invalid date draft"><DatePicker draftMode value={draftDate} onChange={setDraftDate}/></Field>
        <Field label="Disabled date"><DatePicker value="2026-12-10" disabled onChange={()=>{}}/></Field>
        <p className="bench-result" data-testid="harness-date-picked">Picked: {date || '(none)'}</p>
      </section>

      <section aria-labelledby="harness-combo-h">
        <h2 id="harness-combo-h">ComboBox</h2>
        <Field label="Harness project" hint="Choose a project from the list.">
          <ComboBox value={comboValue} onChange={setComboValue} options={PROJECTS} placeholder="Choose a project…" />
        </Field>
        <Field label="Unavailable lookup"><ComboBox value="trace" options={PROJECTS} disabled onChange={()=>{}}/></Field>
        <p className="bench-result" data-testid="harness-combo-value">Chosen project: {PROJECTS.find(([v]) => v === comboValue)?.[1] ?? '(none)'}</p>
      </section>

      <section aria-labelledby="harness-palette-h">
        <h2 id="harness-palette-h">Command palette</h2>
        <Button onClick={() => setPaletteOpen(true)}>Open palette</Button>
        <p data-testid="harness-palette-action">Last palette action: {paletteAction}</p>
        {paletteOpen ? (
          <Dialog title="Search workspace" onClose={() => setPaletteOpen(false)}>
            <CommandPalette
              actions={[
                { id: 'new-task', label: COPY.action.addTask, run: () => { setPaletteAction(COPY.action.addTask); setPaletteOpen(false); } },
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
        <Switch label="Lock reordering" checked={lockedOrder} onChange={setLockedOrder}/>
        <DragList items={dragItems} onReorder={setDragItems} reorderDisabled={lockedOrder} interactionScope="ui-bench" label="Harness tasks" />
        <p data-testid="harness-dnd-order">Order: {dragItems.map((x) => x.label).join(' | ')}</p>
      </section>

      <section aria-labelledby="harness-table-h">
        <h2 id="harness-table-h">Sortable table</h2>
        <Switch label="Empty records" checked={emptyTable} onChange={setEmptyTable}/>
        <SortableTable
          caption="Harness tasks by priority and due date"
          columns={[
            { key: 'task', label: 'Task', sortable: true, getValue: (r) => r.task },
            { key: 'priority', label: 'Priority', sortable: true, getValue: (r) => r.priority },
            { key: 'due', label: 'Due', sortable: true, getValue: (r) => r.due },
          ]}
          rows={emptyTable ? [] : [
            { task: 'Write launch notes', priority: priorityName('q1'), due: '2026-12-10' },
            { task: 'Review the irrigation layout', priority: priorityName('q2'), due: '2026-12-12' },
            { task: 'Plan quarterly offsite', priority: priorityName('q3'), due: '2026-12-09' },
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
      <section aria-labelledby="harness-feedback-h">
        <h2 id="harness-feedback-h">Feedback and recovery</h2>
        <p className="muted">Manual feedback specimen; no timer or persistence.</p>
        <p className="bench-result">Example record: <strong>{sampleArchived?'Archived':'Active'}</strong></p>
        <div className="bench-row"><Button disabled={sampleArchived} onClick={()=>setConfirmOpen(true)}>Archive sample</Button><Button disabled={!sampleArchived} onClick={()=>{setSampleArchived(false);setFeedback(false)}}>Restore sample</Button></div>
        <div className="bench-feedback" role="status">{feedback?<><span>Example archived.</span><Button className="text-button" onClick={()=>{setSampleArchived(false);setFeedback(false)}}>Undo example</Button><Button className="icon-button" icon="x" ariaLabel="Dismiss example feedback" onClick={()=>setFeedback(false)}/></>:<span className="muted">No pending feedback.</span>}</div>
      </section>
      </div>
      {drawerOpen?<Drawer title="Example details" inert={confirmOpen} onClose={()=>setDrawerOpen(false)}><div className="bench-drawer-content"><p>Fictional record / no saved data.</p><Field label="Drawer example title"><TextInput value={controlText} onChange={setControlText}/></Field><Button disabled={sampleArchived} onClick={()=>setConfirmOpen(true)}>Confirm from drawer</Button><button type="button" className="button" data-bench-last onClick={()=>setDrawerOpen(false)}>Close example details</button></div></Drawer>:null}
      {confirmOpen?<Dialog title="Archive the example?" alert initialFocus="cancel" describedBy="bench-confirm-description" onClose={()=>setConfirmOpen(false)}><p id="bench-confirm-description">This affects only the fictional record. You can restore it in this bench.</p><div className="modal-footer"><Button className="button cancel-btn" onClick={()=>setConfirmOpen(false)}>Cancel</Button><Button className="button danger" onClick={()=>{setSampleArchived(true);setFeedback(true);setConfirmOpen(false)}}>Confirm archive</Button></div></Dialog>:null}
    </>
  );
}
