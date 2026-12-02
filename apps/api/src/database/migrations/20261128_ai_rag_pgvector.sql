-- Prepared only. Requires pgvector extension (see services/docker-compose.pgvector.yml).
-- Backup database before building pgvector container and applying explicitly.
BEGIN;

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS unaccent;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS ai_search_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type text NOT NULL CHECK (source_type IN ('tourism', 'service')),
  source_id uuid NOT NULL,
  content_text text NOT NULL,
  content_hash text NOT NULL,
  embedding_provider text NOT NULL,
  embedding_model text NOT NULL,
  dimensions int NOT NULL CHECK (dimensions > 0 AND dimensions <= 2000),
  embedding vector(768),
  location geography(Point, 4326),
  category_key text,
  is_public boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_ai_search_documents_source_model
    UNIQUE (source_type, source_id, embedding_provider, embedding_model)
);

CREATE INDEX IF NOT EXISTS idx_ai_search_documents_embedding_hnsw
  ON ai_search_documents USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE INDEX IF NOT EXISTS idx_ai_search_documents_location_gist
  ON ai_search_documents USING gist (location);

CREATE INDEX IF NOT EXISTS idx_ai_search_documents_lookup
  ON ai_search_documents (source_type, embedding_provider, embedding_model, dimensions, is_public);

CREATE INDEX IF NOT EXISTS idx_ai_search_documents_source
  ON ai_search_documents (source_type, source_id);

COMMIT;
