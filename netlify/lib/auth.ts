import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { PublicUser } from '../../shared/schema.ts';
import { HttpError } from './http.ts';
import { read, remove, update, write } from './store.ts';

const derive = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;

export interface User extends PublicUser {
  salt: string;
  hash: string;
}
export interface Invite {
  id: string;
  tokenHash: string;
  /** Set when the link resets an existing person's password. */
  userId?: string;
  name: string;
  expiresAt: number;
}
export interface Accounts {
  users: User[];
  invites: Invite[];
}
interface Session {
  userId: string;
  expiresAt: number;
}

const COOKIE = 'planner_session';
const SESSION_DAYS = 30;
const DAY = 86_400_000;

export const newToken = () => randomBytes(32).toString('base64url');
export const newId = () => randomBytes(9).toString('base64url');
export const digest = (value: string) => createHash('sha256').update(value).digest('hex');
export const emptyAccounts = (): Accounts => ({ users: [], invites: [] });

export function sameSecret(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)));
}

export async function hashPassword(password: string, salt = randomBytes(16)) {
  const key = await derive(password.normalize('NFKC'), salt, 64);
  return { salt: salt.toString('base64'), hash: key.toString('base64') };
}

const DUMMY_SALT = Buffer.alloc(16).toString('base64');

/** Takes the same time whether or not the email exists. */
export async function passwordMatches(user: User | undefined, password: string): Promise<boolean> {
  const { hash } = await hashPassword(password, Buffer.from(user?.salt ?? DUMMY_SALT, 'base64'));
  return user !== undefined && sameSecret(hash, user.hash);
}

export const publicUser = ({ id, name, email, role }: User): PublicUser => ({ id, name, email, role });

function cookieToken(req: Request): string | null {
  const pair = (req.headers.get('cookie') ?? '')
    .split(/;\s*/)
    .find((c) => c.startsWith(`${COOKIE}=`));
  return pair ? pair.slice(COOKIE.length + 1) : null;
}

function cookie(req: Request, value: string, maxAge: number): string {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

export async function startSession(req: Request, userId: string): Promise<string> {
  const token = newToken();
  const session: Session = { userId, expiresAt: Date.now() + SESSION_DAYS * DAY };
  await write(`sessions/${digest(token)}`, session);
  return cookie(req, token, SESSION_DAYS * 86_400);
}

export async function endSession(req: Request): Promise<string> {
  const token = cookieToken(req);
  if (token) await remove(`sessions/${digest(token)}`);
  return cookie(req, '', 0);
}

export async function requireUser(req: Request): Promise<PublicUser> {
  const token = cookieToken(req);
  const session = token ? await read<Session>(`sessions/${digest(token)}`) : null;
  if (!session || session.expiresAt < Date.now()) throw new HttpError(401, 'Please sign in.');
  const accounts = await read<Accounts>('accounts');
  const user = accounts?.users.find((u) => u.id === session.userId);
  if (!user) throw new HttpError(401, 'Please sign in.');
  return publicUser(user);
}

interface Attempts {
  count: number;
  resetAt: number;
}

/** At most `max` tries per name in 15 minutes, counted before the password is checked. */
export async function countAttempt(name: string, max = 10): Promise<void> {
  const now = Date.now();
  const count = await update<Attempts, number>(
    `attempts/${digest(name)}`,
    () => ({ count: 0, resetAt: 0 }),
    (a) => {
      const next =
        a.resetAt < now
          ? { count: 1, resetAt: now + 15 * 60_000 }
          : { ...a, count: a.count + 1 };
      return { value: next, result: next.count };
    },
  );
  if (count > max) throw new HttpError(429, 'Too many tries. Wait 15 minutes and try again.');
}

export const clearAttempts = (name: string) => remove(`attempts/${digest(name)}`);
