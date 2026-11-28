#!/usr/bin/env bash
# Kiểm thử thực tế infinityfree/api/index.php với PHP + MySQL 8.4 + Apache
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MYSQL_PORT="${TEST_MYSQL_PORT:-3308}"
TMP="$(mktemp -d)"
PHP_PID=""
cleanup() {
  if [[ -n "$PHP_PID" ]]; then kill "$PHP_PID" 2>/dev/null || true; fi
  docker rm -f zalo-php-mysql >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

docker rm -f zalo-php-mysql >/dev/null 2>&1 || true
docker run -d --name zalo-php-mysql -e MYSQL_ROOT_PASSWORD=testpass -e MYSQL_DATABASE=zalo_php_test -p "${MYSQL_PORT}:3306" mysql:8.4 >/dev/null
for _ in {1..25}; do
  if docker exec zalo-php-mysql mysqladmin ping -h 127.0.0.1 -ptestpass --silent >/dev/null 2>&1; then break; fi
  sleep 1
done

mkdir -p "$TMP/api"
cp "$ROOT/infinityfree/api/index.php" "$TMP/api/index.php"
php -l "$TMP/api/index.php" >/dev/null

php -S 127.0.0.1:18089 -t "$TMP" >/dev/null 2>&1 &
PHP_PID=$!
sleep 1
BASE="http://127.0.0.1:18089/api/index.php"

# 1. Lỗi cú pháp trong config.php -> vẫn trả về JSON báo đúng dòng lỗi (không bị 500 rỗng)
cat > "$TMP/api/config.php" <<'EOF'
<?php
return [
  'app_password' => 'missing-comma'
  'db_host' => '127.0.0.1'
];
EOF
syn_res=$(curl -s "$BASE?_route=/health")
echo "$syn_res" | grep -q 'config.php'

# 2. config.php có UTF-8 BOM (khi lưu bằng Notepad trên Windows) + KHÔNG import schema.sql trước
#    -> /auth/check tự tạo bảng appointments & notes luôn!
printf '\xEF\xBB\xBF<?php\nreturn [\n  "db_host" => "127.0.0.1",\n  "db_port" => %d,\n  "db_name" => "zalo_php_test",\n  "db_user" => "root",\n  "db_pass" => "testpass",\n  "app_password" => "secret-pw",\n  "zalo_bot_token" => "",\n  "zalo_owner_chat_id" => "",\n  "zalo_webhook_secret" => "wh-secret",\n  "timezone" => "Asia/Ho_Chi_Minh",\n];\n' "$MYSQL_PORT" > "$TMP/api/config.php"

code=$(curl -s -o /dev/null -w "%{http_code}" "$BASE?_route=/notes")
[[ "$code" == "401" ]]

# Phải không còn byte BOM ở đầu JSON
auth_body=$(curl -sf -H "X-App-Password: secret-pw" "$BASE?_route=/auth/check")
[[ "$auth_body" == '{"ok":true}' ]]

# 3. Tạo ghi chú + lịch hẹn tiếng Việt + tra cứu + xóa (trên bảng do /auth/check vừa tự tạo)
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

# 4. Kiểm tra database/schema.sql cũng nạp sạch sẽ
docker exec -i zalo-php-mysql mysql -uroot -ptestpass zalo_php_test < "$ROOT/database/schema.sql"

echo "PASS: infinityfree PHP API (syntax catch, BOM-safe, auto-schema, CRUD, schema.sql)"
