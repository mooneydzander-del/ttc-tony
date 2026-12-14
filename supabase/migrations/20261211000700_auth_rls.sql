-- ============================================================
-- 0007 authentication + authorization
--
-- Roles: owner, admin (Administrator), staff, customer.
-- Passwords (scrypt hashes) and sessions (SHA-256 of an opaque
-- token) live in tables only the server's privileged connection can
-- touch. Every request for a signed-in user runs as the restricted
-- database role `app_user`, with the user's claims set per
-- transaction; Row Level Security policies decide which rows that
-- user may read or change.
--
-- Additive only: no existing row or object is deleted, dropped,
-- replaced or revoked. Privileges are granted table by table, so
-- anything not listed here stays unreachable for app_user.
-- ============================================================

-- ---------- roles ----------
-- 'manager' (from 0005) stays in the table as a retired code; the
-- users constraint below stops anyone from holding it.
insert into app.roles (code, name, description, sort_order) values
  ('admin',    'Administrator', 'Runs bookings, quotes, schedule, customers, catalog and staff accounts.', 2),
  ('customer', 'Customer',      'Sees and manages only their own requests, quotes, bookings and messages.', 4)
on conflict (code) do nothing;

-- ---------- users: customer accounts ----------
alter table app.users
  add column customer_id uuid unique references app.customers(id) on delete cascade,
  add column must_change_password boolean not null default false,
  add constraint users_role_supported check (role_code in ('owner','admin','staff','customer')),
  add constraint users_customer_link check ((role_code = 'customer') = (customer_id is not null));

-- ---------- credentials ----------
create table app.user_credentials (
  user_id              uuid primary key references app.users(id) on delete cascade,
  password_hash        text not null check (password_hash ~ '^scrypt\$[0-9]+\$[0-9]+\$[0-9]+\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$'),
  password_changed_at  timestamptz not null default now(),
  failed_attempts      integer not null default 0 check (failed_attempts >= 0),
  locked_until         timestamptz,
  updated_at           timestamptz not null default now()
);
create trigger user_credentials_updated_at before update on app.user_credentials
  for each row execute function app.set_updated_at();

-- ---------- sessions ----------
-- The browser holds a random token; only its SHA-256 is stored.
create table app.sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references app.users(id) on delete cascade,
  token_hash       text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at       timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  idle_expires_at  timestamptz not null,
  expires_at       timestamptz not null,
  revoked_at       timestamptz,
  revoked_reason   text check (revoked_reason in ('logout','password_changed','user_disabled','admin','demo_reset')),
  ip               inet,
  user_agent       text check (length(user_agent) <= 300),
  constraint sessions_expiry_order check (idle_expires_at <= expires_at and expires_at > created_at)
);
create index sessions_user_idx on app.sessions (user_id) where revoked_at is null;
create index sessions_expires_idx on app.sessions (expires_at);

-- ---------- auth events (sign-in audit + throttling) ----------
create table app.auth_events (
  id           bigint generated always as identity primary key,
  occurred_at  timestamptz not null default now(),
  event        text not null check (event in ('login_succeeded','login_failed','login_locked','login_throttled',
                                              'logout','password_changed','user_created','user_disabled')),
  user_id      uuid references app.users(id) on delete set null,
  ip           inet,
  request_id   text
);
create index auth_events_ip_idx on app.auth_events (ip, occurred_at desc) where ip is not null;
create index auth_events_user_idx on app.auth_events (user_id, occurred_at desc) where user_id is not null;

alter table app.user_credentials enable row level security;
alter table app.sessions enable row level security;
alter table app.auth_events enable row level security;

-- ---------- restricted database role ----------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin noinherit;
  end if;
end $$;
-- The server's connection role switches into app_user per request.
do $$ begin execute format('grant app_user to %I', current_user); end $$;

grant usage on schema app to app_user;
-- Table privileges, explicitly. Row Level Security narrows every one of
-- them per user. Not granted (and so never reachable from a request):
-- user_credentials, sessions, auth_events, schema_migrations.
grant select on app.roles, app.audit_records to app_user;
grant select, update on app.business_settings, app.integration_settings to app_user;
grant select, insert, update, delete on
  app.users, app.staff_members, app.trucks, app.availability_blocks, app.resource_allocations,
  app.menu_categories, app.menu_items, app.packages, app.package_inclusions, app.add_ons, app.pricing_rules,
  app.customers, app.customer_requests, app.quotes, app.quote_lines, app.bookings, app.reservation_holds,
  app.payments, app.contracts, app.messages, app.notifications, app.automation_events
  to app_user;
