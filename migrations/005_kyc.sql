ALTER TABLE users ADD COLUMN national_id_hash TEXT;
ALTER TABLE users ADD COLUMN national_id_last4 TEXT;
ALTER TABLE users ADD COLUMN reject_reason TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_nid ON users(national_id_hash) WHERE national_id_hash IS NOT NULL;
CREATE TABLE IF NOT EXISTS kyc_docs(
  user_id INTEGER NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK(kind IN ('id_front','id_back','selfie','license')),
  data TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,kind)
);
