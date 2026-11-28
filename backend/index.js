// backend/index.js – server entry point (used by `npm start` on Railway)
require('dotenv').config({ quiet: true });
const cron = require('node-cron');
const { loadConfig } = require('./src/config');
const { createPool, ensureSchema } = require('./src/db');
const { createRepo } = require('./src/repo');
const { createZaloClient } = require('./src/zaloClient');
const { createBot } = require('./src/bot');
const { runReminders } = require('./src/reminders');
const { createApp } = require('./src/app');

async function main() {
  const config = loadConfig();
  for (const key of ['appPassword', 'zaloToken', 'zaloWebhookSecret']) {
    if (!config[key]) console.warn(`[config] ${key} is not set – related features are disabled`);
  }
  if (!config.ownerChatId) console.warn('[config] ZALO_OWNER_CHAT_ID is not set – send "id" to the bot to get it');

  const pool = createPool(config);
  await ensureSchema(pool);
  const repo = createRepo(pool);
  const zalo = createZaloClient({ token: config.zaloToken });
  const bot = createBot({ repo, zalo, config });
  const app = createApp({ repo, bot, config });

  let running = false;
  cron.schedule('* * * * *', async () => {
    if (running || !config.zaloToken) return;
    running = true;
    try {
      const sent = await runReminders({ repo, zalo, config });
      if (sent) console.log(`[reminders] sent ${sent}`);
    } catch (err) {
      console.error(`[reminders] ${err.message}`);
    } finally {
      running = false;
    }
  });

  app.listen(config.port, () => console.log(`Backend listening on port ${config.port}`));
}

main().catch((err) => {
  console.error('Failed to start:', err.message);
  process.exit(1);
});
