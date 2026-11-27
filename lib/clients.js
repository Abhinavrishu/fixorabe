import "dotenv/config";
import { GoogleGenerativeAI } from "@google/generative-ai";
import pg from "pg";
import dns from "node:dns";

const { Pool } = pg;

dns.setDefaultResultOrder("ipv4first");

export const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

let poolInstance = null;

export function getPool() {
  if (!poolInstance) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("DATABASE_URL is missing in environment variables (.env).");
    }

    const isLocalhost = connectionString.includes("localhost") || connectionString.includes("127.0.0.1");

    poolInstance = new Pool({
      connectionString,
      ssl: isLocalhost ? false : { rejectUnauthorized: false }
    });

    poolInstance.on("error", (err) => {
      console.error("Unexpected error on idle PostgreSQL client", err);
    });
  }
  return poolInstance;
}

export const pool = {
  query: (text, params) => getPool().query(text, params)
};
