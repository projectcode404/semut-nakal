# 04 — Deploy dengan Docker (VPS Ubuntu 24.04)

VPS ini (2 core / 4 GB) **sudah menjalankan beberapa app produksi lain**. Aturan utama:

> **Jangan ganggu app lain.** Jangan ubah PostgreSQL, Nginx, atau port milik app lain. App ini berjalan di dalam **Docker** dengan port host sendiri dan database sendiri.

- Port host app ini: **3210** (3000 & 3001 sudah dipakai). Tidak dipublikasikan ke internet langsung — hanya diakses reverse proxy host.
- Login Google **wajib HTTPS + domain**, jadi langkah subdomain tidak bisa dilewati.
- Ganti: `game.domainkamu.com` → subdomain milikmu, `USERNAME/semut-nakal` → repo-mu, `PASSWORD_KUAT` → sandi DB (`openssl rand -base64 24`).

Artefak Docker (sudah ada di repo):
- `Dockerfile` — image Bun multi-stage untuk server.
- `docker-compose.yml` — dua service: `app` (server) dan `db` (PostgreSQL 16), jaringan internal, volume data DB, `restart: unless-stopped`, healthcheck DB.
- `docker-compose.dev.yml` — override untuk pengembangan (hot-reload, bind-mount, DB diekspos di `127.0.0.1:5434`).
- `.dockerignore`.
- `deploy/nginx-semut-nakal.conf` — **satu vhost tambahan** untuk reverse proxy host.
- `deploy/backup-db.sh` — `pg_dump` lewat `docker compose exec`.

Pengembangan lokal dengan Docker:
```bash
cp .env.example .env   # cukup; nilai dev sudah masuk akal
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
# → http://localhost:3210  (build client + migrasi otomatis dijalankan)
```

## 1. Domain
Buat record DNS **A** `game.domainkamu.com` → IP VPS. Tunggu sampai `ping game.domainkamu.com` menunjukkan IP tersebut. (Reverse proxy host yang membedakan app berdasarkan subdomain.)

## 2. Prasyarat di host (hanya jika belum ada)
Kemungkinan besar Docker, Nginx, dan firewall **sudah terpasang** karena ada app produksi lain. Cek dulu, jangan pasang ulang:
```bash
docker --version && docker compose version   # jika belum ada, pasang Docker Engine resmi
nginx -v                                      # reverse proxy host yang sudah ada
sudo ufw status                               # OpenSSH + Nginx Full biasanya sudah aktif
```
Jika Docker belum ada:
```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"   # logout/login agar berlaku
```
PostgreSQL **tidak** dipasang di host untuk app ini — ia berjalan sebagai container khusus, terpisah dari DB app lain.

## 3. Ambil kode & isi `.env`
```bash
sudo mkdir -p /opt/semut-nakal && sudo chown "$USER" /opt/semut-nakal
git clone https://github.com/USERNAME/semut-nakal.git /opt/semut-nakal/app
cd /opt/semut-nakal/app
cp .env.example .env
nano .env
```
Isi `.env` (dibaca oleh `docker-compose.yml`; jangan commit):
```
NODE_ENV=production
PORT=3210
APP_URL=https://game.domainkamu.com
# host "db" = nama service di docker-compose, bukan localhost
DATABASE_URL=postgres://semut:PASSWORD_KUAT@db:5432/semut_nakal
POSTGRES_PASSWORD=PASSWORD_KUAT
SESSION_SECRET=<openssl rand -base64 48>
GOOGLE_CLIENT_ID=<dari docs/07-GOOGLE-LOGIN.md>
GOOGLE_CLIENT_SECRET=<dari docs/07-GOOGLE-LOGIN.md>
AUTH_DEV_LOGIN=0
```
```bash
chmod 600 .env
```

## 4. Jalankan dengan Docker Compose
```bash
docker compose up -d --build
docker compose ps
# migrasi dijalankan di dalam container app:
docker compose exec app bun run db:migrate
# cek kesehatan (container memetakan 127.0.0.1:3210 saja, tidak ke publik):
curl http://127.0.0.1:3210/health
docker compose logs -f app
```
`docker-compose.yml` memetakan port hanya ke loopback host (`127.0.0.1:3210:3210`) agar tidak terbuka ke internet; hanya reverse proxy host yang mengaksesnya. Service `db` tidak memetakan port ke host sama sekali.

