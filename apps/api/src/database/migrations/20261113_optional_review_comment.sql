-- Apply explicitly after approval.
BEGIN;
ALTER TABLE feedback.reviews DROP CONSTRAINT reviews_comment_check;
ALTER TABLE feedback.reviews ADD CONSTRAINT reviews_comment_check
  CHECK (length(trim(comment)) <= 2000);
COMMIT;
