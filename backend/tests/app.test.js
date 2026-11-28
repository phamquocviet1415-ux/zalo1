const request = require('supertest');
const { createApp } = require('../src/app');

const PASSWORD = 'mat-khau-app';
const SECRET = 'webhook-secret-123';

function fakeRepo() {
  const appts = new Map();
  const notes = new Map();
  let seq = 1;
  return {
    listAppointments: jest.fn(async () => [...appts.values()]),
    createAppointment: jest.fn(async (a) => { const row = { id: seq++, remindedAt: null, ...a, startsAt: a.startsAt.toISOString() }; appts.set(row.id, row); return row; }),
    updateAppointment: jest.fn(async (id, f) => {
      if (!appts.has(id)) return null;
      const row = { ...appts.get(id), ...f };
      if (f.startsAt) row.startsAt = f.startsAt.toISOString();
      appts.set(id, row);
      return row;
    }),
    deleteAppointment: jest.fn(async (id) => appts.delete(id)),
    listNotes: jest.fn(async () => [...notes.values()]),
    createNote: jest.fn(async (n) => { const row = { id: seq++, ...n }; notes.set(row.id, row); return row; }),
    updateNote: jest.fn(async (id, f) => { if (!notes.has(id)) return null; const row = { ...notes.get(id), ...f }; notes.set(id, row); return row; }),
    deleteNote: jest.fn(async (id) => notes.delete(id)),
    search: jest.fn(async () => ({ appointments: [], notes: [] })),
  };
}

function setup(configOverrides = {}) {
  const repo = fakeRepo();
  const bot = { handleUpdate: jest.fn(async () => {}) };
  const config = { appPassword: PASSWORD, zaloWebhookSecret: SECRET, frontendOrigin: '*', ...configOverrides };
  const app = createApp({ repo, bot, config, logger: { error: () => {} } });
  const auth = { Authorization: `Bearer ${PASSWORD}` };
  return { app, repo, bot, auth };
}

describe('public endpoints', () => {
  test('GET /api/health needs no auth', async () => {
    const { app } = setup();
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });
});

