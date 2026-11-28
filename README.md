# Trợ lý Zalo – Lịch hẹn, Ghi chú & Tra cứu

Ứng dụng web ưu tiên di động (React + Vite) kết nối với **Zalo Bot Platform**:

- **Lịch hẹn**: tạo/sửa/xóa lịch, chọn nhanh *Hôm nay / Ngày mai* và mốc nhắc (*Đúng giờ, 15 phút, 30 phút, 1 giờ, 1 ngày*). Cron trên server gửi tin nhắn Zalo trước giờ hẹn.
- **Ghi chú**: lưu thông tin cá nhân (wifi, biển số xe, số tài khoản, ghi nhớ…).
- **Tra cứu**: tìm nhanh trên cả lịch hẹn và ghi chú (không phân biệt hoa/thường hay dấu tiếng Việt), trên web hoặc nhắn thẳng cho bot Zalo.

## Kiến trúc

```text
[Điện thoại / Trình duyệt]
   │  HTTPS (Bearer APP_PASSWORD)
   ▼
[InfinityFree: htdocs/]  ── tĩnh: frontend/dist/ (React + Vite)
   │
   ▼
[Railway: backend/]      ── Node.js + Express + node-cron
   ├── MySQL trên Railway (bảng appointments, notes – tự tạo khi khởi động)
   └── Zalo Bot Platform (https://bot-api.zaloplatforms.com)
          ├── POST /bot<TOKEN>/sendMessage  (nhắc việc & trả lời tra cứu)
          └── POST /api/zalo/webhook        (xác thực X-Bot-Api-Secret-Token)
```

## Cấu trúc thư mục

- [`frontend/`](frontend/) – giao diện React + Vite + Vitest.
- [`backend/`](backend/) – Express API, MySQL repository, Zalo bot & cron nhắc hẹn, Jest tests.
- [`scripts/deploy_frontend.sh`](scripts/deploy_frontend.sh) – build và đẩy `frontend/dist/` lên InfinityFree qua FTP.

## Triển khai từng bước

### 1. Backend + MySQL trên Railway

1. Tạo project mới trên [Railway](https://railway.com) → **Add a Service → Database → MySQL**.
2. Trong cùng project, chọn **Add a Service → GitHub Repo** → chọn repo `zalo1`.
3. Vào mục **Settings** của service Node.js:
   - **Root Directory**: `backend` (Railway sẽ tự đọc [`backend/railway.json`](backend/railway.json)).
   - **Networking → Generate Domain** để lấy địa chỉ HTTPS công khai, ví dụ `https://zalo1-production.up.railway.app`.
4. Vào mục **Variables** của service Node.js và đặt các biến sau:

| Biến | Giá trị |
|---|---|
| `MYSQL_URL` | `${{MySQL.MYSQL_URL}}` *(tham chiếu trực tiếp sang service MySQL trên Railway)* |
| `APP_PASSWORD` | Mật khẩu đăng nhập web do bạn tự chọn |
| `ZALO_BOT_TOKEN` | Token bot lấy từ `https://bot.zaloplatforms.com` |
| `ZALO_WEBHOOK_SECRET` | Chuỗi bí mật tự chọn (8–256 ký tự, ví dụ sinh bằng `openssl rand -hex 24`) |
| `ZALO_OWNER_CHAT_ID` | Để trống ở lần chạy đầu; điền ở bước 2 bên dưới |
| `FRONTEND_ORIGIN` | Domain InfinityFree của bạn (ví dụ `https://tenban.infinityfreeapp.com`), hoặc `*` khi thử nghiệm |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` |

Khi service khởi động, bảng `appointments` và `notes` sẽ được tạo tự động. Kiểm tra nhanh bằng cách mở `https://<domain-railway>/api/health` → nhận `{"status":"ok"}`.

### 2. Đăng ký Webhook Zalo & lấy Chat ID chủ sở hữu

1. Chạy lệnh đăng ký webhook (từ máy tính của bạn hoặc Railway CLI):
   ```bash
   cd backend
   ZALO_BOT_TOKEN="<token>" \
   ZALO_WEBHOOK_SECRET="<chuỗi-bí-mật-ở-bước-1>" \
   PUBLIC_URL="https://<domain-railway>" \
   npm run set-webhook
   ```
2. Mở ứng dụng **Zalo**, tìm bot của bạn và nhắn `id`.
3. Bot sẽ trả về `🆔 Chat ID của bạn: <dãy_số>`. Sao chép giá trị này vào biến `ZALO_OWNER_CHAT_ID` trên Railway. Từ thời điểm đó chỉ tài khoản Zalo của bạn mới tra cứu được dữ liệu và nhận tin nhắc hẹn.

### 3. Đưa giao diện lên InfinityFree

**Cách 1 – tải thủ công (đơn giản nhất):**

```bash
cd frontend
VITE_API_URL="https://<domain-railway>" npm run build
```

Mở **File Manager** của InfinityFree, vào thư mục `htdocs/` và tải toàn bộ nội dung bên trong `frontend/dist/` lên (gồm `index.html`, `icon.svg`, `.htaccess` và thư mục `assets/`).

**Cách 2 – tự động qua FTP bằng script:**

```bash
VITE_API_URL="https://<domain-railway>" \
INF_FREE_USER="<ftp-username>" \
INF_FREE_PASS="<ftp-password>" \
bash scripts/deploy_frontend.sh
```

## Các lệnh nhắn cho Bot Zalo

| Bạn nhắn | Bot trả lời |
|---|---|
| `hôm nay` | Danh sách lịch hẹn hôm nay |
| `ngày mai` | Danh sách lịch hẹn ngày mai |
| `lịch` | Lịch hẹn trong 7 ngày tới |
| `ghi chú` | 5 ghi chú mới nhất |
| `tìm <từ khóa>` *(hoặc gõ thẳng từ khóa)* | Tra cứu ghi chú & lịch hẹn (có dấu hoặc không dấu đều được) |
| `hướng dẫn` | Xem tóm tắt các lệnh |
| `id` | Xem Chat ID Zalo của bạn |

## Chạy và kiểm thử cục bộ

```bash
# Backend (cần MySQL; nếu có TEST_MYSQL_URL sẽ chạy cả integration test)
cd backend
cp .env.example .env
npm install
npm test
npm start

# Frontend
cd ../frontend
cp .env.example .env
npm install
npm test
npm run dev
```
