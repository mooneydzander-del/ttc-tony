# Architecture

TC Tacos Catering has one public website and one shared backend and
database (Sections 07–09). The installable TC Tacos Manager app and the
native booking system come in later sections and will use the same backend.

```
 Browser (public site)            Manager app (later section)
        │                                   │
        ▼                                   ▼
 Vercel: static pages ──── api/index.mjs, one function for /api/* ────┐
 index.html, menu.html, …         server/api  (validation, errors, handler) │
 data/*.js, *.js, styles.css      server/db   (client, migrations, tables)  │
        │                                                                   ▼
        │ chat.js                                  Supabase Postgres (schema `app`)
        ▼
 n8n "TC Tacos site chat support"        n8n automations (later; via automation_events)
```

## Front end

- Static HTML/CSS/JS, deployed by Vercel from `main`
  (https://ttc-tony.vercel.app); other branches get preview URLs.
- Generated pages come from `pages/*.main.html` + `data/*.js` via
  `node scripts/build-pages.js`.
- Business content comes from the database (next section); `data/*.js` is the
  fallback. Event page copy lives in `data/events.js`. Other English is in
  the HTML; Spanish is in `lang.js`.
- Booking is still the temporary Calendly bridge (`booking.js`). Support chat
  goes to the n8n workflow `YwuMiZDr3Q6JVrZU`.

## Website content (Section 09)

```
 app.* tables ─► role site_visitor (public columns, published rows)
              ─► GET /api/content (CDN, 30 s) ─► content.js ─► tc:content ─► renderers
```

- **The database is the authority** for menu, dish photos, packages and
  prices, approved add-ons, contact details, social links, hours, service
  area, deposit, FAQs, announcements and operating status.
- `content.js` applies a copy saved in this browser (max 24 h) before first
  paint, then fetches `/api/content` and fires `tc:content` with what
  changed. Only those parts re-render. An open tab refetches when the visitor
  returns to it after a minute.
- **Freshness:** a change is visible within about a minute, without a
  redeploy (CDN 30 s + 30 s stale-while-revalidate).
- **Database down:** the CDN may serve its last copy for up to an hour; after
  that the saved copy or `data/*.js` is shown. Content older than 10 minutes
  counts as `offline`: prices are labelled "Recent starting price. Tony
  confirms current pricing in your quote."
- **Never loaded / wrong environment / not configured:** 503, so an empty
  database never blanks the site.
- `notices.js` renders the announcement strip, booking status, hours, social
  links and the `<data value="deposit|from|places|places-dot|places-count">`
  values inside page copy.
- **Text safety:** database text is escaped. FAQ answers may use
  `[text](/page)` links and the tokens `{deposit} {from} {places} {packages}
  {price:<package>}`.

| Operating status | Website |
|---|---|
| `accepting` | As normal |
| `approval_required`, `limited` | Note above the calendar; calendar stays |
| `paused`, `closed` | Notice replaces the calendar, plus a strip on every page; optional reopening date |

Standard wording is bilingual; custom wording must be given in both
languages. The site never says a specific date is available: that needs the
availability engine (Section 12).

**Search and sharing descriptions:** the static HTML never states a price (the
build and a test enforce it). Pages that advertise one carry a template
(`descriptionLive` → `data-live`) that `content.js` fills in only while the
content is `live`, and removes when it is not. Google renders scripts and can
see the price; link previews that don't run scripts show the price-free text.

**Section links:** `/#book` and other section links from another page open
directly on the section (`html.arriving`, `main.js`); clicks within a page still
scroll smoothly. It works for any section, with nothing specific to booking, so
Section 10 can point the links at `/book` without touching it.

**Not dynamic:** page titles, JSON-LD (no prices in either), event page copy.

**Chat assistant: still fixed information.** The n8n prompt has its own copy of
the prices, deposit and menu and does not know the operating status. After a
price, menu or status change in the database the chat can contradict the
website until its prompt is edited by hand. Section 27 replaces this; do not
rebuild it before then.

 Photos can only be
chosen from images already deployed with the site.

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
| `server/db/catalog.ts` | First content load from `data/*.js`; insert-only, never overwrites |
| `server/api/validate.ts` | Dependency-free validators (`v.object`, `v.string`, `v.email`, `v.cents`, `v.date`, `v.instant`, …) and `parse()`. Business-date helper for America/Los_Angeles |
| `server/api/errors.ts` | Shared API error format and Postgres error mapping |
| `server/api/handler.ts` | `apiHandler(methods, fn)` wrapper for Vercel Node functions |
| `api/health.ts` | `GET /api/health`: database check, no business data |
| `server/api/router.ts` | Maps `/api/*` paths to endpoints; bundled into `api/index.mjs` |
| `server/content/public.ts` | `getPublicContent()`: published content as `site_visitor` |
| `server/content/manage.ts` | Content, price, announcement, settings and status services for the Manager |
| `server/dev.ts` | `npm run dev`: site + API on http://localhost:3457 with the local demo database |
| `server/db/supabase-ca.ts` | Supabase's public root certificate; every hosted connection verifies chain and host name against it |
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

### Deployment (Section 09)

`npm run build:api` bundles `server/api/router.ts` and everything it uses
into **`api/index.mjs`**, which is committed like the generated pages and
never edited by hand. It is the only server file Vercel receives:
`.vercelignore` keeps the TypeScript sources, SQL and tests out, and
`vercel.json` rewrites `/api/*` to that one function. A test fails when the
bundle is out of date. Add new endpoints to `ROUTES` in the router.

Vercel settings (entered by the owner, never in git; step by step in
[VERCEL_SETUP.md](VERCEL_SETUP.md)):

| | `APP_ENV` | `DATABASE_URL` | `APP_ORIGINS` |
|---|---|---|---|
| Production | `live` | tc-tacos | `https://ttc-tony.vercel.app` |
| Preview | `demo` | tc-tacos-demo | the preview URL |

Use Supabase's **transaction pooler** string for serverless functions.
Without these settings every API answers 503 and the website uses its
fallback content. Never point a demo deployment at the live database (the
server refuses: stamp mismatch).

### Integrations

See [INTEGRATION_REGISTRY.md](INTEGRATION_REGISTRY.md) and
[AUTOMATION_REGISTRY.md](AUTOMATION_REGISTRY.md). All are disabled live and
simulated in the demo. Per project rule 12, any integration
without real credentials stays `disabled` or `simulated` in an isolated demo
environment. The `simulated` payment provider value exists for exactly that.
The existing n8n chat workflow is separate and untouched.

### Booking platform

Request → quote → accepted (booking `pending_review`, truck held, agreement
sent) → signed → deposit → `confirmed`, exactly one commission entry, messages
queued. If no truck is free at payment time the money is recorded and the booking
is flagged for attention. Changes write their event in the same transaction;
`server/messaging/jobs.ts` turns events into messages and can run any number of
times. The agency role reads only `app.commission_statement`.

**Instant booking (2026-12-22, migration 0012).** `server/domain/instant.ts`. When
`booking_policy.instant_booking` is on and a website request is fully priced
(`priceEvent` leaves nothing open except the usual `review`: a package is chosen,
guest-count rules cover the guests, every add-on has a price, any promo code is
valid), the city is in the service area, online payment is ready and an agreement
template is approved, `submitRequest` writes and accepts the quote itself and calls
`bookFromQuote` (the same step a customer acceptance uses): booking
`pending_review` with `booked_instantly`, truck held for `hold_duration_minutes`,
agreement issued, `booking.created` → `customer.instant_booking` message. It all
runs in the request transaction: if a simultaneous checkout took the last truck,
the request is rolled back and the customer is asked for another date. Nothing new
confirms a booking: only a verified deposit does (`settle` → `confirmBooking`), with
the one commission from `startCheckout`. `upkeep` expires holds and flags unpaid
instant bookings once. A brand-new customer continues straight to the portal; a
returning email gets the link by email only. `/api/estimate` returns `instant` so the
planner shows total, deposit today and balance; everything else stays a request
for Tony. Live keeps it off: it has no approved guest pricing, so no event is ever
fully priced there.
