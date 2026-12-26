import { z } from "zod";
import { selectedLocationSchema } from "./location.validator";
import { opinionFeedSchema } from "./opinion.validator";

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Room name is required."),
  description: z.string().trim().optional(),
  location: selectedLocationSchema,
  visibility: z.enum(["private", "public"]).default("private"),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;

export const roomAccessParamsSchema = z.object({ roomId: z.uuid() });

const roomCursor = z.object({ createdAt: z.iso.datetime(), id: z.uuid() });

export const roomFeedSchema = opinionFeedSchema.extend({
  osmType: selectedLocationSchema.shape.osmType,
  osmId: selectedLocationSchema.shape.osmId,
  cursor: opinionFeedSchema.shape.cursor.transform((value, ctx) => {
    if (!value) return undefined;
    try {
      return roomCursor.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid room cursor." });
      return z.NEVER;
    }
  }),
});

export type RoomFeedInput = z.infer<typeof roomFeedSchema>;

const userId = z.string().regex(/^[0-9a-f]{24}$/);
export const reviewRequestParamsSchema = roomAccessParamsSchema.extend({ requesterId: userId });
export const reviewRequestBodySchema = z.object({ decision: z.enum(["accept", "reject"]) });
const accessRequestCursor = z.object({ roomId: z.uuid(), requesterId: userId });

export const accessRequestListSchema = opinionFeedSchema.extend({
  userId,
  roomId: z.uuid().optional(),
  cursor: opinionFeedSchema.shape.cursor.transform((value, ctx) => {
    if (!value) return undefined;
    try {
      return accessRequestCursor.parse(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid access request cursor." });
      return z.NEVER;
    }
  }),
});

export type AccessRequestListInput = z.infer<typeof accessRequestListSchema>;
