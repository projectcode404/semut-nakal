# Semut Nakal 🐜

Game artillery berbasis giliran untuk browser HP & laptop. Login dengan Google, buat semut kartunmu (cewek/cowok, rambut, alis, mata, mulut, warna kulit), lalu bertanding online 1v1 melawan pemain sungguhan. Atur sudut, kekuatan, baca angin, tembak!

> Status: **perencanaan selesai**, skema database siap. Kode dibangun bertahap memakai Claude Code mengikuti `docs/`.

## Stack
Bun · TypeScript · `Bun.serve` + WebSocket · PostgreSQL 16 (`Bun.SQL`) · Google OAuth · Canvas 2D · systemd + Nginx

## Dokumentasi
| File | Isi |
|---|---|
| [docs/00-PROMPT-CLAUDE-CODE.md](docs/00-PROMPT-CLAUDE-CODE.md) | Prompt siap tempel untuk Claude Code, per tahap |
| [docs/01-GAME-DESIGN.md](docs/01-GAME-DESIGN.md) | Alur pemain, kustomisasi, gameplay, fisika, HUD |
| [docs/02-ARSITEKTUR.md](docs/02-ARSITEKTUR.md) | Stack, struktur folder, alur login, protokol, keamanan |
| [docs/03-RENCANA-PENGERJAAN.md](docs/03-RENCANA-PENGERJAAN.md) | Tahap 0–7 dengan checklist & kriteria selesai |
| [docs/04-DEPLOY-UBUNTU.md](docs/04-DEPLOY-UBUNTU.md) | Pasang di VPS Ubuntu 24.04: Bun, PostgreSQL, systemd, Nginx, HTTPS, backup |
| [docs/05-LOG-PENGERJAAN.md](docs/05-LOG-PENGERJAAN.md) | Catatan progres tiap tahap |
| [docs/06-DATABASE.md](docs/06-DATABASE.md) | Skema, diagram, query penting, perawatan, privasi |
| [docs/07-GOOGLE-LOGIN.md](docs/07-GOOGLE-LOGIN.md) | Menyiapkan OAuth Client di Google Cloud |
| [CLAUDE.md](CLAUDE.md) | Aturan proyek untuk Claude Code |

## Menyiapkan di laptop
```bash
git clone https://github.com/USERNAME/semut-nakal.git
cd semut-nakal
bun install
cp .env.example .env        # isi DATABASE_URL, dll.
createdb semut_nakal       # atau lewat psql
bun run db:migrate
```
Lalu jalankan `claude` dan tempel **Prompt Utama** dari `docs/00-PROMPT-CLAUDE-CODE.md`.
