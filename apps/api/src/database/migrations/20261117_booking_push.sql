BEGIN;

CREATE TABLE IF NOT EXISTS booking.push_devices (
    fid varchar(22) PRIMARY KEY CHECK (fid ~ '^[A-Za-z0-9_-]{22}$'),
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS booking_push_devices_user_idx ON booking.push_devices (user_id);

CREATE TABLE IF NOT EXISTS booking.push_events (
    alert_id uuid NOT NULL,
    action text NOT NULL CHECK (action IN ('raise', 'stop')),
    request_id uuid NOT NULL,
    user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    kind text NOT NULL CHECK (kind IN ('request', 'offer')),
    expires_at timestamptz NOT NULL,
    next_attempt_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (alert_id, action)
);
CREATE INDEX IF NOT EXISTS booking_push_events_due_idx ON booking.push_events (next_attempt_at);

COMMIT;
