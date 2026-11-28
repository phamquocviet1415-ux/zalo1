-- =============================================================================
-- Cơ sở dữ liệu MySQL cho ứng dụng Trợ lý Zalo (lịch hẹn & ghi chú)
-- Hỗ trợ tiếng Việt đầy đủ + tìm kiếm không phân biệt hoa/thường & dấu
-- Lưu ý:
--   - Khi chạy Backend Node.js trên Railway, 2 bảng này được TỰ ĐỘNG khởi tạo
--     ngay khi server khởi động (không bắt buộc import thủ công).
--   - File này dùng khi bạn muốn import trực tiếp qua phpMyAdmin / MySQL client.
--   - Nếu MySQL/MariaDB phiên bản cũ báo lỗi utf8mb4_0900_ai_ci, đổi thành
--     utf8mb4_unicode_ci.
-- =============================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS `appointments` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `starts_at` DATETIME NOT NULL,
  `location` VARCHAR(255) DEFAULT NULL,
  `notes` TEXT DEFAULT NULL,
  `remind_minutes` INT NOT NULL DEFAULT 30,
  `reminded_at` DATETIME DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_starts_at` (`starts_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `notes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(255) NOT NULL,
  `content` TEXT DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
