import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { createRoomController } from "../controllers/room.controller";

const router = Router();
router.post("/", requireAuth, createRoomController);

export default router;
