-- Preserve historical attribution when an explicitly authorized account is purged.
-- Does not delete accounts, reassign authors or copy account credentials.
BEGIN;
ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.admin_audit_logs ALTER COLUMN admin_id DROP NOT NULL;
ALTER TABLE booking.audit ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE booking.audit ALTER COLUMN actor_id DROP NOT NULL;
ALTER TABLE public.tourism_places ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.tourism_places ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.tourism_places ALTER COLUMN updated_by DROP NOT NULL;
ALTER TABLE public.tourism_categories ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.tourism_categories ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.tourism_categories ALTER COLUMN updated_by DROP NOT NULL;
ALTER TABLE public.tourism_media ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
ALTER TABLE public.tourism_media ALTER COLUMN created_by DROP NOT NULL;
ALTER TABLE public.tourism_place_reports ADD COLUMN IF NOT EXISTS deleted_actor_refs jsonb NOT NULL DEFAULT '{}';
COMMIT;
