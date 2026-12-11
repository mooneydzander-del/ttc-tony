-- ============================================================
-- 0001 foundation: schema, extensions, shared helpers,
-- users & roles, business settings, integration settings.
--
-- All application tables live in the private schema `app`, which
-- is NOT exposed through Supabase's public REST API. The website
-- and the Manager reach the data only through server-side code.
-- Money is integer cents. Every timestamp is timestamptz; the
-- business timezone is America/Los_Angeles.
-- ============================================================

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;

create schema if not exists app;
comment on schema app is 'TC Tacos shared backend (website + Manager). Server-side access only.';

-- Business timezone for this database's sessions (display/date math).
do $$ begin
  execute format('alter database %I set timezone to %L', current_database(), 'America/Los_Angeles');
end $$;

-- Migration ledger used by server/db/migrate.ts (works on any Postgres).
create table if not exists app.schema_migrations (
  version     text primary key,
  name        text not null,
  checksum    text not null,
  applied_at  timestamptz not null default now()
);

-- ---------- helpers ----------
create or replace function app.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- Local calendar date of an instant in the business timezone.
create or replace function app.business_date(ts timestamptz) returns date
language sql immutable parallel safe as $$
  select (ts at time zone 'America/Los_Angeles')::date
$$;

-- ---------- users & roles ----------
create table app.roles (
  code         text primary key check (code ~ '^[a-z][a-z_]{1,30}$'),
  name         text not null,
  description  text,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);

create table app.users (
  id            uuid primary key default gen_random_uuid(),
  auth_user_id  uuid unique,                 -- Supabase auth.users.id when auth is added
  email         text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  full_name     text not null check (length(btrim(full_name)) between 1 and 120),
  phone         text check (phone ~ '^\+?[0-9 ().-]{7,20}$'),
  role_code     text not null references app.roles(code) on update cascade,
  is_active     boolean not null default true,
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index users_email_key on app.users (lower(email));
create index users_role_idx on app.users (role_code);
create trigger users_updated_at before update on app.users
  for each row execute function app.set_updated_at();

-- ---------- business settings (single row) ----------
create table app.business_settings (
  id                     boolean primary key default true check (id),
  business_name          text not null default 'TC Tacos Catering',
  timezone               text not null default 'America/Los_Angeles'
                           check (timezone = 'America/Los_Angeles'),
  currency               text not null default 'USD' check (currency = 'USD'),
  service_area           text[] not null default array['Kennewick','Pasco','Richland'],
  truck_count            integer not null default 3 check (truck_count between 0 and 50),
  max_events_per_day     integer not null default 3 check (max_events_per_day between 0 and 50),
  deposit_cents          integer not null default 20000 check (deposit_cents >= 0),
  hold_duration_minutes  integer check (hold_duration_minutes between 5 and 10080),  -- not set until confirmed
  default_language       text not null default 'en' check (default_language in ('en','es')),
  public_email           text,              -- left empty until confirmed by TC Tacos
  public_phone           text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create trigger business_settings_updated_at before update on app.business_settings
  for each row execute function app.set_updated_at();

-- ---------- integration settings ----------
-- Never store secret values here: `secret_env_var` holds the NAME of a
-- server environment variable. Integrations default to disabled.
create table app.integration_settings (
  provider        text primary key check (provider ~ '^[a-z][a-z0-9_]{1,40}$'),
  display_name    text not null,
  mode            text not null default 'disabled' check (mode in ('disabled','simulated','live')),
  config          jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  secret_env_var  text check (secret_env_var ~ '^[A-Z][A-Z0-9_]{1,80}$'),
  notes           text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger integration_settings_updated_at before update on app.integration_settings
  for each row execute function app.set_updated_at();
