/**
 * GET /api/health — backend + database connectivity check.
 * Returns no business data and no configuration details.
 *   200 { ok: true, database: 'connected', schemaVersion, timezone }
 *   503 { error: { code: 'SERVICE_UNAVAILABLE', ... } } when the database
 *       is not configured or not reachable.
 */
import { apiHandler } from '../server/api/handler.ts';
import { getDb } from '../server/db/client.ts';

export default apiHandler(['GET'], async () => {
  const db = getDb();
  const [row] = await db.query<{ version: string | null; timezone: string }>(
    `select (select max(version) from app.schema_migrations) as version,
            (select timezone from app.business_settings where id) as timezone`,
  );
  return { body: { ok: true, database: 'connected', schemaVersion: row?.version ?? null, timezone: row?.timezone ?? null } };
});
