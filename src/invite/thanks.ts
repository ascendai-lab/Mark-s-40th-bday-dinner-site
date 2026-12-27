import './invite.css';
import { EVENT, GOOGLE_CALENDAR_URL, localDate, MAPS_URL, timeLeft } from '../../shared/event.ts';
import { $, firstName, loadEvent, loadSaved } from './reply.ts';

$<HTMLAnchorElement>('google').href = GOOGLE_CALENDAR_URL;
$<HTMLAnchorElement>('directions').href = MAPS_URL;

const saved = loadSaved();
// The form adds #yes or #no in case this browser refuses to store the reply. It is taken off
// again so that a copied link does not thank somebody who has not answered.
const answer = saved ? (saved.attending ? 'yes' : 'no') : location.hash.slice(1);
history.replaceState(null, '', location.pathname);

if (answer === 'yes' || answer === 'no') {
  const coming = answer === 'yes';
  $('body').textContent = coming
    ? 'I have your reply, and I will text you if I have any questions. I look forward to seeing you there!'
    : 'Thank you for letting me know. You will be missed. If your plans change before replies close, you can change your answer here.';
  $('evening').hidden = !coming;
  $('rsvp').hidden = true;
} else {
  $('title').textContent = 'Countdown';
  $('body').textContent = 'Have you replied yet? I would love to know if you can make it.';
  $('change').hidden = true;
}

if (saved) {
  const first = firstName(saved.name);
  $('first').textContent = first;
  // Long names get smaller letters so they stay on one line.
  $('first').style.setProperty('--letters', String(first.length));
  if (saved.attending) {
    $('ticket-names').textContent = saved.guestName ? `${saved.name} and ${saved.guestName}` : saved.name;
    $('ticket-seats').textContent = saved.guestName ? '2' : '1';
    $('seats').hidden = false;
  }
}

function tick(): void {
  const now = Date.now();
  const left = timeLeft(now);
  $('countdown').hidden = !left;
  $('tonight').hidden = left !== null || localDate(new Date(now)) !== EVENT.startsAt.slice(0, 10);
  if (!left) return;
  for (const unit of ['days', 'hours', 'minutes', 'seconds'] as const) {
    $(unit).textContent = String(left[unit]).padStart(unit === 'days' ? 1 : 2, '0');
  }
  // Wait for the next whole second instead of a full one, so the numbers never skip.
  setTimeout(tick, 1000 - (now % 1000));
}
tick();

loadEvent().then((info) => {
  if (!info || info.open) return;
  $('change').hidden = true;
  $('rsvp').hidden = true;
  if (!answer) $('body').textContent = 'Replies have closed. Please text me directly.';
}, () => {
  // The invitation says so too if replies have closed.
});
