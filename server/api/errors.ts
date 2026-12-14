/**
 * Shared API error format.
 *
 * Every API failure responds with:
 *   { "error": { "code": "VALIDATION_ERROR", "message": "…", "details": [...], "requestId": "…" } }
 *
 * `message` is safe to show to a visitor. Internal details (SQL, stack
 * traces, connection strings) are never included in a response.
 */

export const ERROR_STATUS = {
  BAD_REQUEST: 400,
  VALIDATION_ERROR: 422,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/** One problem with one input field. */
export interface FieldIssue {
  field: string;
  issue: string;
}

export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    /** Machine-readable sub-state, e.g. 'session_expired' (auth errors). */
    reason?: string;
    details?: FieldIssue[];
    requestId?: string;
  };
}

export class ApiError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly details?: FieldIssue[];
  readonly reason?: string;

  constructor(code: ErrorCode, message: string, details?: FieldIssue[], reason?: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = ERROR_STATUS[code];
    this.details = details;
    this.reason = reason;
  }

  toBody(requestId?: string): ErrorBody {
    return {
      error: {
        code: this.code,
        message: this.message,
        ...(this.reason ? { reason: this.reason } : {}),
        ...(this.details?.length ? { details: this.details } : {}),
        ...(requestId ? { requestId } : {}),
      },
    };
  }
}

/** Postgres error fields node-postgres / PGlite expose. */
interface PgErrorLike {
  code?: string;
  constraint?: string;
  column?: string;
}

/**
 * Convert any thrown value to an ApiError. Database constraint
 * violations become client errors; everything else is a generic 500.
 */
export function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  const e = (err ?? {}) as PgErrorLike;
  const field = e.constraint ?? e.column ?? 'record';
  switch (e.code) {
    case '23505': return new ApiError('CONFLICT', 'That record already exists.', [{ field, issue: 'duplicate' }]);
    case '23P01': return new ApiError('CONFLICT', 'That time overlaps an existing reservation.', [{ field, issue: 'overlap' }]);
    case '23503': return new ApiError('VALIDATION_ERROR', 'A referenced record does not exist or is still in use.', [{ field, issue: 'reference' }]);
    case '23502': return new ApiError('VALIDATION_ERROR', 'A required value is missing.', [{ field, issue: 'required' }]);
    case '23514': return new ApiError('VALIDATION_ERROR', 'A value is not allowed.', [{ field, issue: 'invalid' }]);
    case '22P02':
    case '22007':
    case '22008': return new ApiError('VALIDATION_ERROR', 'A value has the wrong format.', [{ field, issue: 'format' }]);
    case '42501': return new ApiError('FORBIDDEN', "You don't have access to that.", undefined, 'not_permitted');
    case '57P01':
    case '08006':
    case '08001': return new ApiError('SERVICE_UNAVAILABLE', 'The database is temporarily unavailable.');
    default: return new ApiError('INTERNAL_ERROR', 'Something went wrong. Please try again.');
  }
}
