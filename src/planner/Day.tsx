import { useState } from 'react';
import { EVENT } from '../../shared/event.ts';
import type { TimelineItem } from '../../shared/schema.ts';
import type { Plan } from './api.ts';
import { EditSheet, Field, OwnerField, PageHead, Row, textIn } from './ui.tsx';

const clock = (time: string) =>
  new Date(`2027-02-27T${time}:00Z`).toLocaleTimeString('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' });

export function Day({ plan }: { plan: Plan }) {
  const { timeline, tasks, me } = plan.state;
  const [editing, setEditing] = useState<TimelineItem | 'new' | null>(null);
  const item = editing === 'new' ? null : editing;
  const items = [...timeline].sort((a, b) => a.time.localeCompare(b.time));
  return (
    <>
      <PageHead title="The day" note={`${EVENT.dateLong}, hour by hour.`} add="Add a time" onAdd={() => setEditing('new')} />
      <ul className="group two">
        {items.map((t) => <Row key={t.id} lead={clock(t.time)} title={t.title} note={t.owner} onOpen={() => setEditing(t)} />)}
      </ul>
      {items.length === 0 && <p className="nothing">Nothing is planned for the day yet.</p>}
      {editing && (
        <EditSheet
          title={item ? 'Edit time' : 'Add a time'}
          onClose={() => setEditing(null)}
          onSave={(d, id) => plan.edit('timeline', item, {
            id: item?.id ?? id, time: textIn(d, 'time'), title: textIn(d, 'title'), owner: textIn(d, 'owner'),
          })}
          onRemove={item ? () => plan.remove('timeline', [item.id]) : undefined}
        >
          <Field label="What happens">
            {(id) => <textarea id={id} name="title" rows={2} required maxLength={160} defaultValue={item?.title} />}
          </Field>
          <Field label="Time">{(id) => <input id={id} name="time" type="time" required defaultValue={item?.time ?? '17:00'} />}</Field>
          <OwnerField value={item?.owner} known={[me.name, ...timeline.map((t) => t.owner), ...tasks.map((t) => t.owner)]} />
        </EditSheet>
      )}
    </>
  );
}
