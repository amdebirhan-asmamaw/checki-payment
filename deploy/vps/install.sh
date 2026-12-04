#!/usr/bin/env bash
# Installs the Telebirr passthrough as a systemd service on a Linux VPS (no Docker).
# Usage (as root, from the folder that holds app.cjs):
#   CHEKI_API_KEY=<long random key> bash install.sh
# Optional: PORT (default 8080), UPSTREAM_TIMEOUT_MS (default 15000)
set -euo pipefail

: "${CHEKI_API_KEY:?Set CHEKI_API_KEY (generate one with: openssl rand -hex 32)}"
PORT="${PORT:-8080}"
UPSTREAM_TIMEOUT_MS="${UPSTREAM_TIMEOUT_MS:-15000}"
APP_DIR=/opt/cheki
HERE="$(cd "$(dirname "$0")" && pwd)"

command -v node >/dev/null || { echo "Node.js 18+ is required (e.g. apt install nodejs)"; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || { echo "Node.js 18+ is required, found $(node -v)"; exit 1; }

id cheki >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin cheki
install -d -o cheki -g cheki "$APP_DIR"
install -m 0644 "$HERE/app.cjs" "$APP_DIR/app.cjs"

umask 077
cat > /etc/cheki.env <<ENV
CHEKI_API_KEY=$CHEKI_API_KEY
PORT=$PORT
UPSTREAM_TIMEOUT_MS=$UPSTREAM_TIMEOUT_MS
ENV
chmod 600 /etc/cheki.env

install -m 0644 "$HERE/cheki.service" /etc/systemd/system/cheki.service
sed -i "s#__NODE__#$(command -v node)#" /etc/systemd/system/cheki.service
systemctl daemon-reload
systemctl enable --now cheki
sleep 1
curl -fsS "http://127.0.0.1:$PORT/health" && echo && echo "cheki is running on port $PORT"
