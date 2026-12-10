/**
 * Schema migrations. Plain SQL that runs on both embedded Postgres (PGlite)
 * and a real Postgres with the pgvector extension. Append new migrations;
 * never edit an applied one.
 */
export const MIGRATIONS: Array<{ id: number; name: string; sql: string }> = [
  {
    id: 1,
    name: "initial",
    sql: `
CREATE EXTENSION IF NOT EXISTS vector;

-- array_to_string is only STABLE; generated columns need IMMUTABLE.
CREATE OR REPLACE FUNCTION cortex_words(arr TEXT[]) RETURNS TEXT
  LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $fn$ SELECT array_to_string(arr, ' ') $fn$;

CREATE TABLE IF NOT EXISTS regions (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  color       TEXT NOT NULL DEFAULT '#7c9cff',
  keywords    TEXT[] NOT NULL DEFAULT '{}',
  pos_x       REAL NOT NULL DEFAULT 0,
  pos_y       REAL NOT NULL DEFAULT 0,
  pos_z       REAL NOT NULL DEFAULT 0,
  sort        INT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS nodes (
  id               TEXT PRIMARY KEY,
  region_id        TEXT NOT NULL REFERENCES regions(id) ON DELETE RESTRICT,
  title            TEXT NOT NULL,
  summary          TEXT NOT NULL DEFAULT '',
  body             TEXT NOT NULL DEFAULT '',
  kind             TEXT NOT NULL DEFAULT 'note',
  source_type      TEXT NOT NULL DEFAULT 'manual',
  source_url       TEXT,
  tags             TEXT[] NOT NULL DEFAULT '{}',
  concepts         TEXT[] NOT NULL DEFAULT '{}',
  status           TEXT NOT NULL DEFAULT 'ready',
  status_detail    TEXT,
  raw_input        TEXT,
  confidence       REAL NOT NULL DEFAULT 0.5,
  review_count     INT NOT NULL DEFAULT 0,
  ease             REAL NOT NULL DEFAULT 2.5,
  interval_days    REAL NOT NULL DEFAULT 0,
  last_reviewed_at TIMESTAMPTZ,
  next_review_at   TIMESTAMPTZ,
  attachments      JSONB NOT NULL DEFAULT '[]',
  embedding        vector,
  embedding_model  TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  search           tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(summary, '')), 'B') ||
    setweight(to_tsvector('english', cortex_words(tags) || ' ' || cortex_words(concepts)), 'B') ||
    setweight(to_tsvector('english', coalesce(body, '')), 'C')
  ) STORED
);
CREATE INDEX IF NOT EXISTS nodes_region_idx ON nodes(region_id);
CREATE INDEX IF NOT EXISTS nodes_next_review_idx ON nodes(next_review_at);
CREATE INDEX IF NOT EXISTS nodes_search_idx ON nodes USING GIN(search);
CREATE INDEX IF NOT EXISTS nodes_created_idx ON nodes(created_at);

CREATE TABLE IF NOT EXISTS edges (
  id         TEXT PRIMARY KEY,
  source_id  TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  target_id  TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  type       TEXT NOT NULL DEFAULT 'related',
  weight     REAL NOT NULL DEFAULT 1,
  status     TEXT NOT NULL DEFAULT 'confirmed',
  reason     TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (source_id <> target_id),
  UNIQUE (source_id, target_id, type)
);
CREATE INDEX IF NOT EXISTS edges_source_idx ON edges(source_id);
CREATE INDEX IF NOT EXISTS edges_target_idx ON edges(target_id);

CREATE TABLE IF NOT EXISTS reviews (
  id             TEXT PRIMARY KEY,
  node_id        TEXT NOT NULL REFERENCES nodes(id) ON DELETE CASCADE,
  grade          INT NOT NULL,
  mastery_before REAL NOT NULL,
  mastery_after  REAL NOT NULL,
  reviewed_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reviews_node_idx ON reviews(node_id);
CREATE INDEX IF NOT EXISTS reviews_at_idx ON reviews(reviewed_at);

CREATE TABLE IF NOT EXISTS events (
  id         TEXT PRIMARY KEY,
  type       TEXT NOT NULL,
  node_id    TEXT,
  data       JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_at_idx ON events(created_at);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
`,
  },
];