grant usage, select on all sequences in schema app to app_user;

-- ---------- claims (set by the server, per transaction) ----------
create function app.claim_user_id() returns uuid
language sql stable set search_path = pg_catalog as $$
  select nullif(current_setting('app.user_id', true), '')::uuid
$$;
create function app.claim_role() returns text
language sql stable set search_path = pg_catalog as $$
  select nullif(current_setting('app.role', true), '')
$$;
create function app.claim_customer_id() returns uuid
language sql stable set search_path = pg_catalog as $$
  select nullif(current_setting('app.customer_id', true), '')::uuid
$$;
create function app.claim_staff_id() returns uuid
language sql stable set search_path = pg_catalog as $$
  select nullif(current_setting('app.staff_id', true), '')::uuid
$$;
create function app.is_admin() returns boolean
language sql stable set search_path = pg_catalog as $$
  select coalesce(app.claim_role() in ('owner','admin'), false)
$$;
create function app.is_team() returns boolean
language sql stable set search_path = pg_catalog as $$
  select coalesce(app.claim_role() in ('owner','admin','staff'), false)
$$;
-- Bookings / quotes the signed-in customer owns. Security invoker: the
-- lookup itself runs under the caller's own RLS, so it can only ever
-- confirm rows the caller may already see.
create function app.owns_booking(p_booking uuid) returns boolean
language sql stable security invoker set search_path = pg_catalog as $$
  select exists (select 1 from app.bookings b where b.id = p_booking and b.customer_id = app.claim_customer_id())
$$;
create function app.owns_quote(p_quote uuid) returns boolean
language sql stable security invoker set search_path = pg_catalog as $$
  select exists (select 1 from app.quotes q where q.id = p_quote and q.customer_id = app.claim_customer_id() and q.status <> 'draft')
$$;

-- ---------- policies ----------
-- Reference data every signed-in user may read.
create policy roles_read on app.roles for select to app_user using (app.claim_role() is not null);
create policy settings_read on app.business_settings for select to app_user using (app.claim_role() is not null);
create policy settings_write on app.business_settings for update to app_user using (app.is_admin()) with check (app.is_admin());
create policy integrations_read on app.integration_settings for select to app_user using (app.is_admin());
create policy integrations_write on app.integration_settings for update to app_user
  using (app.claim_role() = 'owner') with check (app.claim_role() = 'owner');

-- Catalog: readable by everyone signed in, editable by administrators.
do $$
declare t text;
begin
  foreach t in array array['menu_categories','menu_items','packages','package_inclusions','add_ons'] loop
    execute format('create policy %I on app.%I for select to app_user using (app.claim_role() is not null)', t || '_read', t);
    execute format('create policy %I on app.%I for all to app_user using (app.is_admin()) with check (app.is_admin())', t || '_admin', t);
  end loop;
  foreach t in array array['pricing_rules','automation_events'] loop
    execute format('create policy %I on app.%I for all to app_user using (app.is_admin()) with check (app.is_admin())', t || '_admin', t);
  end loop;
end $$;

-- Users: everyone sees themselves; administrators manage accounts,
-- but only the owner can see or change owner/admin accounts' roles.
create policy users_self on app.users for select to app_user using (id = app.claim_user_id());
create policy users_admin_read on app.users for select to app_user
  using (app.claim_role() = 'owner' or (app.claim_role() = 'admin' and role_code in ('admin','staff','customer')));
create policy users_admin_insert on app.users for insert to app_user
  with check (app.claim_role() = 'owner' or (app.claim_role() = 'admin' and role_code in ('staff','customer')));
create policy users_admin_update on app.users for update to app_user
  using (app.claim_role() = 'owner' or (app.claim_role() = 'admin' and role_code in ('staff','customer')))
  with check (app.claim_role() = 'owner' or (app.claim_role() = 'admin' and role_code in ('staff','customer')));
create policy users_admin_delete on app.users for delete to app_user
  using (app.claim_role() = 'owner' or (app.claim_role() = 'admin' and role_code in ('staff','customer')));

