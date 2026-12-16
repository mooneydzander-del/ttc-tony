/**
 * GET /api/content — everything the public website shows from the database.
 * Anonymous, read-only, published content only (server/content/public.ts).
 *
 * Cached by the CDN for 30 s, so a change in the Manager is visible
 * within about a minute without a redeploy. If the database is down the
 * CDN may serve the last copy for up to an hour; the website checks
 * `generatedAt` and stops presenting older prices as current.
 */
import { apiHandler } from '../server/api/handler.ts';
import { getPublicContent } from '../server/content/public.ts';

export default apiHandler(['GET'], async (ctx) => ({
  body: await getPublicContent(await ctx.db()),
  headers: { 'Cache-Control': 'public, max-age=0, must-revalidate, s-maxage=30, stale-while-revalidate=30, stale-if-error=3600' },
}));
