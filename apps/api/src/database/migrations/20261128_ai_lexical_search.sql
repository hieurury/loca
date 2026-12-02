-- Prepared only. Apply explicitly to an approved database; never run at API startup.
BEGIN;

CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_tourism_profiles_name_trgm
  ON tourism_place_profiles USING gin (lower(name) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_tourism_profiles_address_trgm
  ON tourism_place_profiles USING gin (lower(coalesce(address, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_service_profiles_name_trgm
  ON service_profiles USING gin (lower(coalesce(name, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_service_profiles_address_trgm
  ON service_profiles USING gin (lower(coalesce(address, '')) gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_services_name_trgm
  ON services USING gin (lower(coalesce(name, '')) gin_trgm_ops);

COMMIT;
