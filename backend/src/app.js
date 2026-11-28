const crypto = require('crypto');
const express = require('express');
const cors = require('cors');

class ValidationError extends Error {
  constructor(field, message) { super(message); this.field = field; }
}

function safeEqual(a, b) {
  const A = Buffer.from(String(a));
  const B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

function text(body, field, { required = false, max = 255 } = {}) {
  const v = body[field];
  if (v === undefined || v === null || v === '') {
    if (required) throw new ValidationError(field, `${field} là bắt buộc`);
    return v === undefined ? undefined : null;
  }
  if (typeof v !== 'string') throw new ValidationError(field, `${field} phải là chuỗi`);
  const t = v.trim();
  if (required && !t) throw new ValidationError(field, `${field} là bắt buộc`);
  if (t.length > max) throw new ValidationError(field, `${field} tối đa ${max} ký tự`);
  return t || null;
}

function date(body, field, { required = false } = {}) {
  const v = body[field];
  if (v === undefined) {
    if (required) throw new ValidationError(field, `${field} là bắt buộc`);
    return undefined;
  }
  const d = typeof v === 'string' ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) throw new ValidationError(field, `${field} phải là thời gian ISO 8601`);
  return d;
}

function minutes(body, field) {
  const v = body[field];
  if (v === undefined) return undefined;
  if (!Number.isInteger(v) || v < 0 || v > 10080) throw new ValidationError(field, `${field} phải là số phút từ 0 đến 10080`);
  return v;
}

function compact(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

function parseId(req) {
  return /^[1-9]\d{0,9}$/.test(req.params.id) ? Number(req.params.id) : null;
}

function createApp({ repo, bot, config, logger = console }) {
  const app = express();
  const origins = !config.frontendOrigin || config.frontendOrigin === '*'
    ? true
    : config.frontendOrigin.split(',').map((s) => s.trim());
  app.use(cors({ origin: origins }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

  app.post('/api/zalo/webhook', async (req, res) => {
    const token = req.get('x-bot-api-secret-token') || '';
    if (!config.zaloWebhookSecret || !safeEqual(token, config.zaloWebhookSecret)) {
      return res.status(403).json({ message: 'Unauthorized' });
    }
    try {
      await bot.handleUpdate(req.body);
    } catch (err) {
      logger.error(`Webhook handling failed: ${err.message}`);
    }
    return res.json({ message: 'Success' });
  });

  // Everything below requires the app password.
  app.use('/api', (req, res, next) => {
    if (!config.appPassword) return res.status(503).json({ error: 'APP_PASSWORD chưa được cấu hình trên server' });
    const header = req.get('authorization') || '';
    const given = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!safeEqual(given, config.appPassword)) return res.status(401).json({ error: 'Sai mật khẩu' });
    return next();
  });

  app.get('/api/auth/check', (req, res) => res.json({ ok: true }));

  // Appointments
  app.get('/api/appointments', async (req, res) => {
    res.json(await repo.listAppointments({ upcomingOnly: req.query.upcoming === '1' }));
  });

  app.post('/api/appointments', async (req, res) => {
    const b = req.body || {};
    const appt = {
      title: text(b, 'title', { required: true }),
      startsAt: date(b, 'startsAt', { required: true }),
      location: text(b, 'location') ?? null,
      notes: text(b, 'notes', { max: 5000 }) ?? null,
      remindMinutes: minutes(b, 'remindMinutes') ?? 30,
    };
    res.status(201).json(await repo.createAppointment(appt));
  });

  app.put('/api/appointments/:id', async (req, res) => {
    const id = parseId(req);
    if (!id) return res.status(404).json({ error: 'Không tìm thấy' });
    const b = req.body || {};
    const fields = compact({
      title: b.title !== undefined ? text(b, 'title', { required: true }) : undefined,
      startsAt: date(b, 'startsAt'),
      location: text(b, 'location'),
      notes: text(b, 'notes', { max: 5000 }),
      remindMinutes: minutes(b, 'remindMinutes'),
    });
    const updated = await repo.updateAppointment(id, fields);
    return updated ? res.json(updated) : res.status(404).json({ error: 'Không tìm thấy' });
  });

  app.delete('/api/appointments/:id', async (req, res) => {
    const id = parseId(req);
    if (!id || !(await repo.deleteAppointment(id))) return res.status(404).json({ error: 'Không tìm thấy' });
    return res.status(204).end();
  });

  // Notes
  app.get('/api/notes', async (req, res) => res.json(await repo.listNotes()));

  app.post('/api/notes', async (req, res) => {
    const b = req.body || {};
    const note = { title: text(b, 'title', { required: true }), content: text(b, 'content', { max: 20000 }) ?? null };
    res.status(201).json(await repo.createNote(note));
  });

  app.put('/api/notes/:id', async (req, res) => {
    const id = parseId(req);
    if (!id) return res.status(404).json({ error: 'Không tìm thấy' });
    const b = req.body || {};
    const fields = compact({
      title: b.title !== undefined ? text(b, 'title', { required: true }) : undefined,
      content: text(b, 'content', { max: 20000 }),
    });
    const updated = await repo.updateNote(id, fields);
    return updated ? res.json(updated) : res.status(404).json({ error: 'Không tìm thấy' });
  });

  app.delete('/api/notes/:id', async (req, res) => {
    const id = parseId(req);
    if (!id || !(await repo.deleteNote(id))) return res.status(404).json({ error: 'Không tìm thấy' });
    return res.status(204).end();
  });

  // Search
  app.get('/api/search', async (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!q) return res.status(400).json({ error: 'Thiếu từ khóa', field: 'q' });
    return res.json(await repo.search(q.slice(0, 100)));
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err instanceof ValidationError) return res.status(400).json({ error: err.message, field: err.field });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON không hợp lệ' });
    logger.error(err);
    return res.status(500).json({ error: 'Lỗi máy chủ' });
  });

  return app;
}

module.exports = { createApp };
