import { describe, test, expect, vi } from 'vitest';
import { createApi, ApiError } from './api';

function mockFetch(status, body) {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    text: async () => raw,
    json: async () => JSON.parse(raw),
  }));
}

describe('createApi', () => {
  test('sends the password as a Bearer token to the configured base URL', async () => {
    const fetch = mockFetch(200, [{ id: 1 }]);
    const api = createApi({ baseUrl: 'https://api.example.com/', getPassword: () => 'pw', fetch });

    const notes = await api.listNotes();

    expect(notes).toEqual([{ id: 1 }]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('https://api.example.com/api/notes');
    expect(init.headers.Authorization).toBe('Bearer pw');
  });

  test('routes directly to ./api/index.php?_route=... when usePhpApi is enabled and baseUrl is empty', async () => {
    const fetch = mockFetch(200, { notes: [], appointments: [] });
    const api = createApi({ baseUrl: '', getPhpMode: () => true, getPassword: () => 'pw', fetch });

    await api.checkAuth();
    await api.listAppointments({ upcomingOnly: true });
    await api.search('wifi nhà');

    expect(fetch.mock.calls[0][0]).toBe('./api/index.php?_route=/auth/check');
    expect(fetch.mock.calls[1][0]).toBe('./api/index.php?_route=/appointments&upcoming=1');
    expect(fetch.mock.calls[2][0]).toBe('./api/index.php?_route=/search&q=wifi%20nh%C3%A0');
  });

  test('prefers explicit baseUrl over usePhpApi when a Railway URL is configured', async () => {
    const fetch = mockFetch(200, { ok: true });
    const api = createApi({ baseUrl: 'https://my-app.up.railway.app/', getPhpMode: () => true, getPassword: () => 'pw', fetch });

    await api.checkAuth();

    expect(fetch.mock.calls[0][0]).toBe('https://my-app.up.railway.app/api/auth/check');
  });

  test('sends JSON bodies for create/update', async () => {
    const fetch = mockFetch(201, { id: 9 });
    const api = createApi({ baseUrl: '', getPassword: () => 'pw', fetch });

    await api.createAppointment({ title: 'A', startsAt: '2026-12-01T02:30:00.000Z' });

    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/appointments');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ title: 'A', startsAt: '2026-12-01T02:30:00.000Z' });
  });

  test('encodes the search query', async () => {
    const fetch = mockFetch(200, { notes: [], appointments: [] });
    const api = createApi({ baseUrl: '', getPassword: () => 'pw', fetch });
    await api.search('mật khẩu & wifi');
    expect(fetch.mock.calls[0][0]).toBe('/api/search?q=m%E1%BA%ADt%20kh%E1%BA%A9u%20%26%20wifi');
  });

  test('returns null for 204 responses', async () => {
    const fetch = vi.fn(async () => ({ ok: true, status: 204, text: async () => '', json: async () => { throw new Error('no body'); } }));
    const api = createApi({ baseUrl: '', getPassword: () => 'pw', fetch });
    expect(await api.deleteNote(3)).toBeNull();
  });

  test('throws ApiError with the server message and status (even with UTF-8 BOM)', async () => {
    const fetch = mockFetch(401, '\uFEFF{"error":"Sai mật khẩu"}');
    const api = createApi({ baseUrl: '', getPassword: () => 'bad', fetch });
    const err = await api.checkAuth().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.message).toBe('Sai mật khẩu');
  });

  test('reports missing api/index.php on 404 HTML instead of demanding Railway when usePhpApi is enabled', async () => {
    const fetch = mockFetch(404, '<html><body>404 Not Found</body></html>');
    const api = createApi({ baseUrl: '', getPhpMode: () => true, getPassword: () => 'pw', fetch });
    const err = await api.checkAuth().catch((e) => e);
    expect(err.status).toBe(404);
    expect(err.message).toMatch(/api\/index\.php/i);
    expect(err.message).not.toMatch(/Chưa cấu hình địa chỉ máy chủ Backend \(Railway\)/);
  });

  test('reports PHP 500 config error clearly instead of demanding Railway', async () => {
    const fetch = mockFetch(500, '');
    const api = createApi({ baseUrl: '', getPhpMode: () => true, getPassword: () => 'pw', fetch });
    const err = await api.checkAuth().catch((e) => e);
    expect(err.status).toBe(500);
    expect(err.message).toMatch(/config\.php/i);
  });

  test('detects unexecuted PHP source when opened on a static server without PHP', async () => {
    const fetch = mockFetch(200, '<?php\ndeclare(strict_types=1);');
    const api = createApi({ baseUrl: '', getPhpMode: () => true, getPassword: () => 'pw', fetch });
    const err = await api.checkAuth().catch((e) => e);
    expect(err.status).toBe(502);
    expect(err.message).toMatch(/PHP/i);
  });

  test('turns network failures into a friendly ApiError', async () => {
    const fetch = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    const api = createApi({ baseUrl: '', getPassword: () => 'pw', fetch });
    const err = await api.listNotes().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.message).toMatch(/kết nối/i);
  });
});
