/**
 * Authentication service — SERVER-SIDE ONLY.
 * Sign-in, sign-out, password change and account provisioning.
 *
 * Sign-in reads credentials through the privileged connection (they are
 * never visible to `app_user`). Errors never reveal whether an email
 * exists: unknown email, wrong password and disabled account all get the
 * same message and take the same time.
 */
import type { Db, Queryable } from '../db/client.ts';
import { ApiError } from '../api/errors.ts';
import { checkPasswordPolicy, dummyHash, generatePassword, hashPassword, verifyPassword } from './password.ts';
import { createSession, revokeSession, revokeUserSessions, validIp, type SessionMeta } from './session.ts';
import { enterPrincipal, manageableRoles, requirePermission, type Principal, type Role } from './authz.ts';

export const LOCKOUT = { maxFailures: 5, lockMs: 15 * 60_000 } as const;
export const IP_THROTTLE = { maxFailures: 30, windowMinutes: 15 } as const;

export const AUTH_ERRORS = {
  invalidCredentials: () => new ApiError('UNAUTHORIZED', 'Email or password is incorrect.', undefined, 'invalid_credentials'),
  locked: () => new ApiError('RATE_LIMITED', 'Too many failed attempts. Try again in 15 minutes.', undefined, 'account_locked'),
  throttled: () => new ApiError('RATE_LIMITED', 'Too many sign-in attempts from this network. Try again later.', undefined, 'too_many_attempts'),
  passwordChangeRequired: () => new ApiError('FORBIDDEN', 'Please choose a new password to continue.', undefined, 'password_change_required'),
};

type AuthEvent = 'login_succeeded' | 'login_failed' | 'login_locked' | 'login_throttled' | 'logout' | 'password_changed' | 'user_created' | 'user_disabled';

async function record(db: Queryable, event: AuthEvent, userId: string | null, ip?: string | null, requestId?: string | null) {
  await db.query(`insert into app.auth_events (event, user_id, ip, request_id) values ($1, $2, $3, $4)`,
    [event, userId, validIp(ip), requestId ?? null]);
}

interface LoginRow {
  id: string; role_code: Role; is_active: boolean; email: string; full_name: string;
  customer_id: string | null; must_change_password: boolean;
  password_hash: string | null; failed_attempts: number | null; locked_until: string | null;
}

export interface LoginResult {
  token: string;
  expiresAt: string;
  user: { id: string; email: string; fullName: string; role: Role; mustChangePassword: boolean };
}

export async function login(db: Db, input: { email: string; password: string }, meta: SessionMeta & { requestId?: string } = {}): Promise<LoginResult> {
  const email = input.email.trim().toLowerCase();
  const ip = validIp(meta.ip);

  if (ip) {
    const [t] = await db.query<{ n: number }>(
      `select count(*)::int as n from app.auth_events
        where ip = $1 and event = 'login_failed' and occurred_at > now() - make_interval(mins => $2)`,
      [ip, IP_THROTTLE.windowMinutes]);
    if (t.n >= IP_THROTTLE.maxFailures) {
      await record(db, 'login_throttled', null, ip, meta.requestId);
      throw AUTH_ERRORS.throttled();
    }
  }

  const [u] = await db.query<LoginRow>(
    `select u.id, u.role_code, u.is_active, u.email, u.full_name, u.customer_id, u.must_change_password,
            c.password_hash, c.failed_attempts, c.locked_until
       from app.users u left join app.user_credentials c on c.user_id = u.id
      where lower(u.email) = $1`, [email]);

  if (!u || !u.password_hash) {
    await verifyPassword(input.password, await dummyHash());
    await record(db, 'login_failed', null, ip, meta.requestId);
    throw AUTH_ERRORS.invalidCredentials();
  }
  if (u.locked_until && Date.parse(u.locked_until) > Date.now()) {
    await record(db, 'login_locked', u.id, ip, meta.requestId);
    throw AUTH_ERRORS.locked();
  }

  const ok = await verifyPassword(input.password, u.password_hash);
  if (!ok || !u.is_active) {
    if (!ok) {
      const failures = (u.failed_attempts ?? 0) + 1;
      const lock = failures >= LOCKOUT.maxFailures;
      await db.query(
        `update app.user_credentials set failed_attempts = $2, locked_until = $3 where user_id = $1`,
        [u.id, lock ? 0 : failures, lock ? new Date(Date.now() + LOCKOUT.lockMs).toISOString() : null]);
    }
    await record(db, 'login_failed', u.id, ip, meta.requestId);
    throw AUTH_ERRORS.invalidCredentials();
  }

  return db.transaction(async (tx) => {
    await tx.query(`update app.user_credentials set failed_attempts = 0, locked_until = null where user_id = $1`, [u.id]);
    await tx.query(`update app.users set last_login_at = now() where id = $1`, [u.id]);
    const s = await createSession(tx, u.id, u.role_code, meta);
    await record(tx, 'login_succeeded', u.id, ip, meta.requestId);
    return {
      token: s.token,
      expiresAt: s.expiresAt,
      user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role_code, mustChangePassword: u.must_change_password },
    };
  }, { actorType: u.role_code === 'customer' ? 'customer' : 'user', actorId: u.id, requestId: meta.requestId ?? 'login' });
}

