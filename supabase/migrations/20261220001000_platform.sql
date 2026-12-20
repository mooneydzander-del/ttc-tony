-- 0010 — booking platform: planner, quotes, agreements, payments,
-- commissions, messaging, push and calendar sync.
--
-- Additive. No existing record is changed or removed. Three CHECK
-- constraints are replaced by wider ones (they accept everything the old
-- ones did). Business rules TC Tacos has not confirmed are NULL, which
-- the server treats as "Tony decides", never as a guessed value.

-- ------------------------------------------------------------ roles
-- The marketing agency gets its own role. It can see commission entries
-- and nothing else: no customers, bookings, messages or settings.
insert into app.roles (code, name, description, sort_order) values
  ('agency', 'Agency', 'Sees its own commission statement only.', 9)
on conflict (code) do nothing;

alter table app.users drop constraint users_role_supported;
alter table app.users add constraint users_role_supported check (role_code in ('owner','admin','staff','customer','agency'));

-- TC Tacos accounts cannot create or change agency accounts (provisioned by the server operator).
alter policy users_admin_insert on app.users
  with check ((app.claim_role() = 'owner' and role_code <> 'agency') or (app.claim_role() = 'admin' and role_code in ('staff','customer')));
alter policy users_admin_update on app.users
  using ((app.claim_role() = 'owner' and role_code <> 'agency') or (app.claim_role() = 'admin' and role_code in ('staff','customer')))
  with check ((app.claim_role() = 'owner' and role_code <> 'agency') or (app.claim_role() = 'admin' and role_code in ('staff','customer')));
alter policy users_admin_delete on app.users
  using ((app.claim_role() = 'owner' and role_code <> 'agency') or (app.claim_role() = 'admin' and role_code in ('staff','customer')));

alter table app.auth_events drop constraint auth_events_event_check;
alter table app.auth_events add constraint auth_events_event_check
  check (event in ('login_succeeded','login_failed','login_locked','login_throttled','logout','password_changed',
                   'user_created','user_disabled','portal_link_created','portal_link_used','portal_link_failed'));

-- ------------------------------------------------------------ booking rules (one row)
create table app.booking_policy (
  id                        boolean primary key default true check (id),
  requests_enabled          boolean not null default false,          -- native booking form on/off
  one_event_per_truck_day   boolean not null default true,           -- three trucks, up to three events per day
  default_event_minutes     integer check (default_event_minutes between 30 and 1440),
  setup_minutes             integer check (setup_minutes between 0 and 720),
  teardown_minutes          integer check (teardown_minutes between 0 and 720),
  min_notice_days           integer check (min_notice_days between 0 and 365),
  max_advance_days          integer check (max_advance_days between 1 and 1095),
  min_guests                integer check (min_guests > 0),
  max_guests                integer check (max_guests > 0),
  quote_valid_days          integer check (quote_valid_days between 1 and 365),
  balance_due_days          integer check (balance_due_days between 0 and 365),    -- days before the event
  deposit_refund_days       integer check (deposit_refund_days between 0 and 365), -- null = Tony decides each refund
  require_agreement         boolean not null default true,
  reminder_days             integer[] not null default '{7,1}',                    -- event reminders, days before
  followup_days             integer check (followup_days between 1 and 60),        -- thank-you message, days after; null = off
  cancellation_policy_en    text check (length(cancellation_policy_en) between 1 and 4000),
  cancellation_policy_es    text check (length(cancellation_policy_es) between 1 and 4000),
  updated_at                timestamptz not null default now(),
  constraint booking_policy_guests check (min_guests is null or max_guests is null or min_guests <= max_guests),
  constraint booking_policy_cancellation_bilingual check ((cancellation_policy_en is null) = (cancellation_policy_es is null))
);
insert into app.booking_policy (id) values (true);
create trigger booking_policy_updated_at before update on app.booking_policy for each row execute function app.set_updated_at();

alter table app.pricing_rules
  add column label_en text check (length(label_en) between 1 and 120),
  add column label_es text check (length(label_es) between 1 and 120);

create table app.promotions (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  name_en          text not null check (length(name_en) between 1 and 120),
  name_es          text not null check (length(name_es) between 1 and 120),
  amount_cents     integer check (amount_cents > 0),
  percent_bps      integer check (percent_bps between 1 and 10000),
  package_id       uuid references app.packages(id) on delete set null,
  min_subtotal_cents integer check (min_subtotal_cents >= 0),
  starts_on        date,                                   -- when the code can be used
  ends_on          date,
  max_redemptions  integer check (max_redemptions > 0),
  is_active        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint promotions_one_value check ((amount_cents is null) <> (percent_bps is null)),
  constraint promotions_dates check (starts_on is null or ends_on is null or starts_on <= ends_on)
);
create trigger promotions_updated_at before update on app.promotions for each row execute function app.set_updated_at();

