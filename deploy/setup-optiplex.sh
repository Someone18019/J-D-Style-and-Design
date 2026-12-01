#!/usr/bin/env bash
# Sets up this Linux machine (Debian or Ubuntu) to host the dashboard and give it a public link.
#   1. nginx serves the site on 127.0.0.1:8080 (not reachable from your home network)
#   2. dashboard.html asks for a username and password
#   3. cloudflared opens a free Cloudflare "quick tunnel" and prints the public address
# Run it from the project folder:   sudo bash deploy/setup-optiplex.sh
# Run it again any time to publish updated files. Your password is kept.
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this with sudo:  sudo bash deploy/setup-optiplex.sh" >&2
  exit 1
fi
if ! command -v apt-get >/dev/null; then
  echo "This script needs Debian or Ubuntu (apt-get). Tell Claude which Linux you have." >&2
  exit 1
fi

SRC="$(cd "$(dirname "$0")/.." && pwd)"
SITE=/var/www/jdsd
HTPASSWD=/etc/nginx/jdsd.htpasswd
export DEBIAN_FRONTEND=noninteractive

echo "==> Installing nginx and tools"
apt-get update -y
apt-get install -y nginx apache2-utils curl gnupg
install -d /etc/nginx/snippets

echo "==> Copying the site to $SITE"
install -d "$SITE"
find "$SITE" -mindepth 1 -delete
tar -C "$SRC" --exclude=.git --exclude=.claude --exclude=deploy --exclude='*.md' --exclude=.env --exclude='*.sh' --exclude=.gitignore --exclude=node_modules -cf - . | tar -C "$SITE" -xf -
chown -R www-data:www-data "$SITE"

if [ ! -f "$HTPASSWD" ]; then
  echo "==> Choose the dashboard username and password (typed here, never stored in the project)"
  read -r -p "Username [jd]: " USERNAME
  USERNAME="${USERNAME:-jd}"
  htpasswd -B -c "$HTPASSWD" "$USERNAME"
  chmod 640 "$HTPASSWD"
  chown root:www-data "$HTPASSWD"
fi

echo "==> Configuring nginx"
# Security headers, written once and included in every location (nginx drops inherited
# add_header lines in any location that sets its own, so each location includes this file).
cat > /etc/nginx/snippets/jdsd-headers.conf <<'HEADERS'
add_header Strict-Transport-Security "max-age=31536000" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "no-referrer" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()" always;
add_header Cross-Origin-Opener-Policy "same-origin" always;
HEADERS
cat > /etc/nginx/conf.d/jdsd-limits.conf <<'LIMITS'
map $http_cf_connecting_ip $jdsd_client { default $http_cf_connecting_ip; "" $binary_remote_addr; }
limit_req_zone $jdsd_client zone=jdsd_login:10m rate=10r/m;
LIMITS
cat > /etc/nginx/sites-available/jdsd <<'NGINX'
server {
    listen 127.0.0.1:8080;
    server_name _;
    server_tokens off;
    root __SITE__;
    index index.html;
    client_max_body_size 64k;

    include snippets/jdsd-headers.conf;

    # Always check for fresh pages and the offline-cache script
    location ~* \.(html|webmanifest)$ { include snippets/jdsd-headers.conf; add_header Cache-Control "no-cache" always; try_files $uri =404; }
    location = /sw.js { include snippets/jdsd-headers.conf; add_header Cache-Control "no-cache" always; }

    # The staff dashboard needs the password (and slows down password guessing).
    # Client pages (quiz, invoice, portal, terms) stay open.
    location = /dashboard.html {
        include snippets/jdsd-headers.conf;
        add_header Cache-Control "no-store" always;
        add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'" always;
        limit_req zone=jdsd_login burst=20 nodelay;
        auth_basic "JD Dashboard";
        auth_basic_user_file __HTPASSWD__;
    }

    # Never serve hidden files
    location ~ /\. { return 404; }

    location / { include snippets/jdsd-headers.conf; try_files $uri $uri/ =404; }
}
NGINX
sed -i -e "s|__SITE__|$SITE|" -e "s|__HTPASSWD__|$HTPASSWD|" /etc/nginx/sites-available/jdsd
ln -sf /etc/nginx/sites-available/jdsd /etc/nginx/sites-enabled/jdsd
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable --now nginx
systemctl reload nginx

if ! command -v cloudflared >/dev/null; then
  echo "==> Installing cloudflared (Cloudflare's own package repository)"
  mkdir -p --mode=0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
    > /etc/apt/sources.list.d/cloudflared.list
  apt-get update -y
  apt-get install -y cloudflared
fi

echo "==> Starting the tunnel service"
cat > /etc/systemd/system/jdsd-tunnel.service <<UNIT
[Unit]
Description=Cloudflare quick tunnel for the JD dashboard
After=network-online.target nginx.service
Wants=network-online.target

[Service]
ExecStart=$(command -v cloudflared) tunnel --no-autoupdate --url http://127.0.0.1:8080
Restart=always
RestartSec=5
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectControlGroups=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable jdsd-tunnel
systemctl restart jdsd-tunnel

echo "==> Waiting for the public address..."
URL=""
for _ in $(seq 1 30); do
  URL="$(journalctl -u jdsd-tunnel --no-pager -n 100 2>/dev/null | grep -o 'https://[a-z0-9-]*\.trycloudflare\.com' | tail -n 1 || true)"
  [ -n "$URL" ] && break
  sleep 1
done

echo
if [ -n "$URL" ]; then
  echo "Public address:  $URL/dashboard.html   (asks for your username and password)"
else
  echo "No address yet. Check with:  journalctl -u jdsd-tunnel | grep trycloudflare"
fi
echo "The address changes whenever the tunnel restarts (for example after a reboot). Find the new one with:"
echo "  journalctl -u jdsd-tunnel | grep trycloudflare | tail -n 1"
