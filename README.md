🔐 Fixora – Backend (RAG-based Security Intelligence Engine)

Fixora is an AI-powered backend system that helps developers understand and prevent security vulnerabilities by providing accurate, source-backed answers from trusted security documentation such as OWASP.

This repository contains the backend implementation of Fixora, built using Node.js, Express.js, and Retrieval-Augmented Generation (RAG).

🚀 What Problem Does Fixora Solve?

Developers often rely on generic AI tools or skim through large security documents, which leads to:

Misinterpretation of security guidelines

Hallucinated or incomplete AI answers

Repeated vulnerabilities like Broken Access Control, SQL Injection, etc.

Fixora solves this by grounding AI responses strictly in trusted documentation, ensuring accuracy, traceability, and trust.

🧠 Core Concept: Retrieval-Augmented Generation (RAG)

Instead of generating answers from scratch, Fixora follows this pipeline:

Ingest security documents (e.g., OWASP)

Chunk content intelligently

Generate embeddings

Store embeddings in a vector database

Retrieve the most relevant chunks at query time

Generate answers strictly from retrieved context

This eliminates hallucinations and ensures source-backed responses.

🏗 Backend Architecture
Client
  ↓
Express API
  ↓
RAG Pipeline
  ├─ Document Chunking
  ├─ Embedding Generation
  ├─ Vector Search (Supabase / pgvector)
  └─ Prompted LLM Response
  ↓
Structured, Source-backed Answer

🛠 Tech Stack

Runtime: Node.js

Framework: Express.js

AI Pattern: Retrieval-Augmented Generation (RAG)

Vector Database: Supabase (PostgreSQL + pgvector)

Embeddings: Gemini / equivalent embedding model

Data Source: OWASP Security Documentation

📦 Features

📄 Upload and ingest security documents

✂️ Intelligent document chunking

🧠 Vector embedding generation

🔍 Semantic similarity search

📚 Source-cited answers

⚠️ Security severity awareness

🚫 Reduced AI hallucinations

▶️ Run Fixora Backend Locally
Steps
git clone https://github.com/Abhinavrishu/fixorabe.git
cd fixorabe
npm install
node server.js

Server runs at:

http://localhost:3000
