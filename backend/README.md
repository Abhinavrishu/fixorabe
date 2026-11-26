# 🔐 Fixora – Backend (RAG-based Security Intelligence Engine)


Fixora is an AI-powered backend system that helps developers **understand and prevent security vulnerabilities** by providing **accurate, source-backed answers** from trusted security documentation such as **OWASP**.


This repository contains the backend implementation of Fixora, built using **Node.js**, **Express.js**, and **Retrieval-Augmented Generation (RAG)**.


---


## 🚀 What Problem Does Fixora Solve?


Developers often rely on generic AI tools or skim through large security documents, which leads to:


- Misinterpretation of security guidelines
- Hallucinated or incomplete AI answers
- Repeated vulnerabilities like **Broken Access Control**, **SQL Injection**, etc.


Fixora solves this by grounding AI responses strictly in trusted documentation, ensuring **accuracy, traceability, and trust**.


---


## 🧠 Core Concept: Retrieval-Augmented Generation (RAG)


Instead of generating answers from scratch, Fixora follows this pipeline:


- Ingest security documents (e.g., OWASP)
- Chunk content intelligently
- Generate embeddings
- Store embeddings in a vector database
- Retrieve the most relevant chunks at query time
- Generate answers strictly from retrieved context


This approach **reduces hallucinations** and ensures **source-backed responses**.


---


---


## 🛠 Tech Stack


- **Runtime:** Node.js
- **Framework:** Express.js
- **AI Pattern:** Retrieval-Augmented Generation (RAG)
- **Vector Database:** Supabase (PostgreSQL + pgvector)
- **Embeddings:** Gemini (or equivalent embedding model)
- **Data Source:** OWASP Security Documentation


---


## 📦 Features


- 📄 Upload and ingest security documents
- ✂️ Intelligent document chunking
- 🧠 Vector embedding generation
- 🔍 Semantic similarity search
- 📚 Source-cited answers
- ⚠️ Security severity awareness
- 🚫 Reduced AI hallucinations


---

## 🗄️ Vector Database Setup (Supabase pgvector)

1. Create a dedicated Supabase project for **Fixora**.
2. Go to the **SQL Editor** in your Supabase dashboard.
3. Copy and run the entire script from [`setup_vector_db.sql`](./setup_vector_db.sql).
   This script:
   - Enables the `vector` extension (`pgvector`).
   - Creates the `documents` table with `VECTOR(768)` (matching Gemini `text-embedding-004`).
   - Builds an `HNSW` cosine similarity index for fast searches.
   - Configures Row Level Security (RLS) policies.
   - Creates the `match_documents` RPC function for similarity search.
4. Copy your Supabase Project URL and Anon/Service Key into `.env`:
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_KEY=your_supabase_key
   GEMINI_API_KEY=your_gemini_api_key
   ```
5. Ingest OWASP documents into the vector database:
   ```bash
   node embed.js
   ```

---

## ▶️ Run Fixora Backend Locally

```bash
git clone https://github.com/Abhinavrishu/fixorabe.git fixora
cd fixora
npm install
node server.js
```
