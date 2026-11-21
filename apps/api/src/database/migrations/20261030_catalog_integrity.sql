-- Additive integrity hardening; run only in an explicitly approved environment.
-- Preflight aborts rather than silently changing historical data.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM services s JOIN service_profiles p ON p.id = s.published_profile_id
    WHERE p.service_id <> s.id
  ) THEN
    RAISE EXCEPTION 'Published profiles belong to another service; review data before migration';
  END IF;
  IF EXISTS (
    SELECT 1 FROM service_module_configs smc
    LEFT JOIN config_modules cm ON cm.code = smc.module_code WHERE cm.id IS NULL
  ) THEN
    RAISE EXCEPTION 'Unknown service module codes; review data before migration';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS uidx_service_profiles_id_service
  ON service_profiles (id, service_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_services_published_profile_owner'
                 AND conrelid = 'services'::regclass) THEN
    ALTER TABLE services ADD CONSTRAINT fk_services_published_profile_owner
      FOREIGN KEY (published_profile_id, id) REFERENCES service_profiles (id, service_id)
      DEFERRABLE INITIALLY DEFERRED NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_service_module_config_code'
                 AND conrelid = 'service_module_configs'::regclass) THEN
    ALTER TABLE service_module_configs ADD CONSTRAINT fk_service_module_config_code
      FOREIGN KEY (module_code) REFERENCES config_modules (code)
      ON UPDATE RESTRICT ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;
ALTER TABLE services VALIDATE CONSTRAINT fk_services_published_profile_owner;
ALTER TABLE service_module_configs VALIDATE CONSTRAINT fk_service_module_config_code;
COMMIT;
