// Membaca & memvalidasi variabel lingkungan. Dipanggil sekali saat start.
// Gagal cepat dengan pesan jelas jika ada yang salah, agar tidak ada
// kejutan saat runtime. Bun memuat .env otomatis.

export type Config = {
  nodeEnv: "development" | "production";
  isProd: boolean;
  port: number;
  appUrl: string;
  databaseUrl: string;
  sessionSecret: string;
  googleClientId: string;
  googleClientSecret: string;
  authDevLogin: boolean;
};

function fail(msg: string): never {
  console.error(`[config] ${msg}`);
  console.error("[config] Lengkapi .env (lihat .env.example), lalu jalankan ulang.");
  process.exit(1);
}

function required(name: string): string {
  const v = process.env[name];
  if (!v || v.trim() === "") fail(`Variabel ${name} wajib diisi tapi kosong.`);
  return v.trim();
}

function loadConfig(): Config {
  const nodeEnv = process.env.NODE_ENV === "production" ? "production" : "development";
  const isProd = nodeEnv === "production";

  const portRaw = process.env.PORT ?? "3000";
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    fail(`PORT tidak valid: "${portRaw}".`);
  }

  const appUrl = required("APP_URL").replace(/\/+$/, ""); // tanpa garis miring akhir
  try {
    // eslint-disable-next-line no-new
    new URL(appUrl);
  } catch {
    fail(`APP_URL bukan URL yang valid: "${appUrl}".`);
  }

  const databaseUrl = required("DATABASE_URL");
  const sessionSecret = required("SESSION_SECRET");

  // Kredensial Google hanya wajib di produksi (dibutuhkan untuk login nyata).
  // Di dev boleh kosong sampai Tahap 1 disiapkan.
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() ?? "";
  if (isProd && (!googleClientId || !googleClientSecret)) {
    fail("GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET wajib diisi di produksi.");
  }

  const authDevLogin = process.env.AUTH_DEV_LOGIN === "1";
  if (authDevLogin && isProd) {
    fail("AUTH_DEV_LOGIN=1 dilarang saat NODE_ENV=production.");
  }

  return {
    nodeEnv,
    isProd,
    port,
    appUrl,
    databaseUrl,
    sessionSecret,
    googleClientId,
    googleClientSecret,
    authDevLogin,
  };
}

export const config: Config = loadConfig();
