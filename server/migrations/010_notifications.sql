CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id text COLLATE "C" NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('room_access_approved')),
  created_at timestamptz(3) NOT NULL DEFAULT now(),
  read_at timestamptz(3)
);

CREATE INDEX notifications_recipient_created ON notifications (recipient_id, created_at DESC, id DESC);
CREATE INDEX notifications_room ON notifications (room_id);