export async function logout(db: Db, principal: Principal, meta: SessionMeta & { requestId?: string } = {}): Promise<void> {
  await revokeSession(db, principal.sessionId, 'logout');
  await record(db, 'logout', principal.userId, meta.ip, meta.requestId);
}

/** Change your own password; signs out every other session. */
export async function changePassword(db: Db, principal: Principal, input: { currentPassword: string; newPassword: string }, meta: SessionMeta & { requestId?: string } = {}): Promise<void> {
  const [c] = await db.query<{ password_hash: string }>(`select password_hash from app.user_credentials where user_id = $1`, [principal.userId]);
  if (!c || !(await verifyPassword(input.currentPassword, c.password_hash))) {
    throw new ApiError('VALIDATION_ERROR', 'Your current password is incorrect.', [{ field: 'currentPassword', issue: 'is incorrect' }]);
  }
  checkPasswordPolicy(input.newPassword, principal.email);
  if (input.newPassword === input.currentPassword) {
    throw new ApiError('VALIDATION_ERROR', 'Choose a stronger password.', [{ field: 'newPassword', issue: 'must differ from the current password' }]);
  }
  const hash = await hashPassword(input.newPassword);
  await db.transaction(async (tx) => {
    await tx.query(`update app.user_credentials set password_hash = $2, password_changed_at = now(), failed_attempts = 0, locked_until = null where user_id = $1`, [principal.userId, hash]);
    await tx.query(`update app.users set must_change_password = false where id = $1`, [principal.userId]);
    await revokeUserSessions(tx, principal.userId, 'password_changed', principal.sessionId);
    await record(tx, 'password_changed', principal.userId, meta.ip, meta.requestId);
  }, { actorType: principal.role === 'customer' ? 'customer' : 'user', actorId: principal.userId, requestId: meta.requestId ?? null });
}

export interface NewAccount {
  role: Role;
  email: string;
  fullName: string;
  phone?: string | null;
  /** Provide for demo/test provisioning; otherwise a temporary password is generated. */
  password?: string;
  preferredLanguage?: 'en' | 'es';
}

export interface CreatedAccount {
  userId: string;
  customerId: string | null;
  staffId: string | null;
  /** Only when generated: show once, never store. */
  temporaryPassword?: string;
}

/**
 * Insert a user (+ customer or staff record) and its credentials in one
 * transaction. `tx` must be privileged (system provisioning) — or the
 * caller enters a principal first so RLS checks the user insert.
 */
