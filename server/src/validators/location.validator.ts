
import { z } from "zod";
import { normalizeOsmType } from "../utils/osm";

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

const longitude = z.number().min(-180).max(180);
const latitude = z.number().min(-90).max(90);
const optionalText = z.string().trim().min(1).nullish();
const osmId = z.union([z.int().positive(), z.string().regex(/^\d{1,19}$/)])
  .transform(value => BigInt(value))
  .refine(value => value > 0n && value <= 9223372036854775807n, "Invalid OSM ID")
  .transform(String);

export const selectedLocationSchema = z.object({
  osmId,
  osmType: z.string().transform(normalizeOsmType).pipe(z.string()),
  name: optionalText,
  displayName: optionalText,
  latitude,
  longitude,
  boundingBox: z.object({
    west: longitude,
    south: latitude,
    east: longitude,
    north: latitude,
  }).refine(box => box.south <= box.north, "Invalid bounding box latitude order").nullish(),
  osmKey: optionalText,
  osmValue: optionalText,
  type: optionalText,
  locality: optionalText,
  district: optionalText,
  city: optionalText,
  county: optionalText,
  state: optionalText,
  region: optionalText,
  country: optionalText,
  countryCode: z.string().trim().regex(/^[a-z]{2}$/i).toUpperCase().nullish(),
  postcode: optionalText,
}).refine(value => value.name || value.displayName, "A location name is required");
