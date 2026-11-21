BEGIN;

CREATE TABLE IF NOT EXISTS account_locations (
    user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    session_id uuid NOT NULL REFERENCES refresh_tokens(id) ON DELETE CASCADE,
    latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    accuracy double precision NOT NULL CHECK (accuracy >= 0 AND accuracy <= 100),
    captured_at timestamptz NOT NULL
);

COMMIT;