-- ------------------------------------------------------------ requests and quotes
alter table app.customer_requests
  add column request_no       bigint generated always as identity,
  add column start_time       time,
  add column duration_minutes integer check (duration_minutes between 30 and 1440),
  add column venue_name       text check (length(venue_name) <= 160),
  add column selections       jsonb not null default '{}'::jsonb check (jsonb_typeof(selections) = 'object'),
  add column estimate         jsonb check (estimate is null or jsonb_typeof(estimate) = 'object'),
  add column dietary_notes    text check (length(dietary_notes) <= 1000),
  add column promo_code       text check (length(promo_code) <= 20),
  add column attribution      jsonb not null default '{}'::jsonb check (jsonb_typeof(attribution) = 'object'),
  add column manager_notes    text check (length(manager_notes) <= 5000),
  add column close_reason     text check (length(close_reason) <= 500),
  add column submission_key   text check (length(submission_key) between 16 and 80),
  add constraint customer_requests_request_no_key unique (request_no),
  add constraint customer_requests_submission_key unique (submission_key);

alter table app.quotes
  add column event_type       text check (event_type in ('wedding','birthday','graduation','corporate','private','other')),
  add column event_starts_at  timestamptz,
  add column event_ends_at    timestamptz,
  add column venue_name       text,
  add column venue_address    text,
  add column venue_city       text,
  add column message_to_customer text check (length(message_to_customer) <= 2000),
  add column promotion_id     uuid references app.promotions(id) on delete set null,
  add column balance_due_on   date,
  add column declined_at      timestamptz,
  add column decline_reason   text check (length(decline_reason) <= 500),
  add column language         text not null default 'en' check (language in ('en','es')),
  add constraint quotes_event_times check (event_starts_at is null or event_ends_at is null or event_ends_at > event_starts_at);
create unique index quotes_one_accepted_per_request on app.quotes (request_id) where status = 'accepted' and request_id is not null;

alter table app.quote_lines drop constraint quote_lines_kind_check;
alter table app.quote_lines add constraint quote_lines_kind_check
  check (kind in ('package','menu_item','add_on','guests','surcharge','travel','fee','discount','tax','adjustment'));

alter table app.bookings
  add column attention        text check (length(attention) <= 500),     -- something Tony must resolve
  add column balance_due_on   date,
  add column completed_at     timestamptz,
  add column crew_notes       text check (length(crew_notes) <= 2000);

-- ------------------------------------------------------------ agreements
create table app.contract_templates (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(name) between 1 and 120),
  version      integer not null default 1 check (version > 0),
  status       text not null default 'draft' check (status in ('draft','approved','retired')),
  title_en     text not null check (length(title_en) between 1 and 160),
  title_es     text not null check (length(title_es) between 1 and 160),
  body_en      text not null check (length(body_en) between 1 and 40000),
  body_es      text not null check (length(body_es) between 1 and 40000),
  approved_at  timestamptz,
  approved_by  uuid references app.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint contract_templates_approved check (status <> 'approved' or approved_at is not null)
);
create unique index contract_templates_one_approved on app.contract_templates ((true)) where status = 'approved';
create trigger contract_templates_updated_at before update on app.contract_templates for each row execute function app.set_updated_at();

alter table app.contracts
  add column template_id  uuid references app.contract_templates(id) on delete set null,
  add column language     text not null default 'en' check (language in ('en','es')),
  add column title        text,
  add column body         text,                 -- the exact text the customer saw
  add column signer_user_agent text check (length(signer_user_agent) <= 300);

create function app.contracts_signed_immutable() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if old.status = 'signed' and (new.body is distinct from old.body or new.title is distinct from old.title
     or new.signer_name is distinct from old.signer_name or new.signed_at is distinct from old.signed_at
     or new.document_sha256 is distinct from old.document_sha256 or new.booking_id is distinct from old.booking_id
     or new.status not in ('signed','void')) then
    raise exception 'A signed agreement cannot be changed' using errcode = '23514', constraint = 'contracts_signed_immutable';
  end if;
  return new;
end $$;
create trigger contracts_signed_guard before update on app.contracts for each row execute function app.contracts_signed_immutable();

