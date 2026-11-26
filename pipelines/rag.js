import { contextualize } from "./contextualize.js";
import { generateMultiQueries } from "./multiQuery.js";
import { embed } from "./embed.js";
import { vectorSearch } from "./vectorSearch.js";
import { reciprocalRankFusion } from "./rrf.js";
import { mmr } from "./mmr.js";
import { attachEmbeddings } from "./loadEmbeddings.js";
import { answerWithContext } from "./answer.js";
import { mergeAnswers } from "./merge.js";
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
  answer = answerWithContext,
  merge = mergeAnswers
}) {
  const context = buildContext(selected);
  const partial = await answer(context, standalone, history);
  return merge([{ query: standalone, answer: partial }], history);
}

export async function runRAG(userQuery, history = []) {
  const standalone = await contextualize(userQuery, history);
  const queries = await generateMultiQueries(standalone);

  const cache = new Map();
  const [queryEmbedding, ...lists] = await Promise.all([
    embedOnce(standalone, cache),
    ...queries.map(async (query) => {
      const vector = await embedOnce(query, cache);
      return vectorSearch(vector, CANDIDATES_PER_QUERY);
    })
  ]);

  const fused = reciprocalRankFusion(lists, { k: RRF_K });
  if (!fused.length) return "Insufficient data in knowledge base.";

  const enriched = await attachEmbeddings(fused);
  const selected = mmr({
    documents: enriched,
    queryEmbedding,
    k: MMR_FINAL_K,
    lambda: MMR_LAMBDA
  });

  if (!selected.length) return "Insufficient data in knowledge base.";

  return generateFromSelection({ selected, standalone, history });
}
