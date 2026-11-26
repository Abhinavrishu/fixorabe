import { supabase } from "../lib/clients.js";

export async function vectorSearch(embedding, limit = 5) {
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: embedding,
    match_count: limit
  });

  if (error) throw error;
  return data || [];
}
