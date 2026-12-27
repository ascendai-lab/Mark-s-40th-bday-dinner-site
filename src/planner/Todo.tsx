import { useState } from 'react';
import { localDate } from '../../shared/event.ts';
import type { Task } from '../../shared/schema.ts';
import type { Plan } from './api.ts';
import { EditSheet, Field, OwnerField, PageHead, Row, shortDay, Tabs, textIn } from './ui.tsx';

export const byDue = (a: Task, b: Task) => (a.due || '9999').localeCompare(b.due || '9999');

export function TaskRow({ task: t, plan, onOpen }: { task: Task; plan: Plan; onOpen: () => void }) {
  const late = !t.done && t.due !== '' && t.due < localDate(new Date());
  function tick() {
    void plan.save('tasks', [{ ...t, done: !t.done }]);
    plan.tell(t.done ? 'Back on the list.' : 'Marked as done.', () => void plan.save('tasks', [t]));
  }
  return (
    <Row
      title={t.title}
      note={(t.due || t.owner) && (
        <>
          {t.due && <span className={late ? 'late' : ''}>{late ? 'Was due ' : ''}{shortDay(t.due)}</span>}
          {t.due && t.owner && ', '}
          {t.owner}
        </>
      )}
      tick={{ label: 'Done', on: t.done, onChange: tick }}
      onOpen={onOpen}
    />
  );
}

export function TaskSheet({ task, plan, onClose }: { task: Task | null; plan: Plan; onClose: () => void }) {
  const { me, tasks, timeline } = plan.state;
  return (
    <EditSheet
      title={task ? 'Edit task' : 'Add a task'}
      onClose={onClose}
      onSave={(d, id) => plan.edit('tasks', task, {
        id: task?.id ?? id, done: task?.done ?? false,
        title: textIn(d, 'title'), due: textIn(d, 'due'), owner: textIn(d, 'owner'), notes: textIn(d, 'notes'),
      })}
      onRemove={task ? () => plan.remove('tasks', [task.id]) : undefined}
    >
      <Field label="What needs doing">
        {(id) => <textarea id={id} name="title" rows={2} required maxLength={160} defaultValue={task?.title} />}
      </Field>
      <Field label="Due">{(id) => <input id={id} name="due" type="date" defaultValue={task?.due} />}</Field>
      <OwnerField value={task?.owner} known={[me.name, ...tasks.map((t) => t.owner), ...timeline.map((t) => t.owner)]} />
      <Field label="Notes">{(id) => <textarea id={id} name="notes" rows={3} maxLength={500} defaultValue={task?.notes} />}</Field>
    </EditSheet>
  );
}

export function Todo({ plan }: { plan: Plan }) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [editing, setEditing] = useState<Task | 'new' | null>(null);
  const today = localDate(new Date());
  const week = localDate(new Date(Date.now() + 7 * 86_400_000));
  const tasks = [...plan.state.tasks].sort(byDue);
  const open = tasks.filter((t) => !t.done);
  const done = tasks.filter((t) => t.done);
  const groups: [string, Task[]][] = view === 'done' ? [['', done]] : [
    ['Late', open.filter((t) => t.due && t.due < today)],
    ['Next 7 days', open.filter((t) => t.due >= today && t.due <= week)],
    ['Later', open.filter((t) => t.due > week)],
    ['No date', open.filter((t) => !t.due)],
  ];

  return (
    <>
      <PageHead title="To do" add="Add a task" onAdd={() => setEditing('new')} />
      <Tabs label="Show" tabs={{ open: `To do ${open.length}`, done: `Done ${done.length}` }} open={view} onPick={setView} />
      {groups.map(([name, items]) => items.length > 0 && (
        <section key={name} className="group">
          {name && <h2>{name}</h2>}
          <ul className="two">{items.map((t) => <TaskRow key={t.id} task={t} plan={plan} onOpen={() => setEditing(t)} />)}</ul>
        </section>
      ))}
      {(view === 'open' ? open : done).length === 0 && (
        <p className="nothing">{view === 'open' ? 'Everything on the list is done.' : 'Nothing is ticked off yet.'}</p>
      )}
      {editing && <TaskSheet task={editing === 'new' ? null : editing} plan={plan} onClose={() => setEditing(null)} />}
    </>
  );
}
