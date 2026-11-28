import { describe, test, expect, vi } from 'vitest';
import { createApi, ApiError } from './api';

function mockFetch(status, body) {
  return vi.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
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
    const fetch = vi.fn(async () => ({ ok: true, status: 204, json: async () => { throw new Error('no body'); } }));
    const api = createApi({ baseUrl: '', getPassword: () => 'pw', fetch });
    expect(await api.deleteNote(3)).toBeNull();
  });

  test('throws ApiError with the server message and status', async () => {
    const fetch = mockFetch(401, { error: 'Sai mật khẩu' });
    const api = createApi({ baseUrl: '', getPassword: () => 'bad', fetch });
    const err = await api.checkAuth().catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(401);
    expect(err.message).toBe('Sai mật khẩu');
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
