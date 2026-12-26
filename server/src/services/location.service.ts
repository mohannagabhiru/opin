import { pool } from "../config/database";
import type { GeocodedLocation } from "./geocoding";
import { PhotonGeocodingService } from "./photon.service";
import type { LocationSearchInput } from "../validators/location.validator";
import { normalizeOsmType } from "../utils/osm";
import { selectedLocationSchema } from "../validators/location.validator";

type SearchCandidate = Pick<GeocodedLocation,
  "name" | "osmType" | "osmId" | "type" | "osmKey" | "osmValue" |
  "latitude" | "longitude" | "countryCode" | "city" | "state" | "country"
>;

export interface LocationSearchResult {
  displayName: string;
  latitude: number;
  longitude: number;
  countryCode: string;
  region?: string;
  city?: string;
  osmType: string;
  osmId: string;
  attribution: string;
}

const photon = new PhotonGeocodingService();
const geographicTypes = [
  "country", "state", "region", "province", "county", "district", "municipality",
  "city", "town", "village", "hamlet", "suburb", "borough", "quarter",
  "neighbourhood", "neighborhood", "locality",
];

function isGeographic(candidate: SearchCandidate): boolean {
  const key = candidate.osmKey?.toLowerCase();
  const value = candidate.osmValue?.toLowerCase() ?? "";
  return geographicTypes.includes(candidate.type?.toLowerCase() ?? "")
    || (key === "place" && geographicTypes.includes(value))
    || (key === "boundary" && value === "administrative");
}

export async function resolveCurrentPlace(coordinates: { latitude: number; longitude: number }) {
  const place = await photon.reverse(coordinates);
  const area = place?.city ?? place?.locality ?? place?.district ?? place?.county;
  const label = [area, place?.state].filter(Boolean).join(", ") || place?.country || null;
  const name = area ?? place?.state ?? place?.country;
  if (!place || !name || !place.countryCode) return { label, location: null };

  // A reverse result can identify a building inside the city shown in the header.
  // Save only a geographic feature matching the displayed area.
  function matchesArea(candidate: SearchCandidate) {
    return isGeographic(candidate) && candidate.name === name
      && candidate.countryCode === place?.countryCode
      && (!place?.state || candidate.state === place.state || candidate.name === place.state);
  }
  let match = matchesArea(place) ? place : undefined;
  if (!match) {
    try {
      const candidates = await photon.forward(label ?? name, { countryCode: place.countryCode, limit: 5 });
      const matches = candidates.filter(matchesArea);
      if (matches.length === 1) match = matches[0];
    } catch {
      return { label, location: null };
    }
  }
  const selected = selectedLocationSchema.safeParse(match && {
    ...match, displayName: label,
  });
  return { label, location: selected.success ? selected.data : null };
}

export async function findNearbyPlace(position: { latitude: number; longitude: number; accuracy: number }) {
  const candidates = await photon.nearbySettlements(position);
  for (const candidate of candidates) {
    if (!candidate.name || !isGeographic(candidate)) continue;
    const result = selectedLocationSchema.safeParse(candidate);
    if (result.success) return result.data;
  }
  return null;
}

async function searchStoredLocations({ query, countryCode, limit }: LocationSearchInput) {
  // Treat SQL pattern characters as literal parts of the user's search.
  const literal = query.replace(/[!%_]/g, "!$&");
  const result = await pool.query<SearchCandidate>(`
    SELECT name, osm_type AS "osmType", osm_id::text AS "osmId",
           type, osm_key AS "osmKey", osm_value AS "osmValue",
           latitude, longitude, country_code AS "countryCode", city, state, country
    FROM locations
    WHERE upper(country_code) = $1 AND name ILIKE $2 ESCAPE '!'
      AND (lower(type) = ANY($3) OR
           (lower(osm_key) = 'place' AND lower(osm_value) = ANY($3)) OR
           (lower(osm_key) = 'boundary' AND lower(osm_value) = 'administrative'))
    ORDER BY lower(name) = lower($4) DESC, length(name), name, id
    LIMIT $5
  `, [countryCode, "%" + literal + "%", geographicTypes, query, limit]);
  return result.rows;
}

export async function searchLocations(input: LocationSearchInput): Promise<LocationSearchResult[]> {
  const results = new Map<string, LocationSearchResult>();

  function addCandidates(candidates: SearchCandidate[]) {
    for (const candidate of candidates) {
      const osmType = normalizeOsmType(candidate.osmType);
      if (!candidate.name || !osmType || !candidate.osmId || !isGeographic(candidate)) continue;
      if (candidate.countryCode?.toUpperCase() !== input.countryCode) continue;

      const key = osmType + ":" + candidate.osmId;
      if (results.has(key)) continue;

      const parts = [candidate.name, candidate.city, candidate.state, candidate.country].filter(Boolean);
      results.set(key, {
        displayName: [...new Set(parts)].join(", "),
        latitude: candidate.latitude,
        longitude: candidate.longitude,
        countryCode: input.countryCode,
        ...(candidate.state && { region: candidate.state }),
        ...(candidate.city && { city: candidate.city }),
        osmType,
        osmId: candidate.osmId,
        attribution: "© OpenStreetMap contributors",
      });
      if (results.size === input.limit) break;
    }
  }

  addCandidates(await searchStoredLocations(input));
  if (results.size < input.limit) {
    try {
      const candidates = await photon.forward(input.query, {
        countryCode: input.countryCode,
        limit: input.limit,
      });
      addCandidates(candidates);
    } catch (error) {
      if (!results.size) throw error;
    }
  }
  return [...results.values()];
}
