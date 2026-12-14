-- ============================================================
-- 0008 environment isolation
--
-- Each database is permanently stamped as 'demo' or 'live' (one row,
-- written once by `db:init-env`, never changed). The server refuses
-- to start when APP_ENV and the stamp disagree. Database rules keep
-- simulated data out of live and real providers out of demo, and the
-- demo data tools (server/demo/seed.ts) refuse to run in any database
-- not stamped 'demo'.
--
-- Additive only. Nothing destructive is installed here: the demo reset
-- is not a database function, so the live database never contains it,
-- and audit records stay append-only in every environment.
-- ============================================================

create table app.environment (
  id          boolean primary key default true check (id),
  name        text not null check (name in ('demo','live')),
  created_at  timestamptz not null default now()
);
alter table app.environment enable row level security;
grant select on app.environment to app_user;
create policy environment_read on app.environment for select to app_user using (true);

create function app.environment_immutable() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'The environment stamp cannot be changed or removed' using errcode = 'P0001';
end $$;
create trigger environment_no_change before update or delete on app.environment
  for each row execute function app.environment_immutable();

create function app.current_environment() returns text
language sql stable security invoker set search_path = pg_catalog as $$
  select name from app.environment where id
$$;

-- ---------- payments ----------
-- Demo: only simulated transactions. Live: never simulated.
-- An unstamped database accepts no payments at all.
create function app.payments_environment_guard() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare env text := app.current_environment();
begin
  if env is null then
    raise exception 'Payments require an initialized environment' using errcode = '23514', constraint = 'payments_environment';
  elsif env = 'live' and new.provider = 'simulated' then
    raise exception 'Simulated payments are not allowed in the live environment' using errcode = '23514', constraint = 'payments_environment';
  elsif env = 'demo' and new.provider <> 'simulated' then
    raise exception 'Only simulated payments are allowed in the demo environment' using errcode = '23514', constraint = 'payments_environment';
  end if;
  return new;
end $$;
create trigger payments_environment before insert or update on app.payments
  for each row execute function app.payments_environment_guard();

-- ---------- integrations ----------
-- Demo can simulate but never go live; live can be live or disabled,
-- never simulated.
create function app.integrations_environment_guard() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare env text := app.current_environment();
begin
  if env = 'live' and new.mode = 'simulated' then
    raise exception 'Simulated integrations are not allowed in the live environment' using errcode = '23514', constraint = 'integration_settings_environment';
  elsif env = 'demo' and new.mode = 'live' then
    raise exception 'Live integrations are not allowed in the demo environment' using errcode = '23514', constraint = 'integration_settings_environment';
  end if;
  return new;
end $$;
create trigger integration_settings_environment before insert or update on app.integration_settings
  for each row execute function app.integrations_environment_guard();
