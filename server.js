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


/* ---------------- GEMINI SETUP ---------------- */

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

/* ---------------- SUPABASE SETUP ---------------- */

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

/* ---------------- EMBEDDING ---------------- */

async function embed(text) {
  const model = genAI.getGenerativeModel({
    model: "models/text-embedding-004"
  });

  const res = await model.embedContent({
    content: { parts: [{ text }] }
  });

  return res.embedding.values;
}

/* ---------------- VECTOR SEARCH ---------------- */

async function vectorSearch(embedding, limit = 5) {
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: embedding,
    match_count: limit
  });

  if (error) throw error;
  return data || [];
}

/* ---------------- MULTI QUERY GENERATOR ---------------- */

async function generateMultiQueries(userQuery) {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash"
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
  const raw = result.response.text().trim();

  try {
    const queries = JSON.parse(raw);
    return Array.isArray(queries) && queries.length
      ? queries.slice(0, 3)
      : [userQuery];
  } catch {
    return [userQuery];
  }
}

/* ---------------- ANSWER GENERATION ---------------- */

async function answerWithContext(context, question) {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash"
  });

  const prompt = `
Answer ONLY using the context below.
If insufficient, say: "Insufficient data in knowledge base."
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
Context:
${context}

Question:
${question}
`;

  const res = await model.generateContent(prompt);
  return res.response.text().trim();
}

/* ---------------- FULL RAG PIPELINE ---------------- */

async function runRAG(userQuery) {
  // 1️⃣ generate multi queries
  const queries = await generateMultiQueries(userQuery);

  const partialAnswers = [];

  for (const query of queries) {
    // 2️⃣ embed query
    const vector = await embed(query);

    // 3️⃣ retrieve documents
    const docs = await vectorSearch(vector);

    if (!docs.length) {
      partialAnswers.push({
        query,
        answer: "Insufficient data in knowledge base."
      });
      continue;
    }

    // 4️⃣ build context
    const context = docs
      .map((d, i) => `SOURCE ${i + 1}:\n${d.content}`)
      .join("\n\n");

    // 5️⃣ generate partial answer
    const answer = await answerWithContext(context, query);

    partialAnswers.push({ query, answer });
  }

  // 6️⃣ merge partial answers
  const mergeModel = genAI.getGenerativeModel({
    model: "gemini-2.5-flash"
  });

  const mergePrompt = `
Merge the following answers into ONE final response.
Do not add new information.

${JSON.stringify(partialAnswers, null, 2)}
`;

  const final = await mergeModel.generateContent(mergePrompt);

  return final.response.text().trim();
}

/* ---------------- DEMO ---------------- */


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
    const answer = await runRAG(userText);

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