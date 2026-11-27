import fs from "fs";
import path from "path";
import "dotenv/config";
import { genAI, pool } from "./lib/clients.js";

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

async function agenticChunking(text) {
  const model = genAI.getGenerativeModel({
    model: process.env.CHUNK_MODEL || "gemini-3.8-flash"
  });

  const prompt = `
You are an intelligent chunking agent.

Split the text into meaningful chunks.
Rules:
- split by topic change
- keep context intact
- chunk size 150–500 tokens
- output valid JSON ONLY

Format:
[
 { "topic": "...", "chunk": "..." }
]

TEXT:
${text}
strictly follow the format and command never explain after json
`;

  const res = await model.generateContent(prompt);

  if (
    !res.response ||
    !res.response.candidates ||
    res.response.candidates.length === 0
  ) {
    throw new Error("Gemini returned no output");
  }
  return JSON.parse(res.response.candidates[0].content.parts[0].text.replace(/```(json)?/g, '').trim());
}

async function embed(text) {
  const model = genAI.getGenerativeModel({
    model: "gemini-embedding-001"
  });

  const res = await model.embedContent({
    content: { parts: [{ text }] },
    outputDimensionality: 768
  });
  return res.embedding.values;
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

      const fullText = JSON.stringify(json);
      const chunks = await withRetry(() => agenticChunking(fullText));
      console.log("Chunks:", chunks.length);

      for (let i = 0; i < chunks.length; i++) {
        try {
          const vector = await withRetry(() => embed(chunks[i].chunk));
          const vectorStr = `[${vector.join(",")}]`;

          await pool.query(
            "INSERT INTO documents (content, embedding, topic, source) VALUES ($1, $2::vector, $3, $4)",
            [chunks[i].chunk, vectorStr, chunks[i].topic, file]
          );
          console.log(`  ${file} | Chunk ${i} inserted`);
          totalInserted++;
        } catch (chunkErr) {
          console.error(`  ${file} | Chunk ${i} failed: ${chunkErr.message}`);
          totalFailed++;
        }
        await delay(1000);
      }
    } catch (fileErr) {
      console.error(`  ${file} skipped: ${fileErr.message}`);
    }

    await delay(2000);
  }

  console.log(`\nDone. Inserted: ${totalInserted} | Failed: ${totalFailed}`);
  process.exit(0);
}

run().catch((err) => {
  console.error("Embedding process failed:", err);
  process.exit(1);
});
