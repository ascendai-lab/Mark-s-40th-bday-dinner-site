import './invite.css';
import './confetti.ts';
import { MAPS_URL, formatDay } from '../../shared/event.ts';
import { normalizePhone } from '../../shared/phone.ts';
import { $, firstName, loadEvent, loadSaved, store, type Saved } from './reply.ts';

const form = $<HTMLFormElement>('reply-form');
const errorBox = $('error');
const send = $<HTMLButtonElement>('send');
const thanks = $('thanks');

document.querySelectorAll<HTMLAnchorElement>('.directions').forEach((a) => (a.href = MAPS_URL));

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
    field(focus).after(errorBox);
    field(focus).focus();
  } else {
    send.before(errorBox);
  }
}

/** Someone who already answered sees that instead of an empty form. */
function showThanks(reply: Saved): void {
  $('reply-title').textContent = reply.attending ? 'Thank you' : 'You’ll be missed';
  $('reply-by').hidden = true;
  $('thanks-body').textContent = reply.attending
    ? `I have your reply, ${firstName(reply.name)}. You said you are coming${reply.guestName && ` with ${reply.guestName}`}.`
    : `Thank you for letting me know, ${firstName(reply.name)}. If your plans change before replies close, you can change your answer here.`;
  $('countdown-link').hidden = !reply.attending;
  form.hidden = true;
  thanks.hidden = false;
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
  send.disabled = false;
  send.textContent = 'Send my reply';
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
    const res = await fetch('/api/rsvp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ...reply, editToken: loadSaved()?.editToken ?? '', website: field('leave-empty').value }),
    });
    const data = (await res.json().catch(() => ({}))) as { editToken?: string; error?: string };
    if (res.ok && data.editToken) {
      store({ ...reply, editToken: data.editToken });
      location.assign(`/thanks#${attending}`);
      return;
    }
    fail(data.error ?? 'Your reply did not go through. Wait a minute and try again.');
  } catch {
    fail('You seem to be offline. Check your connection and send it again.');
  }
  send.disabled = false;
  send.textContent = 'Send my reply';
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

function start(): void {
  const saved = loadSaved();
  if (saved && location.hash !== '#change') return showThanks(saved);
  showForm(saved);
  if (location.hash === '#change') {
    history.replaceState(null, '', location.pathname);
    const toForm = () => $('reply').scrollIntoView({ behavior: 'instant' });
    toForm();
    // The text above gets shorter once its fonts are in.
    void document.fonts.ready.then(toForm);
  }
}
start();
// The back button can bring this page back exactly as it was left, in the middle of sending.
window.addEventListener('pageshow', (e) => e.persisted && start());

loadEvent().then((info) => {
  if (!info) return;
  $('reply-by').textContent = `Please reply by ${formatDay(info.rsvpBy)}.`;
  if (info.hasPhoto) {
    const portrait = $<HTMLImageElement>('portrait');
    portrait.alt = 'Mark';
    portrait.src = '/api/photo';
    $('man').classList.add('uploaded');
  }
  if (!info.open) {
    const saved = loadSaved();
    form.hidden = true;
    $('change').hidden = true;
    $('hero-button').hidden = true;
    $('bar').hidden = true;
    if (saved && !saved.attending) $('thanks-body').textContent = `Thank you for letting me know, ${firstName(saved.name)}.`;
    if (thanks.hidden) {
      $('reply-title').textContent = 'Replies have closed';
      $('reply-by').textContent = `The last day to reply was ${formatDay(info.rsvpBy)}. If you already replied, you are all set. If not, please text me directly.`;
    }
  }
}, () => {
  // The invitation is complete without this. The form reports its own errors.
});
