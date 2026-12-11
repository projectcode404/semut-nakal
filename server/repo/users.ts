// Semua query SQL tentang users & user_stats. Template literal Bun.SQL (aman injeksi).
import { sql } from "../db.ts";
import type { Avatar } from "../../shared/avatar.ts";
import type { WeaponId } from "../../shared/weapons.ts";
import { HttpError } from "../validate.ts";

export type UserRow = {
  id: string;
  nickname: string | null;
  avatar: Avatar | null;
  weapon: WeaponId | null;
  banned_at: Date | null;
};

// Upsert saat login Google. Identitas kunci = google_sub.
export async function upsertGoogleUser(input: {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}): Promise<UserRow> {
  const [row] = (await sql`
    INSERT INTO users (google_sub, email, email_verified, google_name, last_login_at)
    VALUES (${input.sub}, ${input.email}, ${input.emailVerified}, ${input.name}, now())
    ON CONFLICT (google_sub) DO UPDATE
      SET email = EXCLUDED.email,
          email_verified = EXCLUDED.email_verified,
          google_name = EXCLUDED.google_name,
          last_login_at = now()
    RETURNING id, nickname, avatar, weapon, banned_at
  `) as UserRow[];
  return row!;
}

// Profil penuh untuk /ws & /api/me (tanpa email di sini).
export async function getUserById(id: string): Promise<UserRow | null> {
  const [row] = (await sql`
    SELECT id, nickname, avatar, weapon, banned_at
    FROM users WHERE id = ${id}
  `) as UserRow[];
  return row ?? null;
}

export async function getEmailById(id: string): Promise<string | null> {
  const [row] = (await sql`SELECT email FROM users WHERE id = ${id}`) as { email: string }[];
  return row?.email ?? null;
}

// Simpan nickname + avatar (onboarding / ubah karakter). 23505 = nickname terpakai → 409.
export async function setProfile(id: string, nickname: string, avatar: Avatar): Promise<void> {
  try {
    await sql`
      UPDATE users SET nickname = ${nickname}, avatar = ${avatar}
      WHERE id = ${id}
    `;
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "nickname_taken", "Nickname sudah dipakai.");
    throw err;
  }
  await sql`INSERT INTO user_stats (user_id) VALUES (${id}) ON CONFLICT DO NOTHING`;
}

// Pilih senjata sekali. WHERE weapon IS NULL + trigger lock_weapon menjaga permanen.
export async function chooseWeapon(id: string, weapon: WeaponId): Promise<void> {
  const rows = (await sql`
    UPDATE users SET weapon = ${weapon}
    WHERE id = ${id} AND weapon IS NULL
    RETURNING weapon
  `) as { weapon: string }[];
  if (rows.length === 0) throw new HttpError(409, "weapon_locked", "Senjata sudah dipilih.");
}

export async function isNicknameAvailable(nickname: string): Promise<boolean> {
  const rows = (await sql`SELECT 1 FROM users WHERE nickname = ${nickname} LIMIT 1`) as unknown[];
  return rows.length === 0;
}

export type StatsRow = {
  matches_played: number;
  wins: number;
  losses: number;
  draws: number;
  shots_fired: number;
  shots_hit: number;
  damage_dealt: number;
  rating: number;
};

export async function getStats(id: string): Promise<StatsRow | null> {
  const [row] = (await sql`
    SELECT matches_played, wins, losses, draws, shots_fired, shots_hit, damage_dealt, rating
    FROM user_stats WHERE user_id = ${id}
  `) as StatsRow[];
  return row ?? null;
}

export type RecentMatch = {
  match_id: string;
  started_at: Date;
  ended_at: Date | null;
  result: string | null;
  weapon: string;
  hp_end: number | null;
};

export async function getRecentMatches(id: string, limit = 10): Promise<RecentMatch[]> {
  return (await sql`
    SELECT m.id AS match_id, m.started_at, m.ended_at, mp.result, mp.weapon, mp.hp_end
    FROM match_players mp
    JOIN matches m ON m.id = mp.match_id
    WHERE mp.user_id = ${id}
    ORDER BY m.started_at DESC
    LIMIT ${limit}
  `) as RecentMatch[];
}

// PostgreSQL unique_violation (23505). Bun.SQL menaruh SQLSTATE di `errno`.
function isUniqueViolation(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { code?: string; errno?: string };
  return e.code === "23505" || e.errno === "23505";
}
