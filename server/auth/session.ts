/**
 * Sessions and cookies — SERVER-SIDE ONLY.
 *
 * The browser keeps an opaque random token in an HttpOnly, Secure,
 * SameSite=Lax `__Host-` cookie. The database stores only the token's
 * SHA-256, so a database leak does not leak usable sessions.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { Queryable } from '../db/client.ts';
import { ApiError } from '../api/errors.ts';
import type { Principal, Role } from './authz.ts';

export const SESSION_COOKIE = '__Host-tct_session';

/** Idle and absolute lifetimes. Team accounts get shorter sessions. */
export const SESSION_POLICY = {
  team: { idleMs: 2 * 3600_000, absoluteMs: 12 * 3600_000 },
  customer: { idleMs: 3 * 86400_000, absoluteMs: 14 * 86400_000 },
} as const;
const SLIDE_AFTER_MS = 60_000;

export function policyFor(role: Role) {
  return role === 'customer' ? SESSION_POLICY.customer : SESSION_POLICY.team;
}

export const newToken = (): string => randomBytes(32).toString('base64url');
export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

export function readSessionToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === SESSION_COOKIE) {
      const v = part.slice(i + 1).trim();
      return /^[A-Za-z0-9_-]{43}$/.test(v) ? v : null;
    }
  }
  return null;
}

export function sessionCookie(token: string, maxAgeSeconds: number): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`;
}
export const clearSessionCookie = (): string => `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;

export interface SessionMeta { ip?: string | null; userAgent?: string | null }

export async function createSession(db: Queryable, userId: string, role: Role, meta: SessionMeta = {}) {
  const token = newToken();
  const policy = policyFor(role);
  const now = Date.now();
  const expiresAt = new Date(now + policy.absoluteMs).toISOString();
  const idleAt = new Date(Math.min(now + policy.idleMs, now + policy.absoluteMs)).toISOString();
  const [row] = await db.query<{ id: string }>(
    `insert into app.sessions (user_id, token_hash, idle_expires_at, expires_at, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [userId, hashToken(token), idleAt, expiresAt, validIp(meta.ip), meta.userAgent?.slice(0, 300) ?? null],
  );
  return { token, sessionId: row.id, expiresAt, idleExpiresAt: idleAt };
}

interface SessionRow {
  session_id: string; user_id: string; revoked_at: string | null; expires_at: string; idle_expires_at: string;
  last_seen_at: string; role_code: Role; is_active: boolean; email: string; full_name: string;
  customer_id: string | null; staff_id: string | null; must_change_password: boolean;
}

export const SESSION_ERRORS = {
  missing: () => new ApiError('UNAUTHORIZED', 'Please sign in to continue.', undefined, 'not_signed_in'),
  invalid: () => new ApiError('UNAUTHORIZED', 'Your session is no longer valid. Please sign in again.', undefined, 'session_invalid'),
  expired: () => new ApiError('UNAUTHORIZED', 'Your session has expired. Please sign in again.', undefined, 'session_expired'),
  ended: () => new ApiError('UNAUTHORIZED', 'You have been signed out. Please sign in again.', undefined, 'session_ended'),
};

/**
 * Resolve a session token to a principal (privileged connection).
 * Throws UNAUTHORIZED with a specific `reason` for each failure.
 * Sliding idle expiry, capped at the absolute expiry.
 */
export async function validateSession(db: Queryable, token: string | null): Promise<{ principal: Principal; expiresAt: string }> {
  if (!token) throw SESSION_ERRORS.missing();
  const [s] = await db.query<SessionRow>(
    `select s.id as session_id, s.user_id, s.revoked_at, s.expires_at, s.idle_expires_at, s.last_seen_at,
            u.role_code, u.is_active, u.email, u.full_name, u.customer_id, u.must_change_password,
            sm.id as staff_id
       from app.sessions s
       join app.users u on u.id = s.user_id
       left join app.staff_members sm on sm.user_id = u.id
      where s.token_hash = $1`,
    [hashToken(token)],
  );
  if (!s) throw SESSION_ERRORS.invalid();
  if (s.revoked_at) throw SESSION_ERRORS.ended();
  const now = Date.now();
  if (Date.parse(s.expires_at) <= now || Date.parse(s.idle_expires_at) <= now) throw SESSION_ERRORS.expired();
  if (!s.is_active) {
    await revokeSession(db, s.session_id, 'user_disabled');
    throw SESSION_ERRORS.ended();
  }
  if (now - Date.parse(s.last_seen_at) > SLIDE_AFTER_MS) {
    const idle = new Date(Math.min(now + policyFor(s.role_code).idleMs, Date.parse(s.expires_at))).toISOString();
    await db.query(`update app.sessions set last_seen_at = now(), idle_expires_at = $2 where id = $1`, [s.session_id, idle]);
  }
  return {
    principal: {
      userId: s.user_id, role: s.role_code, email: s.email, fullName: s.full_name,
      customerId: s.customer_id, staffId: s.staff_id, sessionId: s.session_id,
      mustChangePassword: s.must_change_password,
    },
    expiresAt: s.expires_at,
  };
}

export type RevokeReason = 'logout' | 'password_changed' | 'user_disabled' | 'admin' | 'demo_reset';

export async function revokeSession(db: Queryable, sessionId: string, reason: RevokeReason): Promise<void> {
  await db.query(`update app.sessions set revoked_at = now(), revoked_reason = $2 where id = $1 and revoked_at is null`, [sessionId, reason]);
}

export async function revokeUserSessions(db: Queryable, userId: string, reason: RevokeReason, exceptSessionId?: string): Promise<number> {
  const rows = await db.query(
    `update app.sessions set revoked_at = now(), revoked_reason = $2
      where user_id = $1 and revoked_at is null and ($3::uuid is null or id <> $3::uuid) returning id`,
    [userId, reason, exceptSessionId ?? null],
  );
  return rows.length;
}

export function validIp(ip: string | null | undefined): string | null {
  if (!ip) return null;
  const v = ip.split(',')[0].trim().replace(/^::ffff:/, '');
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(v) || /^[0-9a-f:]+$/i.test(v) ? v : null;
}
