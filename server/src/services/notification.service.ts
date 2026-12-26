import { pool } from "../config/database";
import type { z } from "zod";
import type { notificationListSchema } from "../validators/notification.validator";

export async function listNotifications({ recipientId, cursor, limit }:
  z.infer<typeof notificationListSchema> & { recipientId: string }) {
  const result = await pool.query(
    `SELECT n.id, n.type, n.room_id AS "roomId", r.name AS "roomName",
            n.created_at AS "createdAt", n.read_at AS "readAt"
     FROM notifications n JOIN rooms r ON r.id = n.room_id
     WHERE n.recipient_id = $1 AND ($2::timestamptz IS NULL OR (n.created_at, n.id) < ($2, $3::uuid))
     ORDER BY n.created_at DESC, n.id DESC LIMIT $4`,
    [recipientId, cursor?.createdAt ?? null, cursor?.id ?? null, limit + 1],
  );
  const items = result.rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor = result.rows.length > limit && last
    ? Buffer.from(JSON.stringify({ createdAt: last.createdAt, id: last.id })).toString("base64url")
    : null;
  return { items, nextCursor };
}

export async function markNotificationRead(recipientId: string, notificationId: string) {
  const result = await pool.query(
    `UPDATE notifications SET read_at = COALESCE(read_at, now())
     WHERE recipient_id = $1 AND id = $2 RETURNING id, read_at AS "readAt"`,
    [recipientId, notificationId],
  );
  return result.rows[0];
}
