ALTER TABLE orders ADD COLUMN paid_amount INTEGER NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS payments(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  provider TEXT NOT NULL,
  ref TEXT NOT NULL UNIQUE,
  amount INTEGER NOT NULL CHECK(amount>0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','paid')),
  created_at INTEGER NOT NULL,
  paid_at INTEGER,
  ext TEXT
);
CREATE INDEX IF NOT EXISTS payments_order ON payments(order_id);
CREATE TABLE IF NOT EXISTS refunds(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL CHECK(amount>0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done')),
  reason TEXT,
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
