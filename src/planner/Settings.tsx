import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { formatDay } from '../../shared/event.ts';
import type { PublicUser } from '../../shared/schema.ts';
import { call, type Plan } from './api.ts';
import { DetailsSheet } from './Details.tsx';
import { dollars, PageHead, plural, RemoveButton } from './ui.tsx';

/** Phone photos are huge and carry location data. Redrawing the photo removes both. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((done, fail) =>
    canvas.toBlob((b) => (b ? done(b) : fail(new Error('That photo could not be read.'))), 'image/jpeg', 0.84));
}

export function Settings({ plan }: { plan: Plan }) {
  const { settings, me } = plan.state;
  const [changing, setChanging] = useState(false);
  return (
    <>
      <PageHead title="Settings" />
      <div className="settings">
      <section className="group">
        <h2>Dinner details</h2>
        <dl className="facts">
          <div><dt>Last day to reply</dt><dd>{formatDay(settings.rsvpBy)}</dd></div>
          <div><dt>Planning food for</dt><dd>{plural(settings.headcount, 'person', 'people')}</dd></div>
          <div><dt>The hall holds</dt><dd>{plural(settings.capacity, 'person', 'people')}</dd></div>
          <div><dt>Budget</dt><dd>{dollars(settings.budget)}</dd></div>
        </dl>
        <button type="button" className="button plain" onClick={() => setChanging(true)}>Change these</button>
      </section>
      {me.role === 'owner' && <People />}
      <Photo plan={plan} />
      </div>
      {changing && <DetailsSheet plan={plan} onClose={() => setChanging(false)} />}
    </>
  );
}

function Photo({ plan }: { plan: Plan }) {
  const [version, setVersion] = useState(0);
  const [note, setNote] = useState('');

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setNote('Uploading…');
    try {
      const photo = await shrink(file);
      const failed = await plan.act(() => call('plan/photo', 'PUT', photo));
      setNote(failed ? '' : 'Saved. It can take five minutes to show for everyone.');
      setVersion((v) => v + 1);
    } catch {
      setNote('That photo could not be read. Try a JPEG or a screenshot of it.');
    }
  }

  return (
    <section className="group">
      <h2>Photo on the invitation</h2>
      <p>
        {plan.state.hasPhoto
          ? 'The invitation is using this photo. Remove it to go back to the first one.'
          : 'The invitation already has your photo, with the background taken out. To use a different one, choose it here. A tall photo with your face in the upper half works best.'}
      </p>
      <div className="photo-row">
        {plan.state.hasPhoto && <img src={`/api/photo?v=${version}`} alt="The photo on the invitation" />}
        <div>
          <label className="button">
            {plan.state.hasPhoto ? 'Change the photo' : 'Use a different photo'}
            <input className="visually-hidden" type="file" accept="image/*" onChange={(e) => void choose(e)} />
          </label>
          {plan.state.hasPhoto && (
            <RemoveButton what="the photo" onRemove={() => void plan.act(() => call('plan/photo', 'DELETE', {}))} />
          )}
          <p className="soft" role="status">{note}</p>
        </div>
      </div>
    </section>
  );
}

interface PeopleList {
  users: PublicUser[];
  invites: { id: string; name: string; expiresAt: number }[];
}

function People() {
  const [people, setPeople] = useState<PeopleList | null>(null);
  const [link, setLink] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setPeople(await call<PeopleList>('account/people'));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function invite(name: string, userId?: string) {
    setError('');
    setCopied(false);
    try {
      const { token } = await call<{ token: string }>('account/people', 'POST', { name, userId });
      setLink({ name, url: `${location.origin}/planner#join=${token}` });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function remove(id: string) {
    try {
      await call('account/people', 'DELETE', { id });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="group">
      <h2>Who can open the planner</h2>
      <p>Make a private link for your wife or anyone helping. They open it once and choose their own password.</p>
      <ul className="people">
        {people?.users.map((u) => (
          <li key={u.id}>
            <div><strong>{u.name}</strong> <span className="soft">{u.email}</span></div>
            {u.role === 'owner' ? <span className="soft">Owner</span> : (
              <div>
                <button type="button" className="quiet" onClick={() => void invite(u.name, u.id)}>New password link</button>
                <RemoveButton what={u.name} onRemove={() => void remove(u.id)} />
              </div>
            )}
          </li>
        ))}
        {people?.invites.map((i) => (
          <li key={i.id}>
            <div><strong>{i.name}</strong> <span className="soft">Link not used yet, good until {new Date(i.expiresAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</span></div>
            <RemoveButton what={`the link for ${i.name}`} onRemove={() => void remove(i.id)} />
          </li>
        ))}
      </ul>
      <form
        className="quick-add"
        onSubmit={(e) => {
          e.preventDefault();
          const input = e.currentTarget.elements.namedItem('name') as HTMLInputElement;
          if (input.value.trim()) void invite(input.value.trim());
          input.value = '';
        }}
      >
        <input name="name" aria-label="Their first name" placeholder="Their first name" maxLength={60} />
        <button className="button">Make a link</button>
      </form>
      {link && (
        <div className="callout">
          <p>Send this to {link.name}. It works once and expires in 7 days.</p>
          <input aria-label={`Link for ${link.name}`} value={link.url} readOnly onFocus={(e) => e.target.select()} />
          <button
            type="button"
            className="button small"
            onClick={() => void navigator.clipboard.writeText(link.url).then(() => setCopied(true), () => setError('Copying is blocked here. Select the link and copy it.'))}
          >
            {copied ? 'Copied' : 'Copy the link'}
          </button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
