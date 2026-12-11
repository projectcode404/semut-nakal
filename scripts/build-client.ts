// Membundel sumber client (public/src) ke public/dist dengan Bun.build.
// Sourcemap hanya di dev. Pakai: bun run build
import { rm } from "node:fs/promises";
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const outdir = join(root, "public", "dist");
const isProd = process.env.NODE_ENV === "production";

await rm(outdir, { recursive: true, force: true });

const result = await Bun.build({
  entrypoints: [join(root, "public", "src", "main.ts"), join(root, "public", "src", "latihan.ts")],
  outdir,
  target: "browser",
  minify: isProd,
  sourcemap: isProd ? "none" : "linked",
});

if (!result.success) {
  console.error("[build] Gagal membundel client:");
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

console.log(`[build] ${result.outputs.length} berkas → public/dist (${isProd ? "produksi" : "dev"}).`);
