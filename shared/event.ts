/** The facts of the evening. Change them here and every page follows. */
export const EVENT = {
  host: 'Mark',
  /** 5:00 PM Eastern on Saturday, February 27, 2027. */
  startsAt: '2027-02-27T17:00:00-05:00',
  /** Only used to size the calendar entry. It is not shown to guests. */
  calendarEndsAt: '2027-02-27T21:00:00-05:00',
  timeZone: 'America/New_York',
  dateLong: 'Saturday, February 27, 2027',
  time: '5:00 PM',
  venue: 'Vineland Fire Department, Station 3',
  street: '185 West Forest Grove Road',
  city: 'Vineland, New Jersey 08360',
  /** Last day guests can reply, as a New Jersey calendar date. */
  rsvpBy: '2027-01-27',
} as const;

export const MAPS_URL =
  'https://www.google.com/maps/dir/?api=1&destination=' +
  encodeURIComponent(`${EVENT.street}, ${EVENT.city}`);

const calendarStamp = (iso: string) => new Date(iso).toISOString().replace(/[-:]|\.\d+/g, '');

/** The same entry as dinner.ics, for phones that keep their calendar with Google. */
export const GOOGLE_CALENDAR_URL =
  'https://calendar.google.com/calendar/render?' +
  new URLSearchParams({
    action: 'TEMPLATE',
    text: `${EVENT.host}’s 40th birthday dinner`,
    dates: `${calendarStamp(EVENT.startsAt)}/${calendarStamp(EVENT.calendarEndsAt)}`,
    location: `${EVENT.venue}, ${EVENT.street}, ${EVENT.city}`,
    details: 'Formal attire. Dinner starts at 5:00 PM.',
  }).toString();

/** What is left until the dinner starts, or null once it has. */
export function timeLeft(now: number) {
  const left = Math.ceil((Date.parse(EVENT.startsAt) - now) / 1000);
  if (left <= 0) return null;
  return {
    days: Math.floor(left / 86_400),
    hours: Math.floor(left / 3600) % 24,
    minutes: Math.floor(left / 60) % 60,
    seconds: left % 60,
  };
}

/** Today's date in New Jersey as YYYY-MM-DD, so deadlines end at local midnight. */
export function localDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function repliesOpen(rsvpBy: string, now: Date): boolean {
  return localDate(now) <= rsvpBy;
}

/** "2027-01-27" to "January 27". */
export function formatDay(day: string, withYear = false): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(new Date(Date.UTC(y!, m! - 1, d!)));
}
