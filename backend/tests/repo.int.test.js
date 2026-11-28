// Integration tests against a real MySQL. Run with TEST_MYSQL_URL set, e.g.
// TEST_MYSQL_URL=mysql://root:testpass@127.0.0.1:3307/zalo_test npm test
const { createPool, ensureSchema } = require('../src/db');
const { createRepo } = require('../src/repo');

const url = process.env.TEST_MYSQL_URL;
const describeDb = url ? describe : describe.skip;

describeDb('repo (MySQL)', () => {
  let pool;
  let repo;

  beforeAll(async () => {
    pool = createPool({ mysqlUrl: url });
    await pool.query('DROP TABLE IF EXISTS appointments');
    await pool.query('DROP TABLE IF EXISTS notes');
    await ensureSchema(pool);
    await ensureSchema(pool); // idempotent
    repo = createRepo(pool);
  });

  afterAll(async () => { await pool.end(); });

  beforeEach(async () => {
    await pool.query('DELETE FROM appointments');
    await pool.query('DELETE FROM notes');
  });

  test('round-trips appointment times as UTC and keeps Vietnamese text', async () => {
    const created = await repo.createAppointment({
      title: 'Khám răng định kỳ', startsAt: new Date('2026-12-01T02:30:00.000Z'), location: 'Quận 1', notes: null, remindMinutes: 45,
    });
    expect(created).toMatchObject({ title: 'Khám răng định kỳ', startsAt: '2026-12-01T02:30:00.000Z', location: 'Quận 1', remindMinutes: 45, remindedAt: null });
    expect(await repo.getAppointment(created.id)).toEqual(created);
  });

  test('dueReminders returns appointments inside their reminder window only once', async () => {
    const now = Date.now();
    const due = await repo.createAppointment({ title: 'Sắp tới', startsAt: new Date(now + 20 * 60000), remindMinutes: 30 });
    await repo.createAppointment({ title: 'Còn xa', startsAt: new Date(now + 3 * 3600000), remindMinutes: 30 });
    await repo.createAppointment({ title: 'Đã qua lâu', startsAt: new Date(now - 2 * 3600000), remindMinutes: 30 });

    expect((await repo.dueReminders()).map((a) => a.id)).toEqual([due.id]);
    await repo.markReminded(due.id);
    expect(await repo.dueReminders()).toEqual([]);
  });

  test('changing the time of an appointment re-arms its reminder', async () => {
    const a = await repo.createAppointment({ title: 'A', startsAt: new Date(Date.now() + 10 * 60000), remindMinutes: 30 });
    await repo.markReminded(a.id);
    const updated = await repo.updateAppointment(a.id, { startsAt: new Date(Date.now() + 15 * 60000) });
    expect(updated.remindedAt).toBeNull();
    const renamed = await repo.updateAppointment(a.id, { title: 'B' });
    expect(renamed.title).toBe('B');
  });

  test('update/delete of a missing row report not found', async () => {
    expect(await repo.updateAppointment(9999, { title: 'x' })).toBeNull();
    expect(await repo.deleteAppointment(9999)).toBe(false);
    expect(await repo.updateNote(9999, { title: 'x' })).toBeNull();
    expect(await repo.deleteNote(9999)).toBe(false);
  });

  test('appointmentsBetween is start-inclusive, end-exclusive and ordered', async () => {
    const b = await repo.createAppointment({ title: 'B', startsAt: new Date('2026-12-01T05:00:00Z') });
    const a = await repo.createAppointment({ title: 'A', startsAt: new Date('2026-12-01T00:00:00Z') });
    await repo.createAppointment({ title: 'C', startsAt: new Date('2026-12-02T00:00:00Z') });
    const rows = await repo.appointmentsBetween(new Date('2026-12-01T00:00:00Z'), new Date('2026-12-02T00:00:00Z'));
    expect(rows.map((r) => r.id)).toEqual([a.id, b.id]);
  });

  test('search matches notes and appointments, accent/case-insensitively, and treats % literally', async () => {
    await repo.createNote({ title: 'Wifi nhà', content: 'Mật khẩu: 123' });
    await repo.createNote({ title: 'Giảm giá', content: 'Giảm 50% hôm nay' });
    await repo.createAppointment({ title: 'Họp phụ huynh', startsAt: new Date('2026-12-01T00:00:00Z'), notes: 'mang theo wifi router' });

    const wifi = await repo.search('WIFI');
    expect(wifi.notes.map((n) => n.title)).toEqual(['Wifi nhà']);
    expect(wifi.appointments.map((a) => a.title)).toEqual(['Họp phụ huynh']);

    expect((await repo.search('mat khau')).notes.map((n) => n.title)).toEqual(['Wifi nhà']);
    expect((await repo.search('50%')).notes.map((n) => n.title)).toEqual(['Giảm giá']);
    expect((await repo.search('%')).notes.map((n) => n.title)).toEqual(['Giảm giá']);
  });

  test('notes CRUD and listing newest first', async () => {
    const n1 = await repo.createNote({ title: 'Một', content: null });
    const n2 = await repo.createNote({ title: 'Hai', content: 'x' });
    expect((await repo.listNotes()).map((n) => n.id)).toEqual([n2.id, n1.id]);
    expect((await repo.updateNote(n1.id, { content: 'mới' })).content).toBe('mới');
    expect(await repo.deleteNote(n1.id)).toBe(true);
  });
});
