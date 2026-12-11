-- ============================================================
-- 0004 messages, notifications, automation events (outbox for
-- n8n), audit records, audit triggers and access lockdown.
-- ============================================================

-- One log for every conversation channel (email, SMS, chat, phone notes).
create table app.messages (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid references app.customers(id) on delete set null,
  request_id     uuid references app.customer_requests(id) on delete set null,
  booking_id     uuid references app.bookings(id) on delete set null,
  channel        text not null check (channel in ('email','sms','chat','phone','note')),
  direction      text not null check (direction in ('inbound','outbound','internal')),
  status         text not null default 'logged' check (status in ('logged','queued','sent','delivered','failed','received')),
  subject        text,
  body           text not null check (length(body) <= 20000),
  author_user_id uuid references app.users(id) on delete set null,
  external_id    text,
  occurred_at    timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  constraint messages_has_subject check (customer_id is not null or request_id is not null or booking_id is not null)
);
create index messages_customer_idx on app.messages (customer_id, occurred_at desc) where customer_id is not null;
create index messages_booking_idx on app.messages (booking_id, occurred_at desc) where booking_id is not null;
create index messages_request_idx on app.messages (request_id, occurred_at desc) where request_id is not null;
create unique index messages_external_key on app.messages (channel, external_id) where external_id is not null;

-- Notifications to staff (Manager) or customers, with delivery state.
create table app.notifications (
  id               uuid primary key default gen_random_uuid(),
  recipient_type   text not null check (recipient_type in ('user','customer')),
  user_id          uuid references app.users(id) on delete cascade,
  customer_id      uuid references app.customers(id) on delete cascade,
  channel          text not null check (channel in ('in_app','email','sms','push')),
  template         text not null check (template ~ '^[a-z][a-z0-9_.]{1,60}$'),
  payload          jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status           text not null default 'pending' check (status in ('pending','sent','failed','read','cancelled')),
  scheduled_for    timestamptz not null default now(),
  sent_at          timestamptz,
  read_at          timestamptz,
  error            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint notifications_recipient check (
    (recipient_type = 'user' and user_id is not null and customer_id is null) or
    (recipient_type = 'customer' and customer_id is not null and user_id is null))
);
create index notifications_due_idx on app.notifications (scheduled_for) where status = 'pending';
create index notifications_user_idx on app.notifications (user_id, created_at desc) where user_id is not null;
create trigger notifications_updated_at before update on app.notifications
  for each row execute function app.set_updated_at();

-- Transactional outbox: the app writes an event, a worker / n8n delivers it.
create table app.automation_events (
  id               uuid primary key default gen_random_uuid(),
  event_type       text not null check (event_type ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$'),  -- e.g. booking.confirmed
  aggregate_type   text not null,
  aggregate_id     uuid,
  payload          jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  idempotency_key  text not null unique,
  status           text not null default 'pending' check (status in ('pending','processing','delivered','failed','skipped')),
  attempts         integer not null default 0 check (attempts >= 0),
  available_at     timestamptz not null default now(),
  processed_at     timestamptz,
  last_error       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index automation_events_queue_idx on app.automation_events (available_at) where status in ('pending','failed');
create index automation_events_aggregate_idx on app.automation_events (aggregate_type, aggregate_id);
create trigger automation_events_updated_at before update on app.automation_events
  for each row execute function app.set_updated_at();

-- ---------- audit ----------
create table app.audit_records (
  id           bigint generated always as identity primary key,
  occurred_at  timestamptz not null default now(),
  actor_type   text not null default 'system' check (actor_type in ('user','customer','system','integration')),
  actor_id     uuid,
  request_id   text,
  action       text not null check (action in ('insert','update','delete')),
  table_name   text not null,
  record_id    text,
  old_data     jsonb,
  new_data     jsonb,
  changed      text[]
);
create index audit_records_record_idx on app.audit_records (table_name, record_id, occurred_at desc);
create index audit_records_actor_idx on app.audit_records (actor_id, occurred_at desc) where actor_id is not null;

-- Server code sets these per transaction:
--   set local app.actor_type = 'user'; set local app.actor_id = '<uuid>'; set local app.request_id = '...';
create or replace function app.audit_row() returns trigger
language plpgsql security definer set search_path = app, pg_catalog as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end;
  v_changed text[];
  v_actor text := nullif(current_setting('app.actor_id', true), '');
begin
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into v_changed
      from jsonb_object_keys(v_new) k
     where k <> 'updated_at' and v_new -> k is distinct from v_old -> k;
    if v_changed is null then return new; end if;   -- nothing but updated_at changed
  end if;
  insert into app.audit_records (actor_type, actor_id, request_id, action, table_name, record_id, old_data, new_data, changed)
  values (coalesce(nullif(current_setting('app.actor_type', true), ''), 'system'),
          case when v_actor ~* '^[0-9a-f-]{36}$' then v_actor::uuid end,
          nullif(current_setting('app.request_id', true), ''),
          lower(tg_op), tg_table_name,
          coalesce(v_new ->> 'id', v_old ->> 'id', v_new ->> 'provider', v_old ->> 'provider'),
          v_old, v_new, v_changed);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['users','business_settings','integration_settings','packages','add_ons',
                           'pricing_rules','customers','quotes','bookings','reservation_holds',
                           'resource_allocations','payments','contracts','availability_blocks']
  loop
    execute format('create trigger %I after insert or update or delete on app.%I
                    for each row execute function app.audit_row()', t || '_audit', t);
  end loop;
end $$;

-- Audit rows are append-only.
create or replace function app.audit_records_immutable() returns trigger
language plpgsql as $$
begin
  raise exception 'audit_records are append-only' using errcode = 'P0001';
end $$;
create trigger audit_records_no_change before update or delete on app.audit_records
  for each row execute function app.audit_records_immutable();

-- ---------- access lockdown ----------
-- Row level security on with no policies = no access for API roles.
-- The server connects as the database owner, which RLS does not restrict.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'app' loop
    execute format('alter table app.%I enable row level security', t);
  end loop;
end $$;

do $$
declare r text;
begin
  foreach r in array array['anon','authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on schema app from %I', r);
      execute format('revoke all on all tables in schema app from %I', r);
      execute format('revoke all on all functions in schema app from %I', r);
      execute format('alter default privileges in schema app revoke all on tables from %I', r);
    end if;
  end loop;
end $$;
