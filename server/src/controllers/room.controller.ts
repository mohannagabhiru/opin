import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";
import { createRoom, getRoomsByLocation } from "../services/room.service";
import { createRoomSchema, roomFeedSchema } from "../validators/room.validator";

export async function getRoomsByLocationController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const query = roomFeedSchema.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({
      error: {
        code: "INVALID_ROOM_QUERY",
        message: "Invalid location or pagination parameters.",
      },
    });
    return;
  }

  try {
    const page = await getRoomsByLocation(query.data);
    res.status(200).json(page);
  } catch {
    res.status(500).json({
      error: { code: "ROOM_FETCH_FAILED", message: "Unable to load rooms." },
    });
  }
}

export async function createRoomController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const body = createRoomSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({
      error: { code: "INVALID_ROOM", message: body.error.issues[0]?.message },
    });
    return;
  }

  try {
    const room = await createRoom({ ...body.data, ownerId: req.userId });
    res.status(201).json({ room });
  } catch {
    res.status(500).json({
      error: { code: "ROOM_CREATION_FAILED", message: "Unable to create room." },
    });
  }
}
