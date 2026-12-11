-- ============================================================
-- 0005 reference data: verified facts only (CLAUDE.md).
-- Re-runnable: every insert is "on conflict do nothing".
-- Catalog (menu, packages) is loaded from data/*.js by
-- `npm run db:seed-catalog`, so the site files stay the source.
-- ============================================================

insert into app.roles (code, name, description, sort_order) values
  ('owner',   'Owner',   'Full access, including settings, users and integrations.', 1),
  ('manager', 'Manager', 'Runs bookings, quotes, schedule and customers.',           2),
  ('staff',   'Staff',   'Sees assigned events and schedule.',                        3)
on conflict (code) do nothing;

-- Verified: three trucks, up to three events per day, $200 deposit,
-- Kennewick / Pasco / Richland. Hold duration and contact details stay
-- empty until TC Tacos confirms them.
insert into app.business_settings (id) values (true) on conflict (id) do nothing;

insert into app.trucks (code, name) values
  ('truck-1', 'Truck 1'),
  ('truck-2', 'Truck 2'),
  ('truck-3', 'Truck 3')
on conflict (code) do nothing;

-- Every integration starts disabled; nothing here is a secret.
insert into app.integration_settings (provider, display_name, mode, secret_env_var, notes) values
  ('n8n',      'n8n automations',      'disabled', 'N8N_WEBHOOK_SECRET', 'Site chat already runs on n8n separately; database events are not wired yet.'),
  ('calendly', 'Calendly (temporary)', 'disabled', null,                 'Current booking bridge on the website; replaced by native booking later.'),
  ('payments', 'Payment processor',    'disabled', 'PAYMENTS_SECRET_KEY','Processor not chosen; deposit payment method is unverified.'),
  ('email',    'Transactional email',  'disabled', 'EMAIL_API_KEY',      'Not configured.'),
  ('sms',      'Text messages',        'disabled', 'SMS_API_KEY',        'Not configured.')
on conflict (provider) do nothing;
