BEGIN;
ALTER TABLE booking.push_events
    ADD COLUMN IF NOT EXISTS destination text NOT NULL DEFAULT 'booking',
    ADD COLUMN IF NOT EXISTS notice text NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS ring boolean NOT NULL DEFAULT true;
COMMIT;
