-- Apply explicitly after approval.
BEGIN;
CREATE TABLE feedback.media (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES public.users(id),
  mime_type text NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('report','review')),
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX feedback_media_owner_created ON feedback.media(owner_id, created_at);
CREATE INDEX feedback_review_media ON feedback.reviews USING gin ((data->'media'));
CREATE INDEX feedback_report_evidence ON feedback.reports USING gin ((data->'evidence'));
CREATE INDEX connection_report_evidence ON connection_workflows.reports USING gin ((data->'evidence'));
COMMIT;
