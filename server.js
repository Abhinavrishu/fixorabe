import express from "express";
import multer from "multer";
import fs from "fs";
import cookieParser from "cookie-parser";
import cors from "cors";
import "dotenv/config";
import { runRAG } from "./pipelines/rag.js";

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
  try {
    let userText;

    if (req.body.text) {
      userText = req.body.text;
    } else if (req.file) {
      userText = await extractPDF(req.file.path);
      fs.unlinkSync(req.file.path);
    } else {
      return res.status(400).json({
        error: "Send text or file"
      });
    }

    const history = normalizeHistory(req.body.history);
    const answer = await runRAG(userText, history);

    res.json({
      answer
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({
      error: "RAG pipeline failed"
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
