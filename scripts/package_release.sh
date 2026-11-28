#!/usr/bin/env bash
# Đóng gói toàn bộ ứng dụng thành file zalo-infinityfree-package.zip sẵn sàng tải về máy Windows.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_ZIP="${1:-$ROOT/zalo-infinityfree-package.zip}"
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

# 2. database/schema.sql (Import vào phpMyAdmin trên InfinityFree)
cp "$ROOT/database/schema.sql" "$STAGE/database/schema.sql"

# 3. backend-railway/ (Tùy chọn khi muốn chạy nhắc hẹn ngầm 24/7 trên Railway)
rsync -a --exclude='node_modules' --exclude='.env' --exclude='coverage' "$ROOT/backend/" "$STAGE/backend-railway/"

# 4. Hướng dẫn ngắn gọn dễ làm trên Windows
cat > "$STAGE/HUONG_DAN_INFINITYFREE.txt" <<'EOF'
===============================================================================
HƯỚNG DẪN ĐƯA APP & DATABASE LÊN INFINITYFREE (3 BƯỚC)
===============================================================================

Cấu trúc thư mục sau khi giải nén:
  - htdocs/             : Toàn bộ code Web + PHP API để up lên InfinityFree
  - database/schema.sql : File tạo bảng MySQL (appointments, notes)
  - backend-railway/    : (Tùy chọn) Backend Node.js chạy 24/7 trên Railway

-------------------------------------------------------------------------------
BƯỚC 1: NẠP DATABASE LÊN INFINITYFREE (phpMyAdmin)
-------------------------------------------------------------------------------
1. Đăng nhập trang quản trị InfinityFree -> mục "MySQL Databases".
2. Bấm "phpMyAdmin" cạnh database của bạn (ví dụ: if0_xxxxxxx_kha).
3. Chọn thẻ "Import" -> bấm "Choose File" -> chọn file:
     database/schema.sql
4. Bấm nút "Import" (hoặc "Go") ở cuối trang -> báo xanh là xong.

-------------------------------------------------------------------------------
BƯỚC 2: ĐIỀN THÔNG TIN KẾT NỐI TRƯỚC KHI UPLOAD
-------------------------------------------------------------------------------
Mở file `htdocs/api/config.php` bằng Notepad và sửa các dòng:
  - 'db_host'        => Hostname MySQL của InfinityFree (vd: sql308.infinityfree.com)
  - 'db_name'        => Tên database (vd: if0_xxxxxxx_kha)
  - 'db_user'        => Username MySQL (vd: if0_xxxxxxx)
  - 'db_pass'        => Mật khẩu MySQL của bạn
  - 'app_password'   => Tự đặt mật khẩu để đăng nhập vào web (vd: 123456abc)
  - 'zalo_bot_token' => Token lấy từ https://bot.zaloplatforms.com

Lưu file `htdocs/api/config.php` lại.

-------------------------------------------------------------------------------
BƯỚC 3: UPLOAD LÊN INFINITYFREE
-------------------------------------------------------------------------------
1. Mở File Manager của InfinityFree (hoặc dùng FileZilla kết nối ftpupload.net).
2. Đi vào thư mục `htdocs/` trên hosting (xóa file index2.html mặc định nếu có).
3. Upload TOÀN BỘ các file và thư mục BÊN TRONG thư mục `htdocs/` của gói này lên:
     - .htaccess        (quan trọng: nhớ upload cả file có dấu chấm này)
     - config.js
     - icon.svg
     - index.html
     - thư mục assets/
     - thư mục api/     (bên trong có .htaccess, config.php, index.php)
4. Mở địa chỉ web InfinityFree trên điện thoại -> nhập mật khẩu `app_password`
   đã đặt ở Bước 2 để dùng ngay!

-------------------------------------------------------------------------------
LẤY CHAT ID ĐỂ BOT ZALO NHẮN TIN CHO BẠN
-------------------------------------------------------------------------------
1. Mở Zalo trên điện thoại, nhắn chữ `id` cho Bot của bạn, rồi mở trang web của bạn.
2. Bot sẽ trả lời: `Chat ID của bạn: <một dãy số>`.
3. Điền dãy số đó vào dòng `'zalo_owner_chat_id'` trong `htdocs/api/config.php` trên hosting.

LƯU Ý QUAN TRỌNG VỀ GIỚI HẠN GÓI MIỄN PHÍ INFINITYFREE:
- Gói miễn phí của InfinityFree đã tắt tính năng Cron Job chạy ngầm và bật lớp
  chặn JavaScript (`aes.js`) đối với mọi webhook gọi từ bên ngoài vào.
- Vì vậy nếu CHỈ dùng InfinityFree: Web Lịch hẹn / Ghi chú / Tra cứu + MySQL
  hoạt động đầy đủ, nhưng Bot Zalo chỉ quét nhắc hẹn và trả lời tin nhắn trong
  lúc bạn đang mở trang web trên trình duyệt.
- Nếu bạn muốn Bot Zalo tự nhắc việc & trả lời tin nhắn 24/7 kể cả khi tắt máy:
  hãy chạy thêm thư mục `backend-railway/` trên Railway (xem README.md) rồi điền
  địa chỉ Railway vào file `htdocs/config.js`.
===============================================================================
EOF

rm -f "$OUT_ZIP"
(cd "$STAGE" && zip -qr "$OUT_ZIP" .)
echo "✓ Đã đóng gói: $OUT_ZIP ($(du -h "$OUT_ZIP" | cut -f1))"
