// API profil pemain. Semua butuh sesi valid. Identitas selalu dari sesi, bukan body.
import { sessionFromRequest, type Session } from "../auth/session.ts";
import {
  getEmailById,
  setProfile,
  chooseWeapon,
  isNicknameAvailable,
  getStats,
  getRecentMatches,
} from "../repo/users.ts";
import {
  HttpError,
  assertSameOrigin,
  parseProfileBody,
  parseWeaponBody,
  isValidNickname,
} from "../validate.ts";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function requireSession(req: Request): Promise<Session> {
  const session = await sessionFromRequest(req);
  if (!session) throw new HttpError(401, "unauthorized", "Perlu login.");
  return session;
}

function needsOnboarding(s: Session): boolean {
  return !s.nickname || !s.avatar || !s.weapon;
}

// Mengembalikan Response, atau null jika path bukan urusan modul ini.
export async function handleApi(req: Request, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/")) return null;

  if (url.pathname === "/api/me" && req.method === "GET") {
    const s = await requireSession(req);
    const email = await getEmailById(s.userId);
    return json({
      id: s.userId,
      nickname: s.nickname,
      avatar: s.avatar,
      weapon: s.weapon,
      email,
      needsOnboarding: needsOnboarding(s),
    });
  }

  if (url.pathname === "/api/me/profile" && req.method === "PUT") {
    assertSameOrigin(req);
    const s = await requireSession(req);
    const { nickname, avatar } = parseProfileBody(await readJson(req));
    await setProfile(s.userId, nickname, avatar);
    return json({ ok: true, nickname, avatar });
  }

  if (url.pathname === "/api/me/weapon" && req.method === "POST") {
    assertSameOrigin(req);
    const s = await requireSession(req);
    const weapon = parseWeaponBody(await readJson(req));
    await chooseWeapon(s.userId, weapon);
    return json({ ok: true, weapon });
  }

  if (url.pathname === "/api/nickname-available" && req.method === "GET") {
    await requireSession(req);
    const n = url.searchParams.get("n") ?? "";
    if (!isValidNickname(n)) return json({ available: false, reason: "format" });
    return json({ available: await isNicknameAvailable(n) });
  }

  if (url.pathname === "/api/me/stats" && req.method === "GET") {
    const s = await requireSession(req);
    const [stats, matches] = await Promise.all([getStats(s.userId), getRecentMatches(s.userId)]);
    return json({ stats, matches });
  }

  return null;
}

async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "bad_json", "Body bukan JSON yang valid.");
  }
}
