CREATE TABLE users (
  id text COLLATE "C" PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  username text NOT NULL CHECK (length(trim(username)) > 0),
  email text NOT NULL UNIQUE CHECK (email = lower(trim(email)) AND email <> ''),
  password_hash text NOT NULL,
  active_session_id text,
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE TABLE opinions (
  id text COLLATE "C" PRIMARY KEY CHECK (id ~ '^[0-9a-f]{24}$'),
  author_id text COLLATE "C" NOT NULL REFERENCES users(id),
  content_text varchar(5000) NOT NULL CHECK (length(trim(content_text)) > 0),
  display_name varchar(300) NOT NULL,
  normalized_name varchar(300) NOT NULL,
  country_code varchar(2),
  region varchar(150),
  city varchar(150),
  osm_type varchar(20) NOT NULL,
  osm_id varchar(40) NOT NULL,
  longitude double precision NOT NULL CHECK (longitude BETWEEN -180 AND 180),
  latitude double precision NOT NULL CHECK (latitude BETWEEN -90 AND 90),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden', 'deleted')),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX opinions_public_feed ON opinions (created_at DESC, id DESC)
  WHERE status = 'published';
CREATE INDEX opinions_author_feed ON opinions (author_id, created_at DESC, id DESC)
  WHERE status = 'published';