-- ------------------------------------------------------------ payments
alter table app.payments
  add column method           text check (method in ('card','paypal','cash','check','transfer','other')),
  add column refund_of        uuid references app.payments(id) on delete restrict,
  add column idempotency_key  text unique check (length(idempotency_key) between 8 and 200),
  add column checkout_url     text check (checkout_url ~ '^(https://|/)'),
  add column checkout_expires_at timestamptz,
  add column note             text check (length(note) <= 500),
  add column commission_cents integer not null default 0 check (commission_cents >= 0),
  add constraint payments_refund_link check (kind <> 'refund' or refund_of is not null);
create index payments_refund_idx on app.payments (refund_of) where refund_of is not null;
create index payments_hold_idx on app.payments (hold_id) where hold_id is not null;
create index payments_quote_idx on app.payments (quote_id) where quote_id is not null;

-- Every provider notification once, however often it is delivered.
create table app.payment_events (
  id                 uuid primary key default gen_random_uuid(),
  provider           text not null check (provider in ('stripe','paypal','simulated')),
  provider_event_id  text not null check (length(provider_event_id) between 1 and 200),
  event_type         text not null check (length(event_type) between 1 and 120),
  payment_id         uuid references app.payments(id) on delete restrict,
  outcome            text not null check (outcome in ('applied','ignored','unmatched')),
  detail             text check (length(detail) <= 500),
  received_at        timestamptz not null default now(),
  constraint payment_events_once unique (provider, provider_event_id)
);
create index payment_events_payment_idx on app.payment_events (payment_id) where payment_id is not null;

-- ------------------------------------------------------------ commission ledger
create table app.commission_terms (
  id              boolean primary key default true check (id),
  agency_name     text not null default 'Agency' check (length(agency_name) between 1 and 120),
  amount_cents    integer not null default 5000 check (amount_cents >= 0),
  is_active       boolean not null default false,              -- needs the owner's written OK in live
  agreed_at       timestamptz,
  agreed_by       uuid references app.users(id) on delete set null,
  updated_at      timestamptz not null default now(),
  constraint commission_terms_agreed check (not is_active or agreed_at is not null)
);
insert into app.commission_terms (id) values (true);
create trigger commission_terms_updated_at before update on app.commission_terms for each row execute function app.set_updated_at();

create table app.commission_entries (
  id            uuid primary key default gen_random_uuid(),
  entry_no      bigint generated always as identity unique,
  booking_id    uuid not null references app.bookings(id) on delete restrict,
  payment_id    uuid references app.payments(id) on delete restrict,
  kind          text not null check (kind in ('earned','reversal')),
  amount_cents  integer not null,
  status        text not null check (status in ('simulated','accrued','collected')),
  provider_ref  text check (length(provider_ref) <= 200),
  reason        text not null check (length(reason) between 1 and 300),
  created_at    timestamptz not null default now(),
  constraint commission_entries_sign check ((kind = 'earned' and amount_cents >= 0) or (kind = 'reversal' and amount_cents <= 0)),
  constraint commission_entries_once unique (booking_id, kind)     -- one commission and at most one reversal per booking
);
create index commission_entries_payment_idx on app.commission_entries (payment_id) where payment_id is not null;

create function app.commission_entries_guard() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare env text := app.current_environment();
begin
  if tg_op = 'DELETE' then
    if env = 'demo' then return old; end if;       -- demo reset only
    raise exception 'Commission entries are append-only' using errcode = 'P0001';
  elsif tg_op = 'UPDATE' then
    if new.status = 'collected' and old.status = 'accrued' and new.amount_cents = old.amount_cents
       and new.booking_id = old.booking_id and new.kind = old.kind then return new; end if;
    raise exception 'Commission entries are append-only' using errcode = 'P0001';
  end if;
  if env is null or (env = 'demo') <> (new.status = 'simulated') then
    raise exception 'Commission status does not match the environment' using errcode = '23514', constraint = 'commission_entries_environment';
  end if;
  return new;
end $$;
create trigger commission_entries_rules before insert or update or delete on app.commission_entries
  for each row execute function app.commission_entries_guard();

-- What both sides see: no customer details.
create view app.commission_statement with (security_barrier) as
select e.id, e.entry_no, e.kind, e.amount_cents, e.status, e.reason, e.created_at,
       b.booking_no, b.event_date, b.status as booking_status
  from app.commission_entries e join app.bookings b on b.id = e.booking_id
 where app.claim_role() in ('agency','owner','admin');
