const { zonedDayRange, formatAppointmentLine, formatNoteLine } = require('./format');

const HELP = [
  '🤖 Hướng dẫn dùng bot:',
  '• "hôm nay" – lịch hẹn hôm nay',
  '• "ngày mai" – lịch hẹn ngày mai',
  '• "lịch" – lịch hẹn 7 ngày tới',
  '• "ghi chú" – 5 ghi chú mới nhất',
  '• "tìm <từ khóa>" – tra cứu ghi chú và lịch hẹn',
  '• "id" – xem Chat ID của bạn',
  'Bạn cũng có thể gõ thẳng từ khóa để tra cứu.',
].join('\n');

// Lowercase, strip Vietnamese diacritics so "hen ngay mai" == "hẹn ngày mai".
function normalize(text) {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
}

function createBot({ repo, zalo, config, now = () => new Date() }) {
  const tz = config.timeZone || 'Asia/Ho_Chi_Minh';

  async function listDay(addDays, label) {
    const [start, end] = zonedDayRange(now(), tz, addDays);
    const rows = await repo.appointmentsBetween(start, end);
    if (!rows.length) return `📅 ${label} không có lịch hẹn nào.`;
    return [`📅 Lịch hẹn ${label}:`, ...rows.map((a) => formatAppointmentLine(a, tz))].join('\n');
  }

  async function listUpcoming() {
    const [start] = zonedDayRange(now(), tz, 0);
    const [, end] = zonedDayRange(now(), tz, 6);
    const rows = (await repo.appointmentsBetween(now() > start ? now() : start, end)).slice(0, 10);
    if (!rows.length) return '📅 7 ngày tới không có lịch hẹn nào.';
    return ['📅 Lịch hẹn sắp tới:', ...rows.map((a) => formatAppointmentLine(a, tz))].join('\n');
  }

  async function listNotes() {
    const rows = (await repo.listNotes()).slice(0, 5);
    if (!rows.length) return '📝 Bạn chưa có ghi chú nào.';
    return ['📝 Ghi chú mới nhất:', ...rows.map(formatNoteLine)].join('\n');
  }

  async function search(keyword) {
    const { appointments, notes } = await repo.search(keyword);
    if (!appointments.length && !notes.length) {
      return `🔎 Không tìm thấy kết quả cho "${keyword}". Gõ "hướng dẫn" để xem các lệnh.`;
    }
    const lines = [`🔎 Kết quả cho "${keyword}":`];
    if (notes.length) lines.push('📝 Ghi chú:', ...notes.slice(0, 5).map(formatNoteLine));
    if (appointments.length) lines.push('📅 Lịch hẹn:', ...appointments.slice(0, 5).map((a) => formatAppointmentLine(a, tz)));
    return lines.join('\n');
  }

  async function reply(text) {
    const t = normalize(text);
    if (['help', '/help', '/start', '?', 'huong dan', 'menu'].includes(t)) return HELP;
    if (t.includes('hom nay')) return listDay(0, 'hôm nay');
    if (t.includes('ngay mai') || (/\bmai\b/.test(t) && /\b(lich|hen)\b/.test(t))) return listDay(1, 'ngày mai');
    if (/^(lich|hen|lich hen|sap toi|lich sap toi)$/.test(t)) return listUpcoming();
    if (/^(ghi chu|note|notes)$/.test(t)) return listNotes();
    const m = text.trim().match(/^\/?(?:tìm|tim)(?:\s+(?:kiếm|kiem))?\s+(.+)$/i);
    if (m) return search(m[1].trim());
    return search(text.trim());
  }

  async function handleUpdate(update) {
    const result = update && update.result;
    if (!result || result.event_name !== 'message.text.received') return;
    const chatId = result.message && result.message.chat && result.message.chat.id;
    const text = String((result.message && result.message.text) || '').trim();
    if (!chatId || !text) return;

    if (/^\/?id$/i.test(text)) {
      await zalo.sendMessage(chatId, `🆔 Chat ID của bạn: ${chatId}`);
      return;
    }
    if (!config.ownerChatId) {
      await zalo.sendMessage(chatId, 'Bot chưa được cấu hình chủ sở hữu. Gửi "id" để lấy Chat ID, rồi đặt giá trị đó vào biến ZALO_OWNER_CHAT_ID trên Railway.');
      return;
    }
    if (String(chatId) !== String(config.ownerChatId)) {
      await zalo.sendMessage(chatId, 'Xin lỗi, đây là bot riêng tư.');
      return;
    }
    await zalo.sendMessage(chatId, await reply(text));
  }

  return { handleUpdate };
}

module.exports = { createBot, normalize };
