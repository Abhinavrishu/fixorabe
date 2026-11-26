export function parseEmbedding(value) {
  try {
    let raw = value;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed.startsWith("[")) return null;
      raw = JSON.parse(trimmed);
    }
    if (!Array.isArray(raw) || raw.length === 0) return null;

    const embedding = raw.map(Number);
    if (embedding.some((n) => !Number.isFinite(n))) return null;
    return embedding;
  } catch {
    return null;
  }
}

function cosine(a, b) {
  if (!a || !b || a.length !== b.length || a.length === 0) return null;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (!Number.isFinite(dot) || !Number.isFinite(normA) || !Number.isFinite(normB)) return null;
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

function withoutVector(doc) {
  const { embedding, relevance, ...rest } = doc;
  return rest;
}

function prefer(candidate, current, candidateScore, currentScore) {
  if (candidateScore !== currentScore) return candidateScore > currentScore;

  const candidateRrf = Number(candidate.rrfScore) || 0;
  const currentRrf = Number(current.rrfScore) || 0;
  if (candidateRrf !== currentRrf) return candidateRrf > currentRrf;

  return String(candidate.id).localeCompare(String(current.id), "en", { numeric: true }) < 0;
}

export function mmr({
  documents = [],
  queryEmbedding,
  k = 6,
  lambda = 0.7
}) {
  const query = parseEmbedding(queryEmbedding);
  const usable = [];

  for (const doc of documents) {
    const embedding = parseEmbedding(doc?.embedding);
    const relevance = cosine(query, embedding);
    if (relevance == null) continue;
    usable.push({ ...doc, embedding, relevance });
  }

  const selected = [];

  while (selected.length < k && usable.length) {
    let bestIndex = 0;
    let bestScore = -Infinity;

    for (let i = 0; i < usable.length; i++) {
      let redundancy = 0;
      for (const chosen of selected) {
        const similarity = cosine(usable[i].embedding, chosen.embedding);
        if (similarity != null) redundancy = Math.max(redundancy, similarity);
      }

      const score = selected.length === 0
        ? usable[i].relevance
        : lambda * usable[i].relevance - (1 - lambda) * redundancy;

      if (prefer(usable[i], usable[bestIndex], score, bestScore)) {
        bestScore = score;
        bestIndex = i;
      }
    }

    const [picked] = usable.splice(bestIndex, 1);
    selected.push(picked);
  }

  if (selected.length < k) {
    const selectedKeys = new Set(selected.map((doc) => String(doc.id)));
    for (const doc of documents) {
      if (selected.length >= k) break;
      if (selectedKeys.has(String(doc.id))) continue;
      selected.push(doc);
      selectedKeys.add(String(doc.id));
    }
  }

  return selected.map(withoutVector);
}
