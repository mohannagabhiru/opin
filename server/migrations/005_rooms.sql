CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id text COLLATE "C" NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (name ~ '[^[:space:]]'),
  description text,
  visibility text NOT NULL CHECK (visibility IN ('public', 'private')),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  updated_at timestamptz(3) NOT NULL DEFAULT now()
);

CREATE INDEX rooms_owner ON rooms (owner_id);
