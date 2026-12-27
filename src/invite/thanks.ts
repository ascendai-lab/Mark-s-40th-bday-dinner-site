import './invite.css';
import './confetti.ts';
import { answerOf } from '../../shared/answer.ts';
import { EVENT, formatDay, GOOGLE_CALENDAR_URL, localDate, MAPS_URL, timeLeft } from '../../shared/event.ts';
import { $, firstName, loadEvent, loadSaved } from './reply.ts';

$<HTMLAnchorElement>('google').href = GOOGLE_CALENDAR_URL;
$<HTMLAnchorElement>('directions').href = MAPS_URL;

const saved = loadSaved();
// The form adds #yes, #maybe or #no in case this browser refuses to store the reply. It is taken off
// again so that a copied link does not thank somebody who has not answered.
const answer = saved ? answerOf(saved) : location.hash.slice(1);
history.replaceState(null, '', location.pathname);

const maybeText = (day: string) => `I have you down as a maybe. Please let me know for sure by ${day}, so I can save your seat.`;

if (answer === 'maybe') {
  $('body').textContent = maybeText(formatDay(EVENT.rsvpBy));
  $('rsvp').textContent = 'Update my RSVP';
  $<HTMLAnchorElement>('rsvp').href = '/#change';
  $('change').hidden = true;
} else if (answer === 'yes' || answer === 'no') {
  const coming = answer === 'yes';
  $('body').textContent = coming
    ? 'I have your reply, and I will text you if I have any questions. I look forward to seeing you there!'
    : 'Thank you for letting me know. You will be missed. If your plans change before replies close, you can change your answer here.';
  $('evening').hidden = !coming;
  $('rsvp').hidden = true;
} else {
  $('title').textContent = 'Countdown';
  $('body').textContent = 'If you already replied, you are all set. If not, I would love to know if you can make it.';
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
  const today = localDate(new Date(now)) === EVENT.startsAt.slice(0, 10);
  $('tonight').hidden = left !== null || !today;
  $('calendar').hidden = !left;
  $('google').hidden = !left;
  if (!left) {
    if (answer === 'yes' && !today) $('body').textContent = 'Thank you for celebrating with me!';
    return;
  }
  for (const unit of ['days', 'hours', 'minutes', 'seconds'] as const) {
    $(unit).textContent = String(left[unit]).padStart(unit === 'days' ? 1 : 2, '0');
    $(`${unit}-word`).textContent = left[unit] === 1 ? unit.slice(0, -1) : unit;
  }
  // Wait for the next whole second instead of a full one, so the numbers never skip.
  setTimeout(tick, 1000 - (now % 1000));
}
tick();

loadEvent().then((info) => {
  if (!info) return;
  if (info.open) {
    if (answer === 'maybe') $('body').textContent = maybeText(formatDay(info.rsvpBy));
    return;
  }
  $('change').hidden = true;
  $('rsvp').hidden = true;
  if (answer === 'no') $('body').textContent = 'Thank you for letting me know. You will be missed.';
  if (answer === 'maybe') $('body').textContent = 'Replies have closed, and I have you down as a maybe. Please text me directly to let me know.';
  if (!answer) $('body').textContent = 'Replies have closed. If you already replied, you are all set. If not, please text me directly.';
}, () => {
  // The invitation says so too if replies have closed.
});
