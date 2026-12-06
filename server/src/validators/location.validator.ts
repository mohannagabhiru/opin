
import { z } from "zod";

const query = z
    .string()
    .trim()
    .min(3, "Enter at least 3 characters")
    .max(150, "Location query is too long");

export const locationSearchSchema = z.object({
  q: query.optional(),
  query: query.optional(),
  countryCode: z.string().trim().regex(/^[a-z]{2}$/i).toUpperCase().default("IN"),
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(20)).prefault("5"),
}).transform((input, ctx) => {
  const term = input.query ?? input.q;
  if (!term || (input.q && input.query && input.q !== input.query)) {
    ctx.addIssue({ code: "custom", message: "Provide a single location search query." });
    return z.NEVER;
  }
  return { query: term, countryCode: input.countryCode, limit: input.limit };
});

export type LocationSearchInput = z.infer<
  typeof locationSearchSchema
>;
