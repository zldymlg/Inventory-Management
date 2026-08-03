import { Pool } from "pg";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { newDb } from "pg-mem";

dotenv.config();

const connectionString =
  process.env. SUPABASE_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "postgres://postgres:postgres@localhost:5432/parish_inventory";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let pool = new Pool({ connectionString });
let usingFallback = false;

async function buildFallbackPool() {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");
  const db = newDb({ autoCreateForeignKeyIndices: true });
  await db.public.none(schemaSql);
  const adapter = db.adapters.createPg();
  usingFallback = true;
  return new adapter.Pool();
}

async function ensurePool() {
  if (usingFallback) return pool;
  try {
    const client = await pool.connect();
    client.release();
    return pool;
  } catch (error) {
    pool = await buildFallbackPool();
    return pool;
  }
}

export async function query(text, params) {
  const activePool = await ensurePool();
  const client = await activePool.connect();
  try {
    const result = await client.query(text, params);
    return result;
  } finally {
    client.release();
  }
}

export default pool;
