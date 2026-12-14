/**
 * POST /api/demo/reset — restore the demo data set (owner/admin, demo only).
 * Keeps the demo accounts; replaces every fictional record.
 * In the live environment this endpoint always answers 404.
 */
import { apiHandler } from '../../server/api/handler.ts';
import { ApiError } from '../../server/api/errors.ts';
import { resetDemo } from '../../server/demo/seed.ts';

export default apiHandler(['POST'], async (ctx) => {
  if (ctx.environment !== 'demo') throw new ApiError('NOT_FOUND', 'Not found.');
  const counts = await resetDemo(await ctx.db(), { requestId: ctx.requestId, actorId: ctx.principal!.userId });
  return { body: { ok: true, environment: 'demo', counts } };
}, { permission: 'demo.reset' });
