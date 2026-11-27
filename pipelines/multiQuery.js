import { genAI } from "../lib/clients.js";

export async function generateMultiQueries(userQuery) {
  const model = genAI.getGenerativeModel({
    model: "gemini-3.8-flash"
  });

  const prompt = `
Generate up to 3 alternative search queries
for the user question.

Rules:
- Max 3 queries
- Short (max 12 words)
- Same intent, different phrasing
- Output ONLY valid JSON array

User question:
${userQuery}
`;

  const result = await model.generateContent(prompt);
  const raw = result.response.text().trim().replace(/```(json)?/g, "").trim();

  try {
    const queries = JSON.parse(raw);
    return Array.isArray(queries) && queries.length
      ? queries.slice(0, 3)
      : [userQuery];
  } catch {
    return [userQuery];
  }
}
