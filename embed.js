import fs from "fs";
import path from "path";
import "dotenv/config";
import { pool } from "./lib/clients.js";
import { chunksFromDocument } from "./pipelines/chunkText.js";
import { embed as embedChunk } from "./pipelines/embed.js";

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function withRetry(fn, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === retries - 1) throw err;
      const wait = (i + 1) * 5000;
      console.log(`  Retry ${i + 1}/${retries} in ${wait / 1000}s...`);
      await delay(wait);
    }
  }
}

async function run() {
  const folderPath = "./data";
  const files = fs.readdirSync(folderPath);
  let totalInserted = 0;
  let totalFailed = 0;

  for (const file of files) {
    console.log("\nProcessing:", file);

    try {
      const json = JSON.parse(
        fs.readFileSync(path.join(folderPath, file), "utf-8")
      );
      const chunks = chunksFromDocument(json, file);
      console.log("Chunks:", chunks.length);
      const insertedIds = [];
      let fileFailed = 0;

      for (let i = 0; i < chunks.length; i += 4) {
        const batch = chunks.slice(i, i + 4);
        const vectors = await Promise.all(batch.map((item) => withRetry(() => embedChunk(item.chunk))));

        for (let j = 0; j < batch.length; j++) {
          const index = i + j;
          try {
            const vectorStr = `[${vectors[j].join(",")}]`;
            const inserted = await pool.query(
              "INSERT INTO documents (content, embedding, topic, source) VALUES ($1, $2::vector, $3, $4) RETURNING id",
              [batch[j].chunk, vectorStr, batch[j].topic, file]
            );
            if (inserted.rows?.[0]?.id != null) insertedIds.push(inserted.rows[0].id);
            console.log(`  ${file} | Chunk ${index} inserted`);
            totalInserted++;
          } catch (chunkErr) {
            console.error(`  ${file} | Chunk ${index} failed: ${chunkErr.message}`);
            fileFailed++;
            totalFailed++;
          }
        }
      }

      if (insertedIds.length && fileFailed === 0) {
        await pool.query(
          "DELETE FROM documents WHERE source = $1 AND NOT (id = ANY($2::bigint[]))",
          [file, insertedIds]
        );
      }
    } catch (fileErr) {
      console.error(`  ${file} skipped: ${fileErr.message}`);
    }
  }

  console.log(`\nDone. Inserted: ${totalInserted} | Failed: ${totalFailed}`);
  process.exit(0);
}

run().catch((err) => {
  console.error("Embedding process failed:", err);
  process.exit(1);
});