async function insertAccount(tx: Queryable, a: NewAccount, hash: string, mustChange: boolean, enterAs?: Principal): Promise<CreatedAccount> {
  if (enterAs) await enterPrincipal(tx, enterAs);
  let customerId: string | null = null;
  let staffId: string | null = null;
  if (a.role === 'customer') {
    const [c] = await tx.query<{ id: string }>(
      `insert into app.customers (full_name, email, phone, preferred_language) values ($1, $2, $3, $4) returning id`,
      [a.fullName, a.email, a.phone ?? null, a.preferredLanguage ?? 'en']);
    customerId = c.id;
  }
  const [u] = await tx.query<{ id: string }>(
    `insert into app.users (email, full_name, phone, role_code, customer_id, must_change_password)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [a.email, a.fullName, a.phone ?? null, a.role, customerId, mustChange]);
  if (a.role === 'staff') {
    const [s] = await tx.query<{ id: string }>(
      `insert into app.staff_members (user_id, full_name, phone) values ($1, $2, $3) returning id`, [u.id, a.fullName, a.phone ?? null]);
    staffId = s.id;
  }
  if (enterAs) await tx.query('reset role');   // credentials are never writable by app_user
  await tx.query(`insert into app.user_credentials (user_id, password_hash) values ($1, $2)`, [u.id, hash]);
  await record(tx, 'user_created', u.id);
  return { userId: u.id, customerId, staffId };
}

function prepare(a: NewAccount): NewAccount {
  const email = a.email.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'email', issue: 'Enter a valid email address.' }]);
  const fullName = a.fullName.trim();
  if (!fullName || fullName.length > 120) throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: 'fullName', issue: 'is required' }]);
  if (a.password !== undefined) checkPasswordPolicy(a.password, email, 'password');
  return { ...a, email, fullName };
}

/** Provision an account from the CLI / seed scripts (no signed-in user). */
export async function provisionAccount(db: Db, input: NewAccount, requestId = 'provision'): Promise<CreatedAccount> {
  const a = prepare(input);
  const password = a.password ?? generatePassword();
  const hash = await hashPassword(password);
  const created = await db.transaction((tx) => insertAccount(tx, a, hash, a.password === undefined),
    { actorType: 'system', requestId });
  return a.password === undefined ? { ...created, temporaryPassword: password } : created;
}

/**
 * An administrator creates an account. Code checks the role first;
 * the user insert then runs under RLS as that administrator.
 * Always issues a temporary password the new user must change.
 */
export async function createAccountAs(db: Db, actor: Principal, input: NewAccount, requestId?: string): Promise<CreatedAccount> {
  requirePermission(actor, 'users.manage');
  if (!manageableRoles(actor).includes(input.role)) {
    throw new ApiError('FORBIDDEN', "You don't have access to that.", undefined, 'not_permitted');
  }
  const a = prepare({ ...input, password: undefined });
  const password = generatePassword();
  const hash = await hashPassword(password);
  const created = await db.transaction((tx) => insertAccount(tx, a, hash, true, actor),
    { actorType: 'user', actorId: actor.userId, requestId: requestId ?? null });
  return { ...created, temporaryPassword: password };
}

/** Disable an account and end its sessions (RLS decides who may). */
export async function disableAccountAs(db: Db, actor: Principal, userId: string, requestId?: string): Promise<void> {
  requirePermission(actor, 'users.manage');
  if (userId === actor.userId) throw new ApiError('BAD_REQUEST', 'You cannot disable your own account.', undefined, 'self_disable');
  await db.transaction(async (tx) => {
    await enterPrincipal(tx, actor);
    const rows = await tx.query(`update app.users set is_active = false where id = $1 returning id`, [userId]);
    if (!rows.length) throw new ApiError('NOT_FOUND', 'That account was not found.');
    await tx.query('reset role');
    await revokeUserSessions(tx, userId, 'user_disabled');
    await record(tx, 'user_disabled', userId, null, requestId);
  }, { actorType: 'user', actorId: actor.userId, requestId: requestId ?? null });
}
