import type { PoolClient } from "pg";
import { pool } from "../config/database";
import { selectedLocationSchema } from "../validators/location.validator";

// A caller can include the selection in its own transaction by passing its client.
export async function upsertSelectedLocation(
  input: unknown,
  database: Pick<PoolClient, "query"> = pool,
): Promise<string> {
  const location = selectedLocationSchema.parse(input);
  const box = location.boundingBox;

  const result = await database.query<{ id: string }>(`
    INSERT INTO locations AS stored (
      osm_type, osm_id, name, longitude, latitude,
      bounding_box_west, bounding_box_south, bounding_box_east, bounding_box_north,
      osm_key, osm_value, type, locality, district, city, county, state, country, country_code, postcode
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9,
      $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20
    )
    ON CONFLICT (osm_type, osm_id) DO UPDATE SET
      name = COALESCE($21, stored.name),
      longitude = EXCLUDED.longitude,
      latitude = EXCLUDED.latitude,
      bounding_box_west = COALESCE(EXCLUDED.bounding_box_west, stored.bounding_box_west),
      bounding_box_south = COALESCE(EXCLUDED.bounding_box_south, stored.bounding_box_south),
      bounding_box_east = COALESCE(EXCLUDED.bounding_box_east, stored.bounding_box_east),
      bounding_box_north = COALESCE(EXCLUDED.bounding_box_north, stored.bounding_box_north),
      osm_key = COALESCE(EXCLUDED.osm_key, stored.osm_key),
      osm_value = COALESCE(EXCLUDED.osm_value, stored.osm_value),
      type = COALESCE(EXCLUDED.type, stored.type),
      locality = COALESCE(EXCLUDED.locality, stored.locality),
      district = COALESCE(EXCLUDED.district, stored.district),
      city = COALESCE(EXCLUDED.city, stored.city),
      county = COALESCE(EXCLUDED.county, stored.county),
      state = COALESCE(EXCLUDED.state, stored.state),
      country = COALESCE(EXCLUDED.country, stored.country),
      country_code = COALESCE(EXCLUDED.country_code, stored.country_code),
      postcode = COALESCE(EXCLUDED.postcode, stored.postcode),
      updated_at = now()
    RETURNING id
  `, [
    location.osmType, location.osmId, location.name ?? location.displayName,
    location.longitude, location.latitude, box?.west, box?.south, box?.east, box?.north,
    location.osmKey, location.osmValue, location.type, location.locality, location.district,
    location.city, location.county, location.state ?? location.region, location.country,
    location.countryCode, location.postcode, location.name,
  ]);

  const row = result.rows[0];
  if (!row) throw new Error("Location upsert returned no ID");
  return row.id;
}
