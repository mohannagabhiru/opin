import { pool } from "../config/database";
import { upsertSelectedLocation } from "./location.persistence.service";
import type { CreateRoomInput, RoomFeedInput } from "../validators/room.validator";

export async function createRoom({ ownerId, name, description, visibility, location }: CreateRoomInput & { ownerId: string }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const locationId = location ? await upsertSelectedLocation(location, client) : null;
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

export async function getRoomsByLocation({ osmType, osmId, cursor, limit }: RoomFeedInput) {
  const result = await pool.query(
    `SELECT r.id, r.name, r.visibility, r.created_at AS "createdAt"
     FROM locations l JOIN rooms r ON r.location_id = l.id
     WHERE l.osm_type = $1 AND l.osm_id = $2
       AND ($3::timestamptz IS NULL OR (r.created_at, r.id) < ($3::timestamptz, $4::uuid))
     ORDER BY r.created_at DESC, r.id DESC
     LIMIT $5`,
    [osmType, osmId, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1],
  );
  const page = result.rows.slice(0, limit);
  const items = page.map(({ id, name, visibility }) => ({ id, name, visibility }));
  const hasMore = result.rows.length > limit;
  const last = page.at(-1);
  const nextCursor = hasMore && last
    ? Buffer.from(JSON.stringify({ createdAt: last.createdAt, id: last.id })).toString("base64url")
    : null;
  return { items, nextCursor, pagination: { limit, hasMore, nextCursor } };
}
