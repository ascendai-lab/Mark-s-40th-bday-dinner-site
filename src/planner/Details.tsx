import { useState } from 'react';
import { countReplies } from '../../shared/schema.ts';
import { merge, type Plan } from './api.ts';
import { EditSheet, Field, numberIn, plural, textIn } from './ui.tsx';

/** The few numbers the rest of the planner works from. */
export function DetailsSheet({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { settings, rsvps } = plan.state;
  const { coming } = countReplies(rsvps);
  const [opened] = useState(settings);
  return (
    <EditSheet
      title="Dinner details"
      typing={false}
      onClose={onClose}
      onSave={(d) => plan.saveSettings(merge(opened, {
        ...opened,
        headcount: Math.round(numberIn(d, 'headcount', 1, 500)),
        budget: numberIn(d, 'budget', 0, 1_000_000),
        capacity: Math.round(numberIn(d, 'capacity', 1, 1000)),
        rsvpBy: textIn(d, 'rsvpBy') || opened.rsvpBy,
      }, settings))}
    >
      <Field label="People to plan food for" hint={`Food and shopping amounts follow this. ${plural(coming, 'person is', 'people are')} coming so far.`}>
        {(id) => <input id={id} name="headcount" type="number" inputMode="numeric" min={1} max={500} required defaultValue={settings.headcount} />}
      </Field>
      <Field label="Budget, in dollars">
        {(id) => <input id={id} name="budget" type="number" inputMode="decimal" min={0} step="any" required defaultValue={settings.budget} />}
      </Field>
      <Field label="Most people the hall allows">
        {(id) => <input id={id} name="capacity" type="number" inputMode="numeric" min={1} max={1000} required defaultValue={settings.capacity} />}
      </Field>
      <Field label="Last day to reply" hint="The invitation shows this date and stops taking replies after it.">
        {(id) => <input id={id} name="rsvpBy" type="date" required defaultValue={settings.rsvpBy} />}
      </Field>
    </EditSheet>
  );
}

export function Headcount({ plan }: { plan: Plan }) {
  const [changing, setChanging] = useState(false);
  return (
    <div className="headcount">
      Amounts are for {plural(plan.state.settings.headcount, 'person', 'people')}.{' '}
      <button type="button" className="link" onClick={() => setChanging(true)}>Change</button>
      {changing && <DetailsSheet plan={plan} onClose={() => setChanging(false)} />}
    </div>
  );
}
