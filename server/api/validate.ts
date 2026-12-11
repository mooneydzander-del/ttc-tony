/**
 * Server-side validation — small, dependency-free, typed.
 *
 *   const CustomerInput = v.object({
 *     fullName: v.string({ min: 1, max: 120 }),
 *     email: v.optional(v.email()),
 *     preferredLanguage: v.optional(v.oneOf(['en', 'es'] as const)),
 *   });
 *   const input = parse(CustomerInput, body);   // typed, or throws VALIDATION_ERROR
 *
 * Every rule mirrors a database constraint so bad input is rejected
 * with a clear message before it reaches Postgres (the database still
 * enforces the same rules as the last line of defence).
 */
import { ApiError, type FieldIssue } from './errors.ts';

export const BUSINESS_TIMEZONE = 'America/Los_Angeles';

export interface Validator<T> {
  /** Returns the cleaned value, or pushes issues and returns undefined. */
  run(value: unknown, path: string, issues: FieldIssue[]): T | undefined;
  readonly optional?: boolean;
}

export type Infer<V> = V extends Validator<infer T> ? T : never;

const fail = (issues: FieldIssue[], field: string, issue: string): undefined => {
  issues.push({ field: field || '(body)', issue });
  return undefined;
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const PHONE_RE = /^\+?[0-9 ().-]{7,20}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
// ISO 8601 instant WITH an explicit offset or Z — never a floating local time.
const INSTANT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/;

function string(opts: { min?: number; max?: number; pattern?: RegExp; trim?: boolean } = {}): Validator<string> {
  const { min = 0, max = 10_000, pattern, trim = true } = opts;
  return {
    run(value, path, issues) {
      if (typeof value !== 'string') return fail(issues, path, 'must be text');
      const s = trim ? value.trim() : value;
      if (s.length < min) return fail(issues, path, min === 1 ? 'is required' : `must be at least ${min} characters`);
      if (s.length > max) return fail(issues, path, `must be at most ${max} characters`);
      if (pattern && !pattern.test(s)) return fail(issues, path, 'has an invalid format');
      return s;
    },
  };
}

function integer(opts: { min?: number; max?: number } = {}): Validator<number> {
  const { min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER } = opts;
  return {
    run(value, path, issues) {
      if (typeof value !== 'number' || !Number.isInteger(value)) return fail(issues, path, 'must be a whole number');
      if (value < min) return fail(issues, path, `must be at least ${min}`);
      if (value > max) return fail(issues, path, `must be at most ${max}`);
      return value;
    },
  };
}

/** Money in integer cents (Postgres integer range). Never floats or dollars. */
function cents(opts: { min?: number; max?: number } = {}): Validator<number> {
  return integer({ min: opts.min ?? 0, max: opts.max ?? 2_147_483_647 });
}

function boolean(): Validator<boolean> {
  return { run: (value, path, issues) => (typeof value === 'boolean' ? value : fail(issues, path, 'must be true or false')) };
}

function oneOf<const T extends readonly string[]>(values: T): Validator<T[number]> {
  return {
    run(value, path, issues) {
      if (typeof value === 'string' && (values as readonly string[]).includes(value)) return value as T[number];
      return fail(issues, path, `must be one of: ${values.join(', ')}`);
    },
  };
}

function email(): Validator<string> {
  return {
    run(value, path, issues) {
      const s = string({ max: 254 }).run(value, path, issues);
      if (s === undefined) return undefined;
      return EMAIL_RE.test(s) ? s.toLowerCase() : fail(issues, path, 'must be a valid email address');
    },
  };
}

function phone(): Validator<string> {
  return { run: (value, path, issues) => string({ pattern: PHONE_RE }).run(value, path, issues) };
}

function uuid(): Validator<string> {
  return { run: (value, path, issues) => (typeof value === 'string' && UUID_RE.test(value) ? value.toLowerCase() : fail(issues, path, 'must be a valid id')) };
}

/** Calendar date 'YYYY-MM-DD' (a local date in the business timezone). */
function date(): Validator<string> {
  return {
    run(value, path, issues) {
      const m = typeof value === 'string' ? DATE_RE.exec(value) : null;
      if (!m) return fail(issues, path, 'must be a date like 2027-06-15');
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) {
        return fail(issues, path, 'is not a real date');
      }
      return value as string;
    },
  };
}

/** Exact instant with an explicit timezone offset, returned as ISO UTC. */
function instant(): Validator<string> {
  return {
    run(value, path, issues) {
      if (typeof value !== 'string' || !INSTANT_RE.test(value) || Number.isNaN(Date.parse(value))) {
        return fail(issues, path, 'must be a date-time with a timezone offset, e.g. 2027-06-15T17:00:00-07:00');
      }
      return new Date(value).toISOString();
    },
  };
}

function optional<T>(inner: Validator<T>): Validator<T | undefined> {
  return { optional: true, run: (value, path, issues) => (value === undefined ? undefined : inner.run(value, path, issues)) };
}

function nullable<T>(inner: Validator<T>): Validator<T | null> {
  return { run: (value, path, issues) => (value === null ? null : inner.run(value, path, issues)) };
}

function array<T>(inner: Validator<T>, opts: { max?: number } = {}): Validator<T[]> {
  return {
    run(value, path, issues) {
      if (!Array.isArray(value)) return fail(issues, path, 'must be a list');
      if (opts.max !== undefined && value.length > opts.max) return fail(issues, path, `must have at most ${opts.max} items`);
      const before = issues.length;
      const out = value.map((item, i) => inner.run(item, `${path}[${i}]`, issues));
      return issues.length === before ? (out as T[]) : undefined;
    },
  };
}

type Shape = Record<string, Validator<unknown>>;
type ObjectOut<S extends Shape> =
  { [K in keyof S as S[K] extends { optional: true } ? never : K]: Infer<S[K]> } &
  { [K in keyof S as S[K] extends { optional: true } ? K : never]?: Infer<S[K]> };

/** Object with a fixed set of keys. Unknown keys are rejected. */
function object<S extends Shape>(shape: S): Validator<ObjectOut<S>> {
  return {
    run(value, path, issues) {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return fail(issues, path, 'must be an object');
      const input = value as Record<string, unknown>;
      const before = issues.length;
      for (const key of Object.keys(input)) {
        if (!(key in shape)) fail(issues, path ? `${path}.${key}` : key, 'is not a recognised field');
      }
      const out: Record<string, unknown> = {};
      for (const [key, validator] of Object.entries(shape)) {
        const field = path ? `${path}.${key}` : key;
        if (input[key] === undefined && !validator.optional) { fail(issues, field, 'is required'); continue; }
        const result = validator.run(input[key], field, issues);
        if (result !== undefined) out[key] = result;
      }
      return issues.length === before ? (out as ObjectOut<S>) : undefined;
    },
  };
}

export const v = { string, integer, cents, boolean, oneOf, email, phone, uuid, date, instant, optional, nullable, array, object };

/** Validate `input` or throw VALIDATION_ERROR listing every problem. */
export function parse<T>(validator: Validator<T>, input: unknown): T {
  const issues: FieldIssue[] = [];
  const result = validator.run(input, '', issues);
  if (issues.length || result === undefined) {
    throw new ApiError('VALIDATION_ERROR', 'Some details need fixing.', issues.length ? issues : [{ field: '(body)', issue: 'is required' }]);
  }
  return result;
}

/** Local calendar date of an instant in the business timezone (matches app.business_date()). */
export function businessDate(instantIso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(instantIso));
}
