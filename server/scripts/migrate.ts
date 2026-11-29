import "dotenv/config";
import { readFile } from "node:fs/promises";
import { pool } from "../src/config/database";

async function migrate() {
  const sql = await readFile("migrations/001_initial.sql", "utf8");
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(76129341)");
    await client.query("CREATE TABLE IF NOT EXISTS opin_migrations (version integer PRIMARY KEY)");
    const applied = await client.query("SELECT version FROM opin_migrations WHERE version = 1");
    if (!applied.rowCount) {
      await client.query(sql);
      await client.query("INSERT INTO opin_migrations VALUES (1)");
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

migrate().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
