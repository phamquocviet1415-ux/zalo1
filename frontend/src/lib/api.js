export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function buildTargetUrl(root, path, phpMode) {
  if (root) return `${root}${path}`;
  if (!phpMode) return path;
  const qIdx = path.indexOf('?');
  const pathname = qIdx === -1 ? path : path.slice(0, qIdx);
  const query = qIdx === -1 ? '' : path.slice(qIdx + 1);
  const route = pathname.replace(/^\/api/, '') || '/';
  return `./api/index.php?_route=${route}${query ? `&${query}` : ''}`;
}

export function createApi({ baseUrl = '', getBaseUrl, getPhpMode, getPassword, fetch = globalThis.fetch.bind(globalThis) }) {
  const resolveRoot = () => String((getBaseUrl ? getBaseUrl() : baseUrl) || '').trim().replace(/\/$/, '');
  const isPhpMode = () => Boolean(getPhpMode && getPhpMode());

  async function request(path, { method = 'GET', body } = {}) {
    const root = resolveRoot();
    const phpMode = !root && isPhpMode();
    const url = buildTargetUrl(root, path, phpMode);
    const pw = getPassword() || '';
    const headers = { Authorization: `Bearer ${pw}`, 'X-App-Password': pw };
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let res;
    try {
      res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError('Không kết nối được máy chủ. Kiểm tra mạng hoặc địa chỉ máy chủ API.', 0);
    }
    if (res.status === 204) return null;

    let raw = null;
    let data = null;
    if (typeof res.text === 'function') {
      raw = await res.text();
      if (raw && raw.trimStart().startsWith('<?php')) {
        throw new ApiError('Máy chủ hiện tại không chạy được PHP (đang mở tĩnh). Hãy upload thư mục htdocs/ lên InfinityFree để chạy PHP + MySQL.', 502);
      }
      if (raw) {
        const clean = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
        try { data = JSON.parse(clean); } catch { /* non-JSON body */ }
      }
    } else {
      try { data = await res.json(); } catch { /* non-JSON body */ }
    }

    if (!res.ok) {
      if (data && data.error) throw new ApiError(data.error, res.status);
      if (phpMode && res.status === 404) {
        throw new ApiError('Không tìm thấy file api/index.php trên hosting (HTTP 404). Hãy kiểm tra bạn đã upload thư mục api/ (gồm index.php và config.php) nằm cạnh index.html trong htdocs/ chưa.', 404);
      }
      if (phpMode && res.status >= 500) {
        throw new ApiError(`Máy chủ PHP báo lỗi (${res.status}). Hãy kiểm tra lại dấu nháy, dấu phẩy và thông tin MySQL trong file htdocs/api/config.php.`, res.status);
      }
      if (!root && !phpMode) {
        throw new ApiError('Chưa kết nối được API. Nếu dùng InfinityFree hãy upload kèm thư mục api/, hoặc bấm "Cấu hình máy chủ API" nếu dùng Railway.', res.status);
      }
      throw new ApiError(`Lỗi máy chủ (${res.status})`, res.status);
    }

    if (data === null) {
      if (raw && raw.includes('aes.js')) {
        throw new ApiError('Trình duyệt đang chặn cookie bảo mật của InfinityFree. Hãy bật cookie rồi tải lại trang.', 502);
      }
      throw new ApiError('Phản hồi từ máy chủ không phải JSON hợp lệ. Kiểm tra lại file api/index.php hoặc địa chỉ máy chủ API.', 502);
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
