-- REVIEW ONLY. No account deletion is authorized by this file.
-- Requires fresh encrypted backup, restore verification, stopped writers and explicit approval.
-- Existing taxonomy/config tables must retain content fingerprints.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';
-- One explicit list handles cycles; never CASCADE into configuration.
TRUNCATE TABLE
 booking.audit,
 booking.bookings,
 booking.cancellations,
 booking.capacity,
 booking.capacity_grants,
 booking.commands,
 booking.offers,
 booking.positions,
 booking.requests,
 booking.restrictions,
 booking.violations,
 public.admin_audit_logs,
 public.refresh_tokens,
 public.request_locations,
 public.request_offers,
 public.service_moderation_events,
 public.service_module_configs,
 public.service_presence,
 public.service_profiles,
 public.service_requests,
 public.service_revisions,
 public.services,
 public.user_profiles,
 public.user_security,
 public.users,
 public.verification_tokens;
-- Workflow schema (if rolled out later) must be reviewed/added explicitly before use.
-- Defaults to ROLLBACK; this is not an apply script.
ROLLBACK;
