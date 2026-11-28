const { formatDateTime } = require('./format');

function formatReminder(a, timeZone) {
  const lines = [`⏰ Nhắc hẹn: ${a.title}`, `🕒 ${formatDateTime(a.startsAt, timeZone)}`];
  if (a.location) lines.push(`📍 ${a.location}`);
  if (a.notes) lines.push(`📝 ${a.notes}`);
  return lines.join('\n');
}

// Sends every due reminder to the owner. A reminder is only marked as sent after
// Zalo accepts it, so failures are retried on the next run.
async function runReminders({ repo, zalo, config, logger = console }) {
  if (!config.ownerChatId) return 0;
  const due = await repo.dueReminders();
  let sent = 0;
  for (const appt of due) {
    try {
      await zalo.sendMessage(config.ownerChatId, formatReminder(appt, config.timeZone || 'Asia/Ho_Chi_Minh'));
      await repo.markReminded(appt.id);
      sent += 1;
    } catch (err) {
      logger.error(`Reminder ${appt.id} failed: ${err.message}`);
    }
  }
  return sent;
}

module.exports = { runReminders, formatReminder };
