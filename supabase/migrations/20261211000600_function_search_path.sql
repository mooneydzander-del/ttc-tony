-- ============================================================
-- 0006 pin search_path on helper functions (Supabase security
-- advisor 0011). All bodies already use schema-qualified or
-- pg_catalog names, so behaviour is unchanged.
-- ============================================================
alter function app.set_updated_at() set search_path = pg_catalog;
alter function app.business_date(timestamptz) set search_path = pg_catalog;
alter function app.audit_records_immutable() set search_path = pg_catalog;
