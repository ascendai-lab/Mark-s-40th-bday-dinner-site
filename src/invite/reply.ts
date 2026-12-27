/** The reply sent from this browser, kept so the guest can see it again or change it. */
export interface Saved {
  editToken: string;
  name: string;
  phone: string;
  attending: boolean;
  maybe?: boolean;
  guestName: string;
  dietary: string;
  message: string;
}

const KEY = 'mark40.reply';

export function loadSaved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
  } catch {
    return null;
  }
}

export function store(reply: Saved): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(reply));
  } catch {
    // Private browsing can refuse storage. The reply itself is already saved.
  }
}

export const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const firstName = (name: string) => name.trim().split(/\s+/)[0]!;

export interface EventInfo {
  rsvpBy: string;
  open: boolean;
  hasPhoto: boolean;
}

export async function loadEvent(): Promise<EventInfo | null> {
  const res = await fetch('/api/event');
  return res.ok ? ((await res.json()) as EventInfo) : null;
}
