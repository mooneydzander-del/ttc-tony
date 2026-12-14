/** POST /api/auth/logout — ends this session and clears the cookie. */
import { apiHandler } from '../../server/api/handler.ts';
import { logout } from '../../server/auth/service.ts';
import { clearSessionCookie } from '../../server/auth/session.ts';

export default apiHandler(['POST'], async (ctx) => {
  await logout(await ctx.db(), ctx.principal!, { ip: ctx.ip, requestId: ctx.requestId });
  return { body: { ok: true }, headers: { 'Set-Cookie': clearSessionCookie() } };
}, { permission: 'account.self', allowPendingPasswordChange: true });
