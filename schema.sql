-- Hatly Now — Phase 1 schema (Cloudflare D1 / SQLite). Safe to run more than once.
CREATE TABLE IF NOT EXISTS users(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  courier_status TEXT NOT NULL DEFAULT 'none' CHECK(courier_status IN ('none','pending','approved','rejected')),
  vehicle TEXT,
  national_id_hash TEXT, national_id_last4 TEXT, reject_reason TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS otps(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  ip TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS otps_phone ON otps(phone, created_at);
CREATE INDEX IF NOT EXISTS otps_ip ON otps(ip, created_at);
CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS orders(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL REFERENCES users(id),
  type TEXT NOT NULL CHECK(type IN ('free','errand','food','store')),
  title TEXT NOT NULL,
  pickup TEXT NOT NULL,
  dropoff TEXT NOT NULL,
  km REAL NOT NULL,
  est_value INTEGER NOT NULL DEFAULT 0,
  pay TEXT NOT NULL CHECK(pay IN ('cash','online')),
  status TEXT NOT NULL CHECK(status IN ('bidding','nooffers','matching','assigned','buying','ontheway','delivered','cancelled')),
  floor INTEGER NOT NULL,
  guide INTEGER NOT NULL,
  price INTEGER,
  courier_id INTEGER REFERENCES users(id),
  eta INTEGER,
  bid_ends INTEGER,
  instant INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0,
  purchased INTEGER NOT NULL DEFAULT 0,
  item_cost INTEGER,
  diff_old INTEGER,
  diff_cost INTEGER,
  diff_status TEXT CHECK(diff_status IN ('pending','approved','rejected')),
  cancelled_comp INTEGER,
  rec_item INTEGER, rec_fee INTEGER, rec_comm INTEGER, rec_net INTEGER, rec_reimb INTEGER, comm_on TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  assigned_at INTEGER,
  delivered_at INTEGER,
  pickup_lat REAL, pickup_lng REAL, drop_lat REAL, drop_lng REAL,
  paid_amount INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS orders_customer ON orders(customer_id, updated_at);
CREATE INDEX IF NOT EXISTS orders_courier ON orders(courier_id, updated_at);
CREATE INDEX IF NOT EXISTS orders_status ON orders(status, bid_ends);
CREATE TABLE IF NOT EXISTS bids(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  courier_id INTEGER NOT NULL REFERENCES users(id),
  price INTEGER NOT NULL,
  eta INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE(order_id, courier_id)
);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  sender_id INTEGER REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('text','sys')),
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_order ON messages(order_id, id);
CREATE TABLE IF NOT EXISTS photos(
  order_id INTEGER NOT NULL REFERENCES orders(id),
  kind TEXT NOT NULL CHECK(kind IN ('receipt','item')),
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(order_id, kind)
);
-- Every money movement is an immutable ledger row; balances are SUMs, never stored.
CREATE TABLE IF NOT EXISTS ledger(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,            -- earning | reimb | commission | cancel_comp | owed | withdraw | settle
  bucket TEXT NOT NULL CHECK(bucket IN ('withdrawable','dues','owed')),
  amount INTEGER NOT NULL,
  ref TEXT NOT NULL,             -- o<orderId> or r<requestId>: makes each movement happen once
  note TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(user_id, kind, ref)
);
CREATE INDEX IF NOT EXISTS ledger_user ON ledger(user_id, bucket);
CREATE TABLE IF NOT EXISTS requests(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('withdraw','settle')),
  amount INTEGER NOT NULL CHECK(amount>0),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','done','rejected')),
  created_at INTEGER NOT NULL,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS requests_status ON requests(status, kind);
-- Phase 3: latest known position of a courier (one row per courier, no history; purged after 24h).
CREATE TABLE IF NOT EXISTS locations(
  user_id INTEGER PRIMARY KEY REFERENCES users(id),
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  acc REAL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS push_subs(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id), endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS push_user ON push_subs(user_id);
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
CREATE UNIQUE INDEX IF NOT EXISTS users_nid ON users(national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS kyc_docs(
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('id_front','id_back','selfie','license')),
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,kind)
);
CREATE TABLE IF NOT EXISTS ratings(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL REFERENCES orders(id),
  rater_id INTEGER NOT NULL REFERENCES users(id),
  ratee_id INTEGER NOT NULL REFERENCES users(id),
  role TEXT NOT NULL CHECK(role IN ('courier','customer')),
  stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  comment TEXT,
  created_at INTEGER NOT NULL,
  UNIQUE(order_id,rater_id)
);
CREATE INDEX IF NOT EXISTS ratings_ratee ON ratings(ratee_id,role);
