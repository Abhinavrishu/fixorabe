import { genAI } from "../lib/clients.js";

function formatHistory(history) {
  if (!history.length) return "No earlier turns.";

  return history
    .map((turn) => `${turn.role === "assistant" ? "Fixora" : "User"}: ${turn.text}`)
    .join("\n");
}

export async function mergeAnswers(partialAnswers, history = []) {
  const model = genAI.getGenerativeModel({
    model: "gemini-3.8-flash"
  });

  const prompt = `
Merge the following answers into ONE final response.
Keep this order:
1. Teach the concept.
2. Practice questions with answers (Q1/A1, Q2/A2, Q3/A3).
Stay continuous with the conversation.
Do not add new information.

Conversation so far:
${formatHistory(history)}

Partial answers:
${JSON.stringify(partialAnswers, null, 2)}
`;

  const final = await model.generateContent(prompt);
  return final.response.text().trim();
}
