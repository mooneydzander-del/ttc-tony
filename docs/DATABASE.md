# Database

One PostgreSQL database is shared by the public website and the future TC
Tacos Manager app. Section 07 built its foundation: the schema, migrations,
typed access helpers and tests. Since Section 09 the website reads its
business content from it. No booking, dashboard or automation feature uses it
yet.

| | |
|---|---|
| Hosted | Supabase project **tc-tacos** (ref `ucqtwzywzspwkgsiqmgz`, region us-west-1, Postgres 17, free tier) |
| Hosted demo | Supabase project **tc-tacos-demo** (ref `chjxhlkqzhbslwaivphn`) — fictional data only |
| Local | PGlite (Postgres in WebAssembly), one per environment: `.local/pgdata-demo`, `.local/pgdata-live` (git-ignored) |
| Schema | `app` (private: not exposed through Supabase's REST/GraphQL API) |
| Timezone | `America/Los_Angeles` (database default and `business_settings.timezone`) |
| Money | integer **cents** (`*_cents integer`, never float/numeric) |
| Time | `timestamptz` everywhere; calendar days are `date` in the business timezone |
| IDs | `uuid` (`gen_random_uuid()`); human numbers `quote_no` / `booking_no` are identity columns |

## Commands

```powershell
npm install                 # once
npm run db:migrate          # apply pending migrations
npm run db:status           # applied / pending / changed per migration
npm run db:init-env         # stamp the database as APP_ENV (demo|live), once
npm run db:seed-catalog     # first content load from data/*.js (never overwrites)
npm run demo:provision      # demo only: fictional data + demo accounts (see AUTH.md)
npm test                    # all tests on fresh in-memory databases
npm run typecheck           # TypeScript (types only, no build output)
```

All commands need `APP_ENV=demo` or `APP_ENV=live`. Without `DATABASE_URL` they use that environment's local PGlite database. With
`DATABASE_URL` (environment or a git-ignored `.env.local`, see
`.env.example`) they use that Postgres server over TLS. The connection string
is a secret: it lives only in server environment variables, never in code,
docs, commits or browser files.

## Migrations

Versioned SQL files in `supabase/migrations/`, named
`<YYYYMMDDHHMMSS>_<name>.sql` (the Supabase CLI convention):

| Version | Name | Contents |
|---|---|---|
| 20261211000100 | foundation | `app` schema, `btree_gist`, timezone, migration ledger, helpers, roles, users, business settings, integration settings |
| 20261211000200 | catalog | menu categories and items, packages, inclusions, add-ons, pricing rules |
| 20261211000300 | operations | customers, requests, trucks, staff, availability, quotes, bookings, holds, allocations, payments, contracts |
| 20261211000400 | messaging_automation_audit | messages, notifications, automation events, audit records and triggers, RLS lockdown |
| 20261211000500 | reference_data | roles, the settings row, 3 trucks, disabled integrations |
| 20261211000600 | function_search_path | pins `search_path` on helper functions (Supabase security advisor) |
| 20261211000700 | auth_rls | roles admin/customer (manager retired, not deleted), customer accounts, credentials, sessions, auth events, `app_user` role with explicit grants, claim helpers, RLS policies, `staff_assignments` view. Additive only |
| 20261211000800 | environment | `app.environment` stamp, payment + integration environment guards. Additive only |
| 20261215000900 | public_content | hours, social links and operating status on `business_settings`; photo alt text; inclusion slug + body; `faq_items`, `announcements`; audit on content tables; role `site_visitor` with column grants and published-only policies. Additive only |
| 20261220001000 | platform | booking policy, promotions, agreement templates, commission terms and ledger, portal links, payment events, message wording, preferences, push, calendar copies. Local only so far |

Rules:

- **Never edit an applied migration.** `app.schema_migrations` stores each
  file's SHA-256 (line endings normalized), and `db:migrate` refuses to run
  when an applied file has changed. Add a new file instead.
- Each migration runs in one transaction together with its ledger row.
- The SQL is plain Postgres that runs on both Supabase and PGlite. Supabase-only
  roles (`anon`, `authenticated`) are handled only when they exist.
- After a migration, regenerate `server/db/database.types.ts` with the
  Supabase type generator for schema `app`.
- The hosted projects are migrated through the Supabase connector, with the
  same files and the same ledger rows and checksums (each file's SQL plus its
  `app.schema_migrations` row, exactly as `migrate.ts` writes them). Once
  `DATABASE_URL` is set, `npm run db:migrate` takes over.
- Rollback for 0007/0008 on live: both only add objects, and nothing uses
  them until the backend is deployed, so leaving them in place is safe. If
  they ever had to be removed, that is a new compensating migration (0009)
  that drops exactly what they added (view, policies, functions, triggers,
  the three auth tables, `app.environment`, the two `users` columns and
  checks, the two role rows, `app_user`). It is destructive by nature, runs
  only with the owner's approval, and is checked against the pre-0007 data
  snapshot in `.local/`. Supabase's free plan keeps no automatic backups:
  take a snapshot before every live migration.
- Hosted state (2026-12-20): `tc-tacos-demo` has 0001–0010 (0010 applied through the connector with its ledger row and checksum, schema verified against a local rehearsal) and demo data including the platform settings. `tc-tacos` (live) is unchanged at 0001–0008.
- Earlier hosted state (2026-12-15): `tc-tacos-demo` has migrations 0001–0009,
  stamp `demo`, website content and demo data. `tc-tacos` (live) has 0001–0008
  (applied 2026-12-15 with the owner's approval), stamp `live`, catalog
  only: no users, customers, bookings or payments. **0009 and the content
  load are not on live yet; they need the owner's approval.**

## Tables (33)

Columns `created_at` / `updated_at` exist wherever rows change. A trigger
maintains `updated_at`.

### People and access
- **roles**: `owner`, `admin`, `staff`, `customer` (Section 08). `manager`
  from Section 07 is kept as a retired row; `users_role_supported` stops
  anyone holding it. Permissions: [AUTH.md](AUTH.md).
- **user_credentials**, **sessions**, **auth_events** (Section 08): scrypt
  password hashes, hashed session tokens, sign-in log. Server connection
  only; `app_user` has no privileges on them.
- **environment** (Section 08): single immutable row, `demo` or `live`.
- **users**: Manager logins. `auth_user_id` links to an auth provider later
  (no FK, so the schema stays portable). Email is unique, case-insensitive.
- **staff_members**: people who work events, optionally linked to a user.
- **trucks**: the three food trucks (`truck-1` to `truck-3`; names are
  placeholders until TC Tacos names them).

### Business configuration
- **business_settings**: exactly one row (`id = true`). Holds timezone (fixed),
  currency USD, service area, truck count 3, max events per day 3, and
  deposit 20000 cents. `hold_duration_minutes`, `public_email` and
  `public_phone` stay **null** until TC Tacos confirms them, and so does
  `business_hours` (`[{"day":0-6,"opens":"HH:MM","closes":"HH:MM"}]`, 0 =
  Sunday; a missing day is closed). `operating_status` is general, never about
  one date.
- **announcements**: bilingual, draft/published, optional start and end.
  Publishing needs all four texts. The schedule is enforced by RLS.
- **integration_settings**: one row per external integration, all
  `disabled`. `mode` is `disabled` / `simulated` / `live`. `secret_env_var`
  stores only the *name* of an environment variable (format-checked so a
  key-looking value is rejected), never a secret.

### Catalog (source of the website's content)
- **menu_categories**, **menu_items**: bilingual names, descriptions and
  verified ingredients. `dietary_labels` is empty (nothing verified).
- **packages**: `starting_price_cents` 100000 / 200000 / 300000.
  **package_inclusions** holds the 4 verified "included with every package"
  items (cooked fresh on-site, your menu, $200 reserves your date, reviewed by
  Tony).
- **add_ons**: `pricing_unit` is flat / per_guest / per_hour / quoted, where
  quoted means no price. `is_approved` defaults to false, matching the site.
  Empty for now.
- **faq_items**: bilingual questions and answers, category, optional event
  page and homepage position.
- **pricing_rules**: future quote rules (base, per guest, travel fee,
  minimum, discount, surcharge, deposit). Exactly one of `amount_cents` or
  `percent_bps`, optional guest and date ranges, and `is_active` defaults
  to false. Empty: no pricing rules are verified.

`npm run db:seed-catalog` loads the verified starting content from
`data/*.js` into a new database. It inserts what is missing and fills empty
fields only, so running it again never undoes an edit.

### Customers and requests
- **customers**: must have an email or a phone. Email is unique,
  case-insensitive. Preferred language is `en` / `es`.
- **customer_requests**: what a customer asked for (source, event type,
  date, guests, package, city, message). Its status is deliberately short
  (`received`, `in_review`, `quoted`, `booked`, `closed`). This is **not** a
  leads pipeline: no stages, scores, owners or follow-up cadences (project
  rule 9).

### Scheduling and capacity
- **availability_blocks**: closures and unavailability for the business, a
  truck or a staff member, as a bounded `tstzrange`. The scope must match its
  target.
- **reservation_holds**: a short claim on a date/time (optionally a truck)
  while a customer finishes booking. A GiST exclusion constraint prevents two
  *active* holds from overlapping on one truck. `event_date` must be the
  Los Angeles date of the hold's start.
- **resource_allocations**: which truck or staff member works which booking
  and when. Exclusion constraints prevent double-booking a truck or a person
  (released allocations don't count). Back-to-back periods are allowed
  (`[start, end)`).

### Quotes, bookings, money, documents
- **quotes** / **quote_lines**:
  - `total = subtotal − discount + fee + tax` and `discount ≤ subtotal`.
  - `deposit ≤ total`; `accepted` needs `accepted_at`.
  - Each line requires `line_total = quantity × unit_price`.
  - `supersedes_id` chains revisions.
- **bookings**:
  - `event_date` must equal the Los Angeles date of `event_starts_at` (a
    23:30 PDT start is still that day, even though it is the next day in UTC).
  - End after start, at most 24 h.
  - `pending_review` → `confirmed` requires `confirmed_at` and `total_cents`
    (Tony confirms the total).
  - `cancelled` ⇔ `cancelled_at`.
- **payments**:
  - `amount_cents > 0`, and `kind` (deposit / balance / refund / adjustment)
    gives the direction.
  - `provider` is one of manual / stripe / paypal / square / calendly /
    simulated. No processor is chosen and the deposit method is unverified.
  - `(provider, provider_payment_id)` is unique (idempotent webhooks).
  - `succeeded` needs `paid_at`.
- **contracts**: versioned per booking. `signed` needs `signed_at` and
  `signer_name`. `document_path` is a storage path, never a public URL with a
  token.

### Communication and automation
- **messages**: one log for email / SMS / chat / phone / internal notes,
  linked to a customer, request or booking. `(channel, external_id)` is
  unique.
- **notifications**: to a user or a customer (exactly one), by in-app,
  email, SMS or push, with delivery state and a schedule.
- **automation_events**: a transactional outbox. Code writes an event such
  as `booking.confirmed` in the same transaction as the change, and a worker
  or n8n delivers it later. `idempotency_key` is unique and failures retry
  through `attempts` / `available_at`. Nothing consumes it yet.

### Audit
- **audit_records**: append-only (update/delete raise an error). Triggers on
  users, settings, integrations, packages, add-ons, pricing rules,
  customers, quotes, bookings, holds, allocations, payments, contracts and
  availability record insert/update/delete with old/new JSON and changed
  columns. Updates that change only `updated_at` are skipped.
- Server code sets the actor per transaction:
  `db.transaction(fn, { actorType: 'user', actorId, requestId })`. This uses
  `set_config('app.actor_*', …, true)`, so it cannot leak between requests.

## Security

- Every `app` table has row level security on, and all privileges are
  revoked from Supabase's `anon` and `authenticated` roles: the public API
  keys can read nothing.
- Section 08 adds policies for the restricted role `app_user` only. The
  server switches into it per request with the signed-in user's claims; see
  [AUTH.md](AUTH.md) for the role matrix and the demo/live separation.
- Section 09 adds the role `site_visitor` for anonymous website reads: SELECT
  on named public columns of 8 tables, published rows only, no writes.
- Only server code connects, using the database connection string from a
  server environment variable.
- Hosted connections use TLS with full verification (Supabase CA valid until
  2031-04-26, host name checked). TLS options in `DATABASE_URL` are ignored, so
  they cannot switch it off.
- Helper functions have a pinned `search_path`. The audit trigger is
  `security definer` with `search_path = app, pg_catalog`.

## Known follow-ups (later sections)

- Supabase's performance advisor reports unused indexes (expected while the
  tables are empty) and 19 foreign keys without a covering index. These are
  low-volume "who did it" or optional links such as `created_by`,
  `confirmed_by`, `package_id` on quotes and `supersedes_id`. Add indexes when
  real queries need them.
- Business data still to confirm before use: hold duration, truck names,
  public contact details, add-ons, pricing rules, payment processor.
