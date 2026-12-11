-- ============================================================
-- 0002 catalog: menu, packages, pricing rules, add-ons.
-- Bilingual text is stored as *_en / *_es columns.
-- Slugs match the ids in data/menu.js and data/packages.js.
-- ============================================================

create table app.menu_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en     text not null,
  name_es     text not null,
  blurb_en    text,
  blurb_es    text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger menu_categories_updated_at before update on app.menu_categories
  for each row execute function app.set_updated_at();

create table app.menu_items (
  id                 uuid primary key default gen_random_uuid(),
  category_id        uuid not null references app.menu_categories(id) on delete restrict,
  slug               text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en            text not null,
  name_es            text not null,
  description_en     text,
  description_es     text,
  ingredients_en     text,           -- verified information only
  ingredients_es     text,
  dietary_labels     text[] not null default '{}',   -- verified labels only (none yet)
  catering_eligible  boolean not null default true,
  image_base         text,
  sort_order         integer not null default 0,
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index menu_items_category_idx on app.menu_items (category_id, sort_order);
create trigger menu_items_updated_at before update on app.menu_items
  for each row execute function app.set_updated_at();

create table app.packages (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en               text not null,
  name_es               text not null,
  ideal_for_en          text,
  ideal_for_es          text,
  starting_price_cents  integer not null check (starting_price_cents >= 0),
  is_featured           boolean not null default false,
  sort_order            integer not null default 0,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
create trigger packages_updated_at before update on app.packages
  for each row execute function app.set_updated_at();

-- Verified inclusions shown on a package (one row per bullet).
create table app.package_inclusions (
  id          uuid primary key default gen_random_uuid(),
  package_id  uuid not null references app.packages(id) on delete cascade,
  label_en    text not null,
  label_es    text not null,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create index package_inclusions_package_idx on app.package_inclusions (package_id, sort_order);

create table app.add_ons (
  id              uuid primary key default gen_random_uuid(),
  slug            text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name_en         text not null,
  name_es         text not null,
  description_en  text,
  description_es  text,
  pricing_unit    text not null default 'flat' check (pricing_unit in ('flat','per_guest','per_hour','quoted')),
  price_cents     integer check (price_cents >= 0),     -- null = priced in the quote
  is_approved     boolean not null default false,       -- must be confirmed by TC Tacos to publish
  is_active       boolean not null default true,
  sort_order      integer not null default 0,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint add_ons_quoted_has_no_price check (pricing_unit <> 'quoted' or price_cents is null)
);
create trigger add_ons_updated_at before update on app.add_ons
  for each row execute function app.set_updated_at();

-- Pricing rules feed the future quote calculator. Each rule is either a
-- fixed amount (cents) or a percentage (basis points), never both.
create table app.pricing_rules (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  rule_type      text not null check (rule_type in
                   ('package_base','guest_count','travel','date','day_of_week','add_on','discount','fee','tax')),
  package_id     uuid references app.packages(id) on delete cascade,
  add_on_id      uuid references app.add_ons(id) on delete cascade,
  amount_cents   integer,
  percent_bps    integer check (percent_bps between -10000 and 10000),
  min_guests     integer check (min_guests >= 0),
  max_guests     integer check (max_guests >= 0),
  conditions     jsonb not null default '{}'::jsonb check (jsonb_typeof(conditions) = 'object'),
  priority       integer not null default 100,
  valid_from     date,
  valid_to       date,
  is_active      boolean not null default false,       -- off until TC Tacos confirms a rule
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint pricing_rules_one_value check ((amount_cents is null) <> (percent_bps is null)),
  constraint pricing_rules_guest_range check (min_guests is null or max_guests is null or min_guests <= max_guests),
  constraint pricing_rules_date_range check (valid_from is null or valid_to is null or valid_from <= valid_to)
);
create index pricing_rules_lookup_idx on app.pricing_rules (rule_type, is_active, priority);
create index pricing_rules_package_idx on app.pricing_rules (package_id) where package_id is not null;
create index pricing_rules_add_on_idx on app.pricing_rules (add_on_id) where add_on_id is not null;
create trigger pricing_rules_updated_at before update on app.pricing_rules
  for each row execute function app.set_updated_at();
