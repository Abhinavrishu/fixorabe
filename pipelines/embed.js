import { genAI } from "../lib/clients.js";

export async function embed(text) {
  const model = genAI.getGenerativeModel({
    model: "models/text-embedding-004"
  });

  const res = await model.embedContent({
    content: { parts: [{ text }] }
  });

  return res.embedding.values;
}
