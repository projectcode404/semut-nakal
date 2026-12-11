// Tes asap Tahap 0: memastikan fondasi proyek lengkap.
import { expect, test } from "bun:test";
import { join } from "node:path";

const root = join(import.meta.dir, "..");

test("package.json punya semua script wajib", async () => {
  const pkg = await Bun.file(join(root, "package.json")).json();
  for (const name of ["dev", "start", "build", "db:migrate", "bot", "test", "typecheck"]) {
    expect(pkg.scripts[name]).toBeString();
  }
});

test("satu-satunya dependensi produksi adalah jose", async () => {
  const pkg = await Bun.file(join(root, "package.json")).json();
  expect(Object.keys(pkg.dependencies)).toEqual(["jose"]);
});

test(".env tidak di-track git (ada di .gitignore)", async () => {
  const ignore = await Bun.file(join(root, ".gitignore")).text();
  expect(ignore).toContain(".env");
});

test("berkas inti Tahap 0 ada", async () => {
  for (const rel of [
    "server/config.ts",
    "server/db.ts",
    "server/index.ts",
    "scripts/build-client.ts",
    "public/index.html",
    "public/src/main.ts",
  ]) {
    expect(await Bun.file(join(root, rel)).exists()).toBe(true);
  }
});
