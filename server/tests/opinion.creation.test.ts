import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { createOpinionSchema } from "../src/validators/opinion.validator";

test("opinion creation links optional selections atomically and preserves legacy feed entries", {
  skip: !process.env.LOCATION_TEST_ADMIN_URL,
}, async () => {
  const url = new URL(process.env.LOCATION_TEST_ADMIN_URL!);
  const admin = new Pool({ connectionString: url.href });
  const databaseName = "opin_test_" + randomUUID().replaceAll("-", "");
  try {
    await admin.query("CREATE DATABASE " + databaseName);
    url.pathname = "/" + databaseName;
    process.env.DATABASE_URL = url.href;
    const { pool } = await import("../src/config/database.js");
    try {
      const { createOpinion, getMyOpinions, getPublicOpinionFeed } = await import("../src/services/opinion.service.js");
      for (const file of ["001_initial.sql", "002_locations.sql", "003_location_geometry.sql"]) {
        await pool.query(await readFile("migrations/" + file, "utf8"));
      }
      const authorId = "a".repeat(24);
      await pool.query("INSERT INTO users (id, username, email, password_hash) VALUES ($1,'a','a@example.org','x')", [authorId]);
      await pool.query(`INSERT INTO opinions (id, author_id, content_text, display_name, normalized_name,
        osm_type, osm_id, longitude, latitude) VALUES ($1,$2,'old','Legacy','legacy','node','8',0,0)`,
        ["b".repeat(24), authorId]);
      for (const file of ["004_opinion_location.sql", "005_rooms.sql", "006_room_members.sql", "007_opinion_rooms.sql",
        "008_room_location.sql", "009_room_member_status.sql"]) {
        await pool.query(await readFile("migrations/" + file, "utf8"));
      }

      const content = { text: " hello " };
      const submit = (body: unknown, author = authorId) =>
        createOpinion({ ...createOpinionSchema.parse(body), authorId: author });
      const plain = await submit({ content });
      assert.equal(plain.content.text, "hello");
      assert.equal(plain.location, null);
      assert.equal(plain.locationId, null);

      const location = { displayName: "Selected", latitude: 10, longitude: 20, osmId: "10", osmType: "N" };
      const [first, second] = await Promise.all([submit({ content, location }), submit({ content, location })]);
      assert.ok(first.locationId);
      assert.equal(first.locationId, second.locationId);
      assert.equal(first.location?.normalizedName, "selected");
      await assert.rejects(submit({ content, location: { ...location, osmId: "11" } }, "c".repeat(24)), { code: "23503" });
      assert.equal((await pool.query("SELECT count(*) FROM locations")).rows[0].count, "1");

      for (const feed of [await getPublicOpinionFeed({ limit: 10 }), await getMyOpinions({ authorId, limit: 10 })]) {
        assert.equal(feed.items.length, 4);
        assert.equal(feed.items.filter(item => item.locationId === first.locationId).length, 2);
        assert.equal(feed.items.find(item => item.id === plain._id)?.location, null);
        assert.equal(feed.items.find(item => item.content.text === "old")?.location?.displayName, "Legacy");
      }

      await pool.query("UPDATE opinions SET created_at = '2026-01-01T00:00:00Z'");
      const room = await pool.query("INSERT INTO rooms (owner_id, name, visibility) VALUES ($1, 'Local', 'private') RETURNING id", [authorId]);
      await pool.query("INSERT INTO opinions (id, author_id, content_text, room_id) VALUES ($1, $2, 'Room only', $3)",
        ["d".repeat(24), authorId, room.rows[0].id]);
      await assert.rejects(pool.query("DELETE FROM rooms WHERE id = $1", [room.rows[0].id]), {
        constraint: "opinions_room_id_fkey",
      });
      const firstPage = await getPublicOpinionFeed({ limit: 2 });
      assert.ok(firstPage.pagination.hasMore);
      assert.ok(firstPage.pagination.nextCursor);
      assert.equal(firstPage.pagination.nextCursor, firstPage.nextCursor);
      const lastPage = await getPublicOpinionFeed({ limit: 2, cursor: firstPage.pagination.nextCursor });
      assert.deepEqual(lastPage.pagination, { limit: 2, hasMore: false, nextCursor: null });
      const items = [...firstPage.items, ...lastPage.items];
      assert.ok(items.every(item => item.username === "a"));
      assert.deepEqual(items.map(item => item.id), [plain._id, first._id, second._id, "b".repeat(24)].sort().reverse());
    } finally {
      await pool.end();
      await admin.query("DROP DATABASE " + databaseName);
    }
  } finally {
    await admin.end();
  }
});
