import type { Answer, Guest, Rsvp, RsvpInput } from '../../shared/schema.ts';

export interface Stamp {
  id: string;
  editHash: string;
  at: string;
}

/** Enough for the whole guest list many times over, and a ceiling on junk. */
export const MAX_REPLIES = 400;

const answerFrom = (i: RsvpInput): Answer => ({
  name: i.name,
  attending: i.attending,
  maybe: i.maybe && !i.attending,
  guestName: i.attending ? i.guestName : '',
  dietary: i.attending ? i.dietary : '',
  message: i.message,
});

/**
 * Decide what a reply from the invitation does.
 *  - The number is on the guest list: it counts right away.
 *  - The number is not on the list: it waits for the hosts.
 *  - The number already replied: only the browser that sent the first reply can change
 *    it. Anyone else's version is held next to it for the hosts to look at.
 */
export function applyReply(
  replies: Rsvp[],
  guests: Guest[],
  input: RsvpInput,
  providedHash: string,
  stamp: Stamp,
): Rsvp[] | 'full' {
  const answer = answerFrom(input);
  const existing = replies.find((r) => r.phone === input.phone);

  if (existing) {
    const owns = existing.editHash !== undefined && existing.editHash === providedHash;
    const next: Rsvp = owns
      ? { ...existing, ...answer, editHash: stamp.editHash, updatedAt: stamp.at }
      : { ...existing, proposed: { ...answer, editHash: stamp.editHash, at: stamp.at } };
    return replies.map((r) => (r === existing ? next : r));
  }

  if (replies.length >= MAX_REPLIES) return 'full';
  const invited = guests.some((g) => g.phone !== '' && g.phone === input.phone);
  return [
    ...replies,
    {
      ...answer,
      id: stamp.id,
      phone: input.phone,
      status: invited ? 'confirmed' : 'pending',
      editHash: stamp.editHash,
      createdAt: stamp.at,
      updatedAt: stamp.at,
    },
  ];
}

export type Decision = 'confirm' | 'decline' | 'wait' | 'accept-change' | 'dismiss-change';

export function decide(reply: Rsvp, decision: Decision, at: string): Rsvp {
  const { proposed, ...rest } = reply;
  switch (decision) {
    case 'confirm':
      return { ...reply, status: 'confirmed', updatedAt: at };
    case 'decline':
      return { ...reply, status: 'declined', updatedAt: at };
    case 'wait':
      return { ...reply, status: 'pending', updatedAt: at };
    case 'dismiss-change':
      return rest;
    case 'accept-change': {
      if (!proposed) return reply;
      const { at: _sent, ...answer } = proposed;
      return { ...rest, ...answer, updatedAt: at };
    }
  }
}

/** Replies that were waiting or declined are counted once their number is added to the guest list. */
export function confirmInvited(replies: Rsvp[], phone: string, at: string): Rsvp[] {
  if (!phone) return replies;
  return replies.map((r) =>
    r.phone === phone && r.status !== 'confirmed' ? { ...r, status: 'confirmed', updatedAt: at } : r,
  );
}
