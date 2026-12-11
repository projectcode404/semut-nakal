# CLAUDE.md — Aturan Proyek Semut Nakal

Game artillery berbasis giliran, PvP online 1v1, semut kartun yang bisa dikustomisasi. Wajib login Google. Browser HP & laptop.

## Sumber kebenaran
Urutan prioritas jika ada pertentangan:
1. Instruksi terbaru dari pemilik proyek
2. `docs/02-ARSITEKTUR.md` (teknis, auth, protokol, keamanan)
3. `docs/06-DATABASE.md` + `db/migrations/` (skema)
4. `docs/01-GAME-DESIGN.md` (gameplay)
5. `docs/03-RENCANA-PENGERJAAN.md` (urutan kerja)

Ubah dokumen lebih dulu jika keputusan berubah, baru kode.

## Perintah
- `bun run dev` — server dengan auto-reload di http://localhost:3000
- `bun run build` — bundle client ke `public/dist/`
- `bun test` — semua tes
- `bun run typecheck` — cek tipe TypeScript
- `bun run db:migrate` — jalankan migrasi database
- `bun run bot` — bot penguji (butuh `AUTH_DEV_LOGIN=1`)

## Aturan kode
- Bun + TypeScript strict. Server pakai `Bun.serve` langsung, tanpa framework.
- Database: `Bun.SQL` dengan template literal. Tanpa ORM. `sql.unsafe` hanya di `scripts/migrate.ts`.
- Semua query SQL ada di `server/repo/`.
- Skema hanya berubah lewat file migrasi baru (`db/migrations/00N_nama.sql`). Jangan edit migrasi yang sudah ada.
- Frontend: vanilla TS + Canvas 2D, tanpa framework, tanpa file gambar (semua digambar kode).
- Dependensi produksi: `jose` saja. Tanya dulu sebelum menambah.
- `shared/` dipakai server & client: tanpa API Bun/DOM, tanpa `Math.random`, fungsi murni sebisa mungkin.
- Semua angka gameplay di `shared/constants.ts`; semua tipe pesan WebSocket di `shared/protocol.ts`.
- Server berwenang: jangan pernah mempercayai hasil hitungan atau identitas dari client.
- Validasi setiap input HTTP & WebSocket di `server/validate.ts`.
- Rahasia hanya dari `.env`. Jangan log token, cookie, atau email.
- Teks untuk pemain: Bahasa Indonesia, singkat, ramah.
- Fungsi kecil, nama jelas, tanpa abstraksi yang belum dibutuhkan.

## Alur kerja
- Kerjakan satu tahap dari `docs/03-RENCANA-PENGERJAAN.md` dalam satu waktu.
- Sebelum commit: `bun test` dan `bun run typecheck` bersih, kriteria "Selesai jika" sudah dicek.
- Catat setiap tahap di `docs/05-LOG-PENGERJAAN.md`.
- Format commit: `tahap-N: ringkasan`, `fix: ...`, `docs: ...`, `db: ...`.
- Jangan commit `.env`, `node_modules/`, `public/dist/`, log, dump database.
