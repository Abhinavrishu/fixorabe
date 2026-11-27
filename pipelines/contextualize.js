import { genAI } from "../lib/clients.js";

function formatHistory(history) {
  return history
    .map((turn) => `${turn.role === "assistant" ? "Fixora" : "User"}: ${turn.text}`)
    .join("\n");
}

export async function contextualize(question, history = []) {
  if (!history.length) return question;

  const model = genAI.getGenerativeModel({
    model: "gemini-3.8-flash"
  });

  const prompt = `
Rewrite the latest user message as a standalone cybersecurity question.
Use the conversation only to resolve references such as "that", "the second issue", or "fix it".
Do not answer. Output only the rewritten question.

Conversation:
${formatHistory(history)}

Latest message:
${question}
`;

  const result = await model.generateContent(prompt);
  const rewritten = result.response.text().trim().replace(/^["']|["']$/g, "");

  return rewritten || question;
}
