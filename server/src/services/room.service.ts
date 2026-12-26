import { pool } from "../config/database";
import { upsertSelectedLocation } from "./location.persistence.service";
import type { AccessRequestListInput, CreateRoomInput, RoomFeedInput } from "../validators/room.validator";

type AccessRequestResult = "created" | "pending" | "alreadyMember" | "blocked" | "roomNotFound";

export async function reviewRoomAccess({ roomId, requesterId, ownerId, decision }: {
  roomId: string;
  requesterId: string;
  ownerId: string;
  decision: "accept" | "reject";
}) {
  const result = await pool.query<{ status: "active" | "rejected" }>(
    `WITH reviewed AS (
     UPDATE room_members AS m SET status = $4
     WHERE m.room_id = $1 AND m.user_id = $2 AND m.status = 'pending'
       AND EXISTS (SELECT 1 FROM rooms WHERE id = m.room_id AND owner_id = $3 FOR SHARE)
     RETURNING m.status, m.room_id, m.user_id
     ), notified AS (
       INSERT INTO notifications (recipient_id, room_id, type)
       SELECT user_id, room_id, 'room_access_approved' FROM reviewed WHERE status = 'active'
     )
     SELECT status FROM reviewed`,
    [roomId, requesterId, ownerId, decision === "accept" ? "active" : "rejected"],
  );
  return result.rows[0] ?? null;
}

export async function requestRoomAccess({ roomId, userId }: {
  roomId: string;
  userId: string;
}): Promise<AccessRequestResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const room = await client.query("SELECT owner_id FROM rooms WHERE id = $1 FOR SHARE", [roomId]);
    let result: AccessRequestResult;
    if (!room.rowCount) {
      result = "roomNotFound";
    } else if (room.rows[0].owner_id === userId) {
      result = "alreadyMember";
    } else {
      const ids = [roomId, userId];
      const inserted = await client.query(
        `INSERT INTO room_members (room_id, user_id, status) VALUES ($1, $2, 'pending')
         ON CONFLICT (room_id, user_id) DO NOTHING`, ids,
      );
      if (inserted.rowCount) {
        result = "created";
      } else {
        const membership = await client.query(
          "SELECT status FROM room_members WHERE room_id = $1 AND user_id = $2 FOR UPDATE", ids,
        );
        switch (membership.rows[0]?.status) {
          case "active":
            result = "alreadyMember";
            break;
          case "blocked":
            result = "blocked";
            break;
          case "rejected":
          case "removed":
            await client.query("UPDATE room_members SET status = 'pending' WHERE room_id = $1 AND user_id = $2", ids);
            result = "pending";
            break;
          case "pending":
            result = "pending";
            break;
          default:
            throw new Error("Unexpected room membership state");
        }
      }
    }
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function createRoom({ ownerId, name, description, visibility, location }: CreateRoomInput & { ownerId: string }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locationId = await upsertSelectedLocation(location, client);
    const result = await client.query(
      `INSERT INTO rooms (owner_id, name, description, visibility, location_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, owner_id AS "ownerId", name, description, visibility, location_id AS "locationId",
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [ownerId, name, description || null, visibility, locationId],
    );
    const room = result.rows[0];
    await client.query("INSERT INTO room_members (room_id, user_id) VALUES ($1, $2)", [room.id, ownerId]);
    await client.query("COMMIT");
    return room;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function getRoomsByLocation({ osmType, osmId, cursor, limit, userId }: RoomFeedInput & { userId: string }) {
  const result = await pool.query(
    `SELECT r.id, r.name, l.name AS "locationName", r.visibility, r.created_at AS "createdAt", m.status AS "myMembershipStatus"
     FROM locations l JOIN rooms r ON r.location_id = l.id
     LEFT JOIN room_members m ON m.room_id = r.id AND m.user_id = $6
     WHERE l.osm_type = $1 AND l.osm_id = $2
       AND ($3::timestamptz IS NULL OR (r.created_at, r.id) < ($3::timestamptz, $4::uuid))
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $5`,
    [osmType, osmId, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1, userId],
  );
  const page = result.rows.slice(0, limit);
  const items = page.map(({ id, name, locationName, visibility, myMembershipStatus }) => ({ id, name, locationName, visibility, myMembershipStatus }));
  const hasMore = result.rows.length > limit;
  const last = page.at(-1);
  const nextCursor = hasMore && last
    ? Buffer.from(JSON.stringify({ createdAt: last.createdAt, id: last.id })).toString("base64url")
    : null;
  return { items, nextCursor, pagination: { limit, hasMore, nextCursor } };
}

export async function listPendingRoomRequests({ userId, roomId, cursor, limit }: AccessRequestListInput) {
  const result = await pool.query(
    `SELECT r.id AS "roomId", r.name AS "roomName", m.user_id AS "userId", u.username, m.status
     FROM rooms r
     JOIN room_members m ON m.room_id = r.id
     JOIN users u ON u.id = m.user_id
     WHERE r.owner_id = $1 AND m.status = 'pending'
       AND ($2::uuid IS NULL OR r.id = $2)
       AND ($3::uuid IS NULL OR (m.room_id, m.user_id) > ($3::uuid, $4::text))
     ORDER BY m.room_id, m.user_id
     LIMIT $5`,
    [userId, roomId ?? null, cursor?.roomId ?? null, cursor?.requesterId ?? null, limit + 1],
  );
  const items = result.rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor = result.rows.length > limit && last
    ? Buffer.from(JSON.stringify({ roomId: last.roomId, requesterId: last.userId })).toString("base64url")
    : null;
  return { items, nextCursor };
}
