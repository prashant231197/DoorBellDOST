#!/data/data/com.termux/files/usr/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Acquire Termux wake-lock so Android does not sleep CPU when screen is off
if command -v termux-wake-lock >/dev/null 2>&1; then
  termux-wake-lock || true
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js not installed. Run: pkg install nodejs -y"
  exit 1
fi

if ! command -v cloudflared >/dev/null 2>&1; then
  echo "Error: cloudflared not installed. Run: pkg install cloudflared -y"
  exit 1
fi

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
NODE_MINOR=$(node -p "process.versions.node.split('.')[1]")
SQLITE_FLAG=""
if [ "$NODE_MAJOR" -lt 22 ] || { [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 5 ]; }; then
  echo "Error: Node.js >= 22.5 is required for built-in SQLite. Current: $(node -v)"
  exit 1
fi
if [ "$NODE_MAJOR" -eq 22 ] && [ "$NODE_MINOR" -lt 13 ]; then
  SQLITE_FLAG="--experimental-sqlite"
fi

export HOST="127.0.0.1"
export PORT="${PORT:-4546}"

echo "Starting DoorbellDost SQLite API on http://${HOST}:${PORT} (Node $(node -v))..."

# Auto-restart loop for Node server
(
  while true; do
    node $SQLITE_FLAG "$SCRIPT_DIR/index.js" || true
    echo "[DoorbellDost] Server exited; restarting in 2s..."
    sleep 2
  done
) &
NODE_LOOP_PID=$!

cleanup() {
  echo "Stopping DoorbellDost server & tunnel..."
  kill "$NODE_LOOP_PID" 2>/dev/null || true
  pkill -P "$NODE_LOOP_PID" 2>/dev/null || true
  if command -v termux-wake-unlock >/dev/null 2>&1; then
    termux-wake-unlock || true
  fi
}
trap cleanup EXIT INT TERM

sleep 2
echo "Starting Cloudflare Free Tunnel -> http://${HOST}:${PORT}"
echo "Copy the https://....trycloudflare.com URL shown below into src/config/apiConfig.ts!"

if [ -n "${CF_TUNNEL_TOKEN:-}" ]; then
  exec cloudflared tunnel --no-autoupdate run --token "$CF_TUNNEL_TOKEN"
else
  exec cloudflared tunnel --no-autoupdate --url "http://${HOST}:${PORT}"
fi
