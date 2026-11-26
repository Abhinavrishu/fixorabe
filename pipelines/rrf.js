function documentKey(doc) {
  if (doc?.id != null) return `id:${doc.id}`;
  return `content:${doc?.content ?? ""}`;
}

export function reciprocalRankFusion(lists, { k = 60 } = {}) {
  const scores = new Map();
  const docs = new Map();
  const bestRank = new Map();

  lists.forEach((list, listIndex) => {
    const seenInList = new Set();

    (list || []).forEach((doc, index) => {
      if (!doc) return;
      const key = documentKey(doc);
      if (seenInList.has(key)) return;
      seenInList.add(key);

      const rank = index + 1;
      scores.set(key, (scores.get(key) || 0) + 1 / (k + rank));

      const previous = bestRank.get(key);
      if (
        !previous ||
        rank < previous.rank ||
        (rank === previous.rank && listIndex < previous.listIndex)
      ) {
        bestRank.set(key, { rank, listIndex });
      }

      const current = docs.get(key);
      if (!current) {
        docs.set(key, { ...doc });
        return;
      }

      docs.set(key, {
        ...current,
        content: current.content || doc.content,
        topic: current.topic || doc.topic,
        source: current.source || doc.source,
        embedding: current.embedding ?? doc.embedding,
        similarity: current.similarity ?? doc.similarity
      });
    });
  });

  return [...docs.entries()]
    .map(([key, doc]) => ({ ...doc, rrfScore: scores.get(key) }))
    .sort((a, b) => {
      if (b.rrfScore !== a.rrfScore) return b.rrfScore - a.rrfScore;

      const rankA = bestRank.get(documentKey(a));
      const rankB = bestRank.get(documentKey(b));
      if (rankA.rank !== rankB.rank) return rankA.rank - rankB.rank;
      if (rankA.listIndex !== rankB.listIndex) return rankA.listIndex - rankB.listIndex;
      return String(a.id).localeCompare(String(b.id), "en", { numeric: true });
    });
}
