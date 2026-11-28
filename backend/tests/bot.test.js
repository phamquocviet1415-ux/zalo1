const { createBot } = require('../src/bot');

const OWNER = 'owner-chat';
// 2026-11-28 10:00 in Asia/Ho_Chi_Minh (UTC+7)
const NOW = new Date('2026-11-28T03:00:00Z');

function textUpdate(chatId, text) {
  return {
    ok: true,
    result: {
      event_name: 'message.text.received',
      message: { from: { id: chatId }, chat: { id: chatId, chat_type: 'PRIVATE' }, text },
    },
  };
}

function setup({ ownerChatId = OWNER, repo = {} } = {}) {
  const sent = [];
  const zalo = { sendMessage: jest.fn(async (chatId, text) => { sent.push({ chatId, text }); }) };
  const fullRepo = {
    appointmentsBetween: jest.fn(async () => []),
    listNotes: jest.fn(async () => []),
    search: jest.fn(async () => ({ appointments: [], notes: [] })),
    ...repo,
  };
  const bot = createBot({
    repo: fullRepo,
    zalo,
    config: { ownerChatId, timeZone: 'Asia/Ho_Chi_Minh' },
    now: () => NOW,
  });
  return { bot, sent, repo: fullRepo };
}

test('ignores non-text events', async () => {
  const { bot, sent } = setup();
  await bot.handleUpdate({ ok: true, result: { event_name: 'message.sticker.received', message: { chat: { id: OWNER } } } });
  expect(sent).toEqual([]);
});

test('"id" replies with the sender chat id, even before an owner is configured', async () => {
  const { bot, sent } = setup({ ownerChatId: '' });
  await bot.handleUpdate(textUpdate('stranger-1', 'id'));
  expect(sent).toHaveLength(1);
  expect(sent[0].chatId).toBe('stranger-1');
  expect(sent[0].text).toContain('stranger-1');
});

test('without an owner configured, other messages explain how to set it up and read no data', async () => {
  const { bot, sent, repo } = setup({ ownerChatId: '' });
  await bot.handleUpdate(textUpdate('someone', 'ghi chú'));
  expect(sent[0].text).toContain('ZALO_OWNER_CHAT_ID');
  expect(repo.listNotes).not.toHaveBeenCalled();
});

test('non-owner gets a private-bot refusal and no data is read', async () => {
  const { bot, sent, repo } = setup();
  await bot.handleUpdate(textUpdate('stranger', 'tìm mật khẩu'));
  expect(sent[0].text).toMatch(/riêng tư/);
  expect(repo.search).not.toHaveBeenCalled();
});

test('"hôm nay" queries the local (UTC+7) day range and lists appointments', async () => {
  const { bot, sent, repo } = setup({
    repo: {
      appointmentsBetween: jest.fn(async () => [
        { id: 1, title: 'Khám răng', startsAt: '2026-11-28T07:30:00.000Z', location: 'Nha khoa ABC' },
      ]),
    },
  });
  await bot.handleUpdate(textUpdate(OWNER, 'Lịch hôm nay'));

  const [start, end] = repo.appointmentsBetween.mock.calls[0];
  expect(start.toISOString()).toBe('2026-11-27T17:00:00.000Z');
  expect(end.toISOString()).toBe('2026-11-28T17:00:00.000Z');
  expect(sent[0].text).toContain('Khám răng');
  expect(sent[0].text).toContain('14:30');
  expect(sent[0].text).toContain('Nha khoa ABC');
});

test('accepts keywords typed without Vietnamese accents ("ngay mai")', async () => {
  const { bot, repo } = setup();
  await bot.handleUpdate(textUpdate(OWNER, 'hen ngay mai'));
  const [start] = repo.appointmentsBetween.mock.calls[0];
  expect(start.toISOString()).toBe('2026-11-28T17:00:00.000Z');
});

test('empty day gets a friendly message', async () => {
  const { bot, sent } = setup();
  await bot.handleUpdate(textUpdate(OWNER, 'hôm nay'));
  expect(sent[0].text).toMatch(/không có lịch hẹn/i);
});

test('"ghi chú" lists the latest notes', async () => {
  const { bot, sent } = setup({ repo: { listNotes: jest.fn(async () => [{ id: 1, title: 'Wifi nhà', content: 'pass: 123' }]) } });
  await bot.handleUpdate(textUpdate(OWNER, 'ghi chú'));
  expect(sent[0].text).toContain('Wifi nhà');
});

test('"tìm <từ khóa>" searches with the keyword only', async () => {
  const { bot, sent, repo } = setup({
    repo: { search: jest.fn(async () => ({ appointments: [], notes: [{ id: 2, title: 'Biển số xe', content: '59A-123.45' }] })) },
  });
  await bot.handleUpdate(textUpdate(OWNER, 'Tìm biển số'));
  expect(repo.search).toHaveBeenCalledWith('biển số');
  expect(sent[0].text).toContain('59A-123.45');
});

test('free text falls back to search, and a miss suggests help', async () => {
  const { bot, sent, repo } = setup();
  await bot.handleUpdate(textUpdate(OWNER, 'số tài khoản'));
  expect(repo.search).toHaveBeenCalledWith('số tài khoản');
  expect(sent[0].text).toMatch(/không tìm thấy/i);
  expect(sent[0].text).toMatch(/hướng dẫn/i);
});

test('"hướng dẫn" returns the help text', async () => {
  const { bot, sent } = setup();
  await bot.handleUpdate(textUpdate(OWNER, 'hướng dẫn'));
  expect(sent[0].text).toContain('hôm nay');
  expect(sent[0].text).toContain('tìm');
});
