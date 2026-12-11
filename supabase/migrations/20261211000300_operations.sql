-- ============================================================
-- 0003 operations: customers, requests, trucks & staff,
-- availability, quotes, bookings, holds, resource allocations,
-- payments, contracts.
--
-- Event times are timestamptz instants; `event_date` is the local
-- calendar date in America/Los_Angeles and is checked against the
-- start time. Trucks and staff cannot be double-allocated: GiST
-- exclusion constraints reject overlapping periods.
-- ============================================================

create table app.customers (
  id                  uuid primary key default gen_random_uuid(),
  full_name           text not null check (length(btrim(full_name)) between 1 and 120),
  email               text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone               text check (phone ~ '^\+?[0-9 ().-]{7,20}$'),
  preferred_language  text not null default 'en' check (preferred_language in ('en','es')),
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint customers_contactable check (email is not null or phone is not null)
);
create unique index customers_email_key on app.customers (lower(email)) where email is not null;
create index customers_phone_idx on app.customers (phone) where phone is not null;
create trigger customers_updated_at before update on app.customers
  for each row execute function app.set_updated_at();

-- A request a customer sends (quote request, availability question).
-- Deliberately not a sales pipeline: a short status, no stages/scoring.
create table app.customer_requests (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references app.customers(id) on delete restrict,
  source             text not null check (source in ('website','chat','phone','email','manager')),
  status             text not null default 'received' check (status in ('received','in_review','quoted','booked','closed')),
  event_type         text check (event_type in ('wedding','birthday','graduation','corporate','private','other')),
  event_date         date,
  guest_count        integer check (guest_count > 0),
  package_id         uuid references app.packages(id) on delete set null,
  venue_city         text,
  venue_address      text,
  message            text check (length(message) <= 5000),
  language           text not null default 'en' check (language in ('en','es')),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index customer_requests_customer_idx on app.customer_requests (customer_id, created_at desc);
create index customer_requests_status_idx on app.customer_requests (status, created_at desc);
create index customer_requests_event_date_idx on app.customer_requests (event_date) where event_date is not null;
create trigger customer_requests_updated_at before update on app.customer_requests
  for each row execute function app.set_updated_at();

-- ---------- trucks & staff ----------
create table app.trucks (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name        text not null,
  is_active   boolean not null default true,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trucks_updated_at before update on app.trucks
  for each row execute function app.set_updated_at();

-- Staff may or may not have a Manager login (user_id).
create table app.staff_members (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid unique references app.users(id) on delete set null,
  full_name   text not null check (length(btrim(full_name)) between 1 and 120),
  phone       text check (phone ~ '^\+?[0-9 ().-]{7,20}$'),
  job_title   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger staff_members_updated_at before update on app.staff_members
  for each row execute function app.set_updated_at();

-- ---------- availability ----------
-- Time the business, one truck or one staff member is unavailable.
create table app.availability_blocks (
  id          uuid primary key default gen_random_uuid(),
  scope       text not null check (scope in ('business','truck','staff')),
  truck_id    uuid references app.trucks(id) on delete cascade,
  staff_id    uuid references app.staff_members(id) on delete cascade,
  kind        text not null check (kind in ('closed','blackout','maintenance','time_off','other')),
  period      tstzrange not null check (not isempty(period) and lower_inc(period) and not upper_inf(period) and not lower_inf(period)),
  reason      text,
  created_by  uuid references app.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint availability_blocks_scope_target check (
    (scope = 'business' and truck_id is null and staff_id is null) or
    (scope = 'truck'    and truck_id is not null and staff_id is null) or
    (scope = 'staff'    and staff_id is not null and truck_id is null))
);
create index availability_blocks_period_idx on app.availability_blocks using gist (period);
create index availability_blocks_truck_idx on app.availability_blocks (truck_id) where truck_id is not null;
create index availability_blocks_staff_idx on app.availability_blocks (staff_id) where staff_id is not null;
create trigger availability_blocks_updated_at before update on app.availability_blocks
  for each row execute function app.set_updated_at();

-- ---------- quotes ----------
create table app.quotes (
  id               uuid primary key default gen_random_uuid(),
  quote_no         bigint generated always as identity unique,
  customer_id      uuid not null references app.customers(id) on delete restrict,
  request_id       uuid references app.customer_requests(id) on delete set null,
  package_id       uuid references app.packages(id) on delete set null,
  supersedes_id    uuid references app.quotes(id) on delete set null,
  status           text not null default 'draft' check (status in ('draft','sent','accepted','declined','expired','superseded')),
  event_date       date,
  guest_count      integer check (guest_count > 0),
  subtotal_cents   integer not null default 0 check (subtotal_cents >= 0),
  discount_cents   integer not null default 0 check (discount_cents >= 0),
  fee_cents        integer not null default 0 check (fee_cents >= 0),
  tax_cents        integer not null default 0 check (tax_cents >= 0),
  total_cents      integer not null default 0 check (total_cents >= 0),
  deposit_cents    integer not null default 0 check (deposit_cents >= 0),
  valid_until      timestamptz,
  sent_at          timestamptz,
  accepted_at      timestamptz,
  notes            text,
  created_by       uuid references app.users(id) on delete set null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint quotes_total_math check (total_cents = subtotal_cents - discount_cents + fee_cents + tax_cents),
  constraint quotes_discount_le_subtotal check (discount_cents <= subtotal_cents),
  constraint quotes_deposit_le_total check (deposit_cents <= total_cents),
  constraint quotes_accepted_has_time check (status <> 'accepted' or accepted_at is not null)
);
create index quotes_customer_idx on app.quotes (customer_id, created_at desc);
create index quotes_request_idx on app.quotes (request_id) where request_id is not null;
create index quotes_status_idx on app.quotes (status);
create trigger quotes_updated_at before update on app.quotes
  for each row execute function app.set_updated_at();

create table app.quote_lines (
  id                uuid primary key default gen_random_uuid(),
  quote_id          uuid not null references app.quotes(id) on delete cascade,
  kind              text not null check (kind in ('package','menu_item','add_on','fee','discount','adjustment')),
  package_id        uuid references app.packages(id) on delete set null,
  menu_item_id      uuid references app.menu_items(id) on delete set null,
  add_on_id         uuid references app.add_ons(id) on delete set null,
  description       text not null,
  quantity          integer not null default 1 check (quantity > 0),
  unit_price_cents  integer not null check (unit_price_cents >= 0),
  line_total_cents  integer not null,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  constraint quote_lines_total_math check (line_total_cents = quantity * unit_price_cents)
);
create index quote_lines_quote_idx on app.quote_lines (quote_id, sort_order);

-- ---------- bookings ----------
create table app.bookings (
  id                uuid primary key default gen_random_uuid(),
  booking_no        bigint generated always as identity unique,
  customer_id       uuid not null references app.customers(id) on delete restrict,
  request_id        uuid references app.customer_requests(id) on delete set null,
  quote_id          uuid unique references app.quotes(id) on delete set null,
  package_id        uuid references app.packages(id) on delete set null,
  status            text not null default 'pending_review'
                      check (status in ('pending_review','confirmed','completed','cancelled')),
  event_type        text check (event_type in ('wedding','birthday','graduation','corporate','private','other')),
  event_date        date not null,
  event_starts_at   timestamptz not null,
  event_ends_at     timestamptz not null,
  guest_count       integer check (guest_count > 0),
  venue_name        text,
  venue_address     text,
  venue_city        text,
  total_cents       integer check (total_cents >= 0),     -- set when Tony confirms the total
  deposit_cents     integer not null default 0 check (deposit_cents >= 0),
  notes             text,
  confirmed_at      timestamptz,
  confirmed_by      uuid references app.users(id) on delete set null,
  cancelled_at      timestamptz,
  cancel_reason     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint bookings_time_order check (event_ends_at > event_starts_at),
  constraint bookings_max_duration check (event_ends_at - event_starts_at <= interval '24 hours'),
  constraint bookings_local_date check (event_date = app.business_date(event_starts_at)),
  constraint bookings_deposit_le_total check (total_cents is null or deposit_cents <= total_cents),
  constraint bookings_confirmed_fields check (status not in ('confirmed','completed') or (confirmed_at is not null and total_cents is not null)),
  constraint bookings_cancelled_fields check ((status = 'cancelled') = (cancelled_at is not null))
);
create index bookings_event_date_idx on app.bookings (event_date) where status <> 'cancelled';
create index bookings_customer_idx on app.bookings (customer_id, event_date desc);
create index bookings_status_idx on app.bookings (status, event_date);
create trigger bookings_updated_at before update on app.bookings
  for each row execute function app.set_updated_at();

-- ---------- reservation holds ----------
-- A short-lived claim on a date/truck while a customer finishes booking.
create table app.reservation_holds (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid references app.customers(id) on delete set null,
  request_id   uuid references app.customer_requests(id) on delete set null,
  truck_id     uuid references app.trucks(id) on delete set null,
  event_date   date not null,
  period       tstzrange not null check (not isempty(period) and not lower_inf(period) and not upper_inf(period)),
  status       text not null default 'active' check (status in ('active','released','converted','expired')),
  expires_at   timestamptz not null,
  booking_id   uuid references app.bookings(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint reservation_holds_local_date check (event_date = app.business_date(lower(period))),
  constraint reservation_holds_converted_has_booking check (status <> 'converted' or booking_id is not null),
  constraint reservation_holds_expiry_after_create check (expires_at > created_at),
  constraint reservation_holds_no_truck_overlap exclude using gist
    (truck_id with =, period with &&) where (status = 'active' and truck_id is not null)
);
create index reservation_holds_active_idx on app.reservation_holds (event_date, expires_at) where status = 'active';
create trigger reservation_holds_updated_at before update on app.reservation_holds
  for each row execute function app.set_updated_at();

-- ---------- resource allocations ----------
-- Which truck / staff member works which booking, and when.
create table app.resource_allocations (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null references app.bookings(id) on delete cascade,
  resource_type text not null check (resource_type in ('truck','staff')),
  truck_id      uuid references app.trucks(id) on delete restrict,
  staff_id      uuid references app.staff_members(id) on delete restrict,
  period        tstzrange not null check (not isempty(period) and not lower_inf(period) and not upper_inf(period)),
  status        text not null default 'planned' check (status in ('planned','confirmed','released')),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint resource_allocations_target check (
    (resource_type = 'truck' and truck_id is not null and staff_id is null) or
    (resource_type = 'staff' and staff_id is not null and truck_id is null)),
  constraint resource_allocations_no_truck_overlap exclude using gist
    (truck_id with =, period with &&) where (truck_id is not null and status <> 'released'),
  constraint resource_allocations_no_staff_overlap exclude using gist
    (staff_id with =, period with &&) where (staff_id is not null and status <> 'released')
);
create index resource_allocations_booking_idx on app.resource_allocations (booking_id);
create index resource_allocations_period_idx on app.resource_allocations using gist (period);
create trigger resource_allocations_updated_at before update on app.resource_allocations
  for each row execute function app.set_updated_at();

-- ---------- payments ----------
-- Amounts are always positive; `kind` says which way money moved.
create table app.payments (
  id                   uuid primary key default gen_random_uuid(),
  booking_id           uuid references app.bookings(id) on delete restrict,
  hold_id              uuid references app.reservation_holds(id) on delete set null,
  quote_id             uuid references app.quotes(id) on delete set null,
  kind                 text not null check (kind in ('deposit','balance','refund','adjustment')),
  status               text not null default 'pending' check (status in ('pending','succeeded','failed','cancelled','refunded')),
  amount_cents         integer not null check (amount_cents > 0),
  currency             text not null default 'USD' check (currency = 'USD'),
  provider             text not null check (provider in ('manual','stripe','paypal','square','calendly','simulated')),
  provider_payment_id  text,
  paid_at              timestamptz,
  failure_reason       text,
  recorded_by          uuid references app.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint payments_has_target check (booking_id is not null or hold_id is not null),
  constraint payments_succeeded_has_time check (status <> 'succeeded' or paid_at is not null)
);
create unique index payments_provider_ref_key on app.payments (provider, provider_payment_id) where provider_payment_id is not null;
create index payments_booking_idx on app.payments (booking_id) where booking_id is not null;
create index payments_status_idx on app.payments (status, created_at desc);
create trigger payments_updated_at before update on app.payments
  for each row execute function app.set_updated_at();

-- ---------- contracts ----------
create table app.contracts (
  id               uuid primary key default gen_random_uuid(),
  booking_id       uuid not null references app.bookings(id) on delete cascade,
  version          integer not null default 1 check (version > 0),
  status           text not null default 'draft' check (status in ('draft','sent','signed','void')),
  document_path    text,          -- storage path, never a public URL with a token
  document_sha256  text check (document_sha256 ~ '^[0-9a-f]{64}$'),
  sent_at          timestamptz,
  signed_at        timestamptz,
  signer_name      text,
  signer_ip        inet,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint contracts_version_key unique (booking_id, version),
  constraint contracts_signed_fields check (status <> 'signed' or (signed_at is not null and signer_name is not null))
);
create trigger contracts_updated_at before update on app.contracts
  for each row execute function app.set_updated_at();
