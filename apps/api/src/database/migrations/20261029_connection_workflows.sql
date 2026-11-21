-- Task157 additive durable workflows. Explicit review/apply only; no startup DDL.
-- No existing services/profiles, module grants, stock or payment records are changed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
CREATE SCHEMA IF NOT EXISTS connection_workflows;
CREATE TABLE IF NOT EXISTS connection_workflows.sessions (
 id uuid PRIMARY KEY, kind text NOT NULL CHECK(kind IN ('PREORDER','COLLECTION')),
 customer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 service_id uuid REFERENCES public.services(id) ON DELETE RESTRICT,
 provider_id uuid REFERENCES public.users(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('PENDING','ACCEPTED','READY','REJECTED','CANCELLED','PICKED_UP','DELIVERED','COMPLETED','NEEDS_RESOLUTION')),
 version integer NOT NULL CHECK(version>=1),data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),
 created_at timestamptz NOT NULL,updated_at timestamptz NOT NULL,
 CHECK(customer_id IS DISTINCT FROM provider_id),CHECK((service_id IS NULL)=(provider_id IS NULL)),
 CHECK(kind<>'PREORDER' OR service_id IS NOT NULL),
 CHECK(kind<>'PREORDER' OR status IN ('PENDING','ACCEPTED','READY','REJECTED','CANCELLED')),
 CHECK(kind<>'COLLECTION' OR status<>'READY'),
 CHECK(status NOT IN ('ACCEPTED','READY','PICKED_UP','DELIVERED','COMPLETED','NEEDS_RESOLUTION') OR service_id IS NOT NULL),
 CHECK(updated_at>=created_at),
 CHECK(jsonb_typeof(data->'version')='number'),
 CHECK(jsonb_typeof(data->'details')='object' AND jsonb_typeof(data->'offers')='array'),
 CHECK(data ?& ARRAY['id','kind','customerId','status','version','details','offers','serviceId','providerId']),
 CHECK((data->>'id'=id::text AND data->>'kind'=kind AND data->>'customerId'=customer_id::text AND data->>'status'=status AND (data->>'version')::integer=version) IS TRUE),
 CHECK(data->>'serviceId' IS NOT DISTINCT FROM service_id::text),CHECK(data->>'providerId' IS NOT DISTINCT FROM provider_id::text)
);
CREATE INDEX IF NOT EXISTS connection_sessions_customer ON connection_workflows.sessions(customer_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS connection_sessions_provider ON connection_workflows.sessions(provider_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS connection_sessions_discovery ON connection_workflows.sessions(created_at DESC) WHERE kind='COLLECTION' AND status='PENDING' AND service_id IS NULL;
CREATE TABLE IF NOT EXISTS connection_workflows.events (
 session_id uuid NOT NULL REFERENCES connection_workflows.sessions(id) ON DELETE RESTRICT,
 version integer NOT NULL CHECK(version>=1),actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 type text NOT NULL CHECK(length(type)>0),data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),created_at timestamptz NOT NULL,PRIMARY KEY(session_id,version)
);
-- Only current optional provider position is stored. No route history or customer GPS.
CREATE TABLE IF NOT EXISTS connection_workflows.positions (
 session_id uuid NOT NULL REFERENCES connection_workflows.sessions(id) ON DELETE RESTRICT,
 actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 latitude double precision NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude double precision NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 updated_at timestamptz NOT NULL,PRIMARY KEY(session_id,actor_id)
);
CREATE TABLE IF NOT EXISTS connection_workflows.commands (
 actor_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,command_key varchar(120) NOT NULL,
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,command_key)
);
CREATE TABLE IF NOT EXISTS connection_workflows.reports (
 id uuid PRIMARY KEY,session_id uuid NOT NULL REFERENCES connection_workflows.sessions(id) ON DELETE RESTRICT,
 reporter_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,subject_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
 status text NOT NULL CHECK(status IN ('OPEN','DECIDED','APPEALED','CLOSED')),version integer NOT NULL CHECK(version>=1),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),created_at timestamptz NOT NULL,CHECK(reporter_id<>subject_id),
 CHECK(jsonb_typeof(data->'version')='number'),
 CHECK(jsonb_typeof(data->'history')='array' AND jsonb_typeof(data->'evidence')='array' AND jsonb_typeof(data->'statement')='string'),
 CHECK(data ?& ARRAY['id','sessionId','reporterId','subjectId','status','version','history','evidence','statement']),
 CHECK((data->>'id'=id::text AND data->>'sessionId'=session_id::text AND data->>'reporterId'=reporter_id::text AND data->>'subjectId'=subject_id::text AND data->>'status'=status AND (data->>'version')::integer=version) IS TRUE)
);
CREATE INDEX IF NOT EXISTS connection_reports_reporter ON connection_workflows.reports(reporter_id,created_at DESC);
CREATE INDEX IF NOT EXISTS connection_reports_subject ON connection_workflows.reports(subject_id,created_at DESC);
COMMIT;
