# Authentication, authorization and environments (Section 08)

Server-side only. Deployed as one function since Section 09; it answers 503
until the environment variables below are set in Vercel (see ARCHITECTURE.md).

## Roles

| Role | Who | Can |
|---|---|---|
| `owner` | The business owner account | Everything, including integrations, administrator accounts and the owner's own record |
| `admin` | Administrator | Bookings, quotes, customers, schedule, catalog, settings, staff + customer accounts, audit log, demo reset. Cannot see or change owner accounts, create administrators, or change integrations |
| `staff` | Crew | Their own staff record, their own allocations, trucks and availability (read), and `app.staff_assignments` — operational fields of the events they work (date, times, venue, guests, package, truck, customer name + phone). No customers, bookings, quotes, payments, messages or contracts tables |
| `customer` | A customer with an account | Only their own customer record, requests (create with status `received`), non-draft quotes and lines, bookings, holds, payments, non-draft contracts, non-internal messages and notifications. Catalog and settings read-only |

There is no Leads module or sales pipeline (project rule 9).

## How a request is authorized

1. **Session.** `POST /api/auth/login` sets `__Host-tct_session`
   (HttpOnly, Secure, SameSite=Lax, Path=/). The value is 32 random bytes;
   the database stores only its SHA-256. Team accounts: 2 h idle / 12 h
   absolute; customers: 3 days idle / 14 days absolute; idle expiry slides
   at most once a minute.
2. **Code check.** `apiHandler(..., { permission })` validates the session
   and checks the permission matrix in `server/auth/authz.ts`. Accounts with
   a temporary password can only reach `/api/auth/session`, `/api/auth/password`
   and `/api/auth/logout` until they change it.
3. **Database check (RLS).** `withPrincipal(db, principal, fn)` runs the
   work in a transaction as the restricted role `app_user`, with the user's
   claims (`app.user_id`, `app.role`, `app.customer_id`, `app.staff_id`) set
   for that transaction only. Policies in migration 0007 decide which rows
   are visible or writable, so a bug in an endpoint still cannot return
   another customer's data.

Anonymous website visitors have no principal. `withVisitor(db, fn)` runs
their one read as the role `site_visitor` (migration 0009): public columns,
published rows, no writes.

`app_user` has **no** privileges on `user_credentials`, `sessions`,
`auth_events` or `schema_migrations`; only the server's own connection
(auth service, CLI) touches them. The generic helpers in
`server/db/tables.ts` deliberately do not list those tables.

## Passwords and sign-in

- scrypt (N=32768, r=8, p=1, 64-byte key, random 16-byte salt); timing-safe
  comparison. Plain-text passwords are never stored or logged.
- Policy: 12–128 characters, at least 5 different characters, must not
  contain the email name.
- Unknown email and wrong password give the same message and take the same
  time (a dummy hash is checked).
- 5 failures lock the account for 15 minutes. 30 failures from one IP in
  15 minutes throttle that IP. Every attempt is recorded in `app.auth_events`.
- Changing a password requires the current one and ends every other
  session. Disabling an account ends all its sessions immediately.

### Error states (`error.reason`)

| reason | HTTP | Meaning |
|---|---|---|
| `not_signed_in` | 401 | No session cookie |
| `session_invalid` | 401 | Unknown token |
| `session_expired` | 401 | Idle or absolute limit reached |
| `session_ended` | 401 | Signed out, password changed, or account disabled |
| `invalid_credentials` | 401 | Email or password is incorrect |
| `account_locked` | 429 | Too many failures for this account |
| `too_many_attempts` | 429 | Too many failures from this network |
| `password_change_required` | 403 | Temporary password must be replaced first |
| `not_permitted` | 403 | Role lacks the permission (or RLS refused the write) |
| `origin_not_allowed` | 403 | State-changing request from an origin not in `APP_ORIGINS` |
| `environment_not_configured` | 503 | `APP_ENV` missing |
| `environment_mismatch` | 503 | `APP_ENV` does not match the database's stamp |

## Endpoints

| Endpoint | Who | Purpose |
|---|---|---|
| `POST /api/auth/login` | anyone | Sign in; sets the session cookie |
| `POST /api/auth/logout` | signed in | Ends the session, clears the cookie |
| `GET /api/auth/session` | signed in | Current user, environment, `demo` flag |
| `POST /api/auth/password` | signed in | Change password |
| `GET/POST/DELETE /api/admin/users` | owner, admin | List, create (returns a one-time temporary password), disable |
| `GET /api/admin/integrations` | owner, admin | Each provider marked connected / disconnected / simulated (demo only) |
| `GET /api/content` | anyone | Published website content |
| `GET/POST/PATCH/DELETE /api/admin/content` | owner, admin (`content.manage`) | Menu, packages and prices, add-ons, FAQs, announcements: list, create (unpublished), edit, publish/unpublish. Only announcements can be deleted |
| `GET/PATCH /api/admin/settings` | owner, admin (`settings.manage`) | Contact details, hours, cities, deposit, operating status |
| `POST /api/demo/reset` | owner, admin — **demo only** | Restore the demo data; 404 in live |

