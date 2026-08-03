# New DigitalOcean Droplet ပေါ်တွင် Favourite Online Store Backend Deploy လုပ်နည်း

ဒီ guide က DigitalOcean Droplet အသစ်တစ်ခုကနေစပြီး Favourite Online Store backend ကို production API အဖြစ် deploy လုပ်ရန် step-by-step flow ဖြစ်ပါတယ်။

ဒီ backend setup:

- Node.js + Express backend
- Prisma + SQLite database
- Local build, VPS runtime only
- No image/audio/file storage
- PM2 process manager
- Nginx reverse proxy
- Certbot HTTPS

## 1. Production Architecture

```text
User / Frontend
   ↓ HTTPS
Nginx :443
   ↓ proxy_pass
Node.js API :3010
   ↓
SQLite DB: /var/lib/favourite-online-store/favourite-online-store.db
```

Production paths:

```text
Project directory: /var/www/favourite-online-store-api
Database directory: /var/lib/favourite-online-store
Database file: /var/lib/favourite-online-store/favourite-online-store.db
Backend port: 3010
PM2 app name: favourite-online-store-api
```

ဒီ guide မှာ sample domain ကို သုံးထားပါတယ်။

```text
API domain: api.yourdomain.com
Frontend URL: https://your-frontend-domain.com
```

ကိုယ့် domain နဲ့ပြောင်းသုံးပါ။

## 2. Create New DigitalOcean Droplet

DigitalOcean dashboard ထဲမှာ:

1. `Create > Droplets`
2. Image: `Ubuntu 24.04 LTS`
3. Region: user နဲ့နီးတဲ့ region ရွေးပါ။ Myanmar audience ဆို Singapore region က OK ပါ။
4. Size:
   - Minimum: `1 vCPU / 1GB RAM`
   - Safer for npm install: `2 vCPU / 2GB RAM` or higher
5. Authentication:
   - SSH key recommended
   - Password login ကို emergency အတွက်ပဲသုံးပါ
6. Hostname:

```text
favourite-online-store-api
```

Droplet created ပြီးရင် IP address ကို note လုပ်ထားပါ။

```text
Droplet IP: 203.0.113.10
```

## 3. Point DNS To Droplet

DNS provider သို့မဟုတ် Cloudflare ထဲမှာ API domain record ထည့်ပါ။

```text
Type: A
Name: api
Value: your_droplet_ip
TTL: Auto
```

Cloudflare သုံးရင် initial setup အတွက် `DNS only` နဲ့စမ်းတာပိုရှင်းပါတယ်။ HTTPS ပြီးမှ proxied ပြောင်းနိုင်ပါတယ်။

DNS resolve ဖြစ်/မဖြစ်စစ်ရန်:

```bash
nslookup api.yourdomain.com
```

## 4. SSH Into New Droplet

Local machine ကနေ login ဝင်ပါ။

```bash
ssh root@your_droplet_ip
```

ဥပမာ:

```bash
ssh root@203.0.113.10
```

Server info စစ်ပါ။

```bash
hostname
whoami
pwd
lsb_release -a
```

Root user နဲ့ deploy လုပ်မယ်ဆို guide ထဲက `sudo` မလိုပါ။ Deploy user သီးသန့်သုံးမယ်ဆို `sudo` လိုပါမယ်။

## 5. Update Server Packages

```bash
apt update
apt upgrade -y
```

Reboot required message တွေ့ရင် reboot လုပ်ပါ။

```bash
reboot
```

ပြီးရင် SSH ပြန်ဝင်ပါ။

```bash
ssh root@your_droplet_ip
```

## 6. Add Swap For Small Droplet

1GB RAM Droplet မှာ `npm ci` run တဲ့အခါ CPU/RAM spike ဖြစ်နိုင်ပါတယ်။ Swap 2GB ထည့်ထားတာ safe ပါ။

```bash
free -h
fallocate -l 2G /swapfile
chmod 600 /swapfile
mkswap /swapfile
swapon /swapfile
free -h
```

Permanent ဖြစ်အောင် `/etc/fstab` ထဲထည့်ပါ။

```bash
nano /etc/fstab
```

အောက်ပါ line ထည့်ပါ။

```fstab
/swapfile none swap sw 0 0
```

## 7. Install Required Server Packages

```bash
apt install -y curl git nginx sqlite3 certbot python3-certbot-nginx
```

