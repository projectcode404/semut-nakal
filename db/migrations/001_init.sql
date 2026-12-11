-- 001_init.sql — skema awal Semut Nakal
-- PostgreSQL 16 (bawaan Ubuntu 24.04). Dijalankan oleh `bun run db:migrate`.

CREATE EXTENSION IF NOT EXISTS citext;

-- Akun pemain. Satu akun = satu akun Google.
CREATE TABLE users (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub      text NOT NULL UNIQUE,              -- ID unik Google (klaim "sub"), jangan pakai email sebagai kunci
  email           citext NOT NULL,
  email_verified  boolean NOT NULL DEFAULT false,
  google_name     text,                              -- nama dari Google, hanya referensi
  nickname        citext UNIQUE,                     -- nama tampil di game; NULL sampai onboarding selesai
  avatar          jsonb,                             -- {gender,hair,hairColor,brows,eyes,mouth,skin}; NULL sampai onboarding
  role            text NOT NULL DEFAULT 'player' CHECK (role IN ('player','admin')),
  banned_at       timestamptz,
  ban_reason      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  last_login_at   timestamptz,
  CONSTRAINT nickname_format CHECK (
    nickname IS NULL OR nickname ~ '^[A-Za-z0-9_]{3,16}$'
  ),
  CONSTRAINT avatar_is_object CHECK (
    avatar IS NULL OR jsonb_typeof(avatar) = 'object'
  )
);

CREATE INDEX users_email_idx ON users (email);

-- Sesi login. Token asli hanya ada di cookie pemain; database menyimpan hash SHA-256-nya.
CREATE TABLE sessions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash    bytea NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz NOT NULL,
  ip            inet,
  user_agent    text,
  revoked_at    timestamptz
);

CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expires_idx ON sessions (expires_at);

-- Ringkasan statistik per pemain (diperbarui di akhir tiap match dalam satu transaksi).
CREATE TABLE user_stats (
  user_id         uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  matches_played  integer NOT NULL DEFAULT 0,
  wins            integer NOT NULL DEFAULT 0,
  losses          integer NOT NULL DEFAULT 0,
  draws           integer NOT NULL DEFAULT 0,
  shots_fired     integer NOT NULL DEFAULT 0,
  shots_hit       integer NOT NULL DEFAULT 0,
  damage_dealt    integer NOT NULL DEFAULT 0,
  rating          integer NOT NULL DEFAULT 1000,     -- disiapkan untuk peringkat (Elo) di versi berikutnya
  updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Riwayat pertandingan.
CREATE TABLE matches (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode            text NOT NULL DEFAULT '1v1' CHECK (mode IN ('1v1','2v2')),
  source          text NOT NULL CHECK (source IN ('queue','room')),
  seed            bigint NOT NULL,
  started_at      timestamptz NOT NULL DEFAULT now(),
  ended_at        timestamptz,
  turns           integer NOT NULL DEFAULT 0,
  winner_team     smallint,                          -- NULL = seri / belum selesai
  end_reason      text CHECK (end_reason IN ('hp','water','disconnect','timeout','surrender','turnlimit','server'))
);

CREATE INDEX matches_started_idx ON matches (started_at DESC);

-- Peserta tiap pertandingan.
CREATE TABLE match_players (
  match_id      uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slot          smallint NOT NULL,                   -- 0..3
  team          smallint NOT NULL,                   -- 0 atau 1
  nickname      citext NOT NULL,                     -- disalin saat match, agar riwayat tetap utuh jika nama diganti
  avatar        jsonb NOT NULL,
  result        text CHECK (result IN ('win','loss','draw')),
  hp_end        smallint,
  shots_fired   smallint NOT NULL DEFAULT 0,
  shots_hit     smallint NOT NULL DEFAULT 0,
  damage_dealt  integer NOT NULL DEFAULT 0,
  PRIMARY KEY (match_id, slot),
  UNIQUE (match_id, user_id)
);

CREATE INDEX match_players_user_idx ON match_players (user_id, match_id);

-- Otomatis perbarui updated_at.
CREATE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER user_stats_updated_at BEFORE UPDATE ON user_stats
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
