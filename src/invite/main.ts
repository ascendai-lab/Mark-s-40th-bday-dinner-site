import '../tokens.css';
import './invite.css';
import { MAPS_URL, formatDay } from '../../shared/event.ts';
import { normalizePhone } from '../../shared/phone.ts';
import { lightCandles } from './candles.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVED = 'mark40.reply';

interface Saved {
  editToken: string;
  name: string;
  phone: string;
  attending: boolean;
  guestName: string;
  dietary: string;
  message: string;
}

const form = $<HTMLFormElement>('reply-form');
const errorBox = $('error');
const send = $<HTMLButtonElement>('send');
const thanks = $('thanks');

lightCandles($('candles'));
document.querySelectorAll<HTMLAnchorElement>('.directions').forEach((a) => (a.href = MAPS_URL));

function loadSaved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

function store(reply: Saved): void {
  try {
    localStorage.setItem(SAVED, JSON.stringify(reply));
  } catch {
    // Private browsing can refuse storage. The reply itself is already saved.
  }
}

const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const choice = () => new FormData(form).get('attending') as 'yes' | 'no' | null;

const seats = () => new FormData(form).get('seats') as '1' | '2';
const pick = (name: string, value: string) => {
  form.querySelector<HTMLInputElement>(`[name=${name}][value="${value}"]`)!.checked = true;
};

/** Ask only what the answers so far call for. */
function showFields(): void {
  const coming = choice() === 'yes';
  $('rest').hidden = choice() === null;
  $('coming').hidden = !coming;
  $('guest-field').hidden = !coming || seats() === '1';
  $('dietary-field').hidden = !coming;
}

function fail(message: string, focus?: string): void {
  errorBox.textContent = message;
  errorBox.hidden = false;
  form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  if (focus) {
    field(focus).setAttribute('aria-invalid', 'true');
    field(focus).focus();
  }
}

function showThanks(reply: Saved, focus: boolean): void {
  const first = reply.name.split(/\s+/)[0]!;
  $('reply-title').textContent = reply.attending ? 'Thank you' : 'You’ll be missed';
  $('reply-by').hidden = true;
  $('thanks-title').textContent = reply.attending
    ? `I have your reply, ${first}.`
    : `Thank you for letting me know, ${first}.`;
  $('thanks-body').textContent = reply.attending
    ? 'I will text you if I have any questions. Here is everything you need for the night.'
    : 'If your plans change before replies close, you can update your answer here.';
  $('ticket').hidden = !reply.attending;
  $('ticket-names').textContent = reply.guestName ? `${reply.name} and ${reply.guestName}` : reply.name;
  $('ticket-seats').textContent = reply.guestName ? '2' : '1';
  form.hidden = true;
  thanks.hidden = false;
  $('candles').classList.toggle('bright', reply.attending);
  if (focus) {
    thanks.focus({ preventScroll: true });
    $('reply').scrollIntoView({ block: 'start' });
  }
}

function showForm(reply: Saved | null): void {
  if (reply) {
    for (const key of ['name', 'phone', 'guestName', 'dietary', 'message'] as const) {
      field(key).value = reply[key];
    }
    pick('attending', reply.attending ? 'yes' : 'no');
    pick('seats', reply.guestName ? '2' : '1');
  }
  $('reply-title').textContent = 'Will you be there?';
  $('reply-by').hidden = false;
  thanks.hidden = true;
  form.hidden = false;
  showFields();
}

form.addEventListener('change', showFields);
$('change').addEventListener('click', () => {
  showForm(loadSaved());
  field('name').focus();
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorBox.hidden = true;
  const attending = choice();
  const name = field('name').value.trim();
  const phone = field('phone').value;
  if (!attending) return;
  if (!/\S+\s+\S+/.test(name)) return fail('Please enter your first and last name.', 'name');
  if (!normalizePhone(phone)) return fail('That phone number does not look complete.', 'phone');

  const coming = attending === 'yes';
  const withGuest = coming && seats() === '2';
  const guestName = field('guestName').value.trim();
  if (withGuest && !/\S+\s+\S+/.test(guestName)) {
    return fail('Please enter your guest’s first and last name.', 'guestName');
  }
  const reply = {
    name,
    phone,
    attending: coming,
    guestName: withGuest ? guestName : '',
    dietary: coming ? field('dietary').value.trim() : '',
    message: field('message').value.trim(),
  };

  send.disabled = true;
  send.textContent = 'Sending…';
  try {
    const saved = loadSaved();
    const res = await fetch('/api/rsvp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...reply, editToken: saved?.editToken ?? '', website: field('website').value }),
    });
    const data = (await res.json().catch(() => ({}))) as { editToken?: string; error?: string };
    if (!res.ok || !data.editToken) {
      return fail(data.error ?? 'Your reply did not go through. Wait a minute and try again.');
    }
    const done = { ...reply, editToken: data.editToken };
    store(done);
    showThanks(done, true);
  } catch {
    fail('You seem to be offline. Check your connection and send it again.');
  } finally {
    send.disabled = false;
    send.textContent = 'Send my reply';
  }
});

/** On phones the RSVP button stays in reach between the first screen and the form. */
const inView = new Set<Element>();
const watcher = new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (isIntersecting) inView.add(target);
    else inView.delete(target);
  }
  $('bar').hidden = inView.size > 0 || $('hero-button').hidden || !thanks.hidden;
});
watcher.observe($('hero-button'));
watcher.observe($('reply'));

const saved = loadSaved();
if (saved) showThanks(saved, false);

async function loadEvent(): Promise<void> {
  const res = await fetch('/api/event');
  if (!res.ok) return;
  const info = (await res.json()) as { rsvpBy: string; open: boolean; hasPhoto: boolean };
  $('reply-by').textContent = `Please reply by ${formatDay(info.rsvpBy)}.`;
  if (info.hasPhoto) {
    const portrait = $<HTMLImageElement>('portrait');
    portrait.alt = 'Mark';
    portrait.src = '/api/photo';
    portrait.classList.add('uploaded');
  }
  if (!info.open) {
    form.hidden = true;
    $('change').hidden = true;
    $('hero-button').hidden = true;
    $('bar').hidden = true;
    if (thanks.hidden) {
      $('reply-title').textContent = 'Replies have closed';
      $('reply-by').textContent = `The last day to reply was ${formatDay(info.rsvpBy)}. Please text me directly.`;
    }
  }
}
loadEvent().catch(() => {
  // The invitation is complete without this. The form reports its own errors.
});
