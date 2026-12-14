/**
 * GET /api/auth/session — who is signed in.
 * 200 { user, environment, demo, expiresAt }
 * 401 not_signed_in / session_invalid / session_expired / session_ended
 */
import { apiHandler } from '../../server/api/handler.ts';

export default apiHandler(['GET'], async (ctx) => {
  const p = ctx.principal!;
  return {
    body: {
      user: { id: p.userId, email: p.email, fullName: p.fullName, role: p.role, mustChangePassword: p.mustChangePassword },
      environment: ctx.environment,
      demo: ctx.environment === 'demo',
      expiresAt: ctx.sessionExpiresAt,
    },
  };
}, { permission: 'account.self', allowPendingPasswordChange: true });
