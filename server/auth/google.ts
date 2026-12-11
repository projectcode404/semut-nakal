// Google OAuth 2.0 / OpenID Connect: bangun URL login (PKCE S256),
// tukar authorization code, verifikasi ID token (jose + JWKS Google).
// Verifikasi dipisah agar bisa diuji dengan JWKS buatan sendiri (tanpa memanggil Google).
import * as jose from "jose";
import { randomBytes, createHash } from "node:crypto";
import { config } from "../config.ts";

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const ISSUERS = ["https://accounts.google.com", "accounts.google.com"];

export function redirectUri(): string {
  return `${config.appUrl}/auth/google/callback`;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64url");
}

export function randomToken(bytes = 32): string {
  return b64url(randomBytes(bytes));
}

// PKCE: verifier acak + challenge = BASE64URL(SHA256(verifier)).
export function makePkce(): { verifier: string; challenge: string } {
  const verifier = randomToken(32);
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  return { verifier, challenge };
}

export function buildAuthUrl(input: { state: string; nonce: string; challenge: string }): string {
  const u = new URL(AUTH_ENDPOINT);
  u.searchParams.set("client_id", config.googleClientId);
  u.searchParams.set("redirect_uri", redirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", "openid email profile");
  u.searchParams.set("state", input.state);
  u.searchParams.set("nonce", input.nonce);
  u.searchParams.set("code_challenge", input.challenge);
  u.searchParams.set("code_challenge_method", "S256");
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

// Tukar code → id_token di endpoint token Google (pakai code_verifier PKCE).
export async function exchangeCode(code: string, codeVerifier: string): Promise<string> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    }),
  });
  if (!res.ok) throw new Error(`Token endpoint Google gagal: ${res.status}`);
  const data = (await res.json()) as { id_token?: string };
  if (!data.id_token) throw new Error("Respons token tanpa id_token.");
  return data.id_token;
}

export type IdClaims = { sub: string; email: string; emailVerified: boolean; name: string | null };

// Resolver JWKS. Bisa diganti di tes dengan createLocalJWKSet.
export type KeyResolver = Parameters<typeof jose.jwtVerify>[1];

let remoteJwks: KeyResolver | null = null;
function googleJwks(): KeyResolver {
  remoteJwks ??= jose.createRemoteJWKSet(new URL(CERTS_URL));
  return remoteJwks;
}

// Verifikasi tanda tangan & klaim ID token. Melempar jika tidak sah.
export async function verifyIdToken(
  idToken: string,
  opts: { nonce: string; resolver?: KeyResolver; clientId?: string },
): Promise<IdClaims> {
  const clientId = opts.clientId ?? config.googleClientId;
  const { payload } = await jose.jwtVerify(idToken, opts.resolver ?? googleJwks(), {
    issuer: ISSUERS,
    audience: clientId,
  });
  if (payload.nonce !== opts.nonce) throw new Error("Nonce tidak cocok.");
  if (payload.email_verified !== true) throw new Error("Email Google belum terverifikasi.");
  if (typeof payload.sub !== "string" || typeof payload.email !== "string") {
    throw new Error("Klaim sub/email tidak lengkap.");
  }
  return {
    sub: payload.sub,
    email: payload.email,
    emailVerified: true,
    name: typeof payload.name === "string" ? payload.name : null,
  };
}
