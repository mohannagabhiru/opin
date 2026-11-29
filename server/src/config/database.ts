import { Pool } from "pg";

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function connectDatabase(): Promise<void> {
  await pool.query("SELECT id FROM users LIMIT 0");
  await pool.query("SELECT id FROM opinions LIMIT 0");
}
