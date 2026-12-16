/**
 * Business settings for owners and administrators.
 *
 *   GET   /api/admin/settings
 *   PATCH { settings: { publicEmail?, publicPhone?, instagramUrl?, facebookUrl?, serviceArea?, depositCents?, businessHours? } }
 *   PATCH { operatingStatus: { status, messageEn?, messageEs?, resumesOn? } }
 */
import { apiHandler } from '../../server/api/handler.ts';
import { ApiError } from '../../server/api/errors.ts';
import { readBusinessSettings, setOperatingStatus, updateBusinessSettings } from '../../server/content/manage.ts';

export default apiHandler(['GET', 'PATCH'], async (ctx) => {
  const db = await ctx.db();
  const p = ctx.principal!;
  if (ctx.req.method === 'GET') return { body: { settings: await readBusinessSettings(db, p, ctx.requestId) } };
  const body = (await ctx.json() ?? {}) as Record<string, unknown>;
  const keys = Object.keys(body);
  if (keys.length === 1 && keys[0] === 'settings') {
    return { body: { settings: await updateBusinessSettings(db, p, body.settings, ctx.requestId) } };
  }
  if (keys.length === 1 && keys[0] === 'operatingStatus') {
    return { body: { settings: await setOperatingStatus(db, p, body.operatingStatus, ctx.requestId) } };
  }
  throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', [{ field: '(body)', issue: 'send either settings or operatingStatus' }]);
}, { permission: 'settings.manage' });