-- Staff records and trucks.
create policy staff_self on app.staff_members for select to app_user using (id = app.claim_staff_id());
create policy staff_admin on app.staff_members for all to app_user using (app.is_admin()) with check (app.is_admin());
create policy trucks_team on app.trucks for select to app_user using (app.is_team());
create policy trucks_admin on app.trucks for all to app_user using (app.is_admin()) with check (app.is_admin());
create policy availability_team on app.availability_blocks for select to app_user using (app.is_team());
create policy availability_admin on app.availability_blocks for all to app_user using (app.is_admin()) with check (app.is_admin());
create policy allocations_own on app.resource_allocations for select to app_user using (staff_id = app.claim_staff_id());
create policy allocations_admin on app.resource_allocations for all to app_user using (app.is_admin()) with check (app.is_admin());

-- Customer-owned records: the customer sees their own, administrators all.
create policy customers_own on app.customers for select to app_user using (id = app.claim_customer_id());
create policy customers_own_update on app.customers for update to app_user
  using (id = app.claim_customer_id()) with check (id = app.claim_customer_id());
create policy customers_admin on app.customers for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy requests_own on app.customer_requests for select to app_user using (customer_id = app.claim_customer_id());
create policy requests_own_insert on app.customer_requests for insert to app_user
  with check (customer_id = app.claim_customer_id() and status = 'received');
create policy requests_admin on app.customer_requests for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy quotes_own on app.quotes for select to app_user using (customer_id = app.claim_customer_id() and status <> 'draft');
create policy quotes_admin on app.quotes for all to app_user using (app.is_admin()) with check (app.is_admin());
create policy quote_lines_own on app.quote_lines for select to app_user using (app.owns_quote(quote_id));
create policy quote_lines_admin on app.quote_lines for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy bookings_own on app.bookings for select to app_user using (customer_id = app.claim_customer_id());
create policy bookings_admin on app.bookings for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy holds_own on app.reservation_holds for select to app_user using (customer_id = app.claim_customer_id());
create policy holds_admin on app.reservation_holds for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy payments_own on app.payments for select to app_user using (app.owns_booking(booking_id));
create policy payments_admin on app.payments for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy contracts_own on app.contracts for select to app_user using (status <> 'draft' and app.owns_booking(booking_id));
create policy contracts_admin on app.contracts for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy messages_own on app.messages for select to app_user
  using (direction <> 'internal' and channel <> 'note'
         and (customer_id = app.claim_customer_id() or app.owns_booking(booking_id)));
create policy messages_admin on app.messages for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy notifications_own on app.notifications for select to app_user
  using (user_id = app.claim_user_id() or customer_id = app.claim_customer_id());
create policy notifications_own_read on app.notifications for update to app_user
  using (user_id = app.claim_user_id() or customer_id = app.claim_customer_id())
  with check (user_id = app.claim_user_id() or customer_id = app.claim_customer_id());
create policy notifications_admin on app.notifications for all to app_user using (app.is_admin()) with check (app.is_admin());

create policy audit_admin on app.audit_records for select to app_user using (app.is_admin());

-- ---------- staff view of their assignments ----------
-- Staff get no direct access to customers, bookings or money. This view
-- (owned by the migration role, so it reads past RLS) exposes only the
-- operational fields of bookings the signed-in staff member works.
create view app.staff_assignments with (security_barrier) as
select ra.id               as allocation_id,
       ra.status           as allocation_status,
       ra.period           as shift,
       b.id                as booking_id,
       b.booking_no,
       b.status            as booking_status,
       b.event_type,
       b.event_date,
       b.event_starts_at,
       b.event_ends_at,
       b.guest_count,
       b.venue_name,
       b.venue_address,
       b.venue_city,
       p.name_en           as package_name_en,
       p.name_es           as package_name_es,
       c.full_name         as customer_name,
       c.phone             as customer_phone,
       t.name              as truck_name
  from app.resource_allocations ra
  join app.bookings b       on b.id = ra.booking_id
  join app.customers c      on c.id = b.customer_id
  left join app.packages p  on p.id = b.package_id
  left join app.resource_allocations rt on rt.booking_id = b.id and rt.resource_type = 'truck' and rt.status <> 'released'
  left join app.trucks t    on t.id = rt.truck_id
 where ra.resource_type = 'staff'
   and ra.status <> 'released'
   and b.status in ('pending_review','confirmed')
   and (ra.staff_id = app.claim_staff_id() or app.is_admin());
grant select on app.staff_assignments to app_user;
