/**
 * One entry point for every API endpoint.
 *
 * scripts/build-api.mjs bundles this file into api/index.mjs, the only
 * server file that is deployed (vercel.json rewrites /api/* to it).
 * The local server (server/dev.ts) uses the same router, so local and
 * deployed routing cannot drift apart. Add new endpoints here.
 */
import type { ServerResponse } from 'node:http';
import { apiHandler, type ApiRequest } from './handler.ts';
import { ApiError } from './errors.ts';
import health from '../../api/health.ts';
import content from '../../api/content.ts';
import login from '../../api/auth/login.ts';
import logout from '../../api/auth/logout.ts';
import password from '../../api/auth/password.ts';
import session from '../../api/auth/session.ts';
import users from '../../api/admin/users.ts';
import integrations from '../../api/admin/integrations.ts';
import adminContent from '../../api/admin/content.ts';
import adminSettings from '../../api/admin/settings.ts';
import demoReset from '../../api/demo/reset.ts';

type Endpoint = (req: ApiRequest, res: ServerResponse) => Promise<void>;

export const ROUTES: Readonly<Record<string, Endpoint>> = {
  '/api/health': health,
  '/api/content': content,
  '/api/auth/login': login,
  '/api/auth/logout': logout,
  '/api/auth/password': password,
  '/api/auth/session': session,
  '/api/admin/users': users,
  '/api/admin/integrations': integrations,
  '/api/admin/content': adminContent,
  '/api/admin/settings': adminSettings,
  '/api/demo/reset': demoReset,
};

const notFound = apiHandler(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], async () => {
  throw new ApiError('NOT_FOUND', 'Not found.');
});

export default function router(req: ApiRequest, res: ServerResponse): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://internal');
  // The rewrite passes the original path as __path in case the platform
  // reports the function's own path. It selects an endpoint, nothing more.
  const own = url.pathname === '/api' || url.pathname.startsWith('/api/index');
  const path = (own ? `/api/${url.searchParams.get('__path') ?? ''}` : url.pathname).replace(/\/+$/, '');
  const endpoint = Object.hasOwn(ROUTES, path) ? ROUTES[path] : notFound;
  return endpoint(req, res);
}
