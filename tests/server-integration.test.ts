// Integrasi: jalankan server sebagai subproses dan cek perilaku jaringan.
import { afterAll, expect, test } from "bun:test";
import { join } from "node:path";

const ENTRY = join(import.meta.dir, "..", "server", "index.ts");
const PORT = 3987;
let proc: ReturnType<typeof Bun.spawn> | null = null;

function spawnServer(env: Record<string, string>) {
  return Bun.spawn(["bun", "run", ENTRY], {
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
}

async function waitHealth(port: number, ms = 8000): Promise<boolean> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(`http://localhost:${port}/health`);
      if (r.ok) return true;
    } catch {
      /* belum siap */
    }
    await Bun.sleep(150);
  }
  return false;
}

afterAll(() => proc?.kill());

test("tanpa sesi: /api/me & /ws ditolak, /auth/dev 404 saat dev-login mati", async () => {
  proc = spawnServer({
    PORT: String(PORT),
    APP_URL: `http://localhost:${PORT}`,
    NODE_ENV: "development",
    AUTH_DEV_LOGIN: "0",
  });
  expect(await waitHealth(PORT)).toBe(true);

  expect((await fetch(`http://localhost:${PORT}/api/me`)).status).toBe(401);
  expect((await fetch(`http://localhost:${PORT}/ws`)).status).toBe(401);
  expect((await fetch(`http://localhost:${PORT}/auth/dev?nick=x`)).status).toBe(404);

  proc.kill();
  await proc.exited;
  proc = null;
});

test("dev-login dilarang di produksi → server menolak start", async () => {
  const p = spawnServer({
    PORT: String(PORT + 1),
    APP_URL: `http://localhost:${PORT + 1}`,
    NODE_ENV: "production",
    AUTH_DEV_LOGIN: "1",
    // kredensial Google dummy agar lolos cek itu dan sampai ke cek AUTH_DEV_LOGIN
    GOOGLE_CLIENT_ID: "dummy",
    GOOGLE_CLIENT_SECRET: "dummy",
  });
  const code = await p.exited;
  const stderr = await new Response(p.stderr).text();
  expect(code).not.toBe(0);
  expect(stderr).toContain("AUTH_DEV_LOGIN");
});
