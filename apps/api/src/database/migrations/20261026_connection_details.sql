-- Task152: reviewed connection information belongs to each profile version.
-- Additive only. Existing profiles keep empty details and current behavior.
BEGIN;
ALTER TABLE service_profiles
  ADD COLUMN IF NOT EXISTS connection_details jsonb NOT NULL DEFAULT '{}'::jsonb;
COMMIT;
-- Recovery: retain this column/data when rolling back application code.
-- Do not drop it automatically: it may contain submitted profile information.
