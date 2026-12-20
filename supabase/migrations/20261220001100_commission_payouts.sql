-- 0011 Agency commission settlement.
-- When TC Tacos pays an outstanding commission by hand (PayPal, Zelle, check...),
-- the owner records it here with its reference. A record is the owner's word,
-- never a verified transfer: verification is 'manual' (live) or 'simulated' (demo).
-- Additive only: the commission ledger (commission_entries) is not changed.

create table app.commission_payouts (
  id                uuid primary key default gen_random_uuid(),
  payout_no         bigint generated always as identity unique,
  amount_cents      integer not null check (amount_cents > 0),
  method            text not null check (method in ('paypal','zelle','check','bank_transfer','cash','other')),
  reference         text not null check (length(btrim(reference)) between 1 and 200),
  paid_on           date not null,
  status            text not null default 'paid' check (status in ('paid','failed','voided')),
  verification      text not null check (verification in ('manual','simulated')),
  note              text check (length(note) <= 500),
  recorded_by       uuid not null references app.users(id) on delete restrict,
  recorded_at       timestamptz not null default now(),
  status_changed_at timestamptz,
  status_changed_by uuid references app.users(id) on delete restrict,
  status_reason     text check (length(status_reason) <= 300),
  updated_at        timestamptz not null default now(),
  constraint commission_payouts_change check ((status = 'paid') = (status_changed_at is null)),
  constraint commission_payouts_reason check (status = 'paid' or length(btrim(coalesce(status_reason, ''))) >= 3)
);
-- The same PayPal transaction (or check number...) cannot be recorded twice.
create unique index commission_payouts_reference_once on app.commission_payouts (method, lower(btrim(reference))) where status <> 'voided';
create index commission_payouts_recorded_by_idx on app.commission_payouts (recorded_by);
create index commission_payouts_status_changed_by_idx on app.commission_payouts (status_changed_by) where status_changed_by is not null;
create trigger commission_payouts_updated_at before update on app.commission_payouts for each row execute function app.set_updated_at();

create table app.commission_payout_items (
  payout_id    uuid not null references app.commission_payouts(id) on delete restrict,
  entry_id     uuid not null references app.commission_entries(id) on delete restrict,
  amount_cents integer not null check (amount_cents > 0),
  active       boolean not null default true,
  primary key (payout_id, entry_id)
);
-- One commission is settled by at most one standing payment.
create index commission_payout_items_entry_idx on app.commission_payout_items (entry_id);
create unique index commission_payout_items_once on app.commission_payout_items (entry_id) where active;

-- Rules: demo records say 'simulated', live records 'manual'. A payment can only go
-- from paid to failed or voided (with a reason); nothing else changes. Deleting is demo-reset only.
create function app.commission_payouts_guard() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare env text := app.current_environment();
begin
  if tg_op = 'DELETE' then
    if env = 'demo' then return old; end if;
    raise exception 'Commission payments cannot be deleted' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    if env is null or (env = 'demo') <> (new.verification = 'simulated') then
      raise exception 'Payment verification does not match the environment' using errcode = '23514', constraint = 'commission_payouts_environment';
    end if;
    return new;
  end if;
  if old.status <> 'paid' or new.status not in ('failed','voided')
     or (new.amount_cents, new.method, new.reference, new.paid_on, new.verification, new.recorded_by, new.recorded_at)
        is distinct from (old.amount_cents, old.method, old.reference, old.paid_on, old.verification, old.recorded_by, old.recorded_at) then
    raise exception 'A recorded payment can only be marked failed or voided' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger commission_payouts_rules before insert or update or delete on app.commission_payouts
  for each row execute function app.commission_payouts_guard();

create function app.commission_payout_items_guard() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if tg_op = 'DELETE' then
    if app.current_environment() = 'demo' then return old; end if;
    raise exception 'Commission payments cannot be deleted' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and (not old.active or new.active or (new.payout_id, new.entry_id, new.amount_cents) is distinct from (old.payout_id, old.entry_id, old.amount_cents)) then
    raise exception 'A settled commission can only be released when its payment failed or was voided' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger commission_payout_items_rules before insert or update or delete on app.commission_payout_items
  for each row execute function app.commission_payout_items_guard();

create trigger commission_payouts_audit after insert or update or delete on app.commission_payouts for each row execute function app.audit_row();
create trigger commission_payout_items_audit after insert or update or delete on app.commission_payout_items for each row execute function app.audit_row();

alter table app.commission_payouts enable row level security;
alter table app.commission_payout_items enable row level security;
grant select, insert, update on app.commission_payouts, app.commission_payout_items to app_user;
create policy commission_payouts_read on app.commission_payouts for select to app_user using (app.is_admin());
create policy commission_payouts_owner_add on app.commission_payouts for insert to app_user with check (app.claim_role() = 'owner');
create policy commission_payouts_owner_change on app.commission_payouts for update to app_user using (app.claim_role() = 'owner') with check (app.claim_role() = 'owner');
create policy commission_payout_items_read on app.commission_payout_items for select to app_user using (app.is_admin());
create policy commission_payout_items_owner_add on app.commission_payout_items for insert to app_user with check (app.claim_role() = 'owner');
create policy commission_payout_items_owner_change on app.commission_payout_items for update to app_user using (app.claim_role() = 'owner') with check (app.claim_role() = 'owner');

-- Where each earned commission stands. Both sides see it; no customer details.
--   collected: Stripe took it with the charge   paid: recorded by hand
--   outstanding: still owed                      failed: a recorded payment failed, still owed
--   reversed: refunded before it was paid        reversed_after_payment: refunded after it was paid
create view app.commission_settlement with (security_barrier) as
select e.id, e.entry_no, e.amount_cents, e.status as ledger_status, e.created_at, b.booking_no, b.event_date,
       r.entry_no is not null as reversed, p.payout_no, p.paid_on,
       case when e.status = 'collected' then 'collected'
            when p.payout_no is not null and r.entry_no is not null then 'reversed_after_payment'
            when p.payout_no is not null then 'paid'
            when r.entry_no is not null then 'reversed'
            when exists (select 1 from app.commission_payout_items fi join app.commission_payouts fp on fp.id = fi.payout_id
                          where fi.entry_id = e.id and fp.status = 'failed') then 'failed'
            else 'outstanding' end as settlement
  from app.commission_entries e
  join app.bookings b on b.id = e.booking_id
  left join app.commission_entries r on r.booking_id = e.booking_id and r.kind = 'reversal'
  left join lateral (select cp.payout_no, cp.paid_on from app.commission_payout_items ci join app.commission_payouts cp on cp.id = ci.payout_id
                      where ci.entry_id = e.id and ci.active and cp.status = 'paid' limit 1) p on true
 where e.kind = 'earned' and app.claim_role() in ('agency','owner','admin');
grant select on app.commission_settlement to app_user;

create view app.commission_payout_statement with (security_barrier) as
select p.payout_no, p.amount_cents, p.method, p.reference, p.paid_on, p.status, p.verification, p.note,
       p.recorded_at, p.status_changed_at, p.status_reason,
       ru.full_name as recorded_by_name, su.full_name as status_changed_by_name,
       (select array_agg(e.entry_no order by e.entry_no) from app.commission_payout_items i join app.commission_entries e on e.id = i.entry_id where i.payout_id = p.id) as entry_nos
  from app.commission_payouts p
  left join app.users ru on ru.id = p.recorded_by
  left join app.users su on su.id = p.status_changed_by
 where app.claim_role() in ('agency','owner','admin');
grant select on app.commission_payout_statement to app_user;