describe('authentication', () => {
  test('rejects requests without the app password', async () => {
    const { app } = setup();
    expect((await request(app).get('/api/notes')).status).toBe(401);
    expect((await request(app).get('/api/notes').set('Authorization', 'Bearer wrong')).status).toBe(401);
  });

  test('fails closed with 503 when APP_PASSWORD is not configured', async () => {
    const { app } = setup({ appPassword: '' });
    const res = await request(app).get('/api/notes').set('Authorization', 'Bearer ');
    expect(res.status).toBe(503);
  });

  test('GET /api/auth/check returns ok with the right password', async () => {
    const { app, auth } = setup();
    const res = await request(app).get('/api/auth/check').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('appointments', () => {
  test('creates an appointment with a default 30-minute reminder', async () => {
    const { app, auth, repo } = setup();
    const res = await request(app).post('/api/appointments').set(auth)
      .send({ title: '  Khám răng ', startsAt: '2026-12-01T02:30:00.000Z', location: 'Nha khoa' });
    expect(res.status).toBe(201);
    expect(repo.createAppointment).toHaveBeenCalledWith({
      title: 'Khám răng', startsAt: new Date('2026-12-01T02:30:00.000Z'), location: 'Nha khoa', notes: null, remindMinutes: 30,
    });
  });

  test.each([
    [{ startsAt: '2026-12-01T02:30:00Z' }, 'title'],
    [{ title: '   ', startsAt: '2026-12-01T02:30:00Z' }, 'title'],
    [{ title: 'x'.repeat(256), startsAt: '2026-12-01T02:30:00Z' }, 'title'],
    [{ title: 'A' }, 'startsAt'],
    [{ title: 'A', startsAt: 'ngày mai' }, 'startsAt'],
    [{ title: 'A', startsAt: '2026-12-01T02:30:00Z', remindMinutes: -5 }, 'remindMinutes'],
    [{ title: 'A', startsAt: '2026-12-01T02:30:00Z', remindMinutes: 1.5 }, 'remindMinutes'],
  ])('rejects invalid body %j (field %s) with 400', async (body, field) => {
    const { app, auth, repo } = setup();
    const res = await request(app).post('/api/appointments').set(auth).send(body);
    expect(res.status).toBe(400);
    expect(res.body.field).toBe(field);
    expect(repo.createAppointment).not.toHaveBeenCalled();
  });

  test('passes ?upcoming=1 to the repository', async () => {
    const { app, auth, repo } = setup();
    await request(app).get('/api/appointments?upcoming=1').set(auth);
    expect(repo.listAppointments).toHaveBeenCalledWith({ upcomingOnly: true });
  });

  test('updates only provided fields', async () => {
    const { app, auth, repo } = setup();
    const created = await request(app).post('/api/appointments').set(auth).send({ title: 'A', startsAt: '2026-12-01T02:30:00Z' });
    const res = await request(app).put(`/api/appointments/${created.body.id}`).set(auth).send({ remindMinutes: 60 });
    expect(res.status).toBe(200);
    expect(repo.updateAppointment).toHaveBeenCalledWith(created.body.id, { remindMinutes: 60 });
  });

  test('returns 404 for unknown or malformed ids', async () => {
    const { app, auth } = setup();
    expect((await request(app).put('/api/appointments/999').set(auth).send({ title: 'B' })).status).toBe(404);
    expect((await request(app).delete('/api/appointments/abc').set(auth)).status).toBe(404);
  });

  test('deletes an appointment', async () => {
    const { app, auth } = setup();
    const created = await request(app).post('/api/appointments').set(auth).send({ title: 'A', startsAt: '2026-12-01T02:30:00Z' });
    expect((await request(app).delete(`/api/appointments/${created.body.id}`).set(auth)).status).toBe(204);
  });
});

describe('notes', () => {
  test('creates, updates and deletes a note', async () => {
    const { app, auth } = setup();
    const created = await request(app).post('/api/notes').set(auth).send({ title: 'Wifi', content: 'pass 123' });
    expect(created.status).toBe(201);
    const updated = await request(app).put(`/api/notes/${created.body.id}`).set(auth).send({ content: 'pass 456' });
    expect(updated.body.content).toBe('pass 456');
    expect((await request(app).delete(`/api/notes/${created.body.id}`).set(auth)).status).toBe(204);
  });

  test('rejects a note without title', async () => {
    const { app, auth } = setup();
    const res = await request(app).post('/api/notes').set(auth).send({ content: 'x' });
    expect(res.status).toBe(400);
  });
});

describe('search', () => {
  test('trims the query and requires it to be non-empty', async () => {
    const { app, auth, repo } = setup();
    expect((await request(app).get('/api/search?q=%20%20').set(auth)).status).toBe(400);
    const res = await request(app).get('/api/search?q=%20wifi%20').set(auth);
    expect(res.status).toBe(200);
    expect(repo.search).toHaveBeenCalledWith('wifi');
  });
});

describe('zalo webhook', () => {
  const update = { ok: true, result: { event_name: 'message.text.received', message: { chat: { id: 'c' }, text: 'hi' } } };

  test('rejects requests without the correct secret header', async () => {
    const { app, bot } = setup();
    expect((await request(app).post('/api/zalo/webhook').send(update)).status).toBe(403);
    expect((await request(app).post('/api/zalo/webhook').set('X-Bot-Api-Secret-Token', 'nope').send(update)).status).toBe(403);
    expect(bot.handleUpdate).not.toHaveBeenCalled();
  });

  test('rejects everything when no webhook secret is configured', async () => {
    const { app } = setup({ zaloWebhookSecret: '' });
    const res = await request(app).post('/api/zalo/webhook').set('X-Bot-Api-Secret-Token', '').send(update);
    expect(res.status).toBe(403);
  });

  test('hands valid updates to the bot and answers 200', async () => {
    const { app, bot } = setup();
    const res = await request(app).post('/api/zalo/webhook').set('X-Bot-Api-Secret-Token', SECRET).send(update);
    expect(res.status).toBe(200);
    expect(bot.handleUpdate).toHaveBeenCalledWith(update);
  });

  test('still answers 200 when the bot throws, so Zalo does not retry forever', async () => {
    const { app, bot } = setup();
    bot.handleUpdate.mockRejectedValueOnce(new Error('boom'));
    const res = await request(app).post('/api/zalo/webhook').set('X-Bot-Api-Secret-Token', SECRET).send(update);
    expect(res.status).toBe(200);
  });
});
