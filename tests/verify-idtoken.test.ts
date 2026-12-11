// Verifikasi ID token diuji dengan JWKS & token buatan sendiri (TIDAK memanggil Google).
import { expect, test } from "bun:test";
import * as jose from "jose";
import { verifyIdToken } from "../server/auth/google.ts";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const ISS = "https://accounts.google.com";
const KID = "test-key-1";

// Siapkan keypair + resolver JWKS lokal sekali.
const { publicKey, privateKey } = await jose.generateKeyPair("RS256");
const jwk = { ...(await jose.exportJWK(publicKey)), kid: KID, alg: "RS256", use: "sig" };
const resolver = jose.createLocalJWKSet({ keys: [jwk] });

async function makeToken(claims: Record<string, unknown>, opts: { exp?: string } = {}): Promise<string> {
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .setIssuer(ISS)
    .setAudience(CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? "5m")
    .sign(privateKey);
}

test("token sah → klaim dikembalikan", async () => {
  const token = await makeToken({ sub: "123", email: "a@b.com", email_verified: true, name: "A", nonce: "N1" });
  const claims = await verifyIdToken(token, { nonce: "N1", resolver, clientId: CLIENT_ID });
  expect(claims.sub).toBe("123");
  expect(claims.email).toBe("a@b.com");
  expect(claims.emailVerified).toBe(true);
});

test("nonce salah → ditolak", async () => {
  const token = await makeToken({ sub: "1", email: "a@b.com", email_verified: true, nonce: "N1" });
  await expect(verifyIdToken(token, { nonce: "LAIN", resolver, clientId: CLIENT_ID })).rejects.toThrow();
});

test("aud salah → ditolak", async () => {
  const token = await makeToken({ sub: "1", email: "a@b.com", email_verified: true, nonce: "N1" });
  await expect(verifyIdToken(token, { nonce: "N1", resolver, clientId: "aud-lain" })).rejects.toThrow();
});

test("email belum terverifikasi → ditolak", async () => {
  const token = await makeToken({ sub: "1", email: "a@b.com", email_verified: false, nonce: "N1" });
  await expect(verifyIdToken(token, { nonce: "N1", resolver, clientId: CLIENT_ID })).rejects.toThrow();
});

test("token kedaluwarsa → ditolak", async () => {
  const token = await makeToken({ sub: "1", email: "a@b.com", email_verified: true, nonce: "N1" }, { exp: "-1s" });
  await expect(verifyIdToken(token, { nonce: "N1", resolver, clientId: CLIENT_ID })).rejects.toThrow();
});

test("tanda tangan oleh kunci lain → ditolak", async () => {
  const other = await jose.generateKeyPair("RS256");
  const token = await new jose.SignJWT({ sub: "1", email: "a@b.com", email_verified: true, nonce: "N1" })
    .setProtectedHeader({ alg: "RS256", kid: KID })
    .setIssuer(ISS)
    .setAudience(CLIENT_ID)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(other.privateKey);
  await expect(verifyIdToken(token, { nonce: "N1", resolver, clientId: CLIENT_ID })).rejects.toThrow();
});