grant select on app.commission_statement to app_user;

-- ------------------------------------------------------------ portal links, rate limits
create table app.portal_links (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references app.customers(id) on delete cascade,
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at   timestamptz not null,
  last_used_at timestamptz,
  revoked_at   timestamptz,
  created_by   uuid references app.users(id) on delete set null,
  created_at   timestamptz not null default now()
);
create index portal_links_customer_idx on app.portal_links (customer_id);

create table app.rate_counters (
  bucket        text not null check (length(bucket) <= 120),
  window_start  timestamptz not null,
  hits          integer not null default 1,
  primary key (bucket, window_start)
);

-- ------------------------------------------------------------ messaging
alter table app.notifications drop constraint notifications_status_check;
alter table app.notifications add constraint notifications_status_check
  check (status in ('pending','sent','failed','read','cancelled','simulated','blocked'));
alter table app.notifications
  add column topic                text not null default 'general' check (topic ~ '^[a-z_]{2,30}$'),
  add column language             text not null default 'en' check (language in ('en','es')),
  add column to_address           text check (length(to_address) <= 300),
  add column subject              text check (length(subject) <= 300),
  add column body                 text check (length(body) <= 20000),
  add column link                 text check (link ~ '^/' and length(link) <= 300),
  add column booking_id           uuid references app.bookings(id) on delete cascade,
  add column request_id           uuid references app.customer_requests(id) on delete cascade,
  add column provider             text check (length(provider) <= 40),
  add column provider_message_id  text check (length(provider_message_id) <= 200),
  add column attempts             integer not null default 0 check (attempts >= 0),
  add column dedupe_key           text unique check (length(dedupe_key) between 3 and 200);
create index notifications_booking_idx on app.notifications (booking_id) where booking_id is not null;
create index notifications_request_idx on app.notifications (request_id) where request_id is not null;
create index notifications_customer_idx on app.notifications (customer_id, created_at desc) where customer_id is not null;

create table app.notification_preferences (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references app.users(id) on delete cascade,
  customer_id  uuid references app.customers(id) on delete cascade,
  topic        text not null check (topic ~ '^[a-z_]{2,30}$'),
  channel      text not null check (channel in ('email','sms','push')),
  enabled      boolean not null,
  updated_at   timestamptz not null default now(),
  constraint notification_preferences_owner check ((user_id is null) <> (customer_id is null)),
  constraint notification_preferences_once unique nulls not distinct (user_id, customer_id, topic, channel)
);
create index notification_preferences_customer_idx on app.notification_preferences (customer_id) where customer_id is not null;
create trigger notification_preferences_updated_at before update on app.notification_preferences for each row execute function app.set_updated_at();

create table app.message_templates (
  id          uuid primary key default gen_random_uuid(),
  key         text not null unique check (key ~ '^[a-z][a-z0-9_.]{1,60}$'),
  subject_en  text not null check (length(subject_en) between 1 and 200),
  subject_es  text not null check (length(subject_es) between 1 and 200),
  body_en     text not null check (length(body_en) between 1 and 5000),
  body_es     text not null check (length(body_es) between 1 and 5000),
  is_enabled  boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger message_templates_updated_at before update on app.message_templates for each row execute function app.set_updated_at();

alter table app.messages add column read_at timestamptz;     -- read by the other side

create table app.push_subscriptions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references app.users(id) on delete cascade,
  endpoint      text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh        text not null check (length(p256dh) between 80 and 100),
  auth          text not null check (length(auth) between 16 and 40),
  device        text check (length(device) <= 200),
  last_sent_at  timestamptz,
  failures      integer not null default 0,
  created_at    timestamptz not null default now()
);
create index push_subscriptions_user_idx on app.push_subscriptions (user_id);

create index commission_terms_agreed_by_idx on app.commission_terms (agreed_by) where agreed_by is not null;
create index contract_templates_approved_by_idx on app.contract_templates (approved_by) where approved_by is not null;
create index contracts_template_idx on app.contracts (template_id) where template_id is not null;
create index quotes_promotion_idx on app.quotes (promotion_id) where promotion_id is not null;

-- ------------------------------------------------------------ calendar sync + automation
create table app.calendar_syncs (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null unique references app.bookings(id) on delete cascade,
  external_id    text check (length(external_id) <= 200),
  status         text not null check (status in ('simulated','synced','failed','removed')),
  error          text check (length(error) <= 500),
  synced_at      timestamptz not null default now()
);

