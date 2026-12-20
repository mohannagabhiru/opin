import { z } from "zod";
import { selectedLocationSchema } from "./location.validator";

export const createRoomSchema = z.object({
  name: z.string().trim().min(1, "Room name is required."),
  description: z.string().trim().optional(),
  location: selectedLocationSchema.optional(),
  visibility: z.enum(["private", "public"]).default("private"),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
