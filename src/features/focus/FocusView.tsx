// Focus (Slice 7). Same DOM as the class's `simplePage()` 'focus' branch.
import { dueGroups, focus } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/controls.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel } from '../../components/format.js';

export function FocusView() {
  const { data, openDetail } = useAxis();
  const ts = data.tasks;
  const items = focus(ts, data.projects);
  const due = dueGroups(ts);
  const dueItems = [
    ...due.overdue.map((t) => ({ t, label: 'Overdue' })),
    ...due.today.map((t) => ({ t, label: 'Due today' })),
    ...due.tomorrow.map((t) => ({ t, label: 'Due tomorrow' })),
  ];
  return (
    <div className="page narrow">
      <PageTitle k="04 / ATTENTION" title="Focus" sub="A few meaningful things to move forward today." />
      <div className="focus-list">
        {items.map(({ task: t, reason }, i) => (
          <div key={t.id} className="focus-detail">
            <span className="focus-number">{`0${i + 1}`}</span>
            <div>
              <p className="eyebrow accent">{reason}</p>
              <h2>{t.title}</h2>
              <p className="muted">{t.description || 'Ready for the next step.'}</p>
            </div>
            <Button className="button" icon="arrow" onClick={() => openDetail(t.id)}>
              Open task
            </Button>
          </div>
        ))}
        {!items.length ? <EmptyState title="Nothing pressing" sub="Enjoy the room to plan." /> : null}
      </div>
      {dueItems.length > 0 ? (
        <div className="list-panel">
          <h2>Due soon</h2>
          {dueItems.map(({ t, label }) => (
            <div key={t.id} className="task-row">
              <span className={`date-meta ${label === 'Overdue' ? 'overdue' : ''}`}>{label}</span>
              <button className="row-title" onClick={() => openDetail(t.id)}>
                {t.title}
                <small>{dateLabel(t.due)}</small>
              </button>
              <Button className="button" onClick={() => openDetail(t.id)}>
                Open
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
