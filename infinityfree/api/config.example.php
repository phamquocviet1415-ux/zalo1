<?php
if (basename($_SERVER['SCRIPT_FILENAME'] ?? '') === 'config.php') {
    http_response_code(403);
    exit('Forbidden');
}

// ============================================================================
// CẤU HÌNH KẾT NỐI TRÊN INFINITYFREE (htdocs/api/config.php)
// Mở file này bằng Notepad và điền thông tin thật của bạn trước khi upload.
// ============================================================================
return [
    // Thông tin trong mục "MySQL Databases" của InfinityFree
    'db_host' => 'DIEN_MYSQL_HOST_VD_sql308.infinityfree.com',
    'db_port' => 3306,
    'db_name' => 'DIEN_TEN_DATABASE_VD_if0_xxxxxxx_kha',
    'db_user' => 'DIEN_MYSQL_USERNAME_VD_if0_xxxxxxx',
    'db_pass' => 'DIEN_MAT_KHAU_MYSQL_VAO_DAY',

    // Mật khẩu đăng nhập vào trang web (tự đặt tùy ý, ví dụ: matkhau123)
    'app_password' => 'DIEN_MAT_KHAU_DANG_NHAP_WEB',

    // Token lấy từ https://bot.zaloplatforms.com
    'zalo_bot_token' => 'DIEN_ZALO_BOT_TOKEN_VAO_DAY',

    // Chat ID Zalo của bạn (mở Zalo nhắn chữ "id" cho bot để lấy mã số điền vào đây)
    'zalo_owner_chat_id' => '',

    // Tùy chọn nâng cao (để trống nếu chạy trực tiếp trên InfinityFree)
    'zalo_webhook_secret' => '',

    'timezone' => 'Asia/Ho_Chi_Minh',
];
