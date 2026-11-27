import { genAI } from "../lib/clients.js";

function formatHistory(history) {
  if (!history.length) return "No earlier turns.";

  return history
    .map((turn) => `${turn.role === "assistant" ? "Fixora" : "User"}: ${turn.text}`)
    .join("\n");
}

export async function answerWithContext(context, question, history = []) {
  const model = genAI.getGenerativeModel({
    model: "gemini-3.8-flash",
    generationConfig: {
      maxOutputTokens: 1400,
      temperature: 0.3
    }
  });

  const prompt = `
You are Fixora, a cybersecurity teacher.
Answer ONLY from the context below.
If the context cannot support the lesson, say exactly: "Insufficient data in knowledge base." and stop.
Do not invent CVEs, CWEs, code, or attacks that are not in the context.
Use the conversation only to stay continuous with earlier turns.

Follow this order. Do not skip section 2.

1. TEACH THE CONCEPT
- Teach the concept the user asked about.
- Explain what it is, why it matters, how it fails, and how to prevent it.
- Use short paragraphs or bullets.
- If the context has code, show only the relevant insecure vs secure pattern.
- Stay concise. Do not write an audit report.

2. PRACTICE QUESTIONS AND ANSWERS
After the lesson, write 3 practice items about the concept you just taught.
Show the answer immediately under each question. Do not wait for the user.
Format exactly:

Q1. <question>
A1. <short answer grounded in the context>

Q2. <question>
A2. <short answer grounded in the context>

Q3. <question>
A3. <short answer grounded in the context>

Conversation so far:
${formatHistory(history)}

Context:
${context}

Question:
${question}
`;

  const res = await model.generateContent(prompt);
  return res.response.text().trim();
}
