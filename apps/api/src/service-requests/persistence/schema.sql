BEGIN;
SELECT pg_advisory_xact_lock(830121);
-- Additive Service Request storage. Apply ONLY to the isolated acceptance database first.
-- Existing legacy tables, IDs and rows are not changed. TypeORM synchronize stays false.
-- Required service-level module configuration; absent in some development schemas.
-- Same additive mapping as init.sql; no legacy workflow tables are created.
CREATE TABLE IF NOT EXISTS public.service_module_configs (
 service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
 module_code varchar(100) NOT NULL,
 is_enabled boolean NOT NULL DEFAULT true,
 config_data jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(service_id,module_code)
);
CREATE SCHEMA IF NOT EXISTS booking;
CREATE TABLE IF NOT EXISTS booking.requests (
 id uuid PRIMARY KEY, data jsonb NOT NULL,
 CHECK (data->>'id'=id::text),
 CHECK (data->>'status' IN ('PENDING_ACCEPTANCE','PENDING_OFFERS','ACCEPTED','COMPLETED','REJECTED','CANCELLED','EXPIRED'))
);
CREATE TABLE IF NOT EXISTS booking.offers (
 id uuid PRIMARY KEY, request_id uuid NOT NULL REFERENCES booking.requests(id), data jsonb NOT NULL,
 CHECK (data->>'id'=id::text AND data->>'requestId'=request_id::text),
 CHECK (data->>'status' IN ('PENDING','ACCEPTED','REJECTED','WITHDRAWN','EXPIRED','INVALIDATED'))
);
CREATE UNIQUE INDEX IF NOT EXISTS one_winning_offer ON booking.offers(request_id) WHERE data->>'status'='ACCEPTED';
CREATE TABLE IF NOT EXISTS booking.bookings (
 request_id uuid PRIMARY KEY REFERENCES booking.requests(id), data jsonb NOT NULL,
 CHECK (data->>'requestId'=request_id::text)
);
CREATE TABLE IF NOT EXISTS booking.cancellations (
 request_id uuid PRIMARY KEY REFERENCES booking.requests(id), data jsonb NOT NULL,
 CHECK (data->>'requestId'=request_id::text)
);
CREATE TABLE IF NOT EXISTS booking.capacity (
 service_id uuid PRIMARY KEY REFERENCES public.services(id),
 module_code text NOT NULL CHECK(module_code='ride_hailing'),
 capacity_limit integer NOT NULL CHECK(capacity_limit>0 AND capacity_limit<=100),
 occupied jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(occupied)='array')
);
CREATE TABLE IF NOT EXISTS booking.commands (
 identity text PRIMARY KEY, payload text NOT NULL, result jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS booking.positions (
 request_id uuid PRIMARY KEY REFERENCES booking.requests(id), data jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS booking.policy (
 module_code text PRIMARY KEY CHECK(module_code='ride_hailing'), data jsonb NOT NULL
);
INSERT INTO booking.policy(module_code,data) VALUES ('ride_hailing',
 '{"directSeconds":30,"publicDefaultSeconds":300,"publicMinSeconds":60,"publicMaxSeconds":900,"offerSeconds":60}') ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS booking.violations (
 request_id uuid NOT NULL REFERENCES booking.cancellations(request_id),
 responsible_id uuid NOT NULL REFERENCES public.users(id),
 qualified boolean NOT NULL, reviewer_id uuid NOT NULL REFERENCES public.users(id),
 reason text NOT NULL, reviewed_at timestamptz NOT NULL,
 PRIMARY KEY(request_id,responsible_id)
);
CREATE TABLE IF NOT EXISTS booking.restrictions (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES public.users(id),
 module_code text NOT NULL CHECK(module_code='ride_hailing'),
 action text NOT NULL CHECK(action='booking'), source_request_id uuid NOT NULL REFERENCES booking.cancellations(request_id),
 starts_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 approved_by uuid NOT NULL REFERENCES public.users(id), reason text NOT NULL,
 revoked_at timestamptz, revoked_by uuid REFERENCES public.users(id), revocation_reason text,
 UNIQUE(user_id,source_request_id), CHECK(expires_at>starts_at)
);

-- Append-only administrative decisions; retain evidence when assessments change.
CREATE TABLE IF NOT EXISTS booking.audit (
 id uuid PRIMARY KEY, actor_id uuid NOT NULL REFERENCES public.users(id),
 action text NOT NULL, subject_id text NOT NULL, data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Explicit per-service ceiling granted by ADMIN; no implicit owner override.
CREATE TABLE IF NOT EXISTS booking.capacity_grants (
 service_id uuid PRIMARY KEY REFERENCES public.services(id),
 capacity_ceiling integer NOT NULL CHECK(capacity_ceiling BETWEEN 1 AND 100),
 granted_by uuid NOT NULL REFERENCES public.users(id),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

COMMIT;
