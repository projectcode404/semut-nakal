// Tes yang menyentuh database dev (tabel dari migrasi 001/002).
// Membuat user sementara (google_sub "test:...") dan membersihkannya di akhir.
import { afterAll, expect, test } from "bun:test";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "../server/db.ts";
import { upsertGoogleUser, setProfile, chooseWeapon } from "../server/repo/users.ts";
import { insertSession, findSessionByHash, revokeSession } from "../server/repo/sessions.ts";
import { defaultAvatar } from "../shared/avatar.ts";
import { HttpError } from "../server/validate.ts";

async function makeUser() {
  return upsertGoogleUser({
    sub: `test:${randomUUID()}`,
    email: `${randomUUID()}@test.local`,
    emailVerified: true,
    name: "Uji",
  });
}

afterAll(async () => {
  await sql`DELETE FROM users WHERE google_sub LIKE 'test:%'`;
  await sql.close();
});

test("sesi: buat → ditemukan; kedaluwarsa & dicabut → tidak ditemukan", async () => {
  const user = await makeUser();
  const hash = createHash("sha256").update(`tok-${user.id}`).digest();
  await insertSession({
    userId: user.id,
    tokenHash: hash,
    expiresAt: new Date(Date.now() + 86400_000),
    ip: null,
    userAgent: null,
  });
  expect(await findSessionByHash(hash)).not.toBeNull();

  await sql`UPDATE sessions SET expires_at = now() - interval '1 hour' WHERE user_id = ${user.id}`;
  expect(await findSessionByHash(hash)).toBeNull();

  await sql`UPDATE sessions SET expires_at = now() + interval '1 day' WHERE user_id = ${user.id}`;
  const [row] = (await sql`SELECT id FROM sessions WHERE user_id = ${user.id}`) as { id: string }[];
  await revokeSession(row!.id);
  expect(await findSessionByHash(hash)).toBeNull();
});

test("nickname terpakai → 409 nickname_taken", async () => {
  const a = await makeUser();
  const b = await makeUser();
  const nick = `Dup${Date.now().toString().slice(-6)}`;
  await setProfile(a.id, nick, defaultAvatar());
  try {
    await setProfile(b.id, nick, defaultAvatar());
    throw new Error("seharusnya gagal");
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(409);
    expect((err as HttpError).code).toBe("nickname_taken");
  }
});

test("senjata tidak bisa dipilih dua kali → 409 weapon_locked", async () => {
  const u = await makeUser();
  await chooseWeapon(u.id, "durian");
  try {
    await chooseWeapon(u.id, "palu");
    throw new Error("seharusnya gagal");
  } catch (err) {
    expect(err).toBeInstanceOf(HttpError);
    expect((err as HttpError).status).toBe(409);
    expect((err as HttpError).code).toBe("weapon_locked");
  }
  // senjata tetap yang pertama
  const [row] = (await sql`SELECT weapon FROM users WHERE id = ${u.id}`) as { weapon: string }[];
  expect(row!.weapon).toBe("durian");
});
