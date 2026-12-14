/**
 * POST /api/auth/login  { email, password }
 * 200 { user, environment, expiresAt } + session cookie
 * 401 invalid_credentials · 429 account_locked / too_many_attempts
 */
import { apiHandler } from '../../server/api/handler.ts';
import { parse, v } from '../../server/api/validate.ts';
import { login } from '../../server/auth/service.ts';
import { sessionCookie } from '../../server/auth/session.ts';

const Input = v.object({
  email: v.string({ min: 3, max: 254 }),
  password: v.string({ min: 1, max: 256, trim: false }),
});

export default apiHandler(['POST'], async (ctx) => {
  const input = parse(Input, await ctx.json());
  const db = await ctx.db();
  const result = await login(db, input, { ip: ctx.ip, userAgent: ctx.userAgent, requestId: ctx.requestId });
  const maxAge = (Date.parse(result.expiresAt) - Date.now()) / 1000;
  return {
    body: { user: result.user, environment: ctx.environment, expiresAt: result.expiresAt },
    headers: { 'Set-Cookie': sessionCookie(result.token, maxAge) },
  };
});
