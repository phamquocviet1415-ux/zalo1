#!/usr/bin/env bash
# Kiểm thử thực tế infinityfree/api/index.php với PHP 8.3 + MySQL 8.4 + database/schema.sql
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MYSQL_PORT="${TEST_MYSQL_PORT:-3308}"
TMP="$(mktemp -d)"
PHP_PID=""
cleanup() {
  if [[ -n "$PHP_PID" ]]; then kill "$PHP_PID" 2>/dev/null || true; fi
  rm -rf "$TMP"
}
trap cleanup EXIT

# Chờ MySQL sẵn sàng và nạp database/schema.sql
for _ in {1..20}; do
  if docker exec zalo-php-mysql mysqladmin ping -h 127.0.0.1 -ptestpass --silent >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec -i zalo-php-mysql mysql -uroot -ptestpass zalo_php_test < "$ROOT/database/schema.sql"

mkdir -p "$TMP/api"
cp "$ROOT/infinityfree/api/index.php" "$TMP/api/index.php"
cat > "$TMP/api/config.php" <<EOF
<?php
return [
  'db_host' => '127.0.0.1',
  'db_port' => ${MYSQL_PORT},
  'db_name' => 'zalo_php_test',
  'db_user' => 'root',
  'db_pass' => 'testpass',
  'app_password' => 'secret-pw',
  'zalo_bot_token' => '',
  'zalo_owner_chat_id' => '',
  'zalo_webhook_secret' => 'wh-secret',
  'timezone' => 'Asia/Ho_Chi_Minh',
];
EOF

php -l "$TMP/api/index.php" >/dev/null
php -S 127.0.0.1:18089 -t "$TMP" >/dev/null 2>&1 &
PHP_PID=$!
sleep 1

BASE="http://127.0.0.1:18089/api/index.php"

# 1. Health
curl -sf "$BASE?_route=/health" | grep -q '"status":"ok"'

# 2. Auth: sai mật khẩu -> 401; dùng X-App-Password (khi Apache ẩn Authorization) -> 200
code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE?_route=/notes")
[[ "$code" == "401" ]]
curl -sf -H "X-App-Password: secret-pw" "$BASE?_route=/auth/check" | grep -q '"ok":true'

# 3. Tạo ghi chú + lịch hẹn tiếng Việt + tra cứu + xóa
H=(-H "X-App-Password: secret-pw" -H "Content-Type: application/json")
note=$(curl -sf -X POST "${H[@]}" -d '{"title":"Wifi nhà","content":"Mật khẩu 123"}' "$BASE?_route=/notes")
echo "$note" | grep -q '"Wifi nhà"'
nid=$(echo "$note" | jq -r .id)

appt=$(curl -sf -X POST "${H[@]}" -d '{"title":"Khám răng","startsAt":"2099-12-01T02:30:00.000Z","remindMinutes":60}' "$BASE?_route=/appointments")
echo "$appt" | grep -q '"remindMinutes":60'
aid=$(echo "$appt" | jq -r .id)

curl -sf -H "X-App-Password: secret-pw" "$BASE?_route=/search&q=Wifi" | grep -q '"Wifi nhà"'

del_code=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE -H "X-App-Password: secret-pw" "$BASE?_route=/notes/$nid")
[[ "$del_code" == "204" ]]
del_appt=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE -H "X-App-Password: secret-pw" "$BASE?_route=/appointments/$aid")
[[ "$del_appt" == "204" ]]

echo "PASS: infinityfree PHP API + database/schema.sql"
