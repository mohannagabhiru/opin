import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { createRoomController, getRoomsByLocationController, listPendingRoomRequestsController, requestRoomAccessController } from "../controllers/room.controller";

const router = Router();
router.get("/", requireAuth, getRoomsByLocationController);
router.get("/access-requests", requireAuth, listPendingRoomRequestsController);
router.post("/", requireAuth, createRoomController);
router.post("/:roomId/access-requests", requireAuth, requestRoomAccessController);

export default router;
