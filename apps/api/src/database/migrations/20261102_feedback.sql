-- Feedback source only. Apply explicitly after approval; never executed by startup.
BEGIN;
CREATE SCHEMA IF NOT EXISTS feedback;
CREATE TABLE feedback.reviews (
 id uuid PRIMARY KEY, source_kind text NOT NULL CHECK(source_kind IN ('REQUEST','CONNECTION')),
 source_id uuid NOT NULL, service_id uuid NOT NULL REFERENCES public.services(id),
 reviewer_id uuid NOT NULL REFERENCES public.users(id), rating integer NOT NULL CHECK(rating BETWEEN 1 AND 5),
 comment text NOT NULL CHECK(length(trim(comment)) BETWEEN 3 AND 2000), hidden boolean NOT NULL DEFAULT false,
 data jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(source_kind,source_id), CHECK(data->>'sourceId'=source_id::text AND data->>'serviceId'=service_id::text AND data->>'reviewerId'=reviewer_id::text)
);
CREATE INDEX feedback_reviews_service ON feedback.reviews(service_id,created_at DESC) WHERE NOT hidden;
CREATE TABLE feedback.reports (
 id uuid PRIMARY KEY, source_kind text NOT NULL CHECK(source_kind='REQUEST'),
 source_id uuid NOT NULL,service_id uuid NOT NULL REFERENCES public.services(id),
 reporter_id uuid NOT NULL REFERENCES public.users(id),subject_id uuid NOT NULL REFERENCES public.users(id),
 status text NOT NULL CHECK(status IN ('OPEN','DECIDED','APPEALED','CLOSED')),
 data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(reporter_id<>subject_id)
);
CREATE UNIQUE INDEX feedback_one_report_per_actor_source ON feedback.reports(source_kind,source_id,reporter_id);
CREATE INDEX feedback_reports_queue ON feedback.reports(status,created_at DESC);
CREATE TABLE feedback.commands(actor_id uuid NOT NULL REFERENCES public.users(id),command_key text NOT NULL,payload text NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,command_key));
CREATE TABLE feedback.audit(id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES public.users(id),review_id uuid NOT NULL REFERENCES feedback.reviews(id),data jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
COMMIT;