Node.js 20 LTS install:

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
```

Version စစ်ပါ။

```bash
node -v
npm -v
nginx -v
sqlite3 --version
```

PM2 install:

```bash
npm install -g pm2
```

## 8. Create Project And Database Directories

```bash
mkdir -p /var/www/favourite-online-store-api
mkdir -p /var/lib/favourite-online-store
```

Root user နဲ့ app run မယ်ဆို owner ပြောင်းစရာမလိုပါ။ Deploy user သီးသန့်သုံးမယ်ဆို:

```bash
chown -R deploy:deploy /var/www/favourite-online-store-api
chown -R deploy:deploy /var/lib/favourite-online-store
```

Check:

```bash
ls -ld /var/www/favourite-online-store-api
ls -ld /var/lib/favourite-online-store
```

## 9. Clone Repository

### Public Repo

```bash
cd /var/www
git clone https://github.com/your-org/Favourite-online-store-backend.git favourite-online-store-api
cd favourite-online-store-api
```

### Private Repo With SSH Key

VPS မှာ project key ရှိ/မရှိစစ်ပါ။

```bash
ls -la ~/.ssh
```

Key မရှိသေးရင် create လုပ်ပါ။

```bash
ssh-keygen -t ed25519 -C "favourite-online-store-vps" -f ~/.ssh/id_ed25519
```

Public key ကို GitHub repo deploy key ထဲထည့်ပါ။

```bash
cat ~/.ssh/id_ed25519.pub
```

GitHub:

```text
Repo > Settings > Deploy keys > Add deploy key
```

SSH config:

```bash
nano ~/.ssh/config
```

```sshconfig
Host github-favourite-online-store
  HostName github.com
  User git
  IdentityFile ~/.ssh/id_ed25519
  IdentitiesOnly yes
```

Permissions:

```bash
chmod 700 ~/.ssh
chmod 600 ~/.ssh/config
chmod 600 ~/.ssh/id_ed25519
chmod 644 ~/.ssh/id_ed25519.pub
```

Test:

```bash
ssh -T git@github-favourite-online-store
```

Clone:

```bash
cd /var/www
git clone git@github-favourite-online-store:your-org/Favourite-online-store-backend.git favourite-online-store-api
cd favourite-online-store-api
```

Check:

```bash
git status
git branch --show-current
git remote -v
```

## 10. Create Production .env

```bash
cd /var/www/favourite-online-store-api
nano .env
```

Example:

```env
DATABASE_URL="file:/var/lib/favourite-online-store/favourite-online-store.db"

ADMIN_USERNAME="admin"
ADMIN_PASSWORD="change-this-to-a-strong-password"

JWT_SECRET="replace-with-a-long-random-production-secret"
JWT_EXPIRES_IN="8h"

PORT=3010
NODE_ENV="production"
CORS_ORIGIN="https://your-frontend-domain.com"
TRUST_PROXY=1
```

Generate JWT secret:

```bash
openssl rand -hex 32
```

Secure env file:

```bash
chmod 600 .env
```

## 11. Install Dependencies On VPS

ဒီ project မှာ local မှာ build လုပ်ပြီး `dist` ကို upload လုပ်မယ်။ ဒါပေမယ့် VPS ပေါ်မှာ runtime dependencies နဲ့ Prisma CLI အတွက် `npm ci` လိုပါတယ်။

Small Droplet မှာ lower priority နဲ့ install လုပ်ပါ။

```bash
cd /var/www/favourite-online-store-api
nice -n 15 ionice -c2 -n7 npm ci
```

If `ionice` not found:

```bash
nice -n 15 npm ci
```

Check Prisma:

```bash
ls -l node_modules/.bin/prisma
```

## 12. Build Locally And Upload Dist

VPS ပေါ်မှာ `npm run build` မလုပ်ပါ။ Local Windows machine မှာပဲ build လုပ်ပြီး `dist` upload လုပ်ပါ။

Local project folder:

```powershell
cd D:\production-level\Favourite-online-store\backend
npm run deploy:dist
```

ဒီ command က:

- `npm run typecheck`
- `npm run build`
- `dist` archive create
- `root@157.245.144.232:/var/www/favourite-online-store-api/dist` ကို upload
- PM2 restart/start

Different VPS IP သုံးရင်:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-dist.ps1 -HostName your_droplet_ip
```

