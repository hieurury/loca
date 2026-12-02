CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  actor_type VARCHAR(16) NOT NULL DEFAULT 'guest',
  user_id UUID NULL,
  channel VARCHAR(16) NOT NULL DEFAULT 'stream',
  question_text TEXT NOT NULL,
  normalized_question TEXT NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'success',
  provider_used VARCHAR(32) NULL,
  model_name VARCHAR(120) NULL,
  failover_occurred BOOLEAN NOT NULL DEFAULT FALSE,
  retrieval_mode VARCHAR(32) NULL,
  steps_used INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  token_estimated BOOLEAN NOT NULL DEFAULT FALSE,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  error_code VARCHAR(64) NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created_at
  ON public.ai_usage_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_status_created_at
  ON public.ai_usage_logs (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_normalized_question
  ON public.ai_usage_logs (normalized_question);
