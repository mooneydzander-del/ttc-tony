/** POST /api/auth/password { currentPassword, newPassword } — signs out other sessions. */
import { apiHandler } from '../../server/api/handler.ts';
import { parse, v } from '../../server/api/validate.ts';
import { changePassword } from '../../server/auth/service.ts';

const Input = v.object({
  currentPassword: v.string({ min: 1, max: 256, trim: false }),
  newPassword: v.string({ min: 1, max: 256, trim: false }),
});

export default apiHandler(['POST'], async (ctx) => {
  const input = parse(Input, await ctx.json());
  await changePassword(await ctx.db(), ctx.principal!, input, { ip: ctx.ip, requestId: ctx.requestId });
  return { body: { ok: true } };
}, { permission: 'account.self', allowPendingPasswordChange: true });
