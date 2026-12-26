import type { Response } from "express";
import type { AuthenticatedRequest } from "../middleware/auth.middleware";
import { listNotifications, markNotificationRead } from "../services/notification.service";
import { notificationListSchema, notificationParamsSchema } from "../validators/notification.validator";

export async function listNotificationsController(req: AuthenticatedRequest, res: Response) {
  const query = notificationListSchema.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ message: "Invalid pagination parameters." });
    return;
  }
  try {
    res.status(200).json(await listNotifications({ ...query.data, recipientId: req.userId! }));
  } catch {
    res.status(500).json({ message: "Unable to load notifications." });
  }
}

export async function markNotificationReadController(req: AuthenticatedRequest, res: Response) {
  const params = notificationParamsSchema.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ message: "Invalid notification ID." });
    return;
  }
  try {
    const notification = await markNotificationRead(req.userId!, params.data.notificationId);
    if (!notification) {
      res.status(404).json({ message: "Notification not found." });
      return;
    }
    res.status(200).json(notification);
  } catch {
    res.status(500).json({ message: "Unable to mark notification as read." });
  }
}
