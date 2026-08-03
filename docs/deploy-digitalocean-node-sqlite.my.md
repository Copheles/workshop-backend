# Mobile Cloud POS API Deploy Guide For DigitalOcean, Node.js, Prisma, SQLite

This guide is for deploying the Mobile Cloud POS backend API on an existing DigitalOcean Ubuntu VPS.

The backend uses Node.js, Express, Prisma, SQLite, PM2, Nginx, and Certbot HTTPS.

## 1. Production Values

Use these values for this project:

```text
Project directory: /var/www/mobile-cloud-pos-api
Database directory: /var/lib/mobile-cloud-pos
Database file: /var/lib/mobile-cloud-pos/prod.db
DATABASE_URL: file:/var/lib/mobile-cloud-pos/prod.db
Backend port: 3010
PM2 app name: mobile-cloud-pos-api
Nginx site name: mobile-cloud-pos-api
```

Replace these placeholders with your real values:

```text
Droplet IP: your_droplet_ip
API domain: api.yourdomain.com
Frontend URL: https://your-frontend-domain.com
Git repository URL: your_repo_url
```

## 2. What The Main Commands Do

### npm ci

Run on the VPS inside the project folder:

```bash
cd /var/www/mobile-cloud-pos-api
npm ci
```

This removes/recreates `node_modules`, installs exactly from `package-lock.json`, and runs `postinstall`. In this project `postinstall` runs `prisma generate`.

`npm ci` does not create the SQLite tables by itself.

### npm run db:deploy

Run on the VPS:

```bash
cd /var/www/mobile-cloud-pos-api
npm run db:deploy
```

This runs:

```bash
prisma migrate deploy
```

With this `.env` value:

```env
DATABASE_URL="file:/var/lib/mobile-cloud-pos/prod.db"
```

the SQLite database file will be:

```text
/var/lib/mobile-cloud-pos/prod.db
```

`npm run db:deploy` does not create a new migration file. It applies existing migration files from `prisma/migrations` to the production database.

### npm run deploy:dist

Run from your local Windows backend folder:

```powershell
cd D:\production-level\mobile-shop-pos\backend
npm run deploy:dist
```

This runs typecheck/build locally, uploads the compiled `dist` folder to the VPS, replaces `/var/www/mobile-cloud-pos-api/dist`, creates `/var/lib/mobile-cloud-pos` if missing, and restarts or starts PM2 app `mobile-cloud-pos-api`.

It does not upload `.env`, `node_modules`, or the SQLite database.

## 3. SSH Into VPS

```bash
ssh root@your_droplet_ip
```

Check server info:

```bash
hostname
whoami
pwd
lsb_release -a
```

Ubuntu 22.04 or 24.04 is OK.

## 4. Install Server Packages

```bash
apt update
apt upgrade -y
apt install -y curl git nginx sqlite3 certbot python3-certbot-nginx
```

Install Node.js 20:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
```

Check versions:

```bash
node -v
npm -v
nginx -v
sqlite3 --version
```

Install PM2:

```bash
npm install -g pm2
```

## 5. Add Swap For 1GB VPS

If your VPS has 1GB RAM, add swap before `npm ci`:

```bash
free -h
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
free -h
```

Make it permanent:

```bash
nano /etc/fstab
```

Add:

```fstab
/swapfile none swap sw 0 0
```

## 6. Create Project And Database Directories

```bash
mkdir -p /var/www/mobile-cloud-pos-api
mkdir -p /var/lib/mobile-cloud-pos
```

If using a deploy user instead of root:

```bash
chown -R deploy:deploy /var/www/mobile-cloud-pos-api
chown -R deploy:deploy /var/lib/mobile-cloud-pos
```

Check:

```bash
ls -ld /var/www/mobile-cloud-pos-api
ls -ld /var/lib/mobile-cloud-pos
```

## 7. Clone Or Update Repository

Clone the backend repository:

```bash
cd /var/www
git clone your_repo_url mobile-cloud-pos-api
cd /var/www/mobile-cloud-pos-api
```

Check:

```bash
git status
git branch --show-current
git remote -v
```

For later updates:

```bash
cd /var/www/mobile-cloud-pos-api
git pull origin main
```

## 8. Create Production .env

```bash
cd /var/www/mobile-cloud-pos-api
nano .env
```

Use this template:

```env
DATABASE_URL="file:/var/lib/mobile-cloud-pos/prod.db"

ADMIN_USERNAME="admin"
ADMIN_PASSWORD="change-this-to-a-strong-password"

JWT_SECRET="replace-with-a-long-random-production-secret"
JWT_EXPIRES_IN="8h"

