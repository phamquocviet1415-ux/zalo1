# Zalo Assistant – Thiết kế kiến trúc (cập nhật 2026‑11‑28)

## Tổng quan
Ứng dụng **web ưu tiên di động** (React + Vite) dành cho cá nhân, cho phép:
1. Tạo, sửa, xóa lịch hẹn và cấu hình thời gian nhắc trước giờ hẹn.
2. Tạo, sửa, xóa ghi chú cá nhân.
3. Tra cứu nhanh lịch hẹn và ghi chú (không phân biệt hoa/thường và dấu tiếng Việt).
4. Tích hợp **Zalo Bot Platform**: tự động nhắn nhắc việc trước giờ hẹn và trả lời tin nhắn tra cứu ngay trong Zalo.

## Kiến trúc hệ thống

```text
[Frontend] React + Vite (static build, base './') → InfinityFree (htdocs/)

[Backend] Node.js + Express (Railway, Root Directory: backend)
    ├─ MySQL trên Railway (MYSQL_URL, charset utf8mb4_0900_ai_ci, UTC)
    ├─ REST API bảo vệ bằng APP_PASSWORD (/api/appointments, /api/notes, /api/search)
    ├─ Cron mỗi phút kiểm tra lịch sắp tới và gửi nhắc qua Zalo (chỉ đánh dấu đã gửi khi Zalo xác nhận)
    └─ Webhook POST /api/zalo/webhook xác thực header X-Bot-Api-Secret-Token, giới hạn theo ZALO_OWNER_CHAT_ID
```

> Ghi chú kỹ thuật: gói miễn phí của InfinityFree chặn kết nối MySQL từ bên ngoài hosting, nên cơ sở dữ liệu MySQL được đặt cùng dự án Railway với backend; InfinityFree chỉ phục vụ gói giao diện tĩnh `frontend/dist/`.

## Giao thức Zalo Bot Platform
- Gửi tin nhắn: `POST https://bot-api.zaloplatforms.com/bot<ZALO_BOT_TOKEN>/sendMessage` với JSON `{ chat_id, text }` (tối đa 2000 ký tự).
- Đăng ký webhook: `POST https://bot-api.zaloplatforms.com/bot<ZALO_BOT_TOKEN>/setWebhook` với `{ url, secret_token }`.
- Nhận sự kiện: Zalo gửi `POST` tới `/api/zalo/webhook` kèm header `X-Bot-Api-Secret-Token` và body `{ ok: true, result: { event_name, message } }`.

## Biến môi trường Backend (Railway)
Xem [`backend/.env.example`](../../../backend/.env.example). Không lưu mật khẩu hay token thật trong kho mã nguồn.
