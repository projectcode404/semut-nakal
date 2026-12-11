// Query SQL untuk tabel sessions. Hanya menyimpan hash SHA-256 token.
import { sql } from "../db.ts";
import type { Avatar } from "../../shared/avatar.ts";
import type { WeaponId } from "../../shared/weapons.ts";

export async function insertSession(input: {
  userId: string;
  tokenHash: Uint8Array;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
}): Promise<string> {
  const [row] = (await sql`
    INSERT INTO sessions (user_id, token_hash, expires_at, ip, user_agent)
    VALUES (${input.userId}, ${input.tokenHash}, ${input.expiresAt}, ${input.ip}, ${input.userAgent})
    RETURNING id
  `) as { id: string }[];
  return row!.id;
}

export type SessionUser = {
  sessionId: string;
  userId: string;
  nickname: string | null;
  avatar: Avatar | null;
  weapon: WeaponId | null;
  banned_at: Date | null;
};

// Sesi valid (belum dicabut, belum kedaluwarsa) + data user. Akun banned ditolak.
export async function findSessionByHash(tokenHash: Uint8Array): Promise<SessionUser | null> {
  const [row] = (await sql`
    SELECT s.id AS "sessionId", u.id AS "userId", u.nickname, u.avatar, u.weapon, u.banned_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ${tokenHash}
      AND s.revoked_at IS NULL
      AND s.expires_at > now()
      AND u.banned_at IS NULL
  `) as SessionUser[];
  return row ?? null;
}

// Geser masa berlaku (jika sisa < 15 hari) & perbarui last_seen (maks ~tiap 10 menit).
export async function touchSession(sessionId: string): Promise<void> {
  await sql`
    UPDATE sessions
    SET last_seen_at = now(),
        expires_at = CASE WHEN expires_at < now() + interval '15 days'
                          THEN now() + interval '30 days' ELSE expires_at END
    WHERE id = ${sessionId}
      AND (last_seen_at < now() - interval '10 minutes'
           OR expires_at < now() + interval '15 days')
  `;
}

export async function revokeSession(sessionId: string): Promise<void> {
  await sql`UPDATE sessions SET revoked_at = now() WHERE id = ${sessionId} AND revoked_at IS NULL`;
}

// Perawatan: hapus sesi yang sudah lama kedaluwarsa / dicabut.
export async function deleteStaleSessions(): Promise<number> {
  const rows = (await sql`
    DELETE FROM sessions
    WHERE expires_at < now() - interval '7 days'
       OR revoked_at < now() - interval '7 days'
    RETURNING id
  `) as unknown[];
  return rows.length;
}
