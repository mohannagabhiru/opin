ALTER TABLE room_members
  ADD COLUMN status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'pending', 'rejected', 'removed', 'blocked'));
