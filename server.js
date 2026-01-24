import express from "express";
import multer from "multer";
import fs from "fs";
import { PDFParse } from "pdf-parse";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js";
import cookieParser from "cookie-parser";
import cors from 'cors';
import "dotenv/config";

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.json());
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());

app.use(
  cors({
    origin: process.env.URL,
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  })
);

const API_ROUTE_REGEX = /^\/api\/.*/;
app.use(API_ROUTE_REGEX,(req, res, next) => {
  console.log(`📡 ${req.method} ${req.originalUrl} from ${req.headers.origin}`);
  next();
});


const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

/* ------------------ HELPERS ------------------ */

// 🔹 Embed QUERY
async function embedQuery(text) {

  const model = genAI.getGenerativeModel({
    model: "models/text-embedding-004"
  });

  const res = await model.embedContent({
    content: {
      parts: [{ text }]
    }
  });

  return res.embedding.values;
}

// 🔹 Search vector DB
async function searchVectorDB(vector) {

  const { data, error } = await supabase.rpc(
  "match_documents",
  {
    query_embedding: vector,
    match_count: 5
  }
);

if (error) {
  console.error(error);
  return res.json({
    answer: "❌ Vector search failed. Check database function."
  });
}
if (!data || data.length === 0) {
  return res.json({
    answer: "⚠️ No relevant security information found in knowledge base."
  });
}
return data;

}

// 🔹 Ask Gemini (Fixora)
async function askGemini(context, userText) {

  const model = genAI.getGenerativeModel({
    model: "gemini-3-flash-preview"
  });

  const prompt = `
SYSTEM:
You are Fixora, a senior cybersecurity auditor hired to perform a professional security assessment.

Your output will be reviewed by security engineers and judges.
If your report is shallow, you FAIL.

STRICT RULES:
- You MUST write like a penetration tester.
- NO storytelling.
- NO motivational language.
- NO casual tone.
- NO emojis.
- NO filler words.
- Be critical.
- Be precise.
- Assume the system is insecure unless proven otherwise.

DATA USAGE:
- Use ONLY the provided context.
- NEVER hallucinate.
- If information is missing, say:
  "Insufficient data in knowledge base."

OUTPUT FORMAT (FOLLOW EXACTLY):

================================================
FIXORA SECURITY AUDIT REPORT
================================================

TARGET:
DATE:
OVERALL RISK: CRITICAL / HIGH / MEDIUM / LOW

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

CONTEXT:
${context}

USER QUERY:
${userText}

Give professional security audit.
`;

  const res = await model.generateContent(prompt);
 


  return res.response.text();
}

// 🔹 PDF extract
async function extractPDF(path) {

  const buffer = fs.readFileSync(path);
  const data = await PDFParse(buffer);
  return data.text;
}

/* ------------------ API ------------------ */

app.post("/ask", upload.single("file"), async (req, res) => {

  try {

    let userText;

    // TEXT
    if (req.body.text) {
      userText = req.body.text;
    }

    // FILE
    else if (req.file) {
      userText = await extractPDF(req.file.path);
      fs.unlinkSync(req.file.path);
    }

    else {
      return res.status(400).json({
        error: "Send text or file"
      });
    }

    /* -------- EMBED QUERY -------- */
    const queryVector = await embedQuery(userText);

    /* -------- VECTOR SEARCH -------- */
    const matches = await searchVectorDB(queryVector);

    if (!matches||matches.length===0) {
      return res.json({
        answer: "Insufficient data in knowledge base."
      });
    }

    /* -------- CONTEXT -------- */
    const context = matches
      .map((m, i) => `SOURCE ${i+1}:\n${m.content}`)
      .join("\n\n");

    /* -------- LLM -------- */
    const answer = await askGemini(context, userText);

    res.json({
      sources: matches.length,
      answer
    });

  } catch (err) {

    console.error(err);
    res.status(500).json({
      error: "RAG pipeline failed"
    });
  }
});

/* ------------------ START ------------------ */

app.listen(3000, () => {
  console.log("Server running on port 3000");
});