PORT=3010
NODE_ENV="production"
CORS_ORIGIN="https://your-frontend-domain.com"
TRUST_PROXY=1
```

Generate a strong JWT secret:

```bash
openssl rand -hex 32
```

Secure the env file:

```bash
chmod 600 .env
```

Important notes:

- Do not commit `.env` to Git.
- Do not put the SQLite file inside `/var/www/mobile-cloud-pos-api`.
- Keep `DATABASE_URL` absolute: `file:/var/lib/mobile-cloud-pos/prod.db`.

## 9. Install Dependencies On VPS

```bash
cd /var/www/mobile-cloud-pos-api
nice -n 15 ionice -c2 -n7 npm ci
```

If `ionice` is not available:

```bash
nice -n 15 npm ci
```

Check Prisma CLI:

```bash
ls -l node_modules/.bin/prisma
```

## 10. Deploy Built Dist From Local Windows

On your local machine:

```powershell
cd D:\production-level\mobile-shop-pos\backend
npm run deploy:dist
```

If the VPS IP changes:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-dist.ps1 -HostName your_droplet_ip
```

If you already built locally and only want to upload existing `dist`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-dist.ps1 -NoBuild
```

The deploy script defaults should be:

```text
RemoteDir: /var/www/mobile-cloud-pos-api
RemoteDbDir: /var/lib/mobile-cloud-pos
Pm2Name: mobile-cloud-pos-api
```

## 11. Run Database Migration

On the VPS:

```bash
cd /var/www/mobile-cloud-pos-api
npm run db:deploy
```

Check the database file:

```bash
ls -lh /var/lib/mobile-cloud-pos
```

Expected file:

```text
/var/lib/mobile-cloud-pos/prod.db
```

Optional seed:

```bash
npm run db:seed
```

Run seed only if you want demo categories, products, customers, and suppliers.

## 12. Start API With PM2

```bash
cd /var/www/mobile-cloud-pos-api
pm2 start "npm run start:prod" --name mobile-cloud-pos-api
pm2 save
```

Enable PM2 startup on reboot:

```bash
pm2 startup
```

PM2 will print a command. Copy and run that command.

Check:

```bash
pm2 status
pm2 logs mobile-cloud-pos-api
```

Local API test:

```bash
curl -i http://127.0.0.1:3010/auth/me
```

Expected result is usually `401 Unauthorized`, because you are not logged in.

## 13. Configure Nginx

Create Nginx site:

```bash
nano /etc/nginx/sites-available/mobile-cloud-pos-api
```

Config:

```nginx
server {
    listen 80;
    listen [::]:80;

    server_name api.yourdomain.com;

    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:3010;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable site:

```bash
ln -s /etc/nginx/sites-available/mobile-cloud-pos-api /etc/nginx/sites-enabled/mobile-cloud-pos-api
nginx -t
systemctl reload nginx
```

Host routing test:

```bash
curl -i -H "Host: api.yourdomain.com" http://127.0.0.1/auth/me
```

Expected result is usually `401 Unauthorized`.

## 14. Enable HTTPS

Make sure DNS points to your Droplet first.

```bash
certbot --nginx -d api.yourdomain.com
```

Choose redirect to HTTPS if Certbot asks.

Check:

```bash
nginx -t
systemctl reload nginx
curl -i https://api.yourdomain.com/auth/me
```

Test renew:

```bash
certbot renew --dry-run
```

## 15. Final Checks

```bash
pm2 status
pm2 logs mobile-cloud-pos-api
curl -i http://127.0.0.1:3010/auth/me
curl -i https://api.yourdomain.com/auth/me
ls -lh /var/lib/mobile-cloud-pos
```

Frontend checks:

- Login works
- Categories work
- Products work
- Stock movements work
- Checkout works
- Reports work
- Browser console has no CORS error

## 16. SQLite Backup

Windows dev machine: copy live DB to local `backend/prod.db` (safe remote `.backup`, backs up existing local file):

```powershell
cd backend
npm run db:pull-prod
```

Create backup directory:

```bash
mkdir -p ~/backups/mobile-cloud-pos
```

Manual backup:

```bash
sqlite3 /var/lib/mobile-cloud-pos/prod.db ".backup '$HOME/backups/mobile-cloud-pos/mobile-cloud-pos-$(date +%F-%H%M).db'"
```

Check:

```bash
ls -lh ~/backups/mobile-cloud-pos
```

Integrity check:

```bash
sqlite3 ~/backups/mobile-cloud-pos/$(ls -t ~/backups/mobile-cloud-pos | head -n 1) "PRAGMA integrity_check;"
```

Expected:

```text
ok
```

Daily backup cron:

```bash
crontab -e
```

Add:

```cron
30 2 * * * mkdir -p $HOME/backups/mobile-cloud-pos && sqlite3 /var/lib/mobile-cloud-pos/prod.db ".backup '$HOME/backups/mobile-cloud-pos/mobile-cloud-pos-$(date +\%F-\%H\%M).db'"
45 2 * * * find $HOME/backups/mobile-cloud-pos -name "mobile-cloud-pos-*.db" -type f -mtime +14 -delete
```

Also enable DigitalOcean Droplet backup or snapshots.

## 17. Update Deploy Flow

For normal code deploy, run on local Windows:

```powershell
cd D:\production-level\mobile-shop-pos\backend
npm run deploy:dist
```

On the VPS, if package files or migrations changed:

```bash
cd /var/www/mobile-cloud-pos-api
git pull origin main
nice -n 15 ionice -c2 -n7 npm ci
npm run db:deploy
pm2 restart mobile-cloud-pos-api
```

If only `dist` changed and no database/package change:

```bash
pm2 restart mobile-cloud-pos-api
```

## 18. Rollback

Check recent commits:

```bash
cd /var/www/mobile-cloud-pos-api
git log --oneline -5
```

Checkout previous commit:

```bash
git checkout previous_commit_hash
```

Reinstall and restart:

```bash
npm ci
npm run db:deploy
pm2 restart mobile-cloud-pos-api
```

If database restore is needed, stop app first:

```bash
pm2 stop mobile-cloud-pos-api
cp /var/lib/mobile-cloud-pos/prod.db /var/lib/mobile-cloud-pos/prod.db.broken
cp ~/backups/mobile-cloud-pos/backup-file.db /var/lib/mobile-cloud-pos/prod.db
pm2 start mobile-cloud-pos-api
```

## 19. Troubleshooting

### PM2 App Crashed

```bash
pm2 status
pm2 logs mobile-cloud-pos-api
```

Common causes:

- `.env` missing
- `DATABASE_URL` wrong
- `/var/lib/mobile-cloud-pos` permission denied
- `JWT_SECRET` shorter than 16 characters
- `dist/src/index.js` missing
- `npm ci` was not run on the VPS

### SQLite Permission Denied

```bash
ls -ld /var/lib/mobile-cloud-pos
ls -lh /var/lib/mobile-cloud-pos
whoami
```

If using deploy user:

```bash
chown -R deploy:deploy /var/lib/mobile-cloud-pos
```

If using root:

```bash
chown -R root:root /var/lib/mobile-cloud-pos
```

Restart:

```bash
pm2 restart mobile-cloud-pos-api
```

### Port Already In Use

```bash
ss -tulpn | grep ':3010'
```

If another app uses `3010`, change `.env` `PORT` and Nginx `proxy_pass` to the same new port.

Then:

```bash
pm2 restart mobile-cloud-pos-api
nginx -t
systemctl reload nginx
```

### Prisma Migration Failed

```bash
cd /var/www/mobile-cloud-pos-api
npx prisma migrate status
npm run db:deploy
```

Check `.env`:

```bash
grep '^DATABASE_URL' .env
```

Expected:

```env
DATABASE_URL="file:/var/lib/mobile-cloud-pos/prod.db"
```

### CORS Error

Check:

```bash
grep '^CORS_ORIGIN' .env
```

Correct:

```env
CORS_ORIGIN="https://your-frontend-domain.com"
```

Do not add a trailing slash.

Restart:

```bash
pm2 restart mobile-cloud-pos-api
```

### Nginx Config Failed

```bash
nginx -t
nginx -T
```

Edit:

```bash
nano /etc/nginx/sites-available/mobile-cloud-pos-api
```

Reload:

```bash
nginx -t
systemctl reload nginx
```

### API Domain Not Resolving

Check DNS:

```bash
nslookup api.yourdomain.com
```

Server-side Nginx routing test:

```bash
curl -i -H "Host: api.yourdomain.com" http://127.0.0.1/auth/me
```

If this works but public HTTPS does not, check DNS, Cloudflare, firewall, or Certbot.

### npm ci Freezes On 1GB VPS

Check memory:

```bash
free -h
swapon --show
```

Run lower priority:

```bash
nice -n 15 ionice -c2 -n7 npm ci
```

If it still freezes, temporarily resize the VPS to 2GB RAM, run install/deploy, then resize back if needed.

## 20. Quick Checklist

VPS:

```bash
ssh root@your_droplet_ip
apt update
apt upgrade -y
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
apt install -y curl git nginx sqlite3 certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
npm install -g pm2
mkdir -p /var/www/mobile-cloud-pos-api /var/lib/mobile-cloud-pos
cd /var/www
git clone your_repo_url mobile-cloud-pos-api
cd /var/www/mobile-cloud-pos-api
nano .env
chmod 600 .env
nice -n 15 ionice -c2 -n7 npm ci
npm run db:deploy
pm2 start "npm run start:prod" --name mobile-cloud-pos-api
pm2 save
nano /etc/nginx/sites-available/mobile-cloud-pos-api
ln -s /etc/nginx/sites-available/mobile-cloud-pos-api /etc/nginx/sites-enabled/mobile-cloud-pos-api
nginx -t
systemctl reload nginx
certbot --nginx -d api.yourdomain.com
curl -i https://api.yourdomain.com/auth/me
```

Local Windows:

```powershell
cd D:\production-level\mobile-shop-pos\backend
npm run deploy:dist
```
