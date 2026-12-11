// Menjalankan file SQL di db/migrations/ secara berurutan, masing-masing sekali.
// Pakai: bun run db:migrate   (butuh DATABASE_URL di .env)
import { SQL } from "bun";
import { readdir } from "node:fs/promises";
import { join } from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL belum diisi di .env");
  process.exit(1);
}

const db = new SQL(url);
const dir = join(import.meta.dir, "..", "db", "migrations");

await db`CREATE TABLE IF NOT EXISTS schema_migrations (
  name text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
)`;

const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
const done = new Set(
  (await db`SELECT name FROM schema_migrations`).map((r: { name: string }) => r.name),
);

let applied = 0;
for (const file of files) {
  if (done.has(file)) continue;
  const text = await Bun.file(join(dir, file)).text();
  await db.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(727274)`;
    await tx.unsafe(text);
    await tx`INSERT INTO schema_migrations (name) VALUES (${file})`;
  });
  console.log(`✓ ${file}`);
  applied++;
}

console.log(applied ? `${applied} migrasi dijalankan.` : "Database sudah terbaru.");
await db.close();
