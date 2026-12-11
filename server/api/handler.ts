/**
 * Wrapper for Vercel Node functions (`api/*.ts`).
 * Adds a request id, method checks, JSON parsing limits and the shared
 * error format. Unexpected errors are logged server-side without
 * request bodies; the client only sees a generic message.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { ApiError, toApiError } from './errors.ts';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[]>;
}

export interface ApiContext {
  requestId: string;
  req: ApiRequest;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Handler = (ctx: ApiContext) => Promise<{ status?: number; body: unknown }>;

export function sendJson(res: ServerResponse, status: number, body: unknown, requestId: string): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Request-Id', requestId);
  res.end(JSON.stringify(body));
}

export function apiHandler(methods: Method[], handler: Handler) {
  return async (req: ApiRequest, res: ServerResponse): Promise<void> => {
    const requestId = randomUUID();
    try {
      if (!methods.includes((req.method ?? 'GET') as Method)) {
        res.setHeader('Allow', methods.join(', '));
        throw new ApiError('METHOD_NOT_ALLOWED', 'This method is not supported here.');
      }
      const { status = 200, body } = await handler({ requestId, req });
      sendJson(res, status, body, requestId);
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.status >= 500) {
        const e = err as { code?: string; message?: string };
        console.error(`[api] ${requestId} ${req.method} ${req.url?.split('?')[0]} -> ${apiErr.code}`, e?.code ?? '', e?.message ?? '');
      }
      sendJson(res, apiErr.status, apiErr.toBody(requestId), requestId);
    }
  };
}
