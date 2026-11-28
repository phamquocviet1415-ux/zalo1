#!/usr/bin/env bash
# Đóng gói toàn bộ ứng dụng thành file release/zalo-infinityfree-package.zip sẵn sàng tải về máy Windows.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
mkdir -p "$ROOT/release"
OUT_ZIP="${1:-$ROOT/release/zalo-infinityfree-package.zip}"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

echo "→ Build giao diện frontend..."
(cd "$ROOT/frontend" && VITE_API_URL="" npm run build >/dev/null)

mkdir -p "$STAGE/htdocs/api" "$STAGE/database" "$STAGE/backend-railway"

# 1. htdocs/ (Frontend build + PHP API cho InfinityFree)
cp -a "$ROOT/frontend/dist/." "$STAGE/htdocs/"
cp "$ROOT/infinityfree/api/.htaccess" "$STAGE/htdocs/api/.htaccess"
cp "$ROOT/infinityfree/api/index.php" "$STAGE/htdocs/api/index.php"
cp "$ROOT/infinityfree/api/config.example.php" "$STAGE/htdocs/api/config.php"

# 2. database/schema.sql (Dự phòng import thủ công vào phpMyAdmin)
cp "$ROOT/database/schema.sql" "$STAGE/database/schema.sql"

# 3. backend-railway/ (Tùy chọn khi muốn chạy nhắc hẹn ngầm 24/7 trên Railway)
rsync -a --exclude='node_modules' --exclude='.env' --exclude='coverage' "$ROOT/backend/" "$STAGE/backend-railway/"

# 4. Hướng dẫn ngắn gọn dễ làm trên Windows
cat > "$STAGE/HUONG_DAN_INFINITYFREE.txt" <<'EOF'
===============================================================================
HƯỚNG DẪN ĐƯA APP & DATABASE LÊN INFINITYFREE (CHỈ 2 BƯỚC BẮT BUỘC)
===============================================================================

Cấu trúc thư mục sau khi giải nén:
  - htdocs/             : Toàn bộ code Web + PHP API để up lên InfinityFree
  - database/schema.sql : File tạo bảng MySQL (dự phòng nếu muốn import tay)
  - backend-railway/    : (Tùy chọn) Backend Node.js chạy 24/7 trên Railway

-------------------------------------------------------------------------------
BƯỚC 1: ĐIỀN THÔNG TIN KẾT NỐI TRƯỚC KHI UPLOAD
-------------------------------------------------------------------------------
Mở file `htdocs\api\config.php` bằng Notepad và điền các dòng:
  - 'db_host'        => Hostname MySQL của InfinityFree (vd: sql308.infinityfree.com)
  - 'db_name'        => Tên database (vd: if0_xxxxxxx_kha)
  - 'db_user'        => Username MySQL (vd: if0_xxxxxxx)
  - 'db_pass'        => Mật khẩu MySQL của bạn
  - 'app_password'   => Tự đặt mật khẩu để đăng nhập vào web (vd: 123456abc)
  - 'zalo_bot_token' => Token lấy từ https://bot.zaloplatforms.com

Lưu file `htdocs\api\config.php` lại (không cần sửa `htdocs\config.js`!).

-------------------------------------------------------------------------------
BƯỚC 2: UPLOAD LÊN INFINITYFREE
-------------------------------------------------------------------------------
1. Mở File Manager của InfinityFree (hoặc FileZilla kết nối ftpupload.net).
2. Đi vào thư mục `htdocs/` trên hosting (xóa file index2.html mặc định nếu có).
3. Upload TOÀN BỘ các file và thư mục BÊN TRONG `htdocs\` lên sao cho cấu trúc
   trên hosting đúng như sau:
     htdocs/
       ├── index.html
       ├── config.js
       ├── icon.svg
       ├── .htaccess
       ├── assets/
       │     ├── index-....js
       │     └── index-....css
       └── api/
             ├── index.php
             ├── config.php
             └── .htaccess

4. Mở địa chỉ web InfinityFree trên điện thoại/máy tính -> nhập `app_password`
   đã đặt ở Bước 1!
   * Lưu ý: Ngay lần đăng nhập đầu tiên, `api/index.php` sẽ TỰ ĐỘNG tạo 2 bảng
     `appointments` và `notes` trong MySQL cho bạn (hoặc bạn có thể import thủ
     công file `database/schema.sql` trong phpMyAdmin đều được).

-------------------------------------------------------------------------------
LẤY CHAT ID ĐỂ BOT ZALO NHẮN TIN CHO BẠN
-------------------------------------------------------------------------------
1. Mở Zalo trên điện thoại, nhắn chữ `id` cho Bot của bạn, rồi mở trang web.
2. Bot sẽ trả lời: `Chat ID của bạn: <một dãy số>`.
3. Điền dãy số đó vào `'zalo_owner_chat_id'` trong `htdocs/api/config.php`.
===============================================================================
EOF

rm -f "$OUT_ZIP"
(cd "$STAGE" && zip -qr "$OUT_ZIP" .)
echo "✓ Đã đóng gói: $OUT_ZIP ($(du -h "$OUT_ZIP" | cut -f1))"
