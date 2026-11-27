import "dotenv/config";
import pg from "pg";
import dns from "node:dns";

const { Pool } = pg;

dns.setDefaultResultOrder("ipv4first");

const MIGRATION_SQL = `
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS documents (
  id BIGSERIAL PRIMARY KEY,
  content TEXT NOT NULL,
  embedding vector(768),
  topic TEXT,
  source TEXT
);

CREATE INDEX IF NOT EXISTS documents_embedding_idx
  ON documents USING hnsw (embedding vector_cosine_ops);

CREATE OR REPLACE FUNCTION match_documents(query_embedding vector(768), match_count int)
RETURNS TABLE (id bigint, content text, topic text, source text, similarity float)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY
  SELECT
    d.id,
    d.content,
    d.topic,
    d.source,
    CAST(1 - (d.embedding <=> query_embedding) AS float) AS similarity
  FROM documents d
  ORDER BY d.embedding <=> query_embedding
  LIMIT match_count;
END;
$$;
`;

async function migrate() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is missing in .env");
    process.exit(1);
  }

  const isLocalhost = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

  const pool = new Pool({
    connectionString,
    ssl: isLocalhost ? false : { rejectUnauthorized: false }
  });

  try {
    await pool.query(MIGRATION_SQL);
    console.log("Migration complete — pgvector extension, documents table, and match_documents function created.");
  } catch (err) {
    console.error("Migration failed:", err.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();
