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
import * as site from './routes/public.ts';
import * as portal from './routes/portal.ts';
import * as manager from './routes/manager.ts';
import * as system from './routes/system.ts';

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
  // Website
  '/api/availability': site.getAvailability,
  '/api/estimate': site.postEstimate,
  '/api/requests': site.postRequest,
  '/api/assistant': site.postAssistant,
  // Customer portal
  '/api/portal': portal.getPortal,
  '/api/portal/link': site.postPortalLink,
  '/api/portal/request-link': site.postRequestLink,
  '/api/portal/quote': portal.postQuote,
  '/api/portal/agreement': portal.postAgreement,
  '/api/portal/checkout': portal.postCheckout,
  '/api/portal/messages': portal.postMessage,
  '/api/portal/preferences': portal.patchPreferences,
  '/api/demo/checkout': portal.postDemoCheckout,
  // Manager, staff, agency
  '/api/manager/home': manager.home,
  '/api/manager/calendar': manager.calendar,
  '/api/manager/requests': manager.requests,
  '/api/manager/quotes': manager.quotes,
  '/api/manager/bookings': manager.bookings,
  '/api/manager/payments': manager.payments,
  '/api/manager/messages': manager.messages,
  '/api/manager/customer-link': manager.customerLink,
  '/api/manager/resources': manager.resources,
  '/api/manager/policy': manager.policy,
  '/api/manager/records': manager.records,
  '/api/manager/notifications': manager.notifications,
  '/api/manager/push': manager.push,
  '/api/manager/integrations': manager.integrationsRoute,
  '/api/manager/reports': manager.reports,
  '/api/manager/commissions': manager.commissions,
  '/api/staff/schedule': manager.staffSchedule,
  '/api/agency/earnings': manager.agencyEarnings,
  // Machines: verified by signature or secret
  '/api/webhooks/stripe': system.stripeWebhook,
  '/api/webhooks/paypal': system.paypalWebhook,
  '/api/automation/run': system.runAutomation,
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
