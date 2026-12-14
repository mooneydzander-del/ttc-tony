/**
 * GET /api/health — backend + database connectivity check.
 * Returns no business data and no configuration details.
 *   200 { ok: true, database: 'connected', environment, schemaVersion, timezone }
 *   503 { error: { code: 'SERVICE_UNAVAILABLE', reason, ... } } when the
 *       environment or database is not configured, not reachable, or the
 *       database belongs to the other environment.
 */
import { apiHandler } from '../server/api/handler.ts';

export default apiHandler(['GET'], async (ctx) => {
  const db = await ctx.db();
  const [row] = await db.query<{ version: string | null; timezone: string }>(
    `select (select max(version) from app.schema_migrations) as version,
            (select timezone from app.business_settings where id) as timezone`,
  );
  return { body: { ok: true, database: 'connected', environment: ctx.environment, schemaVersion: row?.version ?? null, timezone: row?.timezone ?? null } };
});
