CREATE TABLE room_members (
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id text COLLATE "C" NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'banned')),
  requested_at timestamptz(3) NOT NULL DEFAULT now(),
  joined_at timestamptz(3),
  reviewed_at timestamptz(3),
  reviewed_by text COLLATE "C" REFERENCES users(id) ON DELETE SET NULL,
  PRIMARY KEY (room_id, user_id),
  CHECK (role = 'member' OR status = 'approved'),
  CHECK (reviewed_by IS NULL OR reviewed_at IS NOT NULL),
  CHECK (joined_at >= requested_at),
  CHECK (reviewed_at >= requested_at),
  CHECK (
    (status = 'pending' AND joined_at IS NULL AND reviewed_at IS NULL) OR
    (status = 'approved' AND joined_at IS NOT NULL AND (reviewed_at IS NULL OR reviewed_at <= joined_at)) OR
    (status = 'rejected' AND joined_at IS NULL AND reviewed_at IS NOT NULL) OR
    (status = 'banned' AND reviewed_at IS NOT NULL AND (joined_at IS NULL OR joined_at <= reviewed_at))
  )
);

CREATE INDEX room_members_user ON room_members (user_id);
