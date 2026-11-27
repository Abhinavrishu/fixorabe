import { genAI } from "../lib/clients.js";

export async function embed(text) {
  const model = genAI.getGenerativeModel({
    model: "gemini-embedding-001"
  });

  const res = await model.embedContent({
    content: { parts: [{ text }] },
    outputDimensionality: 768
  });

  return res.embedding.values;
}
