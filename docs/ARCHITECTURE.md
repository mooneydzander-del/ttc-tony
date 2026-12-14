# Architecture

TC Tacos Catering has one public website now and one shared backend and
database, built in Section 07. The installable TC Tacos Manager app and the
native booking system come in later sections and will use the same backend.

```
 Browser (public site)            Manager app (later section)
        │                                   │
        ▼                                   ▼
 Vercel: static pages ──── api/* serverless functions (later sections) ────┐
 index.html, menu.html, …         server/api  (validation, errors, handler) │
 data/*.js, *.js, styles.css      server/db   (client, migrations, tables)  │
        │                                                                   ▼
        │ chat.js                                  Supabase Postgres (schema `app`)
        ▼
 n8n "TC Tacos site chat support"        n8n automations (later; via automation_events)
```

## Front end (unchanged by Section 07)

- Static HTML/CSS/JS, deployed by Vercel from `main`
  (https://ttc-tony.vercel.app); other branches get preview URLs.
- Generated pages come from `pages/*.main.html` + `data/*.js` via
  `node scripts/build-pages.js`.
- Content data lives in `data/menu.js`, `data/packages.js`, `data/events.js`
  and `data/faq.js`. English is in the HTML; Spanish is in `lang.js`.
- Booking is still the temporary Calendly bridge (`booking.js`). Support chat
  goes to the n8n workflow `YwuMiZDr3Q6JVrZU`.

## Backend foundation (Section 07)

Plain TypeScript run directly by Node ≥ 22.6 (type stripping): no bundler
and no compile step. Files use only erasable TypeScript and import with `.ts`
extensions. `npm run typecheck` checks types.

| Path | Purpose |
|---|---|
| `supabase/migrations/*.sql` | Versioned schema migrations (see [DATABASE.md](DATABASE.md)) |
| `server/db/client.ts` | `Db` interface over **node-postgres** (hosted) or **PGlite** (local/tests); `transaction(fn, auditContext)`; consistent value types (int8 → number, timestamptz → ISO string, date → `YYYY-MM-DD`) |
| `server/db/migrate.ts` | Migration runner with checksum ledger |
| `server/db/cli.ts` | `db:migrate`, `db:status`, `db:init-env`, `db:seed-catalog`, `demo:provision`, `demo:reset`, `users:create`, `catalog-sql`, `demo-sql` |
| `server/db/database.types.ts` | Generated row/insert/update types for schema `app` |
| `server/db/tables.ts` | Typed helpers: `getById`, `requireById`, `insertRow`, `updateById`, `deleteById`, `listRows`, `getBusinessSettings`; allow-listed identifiers, parameterized values |
| `server/db/catalog.ts` | Syncs `data/menu.js` + `data/packages.js` into the catalog tables |
| `server/api/validate.ts` | Dependency-free validators (`v.object`, `v.string`, `v.email`, `v.cents`, `v.date`, `v.instant`, …) and `parse()`. Business-date helper for America/Los_Angeles |
| `server/api/errors.ts` | Shared API error format and Postgres error mapping |
| `server/api/handler.ts` | `apiHandler(methods, fn)` wrapper for Vercel Node functions |
| `api/health.ts` | `GET /api/health`: database check, no business data |
| `server/env.ts` | `APP_ENV`, `APP_ORIGINS`, database environment stamp check (`getAppDb()`) |
| `server/auth/*` | Passwords (scrypt), sessions, sign-in service, roles/permissions, `withPrincipal` (RLS) — see [AUTH.md](AUTH.md) |
| `server/demo/seed.ts` | Fictional demo data, provisioning and reset (demo databases only) |
| `api/auth/*`, `api/admin/*`, `api/demo/reset.ts` | Sign-in, session, password, account and integration administration, demo reset |
| `tests/*.test.ts` | `node --test`; in-memory PGlite, so no credentials needed |

### Shared API error format

Every API error response has this body:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Some details need fixing.",
             "details": [{ "field": "email", "issue": "Enter a valid email address." }],
             "requestId": "8a3c…" } }
```

| code | HTTP |
|---|---|
| BAD_REQUEST | 400 |
| UNAUTHORIZED | 401 |
| FORBIDDEN | 403 |
| NOT_FOUND | 404 |
| METHOD_NOT_ALLOWED | 405 |
| CONFLICT | 409 (duplicates, overlapping truck/staff/hold) |
| VALIDATION_ERROR | 422 |
| RATE_LIMITED | 429 |
| INTERNAL_ERROR | 500 |
| SERVICE_UNAVAILABLE | 503 |

- Database errors are mapped by SQLSTATE: 23505/23P01 → CONFLICT;
  23503/23502/23514/22P02 → VALIDATION_ERROR; connection loss →
  SERVICE_UNAVAILABLE.
- Messages are user-safe and never include SQL, table names or connection
  details.
- 5xx errors are logged server-side with the request id and error code only,
  without request bodies.
- Responses carry `X-Request-Id` and `Cache-Control: no-store`.

### Secrets

- `DATABASE_URL` (the Postgres connection string) exists only as a server
  environment variable: Vercel project settings, or a git-ignored
  `.env.local` for local work. `.env.example` documents the name only.
- Integration secrets follow the same rule. `app.integration_settings`
  stores the *name* of the environment variable, never the value.
- Authentication and authorization (Section 08): [AUTH.md](AUTH.md).
- Browser code never talks to the database. The `app` schema is not exposed
  through Supabase's public API, RLS is on, and the `anon`/`authenticated`
  roles have no privileges.

### Deployment status

The backend files are **excluded from Vercel deploys** (`.vercelignore`),
so production stays exactly the static site. Why: the project serves the
repository root as static output (`outputDirectory: "."`), so deploying
`server/` would publish source files. The first section that ships a real
API endpoint must:

1. Move the static site into its own output directory, or add a build step,
   so that only `api/*` functions plus public files deploy.
2. Set `APP_ENV`, `DATABASE_URL` and `APP_ORIGINS` in Vercel: Production
   → `live` + the `tc-tacos` database; Preview → `demo` + the
   `tc-tacos-demo` database. Never point a demo deployment at the live
   database (the server refuses: stamp mismatch).
3. Confirm `/api/health` returns `200 {"ok":true,…}` on a preview.

### Integrations

All are disabled in `app.integration_settings`: n8n events, Calendly, the
payment processor, email and SMS. Per project rule 12, any integration
without real credentials stays `disabled` or `simulated` in an isolated demo
environment. The `simulated` payment provider value exists for exactly that.
The existing n8n chat workflow is separate and untouched.