Build မလုပ်ဘဲ upload ပဲလုပ်ချင်ရင်:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/deploy-dist.ps1 -NoBuild
```

## 13. Run Database Migration

VPS:

```bash
cd /var/www/favourite-online-store-api
npm run db:deploy
```

Database file စစ်ပါ။

```bash
ls -lh /var/lib/favourite-online-store
```

## 14. Start API With PM2

```bash
cd /var/www/favourite-online-store-api
pm2 start "npm run start:prod" --name favourite-online-store-api
pm2 save
```

Startup on reboot:

```bash
pm2 startup
```

Output ထဲက `sudo env PATH=... pm2 startup ...` command ကို copy/run လုပ်ပါ။ Root user ဆို `sudo` မလိုနိုင်ပါ။

Check:

```bash
pm2 status
pm2 logs favourite-online-store-api
```

Local API test:

```bash
curl -i http://127.0.0.1:3010/auth/me
```

Expected: `401 Unauthorized`

## 15. Configure Nginx

```bash
nano /etc/nginx/sites-available/favourite-online-store-api
```

Config:

```nginx
server {
    listen 80;
    listen [::]:80;

    server_name api.yourdomain.com;

    client_max_body_size 5m;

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

Enable:

```bash
ln -s /etc/nginx/sites-available/favourite-online-store-api /etc/nginx/sites-enabled/favourite-online-store-api
nginx -t
systemctl reload nginx
```

Host routing test:

```bash
curl -i -H "Host: api.yourdomain.com" http://127.0.0.1/auth/me
```

Expected: `401 Unauthorized`

## 16. Enable HTTPS

DNS must already point to Droplet IP.

```bash
certbot --nginx -d api.yourdomain.com
```

Choose redirect to HTTPS if asked.

Check:

```bash
nginx -t
systemctl reload nginx
curl -i https://api.yourdomain.com/auth/me
```

Certificate renew dry run:

```bash
certbot renew --dry-run
```

## 17. Final Checks

```bash
pm2 status
curl -i http://127.0.0.1:3010/auth/me
curl -i https://api.yourdomain.com/auth/me
ls -lh /var/lib/favourite-online-store
```

Frontend/admin app မှာ:

- Login works
- Category works
- Product works
- Checkout works
- Reports work
- Browser console မှာ CORS error မရှိ

## 18. SQLite Backup

Manual backup:

```bash
mkdir -p ~/backups/favourite-online-store
sqlite3 /var/lib/favourite-online-store/favourite-online-store.db ".backup '$HOME/backups/favourite-online-store/favourite-online-store-$(date +%F-%H%M).db'"
ls -lh ~/backups/favourite-online-store
```

Integrity check:

```bash
sqlite3 ~/backups/favourite-online-store/$(ls -t ~/backups/favourite-online-store | head -n 1) "PRAGMA integrity_check;"
```

Expected:

```text
ok
```

Daily cron:

```bash
crontab -e
```

```cron
30 2 * * * mkdir -p $HOME/backups/favourite-online-store && sqlite3 /var/lib/favourite-online-store/favourite-online-store.db ".backup '$HOME/backups/favourite-online-store/favourite-online-store-$(date +\%F-\%H\%M).db'"
45 2 * * * find $HOME/backups/favourite-online-store -name "favourite-online-store-*.db" -type f -mtime +14 -delete
```

## 19. Update Deploy Flow

Local machine:

```powershell
cd D:\production-level\Favourite-online-store\backend
npm run deploy:dist
```

VPS, only if DB schema changed:

```bash
cd /var/www/favourite-online-store-api
npm run db:deploy
pm2 restart favourite-online-store-api
```

If source code/package changed:

```bash
cd /var/www/favourite-online-store-api
git pull origin main
nice -n 15 ionice -c2 -n7 npm ci
npm run db:deploy
pm2 restart favourite-online-store-api
```

## 20. Troubleshooting

### npm ci Freezes

Add swap and run with lower priority:

```bash
free -h
swapon --show
nice -n 15 ionice -c2 -n7 npm ci
```

If still too slow, resize Droplet temporarily to `2 vCPU / 2GB RAM`, install, then resize back if needed.

### Prisma Not Found

```text
sh: 1: prisma: not found
```

Fix:

```bash
cd /var/www/favourite-online-store-api
npm ci
npm run db:deploy
```

### SQLite Permission Denied

```bash
ls -ld /var/lib/favourite-online-store
whoami
```

If using deploy user:

```bash
chown -R deploy:deploy /var/lib/favourite-online-store
```

### Port Already In Use

```bash
ss -tulpn | grep ':3010'
```

Change `.env` `PORT`, PM2, and Nginx `proxy_pass` to same new port.

### CORS Error

Check:

```bash
grep '^CORS_ORIGIN' .env
```

Correct:

```env
CORS_ORIGIN="https://your-frontend-domain.com"
```

No trailing slash.

## Quick Checklist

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
mkdir -p /var/www/favourite-online-store-api /var/lib/favourite-online-store
cd /var/www
git clone <repo-url> favourite-online-store-api
cd /var/www/favourite-online-store-api
nano .env
chmod 600 .env
nice -n 15 ionice -c2 -n7 npm ci
npm run db:deploy
pm2 start "npm run start:prod" --name favourite-online-store-api
pm2 save
nano /etc/nginx/sites-available/favourite-online-store-api
ln -s /etc/nginx/sites-available/favourite-online-store-api /etc/nginx/sites-enabled/favourite-online-store-api
nginx -t
systemctl reload nginx
certbot --nginx -d api.yourdomain.com
curl -i https://api.yourdomain.com/auth/me
```

Local Windows:

```powershell
cd D:\production-level\Favourite-online-store\backend
npm run deploy:dist
```
