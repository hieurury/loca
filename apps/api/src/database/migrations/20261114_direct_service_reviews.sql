BEGIN;

ALTER TABLE feedback.reviews
  DROP CONSTRAINT reviews_source_kind_check,
  DROP CONSTRAINT reviews_source_kind_source_id_key,
  ADD CONSTRAINT reviews_source_kind_check CHECK (source_kind IN ('REQUEST', 'CONNECTION', 'SERVICE')),
  ADD CONSTRAINT reviews_direct_source_check CHECK (source_kind <> 'SERVICE' OR source_id = service_id);

CREATE UNIQUE INDEX reviews_session_unique ON feedback.reviews (source_kind, source_id)
  WHERE source_kind IN ('REQUEST', 'CONNECTION');
CREATE UNIQUE INDEX reviews_direct_unique ON feedback.reviews (service_id, reviewer_id)
  WHERE source_kind = 'SERVICE';

COMMIT;