## 5. Reverse proxy host (tambah SATU vhost, jangan ubah milik app lain)
`deploy/nginx-semut-nakal.conf` (disalin ke `sites-available` host):
```nginx
server {
    listen 80;
    server_name game.domainkamu.com;

    location /ws {
        proxy_pass http://127.0.0.1:3210;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 120s;
    }

    location / {
        proxy_pass http://127.0.0.1:3210;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
```bash
sudo cp deploy/nginx-semut-nakal.conf /etc/nginx/sites-available/semut-nakal
sudo sed -i 's/game.domainkamu.com/DOMAIN-ASLIMU/g' /etc/nginx/sites-available/semut-nakal
sudo ln -s /etc/nginx/sites-available/semut-nakal /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx    # hanya reload; jangan hapus vhost lain
```
Server hanya mempercayai `X-Real-IP`/`X-Forwarded-For` dari 127.0.0.1 (lihat `server/config`/`validate` pada tahap terkait).

## 6. HTTPS
```bash
sudo certbot --nginx -d game.domainkamu.com   # certbot sudah ada jika app lain pakai HTTPS
```
Lalu daftarkan `https://game.domainkamu.com/auth/google/callback` di Google (lihat `docs/07-GOOGLE-LOGIN.md`).

## 7. Backup database harian (lewat container)
`deploy/backup-db.sh`:
```bash
#!/usr/bin/env bash
set -euo pipefail
DIR=/var/backups/semut-nakal
mkdir -p "$DIR"
cd /opt/semut-nakal/app
docker compose exec -T db pg_dump -Fc -U semut semut_nakal > "$DIR/semut_nakal-$(date +%F).dump"
find "$DIR" -name '*.dump' -mtime +14 -delete
```
```bash
sudo cp deploy/backup-db.sh /usr/local/bin/semut-nakal-backup && sudo chmod +x /usr/local/bin/semut-nakal-backup
echo '30 3 * * * root /usr/local/bin/semut-nakal-backup' | sudo tee /etc/cron.d/semut-nakal-backup
```
Salin backup ke tempat lain secara berkala. Uji restore sesekali: `docker compose exec -T db pg_restore -U semut -d semut_nakal_tes < backup.dump`.

## 8. Update versi baru
```bash
cd /opt/semut-nakal/app
git pull
docker compose up -d --build
docker compose exec app bun run db:migrate
```
Rebuild memutus match yang sedang berjalan; lakukan saat sepi.

## 9. Pemantauan
```bash
docker compose ps
docker compose logs -f app
curl https://game.domainkamu.com/health
docker compose exec -T db psql -U semut semut_nakal -c "SELECT count(*) FROM users;"
docker stats --no-stream   # pantau CPU/memori agar tidak menekan app lain
```

## Pemecahan masalah
| Gejala | Cek |
|---|---|
| 502 Bad Gateway | `docker compose ps`, `docker compose logs app`; apakah port 3210 hidup di 127.0.0.1 |
| App gagal start: env kosong | Lengkapi `.env`, pastikan `docker-compose.yml` membaca `env_file: .env` |
| `/health` → `db:false` | `docker compose logs db`, `DATABASE_URL` memakai host `db` (bukan localhost) |
| Login Google `redirect_uri_mismatch` | `APP_URL` harus persis `https://game.domainkamu.com` dan terdaftar di Google |
| Port bentrok | 3210 juga terpakai? pilih port host lain di `.env` + `docker-compose.yml`, jangan sentuh 3000/3001/8080 |
| Sudah login tapi tidak bisa cari lawan | Header Upgrade/Connection di blok `/ws` Nginx |
| Mengganggu app lain | Jangan hapus vhost lain, jangan ubah port mereka; batasi resource container jika perlu (`deploy.resources` / `--memory`) |
