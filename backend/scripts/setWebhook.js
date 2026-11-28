// Registers the webhook with Zalo: `npm run set-webhook`
// Needs ZALO_BOT_TOKEN, ZALO_WEBHOOK_SECRET and PUBLIC_URL (or RAILWAY_PUBLIC_DOMAIN).
require('dotenv').config({ quiet: true });
const { loadConfig } = require('../src/config');
const { createZaloClient } = require('../src/zaloClient');

(async () => {
  const config = loadConfig();
  const missing = [
    ['ZALO_BOT_TOKEN', config.zaloToken],
    ['ZALO_WEBHOOK_SECRET', config.zaloWebhookSecret],
    ['PUBLIC_URL', config.publicUrl],
  ].filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) {
    console.error(`Thiếu biến môi trường: ${missing.join(', ')}`);
    process.exit(1);
  }
  if (config.zaloWebhookSecret.length < 8) {
    console.error('ZALO_WEBHOOK_SECRET phải dài 8–256 ký tự');
    process.exit(1);
  }
  const url = `${config.publicUrl}/api/zalo/webhook`;
  try {
    await createZaloClient({ token: config.zaloToken }).setWebhook(url, config.zaloWebhookSecret);
    console.log(`Đã đăng ký webhook: ${url}`);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
})();
