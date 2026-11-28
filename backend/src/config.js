function loadConfig(env = process.env) {
  return {
    port: Number(env.PORT) || 3000,
    appPassword: env.APP_PASSWORD || '',
    zaloToken: env.ZALO_BOT_TOKEN || '',
    zaloWebhookSecret: env.ZALO_WEBHOOK_SECRET || '',
    ownerChatId: env.ZALO_OWNER_CHAT_ID || '',
    frontendOrigin: env.FRONTEND_ORIGIN || '*',
    timeZone: env.APP_TIMEZONE || 'Asia/Ho_Chi_Minh',
    publicUrl: (env.PUBLIC_URL || (env.RAILWAY_PUBLIC_DOMAIN ? `https://${env.RAILWAY_PUBLIC_DOMAIN}` : '')).replace(/\/$/, ''),
    // Railway's MySQL service exposes MYSQL_URL and MYSQLHOST/MYSQLPORT/...
    mysqlUrl: env.MYSQL_URL || '',
    mysql: {
      host: env.MYSQLHOST || env.MYSQL_HOST || '127.0.0.1',
      port: Number(env.MYSQLPORT || env.MYSQL_PORT || 3306),
      user: env.MYSQLUSER || env.MYSQL_USER,
      password: env.MYSQLPASSWORD || env.MYSQL_PASSWORD,
      database: env.MYSQLDATABASE || env.MYSQL_DATABASE,
    },
  };
}

module.exports = { loadConfig };
