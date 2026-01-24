import fs from "fs";
import path from "path";
import { GoogleGenerativeAI } from "@google/generative-ai";
import "dotenv/config";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

// ---------- AI CHUNKER ----------
async function agenticChunking(text) {

  const model = genAI.getGenerativeModel({
    model: "gemini-3-pro-preview"
  });

  const prompt = `
You are an intelligent chunking agent.

Split the text into meaningful chunks.
Rules:
- split by topic change
- keep context intact
- chunk size 150–500 tokens
- output valid JSON ONLY

Format:
[
 { "topic": "...", "chunk": "..." }
]

TEXT:
${text}
strictly follow the format and command never explain after json
`;


  const res = await model.generateContent(prompt);
  
  if (
    !res.response ||
    !res.response.candidates ||
    res.response.candidates.length === 0
  ) {
    console.error("EMPTY LLM RESPONSE:", res.response);
    throw new Error("Gemini returned no output");
  }
  return JSON.parse(res.response.candidates[0].content.parts[0].text.replace(/```(json)?/g, '').trim());
  console.log()
}

// ---------- EMBEDDING ----------
async function embed(text) {

  const model = genAI.getGenerativeModel({
    model: "text-embedding-004"
  });

  const res = await model.embedContent({ content: { parts: [{ text }] } }
);
  return res.embedding.values;
}

// ---------- MAIN PIPELINE ----------
async function run() {

  const folderPath = "./data";
  const files = fs.readdirSync(folderPath);

  for (const file of files) {

    console.log("\nProcessing:", file);

    const json = JSON.parse(
      fs.readFileSync(path.join(folderPath,file),"utf-8")
    );

    const fullText = JSON.stringify(json);

    const chunks = await agenticChunking(fullText);

    console.log("Chunks:", chunks.length);
  
    for (let i = 0; i < chunks.length; i++) {

  const vector = await embed(chunks[i].chunk);

  const { error } = await supabase.from("documents").insert({
    content: chunks[i].chunk,
    embedding: vector,
    topic: chunks[i].topic,
    source: file
  });

  if (error) {
    console.error("Insert failed:", error);
  } else {
    console.log("Inserted chunk:", i);
  }



      console.log(`File:${file} Chunk:${i}`);
      console.log("Topic:", chunks[i].topic);
      console.log("Vector length:", vector.length);

     
    }
  }
}

run();
