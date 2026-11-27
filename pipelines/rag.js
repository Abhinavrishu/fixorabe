import { contextualize } from "./contextualize.js";
import { generateMultiQueries } from "./multiQuery.js";
import { embed } from "./embed.js";
import { vectorSearch } from "./vectorSearch.js";
import { reciprocalRankFusion } from "./rrf.js";
import { mmr } from "./mmr.js";
import { attachEmbeddings } from "./loadEmbeddings.js";
import { answerWithContext } from "./answer.js";
import {
  RRF_K,
  CANDIDATES_PER_QUERY,
  MMR_LAMBDA,
  MMR_FINAL_K
} from "./retrievalConfig.js";

function embedOnce(text, cache) {
  if (!cache.has(text)) cache.set(text, embed(text));
  return cache.get(text);
}

export function buildContext(documents) {
  return documents
    .map((doc, index) => {
      const meta = [doc.source, doc.topic].filter(Boolean).join(" / ");
      const label = meta ? `SOURCE ${index + 1} (${meta})` : `SOURCE ${index + 1}`;
      return `${label}:\n${doc.content}`;
    })
    .join("\n\n");
}

export async function generateFromSelection({
  selected,
  standalone,
  history,
  answer = answerWithContext
}) {
  const context = buildContext(selected);
  return answer(context, standalone, history);
}

export async function runRAG(userQuery, history = [], options = {}) {
  const standalone = await contextualize(userQuery, history);
  const useMulti = process.env.RAG_MULTI_QUERY === "1";
  const cache = new Map();
  const queryEmbeddingPromise = embedOnce(standalone, cache);
  const queriesPromise = useMulti ? generateMultiQueries(standalone) : Promise.resolve([standalone]);
  const [queryEmbedding, queries] = await Promise.all([queryEmbeddingPromise, queriesPromise]);

  const uniqueQueries = [...new Set([standalone, ...queries].filter(Boolean))].slice(0, useMulti ? 3 : 1);
  const lists = await Promise.all(uniqueQueries.map(async (query) => {
    const vector = query === standalone ? queryEmbedding : await embedOnce(query, cache);
    return vectorSearch(vector, CANDIDATES_PER_QUERY, options.sourceOnly ? options.source : null);
  }));

  if (options.source && !options.sourceOnly) {
    lists.unshift(await vectorSearch(queryEmbedding, CANDIDATES_PER_QUERY, options.source));
  }

  const fused = reciprocalRankFusion(lists, { k: RRF_K });
  const fallback = Array.isArray(options.fallbackDocs) ? options.fallbackDocs : [];
  const poolDocs = fused.length ? fused : fallback;
  if (!poolDocs.length) return "Insufficient data in knowledge base.";

  const enriched = fused.length ? await attachEmbeddings(poolDocs) : poolDocs;
  const selected = fused.length
    ? mmr({
      documents: enriched,
      queryEmbedding,
      k: MMR_FINAL_K,
      lambda: MMR_LAMBDA
    })
    : fallback.slice(0, MMR_FINAL_K);

  const sourceHits = options.source
    ? (lists.find((list) => list.some((doc) => doc.source === options.source)) || [])
    : [];
  const seen = new Set();
  const preferred = [];
  for (const doc of [...sourceHits.slice(0, 3), ...selected, ...fallback]) {
    const key = doc?.id ?? doc?.content;
    if (!doc || seen.has(key)) continue;
    seen.add(key);
    preferred.push(doc);
    if (preferred.length >= MMR_FINAL_K) break;
  }

  if (!preferred.length) return "Insufficient data in knowledge base.";

  return generateFromSelection({ selected: preferred, standalone, history });
}
