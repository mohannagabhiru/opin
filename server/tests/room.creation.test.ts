import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { Pool } from "pg";
import { generateAccessToken } from "../src/utils/jwt";

test("POST /api/rooms validates room details and persists the signed-in owner", {
  skip: !process.env.LOCATION_TEST_ADMIN_URL,
}, async (t) => {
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
      for (const file of ["001_initial.sql", "002_locations.sql", "003_location_geometry.sql",
        "005_rooms.sql", "006_room_members.sql", "008_room_location.sql"]) {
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
        assert.equal((await post({ name: "Missing place" })).status, 400);
        const firstLocation = { name: "First city", osmType: "node", osmId: "100", longitude: 77, latitude: 12 };
        const response = await post({ location: firstLocation, name: " First room ", description: " ", ownerId: "b".repeat(24) });
        assert.equal(response.status, 201);
        const { room } = await response.json();
        assert.equal(room.ownerId, ownerId);
        assert.ok(room.locationId);
        const saved = await pool.query("SELECT id, owner_id, name, description, visibility FROM rooms");
        assert.deepEqual(saved.rows, [{ id: room.id, owner_id: ownerId, name: "First room", description: null, visibility: "private" }]);
        // The first owner predates the status column; subsequent owners use its default.
        await pool.query(await readFile("migrations/009_room_member_status.sql", "utf8"));
        await pool.query(await readFile("migrations/010_notifications.sql", "utf8"));
        const location = { name: "Test city", osmType: "relation", osmId: "101", longitude: 77, latitude: 12 };
        const second = await post({ name: "Public room", visibility: "public", description: " Welcome ", location });
        assert.equal(second.status, 201);
        const publicRoom = (await second.json()).room;
        assert.equal(publicRoom.visibility, "public");
        assert.equal(publicRoom.description, "Welcome");
        const linked = await pool.query(
          "SELECT l.id, l.name FROM rooms r JOIN locations l ON l.id = r.location_id WHERE r.id = $1", [publicRoom.id]);
        assert.deepEqual(linked.rows, [{ id: publicRoom.locationId, name: "Test city" }]);
        for (const roomId of [room.id, publicRoom.id]) {
          const members = await pool.query("SELECT user_id, status FROM room_members WHERE room_id = $1", [roomId]);
          assert.deepEqual(members.rows, [{ user_id: ownerId, status: "active" }]);
        }

        await t.test("room memberships accept only the supported statuses", async () => {
          const updateStatus = (status: string | null) => pool.query(
            "UPDATE room_members SET status = $1 WHERE room_id = $2 AND user_id = $3 RETURNING status",
            [status, room.id, ownerId],
          );
          for (const status of ["pending", "rejected", "removed", "blocked", "active"]) {
            assert.deepEqual((await updateStatus(status)).rows, [{ status }]);
          }
          await assert.rejects(updateStatus("unknown"), { code: "23514" });
          await assert.rejects(updateStatus(null), { code: "23502" });
        });

        await t.test("non-members can discover public and private rooms at the exact place across pages", async () => {
          const visitorId = "b".repeat(24);
          await pool.query("INSERT INTO users (id,username,email,password_hash,active_session_id) VALUES ($1,'visitor','visitor@test','x',$2)", [visitorId, sessionId]);
          const visitorCookie = "accessToken=" + generateAccessToken(visitorId, sessionId);
          const listUrl = endpoint + "?osmType=relation&osmId=101";
          const get = (url: string, token = visitorCookie) => fetch(url, { headers: { Cookie: token } });
          assert.equal((await fetch(listUrl)).status, 401);
          for (const url of [endpoint, listUrl + "&cursor=bad", listUrl + "&limit=51"]) {
            assert.equal((await get(url)).status, 400);
          }
          const privateRoom = (await (await post({ name: "Members", location })).json()).room;
          await post({ name: "Other city", visibility: "public", location: { ...location, osmType: "way" } });
          const roomIds = (page: { items: { id: string }[] }) => page.items.map(item => item.id);
          const visitorPage = await (await get(listUrl)).json();
          for (const room of [privateRoom, publicRoom]) {
            assert.deepEqual(visitorPage.items.find((item: { id: string }) => item.id === room.id),
              { id: room.id, name: room.name, visibility: room.visibility, locationName: location.name, myMembershipStatus: null });
          }
          assert.deepEqual(roomIds(await (await get(listUrl, cookie)).json()).sort(), [privateRoom.id, publicRoom.id].sort());
          await pool.query("UPDATE rooms SET created_at = $1 WHERE location_id = $2", ["2026-01-01T00:00:00.000Z", publicRoom.locationId]);
          const first = await (await get(listUrl + "&limit=1")).json();
          assert.equal(first.pagination.hasMore, true);
          const secondPage = await (await get(listUrl + "&limit=1&cursor=" + first.nextCursor)).json();
          assert.deepEqual([...roomIds(first), ...roomIds(secondPage)], [privateRoom.id, publicRoom.id].sort().reverse());
          assert.equal(secondPage.nextCursor, null);
          assert.deepEqual(roomIds(await (await get(endpoint + "?osmType=node&osmId=101")).json()), []);
        });

        await t.test("access requests use the session and preserve membership rules across retries", async (t) => {
          const requesterId = "c".repeat(24);
          await pool.query(
            "INSERT INTO users (id,username,email,password_hash,active_session_id) VALUES ($1,'requester','requester@test','x',$2)",
            [requesterId, sessionId],
          );
          const requesterCookie = "accessToken=" + generateAccessToken(requesterId, sessionId);
          const requestAccess = (roomId: string, token = requesterCookie) =>
            fetch(endpoint + "/" + roomId + "/access-requests", { method: "POST", headers: { Cookie: token } });
          assert.equal((await requestAccess(room.id, "")).status, 401);
          assert.equal((await requestAccess("invalid")).status, 400);
          assert.equal((await requestAccess(randomUUID())).status, 404);
          assert.equal((await requestAccess(room.id, cookie)).status, 409);

          const attempts = await Promise.all([requestAccess(room.id), requestAccess(room.id)]);
          assert.deepEqual(attempts.map(response => response.status).sort(), [200, 201]);
          for (const response of attempts) {
            assert.deepEqual(await response.json(), { roomId: room.id, status: "pending" });
          }
          assert.equal((await requestAccess(publicRoom.id)).status, 201);
          await t.test("owners page pending requests and requesters see their own status", async () => {
            const inbox = endpoint + "/access-requests?userId=" + ownerId;
            const get = (url: string, token = cookie) => fetch(url, { headers: { Cookie: token } });
            assert.equal((await fetch(inbox)).status, 401);
            assert.equal((await get(inbox, requesterCookie)).status, 403);
            assert.equal((await get(inbox + "&roomId=invalid")).status, 400);
            assert.equal((await get(inbox + "&cursor=bad")).status, 400);
            assert.equal((await get(endpoint + "/access-requests?userId=invalid")).status, 400);
            const otherInbox = endpoint + "/access-requests?userId=" + requesterId + "&roomId=" + publicRoom.id;
            assert.deepEqual(await (await get(otherInbox, requesterCookie)).json(), { items: [], nextCursor: null });

            const onlyRoom = await (await get(inbox + "&roomId=" + publicRoom.id)).json();
            assert.deepEqual(onlyRoom, { items: [{
              roomId: publicRoom.id, roomName: publicRoom.name, userId: requesterId, username: "requester", status: "pending",
            }], nextCursor: null });
            const first = await (await get(inbox + "&limit=1")).json();
            assert.ok(first.nextCursor);
            const second = await (await get(inbox + "&limit=1&cursor=" + first.nextCursor)).json();
            assert.equal(second.nextCursor, null);
            assert.deepEqual([first.items[0].roomId, second.items[0].roomId], [room.id, publicRoom.id].sort());
            const discovery = endpoint + "?osmType=relation&osmId=101";
            for (const [token, expected] of [[requesterCookie, "pending"], [cookie, "active"]]) {
              const page = await (await get(discovery, token)).json();
              assert.equal(page.items.find((item: { id: string }) => item.id === publicRoom.id).myMembershipStatus, expected);
            }
          });
          await t.test("only the owner can decide a pending request once", async () => {
            const review = (decision: string, token = cookie) => fetch(
              endpoint + "/" + publicRoom.id + "/access-requests/" + requesterId, {
                method: "PATCH", headers: { Cookie: token, "Content-Type": "application/json" },
                body: JSON.stringify({ decision }),
              });
            assert.equal((await review("accept", "")).status, 401);
            assert.equal((await review("approve")).status, 400);
            assert.equal((await review("accept", requesterCookie)).status, 404);
            const rejected = await review("reject");
            assert.equal(rejected.status, 200);
            assert.equal((await rejected.json()).status, "rejected");
            const notificationsUrl = new URL("/api/notifications", endpoint);
            const notifications = async (token: string) =>
              (await fetch(notificationsUrl, { headers: { Cookie: token } })).json();
            assert.deepEqual((await notifications(requesterCookie)).items, []);
            assert.equal((await requestAccess(publicRoom.id)).status, 200);
            const decisions = await Promise.all([review("accept"), review("accept")]);
            assert.deepEqual(decisions.map(response => response.status).sort(), [200, 404]);
            assert.equal((await review("reject")).status, 404);
            const { items } = await notifications(requesterCookie);
            assert.equal(items.length, 1);
            assert.equal(items[0].type, "room_access_approved");
            assert.equal(items[0].roomId, publicRoom.id);
            assert.equal(items[0].readAt, null);
            assert.deepEqual((await notifications(cookie)).items, []);
            const markRead = (token: string) => fetch(notificationsUrl + "/" + items[0].id + "/read", {
              method: "PATCH", headers: { Cookie: token },
            });
            assert.equal((await markRead(cookie)).status, 404);
            assert.equal((await markRead(requesterCookie)).status, 200);
            assert.ok((await notifications(requesterCookie)).items[0].readAt);
            assert.equal((await requestAccess(publicRoom.id)).status, 409);
          });
          for (const [status, expectedCode, expectedStatus] of [
            ["rejected", 200, "pending"], ["removed", 200, "pending"],
            ["active", 409, "active"], ["blocked", 403, "blocked"],
          ] as const) {
            await pool.query("UPDATE room_members SET status = $3 WHERE room_id = $1 AND user_id = $2", [room.id, requesterId, status]);
            assert.equal((await requestAccess(room.id)).status, expectedCode);
            const membership = await pool.query("SELECT status FROM room_members WHERE room_id = $1 AND user_id = $2", [room.id, requesterId]);
            assert.deepEqual(membership.rows, [{ status: expectedStatus }]);
          }
        });

        // Reject subsequent memberships while keeping existing rows.
        await pool.query("ALTER TABLE room_members ADD CONSTRAINT test_reject_members CHECK (false) NOT VALID");
        const failed = await post({ name: "Rolled back room", location: { ...location, osmId: "102" } });
        assert.equal(failed.status, 500);
        assert.equal((await failed.json()).error.code, "ROOM_CREATION_FAILED");
        const rolledBack = await pool.query("SELECT id FROM rooms WHERE name = $1", ["Rolled back room"]);
        assert.equal(rolledBack.rowCount, 0);
        assert.equal((await pool.query("SELECT id FROM locations WHERE osm_id = 102")).rowCount, 0);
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
