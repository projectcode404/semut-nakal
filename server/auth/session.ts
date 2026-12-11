// Sesi login + cookie. Token asli hanya di cookie pemain; DB simpan hash SHA-256.
// Cookie `oauth` sementara (state/nonce/verifier) ditandatangani dengan SESSION_SECRET.
import { createHash } from "node:crypto";
import * as jose from "jose";
import { config } from "../config.ts";
import { randomToken } from "./google.ts";
import {
  insertSession,
  findSessionByHash,
  touchSession,
  revokeSession,
  type SessionUser,
} from "../repo/sessions.ts";

const SID = "sid";
const OAUTH = "oauth";
const SESSION_DAYS = 30;
const OAUTH_MINUTES = 10;

const secretKey = new TextEncoder().encode(config.sessionSecret);
// Secure dimatikan otomatis di http (localhost dev).
const secure = config.appUrl.startsWith("https://");

function hashToken(token: string): Uint8Array {
  return createHash("sha256").update(token).digest();
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.get("cookie");
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge?: number; expires?: Date } = {},
): string {
  const p = [`${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (secure) p.push("Secure");
  if (opts.maxAge !== undefined) p.push(`Max-Age=${opts.maxAge}`);
  if (opts.expires) p.push(`Expires=${opts.expires.toUTCString()}`);
  return p.join("; ");
}

// ---- Sesi utama (cookie sid) ----

export async function createSession(
  userId: string,
  req: Request,
  ip: string | null,
): Promise<string> {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await insertSession({
    userId,
    tokenHash: hashToken(token),
    expiresAt,
    ip,
    userAgent: req.headers.get("user-agent"),
  });
  return serializeCookie(SID, token, { maxAge: SESSION_DAYS * 86400 });
}

export type Session = SessionUser;

export async function sessionFromRequest(req: Request): Promise<Session | null> {
  const token = parseCookies(req)[SID];
  if (!token) return null;
  const row = await findSessionByHash(hashToken(token));
  if (!row) return null;
  await touchSession(row.sessionId); // geser masa berlaku bila perlu
  return row;
}

export async function endSession(session: Session): Promise<void> {
  await revokeSession(session.sessionId);
}

export function clearSidCookie(): string {
  return serializeCookie(SID, "", { maxAge: 0 });
}

// ---- Cookie OAuth sementara (state/nonce/verifier) ----

export type OauthState = { state: string; nonce: string; verifier: string };

export async function signOauthCookie(data: OauthState): Promise<string> {
  const jwt = await new jose.SignJWT({ ...data })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${OAUTH_MINUTES}m`)
    .sign(secretKey);
  return serializeCookie(OAUTH, jwt, { maxAge: OAUTH_MINUTES * 60 });
}

export async function readOauthCookie(req: Request): Promise<OauthState | null> {
  const jwt = parseCookies(req)[OAUTH];
  if (!jwt) return null;
  try {
    const { payload } = await jose.jwtVerify(jwt, secretKey);
    const { state, nonce, verifier } = payload as Record<string, unknown>;
    if (typeof state === "string" && typeof nonce === "string" && typeof verifier === "string") {
      return { state, nonce, verifier };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearOauthCookie(): string {
  return serializeCookie(OAUTH, "", { maxAge: 0 });
}
