/**
 * GET /api/admin/integrations — every external provider and whether it is
 * connected. Disabled providers are listed explicitly so nobody mistakes
 * them for working connections.
 */
import { apiHandler } from '../../server/api/handler.ts';
import { withPrincipal } from '../../server/auth/authz.ts';

export default apiHandler(['GET'], async (ctx) => {
  const rows = await withPrincipal(await ctx.db(), ctx.principal!, (tx) => tx.query<{ provider: string; displayName: string; mode: string }>(
    `select provider, display_name as "displayName", mode from app.integration_settings order by provider`), ctx.requestId);
  return {
    body: {
      environment: ctx.environment,
      integrations: rows.map((r) => ({
        ...r,
        connected: r.mode === 'live',
        status: r.mode === 'live' ? 'connected' : r.mode === 'simulated' ? 'simulated (demo only)' : 'disconnected',
      })),
    },
  };
}, { permission: 'integrations.read' });
