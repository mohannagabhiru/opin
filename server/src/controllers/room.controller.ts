import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";
import { createRoom, getRoomsByLocation, listPendingRoomRequests, requestRoomAccess, reviewRoomAccess } from "../services/room.service";
import { accessRequestListSchema, createRoomSchema, reviewRequestBodySchema, reviewRequestParamsSchema, roomAccessParamsSchema, roomFeedSchema } from "../validators/room.validator";

export async function reviewRoomAccessController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }
  const params = reviewRequestParamsSchema.safeParse(req.params);
  const body = reviewRequestBodySchema.safeParse(req.body);
  if (!params.success || !body.success) {
    res.status(400).json({ error: { code: "INVALID_ACCESS_DECISION", message: "Provide valid room and requester IDs and an accept or reject decision." } });
    return;
}
  try {
    const result = await reviewRoomAccess({ ...params.data, ...body.data, ownerId: req.userId });
    if (!result) {
      res.status(404).json({ error: { code: "PENDING_REQUEST_NOT_FOUND", message: "No pending request is available to review." } });
      return;
    }
    res.status(200).json({ ...params.data, status: result.status });
  } catch {
    res.status(500).json({ error: { code: "ACCESS_REVIEW_FAILED", message: "Unable to review access request." } });
  }
}

export async function listPendingRoomRequestsController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }
  const query = accessRequestListSchema.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: { code: "INVALID_ACCESS_REQUEST_QUERY", message: "Invalid owner, room or pagination parameters." } });
    return;
  }
  if (query.data.userId !== req.userId) {
    res.status(403).json({ error: { code: "FORBIDDEN", message: "You can only view requests for rooms you own." } });
    return;
  }
  try {
    const page = await listPendingRoomRequests({ ...query.data, userId: req.userId });
    res.status(200).json(page);
  } catch {
    res.status(500).json({ error: { code: "ACCESS_REQUEST_LIST_FAILED", message: "Unable to load access requests." } });
  }
}

export async function requestRoomAccessController(req: AuthenticatedRequest, res: Response) {
  if (!req.userId) {
    res.status(401).json({ message: "Authentication required" });
    return;
  }

  const params = roomAccessParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: { code: "INVALID_ROOM_ID", message: "Invalid room ID." } });
    return;
  }

  const { roomId } = params.data;
  try {
    const result = await requestRoomAccess({ roomId, userId: req.userId });
    switch (result) {
      case "roomNotFound":
        res.status(404).json({ error: { code: "ROOM_NOT_FOUND", message: "Room not found." } });
        return;
      case "blocked":
        res.status(403).json({ error: { code: "ROOM_ACCESS_BLOCKED", message: "Access to this room is blocked." } });
        return;
      case "alreadyMember":
        res.status(409).json({ error: { code: "ALREADY_MEMBER", message: "You already have access to this room." } });
        return;
      case "created":
      case "pending":
        res.status(result === "created" ? 201 : 200).json({ roomId, status: "pending" });
        return;
    }
  } catch {
    res.status(500).json({ error: { code: "ACCESS_REQUEST_FAILED", message: "Unable to request room access." } });
  }
}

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
    const page = await getRoomsByLocation({ ...query.data, userId: req.userId });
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
