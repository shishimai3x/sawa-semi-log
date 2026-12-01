-- 澤ゼミ活動ログ — Postgres スキーマ（SPEC.md 5章）

CREATE TABLE IF NOT EXISTS cohorts (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  start_date date,
  end_date   date,
  is_current boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS users (
  id            text PRIMARY KEY,
  email         text NOT NULL UNIQUE,
  name          text NOT NULL,
  role          text NOT NULL DEFAULT 'member',   -- member | editor | admin
  cohort_id     text REFERENCES cohorts(id),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);

CREATE TABLE IF NOT EXISTS login_tokens (
  token_hash text PRIMARY KEY,
  email      text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

CREATE TABLE IF NOT EXISTS activities (
  id         text PRIMARY KEY,
  date       date NOT NULL,
  title      text NOT NULL,
  place      text,
  summary    text NOT NULL,
  body       text,
  kind       text NOT NULL DEFAULT 'regular',
  visibility text NOT NULL DEFAULT 'internal',    -- internal | public
  cohort_id  text REFERENCES cohorts(id),
  created_by text NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_activities_date ON activities(date DESC);

-- 振り返り。visibility カラムを持たないことで「公開できない」を構造で担保する（SPEC 5章）
CREATE TABLE IF NOT EXISTS reflections (
  id          text PRIMARY KEY,
  activity_id text NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  user_id     text NOT NULL REFERENCES users(id),
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (activity_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_reflections_activity ON reflections(activity_id);

-- 写真はファイルを持たず、Google Drive / Googleフォト等のリンクを置く。
-- consent_checked は「写り込みを確認した」という記録で、リンク先の公開範囲は
-- このアプリからは制御できない（SPEC 2章の注記）
CREATE TABLE IF NOT EXISTS photos (
  id              text PRIMARY KEY,
  activity_id     text REFERENCES activities(id) ON DELETE CASCADE,
  url             text NOT NULL,
  label           text,
  visibility      text NOT NULL DEFAULT 'internal',
  consent_checked boolean NOT NULL DEFAULT false,
  added_by        text NOT NULL REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_photos_activity ON photos(activity_id);

CREATE TABLE IF NOT EXISTS learnings (
  id           text PRIMARY KEY,
  activity_id  text REFERENCES activities(id) ON DELETE CASCADE,
  quote        text NOT NULL,
  context      text,
  speaker_kind text NOT NULL DEFAULT 'sawa',      -- sawa | guest | member
  speaker_name text,
  visibility   text NOT NULL DEFAULT 'internal',
  created_by   text NOT NULL REFERENCES users(id),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_learnings_activity ON learnings(activity_id);

CREATE TABLE IF NOT EXISTS visitors (
  id           text PRIMARY KEY,
  name         text NOT NULL,
  org          text,
  title        text,
  note         text,
  name_public  boolean NOT NULL DEFAULT false,
  org_public   boolean NOT NULL DEFAULT false,
  title_public boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS visits (
  id          text PRIMARY KEY,
  visitor_id  text NOT NULL REFERENCES visitors(id) ON DELETE CASCADE,
  activity_id text NOT NULL REFERENCES activities(id) ON DELETE CASCADE,
  purpose     text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (visitor_id, activity_id)
);

-- ゼミ開催予定日。カレンダーで「記録の抜け」を出すために使う
CREATE TABLE IF NOT EXISTS schedule (
  date       date PRIMARY KEY,
  label      text,
  cohort_id  text REFERENCES cohorts(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
