import { describe, expect, it } from 'vitest';
import { normalizePhone } from '../shared/phone.ts';
import { countReplies, RsvpInput, type Guest, type Rsvp } from '../shared/schema.ts';
import { applyReply, confirmInvited, decide, MAX_REPLIES } from '../netlify/lib/replies.ts';

const guest: Guest = { id: 'guest1', name: 'Ann Lee', phone: '8565550101', group: '', notes: '', invitedAt: '' };
const input = (over = {}) =>
  RsvpInput.parse({ phone: '(856) 555-0101', name: 'Ann Lee', attending: true, guestName: 'Bo Lee', ...over });
const stamp = (n: number) => ({ id: `reply${n}`, editHash: `hash${n}`, at: `2027-01-0${n}` });
const reply = (list: Rsvp[] | 'full') => (list as Rsvp[])[0]!;

describe('phone numbers', () => {
  it.each(['8565550101', '(856) 555-0101', '+1 856 555 0101', '1-856-555-0101'])('reads %s', (v) =>
    expect(normalizePhone(v)).toBe('8565550101'));
  it.each(['555-0101', '', '0565550101', '85655501012'])('rejects "%s"', (v) => expect(normalizePhone(v)).toBeNull());
  it('keeps numbers from other countries', () => expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958'));
});

describe('replies', () => {
  it('counts a number on the guest list right away', () =>
    expect(reply(applyReply([], [guest], input(), '', stamp(1))).status).toBe('confirmed'));

  it('holds a number that is not on the list', () =>
    expect(reply(applyReply([], [], input(), '', stamp(1))).status).toBe('pending'));

  it('lets the same browser change its reply', () => {
    const first = applyReply([], [guest], input(), '', stamp(1)) as Rsvp[];
    const next = reply(applyReply(first, [guest], input({ attending: false }), 'hash1', stamp(2)));
    expect(next).toMatchObject({ id: 'reply1', attending: false, guestName: '', editHash: 'hash2' });
  });

  it('keeps a maybe apart from a yes and a no, and lets it become a yes', () => {
    const first = applyReply([], [guest], input({ attending: false, maybe: true }), '', stamp(1)) as Rsvp[];
    expect(first[0]).toMatchObject({ attending: false, maybe: true, guestName: '', status: 'confirmed' });
    expect(countReplies(first)).toMatchObject({ coming: 0, maybe: 1, notComing: 0 });
    const next = applyReply(first, [guest], input(), 'hash1', stamp(2)) as Rsvp[];
    expect(countReplies(next)).toMatchObject({ coming: 2, maybe: 0, notComing: 0 });
  });

  it('still reads a no that was saved before there was a maybe', () => {
    const { maybe: _, ...old } = reply(applyReply([], [guest], input({ attending: false }), '', stamp(1)));
    expect(countReplies([old])).toMatchObject({ coming: 0, maybe: 0, notComing: 1 });
  });

  it('does not let anyone else overwrite a reply', () => {
    const first = applyReply([], [guest], input(), '', stamp(1)) as Rsvp[];
    for (const wrong of ['', 'guess']) {
      const next = reply(applyReply(first, [guest], input({ name: 'Not Ann' }), wrong, stamp(2)));
      expect(next).toMatchObject({ name: 'Ann Lee', attending: true, proposed: { name: 'Not Ann' } });
    }
  });

  it('protects replies the hosts typed in, which have no browser behind them', () => {
    const typed = [{ ...reply(applyReply([], [guest], input(), '', stamp(1))), editHash: undefined }];
    expect(reply(applyReply(typed, [guest], input({ name: 'Not Ann' }), '', stamp(2))).name).toBe('Ann Lee');
  });

  it('applies or drops a held change, and hands editing to the approved browser', () => {
    const first = applyReply([], [guest], input(), '', stamp(1)) as Rsvp[];
    const held = reply(applyReply(first, [guest], input({ guestName: 'Cy Lee' }), '', stamp(2)));
    expect(decide(held, 'accept-change', 'now')).toMatchObject({ guestName: 'Cy Lee', editHash: 'hash2' });
    expect(decide(held, 'accept-change', 'now').proposed).toBeUndefined();
    expect(decide(held, 'dismiss-change', 'now')).toMatchObject({ guestName: 'Bo Lee', editHash: 'hash1' });
  });

  it('confirms a waiting or declined reply once the number joins the guest list', () => {
    const waiting = applyReply([], [], input(), '', stamp(1)) as Rsvp[];
    expect(confirmInvited(waiting, '8565550101', 'now')[0]!.status).toBe('confirmed');
    const declined = waiting.map((r) => ({ ...r, status: 'declined' as const }));
    expect(confirmInvited(declined, '8565550101', 'now')[0]!.status).toBe('confirmed');
    expect(decide(declined[0]!, 'wait', 'now').status).toBe('pending');
  });

  it('stops taking new numbers when full', () => {
    const many = Array.from({ length: MAX_REPLIES }, (_, i) => ({ phone: `x${i}` }) as Rsvp);
    expect(applyReply(many, [], input(), '', stamp(1))).toBe('full');
  });
});
