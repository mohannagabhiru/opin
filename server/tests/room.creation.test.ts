import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { generateAccessToken } from "../src/utils/jwt";

test("POST /api/rooms validates room details and persists the signed-in owner", {
  skip: !process.env.LOCATION_TEST_ADMIN_URL,
}, async () => {
  const url = new URL(process.env.LOCATION_TEST_ADMIN_URL!);
  const admin = new Pool({ connectionString: url.href });
  const database = "opin_test_" + randomUUID().replaceAll("-", "");
  try {
    await admin.query("CREATE DATABASE " + database);
    url.pathname = "/" + database;
    process.env.DATABASE_URL = url.href;
    process.env.JWT_SECRET = randomUUID();
    const { pool } = await import("../src/config/database.js");
    try {
      for (const file of ["001_initial.sql", "005_rooms.sql", "006_room_members.sql"]) {
        await pool.query(await readFile("migrations/" + file, "utf8"));
      }
      const ownerId = "a".repeat(24);
      const sessionId = randomUUID();
      await pool.query(
        "INSERT INTO users (id, username, email, password_hash, active_session_id) VALUES ($1,'owner','owner@test','x',$2)",
        [ownerId, sessionId],
      );
      const { default: app } = require("../src/app") as typeof import("../src/app");
      const server = app.listen(0, "127.0.0.1");
      try {
        await once(server, "listening");
        const address = server.address();
        assert.ok(address && typeof address === "object");
        const endpoint = `http://127.0.0.1:${address.port}/api/rooms`;
        const cookie = "accessToken=" + generateAccessToken(ownerId, sessionId);
        function post(body: object, authenticated = true) {
          return fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(authenticated && { Cookie: cookie }) },
            body: JSON.stringify(body),
          });
        }
        assert.equal((await post({ name: "Room" }, false)).status, 401);
        for (const body of [{}, { name: " " }, { name: "Room", visibility: "other" }, { name: "Room", description: 7 }]) {
          assert.equal((await post(body)).status, 400);
        }
        const response = await post({ name: " First room ", description: " ", ownerId: "b".repeat(24) });
        assert.equal(response.status, 201);
        const { room } = await response.json();
        assert.equal(room.ownerId, ownerId);
        const saved = await pool.query("SELECT id, owner_id, name, description, visibility FROM rooms");
        assert.deepEqual(saved.rows, [{ id: room.id, owner_id: ownerId, name: "First room", description: null, visibility: "private" }]);
        const second = await post({ name: "Public room", visibility: "public", description: " Welcome " });
        assert.equal(second.status, 201);
        const publicRoom = (await second.json()).room;
        assert.equal(publicRoom.visibility, "public");
        assert.equal(publicRoom.description, "Welcome");
        for (const roomId of [room.id, publicRoom.id]) {
          const members = await pool.query("SELECT user_id FROM room_members WHERE room_id = $1", [roomId]);
          assert.deepEqual(members.rows, [{ user_id: ownerId }]);
        }

        // Reject subsequent memberships while keeping the two existing rows.
        await pool.query("ALTER TABLE room_members ADD CONSTRAINT test_reject_members CHECK (false) NOT VALID");
        const failed = await post({ name: "Rolled back room" });
        assert.equal(failed.status, 500);
        assert.equal((await failed.json()).error.code, "ROOM_CREATION_FAILED");
        const rolledBack = await pool.query("SELECT id FROM rooms WHERE name = $1", ["Rolled back room"]);
        assert.equal(rolledBack.rowCount, 0);
      } finally {
        await new Promise<void>((resolve) => server.close(() => resolve()));
      }
    } finally {
      await pool.end();
      await admin.query("DROP DATABASE " + database);
    }
  } finally {
    await admin.end();
  }
});
