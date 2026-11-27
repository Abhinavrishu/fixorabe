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
Keep the six-section Fixora report format.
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
