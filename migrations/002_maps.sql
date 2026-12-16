-- Phase 3 (maps). Additive: safe to run once on an existing Phase 1/2 database.
ALTER TABLE orders ADD COLUMN pickup_lat REAL;
ALTER TABLE orders ADD COLUMN pickup_lng REAL;
ALTER TABLE orders ADD COLUMN drop_lat REAL;
ALTER TABLE orders ADD COLUMN drop_lng REAL;
CREATE TABLE IF NOT EXISTS locations(
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  acc REAL,
  updated_at INTEGER NOT NULL
);
