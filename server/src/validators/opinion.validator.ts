import { z } from "zod";
import { selectedLocationSchema } from "./location.validator";

export const createOpinionSchema = z
  .object({
    content: z
      .object({
        text: z
          .string()
          .trim()
          .min(1, "Opinion cannot be empty")
          .max(5000, "Opinion is too long"),
      })
      .strict(),

    location: selectedLocationSchema.nullish(),
  })
  .strict();

export const opinionFeedSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().min(1).max(500).regex(/^[A-Za-z0-9_-]+$/).optional(),
});

export type CreateOpinionInput = z.infer<
  typeof createOpinionSchema
>;

export type OpinionFeedInput = z.infer<
  typeof opinionFeedSchema
>;
