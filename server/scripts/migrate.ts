import "dotenv/config";
import { readFile } from "node:fs/promises";
import { pool } from "../src/config/database";

async function migrate() {
  const migrations = [
    { version: 1, file: "migrations/001_initial.sql" },
    { version: 2, file: "migrations/002_locations.sql" },
    { version: 3, file: "migrations/003_location_geometry.sql" },
    { version: 4, file: "migrations/004_opinion_location.sql" },
    { version: 5, file: "migrations/005_rooms.sql" },
    { version: 6, file: "migrations/006_room_members.sql" },
    { version: 7, file: "migrations/007_opinion_rooms.sql" },
    { version: 8, file: "migrations/008_room_location.sql" },
    { version: 9, file: "migrations/009_room_member_status.sql" },
    { version: 10, file: "migrations/010_notifications.sql" },
  ];
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(76129341)");
    await client.query("CREATE TABLE IF NOT EXISTS opin_migrations (version integer PRIMARY KEY)");
    for (const { version, file } of migrations) {
      const applied = await client.query("SELECT version FROM opin_migrations WHERE version = $1", [version]);
      if (applied.rowCount) continue;
      const sql = await readFile(file, "utf8");
      await client.query(sql);
      await client.query("INSERT INTO opin_migrations (version) VALUES ($1)", [version]);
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
