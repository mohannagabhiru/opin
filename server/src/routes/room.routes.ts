import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { createRoomController, getRoomsByLocationController, listPendingRoomRequestsController, requestRoomAccessController, reviewRoomAccessController } from "../controllers/room.controller";

const router = Router();
router.get("/", requireAuth, getRoomsByLocationController);
router.get("/access-requests", requireAuth, listPendingRoomRequestsController);
router.post("/", requireAuth, createRoomController);
router.post("/:roomId/access-requests", requireAuth, requestRoomAccessController);
router.patch("/:roomId/access-requests/:requesterId", requireAuth, reviewRoomAccessController);

export default router;
