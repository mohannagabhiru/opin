CREATE TABLE locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  osm_id bigint NOT NULL,
  osm_type text NOT NULL,
  osm_key text,
  osm_value text,
  type text,
  name text NOT NULL CHECK (length(trim(name)) > 0),
  locality text,
  district text,
  city text,
  county text,
  state text,
  country text,
  country_code varchar(2),
  postcode text,
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  bounding_box_west double precision CHECK (bounding_box_west BETWEEN -180 AND 180),
  bounding_box_south double precision CHECK (bounding_box_south BETWEEN -90 AND 90),
  bounding_box_east double precision CHECK (bounding_box_east BETWEEN -180 AND 180),
  bounding_box_north double precision CHECK (bounding_box_north BETWEEN -90 AND 90),
  parent_id uuid REFERENCES locations(id),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now(),
  UNIQUE (osm_type, osm_id),
  CHECK (num_nonnulls(bounding_box_west, bounding_box_south, bounding_box_east, bounding_box_north) IN (0, 4)),
  CHECK (bounding_box_south <= bounding_box_north)
);

CREATE INDEX locations_parent ON locations (parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX locations_country_postcode ON locations (country_code, postcode);
