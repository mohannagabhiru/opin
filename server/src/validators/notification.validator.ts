import { z } from "zod";
import { roomFeedSchema } from "./room.validator";

export const notificationListSchema = roomFeedSchema.pick({ limit: true, cursor: true });
export const notificationParamsSchema = z.object({ notificationId: z.uuid() });
