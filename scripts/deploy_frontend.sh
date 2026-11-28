#!/usr/bin/env bash
# Build frontend và tải lên InfinityFree qua FTP (ftpupload.net).
# Biến môi trường bắt buộc:
#   VITE_API_URL   URL backend trên Railway, ví dụ https://zalo-assistant.up.railway.app
#   INF_FREE_USER  FTP Username trên InfinityFree (ví dụ if0_43432861)
#   INF_FREE_PASS  FTP Password (mật khẩu tài khoản hosting)
# Tùy chọn:
#   INF_FREE_HOST  mặc định ftpupload.net
#   INF_FREE_DIR   mặc định htdocs (thư mục web gốc của InfinityFree)
set -euo pipefail

missing=()
for var in VITE_API_URL INF_FREE_USER INF_FREE_PASS; do
  if [[ -z "${!var:-}" ]]; then
    missing+=("$var")
  fi
done
if (( ${#missing[@]} > 0 )); then
  echo "Thiếu biến môi trường: ${missing[*]}" >&2
  exit 1
fi

if ! command -v lftp >/dev/null 2>&1; then
  echo "Chưa cài lftp (Ubuntu/Debian: sudo apt-get install -y lftp)" >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST="${INF_FREE_HOST:-ftpupload.net}"
REMOTE_DIR="${INF_FREE_DIR:-htdocs}"

if [[ "${SKIP_BUILD:-0}" != "1" ]]; then
  echo "→ Build frontend với VITE_API_URL=${VITE_API_URL}"
  (cd "$ROOT_DIR/frontend" && VITE_API_URL="$VITE_API_URL" npm run build)
fi

echo "→ Upload frontend/dist/ lên ftp://${HOST}/${REMOTE_DIR}"
lftp -u "${INF_FREE_USER},${INF_FREE_PASS}" "$HOST" <<EOF
set ftp:ssl-allow true
set ssl:verify-certificate no
set net:max-retries 2
mirror --reverse --delete --verbose "$ROOT_DIR/frontend/dist" "$REMOTE_DIR"
bye
EOF
echo "✓ Hoàn tất upload lên InfinityFree."
