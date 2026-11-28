#!/usr/bin/env bash
# Kiểm thử scripts/deploy_frontend.sh với lftp giả lập.
set -euo pipefail

SCRIPT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/deploy_frontend.sh"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# 1. Thiếu biến môi trường -> phải báo lỗi và thoát khác 0
if env -i PATH="$PATH" bash "$SCRIPT" >/dev/null 2>&1; then
  echo "FAIL: phải từ chối khi thiếu biến môi trường" >&2
  exit 1
fi

# 2. Thiếu lftp -> phải báo lỗi
if env -i PATH="/bin:/usr/bin" VITE_API_URL="https://x.up.railway.app" INF_FREE_USER="u" INF_FREE_PASS="p" SKIP_BUILD=1 bash "$SCRIPT" >/dev/null 2>&1; then
  echo "FAIL: phải từ chối khi không có lftp" >&2
  exit 1
fi

# 3. Có lftp giả lập -> gọi đúng host, user và lệnh mirror tới htdocs
cat > "$TMP/lftp" <<EOF
#!/usr/bin/env bash
printf 'ARGS:%s\n' "\$*" > "$TMP/call.txt"
cat >> "$TMP/call.txt"
EOF
chmod +x "$TMP/lftp"

PATH="$TMP:$PATH" \
  VITE_API_URL="https://api.example.com" \
  INF_FREE_USER="if0_user" \
  INF_FREE_PASS="secret" \
  SKIP_BUILD=1 \
  bash "$SCRIPT" >/dev/null

grep -q "ARGS:-u if0_user,secret ftpupload.net" "$TMP/call.txt"
grep -q 'mirror --reverse --delete --verbose .*frontend/dist" "htdocs"' "$TMP/call.txt"
echo "PASS: deploy_frontend.sh"
