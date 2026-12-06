ALTER TABLE opinions
  ADD COLUMN location_id uuid REFERENCES locations(id),
  ALTER COLUMN display_name DROP NOT NULL,
  ALTER COLUMN normalized_name DROP NOT NULL,
  ALTER COLUMN osm_type DROP NOT NULL,
  ALTER COLUMN osm_id DROP NOT NULL,
  ALTER COLUMN longitude DROP NOT NULL,
  ALTER COLUMN latitude DROP NOT NULL,
  ALTER COLUMN display_name TYPE text,
  ALTER COLUMN normalized_name TYPE text,
  ALTER COLUMN region TYPE text,
  ALTER COLUMN city TYPE text;

CREATE INDEX opinions_location ON opinions (location_id) WHERE location_id IS NOT NULL;