Every non-GET request must carry an `Origin` listed in `APP_ORIGINS`.
Every response carries `X-App-Environment: demo|live`.

## Environments

Two separate databases, one per environment:

| | DEMO | LIVE |
|---|---|---|
| Supabase project | `tc-tacos-demo` (ref `chjxhlkqzhbslwaivphn`) | `tc-tacos` (ref `ucqtwzywzspwkgsiqmgz`) |
| Local | `.local/pgdata-demo` | `.local/pgdata-live` |
| Data | Fictional customers, test bookings, simulated payments, test messages — every name labelled "(Demo …)", emails `@demo.tctacos.invalid`, phones 509-555-01xx, venues "Demo Venue …" | Real business data only; no fictional records, no test accounts |
| Payments | `provider = 'simulated'` only | `simulated` refused |
| Integrations | `disabled` or `simulated`; `live` refused | `disabled` or `live`; `simulated` refused; reported as **disconnected** until real credentials exist |
| Seed / reset | `npm run demo:provision`, `npm run demo:reset`, `POST /api/demo/reset` | Refused by code **and** by the database |

Enforcement, in layers:

1. **Stamp.** `app.environment` holds one row, `demo` or `live`, written
   once by `npm run db:init-env` and immutable afterwards (trigger).
2. **Server.** `getAppDb()` compares the stamp with `APP_ENV` before any
   request is served; a mismatch or a missing `APP_ENV` answers 503.
3. **Database triggers.** Payments and integration modes are checked
   against the stamp; an unstamped database accepts no payments at all.
4. **No reset routine in the database.** Demo seeding and reset are SQL
   generated by `server/demo/seed.ts`; the SQL re-checks the stamp before
   touching anything and raises an error unless it is `demo`. The live
   database contains no function that deletes data.

Audit records stay append-only in both environments — a demo reset adds
its own audit entries instead of erasing the log.

### Migrations are additive

Migrations 0007 and 0008 only add objects and rows: no `DELETE`, `DROP`,
`REVOKE`, `UPDATE` or `CREATE OR REPLACE`, and no security-definer
functions. The Section 07 role `manager` remains as a retired row; a check
constraint on `app.users` allows only owner/admin/staff/customer.
`app_user` receives privileges table by table (read-only on roles, audit
records and the environment stamp; none on credentials, sessions, sign-in
events or the migration ledger).

### Demo accounts (provisioning)

`npm run demo:provision` (with `APP_ENV=demo`) rebuilds the demo data and
creates six accounts — owner, admin, two staff, two customers — with new
random 20-character passwords. They are printed once and saved to
`.local/demo-credentials.<target>.json` (git-ignored, mode 600). Passwords
are never committed. `npm run demo:reset` restores the records but keeps the
accounts and passwords. For a hosted demo database without `DATABASE_URL`,
`node server/db/cli.ts demo-sql --accounts` prints the same data as SQL (it
re-checks the stamp itself) and saves the passwords locally. Add
`--first-load` for an empty demo database: the SQL is then insert-only (no
DELETE or UPDATE) and refuses to run if any demo data already exists. The
hosted `tc-tacos-demo` database was loaded this way on 2026-12-15; its
passwords are in `.local/demo-credentials.hosted.json` on the machine that
generated them.

### Real accounts (live)

```powershell
$env:APP_ENV = "live"
npm run users:create -- --role owner --email <owner email> --name "<full name>"
```

Prints a temporary password once; the account must change it at first
sign-in. Administrators then create staff and customer accounts through
`/api/admin/users`.

## Environment variables

How to enter them in Vercel: [VERCEL_SETUP.md](VERCEL_SETUP.md).

Documented in `.env.example`; values live only in server environments
(Vercel project settings or a git-ignored `.env.local`).

| Name | Required | Example | Notes |
|---|---|---|---|
| `APP_ENV` | yes | `demo` or `live` | Must match the database stamp |
| `DATABASE_URL` | for hosted | — | Secret. A different database per environment |
| `APP_ORIGINS` | for the API | `https://ttc-tony.vercel.app` | Comma-separated origins allowed to send state-changing requests |
