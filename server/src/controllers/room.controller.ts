import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";
import { createRoom, getRoomsByLocation } from "../services/room.service";
import { createRoomSchema, roomFeedSchema } from "../validators/room.validator";

export async function getRoomsByLocationController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }
  const parsed = roomFeedSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: { code: "INVALID_ROOM_QUERY", message: "Invalid location or pagination parameters." } });
    return;
  }
  try {
    res.json(await getRoomsByLocation(parsed.data));
  } catch {
    res.status(500).json({ error: { code: "ROOM_FETCH_FAILED", message: "Unable to load rooms." } });
  }
}

export async function createRoomController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: "INVALID_ROOM", message: parsed.error.issues[0]?.message } });
    return;
  }

  try {
    const room = await createRoom({ ...parsed.data, ownerId: req.userId });
    res.status(201).json({ room });
  } catch {
    res.status(500).json({ error: { code: "ROOM_CREATION_FAILED", message: "Unable to create room." } });
  }
}
