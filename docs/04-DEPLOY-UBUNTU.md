# 04 — Deploy ke VPS Ubuntu 24.04

Untuk VPS 2 core / 4 GB RAM. Jalankan sebagai user biasa dengan `sudo`. Ganti:
- `game.domainkamu.com` → domain/subdomain milikmu
- `USERNAME/semut-nakal` → repo GitHub-mu
- `PASSWORD_KUAT` → kata sandi database (buat dengan `openssl rand -base64 24`)

Login Google **wajib HTTPS dan domain**, jadi langkah domain tidak bisa dilewati.

## 1. Domain
Buat record DNS **A** `game.domainkamu.com` → IP VPS. Tunggu sampai `ping game.domainkamu.com` menunjukkan IP tersebut.

## 2. Sistem & firewall
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git nginx ufw curl unzip postgresql postgresql-contrib
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
```
PostgreSQL 16 terpasang dan berjalan otomatis. Port 5432 **tidak** dibuka di firewall.

## 3. Pasang Bun (untuk semua user)
```bash
curl -fsSL https://bun.sh/install | sudo BUN_INSTALL=/usr/local bash
bun --version
```

## 4. Database
```bash
sudo -u postgres psql <<'SQL'
CREATE ROLE semut LOGIN PASSWORD 'PASSWORD_KUAT';
CREATE DATABASE semut_nakal OWNER semut;
SQL
```
Pengaturan ringan untuk 4 GB RAM:
```bash
sudo tee /etc/postgresql/16/main/conf.d/semut-nakal.conf >/dev/null <<'EOF'
listen_addresses = 'localhost'
max_connections = 50
shared_buffers = 512MB
effective_cache_size = 1536MB
work_mem = 8MB
maintenance_work_mem = 128MB
EOF
sudo systemctl restart postgresql
```

## 5. User aplikasi & kode
```bash
sudo useradd --system --create-home --home-dir /opt/semut-nakal --shell /usr/sbin/nologin semut
sudo -u semut git clone https://github.com/USERNAME/semut-nakal.git /opt/semut-nakal/app
cd /opt/semut-nakal/app
sudo -u semut cp .env.example .env
sudo -u semut nano .env
```
Isi `.env`:
```
NODE_ENV=production
PORT=3000
APP_URL=https://game.domainkamu.com
DATABASE_URL=postgres://semut:PASSWORD_KUAT@127.0.0.1:5432/semut_nakal
SESSION_SECRET=<hasil: openssl rand -base64 48>
GOOGLE_CLIENT_ID=<dari docs/07-GOOGLE-LOGIN.md>
GOOGLE_CLIENT_SECRET=<dari docs/07-GOOGLE-LOGIN.md>
AUTH_DEV_LOGIN=0
```
```bash
sudo chmod 600 /opt/semut-nakal/app/.env
sudo -u semut bun install --production --frozen-lockfile
sudo -u semut bun run build
sudo -u semut bun run db:migrate
```

## 6. Jalankan sebagai layanan systemd
```bash
sudo cp deploy/semut-nakal.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now semut-nakal
systemctl status semut-nakal
curl http://localhost:3000/health
```
Isi `deploy/semut-nakal.service`:
```ini
[Unit]
Description=Semut Nakal game server
After=network.target postgresql.service
Requires=postgresql.service

[Service]
Type=simple
User=semut
WorkingDirectory=/opt/semut-nakal/app
EnvironmentFile=/opt/semut-nakal/app/.env
ExecStart=/usr/local/bin/bun run server/index.ts
Restart=always
RestartSec=3
LimitNOFILE=65535
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=/opt/semut-nakal
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

## 7. Nginx (dengan WebSocket)
```bash
sudo cp deploy/nginx-semut-nakal.conf /etc/nginx/sites-available/semut-nakal
sudo sed -i 's/game.domainkamu.com/DOMAIN-ASLIMU/g' /etc/nginx/sites-available/semut-nakal
sudo ln -s /etc/nginx/sites-available/semut-nakal /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```
Isi `deploy/nginx-semut-nakal.conf`:
```nginx
limit_conn_zone $binary_remote_addr zone=perip:10m;
limit_req_zone  $binary_remote_addr zone=auth:10m rate=10r/m;

server {
    listen 80;
    server_name game.domainkamu.com;

    location /auth/ {
        limit_req zone=auth burst=10 nodelay;
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location /ws {
        limit_conn perip 5;
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 120s;
    }

    location / {
        limit_conn perip 20;
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```
Server hanya mempercayai `X-Real-IP` jika request datang dari 127.0.0.1.

## 8. HTTPS
```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d game.domainkamu.com
```
Lalu daftarkan `https://game.domainkamu.com/auth/google/callback` di Google (lihat `docs/07-GOOGLE-LOGIN.md`).

## 9. Backup database harian
```bash
sudo mkdir -p /var/backups/semut-nakal && sudo chown postgres /var/backups/semut-nakal
sudo cp deploy/backup-db.sh /usr/local/bin/semut-nakal-backup && sudo chmod +x /usr/local/bin/semut-nakal-backup
echo '30 3 * * * postgres /usr/local/bin/semut-nakal-backup' | sudo tee /etc/cron.d/semut-nakal-backup
```
Isi `deploy/backup-db.sh`:
```bash
#!/usr/bin/env bash
set -euo pipefail
DIR=/var/backups/semut-nakal
pg_dump -Fc semut_nakal > "$DIR/semut_nakal-$(date +%F).dump"
find "$DIR" -name '*.dump' -mtime +14 -delete
```
Sebaiknya salin backup ke tempat lain juga (penyimpanan objek atau komputer lain) secara berkala.

## 10. Update versi baru
```bash
cd /opt/semut-nakal/app
sudo -u semut git pull
sudo -u semut bun install --production --frozen-lockfile
sudo -u semut bun run build
sudo -u semut bun run db:migrate
sudo systemctl restart semut-nakal
```
Restart memutus match yang sedang berjalan; lakukan saat sepi.

## 11. Pemantauan
```bash
systemctl status semut-nakal
journalctl -u semut-nakal -f
curl https://game.domainkamu.com/health
sudo -u postgres psql semut_nakal -c "SELECT count(*) FROM users;"
```

## Pemecahan masalah
| Gejala | Cek |
|---|---|
| 502 Bad Gateway | `systemctl status semut-nakal`, `journalctl -u semut-nakal -n 100` |
| Server gagal start: env kosong | Lengkapi `.env`, cek izin baca untuk user `semut` |
| `/health` → `db:false` | `systemctl status postgresql`, `DATABASE_URL` benar |
| Login Google `redirect_uri_mismatch` | `APP_URL` harus persis `https://game.domainkamu.com` (tanpa garis miring akhir) dan terdaftar di Google |
| Sudah login tapi tidak bisa cari lawan | Header Upgrade/Connection di blok `/ws` Nginx |
| Sertifikat gagal | DNS belum mengarah ke VPS, port 80 tertutup di firewall penyedia VPS |
