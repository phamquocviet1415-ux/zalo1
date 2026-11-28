const mysql = require('mysql2/promise');

// Supports Railway's MySQL variables (MYSQL_URL or MYSQLHOST/...) via config.
function createPool(config) {
  const common = { waitForConnections: true, connectionLimit: 5, timezone: 'Z', charset: 'utf8mb4' };
  const pool = config.mysqlUrl
    ? mysql.createPool({ uri: config.mysqlUrl, ...common })
    : mysql.createPool({ ...config.mysql, ...common });
  // Keep the session in UTC so NOW()/CURRENT_TIMESTAMP match the stored UTC values.
  pool.pool.on('connection', (conn) => conn.query("SET time_zone = '+00:00'"));
  return pool;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS appointments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    starts_at DATETIME NOT NULL,
    location VARCHAR(255) NULL,
    notes TEXT NULL,
    remind_minutes INT NOT NULL DEFAULT 30,
    reminded_at DATETIME NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_starts_at (starts_at)
  ) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci`,
  `CREATE TABLE IF NOT EXISTS notes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci`,
];

async function ensureSchema(pool) {
  for (const sql of SCHEMA) await pool.query(sql);
}

module.exports = { createPool, ensureSchema };
