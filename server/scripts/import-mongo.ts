import "dotenv/config";
import { MongoClient } from "mongodb";
import { pool } from "../src/config/database";

async function importMongo() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is required for import");
  const source = new MongoClient(process.env.MONGODB_URI);
  const target = await pool.connect();
  let current = "starting import";
  try {
    await source.connect();
    const database = source.db();
    await target.query("BEGIN");
    await target.query("LOCK TABLE users, opinions IN EXCLUSIVE MODE");
    const existing = await target.query("SELECT id FROM users UNION ALL SELECT id FROM opinions LIMIT 1");
    if (existing.rowCount) throw new Error("Import requires empty target tables");

    let users = 0;
    for await (const user of database.collection("users").find()) {
      current = "user " + user._id;
      await target.query(
        `INSERT INTO users (id, username, email, password_hash, active_session_id, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [user._id.toHexString(), user.username, user.email.trim().toLowerCase(), user.passwordHash,
          user.activeSessionId, user.createdAt, user.updatedAt],
      );
      users++;
    }

    let opinions = 0;
    for await (const opinion of database.collection("opinions").find()) {
      current = "opinion " + opinion._id;
      const location = opinion.location;
      const [longitude, latitude] = location.geo.coordinates;
      await target.query(
        `INSERT INTO opinions (id, author_id, content_text, display_name, normalized_name,
          country_code, region, city, osm_type, osm_id, longitude, latitude, status, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
        [opinion._id.toHexString(), opinion.authorId.toHexString(), opinion.content.text, location.displayName,
          location.normalizedName, location.countryCode, location.region, location.city, location.osmType,
          location.osmId, longitude, latitude, opinion.status, opinion.createdAt, opinion.updatedAt],
      );
      opinions++;
    }
    if (users !== await database.collection("users").countDocuments() ||
        opinions !== await database.collection("opinions").countDocuments()) {
      throw new Error("Source counts changed during import. Stop source writes and retry.");
    }
    await target.query("COMMIT");
    console.log(`Imported ${users} users and ${opinions} opinions.`);
  } catch (error) {
    await target.query("ROLLBACK");
    console.error("Import failed while processing", current);
    throw error;
  } finally {
    target.release();
    await source.close();
  }
}

importMongo().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
