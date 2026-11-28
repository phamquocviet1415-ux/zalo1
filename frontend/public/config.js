// Cấu hình kết nối của giao diện web:
// - Mặc định (USE_PHP_API: true, API_URL: ""): chạy trực tiếp với PHP + MySQL
//   ngay trên InfinityFree thông qua file ./api/index.php (KHÔNG cần Railway).
// - Nếu bạn muốn chuyển sang dùng Backend Node.js trên Railway, điền địa chỉ
//   Railway vào API_URL (ví dụ: "https://zalo1-production.up.railway.app").
window.ZALO_APP_CONFIG = {
  USE_PHP_API: true,
  API_URL: "",
};
