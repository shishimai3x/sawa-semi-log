-- 澤ゼミ活動ログ — D1 スキーマ（SPEC.md 5章）
PRAGMA foreign_keys = ON;

-- 代
CREATE TABLE IF NOT EXISTS cohorts (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  start_date  TEXT,
  end_date    TEXT,
  is_current  INTEGER NOT NULL DEFAULT 0
);

-- ゼミ生
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,
  email      TEXT NOT NULL UNIQUE,
  name       TEXT NOT NULL,
  role       TEXT NOT NULL DEFAULT 'member',   -- member | editor | admin
  cohort_id  TEXT REFERENCES cohorts(id),
  is_active  INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);

-- マジックリンクの使い捨てトークン
CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash TEXT PRIMARY KEY,
  email      TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT
);

-- 活動ログ（親）
CREATE TABLE IF NOT EXISTS activities (
  id         TEXT PRIMARY KEY,
  date       TEXT NOT NULL,
  title      TEXT NOT NULL,
  place      TEXT,
  summary    TEXT NOT NULL,
  body       TEXT,
  kind       TEXT NOT NULL DEFAULT 'regular',  -- regular | event | visit | field | other
  visibility TEXT NOT NULL DEFAULT 'internal', -- internal | public
  cohort_id  TEXT REFERENCES cohorts(id),
  created_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(date DESC);

-- 振り返り（公開不可。visibility カラムを持たないことで構造的に担保する）
CREATE TABLE IF NOT EXISTS reflections (
  id          TEXT PRIMARY KEY,
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id),
  body        TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  UNIQUE(activity_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_reflections_activity ON reflections(activity_id);

-- 写真。ファイルは持たず、Google Drive / Googleフォト等のリンクを置く。
-- consent_checked は「写り込みを確認した」という記録。リンク先の公開範囲は
-- このアプリから制御できないため、実際の公開可否はリンク先の共有設定で決まる。
CREATE TABLE IF NOT EXISTS photos (
  id              TEXT PRIMARY KEY,
  activity_id     TEXT REFERENCES activities(id) ON DELETE CASCADE,
  url             TEXT NOT NULL,
  label           TEXT,
  visibility      TEXT NOT NULL DEFAULT 'internal',
  consent_checked INTEGER NOT NULL DEFAULT 0,
  added_by        TEXT NOT NULL REFERENCES users(id),
  created_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_photos_activity ON photos(activity_id);

-- 澤さんからの学び（引用カード）
CREATE TABLE IF NOT EXISTS learnings (
  id           TEXT PRIMARY KEY,
  activity_id  TEXT REFERENCES activities(id) ON DELETE CASCADE,
  quote        TEXT NOT NULL,
  context      TEXT,
  speaker_kind TEXT NOT NULL DEFAULT 'sawa',  -- sawa | guest | member
  speaker_name TEXT,
  visibility   TEXT NOT NULL DEFAULT 'internal',
  created_by   TEXT NOT NULL REFERENCES users(id),
  created_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_learnings_activity ON learnings(activity_id);
CREATE INDEX IF NOT EXISTS idx_learnings_date ON learnings(created_at DESC);

-- 来訪者マスタ（人）／来訪履歴（人×回）
CREATE TABLE IF NOT EXISTS visitors (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  org          TEXT,
  title        TEXT,
  note         TEXT,
  name_public  INTEGER NOT NULL DEFAULT 0,
  org_public   INTEGER NOT NULL DEFAULT 0,
  title_public INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS visits (
  id          TEXT PRIMARY KEY,
  visitor_id  TEXT NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  activity_id TEXT NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  purpose     TEXT,
  created_at  TEXT NOT NULL,
  UNIQUE(visitor_id, activity_id)
);

-- ゼミ開催予定日。カレンダーで「記録の抜け」を出すために使う
CREATE TABLE IF NOT EXISTS schedule (
  date       TEXT PRIMARY KEY,
  label      TEXT,
  cohort_id  TEXT REFERENCES cohorts(id),
  created_at TEXT NOT NULL
);
