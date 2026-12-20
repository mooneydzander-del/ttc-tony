/**
 * Authorization — SERVER-SIDE ONLY.
 *
 * Two layers, both required:
 *  1. Code: `requirePermission(principal, 'users.manage')` before an
 *     action runs (clear 403 for the caller).
 *  2. Database: `withPrincipal(db, principal, fn)` runs `fn` as the
 *     restricted role `app_user` with the user's claims, so Row Level
 *     Security limits every query to the rows that user may see.
 */
import type { Db, Queryable } from '../db/client.ts';
import { ApiError } from '../api/errors.ts';

export type Role = 'owner' | 'admin' | 'staff' | 'customer' | 'agency';
export const ROLES: readonly Role[] = ['owner', 'admin', 'staff', 'customer', 'agency'];
export const TEAM_ROLES: readonly Role[] = ['owner', 'admin', 'staff'];

export interface Principal {
  userId: string;
  role: Role;
  email: string;
  fullName: string;
  customerId: string | null;
  staffId: string | null;
  sessionId: string;
  mustChangePassword: boolean;
}

export const PERMISSIONS = {
  /** Create/disable staff and customer accounts. */
  'users.manage': ['owner', 'admin'],
  /** Create/disable administrator and owner accounts. */
  'users.manage_admins': ['owner'],
  /** Contact details, hours, service area, deposit and operating status. */
  'settings.manage': ['owner', 'admin'],
  /** Menu, packages and prices, add-ons, FAQs and announcements. */
  'content.manage': ['owner', 'admin'],
  'integrations.read': ['owner', 'admin'],
  'integrations.manage': ['owner'],
  'audit.read': ['owner', 'admin'],
  'operations.manage': ['owner', 'admin'],
  'schedule.read': ['owner', 'admin', 'staff'],
  'demo.reset': ['owner', 'admin'],
  'account.self': ['owner', 'admin', 'staff', 'customer', 'agency'],
  /** A customer's own quotes, bookings, payments and messages. */
  'portal.self': ['customer'],
  /** What TC Tacos owes the agency: both sides see the same statement. */
  'commissions.read': ['owner', 'admin'],
  'agency.read': ['agency'],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(principal: Pick<Principal, 'role'>, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(principal.role);
}

export function requirePermission(principal: Principal | null | undefined, permission: Permission): Principal {
  if (!principal) throw new ApiError('UNAUTHORIZED', 'Please sign in to continue.', undefined, 'not_signed_in');
  if (!can(principal, permission)) throw new ApiError('FORBIDDEN', "You don't have access to that.", undefined, 'not_permitted');
  return principal;
}

/** Which roles a principal may create or manage. */
export function manageableRoles(principal: Pick<Principal, 'role'>): Role[] {
  if (principal.role === 'owner') return ['owner', 'admin', 'staff', 'customer'];
  if (principal.role === 'admin') return ['staff', 'customer'];
  return [];
}

/** Set RLS claims + audit actor for the current transaction, then drop privileges. */
export async function enterPrincipal(tx: Queryable, p: Principal): Promise<void> {
  await tx.query(
    `select set_config('app.user_id', $1, true), set_config('app.role', $2, true),
            set_config('app.customer_id', $3, true), set_config('app.staff_id', $4, true),
            set_config('app.actor_type', $5, true), set_config('app.actor_id', $1, true)`,
    [p.userId, p.role, p.customerId ?? '', p.staffId ?? '', p.role === 'customer' ? 'customer' : 'user'],
  );
  await tx.query('set local role app_user');
}

/**
 * Run `fn` as `principal` under Row Level Security, in one transaction.
 * Everything `fn` reads or writes is limited by the database policies.
 */
export function withPrincipal<T>(db: Db, principal: Principal, fn: (tx: Queryable) => Promise<T>, requestId?: string): Promise<T> {
  return db.transaction(async (tx) => {
    await enterPrincipal(tx, principal);
    return fn(tx);
  }, { actorType: principal.role === 'customer' ? 'customer' : 'user', actorId: principal.userId, requestId: requestId ?? null });
}

/**
 * Run `fn` as an anonymous website visitor: the database role
 * `site_visitor`, which can only read public columns of published rows.
 */
export function withVisitor<T>(db: Db, fn: (tx: Queryable) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.query('set local role site_visitor');
    return fn(tx);
  });
}
