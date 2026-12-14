-- ============================================================
-- 0008 environment isolation
--
-- Each database is permanently stamped as 'demo' or 'live' (one row,
-- written once by `db:init-env`, never changed). The server refuses
-- to start when APP_ENV and the stamp disagree. Database rules keep
-- simulated data out of live and real providers out of demo, and the
-- demo reset only runs in a database stamped 'demo'.
-- ============================================================

create table app.environment (
  id          boolean primary key default true check (id),
  name        text not null check (name in ('demo','live')),
  created_at  timestamptz not null default now()
);
alter table app.environment enable row level security;
grant select on app.environment to app_user;
create policy environment_read on app.environment for select to app_user using (true);

create or replace function app.environment_immutable() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  raise exception 'The environment stamp cannot be changed or removed' using errcode = 'P0001';
end $$;
create trigger environment_no_change before update or delete on app.environment
  for each row execute function app.environment_immutable();

create or replace function app.current_environment() returns text
language sql stable security definer set search_path = pg_catalog as $$
  select name from app.environment where id
$$;

-- ---------- payments ----------
-- Demo: only simulated transactions. Live: never simulated.
-- An unstamped database accepts no payments at all.
create or replace function app.payments_environment_guard() returns trigger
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
create or replace function app.integrations_environment_guard() returns trigger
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

-- ---------- demo reset ----------
-- Audit records stay append-only, except during a demo reset.
create or replace function app.audit_records_immutable() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'DELETE' and current_setting('app.demo_reset', true) = 'on' and app.current_environment() = 'demo' then
    return old;
  end if;
  raise exception 'audit_records are append-only' using errcode = 'P0001';
end $$;

-- Removes every operational record. With keep_accounts, signed-in demo
-- accounts (and the customer records they belong to) survive.
create or replace function app.demo_reset(keep_accounts boolean default true) returns void
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if app.current_environment() is distinct from 'demo' then
    raise exception 'demo_reset is only allowed in the demo environment' using errcode = '42501';
  end if;
  perform set_config('app.demo_reset', 'on', true);
  delete from app.automation_events;
  delete from app.notifications;
  delete from app.messages;
  delete from app.contracts;
  delete from app.payments;
  delete from app.resource_allocations;
  delete from app.reservation_holds;
  delete from app.bookings;
  delete from app.quote_lines;
  delete from app.quotes;
  delete from app.customer_requests;
  delete from app.availability_blocks;
  if keep_accounts then
    delete from app.customers c where not exists (select 1 from app.users u where u.customer_id = c.id);
    delete from app.staff_members s where s.user_id is null;
  else
    delete from app.sessions;
    delete from app.users;
    delete from app.staff_members;
    delete from app.customers;
    delete from app.auth_events;
  end if;
  update app.integration_settings set mode = 'disabled' where mode <> 'disabled';
  delete from app.audit_records;
  perform set_config('app.demo_reset', 'off', true);
end $$;
revoke execute on function app.demo_reset(boolean) from public;
