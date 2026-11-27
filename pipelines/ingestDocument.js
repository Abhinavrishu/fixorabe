import fs from "fs";
import path from "path";
import { pool } from "../lib/clients.js";
import { embed } from "./embed.js";
import { chunksFromDocument, splitIntoChunks } from "./chunkText.js";

async function extractPdf(buffer) {
  let mod;
  try {
    mod = await import("pdf-parse");
  } catch {
    throw new Error("pdf-parse is not installed. Run npm install inside fixorabe, then upload the PDF again.");
  }

  if (typeof mod.default === "function") {
    const data = await mod.default(buffer);
    return data.text || "";
  }

  const PDFParse = mod.PDFParse || mod.default?.PDFParse;
  if (PDFParse) {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return result?.text || "";
    } finally {
      if (typeof parser.destroy === "function") await parser.destroy();
    }
  }

  throw new Error("Could not read this PDF with the installed pdf-parse package.");
}

export async function readUploadedFile(file) {
  const buffer = fs.readFileSync(file.path);
  const name = file.originalname || path.basename(file.path);
  const ext = path.extname(name).toLowerCase();
  const mime = file.mimetype || "";

  if (mime.startsWith("image/")) {
    throw new Error("Image files cannot be chunked as text. Upload a PDF, text, JSON, or code file, or paste the question.");
  }

  if (ext === ".pdf" || mime === "application/pdf") {
    return extractPdf(buffer);
  }

  const text = buffer.toString("utf8");
  if (ext === ".json") {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }

  return text;
}

async function mapPool(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => run()));
  return results;
}

export async function ingestReadText(value, source, { embedFn = embed, db = pool, concurrency = 4 } = {}) {
  const pieces = typeof value === "string"
    ? splitIntoChunks(value).map((chunk) => ({ topic: source.slice(0, 180), chunk: `Source: ${source}\n${chunk}` }))
    : chunksFromDocument(value, source).map((item) => ({
      topic: item.topic,
      chunk: `Source: ${source}\n${item.chunk}`
    }));

  if (!pieces.length) {
    throw new Error("Uploaded file has no readable text to chunk.");
  }

  const stored = await mapPool(pieces, concurrency, async (piece) => {
    const vector = await embedFn(piece.chunk);
    const vectorStr = `[${vector.join(",")}]`;
    const inserted = await db.query(
      "INSERT INTO documents (content, embedding, topic, source) VALUES ($1, $2::vector, $3, $4) RETURNING id",
      [piece.chunk, vectorStr, piece.topic, source]
    );

    return {
      id: inserted.rows?.[0]?.id,
      content: piece.chunk,
      topic: piece.topic,
      source
    };
  });

  const ids = stored.map((item) => item.id).filter((id) => id != null);
  if (ids.length) {
    await db.query(
      "DELETE FROM documents WHERE source = $1 AND NOT (id = ANY($2::bigint[]))",
      [source, ids]
    );
  }

  return { source, count: stored.length, chunks: stored };
}

export async function ingestUploadedFile(file, options) {
  const source = file.originalname || path.basename(file.path);
  const read = await readUploadedFile(file);
  return ingestReadText(read, source, options);
}
