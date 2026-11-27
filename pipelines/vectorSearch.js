import { pool } from "../lib/clients.js";

export async function vectorSearch(embedding, limit = 5, source = null) {
  const vectorStr = `[${embedding.join(",")}]`;

  if (source) {
    const scoped = await pool.query(
      `SELECT id, content, topic, source, (1 - (embedding <=> $1::vector)) AS similarity
       FROM documents
       WHERE source = $3
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      [vectorStr, limit, source]
    );
    return scoped.rows || [];
  }

  try {
    const res = await pool.query(
      `SELECT id, content, topic, source, similarity 
       FROM match_documents($1::vector, $2::int)`,
      [vectorStr, limit]
    );
    return res.rows || [];
  } catch (err) {
    const fallbackRes = await pool.query(
      `SELECT id, content, topic, source, (1 - (embedding <=> $1::vector)) AS similarity
       FROM documents
       ORDER BY embedding <=> $1::vector
       LIMIT $2`,
      [vectorStr, limit]
    );
    return fallbackRes.rows || [];
  }
}
