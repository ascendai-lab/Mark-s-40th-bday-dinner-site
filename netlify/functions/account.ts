import type { Config, Context } from '@netlify/functions';
import { z } from 'zod';
import {
  clearAttempts, countAttempt, digest, emptyAccounts, endSession, hashPassword, newId, newToken,
  passwordMatches, publicUser, requireUser, sameSecret, startSession,
  type Accounts, type User,
} from '../lib/auth.ts';
import { body, handle, HttpError, json } from '../lib/http.ts';
import { read, update } from '../lib/store.ts';

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a full email address.')).pipe(z.string().max(200));
const password = z.string().min(10, 'Use at least 10 characters.').max(200);
const name = z.string().trim().min(1, 'Add a name.').max(60);

const SignIn = z.object({ email, password: z.string().max(200) });
const Setup = z.object({ code: z.string().max(200), name, email, password });
const Join = z.object({ token: z.string().max(100), email, password });
const NewInvite = z.object({ name, userId: z.string().max(40).optional() });
const Remove = z.object({ id: z.string().max(40) });

const INVITE_DAYS = 7;

/** The first account, and the way back in if the owner forgets the password. */
async function setup(req: Request, ip: string): Promise<Response> {
  const input = await body(req, Setup);
  const code = process.env.SETUP_CODE ?? '';
  if (code.length < 12) throw new HttpError(503, 'Setup is not switched on. Add SETUP_CODE in Netlify first.');
  await countAttempt(`setup ${ip}`);
  if (!sameSecret(input.code, code)) throw new HttpError(403, 'That setup code is not right.');

  const secret = await hashPassword(input.password);
  const id = await update<Accounts, string>('accounts', emptyAccounts, (a) => {
    if (a.users.some((u) => u.role !== 'owner' && u.email === input.email)) {
      throw new HttpError(409, 'Someone else already uses that email.');
    }
    const owner: User = {
      id: newId(), name: input.name, email: input.email, role: 'owner', ...secret,
    };
    // A new id signs out every browser that used the old password.
    return { value: { ...a, users: [owner, ...a.users.filter((u) => u.role !== 'owner')] }, result: owner.id };
  });
  await clearAttempts(`setup ${ip}`);
  return json({ ok: true }, 200, { 'set-cookie': await startSession(req, id) });
}

async function signIn(req: Request, ip: string): Promise<Response> {
  const input = await body(req, SignIn);
  const key = `${ip} ${input.email}`;
  await countAttempt(key);
  const user = (await read<Accounts>('accounts'))?.users.find((u) => u.email === input.email);
  if (!(await passwordMatches(user, input.password))) {
    throw new HttpError(401, 'That email and password do not match.');
  }
  await clearAttempts(key);
  return json({ ok: true }, 200, { 'set-cookie': await startSession(req, user!.id) });
}

/** Someone opens their invite link and picks a password. The link works once. */
async function join(req: Request): Promise<Response> {
  const input = await body(req, Join);
  const secret = await hashPassword(input.password);
  const id = await update<Accounts, string>('accounts', emptyAccounts, (a) => {
    const invite = a.invites.find((i) => i.tokenHash === digest(input.token));
    if (!invite || invite.expiresAt < Date.now()) {
      throw new HttpError(410, 'This link has been used or has expired. Ask for a new one.');
    }
    const others = a.users.filter((u) => u.id !== invite.userId);
    if (others.some((u) => u.email === input.email)) {
      throw new HttpError(409, 'Someone already uses that email.');
    }
    const user: User = { id: newId(), name: invite.name, email: input.email, role: 'planner', ...secret };
    return {
      value: { users: [...others, user], invites: a.invites.filter((i) => i !== invite) },
      result: user.id,
    };
  });
  return json({ ok: true }, 200, { 'set-cookie': await startSession(req, id) });
}

async function people(req: Request): Promise<Response> {
  const me = await requireUser(req);
  if (me.role !== 'owner') throw new HttpError(403, 'Only Mark can manage sign-ins.');

  if (req.method === 'GET') {
    const a = (await read<Accounts>('accounts')) ?? emptyAccounts();
    return json({
      users: a.users.map(publicUser),
      invites: a.invites
        .filter((i) => i.expiresAt > Date.now())
        .map(({ id, name, expiresAt }) => ({ id, name, expiresAt })),
    });
  }

  if (req.method === 'DELETE') {
    const { id } = await body(req, Remove);
    await update<Accounts, null>('accounts', emptyAccounts, (a) => ({
      value: {
        users: a.users.filter((u) => u.id !== id || u.role === 'owner'),
        invites: a.invites.filter((i) => i.id !== id),
      },
      result: null,
    }));
    return json({ ok: true });
  }

  const input = await body(req, NewInvite);
  const token = newToken();
  await update<Accounts, null>('accounts', emptyAccounts, (a) => {
    if (input.userId && !a.users.some((u) => u.id === input.userId && u.role === 'planner')) {
      throw new HttpError(404, 'That person no longer has a sign-in.');
    }
    const invite = {
      id: newId(), tokenHash: digest(token), userId: input.userId, name: input.name,
      expiresAt: Date.now() + INVITE_DAYS * 86_400_000,
    };
    return {
      value: { ...a, invites: [...a.invites.filter((i) => i.expiresAt > Date.now()), invite].slice(-20) },
      result: null,
    };
  });
  return json({ token });
}

export default handle(async (req, ctx: Context) => {
  const route = `${req.method} ${new URL(req.url).pathname.replace('/api/account/', '')}`;
  switch (route) {
    case 'POST setup': return setup(req, ctx.ip);
    case 'POST sign-in': return signIn(req, ctx.ip);
    case 'POST join': return join(req);
    case 'POST sign-out': return json({ ok: true }, 200, { 'set-cookie': await endSession(req) });
    case 'GET people':
    case 'POST people':
    case 'DELETE people': return people(req);
    default: throw new HttpError(404, 'Not found.');
  }
});

export const config: Config = {
  path: '/api/account/*',
  rateLimit: { windowSize: 60, windowLimit: 30, aggregateBy: ['ip', 'domain'] },
};
