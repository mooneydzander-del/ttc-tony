/**
 * Wrapper for Vercel Node functions (`api/*.ts`).
 *
 * Adds a request id, method checks, JSON body parsing with a size
 * limit, origin checks for state-changing requests, the session /
 * permission check, the environment header and the shared error
 * format. Unexpected errors are logged server-side without request
 * bodies; the client only sees a generic message.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { ApiError, toApiError } from './errors.ts';
import { allowedOrigins, getAppDb, readAppEnv, type AppEnv } from '../env.ts';
import type { Db } from '../db/client.ts';
import { readSessionToken, validateSession } from '../auth/session.ts';
import { requirePermission, type Permission, type Principal } from '../auth/authz.ts';
import { AUTH_ERRORS } from '../auth/service.ts';

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[]>;
}

export interface ApiContext {
  requestId: string;
  req: ApiRequest;
  /** Client IP as reported by the platform (first X-Forwarded-For hop). */
  ip: string | null;
  userAgent: string | null;
  environment: AppEnv | null;
  /** Set when the handler requires authentication. */
  principal: Principal | null;
  /** Session expiry for authenticated requests. */
  sessionExpiresAt: string | null;
  /** Verified database for this environment (lazy). */
  db: () => Promise<Db>;
  /** Parsed JSON body (POST/PUT/PATCH/DELETE), max 16 KB unless the handler allows more. */
  json: () => Promise<unknown>;
  /** Exact body text, for signed webhooks. */
  text: () => Promise<string>;
}

export interface ApiResult {
  status?: number;
  body: unknown;
  headers?: Record<string, string | string[]>;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
type Handler = (ctx: ApiContext) => Promise<ApiResult>;

export interface HandlerOptions {
  /** Require a signed-in user with this permission. */
  permission?: Permission;
  /** Allow users who still have to replace a temporary password. */
  allowPendingPasswordChange?: boolean;
  /** Server-to-server endpoints: no browser origin. They must verify a signature or secret themselves. */
  machine?: boolean;
  bodyLimit?: number;
}

const BODY_LIMIT = 16 * 1024;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function sendJson(res: ServerResponse, status: number, body: unknown, requestId: string, headers: Record<string, string | string[]> = {}): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const env = readAppEnv();
  if (env) res.setHeader('X-App-Environment', env);
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  res.end(JSON.stringify(body));
}

const tooLarge = () => new ApiError('BAD_REQUEST', 'The request is too large.', undefined, 'body_too_large');
async function readRaw(req: ApiRequest, limit: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > limit) throw tooLarge();
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readBody(req: ApiRequest, limit: number): Promise<unknown> {
  const type = String(req.headers['content-type'] ?? '');
  if (!type.toLowerCase().startsWith('application/json')) {
    throw new ApiError('BAD_REQUEST', 'Send the request as JSON.', undefined, 'unsupported_media_type');
  }
  let parsed: unknown;
  try { parsed = req.body; } catch {                    // the platform parses on access and throws on bad JSON
    throw new ApiError('BAD_REQUEST', 'The request body is not valid JSON.', undefined, 'invalid_json');
  }
  if (parsed !== undefined) {
    if (Number(req.headers['content-length'] ?? 0) > limit) throw tooLarge();
    return parsed;
  }
  const raw = await readRaw(req, limit);
  try {
    return JSON.parse(raw || 'null');
  } catch {
    throw new ApiError('BAD_REQUEST', 'The request body is not valid JSON.', undefined, 'invalid_json');
  }
}

/** Cross-site request protection for cookie-authenticated writes. */
function checkOrigin(req: ApiRequest): void {
  if (SAFE_METHODS.has(req.method ?? 'GET')) return;
  const origin = String(req.headers.origin ?? '').replace(/\/$/, '');
  if (!origin || !allowedOrigins().includes(origin)) {
    throw new ApiError('FORBIDDEN', 'This request was blocked.', undefined, 'origin_not_allowed');
  }
}

function clientIp(req: ApiRequest): string | null {
  const fwd = req.headers['x-forwarded-for'];
  const first = (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim();
  return first || req.socket?.remoteAddress || null;
}

export function apiHandler(methods: Method[], handler: Handler, options: HandlerOptions = {}) {
  return async (req: ApiRequest, res: ServerResponse): Promise<void> => {
    const requestId = randomUUID();
    try {
      if (!methods.includes((req.method ?? 'GET') as Method)) {
        res.setHeader('Allow', methods.join(', '));
        throw new ApiError('METHOD_NOT_ALLOWED', 'This method is not supported here.');
      }
      if (!options.machine) checkOrigin(req);
      const limit = options.bodyLimit ?? BODY_LIMIT;
      let body: Promise<unknown> | null = null;
      const ctx: ApiContext = {
        requestId, req,
        ip: clientIp(req),
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : null,
        environment: readAppEnv(),
        principal: null,
        sessionExpiresAt: null,
        db: getAppDb,
        json: () => (body ??= readBody(req, limit)),
        text: () => readRaw(req, limit),
      };
      if (options.permission) {
        const db = await getAppDb();
        const { principal, expiresAt } = await validateSession(db, readSessionToken(req.headers.cookie));
        requirePermission(principal, options.permission);
        if (principal.mustChangePassword && !options.allowPendingPasswordChange) throw AUTH_ERRORS.passwordChangeRequired();
        ctx.principal = principal;
        ctx.sessionExpiresAt = expiresAt;
      }
      const { status = 200, body: out, headers } = await handler(ctx);
      sendJson(res, status, out, requestId, headers);
    } catch (err) {
      const apiErr = toApiError(err);
      if (apiErr.status >= 500) {
        const e = err as { code?: string; message?: string };
        console.error(`[api] ${requestId} ${req.method} ${req.url?.split('?')[0]} -> ${apiErr.code}`, e?.code ?? '', apiErr.reason ?? '');
      }
      sendJson(res, apiErr.status, apiErr.toBody(requestId), requestId);
    }
  };
}
