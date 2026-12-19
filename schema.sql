CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  city VARCHAR(100),
  area VARCHAR(100),
  backup_setup VARCHAR(30) NOT NULL DEFAULT 'none'
    CHECK (backup_setup IN ('inverter','solar','power bank','generator','none')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id SERIAL PRIMARY KEY,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  area VARCHAR(100) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('Power On','Outage','Low Voltage')),
  notes TEXT,
  est_duration VARCHAR(60),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS confirmations (
  report_id INT REFERENCES reports(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY (report_id, user_id)
);

CREATE TABLE IF NOT EXISTS tips (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) UNIQUE NOT NULL,
  category VARCHAR(50) NOT NULL,
  content TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  tip_id INT REFERENCES tips(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, tip_id)
);

CREATE TABLE IF NOT EXISTS advisories (
  id SERIAL PRIMARY KEY,
  title VARCHAR(150) NOT NULL,
  body TEXT NOT NULL,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_area ON reports (area);
CREATE INDEX IF NOT EXISTS idx_reports_created ON reports (created_at DESC);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolved BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS follows (
  user_id INT REFERENCES users(id) ON DELETE CASCADE,
  area VARCHAR(100) NOT NULL,
  PRIMARY KEY (user_id, area)
);

CREATE TABLE IF NOT EXISTS comments (
  id SERIAL PRIMARY KEY,
  report_id INT NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  user_id INT REFERENCES users(id) ON DELETE SET NULL,
  body VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);