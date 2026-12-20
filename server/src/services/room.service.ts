import { pool } from "../config/database";
import type { CreateRoomInput } from "../validators/room.validator";

export async function createRoom({ ownerId, name, description, visibility }: CreateRoomInput & { ownerId: string }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO rooms (owner_id, name, description, visibility)
       VALUES ($1, $2, $3, $4)
       RETURNING id, owner_id AS "ownerId", name, description, visibility,
                 created_at AS "createdAt", updated_at AS "updatedAt"`,
      [ownerId, name, description || null, visibility],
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
