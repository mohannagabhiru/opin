CREATE EXTENSION IF NOT EXISTS postgis;

-- Photon abbreviations and full OSM names identify the same objects.
UPDATE locations
SET osm_type = CASE lower(osm_type)
  WHEN 'n' THEN 'node' WHEN 'w' THEN 'way' WHEN 'r' THEN 'relation'
  ELSE lower(osm_type)
END
WHERE osm_type NOT IN ('node', 'way', 'relation');

ALTER TABLE locations
  ADD CHECK (osm_type IN ('node', 'way', 'relation')),
  ADD COLUMN coordinates geometry(Point, 4326) GENERATED ALWAYS AS (
    ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)
  ) STORED,
  ADD COLUMN bounding_box geometry(Geometry, 4326) GENERATED ALWAYS AS (
    CASE
      WHEN bounding_box_west IS NULL THEN NULL
      WHEN bounding_box_west <= bounding_box_east THEN
        ST_Envelope(ST_MakeEnvelope(bounding_box_west, bounding_box_south,
                                    bounding_box_east, bounding_box_north, 4326))
      ELSE
        -- Split extents that cross the antimeridian at +/-180 degrees.
        ST_Collect(
          ST_Envelope(ST_MakeEnvelope(bounding_box_west, bounding_box_south, 180, bounding_box_north, 4326)),
          ST_Envelope(ST_MakeEnvelope(-180, bounding_box_south, bounding_box_east, bounding_box_north, 4326))
        )
    END
  ) STORED;
