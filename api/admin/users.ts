/**
 * Account administration (owner + administrator).
 *   GET    /api/admin/users          accounts visible to you (RLS)
 *   POST   /api/admin/users          { role, email, fullName, phone? } → temporary password (shown once)
 *   DELETE /api/admin/users?id=…     disable an account and end its sessions
 * Administrators manage staff and customer accounts; only the owner
 * manages administrator and owner accounts.
 */
import { apiHandler } from '../../server/api/handler.ts';
import { ApiError } from '../../server/api/errors.ts';
import { parse, v } from '../../server/api/validate.ts';
import { withPrincipal, ROLES } from '../../server/auth/authz.ts';
import { createAccountAs, disableAccountAs } from '../../server/auth/service.ts';

const Create = v.object({
  role: v.oneOf(ROLES),
  email: v.email(),
  fullName: v.string({ min: 1, max: 120 }),
  phone: v.optional(v.phone()),
});

export default apiHandler(['GET', 'POST', 'DELETE'], async (ctx) => {
  const db = await ctx.db();
  const actor = ctx.principal!;
  if (ctx.req.method === 'GET') {
    const users = await withPrincipal(db, actor, (tx) => tx.query(
      `select id, email, full_name as "fullName", role_code as role, is_active as "isActive",
              must_change_password as "mustChangePassword", last_login_at as "lastLoginAt", created_at as "createdAt"
         from app.users order by role_code, full_name limit 500`), ctx.requestId);
    return { body: { users } };
  }
  if (ctx.req.method === 'POST') {
    const input = parse(Create, await ctx.json());
    const created = await createAccountAs(db, actor, input, ctx.requestId);
    return { status: 201, body: { userId: created.userId, temporaryPassword: created.temporaryPassword, mustChangePassword: true } };
  }
  const url = new URL(ctx.req.url ?? '/', 'http://localhost');
  const id = parse(v.object({ id: v.uuid() }), { id: url.searchParams.get('id') ?? '' }).id;
  if (!id) throw new ApiError('BAD_REQUEST', 'Missing account id.');
  await disableAccountAs(db, actor, id, ctx.requestId);
  return { body: { ok: true } };
}, { permission: 'users.manage' });
