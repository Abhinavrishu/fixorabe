import express from "express";
import multer from "multer";
import fs from "fs";
import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import { runRAG } from "./pipelines/rag.js";
import { ingestUploadedFile } from "./pipelines/ingestDocument.js";

const app = express();
const upload = multer({ dest: "uploads/" });

app.use(express.json());
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());

app.use(
  cors({
    origin: process.env.URL || "http://localhost:5173",
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  })
);

const API_ROUTE_REGEX = /^\/api\/.*/;
app.use(API_ROUTE_REGEX, (req, res, next) => {
  console.log(`📡 ${req.method} ${req.originalUrl} from ${req.headers.origin}`);
  next();
});

function normalizeHistory(raw) {
  let items = raw;

  if (typeof raw === "string") {
    try {
      items = JSON.parse(raw);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(items)) return [];

  return items
    .filter((turn) => turn && typeof turn.text === "string" && turn.text.trim())
    .slice(-8)
    .map((turn) => ({
      role: turn.role === "assistant" || turn.from === "ai" ? "assistant" : "user",
      text: turn.text.slice(0, 2000)
    }));
}

app.post("/ask", upload.single("file"), async (req, res) => {
  const started = Date.now();
  let uploadedPath = req.file?.path;

  try {
    const question = typeof req.body.text === "string" ? req.body.text.trim() : "";
    const history = normalizeHistory(req.body.history);
    let ingested = null;

    if (req.file) {
      const ingestStarted = Date.now();
      ingested = await ingestUploadedFile(req.file);
      console.log(`ingest ${ingested.source}: ${ingested.count} chunks in ${Date.now() - ingestStarted}ms`);
      fs.unlinkSync(req.file.path);
      uploadedPath = null;
    }

    if (!question && !ingested) {
      return res.status(400).json({
        error: "Send text or file"
      });
    }

    const askStarted = Date.now();
    const answer = ingested && !question
      ? await runRAG(
        `Teach the main concepts in the uploaded document "${ingested.source}", then give practice questions and answers.`,
        history,
        {
          source: ingested.source,
          sourceOnly: true,
          fallbackDocs: ingested.chunks.slice(0, 6)
        }
      )
      : await runRAG(question, history, ingested
        ? { source: ingested.source, fallbackDocs: ingested.chunks.slice(0, 6) }
        : {});

    console.log(`answer in ${Date.now() - askStarted}ms, total ${Date.now() - started}ms`);

    res.json({
      answer,
      ingested: ingested ? { source: ingested.source, chunks: ingested.count } : undefined
    });
  } catch (err) {
    console.error(err);
    if (uploadedPath && fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);
    res.status(500).json({
      error: err.message || "RAG pipeline failed"
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
