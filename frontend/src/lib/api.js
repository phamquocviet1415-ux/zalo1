export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function createApi({ baseUrl = '', getPassword, fetch = globalThis.fetch.bind(globalThis) }) {
  const root = baseUrl.replace(/\/$/, '');

  async function request(path, { method = 'GET', body } = {}) {
    const headers = { Authorization: `Bearer ${getPassword() || ''}` };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(`${root}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 0);
    }
    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    if (!res.ok) throw new ApiError((data && data.error) || `Lỗi máy chủ (${res.status})`, res.status);
    return data;
  }

  return {
    checkAuth: () => request('/api/auth/check'),
    listAppointments: ({ upcomingOnly = false } = {}) => request(`/api/appointments${upcomingOnly ? '?upcoming=1' : ''}`),
    createAppointment: (a) => request('/api/appointments', { method: 'POST', body: a }),
    updateAppointment: (id, a) => request(`/api/appointments/${id}`, { method: 'PUT', body: a }),
    deleteAppointment: (id) => request(`/api/appointments/${id}`, { method: 'DELETE' }),
    listNotes: () => request('/api/notes'),
    createNote: (n) => request('/api/notes', { method: 'POST', body: n }),
    updateNote: (id, n) => request(`/api/notes/${id}`, { method: 'PUT', body: n }),
    deleteNote: (id) => request(`/api/notes/${id}`, { method: 'DELETE' }),
    search: (q) => request(`/api/search?q=${encodeURIComponent(q)}`),
  };
}