alter table app.automation_events
  add column lease_until timestamptz,
  add column handled_by  text check (length(handled_by) <= 60);

create table app.integration_checks (
  id          bigint generated always as identity primary key,
  provider    text not null references app.integration_settings(provider) on delete cascade,
  ok          boolean not null,
  detail      text check (length(detail) <= 500),
  checked_at  timestamptz not null default now()
);
create index integration_checks_idx on app.integration_checks (provider, checked_at desc);

insert into app.integration_settings (provider, display_name, mode, secret_env_var, notes) values
  ('stripe',          'Stripe Connect',          'disabled', 'STRIPE_SECRET_KEY',          'Card payments on TC Tacos'' own Stripe account.'),
  ('paypal',          'PayPal',                  'disabled', 'PAYPAL_CLIENT_SECRET',       'PayPal checkout on TC Tacos'' own PayPal account.'),
  ('google_calendar', 'Google Calendar',         'disabled', 'GOOGLE_SERVICE_ACCOUNT_JSON','Copies confirmed events to a Google calendar. One way.'),
  ('web_push',        'Phone notifications',     'disabled', 'VAPID_PRIVATE_KEY',          'Notifications from the Manager app.'),
  ('assistant',       'Catering assistant (AI)', 'disabled', 'OPENAI_API_KEY',             'Without it the assistant answers from the website content only.'),
  ('ads',             'Ad conversion tracking',  'disabled', null,                         'Google Ads / Meta measurement.')
on conflict (provider) do nothing;

-- ------------------------------------------------------------ audit, RLS, grants
do $$
declare t text;
begin
  foreach t in array array['booking_policy','promotions','contract_templates','commission_terms','commission_entries','message_templates',
                           'trucks','staff_members'] loop
    execute format('create trigger %I after insert or update or delete on app.%I for each row execute function app.audit_row()', t || '_audit', t);
  end loop;
  foreach t in array array['booking_policy','promotions','contract_templates','payment_events','commission_terms','commission_entries','portal_links',
                           'rate_counters','notification_preferences','message_templates','push_subscriptions','calendar_syncs','integration_checks'] loop
    execute format('alter table app.%I enable row level security', t);
  end loop;
end $$;

-- Read and change through the Manager
grant select, update on app.booking_policy to app_user;
grant select, insert, update, delete on app.promotions, app.contract_templates, app.message_templates,
  app.notification_preferences, app.push_subscriptions to app_user;
-- Read only: written by the server's payment and automation code
grant select on app.payment_events, app.commission_terms, app.commission_entries, app.calendar_syncs, app.integration_checks to app_user;
grant update (is_active, agreed_at, agreed_by) on app.commission_terms to app_user;
grant usage, select on all sequences in schema app to app_user;
-- portal_links and rate_counters: no grants at all (server only)

create policy booking_policy_read on app.booking_policy for select to app_user using (app.claim_role() is not null and app.claim_role() <> 'agency');
create policy booking_policy_admin on app.booking_policy for update to app_user using (app.is_admin()) with check (app.is_admin());
do $$
declare t text;
begin
  foreach t in array array['promotions','contract_templates','message_templates'] loop
    execute format('create policy %I on app.%I for all to app_user using (app.is_admin()) with check (app.is_admin())', t || '_admin', t);
  end loop;
  foreach t in array array['payment_events','calendar_syncs','integration_checks'] loop
    execute format('create policy %I on app.%I for select to app_user using (app.is_admin())', t || '_admin', t);
  end loop;
end $$;
create policy commission_terms_read on app.commission_terms for select to app_user using (app.is_admin() or app.claim_role() = 'agency');
create policy commission_terms_owner on app.commission_terms for update to app_user using (app.claim_role() = 'owner') with check (app.claim_role() = 'owner');
create policy commission_entries_read on app.commission_entries for select to app_user using (app.is_admin());
create policy notification_preferences_own on app.notification_preferences for all to app_user
  using (user_id = app.claim_user_id() or customer_id = app.claim_customer_id())
  with check (user_id = app.claim_user_id() or customer_id = app.claim_customer_id());
create policy push_subscriptions_own on app.push_subscriptions for all to app_user
  using (user_id = app.claim_user_id()) with check (user_id = app.claim_user_id() and app.is_team());

-- Supabase API roles never reach this schema (same as 0004)
do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on all tables in schema app from %I', r);
      execute format('revoke all on all functions in schema app from %I', r);
    end if;
  end loop;
end $$;
