export function splitIntoChunks(text, { size = 900, overlap = 120 } = {}) {
  const clean = String(text || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!clean) return [];
  if (clean.length <= size) return [clean];

  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + size, clean.length);

    if (end < clean.length) {
      const slice = clean.slice(start, end);
      const breakAt = Math.max(
        slice.lastIndexOf("\n\n"),
        slice.lastIndexOf(". "),
        slice.lastIndexOf("\n")
      );
      if (breakAt > size * 0.45) end = start + breakAt + 1;
    }

    const chunk = clean.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= clean.length) break;

    const next = end - overlap;
    start = next > start ? next : end;
  }

  return chunks;
}

export function chunksFromDocument(value, fallbackTopic = "upload") {
  if (value && typeof value === "object" && value.sections && typeof value.sections === "object") {
    const heading = value.title || fallbackTopic;
    const chunks = [];

    for (const [name, body] of Object.entries(value.sections)) {
      const bodyText = typeof body === "string" ? body : JSON.stringify(body);
      const pieces = splitIntoChunks(`${heading}\n${name}\n${bodyText}`, { size: 1200, overlap: 80 });
      for (const chunk of pieces) {
        chunks.push({ topic: `${heading} / ${name}`.slice(0, 180), chunk });
      }
    }

    return chunks;
  }

  const raw = typeof value === "string" ? value : JSON.stringify(value);
  return splitIntoChunks(raw).map((chunk) => ({
    topic: fallbackTopic.slice(0, 180),
    chunk
  }));
}
