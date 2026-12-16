-- ============================================================
-- 0009 public website content
--
-- Makes the database the source of the website's business content:
-- menu, packages, approved add-ons, contact details, hours, service
-- area, FAQs, announcements and operating status.
--
-- Reuses business_settings, menu_categories, menu_items, packages,
-- package_inclusions and add_ons. Adds only what had no home yet:
-- a few columns, app.faq_items and app.announcements.
--
-- Anonymous visitors read through the new database role
-- `site_visitor`: column-level SELECT on public columns only, plus
-- Row Level Security policies that show published rows only.
--
-- Additive only: no existing object, row, privilege or policy is
-- removed or replaced.
-- ============================================================

-- ---------- business settings: hours, social links, status ----------
alter table app.business_settings
  -- null = not confirmed by TC Tacos yet, so nothing is shown.
  -- [{"day":0-6 (0 = Sunday),"opens":"10:00","closes":"18:00"}, ...]; a missing day is closed.
  add column business_hours    jsonb check (business_hours is null or jsonb_typeof(business_hours) = 'array'),
  add column instagram_url     text check (instagram_url ~ '^https://(www\.)?instagram\.com/[A-Za-z0-9_./-]+$'),
  add column facebook_url      text check (facebook_url ~ '^https://(www\.)?facebook\.com/[A-Za-z0-9_./-]+$'),
  add column operating_status  text not null default 'accepting'
    check (operating_status in ('accepting','approval_required','limited','paused','closed')),
  -- Optional custom wording; the website has standard EN/ES text per status.
  add column status_message_en text check (length(status_message_en) between 1 and 400),
  add column status_message_es text check (length(status_message_es) between 1 and 400),
  add column status_resumes_on date,
  add constraint business_settings_status_message_bilingual
    check ((status_message_en is null) = (status_message_es is null));

-- ---------- catalog: fields the website shows ----------
alter table app.menu_items
  add column image_alt_en text,
  add column image_alt_es text;

alter table app.package_inclusions
  add column slug    text check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  add column body_en text,
  add column body_es text,
  add constraint package_inclusions_slug_key unique (package_id, slug);

