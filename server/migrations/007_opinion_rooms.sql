ALTER TABLE opinions
  ADD COLUMN room_id uuid REFERENCES rooms(id) ON DELETE RESTRICT;

CREATE INDEX rooms_public_discovery ON rooms (created_at DESC, id DESC)
  WHERE visibility = 'public';

DROP INDEX rooms_owner;
CREATE INDEX rooms_owner ON rooms (owner_id, created_at DESC, id DESC);

CREATE INDEX opinions_room_feed ON opinions (room_id, status, created_at DESC, id DESC)
  WHERE room_id IS NOT NULL;

DROP INDEX opinions_public_feed;
CREATE INDEX opinions_public_feed ON opinions (created_at DESC, id DESC)
  WHERE status = 'published' AND room_id IS NULL;
