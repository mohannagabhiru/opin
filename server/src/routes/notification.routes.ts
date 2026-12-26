import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { listNotificationsController, markNotificationReadController } from "../controllers/notification.controller";

const router = Router();
router.get("/", requireAuth, listNotificationsController);
router.patch("/:notificationId/read", requireAuth, markNotificationReadController);
export default router;
