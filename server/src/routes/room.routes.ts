import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { createRoomController, getRoomsByLocationController } from "../controllers/room.controller";

const router = Router();
router.get("/", requireAuth, getRoomsByLocationController);
router.post("/", requireAuth, createRoomController);

export default router;
