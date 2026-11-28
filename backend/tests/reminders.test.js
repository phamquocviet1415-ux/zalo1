const { runReminders } = require('../src/reminders');

const config = { ownerChatId: 'owner', timeZone: 'Asia/Ho_Chi_Minh' };
const silent = { error: () => {} };

test('sends each due reminder to the owner and marks it reminded', async () => {
  const repo = {
    dueReminders: jest.fn(async () => [{ id: 7, title: 'Họp', startsAt: '2026-11-28T08:00:00.000Z', location: null, remindMinutes: 30 }]),
    markReminded: jest.fn(async () => {}),
  };
  const zalo = { sendMessage: jest.fn(async () => ({})) };

  const sent = await runReminders({ repo, zalo, config, logger: silent });

  expect(sent).toBe(1);
  expect(zalo.sendMessage).toHaveBeenCalledWith('owner', expect.stringContaining('Họp'));
  expect(zalo.sendMessage.mock.calls[0][1]).toContain('15:00');
  expect(repo.markReminded).toHaveBeenCalledWith(7);
});

test('does not mark a reminder when sending fails, so it is retried next run', async () => {
  const repo = {
    dueReminders: jest.fn(async () => [{ id: 1, title: 'A', startsAt: '2026-11-28T08:00:00.000Z' }, { id: 2, title: 'B', startsAt: '2026-11-28T08:00:00.000Z' }]),
    markReminded: jest.fn(async () => {}),
  };
  const zalo = { sendMessage: jest.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({}) };

  const sent = await runReminders({ repo, zalo, config, logger: silent });

  expect(sent).toBe(1);
  expect(repo.markReminded).toHaveBeenCalledTimes(1);
  expect(repo.markReminded).toHaveBeenCalledWith(2);
});

test('does nothing when no owner chat id is configured', async () => {
  const repo = { dueReminders: jest.fn(), markReminded: jest.fn() };
  const zalo = { sendMessage: jest.fn() };
  const sent = await runReminders({ repo, zalo, config: { ...config, ownerChatId: '' }, logger: silent });
  expect(sent).toBe(0);
  expect(repo.dueReminders).not.toHaveBeenCalled();
});
