export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function createApi({ baseUrl = '', getBaseUrl, getPassword, fetch = globalThis.fetch.bind(globalThis) }) {
  const resolveRoot = () => String((getBaseUrl ? getBaseUrl() : baseUrl) || '').trim().replace(/\/$/, '');

  async function request(path, { method = 'GET', body } = {}) {
    const root = resolveRoot();
    const pw = getPassword() || '';
    const headers = { Authorization: `Bearer ${pw}`, 'X-App-Password': pw };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(`${root}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError('Không kết nối được máy chủ. Kiểm tra địa chỉ Backend Railway hoặc mạng.', 0);
    }
    if (res.status === 204) return null;
    let data = null;
    try { data = await res.json(); } catch { /* non-JSON body */ }
    if (!res.ok) {
      if (!data && !root) {
        throw new ApiError('Chưa cấu hình địa chỉ máy chủ Backend (Railway). Điền vào config.js hoặc mục Máy chủ API bên dưới.', res.status);
      }
      throw new ApiError((data && data.error) || `Lỗi máy chủ (${res.status})`, res.status);
    }
    if (data === null) {
      throw new ApiError('Phản hồi không phải JSON – kiểm tra lại địa chỉ máy chủ Backend (Railway).', 502);
    }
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
    zaloTick: () => request('/api/zalo/tick', { method: 'POST' }),
  };
}
