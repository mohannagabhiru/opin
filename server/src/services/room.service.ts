import { pool } from "../config/database";
import { upsertSelectedLocation } from "./location.persistence.service";
import type { CreateRoomInput } from "../validators/room.validator";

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
