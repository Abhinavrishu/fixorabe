import { supabase } from "../lib/clients.js";
import { parseEmbedding } from "./mmr.js";

export async function attachEmbeddings(documents) {
  const missingIds = [...new Set(
    documents
      .filter((doc) => doc?.id != null && !parseEmbedding(doc.embedding))
      .map((doc) => doc.id)
  )];

  if (!missingIds.length) return documents;

  const { data, error } = await supabase
    .from("documents")
    .select("id, embedding")
    .in("id", missingIds);

  if (error) throw error;

  const byId = new Map((data || []).map((row) => [String(row.id), row.embedding]));

  return documents.map((doc) => {
    if (parseEmbedding(doc.embedding)) return doc;
    const embedding = byId.get(String(doc.id));
    return embedding == null ? doc : { ...doc, embedding };
  });
}
