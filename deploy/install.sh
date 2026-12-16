#!/usr/bin/env bash
# 从 GitHub Release 校验并安装 Linux x64 中转，域名可选。
set -euo pipefail
version='@VERSION@'
file="HuaPet-Relay-linux-x64-$version.tar.gz"
digest='@SHA256@'
base="https://github.com/ahappymosquito/HuaPet/releases/download/v$version"
domain="${HUAPET_DOMAIN:-}"
[ "$(uname -sm)" = 'Linux x86_64' ] || { echo 'Requires Linux x86_64 (glibc).'; exit 1; }
tmp=$(mktemp -d)
trap 'rm -f "$tmp/$file"; rmdir "$tmp"' EXIT
if [ -n "${HUAPET_ARCHIVE:-}" ]; then
  cp -- "$HUAPET_ARCHIVE" "$tmp/$file"
else
  curl --proto '=https' --proto-redir '=https' -fSL --retry 3 "$base/$file" -o "$tmp/$file"
fi
printf '%s  %s\n' "$digest" "$tmp/$file" | sha256sum -c -
if [ -n "${HUAPET_EXTRACT:-}" ]; then
  mkdir -m 700 "$HUAPET_EXTRACT"
  tar xzf "$tmp/$file" --no-same-owner -C "$HUAPET_EXTRACT"
  chmod 755 "$HUAPET_EXTRACT/node"
  "$HUAPET_EXTRACT/node" -v
  exit
fi
[ "$(id -u)" = 0 ] && [ -d /run/systemd/system ] || { echo "Run with sudo on a systemd host."; exit 1; }
root=/opt/huapet
dest="$root/$version"
[ ! -e "$root/current" ] && [ ! -L "$root/current" ] && [ ! -e "$dest" ] && [ ! -e /etc/systemd/system/huapet.service ] && [ ! -e /var/lib/huapet ] && ! id huapet >/dev/null 2>&1 || { echo 'Existing installation detected. Use the upgrade guide.'; exit 1; }
if [ -n "$domain" ]; then
  [[ "$domain" =~ ^([a-zA-Z0-9][a-zA-Z0-9-]{0,62}\.)+[a-zA-Z]{2,63}$ ]] || { echo 'Invalid HUAPET_DOMAIN'; exit 1; }
  command -v apt-get >/dev/null
  command -v ss >/dev/null
  if [ -e /etc/caddy ] || [ -e /etc/nginx ] || [ -n "$(ss -Hlnt '( sport = :80 or sport = :443 )')" ]; then
    echo "Use the default loopback installation behind your existing proxy."; exit 1
  fi
fi
install -d -m 755 "$dest"
tar xzf "$tmp/$file" --no-same-owner -C "$dest"
chmod 755 "$dest/node"
(cd "$dest" && ./node -e "require('sharp');require('node:sqlite')")
useradd --system --user-group --home-dir /var/lib/huapet --shell /usr/sbin/nologin huapet
install -d -o huapet -g huapet -m 700 /var/lib/huapet
ln -s "$dest" "$root/current"
for unit in huapet.service huapet-backup.service huapet-backup.timer; do
  sed 's|/opt/huapet/runtime/node_modules/node-linux-x64/bin/node|/opt/huapet/current/node|g' "$dest/deploy/$unit" > "/etc/systemd/system/$unit"
done
systemctl daemon-reload
systemctl enable --now huapet.service huapet-backup.timer
curl --retry-connrefused --retry 5 -fsS http://127.0.0.1:17861/readyz
echo
echo "Local console: http://127.0.0.1:17861/"
sh "$dest/deploy/setup.sh"
if [ -n "$domain" ]; then
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y caddy
  cp -n /etc/caddy/Caddyfile /etc/caddy/Caddyfile.before-huapet
  printf '%s {\n  reverse_proxy 127.0.0.1:17861\n}\n' "$domain" >/etc/caddy/Caddyfile
  caddy validate --config /etc/caddy/Caddyfile
  systemctl enable --now caddy
  systemctl reload caddy
  echo "Waiting for HTTPS (check DNS and ports 80/443)..."
  curl --retry 6 --retry-all-errors -fsS --max-time 10 "https://$domain/readyz"
  echo " Console: https://$domain/"
fi