-- ---------- FAQs ----------
create table app.faq_items (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category      text not null check (category in ('booking','pricing','food','service','events')),
  event_slug    text check (event_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),   -- occasion page id (data/events.js)
  question_en   text not null check (length(question_en) between 1 and 300),
  question_es   text not null check (length(question_es) between 1 and 300),
  -- Plain text with [link text](/page) links and {deposit}-style tokens; never HTML.
  answer_en     text not null check (length(answer_en) between 1 and 2000),
  answer_es     text not null check (length(answer_es) between 1 and 2000),
  home_order    integer check (home_order > 0),                          -- null = not on the homepage
  show_chat     boolean not null default false,
  sort_order    integer not null default 0,
  is_published  boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index faq_items_order_idx on app.faq_items (category, sort_order);
create trigger faq_items_updated_at before update on app.faq_items
  for each row execute function app.set_updated_at();

-- ---------- announcements ----------
create table app.announcements (
  id            uuid primary key default gen_random_uuid(),
  type          text not null default 'notice'
                  check (type in ('closure','vacation','holiday_hours','promotion','notice')),
  status        text not null default 'draft' check (status in ('draft','published')),
  title_en      text check (length(title_en) between 1 and 120),
  title_es      text check (length(title_es) between 1 and 120),
  message_en    text check (length(message_en) between 1 and 500),
  message_es    text check (length(message_es) between 1 and 500),
  starts_at     timestamptz,                                             -- null = as soon as published
  ends_at       timestamptz,                                             -- null = until unpublished
  cta_label_en  text check (length(cta_label_en) between 1 and 40),
  cta_label_es  text check (length(cta_label_es) between 1 and 40),
  cta_url       text check (cta_url ~ '^(/([^/\\].*)?|#[A-Za-z][A-Za-z0-9_-]*|https://[^\s]+)$' and length(cta_url) <= 500),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint announcements_schedule check (starts_at is null or ends_at is null or starts_at < ends_at),
  constraint announcements_cta_complete
    check (num_nonnulls(cta_label_en, cta_label_es, cta_url) in (0, 3)),
  constraint announcements_published_bilingual
    check (status = 'draft' or num_nonnulls(title_en, title_es, message_en, message_es) = 4)
);
create index announcements_live_idx on app.announcements (starts_at, ends_at) where status = 'published';
create trigger announcements_updated_at before update on app.announcements
  for each row execute function app.set_updated_at();

-- ---------- audit: who changed public content ----------
do $$
declare t text;
begin
  foreach t in array array['menu_categories','menu_items','package_inclusions','faq_items','announcements'] loop
    execute format('create trigger %I after insert or update or delete on app.%I
                    for each row execute function app.audit_row()', t || '_audit', t);
  end loop;
end $$;

-- ---------- signed-in users: administrators manage, nobody else reads drafts ----------
alter table app.faq_items enable row level security;
alter table app.announcements enable row level security;
grant select, insert, update, delete on app.faq_items, app.announcements to app_user;
create policy faq_items_admin on app.faq_items for all to app_user
  using (app.is_admin()) with check (app.is_admin());
create policy announcements_admin on app.announcements for all to app_user
  using (app.is_admin()) with check (app.is_admin());

-- ---------- anonymous visitors ----------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'site_visitor') then
    create role site_visitor nologin noinherit;
  end if;
end $$;
do $$ begin execute format('grant site_visitor to %I', current_user); end $$;

grant usage on schema app to site_visitor;
-- Columns are listed one by one: anything not named here (internal
-- settings, timestamps, approval flags, ...) is unreadable.
-- Columns used in a policy need SELECT as well.
grant select (id, business_name, timezone, currency, service_area, deposit_cents, public_email, public_phone,
              business_hours, instagram_url, facebook_url, operating_status, status_message_en, status_message_es,
              status_resumes_on) on app.business_settings to site_visitor;
grant select (id, slug, name_en, name_es, blurb_en, blurb_es, sort_order, is_active)
  on app.menu_categories to site_visitor;
grant select (id, category_id, slug, name_en, name_es, description_en, description_es, ingredients_en, ingredients_es,
              dietary_labels, catering_eligible, image_base, image_alt_en, image_alt_es, sort_order, is_active)
  on app.menu_items to site_visitor;
grant select (id, slug, name_en, name_es, ideal_for_en, ideal_for_es, starting_price_cents, is_featured, sort_order, is_active)
  on app.packages to site_visitor;
grant select (id, package_id, slug, label_en, label_es, body_en, body_es, sort_order)
  on app.package_inclusions to site_visitor;
grant select (id, slug, name_en, name_es, description_en, description_es, pricing_unit, price_cents, sort_order, is_approved, is_active)
  on app.add_ons to site_visitor;
grant select (id, slug, category, event_slug, question_en, question_es, answer_en, answer_es, home_order, show_chat, sort_order, is_published)
  on app.faq_items to site_visitor;
grant select (id, type, status, title_en, title_es, message_en, message_es, starts_at, ends_at, cta_label_en, cta_label_es, cta_url)
  on app.announcements to site_visitor;

create policy business_settings_public on app.business_settings for select to site_visitor using (true);
create policy menu_categories_public on app.menu_categories for select to site_visitor using (is_active);
create policy menu_items_public on app.menu_items for select to site_visitor
  using (is_active and exists (select 1 from app.menu_categories c where c.id = category_id and c.is_active));
create policy packages_public on app.packages for select to site_visitor using (is_active);
create policy package_inclusions_public on app.package_inclusions for select to site_visitor
  using (exists (select 1 from app.packages p where p.id = package_id and p.is_active));
create policy add_ons_public on app.add_ons for select to site_visitor using (is_approved and is_active);
create policy faq_items_public on app.faq_items for select to site_visitor using (is_published);
-- The schedule is enforced here: nothing appears early or stays late.
create policy announcements_public on app.announcements for select to site_visitor
  using (status = 'published'
         and (starts_at is null or starts_at <= now())
         and (ends_at is null or ends_at > now()));
