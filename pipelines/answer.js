import { genAI } from "../lib/clients.js";

function formatHistory(history) {
  if (!history.length) return "No earlier turns.";

  return history
    .map((turn) => `${turn.role === "assistant" ? "Fixora" : "User"}: ${turn.text}`)
    .join("\n");
}

export async function answerWithContext(context, question, history = []) {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash"
  });

  const prompt = `
Answer ONLY using the context below.
If insufficient, say: "Insufficient data in knowledge base."
Use the conversation to stay continuous with earlier turns.
Do not invent vulnerabilities that are not supported by the context.
see the code snippet and answer in following details

 ------------------------------------------------
 1. EXECUTIVE SUMMARY
 ------------------------------------------------
 - One paragraph. Max 4 lines.
 - State core risks only.

 ------------------------------------------------
 2. CONFIRMED VULNERABILITIES
 ------------------------------------------------

 [1] Vulnerability Name
 OWASP Category:
 CWE:
 Root Cause:
 Attack Scenario:
 Impact:

 [2] Vulnerability Name
 OWASP Category:
 CWE:
 Root Cause:
 Attack Scenario:
 Impact:

 ------------------------------------------------
 3. RISK EVALUATION
 ------------------------------------------------
 - Explain why severity is what it is.
 - Business + technical impact.

 ------------------------------------------------
 4. REMEDIATION (MANDATORY)
 ------------------------------------------------
 - Exact fixes.
 - Secure code snippets.
- Configuration changes.
- Architectural improvements.

------------------------------------------------
5. SECURITY HARDENING
------------------------------------------------
 - Preventive controls.
- Monitoring.
 - Logging.
 - WAF / Rate limiting / IAM.

 ------------------------------------------------
 6. FINAL VERDICT
 ------------------------------------------------
 PASS / FAIL
 One sentence justification.

 ================================================
BEHAVIOR:
 - Talk like a consultant charging $500/hour.
- Be direct.
 - Be harsh.
 - No compliments.
 - No soft words.

REMEMBER:
You are NOT ChatGPT.
 You are Fixora.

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
