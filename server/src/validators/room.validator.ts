import { z } from "zod";
import { selectedLocationSchema } from "./location.validator";
import { opinionFeedSchema } from "./opinion.validator";

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Room name is required."),
  description: z.string().trim().optional(),
  location: selectedLocationSchema.optional(),
  visibility: z.enum(["private", "public"]).default("private"),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;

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
