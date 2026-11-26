import express from "express";
import multer from "multer";
import fs from "fs";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { createClient } from "@supabase/supabase-js";
import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.json());
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(cookieParser());

app.use(
  cors({
    origin: process.env.URL || "http://localhost:5173",
    credentials: true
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

async function embed(text) {
  const model = genAI.getGenerativeModel({
    model: "models/text-embedding-004"
  });

  const res = await model.embedContent({
    content: { parts: [{ text }] }
  });

  return res.embedding.values;
}

async function vectorSearch(embedding, limit = 3) {
  const { data, error } = await supabase.rpc("match_documents", {
    query_embedding: embedding,
    match_count: limit
  });

  if (error) throw error;
  return data || [];
}

async function answerWithContext(context, question) {
  const model = genAI.getGenerativeModel({
    model: "gemini-2.5-flash"
  });

  const prompt = `
Answer ONLY using the context below.
If and only if insufficient, say: "Insufficient data in knowledge base."



------------------------------------------------
1. EXECUTIVE SUMMARY
------------------------------------------------

------------------------------------------------
2. CONFIRMED VULNERABILITIES
------------------------------------------------

------------------------------------------------
3. RISK EVALUATION
------------------------------------------------

------------------------------------------------
4. REMEDIATION
------------------------------------------------

------------------------------------------------
5. SECURITY HARDENING
------------------------------------------------

------------------------------------------------
6. FINAL VERDICT
------------------------------------------------
PASS / FAIL

Context:
${context}

Question:
${question}
`;

  const res = await model.generateContent(prompt);
  return res.response.text();
}

async function runRAG(userQuery) {
  const vector = await embed(userQuery);
  const docs = await vectorSearch(vector, 3);

  if (!docs.length) {
    return "Insufficient data in knowledge base.";
  }

  const context = docs
    .map((d, i) => `SOURCE ${i + 1}:\n${d.content}`)
    .join("\n\n");

  return await answerWithContext(context, userQuery);
}

app.post("/ask", upload.single("file"), async (req, res) => {
  try {
    let userText;

    if (req.body.text) {
      userText = req.body.text;
    } else if (req.file) {
      userText = fs.readFileSync(req.file.path, "utf-8");
      fs.unlinkSync(req.file.path);
    } else {
      return res.status(400).json({ error: "Send text or file" });
    }

    const answer = await runRAG(userText);

    res.json({
      answer
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
