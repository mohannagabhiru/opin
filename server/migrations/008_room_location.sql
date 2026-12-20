ALTER TABLE rooms
  ADD COLUMN location_id uuid REFERENCES locations(id) ON DELETE SET NULL;
