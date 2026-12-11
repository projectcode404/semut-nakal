// Route autentikasi: /auth/google, /auth/google/callback, /auth/logout, /auth/dev.
// Mengembalikan Response, atau null jika path bukan urusan modul ini.
import { config } from "../config.ts";
import {
  buildAuthUrl,
  exchangeCode,
  makePkce,
  randomToken,
  verifyIdToken,
} from "./google.ts";
import {
  createSession,
  signOauthCookie,
  readOauthCookie,
  clearOauthCookie,
  clearSidCookie,
  sessionFromRequest,
  endSession,
} from "./session.ts";
import { upsertGoogleUser } from "../repo/users.ts";
import { assertSameOrigin, isValidNickname, HttpError } from "../validate.ts";

function redirect(location: string, cookies: string[] = []): Response {
  const headers = new Headers({ Location: location });
  for (const c of cookies) headers.append("Set-Cookie", c);
  return new Response(null, { status: 302, headers });
}

function homeFor(user: { nickname: unknown; avatar: unknown; weapon: unknown }): string {
  const needsOnboarding = !user.nickname || !user.avatar || !user.weapon;
  return needsOnboarding ? `${config.appUrl}/#onboarding` : `${config.appUrl}/`;
}

export async function handleAuth(req: Request, url: URL, ip: string | null): Promise<Response | null> {
  // Mulai login Google.
  if (url.pathname === "/auth/google" && req.method === "GET") {
    if (!config.googleClientId || !config.googleClientSecret) {
      return new Response("Login Google belum dikonfigurasi di server.", { status: 503 });
    }
    const state = randomToken(16);
    const nonce = randomToken(16);
    const { verifier, challenge } = makePkce();
    const cookie = await signOauthCookie({ state, nonce, verifier });
    return redirect(buildAuthUrl({ state, nonce, challenge }), [cookie]);
  }

  // Callback dari Google.
  if (url.pathname === "/auth/google/callback" && req.method === "GET") {
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const saved = await readOauthCookie(req);
    const fail = () => redirect(`${config.appUrl}/#masuk-gagal`, [clearOauthCookie()]);
    if (!code || !state || !saved || saved.state !== state) return fail();
    try {
      const idToken = await exchangeCode(code, saved.verifier);
      const claims = await verifyIdToken(idToken, { nonce: saved.nonce });
      const user = await upsertGoogleUser({
        sub: claims.sub,
        email: claims.email,
        emailVerified: claims.emailVerified,
        name: claims.name,
      });
      if (user.banned_at) return redirect(`${config.appUrl}/#diblokir`, [clearOauthCookie()]);
      const sidCookie = await createSession(user.id, req, ip);
      return redirect(homeFor(user), [clearOauthCookie(), sidCookie]);
    } catch {
      return fail();
    }
  }

  // Keluar.
  if (url.pathname === "/auth/logout" && req.method === "POST") {
    assertSameOrigin(req);
    const session = await sessionFromRequest(req);
    if (session) await endSession(session);
    return new Response(null, { status: 204, headers: { "Set-Cookie": clearSidCookie() } });
  }

  // Login dev tanpa Google (bot penguji & e2e). Hanya saat diizinkan env.
  if (url.pathname === "/auth/dev" && req.method === "GET") {
    if (!config.authDevLogin) return new Response("Tidak ditemukan", { status: 404 });
    const nick = url.searchParams.get("nick") ?? "Tester";
    if (!isValidNickname(nick)) throw new HttpError(400, "bad_nickname", "nick tidak valid.");
    const user = await upsertGoogleUser({
      sub: `dev:${nick.toLowerCase()}`,
      email: `${nick.toLowerCase()}@dev.local`,
      emailVerified: true,
      name: nick,
    });
    const sidCookie = await createSession(user.id, req, ip);
    return redirect(homeFor(user), [sidCookie]);
  }

  return null;
}
